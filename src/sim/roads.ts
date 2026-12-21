// Roads (M3c round 2, owner's ask): free tiles the player drags out like a wall. They block
// nothing; villagers walk faster on them and their paths prefer them (ROAD in config.ts).
// Kept in the state as a sorted list of tile indices; a per-state mask (rebuilt when roadRev
// changes) makes "is this tile a road" one array read.

import { walkable } from './landgen.ts';
import { valleyFor } from './valley.ts';
import { GRID } from './config.ts';
import { inGrid, lampAt, lineTiles, tileIndex } from './grid.ts';
import { removeBuilding } from './state.ts';
import { clearTrees } from './nodes.ts';
import { addToStores } from './stores.ts';
import type { SimState } from './types.ts';

const masks = new WeakMap<SimState, { rev: number; mask: Uint8Array }>();

/** 1 where a road is, per tile (cached per roadRev). */
export function roadMask(s: SimState): Uint8Array {
  let m = masks.get(s);
  if (!m || m.rev !== s.roadRev) {
    const mask = new Uint8Array(GRID * GRID);
    for (const t of s.roads) mask[t] = 1;
    m = { rev: s.roadRev, mask };
    masks.set(s, m);
  }
  return m.mask;
}

export const isRoad = (s: SimState, t: number): boolean => roadMask(s)[t] === 1;

/** The tiles a road drag would add: the line, minus buildings and roads already there. */
export function roadPlan(s: SimState, x0: number, y0: number, x1: number, y1: number): Array<[number, number]> {
  const mask = roadMask(s);
  // 6c: roads go wherever one can walk: over fords and up steep ground, never into the river or a mountain core.
  const land = s.territory ? valleyFor(s.seed) : null;
  // 7i: a lamp post gives way to a road.
  return lineTiles(x0, y0, x1, y1).filter(([x, y]) => inGrid(x, y) && (s.grid[tileIndex(x, y)] === 0 || lampAt(s, x, y) !== null) && !mask[tileIndex(x, y)] && (!land || walkable(land, tileIndex(x, y))));
}

/** Lays a dragged road (free). Returns how many tiles were added. M5: trees on it are cleared for their wood. */
export function buildRoad(s: SimState, x0: number, y0: number, x1: number, y1: number): number {
  const plan = roadPlan(s, x0, y0, x1, y1);
  if (!plan.length) return 0;
  const set = new Set(s.roads);
  let wood = 0;
  for (const [x, y] of plan) {
    const lamp = lampAt(s, x, y);
    if (lamp) removeBuilding(s, lamp);
    set.add(tileIndex(x, y));
    wood += clearTrees(s, x, y, 1, 1);
  }
  addToStores(s, 'wood', wood);
  s.roads = [...set].sort((a, b) => a - b);
  s.roadRev++;
  return plan.length;
}

/** Takes up one road tile; false if there was none. */
export function removeRoad(s: SimState, t: number): boolean {
  const i = s.roads.indexOf(t);
  if (i < 0) return false;
  s.roads.splice(i, 1);
  s.roadRev++;
  return true;
}

/** A building's footprint replaces the road under it. */
export function clearRoads(s: SimState, x: number, y: number, size: number): void {
  if (!s.roads.length) return;
  const mask = roadMask(s);
  let hit = false;
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) if (inGrid(x + dx, y + dy) && mask[tileIndex(x + dx, y + dy)]) hit = true;
  if (!hit) return;
  const gone = new Set<number>();
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) gone.add(tileIndex(x + dx, y + dy));
  s.roads = s.roads.filter((t) => !gone.has(t));
  s.roadRev++;
}
