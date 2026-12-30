// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getPref } from "../src/utils/prefs";
import * as familyTree from "../src/modules/inspire/academicFamilyTree";
import { CitationGraphDialog } from "../src/modules/inspire/panel/CitationGraphDialog";
import { AcademicTreeView } from "../src/modules/inspire/panel/AcademicTreeView";

const fixture = vi.hoisted(() => ({
  profiles: [
    {
      recid: "1",
      name: "Root Author",
      bai: "Root.Author.1",
      advisors: [{ name: "Mentor Author", recid: "2", degreeType: "phd" }],
    },
    { recid: "2", name: "Mentor Author", bai: "Mentor.Author.1", advisors: [] },
    {
      recid: "3",
      name: "Student Author",
      advisors: [{ name: "Root Author", recid: "1", degreeType: "master" }],
    },
  ],
  profile: vi.fn(),
  students: vi.fn(),
  search: vi.fn(),
  session: vi.fn(),
}));
vi.mock("../src/modules/inspire/academicTreeDataService", () => ({
  academicTreeSource: { profile: fixture.profile, students: fixture.students },
  createAcademicTreeSession: fixture.session,
  searchAcademicAuthors: fixture.search,
  checkAcademicAbort: (signal: AbortSignal) => {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  },
}));
vi.mock("../src/utils/locale", () => ({
  getString: (key: string) => key,
  getLocaleID: () => "en-US",
  initLocale: vi.fn(),
}));
vi.mock("../src/utils/prefs", () => ({ getPref: vi.fn(), setPref: vi.fn() }));

let dialog: CitationGraphDialog | undefined;
let view: AcademicTreeView | undefined;
const doc = globalThis.document;
const win = globalThis.window;
const nameElement = (id: string) =>
  doc.querySelector<SVGTextElement>(`[data-author-id="${id}"] text`)!;
const click = (el: Element) =>
  el.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
const button = (label: string) =>
  [...doc.querySelectorAll("button")].find(
    (b) => b.textContent === label || b.getAttribute("aria-label") === label,
  )!;
const waitLoaded = async () => {
  await vi.waitFor(() =>
    expect(button("academic-tree-stop")?.disabled).toBe(true),
  );
};
const rootIs = async (id: string) => {
  await vi.waitFor(() =>
    expect(doc.querySelector(`[data-root-author-id="${id}"]`)).toBeTruthy(),
  );
  await waitLoaded();
};
const setSelect = (label: string, value: string) => {
  const select = doc.querySelector<HTMLSelectElement>(
    `select[aria-label="${label}"]`,
  )!;
  select.value = value;
  select.dispatchEvent(new win.Event("change"));
};

