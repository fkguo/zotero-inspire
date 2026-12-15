// ─────────────────────────────────────────────────────────────────────────────
// INSPIRE literature search for the References panel and the browser.
//
// Responsibilities:
// - Fetch search results from INSPIRE API with pagination
// - Build entry objects from search hit results
// - Progress reporting during multi-page fetches
//
// NOT responsible for:
// - Cache management (searchCache owned by controller)
// - UI updates (rendering, status messages)
// - State management (currentSearchQuery, allEntries)
// - Abort controller management
// ─────────────────────────────────────────────────────────────────────────────

import { cleanMathTitle } from "../../../utils/mathTitle";
import {
  edition as RPP_EDITION,
  recids as rppReferenceIds,
} from "../data/rppReferences.json";
import {
  INSPIRE_API_BASE,
  INSPIRE_LITERATURE_URL,
  CITED_BY_PAGE_SIZE,
  CITED_BY_MAX_RESULTS,
  CITED_BY_PARALLEL_BATCH_SIZE,
  API_FIELDS_LIST_DISPLAY,
  type InspireReferenceEntry,
  type InspireSortOption,
  type InspireLiteratureSearchResponse,
  inspireFetch,
  buildFieldsParam,
  getCachedStrings,
  formatAuthors,
  extractAuthorNamesLimited,
  extractAuthorSearchInfos,
  splitPublicationInfo,
  buildPublicationSummary,
  buildFallbackUrlFromMetadata,
  extractArxivFromMetadata,
  buildDisplayText,
} from "../index";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Progress callback for search fetching.
 * Called after each page/batch is processed.
 */
export type SearchProgressCallback = (
  entries: InspireReferenceEntry[],
  total: number | null,
  scanned?: number,
) => void;

/**
 * Options for search fetching.
 */
export interface SearchFetchOptions {
  /** Search query string */
  query: string;
  /** Sort option */
  sort: InspireSortOption;
  /** Abort signal for cancellation */
  signal?: AbortSignal;
  /** Progress callback */
  onProgress?: SearchProgressCallback;
  filters?: InspireSearchFilters;
  /** Report a failed page to callers that display statistics for the loaded set. */
  requireComplete?: boolean;
}

export { RPP_EDITION };
export const INSPIRE_SEARCH_PAGE_SIZE = 25;
const rppRecids = new Set(rppReferenceIds);
const lastRppRecid = rppReferenceIds[rppReferenceIds.length - 1];

export interface InspireSearchFilters {
  institutionIds?: ReadonlySet<string>;
  rpp?: boolean;
}

type SearchRequest = Pick<SearchFetchOptions, "query" | "sort" | "signal">;

function requestSearchPage(
  { query, sort, signal }: SearchRequest,
  page: number,
  size: number,
  fields = API_FIELDS_LIST_DISPLAY,
): Promise<Response> {
  const url = `${INSPIRE_API_BASE}/literature?q=${encodeURIComponent(query)}&size=${size}&page=${page}&sort=${sort}${buildFieldsParam(fields)}`;
  return inspireFetch(url, signal ? { signal } : undefined);
}

async function readSearchPage(response: Response) {
  const payload =
    (await response.json()) as unknown as InspireLiteratureSearchResponse | null;
  const hits = payload?.hits;
  return {
    total: hits?.total,
    hits: Array.isArray(hits?.hits) ? hits.hits : undefined,
  };
}

export interface InspireSearchPage {
  entries: InspireReferenceEntry[];
  total: number;
}

/** Read one page in the same sort order as the INSPIRE website. */
export async function fetchInspireSearchPage({
  page,
  ...request
}: SearchRequest & { page: number }): Promise<InspireSearchPage> {
  const response = await requestSearchPage(
    request,
    page,
    INSPIRE_SEARCH_PAGE_SIZE,
  );
  if (!response.ok) throw new Error(`Search failed: HTTP ${response.status}`);
  const { total, hits } = await readSearchPage(response);
  if (
    total === undefined ||
    !Number.isSafeInteger(total) ||
    total < 0 ||
    !hits
  ) {
    throw new Error("Invalid INSPIRE search page");
  }
  const strings = getCachedStrings();
  return {
    total,
    entries: hits.map((hit, index) =>
      buildEntryFromSearchHit(hit, index, strings),
    ),
  };
}

