import { config } from "../../../package.json";
import { buildVariantSet, normalizeSearchText } from "./textUtils";
import {
  ACADEMIC_TREE_MAX_ANCESTOR_DEPTH,
  ACADEMIC_TREE_MAX_DESCENDANT_DEPTH,
  type AcademicTreeGraph,
  type AcademicTreeNode,
} from "./academicTreeTypes";

export const AFT_CREDIT =
  "Academic Family Tree subset · S. V. David · doi:10.5281/zenodo.19739198 · creativecommons.org/licenses/by/4.0/";

export function hasFamilyTreeLinks(graph: AcademicTreeGraph): boolean {
  return graph.edges.some((edge) => !!edge.familyTree);
}

/** Keep linked author IDs for traversal, then restore the AFT links locally. */
export function inspireTreeOnly(graph: AcademicTreeGraph) {
  if (!hasFamilyTreeLinks(graph)) return graph;
  return {
    ...graph,
    nodes: graph.nodes.filter((node) => !node.id.startsWith("aft:")),
    edges: graph.edges.filter((edge) => !edge.familyTree),
  };
}

export function familyTreePid(graph: AcademicTreeGraph, id: string) {
  if (id.startsWith("aft:")) return id.slice(4);
  const edge = graph.edges.find(
    (e) => e.familyTree && (e.source === id || e.target === id),
  );
  return edge?.target === id
    ? edge.familyTree?.student
    : edge?.familyTree?.mentor;
}

interface Person {
  pid: string;
  recid?: string;
  family: string;
  given: string;
  bai: string;
  orcid: string;
  advisors: string[];
  students: string[];
}

export function parseFamilyTree(text: string) {
  const lines = text.trimEnd().split(/\r?\n/);
  const header = "pid\tfamily\tgiven\tbai\torcid\tadvisors";
  const enriched = lines[1] === header + "\trecid";
  if (!enriched && lines[1] !== header)
    throw new Error("Invalid Academic Family Tree header");
  const people = new Map<string, Person>();
  const byBai = new Map<string, Person>();
  const byOrcid = new Map<string, Person>();
  const byRecid = new Map<string, Person>();
  for (let i = 2; i < lines.length; i++) {
    const fields = lines[i].split("\t");
    const [pid, family, given, bai, orcid, parents, rawId] = fields;
    const recid = rawId === "-" ? undefined : rawId;
    if (
      fields.length !== (enriched ? 7 : 6) ||
      (recid !== undefined &&
        (!/^[1-9]\d*$/.test(recid) || byRecid.has(recid))) ||
      !/^\d+$/.test(pid) ||
      !given ||
      !family ||
      !parents ||
      people.has(pid) ||
      byBai.has(bai) ||
      byOrcid.has(orcid)
    )
      throw new Error("Invalid or ambiguous Academic Family Tree record");
    const person: Person = {
      pid,
      recid,
      family,
      given: given.replace(/<\/?i>/gu, "").replace(/<\/?q>/gu, '"'),
      bai,
      orcid,
      advisors: parents === "-" ? [] : parents.split(","),
      students: [],
    };
    people.set(pid, person);
    if (recid) byRecid.set(recid, person);
    if (bai) byBai.set(bai, person);
    if (orcid) byOrcid.set(orcid, person);
  }
  for (const person of people.values()) {
    for (const pid of person.advisors) {
      const advisor = people.get(pid);
      if (!advisor || advisor === person)
        throw new Error("Invalid Academic Family Tree link");
      advisor.students.push(person.pid);
    }
  }
  return { people, byBai, byOrcid, byRecid };
}

export type FamilyTreeIndex = ReturnType<typeof parseFamilyTree>;
let snapshot: Promise<FamilyTreeIndex> | undefined;

/** Read precomputed IDs locally. Only branch expansion uses the Authors API. */
export function loadFamilyTree() {
  return (snapshot ??= Zotero.File.getContentsFromURLAsync(
    `chrome://${config.addonRef}/content/academic-family-tree.tsv`,
    { successCodes: [0, 200] },
  )
    .then(parseFamilyTree)
    .catch((error) => {
      snapshot = undefined;
      throw error;
    }));
}

const letters = (name: string) =>
  normalizeSearchText(name.normalize("NFKC")).replace(/[^\p{L}]/gu, "");

const familyKeys = (name: string) =>
  buildVariantSet(name.normalize("NFKC").replace(/\s*\([^()]+\)\s*$/u, ""))
    .map(letters)
    .filter(Boolean);

