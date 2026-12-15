import { getPref, setPref } from "../../../utils/prefs";
import type { AuthorSearchInfo, FavoriteAuthor } from "../types";

export function getFavoriteAuthors(): FavoriteAuthor[] {
  try {
    const authors: unknown = JSON.parse(getPref("favorite_authors") || "[]");
    return Array.isArray(authors) ? authors : [];
  } catch {
    return [];
  }
}

export function saveFavoriteAuthors(authors: FavoriteAuthor[]): void {
  setPref("favorite_authors", JSON.stringify(authors));
}

export function isSameAuthor(
  a: AuthorSearchInfo,
  b: AuthorSearchInfo,
): boolean {
  if (a.recid && b.recid) return a.recid === b.recid;
  if (a.bai && b.bai) return a.bai === b.bai;
  return a.fullName.toLowerCase() === b.fullName.toLowerCase();
}

/** Toggle the same favorite from either author's hover card. */
export function toggleAuthorFavorite(authorInfo: AuthorSearchInfo): boolean {
  const authors = getFavoriteAuthors();
  const index = authors.findIndex((item) =>
    isSameAuthor(item.authorSearchInfo, authorInfo),
  );
  if (index >= 0) {
    authors.splice(index, 1);
  } else {
    const name = authorInfo.fullName;
    authors.push({
      authorSearchInfo: authorInfo,
      label: name.length > 30 ? name.slice(0, 27) + "..." : name,
      addedAt: Date.now(),
    });
  }
  saveFavoriteAuthors(authors);
  return index < 0;
}