/** Resolve an identifier only when it names exactly one literature record. */
export async function searchUniqueInspireRecid(
  query: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const response = await requestSearchPage(
    { query, sort: "mostrecent", signal },
    1,
    2,
    "control_number",
  );
  if (!response.ok) throw new Error(`INSPIRE search: HTTP ${response.status}`);
  const { total, hits } = await readSearchPage(response);
  const recid = String(hits?.[0]?.metadata?.control_number ?? "");
  return total === 1 && /^\d+$/.test(recid) ? recid : null;
}

/** Match a linked institution or the RPP edition, using the same search hits. */
function matchesSearchFilters(
  hit: InspireLiteratureSearchResponse["hits"]["hits"][number],
  filters: InspireSearchFilters,
): boolean {
  const institutionIds = filters.institutionIds;
  if (filters.rpp && !rppRecids.has(Number(hit?.metadata?.control_number))) {
    return false;
  }
  return (
    !institutionIds ||
    Boolean(
      hit?.metadata?.authors?.some((author) =>
        author.affiliations?.some((affiliation) => {
          const id = affiliation.record?.$ref?.match(
            /\/institutions\/(\d+)$/,
          )?.[1];
          return id !== undefined && institutionIds.has(id);
        }),
      ),
    )
  );
}

/**
 * Fetch search results from INSPIRE API with pagination support.
 *
 * Features:
 * - Fetches first page to get total count
 * - Fetches remaining pages in parallel batches
 * - Reports progress after each batch
 * - Respects abort signal for cancellation
 *
 * @param options - Search options
 * @returns Array of reference entries
 */
export async function fetchInspireSearch(
  options: SearchFetchOptions,
): Promise<InspireReferenceEntry[]> {
  const { signal, onProgress, filters, requireComplete, query } = options;
  const entries: InspireReferenceEntry[] = [];
  const request = filters?.rpp
    ? {
        ...options,
        query:
          query === "*"
            ? `recid <= ${lastRppRecid}`
            : `(${query}) and recid <= ${lastRppRecid}`,
      }
    : options;
  const fields = filters?.institutionIds
    ? `${API_FIELDS_LIST_DISPLAY},authors.affiliations.record`
    : API_FIELDS_LIST_DISPLAY;
  const seen = new Set<string>();
  let scanned = 0;
  async function readPage(page: number) {
    const response = await requestSearchPage(
      request,
      page,
      CITED_BY_PAGE_SIZE,
      fields,
    ).catch((error: unknown) => {
      if (page === 1 || requireComplete) throw error;
      return null;
    });
    if (!response) return { total: undefined, hits: undefined };
    if (!response.ok) {
      if (page === 1 || requireComplete)
        throw new Error(`Search failed: HTTP ${response.status}`);
      return { total: undefined, hits: undefined };
    }
    const result = await readSearchPage(response);
    if (
      requireComplete &&
      (result.total === undefined ||
        result.total < 0 ||
        !Number.isSafeInteger(result.total) ||
        !result.hits)
    ) {
      throw new Error("Invalid INSPIRE search page");
    }
    return result;
  }

  function append(
    hits: NonNullable<Awaited<ReturnType<typeof readSearchPage>>["hits"]>,
  ) {
    const strings = getCachedStrings();
    scanned += hits.length;
    for (const hit of hits) {
      if (signal?.aborted) break;
      if (filters && !matchesSearchFilters(hit, filters)) continue;
      if (requireComplete) {
        const id = String(hit?.metadata?.control_number ?? "");
        if (!/^\d+$/.test(id) || seen.has(id)) continue;
        seen.add(id);
      }
      entries.push(buildEntryFromSearchHit(hit, entries.length, strings));
    }
  }

  const { total: totalHits = 0, hits: firstHits = [] } = await readPage(
    1,
  ).catch((err) => {
    Zotero.debug(`[SearchService] First page failed: ${err}`);
    throw err instanceof Error ? err : new Error(String(err));
  });
  if (!totalHits) return [];
  append(firstHits);
  onProgress?.(entries, totalHits, scanned);

  const totalPages = Math.ceil(
    Math.min(totalHits, CITED_BY_MAX_RESULTS) / CITED_BY_PAGE_SIZE,
  );
  for (
    let start = 2;
    start <= totalPages;
    start += CITED_BY_PARALLEL_BATCH_SIZE
  ) {
    if (signal?.aborted) break;
    const pageCount = Math.min(
      CITED_BY_PARALLEL_BATCH_SIZE,
      totalPages - start + 1,
    );
    const pages = await Promise.all(
      Array.from({ length: pageCount }, (_, i) => readPage(start + i)),
    );
    for (const page of pages) {
      if (page.hits?.length) append(page.hits);
    }
    if (!signal?.aborted) onProgress?.(entries, totalHits, scanned);
  }

  return entries;
}

