// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { AFT_CREDIT } from "../src/modules/inspire/academicFamilyTree";
import {
  academicReachable,
  academicPrimaryLineage,
  academicRelationshipPath,
  academicTreeCSV,
  projectAcademicTree,
} from "../src/modules/inspire/academicTreeExploration";
import type { AcademicTreeGraph } from "../src/modules/inspire/academicTreeTypes";
import { AcademicTreeCanvas } from "../src/modules/inspire/panel/AcademicTreeCanvas";
import { exportAcademicTree } from "../src/modules/inspire/panel/AcademicTreeExport";
import { AcademicTreeTools } from "../src/modules/inspire/panel/AcademicTreeTools";

vi.mock("../src/utils/locale", () => ({ getString: (key: string) => key }));
const document = globalThis.document;
const state = () => ({
  showCoAdvisors: true,
  collapsed: [] as string[],
  path: [] as string[],
});
// a -> r -> s -> t; c -> s (supplemental co-advisor); a -> cousin -> t.
const graph = (): AcademicTreeGraph => ({
  rootId: "r",
  nodes: ["a", "r", "s", "t", "c", "cousin"].map((id) => ({
    id,
    name: id,
    level: 0,
  })),
  edges: [
    ["a", "r"],
    ["r", "s"],
    ["s", "t"],
    ["c", "s"],
    ["a", "cousin"],
    ["cousin", "t"],
  ].map(([source, target]) => ({ source, target, degreeTypes: ["phd"] })),
  expanded: { up: ["r"], down: ["r", "a", "s"] },
  empty: { up: [], down: [] },
  failures: [],
  limited: false,
});

describe("academic tree exploration", () => {
  it("reveals only related collapsed branches during local find, and restores hidden path edges", () => {
    const original = graph();
    original.nodes.push(
      { id: "u", name: "u", level: 1 },
      { id: "v", name: "v", level: 2 },
    );
    original.edges.push(
      { source: "r", target: "u", degreeTypes: [] },
      { source: "u", target: "v", degreeTypes: [] },
    );
    const tools = new AcademicTreeTools(document, {
      graph: () => original,
      selected: () => "r",
      changed: vi.fn(),
      locate: vi.fn(),
      fitPath: vi.fn(),
      expandAncestors: vi.fn(),
      export: vi.fn(),
    });
    document.body.append(tools.element);
    tools.sync(original, false);
    tools.restore({ showCoAdvisors: false, collapsed: ["s", "u"], path: [] });
    // t is still visible through cousin, but its direct s -> t edge is collapsed.
    expect(tools.project(original).nodes.some((n) => n.id === "t")).toBe(true);
    const from = tools.element.querySelector<HTMLSelectElement>(
      '[aria-label="academic-tree-path-from"]',
    )!;
    const to = tools.element.querySelector<HTMLSelectElement>(
      '[aria-label="academic-tree-path-to"]',
    )!;
    from.value = "s";
    to.value = "t";
    tools.element
      .querySelector<HTMLButtonElement>(
        '[aria-label="academic-tree-show-path"]',
      )!
      .click();
    expect(tools.state.collapsed).toEqual(["u"]);
    expect(tools.state.showCoAdvisors).toBe(false);
    expect(
      tools
        .project(original)
        .edges.some((e) => e.source === "s" && e.target === "t"),
    ).toBe(true);
    tools.restore({ showCoAdvisors: false, collapsed: ["u"], path: [] });
    const query = tools.element.querySelector<HTMLInputElement>(
      'input[type="search"]',
    )!;
    query.value = "v";
    query.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    tools.element
      .querySelector<HTMLButtonElement>("[data-academic-locate]")!
      .click();
    expect(tools.state.collapsed).toEqual([]);
    expect(tools.state.showCoAdvisors).toBe(false);
    // Supplemental c is disconnected when the center's student edge is collapsed.
    original.edges = original.edges.filter(
      (edge) => edge.source !== "cousin" && edge.target !== "cousin",
    );
    tools.restore({ showCoAdvisors: false, collapsed: ["r", "u"], path: [] });
    query.value = "c";
    query.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    const result = tools.element.querySelector<HTMLButtonElement>(
      '[data-academic-locate="c"]',
    )!;
    expect(result.getAttribute("aria-label")).toContain(": c");
    result.click();
    expect(tools.state.collapsed).toEqual(["u"]);
    expect(tools.state.showCoAdvisors).toBe(true);
    expect(tools.project(original).nodes.some((node) => node.id === "c")).toBe(
      true,
    );
    tools.dispose();
  });
  it("hides only supplemental co-advisors, preserving own mentors and expanded ancestor students", () => {
    const original = graph(),
      before = structuredClone(original);
    const projected = projectAcademicTree(original, {
      ...state(),
      showCoAdvisors: false,
    });
    expect(projected.nodes.map((n) => n.id)).toEqual([
      "a",
      "r",
      "s",
      "t",
      "cousin",
    ]);
    expect(projected.edges.every((edge) => edge.source !== "c")).toBe(true);
    expect([...academicPrimaryLineage(original)].sort()).toEqual(
      projected.nodes.map((node) => node.id).sort(),
    );
    expect(original).toEqual(before);
  });
  it("collapses exclusive descendants and retains shared descendants connected by another route", () => {
    const original = graph();
    let projected = projectAcademicTree(original, {
      ...state(),
      collapsed: ["s"],
    });
    expect(projected.nodes.map((n) => n.id)).toContain("t");
    expect(projected.edges.some((edge) => edge.source === "s")).toBe(false);
    original.edges = original.edges.filter((edge) => edge.source !== "cousin");
    projected = projectAcademicTree(original, { ...state(), collapsed: ["s"] });
    expect(projected.nodes.map((n) => n.id)).not.toContain("t");
    expect(projectAcademicTree(original, state())).toBe(original);
    // The center's ancestral chain cannot be hidden by a stale collapse state.
    expect(
      projectAcademicTree(original, { ...state(), collapsed: ["a"] }).nodes.map(
        (n) => n.id,
      ),
    ).toContain("a");
  });
  it("finds shortest paths with cycles, missing IDs and disconnected people", () => {
    const original = graph();
    original.edges.push({ source: "s", target: "r", degreeTypes: ["other"] });
    original.nodes.push({ id: "isolated", name: "Isolated", level: 0 });
    expect(academicRelationshipPath(original, "c", "r")).toEqual([
      "c",
      "s",
      "r",
    ]);
    expect(academicRelationshipPath(original, "r", "r")).toEqual(["r"]);
    expect(academicRelationshipPath(original, "r", "missing")).toEqual([]);
    expect(academicRelationshipPath(original, "r", "isolated")).toEqual([]);
    expect([...academicReachable(original, "r", "up")].sort()).toEqual([
      "a",
      "c",
      "r",
      "s",
    ]);
  });
  it("exports both person and relationship CSV rows with quoting and formula protection", () => {
    const original = graph();
    original.nodes[0].name = "  =SUM(1,2)";
    original.nodes[1].name = 'Name "quoted"\nnext';
    const csv = academicTreeCSV(original);
    expect(csv).toContain('"\'  =SUM(1,2)"');
    expect(csv).toContain('"Name ""quoted""\nnext"');
    expect(csv).toContain('"relationship","","","","a","r","phd"');
  });
});

