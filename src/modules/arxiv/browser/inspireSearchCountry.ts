import { INSPIRE_API_BASE } from "../../inspire/constants";
import { inspireFetch } from "../../inspire/rateLimiter";
import { LRUCache } from "../../inspire/utils";

const PAGE_SIZE = 250;
const cache = new LRUCache<string, ReadonlySet<string>>(8);

export interface EasySearchCountry {
  name: string;
  institutionIds: ReadonlySet<string>;
}

/** Resolve the country against the institution records linked to literature. */
export async function countryInstitutions(
  country: string,
  signal?: AbortSignal,
): Promise<ReadonlySet<string> | null> {
  const key = country.toLowerCase();
  const cached = cache.get(key);
  if (cached) return cached;
  const query = /^[a-z]{2}$/i.test(country)
    ? `addresses.country_code:${country.toUpperCase()}`
    : `addresses.country:"${country.replaceAll('"', "")}"`;
  const ids = new Set<string>();
  const readPage = async (page: number) => {
    const params = new URLSearchParams({
      q: query,
      fields: "control_number",
      page: String(page),
      size: String(PAGE_SIZE),
    });
    const response = await inspireFetch(
      `${INSPIRE_API_BASE}/institutions?${params}`,
      { signal },
    );
    if (!response.ok)
      throw new Error(`INSPIRE institutions: HTTP ${response.status}`);
    const data = (await response.json()) as unknown as {
      hits?: {
        total?: number;
        hits?: { metadata?: { control_number?: number } }[];
      };
    };
    const hits = data?.hits;
    if (
      !hits ||
      !Number.isSafeInteger(hits.total) ||
      !Array.isArray(hits.hits)
    ) {
      throw new Error("Invalid INSPIRE institutions response");
    }
    for (const hit of hits.hits) {
      const recid = String(hit?.metadata?.control_number ?? "");
      if (/^\d+$/.test(recid)) ids.add(recid);
    }
    return hits.total as number;
  };
  const total = await readPage(1);
  if (!total) return null;
  const pages = Math.ceil(total / PAGE_SIZE);
  for (let page = 2; page <= pages; page += 3) {
    await Promise.all(
      Array.from({ length: Math.min(3, pages - page + 1) }, (_, i) =>
        readPage(page + i),
      ),
    );
  }
  if (ids.size !== total)
    throw new Error("Incomplete INSPIRE institutions results");

  cache.set(key, ids);
  return ids;
}
