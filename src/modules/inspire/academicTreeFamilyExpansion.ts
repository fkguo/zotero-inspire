import {
  inspireTreeOnly,
  supplementFamilyTree,
  type FamilyTreeIndex,
} from "./academicFamilyTree";
import { checkAcademicAbort } from "./academicTreeDataService";
import {
  buildAcademicTree,
  type AcademicTreeOptions,
} from "./academicTreeService";
import type {
  AcademicDirection,
  AcademicTreeGraph,
  AcademicTreeSource,
} from "./academicTreeTypes";
import type { InspireAuthorProfile } from "./types";

/** Removing a supplementary link can disconnect an entire INSPIRE branch. */
export function connectedAcademicTree(
  graph: AcademicTreeGraph,
): AcademicTreeGraph {
  const adjacent = new Map<string, string[]>();
  for (const { source, target } of graph.edges) {
    if (!adjacent.has(source)) adjacent.set(source, []);
    if (!adjacent.has(target)) adjacent.set(target, []);
    adjacent.get(source)!.push(target);
    adjacent.get(target)!.push(source);
  }
  const reached = new Set([graph.rootId]);
  for (const id of reached)
    for (const other of adjacent.get(id) ?? []) reached.add(other);
  if (reached.size === graph.nodes.length) return graph;
  const retain = (id: string) => reached.has(id);
  const directions = (lists: AcademicTreeGraph["expanded"]) => ({
    up: lists.up.filter(retain),
    down: lists.down.filter(retain),
  });
  return {
    ...graph,
    nodes: graph.nodes.filter((node) => retain(node.id)),
    edges: graph.edges.filter((e) => retain(e.source) && retain(e.target)),
    failures: graph.failures.filter((task) => retain(task.id)),
    profileFailures: graph.profileFailures?.filter(retain),
    expanded: directions(graph.expanded),
    empty: directions(graph.empty),
  };
}

interface FamilyExpansionOptions extends Pick<
  AcademicTreeOptions,
  | "upDepth"
  | "downDepth"
  | "signal"
  | "maxNodes"
  | "expansions"
  | "requestCount"
> {
  source: AcademicTreeSource;
  root: InspireAuthorProfile;
}

/** Resolve identities locally. Only traverse INSPIRE for remaining generations
 * in the direction requested, or for branches the user explicitly reopened. */
export async function extendFamilyTree(
  initial: AcademicTreeGraph,
  index: FamilyTreeIndex,
  options: FamilyExpansionOptions,
): Promise<AcademicTreeGraph> {
  const { root, source, upDepth, downDepth, maxNodes, signal } = options;
  const requestCount = options.requestCount ?? { value: 0 };
  const attempted = new Set<string>();
  let graph = initial;
  while (true) {
    checkAcademicAbort(signal);
    type Task = { id: string; direction: AcademicDirection; remaining: number };
    const pending = new Map<string, Task>();
    const schedule = (
      id: string,
      direction: AcademicDirection,
      remaining: number,
    ) => {
      const key = direction + ":" + id;
      if (
        remaining < 1 ||
        attempted.has(key) ||
        graph.expanded[direction].includes(id) ||
        graph.failures.some((f) => f.id === id && f.direction === direction) ||
        graph.profileFailures?.includes(id)
      )
        return;
      if (remaining > (pending.get(key)?.remaining ?? 0))
        pending.set(key, { id, direction, remaining });
    };
    const mixed = supplementFamilyTree(
      graph,
      index,
      upDepth,
      maxNodes,
      (node, up, remaining) => {
        if (up) schedule(node.id, "up", remaining);
        else if (node.level > 0)
          schedule(node.id, "down", downDepth - node.level);
      },
    );
    // On refresh a previous manual expansion may not be reachable until a
    // bridge is restored. Never pass an AFT PID to an INSPIRE endpoint.
    const linked = new Set(
      mixed.nodes.filter((n) => n.recid && n.recid === n.id).map((n) => n.id),
    );
    for (const task of options.expansions ?? [])
      if (linked.has(task.id))
        schedule(task.id, task.direction, task.remaining ?? 1);
    if (!pending.size || mixed.limited) return connectedAcademicTree(mixed);
    for (const key of pending.keys()) attempted.add(key);
    const existing = inspireTreeOnly(mixed);
    const reserved = mixed.nodes.length - existing.nodes.length;
    const failed = existing.profileFailures ?? [];
    // Reuse all completed expansions. Retry of an unrelated failed profile
    // belongs to a separate explicit retry, not to the next generation.
    graph = await buildAcademicTree(root, {
      upDepth: 0,
      downDepth: 0,
      maxNodes: maxNodes - reserved,
      requestCount,
      source,
      signal,
      existing: { ...existing, profileFailures: [] },
      expansions: [...pending.values()],
      hydrateProfiles: true,
    });
    if (failed.length)
      graph.profileFailures = [
        ...new Set([...failed, ...(graph.profileFailures ?? [])]),
      ];
  }
}
