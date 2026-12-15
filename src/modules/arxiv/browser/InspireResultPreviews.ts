import { getString } from "../../../utils/locale";
import { convertFullNameToSearchQuery } from "../../inspire/formatters";
import type { fetchInspireAbstract } from "../../inspire/metadataService";
import { AbstractHoverTooltip } from "../../inspire/panel/AbstractHoverTooltip";
import {
  AuthorPreviewController,
  type AuthorPreviewCallbacks,
} from "../../inspire/panel/AuthorPreviewController";
import {
  getFavoriteAuthors,
  isSameAuthor,
  toggleAuthorFavorite,
} from "../../inspire/panel/authorFavorites";
import { CitationGraphDialog } from "../../inspire/panel/CitationGraphDialog";
import type {
  AuthorSearchInfo,
  InspireReferenceEntry,
} from "../../inspire/types";

export function resultAuthorQuery(author: AuthorSearchInfo): string {
  return `author:${author.bai || convertFullNameToSearchQuery(author.fullName)}`;
}

export class InspireResultPreviews {
  private readonly abstracts: AbstractHoverTooltip;
  private readonly authors: AuthorPreviewController;
  private tree?: CitationGraphDialog;

  constructor(
    root: HTMLElement,
    actions: {
      search(query: string): void;
      notify(message: string): void;
      fetchAbstract?: typeof fetchInspireAbstract;
    },
  ) {
    const document = root.ownerDocument;
    this.abstracts = new AbstractHoverTooltip({
      container: root,
      notify: actions.notify,
      fetchAbstract: actions.fetchAbstract,
    });
    const view = (author: AuthorSearchInfo) =>
      actions.search(resultAuthorQuery(author));
    const callbacks: AuthorPreviewCallbacks = {
      onViewPapers: async (author) => view(author),
      onAcademicTree: (author) => {
        this.tree?.dispose();
        const tree = new CitationGraphDialog(document, [], {
          academicAuthor: author,
          authorPreviewCallbacks: callbacks,
          onViewAuthorPapers: view,
          onDispose: () => {
            if (this.tree === tree) this.tree = undefined;
          },
        });
        this.tree = tree;
      },
      isFavorite: (author) =>
        getFavoriteAuthors().some((item) =>
          isSameAuthor(item.authorSearchInfo, author),
        ),
      toggleFavorite: (author) =>
        actions.notify(
          getString(
            toggleAuthorFavorite(author)
              ? "references-panel-favorite-added"
              : "references-panel-favorite-removed",
          ),
        ),
    };
    this.authors = new AuthorPreviewController({
      document,
      container: root,
      callbacks,
    });
  }

  attachTitle(entry: InspireReferenceEntry, title: HTMLElement): void {
    title.addEventListener("mouseenter", () => {
      this.authors.hide();
      this.abstracts.schedule(entry, title);
    });
    title.addEventListener("mouseleave", (event) =>
      this.abstracts.leave(event.relatedTarget as Node | null),
    );
    title.addEventListener("mousemove", () => this.abstracts.reposition(title));
  }

  attachAuthors(entry: InspireReferenceEntry, row: HTMLElement): void {
    row
      .querySelectorAll<HTMLElement>(".zinspire-ref-entry__author-link")
      .forEach((link) => {
        const index = Number(link.dataset.authorIndex);
        link.addEventListener("mouseenter", () => {
          this.abstracts.hide();
          this.authors.scheduleShow(entry, index, link);
        });
        link.addEventListener("mouseleave", () => {
          this.authors.scheduleHide();
        });
      });
  }

  hide(): void {
    this.abstracts.hide();
    this.authors.hide();
  }

  close(): void {
    this.hide();
    this.tree?.dispose();
  }

  dispose(): void {
    this.tree?.dispose();
    this.abstracts.dispose();
    this.authors.dispose();
  }
}
