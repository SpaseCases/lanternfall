// Flow fields over the tile grid (M2). Each one is three layers:
//   cost:  what it costs to step onto each tile (tenths of a tile; < 0 = can't)
//   dist:  the integration field, Dijkstra from the goal tiles outward
//   next:  a direction per tile: the neighbour tile to step to, or -1
// One field serves every unit heading to the same place. Fields are derived
// data, cached per state object, never stored in the state. Raider and ram
// fields are re-costed when `gridRev` (a building appeared or went: a breach
// rebuilds at once) or `pathRev` (hp re-read, at most every 0.5 s) changes.

import { BUILDINGS, GRID, PATH_REFRESH_TICKS, RAIDER, RAM, ROAD, STEP_COST, TICK_HZ, TILE } from './config.ts';
import { roadMask } from './roads.ts';
import { tileIndex } from './grid.ts';
import type { Building, SimState } from './types.ts';
import { valleyFor, isWildEdge } from './valley.ts';

export const UNREACHABLE = 1e9;

export interface FlowField {
  /** Grid width in tiles. */
  w: number;
  cost: Float64Array;
  dist: Float64Array;
  next: Int32Array;
  /** 1 where a tile blocks diagonal steps past its corner (no corner cutting). */
  solid: Uint8Array;
}

/** 8 neighbours: dx, dy, cost multiplier (10 straight, 14 diagonal). */
export const NEIGHBOURS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10],
  [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14],
];

const NDX = NEIGHBOURS.map((n) => n[0]);
const NDY = NEIGHBOURS.map((n) => n[1]);
const NMUL = NEIGHBOURS.map((n) => n[2] / 10);

/**
 * Builds a flow field on a w×w grid from a cost layer and goal tiles.
 * Pure arrays in, arrays out, so tools can time it at any grid size.
 */
export function buildFlow(w: number, goals: readonly number[], cost: Float64Array, solid: Uint8Array): FlowField {
  const n = w * w;
  const dist = new Float64Array(n).fill(UNREACHABLE);
  const heap = heapFor(n, goals.length);
  for (const g of goals) {
    dist[g] = 0;
    heap.push(g, 0);
  }
  // Integration: walking from a neighbour onto t costs cost[t] × step length.
  while (heap.size > 0) {
    const t = heap.popIndex();
    const d = heap.lastKey;
    if (d > dist[t]!) continue;
    const c = cost[t]!;
    if (c < 0) continue;
    const tx = t % w;
    const ty = (t - tx) / w;
    for (let k = 0; k < 8; k++) {
      const nx = tx + NDX[k]!;
      const ny = ty + NDY[k]!;
      if (nx < 0 || ny < 0 || nx >= w || ny >= w) continue;
      if (k >= 4 && (solid[ny * w + tx] || solid[ty * w + nx])) continue;
      const nb = ny * w + nx;
      const nd = d + c * NMUL[k]!;
      if (nd < dist[nb]!) {
        dist[nb] = nd;
        heap.push(nb, nd);
      }
    }
  }
  // Directions: the neighbour with the lowest (step cost + its distance).
  const next = new Int32Array(n).fill(-1);
  for (let t = 0; t < n; t++) {
    if (dist[t] === 0) continue;
    next[t] = bestNeighbour(w, t, cost, dist, solid);
  }
  return { w, cost, dist, next, solid };
}

/** The cheapest neighbour to step to from tile t, or -1 (ties go to NEIGHBOURS order). */
export function bestNeighbour(w: number, t: number, cost: Float64Array, dist: Float64Array, solid: Uint8Array): number {
  const tx = t % w;
  const ty = (t - tx) / w;
  let best = -1;
  let bestCost = UNREACHABLE;
  for (let k = 0; k < 8; k++) {
    const nx = tx + NDX[k]!;
    const ny = ty + NDY[k]!;
    if (nx < 0 || ny < 0 || nx >= w || ny >= w) continue;
    if (k >= 4 && (solid[ny * w + tx] || solid[ty * w + nx])) continue;
    const nb = ny * w + nx;
    const e = cost[nb]!;
    if (e < 0 || dist[nb]! >= UNREACHABLE) continue;
    const c = (e * NMUL[k]!) + dist[nb]!;
    if (c < bestCost) {
      bestCost = c;
      best = nb;
    }
  }
  return best;
}

/** Tiles of a building's footprint. */
export function footprint(b: Building): number[] {
  const s = BUILDINGS[b.kind].size;
  const out: number[] = [];
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) out.push(tileIndex(b.x + x, b.y + y));
  return out;
}

