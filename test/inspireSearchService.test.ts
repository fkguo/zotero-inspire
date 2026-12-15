import { afterEach, expect, it, vi } from "vitest";
import {
  fetchInspireSearch,
  fetchInspireSearchPage,
} from "../src/modules/inspire/panel/SearchService";
import {
  fetchInspireSearchCitations,
  fetchInspireSearchYears,
} from "../src/modules/inspire/panel/SearchStatistics";
import { inspireFetch } from "../src/modules/inspire/rateLimiter";
import { enrichPublicationStatus } from "../src/modules/inspire/publicationStatus";
import type { InspireReferenceEntry } from "../src/modules/inspire/types";

vi.mock("../src/modules/inspire/rateLimiter", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  inspireFetch: vi.fn(),
}));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("backfills only missing publication flags in older sidebar caches", async () => {
  const original = { id: "older", recid: "1" } as InspireReferenceEntry;
  const duplicate = { id: "duplicate", recid: "1" } as InspireReferenceEntry;
  const known = {
    id: "known",
    recid: "2",
    refereed: false,
    citeable: true,
  } as InspireReferenceEntry;
  const missing = { id: "missing", recid: "3" } as InspireReferenceEntry;
  vi.mocked(inspireFetch).mockResolvedValueOnce(
    Response.json({
      hits: {
        hits: [
          { metadata: { control_number: 1, refereed: true, citeable: true } },
        ],
      },
    }),
  );
  const { signal } = new AbortController();
  await enrichPublicationStatus([original, duplicate, known, missing], signal);
  const [[url, options]] = vi.mocked(inspireFetch).mock.calls;
  const params = new URL(url).searchParams;
  expect(params.get("q")).toBe("recid:1 OR recid:3");
  expect(params.get("fields")).toBe("control_number,refereed,citeable");
  expect(options).toEqual({ signal, background: true });
  expect(original).toMatchObject({ refereed: true, citeable: true });
  expect(duplicate).toMatchObject({ refereed: true, citeable: true });
  expect(known).toMatchObject({ refereed: false, citeable: true });
  expect(missing).toMatchObject({ refereed: false, citeable: false });
});

it("reads whole-query INSPIRE facets beyond the literature page limit", async () => {
  const query = "t:physics";
  const { signal } = new AbortController();
  const minima = [0, 1, 10, 50, 100, 250, 500];
  vi.mocked(inspireFetch)
    .mockResolvedValueOnce(
      Response.json({
        aggregations: {
          earliest_date: {
            buckets: [{ key_as_string: "2026", doc_count: 43500 }],
          },
        },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        hits: { total: { value: 43500, relation: "eq" } },
        aggregations: {
          citation_summary: {
            "h-index": { value: { all: 60 } },
            citations: {
              buckets: {
                all: {
                  doc_count: 42000,
                  citations_count: { value: 126000 },
                  average_citations: { value: 3 },
                  citation_buckets: {
                    buckets: minima.map((from) => ({
                      from,
                      doc_count: from === 0 ? 41000 : from === 500 ? 1000 : 0,
                    })),
                  },
                },
              },
            },
          },
        },
      }),
    );
  await expect(fetchInspireSearchYears(query, signal)).resolves.toEqual(
    new Map([[2026, 43500]]),
  );
  const summary = await fetchInspireSearchCitations(query, true, signal);
  expect(summary).toMatchObject({
    matched: 43500,
    citeable: 42000,
    total: 126000,
    hIndex: 60,
    average: 3,
  });
  expect(summary.bins.at(-1)).toMatchObject({ key: "500+", count: 1000 });
  const [year, citations] = vi
    .mocked(inspireFetch)
    .mock.calls.map(([url, options]) => {
      expect(options).toEqual({ background: true, signal });
      const request = new URL(url);
      expect(request.pathname).toBe("/api/literature/facets");
      expect(request.searchParams.get("q")).toBe(query);
      expect(request.searchParams.has("page")).toBe(false);
      return request.searchParams;
    });
  expect(year.has("facet_name")).toBe(false);
  expect(citations.get("facet_name")).toBe("citation-summary");
  expect(citations.has("exclude-self-citations")).toBe(true);
});

it("rejects whole-query statistics for a partial INSPIRE response", async () => {
  vi.mocked(inspireFetch).mockResolvedValueOnce(
    Response.json({
      _shards: { failed: 1 },
      aggregations: { earliest_date: { buckets: [] } },
    }),
  );
  await expect(fetchInspireSearchYears("t:physics")).rejects.toThrow(
    "Incomplete INSPIRE statistics",
  );
});

