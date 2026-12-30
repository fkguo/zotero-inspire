import { ACADEMIC_BATCH_SIZE } from "./academicTreeTypes";
import { inspireFetch } from "./rateLimiter";
import { localCache } from "./localCache";
import { LRUCache, createAbortController } from "./utils";
import { INSPIRE_API_BASE, AUTHOR_PROFILE_CACHE_TTL_MS } from "./constants";
import {
  parseAuthorProfile,
  AUTHOR_PROFILE_VERSION,
} from "./authorProfileParser";
import type { InspireAuthorMetadata } from "./apiTypes";
import type { InspireAuthorProfile } from "./types";

type Entry = { profile: InspireAuthorProfile; fetchedAt: number };
type Pending = {
  request: { controller: AbortController; users: number };
  promise: Promise<InspireAuthorProfile>;
  users: number;
  refresh: boolean;
};
const memory = new LRUCache<string, Entry>(200);
const recordKey = (id: string) => `v${AUTHOR_PROFILE_VERSION}:${id}`;
// Entries exist only for active requests and are removed on settlement/cancellation.
const pending = new Map<string, Pending>();
const abortError = () =>
  Object.assign(new Error("Aborted"), { name: "AbortError" });
const checkAbort = (signal?: AbortSignal) => {
  if (signal?.aborted) throw abortError();
};
const valid = (entry?: Entry | null, recid?: string): entry is Entry =>
  !!entry &&
  entry.profile?.profileVersion === AUTHOR_PROFILE_VERSION &&
  entry.profile.recid === recid &&
  Date.now() - entry.fetchedAt < AUTHOR_PROFILE_CACHE_TTL_MS;

function store(profile: InspireAuthorProfile) {
  const entry = { profile, fetchedAt: Date.now() };
  memory.set(profile.recid, entry);
  void localCache
    .set("author_profile", recordKey(profile.recid), entry)
    .catch(() => {});
}

/** Full unprojected Authors API records can seed the same cache as direct lookups. */
export function retainAuthorRecord(
  value: unknown,
  cache = true,
): InspireAuthorProfile {
  const row = value as {
    id?: string | number;
    metadata?: InspireAuthorMetadata;
  } | null;
  const recid = String(row?.id ?? row?.metadata?.control_number ?? "");
  if (!/^\d+$/.test(recid) || !row?.metadata?.name)
    throw new Error("Invalid author record");
  if (
    row.metadata.control_number != null &&
    String(row.metadata.control_number) !== recid
  )
    throw new Error("Author ID mismatch");
  if (row.metadata.deleted) throw new Error("Author record deleted");
  const profile = parseAuthorProfile(row.metadata, recid);
  if (!profile?.name) throw new Error("Author name missing");
  // A direct/forced request owns the cache while active; don't overwrite it with a page.
  if (cache && !pending.has(recid) && !valid(memory.get(recid), recid))
    store(profile);
  return profile;
}

/** Validate the entire search before allowing any of its records into the cache. */
async function requestRecords(
  ids: string[],
  signal: AbortSignal,
  refresh: boolean,
): Promise<Map<string, InspireAuthorProfile>> {
  const path =
    ids.length === 1
      ? `/${ids[0]}`
      : `?q=${encodeURIComponent(`control_number:(${ids.join(" OR ")})`)}&size=${ids.length}`;
  const response = await inspireFetch(`${INSPIRE_API_BASE}/authors${path}`, {
    signal,
    ...(refresh ? { cache: "no-store" as const } : {}),
  });
  checkAbort(signal);
  if (!response.ok) throw new Error(`INSPIRE HTTP ${response.status}`);
  const data: unknown = await response.json();
  checkAbort(signal);
  let rows: unknown[] = [data];
  if (ids.length > 1) {
    const search = data as {
      hits?: {
        total?: number | { relation?: string; value?: number };
        hits?: unknown[];
      };
      timed_out?: boolean;
      _shards?: { failed?: number };
    };
    const hits = search?.hits;
    const total = hits?.total;
    const exact =
      typeof total === "number"
        ? total
        : total?.relation === "eq"
          ? total.value
          : undefined;
    if (
      !Array.isArray(hits?.hits) ||
      hits.hits.length !== exact ||
      hits.hits.length > ids.length ||
      search.timed_out ||
      search._shards?.failed
    )
      throw new Error("Incomplete author search response");
    rows = hits.hits;
  }
  const profiles = new Map<string, InspireAuthorProfile>();
  for (const row of rows) {
    const profile = retainAuthorRecord(row, false);
    if (!ids.includes(profile.recid) || profiles.has(profile.recid))
      throw new Error("Author ID mismatch");
    profiles.set(profile.recid, profile);
  }
  return profiles;
}