/** How many tenths-of-a-tile an attacker would walk in the time it takes to break `hp`. */
export function breakCost(hp: number, a: { damage: number; attackTicks: number; speed: number }): number {
  const seconds = (Math.max(0, hp) / a.damage) * (a.attackTicks / TICK_HZ);
  return Math.round(((seconds * a.speed) / TILE) * STEP_COST);
}

// ---- Path-cost refresh (writes the state; called once per tick by step) ----

/**
 * Every PATH_REFRESH_TICKS, copies each building's hp into `pathHp` and
 * bumps `pathRev` if any changed. Keeping the costed hp in the state (not
 * in the cache) means a saved and reloaded town paths exactly the same.
 */
export function refreshPathCosts(s: SimState): void {
  if (s.tick % PATH_REFRESH_TICKS !== 0) return;
  let changed = false;
  for (const b of s.buildings) {
    if (b.pathHp !== b.hp) {
      b.pathHp = b.hp;
      changed = true;
    }
  }
  if (changed) s.pathRev++;
}

// ---- Cached fields for a state ----

interface Cache {
  gridRev: number;
  pathRev: number;
  byId: Map<number, Building>;
  solid: Uint8Array;
  raider: FlowField | null;
  ram: FlowField | null;
  /** M6: raider fields to other goals (a frontier region's outpost), by building id. */
  raiderTo: Map<number, FlowField>;
  /** M6: the way back out to the wild, for a band whose target fell. */
  leave: FlowField | null;
  villager: Map<number, FlowField>;
  /** Villager fields read roads too; they're dropped when roadRev moves. */
  roadRev: number;
}
const caches = new WeakMap<SimState, Cache>();
/** Field builds since load, for tools that time them. */
export const fieldBuilds = { count: 0 };

function cacheOf(s: SimState): Cache {
  let c = caches.get(s);
  if (!c || c.gridRev !== s.gridRev) {
    const solid = new Uint8Array(GRID * GRID);
    for (let t = 0; t < solid.length; t++) solid[t] = s.grid[t]! !== 0 ? 1 : 0;
    c = { gridRev: s.gridRev, pathRev: s.pathRev, byId: new Map(s.buildings.map((b) => [b.id, b])), solid, raider: null, ram: null, raiderTo: new Map(), leave: null, villager: new Map(), roadRev: s.roadRev };
    caches.set(s, c);
  } else if (c.pathRev !== s.pathRev) {
    c.pathRev = s.pathRev;
    c.raider = null;
    c.ram = null;
    c.raiderTo = new Map();
    c.leave = null;
  }
  if (c.roadRev !== s.roadRev) {
    c.roadRev = s.roadRev;
    c.villager = new Map();
  }
  return c;
}

/** Fast building lookup by id (cached per gridRev). */
export function buildingById(s: SimState, id: number): Building | null {
  return cacheOf(s).byId.get(id) ?? null;
}

function keepGoal(s: SimState): Building | null {
  for (const b of s.buildings) if (b.kind === 'keep') return b;
  return null;
}

/**
 * Raiders head for the keep. Open tiles cost a step; a building costs a step
 * plus the walk it would take to break it at its last-seen hp, so a short
 * detour through a gap beats hacking through, a long one doesn't, and a
 * damaged segment draws the band.
 */
export function raiderField(s: SimState, goal = -1): FlowField | null {
  const c = cacheOf(s);
  if (goal < 0) {
    if (c.raider) return c.raider;
    const keep = keepGoal(s);
    if (!keep) return null;
    c.raider = buildFlow(GRID, footprint(keep), raiderCosts(s, c), c.solid);
    return c.raider;
  }
  // M6: a frontier raid marches on its region's outpost.
  const hit = c.raiderTo.get(goal);
  if (hit) return hit;
  const b = c.byId.get(goal);
  if (!b) return null;
  const f = buildFlow(GRID, footprint(b), raiderCosts(s, c), c.solid);
  c.raiderTo.set(goal, f);
  return f;
}

function raiderCosts(s: SimState, c: Cache): Float64Array {
  const cost = new Float64Array(GRID * GRID);
  for (let t = 0; t < cost.length; t++) {
    const id = s.grid[t]!;
    const b = id ? c.byId.get(id) : undefined;
    cost[t] = b ? STEP_COST + breakCost(b.pathHp, RAIDER) : STEP_COST;
  }
  fieldBuilds.count++;
  return cost;
}

