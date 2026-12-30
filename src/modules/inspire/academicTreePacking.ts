import { academicVerticalPort } from "./academicTreeRouting";
import { academicCorridors } from "./academicTreeCorridors";
import type { AcademicLayoutNode } from "./academicTreeLayout";
import type { AcademicTreeEdge, AcademicTreeNode } from "./academicTreeTypes";

/** Closest ordered card centers, leaving an 18px gap between card edges. */
export function separateAcademicCards(
  desired: number[],
  widths: number[],
  priority: boolean[] = [],
): number[] {
  const distances = widths.map(() => 0);
  for (let i = 1; i < widths.length; i++)
    distances[i] = distances[i - 1] + (widths[i - 1] + widths[i]) / 2 + 18;
  const blocks: Array<{
    sum: number;
    count: number;
    pinnedSum: number;
    pinnedCount: number;
  }> = [];
  const mean = (block: (typeof blocks)[number]) =>
    block.pinnedCount
      ? block.pinnedSum / block.pinnedCount
      : block.sum / block.count;
  desired.forEach((x, i) => {
    blocks.push({
      sum: x - distances[i],
      count: 1,
      pinnedSum: priority[i] ? x - distances[i] : 0,
      pinnedCount: priority[i] ? 1 : 0,
    });
    while (blocks.length > 1) {
      const right = blocks.at(-1)!,
        left = blocks.at(-2)!;
      if (mean(left) <= mean(right)) break;
      left.sum += right.sum;
      left.count += right.count;
      left.pinnedSum += right.pinnedSum;
      left.pinnedCount += right.pinnedCount;
      blocks.pop();
    }
  });
  const result: number[] = [];
  for (const block of blocks)
    for (let i = 0; i < block.count; i++)
      result.push(mean(block) + distances[result.length]);
  return result;
}

/** Pin one card and move collisions outward while preserving the row order. */
export function pinAcademicCardCenters(
  xs: number[],
  widths: number[],
  fixed: number,
  x: number,
) {
  xs[fixed] = x;
  for (let i = fixed - 1; i >= 0; i--)
    xs[i] = Math.min(xs[i], xs[i + 1] - (widths[i] + widths[i + 1]) / 2 - 18);
  for (let i = fixed + 1; i < xs.length; i++)
    xs[i] = Math.max(xs[i], xs[i - 1] + (widths[i] + widths[i - 1]) / 2 + 18);
}

/** Pack ordered peers around a fixed spine, prioritizing co-supervisor alignment. */
export function packPinnedAcademicRow(
  row: AcademicTreeNode[],
  target: (node: AcademicTreeNode) => number,
  width: (node: AcademicTreeNode) => number,
  anchor: number,
  focus: number,
  supplemental: (node: AcademicTreeNode) => boolean,
) {
  const pinned = row[anchor];
  let best = row,
    positions: number[] = [],
    score = Infinity,
    priority = Infinity;
  const consider = (order: AcademicTreeNode[]) => {
    const slot = order.indexOf(pinned);
    const desired = order.map(target),
      widths = order.map(width);
    const priorities = order.map(supplemental);
    const xs = [
      ...separateAcademicCards(
        desired.slice(0, slot),
        widths.slice(0, slot),
        priorities.slice(0, slot),
      ),
      focus,
      ...separateAcademicCards(
        desired.slice(slot + 1),
        widths.slice(slot + 1),
        priorities.slice(slot + 1),
      ),
    ];
    pinAcademicCardCenters(xs, widths, slot, focus);
    const cost = xs.reduce((sum, x, i) => sum + (x - desired[i]) ** 2, 0);
    const near = xs.reduce(
      (sum, x, i) => sum + (supplemental(order[i]) ? (x - desired[i]) ** 2 : 0),
      0,
    );
    if (near < priority || (near === priority && cost < score)) {
      priority = near;
      score = cost;
      best = order;
      positions = xs;
      return true;
    }
    return false;
  };
  consider([...row]);
  // Supplemental supervisors have no incoming ordering constraints. Let them
  // cross adjacent peer cards when doing so brings them closer to their students.
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let step = 0; step < best.length - 1; step++) {
      const i = pass % 2 ? best.length - 2 - step : step;
      if (!supplemental(best[i]) && !supplemental(best[i + 1])) continue;
      const order = [...best];
      [order[i], order[i + 1]] = [order[i + 1], order[i]];
      changed = consider(order) || changed;
    }
    if (!changed) break;
  }
  row.splice(0, row.length, ...best);
  return positions;
}

/** Reposition independent advisors only. Within a physical row the vertical
 * distance is fixed, so compare bends first, then horizontal travel. */
