import { INSPIRE_API_BASE } from "../../inspire/constants";
import { inspireFetch } from "../../inspire/rateLimiter";
import { LRUCache } from "../../inspire/utils";

const MAX_INSTITUTIONS = 40;
const cache = new LRUCache<string, InstitutionResults>(32);

interface Institution {
  control_number?: number;
  ICN?: string[];
  legacy_ICN?: string;
  institution_hierarchy?: { name?: string; acronym?: string }[];
  name_variants?: { value?: string }[];
  addresses?: { city?: string; country?: string }[];
}

interface InstitutionResults {
  total: number;
  candidates: Institution[];
}

export interface InstitutionChoice {
  id: number;
  name: string;
  label: string;
  location: string;
}

function words(value: string): string[] {
  return (
    value
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

function normalizedQuery(value: string): string {
  return /^(?:[a-z]\.)+[a-z]\.?$/i.test(value)
    ? value.replaceAll(".", "")
    : value;
}

function institutionNames(institution: Institution): string[] {
  return [institution.legacy_ICN, ...(institution.ICN ?? [])].filter(
    (name): name is string =>
      Boolean(name && name.trim().toLowerCase() !== "obsolete"),
  );
}

function matchesTokens(
  institution: Institution,
  tokens: string[],
  prefix = false,
): boolean {
  const names = [
    ...institutionNames(institution),
    ...(institution.institution_hierarchy?.flatMap(({ name, acronym }) => [
      name,
      acronym,
    ]) ?? []),
    ...(institution.name_variants?.map(({ value }) => value) ?? []),
    ...(institution.addresses?.flatMap(({ city, country }) => [
      city,
      country,
    ]) ?? []),
  ];
  const known = new Set(names.flatMap((name) => (name ? words(name) : [])));
  return tokens.every(
    (token, index) =>
      known.has(token) ||
      (prefix &&
        index === tokens.length - 1 &&
        [...known].some((name) => name.startsWith(token))),
  );
}

async function lookupInstitutions(
  query: string,
  signal?: AbortSignal,
): Promise<InstitutionResults> {
  const key = query.toLowerCase();
  const cached = cache.get(key);
  if (cached) return cached;
  const params = new URLSearchParams({
    q: query,
    size: String(MAX_INSTITUTIONS),
    fields:
      "control_number,legacy_ICN,ICN,institution_hierarchy,name_variants,addresses.city,addresses.country",
  });
  const response = await inspireFetch(
    `${INSPIRE_API_BASE}/institutions?${params}`,
    { signal },
  );
  if (!response.ok)
    throw new Error(`INSPIRE institutions: HTTP ${response.status}`);
  const { hits } = (await response.json()) as {
    hits?: { total: number; hits: { metadata?: Institution }[] };
  };
  if (!Number.isSafeInteger(hits?.total) || !Array.isArray(hits?.hits))
    throw new Error("Invalid INSPIRE institutions response");
  const result = {
    total: hits.total,
    candidates: hits.hits.flatMap((hit) =>
      hit.metadata ? [hit.metadata] : [],
    ),
  };
  cache.set(key, result);
  return result;
}

/** Match a selected institution by record rather than by its display name. */
export function affiliationRecordClause(
  id: number | undefined,
): string | undefined {
  if (typeof id === "number" && Number.isSafeInteger(id) && id > 0)
    return `authors.affiliations.record.$ref:${id}`;
}

export async function suggestAffiliations(
  value: string,
  signal?: AbortSignal,
): Promise<InstitutionChoice[]> {
  const query = normalizedQuery(value);
  const tokens = words(query);
  if (tokens.join("").length < 2 || /[*?]/.test(query)) return [];
  const exact = await lookupInstitutions(query, signal);
  let candidates = exact.candidates.filter((entry) =>
    matchesTokens(entry, tokens),
  );
  if (!candidates.length && !signal?.aborted) {
    const prefix = await lookupInstitutions(`${tokens.join(" ")}*`, signal);
    candidates = prefix.candidates.filter((entry) =>
      matchesTokens(entry, tokens, true),
    );
  }
  const seen = new Set<number>();
  return candidates.flatMap((entry) => {
    const id = entry.control_number;
    if (!id || !affiliationRecordClause(id) || seen.has(id)) return [];
    const label =
      entry.ICN?.find(
        (name) => name && name.trim().toLowerCase() !== "obsolete",
      ) ?? entry.legacy_ICN;
    if (!label) return [];
    seen.add(id);
    const name =
      entry.institution_hierarchy?.find((part) => part.name)?.name || label;
    const location = [
      ...new Set(
        entry.addresses
          ?.map(({ city, country }) =>
            [city, country].filter(Boolean).join(", "),
          )
          .filter(Boolean),
      ),
    ].join(" · ");
    return [{ id, name, label, location }];
  });
}

/** Match an acronym or name through the institution directory. Null means it needs refinement. */
export async function resolveAffiliation(
  value: string,
  signal?: AbortSignal,
): Promise<readonly string[] | null> {
  const query = normalizedQuery(value);
  const { candidates, total } = await lookupInstitutions(query, signal);
  const tokens = words(query);
  const joined = tokens.join(" ");
  const exact = candidates.filter((entry) =>
    institutionNames(entry).some((name) => words(name).join(" ") === joined),
  );
  if (!exact.length && total > candidates.length) return null;
  const matches = exact.length
    ? exact
    : candidates.filter((entry) => matchesTokens(entry, tokens));
  return [
    ...new Set(
      matches
        .map((entry) => {
          // The existing literature query uses the legacy ICN for free-form input.
          const legacy = entry.legacy_ICN?.trim();
          return legacy && legacy.toLowerCase() !== "obsolete"
            ? `aff:"${legacy.replaceAll('"', "”")}"`
            : affiliationRecordClause(entry.control_number);
        })
        .filter((clause) => clause !== undefined),
    ),
  ].sort();
}