// Apply the same veto to changed profiles and ORCIDs that acquired an
// INSPIRE record after the snapshot. Initials can stand for full names.
function compatibleGivenNames(left: string, right: string) {
  const words = (value: string) =>
    value
      .replace(/<[^>]+>|\([^()]+\)/gu, " ")
      .split(/[\s.-]+/u)
      .filter((word) => letters(word));
  const overlap = (a: string, b: string) =>
    familyKeys(a).some((key) => familyKeys(b).includes(key));
  const a = words(left);
  const b = words(right);
  if (!a.length || !b.length) return false;
  if (overlap(a.join(""), b.join(""))) return true;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = letters(a[i]);
    const y = letters(b[i]);
    if (Math.min(x.length, y.length) === 1) {
      if (x[0] !== y[0]) return false;
    } else if (!overlap(a[i], b[i])) return false;
  }
  return true;
}

/** Names can veto an identifier match but can never establish one. */
function match(node: AcademicTreeNode, index: FamilyTreeIndex) {
  if (!node.recid) return;
  const baiMatch = index.byBai.get(node.bai || "");
  const orcidMatch = index.byOrcid.get(node.orcid || "");
  if (baiMatch && orcidMatch && baiMatch !== orcidMatch) return;
  const person = index.byRecid.get(node.recid) ?? baiMatch ?? orcidMatch;
  if (
    !person ||
    (person.recid && person.recid !== node.recid) ||
    (baiMatch && baiMatch !== person) ||
    (orcidMatch && orcidMatch !== person) ||
    (person.bai && node.bai && person.bai !== node.bai) ||
    (person.orcid && node.orcid && person.orcid !== node.orcid)
  )
    return;
  const [family, given] = (node.canonicalName || node.name).split(",");
  const variants = familyKeys(family);
  const surnames = familyKeys(person.family);
  if (given) {
    if (
      !surnames.some((key) => variants.includes(key)) ||
      !compatibleGivenNames(person.given, given)
    )
      return;
  } else if (
    !surnames.some((key) => variants.some((name) => name.includes(key)))
  )
    return;
  return person;
}

/** A name may veto a possible duplicate. It cannot supply a cross-database ID. */
function unresolvedNames(nodes: AcademicTreeNode[]) {
  const names = new Map<string, { node: AcademicTreeNode; first: string }[]>();
  const firstName = (given: string) =>
    letters(given.trim().split(/[.\s-]/u)[0]);
  for (const node of nodes) {
    const add = (surname: string, given: string) => {
      for (const family of familyKeys(surname)) {
        if (!names.has(family)) names.set(family, []);
        names.get(family)!.push({ node, first: firstName(given) });
      }
    };
    for (const name of new Set([node.name, node.canonicalName])) {
      if (!name) continue;
      const [family, given] = name.split(",");
      if (given) add(family, given);
      else {
        // Unlinked records may use either name order or a compound surname.
        const words = name.trim().split(/\s+/);
        if (words.length === 1) add(name, "");
        for (let i = 1; i < words.length; i++) {
          const left = words.slice(0, i).join(" ");
          const right = words.slice(i).join(" ");
          add(left, right);
          add(right, left);
        }
      }
    }
  }
  return (person: Person, relevant: (id: string) => boolean) => {
    const given = firstName(person.given);
    return familyKeys(person.family).some((key) =>
      names.get(key)?.some(({ node, first }) => {
        if (
          !relevant(node.id) ||
          (node.bai && person.bai && node.bai !== person.bai) ||
          (node.orcid && person.orcid && node.orcid !== person.orcid)
        )
          return false;
        return (
          !first ||
          first === given ||
          ((first.length === 1 || given.length === 1) && first[0] === given[0])
        );
      }),
    );
  };
}

/** Discovery depth is not a generation. Only a directed path back to the
 * mentor makes a link between two existing people cyclic. */
function wouldCycle(
  children: Map<string, Set<string>>,
  mentor: string,
  student: string,
) {
  const pending = [student];
  const seen = new Set<string>();
  while (pending.length) {
    const id = pending.pop()!;
    if (id === mentor) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const child of children.get(id) ?? []) pending.push(child);
  }
  return false;
}

/** Union the requested, successfully expanded directions. Preserve the exact
 * INSPIRE edge (including every degree) when both sources list the same pair. */
