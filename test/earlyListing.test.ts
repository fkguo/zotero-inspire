import { describe, expect, it, vi } from "vitest";
import type { ArxivResponse } from "../src/modules/arxiv/arxivFetch";
import { EarlyListingService } from "../src/modules/arxiv/earlyListing";
import type { SpecDayListing } from "../src/modules/arxiv/listingTypes";
import { xmlDocument } from "./arxivFixtures";
import { VirtualClock } from "./virtualClock";

const OLD = "2026-12-07";
const EXPECTED = "2026-12-08";
const ID = "2612.08934";
const TOKEN = "cursor=x%3D%2B+next/";
const NS = "http://www.openarchives.org/OAI/2.0/";

function previous(spec: string): SpecDayListing {
  return {
    spec,
    date: OLD,
    source: "new",
    fetchedAt: Date.parse(OLD),
    total: 1,
    entries: [
      {
        id: "2612.08000",
        title: "Previously listed",
        authors: [],
        abstract: "",
        primaryCategory: spec,
        categories: [spec],
        section: "new",
      },
    ],
  };
}

function feed(list: string, next = ""): string {
  return `<OAI-PMH xmlns="${NS}"><ListRecords>${list}${
    next ? `<resumptionToken>${next}</resumptionToken>` : ""
  }</ListRecords></OAI-PMH>`;
}

function raw(
  id: string,
  submitted = "Sat, 05 Dec 2026 14:33:36 GMT",
  categories = "hep-ph hep-lat hep-th",
  otherVersions = "",
): string {
  return `<record><header><identifier>oai:arXiv.org:${id}</identifier>
    <datestamp>${EXPECTED}</datestamp></header><metadata>
    <arXivRaw xmlns="http://arxiv.org/OAI/arXivRaw/"><id>${id}</id>
    <version version="v1"><date>${submitted}</date></version>
    ${otherVersions}<categories>${categories}</categories></arXivRaw>
    </metadata></record>`;
}

function atom(entries: string): string {
  return `<feed xmlns="http://www.w3.org/2005/Atom"
    xmlns:arxiv="http://arxiv.org/schemas/atom">${entries}</feed>`;
}

function apiEntry(
  id = ID,
  options: { version?: number; category?: string; published?: string } = {},
): string {
  return `<entry><id>http://arxiv.org/abs/${id}v${options.version ?? 1}</id>
    <title>Analytic chiral two-loop representation</title>
    <author><name>Han-Xue Chen</name></author>
    <author><name>Ulf-G. Meißner</name></author>
    <summary>First line
    second line.</summary>
    <published>${options.published ?? "2026-12-05T14:33:36Z"}</published>
    <arxiv:primary_category term="hep-ph"/>
    <category term="hep-ph"/>
    <category term="${options.category ?? "hep-lat"}"/>
    </entry>`;
}

function setup(reply: (query: URLSearchParams) => string | number) {
  const clock = new VirtualClock(Date.parse("2026-12-08T09:20:00Z"));
  const request = vi.fn(async (url: string): Promise<ArxivResponse> => {
    const result = reply(new URL(url).searchParams);
    return typeof result === "number"
      ? { status: result, text: "", header: () => null }
      : { status: 200, text: result, header: () => null };
  });
  const service = new EarlyListingService({
    clock,
    scheduler: { request },
    parseXml: xmlDocument,
  });
  return { clock, request, service };
}