export function alignAcademicAdvisors(
  nodes: AcademicLayoutNode[],
  edges: AcademicTreeEdge[],
  rootId: string,
  left: number,
  right: number,
) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const parents = new Map<string, Set<string>>();
  const children = new Map<string, Set<AcademicLayoutNode>>();
  for (const edge of edges) {
    const child = byId.get(edge.target);
    if (!child || !byId.has(edge.source)) continue;
    const family = children.get(edge.source) ?? new Set<AcademicLayoutNode>();
    family.add(child);
    children.set(edge.source, family);
    const sources = parents.get(child.id) ?? new Set<string>();
    sources.add(edge.source);
    parents.set(child.id, sources);
  }
  const ancestors = new Set([rootId]);
  for (const id of ancestors)
    for (const parent of parents.get(id) ?? []) ancestors.add(parent);
  const spine = new Set([rootId]);
  for (const id of spine) {
    const sources = parents.get(id);
    if (sources?.size === 1) spine.add([...sources][0]);
  }
  const rows = new Map<number, AcademicLayoutNode[]>();
  for (const node of nodes) {
    const row = rows.get(node.y) ?? [];
    row.push(node);
    rows.set(node.y, row);
  }
  const levels = [...rows.keys()].sort((a, b) => a - b);
  const center = (n: AcademicLayoutNode) => n.x + n.width / 2;
  for (const [index, y] of levels.entries()) {
    const row = rows.get(y)!.sort((a, b) => a.x - b.x);
    const free = row.filter(
      (n) => !spine.has(n.id) && !parents.has(n.id) && children.has(n.id),
    );
    if (!free.length) continue;
    const movable = new Set(free);
    // Cache only this row's trial positions. A skipped row may block a
    // center-to-center line even when the endpoints have identical x.
    const cache = new Map<
      AcademicLayoutNode,
      Map<number, { moves: number; length: number }>
    >();
    const costAt = (n: AcademicLayoutNode, x: number) => {
      const costs =
        cache.get(n) ?? new Map<number, { moves: number; length: number }>();
      const known = costs.get(x);
      if (known) return known;
      const cost = { moves: 0, length: 0 };
      for (const child of children.get(n.id)!) {
        const dx = Math.abs(x - center(child));
        if (child.y === levels[index + 1]) {
          // Estimate usable overlap before final multi-advisor ports are assigned.
          if (
            academicVerticalPort(
              x,
              n.width,
              children.get(n.id)!.size === 1,
              child,
            ) === undefined
          ) {
            cost.moves++;
            cost.length += dx;
          }
        } else {
          const obstacles = levels
            .slice(index + 1)
            .filter((top) => top < child.y)
            .map((top) => rows.get(top)!);
          const path = academicCorridors(obstacles, x, center(child)).cost;
          cost.moves += path.moves;
          cost.length += path.length;
        }
      }
      costs.set(x, cost);
      cache.set(n, costs);
      return cost;
    };
    for (const advisor of free) {
      const old = row.indexOf(advisor);
      let best = { moves: 0, length: 0, order: row, xs: row.map(center) };
      const consider = (
        order: AcademicLayoutNode[],
        slot: number,
        target: number,
        xs = order.map(center),
      ) => {
        const widths = order.map((n) => n.width);
        // Clamp to the nearest feasible position when exact alignment
        // would push cards past the margin or displace a fixed family.
        let low = left,
          high = right;
        for (let i = 0; i < slot; i++)
          low = (movable.has(order[i]) ? low : order[i].x) + widths[i] + 18;
        for (let i = order.length - 1; i > slot; i--)
          high = (movable.has(order[i]) ? high - widths[i] : order[i].x) - 18;
        if (high - low < widths[slot]) return;
        const x = Math.max(
          low + widths[slot] / 2,
          Math.min(target, high - widths[slot] / 2),
        );
        pinAcademicCardCenters(xs, widths, slot, x);
        if (
          xs[0] - widths[0] / 2 < left ||
          xs.at(-1)! + widths.at(-1)! / 2 > right
        )
          return;
        let moves = 0,
          length = 0;
        for (const [i, n] of order.entries()) {
          if (Math.abs(xs[i] - center(n)) < 0.001) continue;
          if (!movable.has(n)) return;
          const before = costAt(n, center(n)),
            after = costAt(n, xs[i]);
          moves += after.moves - before.moves;
          length += after.length - before.length;
        }
        if (
          moves < best.moves ||
          (moves === best.moves && length < best.length - 0.001)
        )
          best = { moves, length, order, xs };
      };
      for (const child of children.get(advisor.id)!) {
        if (child.y !== levels[index + 1]) continue;
        const x = center(child);
        if (Math.abs(center(advisor) - x) < 0.001) continue;
        consider(row, old, x);
        if (ancestors.has(advisor.id)) continue;
        const others = row.filter((n) => n !== advisor);
        const slot = others.filter((n) => center(n) < x).length;
        if (old === slot) continue;
        const order = [...others];
        order.splice(slot, 0, advisor);
        consider(order, slot, x);
        // Exchange two free slots when a fixed card blocks a push.
        if (movable.has(row[slot]) && !ancestors.has(row[slot].id)) {
          const swapped = [...row];
          [swapped[old], swapped[slot]] = [swapped[slot], swapped[old]];
          consider(swapped, slot, x, row.map(center));
        }
      }
      best.order.forEach((n, i) => {
        n.x = best.xs[i] - n.width / 2;
      });
      if (best.order !== row) row.splice(0, row.length, ...best.order);
    }
  }
}
