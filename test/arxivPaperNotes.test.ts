import { afterEach, expect, it, vi } from "vitest";
import {
  editablePaperCopies,
  savePaperNotes,
} from "../src/modules/arxiv/browser/paperNotes";

const ID = "2612.08934";

function paper(
  id: number,
  fields: Record<string, string> = { extra: `arXiv:${ID}` },
) {
  return {
    id,
    libraryID: 23,
    deleted: false,
    isRegularItem: () => true,
    isEditable: vi.fn(() => true),
    loadAllData: vi.fn(async () => {}),
    getField: (field: string) => fields[field] ?? "",
    hasTag: vi.fn((tag: string) => tag === "automatic"),
    hasChanged: vi.fn(() => false),
    addTag: vi.fn(),
    reload: vi.fn(async () => {}),
    save: vi.fn(async () => true),
  };
}

function setUp(...items: ReturnType<typeof paper>[]) {
  const rollbacks: Array<() => Promise<void>> = [];
  const notes: Note[] = [];
  const saveNote = vi.fn(async () => 100);
  class Note {
    libraryID?: number;
    parentID?: number;
    setNote = vi.fn();
    save = saveNote;
    constructor() {
      notes.push(this);
    }
  }
  const text2html = vi.fn(() => "<p>escaped note</p>");
  vi.stubGlobal("Zotero", {
    Item: Note,
    Items: {
      getAsync: async (id: number) => items.find((item) => item.id === id),
    },
    DB: {
      addCurrentCallback: (_type: string, callback: () => Promise<void>) =>
        rollbacks.push(callback),
      executeTransaction: async (action: () => Promise<unknown>) => {
        try {
          return await action();
        } catch (error) {
          for (const rollback of rollbacks) await rollback();
          throw error;
        }
      },
    },
    Utilities: { text2html },
  });
  return { notes, saveNote, text2html };
}

afterEach(() => vi.unstubAllGlobals());

it("creates a child note and appends tags to the chosen editable copy", async () => {
  const first = paper(1);
  const chosen = paper(2);
  const env = setUp(first, chosen);
  expect(
    await savePaperNotes(2, ID, "a < b\r\nsecond line", ["automatic", "read"]),
  ).toBe(true);
  expect(chosen.addTag.mock.calls).toEqual([["read"]]);
  expect(first.save).not.toHaveBeenCalled();
  expect(env.text2html).toHaveBeenCalledWith("a < b\nsecond line");
  expect(env.notes).toHaveLength(1);
  expect(env.notes[0]).toMatchObject({
    parentID: 2,
    libraryID: chosen.libraryID,
  });
  expect(env.notes[0].setNote).toHaveBeenCalledWith("<p>escaped note</p>");
});

it("omits read-only, deleted and ambiguous copies, then rechecks permission before writing", async () => {
  const locked = paper(1);
  locked.isEditable.mockReturnValue(false);
  const deleted = { ...paper(2), deleted: true };
  const ambiguous = paper(3, {
    extra: `arXiv:${ID}`,
    url: "https://arxiv.org/abs/2612.10000",
  });
  const valid = paper(4);
  const env = setUp(locked, deleted, ambiguous, valid);
  expect(await editablePaperCopies([1, 2, 3, 4, 4, 5], ID)).toEqual([valid]);
  valid.isEditable.mockReturnValue(false);
  expect(await savePaperNotes(4, ID, "note", ["read"])).toBe(false);
  expect(valid.save).not.toHaveBeenCalled();
  expect(env.notes).toHaveLength(0);
});

it("reloads the parent after a child-note save failure rolls back both writes", async () => {
  const item = paper(1);
  const env = setUp(item);
  env.saveNote.mockRejectedValueOnce(new Error("disk failure"));
  await expect(savePaperNotes(1, ID, "note", ["read"])).rejects.toThrow(
    "disk failure",
  );
  expect(item.save).toHaveBeenCalledTimes(1);
  expect(item.reload).toHaveBeenCalledWith(["primaryData", "tags"], true);
});