describe("academic tree exports", () => {
  let canvas: AcademicTreeCanvas;
  let saved: ReturnType<typeof vi.fn>;
  let result: number;
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      width: 800,
      height: 500,
    } as DOMRect);
    canvas = new AcademicTreeCanvas(
      document,
      "Tree",
      () => {},
      () => {},
      (n) => n.name,
      () => {},
      () => {},
    );
    document.body.append(canvas.element);
    canvas.render(graph(), "r");
    result = 0;
    saved = vi.fn();
    class Picker {
      modeSave = 1;
      returnOK = 0;
      returnReplace = 2;
      filterAll = 0;
      file = "/test/tree";
      defaultString = "";
      init() {}
      appendFilter() {}
      appendFilters() {}
      async show() {
        return result;
      }
    }
    vi.stubGlobal("Zotero", {
      getMainWindow: () => ({ FilePicker: Picker }),
      File: { putContentsAsync: saved },
    });
  });
  afterEach(() => {
    canvas.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  it("credits only exported Family Tree links and omits matching identifiers", async () => {
    const mixed = graph();
    Object.assign(mixed.nodes[1], {
      bai: "Root.1",
      orcid: "matching-only",
      advisorsFiltered: true,
      studentsFiltered: true,
    });
    mixed.nodes.push({ id: "aft:456", name: "Student", level: 1 });
    mixed.edges.push({
      source: "r",
      target: "aft:456",
      degreeTypes: ["aft-graduate"],
      familyTree: { mentor: "123", student: "456" },
    });
    const hidden = { ...state(), collapsed: ["r"] };
    const projected = projectAcademicTree(mixed, hidden);
    await exportAcademicTree(
      document,
      projected,
      canvas,
      hidden,
      {},
      "json",
      false,
    );
    const plain = JSON.parse(saved.mock.calls[0][1]);
    expect(plain.source).toBe("https://inspirehep.net");
    expect(plain).not.toHaveProperty("familyTreeSource");
    expect(plain.graph.nodes.find((n: { id: string }) => n.id === "r")).toEqual(
      {
        id: "r",
        name: "r",
        level: 0,
      },
    );
    expect(academicTreeCSV(projected).split("\r\n")[0].split(",")).toHaveLength(
      9,
    );
    await exportAcademicTree(document, mixed, canvas, hidden, {}, "json", true);
    const json = JSON.parse(saved.mock.calls[1][1]);
    expect(json.familyTreeSource).toBe(AFT_CREDIT);
    expect(json.graph.edges.at(-1).familyTree).toEqual({
      mentor: "123",
      student: "456",
    });
    expect(saved.mock.calls[1][1]).not.toMatch(
      /Root\.1|matching-only|advisorsFiltered|studentsFiltered/,
    );
    expect(mixed.nodes[1].bai).toBe("Root.1");
    const csv = academicTreeCSV(mixed);
    expect(csv).toContain('"source_credit","aft_mentor_pid","aft_student_pid"');
    expect(csv).toContain(
      '"person","aft:456","Student","","","","","","{}","' + AFT_CREDIT + '"',
    );
    expect(csv).toContain(
      '"r","aft:456","aft-graduate","","","' + AFT_CREDIT + '","123","456"',
    );
    expect(csv).toContain('"a","r","phd","","","https://inspirehep.net","",""');
  });
  it("dashes supplementary links and reserves space for the full credit on narrow exports", () => {
    const mixed = graph();
    mixed.nodes = mixed.nodes.slice(0, 2);
    mixed.edges = [{ source: "a", target: "r", degreeTypes: ["aft-graduate"] }];
    canvas.render(mixed);
    const plain = canvas.exportSVG(true);
    expect(plain.svg).not.toContain("Academic Family Tree");
    const linked = {
      ...mixed,
      edges: [
        { ...mixed.edges[0], familyTree: { mentor: "123", student: "456" } },
      ],
    };
    canvas.render(linked, "r");
    for (const selector of [
      'path[data-source="a"]',
      '[data-edge-highlight="a|r"] path:last-child',
    ]) {
      expect(
        canvas.element
          .querySelector(selector)
          ?.getAttribute("stroke-dasharray"),
      ).toBe("5 3");
    }
    expect(
      canvas.element
        .querySelector('[data-edge-hit="a|r"]')
        ?.hasAttribute("stroke-dasharray"),
    ).toBe(false);
    const picture = canvas.exportSVG(true);
    const parsed = new DOMParser().parseFromString(
      picture.svg,
      "image/svg+xml",
    );
    expect(
      parsed
        .querySelector('path[data-source="a"]')
        ?.getAttribute("stroke-dasharray"),
    ).toBe("5 3");
    expect(parsed.querySelector("svg > text")?.textContent).toBe(AFT_CREDIT);
    const lines = parsed.querySelectorAll("svg > text > tspan");
    expect(lines.length).toBeGreaterThan(1);
    for (const span of lines) {
      expect(Number(span.getAttribute("textLength"))).toBeLessThan(
        picture.width,
      );
      expect(Number(span.getAttribute("y"))).toBeGreaterThan(plain.height);
      expect(Number(span.getAttribute("y"))).toBeLessThan(picture.height);
    }
    expect(parsed.documentElement.getAttribute("viewBox")).toBe(
      `0 0 ${picture.width} ${picture.height}`,
    );
    expect(canvas.element.querySelector("svg > text")).toBeNull();
  });
  it("creates valid portable SVG with the current viewport or full bounds, without changing pan/zoom", () => {
    const original = graph();
    original.nodes[0].name = "A & B <C>\u00a0D";
    canvas.render(original);
    canvas.zoom(1.3);
    const viewport = canvas.captureViewport();
    for (const full of [false, true]) {
      const picture = canvas.exportSVG(full);
      const parsed = new DOMParser().parseFromString(
        picture.svg,
        "image/svg+xml",
      );
      expect(parsed.querySelector("parsererror")).toBeNull();
      expect(picture.svg).not.toMatch(/var\(|color-mix\(/);
      expect(
        parsed.querySelector('[data-author-id="c"] rect')?.getAttribute("fill"),
      ).toBe("#f8f9f9");
      expect(
        parsed
          .querySelector('[data-author-id="c"] rect')
          ?.getAttribute("stroke"),
      ).toBe("#dde4ec");
      expect(
        parsed
          .querySelector('[data-author-id="cousin"] rect')
          ?.getAttribute("fill"),
      ).toBe("#ffffff");
      expect(
        parsed.querySelector('[data-author-id="r"] rect')?.getAttribute("fill"),
      ).toBe("#ebf2fc");
      expect(parsed.querySelector("[data-edge-hit]")).toBeNull();
      expect(parsed.querySelectorAll("path[data-source]").length).toBe(
        original.edges.length,
      );
      expect(
        parsed.querySelector('g[data-author-id="a"] title')?.textContent,
      ).toBe("A & B <C>\u00a0D");
      expect(parsed.querySelector("svg > g")?.hasAttribute("transform")).toBe(
        !full,
      );
    }
    expect(canvas.captureViewport()).toEqual(viewport);
    canvas.render(original, "c");
    const selected = new DOMParser().parseFromString(
      canvas.exportSVG(true).svg,
      "image/svg+xml",
    );
    expect(
      selected.querySelector('[data-author-id="c"] rect')?.getAttribute("fill"),
    ).toBe("#ebf2fc");
    expect(
      selected
        .querySelector('[data-author-id="c"] rect')
        ?.getAttribute("stroke"),
    ).toBe("#0060df");
  });
  it("exports JSON with graph identity and settings, CSV relations, and complete image bounds for each scope", async () => {
    const original = graph();
    const hidden = { ...state(), showCoAdvisors: false };
    const projected = projectAcademicTree(original, hidden);
    canvas.render(projected);
    await exportAcademicTree(
      document,
      projected,
      canvas,
      hidden,
      { up: 2, down: 8 },
      "json",
      false,
    );
    const json = JSON.parse(saved.mock.calls[0][1]);
    expect(json.scope).toBe("visible-tree");
    expect(json.graph.nodes.some((n: { id: string }) => n.id === "c")).toBe(
      false,
    );
    expect(json.settings).toEqual({ up: 2, down: 8 });
    expect(json.view.showCoAdvisors).toBe(false);
    await exportAcademicTree(
      document,
      projected,
      canvas,
      hidden,
      {},
      "svg",
      false,
    );
    const visibleSVG = new DOMParser().parseFromString(
      saved.mock.calls[1][1],
      "image/svg+xml",
    );
    expect(visibleSVG.querySelector('[data-author-id="c"]')).toBeNull();
    expect(visibleSVG.querySelector("svg > g")?.hasAttribute("transform")).toBe(
      false,
    );
    await exportAcademicTree(
      document,
      original,
      canvas,
      hidden,
      {},
      "svg",
      true,
    );
    expect(saved.mock.calls[2][1]).toContain('data-author-id="c"');
    expect(canvas.element.querySelector('[data-author-id="c"]')).toBeNull();
    await exportAcademicTree(
      document,
      original,
      canvas,
      hidden,
      {},
      "csv",
      true,
    );
    expect(saved.mock.calls[3][1]).toContain('"relationship"');
  });
  it("does not write on native picker cancellation and propagates write failures", async () => {
    result = 1;
    expect(
      await exportAcademicTree(
        document,
        graph(),
        canvas,
        state(),
        {},
        "json",
        true,
      ),
    ).toBe(false);
    expect(saved).not.toHaveBeenCalled();
    result = 0;
    saved.mockRejectedValueOnce(new Error("disk full"));
    await expect(
      exportAcademicTree(document, graph(), canvas, state(), {}, "json", true),
    ).rejects.toThrow("disk full");
  });
  it("writes bounded PNG bytes and releases the image URL on success and decode failure", async () => {
    const createURL = vi.fn(() => "blob:test"),
      revokeURL = vi.fn(),
      write = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL: createURL,
      revokeObjectURL: revokeURL,
    });
    vi.stubGlobal("IOUtils", { write });
    const create = document.createElementNS.bind(document);
    let fail = false;
    vi.spyOn(document, "createElementNS").mockImplementation(((
      ns: string,
      tag: string,
    ) => {
      const el = create(ns, tag);
      if (tag === "img")
        queueMicrotask(() =>
          el.dispatchEvent(new Event(fail ? "error" : "load")),
        );
      return el;
    }) as typeof document.createElementNS);
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
      drawImage: vi.fn(),
      measureText: (text: string) => ({ width: text.length * 13 }),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
      function (callback) {
        expect(this.width).toBeLessThanOrEqual(8192);
        expect(this.height).toBeLessThanOrEqual(8192);
        expect(this.width * this.height).toBeLessThanOrEqual(16_000_000);
        callback({
          arrayBuffer: async () => new Uint8Array([137, 80, 78, 71]).buffer,
        } as Blob);
      },
    );
    vi.spyOn(AcademicTreeCanvas.prototype, "exportSVG").mockReturnValue({
      width: 100_000,
      height: 100_000,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="100000" height="100000" viewBox="0 0 100000 100000"/>',
    });
    await exportAcademicTree(
      document,
      graph(),
      canvas,
      state(),
      {},
      "png",
      false,
    );
    expect(write).toHaveBeenCalledWith(
      "/test/tree",
      new Uint8Array([137, 80, 78, 71]),
    );
    expect(revokeURL).toHaveBeenCalledTimes(1);
    fail = true;
    await expect(
      exportAcademicTree(document, graph(), canvas, state(), {}, "png", false),
    ).rejects.toThrow("SVG decode failed");
    expect(write).toHaveBeenCalledTimes(1);
    expect(revokeURL).toHaveBeenCalledTimes(2);
  });
});
