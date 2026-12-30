import { academicEducationYears } from "./academicTreeSorting";
import type { InspireAuthorProfile } from "./types";
import {
  ACADEMIC_QUALIFICATIONS,
  normalizeAcademicDegree,
} from "./academicTreeQualifications";
import type {
  AcademicTreeGraph,
  AcademicTreeSource,
  AcademicDirection,
  AcademicDegreeFilter,
  AcademicStudentsBatch,
  AcademicTreeNode,
} from "./academicTreeTypes";
import {
  ACADEMIC_BATCH_SIZE,
  ACADEMIC_TREE_MAX_ANCESTOR_DEPTH,
  ACADEMIC_TREE_MAX_DESCENDANT_DEPTH,
  ACADEMIC_TREE_MAX_NODES,
} from "./academicTreeTypes";
import {
  academicTreeSource,
  checkAcademicAbort,
} from "./academicTreeDataService";

export interface AcademicTreeOptions {
  upDepth: number;
  downDepth: number;
  maxNodes: number;
  /** One budget across the initial traversal and any linked AFT branches. */
  requestCount?: { value: number };
  degreeFilter?: AcademicDegreeFilter;
  signal: AbortSignal;
  source?: AcademicTreeSource;
  existing?: AcademicTreeGraph;
  /** Revisit manually opened branches when rebuilding from fresh records. */
  expansions?: Array<{
    id: string;
    direction: AcademicDirection;
    remaining?: number;
  }>;
  hydrateProfiles?: boolean;
  onProgress?: (graph: AcademicTreeGraph) => void;
}

export function clampAcademicDepth(
  value: number,
  direction: AcademicDirection = "up",
): number {
  const maximum =
    direction === "up"
      ? ACADEMIC_TREE_MAX_ANCESTOR_DEPTH
      : ACADEMIC_TREE_MAX_DESCENDANT_DEPTH;
  return Number.isFinite(value)
    ? Math.max(0, Math.min(maximum, Math.floor(value)))
    : 2;
}

export function matchesAcademicDegree(
  degree: string | undefined,
  filter: AcademicDegreeFilter,
): boolean {
  if (filter === "all") return true;
  const type = normalizeAcademicDegree(degree);
  if (filter === "specified")
    return (
      type !== "other" &&
      type !== "unknown" &&
      Object.hasOwn(ACADEMIC_QUALIFICATIONS, type)
    );
  return type === filter;
}

