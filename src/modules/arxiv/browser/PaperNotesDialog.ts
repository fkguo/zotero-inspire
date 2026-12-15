import { config } from "../../../../package.json";
import { makeDialogDraggable } from "../../../utils/dialogDrag";
import { getString } from "../../../utils/locale";
import type { WindowReporter } from "./browserActions";
import type { LocalPaper } from "../../inspire/library/localStatus";
import { button, html } from "./dom";
import {
  editablePaperCopies,
  savePaperNotes,
  type PaperNotesIdentity,
} from "./paperNotes";

export class PaperNotesDialog {
  private dialog: HTMLDialogElement | undefined;
  private stopDragging?: () => void;
  private opening = false;
  private disposed = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly reporter: Pick<WindowReporter, "notify">,
  ) {}

  get isOpen(): boolean {
    return Boolean(this.dialog?.open);
  }

  dispose(): void {
    this.disposed = true;
    this.stopDragging?.();
    this.stopDragging = undefined;
    this.dialog?.close();
    this.dialog?.remove();
    this.dialog = undefined;
  }

  async open(
    entry: LocalPaper & { listing?: { id: string } },
    anchor: HTMLElement,
  ): Promise<void> {
    const primary = entry.localItemID;
    if (!primary || this.opening || this.isOpen || this.disposed) return;
    this.opening = true;
    try {
      const identity = entry.listing?.id ?? entry;
      const choices = await editablePaperCopies(
        entry.localItemIDs?.length ? entry.localItemIDs : [primary],
        identity,
      );
      if (this.disposed || !anchor.isConnected) return;
      if (choices.length) this.show(identity, choices);
      else
        this.reporter.notify(
          getString("arxiv-browser-paper-notes-unavailable"),
        );
    } catch (error) {
      if (this.disposed) return;
      Zotero.debug(`[${config.addonName}] arXiv paper notes: ${error}`);
      this.reporter.notify(getString("arxiv-browser-paper-notes-unavailable"));
    } finally {
      this.opening = false;
    }
  }

  private show(
    identity: PaperNotesIdentity,
    items: readonly Zotero.Item[],
  ): void {
    const doc = this.root.ownerDocument;
    const dialog = html(doc, "dialog", "arxiv-browser__paper-notes");
    dialog.setAttribute("aria-labelledby", "arxiv-browser-paper-notes-title");
    const title = html(
      doc,
      "h2",
      "arxiv-browser__editor-title",
      getString("arxiv-browser-paper-notes"),
    );
    title.id = "arxiv-browser-paper-notes-title";
    const form = html(doc, "form");
    const labels = items.map(
      (item) => `${item.getDisplayTitle()} · ${item.library.name}`,
    );
    const target = html(doc, "select");
    items.forEach((item, index) => {
      const name = labels[index];
      const option = html(
        doc,
        "option",
        undefined,
        labels.indexOf(name) === labels.lastIndexOf(name)
          ? name
          : `${name} · ${item.key}`,
      );
      option.value = String(item.id);
      target.append(option);
    });
    if (items.length > 1) {
      form.append(
        field(doc, getString("arxiv-browser-paper-notes-copy"), target),
      );
    } else {
      form.append(
        html(doc, "p", "arxiv-browser__paper-notes-target", labels[0]),
      );
    }

    const note = html(doc, "textarea");
    note.rows = 5;
    const tags = html(doc, "input");
    tags.type = "text";
    const status = html(doc, "div");
    status.setAttribute("role", "status");
    const actions = html(doc, "div", "arxiv-browser__editor-actions");
    const cancel = button(
      doc,
      getString("references-panel-picker-cancel"),
      () => dialog.close(),
    );
    const save = html(
      doc,
      "button",
      "arxiv-browser__button",
      getString("arxiv-browser-paper-notes-save"),
    );
    save.type = "submit";
    save.disabled = true;
    actions.append(cancel, save);
    form.append(
      field(doc, getString("arxiv-browser-paper-notes-note"), note),
      field(doc, getString("arxiv-browser-paper-notes-tags"), tags),
      status,
      actions,
    );
    dialog.append(title, form);

    let saving = false;
    const inputTags = () => [
      ...new Set(
        tags.value
          .split(/[,;，；]/)
          .map((tag) => tag.trim().normalize("NFC"))
          .filter(Boolean),
      ),
    ];
    const update = () => {
      save.disabled = saving || (!note.value.trim() && !inputTags().length);
    };
    form.addEventListener("input", update);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (save.disabled) return;
      const itemID = Number(target.value);
      const text = note.value.trim();
      const additions = inputTags();
      saving = true;
      target.disabled = tags.disabled = note.disabled = cancel.disabled = true;
      status.textContent = "";
      update();
      void savePaperNotes(itemID, identity, text, additions)
        .then((saved) => {
          if (this.disposed) return;
          if (!saved) {
            status.textContent = getString(
              "arxiv-browser-paper-notes-unavailable",
            );
            return;
          }
          dialog.close();
          this.reporter.notify(getString("arxiv-browser-paper-notes-saved"));
        })
        .catch((error: unknown) => {
          Zotero.debug(
            `[${config.addonName}] arXiv paper notes save: ${error}`,
          );
          status.textContent = getString("arxiv-browser-paper-notes-failed");
        })
        .finally(() => {
          saving = false;
          target.disabled =
            tags.disabled =
            note.disabled =
            cancel.disabled =
              false;
          update();
        });
    });
    dialog.addEventListener("cancel", (event) => {
      if (saving) event.preventDefault();
    });
    dialog.addEventListener(
      "close",
      () => {
        if (this.dialog === dialog) {
          this.stopDragging?.();
          this.stopDragging = undefined;
          this.dialog = undefined;
        }
        dialog.remove();
      },
      { once: true },
    );
    this.root.append(dialog);
    this.dialog = dialog;
    try {
      dialog.showModal();
      this.stopDragging = makeDialogDraggable(dialog, title);
      note.focus();
    } catch (error) {
      this.stopDragging?.();
      this.stopDragging = undefined;
      this.dialog = undefined;
      dialog.remove();
      throw error;
    }
  }
}

function field(doc: Document, text: string, control: HTMLElement): HTMLElement {
  const label = html(doc, "label", undefined, text);
  label.append(control);
  return label;
}
