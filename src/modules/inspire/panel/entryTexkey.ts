import { itemCitationKey } from "../library/itemCitationKey";
import { loadedItem } from "../library/localStatus";
import { fetchInspireTexkey } from "../metadataService";
import type { InspireReferenceEntry } from "../types";

export async function entryTexkey(
  entry: InspireReferenceEntry,
): Promise<string> {
  const saved = entry.texkey?.trim();
  if (saved) return saved;
  const ids =
    entry.localItemIDs ?? (entry.localItemID ? [entry.localItemID] : []);
  for (const id of ids) {
    try {
      const item = loadedItem(id);
      const key = item && itemCitationKey(item);
      if (key) return key;
    } catch {
      // Unavailable citation key field or item.
    }
  }
  const key = entry.recid ? await fetchInspireTexkey(entry.recid) : null;
  if (key) entry.texkey = key;
  return key ?? "";
}
