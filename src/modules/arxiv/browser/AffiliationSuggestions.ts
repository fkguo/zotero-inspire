import { getString } from "../../../utils/locale";
import { createAbortController } from "../../inspire/utils";
import { html } from "./dom";
import {
  suggestAffiliations,
  type InstitutionChoice,
} from "./inspireSearchAffiliation";

/** The input retains focus while the user navigates its institution choices. */
export class AffiliationSuggestions {
  readonly element: HTMLElement;
  private timer?: ReturnType<typeof setTimeout>;
  private request?: { controller?: AbortController };
  private choices: InstitutionChoice[] = [];
  private active = -1;
  private selected?: InstitutionChoice;

  constructor(
    private readonly input: HTMLInputElement,
    private readonly fields: HTMLElement,
  ) {
    const doc = input.ownerDocument;
    this.element = html(doc, "div", "arxiv-browser__affiliation-suggestions");
    this.element.id = "arxiv-browser-affiliation-suggestions";
    this.element.setAttribute("role", "listbox");
    this.element.setAttribute(
      "aria-label",
      getString("arxiv-browser-easy-affiliation"),
    );
    this.element.hidden = true;
    input.autocomplete = "off";
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", this.element.id);
    input.setAttribute("aria-expanded", "false");
    input.addEventListener("input", () => {
      this.reset();
      const query = input.value.trim();
      if (query.length < 2) return;
      this.timer = setTimeout(() => void this.lookup(query), 250);
    });
    input.addEventListener("blur", () => this.close());
    input.addEventListener("keydown", this.onKey);
    this.element.addEventListener("mousedown", (event) => {
      if ((event.target as Element).closest("[role=option]"))
        event.preventDefault();
    });
  }

  get selectedID(): number | undefined {
    return this.input.value === this.selected?.label
      ? this.selected.id
      : undefined;
  }

  reset(): void {
    this.selected = undefined;
    this.close();
  }

  close(): void {
    clearTimeout(this.timer);
    this.request?.controller?.abort();
    this.request = undefined;
    this.element.hidden = true;
    this.input.setAttribute("aria-expanded", "false");
    this.input.removeAttribute("aria-activedescendant");
    this.fields.removeEventListener("scroll", this.position);
    this.input.ownerDocument.defaultView?.removeEventListener(
      "resize",
      this.position,
    );
  }

  private async lookup(value: string): Promise<void> {
    this.close();
    const request = { controller: createAbortController() };
    this.request = request;
    try {
      const choices = await suggestAffiliations(
        value,
        request.controller?.signal,
      );
      if (this.request !== request || this.input.value.trim() !== value) return;
      this.request = undefined;
      if (choices.length) this.show(choices);
    } catch (error) {
      if (this.request === request) {
        this.request = undefined;
        Zotero.debug(`[Easy Search] Institution suggestions: ${error}`);
      }
    }
  }

  private show(choices: InstitutionChoice[]): void {
    this.choices = choices;
    this.active = -1;
    const doc = this.input.ownerDocument;
    this.element.replaceChildren(
      ...choices.map((choice, index) => {
        const option = html(doc, "div", "arxiv-browser__affiliation-option");
        option.id = `${this.element.id}-${choice.id}`;
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");
        option.append(html(doc, "div", undefined, choice.name));
        const details = [
          ...new Set(
            [
              choice.label === choice.name ? "" : choice.label,
              choice.location,
            ].filter(Boolean),
          ),
        ].join(" · ");
        if (details)
          option.append(
            html(doc, "div", "arxiv-browser__affiliation-location", details),
          );
        option.addEventListener("click", () => this.choose(index));
        return option;
      }),
    );
    this.element.hidden = false;
    this.input.setAttribute("aria-expanded", "true");
    this.element.scrollTop = 0;
    this.position();
    this.fields.addEventListener("scroll", this.position);
    doc.defaultView?.addEventListener("resize", this.position);
  }

  private readonly position = (): void => {
    const win = this.input.ownerDocument.defaultView;
    if (!win) return;
    const anchor = this.input.getBoundingClientRect();
    const area = this.fields.getBoundingClientRect();
    if (anchor.bottom < area.top || anchor.top > area.bottom) {
      this.close();
      return;
    }
    const top = anchor.bottom + 4;
    const left = Math.max(
      8,
      Math.min(anchor.left, win.innerWidth - this.element.offsetWidth - 8),
    );
    this.element.style.left = `${left}px`;
    this.element.style.top = `${top}px`;
    this.element.style.maxHeight = `${Math.min(250, Math.max(0, win.innerHeight - top - 8))}px`;
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey)
      return;
    if (this.element.hidden) {
      const query = this.input.value.trim();
      if (event.key === "ArrowDown" && query.length >= 2 && !this.selectedID) {
        event.preventDefault();
        void this.lookup(query);
      }
      return;
    }
    switch (event.key) {
      case "Escape":
        this.close();
        break;
      case "Enter":
        if (this.active < 0) return;
        this.choose(this.active);
        break;
      case "ArrowDown":
      case "ArrowUp": {
        const step = event.key === "ArrowDown" ? 1 : -1;
        const index =
          this.active < 0 && step < 0
            ? this.choices.length - 1
            : this.active + step;
        this.element.children[this.active]?.setAttribute(
          "aria-selected",
          "false",
        );
        this.active = Math.max(0, Math.min(index, this.choices.length - 1));
        const option = this.element.children[this.active];
        option.setAttribute("aria-selected", "true");
        this.input.setAttribute("aria-activedescendant", option.id);
        option.scrollIntoView?.({ block: "nearest" });
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  };

  private choose(index: number): void {
    this.selected = this.choices[index];
    this.input.value = this.selected.label;
    this.close();
    this.input.focus({ preventScroll: true });
  }
}
