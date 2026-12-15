import { getString } from "../../../utils/locale";
import { getPref, setPref } from "../../../utils/prefs";
import { loadedItem } from "../library/localStatus";
import type {
  FavoritePaper,
  FavoritePresentation,
  InspireReferenceEntry,
} from "../types";

export function getFavoritePapers(): FavoritePaper[] {
  try {
    const json = getPref("favorite_papers") as string;
    return JSON.parse(json || "[]");
  } catch {
    return [];
  }
}

export function saveFavoritePapers(favorites: FavoritePaper[]): void {
  setPref("favorite_papers", JSON.stringify(favorites));
}

// ═══════════════════════════════════════════════════════════════════════════
// Favorite Presentations Management (FTR-FAVORITE-PRESENTATIONS)
// ═══════════════════════════════════════════════════════════════════════════

export function getFavoritePresentations(): FavoritePresentation[] {
  try {
    const json = getPref("favorite_presentations") as string;
    return JSON.parse(json || "[]");
  } catch {
    return [];
  }
}

export function saveFavoritePresentations(
  favorites: FavoritePresentation[],
): void {
  setPref("favorite_presentations", JSON.stringify(favorites));
}

export function isPaperFavorite(recid?: string, itemID?: number): boolean {
  const papers = getFavoritePapers();
  const presentations = getFavoritePresentations();

  const check = (f: FavoritePaper | FavoritePresentation) => {
    // Priority 1: Match by itemID if both have it
    if (itemID && f.itemID) {
      return f.itemID === itemID;
    }
    // Priority 2: Fallback to recid if one is missing itemID
    return !!recid && !!f.recid && f.recid === recid;
  };

  return papers.some(check) || presentations.some(check);
}

export function togglePaperFavorite(
  entry: InspireReferenceEntry,
  notify: (message: string) => void,
): void {
  if (!entry.recid && !entry.localItemID) return; // Cannot favorite without identifier

  // Determine if this is a presentation
  let isPresentation = false;
  if (entry.localItemID) {
    const item = loadedItem(entry.localItemID);
    if (item?.itemType === "presentation") {
      isPresentation = true;
    }
  }

  const getFavorites = isPresentation
    ? () => getFavoritePresentations()
    : () => getFavoritePapers();
  const saveFavorites = isPresentation
    ? (favs: FavoritePresentation[]) => saveFavoritePresentations(favs)
    : (favs: FavoritePaper[]) => saveFavoritePapers(favs);

  const favorites = getFavorites();
  const existingIndex = favorites.findIndex((f) => {
    // Priority 1: Match by itemID if both have it
    if (entry.localItemID && f.itemID) {
      return f.itemID === entry.localItemID;
    }
    // Priority 2: Fallback to recid if one is missing itemID
    return !!entry.recid && !!f.recid && f.recid === entry.recid;
  });

  if (existingIndex >= 0) {
    favorites.splice(existingIndex, 1);
    notify(
      getString(
        isPresentation
          ? "references-panel-favorite-presentation-removed"
          : "references-panel-favorite-paper-removed",
      ),
    );
  } else {
    // Extract surname only from first author
    const firstAuthorFull = entry.authors?.[0];
    let authorSurname: string | undefined;
    if (firstAuthorFull) {
      // Author format is usually "Surname, FirstName" or "Surname"
      const commaIdx = firstAuthorFull.indexOf(",");
      authorSurname =
        commaIdx > 0
          ? firstAuthorFull.substring(0, commaIdx).trim()
          : firstAuthorFull.trim();
    }
    const authors = authorSurname
      ? entry.authors && entry.authors.length > 1
        ? `${authorSurname} et al.`
        : authorSurname
      : undefined;
    favorites.push({
      recid: entry.recid || undefined,
      itemID: entry.localItemID, // Save Zotero item ID for navigation
      title: entry.title || entry.displayText || "Untitled",
      authors,
      year: entry.year ? parseInt(entry.year, 10) : undefined,
      addedAt: Date.now(),
    });
    notify(
      getString(
        isPresentation
          ? "references-panel-favorite-presentation-added"
          : "references-panel-favorite-paper-added",
      ),
    );
  }
  saveFavorites(favorites);
}
