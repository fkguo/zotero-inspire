import { config } from "../../../../package.json";
import {
  showAbstractContextMenu,
  type ContextMenuItem,
} from "../../inspire/panel/abstractContextMenu";
import { entryTexkey } from "../../inspire/panel/entryTexkey";
import {
  isPaperFavorite,
  togglePaperFavorite,
} from "../../inspire/panel/paperFavorites";
import { isDarkMode } from "../../inspire/styles";
import {
  InspireLibraryActions,
  type InspireLibraryOptions,
} from "./InspireLibraryActions";
import { getString } from "../../../utils/locale";
import { getPref } from "../../../utils/prefs";
import { applyClickSelection } from "../../../utils/clickSelection";
import { copyToClipboard } from "../../inspire/apiUtils";
import {
  CITED_BY_MAX_RESULTS,
  FILTER_DEBOUNCE_MS,
  QUICK_FILTER_CONFIGS,
  type QuickFilterType,
  type InspireSortOption,
} from "../../inspire/constants";
import {
  applyQuickFilters,
  createDefaultFilterContext,
  savedQuickFilters,
  saveQuickFilters,
  setQuickFilter,
} from "../../inspire/filters";
import {
  findFullText,
  openAttachment,
  paperPdfAttachmentID,
  showFullTextSearch,
} from "../../inspire/library/localPdf";
import { loadedItem } from "../../inspire/library/localStatus";
import {
  fetchBibTeX,
  type fetchInspireAbstract,
} from "../../inspire/metadataService";
import {
  computeCitationStats,
  computeYearBins,
  computeYearStats,
  distributionBarCount,
  getEntryCitationValue,
  isCitationChartEntry,
  matchesChartFilter,
  renderDistributionBars,
  summarizeCitations,
  type ChartMode,
} from "../../inspire/panel/entryDistribution";
import {
  EntryListRenderer,
  type EntryRenderContext,
} from "../../inspire/panel/EntryListRenderer";
import { FilterHistoryInput } from "../../inspire/panel/FilterHistoryInput";
import { QuickFiltersControl } from "../../inspire/panel/QuickFiltersControl";
import { INSPIRE_SEARCH_PAGE_SIZE } from "../../inspire/panel/SearchService";
import type { InspireCitationSummary } from "../../inspire/panel/SearchStatistics";
import {
  getEntryFilterGroups,
  matchesEntryFilter,
} from "../../inspire/textUtils";
import type { ChartBin, InspireReferenceEntry } from "../../inspire/types";
import { button, checkbox, html } from "./dom";
import {
  InspireResultPreviews,
  resultAuthorQuery,
} from "./InspireResultPreviews";

const QUICK_FILTERS = QUICK_FILTER_CONFIGS.filter(
  ({ type }) => type !== "relatedOnly",
);
const NO_SELECTION = new Set<string>();

interface ResultsActions {
  select(entry: InspireReferenceEntry | undefined): void;
  refreshDetail?(entry: InspireReferenceEntry): void;
  search(query: string): void;
  loadPage(page: number): void;
  sortBy(sort: InspireSortOption): void;
  filtersChanged(active: boolean): void;
  changeCitationMode(): void;
  fetchAbstract?: typeof fetchInspireAbstract;
  library?: InspireLibraryOptions;
  launch(url: string): void;
}

interface RemotePaging {
  page: number;
  total: number;
}

interface ReadingPosition {
  selected?: string;
  scrollTop: number;
  page: number;
}

export interface InspireResultsPosition extends ReadingPosition {
  text: string;
  quick: QuickFilterType[];
  selectionMode: ChartMode;
  bins: string[];
  excludeSelf: boolean;
}

export interface InspireQueryStatistics {
  matched: number;
  years?: ReadonlyMap<number, number> | null;
  citations: Map<boolean, InspireCitationSummary | null>;
}