/** M6: raiders whose target fell head back out: the goal is every wild edge tile (south, east, west, the pass). */
export function leaveField(s: SimState): FlowField {
  const c = cacheOf(s);
  if (c.leave) return c.leave;
  const v = valleyFor(s.seed);
  const goals: number[] = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if ((x === 0 || y === 0 || x === GRID - 1 || y === GRID - 1) && isWildEdge(v, x, y)) goals.push(tileIndex(x, y));
  c.leave = buildFlow(GRID, goals, raiderCosts(s, c), c.solid);
  return c.leave;
}

/**
 * The test ram also heads for the keep, but it can only break gates: open
 * ground and gates are passable, every other building is a wall to it.
 * It stops when it reaches the keep.
 */
export function ramField(s: SimState): FlowField | null {
  const c = cacheOf(s);
  if (c.ram) return c.ram;
  const keep = keepGoal(s);
  if (!keep) return null;
  const cost = new Float64Array(GRID * GRID);
  for (let t = 0; t < cost.length; t++) {
    const id = s.grid[t]!;
    const b = id ? c.byId.get(id) : undefined;
    cost[t] = !b ? STEP_COST : b.kind === 'gate' ? STEP_COST + breakCost(b.pathHp, RAM) : b.kind === 'keep' ? STEP_COST : -1;
  }
  fieldBuilds.count++;
  c.ram = buildFlow(GRID, footprint(keep), cost, c.solid);
  return c.ram;
}

/** Villagers walk on open tiles and through gates to a target building, preferring roads. */
export function villagerField(s: SimState, target: Building): FlowField {
  const c = cacheOf(s);
  const hit = c.villager.get(target.id);
  if (hit) return hit;
  const cost = new Float64Array(GRID * GRID);
  const solid = new Uint8Array(GRID * GRID);
  const road = roadMask(s);
  for (let t = 0; t < cost.length; t++) {
    const id = s.grid[t]!;
    const pass = id === 0 || id === target.id || c.byId.get(id)?.kind === 'gate';
    cost[t] = pass ? (road[t] ? ROAD.stepCost : STEP_COST) : -1;
    solid[t] = pass ? 0 : 1;
  }
  const f = buildFlow(GRID, footprint(target), cost, solid);
  c.villager.set(target.id, f);
  return f;
}

/**
 * M5: villagers walking to a tile that isn't a building (a tree to fell). Same costs as
 * villagerField, cached beside those fields under the key -1 - tile.
 */
export function tileField(s: SimState, goal: number): FlowField {
  const c = cacheOf(s);
  const key = -1 - goal;
  const hit = c.villager.get(key);
  if (hit) return hit;
  // Trees come and go: keep at most a few dozen tile fields.
  if (c.villager.size > 96) for (const k of [...c.villager.keys()]) if (k < 0) c.villager.delete(k);
  const cost = new Float64Array(GRID * GRID);
  const solid = new Uint8Array(GRID * GRID);
  const road = roadMask(s);
  for (let t = 0; t < cost.length; t++) {
    const id = s.grid[t]!;
    const pass = id === 0 || t === goal || c.byId.get(id)?.kind === 'gate';
    cost[t] = pass ? (road[t] ? ROAD.stepCost : STEP_COST) : -1;
    solid[t] = pass ? 0 : 1;
  }
  const f = buildFlow(GRID, [goal], cost, solid);
  c.villager.set(key, f);
  return f;
}

/**
 * Binary min-heap of tile indices keyed by distance, on typed arrays that
 * are kept between builds (a rebuild allocates only the field it returns).
 * Each relaxation pushes once, so 8 per tile plus the goals is enough.
 */
class MinHeap {
  private idx: Int32Array;
  private key: Float64Array;
  size = 0;
  lastKey = 0;
  constructor(cap: number) {
    this.idx = new Int32Array(cap);
    this.key = new Float64Array(cap);
  }
  push(i: number, k: number): void {
    const a = this.idx;
    const b = this.key;
    let p = this.size++;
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
    const n = --this.size;
    if (n > 0) {
      const li = a[n]!;
      const lk = b[n]!;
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

const heaps = new Map<number, MinHeap>();
function heapFor(n: number, goals: number): MinHeap {
  const cap = n * 8 + goals;
  let h = heaps.get(cap);
  if (!h) {
    h = new MinHeap(cap);
    heaps.set(cap, h);
  }
  h.size = 0;
  return h;
}