export function supplementFamilyTree(
  input: AcademicTreeGraph,
  index: FamilyTreeIndex,
  upDepth: number,
  limit: number,
  onLinked?: (node: AcademicTreeNode, up: boolean, remaining: number) => void,
): AcademicTreeGraph {
  const graph = inspireTreeOnly(input);
  const nodes = [...graph.nodes];
  const edges = [...graph.edges];
  const linked = new Map<string, AcademicTreeNode | null>();
  const byId = new Map<string, Person>();
  const blocked = {
    up: new Set(graph.profileFailures),
    down: new Set(graph.profileFailures),
  };
  for (const task of graph.failures) blocked[task.direction].add(task.id);
  const unresolved: AcademicTreeNode[] = [];
  for (const node of graph.nodes) {
    if (node.advisorsFiltered) blocked.up.add(node.id);
    if (node.studentsFiltered) blocked.down.add(node.id);
    const person = match(node, index);
    if (!person) {
      unresolved.push(node);
      // A contradictory ID must not reappear as a separate AFT card.
      for (const conflict of [
        index.byRecid.get(node.recid || ""),
        index.byBai.get(node.bai || ""),
        index.byOrcid.get(node.orcid || ""),
      ])
        if (conflict) linked.set(conflict.pid, null);
      continue;
    }
    linked.set(person.pid, linked.has(person.pid) ? null : node);
    byId.set(node.id, person);
  }
  let limited = graph.limited;
  const pending: Array<{ person: Person; up: boolean; remaining: number }> = [];
  for (const direction of ["up", "down"] as const) {
    const up = direction === "up";
    for (const id of graph.expanded[direction]) {
      const person = byId.get(id);
      const node = person && linked.get(person.pid);
      if (!person || !node || blocked[direction].has(id)) continue;
      // A manual expansion beyond the global depth opens one generation.
      const remaining =
        up && node.level <= 0 ? Math.max(1, upDepth + node.level) : 1;
      pending.push({ person, up, remaining });
    }
  }
  if (!pending.length) return graph;
  const possibleDuplicate = unresolvedNames(unresolved);
  const children = new Map<string, Set<string>>();
  const record = (mentor: string, student: string) => {
    if (!children.has(mentor)) children.set(mentor, new Set());
    children.get(mentor)!.add(student);
  };
  for (const edge of edges) record(edge.source, edge.target);

  const visited = new Map<string, number>();
  for (let i = 0; i < pending.length; i++) {
    const { person, up, remaining } = pending[i];
    const node = linked.get(person.pid)!;
    const key = (up ? "up:" : "down:") + person.pid;
    if (remaining <= (visited.get(key) ?? 0)) continue;
    visited.set(key, remaining);
    const level = node.level + (up ? -1 : 1);
    if (
      level < -ACADEMIC_TREE_MAX_ANCESTOR_DEPTH ||
      level > ACADEMIC_TREE_MAX_DESCENDANT_DEPTH
    )
      continue;
    for (const pid of up ? person.advisors : person.students) {
      const other = index.people.get(pid)!;
      let neighbor = linked.get(pid);
      if (neighbor === null) continue;
      const id = neighbor?.id ?? other.recid ?? "aft:" + pid;
      const source = up ? id : node.id;
      const target = up ? node.id : id;
      if (
        blocked.down.has(source) ||
        blocked.up.has(target) ||
        children.get(source)?.has(target) ||
        // An unlinked card can represent either endpoint, even when the
        // same person also has a linked card on a different branch.
        possibleDuplicate(
          up ? other : person,
          (candidate) =>
            (up && !neighbor) || !!children.get(candidate)?.has(target),
        ) ||
        possibleDuplicate(
          up ? person : other,
          (candidate) =>
            (!up && !neighbor) || !!children.get(source)?.has(candidate),
        ) ||
        (neighbor && wouldCycle(children, source, target))
      )
        continue;
      if (!neighbor) {
        if (nodes.length >= limit) {
          limited = true;
          continue; // A later pair may already have both endpoints.
        }
        neighbor = {
          id,
          ...(other.recid
            ? {
                recid: other.recid,
                bai: other.bai || undefined,
                orcid: other.orcid || undefined,
              }
            : {}),
          name: other.given + " " + other.family,
          canonicalName: other.family + ", " + other.given,
          level,
        };
        nodes.push(neighbor);
        linked.set(pid, neighbor);
      }
      record(source, target);
      edges.push({
        source,
        target,
        degreeTypes: ["aft-graduate"],
        familyTree: {
          mentor: up ? pid : person.pid,
          student: up ? person.pid : pid,
        },
      });
      if (neighbor.recid && onLinked) onLinked(neighbor, up, remaining - 1);
      else if (
        up &&
        remaining > 1 &&
        !blocked.up.has(id) &&
        (!neighbor.recid || !graph.expanded.up.includes(id))
      )
        pending.push({ person: other, up, remaining: remaining - 1 });
    }
  }
  return edges.length === graph.edges.length && limited === graph.limited
    ? graph
    : { ...graph, nodes, edges, limited };
}
