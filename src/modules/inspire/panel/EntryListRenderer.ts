// ─────────────────────────────────────────────────────────────────────────────
// EntryListRenderer - Entry list rendering for INSPIRE References Panel
// Extracted from InspireReferencePanelController (Phase 0.1 of zinspire.ts refactor)
//
// Responsibilities:
// - Create and update entry row DOM elements
// - Manage row pooling via RowPoolManager (References panel), or build every
//   row anew (a list that draws each page itself)
// - Handle visual state (focus, selection, link status)
// - Per-row choices that depend on where the list comes from (EntryRowAdapter)
//
// NOT responsible for:
// - Event handling (handled by main controller via event delegation)
// - Business logic (import, link, copy, etc.)
// - State management (selectedEntryIDs owned by BatchImportManager,
//   focusedEntryID by the controller)
// ─────────────────────────────────────────────────────────────────────────────

import { config } from "../../../../package.json";
import { getString } from "../../../utils/locale";
import { renderSupSubText } from "../../../utils/mathTitle";
import { getPref } from "../../../utils/prefs";
import {
  DOI_ORG_URL,
  ARXIV_ABS_URL,
  LARGE_COLLABORATION_THRESHOLD,
  type InspireReferenceEntry,
  type InspireViewMode,
  type AuthorSearchInfo,
  getCachedStrings,
  formatAuthorName,
  formatPublicationInfo,
  formatArxivDetails,
} from "../index";
import { isDarkMode } from "../styles";
import {
  applyRefEntryRowStyle,
  applyRefEntryTextContainerStyle,
  applyRefEntryMarkerStyle,
  applyRefEntryLinkButtonStyle,
  applyRefEntryContentStyle,
  applyAuthorLinkStyle,
  applyMetaLinkStyle,
  applyBibTeXButtonStyle,
  applyPdfButtonStyle,
  // PDF button rendering (shared with zinspire.ts)
  renderPdfButtonIcon,
  PdfButtonState,
  PDF_BUTTON_COLORS,
} from "../../pickerUI";
import {
  RowPoolManager,
  createEntryRowTemplate,
  type EntryRowStyles,
} from "./RowPoolManager";
import { applyLocalMarker } from "./localMarker";
import { entryArxivId, type LocalPaper } from "../library/localStatus";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Render context passed to rendering methods.
 * Contains state and configuration needed for rendering.
 */
export interface EntryRenderContext {
  /** Set of selected entry IDs (for batch import checkbox state) */
  selectedEntryIDs: ReadonlySet<string>;
  /** Currently focused entry ID */
  focusedEntryID?: string;
  /** Current view mode */
  viewMode: InspireViewMode;
  /** Maximum number of authors to display */
  maxAuthors: number;
  /** Callback to get citation value for an entry (depends on viewMode and prefs) */
  getCitationValue: (entry: InspireReferenceEntry) => number;
  /** Callback to check if entry has PDF attachment (for PDF button state) */
  hasPdf?: (entry: InspireReferenceEntry) => boolean;
  /**
   * Whether the paper's item is related to the item shown, for the link
   * button (default: no paper is)
   */
  isRelated?: (entry: InspireReferenceEntry) => boolean;
  /** Cached dark mode value (computed once per render batch for performance) */
  darkMode?: boolean;
}

/**
 * State and target of a row's PDF button.
 */
export interface PdfButtonSpec {
  /** Icon, and whether the button can be clicked */
  state: PdfButtonState;
  /** Tooltip (default: "Open PDF" or "Find Full Text", by state) */
  title?: string;
  /**
   * Page the button opens, kept as the button's `data-url` for the list's
   * click handler
   */
  url?: string;
}

/**
 * Per-row choices that depend on where the list comes from. Each one left
 * out is the References panel's choice.
 */
