import { expect, it, vi } from "vitest";
import {
  buildEasySearchQuery,
  type EasySearchFields,
} from "../src/modules/arxiv/browser/inspireEasySearchQuery";
import { suggestAffiliations } from "../src/modules/arxiv/browser/inspireSearchAffiliation";
import { inspireFetch } from "../src/modules/inspire/rateLimiter";

vi.mock("../src/modules/inspire/rateLimiter", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  inspireFetch: vi.fn(),
}));

const empty: EasySearchFields = {
  author: "",
  title: "",
  citation: "",
  report: "",
  affiliation: "",
  collaboration: "",
  keywords: "",
  country: "",
  archive: "",
  eprint: "",
  topcite: "",
  rpp: "",
  journal: "",
  volumePage: "",
  published: "",
  dateMode: "",
  year: "",
};

it("resolves a cited paper and matches only the institution IDs in the selected country", async () => {
  const fetch = vi.mocked(inspireFetch);
  fetch.mockImplementation(async (url) => {
    const request = new URL(url);
    const q = request.searchParams.get("q");
    const ids = request.pathname.endsWith("/institutions")
      ? q === "addresses.country_code:CN"
        ? [900121, 900123, 901456]
        : []
      : q === 'j:"Phys.Rev.D,66,085002"'
        ? [583501]
        : [];
    return Response.json({
      hits: {
        total: ids.length,
        hits: ids.map((id) => ({ metadata: { control_number: id } })),
      },
    });
  });

  const result = await buildEasySearchQuery({
    ...empty,
    country: "CN",
    citation: "Phys.Rev.D,66,085002",
    archive: "hep-th",
    eprint: "9711200",
    title: "the gauge and field#",
    dateMode: "before",
    year: "2000",
  });
  expect(result).toHaveProperty("query");
  if (!("query" in result)) throw new Error("Missing query");
  expect(result.query).toContain("t:gauge and t:field*");
  expect(result.query).toContain("primarch:hep-th and eprint:hep-th/9711200");
  expect(result.query).toContain("date < 2000-01-01 and refersto:recid:583501");
  expect(result.filters?.country).toEqual({
    name: "CN",
    institutionIds: new Set(["900121", "900123", "901456"]),
  });

  await expect(
    buildEasySearchQuery({ ...empty, citation: "hep-th/9711200" }),
  ).resolves.toEqual({
    field: "citation",
    message: "arxiv-browser-easy-citation-unresolved",
  });
  await expect(
    buildEasySearchQuery({ ...empty, country: "ZZ" }),
  ).resolves.toEqual({
    field: "country",
    message: "arxiv-browser-easy-country-unresolved",
  });
});

it("requires a journal for volume and page and keeps a year-only query valid", async () => {
  await expect(
    buildEasySearchQuery({ ...empty, volumePage: "D66,085002" }),
  ).resolves.toEqual({
    field: "volumePage",
    message: "arxiv-browser-easy-invalid-volume-page",
  });
  await expect(
    buildEasySearchQuery({ ...empty, year: "2026" }),
  ).resolves.toEqual({ query: "date:2026" });
});

it("matches both indexed Nature journal spellings with the same volume and page", async () => {
  await expect(
    buildEasySearchQuery({
      ...empty,
      journal: "Nature Physics",
      volumePage: "9, 465",
      author: "a author",
    }),
  ).resolves.toEqual({
    query:
      'a a author and (j:"Nature Phys.,9,465" or j:"Nature Physics,9,465")',
  });
  await expect(
    buildEasySearchQuery({ ...empty, journal: "Nature Commun." }),
  ).resolves.toEqual({
    query: '(j:"Nature Commun." or j:"Nature Communications")',
  });
  await expect(
    buildEasySearchQuery({ ...empty, journal: "Physical Review Research" }),
  ).resolves.toEqual({ query: 'j:"Phys.Rev.Res."' });
});

