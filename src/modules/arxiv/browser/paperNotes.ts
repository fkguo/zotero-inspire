import { config } from "../../../../package.json";
import { arxivIdFieldsOfItem, arxivIdsFromFields } from "../arxivId";

async function editablePaper(
  itemID: number,
  arxivID: string,
): Promise<Zotero.Item | null> {
  const item = await Zotero.Items.getAsync(itemID);
  if (!item || !item.isRegularItem()) return null;
  await item.loadAllData();
  if (item.deleted || !item.isEditable()) return null;
  const ids = arxivIdsFromFields(arxivIdFieldsOfItem(item));
  return ids.length === 1 && ids[0] === arxivID ? item : null;
}

export async function editablePaperCopies(
  itemIDs: readonly number[],
  arxivID: string,
): Promise<Zotero.Item[]> {
  const items = await Promise.all(
    Array.from(new Set(itemIDs), (id) => editablePaper(id, arxivID)),
  );
  return items.filter((item): item is Zotero.Item => item !== null);
}

/** Append a child note and/or manual tags in one Zotero transaction. */
export async function savePaperNotes(
  itemID: number,
  arxivID: string,
  note: string,
  tags: readonly string[],
): Promise<boolean> {
  return Zotero.DB.executeTransaction(async () => {
    const item = await editablePaper(itemID, arxivID);
    if (!item) return false;
    const missing = tags.filter((tag) => !item.hasTag(tag));
    if (missing.length && item.hasChanged()) return false;

    if (missing.length) {
      // The existing object is shared with the library UI. Restore its
      // saved fields if the surrounding transaction rolls back.
      Zotero.DB.addCurrentCallback("rollback", async () => {
        try {
          await item.reload(["primaryData", "tags"], true);
        } catch (error) {
          Zotero.debug(
            `[${config.addonName}] arXiv paper tags rollback: ${error}`,
          );
        }
      });
      for (const tag of missing) {
        // addTag would turn an existing automatic tag into a manual one.
        if (!item.hasTag(tag)) item.addTag(tag);
      }
      await item.save({ skipSelect: true });
    }
    if (note) {
      const child = new Zotero.Item("note");
      child.libraryID = item.libraryID;
      child.parentID = item.id;
      child.setNote(Zotero.Utilities.text2html(note.replace(/\r\n?/g, "\n")));
      await child.save({ skipSelect: true });
    }
    return true;
  });
}
