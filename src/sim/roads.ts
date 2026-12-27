// Roads (M3c round 2, owner's ask): free tiles the player lays between two clicks (17: which way
// they go, and which of them count, is `roadWay.ts`). They block
// nothing; villagers walk faster on them and their paths prefer them (ROAD in config.ts).
// Kept in the state as a sorted list of tile indices; a per-state mask (rebuilt when roadRev
// changes) makes "is this tile a road" one array read. Two kinds (owner, 2026-12-21: "make more
// road types"): gravel, free, and cobblestone, which costs stone, is faster, and paves over gravel
// in place (`cobbles`: the paved ones among `roads`). The worn paths are not roads (render/paths.ts).

import { GRID, ROAD } from './config.ts';
import { inGrid, lampAt, tileIndex } from './grid.ts';
import { ruinAt } from './repairs.ts';
import { removeBuilding } from './state.ts';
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

/**
 * Lays gravel or cobblestone on these tiles, which are free to take it (`roadWay.ts` finds them);
 * the cobbles' stone is taken here. Lamp posts on them go, trees are cleared for their wood (M5).
 * Returns how many were laid or paved.
 */
export function layRoad(s: SimState, plan: ReadonlyArray<readonly [number, number]>, cobble = false): number {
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

/** What goes over a road takes its tiles (17: only walls and gates do; the rules refuse the rest). */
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
