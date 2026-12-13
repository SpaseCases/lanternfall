// Distance fields over the tile grid (Dijkstra from goal tiles outward).
// One field serves every unit heading to the same place. They're derived
// data, cached per state object and rebuilt when `gridRev` changes, never
// stored in the state. M2 replaces the raider costs with real flow fields.

import { BUILDINGS, GRID, STEP_COST } from './config.ts';
import { tileIndex } from './grid.ts';
import type { Building, SimState } from './types.ts';

export const UNREACHABLE = 1e9;
const N = GRID * GRID;

interface Cache {
  rev: number;
  raider: Float64Array | null;
  villager: Map<number, Float64Array>;
}
const caches = new WeakMap<SimState, Cache>();

function cacheOf(state: SimState): Cache {
  let c = caches.get(state);
  if (!c || c.rev !== state.gridRev) {
    c = { rev: state.gridRev, raider: null, villager: new Map() };
    caches.set(state, c);
  }
  return c;
}

/** 8 neighbours: dx, dy, cost multiplier (10 straight, 14 diagonal). */
export const NEIGHBOURS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10],
  [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14],
];

/**
 * Cost of entering a tile, in tenths of a tile; < 0 means it can't be entered.
 * `diagonalOk` says whether a diagonal step may pass beside a tile (no corner cutting).
 */
type EnterCost = (tile: number) => number;

/**
 * Dijkstra from `goals` (field 0). field[t] = cheapest cost to walk from t
 * to a goal, where each step costs enterCost(next) scaled by the step length.
 */
function build(goals: number[], enterCost: EnterCost, blocksCorner: (tile: number) => boolean): Float64Array {
  const dist = new Float64Array(N).fill(UNREACHABLE);
  const heap = new MinHeap();
  for (const g of goals) {
    dist[g] = 0;
    heap.push(g, 0);
  }
  while (heap.size > 0) {
    const t = heap.popIndex();
    const d = heap.lastKey;
    if (d > dist[t]!) continue;
    const tx = t % GRID;
    const ty = (t - tx) / GRID;
    const costHere = enterCost(t);
    if (costHere < 0) continue;
    for (const [dx, dy, mul] of NEIGHBOURS) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      if (dx !== 0 && dy !== 0 && (blocksCorner(tileIndex(nx, ty)) || blocksCorner(tileIndex(tx, ny)))) continue;
      const n = tileIndex(nx, ny);
      // Walking from n onto t costs entering t.
      const nd = d + (costHere * mul) / 10;
      if (nd < dist[n]!) {
        dist[n] = nd;
        heap.push(n, nd);
      }
    }
  }
  return dist;
}

/** Tiles of a building's footprint. */
export function footprint(b: Building): number[] {
  const s = BUILDINGS[b.kind].size;
  const out: number[] = [];
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) out.push(tileIndex(b.x + x, b.y + y));
  return out;
}

/**
 * Raiders head for the keep. Open tiles cost a step; a building costs about
 * as much as walking around for as long as it takes to break it, so a short
 * detour through a gap beats hacking through, and a long one doesn't.
 */
export function raiderField(state: SimState, keep: Building, breakCost: (b: Building) => number): Float64Array {
  const c = cacheOf(state);
  if (c.raider) return c.raider;
  const byId = new Map(state.buildings.map((b) => [b.id, b]));
  const enter = (t: number): number => {
    const id = state.grid[t]!;
    if (!id) return STEP_COST;
    const b = byId.get(id);
    return b ? STEP_COST + breakCost(b) : STEP_COST;
  };
  c.raider = build(footprint(keep), enter, (t) => state.grid[t]! !== 0);
  return c.raider;
}

/** Villagers walk on open tiles and through gates to a target building. */
export function villagerField(state: SimState, target: Building): Float64Array {
  const c = cacheOf(state);
  const hit = c.villager.get(target.id);
  if (hit) return hit;
  const kinds = new Map(state.buildings.map((b) => [b.id, b.kind]));
  const passable = (t: number): boolean => {
    const id = state.grid[t]!;
    return id === 0 || id === target.id || kinds.get(id) === 'gate';
  };
  const f = build(footprint(target), (t) => (passable(t) ? STEP_COST : -1), (t) => !passable(t));
  c.villager.set(target.id, f);
  return f;
}

/** Binary min-heap of tile indices keyed by distance. */
class MinHeap {
  private idx: number[] = [];
  private key: number[] = [];
  lastKey = 0;
  get size(): number {
    return this.idx.length;
  }
  push(i: number, k: number): void {
    const a = this.idx;
    const b = this.key;
    let p = a.length;
    a.push(i);
    b.push(k);
    while (p > 0) {
      const q = (p - 1) >> 1;
      if (b[q]! <= k) break;
      a[p] = a[q]!;
      b[p] = b[q]!;
      p = q;
    }
    a[p] = i;
    b[p] = k;
  }
  popIndex(): number {
    const a = this.idx;
    const b = this.key;
    const top = a[0]!;
    this.lastKey = b[0]!;
    const li = a.pop()!;
    const lk = b.pop()!;
    const n = a.length;
    if (n > 0) {
      let p = 0;
      for (;;) {
        let c = 2 * p + 1;
        if (c >= n) break;
        if (c + 1 < n && b[c + 1]! < b[c]!) c++;
        if (b[c]! >= lk) break;
        a[p] = a[c]!;
        b[p] = b[c]!;
        p = c;
      }
      a[p] = li;
      b[p] = lk;
    }
    return top;
  }
}
