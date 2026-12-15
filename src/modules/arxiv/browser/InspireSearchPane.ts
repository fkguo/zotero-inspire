import { config } from "../../../../package.json";
import { getString } from "../../../utils/locale";
import { renderSupSubText } from "../../../utils/mathTitle";
import {
  CITED_BY_MAX_RESULTS,
  INSPIRE_SORT_OPTIONS,
  isInspireSortOption,
  type InspireSortOption,
} from "../../inspire/constants";
import {
  entryArxivId,
  refreshLocalState,
} from "../../inspire/library/localStatus";
import { renderMathContent } from "../../inspire/mathRenderer";
import { fetchInspireAbstract } from "../../inspire/metadataService";
import { FilterHistoryInput } from "../../inspire/panel/FilterHistoryInput";
import {
  fetchInspireSearch,
  fetchInspireSearchPage,
  INSPIRE_SEARCH_PAGE_SIZE,
  RPP_EDITION,
  type InspireSearchPage,
} from "../../inspire/panel/SearchService";
import {
  fetchInspireSearchCitations,
  fetchInspireSearchYears,
} from "../../inspire/panel/SearchStatistics";
import { literatureSearchHistory } from "../../inspire/searchHistory";
import type { InspireReferenceEntry } from "../../inspire/types";
import { createAbortController, LRUCache } from "../../inspire/utils";
import { navigationKey } from "./ArxivBrowserView";
import { InspireSearchHistory } from "./InspireSearchHistory";
import { showAbstractContextMenu } from "../../inspire/panel/abstractContextMenu";
import { PaperNotesDialog } from "./PaperNotesDialog";
import type { InspireLibraryOptions } from "./InspireLibraryActions";
import { abstractPageUrl } from "./browserActions";
import { button, html } from "./dom";
import { createEasySearch } from "./InspireEasySearch";
import type { EasySearchFilters } from "./inspireEasySearchQuery";
import {
  InspireSearchResults,
  type InspireQueryStatistics,
  type InspireResultsPosition,
} from "./InspireSearchResults";
import { PaneDivider } from "./PaneDivider";

export interface InspireSearchPaneOptions {
  fetchEntries?: typeof fetchInspireSearch;
  fetchPage?: typeof fetchInspireSearchPage;
  fetchYears?: typeof fetchInspireSearchYears;
  fetchCitations?: typeof fetchInspireSearchCitations;
  fetchAbstract?: typeof fetchInspireAbstract;
  launch?: (url: string) => void;
  followLibrary?: (listener: () => void) => () => void;
  followItems?: (listener: () => void) => () => void;
  library?: InspireLibraryOptions;
}

interface SearchPosition {
  query: string;
  sort: InspireSortOption;
  filters?: EasySearchFilters;
}

interface NavigationPosition {
  search: SearchPosition;
  results: InspireResultsPosition;
  page: number;
  unfiltered?: ReturnType<InspireSearchResults["readingPosition"]>;
}

interface StatisticsRequest {
  query: string;
  controller?: AbortController;
  summary: InspireQueryStatistics;
  pendingCitations: Set<boolean>;
}