/**
 * Build an entry from a search hit result.
 *
 * @param hit - Raw hit object from INSPIRE API
 * @param index - Index for generating unique ID
 * @param strings - Cached localized strings
 * @returns Reference entry object
 */
export function buildEntryFromSearchHit(
  hit: unknown,
  index: number,
  strings: ReturnType<typeof getCachedStrings>,
): InspireReferenceEntry {
  const meta = (hit as { metadata?: unknown })?.metadata || hit;
  const metaObj = meta as Record<string, unknown>;

  const recid = String(metaObj?.control_number ?? "");
  const rawTitle =
    ((metaObj?.titles as { title?: string }[])?.[0]?.title as string) ||
    undefined;
  const cleanedTitle = cleanMathTitle(rawTitle);
  const title = cleanedTitle || strings.noTitle;
  const authors = (metaObj?.authors as unknown[]) ?? [];

  const { primary: publicationInfo, errata } = splitPublicationInfo(
    metaObj?.publication_info as unknown[],
  );
  const arxivDetails = extractArxivFromMetadata(metaObj);
  const earliestDate = (metaObj?.earliest_date as string) ?? "";
  const year = earliestDate
    ? earliestDate.slice(0, 4)
    : (publicationInfo?.year ?? "");

  const citationCount =
    typeof metaObj?.citation_count === "number"
      ? (metaObj.citation_count as number)
      : undefined;
  const citationCountWithoutSelf =
    typeof metaObj?.citation_count_without_self_citations === "number"
      ? (metaObj.citation_count_without_self_citations as number)
      : typeof metaObj?.citation_count_wo_self_citations === "number"
        ? (metaObj.citation_count_wo_self_citations as number)
        : undefined;

  const { names: authorNames, total: totalAuthors } = extractAuthorNamesLimited(
    authors,
    3,
  );
  const authorText = formatAuthors(authorNames, totalAuthors);
  const fallbackYear = year || undefined;
  const summary = buildPublicationSummary(
    publicationInfo,
    arxivDetails,
    fallbackYear,
    errata,
  );

  const inspireUrl = recid ? `${INSPIRE_LITERATURE_URL}/${recid}` : "";
  const fallbackUrl = buildFallbackUrlFromMetadata(metaObj, arxivDetails);

  // Extract primary DOI from metadata
  const dois = metaObj?.dois as Array<string | { value?: string }> | undefined;
  const doi =
    Array.isArray(dois) && dois.length
      ? typeof dois[0] === "string"
        ? dois[0]
        : dois[0]?.value
      : undefined;

  const entry: InspireReferenceEntry = {
    id: `search-${index}-${recid || Date.now()}`,
    recid,
    refereed: metaObj.refereed === true,
    citeable: metaObj.citeable === true,
    title,
    titleOriginal: cleanedTitle,
    authors: authorNames,
    totalAuthors,
    authorSearchInfos: extractAuthorSearchInfos(authors, 3),
    authorText,
    displayText: "",
    year: year || strings.yearUnknown,
    summary,
    citationCount,
    citationCountWithoutSelf,
    inspireUrl,
    fallbackUrl,
    searchText: "",
    localItemID: undefined,
    publicationInfo,
    publicationInfoErrata: errata,
    arxivDetails,
    doi,
    documentType: Array.isArray(metaObj?.document_type)
      ? (metaObj.document_type as string[])
      : undefined,
  };

  // Build displayText for proper filtering
  entry.displayText = buildDisplayText(entry);
  // Defer searchText calculation for better initial load performance
  entry.searchText = "";

  return entry;
}
