import { INSPIRE_API_BASE } from "./constants";
import { inspireFetch } from "./rateLimiter";
import { localCache } from "./localCache";
import { LRUCache } from "./utils";
import {
  fetchAuthorRecord,
  fetchAuthorRecordBatch,
  retainAuthorRecord,
} from "./authorProfileRecords";
import type { InspireAuthorProfile } from "./types";
import { ACADEMIC_BATCH_SIZE } from "./academicTreeTypes";
import type {
  AcademicStudentsBatch,
  AcademicStudentsPage,
  AcademicTreeSource,
} from "./academicTreeTypes";

const TTL = 2 * 60 * 60 * 1000;
const PAGE_SIZE = 50;
type Entry = { data: AcademicStudentsPage; at: number };
const memory = new LRUCache<string, Entry>(200);
const pageKey = (id: string, page = 1) => `v4-students-${id}-${page}`;

export function checkAcademicAbort(signal: AbortSignal): void {
  if (signal.aborted)
    throw Object.assign(new Error("Aborted"), { name: "AbortError" });
}

async function request(
  url: string,
  signal: AbortSignal,
  refresh = false,
): Promise<unknown> {
  checkAcademicAbort(signal);
  const response = await inspireFetch(url, {
    signal,
    ...(refresh ? { cache: "no-store" as const } : {}),
  });
  checkAcademicAbort(signal);
  if (!response.ok) throw new Error(`INSPIRE HTTP ${response.status}`);
  return response.json();
}

async function cachedPage(
  key: string,
  signal: AbortSignal,
): Promise<AcademicStudentsPage | undefined> {
  checkAcademicAbort(signal);
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const local = await localCache
    .get<Entry>("academic_tree", key)
    .catch(() => null);
  checkAcademicAbort(signal);
  const latest = memory.get(key);
  if (latest && Date.now() - latest.at < TTL) return latest.data;
  if (local?.data && Date.now() - local.data.at < TTL) {
    memory.set(key, local.data);
    return local.data.data;
  }
}

function storePage(key: string, data: AcademicStudentsPage, refresh: boolean) {
  // An ordinary lookup started before a forced refresh must not undo it.
  const current = memory.peek(key);
  if (!refresh && current && Date.now() - current.at < TTL) return;
  const entry = { data, at: Date.now() };
  memory.set(key, entry);
  void localCache
    .set("academic_tree", key, entry, undefined, 1)
    .catch(() => {});
}

function profileFromRecord(value: unknown): InspireAuthorProfile {
  return treeProfile(retainAuthorRecord(value));
}

function treeProfile(shared: InspireAuthorProfile): InspireAuthorProfile {
  const profile = { ...shared };
  // The shared profile parser falls back to a historical position. Tree subtitles
  // explicitly describe current affiliations, so require INSPIRE's current flag.
  const current = profile.positions?.filter(
    (position) => position.current && position.institution,
  );
  profile.currentPosition = current?.length
    ? {
        institution: [
          ...new Set(current.map((position) => position.institution!)),
        ].join("; "),
      }
    : undefined;
  return profile;
}

function searchRows(value: unknown) {
  const status = value as {
    timed_out?: boolean;
    _shards?: { failed?: number };
  };
  if (status?.timed_out || status?._shards?.failed)
    throw new Error("Incomplete author search response");
  const hits = (
    value as {
      hits?: {
        hits?: unknown[];
        total?: number | { value?: number; relation?: string };
      };
    }
  )?.hits;
  const total =
    typeof hits?.total === "number" ? hits.total : hits?.total?.value;
  if (
    !Array.isArray(hits?.hits) ||
    typeof total !== "number" ||
    !Number.isSafeInteger(total) ||
    total < 0
  )
    throw new Error("Invalid author search response");
  return {
    rows: hits.hits,
    total,
    exact: typeof hits.total === "number" || hits.total?.relation === "eq",
  };
}

function studentSearch(
  ids: string[],
  page: number,
  signal: AbortSignal,
  refresh: boolean,
) {
  const term = ids.length === 1 ? ids[0] : `(${ids.join(" OR ")})`;
  const query = encodeURIComponent(`advisors.record.$ref:${term}`);
  return request(
    `${INSPIRE_API_BASE}/authors?q=${query}&size=${PAGE_SIZE}&page=${page}`,
    signal,
    refresh,
  );
}

async function fetchStudentPage(
  recid: string,
  page: number,
  signal: AbortSignal,
  refresh: boolean,
) {
  const data = await studentSearch([recid], page, signal, refresh);
  checkAcademicAbort(signal);
  const { rows, total, exact } = searchRows(data);
  if (
    !exact ||
    rows.length !==
      Math.min(PAGE_SIZE, Math.max(0, total - (page - 1) * PAGE_SIZE))
  )
    throw new Error("Incomplete students page");
  const result = {
    profiles: rows.map(profileFromRecord),
    total,
    hasMore: page * PAGE_SIZE < total,
  };
  storePage(pageKey(recid, page), result, refresh);
  return result;
}

/** Never split a partial union: even an apparently empty branch could be truncated. */
function splitStudents(data: unknown, ids: string[]) {
  const { rows, total, exact } = searchRows(data);
  if (!exact || total > PAGE_SIZE || rows.length !== total) return;
  const groups = new Map<string, InspireAuthorProfile[]>();
  for (const id of ids) groups.set(id, []);
  const seen = new Set<string>();
  for (const row of rows) {
    const profile = treeProfile(retainAuthorRecord(row, false));
    // Hidden links cannot be attributed to a branch from the public profile.
    // Fall back to the original queries so they cannot look like empty results.
    const raw = row as { metadata?: { advisors?: { hidden?: boolean }[] } };
    if (
      seen.has(profile.recid) ||
      raw.metadata?.advisors?.some((a) => a.hidden)
    )
      return;
    seen.add(profile.recid);
    // A shared student belongs in every matching branch, once per advisor
    // even when there are several degrees. The profile retains all degrees.
    const matches = new Set<string>();
    for (const advisor of profile.advisors ?? [])
      if (advisor.recid && groups.has(advisor.recid))
        matches.add(advisor.recid);
    if (!matches.size) return;
    for (const id of matches) groups.get(id)!.push(profile);
  }
  // Only complete, validated responses can seed the shared author cache.
  for (const row of rows) retainAuthorRecord(row);
  return groups;
}

