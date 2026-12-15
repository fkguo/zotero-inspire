import type { FluentMessageId } from "../../../../typings/i10n";
import { getString } from "../../../utils/locale";
import { RPP_EDITION } from "../../inspire/panel/SearchService";
import { createAbortController } from "../../inspire/utils";
import { AffiliationSuggestions } from "./AffiliationSuggestions";
import { button, html } from "./dom";
import { easySearchJournalOptions } from "./inspireEasySearchJournals";
import {
  buildEasySearchQuery,
  type EasySearchFilters,
  type EasySearchFields,
} from "./inspireEasySearchQuery";

const inputs = {
  author: "arxiv-browser-easy-author",
  title: "arxiv-browser-easy-title",
  citation: "arxiv-browser-easy-citation",
  report: "arxiv-browser-easy-report",
  affiliation: "arxiv-browser-easy-affiliation",
  collaboration: "arxiv-browser-easy-collaboration",
  keywords: "arxiv-browser-easy-keywords",
  country: "arxiv-browser-easy-country",
  eprint: "arxiv-browser-easy-arxiv-id",
  volumePage: "arxiv-browser-easy-volume-page",
  year: "arxiv-browser-easy-year",
} as const;

const archives = [
  "acc-phys",
  "astro-ph",
  "gr-qc",
  "hep-ex",
  "hep-lat",
  "hep-ph",
  "hep-th",
  "nucl-ex",
  "nucl-th",
  "physics",
  "quant-ph",
];

type Choice = readonly [string, string];
type FilterName = keyof EasySearchFields;
const CUSTOM_JOURNAL = "__custom__";

