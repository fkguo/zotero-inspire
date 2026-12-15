import { INSPIRE_API_BASE } from "../constants";
import { inspireFetch } from "../rateLimiter";
import type { ChartBin } from "../types";
import { citationBinsFromCounts } from "./entryDistribution";

export interface InspireCitationSummary {
  matched: number;
  citeable: number;
  total: number;
  hIndex: number;
  average: number;
  bins: ChartBin[];
}

interface FacetBucket {
  key_as_string?: string;
  from?: number;
  doc_count?: number;
}

interface LiteratureFacets {
  timed_out?: boolean;
  _shards?: { failed?: number };
  hits?: { total?: { value?: number; relation?: string } };
  aggregations?: {
    earliest_date?: { buckets?: FacetBucket[] };
    citation_summary?: {
      "h-index"?: { value?: { all?: number } };
      citations?: {
        buckets?: {
          all?: {
            doc_count?: number;
            citations_count?: { value?: number };
            average_citations?: { value?: number | null };
            citation_buckets?: { buckets?: FacetBucket[] };
          };
        };
      };
    };
  };
}

async function readLiteratureFacets(
  query: string,
  signal: AbortSignal | undefined,
  suffix = "",
): Promise<LiteratureFacets> {
  const url = `${INSPIRE_API_BASE}/literature/facets?q=${encodeURIComponent(query)}${suffix}`;
  const response = await inspireFetch(url, { signal, background: true });
  if (!response.ok)
    throw new Error(`INSPIRE statistics: HTTP ${response.status}`);
  const data = (await response.json()) as LiteratureFacets | null;
  if (!data?.aggregations || data.timed_out || data._shards?.failed) {
    throw new Error("Incomplete INSPIRE statistics");
  }
  return data;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && Number.isSafeInteger(value);
}

export async function fetchInspireSearchYears(
  query: string,
  signal?: AbortSignal,
): Promise<ReadonlyMap<number, number>> {
  const data = await readLiteratureFacets(query, signal);
  const buckets = data.aggregations?.earliest_date?.buckets;
  if (!Array.isArray(buckets))
    throw new Error("Missing INSPIRE year distribution");
  const years = new Map<number, number>();
  for (const bucket of buckets) {
    const year = Number(bucket?.key_as_string);
    if (
      !Number.isInteger(year) ||
      year < 1 ||
      !isCount(bucket?.doc_count) ||
      years.has(year)
    ) {
      throw new Error("Invalid INSPIRE year distribution");
    }
    years.set(year, bucket.doc_count);
  }
  return years;
}

/** The same full-query citation summary used by the INSPIRE website. */
export async function fetchInspireSearchCitations(
  query: string,
  excludeSelf: boolean,
  signal?: AbortSignal,
): Promise<InspireCitationSummary> {
  const suffix = `&facet_name=citation-summary${excludeSelf ? "&exclude-self-citations=true" : ""}`;
  const data = await readLiteratureFacets(query, signal, suffix);
  const matched = data.hits?.total?.value;
  const summary = data.aggregations?.citation_summary;
  const all = summary?.citations?.buckets?.all;
  const citeable = all?.doc_count;
  const total = all?.citations_count?.value;
  const hIndex = summary?.["h-index"]?.value?.all;
  const average = all?.average_citations?.value ?? (citeable === 0 ? 0 : NaN);
  const buckets = all?.citation_buckets?.buckets;
  if (
    data.hits?.total?.relation !== "eq" ||
    !isCount(matched) ||
    !isCount(citeable) ||
    citeable > matched ||
    !isCount(total) ||
    !isCount(hIndex) ||
    hIndex > citeable ||
    typeof average !== "number" ||
    !Number.isFinite(average) ||
    average < 0 ||
    !Array.isArray(buckets)
  ) {
    throw new Error("Invalid INSPIRE citation summary");
  }
  const counts = new Map<number, number>();
  for (const { from, doc_count } of buckets) {
    if (!isCount(from) || !isCount(doc_count) || counts.has(from)) {
      throw new Error("Invalid INSPIRE citation distribution");
    }
    counts.set(from, doc_count);
  }
  const bins = citationBinsFromCounts(counts);
  if (
    bins.length !== counts.size ||
    bins.some(({ range }) => !range || !counts.has(range[0])) ||
    bins.reduce((sum, bin) => sum + bin.count, 0) !== citeable
  ) {
    throw new Error("Incomplete INSPIRE citation distribution");
  }
  return { matched, citeable, total, hIndex, average, bins };
}