beforeEach(() => {
  vi.resetAllMocks();
  fixture.session.mockImplementation(() => {
    const done = new Map<string, unknown>();
    const get = async (
      key: string,
      signal: AbortSignal,
      fn: () => Promise<unknown>,
    ) => {
      if (done.has(key)) return done.get(key);
      const value = await fn();
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      done.set(key, value);
      return value;
    };
    return {
      profile: (id: string, signal: AbortSignal) =>
        get(`p:${id}`, signal, () => fixture.profile(id, signal)),
      students: (id: string, page: number, signal: AbortSignal) =>
        get(`s:${id}:${page}`, signal, () =>
          fixture.students(id, page, signal),
        ),
    };
  });
  vi.spyOn(win.HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  fixture.profile.mockImplementation(
    async (id: string, signal: AbortSignal) => {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      const profile = fixture.profiles.find((p) => p.recid === id);
      if (!profile) throw new Error("404");
      return profile;
    },
  );
  fixture.students.mockImplementation(async (id: string) => {
    const profiles = fixture.profiles.filter((p) =>
      p.advisors.some((a) => a.recid === id),
    );
    return { profiles, total: profiles.length, hasMore: false };
  });
  fixture.search.mockResolvedValue(fixture.profiles);
  vi.stubGlobal("Zotero", {
    debug: vi.fn(),
    getMainWindow: () => win,
    launchURL: vi.fn(),
    Prefs: { get: vi.fn(), set: vi.fn() },
    getActiveZoteroPane: () => ({ getSelectedItems: () => [] }),
  });
  vi.stubGlobal("addon", { data: {} });
  vi.stubGlobal("ztoolkit", {
    getGlobal: (name: string) => (win as any)[name],
  });
  vi.spyOn(win.Element.prototype, "getBoundingClientRect").mockReturnValue({
    x: 100,
    y: 100,
    top: 100,
    left: 100,
    right: 1100,
    bottom: 650,
    width: 1000,
    height: 550,
    toJSON: () => ({}),
  });
});
afterEach(() => {
  dialog?.dispose();
  view?.dispose();
  dialog = undefined;
  view = undefined;
  doc.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(onViewAuthorPapers = vi.fn()) {
  dialog = new CitationGraphDialog(doc, [], {
    academicAuthor: { recid: "1", fullName: "Root Author" },
    onViewAuthorPapers,
    authorPreviewCallbacks: {
      isFavorite: () => false,
      toggleFavorite: vi.fn(),
    },
  });
  return onViewAuthorPapers;
}

const aftHeader = "# fixture\npid\tfamily\tgiven\tbai\torcid\tadvisors";

function linkedFamily() {
  const index = familyTree.parseFamilyTree(
    aftHeader +
      "\trecid\n" +
      "11\tRoot\tRon\tRon.Root.1\t\t12\t1\n" +
      "12\tMentor\tMary\tMary.Mentor.1\t\t-\t2\n" +
      "13\tStudent\tSara\tSara.Student.1\t\t11\t3\n" +
      "14\tUnlinked\tUma\t\t\t11\t-\n",
  );
  vi.spyOn(familyTree, "loadFamilyTree").mockResolvedValue(index);
  vi.mocked(getPref).mockImplementation(
    (key) => key === "academic_tree_supplement",
  );
  const people = [
    { recid: "1", name: "Root, Ron", bai: "Ron.Root.1", advisors: [] },
    {
      recid: "2",
      name: "Mentor, Mary",
      bai: "Mary.Mentor.1",
      advisors: [{ recid: "4", name: "Grand, Glen", degreeType: "phd" }],
    },
    {
      recid: "3",
      name: "Student, Sara",
      bai: "Sara.Student.1",
      advisors: [{ recid: "6", name: "Co, Cam", degreeType: "phd" }],
    },
    { recid: "4", name: "Grand, Glen", advisors: [] },
    {
      recid: "5",
      name: "Peer, Peter",
      advisors: [{ recid: "2", name: "Mentor, Mary", degreeType: "phd" }],
    },
    { recid: "6", name: "Co, Cam", advisors: [] },
    {
      recid: "7",
      name: "Junior, Jane",
      advisors: [{ recid: "3", name: "Student, Sara", degreeType: "master" }],
    },
  ];
  fixture.profile.mockImplementation(async (id) => {
    const person = people.find((p) => p.recid === id);
    if (!person) throw Error("Unknown ID");
    return person;
  });
  fixture.students.mockImplementation(async (id) => {
    const profiles = people.filter((p) =>
      p.advisors.some((a) => a.recid === id),
    );
    return { profiles, total: profiles.length, hasMore: false };
  });
}

describe("Academic Tree window interactions", () => {
  it("adds local links only after opt-in, handles a missing file, and keeps AFT IDs out of INSPIRE requests", async () => {
    const read = vi
      .fn()
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValue(
        aftHeader +
          "\n38090\tWu\tChien-Shiung\tChien.Shiung.Wu.1\t\t211\n211\tSegrè\tEmilio\t\t\t-\n",
      );
    Object.assign(Zotero, { File: { getContentsFromURLAsync: read } });
    fixture.profile.mockResolvedValue({
      recid: "1",
      name: "Wu, Chien-Shiung",
      bai: "Chien.Shiung.Wu.1",
    });
    fixture.students.mockResolvedValue({
      profiles: [],
      total: 0,
      hasMore: false,
    });
    open();
    await rootIs("1");
    expect(read).not.toHaveBeenCalled();
    expect(nameElement("aft:211")).toBeNull();
    vi.mocked(getPref).mockImplementation(
      (key) => key === "academic_tree_supplement",
    );
    click(button("academic-tree-refresh"));
    await waitLoaded();
    expect(doc.body.textContent).toContain("academic-tree-aft-error");
    expect(nameElement("1")).toBeTruthy();
    click(button("academic-tree-refresh"));
    await waitLoaded();
    expect(read).toHaveBeenCalledWith(
      "chrome://zoteroinspire/content/academic-family-tree.tsv",
      expect.anything(),
    );
    expect(nameElement("aft:211")).toBeTruthy();
    expect(doc.body.textContent).toContain("academic-tree-aft-legend");
    expect(doc.body.textContent).toContain("academic-tree-aft-graduate");
    click(nameElement("aft:211"));
    expect(button("academic-tree-reroot")).toBeUndefined();
    click(button("academic-tree-aft-link"));
    expect(Zotero.launchURL).toHaveBeenCalledWith(
      "https://www.academictree.org/physics/peopleinfo.php?pid=211",
    );
    setSelect("academic-tree-degree", "phd");
    await waitLoaded();
    expect(nameElement("aft:211")).toBeNull();
    setSelect("academic-tree-degree", "all");
    await waitLoaded();
    expect(nameElement("aft:211")).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(2);
    expect(fixture.profile.mock.calls.every(([id]) => id === "1")).toBe(true);
    expect(fixture.students.mock.calls.every(([id]) => id === "1")).toBe(true);
  });
  it("combines two nonempty lists and preserves the original links across refresh, filtering and opt-out", async () => {
    const load = vi
      .spyOn(familyTree, "loadFamilyTree")
      .mockResolvedValue(
        familyTree.parseFamilyTree(
          aftHeader +
            "\n" +
            "62961\tBrown\tGerald Edward\tGerald.E.Brown.1\t\t16600,23835\n" +
            "16600\tPeierls\tRudolf Ernst\tRudolph.Ernst.Peierls.1\t\t-\n" +
            "23835\tBreit\tGregory\t\t\t-\n" +
            "165553\tBertsch\tGeorge F.\t\t\t62961\n" +
            "760165\tMeißner\tUlf-G.\t\t\t62961\n",
        ),
      );
    const enabled = vi
      .mocked(getPref)
      .mockImplementation((key) => key === "academic_tree_supplement");
    const center = {
      recid: "1",
      name: "Brown, Gerald Edward",
      bai: "Gerald.E.Brown.1",
      advisors: [
        { recid: "2", name: "Peierls, Rudolph Ernst", degreeType: "phd" },
      ],
    };
    const mentor = {
      recid: "2",
      name: "Peierls, Rudolph Ernst",
      bai: "Rudolph.Ernst.Peierls.1",
    };
    const student = {
      recid: "3",
      name: "Ulf-G. Meissner",
      canonicalName: "Meissner, Ulf-G.",
      advisors: [{ recid: "1", name: center.name, degreeType: "phd" }],
    };
    fixture.profile.mockImplementation(async (id) =>
      id === "1" ? center : mentor,
    );
    fixture.students.mockImplementation(async (id) => {
      const profiles = id === "1" ? [student] : [];
      return { profiles, total: profiles.length, hasMore: false };
    });
    open();
    await rootIs("1");
    setSelect("academic-tree-up", "1");
    await waitLoaded();
    setSelect("academic-tree-down", "1");
    await waitLoaded();
    const checkMerged = () => {
      for (const pair of ["2|1", "1|3", "aft:23835|1", "1|aft:165553"])
        expect(doc.querySelectorAll(`[data-edge-hit="${pair}"]`)).toHaveLength(
          1,
        );
      expect(nameElement("aft:16600")).toBeNull(); // Peierls matched by BAI
      expect(nameElement("aft:760165")).toBeNull(); // Meißner / Meissner, no shared ID
      const branches = [...doc.querySelectorAll('path[data-source="1"]')];
      expect(branches.at(-1)?.getAttribute("data-target")).toBe("3");
      expect(
        branches
          .slice(0, -1)
          .every((path) => path.hasAttribute("stroke-dasharray")),
      ).toBe(true);
      expect(
        doc
          .querySelector('[data-source="2"][data-target="1"]')
          ?.hasAttribute("stroke-dasharray"),
      ).toBe(false);
      expect(
        doc
          .querySelector('[data-source="aft:23835"][data-target="1"]')
          ?.hasAttribute("stroke-dasharray"),
      ).toBe(true);
    };
    load.mockClear();
    click(button("academic-tree-refresh"));
    await waitLoaded();
    expect(load).toHaveBeenCalledOnce();
    checkMerged();
    setSelect("academic-tree-degree", "phd");
    await waitLoaded();
    expect(nameElement("aft:23835")).toBeNull();
    expect(nameElement("2")).toBeTruthy();
    expect(load).toHaveBeenCalledOnce();
    setSelect("academic-tree-degree", "all");
    await waitLoaded();
    checkMerged();
    enabled.mockReturnValue(false);
    click(button("academic-tree-refresh"));
    await waitLoaded();
    expect(doc.querySelector('[data-author-id^="aft:"]')).toBeNull();
    expect(doc.querySelectorAll("[data-edge-hit]")).toHaveLength(2);
  });
  it("continues through locally linked authors to the chosen depth and restores manual branches on refresh and Back", async () => {
    linkedFamily();
    const sidebar = open();
    await rootIs("1");
    for (const id of ["2", "3", "4", "7", "aft:14"])
      expect(nameElement(id)).toBeTruthy();
    expect(nameElement("5")).toBeNull();
    expect(nameElement("6")).toBeNull();
    setSelect("academic-tree-up", "1");
    await waitLoaded();
    expect(nameElement("4")).toBeNull();
    click(doc.querySelector('[data-author-id="2"] rect')!);
    click(button("academic-tree-inspire"));
    expect(Zotero.launchURL).toHaveBeenCalledWith(
      "https://inspirehep.net/authors/2",
    );
    click(button("academic-tree-aft-link"));
    expect(Zotero.launchURL).toHaveBeenCalledWith(
      "https://www.academictree.org/physics/peopleinfo.php?pid=12",
    );
    click(button("academic-tree-expand-up"));
    await waitLoaded();
    expect(nameElement("4")).toBeTruthy();
    click(button("academic-tree-expand-down"));
    await waitLoaded();
    const check = () => {
      expect(
        doc.querySelector('[data-author-id="2"]')?.getAttribute("aria-pressed"),
      ).toBe("true");
      for (const pair of ["4|2", "2|1", "2|5", "1|3", "3|7"]) {
        expect(doc.querySelectorAll(`[data-edge-hit="${pair}"]`)).toHaveLength(
          1,
        );
      }
      expect(
        doc
          .querySelector('[data-source="2"][data-target="1"]')
          ?.hasAttribute("stroke-dasharray"),
      ).toBe(true);
      expect(
        doc
          .querySelector('[data-source="2"][data-target="5"]')
          ?.hasAttribute("stroke-dasharray"),
      ).toBe(false);
    };
    check();
    click(button("academic-tree-refresh"));
    await waitLoaded();
    check();
    click(button("academic-tree-reroot"));
    await rootIs("2");
    expect(sidebar).toHaveBeenCalledWith(
      expect.objectContaining({ recid: "2" }),
    );
    click(button("academic-tree-back"));
    await rootIs("1");
    check();
    click(doc.querySelector('[data-author-id="3"] rect')!);
    click(button("academic-tree-expand-up"));
    await waitLoaded();
    expect(nameElement("6")).toBeTruthy();
    expect(fixture.search).not.toHaveBeenCalled();
    for (const request of [fixture.profile, fixture.students])
      expect(request.mock.calls.every(([id]) => /^[1-7]$/.test(id))).toBe(true);
    vi.mocked(getPref).mockReturnValue(false);
    click(button("academic-tree-refresh"));
    await waitLoaded();
    expect(doc.querySelectorAll("[data-author-id]")).toHaveLength(1);
  });
  it("cancels linked branch requests when switching graph modes and ignores late results", async () => {
    linkedFamily();
    const students = fixture.students.getMockImplementation()!;
    let release!: (value: unknown) => void;
    fixture.students.mockImplementation((id, ...args) =>
      id === "3"
        ? new Promise((resolve) => {
            release = resolve;
          })
        : students(id, ...args),
    );
    open();
    await vi.waitFor(() => expect(release).toBeDefined());
    const signal = fixture.students.mock.calls.find(([id]) => id === "3")![2];
    click(button("references-panel-citation-graph-title"));
    expect(signal.aborted).toBe(true);
    release({ profiles: [], total: 0, hasMore: false });
    await new Promise((resolve) => setTimeout(resolve, 0));
    click(button("academic-tree-title"));
    expect(button("academic-tree-continue").hidden).toBe(false);
    fixture.students.mockImplementation(students);
    click(button("academic-tree-continue"));
    await waitLoaded();
    expect(nameElement("7")).toBeTruthy();
    expect(
      fixture.students.mock.calls.filter(([id]) => id === "1"),
    ).toHaveLength(1);
  });
  it("expands linked ancestors once per batch and resets the batch after changing filters", async () => {
    linkedFamily();
    open();
    await rootIs("1");
    fixture.students.mockClear();
    click(button("academic-tree-expand-ancestors"));
    await waitLoaded();
    expect(nameElement("5")).toBeTruthy();
    expect(fixture.students.mock.calls.map(([id]) => id).sort()).toEqual([
      "2",
      "4",
    ]);
    click(button("academic-tree-collapse-ancestors"));
    expect(nameElement("5")).toBeNull();
    setSelect("academic-tree-degree", "phd");
    await waitLoaded();
    expect(nameElement("2")).toBeNull();
    setSelect("academic-tree-degree", "all");
    await waitLoaded();
    click(button("academic-tree-expand-ancestors"));
    await waitLoaded();
    expect(nameElement("5")).toBeTruthy();
  });
  it("keeps the previous mixed tree on a linked refresh failure and retries with the same session", async () => {
    linkedFamily();
    open();
    await rootIs("1");
    const students = fixture.students.getMockImplementation()!;
    fixture.students.mockImplementation(async (id, ...args) => {
      if (id === "3") throw Error("503");
      return students(id, ...args);
    });
    click(button("academic-tree-refresh"));
    await waitLoaded();
    expect(nameElement("7")).toBeTruthy();
    expect(button("academic-tree-retry").hidden).toBe(false);
    fixture.students.mockClear().mockImplementation(students);
    click(button("academic-tree-retry"));
    await waitLoaded();
    expect(fixture.students.mock.calls.map(([id]) => id)).toEqual(["3"]);
    expect(nameElement("7")).toBeTruthy();
    expect(button("academic-tree-retry").hidden).toBe(true);
  });
  it("switches surname/year order without fetching and restores the mode on Back", async () => {
    const children = [
      {
        recid: "3",
        name: "Zoe Alpha",
        canonicalName: "Alpha, Zoe",
        positions: [{ institution: "A", rank: "PHD", endDate: "2012" }],
        advisors: [{ recid: "1", name: "Root", degreeType: "phd" }],
      },
      {
        recid: "4",
        name: "Amy Beta",
        canonicalName: "Beta, Amy",
        positions: [{ institution: "B", rank: "PHD", endDate: "2005" }],
        advisors: [{ recid: "1", name: "Root", degreeType: "phd" }],
      },
    ];
    const original = fixture.profile.getMockImplementation()!;
    fixture.profile.mockImplementation(
      async (id, signal) =>
        children.find((p) => p.recid === id) || original(id, signal),
    );
    fixture.students.mockImplementation(async (id) => {
      const profiles =
        id === "1"
          ? children
          : fixture.profiles.filter((p) =>
              p.advisors.some((a) => a.recid === id),
            );
      return { profiles, total: profiles.length, hasMore: false };
    });
    open();
    await rootIs("1");
    const x = (id: string) =>
      Number(
        doc
          .querySelector(`[data-author-id="${id}"]`)!
          .getAttribute("transform")!
          .match(/translate\(([^, ]+)/)![1],
      );
    expect(x("3")).toBeLessThan(x("4"));
    fixture.profile.mockClear();
    fixture.students.mockClear();
    setSelect("academic-tree-sort", "year");
    expect(x("4")).toBeLessThan(x("3"));
    expect(fixture.profile).not.toHaveBeenCalled();
    expect(fixture.students).not.toHaveBeenCalled();
    click(nameElement("3"));
    await rootIs("3");
    click(button("academic-tree-back"));
    await rootIs("1");
    expect(
      (
        doc.querySelector(
          '[aria-label="academic-tree-sort"]',
        ) as HTMLSelectElement
      ).value,
    ).toBe("year");
    expect(x("4")).toBeLessThan(x("3"));
  });
  it("opens in page layout, keeps loaded mentors in view and restores each author's layout", async () => {
    open();
    await rootIs("1");
    const svg = () =>
      doc.querySelector<SVGSVGElement>("svg[data-root-author-id]")!;
    const bandColors = () =>
      [...svg().querySelectorAll("[data-generation-band]")].map((band) => [
        band.getAttribute("data-generation-band"),
        band.getAttribute("fill"),
      ]);
    const pageBands = bandColors();
    fixture.profile.mockClear();
    fixture.students.mockClear();
    expect(button("academic-tree-fit-page").parentElement).toBe(
      button("academic-tree-fit").parentElement,
    );
    expect(button("academic-tree-fit-page").parentElement).toBe(
      button("academic-tree-center").parentElement,
    );
    expect(button("academic-tree-fit-page").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(svg().getAttribute("data-layout-mode")).toBe("page");
    expect(svg().querySelector("g")!.getAttribute("transform")).toBe(
      "translate(12,12) scale(1)",
    );
    expect(svg().querySelector('[data-generation="0"]')).not.toBeNull();
    const bands = [...svg().querySelectorAll("[data-generation-band]")];
    expect(bands).toHaveLength(3);
    expect(new Set(bands.map((band) => band.getAttribute("fill"))).size).toBe(
      3,
    );
    expect(
      bands.every((band) => Number(band.getAttribute("fill-opacity")) < 0.1),
    ).toBe(true);
    const before = svg().querySelector("g")!.getAttribute("transform");
    svg().dispatchEvent(
      new win.WheelEvent("wheel", { deltaY: 100, cancelable: true }),
    );
    expect(svg().querySelector("g")!.getAttribute("transform")).not.toBe(
      before,
    );
    expect(svg().querySelector("g")!.getAttribute("transform")).toContain(
      "scale(1)",
    );
    click(button("academic-tree-fit-page"));
    expect(svg().getAttribute("data-layout-mode")).toBe("tree");
    expect(bandColors()).toEqual(pageBands);
    const treeTransform = doc
      .querySelector('[data-author-id="1"]')!
      .getAttribute("transform");
    expect(fixture.profile).not.toHaveBeenCalled();
    expect(fixture.students).not.toHaveBeenCalled();
    click(nameElement("3"));
    await rootIs("3");
    expect(svg().getAttribute("data-layout-mode")).toBe("page");
    click(button("academic-tree-back"));
    await rootIs("1");
    expect(svg().getAttribute("data-layout-mode")).toBe("tree");
    expect(button("academic-tree-fit-page").getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(
      doc.querySelector('[data-author-id="1"]')!.getAttribute("transform"),
    ).toBe(treeTransform);
    click(button("academic-tree-fit-page"));
    expect(svg().getAttribute("data-layout-mode")).toBe("page");
    click(button("academic-tree-forward"));
    await rootIs("3");
    expect(svg().getAttribute("data-layout-mode")).toBe("page");
  });
  it("keeps the root visible on a short page and lets Fit all zoom out without changing layout", async () => {
    const rect = doc.body.getBoundingClientRect();
    vi.mocked(win.Element.prototype.getBoundingClientRect).mockReturnValue({
      ...rect,
      height: 160,
      bottom: rect.top + 160,
    });
    open();
    await rootIs("1");
    const svg = doc.querySelector<SVGSVGElement>("svg[data-root-author-id]")!;
    const transform = () => svg.querySelector("g")!.getAttribute("transform")!;
    const root = svg.querySelector('[data-author-id="1"]')!;
    const top = (value: string) =>
      Number(value.match(/translate\([^,]+,([^)]+)/)![1]);
    const rootY = top(transform()) + top(root.getAttribute("transform")!);
    expect(rootY).toBeGreaterThanOrEqual(0);
    expect(
      rootY + Number(root.querySelector("rect")!.getAttribute("height")),
    ).toBeLessThanOrEqual(160);
    expect(transform()).toContain("scale(1)");
    fixture.profile.mockClear();
    fixture.students.mockClear();
    click(button("academic-tree-fit"));
    const overview = transform();
    expect(overview).toMatch(/scale\(0\./);
    expect(svg.getAttribute("data-layout-mode")).toBe("page");
    click(button("academic-tree-zoom-in"));
    expect(transform()).not.toBe(overview);
    svg.dispatchEvent(new win.KeyboardEvent("keydown", { key: "0" }));
    expect(transform()).toBe(overview);
    expect(fixture.profile).not.toHaveBeenCalled();
    expect(fixture.students).not.toHaveBeenCalled();
  });
  it("wraps large families by default and keeps manual zoom and scrolling across branch changes", async () => {
    const children = Array.from({ length: 10 }, (_, i) => ({
      ...fixture.profiles[2],
      recid: String(i + 3),
      name: `Student ${i + 1}`,
    }));
    const profile = fixture.profile.getMockImplementation()!;
    fixture.profile.mockImplementation(
      async (id, signal) =>
        children.find((p) => p.recid === id) || profile(id, signal),
    );
    fixture.students.mockImplementation(async (id) => ({
      profiles: id === "1" ? children : [],
      total: id === "1" ? children.length : 0,
      hasMore: false,
    }));
    open();
    await rootIs("1");
    const svg = doc.querySelector<SVGSVGElement>("svg[data-root-author-id]")!;
    expect(
      svg.querySelectorAll('[data-generation="1"]').length,
    ).toBeGreaterThan(1);
    const transform = () => svg.querySelector("g")!.getAttribute("transform")!;
    expect(transform()).toContain("scale(1)");
    click(button("academic-tree-zoom-in"));
    svg.dispatchEvent(new win.WheelEvent("wheel", { deltaY: 60 }));
    const adjusted = transform();
    expect(adjusted).toContain("scale(1.25)");
    click(button("academic-tree-collapse"));
    expect(nameElement("3")).toBeNull();
    click(button("academic-tree-restore-branch"));
    expect(nameElement("3")).toBeTruthy();
    expect(transform()).toBe(adjusted);
  });
  it("hides supplemental co-advisors initially while preserving the root's mentor", async () => {
    const student = {
      ...fixture.profiles[2],
      advisors: [
        ...fixture.profiles[2].advisors,
        { name: "Co Advisor", recid: "4", degreeType: "other" },
      ],
    };
    const profiles = [
      ...fixture.profiles.slice(0, 2),
      student,
      { recid: "4", name: "Co Advisor", advisors: [] },
    ];
    fixture.profile.mockImplementation(async (id: string) =>
      profiles.find((p) => p.recid === id),
    );
    fixture.students.mockImplementation(async (id: string) => {
      const found = profiles.filter((p) =>
        p.advisors.some((a) => a.recid === id),
      );
      return { profiles: found, total: found.length, hasMore: false };
    });
    open();
    await rootIs("1");
    expect(
      button("academic-tree-co-advisors").getAttribute("aria-pressed"),
    ).toBe("false");
    expect(doc.querySelector('[data-author-id="2"]')).not.toBeNull();
    expect(doc.querySelector('[data-author-id="4"]')).toBeNull();
    const qualification = () =>
      doc.querySelector('[data-author-id="3"] [data-qualifications]')!;
    expect(qualification().getAttribute("data-qualifications")).toBe(
      "academic-tree-master",
    );
    expect(qualification().querySelector("title")!.textContent).not.toContain(
      "Co Advisor",
    );
    click(button("academic-tree-co-advisors"));
    expect(doc.querySelector('[data-author-id="4"]')).not.toBeNull();
    expect(qualification().getAttribute("data-qualifications")).toBe(
      "academic-tree-master / academic-tree-other",
    );
    expect(qualification().querySelector("title")!.textContent).toContain(
      "Co Advisor → Student Author: academic-tree-other",
    );
    click(button("academic-tree-co-advisors"));
    expect(qualification().getAttribute("data-qualifications")).toBe(
      "academic-tree-master",
    );
  });
  it("remembers author searches across reopening, completes them and clears history", async () => {
    const prefs = new Map<string, unknown>();
    vi.mocked(Zotero.Prefs.get).mockImplementation(((key: string) =>
      prefs.get(key)) as typeof Zotero.Prefs.get);
    vi.mocked(Zotero.Prefs.set).mockImplementation(((
      key: string,
      value: unknown,
    ) => prefs.set(key, value)) as typeof Zotero.Prefs.set);
    open();
    await rootIs("1");
    let input = doc.querySelector<HTMLInputElement>(
      'input[aria-label="academic-tree-search-placeholder"]',
    )!;
    input.value = "Feng-Kun Guo";
    click(button("academic-tree-search"));
    await vi.waitFor(() =>
      expect(fixture.search).toHaveBeenCalledWith(
        "Feng-Kun Guo",
        expect.anything(),
      ),
    );
    dialog!.dispose();
    open();
    await rootIs("1");
    input = doc.querySelector<HTMLInputElement>(
      'input[aria-label="academic-tree-search-placeholder"]',
    )!;
    input.value = "Feng";
    input.dispatchEvent(new win.Event("input"));
    input.setSelectionRange(4, 4);
    input.dispatchEvent(
      new win.KeyboardEvent("keydown", {
        key: "Tab",
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(input.value).toBe("Feng-Kun Guo");
    click(button("references-panel-search-history-tooltip"));
    expect(doc.querySelector('[role="menu"]')?.textContent).toContain(
      "Feng-Kun Guo",
    );
    fixture.search.mockClear();
    click(button("Feng-Kun Guo"));
    await vi.waitFor(() =>
      expect(fixture.search).toHaveBeenCalledWith(
        "Feng-Kun Guo",
        expect.anything(),
      ),
    );
    click(button("references-panel-search-history-tooltip"));
    click(button("references-panel-search-clear-history"));
    await vi.waitFor(() => expect([...prefs.values()]).toContain("[]"));
    input.value = "Feng";
    input.dispatchEvent(new win.Event("input"));
    input.setSelectionRange(4, 4);
    input.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
    );
    expect(input.value).toBe("Feng");
    click(button("references-panel-search-history-tooltip"));
    expect(doc.querySelector('[role="menu"]')).toBeNull();
  });
  it("restores collapsed branches and local view settings on history navigation", async () => {
    open();
    await rootIs("1");
    click(button("academic-tree-collapse"));
    expect(doc.querySelector('[data-author-id="3"]')).toBeNull();
    expect(doc.querySelector('[data-author-id="2"]')).not.toBeNull();
    const co = button("academic-tree-co-advisors");
    click(co);
    click(nameElement("2"));
    await rootIs("2");
    click(button("academic-tree-back"));
    await rootIs("1");
    expect(co.getAttribute("aria-pressed")).toBe("true");
    expect(doc.querySelector('[data-author-id="3"]')).toBeNull();
    const requests =
      fixture.profile.mock.calls.length + fixture.students.mock.calls.length;
    click(button("academic-tree-restore-branches"));
    expect(doc.querySelector('[data-author-id="3"]')).not.toBeNull();
    expect(
      fixture.profile.mock.calls.length + fixture.students.mock.calls.length,
    ).toBe(requests);
  });
  it("locates a hidden person without reroot, network requests or sidebar navigation", async () => {
    const sidebar = open();
    await rootIs("1");
    click(button("academic-tree-collapse"));
    const requests =
      fixture.profile.mock.calls.length + fixture.students.mock.calls.length;
    const sidebarCalls = sidebar.mock.calls.length;
    const input = doc.querySelector<HTMLInputElement>(
      '[aria-label="academic-tree-find-placeholder"]',
    )!;
    input.value = "Student";
    input.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    click(doc.querySelector("[data-academic-locate]")!);
    expect(
      doc.querySelector('[data-author-id="3"][aria-pressed="true"]'),
    ).not.toBeNull();
    expect(doc.querySelector('[data-root-author-id="1"]')).not.toBeNull();
    expect(
      fixture.profile.mock.calls.length + fixture.students.mock.calls.length,
    ).toBe(requests);
    expect(sidebar).toHaveBeenCalledTimes(sidebarCalls);
    expect(button("academic-tree-back").disabled).toBe(true);
  });
  it("highlights the relationship path and preserves its original direction", async () => {
    open();
    await rootIs("1");
    setSelect("academic-tree-path-from", "3");
    setSelect("academic-tree-path-to", "2");
    click(button("academic-tree-show-path"));
    expect(doc.body.textContent).toContain(
      "Student Author ← Root Author ← Mentor Author",
    );
    expect(
      doc
        .querySelector('path[data-source="1"][data-target="3"]')
        ?.getAttribute("stroke-width"),
    ).toBe("1.6");
    expect(
      doc
        .querySelector('path[data-source="2"][data-target="1"]')
        ?.getAttribute("stroke-width"),
    ).toBe("1.6");
    expect(doc.querySelector('[data-root-author-id="1"]')).not.toBeNull();
    click(button("academic-tree-clear-path"));
    expect(doc.body.textContent).not.toContain(
      "Student Author ← Root Author ← Mentor Author",
    );
  });
  it("expands every displayed ancestral generation but only direct students, without retrying unrelated failures", async () => {
    const person = (recid: string, advisor: string) => ({
      recid,
      name: `Author ${recid}`,
      advisors: [
        { recid: advisor, name: `Author ${advisor}`, degreeType: "phd" },
      ],
    });
    const profiles = [
      fixture.profiles[0],
      fixture.profiles[2],
      person("2", "6"),
      person("6", "7"),
      { recid: "7", name: "Author 7", advisors: [] },
      person("4", "2"),
      person("8", "6"),
      person("9", "7"),
      person("10", "4"),
      person("11", "8"),
      person("12", "9"),
    ];
    fixture.profile.mockImplementation(async (id) => {
      const p = profiles.find((p) => p.recid === id);
      if (!p) throw Error("404");
      return p;
    });
    let failStudent = true;
    fixture.students.mockImplementation(async (id) => {
      if (id === "3" && failStudent)
        throw Error("Unrelated descendant request failed");
      const found = profiles.filter((p) =>
        p.advisors.some((a) => a.recid === id),
      );
      return { profiles: found, total: found.length, hasMore: false };
    });
    open();
    await rootIs("1");
    setSelect("academic-tree-up", "3");
    await waitLoaded();
    for (const id of ["2", "6", "7"])
      expect(doc.querySelector(`[data-author-id="${id}"]`)).not.toBeNull();
    fixture.students.mockClear();
    click(button("academic-tree-expand-ancestors"));
    await waitLoaded();
    expect(fixture.students.mock.calls.map(([id]) => id).sort()).toEqual([
      "2",
      "6",
      "7",
    ]);
    for (const id of ["4", "8", "9"])
      expect(doc.querySelector(`[data-author-id="${id}"]`)).not.toBeNull();
    for (const id of ["10", "11", "12"])
      expect(doc.querySelector(`[data-author-id="${id}"]`)).toBeNull();
    const requests = fixture.students.mock.calls.length;
    click(button("academic-tree-collapse-ancestors"));
    for (const id of ["4", "8", "9"])
      expect(doc.querySelector(`[data-author-id="${id}"]`)).toBeNull();
    for (const id of ["1", "2", "3", "6", "7"])
      expect(doc.querySelector(`[data-author-id="${id}"]`)).not.toBeNull();
    click(button("academic-tree-expand-ancestors"));
    for (const id of ["4", "8", "9"])
      expect(doc.querySelector(`[data-author-id="${id}"]`)).not.toBeNull();
    expect(fixture.students.mock.calls.length).toBe(requests);
    // Existing failures remain recoverable, but only through an explicit Retry.
    failStudent = false;
    fixture.students.mockClear();
    click(button("academic-tree-retry"));
    await waitLoaded();
    expect(fixture.students.mock.calls.map(([id]) => id)).toEqual(["3"]);
    for (const id of ["10", "11", "12"])
      expect(doc.querySelector(`[data-author-id="${id}"]`)).toBeNull();
  });
  it("expands the visible ancestors' students by one generation and refreshes the added branches", async () => {
    const cousin = {
      recid: "4",
      name: "Peer Author",
      advisors: [{ recid: "2", name: "Mentor Author", degreeType: "phd" }],
    };
    const grandchild = {
      recid: "5",
      name: "Peer Student",
      advisors: [{ recid: "4", name: "Peer Author", degreeType: "phd" }],
    };
    const original = fixture.profile.getMockImplementation()!;
    fixture.profile.mockImplementation(async (id, signal) =>
      id === "4" ? cousin : id === "5" ? grandchild : original(id, signal),
    );
    fixture.students.mockImplementation(async (id) => {
      const profiles = [...fixture.profiles, cousin, grandchild].filter((p) =>
        p.advisors.some((a) => a.recid === id),
      );
      return { profiles, total: profiles.length, hasMore: false };
    });
    open();
    await rootIs("1");
    expect(doc.querySelector('[data-author-id="4"]')).toBeNull();
    click(button("academic-tree-expand-ancestors"));
    await waitLoaded();
    expect(doc.querySelector('[data-author-id="4"]')).not.toBeNull();
    expect(doc.querySelector('[data-author-id="5"]')).toBeNull();
    const co = button("academic-tree-co-advisors");
    click(co);
    expect(doc.querySelector('[data-author-id="4"]')).not.toBeNull();
    click(button("academic-tree-refresh"));
    await waitLoaded();
    expect(doc.querySelector('[data-author-id="4"]')).not.toBeNull();
    expect(doc.querySelector('[data-author-id="5"]')).toBeNull();
    fixture.profile.mockClear();
    fixture.students.mockClear();
    click(button("academic-tree-collapse-ancestors"));
    expect(doc.querySelector('[data-author-id="4"]')).toBeNull();
    click(nameElement("3"));
    await rootIs("3");
    click(button("academic-tree-back"));
    await rootIs("1");
    expect(doc.querySelector('[data-author-id="4"]')).toBeNull();
    expect(button("academic-tree-expand-ancestors")).toBeDefined();
    fixture.profile.mockClear();
    fixture.students.mockClear();
    click(button("academic-tree-expand-ancestors"));
    expect(doc.querySelector('[data-author-id="4"]')).not.toBeNull();
    expect(button("academic-tree-collapse-ancestors")).toBeDefined();
    expect(fixture.profile).not.toHaveBeenCalled();
    expect(fixture.students).not.toHaveBeenCalled();
  });
  it("renders compact cards with centered single-line and two-line labels at the existing font size", async () => {
    vi.mocked(win.HTMLCanvasElement.prototype.getContext).mockReturnValue({
      font: "",
      measureText: (text: string) => ({ width: Array.from(text).length * 7 }),
    } as unknown as CanvasRenderingContext2D);
    fixture.profile.mockImplementation(async (id: string) => ({
      ...fixture.profiles.find((profile) => profile.recid === id),
      name: id === "1" ? "Feng-Kun Guo" : "W".repeat(30),
    }));
    open();
    await rootIs("1");
    for (const id of ["1", "2"]) {
      const rect = doc.querySelector(`[data-author-id="${id}"] rect`)!;
      const width = Number(rect.getAttribute("width"));
      expect(width).toBeGreaterThanOrEqual(100);
      expect(width).toBeLessThanOrEqual(144);
      expect(Number(rect.getAttribute("height"))).toBeLessThan(54);
      expect(nameElement(id).getAttribute("font-size")).toBe("13");
      for (const line of nameElement(id).querySelectorAll("tspan"))
        expect(line.textContent!.length * 7).toBeLessThanOrEqual(width - 20);
    }
    expect(nameElement("1").querySelectorAll("tspan")).toHaveLength(1);
    expect(nameElement("1").getAttribute("y")).toBe("18");
    expect(nameElement("2").querySelectorAll("tspan")).toHaveLength(2);
    expect(nameElement("2").getAttribute("y")).toBe("18");
    expect(
      nameElement("2").querySelectorAll("tspan")[1].getAttribute("dy"),
    ).toBe("16");
  });
  it("shows current affiliations below names, truncating long labels with a full tooltip", async () => {
    const institution =
      "Institute of Theoretical Physics and Advanced Research ".repeat(3);
    fixture.profile.mockImplementation(async (id: string) => ({
      ...fixture.profiles.find((p) => p.recid === id),
      currentPosition: id === "2" ? { institution } : undefined,
    }));
    open();
    await rootIs("1");
    const label = doc.querySelector('[data-author-id="2"] [data-affiliation]')!;
    expect(label.getAttribute("data-affiliation")).toBe(institution);
    expect(label.firstChild?.textContent).toMatch(/…$/);
    expect(label.querySelector("title")?.textContent).toBe(institution);
    const height = Number(
      doc.querySelector('[data-author-id="2"] rect')!.getAttribute("height"),
    );
    expect(Number(label.getAttribute("y"))).toBe(height - 7);
    expect(Number(nameElement("2").getAttribute("y"))).toBeLessThan(height - 7);
    expect(
      doc.querySelector('[data-author-id="1"] [data-affiliation]'),
    ).toBeNull();
  });
  it("refreshes without clearing the old tree and preserves the viewport on success", async () => {
    open();
    await rootIs("1");
    expect(button("academic-tree-retry").hidden).toBe(true);
    expect(button("academic-tree-stop").hidden).toBe(true);
    const canvas = doc.querySelector('[data-root-author-id="1"]')!;
    canvas.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "+", bubbles: true }),
    );
    const transform = canvas.querySelector("g")!.getAttribute("transform");
    let finish!: (value: unknown) => void;
    fixture.profile.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    click(button("academic-tree-refresh"));
    expect(fixture.session).toHaveBeenLastCalledWith(true);
    expect(nameElement("1").getAttribute("aria-label")).toBe("Root Author");
    expect(button("academic-tree-stop").hidden).toBe(false);
    expect(button("academic-tree-refresh").disabled).toBe(true);
    finish({ ...fixture.profiles[0], name: "Updated Author", advisors: [] });
    await waitLoaded();
    expect(nameElement("1").getAttribute("aria-label")).toBe("Updated Author");
    expect(
      doc.querySelector<HTMLInputElement>('input[type="search"]')?.value,
    ).toBe("Updated Author");
    expect(nameElement("2")).toBeNull();
    expect(canvas.querySelector("g")!.getAttribute("transform")).toBe(
      transform,
    );
  });
  it("retains the old tree after a partial refresh failure and retries only failed requests", async () => {
    open();
    await rootIs("1");
    fixture.profile.mockClear();
    fixture.students.mockClear();
    const students = fixture.students.getMockImplementation()!;
    fixture.students.mockImplementation(
      async (id: string, ...args: unknown[]) => {
        if (id === "1") throw new Error("503");
        return students(id, ...args);
      },
    );
    click(button("academic-tree-refresh"));
    await waitLoaded();
    expect(nameElement("3")).toBeTruthy();
    expect(button("academic-tree-retry").hidden).toBe(false);
    expect(doc.querySelector("[data-academic-status]")?.textContent).toBe(
      "academic-tree-refresh-error",
    );
    const profilesBefore = fixture.profile.mock.calls.length;
    fixture.students.mockImplementation(students);
    click(button("academic-tree-retry"));
    await waitLoaded();
    expect(fixture.profile).toHaveBeenCalledTimes(profilesBefore);
    expect(button("academic-tree-retry").hidden).toBe(true);
    expect(nameElement("3")).toBeTruthy();
  });
  it("retries an earlier failed branch after expanding a different person", async () => {
    const original = fixture.profile.getMockImplementation()!;
    fixture.profile.mockImplementation(
      async (id: string, signal: AbortSignal) => {
        if (id === "2") throw new Error("503");
        return original(id, signal);
      },
    );
    open();
    await rootIs("1");
    expect(button("academic-tree-retry").hidden).toBe(false);
    click(doc.querySelector('[data-author-id="3"] rect')!);
    click(button("academic-tree-expand-down"));
    await waitLoaded();
    expect(button("academic-tree-retry").hidden).toBe(false);
    const studentCalls = fixture.students.mock.calls.length;
    fixture.profile.mockClear();
    fixture.profile.mockImplementation(
      async (id: string, signal: AbortSignal) => {
        if (id === "2")
          return {
            ...fixture.profiles[1],
            advisors: [{ recid: "4", name: "Older Mentor", degreeType: "phd" }],
          };
        if (id === "4")
          return { recid: "4", name: "Older Mentor", advisors: [] };
        return original(id, signal);
      },
    );
    click(button("academic-tree-retry"));
    await waitLoaded();
    expect(fixture.profile.mock.calls.some(([id]) => id === "2")).toBe(true);
    expect(fixture.students).toHaveBeenCalledTimes(studentCalls);
    expect(nameElement("4")).toBeTruthy();
    expect(button("academic-tree-retry").hidden).toBe(true);
  });
  it("continues a stopped expansion at its original anchor and restores recovery controls on Back", async () => {
    open();
    await rootIs("1");
    click(doc.querySelector('[data-author-id="3"] rect')!);
    fixture.students.mockClear();
    let late!: (value: unknown) => void;
    fixture.students.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          late = resolve;
        }),
    );
    click(button("academic-tree-expand-down"));
    await vi.waitFor(() =>
      expect(fixture.students.mock.calls.at(-1)?.[0]).toBe("3"),
    );
    click(button("academic-tree-stop"));
    expect(button("academic-tree-continue").hidden).toBe(false);
    late({ profiles: [], total: 0, hasMore: false });
    click(nameElement("2"));
    await rootIs("2");
    click(button("academic-tree-back"));
    await rootIs("1");
    expect(button("academic-tree-continue").hidden).toBe(false);
    fixture.students.mockClear();
    click(button("academic-tree-continue"));
    await waitLoaded();
    expect(fixture.students).toHaveBeenCalledTimes(1);
    expect(fixture.students.mock.calls[0][0]).toBe("3");
    expect(button("academic-tree-continue")).toBeUndefined();
  });
  it("highlights the inspected relationships and preserves keyboard focus when selecting a card", async () => {
    open();
    await rootIs("1");
    const card = doc.querySelector<SVGGElement>('[data-author-id="2"]')!;
    const unrelated = doc.querySelector<SVGPathElement>(
      'path[data-source="1"][data-target="3"]',
    )!;
    const related = doc.querySelector<SVGPathElement>(
      'path[data-source="2"][data-target="1"]',
    )!;
    const text = nameElement("2");
    expect(text.style.textDecoration).toBe("none");
    card.dispatchEvent(new win.MouseEvent("mouseenter"));
    expect(Number(related.getAttribute("stroke-width"))).toBeGreaterThan(
      Number(unrelated.getAttribute("stroke-width")),
    );
    expect(
      doc
        .querySelector('[data-edge-highlight="2|1"]')
        ?.getAttribute("visibility"),
    ).toBe("visible");
    expect(
      doc
        .querySelector('[data-edge-highlight="1|3"]')
        ?.getAttribute("visibility"),
    ).toBe("hidden");
    card.dispatchEvent(new win.MouseEvent("mouseleave"));
    card.focus();
    card.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(doc.activeElement).toBe(card);
    expect(nameElement("2")).toBe(text);
    expect(card.getAttribute("aria-pressed")).toBe("true");
    text.focus();
    expect(text.style.textDecoration).toBe("underline");
    text.blur();
    expect(text.style.textDecoration).toBe("none");
    expect(doc.querySelectorAll("path[data-source]")).toHaveLength(2);
  });
  it("isolates a hovered edge above the other links without changing selection", async () => {
    open();
    await rootIs("1");
    const hit = doc.querySelector('[data-edge-hit="2|1"]')!;
    expect(hit.textContent).toContain("Mentor Author → Root Author");
    hit.dispatchEvent(new win.MouseEvent("mouseenter"));
    expect(
      doc
        .querySelector('[data-edge-highlight="2|1"]')
        ?.getAttribute("visibility"),
    ).toBe("visible");
    expect(
      doc
        .querySelector('[data-edge-highlight="1|3"]')
        ?.getAttribute("visibility"),
    ).toBe("hidden");
    expect(
      doc.querySelector('[data-author-id="1"]')?.getAttribute("aria-pressed"),
    ).toBe("true");
    hit.dispatchEvent(new win.MouseEvent("mouseleave"));
    expect(
      doc
        .querySelector('[data-edge-highlight="1|3"]')
        ?.getAttribute("visibility"),
    ).toBe("visible");
  });
  it("disables expansion at the direction-specific limits and lets a boundary name become a new center", async () => {
    const profiles = Array.from({ length: 20 }, (_, i) => ({
      recid: String(i + 1),
      name: `Author ${i + 1}`,
      advisors: i
        ? [{ recid: String(i), name: `Author ${i}`, degreeType: "phd" }]
        : [],
    }));
    fixture.profile.mockImplementation(async (id: string) =>
      profiles.find((p) => p.recid === id),
    );
    fixture.students.mockImplementation(async (id: string) => {
      const students = profiles.filter((p) =>
        p.advisors.some((a) => a.recid === id),
      );
      return { profiles: students, total: students.length, hasMore: false };
    });
    view = new AcademicTreeView(
      doc,
      { recid: "11", fullName: "Author 11" },
      vi.fn(),
    );
    doc.body.append(view.element);
    await rootIs("11");
    setSelect("academic-tree-up", "10");
    setSelect("academic-tree-down", "8");
    await rootIs("11");
    expect(nameElement("1")).toBeTruthy();
    expect(nameElement("19")).toBeTruthy();
    click(doc.querySelector('[data-author-id="1"] rect')!);
    expect(button("academic-tree-expand-up").disabled).toBe(true);
    click(doc.querySelector('[data-author-id="19"] rect')!);
    expect(button("academic-tree-expand-down").disabled).toBe(true);
    expect(button("academic-tree-expand-down").title).toBe(
      "academic-tree-depth-limit",
    );
    click(nameElement("19"));
    await rootIs("19");
    expect(nameElement("20")).toBeTruthy();
  });
  it("dismisses search candidates when choosing the current author without adding a history visit", async () => {
    const sidebar = open();
    await rootIs("1");
    click(button("academic-tree-search"));
    await vi.waitFor(() =>
      expect(button("Root Author — Root.Author.1")).toBeTruthy(),
    );
    click(button("Root Author — Root.Author.1"));
    await vi.waitFor(() =>
      expect(sidebar).toHaveBeenCalledWith(
        expect.objectContaining({ recid: "1" }),
      ),
    );
    expect(button("Root Author — Root.Author.1")).toBeUndefined();
    expect(button("academic-tree-back").disabled).toBe(true);
    expect(button("academic-tree-forward").disabled).toBe(true);
    expect(doc.querySelector("[data-academic-status]")!.textContent).toBe(
      "academic-tree-count",
    );
  });
  it("Set as center recenters the current root without reloading and switches a different selected author", async () => {
    const sidebar = open();
    await rootIs("1");
    const canvas = doc.querySelector(".zinspire-academic-tree svg")!;
    const transform = () =>
      canvas.querySelector("g")!.getAttribute("transform");
    canvas.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "+", bubbles: true }),
    );
    click(button("academic-tree-center"));
    const centered = transform();
    canvas.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
    );
    expect(transform()).not.toBe(centered);
    const requests = fixture.profile.mock.calls.length;
    const sidebarCalls = sidebar.mock.calls.length;
    click(button("academic-tree-reroot"));
    expect(transform()).toBe(centered);
    expect(fixture.profile).toHaveBeenCalledTimes(requests);
    expect(sidebar).toHaveBeenCalledTimes(sidebarCalls);
    expect(button("academic-tree-back").disabled).toBe(true);
    click(doc.querySelector('[data-author-id="2"] rect')!);
    click(button("academic-tree-reroot"));
    await rootIs("2");
    expect(sidebar).toHaveBeenCalledWith(
      expect.objectContaining({ recid: "2" }),
    );
    expect(button("academic-tree-back").disabled).toBe(false);
    click(button("academic-tree-center"));
    const newCenter = transform();
    canvas.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    const callsAfterReroot = sidebar.mock.calls.length;
    click(button("academic-tree-reroot"));
    expect(transform()).toBe(newCenter);
    expect(sidebar).toHaveBeenCalledTimes(callsAfterReroot);
    click(doc.querySelector('[data-author-id="1"] rect')!);
    click(button("academic-tree-reroot"));
    await rootIs("1");
    expect(sidebar).toHaveBeenLastCalledWith(
      expect.objectContaining({ recid: "1" }),
    );
  });
  it("keeps history empty when the current author is clicked again", async () => {
    const sidebar = open();
    await rootIs("1");
    click(nameElement("1"));
    await vi.waitFor(() => expect(sidebar).toHaveBeenCalled());
    expect(button("academic-tree-back").disabled).toBe(true);
    expect(button("academic-tree-forward").disabled).toBe(true);
  });
  it("restores expanded branches, selection, filters, viewport and sidebar on back/forward", async () => {
    const sidebar = open();
    await rootIs("1");
    setSelect("academic-tree-up", "0");
    setSelect("academic-tree-down", "0");
    setSelect("academic-tree-degree", "phd");
    await rootIs("1");
    click(button("academic-tree-expand-up"));
    await vi.waitFor(() => expect(nameElement("2")).toBeTruthy());
    await waitLoaded();
    click(doc.querySelector('[data-author-id="2"] rect')!);
    click(button("academic-tree-zoom-in"));
    const transform = doc
      .querySelector(".zinspire-academic-tree svg > g")!
      .getAttribute("transform");
    click(nameElement("2"));
    await rootIs("2");
    setSelect("academic-tree-down", "2");
    await rootIs("2");
    const callsBeforeBack = fixture.students.mock.calls.length;
    click(button("academic-tree-back"));
    await rootIs("1");
    expect(fixture.students.mock.calls.length).toBe(callsBeforeBack);
    expect(
      doc.querySelector<HTMLSelectElement>('[aria-label="academic-tree-down"]')!
        .value,
    ).toBe("0");
    expect(
      doc.querySelector<HTMLSelectElement>('[aria-label="academic-tree-up"]')!
        .value,
    ).toBe("0");
    expect(
      doc.querySelector<HTMLSelectElement>(
        '[aria-label="academic-tree-degree"]',
      )!.value,
    ).toBe("phd");
    expect(nameElement("2")).toBeTruthy();
    expect(
      doc
        .querySelector('[data-author-id="2"] rect')!
        .parentElement?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      doc
        .querySelector(".zinspire-academic-tree svg > g")!
        .getAttribute("transform"),
    ).toBe(transform);
    expect(sidebar).toHaveBeenLastCalledWith(
      expect.objectContaining({ recid: "1" }),
    );
    expect(button("academic-tree-back").disabled).toBe(true);
    expect(button("academic-tree-forward").disabled).toBe(false);
    click(button("academic-tree-forward"));
    await rootIs("2");
    expect(
      doc.querySelector<HTMLSelectElement>('[aria-label="academic-tree-down"]')!
        .value,
    ).toBe("2");
    expect(sidebar).toHaveBeenLastCalledWith(
      expect.objectContaining({ recid: "2" }),
    );
    expect(button("academic-tree-forward").disabled).toBe(true);
    expect(doc.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  });
  it("clears forward visits when a different author is chosen after going back", async () => {
    open();
    await rootIs("1");
    click(nameElement("2"));
    await rootIs("2");
    click(button("academic-tree-back"));
    await rootIs("1");
    click(nameElement("1"));
    expect(button("academic-tree-forward").disabled).toBe(false);
    click(nameElement("3"));
    await rootIs("3");
    expect(button("academic-tree-forward").disabled).toBe(true);
    click(button("academic-tree-back"));
    await rootIs("1");
    click(button("academic-tree-forward"));
    await rootIs("3");
  });
  it("aborts a pending visit on back and ignores late tree/sidebar responses; forward retries it", async () => {
    const sidebar = open();
    await rootIs("1");
    const pending: Array<{
      signal: AbortSignal;
      resolve: (value: (typeof fixture.profiles)[number]) => void;
    }> = [];
    const original = fixture.profile.getMockImplementation()!;
    fixture.profile.mockImplementation((id: string, signal: AbortSignal) =>
      id === "2"
        ? new Promise((resolve) => pending.push({ signal, resolve }))
        : original(id, signal),
    );
    click(nameElement("2"));
    expect(doc.querySelector("[data-root-author-id]")).toBeNull();
    expect(button("academic-tree-back").disabled).toBe(false);
    click(button("academic-tree-back"));
    await rootIs("1");
    expect(pending.length).toBeGreaterThan(0);
    for (const request of pending) {
      expect(request.signal.aborted).toBe(true);
      request.resolve(fixture.profiles[1]);
    }
    await Promise.resolve();
    await Promise.resolve();
    expect(sidebar).toHaveBeenLastCalledWith(
      expect.objectContaining({ recid: "1" }),
    );
    expect(doc.querySelector('[data-root-author-id="2"]')).toBeNull();
    fixture.profile.mockImplementation(original);
    click(button("academic-tree-forward"));
    await rootIs("2");
    expect(sidebar).toHaveBeenLastCalledWith(
      expect.objectContaining({ recid: "2" }),
    );
  });
  it("retains at most twenty back visits", async () => {
    open();
    await rootIs("1");
    for (let i = 0; i < 22; i++) {
      const id = i % 2 === 0 ? "2" : "1";
      click(nameElement(id));
      await rootIs(id);
    }
    for (let i = 0; i < 20; i++) {
      expect(button("academic-tree-back").disabled).toBe(false);
      click(button("academic-tree-back"));
    }
    expect(button("academic-tree-back").disabled).toBe(true);
    expect(button("academic-tree-forward").disabled).toBe(false);
  });
  it("shares citation graph chrome, defaults both controls to two, and offers their direction-specific limits", async () => {
    open();
    await vi.waitFor(() => expect(nameElement("2")).toBeTruthy());
    await waitLoaded();
    expect(doc.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    for (const [label, maximum] of [
      ["academic-tree-up", 10],
      ["academic-tree-down", 8],
    ]) {
      const select = doc.querySelector<HTMLSelectElement>(
        `select[aria-label="${label}"]`,
      )!;
      expect(select.value).toBe("2");
      expect([...select.options].map((o) => o.value)).toEqual(
        Array.from({ length: maximum + 1 }, (_, i) => String(i)),
      );
    }
    click(button("references-panel-citation-graph-title"));
    expect(
      (doc.querySelector(".zinspire-academic-tree") as HTMLElement).style
        .display,
    ).toBe("none");
    click(button("academic-tree-title"));
    expect(
      (doc.querySelector(".zinspire-academic-tree") as HTMLElement).style
        .display,
    ).toBe("flex");
  });
  it("clicking a name re-roots the tree and opens the sidebar author without closing the window", async () => {
    const sidebar = open();
    await vi.waitFor(() => expect(nameElement("2")).toBeTruthy());
    await waitLoaded();
    click(nameElement("2"));
    await vi.waitFor(() =>
      expect(sidebar).toHaveBeenCalledWith({
        recid: "2",
        bai: "Mentor.Author.1",
        fullName: "Mentor Author",
      }),
    );
    await vi.waitFor(() =>
      expect(doc.querySelector('[data-root-author-id="2"]')).toBeTruthy(),
    );
    expect(doc.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  });
  it("hovering a name uses the existing author preview card with its normal actions", async () => {
    // The papers in the library, counted by the name in "Family, Given" form
    const original = fixture.profile.getMockImplementation()!;
    fixture.profile.mockImplementation(async (id, signal) =>
      id === "2"
        ? {
            recid: "2",
            name: "Mentor Author",
            canonicalName: "Author, Mentor",
            bai: "Mentor.Author.1",
            advisors: [],
          }
        : original(id, signal),
    );
    const count = vi.fn(async () => 4);
    (Zotero as any).DB = { valueQueryAsync: count };
    (Zotero as any).Libraries = { userLibraryID: 1 };
    open();
    await vi.waitFor(() => expect(nameElement("2")).toBeTruthy());
    await waitLoaded();
    nameElement("2").dispatchEvent(new win.MouseEvent("mouseenter"));
    await vi.waitFor(() => {
      const card = doc.querySelector<HTMLElement>(
        ".zinspire-author-preview-card",
      );
      expect(card?.style.display).toBe("block");
      expect(card?.textContent).toContain("Mentor Author");
      expect(card?.textContent).toContain(
        "references-panel-author-preview-view-papers",
      );
      expect(card?.textContent).toContain("☆");
      expect(card?.textContent).toContain(
        "references-panel-author-library-count",
      );
    });
    expect((count.mock.calls[0] as unknown[])[1]).toEqual([
      1,
      "Author",
      "M%",
      "M% Author",
    ]);
    dialog!.dispose();
    dialog = undefined;
    expect(doc.querySelector(".zinspire-author-preview-card")).toBeNull();
  });
  it("selecting a card preserves the root and offers local expansion actions", async () => {
    open();
    await vi.waitFor(() => expect(nameElement("2")).toBeTruthy());
    await waitLoaded();
    click(doc.querySelector('[data-author-id="2"] rect')!);
    expect(doc.querySelector('[data-root-author-id="1"]')).toBeTruthy();
    expect(button("academic-tree-expand-up")).toBeTruthy();
    expect(button("academic-tree-expand-down")).toBeTruthy();
  });
  it("zero generations hides both directions", async () => {
    open();
    await vi.waitFor(() => expect(nameElement("2")).toBeTruthy());
    await waitLoaded();
    for (const label of ["academic-tree-up", "academic-tree-down"]) {
      const select = doc.querySelector<HTMLSelectElement>(
        `select[aria-label="${label}"]`,
      )!;
      select.value = "0";
      select.dispatchEvent(new win.Event("change"));
    }
    await vi.waitFor(() =>
      expect(doc.querySelectorAll("[data-author-id]")).toHaveLength(1),
    );
    expect(doc.querySelector('[data-root-author-id="1"]')).toBeTruthy();
  });
  it("does not accept stale author-search results after selecting a new root", async () => {
    open();
    await vi.waitFor(() => expect(nameElement("2")).toBeTruthy());
    await waitLoaded();
    let finish!: (value: typeof fixture.profiles) => void;
    fixture.search.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    click(button("academic-tree-search"));
    click(nameElement("2"));
    finish(fixture.profiles);
    await vi.waitFor(() =>
      expect(doc.querySelector('[data-root-author-id="2"]')).toBeTruthy(),
    );
    expect(doc.body.textContent).not.toContain("Root Author — Root.Author.1");
  });
  it("closing while a root request is pending cancels it and prevents late DOM updates", async () => {
    let finish!: () => void;
    fixture.profile.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(fixture.profiles[0]);
        }),
    );
    open();
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    const signal = fixture.profile.mock.calls[0][1] as AbortSignal;
    dialog!.dispose();
    dialog = undefined;
    finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(signal.aborted).toBe(true);
    expect(doc.querySelector('[role="dialog"]')).toBeNull();
  });
});

