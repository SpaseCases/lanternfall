// Flow fields over the tile grid (M2). Each one is three layers:
//   cost:  what it costs to step onto each tile (tenths of a tile; < 0 = can't)
//   dist:  the integration field, Dijkstra from the goal tiles outward
//   next:  a direction per tile: the neighbour tile to step to, or -1
// One field serves every unit heading to the same place. Fields are derived
// data, cached per state object, never stored in the state. Raider and ram
// fields are re-costed when `gridRev` (a building appeared or went: a breach
// rebuilds at once) or `pathRev` (hp re-read, at most every 0.5 s) changes.
// 6c: with territory on, the land blocks too: water (except at fords) and mountain cores are
// solid in every field (`landBlocked`); scripted test towns (territory off) ignore the land.
// 6c: a field is searched only as far as its walkers need (`limit`, see buildFlow). Dijkstra
// settles tiles in order of distance, so every tile within the limit holds exactly the value
// and direction a full search would give: what a unit reads never depends on how far an
// earlier build happened to go (or on a save and load clearing the cache).

import { fenceCuts } from './fields.ts';
import { FIELD, BUILDINGS, GRID, PATH_REFRESH_TICKS, RAIDER, RAM, STEP_COST, TICK_HZ, TILE } from './config.ts';
import { roadMask, roadStep } from './roads.ts';
import { tileIndex } from './grid.ts';
import type { Building, SimState } from './types.ts';
import { isOpenGate } from './walls.ts';
import { walkable } from './landgen.ts';
import { holdsOf } from './holds.ts';
import { valleyFor, isWildEdge } from './valley.ts';

export const UNREACHABLE = 1e9;

export interface FlowField {
  /** Grid width in tiles. */
  w: number;
  /** Over the whole grid (villager fields share one, with their goal tiles still blocked: see villagerField). */
  cost: Float64Array;
  /** 1 where a tile blocks diagonal steps past its corner (no corner cutting). Whole grid. */
  solid: Uint8Array;
  /**
   * 6c: dist and next are kept for the window the search reached (x0, y0, ww × wh; the whole
   * grid when it searched everything, so dist[t] and next[t] then index the grid directly).
   * Read them with distAt and nextAt.
   */
  x0: number;
  y0: number;
  ww: number;
  wh: number;
  dist: Float64Array;
  /** Grid tile index to step to, or -1. */
  next: Int32Array;
  /** 6c: every tile with dist <= limit is final; Infinity when the whole grid was searched. */
  limit: number;
}

/** A tile's distance in a field (UNREACHABLE outside its window). */
export function distAt(f: FlowField, t: number): number {
  const tx = t % f.w;
  const x = tx - f.x0;
  const y = (t - tx) / f.w - f.y0;
  return x < 0 || y < 0 || x >= f.ww || y >= f.wh ? UNREACHABLE : f.dist[y * f.ww + x]!;
}

/** The tile to step to from t, or -1 (also outside the field's window). */
export function nextAt(f: FlowField, t: number): number {
  const tx = t % f.w;
  const x = tx - f.x0;
  const y = (t - tx) / f.w - f.y0;
  return x < 0 || y < 0 || x >= f.ww || y >= f.wh ? -1 : f.next[y * f.ww + x]!;
}

/** 6c: room past the walker that asked, so its neighbours and walkers just behind it are covered too. */
const LIMIT_GROW = 1.25;
const LIMIT_SLACK = 20 * STEP_COST;

/**
 * 6c: can a unit on tile t read this field? Its tile and every neighbour it may look at
 * (pickAtWall, bestNeighbour) must be final: a neighbour it could step from onto t is at most
 * dist[t] + cost[t] × 1.4 away. A unit on a blocked tile (a villager at work inside a
 * building) reads only its open neighbours, so those must be final.
 */
export function covers(f: FlowField, t: number): boolean {
  if (f.limit === Infinity) return true;
  if (t < 0) return false;
  const c = f.cost[t]!;
  if (c >= 0) return distAt(f, t) + 1.5 * c <= f.limit;
  const open = openAround(f.w, t, f.cost);
  return open.length > 0 && open.every((nb) => distAt(f, nb) <= f.limit);
}

