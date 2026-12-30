import { describe, expect, it } from "vitest";
import { parseArxivAbstract } from "../src/modules/arxiv/arxivAbstract";
import { htmlDocument } from "./arxivFixtures";

const ID = "2609.10001";
const page = `
  <meta name="citation_arxiv_id" content="${ID}">
  <meta name="citation_title" content="New   title">
  <meta name="citation_abstract" content="A &amp; B">
  <meta name="citation_author" content="Di Vora, A.">
  <meta name="citation_author" content="The Example Collaboration">
  <meta name="citation_date" content="2026/09/01">
  <meta name="citation_online_date" content="2026/09/02">
  <meta name="citation_doi" content="10.1234/example">
  <div id="abs">
    <div class="authors"><span class="descriptor">Authors:</span>
      <a href="/search">A. Di Vora</a>, The <a href="/search">Example Collaboration</a>
    </div>
    <div class="arxividv"><a href="https://arxiv.org/abs/${ID}v2">arXiv:${ID}v2</a></div>
    <div class="subjects"><span class="primary-subject">Theory (hep-th)</span>; Physics (hep-ph)</div>
    <div class="arxivdoi"><a href="https://doi.org/10.48550/arXiv.${ID}">arXiv DOI</a></div>
    <div class="doi"><a data-doi="10.1234/example">Related DOI</a></div>
  </div>
  <div class="submission-history">
    <strong><a href="/abs/${ID}v1">[v1]</a></strong> Tue, 1 Sep 2026 09:40:12 UTC (200 KB)<br>
    <strong>[v2]</strong> Wed, 2 Sep 2026 11:32:00 UTC (300 KB)<br>
  </div>`;

describe("the latest version on an arXiv abstract page", () => {
  it("keeps the original submission date, current version, names, categories and journal DOI", () => {
    expect(parseArxivAbstract(htmlDocument(page), ID)).toEqual({
      id: ID,
      version: 2,
      title: "New title",
      abstract: "A & B",
      authors: ["A. Di Vora", "The Example Collaboration"],
      published: "2026-09-01T09:40:12Z",
      updated: "2026-09-02T11:32:00Z",
      primaryCategory: "hep-th",
      categories: ["hep-th", "hep-ph"],
      doi: "10.1234/example",
    });
  });

  it("accepts a single version with no journal DOI", () => {
    const doc = htmlDocument(page.replaceAll(`${ID}v2`, `${ID}v1`));
    doc.querySelector(".submission-history")!.innerHTML =
      "<strong>[v1]</strong> Tue, 1 Sep 2026 09:40:12 UTC";
    doc
      .querySelector('[name="citation_online_date"]')!
      .setAttribute("content", "2026/09/01");
    doc.querySelector('[name="citation_doi"]')!.remove();
    doc.querySelector(".doi")!.remove();
    const entry = parseArxivAbstract(doc, ID);
    expect(entry?.version).toBe(1);
    expect(entry?.updated).toBe(entry?.published);
    expect(entry?.doi).toBeUndefined();
  });

  it("rejects missing pages and other papers", () => {
    expect(
      parseArxivAbstract(htmlDocument("service unavailable"), ID),
    ).toBeNull();
    expect(parseArxivAbstract(htmlDocument(page), "2609.10002")).toBeNull();
  });

  it("keeps a complete byline longer than a listing page's 100 authors", () => {
    const doc = htmlDocument(page);
    const byline = doc.querySelector(".authors")!;
    for (let i = 3; i <= 150; i++) {
      const name = doc.createElement("meta");
      name.name = "citation_author";
      name.content = `Author${i}, A.`;
      doc.head.append(name);
      const link = doc.createElement("a");
      link.textContent = `A. Author${i}`;
      byline.append(", ", link);
    }
    const entry = parseArxivAbstract(doc, ID);
    expect(entry?.authors).toHaveLength(150);
    expect(entry?.authors[149]).toBe("A. Author150");
  });

  it.each([
    [`/abs/${ID}v2`, "/abs/2609.10002v2"],
    [`arXiv:${ID}v2`, `arXiv:${ID}v1`],
    ["[v2]", "[v3]"],
    ["[v2]", '<a href="/abs/2609.10001v2">[v2]</a>'],
    ["11:32:00", "25:32:00"],
    ["Tue, 1 Sep", "Wed, 1 Sep"],
    ["2026/09/02", "2026/09/03"],
    ["citation_author", "missing_author"],
    ["Di Vora, A.", "Different, A."],
    ["Collaboration</a>", "Collaboration</a> et al."],
    ["citation_title", "missing_title"],
    ["citation_abstract", "missing_abstract"],
    ["(hep-ph)", "(not a category)"],
    ['data-doi="10.1234/example"', 'data-doi="10.1234/other"'],
    ["10.1234/example", `10.48550/arXiv.${ID}`],
  ])("rejects conflicting or incomplete metadata (%s → %s)", (from, to) => {
    const invalid = htmlDocument(page.replaceAll(from, to));
    expect(parseArxivAbstract(invalid, ID)).toBeNull();
  });
});