it("requests only the requested browser page and returns INSPIRE's total", async () => {
  vi.stubGlobal("Zotero", { debug: vi.fn(), Prefs: { get: () => undefined } });
  vi.stubGlobal("addon", { data: {} });
  const { signal } = new AbortController();
  vi.mocked(inspireFetch).mockResolvedValue(
    Response.json({
      hits: { total: 298, hits: [{ metadata: { control_number: 26 } }] },
    }),
  );
  const result = await fetchInspireSearchPage({
    query: "a f k guo",
    sort: "mostrecent",
    page: 2,
    signal,
  });
  expect(result.total).toBe(298);
  expect(result.entries.map((entry) => entry.recid)).toEqual(["26"]);
  expect(inspireFetch).toHaveBeenCalledTimes(1);
  const [[url, options]] = vi.mocked(inspireFetch).mock.calls;
  const params = new URL(url).searchParams;
  expect([
    params.get("q"),
    params.get("sort"),
    params.get("size"),
    params.get("page"),
  ]).toEqual(["a f k guo", "mostrecent", "25", "2"]);
  expect(options?.signal).toBe(signal);
});

it("uses the same bulk search and reports failed pages to the browser", async () => {
  const query = "a f k guo and t:analytic";
  const sort = "mostcited";
  const { signal } = new AbortController();
  vi.stubGlobal("Zotero", { debug: vi.fn(), Prefs: { get: () => undefined } });
  vi.stubGlobal("addon", { data: {} });
  vi.mocked(inspireFetch).mockImplementation(async (url) => {
    const page = Number(new URL(url).searchParams.get("page"));
    if (page === 2) return new Response(null, { status: 503 });
    return Response.json({
      hits: {
        total: 501,
        hits: [
          {
            metadata: {
              control_number: page,
              titles: [{ title: `Paper ${page}` }],
            },
          },
        ],
      },
    });
  });
  const progress: string[][] = [];
  const sidebar = await fetchInspireSearch({
    query,
    sort,
    signal,
    onProgress(entries) {
      progress.push(entries.map((entry) => entry.recid ?? ""));
    },
  });
  expect(sidebar.map((entry) => entry.recid)).toEqual(["1", "3"]);
  expect(progress).toEqual([["1"], ["1", "3"]]);
  await expect(
    fetchInspireSearch({ query, sort, signal, requireComplete: true }),
  ).rejects.toThrow("HTTP 503");
  const requests = vi.mocked(inspireFetch).mock.calls.map(([url, options]) => {
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/api/literature");
    expect(parsed.searchParams.get("q")).toBe(query);
    expect(parsed.searchParams.get("sort")).toBe(sort);
    expect(options?.signal).toBe(signal);
    return parsed.searchParams;
  });
  expect(
    requests.map((params) => [params.get("size"), params.get("page")]),
  ).toEqual(
    [...Array(2)].flatMap(() => [
      ["250", "1"],
      ["250", "2"],
      ["250", "3"],
    ]),
  );
});

it("filters an INSPIRE page by linked author institutions before mapping rows", async () => {
  vi.stubGlobal("Zotero", { debug: vi.fn(), Prefs: { get: () => undefined } });
  vi.stubGlobal("addon", { data: {} });
  vi.mocked(inspireFetch).mockResolvedValue(
    Response.json({
      hits: {
        total: 2,
        hits: [900121, 900122].map((institution, index) => ({
          metadata: {
            control_number: index + 1,
            titles: [{ title: "Title" }],
            authors: [
              {
                full_name: "A. Author",
                affiliations: [
                  {
                    record: {
                      $ref: `https://inspirehep.net/api/institutions/${institution}`,
                    },
                  },
                ],
              },
            ],
          },
        })),
      },
    }),
  );
  const entries = await fetchInspireSearch({
    query: "t:gauge",
    sort: "mostrecent",
    filters: { institutionIds: new Set(["900122"]) },
    onProgress(loaded, total, scanned) {
      expect(loaded).toHaveLength(1);
      expect([total, scanned]).toEqual([2, 2]);
    },
  });
  expect(entries.map((entry) => entry.recid)).toEqual(["2"]);
  const request = new URL(vi.mocked(inspireFetch).mock.calls[0][0]);
  expect(request.searchParams.get("fields")).toContain(
    "authors.affiliations.record",
  );
});

it("matches RPP by membership in the edition's measurement references", async () => {
  vi.stubGlobal("Zotero", { debug: vi.fn(), Prefs: { get: () => undefined } });
  vi.stubGlobal("addon", { data: {} });
  vi.mocked(inspireFetch).mockResolvedValue(
    Response.json({
      hits: {
        total: 2,
        hits: [451647, 667864].map((id) => ({
          metadata: { control_number: id, titles: [{ title: "Title" }] },
        })),
      },
    }),
  );
  const entries = await fetchInspireSearch({
    query: "cn:babar or t:gravity",
    sort: "mostrecent",
    filters: { rpp: true },
  });
  expect(entries.map((entry) => entry.recid)).toEqual(["667864"]);
  const url = new URL(vi.mocked(inspireFetch).mock.calls[0][0]);
  expect(url.searchParams.get("q")).toMatch(
    /^\(cn:babar or t:gravity\) and recid <= \d+$/,
  );
});