/** The in-grid neighbours of t that can be stepped on. */
function openAround(w: number, t: number, cost: Float64Array): number[] {
  const tx = t % w;
  const ty = (t - tx) / w;
  const out: number[] = [];
  for (let k = 0; k < 8; k++) {
    const nx = tx + NDX[k]!;
    const ny = ty + NDY[k]!;
    if (nx >= 0 && ny >= 0 && nx < w && ny < w && cost[ny * w + nx]! >= 0) out.push(ny * w + nx);
  }
  return out;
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
 * Pure arrays in, arrays out, so tools can time it at any grid size. `cut` (9b): steps over a fence.
 */
export function buildFlow(w: number, goals: readonly number[], cost: Float64Array, solid: Uint8Array, from = -1, atLeast = 0, cut: Uint8Array | null = null): FlowField {
  const n = w * w;
  // 6c: the search runs on a scratch grid; the field keeps only the window it reached.
  const dist = scratchFor(n);
  let x0 = w;
  let y0 = w;
  let x1 = -1;
  let y1 = -1;
  const heap = heapFor(n, goals.length);
  for (const g of goals) {
    dist[g] = 0;
    heap.push(g, 0);
  }
  // 6c: with a walker's tile (from), stop once it (or, on a blocked tile, its open
  // neighbours) is settled, plus some room (covers()).
  const need = from < 0 ? [] : cost[from]! >= 0 ? [from] : openAround(w, from, cost);
  const room = from >= 0 && cost[from]! > 0 ? 1.5 * cost[from]! : 0;
  let left = need.length;
  let far = 0;
  let limit = Infinity;
  // Integration: walking from a neighbour onto t costs cost[t] × step length.
  while (heap.size > 0) {
    if (limit !== Infinity && heap.peekKey() > limit) break;
    const t = heap.popIndex();
    const d = heap.lastKey;
    if (d > dist[t]!) continue;
    if (left > 0 && need.includes(t)) {
      far = Math.max(far, d);
      if (--left === 0) limit = Math.max(atLeast, far * LIMIT_GROW + room + LIMIT_SLACK);
    }
    const tx = t % w;
    const ty = (t - tx) / w;
    if (tx < x0) x0 = tx;
    if (tx > x1) x1 = tx;
    if (ty < y0) y0 = ty;
    if (ty > y1) y1 = ty;
    const c = cost[t]!;
    if (c < 0) continue;
    for (let k = 0; k < 8; k++) {
      const nx = tx + NDX[k]!;
      const ny = ty + NDY[k]!;
      if (nx < 0 || ny < 0 || nx >= w || ny >= w) continue;
      if (k >= 4 && (solid[ny * w + tx] || solid[ty * w + nx])) continue;
      const nb = ny * w + nx;
      const nd = d + c * NMUL[k]! + (cut !== null && (cut[t]! >> k) & 1 ? FIELD.fence : 0);
      if (nd < dist[nb]!) {
        dist[nb] = nd;
        heap.push(nb, nd);
      }
    }
  }
  if (heap.size === 0) limit = Infinity;
  if (limit === Infinity || x1 < 0) {
    x0 = 0;
    y0 = 0;
    x1 = w - 1;
    y1 = w - 1;
  }
  // Directions: the neighbour with the lowest (step cost + its distance), within the limit.
  const ww = x1 - x0 + 1;
  const wh = y1 - y0 + 1;
  const next = new Int32Array(ww * wh).fill(-1);
  const keep = new Float64Array(ww * wh);
  for (let y = 0; y < wh; y++) {
    for (let x = 0; x < ww; x++) {
      const t = (y + y0) * w + x + x0;
      const d = dist[t]!;
      keep[y * ww + x] = d;
      if (d === 0 || d > limit) continue;
      next[y * ww + x] = bestNeighbour(w, t, cost, dist, solid, cut);
    }
  }
  return { w, cost, solid, x0, y0, ww, wh, dist: keep, next, limit };
}

/** The cheapest neighbour to step to from tile t, or -1 (ties go to NEIGHBOURS order). */
export function bestNeighbour(w: number, t: number, cost: Float64Array, dist: Float64Array, solid: Uint8Array, cut: Uint8Array | null = null): number {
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
    const c = (e * NMUL[k]!) + dist[nb]! + (cut !== null && (cut[t]! >> k) & 1 ? FIELD.fence : 0);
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

// ---- The land's passability (6c) ----

const blockedBySeed = new Map<string, Uint8Array>();
/** 8c: each state's mask, until a stronghold falls. */
const blockedFor = new WeakMap<SimState, { seed: number; down: number; m: Uint8Array }>();
const OPEN = new Uint8Array(GRID * GRID);

/** 1 on tiles nobody can walk (water but fords, mountain cores, 8c: a stronghold's stakes); all 0 for a town with territory off. */
export function landBlocked(s: SimState): Uint8Array {
  if (!s.territory) return OPEN;
  let down = 0;
  for (let i = 0; i < s.warlords.length; i++) if (s.warlords[i]!.beaten) down |= 1 << i;
  const had = blockedFor.get(s);
  if (had && had.down === down && had.seed === s.seed) return had.m;
  const key = `${s.seed}|${down}`;
  let m = blockedBySeed.get(key);
  if (!m) {
    const v = valleyFor(s.seed);
    m = new Uint8Array(GRID * GRID);
    for (let t = 0; t < m.length; t++) m[t] = walkable(v, t) ? 0 : 1;
    // 8c: a standing stronghold's stakes, hall and watchtower.
    holdsOf(v).forEach((h, i) => {
      if (!(down & (1 << i))) for (const t of h.solid) m![t] = 1;
    });
    if (blockedBySeed.size >= 6) blockedBySeed.delete(blockedBySeed.keys().next().value!);
    blockedBySeed.set(key, m);
  }
  blockedFor.set(s, { seed: s.seed, down, m });
  return m;
}

/** The walkable tile nearest t (t itself if walkable), searching outward ring by ring. */
export function walkableNear(s: SimState, t: number): number {
  const m = landBlocked(s);
  if (!m[t]) return t;
  const tx = t % GRID;
  const ty = (t - tx) / GRID;
  for (let r = 1; r < GRID; r++) {
    let best = -1;
    let bd = Infinity;
    for (let y = ty - r; y <= ty + r; y++) {
      if (y < 0 || y >= GRID) continue;
      for (let x = tx - r; x <= tx + r; x++) {
        if (x < 0 || x >= GRID || (Math.abs(x - tx) !== r && Math.abs(y - ty) !== r)) continue;
        const o = y * GRID + x;
        const d = (x - tx) ** 2 + (y - ty) ** 2;
        if (!m[o] && d < bd) (bd = d), (best = o);
      }
    }
    if (best >= 0) return best;
  }
  return t;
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
  /** 6c: the villagers' cost layer, shared by all their fields (goal tiles opened only while one is searched). */
  walk: { cost: Float64Array; solid: Uint8Array; road: Uint8Array; land: Uint8Array } | null;
  /** Villager fields read roads too; they're dropped when roadRev moves. */
  roadRev: number;
}
const caches = new WeakMap<SimState, Cache>();
/**
 * 6c: how far each field last had to reach, kept across cache clears, so a rebuild covers its
 * walkers at once instead of growing in steps. Only a speed hint: covered tiles are exact anyway.
 */
const reach = new WeakMap<SimState, Map<string, number>>();
function hintOf(s: SimState, key: string): number {
  return reach.get(s)?.get(key) ?? 0;
}
function remember(s: SimState, key: string, f: FlowField): void {
  if (f.limit === Infinity) return;
  let m = reach.get(s);
  if (!m) reach.set(s, (m = new Map()));
  if (m.size > 4096) m.clear();
  m.set(key, f.limit);
}
/** The atLeast for a rebuild: the hint, or twice a field that fell short. */
function atLeastFor(s: SimState, key: string, old: FlowField | null | undefined): number {
  return Math.max(hintOf(s, key), old && old.limit !== Infinity ? old.limit * 2 : 0);
}
/** Field builds since load, for tools that time them. */
export const fieldBuilds = { count: 0 };

function cacheOf(s: SimState): Cache {
  let c = caches.get(s);
  if (!c || c.gridRev !== s.gridRev) {
    const solid = new Uint8Array(GRID * GRID);
    const land = landBlocked(s);
    const byId = new Map(s.buildings.map((b) => [b.id, b]));
    // 7c: an open gate is open ground to everyone.
    for (let t = 0; t < solid.length; t++) solid[t] = (s.grid[t]! !== 0 && !isOpenGate(byId.get(s.grid[t]!))) || land[t] ? 1 : 0;
    c = { gridRev: s.gridRev, pathRev: s.pathRev, byId, solid, raider: null, ram: null, raiderTo: new Map(), leave: null, villager: new Map(), walk: null, roadRev: s.roadRev };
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
    c.walk = null;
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
/** `from`: the tile of the unit that will read the field (-1: the whole field, for tools). */
export function raiderField(s: SimState, goal = -1, from = -1): FlowField | null {
  const c = cacheOf(s);
  if (goal < 0) {
    if (c.raider && covers(c.raider, from)) return c.raider;
    const keep = keepGoal(s);
    if (!keep) return null;
    c.raider = buildFlow(GRID, footprint(keep), raiderCosts(s, c), c.solid, from, atLeastFor(s, 'r', c.raider));
    remember(s, 'r', c.raider);
    return c.raider;
  }
  // M6: a frontier raid marches on its region's outpost.
  const hit = c.raiderTo.get(goal);
  if (hit && covers(hit, from)) return hit;
  const b = c.byId.get(goal);
  if (!b) return null;
  const key = `r${goal}`;
  const f = buildFlow(GRID, footprint(b), raiderCosts(s, c), c.solid, from, atLeastFor(s, key, hit));
  remember(s, key, f);
  c.raiderTo.set(goal, f);
  return f;
}

function raiderCosts(s: SimState, c: Cache): Float64Array {
  const cost = new Float64Array(GRID * GRID);
  const land = landBlocked(s);
  for (let t = 0; t < cost.length; t++) {
    const id = s.grid[t]!;
    const b = id ? c.byId.get(id) : undefined;
    cost[t] = land[t] ? -1 : b && !isOpenGate(b) ? STEP_COST + breakCost(b.pathHp, RAIDER) : STEP_COST;
  }
  fieldBuilds.count++;
  return cost;
}

/** M6: raiders whose target fell head back out: the goal is every wild edge tile (south, east, west, the pass). */
export function leaveField(s: SimState, from = -1): FlowField {
  const c = cacheOf(s);
  if (c.leave && covers(c.leave, from)) return c.leave;
  const v = valleyFor(s.seed);
  const goals: number[] = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if ((x === 0 || y === 0 || x === GRID - 1 || y === GRID - 1) && isWildEdge(v, x, y)) goals.push(tileIndex(x, y));
  c.leave = buildFlow(GRID, goals, raiderCosts(s, c), c.solid, from, atLeastFor(s, 'l', c.leave));
  remember(s, 'l', c.leave);
  return c.leave;
}

/**
 * The test ram also heads for the keep, but it can only break gates: open
 * ground and gates are passable, every other building is a wall to it.
 * It stops when it reaches the keep.
 */
export function ramField(s: SimState, from = -1): FlowField | null {
  const c = cacheOf(s);
  if (c.ram && covers(c.ram, from)) return c.ram;
  const keep = keepGoal(s);
  if (!keep) return null;
  const cost = new Float64Array(GRID * GRID);
  const land = landBlocked(s);
  for (let t = 0; t < cost.length; t++) {
    const id = s.grid[t]!;
    const b = id ? c.byId.get(id) : undefined;
    cost[t] = land[t] ? -1 : !b || isOpenGate(b) ? STEP_COST : b.kind === 'gate' ? STEP_COST + breakCost(b.pathHp, RAM) : b.kind === 'keep' ? STEP_COST : -1;

  }
  fieldBuilds.count++;
  c.ram = buildFlow(GRID, footprint(keep), cost, c.solid, from, atLeastFor(s, 'm', c.ram));
  remember(s, 'm', c.ram);
  return c.ram;
}

/** Villagers walk on open tiles and through gates to a target building, preferring roads. */
export function villagerField(s: SimState, target: Building, from = -1): FlowField {
  const c = cacheOf(s);
  const hit = c.villager.get(target.id);
  if (hit && covers(hit, from)) return hit;
  const key = `v${target.id}`;
  const fp = footprint(target);
  const f = walkField(s, c, fp, fp, from, atLeastFor(s, key, hit));
  remember(s, key, f);
  c.villager.delete(target.id);
  trimVillager(c);
  c.villager.set(target.id, f);
  return f;
}

/**
 * M5: villagers walking to a tile that isn't a building (a tree to fell). Same costs as
 * villagerField, cached beside those fields under the key -1 - tile.
 */
export function tileField(s: SimState, want: number, from = -1): FlowField {
  const c = cacheOf(s);
  const key = -1 - want;
  // 6c: a goal on water or a mountain is moved to the nearest walkable tile.
  const goal = walkableNear(s, want);
  const hit = c.villager.get(key);
  if (hit && covers(hit, from)) return hit;
  c.villager.delete(key);
  trimVillager(c);
  const f = walkField(s, c, [goal], [goal], from, atLeastFor(s, `t${want}`, hit));
  remember(s, `t${want}`, f);
  c.villager.set(key, f);
  return f;
}

/** Villagers walk on open ground, roads (cheaper) and gates; every other building blocks. */
function walkBase(s: SimState, c: Cache): NonNullable<Cache['walk']> {
  if (c.walk) return c.walk;
  const cost = new Float64Array(GRID * GRID);
  const solid = new Uint8Array(GRID * GRID);
  const road = roadMask(s);
  const land = landBlocked(s);
  for (let t = 0; t < cost.length; t++) {
    const id = s.grid[t]!;
    // 7i: villagers walk round a lamp post's foot, so its tile doesn't block their way.
    const kind = id === 0 ? null : c.byId.get(id)?.kind;
    const pass = !land[t] && (id === 0 || kind === 'gate' || kind === 'lamp');
    cost[t] = pass ? (road[t] ? roadStep(road[t]!) : STEP_COST) : -1;
    solid[t] = pass ? 0 : 1;
  }
  return (c.walk = { cost, solid, road, land });
}

/** A villager field to `goals`, with the `open` tiles (its own building) walkable while it is searched. */
function walkField(s: SimState, c: Cache, goals: readonly number[], open: readonly number[], from: number, atLeast: number): FlowField {
  const { cost, solid, road, land } = walkBase(s, c);
  const saved = open.map((t) => [cost[t]!, solid[t]!] as const);
  for (const t of open) {
    if (land[t]) continue;
    cost[t] = road[t] ? roadStep(road[t]!) : STEP_COST;
    solid[t] = 0;
  }
  const f = buildFlow(GRID, goals, cost, solid, from, atLeast, fenceCuts(s, NEIGHBOURS));
  open.forEach((t, i) => {
    cost[t] = saved[i]![0];
    solid[t] = saved[i]![1];
  });
  return f;
}

/**
 * 6c: at most VILLAGER_FIELDS cached villager and tile fields (oldest first out; a field is a
 * pure function of the state, so this only costs a rebuild). A 130-villager town walks to about
 * 150 places (homes, work, trees); fields keep only their window, about 0.3 MB each.
 */
const VILLAGER_FIELDS = 192;
function trimVillager(c: Cache): void {
  while (c.villager.size >= VILLAGER_FIELDS) c.villager.delete(c.villager.keys().next().value!);
}

/**
 * Binary min-heap of tile indices keyed by distance, on typed arrays that
 * are kept between builds (a rebuild allocates only the field it returns).
 * Each relaxation pushes once, so 8 per tile plus the goals is enough.
 */
export class MinHeap {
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
  peekKey(): number {
    return this.key[0]!;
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

/** 6c: one scratch distance grid per size, reset for each build. */
const scratch = new Map<number, Float64Array>();
function scratchFor(n: number): Float64Array {
  let a = scratch.get(n);
  if (!a) scratch.set(n, (a = new Float64Array(n)));
  return a.fill(UNREACHABLE);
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
