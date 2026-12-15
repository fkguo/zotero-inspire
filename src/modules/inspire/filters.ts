// ─────────────────────────────────────────────────────────────────────────────
// Quick Filter Predicates and Configuration
// ─────────────────────────────────────────────────────────────────────────────
// This module consolidates filter predicates for Quick Filters, making them
// reusable and testable. The filter configurations are already defined in
// constants.ts (QUICK_FILTER_CONFIGS), this module provides the predicate
// functions.

import { getPref, setPref } from "../../utils/prefs";
import {
  HIGH_CITATIONS_THRESHOLD,
  isQuickFilterType,
  QUICK_FILTER_PREF_KEY,
  SMALL_AUTHOR_GROUP_THRESHOLD,
  type QuickFilterType,
} from "./constants";
import { isReviewArticleEntry } from "./reviewUtils";
import type { InspireReferenceEntry, InspireArxivDetails } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// Filter Context
// ─────────────────────────────────────────────────────────────────────────────

/** Keep the same quick-filter presets in both INSPIRE views. */
export function savedQuickFilters(): Set<QuickFilterType> {
  let values: unknown = getPref(QUICK_FILTER_PREF_KEY);
  if (typeof values === "string") {
    try {
      values = JSON.parse(values);
    } catch {
      return new Set();
    }
  }
  const active = new Set(
    Array.isArray(values) ? values.filter(isQuickFilterType) : [],
  );
  // When reading older preferences that contain both, keep the first here.
  for (const [kept, dropped] of [
    ["publishedOnly", "preprintOnly"],
    ["recent1Year", "recent5Years"],
    ["localItems", "onlineItems"],
  ] as const) {
    if (active.has(kept)) active.delete(dropped);
  }
  return active;
}

export function saveQuickFilters(active: ReadonlySet<QuickFilterType>): void {
  try {
    setPref(QUICK_FILTER_PREF_KEY, JSON.stringify([...active]));
  } catch {
    // The active view can still filter when preference storage is unavailable.
  }
}

/**
 * Context data available to filter predicates.
 * Provides access to runtime information needed for filtering.
 */
export interface FilterContext {
  currentYear: number;
  /** Function to get citation value (handles self-citation exclusion) */
  getCitationValue: (entry: InspireReferenceEntry) => number;
  /**
   * Whether the paper's item is related to the item shown (default: no
   * paper is). It depends on the item shown, so it is not kept on entries.
   */
  isRelated?: (entry: InspireReferenceEntry) => boolean;
}

/**
 * Create a default filter context.
 */
