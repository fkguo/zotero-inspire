import { config } from "../../../../package.json";
import { getString } from "../../../utils/locale";
import type { WindowReporter } from "./browserActions";
import type { BrowserEntry } from "./browserList";
import { button, html } from "./dom";
import { editablePaperCopies, savePaperNotes } from "./paperNotes";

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

  async open(entry: BrowserEntry, anchor: HTMLElement): Promise<void> {
    const primary = entry.localItemID;
    if (!primary || this.opening || this.isOpen || this.disposed) return;
    this.opening = true;
    try {
      const arxivID = entry.listing.id;
      const choices = await editablePaperCopies(
        entry.localItemIDs?.length ? entry.localItemIDs : [primary],
        arxivID,
      );
      if (this.disposed || !anchor.isConnected) return;
      if (choices.length) this.show(arxivID, choices);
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

  private show(arxivID: string, items: readonly Zotero.Item[]): void {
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
      void savePaperNotes(itemID, arxivID, text, additions)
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
      this.stopDragging = dragByTitle(dialog, title);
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

function dragByTitle(
  dialog: HTMLDialogElement,
  title: HTMLElement,
): (() => void) | undefined {
  const win = dialog.ownerDocument.defaultView;
  if (!win) return;
  let drag: { pointer: number; x: number; y: number } | undefined;

  const place = (x: number, y: number) => {
    const { width, height } = dialog.getBoundingClientRect();
    dialog.style.left = `${Math.max(0, Math.min(x, win.innerWidth - width))}px`;
    dialog.style.top = `${Math.max(0, Math.min(y, win.innerHeight - height))}px`;
  };
  const keepVisible = () => {
    if (!dialog.style.left) return;
    const { left, top } = dialog.getBoundingClientRect();
    place(left, top);
  };
  win.addEventListener("resize", keepVisible);

  title.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    event.preventDefault();
    title.setPointerCapture(event.pointerId);
    const { left, top } = dialog.getBoundingClientRect();
    dialog.style.position = "fixed";
    dialog.style.inset = "auto";
    dialog.style.margin = "0";
    place(left, top);
    drag = {
      pointer: event.pointerId,
      x: event.clientX - left,
      y: event.clientY - top,
    };
  });
  title.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointer !== event.pointerId) return;
    place(event.clientX - drag.x, event.clientY - drag.y);
  });
  const end = (event: PointerEvent) => {
    if (drag?.pointer === event.pointerId) drag = undefined;
  };
  title.addEventListener("pointerup", end);
  title.addEventListener("pointercancel", end);
  title.addEventListener("lostpointercapture", end);
  return () => win.removeEventListener("resize", keepVisible);
}

function field(doc: Document, text: string, control: HTMLElement): HTMLElement {
  const label = html(doc, "label", undefined, text);
  label.append(control);
  return label;
}