export interface EntryRowAdapter {
  /**
   * Whether the BibTeX button can copy (References panel: the paper has an
   * INSPIRE record)
   */
  canCopyBibtex?: (entry: InspireReferenceEntry) => boolean;
  /**
   * Whether the TeX-key button can copy (References panel: the paper has a
   * TeX key or an INSPIRE record)
   */
  canCopyTexkey?: (entry: InspireReferenceEntry) => boolean;
  /**
   * State and target of the PDF button; `hasPdf` is the render context's
   * answer (References panel: panelPdfButton)
   */
  pdfButton?: (entry: InspireReferenceEntry, hasPdf: boolean) => PdfButtonSpec;
  /** Text after the title (References panel: ";") */
  titleSuffix?: string;
  /**
   * Abstract shown below the paper's other lines, if any (References panel:
   * none). Written as plain text; the list may render its formulas later,
   * which later updates of the row keep while the text stays the same.
   */
  abstract?: (entry: InspireReferenceEntry) => string | undefined;
  /** Text after the links of the paper's second line (References panel: none) */
  metaSuffix?: (entry: InspireReferenceEntry) => string | undefined;
  /**
   * Whether "HTML" follows the arXiv number, for the menu of the paper's
   * HTML version (References panel: yes)
   */
  arxivHtml?: boolean;
  /**
   * Whether a snapshot of arXiv's HTML version of the paper (arXiv number
   * `id`) is saved in the library, for the colour of "HTML" (default: no)
   */
  arxivHtmlSaved?: (entry: InspireReferenceEntry, id: string) => boolean;
}

/**
 * The References panel's PDF button: open the PDF of a paper in the library,
 * or find its full text. For online records, open the arXiv PDF if available.
 */
export function panelPdfButton(
  entry: InspireReferenceEntry,
  hasPdf: boolean,
): PdfButtonSpec {
  if (!entry.localItemID) {
    const id = entryArxivId(entry);
    return id
      ? {
          state: PdfButtonState.ONLINE,
          url: `https://arxiv.org/pdf/${id}`,
          title: getString("arxiv-browser-open-pdf"),
        }
      : { state: PdfButtonState.DISABLED };
  }
  return { state: hasPdf ? PdfButtonState.HAS_PDF : PdfButtonState.FIND_PDF };
}

/**
 * Options for EntryListRenderer initialization.
 */
export interface EntryListRendererOptions {
  /** Document for creating elements */
  document: Document;
  /** Maximum size of the row pool (default: 150) */
  maxPoolSize?: number;
  /**
   * Reuse row elements through a row pool, as the References panel does
   * (default). false: every row is built anew and the renderer keeps no
   * rows, for a list that draws each of its pages itself.
   */
  pooled?: boolean;
  /** Per-row choices (default: the References panel's) */
  adapter?: EntryRowAdapter;
}

/** Style applicators of the row template. */
const ROW_STYLES: EntryRowStyles = {
  applyRowStyle: applyRefEntryRowStyle,
  applyTextContainerStyle: applyRefEntryTextContainerStyle,
  applyMarkerStyle: applyRefEntryMarkerStyle,
  applyContentStyle: applyRefEntryContentStyle,
  applyLinkButtonStyle: applyRefEntryLinkButtonStyle,
  applyBibTeXButtonStyle: applyBibTeXButtonStyle,
  applyPdfButtonStyle: applyPdfButtonStyle,
};

// ─────────────────────────────────────────────────────────────────────────────
// EntryListRenderer Class
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Renders entry list rows for the INSPIRE References Panel.
 *
 * Uses RowPoolManager for efficient row creation/recycling (PERF-13), unless
 * built with `pooled: false`.
 * All event handling is done by the main controller via event delegation.
 */
export class EntryListRenderer {
  private doc: Document;
  // Absent when rows are not pooled
  private poolManager?: RowPoolManager;
  private rowCache = new Map<string, HTMLElement>();
  private strings: ReturnType<typeof getCachedStrings>;
  private adapter: EntryRowAdapter;

