import { getString } from "../../../utils/locale";
import {
  SearchHistoryStore,
  literatureSearchHistory,
} from "../../inspire/searchHistory";
import { button, html } from "./dom";
import type { EasySearchFilters } from "./inspireEasySearchQuery";

interface SearchChoice {
  query: string;
  filters?: EasySearchFilters;
}

// Country and RPP searches cannot be replayed from the native query text alone.
const easySearchHistory = new SearchHistoryStore(
  "inspire_browser_easy_search_history",
);

function readEasySearchHistory(): (SearchChoice & { timestamp: number })[] {
  return easySearchHistory.read().flatMap(({ query, timestamp }) => {
    try {
      const value = JSON.parse(query) as {
        query?: unknown;
        country?: string;
        institutions?: string[];
        rpp?: boolean;
      };
      if (typeof value.query !== "string" || !value.query.trim()) return [];
      const country =
        typeof value.country === "string" && Array.isArray(value.institutions)
          ? {
              name: value.country,
              institutionIds: new Set(
                value.institutions.filter((id) => /^\d+$/.test(id)),
              ),
            }
          : undefined;
      if (!country?.institutionIds.size && value.rpp !== true) return [];
      return [
        {
          query: value.query,
          filters: { country, rpp: value.rpp === true },
          timestamp,
        },
      ];
    } catch {
      return [];
    }
  });
}

export class InspireSearchHistory {
  readonly element: HTMLElement;
  private readonly trigger: HTMLButtonElement;
  private readonly menu: HTMLElement;
  private readonly list: HTMLElement;

  constructor(
    private readonly input: HTMLInputElement,
    private readonly select: (choice: SearchChoice) => void,
  ) {
    const doc = input.ownerDocument;
    this.element = html(doc, "div", "arxiv-browser__search-history");
    const label = getString("references-panel-search-history-tooltip");
    this.trigger = button(doc, "▾", () => this.toggle());
    this.trigger.title = label;
    this.trigger.setAttribute("aria-label", label);
    this.trigger.setAttribute("aria-expanded", "false");
    this.menu = html(doc, "div", "arxiv-browser__search-history-menu");
    this.menu.id = "arxiv-browser-inspire-search-history";
    this.trigger.setAttribute("aria-controls", this.menu.id);
    this.menu.hidden = true;
    this.list = html(doc, "div", "arxiv-browser__search-history-list");
    const clear = button(
      doc,
      getString("references-panel-search-clear-history"),
      () => {
        literatureSearchHistory.clear();
        easySearchHistory.clear();
        this.close();
        this.input.focus();
      },
      "arxiv-browser__search-history-clear",
    );
    this.menu.append(this.list, clear);
    this.element.append(this.trigger, this.menu);
    input.addEventListener("keydown", (event) => {
      if (
        event.key === "ArrowDown" &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        event.preventDefault();
        this.toggle();
      }
    });
    this.element.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !this.menu.hidden) {
        event.preventDefault();
        this.close();
        this.input.focus();
      }
    });
    this.element.addEventListener("focusout", (event) => {
      if (
        event.relatedTarget &&
        !this.element.contains(event.relatedTarget as Node)
      )
        this.close();
    });
  }

  remember(query: string, filters?: EasySearchFilters): void {
    if (!filters?.country && !filters?.rpp) {
      literatureSearchHistory.add(query);
      return;
    }
    easySearchHistory.add(
      JSON.stringify({
        query,
        country: filters.country?.name,
        institutions: filters.country
          ? [...filters.country.institutionIds].sort()
          : undefined,
        rpp: Boolean(filters.rpp),
      }),
    );
  }

  close = (): void => {
    this.menu.hidden = true;
    this.trigger.setAttribute("aria-expanded", "false");
    const doc = this.menu.ownerDocument;
    doc.removeEventListener("click", this.onOutsideClick, true);
    doc.defaultView?.removeEventListener("blur", this.close);
    doc.defaultView?.removeEventListener("resize", this.positionMenu);
  };

  private readonly onOutsideClick = (event: MouseEvent): void => {
    if (!event.composedPath().includes(this.element)) this.close();
  };

  private readonly positionMenu = (): void => {
    const win = this.menu.ownerDocument.defaultView;
    if (!win) return;
    const input = this.input.getBoundingClientRect();
    const top =
      Math.max(input.bottom, this.trigger.getBoundingClientRect().bottom) + 4;
    const margin = 8;
    const left = Math.max(
      margin,
      Math.min(input.left, win.innerWidth - this.menu.offsetWidth - margin),
    );
    this.menu.style.left = `${left}px`;
    this.menu.style.top = `${top}px`;
    this.menu.style.setProperty(
      "--history-available-height",
      `${Math.max(0, win.innerHeight - top - margin)}px`,
    );
  };

  private toggle(): void {
    if (!this.menu.hidden) {
      this.close();
      return;
    }
    const doc = this.input.ownerDocument;
    const choices = [
      ...readEasySearchHistory(),
      ...literatureSearchHistory.read(),
    ]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 10);
    this.list.replaceChildren(
      ...choices.map((choice: SearchChoice) => {
        const label = [
          choice.query === "*" && choice.filters ? "" : choice.query,
          choice.filters?.country?.name,
          choice.filters?.rpp ? "RPP" : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return button(
          doc,
          label,
          () => {
            this.close();
            this.select(choice);
          },
          "arxiv-browser__search-history-choice",
        );
      }),
    );
    this.menu.hidden = false;
    this.list.scrollTop = 0;
    this.positionMenu();
    doc.addEventListener("click", this.onOutsideClick, true);
    doc.defaultView?.addEventListener("blur", this.close);
    doc.defaultView?.addEventListener("resize", this.positionMenu);
    this.trigger.setAttribute("aria-expanded", "true");
    this.menu.querySelector("button")?.focus({ preventScroll: true });
  }
}