/** The original SPIRES fields, with an editable INSPIRE query as their output. */
export function createEasySearch(
  doc: Document,
  useQuery: (
    query: string,
    submit: boolean,
    filters?: EasySearchFilters,
  ) => void,
) {
  const form = html(doc, "form", "arxiv-browser__easy-search");
  form.id = "arxiv-browser-easy-search";
  form.hidden = true;
  const controls = new Map<FilterName, HTMLInputElement | HTMLSelectElement>();
  let pending: { controller: AbortController | undefined } | undefined;

  const toggle = button(doc, getString("arxiv-browser-easy-search"), () => {
    setExpanded(form.hidden);
    if (form.hidden) {
      cancel();
    } else {
      body.scrollTop = 0;
      controls.get("author")?.focus({ preventScroll: true });
    }
  });
  toggle.classList.add("arxiv-browser__easy-toggle");
  const chevron = html(doc, "span", "arxiv-browser__easy-chevron", "▾");
  chevron.setAttribute("aria-hidden", "true");
  toggle.append(chevron);
  toggle.setAttribute("aria-controls", form.id);
  toggle.setAttribute("aria-expanded", "false");

  const body = html(doc, "div", "arxiv-browser__easy-fields");
  form.append(body);
  for (const field of [
    "author",
    "title",
    "citation",
    "report",
    "affiliation",
    "collaboration",
    "keywords",
    "country",
  ] as const) {
    addText(body, field);
  }

  const affiliation = new AffiliationSuggestions(
    controls.get("affiliation") as HTMLInputElement,
    body,
  );
  form.append(affiliation.element);

  const eprints = group();
  addSelect(eprints, "archive", "arxiv-browser-easy-eprint-type", [
    ["", getString("arxiv-browser-easy-any-type")],
    ...archives.map((value): Choice => [value, value]),
  ]);
  addText(eprints, "eprint");

  const thresholds = group();
  const any: Choice = ["", getString("arxiv-browser-easy-any")];
  const yes: Choice = ["yes", getString("arxiv-browser-easy-yes")];
  addSelect(thresholds, "topcite", "arxiv-browser-easy-topcite", [
    any,
    ...["50", "100", "500", "1000"].map(
      (value): Choice => [value, value + "+"],
    ),
  ]);
  addSelect(thresholds, "rpp", "arxiv-browser-easy-rpp", [any, yes]);
  controls.get("rpp")?.setAttribute(
    "title",
    getString("arxiv-browser-easy-rpp-coverage", {
      args: { edition: String(RPP_EDITION) },
    }),
  );

  const publications = group();
  const journal = addSelect(
    publications,
    "journal",
    "arxiv-browser-easy-journal",
    [
      ["", getString("arxiv-browser-easy-any-journal")],
      [CUSTOM_JOURNAL, getString("arxiv-browser-easy-other-journal")],
      ...easySearchJournalOptions,
    ],
  );
  addText(publications, "volumePage");
  const customJournalLabel = html(
    doc,
    "label",
    "arxiv-browser__easy-custom-journal",
    getString("arxiv-browser-easy-custom-journal"),
  );
  const customJournal = html(doc, "input");
  customJournal.type = "text";
  customJournal.name = "customJournal";
  customJournalLabel.append(customJournal);
  publications.append(customJournalLabel);
  setCustomJournalVisible(false);
  journal.addEventListener("change", () => {
    const visible = journal.value === CUSTOM_JOURNAL;
    setCustomJournalVisible(visible);
    if (visible) customJournal.focus();
  });

  addSelect(body, "published", "arxiv-browser-easy-published", [any, yes]);
  const dates = group();
  addSelect(dates, "dateMode", "arxiv-browser-easy-date", [
    ["", getString("arxiv-browser-easy-any")],
    ["during", getString("arxiv-browser-easy-during")],
    ["before", getString("arxiv-browser-easy-before")],
    ["after", getString("arxiv-browser-easy-after")],
  ]);
  addText(dates, "year");

  const message = html(doc, "span");
  message.setAttribute("role", "status");
  message.id = "arxiv-browser-easy-status";
  const actions = html(
    doc,
    "div",
    "arxiv-browser__bar arxiv-browser__easy-actions",
  );
  const fill = button(
    doc,
    getString("arxiv-browser-easy-fill"),
    () => void apply(false),
  );
  const search = html(
    doc,
    "button",
    "arxiv-browser__button arxiv-browser__button--primary",
    getString("arxiv-browser-inspire-search"),
  );
  search.type = "submit";
  const clear = html(
    doc,
    "button",
    "arxiv-browser__button",
    getString("arxiv-browser-easy-clear"),
  );
  clear.type = "reset";
  actions.append(search, fill, clear, message);
  form.append(actions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void apply(true);
  });
  form.addEventListener("input", cancel);
  form.addEventListener("reset", () => {
    affiliation.reset();
    cancel();
    setCustomJournalVisible(false);
  });

  function group(): HTMLElement {
    const container = html(doc, "div", "arxiv-browser__easy-pair");
    body.append(container);
    return container;
  }

  function addControl(
    parent: HTMLElement,
    name: FilterName,
    labelKey: FluentMessageId,
    input: HTMLInputElement | HTMLSelectElement,
  ): void {
    const label = html(doc, "label", undefined, getString(labelKey));
    input.name = name;
    label.append(input);
    controls.set(name, input);
    parent.append(label);
  }

  function addText(parent: HTMLElement, name: keyof typeof inputs): void {
    const input = html(doc, "input");
    input.type = "text";
    if (name === "year") {
      input.inputMode = "numeric";
    }
    if (name === "affiliation") {
      input.placeholder = "IHEP Beijing";
      input.title = getString("arxiv-browser-easy-affiliation-hint");
    }
    if (name === "volumePage") input.placeholder = "D66, 085002";
    addControl(parent, name, inputs[name], input);
  }

  function addSelect(
    parent: HTMLElement,
    name: FilterName,
    key: FluentMessageId,
    choices: readonly Choice[],
  ): HTMLSelectElement {
    const select = html(doc, "select");
    select.className = "arxiv-browser__select";
    for (const [value, label] of choices) {
      const option = html(doc, "option", undefined, label);
      option.value = value;
      select.append(option);
    }
    addControl(parent, name, key, select);
    return select;
  }

  function setCustomJournalVisible(visible: boolean): void {
    customJournalLabel.hidden = !visible;
    customJournal.disabled = !visible;
  }

  function setExpanded(expanded: boolean): void {
    form.hidden = !expanded;
    if (!expanded) affiliation.close();
    toggle.setAttribute("aria-expanded", String(expanded));
  }

  function cancel(): void {
    pending?.controller?.abort();
    pending = undefined;
    fill.disabled = search.disabled = false;
    message.textContent = "";
    for (const input of [...controls.values(), customJournal]) {
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
    }
  }

  function showError(
    messageId: FluentMessageId,
    input?: HTMLInputElement | HTMLSelectElement,
  ): void {
    message.textContent = getString(messageId);
    if (input) {
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", message.id);
      input.focus();
    }
  }

  async function apply(submit: boolean): Promise<void> {
    affiliation.close();
    cancel();
    const fields = Object.fromEntries(
      [...controls].map(([name, input]) => [name, input.value.trim()]),
    ) as unknown as EasySearchFields;
    fields.affiliationId = affiliation.selectedID;
    if (fields.journal === CUSTOM_JOURNAL) {
      fields.journal = customJournal.value.trim();
      if (!fields.journal) {
        showError("arxiv-browser-easy-custom-journal-required", customJournal);
        return;
      }
    }
    if (fields.citation || fields.country || fields.affiliation) {
      message.textContent = getString("arxiv-browser-easy-resolving");
    }
    const request = { controller: createAbortController() };
    pending = request;
    fill.disabled = search.disabled = true;
    try {
      const result = await buildEasySearchQuery(
        fields,
        request.controller?.signal,
      );
      if (pending !== request) return;
      cancel();
      if ("query" in result) {
        setExpanded(false);
        useQuery(result.query, submit, result.filters);
      } else {
        showError(
          result.message,
          result.field ? controls.get(result.field) : undefined,
        );
      }
    } catch (error) {
      if (pending !== request) return;
      cancel();
      Zotero.debug(`[Easy Search] ${error}`);
      message.textContent = getString("arxiv-browser-easy-resolve-failed");
    }
  }

  return {
    form,
    toggle,
    cancel: () => {
      cancel();
      affiliation.close();
    },
  };
}