  constructor(options: EntryListRendererOptions) {
    this.doc = options.document;
    this.strings = getCachedStrings();
    this.adapter = options.adapter ?? {};

    // Initialize pool manager with style applicators
    if (options.pooled !== false) {
      this.poolManager = new RowPoolManager({
        maxPoolSize: options.maxPoolSize,
        ...ROW_STYLES,
      });
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Core Rendering API
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Create a single entry row element.
   * Gets a row from pool (or creates new) and fills with entry data. Without
   * a pool, the row is always new and the renderer does not keep it.
   */
  createRow(entry: InspireReferenceEntry, ctx: EntryRenderContext): HTMLDivElement {
    if (!this.poolManager) {
      const row = createEntryRowTemplate(this.doc, ROW_STYLES);
      this.updateRowContent(row, entry, ctx);
      return row;
    }
    const row = this.poolManager.getRow(this.doc);
    this.updateRowContent(row, entry, ctx);
    this.rowCache.set(entry.id, row);
    return row;
  }

  /**
   * Create multiple rows efficiently using DocumentFragment.
   * Used for initial render and pagination.
   */
  createRows(
    entries: InspireReferenceEntry[],
    ctx: EntryRenderContext,
  ): DocumentFragment {
    const fragment = this.doc.createDocumentFragment();
    for (const entry of entries) {
      fragment.appendChild(this.createRow(entry, ctx));
    }
    return fragment;
  }

  /**
   * Update an existing row with new entry data.
   * Used when entry data changes (e.g., citation count loaded).
   */
  updateRow(
    row: HTMLDivElement,
    entry: InspireReferenceEntry,
    ctx: EntryRenderContext,
  ): void {
    this.updateRowContent(row, entry, ctx);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Targeted State Updates (avoid full row rebuild)
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Update only the selection state (checkbox) of a row.
   */
  updateSelectionState(row: HTMLDivElement, isSelected: boolean): void {
    const checkbox = row.querySelector(
      ".zinspire-ref-entry__checkbox",
    ) as HTMLInputElement | null;
    if (checkbox) {
      checkbox.checked = isSelected;
    }
  }

  /**
   * Update only the focus state (background, border) of a row.
   * Uses inline styles because CSS files may not load in Zotero.
   */
  updateFocusState(row: HTMLDivElement, isFocused: boolean): void {
    if (isFocused) {
      row.classList.add("zinspire-entry-focused");
      const dark = isDarkMode(this.doc);
      if (dark) {
        row.style.backgroundColor = "rgba(0, 96, 223, 0.2)";
        row.style.boxShadow = "inset 3px 0 0 #3584e4";
      } else {
        row.style.backgroundColor = "rgba(0, 96, 223, 0.12)";
        row.style.boxShadow = "inset 3px 0 0 #0060df";
      }
    } else {
      row.classList.remove("zinspire-entry-focused");
      row.style.backgroundColor = "";
      row.style.boxShadow = "";
    }
  }

  /**
   * Update only the link button state (linked/unlinked icon).
   */
  updateLinkState(row: HTMLDivElement, isLinked: boolean): void {
    const linkButton = row.querySelector(
      ".zinspire-ref-entry__link",
    ) as HTMLButtonElement | null;
    if (linkButton) {
      this.renderLinkButton(linkButton, isLinked);
    }
  }

  /**
   * Update only the paper's "in library" mark (localMarker.ts).
   */
  updateLocalState(row: HTMLDivElement, paper: LocalPaper): void {
    const marker = row.querySelector(
      ".zinspire-ref-entry__dot",
    ) as HTMLElement | null;
    if (marker) {
      applyLocalMarker(marker, paper, isDarkMode(this.doc));
    }
  }

  /**
   * Update only the PDF button state.
   * @param row The row element to update
   * @param state PdfButtonState enum value
   */
  updatePdfState(
    row: HTMLDivElement,
    state: PdfButtonState,
  ): void {
    const pdfButton = row.querySelector(
      ".zinspire-ref-entry__pdf",
    ) as HTMLButtonElement | null;
    if (pdfButton) {
      const pdfStrings = { pdfOpen: this.strings.pdfOpen, pdfFind: this.strings.pdfFind };
      renderPdfButtonIcon(
        this.doc,
        pdfButton,
        state,
        pdfStrings,
        isDarkMode(this.doc),
      );
    }
  }

  /**
   * Draw a row's PDF button from the adapter (state, tooltip and target),
   * given whether the paper has a PDF in the library
   */
  updatePdfButton(
    row: HTMLDivElement,
    entry: InspireReferenceEntry,
    hasPdf: boolean,
    dark = isDarkMode(this.doc),
  ): void {
    const pdfButton = row.querySelector(
      ".zinspire-ref-entry__pdf",
    ) as HTMLButtonElement | null;
    if (!pdfButton) return;
    const spec = (this.adapter.pdfButton ?? panelPdfButton)(entry, hasPdf);
    const pdfStrings = {
      pdfOpen: spec.title ?? this.strings.pdfOpen,
      pdfFind: spec.title ?? this.strings.pdfFind,
    };
    renderPdfButtonIcon(this.doc, pdfButton, spec.state, pdfStrings, dark);
    if (spec.url) {
      pdfButton.dataset.url = spec.url;
    } else {
      delete pdfButton.dataset.url;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Cache and Pool Management
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Get cached row element by entry ID.
   */
  getRowByEntryId(entryId: string): HTMLElement | undefined {
    return this.rowCache.get(entryId);
  }

  /**
   * Recycle a single row back to the pool (nothing to do without a pool).
   */
  recycleRow(row: HTMLDivElement): void {
    this.poolManager?.returnRow(row);
  }

  /**
   * Recycle rows from a container element to the pool.
   * Returns number of rows recycled (0 without a pool).
   */
  recycleRowsFromContainer(container: HTMLElement): number {
    return this.poolManager?.recycleFromContainer(container) ?? 0;
  }

  /**
   * Clear the row cache (call when switching items).
   */
  clearCache(): void {
    this.rowCache.clear();
  }

  /**
   * Refresh cached localized strings (call when locale changes).
   */
  refreshStrings(): void {
    this.strings = getCachedStrings();
  }

  /**
   * Get pool statistics for debugging (undefined without a pool).
   */
  getPoolStats() {
    return this.poolManager?.getStats();
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Private: Row Content Rendering
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Update row content with entry data.
   * Called after getting a row from pool - only updates content, not structure.
   */
  private updateRowContent(
    row: HTMLDivElement,
    entry: InspireReferenceEntry,
    ctx: EntryRenderContext,
  ): void {
    // Cache dark mode value for this render (avoid multiple isDarkMode() calls)
    const dark = ctx.darkMode ?? isDarkMode(this.doc);

    // Store entry ID and recid for event delegation
    row.dataset.entryId = entry.id;
    if (entry.recid) {
      row.dataset.recid = entry.recid;
    } else {
      delete row.dataset.recid;
    }

    // Update checkbox state
    const checkbox = row.querySelector(
      ".zinspire-ref-entry__checkbox",
    ) as HTMLInputElement | null;
    if (checkbox) {
      checkbox.checked = ctx.selectedEntryIDs.has(entry.id);
      checkbox.dataset.entryId = entry.id;
    }

    // Update marker (local/missing indicator)
    const marker = row.querySelector(
      ".zinspire-ref-entry__dot",
    ) as HTMLElement | null;
    if (marker) {
      applyLocalMarker(marker, entry, dark);
    }

    // Update link button
    const linkButton = row.querySelector(
      ".zinspire-ref-entry__link",
    ) as HTMLButtonElement | null;
    if (linkButton) {
      const related = ctx.isRelated?.(entry) ?? false;
      linkButton.setAttribute(
        "title",
        related ? this.strings.linkExisting : this.strings.linkMissing,
      );
      this.renderLinkButton(linkButton, related);
    }

    // Update BibTeX button
    const bibtexButton = row.querySelector(
      ".zinspire-ref-entry__bibtex",
    ) as HTMLButtonElement | null;
    if (bibtexButton) {
      bibtexButton.textContent = "📋";
      bibtexButton.setAttribute("title", this.strings.copyBibtex);
      const canCopy = this.adapter.canCopyBibtex
        ? this.adapter.canCopyBibtex(entry)
        : Boolean(entry.recid);
      if (canCopy) {
        bibtexButton.disabled = false;
        bibtexButton.style.opacity = "1";
        bibtexButton.style.cursor = "pointer";
      } else {
        bibtexButton.disabled = true;
        bibtexButton.style.opacity = "0.3";
        bibtexButton.style.cursor = "not-allowed";
      }
    }

    // Update texkey button
    const texkeyButton = row.querySelector(
      ".zinspire-ref-entry__texkey",
    ) as HTMLButtonElement | null;
    if (texkeyButton) {
      texkeyButton.textContent = "T";
      texkeyButton.setAttribute("title", this.strings.copyTexkey);
      const canCopy = this.adapter.canCopyTexkey
        ? this.adapter.canCopyTexkey(entry)
        : Boolean(entry.texkey || entry.recid);
      if (canCopy) {
        texkeyButton.disabled = false;
        texkeyButton.style.opacity = "1";
        texkeyButton.style.cursor = "pointer";
      } else {
        texkeyButton.disabled = true;
        texkeyButton.style.opacity = "0.3";
        texkeyButton.style.cursor = "not-allowed";
      }
    }

    // Update PDF button - shows PDF status and allows opening/finding PDF
    this.updatePdfButton(
      row,
      entry,
      ctx.hasPdf ? ctx.hasPdf(entry) : false,
      dark,
    );

    // Update label (reference number like [1], [2], etc.)
    const labelSpan = row.querySelector(
      ".zinspire-ref-entry__label",
    ) as HTMLElement | null;
    if (labelSpan) {
      if (entry.label) {
        labelSpan.textContent = `[${entry.label}] `;
        labelSpan.style.display = "";
      } else {
        labelSpan.textContent = "";
        labelSpan.style.display = "none";
      }
    }

    // Update authors container
    const authorsContainer = row.querySelector(
      ".zinspire-ref-entry__authors",
    ) as HTMLElement | null;
    if (authorsContainer) {
      authorsContainer.replaceChildren();
      this.appendAuthorLinks(authorsContainer, entry, ctx.maxAuthors, dark);
    }

    // Update title link
    // FIX-PANEL-WIDTH-OVERFLOW: Add word-wrap to ensure title text wraps within container
    const titleLink = row.querySelector(
      ".zinspire-ref-entry__title-link",
    ) as HTMLAnchorElement | null;
    if (titleLink) {
      // cleanMathTitle's <sub>/<sup> markup as elements, not as text
      renderSupSubText(
        titleLink,
        entry.title + (this.adapter.titleSuffix ?? ";"),
      );
      titleLink.href = entry.inspireUrl || entry.fallbackUrl || "#";
      titleLink.style.wordBreak = "break-word";
      // Make long titles wrap even when they contain long unbroken segments
      // (and even if host CSS sets `a { white-space: nowrap; padding: … }`).
      titleLink.style.overflowWrap = "anywhere";
      // Force wrapping even if host CSS applies `white-space: nowrap` to links.
      titleLink.style.whiteSpace = "normal";
      // Reset global Zotero anchor padding that can otherwise eat horizontal space.
      titleLink.style.padding = "0";
      titleLink.style.margin = "0";
      titleLink.style.display = "inline";
      titleLink.style.maxWidth = "100%";
    }

    // FTR-RELATED-PAPERS: Render shared-reference badge (only in related mode)
    const relatedBadge = row.querySelector(
      ".zinspire-ref-entry__related-badge",
    ) as HTMLElement | null;
    if (relatedBadge) {
      const sharedCount = entry.relatedSharedRefCount ?? 0;
      if (ctx.viewMode === "related" && sharedCount > 0) {
        relatedBadge.textContent = `↔${sharedCount}`;

        const baseTitle = getString("references-panel-related-badge-tooltip", {
          args: { count: sharedCount },
        });
        const titles =
          Array.isArray(entry.relatedSharedRefTitles) &&
          entry.relatedSharedRefTitles.length
            ? `\n${entry.relatedSharedRefTitles.join("\n")}`
            : "";
        relatedBadge.title = baseTitle + titles;

        relatedBadge.style.display = "inline-flex";
        relatedBadge.style.alignItems = "center";
        relatedBadge.style.justifyContent = "center";
        relatedBadge.style.marginLeft = "6px";
        relatedBadge.style.padding = "0 6px";
        relatedBadge.style.height = "16px";
        relatedBadge.style.borderRadius = "8px";
        relatedBadge.style.fontSize = "10px";
        relatedBadge.style.lineHeight = "16px";
        relatedBadge.style.whiteSpace = "nowrap";
        relatedBadge.style.userSelect = "none";
        relatedBadge.style.background = dark
          ? "rgba(148, 163, 184, 0.18)"
          : "var(--material-mix-quinary, #f1f5f9)";
        relatedBadge.style.color = "var(--fill-secondary, #64748b)";
        relatedBadge.style.border = dark
          ? "1px solid rgba(148, 163, 184, 0.25)"
          : "1px solid var(--fill-quinary, #d1d5db)";
      } else {
        relatedBadge.textContent = "";
        relatedBadge.title = "";
        relatedBadge.style.display = "none";
      }
    }

    this.updateMeta(row, entry, dark);

    // Update stats button (citation count)
    const statsButton = row.querySelector(
      ".zinspire-ref-entry__stats-button",
    ) as HTMLButtonElement | null;
    if (statsButton) {
      const displayCitationCount = ctx.getCitationValue(entry);
      const hasCitationCount =
        displayCitationCount > 0 ||
        typeof entry.citationCount === "number" ||
        typeof entry.citationCountWithoutSelf === "number";
      const isReferencesMode = ctx.viewMode === "references";
      const canShowEntryCitedTab =
        Boolean(entry.recid) && (hasCitationCount || !isReferencesMode);

      if (canShowEntryCitedTab || hasCitationCount) {
        const label = hasCitationCount
          ? getString("references-panel-citation-count", {
              args: { count: displayCitationCount },
            })
          : this.strings.citationUnknown;
        statsButton.textContent = label;
        statsButton.style.display = "";
        if (canShowEntryCitedTab) {
          statsButton.style.cursor = "pointer";
          statsButton.disabled = false;
        } else {
          statsButton.style.cursor = "default";
          statsButton.disabled = true;
        }
      } else {
        statsButton.textContent = "";
        statsButton.style.display = "none";
      }
    }

    // Abstract row (created only for lists that show abstracts)
    this.updateAbstract(row, this.adapter.abstract?.(entry));

    // Apply focus state if this entry is focused
    this.updateFocusState(row, ctx.focusedEntryID === entry.id);
  }

  /**
   * Draw the row's "HTML" again: whether the snapshot is saved (the paper's
   * items or their attachments changed)
   */
  updateArxivHtml(
    row: HTMLElement,
    entry: InspireReferenceEntry,
    dark = isDarkMode(this.doc),
  ): void {
    const shown = row.querySelector<HTMLElement>(".zinspire-ref-entry__html");
    const id = formatArxivDetails(entry.arxivDetails)?.id;
    if (!shown || !id) return;
    // Unchanged: kept as it is (with its hover tint)
    const saved = this.adapter.arxivHtmlSaved?.(entry, id) ?? false;
    if (shown.dataset.state === (saved ? "saved" : "online")) return;
    shown.replaceWith(this.arxivHtmlLink(entry, id, dark));
  }

  /** The paper's second line: journal, DOI and arXiv links */
  updateMeta(
    row: HTMLElement,
    entry: InspireReferenceEntry,
    dark = isDarkMode(this.doc),
  ): void {
    const meta = row.querySelector(
      ".zinspire-ref-entry__meta",
    ) as HTMLElement | null;
    if (!meta) return;
    const hasMeta = entry.publicationInfo || entry.arxivDetails || entry.doi;
    const suffix = this.adapter.metaSuffix?.(entry);
    if (hasMeta || suffix) {
      this.buildMetaContent(meta, entry, dark);
      if (suffix) {
        const span = this.doc.createElement("span");
        span.classList.add("zinspire-ref-entry__meta-suffix");
        span.textContent = suffix;
        meta.appendChild(span);
      }
      meta.style.display = "";
    } else {
      meta.replaceChildren();
      meta.style.display = "none";
    }
  }

  /**
   * Show the abstract below the other lines of the row, or hide the abstract
   * line of a reused row. The text is rewritten only when it changes, so
   * formulas the list has rendered into it stay.
   */
  private updateAbstract(row: HTMLDivElement, text: string | undefined): void {
    let abstractEl = row.querySelector(
      ".zinspire-ref-entry__abstract",
    ) as HTMLElement | null;
    if (!text) {
      if (abstractEl) {
        abstractEl.replaceChildren();
        delete abstractEl.dataset.latexSource;
        abstractEl.style.display = "none";
      }
      return;
    }
    if (!abstractEl) {
      const content = row.querySelector(".zinspire-ref-entry__content");
      if (!content) return;
      abstractEl = this.doc.createElement("div");
      abstractEl.classList.add("zinspire-ref-entry__abstract");
      abstractEl.style.cssText = `
        margin-top: 2px;
        color: var(--fill-secondary, #555);
        overflow: hidden;
        overflow-wrap: break-word;
        word-break: break-word;
        max-width: 100%;
        white-space: normal;
      `;
      content.appendChild(abstractEl);
    }
    abstractEl.style.display = "";
    if (abstractEl.dataset.latexSource !== text) {
      abstractEl.textContent = text;
      abstractEl.dataset.latexSource = text;
    }
  }

  /**
   * Append clickable author links to a container.
   * Handles "et al." format and large collaborations.
   */
  appendAuthorLinks(
    container: HTMLElement,
    entry: InspireReferenceEntry,
    maxAuthors: number,
    dark: boolean,
  ): void {
    // Check if authors are unknown
    if (!entry.authors.length || entry.authorText === this.strings.unknownAuthor) {
      const span = this.doc.createElement("span");
      span.textContent = this.strings.unknownAuthor;
      container.appendChild(span);
      return;
    }

    const totalAuthors = entry.totalAuthors ?? entry.authors.length;
    const isLargeCollaboration = totalAuthors > LARGE_COLLABORATION_THRESHOLD;

    // Check if "others" is in the author list (convert to et al.)
    const hasOthers = entry.authors.some(
      (name) => name.toLowerCase() === "others",
    );

    // Build aligned arrays for author display
    type AuthorDisplay = {
      formatted: string;
      searchInfo: AuthorSearchInfo;
      originalIndex: number;
    };
    const validAuthors: AuthorDisplay[] = [];
    const processLimit = isLargeCollaboration
      ? 1
      : Math.min(entry.authors.length, maxAuthors + 1);

    for (let i = 0; i < processLimit && i < entry.authors.length; i++) {
      const fullName = entry.authors[i];
      if (fullName.toLowerCase() === "others") continue;

      const formatted = formatAuthorName(fullName);
      if (formatted) {
        const bai = entry.authorSearchInfos?.[i]?.bai;
        const recid = entry.authorSearchInfos?.[i]?.recid;
        validAuthors.push({
          formatted,
          searchInfo: { fullName, bai, recid },
          originalIndex: i,
        });
      }
    }

    if (!validAuthors.length) {
      const span = this.doc.createElement("span");
      span.textContent = this.strings.unknownAuthor;
      container.appendChild(span);
      return;
    }

    // Determine whether to show et al.
    const showEtAl =
      isLargeCollaboration ||
      totalAuthors > validAuthors.length ||
      hasOthers ||
      validAuthors.length > maxAuthors;

    const displayCount = showEtAl
      ? Math.min(validAuthors.length, maxAuthors)
      : validAuthors.length;
    const authorsToShow = validAuthors.slice(0, displayCount);

    for (let i = 0; i < authorsToShow.length; i++) {
      if (i > 0) {
        const comma = this.doc.createElement("span");
        comma.textContent = ", ";
        container.appendChild(comma);
      }

      const { formatted, searchInfo, originalIndex } = authorsToShow[i];
      const authorLink = this.doc.createElement("a");
      authorLink.classList.add("zinspire-ref-entry__author-link");
      authorLink.textContent = formatted;
      authorLink.href = "#";
      authorLink.dataset.authorIndex = String(originalIndex);

      const idHint = searchInfo.bai ? ` (${searchInfo.bai})` : "";
      authorLink.title =
        getString("references-panel-author-click-hint", {
          args: { author: searchInfo.fullName },
        }) + idHint;

      applyAuthorLinkStyle(authorLink, dark);
      container.appendChild(authorLink);
    }

    if (showEtAl) {
      const etAlSpan = this.doc.createElement("span");
      etAlSpan.textContent = " et al.";
      container.appendChild(etAlSpan);
    }
  }

  /**
   * Build meta content with clickable DOI and arXiv links.
   */
  private buildMetaContent(
    container: HTMLElement,
    entry: InspireReferenceEntry,
    dark: boolean,
  ): void {
    container.replaceChildren();

    // Journal info with DOI link
    const journalText = formatPublicationInfo(
      entry.publicationInfo,
      entry.year,
    );
    if (journalText) {
      if (entry.doi) {
        const doiUrl = `${DOI_ORG_URL}/${entry.doi}`;
        container.appendChild(this.createExternalLink(journalText, doiUrl, dark));
      } else {
        const journalSpan = this.doc.createElement("span");
        journalSpan.textContent = journalText;
        container.appendChild(journalSpan);
      }
    }

    // arXiv link
    const arxivDetails = formatArxivDetails(entry.arxivDetails);
    if (arxivDetails?.id) {
      if (journalText) {
        const space = this.doc.createElement("span");
        space.textContent = " ";
        container.appendChild(space);
      }
      const arxivUrl = `${ARXIV_ABS_URL}/${arxivDetails.id}`;
      const arxivText = `[arXiv:${arxivDetails.id}]`;
      container.appendChild(this.createExternalLink(arxivText, arxivUrl, dark));
      if (this.adapter.arxivHtml !== false) {
        container.append(" ", this.arxivHtmlLink(entry, arxivDetails.id, dark));
      }
    }

    // Erratum info
    if (entry.publicationInfoErrata?.length) {
      const space = this.doc.createElement("span");
      space.textContent = " [";
      container.appendChild(space);

      let first = true;
      for (const errataEntry of entry.publicationInfoErrata) {
        const text = formatPublicationInfo(errataEntry.info, entry.year, {
          omitJournal: true,
        });
        if (!text) continue;

        if (!first) {
          const sep = this.doc.createElement("span");
          sep.textContent = "; ";
          container.appendChild(sep);
        }
        first = false;

        const labelText = `${errataEntry.label}: ${text}`;
        if (errataEntry.doi) {
          const errataUrl = `${DOI_ORG_URL}/${errataEntry.doi}`;
          container.appendChild(this.createExternalLink(labelText, errataUrl, dark));
        } else {
          const errataSpan = this.doc.createElement("span");
          errataSpan.textContent = labelText;
          container.appendChild(errataSpan);
        }
      }

      const closeBracket = this.doc.createElement("span");
      closeBracket.textContent = "]";
      container.appendChild(closeBracket);
    }
  }

  /**
   * "HTML", for the menu of the paper's HTML version: the list's own click
   * handler acts on it. Without an address, so that it has no link menu.
   * Drawn as a small tinted button in the links' colour, with a page icon
   * and a ▾ for its menu; inline, so that it does not make the line taller.
   * Once the snapshot is saved: green, as a PDF in the library, with ✓ in
   * the icon's place.
   * (Styles are set here: the panel has no stylesheet of its own.)
   */
  private arxivHtmlLink(
    entry: InspireReferenceEntry,
    id: string,
    dark: boolean,
  ): HTMLAnchorElement {
    const saved = this.adapter.arxivHtmlSaved?.(entry, id) ?? false;
    const link = this.doc.createElement("a");
    link.classList.add("zinspire-ref-entry__html");
    link.dataset.state = saved ? "saved" : "online";
    link.title = saved
      ? this.strings.arxivHtmlSavedTitle
      : this.strings.arxivHtmlTitle;
    applyMetaLinkStyle(link, dark);
    if (saved) {
      link.style.color = dark
        ? PDF_BUTTON_COLORS.greenDark
        : PDF_BUTTON_COLORS.greenLight;
    }
    const tint = (percent: number) =>
      `color-mix(in srgb, currentColor ${percent}%, transparent)`;
    Object.assign(link.style, {
      padding: "1px 4px",
      borderRadius: "4px",
      fontWeight: "600",
      whiteSpace: "nowrap",
      userSelect: "none",
      background: tint(13),
    });
    link.addEventListener("mouseenter", () => {
      link.style.background = tint(24);
    });
    link.addEventListener("mouseleave", () => {
      link.style.background = tint(13);
    });

    // Zotero's document icon, filled with the text's colour; ✓ once saved
    const icon = this.doc.createElement("span");
    if (saved) {
      // ✓, drawn, so that the text stays the label
      icon.style.cssText =
        "display: inline-block; width: 3px; height: 7px; margin-inline: 2px 4px; " +
        "vertical-align: 0; border: solid currentColor; " +
        "border-width: 0 2px 2px 0; transform: rotate(45deg);";
    } else {
      icon.style.cssText =
        "display: inline-block; width: 9px; height: 10px; margin-inline-end: 3px; " +
        "vertical-align: -1px; background: currentColor; " +
        'mask: url("chrome://zotero/skin/item-type/16/white/document.svg") center / contain no-repeat;';
    }
    // ▾, drawn, so that the text stays the label
    const arrow = this.doc.createElement("span");
    arrow.style.cssText =
      "display: inline-block; margin-inline-start: 3px; vertical-align: 2px; " +
      "border-inline: 3px solid transparent; border-top: 4px solid currentColor;";
    link.append(icon, this.strings.arxivHtml, arrow);
    return link;
  }

  /**
   * Create a clickable external link element.
   */
  private createExternalLink(text: string, url: string, dark: boolean): HTMLAnchorElement {
    const link = this.doc.createElement("a");
    link.href = url;
    link.textContent = text;
    applyMetaLinkStyle(link, dark);

    link.addEventListener("mouseenter", () => {
      link.style.textDecoration = "underline";
    });
    link.addEventListener("mouseleave", () => {
      link.style.textDecoration = "none";
    });
    link.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      Zotero.launchURL(url);
    });

    return link;
  }

  /**
   * Render link button with appropriate icon and color.
   */
  private renderLinkButton(button: HTMLButtonElement, isLinked: boolean): void {
    button.replaceChildren();
    button.dataset.state = isLinked ? "linked" : "unlinked";
    button.style.opacity = "1";
    button.style.cursor = "pointer";

    // Use createElementNS for XHTML compatibility
    const icon = this.doc.createElementNS("http://www.w3.org/1999/xhtml", "img") as HTMLImageElement;
    icon.src = "chrome://zotero/skin/itempane/16/related.svg";
    icon.width = 14;
    icon.height = 14;
    icon.setAttribute("draggable", "false");
    icon.style.margin = "0";
    icon.style.padding = "0";
    icon.style.display = "block";

    if (isLinked) {
      // Bright green for linked state
      icon.style.filter =
        "brightness(0) saturate(100%) invert(55%) sepia(95%) saturate(500%) hue-rotate(85deg) brightness(95%) contrast(95%)";
    } else {
      // Light gray for unlinked state
      icon.style.filter =
        "brightness(0) saturate(100%) invert(70%) sepia(0%) saturate(0%) hue-rotate(0deg) brightness(95%) contrast(85%)";
    }

    button.appendChild(icon);
  }
}