/** The sidebar's rows, quick filters and distribution chart in the browser. */
export class InspireSearchResults {
  private readonly doc: Document;
  private readonly list: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly chart: HTMLElement;
  private readonly filter: FilterHistoryInput;
  private readonly quick: QuickFiltersControl;
  private readonly renderer: EntryListRenderer;
  private readonly local: InspireLibraryActions;
  private markerTimer?: ReturnType<typeof setTimeout>;
  private readonly copyTimers = new Set<ReturnType<typeof setTimeout>>();
  private readonly copying = new Set<string>();
  private readonly finding = new Set<number>();
  private contextMenu?: XUL.MenuPopup;
  private disposed = false;
  private readonly previews: InspireResultPreviews;
  private readonly previous: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly pager: HTMLElement;
  private readonly scope: HTMLElement;
  private readonly year: HTMLButtonElement;
  private readonly citations: HTMLButtonElement;
  private readonly published: ReturnType<typeof checkbox>;
  private readonly smallGroup: ReturnType<typeof checkbox>;
  private readonly selfCitations: ReturnType<typeof checkbox>;
  private readonly feedback: HTMLElement;
  private readonly tools: HTMLElement;
  private readonly chartObserver?: ResizeObserver;
  private readonly quickFilters = savedQuickFilters();
  private readonly bins = new Set<string>();
  private filterGroups: string[][] = [];
  private entries: InspireReferenceEntry[] = [];
  private filtered: InspireReferenceEntry[] = [];
  private page = 0;
  private remotePaging?: RemotePaging;
  private queryStatistics?: InspireQueryStatistics;
  private busy = false;
  private selected?: InspireReferenceEntry;
  private mode: ChartMode = "year";
  private selectionMode: ChartMode = "year";
  private lastBin?: string;
  private loaded = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    root: HTMLElement,
    private readonly actions: ResultsActions,
  ) {
    this.quickFilters.delete("relatedOnly");
    this.doc = root.ownerDocument;
    const doc = this.doc;
    this.renderer = new EntryListRenderer({
      document: doc,
      pooled: false,
      adapter: {
        titleSuffix: "",
        arxivHtml: false,
      },
    });
    this.filter = new FilterHistoryInput(doc, {
      placeholder: getString("references-panel-filter-placeholder"),
      onInput: () => {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.updateFilters(), FILTER_DEBOUNCE_MS);
      },
    });
    this.filter.wrapper.classList.add("arxiv-browser__filter");
    this.filter.input.setAttribute(
      "aria-label",
      getString("references-panel-filter-placeholder"),
    );
    this.quick = new QuickFiltersControl(root, {
      configs: QUICK_FILTERS,
      active: () => this.quickFilters,
      onToggle: (type, enabled) => this.toggleQuick(type, enabled),
    });
    this.year = button(doc, getString("references-panel-chart-by-year"), () =>
      this.actions.sortBy("mostrecent"),
    );
    this.citations = button(
      doc,
      getString("references-panel-chart-by-citation"),
      () => this.actions.sortBy("mostcited"),
    );
    this.published = checkbox(
      doc,
      getString("references-panel-chart-published-only"),
      false,
      (enabled) => this.toggleQuick("publishedOnly", enabled),
    );
    this.published.label.title = getString(
      "references-panel-chart-published-only-tooltip",
    );
    this.smallGroup = checkbox(
      doc,
      getString("references-panel-chart-author-filter"),
      false,
      (enabled) => this.toggleQuick("smallAuthorGroup", enabled),
    );
    this.selfCitations = checkbox(
      doc,
      getString("references-panel-chart-selfcite-filter"),
      false,
      () => {
        this.actions.changeCitationMode();
        this.updateFilters();
      },
    );
    const clear = button(
      doc,
      getString("references-panel-chart-clear-filter"),
      () => this.clearFilters(),
    );

    this.tools = html(doc, "div", "arxiv-browser__inspire-results-tools");
    const filterBar = html(doc, "div", "arxiv-browser__bar");
    filterBar.append(this.filter.wrapper, this.quick.element, clear);
    const chartBar = html(doc, "div", "arxiv-browser__bar");
    chartBar.append(
      this.year,
      this.citations,
      this.published.label,
      this.smallGroup.label,
      this.selfCitations.label,
    );
    const summary = html(doc, "div", "arxiv-browser__bar");
    this.scope = html(doc, "span", "arxiv-browser__inspire-scope");
    this.stats = html(doc, "span", "arxiv-browser__inspire-stats");
    summary.append(this.scope, this.stats);
    this.chart = html(doc, "div", "arxiv-browser__inspire-chart");
    this.pager = html(doc, "span", "arxiv-browser__status");
    this.previous = button(doc, getString("arxiv-browser-page-previous"), () =>
      this.turn(-1),
    );
    this.next = button(doc, getString("arxiv-browser-page-next"), () =>
      this.turn(1),
    );
    this.feedback = html(doc, "span", "arxiv-browser__status");
    this.feedback.setAttribute("role", "status");
    const pages = html(doc, "div", "arxiv-browser__bar");
    pages.append(this.previous, this.next, this.pager, this.feedback);
    this.tools.append(filterBar, chartBar, summary, this.chart, pages);
    this.list = html(doc, "div", "arxiv-browser__list");
    this.local = new InspireLibraryActions(
      root,
      this.list,
      actions.library ?? {},
      () => this.entries,
      () => this.visibleEntries(),
      () => this.refreshRows(),
    );
    root.prepend(this.tools, this.local.toolbar.element, this.list);
    this.previews = new InspireResultPreviews(root, {
      search: actions.search,
      notify: (message) => {
        this.feedback.textContent = message;
      },
      fetchAbstract: actions.fetchAbstract,
    });
    this.list.addEventListener("scroll", this.hidePreviews);

    const Observer = doc.defaultView?.ResizeObserver;
    if (Observer) {
      let width = 0;
      this.chartObserver = new Observer(([box]) => {
        if (box.contentRect.width === width) return;
        width = box.contentRect.width;
        if (this.loaded) this.drawChart(this.filterTextAndQuick());
      });
      this.chartObserver.observe(this.chart);
    }
    this.render();
  }

  readingPosition(): ReadingPosition {
    return {
      selected: this.selected?.id,
      scrollTop: this.list.scrollTop,
      page: this.page,
    };
  }

  showReadingPosition(position: ReadingPosition): void {
    this.page = position.page;
    this.select(this.filtered.find((entry) => entry.id === position.selected));
    this.drawPage();
    this.list.scrollTop = position.scrollTop;
  }

  position(): InspireResultsPosition {
    return {
      ...this.readingPosition(),
      text: this.filter.value,
      quick: [...this.quickFilters],
      selectionMode: this.selectionMode,
      bins: [...this.bins],
      excludeSelf: this.excludesSelfCitations(),
    };
  }

  restoreFilters(
    position: InspireResultsPosition | undefined,
    mode: ChartMode,
  ): void {
    clearTimeout(this.timer);
    this.filter.input.value = position?.text ?? "";
    this.filter.hideHint();
    this.filterGroups = getEntryFilterGroups(this.filter.value);
    if (position) {
      this.quickFilters.clear();
      position.quick.forEach((type) => this.quickFilters.add(type));
    }
    this.bins.clear();
    this.lastBin = undefined;
    position?.bins.forEach((key) => this.bins.add(key));
    this.mode = mode;
    if (position) {
      this.selectionMode = position.selectionMode;
      this.selfCitations.input.checked = position.excludeSelf;
    }
  }

  get currentEntry(): InspireReferenceEntry | undefined {
    return this.selected;
  }

  notify(message: string): void {
    this.feedback.textContent = message;
  }

  renderAuthors(entry: InspireReferenceEntry, container: HTMLElement): void {
    this.renderer.appendAuthorLinks(
      container,
      entry,
      getPref("max_authors") || 3,
      isDarkMode(this.doc),
    );
    this.previews.attachAuthors(entry, container);
    container.addEventListener("click", (event) => {
      const link = (event.target as Element).closest<HTMLElement>(
        ".zinspire-ref-entry__author-link",
      );
      if (link) this.openAuthor(entry, link, event);
    });
  }

  refreshLibrary(): void {
    if (
      this.quickFilters.has("localItems") ||
      this.quickFilters.has("onlineItems")
    )
      this.render();
    else this.refreshRows();
  }

  refreshRows(): void {
    const byID = new Map(
      this.visibleEntries().map((entry) => [entry.id, entry]),
    );
    for (const child of Array.from(this.list.children)) {
      const row = child as HTMLDivElement;
      const entry = byID.get(row.dataset.entryId ?? "");
      if (!entry) continue;
      this.renderer.updateLocalState(row, entry);
      if (!entry.localItemID || !this.finding.has(entry.localItemID))
        this.renderer.updatePdfButton(
          row,
          entry,
          Boolean(paperPdfAttachmentID(entry)),
        );
      this.renderer.updateLinkState(row, this.local.library.isRelated(entry));
    }
  }

  handleKey(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (
      target.closest?.(
        "input, textarea, select, [contenteditable=true], dialog, [role=menu]",
      )
    )
      return;
    if (event.defaultPrevented || event.altKey) return;
    const key = event.key;
    if (event.ctrlKey || event.metaKey) {
      if (event.shiftKey && key.toLowerCase() === "c" && this.selected?.recid) {
        event.preventDefault();
        void this.copyBibtex(this.selected.recid);
      }
      return;
    }
    if (
      event.shiftKey ||
      this.doc.defaultView?.getSelection()?.isCollapsed === false
    )
      return;
    if (key === "n" || key === "p") {
      const next = key === "n";
      if (!(next ? this.next : this.previous).disabled) {
        event.preventDefault();
        this.turn(next ? 1 : -1);
      }
      return;
    }
    const rows = this.visibleEntries();
    const focused = this.selected;
    const selectedRow = Array.from(this.list.children).find(
      (row) => (row as HTMLElement).dataset.entryId === focused?.id,
    ) as HTMLElement | undefined;
    if (focused && selectedRow && /^[alx]$/.test(key)) {
      event.preventDefault();
      if (key === "x") {
        const checked = this.local.batch.getSelectedEntryIDs().has(focused.id);
        this.local.batch.setSelected([focused], !checked);
      } else {
        void this.changeLibrary(focused, selectedRow, key === "l");
      }
      return;
    }
    let index = rows.findIndex((entry) => entry === this.selected);
    switch (key) {
      case "j":
      case "ArrowDown":
        index += 1;
        break;
      case "k":
      case "ArrowUp":
        index = index < 0 ? rows.length - 1 : index - 1;
        break;
      case "Home":
        index = 0;
        break;
      case "End":
        index = rows.length - 1;
        break;
      case "Escape":
        this.select(undefined);
        return;
      case "Enter": {
        if (!this.selected || target.closest?.("a, button, [role=button]"))
          return;
        event.preventDefault();
        const url = this.selected.inspireUrl || this.selected.fallbackUrl;
        if (url) this.actions.launch(url);
        return;
      }
      default:
        return;
    }
    if (!rows.length) return;
    event.preventDefault();
    index = Math.max(0, Math.min(index, rows.length - 1));
    this.select(rows[index]);
    const row = this.list.children[index] as HTMLElement | undefined;
    row?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "nearest" });
  }

  setEntries(
    entries: InspireReferenceEntry[],
    reset = false,
    loaded = true,
  ): void {
    if (reset) {
      this.page = 0;
      this.select(undefined);
      this.list.scrollTop = 0;
      this.feedback.textContent = "";
    }
    this.loaded = loaded;
    this.entries = entries;
    this.render();
  }

  clearSelection(): void {
    this.local.batch.clearSelection();
  }

  setPaging(remotePaging: RemotePaging | undefined): void {
    this.remotePaging = remotePaging;
  }

  hasListFilters(): boolean {
    return this.hasTextOrQuickFilters() || this.bins.size > 0;
  }

  private hasTextOrQuickFilters(): boolean {
    return this.filterGroups.length > 0 || this.quickFilters.size > 0;
  }

  setQueryStatistics(stats: InspireQueryStatistics | undefined): void {
    this.queryStatistics = stats;
    if (this.loaded) this.drawChart(this.filterTextAndQuick());
  }

  excludesSelfCitations(): boolean {
    return this.selfCitations.input.checked;
  }

  setBusy(busy: boolean): void {
    this.busy = busy;
    if (this.loaded && this.filtered.length === 0) this.drawPage();
    else this.renderPager();
  }

  closePopup(): void {
    clearTimeout(this.markerTimer);
    this.contextMenu?.remove();
    this.contextMenu = undefined;
    this.quick.close();
    this.previews.close();
  }

  dispose(): void {
    this.disposed = true;
    this.closePopup();
    this.local.dispose();
    this.copyTimers.forEach(clearTimeout);
    this.copyTimers.clear();
    clearTimeout(this.timer);
    this.chartObserver?.disconnect();
    this.quick.dispose();
    this.list.removeEventListener("scroll", this.hidePreviews);
    this.previews.dispose();
  }

  private readonly hidePreviews = () => this.previews.hide();

  private readonly citationValue = (entry: InspireReferenceEntry) =>
    getEntryCitationValue(entry, this.selfCitations.input.checked);

  private persistQuickFilters(): void {
    const saved = new Set(this.quickFilters);
    if (savedQuickFilters().has("relatedOnly")) saved.add("relatedOnly");
    saveQuickFilters(saved);
  }

  private toggleQuick(type: QuickFilterType, enabled: boolean): void {
    if (!setQuickFilter(this.quickFilters, type, enabled)) return;
    this.persistQuickFilters();
    this.updateFilters();
  }

  private updateFilters(): void {
    this.page = 0;
    this.filterGroups = getEntryFilterGroups(this.filter.value);
    this.actions.filtersChanged(this.hasListFilters());
    this.render();
  }

  private clearFilters(): void {
    clearTimeout(this.timer);
    this.filter.clear();
    this.quickFilters.clear();
    this.persistQuickFilters();
    this.bins.clear();
    this.lastBin = undefined;
    this.updateFilters();
  }

  private filterTextAndQuick(): InspireReferenceEntry[] {
    if (!this.hasTextOrQuickFilters()) return this.entries;
    const context = createDefaultFilterContext(this.citationValue);
    return this.entries.filter(
      (entry) =>
        matchesEntryFilter(entry, this.filterGroups) &&
        applyQuickFilters(entry, this.quickFilters, context),
    );
  }

  private render(): void {
    this.tools.hidden = !this.loaded;
    this.quick.refresh();
    this.published.input.checked = this.quickFilters.has("publishedOnly");
    this.smallGroup.input.checked = this.quickFilters.has("smallAuthorGroup");
    this.year.setAttribute("aria-pressed", String(this.mode === "year"));
    this.citations.setAttribute(
      "aria-pressed",
      String(this.mode === "citation"),
    );
    const entries = this.filterTextAndQuick();
    this.drawChart(entries);
    this.filtered = this.bins.size
      ? entries.filter((entry) =>
          matchesChartFilter(
            entry,
            this.selectionMode,
            this.bins,
            this.citationValue,
          ),
        )
      : entries;
    if (
      !this.remotePaging &&
      this.mode === "citation" &&
      this.excludesSelfCitations()
    ) {
      this.filtered = [...this.filtered].sort(
        (a, b) => this.citationValue(b) - this.citationValue(a),
      );
    }
    this.drawPage();
  }

  private drawChart(entries: InspireReferenceEntry[]): void {
    this.chart.replaceChildren();
    const width = this.chart.clientWidth || 400;
    if (this.queryStatistics && !this.hasTextOrQuickFilters()) {
      this.drawQueryStatistics(this.queryStatistics, width);
      return;
    }
    this.scope.textContent = getString(
      this.hasTextOrQuickFilters()
        ? "arxiv-browser-inspire-stats-filtered"
        : "arxiv-browser-inspire-stats-loaded",
    );
    let mode = this.mode;
    let bins =
      mode === "year"
        ? computeYearStats(
            entries,
            distributionBarCount(width),
            this.selectedYearBins(),
          )
        : [];
    if (!bins.length && entries.length) {
      mode = "citation";
      bins = computeCitationStats(entries, this.citationValue);
    }
    this.stats.textContent = this.formatStatistics(
      entries.length,
      summarizeCitations(
        entries.filter(isCitationChartEntry),
        this.citationValue,
      ),
    );
    this.appendCiteableCount(
      entries.length,
      entries.filter(isCitationChartEntry).length,
    );
    this.drawBins(width, bins, mode);
  }

  private formatStatistics(
    papers: number,
    {
      total,
      hIndex,
      average,
    }: Pick<InspireCitationSummary, "total" | "hIndex" | "average">,
  ): string {
    return getString(
      this.selfCitations.input.checked
        ? "arxiv-browser-inspire-stats-no-self"
        : "arxiv-browser-inspire-stats",
      {
        args: {
          papers,
          citations: total,
          hIndex,
          average: average.toFixed(1),
        },
      },
    );
  }

  private drawQueryStatistics(
    stats: InspireQueryStatistics,
    width: number,
  ): void {
    this.scope.textContent = getString("arxiv-browser-inspire-stats-all");
    const citation = stats.citations.get(this.excludesSelfCitations());
    this.stats.textContent = citation
      ? this.formatStatistics(citation.matched, citation)
      : getString(
          citation === null
            ? "arxiv-browser-inspire-stats-error"
            : "arxiv-browser-inspire-stats-loading",
          { args: { papers: stats.matched } },
        );
    if (citation) this.appendCiteableCount(citation.matched, citation.citeable);
    if (
      this.mode === "year" &&
      (stats.years?.size || this.selectedYearBins()?.size)
    ) {
      this.drawBins(
        width,
        computeYearBins(
          stats.years ?? new Map(),
          distributionBarCount(width),
          this.selectedYearBins(),
        ),
        "year",
      );
    } else if (
      citation &&
      (this.mode === "citation" || stats.years?.size === 0)
    ) {
      this.drawBins(width, citation.bins, "citation");
    } else if (this.mode === "year" && stats.years === null) {
      this.chart.textContent = getString("arxiv-browser-inspire-chart-error");
    }
  }

  private appendCiteableCount(matched: number, citeable: number): void {
    if (matched === citeable) return;
    this.stats.append(
      " · ",
      getString("arxiv-browser-inspire-stats-citeable", {
        args: { papers: citeable },
      }),
    );
  }

  private selectedYearBins(): ReadonlySet<string> | undefined {
    return this.selectionMode === "year" ? this.bins : undefined;
  }

  private drawBins(width: number, bins: ChartBin[], mode: ChartMode): void {
    if (!bins.length) return;
    renderDistributionBars(
      this.chart,
      width,
      bins,
      this.selectionMode === mode ? this.bins : NO_SELECTION,
      (key, event) => {
        if (this.selectionMode !== mode) {
          this.selectionMode = mode;
          this.bins.clear();
          this.lastBin = undefined;
        }
        applyClickSelection(
          this.bins,
          key,
          bins.map((bin) => bin.key),
          this.lastBin,
          event,
        );
        this.lastBin = key;
        this.updateFilters();
      },
    );
  }

  private turn(offset: number): void {
    if (this.remotePaging) {
      this.actions.loadPage(this.remotePaging.page + offset);
      return;
    }
    this.page += offset;
    this.list.scrollTop = 0;
    this.drawPage();
  }

  private renderPager(): void {
    const remote = this.remotePaging;
    const total = remote?.total ?? this.filtered.length;
    const reachable = remote ? Math.min(total, CITED_BY_MAX_RESULTS) : total;
    const pages = Math.max(1, Math.ceil(reachable / INSPIRE_SEARCH_PAGE_SIZE));
    this.page = Math.min(this.page, pages - 1);
    const page = remote?.page ?? this.page + 1;
    this.previous.disabled = (Boolean(remote) && this.busy) || page <= 1;
    this.next.disabled = (Boolean(remote) && this.busy) || page >= pages;
    this.pager.textContent = total
      ? getString("arxiv-browser-inspire-search-page", {
          args: { page, pages, total },
        })
      : "";
  }

  private visibleEntries(): InspireReferenceEntry[] {
    return this.remotePaging
      ? this.filtered
      : this.filtered.slice(
          this.page * INSPIRE_SEARCH_PAGE_SIZE,
          (this.page + 1) * INSPIRE_SEARCH_PAGE_SIZE,
        );
  }

  private drawPage(): void {
    this.hidePreviews();
    this.renderPager();
    const visible = this.visibleEntries();
    if (this.selected) {
      this.select(
        this.filtered.find((entry) => entry.id === this.selected?.id),
      );
    }

    if (!visible.length) {
      this.list.replaceChildren(
        html(
          this.doc,
          "div",
          "arxiv-browser__empty",
          getString(
            this.busy
              ? "arxiv-browser-inspire-search-running"
              : this.entries.length
                ? "references-panel-no-match"
                : this.loaded
                  ? "references-panel-search-empty"
                  : "references-panel-search-prompt",
          ),
        ),
      );
      return;
    }

    const context: EntryRenderContext = {
      selectedEntryIDs: this.local.batch.getSelectedEntryIDs(),
      focusedEntryID: this.selected?.id,
      viewMode: "search",
      maxAuthors: getPref("max_authors") || 3,
      getCitationValue: this.citationValue,
      hasPdf: (entry) => Boolean(paperPdfAttachmentID(entry)),
      isRelated: (entry) => this.local.library.isRelated(entry),
    };
    const fragment = this.doc.createDocumentFragment();
    for (const entry of visible) {
      const row = this.renderer.createRow(entry, context);
      row.classList.add("arxiv-browser__inspire-result");
      row.tabIndex = -1;
      const title = row.querySelector<HTMLElement>(
        ".zinspire-ref-entry__title-link",
      );
      if (title) {
        title.classList.add("arxiv-browser__inspire-result-title");
        this.previews.attachTitle(entry, title);
      }
      this.previews.attachAuthors(entry, row);
      const dot = row.querySelector<HTMLElement>(".zinspire-ref-entry__dot");
      if (dot) {
        dot.tabIndex = 0;
        dot.setAttribute("role", "button");
        dot.addEventListener("keydown", (event) => {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            void this.activateMarker(entry, dot);
          }
        });
      }
      row.addEventListener("click", (event) => this.onRowClick(event, entry));
      row.addEventListener("dblclick", (event) => {
        if (
          !(event.target as Element).closest(".zinspire-ref-entry__dot") ||
          !entry.localItemID
        )
          return;
        clearTimeout(this.markerTimer);
        const pdf = paperPdfAttachmentID(entry);
        if (pdf) void openAttachment(pdf);
        else this.notify(getString("references-panel-toast-no-pdf"));
      });
      row.addEventListener("contextmenu", (event) =>
        this.openRowMenu(event, row, entry),
      );
      fragment.append(row);
    }
    this.list.replaceChildren(fragment);
  }

  private select(entry: InspireReferenceEntry | undefined): void {
    if (this.selected === entry) return;
    this.selected = entry;
    this.list
      .querySelectorAll<HTMLDivElement>(".arxiv-browser__inspire-result")
      .forEach((row) => {
        this.renderer.updateFocusState(row, row.dataset.entryId === entry?.id);
      });
    this.actions.select(entry);
  }

  private openAuthor(
    entry: InspireReferenceEntry,
    link: HTMLElement,
    event: MouseEvent,
  ): void {
    event.preventDefault();
    const index = Number(link.dataset.authorIndex);
    const author = entry.authorSearchInfos?.[index];
    const fullName = entry.authors[index];
    if (author) this.actions.search(resultAuthorQuery(author));
    else if (fullName) this.actions.search(resultAuthorQuery({ fullName }));
  }

  private onRowClick(event: MouseEvent, entry: InspireReferenceEntry): void {
    this.hidePreviews();
    const target = event.target as Element;
    if (target.closest(".zinspire-ref-entry__checkbox")) {
      this.local.batch.handleCheckboxClick(entry, event);
      return;
    }
    const action = target.closest<HTMLElement>(
      "a, button, .zinspire-ref-entry__dot",
    );
    if (!action) {
      this.select(entry);
      return;
    }
    if (action.matches(".zinspire-ref-entry__author-link")) {
      this.openAuthor(entry, action, event);
    } else if (
      action.matches(".zinspire-ref-entry__stats-button") &&
      entry.recid
    ) {
      this.actions.search(`refersto:recid:${entry.recid}`);
    } else if (action.matches(".zinspire-ref-entry__bibtex") && entry.recid) {
      void this.copyBibtex(entry.recid, action as HTMLButtonElement);
    } else if (action.matches(".zinspire-ref-entry__texkey")) {
      void this.copyEntry(
        `key:${entry.id}`,
        () => entryTexkey(entry),
        "texkey",
        action as HTMLButtonElement,
      );
    } else if (action.matches(".zinspire-ref-entry__pdf")) {
      if (action.dataset.url) this.actions.launch(action.dataset.url);
      else void this.openPdf(action as HTMLButtonElement, entry);
    } else if (action.matches(".zinspire-ref-entry__dot")) {
      clearTimeout(this.markerTimer);
      this.markerTimer = setTimeout(
        () => void this.activateMarker(entry, action),
        250,
      );
    } else if (action.matches(".zinspire-ref-entry__link")) {
      void this.changeLibrary(entry, action, true);
    } else if (action.matches("a")) {
      event.preventDefault();
      if (action.matches(".zinspire-ref-entry__title-link")) this.select(entry);
      const url = (action as HTMLAnchorElement).getAttribute("href") ?? "";
      if (/^https?:\/\//.test(url)) this.actions.launch(url);
    }
  }

  private async activateMarker(
    entry: InspireReferenceEntry,
    marker: HTMLElement,
  ): Promise<void> {
    if (!marker.isConnected) return;
    if (entry.localStatusUnknown) {
      await this.local.retry(entry);
      this.refreshLibrary();
      this.actions.refreshDetail?.(entry);
    } else if (entry.localItemID) {
      const main = Zotero.getMainWindow();
      main?.focus();
      void main?.ZoteroPane.selectItem(entry.localItemID);
    } else {
      await this.changeLibrary(entry, marker);
    }
  }

  private async changeLibrary(
    entry: InspireReferenceEntry,
    anchor: HTMLElement,
    relate = false,
  ): Promise<void> {
    try {
      await this.local.addOrRelate(entry, anchor, relate);
      if (this.disposed) return;
      this.refreshLibrary();
      this.actions.refreshDetail?.(entry);
    } catch (error) {
      Zotero.debug(`[${config.addonName}] INSPIRE library action: ${error}`);
      this.notify(getString("references-panel-toast-missing"));
    }
  }

  private openRowMenu(
    event: MouseEvent,
    row: HTMLElement,
    entry: InspireReferenceEntry,
  ): void {
    if (typeof (this.doc as any).createXULElement !== "function") return;
    const link = (event.target as Element).closest<HTMLAnchorElement>(
      "a[href]",
    );
    const items: ContextMenuItem[] = [];
    if (link && /^https?:\/\//.test(link.getAttribute("href") ?? "")) {
      items.push(
        {
          label: getString("references-panel-copy-link"),
          run: () => void copyToClipboard(link.href),
        },
        {
          label: getString("references-panel-open-link"),
          run: () => this.actions.launch(link.href),
        },
      );
    }
    if (entry.recid || entry.localItemID) {
      const favorite = isPaperFavorite(entry.recid, entry.localItemID);
      const presentation =
        entry.localItemID &&
        loadedItem(entry.localItemID)?.itemType === "presentation";
      items.push({
        label: getString(
          presentation
            ? favorite
              ? "references-panel-favorite-presentation-remove"
              : "references-panel-favorite-presentation-add"
            : favorite
              ? "references-panel-favorite-paper-remove"
              : "references-panel-favorite-paper-add",
        ),
        run: () =>
          togglePaperFavorite(entry, (message) => this.notify(message)),
      });
    }
    if (!items.length) return;
    event.preventDefault();
    this.contextMenu = showAbstractContextMenu(event, row, {
      document: this.doc,
      notify: (text) => this.notify(text),
      selectionOnly: true,
      latex: false,
      items,
    });
  }

  private copyBibtex(recid: string, button?: HTMLButtonElement): Promise<void> {
    return this.copyEntry(
      `bib:${recid}`,
      () => fetchBibTeX(recid),
      "bibtex",
      button,
    );
  }

  private async copyEntry(
    key: string,
    load: () => Promise<string | null>,
    kind: "bibtex" | "texkey",
    button?: HTMLButtonElement,
  ): Promise<void> {
    if (this.copying.has(key)) return;
    this.copying.add(key);
    const original = button?.textContent ?? "";
    if (button) {
      button.disabled = true;
      button.textContent = "⏳";
    }
    let copied = false;
    try {
      const text = await load();
      if (!this.disposed && text) copied = await copyToClipboard(text);
    } catch (error) {
      Zotero.debug(`[${config.addonName}] INSPIRE copy: ${error}`);
    } finally {
      this.copying.delete(key);
    }
    if (this.disposed) return;
    this.notify(
      getString(`references-panel-${kind}-${copied ? "copied" : "failed"}`),
    );
    if (!button?.isConnected) return;
    button.textContent = copied ? "✓" : "✗";
    const timer = setTimeout(() => {
      this.copyTimers.delete(timer);
      if (!button.isConnected) return;
      button.disabled = false;
      button.textContent = original;
    }, 1500);
    this.copyTimers.add(timer);
  }

  private async openPdf(
    control: HTMLButtonElement,
    entry: InspireReferenceEntry,
  ): Promise<void> {
    const id = entry.localItemID;
    if (!id) return;
    const pdf = paperPdfAttachmentID(entry);
    if (pdf) {
      await openAttachment(pdf);
      return;
    }
    if (control.dataset.state !== "find-pdf" || this.finding.has(id)) return;
    this.finding.add(id);
    try {
      await showFullTextSearch(
        control,
        findFullText(id),
        () => control.isConnected,
        {
          pdfOpen: getString("references-panel-pdf-open"),
          pdfFind: getString("references-panel-pdf-find"),
        },
      );
    } finally {
      this.finding.delete(id);
      if (!this.disposed) this.refreshRows();
    }
  }
}