/** Bounded breadth-first traversal. Identity is exclusively the INSPIRE author ID. */
export async function buildAcademicTree(
  root: InspireAuthorProfile,
  options: AcademicTreeOptions,
): Promise<AcademicTreeGraph> {
  const { signal, onProgress } = options;
  checkAcademicAbort(signal);
  if (!/^\d+$/.test(root.recid))
    throw new Error("Academic tree needs a resolved author ID");
  const source = options.source ?? academicTreeSource;
  const maxNodes = Math.max(
    options.existing?.nodes.length ?? 1,
    Math.min(
      ACADEMIC_TREE_MAX_NODES,
      Math.max(1, Math.floor(options.maxNodes) || 200),
    ),
  );
  const degreeFilter = options.degreeFilter ?? "all";
  const graph: AcademicTreeGraph = options.existing
    ? JSON.parse(JSON.stringify(options.existing))
    : {
        rootId: root.recid,
        nodes: [],
        edges: [],
        expanded: { up: [], down: [] },
        empty: { up: [], down: [] },
        failures: [],
        limited: false,
      };
  graph.limited = false;
  graph.profileFailures = [];
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const profiles = new Map<string, InspireAuthorProfile>([[root.recid, root]]);
  const edges = new Map(
    graph.edges.map((edge) => [`${edge.source}|${edge.target}`, edge]),
  );
  const publish = () => {
    graph.nodes = [...nodes.values()];
    graph.edges = [...edges.values()];
    onProgress?.(JSON.parse(JSON.stringify(graph)));
  };
  const addNode = (
    id: string,
    name: string,
    level: number,
    profile?: InspireAuthorProfile,
  ): AcademicTreeNode | undefined => {
    const existing = nodes.get(id);
    if (existing) {
      if (profile) {
        existing.name = profile.name;
        existing.canonicalName = profile.canonicalName;
        if (profile.bai) existing.bai = profile.bai;
        else delete existing.bai;
        if (profile.orcid) existing.orcid = profile.orcid;
        else delete existing.orcid;
        if (profile.advisorsFiltered) existing.advisorsFiltered = true;
        else delete existing.advisorsFiltered;
        if (profile.positions)
          existing.educationYears = academicEducationYears(profile);
        existing.institution = profile.currentPosition?.institution;
      }
      return existing;
    }
    if (
      level < -ACADEMIC_TREE_MAX_ANCESTOR_DEPTH ||
      level > ACADEMIC_TREE_MAX_DESCENDANT_DEPTH
    )
      return;
    if (nodes.size >= maxNodes) {
      graph.limited = true;
      return;
    }
    const node = {
      id,
      name,
      canonicalName:
        profile?.canonicalName || (name.includes(",") ? name : undefined),
      educationYears: profile?.positions
        ? academicEducationYears(profile)
        : undefined,
      recid: /^\d+$/.test(id) ? id : undefined,
      ...(profile?.bai ? { bai: profile.bai } : {}),
      ...(profile?.orcid ? { orcid: profile.orcid } : {}),
      ...(profile?.advisorsFiltered ? { advisorsFiltered: true } : {}),
      institution: profile?.currentPosition?.institution,
      level,
    };
    nodes.set(id, node);
    return node;
  };
  addNode(root.recid, root.name, 0, root);
  const connect = (mentor: string, student: string, degree?: string) => {
    if (mentor === student || !nodes.has(mentor) || !nodes.has(student)) return;
    const key = `${mentor}|${student}`;
    const edge = edges.get(key) ?? {
      source: mentor,
      target: student,
      degreeTypes: [],
    };
    if (!edge.degreeTypes.includes(degree || "unknown"))
      edge.degreeTypes.push(degree || "unknown");
    edges.set(key, edge);
  };
  type Task = { id: string; direction: AcademicDirection; remaining: number };
  let queue: Task[] = [];
  const visited = new Map<string, number>();
  const queued = new Map<string, Task>();
  const enqueue = (
    id: string,
    direction: AcademicDirection,
    remaining: number,
  ) => {
    const level = nodes.get(id)?.level;
    if (
      level === undefined ||
      (direction === "up" && level <= -ACADEMIC_TREE_MAX_ANCESTOR_DEPTH) ||
      (direction === "down" && level >= ACADEMIC_TREE_MAX_DESCENDANT_DEPTH)
    )
      return;
    const key = `${direction}:${id}`;
    if (remaining <= 0 || remaining <= (visited.get(key) ?? 0)) return;
    visited.set(key, remaining);
    const pending = queued.get(key);
    if (pending) pending.remaining = remaining;
    else {
      const task = { id, direction, remaining };
      queued.set(key, task);
      queue.push(task);
    }
  };
  enqueue(root.recid, "up", clampAcademicDepth(options.upDepth, "up"));
  enqueue(root.recid, "down", clampAcademicDepth(options.downDepth, "down"));
  const enqueueExpansions = () => {
    for (const task of options.expansions ?? [])
      if (nodes.has(task.id))
        enqueue(task.id, task.direction, task.remaining ?? 1);
  };
  enqueueExpansions();
  const requestLimit = 500;
  const requests = options.requestCount ?? { value: 0 };
  const budget = (cached = false, limitGraph = true) => {
    checkAcademicAbort(signal);
    if (cached) return true;
    if (++requests.value > requestLimit) {
      if (limitGraph) graph.limited = true;
      return false;
    }
    return true;
  };
  const mark = (direction: AcademicDirection, id: string, empty: boolean) => {
    if (!graph.expanded[direction].includes(id))
      graph.expanded[direction].push(id);
    graph.empty[direction] = graph.empty[direction].filter(
      (value) => value !== id,
    );
    if (empty) graph.empty[direction].push(id);
  };
  const expand = async (task: Task, batch: AcademicStudentsBatch) => {
    const { id, direction, remaining } = task;
    graph.failures = graph.failures.filter(
      (f) => f.id !== id || f.direction !== direction,
    );
    const node = nodes.get(id)!;
    try {
      if (direction === "up") {
        let profile = profiles.get(id);
        if (!profile) {
          if (!budget(source.hasProfile?.(id))) return;
          profile = await source.profile(id, signal);
          checkAcademicAbort(signal);
          profiles.set(id, profile);
          addNode(id, profile.name, node.level, profile);
        }
        const advisors = (profile.advisors ?? []).filter((a) =>
          matchesAcademicDegree(a.degreeType, degreeFilter),
        );
        for (const [index, advisor] of (profile.advisors ?? []).entries()) {
          if (!matchesAcademicDegree(advisor.degreeType, degreeFilter))
            continue;
          const mentorId = advisor.recid || `unlinked:${id}:${index}`;
          if (addNode(mentorId, advisor.name, node.level - 1)) {
            connect(mentorId, id, advisor.degreeType);
            if (advisor.recid) enqueue(mentorId, direction, remaining - 1);
          }
        }
        if (!graph.limited)
          mark(direction, id, !advisors.length && !profile.advisorsFiltered);
      } else {
        let found = false;
        let filtered = false;
        const first = batch.get(id);
        if (first === null) {
          graph.failures.push({ id, direction });
          return;
        }
        for (let page = 1; page <= 40; page++) {
          const prepared = page === 1 ? first : undefined;
          if (!prepared && !budget(source.hasStudentsPage?.(id, page))) return;
          const result = prepared ?? (await source.students(id, page, signal));
          checkAcademicAbort(signal);
          for (const student of result.profiles) {
            // Reverse search is only a candidate list: verify the actual public link.
            const relations = (student.advisors ?? []).filter(
              (a) =>
                a.recid === id &&
                matchesAcademicDegree(a.degreeType, degreeFilter),
            );
            if (!relations.length) {
              if (degreeFilter === "all") filtered = true;
              continue;
            }
            found = true;
            if (!addNode(student.recid, student.name, node.level + 1, student))
              continue;
            profiles.set(student.recid, student);
            for (const relation of relations)
              connect(id, student.recid, relation.degreeType);
            enqueue(student.recid, direction, remaining - 1);
            // Keep co-advisors visible, without traversing their unrelated branches.
            for (const [index, advisor] of (student.advisors ?? []).entries()) {
              if (!matchesAcademicDegree(advisor.degreeType, degreeFilter))
                continue;
              const mentorId =
                advisor.recid || `unlinked:${student.recid}:${index}`;
              if (addNode(mentorId, advisor.name, node.level))
                connect(mentorId, student.recid, advisor.degreeType);
            }
          }
          if (!result.hasMore) {
            if (!graph.limited) {
              if (filtered) node.studentsFiltered = true;
              else delete node.studentsFiltered;
              mark(
                direction,
                id,
                !found && (degreeFilter !== "all" || result.total === 0),
              );
            }
            return;
          }
          if (nodes.size >= maxNodes) {
            graph.limited = true;
            return;
          }
        }
        graph.limited = true;
      }
    } catch (error) {
      checkAcademicAbort(signal);
      graph.failures.push({ id, direction });
    }
  };
  // Fetch at most three unions at once. Results are consumed in traversal
  // order, so a fast response cannot jump ahead of an earlier family.
  const prepare = async (tasks: Task[]): Promise<AcademicStudentsBatch> => {
    const batch: AcademicStudentsBatch = new Map();
    if (!source.studentsBatch) return batch;
    const ids = tasks
      .filter(
        ({ direction, id }) =>
          direction === "down" && !source.hasStudentsPage?.(id, 1),
      )
      .map(({ id }) => id);
    const pending: Promise<AcademicStudentsBatch>[] = [];
    for (let i = 0; i + 1 < ids.length; i += ACADEMIC_BATCH_SIZE) {
      if (requests.value >= requestLimit || !budget()) break;
      const group = ids.slice(i, i + ACADEMIC_BATCH_SIZE);
      pending.push(source.studentsBatch(group, signal));
    }
    for (const pages of await Promise.all(pending))
      for (const [id, page] of pages) batch.set(id, page);
    return batch;
  };
  publish();
  while (queue.length) {
    checkAcademicAbort(signal);
    const layer = queue;
    queue = [];
    queued.clear();
    const window = source.studentsBatch ? 3 * ACADEMIC_BATCH_SIZE : 3;
    for (let offset = 0; offset < layer.length; offset += window) {
      const tasks = layer.slice(offset, offset + window);
      const batch = await prepare(tasks);
      for (let i = 0; i < tasks.length; i += 3) {
        checkAcademicAbort(signal);
        const group = tasks.slice(i, i + 3);
        await Promise.all(group.map((task) => expand(task, batch)));
        if (
          graph.limited ||
          i + 3 >= tasks.length ||
          group.some((task) => task.direction === "up" || !batch.has(task.id))
        )
          publish();
        checkAcademicAbort(signal);
        enqueueExpansions();
        if (graph.limited) break;
      }
      if (graph.limited) break;
    }
    if (graph.limited) break;
  }
  if (options.hydrateProfiles) {
    const existingIds = new Set(options.existing?.nodes.map((node) => node.id));
    const failedProfiles = new Set(options.existing?.profileFailures);
    // A failed upward expansion has already tried this profile. Keep a
    // single retryable branch failure instead of immediately trying it again.
    const failedUp = new Set(
      graph.failures.filter((f) => f.direction === "up").map((f) => f.id),
    );
    const missing = [...nodes.values()].filter(
      (node) =>
        node.recid &&
        !failedUp.has(node.id) &&
        !profiles.has(node.id) &&
        (!existingIds.has(node.id) || failedProfiles.has(node.id)),
    );
    const size = source.profilesBatch ? ACADEMIC_BATCH_SIZE : 1;
    const hydrate = async (group: AcademicTreeNode[]) => {
      const ids = group.map((node) => node.id);
      const cached = ids.every((id) => source.hasProfile?.(id));
      if (!budget(cached, false))
        return new Map<string, InspireAuthorProfile>();
      try {
        if (source.profilesBatch && ids.length > 1)
          return await source.profilesBatch(ids, signal);
        return new Map([[ids[0], await source.profile(ids[0], signal)]]);
      } catch {
        checkAcademicAbort(signal);
        return new Map<string, InspireAuthorProfile>();
      }
    };
    for (let offset = 0; offset < missing.length; offset += 3 * size) {
      const groups = [];
      for (
        let i = offset;
        i < Math.min(offset + 3 * size, missing.length);
        i += size
      )
        groups.push(missing.slice(i, i + size));
      const results = await Promise.all(groups.map(hydrate));
      checkAcademicAbort(signal);
      for (const [i, group] of groups.entries()) {
        for (const node of group) {
          const profile = results[i].get(node.id);
          if (profile?.recid === node.id)
            addNode(node.id, profile.name, node.level, profile);
          else graph.profileFailures!.push(node.id);
        }
      }
      publish();
    }
  }
  publish();
  return graph;
}