/** One HTTP request, with independent ownership and cache updates for each ID. */
function startRequest(ids: string[], refresh: boolean) {
  if (pending.size + ids.filter((id) => !pending.has(id)).length > 200)
    throw new Error("Too many author requests");
  const controller = createAbortController();
  if (!controller) throw new Error("AbortController unavailable");
  const request = { controller, users: 0 };
  const records = requestRecords(ids, controller.signal, refresh);
  for (const id of ids) {
    const owner: Pending = {
      request,
      refresh,
      users: 0,
      promise: records
        .then((profiles) => {
          checkAbort(controller.signal);
          const profile = profiles.get(id);
          if (!profile) throw new Error("Missing author record");
          if (pending.get(id) === owner) store(profile);
          return profile;
        })
        .finally(() => {
          if (pending.get(id) === owner) pending.delete(id);
        }),
    };
    pending.set(id, owner);
  }
}

function subscribe(
  recid: string,
  owner: Pending,
  signal?: AbortSignal,
): Promise<InspireAuthorProfile> {
  owner.request.users++;
  owner.users++;
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error?: unknown, profile?: InspireAuthorProfile) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", cancel);
      owner.users--;
      if (!owner.users && pending.get(recid) === owner) pending.delete(recid);
      owner.request.users--;
      if (!owner.request.users) owner.request.controller.abort();
      if (error) reject(error);
      else resolve(profile!);
    };
    const cancel = () => finish(abortError());
    signal?.addEventListener("abort", cancel, { once: true });
    owner.promise.then((profile) => finish(undefined, profile), finish);
    if (signal?.aborted) cancel();
  });
}

async function loadRecords(
  ids: string[],
  signal: AbortSignal | undefined,
  refresh: boolean,
) {
  checkAbort(signal);
  if (ids.length > ACADEMIC_BATCH_SIZE || ids.some((id) => !/^\d+$/.test(id)))
    throw new Error("Invalid author ID or batch size");

  if (!refresh) {
    const reads = ids.filter(
      (id) => !pending.has(id) && !valid(memory.peek(id), id),
    );
    if (reads.length) {
      await Promise.all(
        reads.map(async (id) => {
          const disk = await localCache
            .get<Entry>("author_profile", recordKey(id))
            .catch(() => null);
          checkAbort(signal);
          if (
            !pending.has(id) &&
            !valid(memory.peek(id), id) &&
            valid(disk?.data, id)
          )
            memory.set(id, disk.data);
        }),
      );
      checkAbort(signal);
    }
  }
  // A sidebar request or forced refresh may have started during disk reads.
  // Recheck all IDs before synchronously claiming and subscribing to misses.
  const cached = new Map<string, InspireAuthorProfile>();
  const missing: string[] = [];
  for (const id of ids) {
    const owner = pending.get(id);
    if (owner && (!refresh || owner.refresh)) continue;
    const hit = !refresh ? memory.get(id) : undefined;
    if (valid(hit, id)) cached.set(id, hit.profile);
    else missing.push(id);
  }
  if (missing.length) startRequest(missing, refresh);
  const results = await Promise.allSettled(
    ids.map((id) => cached.get(id) ?? subscribe(id, pending.get(id)!, signal)),
  );
  checkAbort(signal);
  return results;
}

/** Exact-identity shared lookup. One consumer cancelling must not cancel another. */
export async function fetchAuthorRecord(
  recid: string,
  signal?: AbortSignal,
  refresh = false,
): Promise<InspireAuthorProfile> {
  const [result] = await loadRecords([recid], signal, refresh);
  if (result.status === "rejected") throw result.reason;
  return result.value;
}

/** Resolve up to 12 exact identities. Missing and failed IDs remain retryable. */
export async function fetchAuthorRecordBatch(
  recids: string[],
  signal: AbortSignal,
  refresh = false,
): Promise<Map<string, InspireAuthorProfile>> {
  const results = await loadRecords([...new Set(recids)], signal, refresh);
  const profiles = new Map<string, InspireAuthorProfile>();
  for (const result of results) {
    if (result.status === "fulfilled")
      profiles.set(result.value.recid, result.value);
  }
  return profiles;
}

export function clearAuthorRecordCache() {
  memory.clear();
  for (const task of pending.values()) task.request.controller.abort();
  pending.clear();
}
