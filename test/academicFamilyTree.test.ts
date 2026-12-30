import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  familyTreePid,
  inspireTreeOnly,
  parseFamilyTree,
  supplementFamilyTree,
} from "../src/modules/inspire/academicFamilyTree";
import type { AcademicTreeGraph } from "../src/modules/inspire/academicTreeTypes";
import { academicDegreeLabel } from "../src/modules/inspire/academicTreeQualifications";
import { buildAcademicTree } from "../src/modules/inspire/academicTreeService";
import { parseAuthorProfile } from "../src/modules/inspire/authorProfileParser";
import {
  connectedAcademicTree,
  extendFamilyTree,
} from "../src/modules/inspire/academicTreeFamilyExpansion";

const header = "# data\npid\tfamily\tgiven\tbai\torcid\tadvisors\n";
const sample =
  header +
  "1\tRoot\tRon\tR.Root.1\t0000-0003-4135-3104\t2,3\n" +
  "2\tMentor\tMary\tM.Mentor.1\t\t4\n" +
  "3\tAdvisor\tAnn\t\t\t4\n" +
  "4\tElder\tEd\t\t\t1\n" +
  "5\tStudent\tSara\t\t\t1\n";
const index = parseFamilyTree(sample);
function graph(): AcademicTreeGraph {
  return {
    rootId: "10",
    nodes: [
      { id: "10", recid: "10", name: "Root, Ron", level: 0, bai: "R.Root.1" },
    ],
    edges: [],
    failures: [],
    expanded: { up: ["10"], down: [] },
    empty: { up: ["10"], down: [] },
    limited: false,
  };
}
describe("Academic Family Tree supplement", () => {
  it("resolves an actual gap in the shipped subset by exact BAI and keeps training distinct from a degree", () => {
    const file = readFileSync("addon/content/academic-family-tree.tsv", "utf8");
    const source = parseFamilyTree(file);
    const base = graph();
    base.rootId = "1023645";
    base.empty.up = base.expanded.up = [base.rootId];
    base.nodes[0] = {
      id: base.rootId,
      recid: base.rootId,
      level: 0,
      name: "Wu, Chien-Shiung",
      bai: "Chien.Shiung.Wu.1",
    };
    const result = supplementFamilyTree(base, source, 2, 200);
    expect(result.edges.map((e) => [e.source, e.target])).toEqual([
      ["1023895", "1023645"],
      ["1021482", "1023645"],
      ["1020970", "1023895"],
      ["1048798", "1021482"],
    ]);
    expect(result.nodes.find((n) => n.id === "1020970")?.name).toContain(
      "Fermi",
    );
    expect(
      result.edges.every((e) => e.degreeTypes.join() === "aft-graduate"),
    ).toBe(true);
    expect(academicDegreeLabel("aft-graduate", (key) => key)).toBe(
      "academic-tree-aft-graduate",
    );
    expect(familyTreePid(result, "1023645")).toBe("38090");
    expect(familyTreePid(result, "1021482")).toBe("38088");
    expect(familyTreePid(result, "1023895")).toBe("211");
    expect(source.people.get("211")).toMatchObject({
      recid: "1023895",
      bai: "E.G.Segre.1",
    });
    expect(supplementFamilyTree(result, source, 2, 200).edges).toEqual(
      result.edges,
    );
    expect(connectedAcademicTree(inspireTreeOnly(result))).toEqual(base);
    expect(base.edges).toEqual([]);
  });
  it("uses the bundled IDs from successive matches in both directions without searching", () => {
    const index = parseFamilyTree(
      readFileSync("addon/content/academic-family-tree.tsv", "utf8"),
    );
    const local = (id: string, name: string, direction: "up" | "down") => {
      const base = graph();
      base.rootId = id;
      base.nodes = [{ id, recid: id, name, level: 0 }];
      base.expanded = { up: [], down: [] };
      base.expanded[direction] = [id];
      base.empty = base.expanded;
      return supplementFamilyTree(base, index, 6, 200);
    };
    const chain = local("986207", "Thomas, Anthony William", "up");
    const ids = [
      "986207",
      "1018907",
      "1021210",
      "1061029",
      "1061061",
      "1061062",
      "1023513",
    ];
    for (let i = 1; i < ids.length; i++) {
      expect(chain.edges).toContainEqual(
        expect.objectContaining({ source: ids[i], target: ids[i - 1] }),
      );
    }
    const students = local("1023895", "Segre, Emilio G.", "down");
    for (const target of ["982540", "987608"]) {
      expect(students.edges.filter((e) => e.target === target)).toHaveLength(1);
      expect(students.nodes.find((n) => n.id === target)?.recid).toBe(target);
    }
  });
  it("follows Segrè to Fermi by numeric ID while keeping his link with Wu attributed to AFT", async () => {
    const source = parseFamilyTree(
      readFileSync("addon/content/academic-family-tree.tsv", "utf8"),
    );
    const base = graph();
    const root = { recid: "1023645", name: "Wu, Chien-Shiung" };
    base.rootId = root.recid;
    base.expanded.up = base.empty.up = [root.recid];
    base.nodes = [{ ...root, id: root.recid, level: 0 }];
    const seen: string[] = [];
    const result = await extendFamilyTree(base, source, {
      root,
      upDepth: 2,
      downDepth: 0,
      maxNodes: 200,
      signal: new AbortController().signal,
      source: {
        profile: async (recid) => {
          seen.push(recid);
          if (recid === "1023895")
            return {
              recid,
              name: "Segre, Emilio G.",
              bai: "E.G.Segre.1",
              advisors: [
                {
                  recid: "1020970",
                  name: "Fermi, Enrico",
                  degreeType: "other",
                },
              ],
            };
          if (recid === "1020970") return { recid, name: "Fermi, Enrico" };
          return { recid, name: "Lawrence, Ernest Orlando" };
        },
        students: async () => {
          throw Error("unexpected student query");
        },
      },
    });
    expect(seen.filter((id) => id === "1023895")).toHaveLength(1);
    expect(result.failures).toEqual([]);
    expect(result.edges.filter((edge) => edge.target === "1023895")).toEqual([
      { source: "1020970", target: "1023895", degreeTypes: ["other"] },
    ]);
    expect(
      result.edges.find((edge) => edge.source === "1023895"),
    ).toMatchObject({
      target: root.recid,
      familyTree: { mentor: "211", student: "38090" },
    });
  });
  it("checks both INSPIRE identifiers for every packaged link and leaves conflicting names unlinked", () => {
    const source = parseFamilyTree(
      readFileSync("addon/content/academic-family-tree.tsv", "utf8"),
    );
    const responses = new Map<string, string[]>();
    const evidence = readFileSync(
      "scripts/data/academic-tree-inspire.tsv",
      "utf8",
    );
    for (const line of evidence.trimEnd().split("\n").slice(1)) {
      const [key, id, bai] = line.split("\t");
      if (!responses.has(key)) responses.set(key, []);
      responses.get(key)!.push(id + ":" + bai);
    }
    expect(source.byRecid.size).toBeGreaterThan(0);
    expect(source.byRecid.size).toBe(source.byBai.size);
    expect(source.people.get("51815")?.given).toBe("Louis Marcel");
    for (const [id, person] of source.byRecid) {
      for (const key of [id, person.bai]) {
        expect(responses.get(key)).toEqual([id + ":" + person.bai]);
      }
    }
    // Source links point at other authors with the same surname and initial.
    for (const pid of ["770762", "835174", "724016", "625359", "86770"]) {
      expect(source.people.get(pid)).toMatchObject({ bai: "", orcid: "" });
    }
    // The LBNL author's advisor is Michael Luke. The Wikidata BAI refers
    // to a different Christian Bauer in Heidelberg.
    expect(source.people.get("398817")).toMatchObject({
      recid: "1017103",
      bai: "C.W.Bauer.1",
    });
    // A second same-name record with an advisor cannot displace an ORCID.
    expect(source.people.get("273145")?.recid).toBe("2164760");
    expect(source.people.get("799609")?.recid).toBe("2133157");
  });
  it("rejects invalid or duplicate verified INSPIRE IDs and refuses contradictory live records", () => {
    const data =
      header.trimEnd() +
      "\trecid\n" +
      "1\tRoot\tRon\tR.Root.1\t\t2\t10\n2\tMentor\tMary\tM.Mentor.1\t\t-\t20\n";
    for (const bad of ["10", "0", "", "aft:20", "-1"])
      expect(() =>
        parseFamilyTree(data.replace(/20\n$/, bad + "\n")),
      ).toThrow();
    const linked = parseFamilyTree(data);
    const base = graph();
    delete base.nodes[0].bai;
    expect(supplementFamilyTree(base, linked, 1, 10).nodes[1]).toMatchObject({
      id: "20",
      recid: "20",
      bai: "M.Mentor.1",
    });
    base.nodes[0].bai = "Other.1";
    expect(supplementFamilyTree(base, linked, 1, 10)).toBe(base);
    base.nodes[0].bai = "R.Root.1";
    base.nodes[0].id = base.nodes[0].recid = "25";
    base.expanded.up = ["25"];
    expect(supplementFamilyTree(base, linked, 1, 10)).toBe(base);
  });
  it("uses the local ID at the depth boundary and follows it through an AFT-only intermediate without ID searches", async () => {
    const data =
      header.trimEnd() +
      "\trecid\n" +
      "1\tRoot\tRon\tR.Root.1\t\t2\t10\n2\tMentor\tMary\t\t\t3\t-\n3\tSenior\tAnn\tA.Senior.1\t\t-\t30\n";
    const index = parseFamilyTree(data);
    const calls: string[] = [];
    const options = {
      root: { recid: "10", name: "Root, Ron", bai: "R.Root.1" },
      source: {
        profile: async (id: string) => {
          calls.push(id);
          if (id === "30")
            return {
              recid: id,
              name: "Senior, Ann",
              advisors: [{ recid: "40", name: "Older, Otto" }],
            };
          return { recid: id, name: "Older, Otto" };
        },
        students: async () => {
          throw Error("unexpected downstream traversal");
        },
      },
      signal: new AbortController().signal,
      maxNodes: 10,
      downDepth: 0,
    };
    const boundary = await extendFamilyTree(graph(), index, {
      ...options,
      upDepth: 2,
    });
    expect(boundary.nodes.map((n) => n.id)).toEqual(["10", "aft:2", "30"]);
    expect(calls).toEqual([]);
    const deeper = await extendFamilyTree(graph(), index, {
      ...options,
      upDepth: 3,
    });
    expect(calls).toEqual(["30", "40"]);
    expect(
      deeper.edges.map((e) => [e.source, e.target, !!e.familyTree]),
    ).toEqual([
      ["40", "30", false],
      ["aft:2", "10", true],
      ["30", "aft:2", true],
    ]);
    expect(deeper.nodes).toHaveLength(4);
  });
  it("honors depth and node limits and stops cycles without creating recids", () => {
    expect(supplementFamilyTree(graph(), index, 1, 10).nodes).toHaveLength(3);
    const deep = supplementFamilyTree(graph(), index, 10, 10);
    expect(deep.nodes).toHaveLength(4);
    expect(deep.edges).toHaveLength(4);
    expect(deep.nodes.filter((n) => n.recid)).toHaveLength(1);
    expect(supplementFamilyTree(graph(), index, 2, 2)).toMatchObject({
      limited: true,
      nodes: [{ id: "10" }, { id: "aft:2" }],
    });
  });
  it("uses ORCID alone, and includes only direct students for a completed empty descending lookup", () => {
    const base = graph();
    delete base.nodes[0].bai;
    base.nodes[0].orcid = "0000-0003-4135-3104";
    base.empty = base.expanded = { up: [], down: ["10"] };
    const result = supplementFamilyTree(base, index, 0, 10);
    expect(result.edges.map((e) => [e.source, e.target])).toEqual([
      ["10", "aft:4"],
      ["10", "aft:5"],
    ]);
  });
  it("never guesses identities or fills an unqueried or failed branch", () => {
    for (const change of [
      { bai: undefined },
      { orcid: "0000-0000-0000-0000" },
      { name: "Other, Ron" },
      { name: "Root, Robert" },
      { recid: undefined },
    ]) {
      const base = graph();
      Object.assign(base.nodes[0], change);
      expect(supplementFamilyTree(base, index, 2, 200)).toBe(base);
    }
    const base = graph();
    base.failures = [{ id: "10", direction: "up" }];
    expect(supplementFamilyTree(base, index, 2, 200)).toBe(base);
    base.failures = [];
    base.expanded.up = [];
    expect(supplementFamilyTree(base, index, 2, 200)).toBe(base);
  });
  it("adds missing advisors and students to nonempty lists without relabeling overlapping pairs", () => {
    const source = parseFamilyTree(
      sample.replace("Sara\t\t", "Sara\tS.Student.1\t") +
        "6\tJunior\tJo\t\t\t1,2\n",
    );
    const base = graph();
    base.empty = { up: [], down: [] };
    base.expanded.down = ["10"];
    base.nodes.push(
      {
        id: "20",
        recid: "20",
        name: "Mentor, Mary",
        bai: "M.Mentor.1",
        level: -1,
      },
      {
        id: "50",
        recid: "50",
        name: "Sara Student",
        bai: "S.Student.1",
        level: 1,
      },
    );
    base.edges.push(
      { source: "20", target: "10", degreeTypes: ["phd", "master"] },
      { source: "10", target: "50", degreeTypes: ["other"] },
    );
    const result = supplementFamilyTree(base, source, 1, 10);
    expect(result.edges.slice(0, 2)).toEqual(base.edges);
    expect(result.edges.slice(2).map((e) => [e.source, e.target])).toEqual([
      ["aft:3", "10"],
      ["10", "aft:4"],
      ["10", "aft:6"],
    ]);
    expect(result.edges.slice(2).every((e) => e.familyTree)).toBe(true);
    expect(result.nodes.map((n) => n.id)).toEqual([
      "10",
      "20",
      "50",
      "aft:3",
      "aft:4",
      "aft:6",
    ]);
    expect(supplementFamilyTree(result, source, 1, 10)).toEqual(result);
    expect(inspireTreeOnly(result)).toEqual(base);
    expect(base.nodes).toHaveLength(3);
  });
  it("reuses a student with another advisor and adds the same pair from two directions only once at the node limit", () => {
    const source = parseFamilyTree(sample.replace("2,3", "3,2"));
    const base = graph();
    base.empty = { up: [], down: [] };
    base.expanded.down = ["20"];
    base.nodes.push(
      {
        id: "20",
        recid: "20",
        name: "Mentor, Mary",
        bai: "M.Mentor.1",
        level: -1,
      },
      { id: "21", recid: "21", name: "Other, Olivia", level: -1 },
      { id: "22", recid: "22", name: "Existing, Eric", level: 0 },
    );
    base.edges.push(
      { source: "21", target: "10", degreeTypes: ["phd"] },
      { source: "20", target: "22", degreeTypes: ["master"] },
    );
    const result = supplementFamilyTree(base, source, 1, 4);
    expect(result.limited).toBe(true);
    expect(result.nodes).toEqual(base.nodes);
    expect(result.edges).toEqual([
      ...base.edges,
      {
        source: "20",
        target: "10",
        degreeTypes: ["aft-graduate"],
        familyTree: { mentor: "2", student: "1" },
      },
    ]);
    for (const expanded of [
      { up: ["10"], down: [] },
      { up: [], down: ["20"] },
    ]) {
      const onlyOneDirection = supplementFamilyTree(
        { ...base, expanded },
        source,
        1,
        4,
      );
      expect(onlyOneDirection.edges).toEqual(result.edges);
      expect(onlyOneDirection.nodes).toEqual(base.nodes);
    }
    const extra = { id: "unlinked:10:1", name: "Mentor, M.", level: -1 };
    base.nodes.push(extra);
    base.edges.push({
      source: extra.id,
      target: "10",
      degreeTypes: ["master"],
    });
    expect(supplementFamilyTree(base, source, 1, 5).edges).toEqual(base.edges);
  });
  it.each(["M. Mentor", "Méntor, Mary", "Mentor Mary"])(
    "skips a possible duplicate %s without merging by name or dropping an unrelated mentor",
    (name) => {
      const base = graph();
      base.empty.up = [];
      base.nodes.push({ id: "unlinked:10:0", name, level: -1 });
      base.edges.push({
        source: "unlinked:10:0",
        target: "10",
        degreeTypes: ["phd"],
      });
      const result = supplementFamilyTree(base, index, 1, 200);
      expect(result.nodes.map((n) => n.id)).toEqual([
        "10",
        "unlinked:10:0",
        "aft:3",
      ]);
      expect(result.edges[0]).toEqual(base.edges[0]);
      expect(familyTreePid(result, "unlinked:10:0")).toBeUndefined();
    },
  );
  it("does not suppress distinct people who share a surname and initial", () => {
    const base = graph();
    base.empty.up = [];
    base.nodes.push({ id: "20", recid: "20", name: "Marie Mentor", level: -1 });
    base.edges.push({ source: "20", target: "10", degreeTypes: ["phd"] });
    expect(
      supplementFamilyTree(base, index, 1, 10).nodes.map((n) => n.id),
    ).toEqual(["10", "20", "aft:2", "aft:3"]);
  });
  it("keeps a successful direction available after the other direction fails", () => {
    const base = graph();
    base.failures = [{ id: "10", direction: "down" }];
    base.expanded.down = ["10"];
    const result = supplementFamilyTree(base, index, 1, 10);
    expect(result.edges.map((e) => e.source)).toEqual(["aft:2", "aft:3"]);
    base.profileFailures = ["10"];
    expect(supplementFamilyTree(base, index, 1, 10)).toBe(base);
  });
  it("does not create a second card for a neighbor with conflicting IDs", () => {
    const base = graph();
    base.nodes.push({
      id: "20",
      recid: "20",
      name: "Other, Mary",
      bai: "M.Mentor.1",
      level: -1,
    });
    const result = supplementFamilyTree(base, index, 1, 10);
    expect(result.edges.map((e) => e.source)).toEqual(["aft:3"]);
  });
  it("skips conflicting identifiers even if the BAI record itself has no ORCID", () => {
    const base = graph();
    base.nodes[0].bai = "M.Mentor.1";
    base.nodes[0].name = "Mentor, Mary";
    base.nodes[0].orcid = "0000-0003-4135-3104";
    expect(supplementFamilyTree(base, index, 2, 200)).toBe(base);
  });
  it("refuses multiple INSPIRE records for a PID and ambiguous or dangling snapshot records", () => {
    const base = graph();
    base.nodes.push({ ...base.nodes[0], id: "11", recid: "11" });
    expect(supplementFamilyTree(base, index, 2, 200)).toBe(base);
    expect(() =>
      parseFamilyTree(sample.replace("M.Mentor.1", "R.Root.1")),
    ).toThrow();
    expect(() => parseFamilyTree(sample.replace("2,3", "2,30"))).toThrow();
  });
  it("does not supplement an explicitly hidden advisor", async () => {
    const root = parseAuthorProfile(
      {
        name: { value: "Root, Ron" },
        ids: [{ schema: "INSPIRE BAI", value: "R.Root.1" }],
        advisors: [{ name: "Hidden", hidden: true }],
      },
      10,
    )!;
    const base = await buildAcademicTree(root, {
      upDepth: 1,
      downDepth: 0,
      maxNodes: 100,
      signal: new AbortController().signal,
    });
    expect(supplementFamilyTree(base, index, 1, 100).edges).toEqual([]);
  });
  it("does not restore filtered advisors or reverse results even alongside public links", async () => {
    const root = parseAuthorProfile(
      {
        name: { value: "Root, Ron" },
        ids: [{ schema: "INSPIRE BAI", value: "R.Root.1" }],
        advisors: [{ name: "Hidden", hidden: true }, { name: "Public" }],
      },
      10,
    )!;
    const students = [
      {
        recid: "40",
        name: "Shown",
        advisors: [{ name: root.name, recid: "10" }],
      },
      { recid: "50", name: "Filtered", advisors: [] },
    ];
    const base = await buildAcademicTree(root, {
      upDepth: 1,
      downDepth: 1,
      maxNodes: 100,
      signal: new AbortController().signal,
      source: {
        profile: async () => root,
        students: async () => ({
          profiles: students,
          total: 2,
          hasMore: false,
        }),
      },
    });
    expect(base.edges).toHaveLength(2);
    expect(base.expanded).toEqual({ up: ["10"], down: ["10"] });
    expect(supplementFamilyTree(base, index, 1, 100)).toBe(base);
    expect(JSON.stringify(base)).not.toContain("Hidden");
  });
});