async function firstPages(
  ids: string[],
  signal: AbortSignal,
  refresh: boolean,
): Promise<AcademicStudentsBatch> {
  checkAcademicAbort(signal);
  if (ids.length > ACADEMIC_BATCH_SIZE || ids.some((id) => !/^\d+$/.test(id)))
    throw new Error("Invalid students batch");
  const pages: AcademicStudentsBatch = new Map();
  const missing: string[] = [];
  for (const id of new Set(ids)) {
    const page = refresh ? undefined : await cachedPage(pageKey(id), signal);
    if (page) pages.set(id, page);
    else missing.push(id);
  }
  if (!missing.length) return pages;
  let data: unknown;
  try {
    if (missing.length === 1) {
      const id = missing[0];
      pages.set(id, await fetchStudentPage(id, 1, signal, refresh));
      return pages;
    }
    data = await studentSearch(missing, 1, signal, refresh);
  } catch {
    checkAcademicAbort(signal);
    // Do not fan out another dozen requests after a rate limit or outage.
    for (const id of missing) pages.set(id, null);
    return pages;
  }
  checkAcademicAbort(signal);
  let groups;
  try {
    groups = splitStudents(data, missing);
  } catch {
    // Malformed records must not poison unrelated branches or the cache.
    return pages;
  }
  for (const [id, profiles] of groups ?? []) {
    const page = { profiles, total: profiles.length, hasMore: false };
    storePage(pageKey(id), page, refresh);
    pages.set(id, page);
  }
  return pages;
}

function makeSource(refresh = false): AcademicTreeSource {
  return {
    async profile(recid, signal) {
      if (!/^\d+$/.test(recid)) throw new Error("Invalid author ID");
      return treeProfile(await fetchAuthorRecord(recid, signal, refresh));
    },
    async profilesBatch(ids, signal) {
      const profiles = await fetchAuthorRecordBatch(ids, signal, refresh);
      for (const [id, profile] of profiles)
        profiles.set(id, treeProfile(profile));
      return profiles;
    },
    studentsBatch: (ids, signal) => firstPages(ids, signal, refresh),
    async students(recid, page, signal): Promise<AcademicStudentsPage> {
      if (!/^\d+$/.test(recid) || !Number.isInteger(page) || page < 1)
        throw new Error("Invalid students query");
      const key = pageKey(recid, page);
      const hit = refresh ? undefined : await cachedPage(key, signal);
      return hit ?? fetchStudentPage(recid, page, signal, refresh);
    },
  };
}

export const academicTreeSource = makeSource();

/** Retain successful requests across retries, including retries of a forced refresh. */
export function createAcademicTreeSession(refresh = false): AcademicTreeSource {
  const source = refresh ? makeSource(true) : academicTreeSource;
  const completed = new LRUCache<string, unknown>(1000);
  const get = async <T>(
    key: string,
    signal: AbortSignal,
    request: () => Promise<T>,
  ): Promise<T> => {
    checkAcademicAbort(signal);
    const hit = completed.get(key);
    if (hit !== undefined) return hit as T;
    const value = await request();
    checkAcademicAbort(signal);
    completed.set(key, value);
    return value;
  };
  const getBatch = async <T>(
    ids: string[],
    signal: AbortSignal,
    key: (id: string) => string,
    request: (
      missing: string[],
      signal: AbortSignal,
    ) => Promise<Map<string, T>>,
  ) => {
    checkAcademicAbort(signal);
    const result = new Map<string, T>();
    for (const id of ids) {
      const hit = completed.get(key(id));
      if (hit !== undefined) result.set(id, hit as T);
    }
    const missing = ids.filter((id) => !result.has(id));
    if (!missing.length) return result;
    const fresh = await request(missing, signal);
    checkAcademicAbort(signal);
    for (const [id, value] of fresh) {
      if (value) completed.set(key(id), value);
      result.set(id, value);
    }
    return result;
  };
  return {
    hasProfile: (id) => completed.get(`profile:${id}`) !== undefined,
    hasStudentsPage: (id, page) =>
      completed.get(`students:${id}:${page}`) !== undefined,
    profile: (id, signal) =>
      get(`profile:${id}`, signal, () => source.profile(id, signal)),
    profilesBatch: (ids, signal) =>
      getBatch(ids, signal, (id) => `profile:${id}`, source.profilesBatch!),
    studentsBatch: (ids, signal) =>
      getBatch(ids, signal, (id) => `students:${id}:1`, source.studentsBatch!),
    students: (id, page, signal) =>
      get(`students:${id}:${page}`, signal, () =>
        source.students(id, page, signal),
      ),
  };
}

/** Return candidates for explicit selection; never resolve an ambiguous name to the first hit. */
export async function searchAcademicAuthors(
  query: string,
  signal: AbortSignal,
): Promise<InspireAuthorProfile[]> {
  if (!query.trim()) return [];
  const data = await request(
    `${INSPIRE_API_BASE}/authors?q=${encodeURIComponent(query.trim())}&size=20`,
    signal,
  );
  return searchRows(data).rows.map(profileFromRecord);
}