describe("early arXiv papers", () => {
  it("follows opaque pagination and screens out old v1 metadata, replacements and unrelated categories", async () => {
    const env = setup((query) => {
      if (query.get("resumptionToken") === TOKEN) return feed(raw(ID));
      if (query.has("id_list")) {
        return atom(
          [
            "2603.22423",
            "2612.08888",
            "2612.09000",
            "2612.09001",
            "2612.08000",
            ID,
          ]
            .map((id) => apiEntry(id))
            .join(""),
        );
      }
      return feed(
        raw("2603.22423", "Mon, 23 Mar 2026 18:01:04 GMT") +
          raw("2612.08888", "Thu, 03 Dec 2026 18:01:04 GMT") +
          raw(
            "2612.09000",
            undefined,
            "hep-ph",
            '<version version="v2"><date>Mon, 07 Dec 2026 08:00:00 GMT</date></version>',
          ) +
          raw("2612.09001", undefined, "cs.LG") +
          raw("2612.08000"),
        TOKEN,
      );
    });
    const result = await env.service.find(previous("hep-ph"), EXPECTED, {});
    expect(result).toEqual([
      expect.objectContaining({
        id: ID,
        earlyFor: EXPECTED,
        title: "Analytic chiral two-loop representation",
        section: "new",
        submitted: "2026-12-05T14:33:36Z",
        authors: [
          { display: "Han-Xue Chen", family: "Chen", given: "Han-Xue" },
          { display: "Ulf-G. Meißner", family: "Meißner", given: "Ulf-G." },
        ],
        abstract: "First line\n    second line.",
        version: 1,
      }),
    ]);
    expect(result[0].announceDate).toBeUndefined();
    const queries = env.request.mock.calls.map(
      ([url]) => new URL(url).searchParams,
    );
    expect(Object.fromEntries(queries[0])).toEqual({
      verb: "ListRecords",
      metadataPrefix: "arXivRaw",
      set: "physics:hep-ph",
      from: EXPECTED,
      until: EXPECTED,
    });
    expect(Object.fromEntries(queries[1])).toEqual({
      verb: "ListRecords",
      resumptionToken: TOKEN,
    });
    expect(queries[2].get("id_list")).toBe(`${ID}v1`);
    await env.service.find(previous("hep-ph"), EXPECTED, {});
    expect(env.request).toHaveBeenCalledTimes(3);
    await env.service.find(previous("hep-ph"), EXPECTED, { refresh: true });
    expect(env.request).toHaveBeenCalledTimes(6);
  });

  it("uses the archive's OAI set for cross-lists and skips a current issue", async () => {
    const env = setup((query) =>
      query.get("metadataPrefix") === "arXivRaw"
        ? feed(raw(ID, undefined, "hep-ph cs.LG"))
        : atom(apiEntry(ID, { category: "cs.LG" })),
    );
    const paper = previous("cs.LG");
    expect(
      await env.service.find({ ...paper, date: EXPECTED }, EXPECTED, {}),
    ).toEqual([]);
    expect(env.request).not.toHaveBeenCalled();
    expect(await env.service.find(paper, EXPECTED, {})).toEqual([
      expect.objectContaining({
        section: "cross",
        streams: [{ category: "cs.LG", section: "cross", position: 0 }],
      }),
    ]);
    expect(new URL(env.request.mock.calls[0][0]).searchParams.get("set")).toBe(
      "cs:cs:LG",
    );
  });

  it("rejects a newer version or conflicting submission time, and retries on the next open", async () => {
    let version = 2;
    let published = "2026-12-05T14:33:36Z";
    const env = setup((query) =>
      query.has("id_list")
        ? atom(apiEntry(ID, { version, published }))
        : feed(raw(ID)),
    );
    expect(await env.service.find(previous("hep-ph"), EXPECTED, {})).toEqual(
      [],
    );
    version = 1;
    published = "2026-12-06T14:33:36Z";
    expect(await env.service.find(previous("hep-ph"), EXPECTED, {})).toEqual(
      [],
    );
    published = "2026-12-05T14:33:36Z";
    expect(await env.service.find(previous("hep-ph"), EXPECTED, {})).toEqual([
      expect.objectContaining({ id: ID, version: 1 }),
    ]);
  });

  it("accepts noRecordsMatch and lets the next refresh try again after an HTTP failure", async () => {
    let unavailable = true;
    const env = setup(() =>
      unavailable
        ? 429
        : `<OAI-PMH xmlns="${NS}"><error code="noRecordsMatch">No records</error></OAI-PMH>`,
    );
    await expect(
      env.service.find(previous("hep-ph"), EXPECTED, {}),
    ).rejects.toThrow("429");
    unavailable = false;
    expect(await env.service.find(previous("hep-ph"), EXPECTED, {})).toEqual(
      [],
    );
    expect(env.request).toHaveBeenCalledTimes(2);
  });

  it("reports a version metadata fetch error separately from an empty result", async () => {
    const env = setup((query) => (query.has("id_list") ? 503 : feed(raw(ID))));
    await expect(
      env.service.find(previous("hep-ph"), EXPECTED, {}),
    ).rejects.toThrow("503");
  });
});
