import { beginReferenceImport } from "../../inspire/library/importGuard";
import { getString } from "../../../utils/locale";
import { getPref } from "../../../utils/prefs";
import { createItemFromInspireRecord } from "../../inspire/library/itemCreation";
import { findFullText } from "../../inspire/library/localPdf";
import { refreshLocalState } from "../../inspire/library/localStatus";
import { BatchImportManager } from "../../inspire/panel/BatchImportManager";
import { BatchToolbar } from "../../inspire/panel/BatchToolbar";
import type { InspireReferenceEntry } from "../../inspire/types";
import { windowReporter } from "./browserActions";
import { html } from "./dom";
import { LibraryActions, type LibraryActionsOptions } from "./libraryActions";
import { selectItemsDialog } from "./relatedItemsDialog";

export interface InspireLibraryOptions {
  pickTarget?: LibraryActionsOptions["pickTarget"];
  addRecord?: LibraryActionsOptions["addRecord"];
  pickRelated?: LibraryActionsOptions["pickRelated"];
}

export class InspireLibraryActions {
  readonly library: LibraryActions;
  readonly batch: BatchImportManager;
  readonly toolbar: BatchToolbar;
  readonly reporter: ReturnType<typeof windowReporter>;
  private singleJobs = 0;
  private readonly checked = new Map<string, InspireReferenceEntry>();

  constructor(
    root: HTMLElement,
    list: HTMLElement,
    options: InspireLibraryOptions,
    all: () => InspireReferenceEntry[],
    visible: () => InspireReferenceEntry[],
    update: (entry: InspireReferenceEntry) => void,
  ) {
    const doc = root.ownerDocument;
    const notices = html(doc, "div", "arxiv-browser__notices");
    root.append(notices);
    this.reporter = windowReporter(notices);
    this.library = new LibraryActions({
      reporter: this.reporter,
      host: root,
      list: () => list,
      showInLibrary: (ids) => {
        const main = Zotero.getMainWindow();
        void main?.ZoteroPane.selectItems([...ids]);
        main?.focus();
      },
      pickRelated:
        options.pickRelated ??
        ((id) =>
          doc.defaultView
            ? selectItemsDialog(doc.defaultView, id)
            : Promise.resolve([])),
      pickTarget: options.pickTarget,
      addRecord: options.addRecord,
    });
    this.batch = new BatchImportManager({
      getDocument: () => doc,
      getBody: () => root,
      getListElement: () => list,
      getAllEntries: () => [
        ...new Map([
          ...this.checked,
          ...all().map((entry) => [entry.id, entry] as const),
        ]).values(),
      ],
      getFilteredEntries: visible,
      reporter: this.reporter,
      promptForSaveTarget: async (anchor) => {
        this.library.batchTarget = await this.library.chooseTarget(anchor);
        return this.library.batchTarget;
      },
      summarize: (result) => this.library.reportBatch(result),
      onSelectionChange: (count) => {
        const ids = this.batch.getSelectedEntryIDs();
        for (const id of this.checked.keys())
          if (!ids.has(id)) this.checked.delete(id);
        for (const entry of visible())
          if (ids.has(entry.id)) this.checked.set(entry.id, entry);
        this.toolbar.update(count);
      },
      onImportStateChange: (busy) =>
        this.toolbar.setImportInProgress(busy || this.singleJobs > 0),
      updateRowStatus: update,
      importEntry: async (entry, target, signal) => {
        const release = beginReferenceImport(entry.recid!);
        try {
          const item =
            release &&
            (await (options.addRecord ?? createItemFromInspireRecord)(
              entry.recid!,
              target,
              signal,
            ));
          if (item) {
            if (getPref("auto_find_fulltext_on_import") === true)
              void findFullText(item.id);
            return { status: "added", route: "inspire", item, notes: [] };
          }
          return signal.aborted
            ? { status: "cancelled" }
            : {
                status: "failed",
                reason: "inspireRecord",
                message: getString("references-panel-toast-missing"),
              };
        } finally {
          release?.();
        }
      },
    });
    this.toolbar = new BatchToolbar(doc, {
      selectAll: () => this.batch.selectAll(),
      clearSelection: () => this.batch.clearSelection(),
      isImportInProgress: () => this.batch.isImportInProgress(),
      handleBatchImport: (anchor) =>
        this.singleJobs
          ? Promise.resolve(null)
          : this.batch.handleBatchImport(anchor),
    });
    this.toolbar.element.classList.add("arxiv-browser__bar");
  }

  async addOrRelate(
    entry: InspireReferenceEntry,
    anchor: HTMLElement,
    relate = false,
  ): Promise<void> {
    if (this.batch.isImportInProgress()) return;
    this.singleJobs += 1;
    this.toolbar.setImportInProgress(true);
    try {
      if (relate) await this.library.relateReference(entry, anchor);
      else await this.library.addReference(entry, anchor);
    } finally {
      this.singleJobs -= 1;
      this.toolbar.setImportInProgress(
        this.singleJobs > 0 || this.batch.isImportInProgress(),
      );
    }
  }

  async retry(entry: InspireReferenceEntry): Promise<void> {
    await refreshLocalState([entry]);
    if (entry.localStatusUnknown) {
      this.reporter.notify(
        getString("references-panel-library-lookup-failed-add"),
      );
    }
  }

  dispose(): void {
    this.batch.dispose();
    this.library.dispose();
  }
}
