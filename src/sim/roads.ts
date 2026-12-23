// Roads (M3c round 2, owner's ask): free tiles the player drags out like a wall. They block
// nothing; villagers walk faster on them and their paths prefer them (ROAD in config.ts).
// Kept in the state as a sorted list of tile indices; a per-state mask (rebuilt when roadRev
// changes) makes "is this tile a road" one array read. Two kinds (owner, 2026-12-21: "make more
// road types"): gravel, free, and cobblestone, which costs stone, is faster, and paves over gravel
// in place (`cobbles`: the paved ones among `roads`). The worn paths are not roads (render/paths.ts).

import { walkable } from './landgen.ts';
import { valleyFor } from './valley.ts';
import { GRID, ROAD } from './config.ts';
import { inGrid, lampAt, lineTiles, tileIndex } from './grid.ts';
import { isField } from './fields.ts';
import { ruinAt } from './repairs.ts';
import { emit, removeBuilding } from './state.ts';
import { clearTrees } from './nodes.ts';
import { addToStores } from './stores.ts';
import type { SimState } from './types.ts';

/** What `roadMask` holds: no road, gravel, cobblestone. */
export const GRAVEL = 1;
export const COBBLE = 2;

const masks = new WeakMap<SimState, { rev: number; mask: Uint8Array }>();

/** The road on each tile: 0 none, GRAVEL or COBBLE (cached per roadRev). */
export function roadMask(s: SimState): Uint8Array {
  let m = masks.get(s);
  if (!m || m.rev !== s.roadRev) {
    const mask = new Uint8Array(GRID * GRID);
    for (const t of s.roads) mask[t] = GRAVEL;
    for (const t of s.cobbles) mask[t] = COBBLE;
    m = { rev: s.roadRev, mask };
    masks.set(s, m);
  }
  return m.mask;
}

export const isRoad = (s: SimState, t: number): boolean => roadMask(s)[t] !== 0;

/**
 * Whether a road runs along a side of this footprint. A corner doesn't count, nor does road under
 * the footprint: the building replaces that.
 */
export function besideRoad(s: SimState, x: number, y: number, size: number): boolean {
  const mask = roadMask(s);
  const at = (tx: number, ty: number): boolean => inGrid(tx, ty) && mask[tileIndex(tx, ty)] !== 0;
  for (let i = 0; i < size; i++) {
    if (at(x + i, y - 1) || at(x + i, y + size) || at(x - 1, y + i) || at(x + size, y + i)) return true;
  }
  return false;
}

/** What a step onto a road of this kind costs a villager's path. */
export const roadStep = (kind: number): number => (kind === COBBLE ? ROAD.cobbleStepCost : ROAD.stepCost);

/** The tiles a road drag would lay: the line, minus buildings, fields (9b) and roads already there (cobblestone also paves the gravel). */
export function roadPlan(s: SimState, x0: number, y0: number, x1: number, y1: number, cobble = false): Array<[number, number]> {
  const mask = roadMask(s);
  // 6c: roads go wherever one can walk: over fords and up steep ground, never into the river or a mountain core.
  const land = s.territory ? valleyFor(s.seed) : null;
  // 7i: a lamp post gives way to a road.
  return lineTiles(x0, y0, x1, y1).filter(([x, y]) => inGrid(x, y) && (s.grid[tileIndex(x, y)] === 0 || lampAt(s, x, y) !== null) && (cobble ? mask[tileIndex(x, y)] !== COBBLE : !mask[tileIndex(x, y)]) && !isField(s, tileIndex(x, y)) && (!land || walkable(land, tileIndex(x, y))));
}

/**
 * Lays a dragged road (gravel is free; cobblestone takes its stone tile by tile, as far as the stone
 * goes). Returns how many tiles were laid or paved. M5: trees on it are cleared for their wood.
 */
export function buildRoad(s: SimState, x0: number, y0: number, x1: number, y1: number, cobble = false): number {
  const all = roadPlan(s, x0, y0, x1, y1, cobble);
  const plan = cobble ? all.slice(0, Math.floor(s.stone / ROAD.cobbleStone)) : all;
  if (plan.length < all.length) emit(s, 'denied', plan.length ? `Stone ran out: ${plan.length} of ${all.length} tiles paved.` : `Not enough stone: cobblestone takes ${ROAD.cobbleStone} stone a tile.`);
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
  // 7p: a road laid over rubble clears it.
  if (s.ruins.length) {
    const kept = s.ruins.filter((r) => !plan.some(([x, y]) => ruinAt(s, x, y) === r));
    if (kept.length < s.ruins.length) s.gridRev++;
    s.ruins = kept;
  }
  s.roads = [...set].sort((a, b) => a - b);
  if (cobble) {
    s.stone -= plan.length * ROAD.cobbleStone;
    s.cobbles = [...new Set([...s.cobbles, ...plan.map(([x, y]) => tileIndex(x, y))])].sort((a, b) => a - b);
  }
  s.roadRev++;
  return plan.length;
}

/** Takes up one road tile, of either kind; false if there was none. */
export function removeRoad(s: SimState, t: number): boolean {
  const i = s.roads.indexOf(t);
  if (i < 0) return false;
  s.roads.splice(i, 1);
  s.cobbles = s.cobbles.filter((c) => c !== t);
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
  s.cobbles = s.cobbles.filter((t) => !gone.has(t));
  s.roadRev++;
}
