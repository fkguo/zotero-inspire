import type { FluentMessageId } from "../../../../typings/i10n";
import { extractRecidFromUrl } from "../../inspire/apiUtils";
import { searchUniqueInspireRecid } from "../../inspire/panel/SearchService";
import { parseArxivId } from "../arxivId";
import {
  affiliationRecordClause,
  resolveAffiliation,
} from "./inspireSearchAffiliation";
import { inspireJournalNames } from "./inspireEasySearchJournals";
import {
  countryInstitutions,
  type EasySearchCountry,
} from "./inspireSearchCountry";

export interface EasySearchFields {
  author: string;
  title: string;
  citation: string;
  report: string;
  affiliation: string;
  affiliationId?: number;
  collaboration: string;
  keywords: string;
  country: string;
  archive: string;
  eprint: string;
  topcite: string;
  rpp: string;
  journal: string;
  volumePage: string;
  published: string;
  dateMode: string;
  year: string;
}

export interface EasySearchFilters {
  country?: EasySearchCountry;
  rpp?: boolean;
}

type EasySearchQuery =
  | { query: string; filters?: EasySearchFilters }
  | { message: FluentMessageId; field?: keyof EasySearchFields };

const titleStopWords = new Set(["the", "and", "or", "if"]);

function textClause(field: string, value: string): string {
  return `${field}:"${value.replaceAll('"', "”")}"`;
}

function titleClauses(title: string): string[] {
  return [...new Set(title.split(/[\s"]+/))]
    .filter((word) => word && !titleStopWords.has(word.toLowerCase()))
    .map((word) =>
      /^[\p{L}\p{N}][\p{L}\p{N}.-]*[#*]$/u.test(word)
        ? `t:${word.replace(/#$/, "*")}`
        : /^[\p{L}\p{N}][\p{L}\p{N}.-]*$/u.test(word)
          ? `t:${word}`
          : textClause("t", word),
    );
}

function citationLookup(citation: string): string {
  const arxiv = parseArxivId(citation);
  if (arxiv) return `eprint:${arxiv.id}`;
  const doi = citation.replace(
    /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,
    "",
  );
  if (/^10\.\d{4,9}\/\S+$/i.test(doi)) return textClause("doi", doi);
  if (citation.includes(",")) return textClause("j", citation);
  if (/^[\p{L}.-]+:\d{4}[a-z]{2,3}$/iu.test(citation)) {
    return textClause("texkey", citation);
  }
  return `r ${citation}`;
}

/** The Easy Search fields form a conjunction in the existing INSPIRE syntax. */
export async function buildEasySearchQuery(
  fields: EasySearchFields,
  signal?: AbortSignal,
): Promise<EasySearchQuery> {
  const {
    author,
    title,
    citation,
    report,
    affiliation,
    collaboration,
    keywords,
    country,
    archive,
    eprint,
    topcite,
    rpp,
    journal,
    volumePage,
    published,
    dateMode,
    year,
  } = fields;
  const arxiv = parseArxivId(
    /^[0-9]{7}$/.test(eprint) && archive ? `${archive}/${eprint}` : eprint,
  );
  if (eprint && !arxiv) {
    return { field: "eprint", message: "arxiv-browser-easy-invalid-arxiv-id" };
  }
  if ((year || dateMode) && !/^[1-9]\d{3}$/.test(year)) {
    return { field: "year", message: "arxiv-browser-easy-invalid-year" };
  }
  if (
    volumePage &&
    (!journal || !/^[\p{L}\d.-]+(?:\s*,\s*[\p{L}\d.-]+)?$/u.test(volumePage))
  ) {
    return {
      field: "volumePage",
      message: "arxiv-browser-easy-invalid-volume-page",
    };
  }

  const clauses: string[] = [];
  if (author) clauses.push(`a ${author}`);
  const words = titleClauses(title);
  if (title && !words.length) {
    return { field: "title", message: "arxiv-browser-easy-invalid-title" };
  }
  clauses.push(...words);
  if (report) clauses.push(`r ${report}`);
  if (collaboration) clauses.push(`cn ${collaboration}`);
  if (keywords) clauses.push(`k ${keywords}`);
  if (archive === "acc-phys") {
    clauses.push("(primarch:acc-phys or primarch:physics.acc-ph)");
  } else if (archive) {
    clauses.push(
      `primarch:${/^(astro-ph|physics)$/.test(archive) ? archive + "*" : archive}`,
    );
  }
  if (arxiv) clauses.push(`eprint:${arxiv.id}`);
  if (topcite) clauses.push(`topcite:${topcite}+`);
  if (journal) {
    const suffix = volumePage ? "," + volumePage.replace(/\s/g, "") : "";
    const matches = inspireJournalNames(journal).map((name) =>
      textClause("j", name + suffix),
    );
    clauses.push(
      matches.length === 1 ? matches[0] : `(${matches.join(" or ")})`,
    );
  }
  if (published) clauses.push("collection:published");
  if (year) {
    if (dateMode === "before") clauses.push(`date < ${year}-01-01`);
    else if (dateMode === "after") clauses.push(`date > ${year}-12-31`);
    else clauses.push(`date:${year}`);
  }

  const selectedAffiliation = affiliationRecordClause(fields.affiliationId);
  const [citedRecid, institutionIds, affiliationClauses] = await Promise.all([
    citation
      ? extractRecidFromUrl(citation) ||
        (/^(?:recid:\s*)?\d+$/i.test(citation)
          ? citation.replace(/^recid:\s*/i, "")
          : searchUniqueInspireRecid(citationLookup(citation), signal))
      : null,
    country ? countryInstitutions(country, signal) : null,
    affiliation && !selectedAffiliation && !/[*?]/.test(affiliation)
      ? resolveAffiliation(affiliation, signal)
      : [],
  ]);
  if (affiliationClauses === null) {
    return {
      field: "affiliation",
      message: "arxiv-browser-easy-affiliation-refine",
    };
  }
  if (selectedAffiliation) clauses.push(selectedAffiliation);
  else if (affiliation) {
    if (affiliationClauses.length === 0) clauses.push(`aff ${affiliation}`);
    else if (affiliationClauses.length === 1)
      clauses.push(affiliationClauses[0]);
    else clauses.push(`(${affiliationClauses.join(" or ")})`);
  }
  if (citation) {
    if (!citedRecid)
      return {
        field: "citation",
        message: "arxiv-browser-easy-citation-unresolved",
      };
    clauses.push(`refersto:recid:${citedRecid}`);
  }
  if (country && !institutionIds) {
    return {
      field: "country",
      message: "arxiv-browser-easy-country-unresolved",
    };
  }
  if (institutionIds || rpp) {
    return {
      query: clauses.join(" and ") || "*",
      filters: {
        country: institutionIds ? { name: country, institutionIds } : undefined,
        rpp: Boolean(rpp),
      },
    };
  }
  return clauses.length
    ? { query: clauses.join(" and ") }
    : { message: "arxiv-browser-easy-empty" };
}