it("takes the focus from a tree that keeps Escape for itself, closes on Escape and gives the focus back", async () => {
  // Like Zotero's collection tree: its pane takes Escape from it and stops it
  const pane = doc.createElement("div");
  const tree = doc.createElement("div");
  tree.tabIndex = 0;
  pane.appendChild(tree);
  pane.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
    }
  });
  doc.body.appendChild(pane);
  tree.focus();

  open();
  await rootIs("1");
  const graph = doc.querySelector('[role="dialog"]')!;
  expect(graph.contains(doc.activeElement)).toBe(true);

  const escape = new win.KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
  });
  doc.activeElement!.dispatchEvent(escape);

  expect(doc.querySelector('[role="dialog"]')).toBeNull();
  // Handled: a metadata update going on does not take it as a cancel
  expect(escape.defaultPrevented).toBe(true);
  expect(doc.activeElement).toBe(tree);
});

it("leaves the focus where it went meanwhile when it closes", async () => {
  const tree = doc.createElement("div");
  tree.tabIndex = 0;
  const itemsList = doc.createElement("div");
  itemsList.tabIndex = 0;
  doc.body.append(tree, itemsList);
  tree.focus();

  open();
  await rootIs("1");
  // e.g. a node selected its item: Zotero focuses the items list
  itemsList.focus();
  dialog!.dispose();

  expect(doc.activeElement).toBe(itemsList);
});

