import {
  applyAbstractTooltipStyle,
  positionFloatingElement,
} from "../../pickerUI";
import { copyToClipboard } from "../apiUtils";
import { TOOLTIP_HIDE_DELAY_MS, TOOLTIP_SHOW_DELAY_MS } from "../constants";
import { getCachedStrings } from "../formatters";
import { renderMathContent } from "../mathRenderer";
import { fetchInspireAbstract } from "../metadataService";
import type { InspireReferenceEntry } from "../types";
import { createAbortController } from "../utils";
import { selectedTextIn, showAbstractContextMenu } from "./abstractContextMenu";

interface AbstractHoverOptions {
  container: Element;
  notify(message: string): void;
  fetchAbstract?: typeof fetchInspireAbstract;
}

/** Selectable title-hover abstract used by the sidebar and INSPIRE browser. */
export class AbstractHoverTooltip {
  private tooltip?: HTMLDivElement;
  private showTimer?: ReturnType<typeof setTimeout>;
  private hideTimer?: ReturnType<typeof setTimeout>;
  private frame?: number;
  private active?: { anchor: HTMLElement; controller?: AbortController };
  private menu?: XUL.MenuPopup;

  constructor(private readonly options: AbstractHoverOptions) {}

  schedule(entry: InspireReferenceEntry, anchor: HTMLElement): void {
    this.hide();
    const active = { anchor, controller: createAbortController() };
    this.active = active;
    this.showTimer = setTimeout(() => {
      this.showTimer = undefined;
      if (anchor.isConnected) void this.show(entry, active);
    }, TOOLTIP_SHOW_DELAY_MS);
  }

  leave(related: Node | null): void {
    if (related && this.tooltip?.contains(related)) this.scheduleHide();
    else this.hide();
  }

  reposition(anchor: HTMLElement): void {
    const win = anchor.ownerDocument.defaultView;
    if (
      anchor !== this.active?.anchor ||
      !win ||
      this.frame !== undefined ||
      this.tooltip?.style.display !== "block"
    )
      return;
    this.frame = win.requestAnimationFrame(() => {
      this.frame = undefined;
      if (!this.position(anchor)) this.hide();
    });
  }

  hide(): void {
    clearTimeout(this.showTimer);
    clearTimeout(this.hideTimer);
    if (this.frame !== undefined) {
      this.active?.anchor.ownerDocument.defaultView?.cancelAnimationFrame(
        this.frame,
      );
      this.frame = undefined;
    }
    this.active?.controller?.abort();
    this.active = undefined;
    const menu = this.menu;
    this.menu = undefined;
    menu?.hidePopup();
    menu?.remove();
    if (this.tooltip) {
      this.tooltip.style.display = "none";
      this.tooltip.replaceChildren();
      delete this.tooltip.dataset.latexSource;
    }
  }

  dispose(): void {
    this.hide();
    this.tooltip?.ownerDocument.removeEventListener(
      "keydown",
      this.copySelection,
      true,
    );
    this.tooltip?.remove();
    this.tooltip = undefined;
  }

  private scheduleHide(): void {
    if (this.menu) return;
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.hide(), TOOLTIP_HIDE_DELAY_MS);
  }

  private readonly copySelection = (event: KeyboardEvent): void => {
    const tooltip = this.tooltip;
    if (
      !tooltip ||
      tooltip.style.display !== "block" ||
      !(event.ctrlKey || event.metaKey) ||
      event.key.toLowerCase() !== "c"
    )
      return;
    const win = tooltip.ownerDocument.defaultView;
    const selection = win?.getSelection();
    if (
      !selection?.rangeCount ||
      !tooltip.contains(selection.getRangeAt(0).commonAncestorContainer)
    )
      return;
    const text = selectedTextIn(win);
    if (!text) return;
    event.preventDefault();
    event.stopPropagation();
    void copyToClipboard(text);
  };

  private getTooltip(): HTMLDivElement {
    if (this.tooltip) return this.tooltip;
    const doc = this.options.container.ownerDocument;
    const tooltip = doc.createElementNS(
      "http://www.w3.org/1999/xhtml",
      "div",
    ) as HTMLDivElement;
    tooltip.className = "zinspire-abstract-tooltip";
    applyAbstractTooltipStyle(tooltip);
    tooltip.addEventListener("mouseenter", () => clearTimeout(this.hideTimer));
    tooltip.addEventListener("mouseleave", () => this.scheduleHide());
    tooltip.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const menu = showAbstractContextMenu(event, tooltip, {
        document: doc,
        notify: this.options.notify,
        onOpen: () => clearTimeout(this.hideTimer),
        onClose: () => {
          if (this.menu !== menu) return;
          this.menu = undefined;
          if (this.active) this.scheduleHide();
        },
      });
      this.menu = menu;
    });
    this.options.container.appendChild(tooltip);
    doc.addEventListener("keydown", this.copySelection, true);
    this.tooltip = tooltip;
    return tooltip;
  }

  private position(anchor: HTMLElement): boolean {
    return Boolean(
      this.tooltip &&
      anchor.isConnected &&
      positionFloatingElement(this.tooltip, anchor, {
        spacing: 12,
        edgeMargin: 10,
        fallbackWidth: 400,
        fallbackHeight: 150,
      }),
    );
  }

  private async show(
    entry: InspireReferenceEntry,
    active: NonNullable<AbstractHoverTooltip["active"]>,
  ): Promise<void> {
    const tooltip = this.getTooltip();
    if (!this.position(active.anchor)) return;
    tooltip.style.display = "block";
    const strings = getCachedStrings();
    const content = tooltip.ownerDocument.createElementNS(
      "http://www.w3.org/1999/xhtml",
      "div",
    );
    content.textContent = strings.loadingAbstract;
    tooltip.replaceChildren(content);
    const item = entry.localItemID && Zotero.Items.get(entry.localItemID);
    const local = item ? item.getField("abstractNote") : undefined;
    let abstract =
      entry.abstract ?? (typeof local === "string" ? local.trim() : "");
    if (entry.abstract === undefined && !abstract && entry.recid) {
      const fetchAbstract = this.options.fetchAbstract ?? fetchInspireAbstract;
      try {
        abstract =
          (await fetchAbstract(entry.recid, active.controller?.signal)) ?? "";
      } catch {
        abstract = "";
      }
    }
    if (this.active !== active || !active.anchor.isConnected) return;
    if (abstract) entry.abstract = abstract;
    const text = abstract.trim() || strings.noAbstract;
    tooltip.dataset.latexSource = text;
    await renderMathContent(text, content);
    if (this.active === active && !this.position(active.anchor)) this.hide();
  }
}
