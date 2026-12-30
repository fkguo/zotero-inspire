import type { ArxivApiEntry, ArxivApiFailureReason } from "./arxivApi";
import { parseListingDate } from "./arxivDates";
import {
  ARXIV_WEB_HOST,
  ArxivFetchError,
  getArxivWebScheduler,
} from "./arxivFetch";
import { parseArxivId } from "./arxivId";
import { ListingParseError, parseCategories } from "./listingParser";

function text(node: Node | null): string {
  return (node?.textContent ?? "").replace(/\s+/g, " ").trim();
}

/** The current version has no link in the history. An old version's page
 * shows the same history, but with a different version unlinked. */
function submissions(doc: Document, version: number): string[] | null {
  const labels = doc.querySelectorAll(".submission-history strong");
  if (labels.length !== version) return null;
  const dates: string[] = [];
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i];
    if (text(label) !== `[v${i + 1}]`) return null;
    if (i === version - 1 && label.querySelector("a")) return null;
    const match = text(label.nextSibling).match(
      /^([A-Za-z]+, \d{1,2} [A-Za-z]+ \d{4}) ((?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d) UTC\b/,
    );
    const day = match && parseListingDate(match[1]);
    if (!match || !day) return null;
    const date = `${day}T${match[2]}Z`;
    if (i && date < dates[i - 1]) return null;
    dates.push(date);
  }
  return dates;
}

function pageAuthors(doc: Document): string[] | null {
  const byline = doc.querySelector("#abs .authors");
  if (
    !byline ||
    /\bet al\b|…|\.{3}|\band \d+ (?:more|others?|additional)/i.test(
      text(byline),
    )
  )
    return null;
  const links = byline.querySelectorAll("a");
  const names = doc.querySelectorAll('meta[name="citation_author"]');
  if (!links.length || links.length !== names.length) return null;
  const authors: string[] = [];
  for (let i = 0; i < links.length; i++) {
    const name = text(links[i]);
    const meta = names[i].getAttribute("content")?.trim().replace(/\s+/g, " ");
    if (!name || !meta) return null;
    // The initial article of a collaboration can be outside the link.
    if (meta.replace(/^the /i, "") === name) authors.push(meta);
    else if (
      meta === name ||
      meta.replace(/^([^,]+),\s*(.+)$/, "$2 $1") === name
    )
      authors.push(name);
    else return null;
  }
  return authors;
}

/** Read one unversioned /abs page only if it identifies the requested
 * paper and supplies the bibliographic data of its newest version. */
export function parseArxivAbstract(
  doc: Document,
  id: string,
): ArxivApiEntry | null {
  const meta = (key: string) =>
    doc
      .querySelector(`meta[name="citation_${key}"]`)
      ?.getAttribute("content")
      ?.trim();
  if (meta("arxiv_id") !== id) return null;
  const link = doc.querySelector("#abs .arxividv a");
  const cited = parseArxivId(text(link));
  if (!cited?.version || cited.id !== id) return null;
  const href = link?.getAttribute("href");
  const linked = parseArxivId(
    href?.startsWith("/") ? `https://arxiv.org${href}` : href,
  );
  if (linked?.id !== id || linked.version !== cited.version) return null;
  const dates = submissions(doc, cited.version);
  const authors = pageAuthors(doc);
  const title = meta("title")?.replace(/\s+/g, " ");
  const abstract = meta("abstract");
  const subjects = doc.querySelector("#abs .subjects");
  if (!dates || !title || !abstract || !authors || !subjects) return null;
  const published = dates[0];
  const updated = dates[dates.length - 1];
  if (
    meta("date")?.replaceAll("/", "-") !== published.slice(0, 10) ||
    meta("online_date")?.replaceAll("/", "-") !== updated.slice(0, 10)
  )
    return null;

  const related = doc
    .querySelector("#abs .doi a[data-doi]")
    ?.getAttribute("data-doi")
    ?.trim();
  const doi = meta("doi") || related;
  if (related && related.toLowerCase() !== doi?.toLowerCase()) return null;
  if (
    doi &&
    (!/^10\.\d{4,9}\/\S+$/.test(doi) || /^10\.48550\/arxiv\./i.test(doi))
  )
    return null;
  if (!doi && doc.querySelector("#abs .doi")) return null;

  try {
    const { primary, all } = parseCategories(subjects);
    return {
      id,
      version: cited.version,
      title,
      abstract,
      authors,
      published,
      updated,
      primaryCategory: primary,
      categories: all,
      ...(doi ? { doi } : {}),
    };
  } catch (error) {
    if (error instanceof ListingParseError) return null;
    throw error;
  }
}

/** One request for current metadata, without using a historical listing
 * to fill in missing fields. Refusals and cancellation stay with the queue. */
export async function fetchCurrentAbstract(
  id: string,
  signal?: AbortSignal,
): Promise<ArxivApiEntry | ArxivApiFailureReason> {
  if (parseArxivId(id)?.id !== id) return "parse";
  let html: string;
  try {
    const response = await getArxivWebScheduler().request(
      `https://${ARXIV_WEB_HOST}/abs/${id}`,
      { signal },
    );
    if (response.status !== 200) return "http";
    html = response.text;
  } catch (error) {
    return error instanceof ArxivFetchError ? error.kind : "network";
  }
  if (signal?.aborted) return "cancelled";
  try {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return parseArxivAbstract(doc, id) ?? "parse";
  } catch {
    return "parse";
  }
}
