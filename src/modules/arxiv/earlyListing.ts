import { LRUCache } from "../inspire/utils";
import { fetchArxivApiEntries } from "./arxivApi";
import { ARXIV_ARCHIVES, arxivCategory } from "./arxivCategories";
import {
  addDays,
  previousListingDeadline,
  utcToday,
  type IsoDate,
} from "./arxivDates";
import {
  ARXIV_OAI_HOST,
  getArxivApiScheduler,
  systemClock,
  type ArxivScheduler,
  type Clock,
} from "./arxivFetch";
import { arxivSortKey, parseArxivId } from "./arxivId";
import {
  apiAuthor,
  type ArxivListingEntry,
  type SpecDayListing,
} from "./listingTypes";

const OAI = "http://www.openarchives.org/OAI/2.0/";
const RAW = "http://arxiv.org/OAI/arXivRaw/";
const ENDPOINT = `https://${ARXIV_OAI_HOST}/oai`;
const REUSE_MS = 5 * 60 * 1000;

export interface EarlyListingOptions {
  signal?: AbortSignal;
  refresh?: boolean;
}

export type FindEarlyPapers = (
  previous: SpecDayListing,
  expected: IsoDate,
  options: EarlyListingOptions,
) => Promise<ArxivListingEntry[]>;

function setFor(spec: string): string | undefined {
  const category = arxivCategory(spec);
  const archive = ARXIV_ARCHIVES.find(
    (item) => item.id === (category?.archive ?? spec),
  );
  if (!archive) return undefined;
  const base = `${archive.group.replace(/^grp_/, "")}:${archive.id}`;
  const subject = category?.id.split(".")[1];
  return subject ? `${base}:${subject}` : base;
}

function matchesCategory(category: string, spec: string): boolean {
  const item = arxivCategory(category);
  if (!item) return false;
  return (
    item.canonical === spec ||
    item.archive === spec ||
    item.aliases.some((alias) => arxivCategory(alias)?.archive === spec)
  );
}

function children(element: Element, ns: string, name: string): Element[] {
  return Array.from(element.children).filter(
    (child) => child.namespaceURI === ns && child.localName === name,
  );
}

function field(element: Element, ns: string, name: string): string {
  return children(element, ns, name)[0]?.textContent?.trim() ?? "";
}

interface OaiRecord {
  id: string;
  metadata: Element;
}

function oaiPage(doc: Document) {
  const root = doc.documentElement;
  if (root?.namespaceURI !== OAI || root.localName !== "OAI-PMH") {
    throw new Error("Not an arXiv OAI-PMH response");
  }
  const error = children(root, OAI, "error")[0];
  if (error?.getAttribute("code") === "noRecordsMatch") {
    return { records: [], next: "" };
  }
  const list = children(root, OAI, "ListRecords")[0];
  if (error || !list) {
    throw new Error(
      `arXiv OAI-PMH ListRecords: ${error?.textContent ?? "missing list"}`,
    );
  }
  const records: OaiRecord[] = [];
  for (const record of children(list, OAI, "record")) {
    const [header] = children(record, OAI, "header");
    const [container] = children(record, OAI, "metadata");
    if (!header || !container || header.getAttribute("status") === "deleted") {
      continue;
    }
    const identifier = field(header, OAI, "identifier");
    if (!identifier.startsWith("oai:arXiv.org:")) continue;
    const [metadata] = children(container, RAW, "arXivRaw");
    const id = parseArxivId(identifier.slice("oai:arXiv.org:".length));
    if (
      metadata &&
      id &&
      id.version === undefined &&
      field(metadata, RAW, "id") === id.id
    ) {
      records.push({ id: id.id, metadata });
    }
  }
  const next = children(list, OAI, "resumptionToken")[0]?.textContent?.trim();
  return { records, next: next ?? "" };
}

function firstSubmission(metadata: Element): number | undefined {
  const versions = children(metadata, RAW, "version");
  if (versions.length !== 1 || versions[0].getAttribute("version") !== "v1") {
    return undefined;
  }
  const submitted = Date.parse(field(versions[0], RAW, "date"));
  return Number.isFinite(submitted) ? submitted : undefined;
}

interface EarlyListingServiceOptions {
  scheduler?: Pick<ArxivScheduler, "request">;
  parseXml?: (xml: string) => Document;
  clock?: Clock;
}

export class EarlyListingService {
  private readonly scheduler: Pick<ArxivScheduler, "request">;
  private readonly parseXml: (xml: string) => Document;
  private readonly clock: Clock;
  private readonly cache = new LRUCache<
    string,
    { at: number; entries: ArxivListingEntry[] }
  >(32);