export function createDefaultFilterContext(
  getCitationValue?: (entry: InspireReferenceEntry) => number,
  isRelated?: (entry: InspireReferenceEntry) => boolean,
): FilterContext {
  return {
    currentYear: new Date().getFullYear(),
    getCitationValue: getCitationValue ?? ((entry) => entry.citationCount ?? 0),
    isRelated,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper Functions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Check if entry has arXiv identifier.
 */
export function hasArxivIdentifier(entry: InspireReferenceEntry): boolean {
  const arxivDetails = entry.arxivDetails;
  if (!arxivDetails) {
    return false;
  }
  if (typeof arxivDetails === "string") {
    return arxivDetails.trim().length > 0;
  }
  if (typeof arxivDetails === "object") {
    const details = arxivDetails as InspireArxivDetails;
    if (typeof details.id === "string" && details.id.trim()) {
      return true;
    }
    if (Array.isArray(details.categories) && details.categories.length) {
      return true;
    }
  }
  return false;
}

/**
 * Check if entry has journal information (formally published).
 */
export function hasJournalInfo(entry: InspireReferenceEntry): boolean {
  const info = entry.publicationInfo;
  return !!(info?.journal_title || info?.journal_title_abbrev);
}

// ─────────────────────────────────────────────────────────────────────────────
// Filter Predicates
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Filter predicate function type.
 */
export type FilterPredicate = (
  entry: InspireReferenceEntry,
  context: FilterContext,
) => boolean;

/**
 * High citations filter: papers with > threshold citations.
 */
export function matchesHighCitations(
  entry: InspireReferenceEntry,
  context: FilterContext,
): boolean {
  const citationCount = context.getCitationValue(entry);
  return citationCount > HIGH_CITATIONS_THRESHOLD;
}

/**
 * Recent years filter: papers from the last N years.
 */
export function matchesRecentYears(
  entry: InspireReferenceEntry,
  context: FilterContext,
  years: number,
): boolean {
  const normalizedYears = Math.max(1, years);
  const thresholdYear = context.currentYear - (normalizedYears - 1);
  const entryYear = Number.parseInt(entry.year ?? "", 10);
  if (Number.isNaN(entryYear)) {
    return false;
  }
  return entryYear >= thresholdYear;
}

/**
 * INSPIRE's Published citation-summary cohort.
 */
export function matchesPublishedOnly(entry: InspireReferenceEntry): boolean {
  return entry.refereed === true && entry.citeable === true;
}

/**
 * Preprint only filter: papers with arXiv but no journal info.
 */
export function matchesPreprintOnly(entry: InspireReferenceEntry): boolean {
  return hasArxivIdentifier(entry) && !hasJournalInfo(entry);
}

/**
 * Non-review articles filter: hide entries marked as reviews.
 * Uses INSPIRE document_type and journal heuristics; missing metadata passes through.
 */
export function matchesNonReviewOnly(entry: InspireReferenceEntry): boolean {
  return !isReviewArticleEntry(entry);
}

/**
 * Related only filter: papers whose item is related to the item shown.
 */
export function matchesRelatedOnly(
  entry: InspireReferenceEntry,
  context?: Pick<FilterContext, "isRelated">,
): boolean {
  return context?.isRelated?.(entry) === true;
}

/**
 * Local items filter: papers in local library.
 */
export function matchesLocalItems(entry: InspireReferenceEntry): boolean {
  return typeof entry.localItemID === "number" && entry.localItemID > 0;
}

/**
 * Online items filter: papers not in local library. A paper whose library
 * state is unknown (the library could not be read) is not taken for one.
 */
export function matchesOnlineItems(entry: InspireReferenceEntry): boolean {
  return (
    (typeof entry.localItemID !== "number" || entry.localItemID <= 0) &&
    !entry.localStatusUnknown
  );
}

/**
 * Small author group filter: papers with <= threshold authors.
 */
export function matchesSmallAuthorGroup(entry: InspireReferenceEntry): boolean {
  const authorCount = entry.totalAuthors ?? entry.authors?.length ?? 0;
  return authorCount > 0 && authorCount <= SMALL_AUTHOR_GROUP_THRESHOLD;
}

// ─────────────────────────────────────────────────────────────────────────────
// Quick Filter Predicate Registry
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Get the predicate function for a quick filter type.
 * Returns undefined for unknown filter types.
 */
export function getQuickFilterPredicate(
  filterType: QuickFilterType,
):
  | ((entry: InspireReferenceEntry, context: FilterContext) => boolean)
  | undefined {
  switch (filterType) {
    case "highCitations":
      return matchesHighCitations;
    case "recent5Years":
      return (entry, ctx) => matchesRecentYears(entry, ctx, 5);
    case "recent1Year":
      return (entry, ctx) => matchesRecentYears(entry, ctx, 1);
    case "nonReviewOnly":
      return (entry) => matchesNonReviewOnly(entry);
    case "publishedOnly":
      return matchesPublishedOnly;
    case "preprintOnly":
      return matchesPreprintOnly;
    case "relatedOnly":
      return matchesRelatedOnly;
    case "localItems":
      return matchesLocalItems;
    case "onlineItems":
      return matchesOnlineItems;
    case "smallAuthorGroup":
      return matchesSmallAuthorGroup;
    default:
      return undefined;
  }
}

/**
 * Apply multiple quick filters to an entry.
 * Returns true if entry passes ALL active filters (AND logic).
 */
export function applyQuickFilters(
  entry: InspireReferenceEntry,
  activeFilters: Set<QuickFilterType>,
  context: FilterContext,
): boolean {
  if (activeFilters.size === 0) {
    return true;
  }

  for (const filterType of activeFilters) {
    const predicate = getQuickFilterPredicate(filterType);
    if (predicate && !predicate(entry, context)) {
      return false;
    }
  }

  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// Filter Mutual Exclusivity
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Mutual exclusivity rules for quick filters.
 * If filter A is enabled, filters in the array should be disabled.
 */
export const QUICK_FILTER_EXCLUSIONS: Record<
  QuickFilterType,
  QuickFilterType[]
> = {
  highCitations: [],
  recent5Years: ["recent1Year"],
  recent1Year: ["recent5Years"],
  nonReviewOnly: [],
  publishedOnly: ["preprintOnly"],
  preprintOnly: ["publishedOnly"],
  relatedOnly: [],
  localItems: ["onlineItems"],
  onlineItems: ["localItems"],
  smallAuthorGroup: [],
};

/**
 * Switch a quick filter on or off in `active`; switching one on switches off
 * those it excludes. Returns whether `active` changed.
 */
export function setQuickFilter(
  active: Set<QuickFilterType>,
  filterType: QuickFilterType,
  enabled: boolean,
): boolean {
  if (active.has(filterType) === enabled) {
    return false;
  }
  if (enabled) {
    active.add(filterType);
    for (const excluded of getExcludedFilters(filterType)) {
      active.delete(excluded);
    }
  } else {
    active.delete(filterType);
  }
  return true;
}

/**
 * Enforce mutual exclusivity constraints when enabling a filter.
 * Returns the set of filters that should be disabled.
 */
export function getExcludedFilters(
  filterType: QuickFilterType,
): QuickFilterType[] {
  return QUICK_FILTER_EXCLUSIONS[filterType] ?? [];
}