it("expands institution acronyms to literature affiliations while respecting other fields", async () => {
  const fetch = vi.mocked(inspireFetch);
  const beijing = {
    legacy_ICN: "Beijing, Inst. High Energy Phys.",
    ICN: ["CAS, IHEP, Beijing"],
    institution_hierarchy: [{ acronym: "IHEP" }],
  };
  const serpukhov = { legacy_ICN: "Serpukhov, IHEP" };
  fetch.mockImplementation(async (url) => {
    const endpoint = new URL(url);
    expect(endpoint.pathname).toBe("/api/institutions");
    const query = endpoint.searchParams.get("q");
    const candidates =
      query === "IHEP Beijing"
        ? [beijing]
        : [beijing, serpukhov, { legacy_ICN: "Another institution" }];
    return Response.json({
      hits: {
        total: candidates.length,
        hits: candidates.map((metadata) => ({ metadata })),
      },
    });
  });
  await expect(
    buildEasySearchQuery({
      ...empty,
      affiliation: "I.H.E.P.",
      author: "f k guo",
      year: "2024",
    }),
  ).resolves.toEqual({
    query:
      'a f k guo and date:2024 and (aff:"Beijing, Inst. High Energy Phys." or aff:"Serpukhov, IHEP")',
  });
  await expect(
    buildEasySearchQuery({
      ...empty,
      affiliation: "IHEP Beijing",
    }),
  ).resolves.toEqual({ query: 'aff:"Beijing, Inst. High Energy Phys."' });
});

it("keeps exact institution names and requests refinement instead of truncating broad matches", async () => {
  const fetch = vi.mocked(inspireFetch);
  fetch.mockImplementation(async (url) => {
    const query = new URL(url).searchParams.get("q");
    const candidates =
      query === "CERN"
        ? [
            { legacy_ICN: "CERN", ICN: ["CERN, Geneva"] },
            { legacy_ICN: "UCT-CERN Res. Ctr." },
          ]
        : [];
    return Response.json({
      hits: {
        total: query === "University" ? 500 : candidates.length,
        hits: candidates.map((metadata) => ({ metadata })),
      },
    });
  });
  await expect(
    buildEasySearchQuery({
      ...empty,
      affiliation: "CERN",
    }),
  ).resolves.toEqual({ query: 'aff:"CERN"' });
  await expect(
    buildEasySearchQuery({
      ...empty,
      affiliation: "University",
    }),
  ).resolves.toEqual({
    field: "affiliation",
    message: "arxiv-browser-easy-affiliation-refine",
  });
  await expect(
    buildEasySearchQuery({
      ...empty,
      affiliation: "An unlisted institute",
    }),
  ).resolves.toEqual({ query: "aff An unlisted institute" });
});

it("suggests institution records for incomplete acronyms and searches the chosen record directly", async () => {
  const fetch = vi.mocked(inspireFetch);
  fetch.mockClear();
  fetch.mockImplementation(async (url) => {
    const query = new URL(url).searchParams.get("q");
    const institutions =
      query === "iht*"
        ? [
            {
              control_number: 900123,
              ICN: ["IHTP, Test City"],
              institution_hierarchy: [
                { name: "Institute of Theoretical Physics", acronym: "IHTP" },
              ],
              addresses: [{ city: "Test City", country: "Test Country" }],
            },
          ]
        : [];
    return Response.json({
      hits: {
        total: institutions.length,
        hits: institutions.map((metadata) => ({ metadata })),
      },
    });
  });
  await expect(suggestAffiliations("IHT")).resolves.toEqual([
    {
      id: 900123,
      name: "Institute of Theoretical Physics",
      label: "IHTP, Test City",
      location: "Test City, Test Country",
    },
  ]);
  expect(fetch).toHaveBeenCalledTimes(2);
  await expect(
    buildEasySearchQuery({
      ...empty,
      affiliation: "IHTP, Test City",
      affiliationId: 900123,
      author: "a smith",
    }),
  ).resolves.toEqual({
    query: "a a smith and authors.affiliations.record.$ref:900123",
  });
  expect(fetch).toHaveBeenCalledTimes(2);
});