  constructor(options: EarlyListingServiceOptions = {}) {
    this.scheduler = options.scheduler ?? getArxivApiScheduler();
    this.parseXml =
      options.parseXml ??
      ((xml) => new DOMParser().parseFromString(xml, "application/xml"));
    this.clock = options.clock ?? systemClock;
  }

  readonly find: FindEarlyPapers = async (previous, expected, options) => {
    if (options.signal?.aborted || previous.date >= expected) return [];
    const spec = previous.spec;
    const set = setFor(spec);
    if (!set) return [];
    const deadline = previousListingDeadline(expected);
    // The ID's month is set at first announcement. The listing may be dated
    // the first of the next month when it was announced the night before.
    const minMonth = addDays(expected, -1).replaceAll("-", "").slice(0, 6);
    const maxMonth = expected.replaceAll("-", "").slice(0, 6);
    let lastListed = "";
    for (const entry of previous.entries) {
      if (entry.section !== "replace" && arxivSortKey(entry.id) > lastListed) {
        lastListed = arxivSortKey(entry.id);
      }
    }
    const known = new Set(previous.entries.map(({ id }) => id));
    const until = utcToday(this.clock.now());
    const key = [spec, expected, until, previous.date, lastListed].join("/");
    const cached = this.cache.get(key);
    if (!options.refresh && cached && this.clock.now() - cached.at < REUSE_MS) {
      return cached.entries.filter(({ id }) => !known.has(id));
    }
    const candidates = new Map<string, number>();
    for await (const { id, metadata } of this.records(
      set,
      expected,
      until,
      options.signal,
    )) {
      const order = arxivSortKey(id);
      const month = order.slice(0, 6);
      if (month < minMonth || month > maxMonth || order <= lastListed) continue;
      const submitted = firstSubmission(metadata);
      if (
        submitted !== undefined &&
        submitted >= deadline &&
        field(metadata, RAW, "categories")
          .split(/\s+/)
          .some((category) => matchesCategory(category, spec))
      ) {
        candidates.set(id, submitted);
      }
    }
    const entries: ArxivListingEntry[] = [];
    if (options.signal?.aborted) return [];
    // The OAI record establishes eligibility. All displayed metadata
    // comes from the same explicitly requested first version.
    const api = await fetchArxivApiEntries([...candidates.keys()], {
      version: 1,
      scheduler: this.scheduler,
      parseXml: this.parseXml,
      signal: options.signal,
    });
    if (options.signal?.aborted) return [];
    if (!api.entries.size && api.failed.length && !api.missing.length) {
      throw new Error(api.failed[0].message);
    }
    for (const paper of api.entries.values()) {
      const authors = paper.authors
        .map(apiAuthor)
        .filter(({ display }) => display);
      if (
        Date.parse(paper.published) !== candidates.get(paper.id) ||
        !paper.title ||
        !authors.length ||
        !paper.primaryCategory ||
        !paper.categories.some((category) => matchesCategory(category, spec))
      )
        continue;
      const section = matchesCategory(paper.primaryCategory, spec)
        ? "new"
        : "cross";
      entries.push({
        id: paper.id,
        title: paper.title,
        authors,
        version: paper.version,
        abstract: paper.abstract,
        comments: paper.comments,
        journalRef: paper.journalRef,
        primaryCategory: paper.primaryCategory,
        categories: paper.categories,
        matchedCategories: [spec],
        streams: [{ category: spec, section, position: entries.length }],
        section,
        earlyFor: expected,
        submitted: paper.published,
      });
    }
    // An index that has not caught up should be tried again on the next open.
    if (entries.length === candidates.size) {
      this.cache.set(key, { at: this.clock.now(), entries });
    }
    return entries.filter(({ id }) => !known.has(id));
  };

  private async *records(
    set: string,
    from: IsoDate,
    until: IsoDate,
    signal: AbortSignal | undefined,
  ): AsyncGenerator<OaiRecord> {
    const params = new URLSearchParams({
      verb: "ListRecords",
      metadataPrefix: "arXivRaw",
      set,
      from,
      until,
    });
    const seen = new Set<string>();
    let query = params.toString();
    while (!signal?.aborted) {
      const response = await this.scheduler.request(`${ENDPOINT}?${query}`, {
        signal,
      });
      if (response.status !== 200) {
        throw new Error(`arXiv OAI-PMH: HTTP ${response.status}`);
      }
      const { records, next } = oaiPage(this.parseXml(response.text));
      yield* records;
      if (!next) return;
      if (seen.has(next))
        throw new Error("arXiv OAI-PMH repeated a resumption token");
      seen.add(next);
      query = new URLSearchParams({
        verb: "ListRecords",
        resumptionToken: next,
      }).toString();
    }
  }
}