it("keeps exploration and export controls visible in the shared pill toolbar, with dismissible popups", async () => {
  open();
  await rootIs("1");
  for (const label of [
    "academic-tree-export",
    "academic-tree-co-advisors",
    "academic-tree-expand-menu",
  ]) {
    const control = button(label);
    expect(control.closest("[hidden]")).toBeNull();
    expect(control.style.borderRadius).toBe("12px");
  }
  click(button("academic-tree-export"));
  const popup = doc.querySelector('[role="menu"]')!;
  expect(popup).not.toBeNull();
  expect(popup.querySelectorAll('button[role="menuitem"]')).toHaveLength(8);
  expect(doc.activeElement?.textContent).toContain("SVG");
  win.dispatchEvent(
    new win.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
  );
  expect(doc.activeElement?.textContent).toContain("PNG");
  win.dispatchEvent(
    new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
  expect(doc.querySelector('[role="menu"]')).toBeNull();
  expect(doc.activeElement).toBe(button("academic-tree-export"));
  click(button("academic-tree-expand-menu"));
  expect(
    button("academic-tree-expand-menu").getAttribute("aria-expanded"),
  ).toBe("true");
  doc.body.dispatchEvent(new win.MouseEvent("mousedown", { bubbles: true }));
  expect(
    button("academic-tree-expand-menu").getAttribute("aria-expanded"),
  ).toBe("false");
});

it("exports the requested format and scope using the menu and shared native save picker", async () => {
  const writes = vi.fn();
  (Zotero as any).File = { putContentsAsync: writes };
  class Picker {
    modeSave = 1;
    returnOK = 0;
    returnReplace = 2;
    filterAll = 9;
    file = "/tmp/tree-export";
    defaultString = "";
    init = vi.fn();
    appendFilter = vi.fn();
    appendFilters = vi.fn();
    async show() {
      return this.returnOK;
    }
  }
  (win as any).FilePicker = Picker;
  try {
    open();
    await rootIs("1");
    click(button("academic-tree-collapse"));
    click(button("academic-tree-export"));
    const currentJSON = [...doc.querySelectorAll('[role="menuitem"]')].find(
      (el) => el.textContent === "JSON — academic-tree-export-view…",
    )!;
    click(currentJSON);
    await vi.waitFor(() => expect(writes).toHaveBeenCalledTimes(1));
    expect(JSON.parse(writes.mock.calls[0][1]).view.fitPage).toBe(true);
    expect(
      JSON.parse(writes.mock.calls[0][1]).graph.nodes.map((n: any) => n.id),
    ).not.toContain("3");
    click(button("academic-tree-export"));
    click(
      [...doc.querySelectorAll('[role="menuitem"]')].find(
        (el) => el.textContent === "JSON — academic-tree-export-full…",
      )!,
    );
    await vi.waitFor(() => expect(writes).toHaveBeenCalledTimes(2));
    expect(
      JSON.parse(writes.mock.calls[1][1]).graph.nodes.map((n: any) => n.id),
    ).toContain("3");
    click(button("academic-tree-export"));
    click(
      [...doc.querySelectorAll('[role="menuitem"]')].find(
        (el) => el.textContent === "SVG — academic-tree-export-full…",
      )!,
    );
    await vi.waitFor(() => expect(writes).toHaveBeenCalledTimes(3));
    const exported = new win.DOMParser().parseFromString(
      writes.mock.calls[2][1],
      "image/svg+xml",
    );
    expect(exported.querySelector("parsererror")).toBeNull();
    expect(exported.querySelectorAll("[data-author-id]")).toHaveLength(3);
    expect(exported.documentElement.getAttribute("data-layout-mode")).toBe(
      "page",
    );
    expect(exported.querySelector("[data-qualifications]")).not.toBeNull();
    expect(
      exported.querySelectorAll("[data-generation]").length,
    ).toBeGreaterThan(0);
    expect(writes.mock.calls[2][1]).not.toContain("var(");
  } finally {
    delete (win as any).FilePicker;
  }
});

it("closes academic popups when switching graph tabs", async () => {
  open();
  await rootIs("1");
  click(button("academic-tree-export"));
  expect(doc.querySelector('[role="menu"]')).not.toBeNull();
  const citationTab = [...doc.querySelectorAll("button")].find(
    (el) => el.textContent === "references-panel-citation-graph-title",
  )!;
  click(citationTab);
  expect(doc.querySelector('[role="menu"]')).toBeNull();
});

it("refreshes all academic button palettes without changing icon sizes", async () => {
  const { invalidateDarkModeCache } =
    await import("../src/modules/inspire/styles");
  doc.documentElement.setAttribute("data-color-scheme", "light");
  invalidateDarkModeCache();
  view = new AcademicTreeView(doc, { recid: "1", fullName: "Root Author" });
  doc.body.append(view.element);
  try {
    await rootIs("1");
    const refresh = button("academic-tree-refresh"),
      action = button("academic-tree-expand-up");
    const color = refresh.style.background;
    const size = refresh.style.fontSize,
      padding = refresh.style.padding;
    doc.documentElement.setAttribute("data-color-scheme", "dark");
    invalidateDarkModeCache();
    view.refreshAppearance();
    expect(refresh.style.background).not.toBe(color);
    expect(action.style.background).toBe(refresh.style.background);
    expect(refresh.style.fontSize).toBe(size);
    expect(refresh.style.padding).toBe(padding);
  } finally {
    doc.documentElement.removeAttribute("data-color-scheme");
    invalidateDarkModeCache();
  }
});

it("ignores repeated export activation until the native save picker completes", async () => {
  let resolve!: (value: number) => void;
  const show = vi.fn(
    () =>
      new Promise<number>((done) => {
        resolve = done;
      }),
  );
  class Picker {
    modeSave = 1;
    returnOK = 0;
    returnReplace = 2;
    filterAll = 9;
    file = "/tmp/tree-export";
    defaultString = "";
    init = vi.fn();
    appendFilter = vi.fn();
    appendFilters = vi.fn();
    show = show;
  }
  (win as any).FilePicker = Picker;
  try {
    open();
    await rootIs("1");
    click(button("academic-tree-export"));
    const item = [...doc.querySelectorAll('[role="menuitem"]')].find((el) =>
      el.textContent?.startsWith("SVG"),
    )!;
    click(item);
    click(item);
    await vi.waitFor(() => expect(show).toHaveBeenCalledTimes(1));
    expect(button("academic-tree-export").disabled).toBe(true);
    resolve(1); // cancel
    await vi.waitFor(() =>
      expect(button("academic-tree-export").disabled).toBe(false),
    );
  } finally {
    delete (win as any).FilePicker;
  }
});