export class InspireSearchPane {
  private readonly input: FilterHistoryInput;
  private readonly history: InspireSearchHistory;
  private readonly back: HTMLButtonElement;
  private readonly forward: HTMLButtonElement;
  private readonly prior: NavigationPosition[] = [];
  private readonly next: NavigationPosition[] = [];
  private restoring?: NavigationPosition;
  private unfiltered?: ReturnType<InspireSearchResults["readingPosition"]>;
  private readonly doc: Document;
  private readonly detail: HTMLElement;
  private readonly cancel: HTMLButtonElement;
  private readonly status: HTMLElement;
  private readonly sort: HTMLSelectElement;
  private readonly divider: PaneDivider;
  private readonly cancelEasySearch: () => void;
  private readonly countryButton: HTMLButtonElement;
  private readonly rppButton: HTMLButtonElement;
  private readonly results: InspireSearchResults;
  private readonly stopFollowingLibrary?: () => void;
  private readonly stopFollowingItems?: () => void;
  private readonly notes: PaperNotesDialog;
  private notesButton?: HTMLButtonElement;
  private abstractMenu?: XUL.MenuPopup;
  private readonly abstracts = new LRUCache<string, string>(50);
  private readonly pages = new LRUCache<number, InspireSearchPage>(12);
  private filters?: EasySearchFilters;
  private position?: SearchPosition;
  private currentPage?: { number: number; data: InspireSearchPage };
  private filteringAcrossPages = false;
  private fullEntries?: InspireReferenceEntry[];
  private entries: InspireReferenceEntry[] = [];
  private request?: { controller: AbortController | undefined };
  private statistics?: StatisticsRequest;
  private detailRequest?: { controller: AbortController | undefined };
  private disposed = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly options: InspireSearchPaneOptions = {},
  ) {
    const doc = root.ownerDocument;
    this.doc = doc;
    this.input = new FilterHistoryInput(doc, {
      placeholder: getString("references-panel-search-placeholder"),
      store: literatureSearchHistory,
      onInput: () => {
        this.cancelEasySearch();
        this.history.close();
      },
      rememberOnSubmit: false,
      onSubmit: () => this.submitQuery(),
    });
    this.history = new InspireSearchHistory(
      this.input.input,
      ({ query, filters }) => {
        this.setFilters(filters);
        this.input.input.value = query;
        this.submitQuery();
        this.focus();
      },
    );
    this.back = button(doc, "←", () => this.navigate("back"));
    this.forward = button(doc, "→", () => this.navigate("forward"));
    for (const [control, name, key] of [
      [this.back, "arxiv-browser-back", Zotero.isMac ? "⌘[" : "Alt+←"],
      [this.forward, "arxiv-browser-forward", Zotero.isMac ? "⌘]" : "Alt+→"],
    ] as const) {
      control.title = getString(name, { args: { key } });
      control.setAttribute("aria-label", control.title);
    }
    this.updateNavigation();
    this.input.wrapper.classList.add("arxiv-browser__search");
    this.input.input.setAttribute(
      "aria-label",
      getString("references-panel-search-placeholder"),
    );

    this.sort = html(doc, "select", "arxiv-browser__select");
    this.sort.setAttribute(
      "aria-label",
      getString("references-panel-sort-label"),
    );
    for (const value of INSPIRE_SORT_OPTIONS) {
      const option = html(
        doc,
        "option",
        undefined,
        getString(
          value === "mostrecent"
            ? "references-panel-sort-mostrecent"
            : "references-panel-sort-mostcited",
        ),
      );
      option.value = value;
      this.sort.append(option);
    }
    this.sort.addEventListener("change", () => {
      if (isInspireSortOption(this.sort.value))
        this.changeSort(this.sort.value);
    });
    const search = button(doc, getString("arxiv-browser-inspire-search"), () =>
      this.submitQuery(),
    );
    const easy = createEasySearch(doc, (query, submit, filters) => {
      this.setFilters(filters);
      this.input.input.value = query;
      this.input.hideHint();
      this.focus();
      if (submit) this.submitQuery();
    });
    this.cancelEasySearch = easy.cancel;
    this.countryButton = button(doc, "", () => this.clearFilter("country"));
    this.countryButton.title = getString("arxiv-browser-easy-country-clear");
    this.rppButton = button(
      doc,
      getString("arxiv-browser-easy-rpp-active", {
        args: { edition: String(RPP_EDITION) },
      }),
      () => this.clearFilter("rpp"),
    );
    this.rppButton.title = getString("arxiv-browser-easy-rpp-clear");
    this.setFilters(undefined);
    this.cancel = button(doc, getString("arxiv-browser-cancel"), () => {
      this.stop();
      this.status.textContent = getString(
        "arxiv-browser-inspire-search-stopped",
        {
          args: { count: this.entries.length },
        },
      );
    });
    this.cancel.hidden = true;
    this.status = html(doc, "span", "arxiv-browser__status");
    this.status.setAttribute("role", "status");
    const toolbar = html(
      doc,
      "div",
      "arxiv-browser__bar arxiv-browser__inspire-toolbar",
    );
    toolbar.append(
      this.back,
      this.forward,
      this.input.wrapper,
      this.history.element,
      search,
      easy.toggle,
      this.countryButton,
      this.rppButton,
      this.sort,
      this.cancel,
      this.status,
    );

    const main = html(doc, "div", "arxiv-browser__main");
    const left = html(doc, "div", "arxiv-browser__list-pane");
    this.results = new InspireSearchResults(left, {
      select: (entry) => this.showDetail(entry),
      refreshDetail: (entry) => {
        if (this.results.currentEntry === entry) this.updateNoteButton(entry);
      },
      library: options.library,
      search: (query) => {
        this.setFilters(undefined);
        this.input.input.value = query;
        this.submitQuery();
      },
      loadPage: (page) => void this.loadPage(page),
      sortBy: (sort) => this.changeSort(sort),
      filtersChanged: (active) => this.updateFilterScope(active),
      changeCitationMode: () => void this.loadQueryCitations(),
      fetchAbstract: options.fetchAbstract,
      launch: (url) => this.launch(url),
    });
    this.divider = new PaneDivider(
      main,
      left,
      html(doc, "div", "arxiv-browser__divider"),
    );
    this.detail = html(doc, "div", "arxiv-browser__detail");
    this.notes = new PaperNotesDialog(root, {
      notify: (message) => this.results.notify(message),
    });
    main.append(left, this.divider.element, this.detail);
    root.append(toolbar, easy.form, main);
    root.addEventListener("keydown", this.onKeyDown);
    this.showDetail(undefined);
    this.stopFollowingLibrary = options.followLibrary?.(() => {
      void this.markLibrary(this.entries);
    });
    this.stopFollowingItems = options.followItems?.(() =>
      this.results.refreshRows(),
    );
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (
      event.defaultPrevented ||
      this.root.hidden ||
      this.root.ownerDocument.querySelector(
        ".zinspire-collection-picker__overlay",
      ) ||
      this.root.querySelector("dialog[open], .arxiv-browser__backdrop")
    )
      return;
    const direction = navigationKey(event, Boolean(Zotero.isMac));
    if (direction) {
      event.preventDefault();
      this.navigate(direction);
    } else {
      this.results.handleKey(event);
    }
  };

  focus(): void {
    this.input.input.focus();
  }

  hidePopups(): void {
    this.cancelEasySearch();
    this.history.close();
    this.results.closePopup();
    this.abstractMenu?.remove();
    this.abstractMenu = undefined;
  }

  dispose(): void {
    this.disposed = true;
    this.root.removeEventListener("keydown", this.onKeyDown);
    this.cancelEasySearch();
    this.stop();
    this.stopStatistics();
    this.detailRequest?.controller?.abort();
    this.stopFollowingLibrary?.();
    this.stopFollowingItems?.();
    this.hidePopups();
    this.notes.dispose();
    this.results.dispose();
    this.divider.dispose();
  }

  private submitQuery(): void {
    const query = this.input.value.trim();
    if (!query) return;
    this.cancelEasySearch();
    this.history.close();
    this.history.remember(query, this.filters);
    this.input.hideHint();
    this.search(query, this.filters);
  }

  private navigationPosition(): NavigationPosition | undefined {
    if (!this.position) return undefined;
    return {
      search: this.position,
      results: this.results.position(),
      page: this.currentPage?.number ?? this.restoring?.page ?? 1,
      unfiltered: this.unfiltered,
    };
  }

  private updateNavigation(): void {
    this.back.disabled = !this.prior.length;
    this.forward.disabled = !this.next.length;
  }

  private navigate(direction: "back" | "forward"): void {
    const stack = direction === "back" ? this.prior : this.next;
    const target = stack.pop();
    if (!target) return;
    const current = this.navigationPosition();
    if (current) (direction === "back" ? this.next : this.prior).push(current);
    this.input.input.value = target.search.query;
    this.sort.value = target.search.sort;
    this.setFilters(target.search.filters);
    this.search(
      target.search.query,
      target.search.filters,
      false,
      target.results,
      target,
    );
  }

  private clearFilter(key: keyof EasySearchFilters): void {
    const position = this.position;
    const applied = this.filters === position?.filters;
    const remaining = { ...this.filters, [key]: undefined };
    const filters = remaining.country || remaining.rpp ? remaining : undefined;
    this.setFilters(filters);
    if (position && applied) this.search(position.query, filters);
    this.focus();
  }

  private setFilters(filters: EasySearchFilters | undefined): void {
    this.filters = filters;
    const country = filters?.country;
    this.countryButton.hidden = !country;
    this.rppButton.hidden = !filters?.rpp;
    if (country) {
      this.countryButton.textContent = getString(
        "arxiv-browser-easy-country-active",
        {
          args: { country: country.name },
        },
      );
    }
  }

  private changeSort(sort: InspireSortOption): void {
    this.sort.value = sort;
    const current = this.position;
    if (!current || current.sort === sort) return;
    const criteria = this.results.position();
    this.search(current.query, current.filters, true, {
      ...criteria,
      bins: [],
    });
  }

  private search(
    query: string,
    filters: EasySearchFilters | undefined,
    remember = true,
    criteria?: InspireResultsPosition,
    restore?: NavigationPosition,
  ): void {
    if (!query) return;
    const previous = this.navigationPosition();
    if (remember && previous) {
      if (this.prior.length === 20) this.prior.shift();
      this.prior.push(previous);
      this.next.length = 0;
    }
    this.updateNavigation();
    const value = this.sort.value;
    const sort = isInspireSortOption(value) ? value : "mostrecent";
    const resorting =
      this.position?.query === query &&
      this.position.sort !== sort &&
      this.position.filters === filters;
    this.restoring = restore;
    this.unfiltered = restore?.unfiltered;
    this.stop();
    if (!resorting) this.stopStatistics();
    this.entries = [];
    this.currentPage = undefined;
    this.fullEntries = undefined;
    this.filteringAcrossPages = false;
    this.pages.clear();
    this.results.setPaging(undefined);
    this.results.clearSelection();
    this.results.restoreFilters(
      criteria,
      sort === "mostcited" ? "citation" : "year",
    );
    if (!resorting) this.results.setQueryStatistics(undefined);
    this.results.setEntries([], true, resorting);
    if (resorting) void this.loadQueryCitations();
    const position = { query, sort, filters };
    this.position = position;
    // Country and RPP depend on local metadata and require inspecting the hits.
    if (filters?.country || filters?.rpp) void this.loadAll(position);
    else void this.loadPage(restore?.page ?? 1);
  }

  private stop(): void {
    this.request?.controller?.abort();
    this.request = undefined;
    this.cancel.hidden = true;
    this.results.setBusy(false);
  }

  private startRequest() {
    const request = { controller: createAbortController() };
    this.request = request;
    this.cancel.hidden = false;
    this.results.setBusy(true);
    this.status.textContent = getString("arxiv-browser-inspire-search-running");
    return request;
  }

  private showPage(
    page: number,
    data: InspireSearchPage,
    preserveBins = false,
  ): void {
    this.currentPage = { number: page, data };
    this.entries = data.entries;
    this.initializeLibraryMarks(this.entries);
    this.results.setPaging(
      data.total > INSPIRE_SEARCH_PAGE_SIZE
        ? { page, total: data.total }
        : undefined,
    );
    if (!this.statistics && this.position && data.total > 0) {
      void this.loadQueryStatistics(this.position.query, data.total);
    }
    if (preserveBins || this.restoring) {
      this.results.setEntries(this.entries);
    } else {
      this.results.setEntries(this.entries, true);
    }
    void this.markLibrary(this.entries);
    this.showLimit(data.total);
    this.updateFilterScope(this.results.hasListFilters());
    if (!this.filteringAcrossPages) this.finishRestore();
  }

  private finishRestore(): void {
    if (!this.restoring) return;
    this.results.showReadingPosition(this.restoring.results);
    this.restoring = undefined;
  }

  private stopStatistics(): void {
    this.statistics?.controller?.abort();
    this.statistics = undefined;
  }

  private async loadQueryStatistics(
    query: string,
    matched: number,
  ): Promise<void> {
    const request: StatisticsRequest = {
      query,
      controller: createAbortController(),
      summary: { matched, citations: new Map() },
      pendingCitations: new Set(),
    };
    this.statistics = request;
    this.results.setQueryStatistics(request.summary);
    void this.loadQueryCitations();
    const loadYears = this.options.fetchYears ?? fetchInspireSearchYears;
    try {
      request.summary.years = await loadYears(
        query,
        request.controller?.signal,
      );
    } catch (error) {
      if (this.statistics !== request) return;
      request.summary.years = null;
      Zotero.debug(`[${config.addonName}] INSPIRE search years: ${error}`);
    }
    if (this.statistics === request)
      this.results.setQueryStatistics(request.summary);
  }

  private async loadQueryCitations(): Promise<void> {
    const request = this.statistics;
    const excludeSelf = this.results.excludesSelfCitations();
    if (
      !request ||
      request.pendingCitations.has(excludeSelf) ||
      request.summary.citations.get(excludeSelf)
    )
      return;
    const loadCitations =
      this.options.fetchCitations ?? fetchInspireSearchCitations;
    request.pendingCitations.add(excludeSelf);
    request.summary.citations.delete(excludeSelf);
    try {
      const citation = await loadCitations(
        request.query,
        excludeSelf,
        request.controller?.signal,
      );
      request.summary.citations.set(excludeSelf, citation);
    } catch (error) {
      if (this.statistics !== request) return;
      request.summary.citations.set(excludeSelf, null);
      Zotero.debug(`[${config.addonName}] INSPIRE search citations: ${error}`);
    } finally {
      request.pendingCitations.delete(excludeSelf);
    }
    if (this.statistics === request)
      this.results.setQueryStatistics(request.summary);
  }

  private async loadPage(page: number): Promise<void> {
    if (!this.position || this.request || page < 1) return;
    const { query, sort } = this.position;
    const cached = this.pages.get(page);
    if (cached) {
      this.showPage(page, cached);
      return;
    }
    const request = this.startRequest();
    try {
      const fetchPage = this.options.fetchPage ?? fetchInspireSearchPage;
      const data = await fetchPage({
        query,
        sort,
        page,
        signal: request.controller?.signal,
      });
      if (this.request !== request) return;
      this.stop();
      this.pages.set(page, data);
      this.showPage(page, data);
    } catch (error) {
      if (this.request !== request) return;
      Zotero.debug(
        `[${config.addonName}] INSPIRE browser search page ${page}: ${error}`,
      );
      this.stop();
      this.status.textContent = getString(
        "arxiv-browser-inspire-search-failed",
      );
    }
  }

  private requiresSelfCitationSort(): boolean {
    return (
      this.position?.sort === "mostcited" &&
      this.results.excludesSelfCitations()
    );
  }

  private updateFilterScope(active: boolean): void {
    const currentPage = this.currentPage;
    if (
      !this.position ||
      !currentPage ||
      currentPage.data.total <= INSPIRE_SEARCH_PAGE_SIZE
    )
      return;
    if (!active && !this.requiresSelfCitationSort()) {
      if (!this.filteringAcrossPages) return;
      this.stop();
      this.filteringAcrossPages = false;
      this.showPage(currentPage.number, currentPage.data, true);
      if (this.unfiltered) this.results.showReadingPosition(this.unfiltered);
      this.unfiltered = undefined;
      return;
    }
    if (this.filteringAcrossPages && (this.request || this.fullEntries)) return;
    this.stop();
    if (!this.unfiltered) this.unfiltered = this.results.readingPosition();
    this.filteringAcrossPages = true;
    this.results.setPaging(undefined);
    if (this.fullEntries) {
      this.entries = this.fullEntries;
      this.results.setEntries(this.entries);
      void this.markLibrary(this.entries);
      this.showLimit(currentPage.data.total);
      this.finishRestore();
    } else {
      if (this.requiresSelfCitationSort()) this.results.setEntries([]);
      void this.loadAll(this.position);
    }
  }

  private showLimit(total: number): void {
    this.status.textContent =
      total > CITED_BY_MAX_RESULTS
        ? getString(
            this.requiresSelfCitationSort()
              ? "arxiv-browser-inspire-sorted-limit"
              : "arxiv-browser-easy-filtered-limit",
            {
              args: { limit: CITED_BY_MAX_RESULTS },
            },
          )
        : "";
  }

  private async loadAll({
    query,
    sort,
    filters,
  }: SearchPosition): Promise<void> {
    const request = this.startRequest();
    let total = 0;
    let marked = 0;
    const update = (entries: InspireReferenceEntry[]) => {
      const batch = entries.slice(marked);
      marked = entries.length;
      this.initializeLibraryMarks(batch);
      this.entries = entries;
      this.results.setEntries(entries);
      if (batch.length) void this.markLibrary(batch);
    };
    try {
      const fetchEntries = this.options.fetchEntries ?? fetchInspireSearch;
      const entries = await fetchEntries({
        query,
        sort,
        signal: request.controller?.signal,
        requireComplete: true,
        filters: filters && {
          institutionIds: filters.country?.institutionIds,
          rpp: filters.rpp,
        },
        onProgress: (entries, found, scanned = entries.length) => {
          if (this.request !== request) return;
          total = found ?? total;
          // A partial page cannot establish the order without self-citations.
          if (!this.requiresSelfCitationSort()) update(entries);
          this.status.textContent = getString(
            "arxiv-browser-inspire-search-progress",
            {
              args: { scanned, total: Math.min(total, CITED_BY_MAX_RESULTS) },
            },
          );
        },
      });
      if (this.request !== request) return;
      if (this.entries !== entries || marked !== entries.length)
        update(entries);
      if (this.filteringAcrossPages) this.fullEntries = entries;
      this.stop();
      this.showLimit(total);
      this.finishRestore();
    } catch (error) {
      if (this.request !== request) return;
      Zotero.debug(`[${config.addonName}] INSPIRE browser search: ${error}`);
      this.stop();
      this.status.textContent = getString(
        this.entries.length
          ? "arxiv-browser-inspire-search-partial"
          : "arxiv-browser-inspire-search-failed",
      );
    }
  }

  private initializeLibraryMarks(entries: InspireReferenceEntry[]): void {
    for (const entry of entries) {
      if (entry.recid) entry.id = `inspire:${entry.recid}`;
      if (!entry.localItemID) entry.localStatusUnknown = true;
    }
  }

  private async markLibrary(batch: InspireReferenceEntry[]): Promise<void> {
    if (!batch.length) return;
    try {
      const changed = await refreshLocalState(batch);
      if (changed.length && !this.disposed) {
        this.results.refreshLibrary();
        this.updateNoteButton(this.results.currentEntry);
      }
    } catch (error) {
      Zotero.debug(
        `[${config.addonName}] INSPIRE browser library lookup: ${error}`,
      );
    }
  }

  private updateNoteButton(entry: InspireReferenceEntry | undefined): void {
    if (this.notesButton) this.notesButton.hidden = !entry?.localItemID;
  }

  private showDetail(entry: InspireReferenceEntry | undefined): void {
    this.abstractMenu?.remove();
    this.abstractMenu = undefined;
    this.notesButton = undefined;
    this.detailRequest?.controller?.abort();
    this.detailRequest = undefined;
    const doc = this.doc;
    this.detail.scrollTop = 0;
    if (!entry) {
      this.detail.replaceChildren(
        html(
          doc,
          "div",
          "arxiv-browser__empty",
          getString("arxiv-browser-detail-empty"),
        ),
      );
      return;
    }
    const title = html(doc, "h2", "arxiv-browser__detail-title");
    renderSupSubText(title, entry.title);
    const actions = html(doc, "div", "arxiv-browser__detail-actions");
    const inspireUrl = entry.inspireUrl;
    if (inspireUrl)
      actions.append(
        button(doc, getString("arxiv-browser-inspire-open"), () =>
          this.launch(inspireUrl),
        ),
      );
    const arxivId = entryArxivId(entry);
    if (arxivId)
      actions.append(
        button(doc, getString("arxiv-browser-inspire-open-arxiv"), () =>
          this.launch(abstractPageUrl(arxivId)),
        ),
      );
    this.notesButton = button(
      doc,
      getString("arxiv-browser-paper-notes-button"),
      () => {
        if (this.notesButton && this.results.currentEntry === entry)
          void this.notes.open(entry, this.notesButton);
      },
    );
    actions.append(this.notesButton);
    this.updateNoteButton(entry);
    const authors = html(doc, "div", "arxiv-browser__detail-authors");
    this.results.renderAuthors(entry, authors);
    this.detail.replaceChildren(title, authors);
    if (entry.summary)
      this.detail.append(
        html(doc, "div", "arxiv-browser__detail-line", entry.summary),
      );
    this.detail.append(actions);

    const cached =
      entry.abstract || (entry.recid && this.abstracts.get(entry.recid));
    const abstract = html(doc, "div", "arxiv-browser__detail-abstract");
    this.detail.append(abstract);
    abstract.addEventListener("contextmenu", (event) => {
      if (
        !abstract.dataset.latexSource ||
        typeof (doc as any).createXULElement !== "function"
      )
        return;
      event.preventDefault();
      this.abstractMenu = showAbstractContextMenu(event, abstract, {
        document: doc,
        notify: (message) => this.results.notify(message),
      });
    });
    if (cached) {
      abstract.dataset.latexSource = cached;
      void renderMathContent(cached, abstract);
    } else if (entry.recid) {
      abstract.textContent = getString("references-panel-loading-abstract");
      void this.loadAbstract(entry.recid, abstract);
    }
  }

  private async loadAbstract(
    recid: string,
    element: HTMLElement,
  ): Promise<void> {
    const request = { controller: createAbortController() };
    this.detailRequest = request;
    const fetchAbstract = this.options.fetchAbstract ?? fetchInspireAbstract;
    const result = await fetchAbstract(recid, request.controller?.signal).catch(
      () => null,
    );
    if (this.disposed || this.detailRequest !== request) return;
    this.detailRequest = undefined;
    if (result) {
      this.abstracts.set(recid, result);
      element.dataset.latexSource = result;
      void renderMathContent(result, element);
    } else {
      element.textContent = getString("references-panel-no-abstract");
    }
  }

  private launch(url: string): void {
    if (this.options.launch) this.options.launch(url);
    else Zotero.launchURL(url);
  }
}
