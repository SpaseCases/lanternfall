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
import { FIELD, BUILDINGS, GRID, PATH_REFRESH_TICKS, RAIDER, RAM, ROAD, STEP_COST, TICK_HZ, TILE } from './config.ts';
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
  /** 9l: the farthest a unit reading it was (any that covers() let read), for how far to search next time; 13: in tick `at`, and in the last tick before that it was read. */
  asked: Asked;
  /** 13: the tiles it leads to. */
  goals: readonly number[];
}
interface Asked { d: number; was: number; at: number }

/** 13: the tick being worked out, set by cacheOf (every field is asked for through it). Only a speed hint hangs on it. */
let now = 0;
function note(a: Asked, d: number): void {
  if (a.at !== now) {
    a.was = a.d;
    a.d = 0;
    a.at = now;
  }
  if (d > a.d) a.d = d;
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
const LIMIT_GROW = 1.1;
const LIMIT_SLACK = 6 * STEP_COST;

/**
 * 6c: can a unit on tile t read this field? Its tile and every neighbour it may look at
 * (pickAtWall) must be final: a neighbour it could step from onto t is at most
 * dist[t] + cost[t] × 1.4 away. A unit on a blocked tile (a villager at work inside a
 * building) reads only its open neighbours, so those must be final.
 */
export function covers(f: FlowField, t: number): boolean {
  if (f.limit === Infinity) return true;
  if (t < 0) return false;
  const c = f.cost[t]!;
  if (c >= 0) {
    const d = distAt(f, t) + 1.5 * c;
    if (d > f.limit) return false;
    note(f.asked, d);
    return true;
  }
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
/** The way back: the index of the opposite neighbour. */
const BACK = [1, 0, 3, 2, 7, 6, 5, 4];

/**
 * Builds a flow field on a w×w grid from a cost layer and goal tiles.
 * Pure arrays in, arrays out, so tools can time it at any grid size. `cut` (9b): steps over a fence.
 */
export function buildFlow(w: number, goals: readonly number[], cost: Float64Array, solid: Uint8Array, from = -1, atLeast = 0, cut: Uint8Array | null = null): FlowField {
  const n = w * w;
  // 6c: the search runs on a scratch grid; the field keeps only the window it reached.
  const pad = scratchFor(w);
  const { dist, dir } = pad;
  let x0 = w;
  let y0 = w;
  let x1 = -1;
  let y1 = -1;
  // 9l: tiles wait in buckets no wider than the cheapest step, so whatever is taken from one is final, in any order.
  const queue = queueFor(n * 8 + goals.length);
  for (const g of goals) {
    dist[g] = 0;
    queue.push(g, 0);
  }
  // 6c: with a walker's tile (from), stop once it (or, on a blocked tile, its open
  // neighbours) is settled, plus some room (covers()).
  const need = from < 0 ? [] : cost[from]! >= 0 ? [from] : openAround(w, from, cost);
  const room = from >= 0 && cost[from]! > 0 ? 1.5 * cost[from]! : 0;
  let left = need.length;
  let far = 0;
  let limit = Infinity;
  let past = false;
  // Integration: walking from a neighbour onto t costs cost[t] × step length.
  for (let t = queue.pop(); t >= 0; t = queue.pop()) {
    const d = queue.lastKey;
    if (d > limit) {
      past = true;
      if (queue.floor > limit) break;
      continue;
    }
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
    const cuts = cut === null ? 0 : cut[t]!;
    for (let k = 0; k < 8; k++) {
      const nx = tx + NDX[k]!;
      const ny = ty + NDY[k]!;
      if (nx < 0 || ny < 0 || nx >= w || ny >= w) continue;
      if (k >= 4 && (solid[ny * w + tx] || solid[ty * w + nx])) continue;
      const nb = ny * w + nx;
      const nd = d + c * NMUL[k]! + ((cuts >> k) & 1 ? FIELD.fence : 0);
      const was = dist[nb]!;
      if (nd < was) {
        dist[nb] = nd;
        dir[nb] = BACK[k]!;
        queue.push(nb, nd);
      } else if (nd === was && BACK[k]! < dir[nb]!) dir[nb] = BACK[k]!;
    }
  }
  // What to clear next time: the tiles taken out and those beside them (goals too, if it stopped before them).
  pad.y0 = Math.max(0, y0 - 1);
  pad.y1 = Math.min(w - 1, y1 + 1);
  for (const g of goals) {
    const y = (g - (g % w)) / w;
    if (y < pad.y0) pad.y0 = y;
    if (y > pad.y1) pad.y1 = y;
  }
  if (!past) limit = Infinity;
  if (limit === Infinity || x1 < 0) {
    x0 = 0;
    y0 = 0;
    x1 = w - 1;
    y1 = w - 1;
  }
  // Directions (9l: noted as each tile was reached): the neighbour with the lowest step cost plus
  // its distance, ties to the first in NEIGHBOURS.
  const ww = x1 - x0 + 1;
  const wh = y1 - y0 + 1;
  const next = new Int32Array(ww * wh).fill(-1);
  const keep = new Float64Array(ww * wh);
  for (let y = 0; y < wh; y++) {
    const row = (y + y0) * w + x0;
    keep.set(dist.subarray(row, row + ww), y * ww);
    for (let x = 0; x < ww; x++) {
      const d = keep[y * ww + x]!;
      if (d === 0 || d > limit || d >= UNREACHABLE) continue;
      const k = dir[row + x]!;
      next[y * ww + x] = row + x + NDY[k]! * w + NDX[k]!;
    }
  }
  return { w, cost, solid, x0, y0, ww, wh, dist: keep, next, limit, asked: { d: 0, was: 0, at: now }, goals };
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

/**
 * 13: how far from its goal a field is still what a new search would find, after the ground
 * changed: its limit if all of it is. `touched`: every changed tile and its eight neighbours (the
 * only tiles with a step that changed); `cost`, `solid` and `cut` as they are now. Where a touched
 * tile's distance or way on no longer follows from its neighbours', the field is wrong from there on
 * out; nearer than the nearest of those nothing can have changed. `goalCost`: what its own tiles
 * cost to cross while it is searched (they are open then), below 0 to leave them as they are.
 */
export function holdsTo(f: FlowField, cost: Float64Array, solid: Uint8Array, cut: Uint8Array | null, touched: Iterable<number>, goalCost: (t: number) => number): number {
  const { w, limit } = f;
  let to = limit;
  const shut = (t: number): boolean => solid[t] === 1 && !(distAt(f, t) === 0 && goalCost(t) >= 0);
  for (const t of touched) {
    const d = distAt(f, t);
    if (d === 0) continue;
    const tx = t % w;
    const ty = (t - tx) / w;
    let best = UNREACHABLE;
    let way = -1;
    for (let k = 0; k < 8; k++) {
      const x = tx + NDX[k]!;
      const y = ty + NDY[k]!;
      if (x < 0 || y < 0 || x >= w || y >= w) continue;
      const p = y * w + x;
      const dp = distAt(f, p);
      if (dp > limit || dp >= UNREACHABLE) continue;
      const own = dp === 0 ? goalCost(p) : -1;
      const c = own >= 0 ? own : cost[p]!;
      if (c < 0) continue;
      if (k >= 4 && (shut(ty * w + x) || shut(y * w + tx))) continue;
      const nd = dp + c * NMUL[k]! + (cut !== null && (cut[p]! >> BACK[k]!) & 1 ? FIELD.fence : 0);
      if (nd < best) {
        best = nd;
        way = p;
      }
    }
    if (d <= limit && d < UNREACHABLE) {
      if (best !== d || nextAt(f, t) !== way) to = Math.min(to, Math.min(best, d) - 0.01);
    } else if (best <= limit && best < UNREACHABLE) to = Math.min(to, best - 0.01);
  }
  return to;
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
  walk: { cost: Float64Array; solid: Uint8Array; road: Uint8Array; land: Uint8Array; cut: Uint8Array | null } | null;
  /** 13: the villager fields from before the ground last changed, and the layer they were searched on, until walkBase has sorted out which still hold. */
  before: { villager: Map<number, FlowField>; walk: NonNullable<Cache['walk']> } | null;
  /** Villager fields read roads too; they're dropped when roadRev moves. */
  roadRev: number;
}
const caches = new WeakMap<SimState, Cache>();
/**
 * 6c: how far each field's walkers were from its goal, kept across cache clears, so a rebuild covers
 * them at once instead of growing in steps. Only a speed hint: covered tiles are exact anyway.
 * 9l: the farthest that read the last one, not the farthest ever: a band at the walls is near.
 */
const reach = new WeakMap<SimState, Map<string, Asked>>();
function remember(s: SimState, key: string, f: FlowField): void {
  let m = reach.get(s);
  if (!m) reach.set(s, (m = new Map()));
  if (m.size > 4096) m.clear();
  m.set(key, f.asked);
}
/** The atLeast for a rebuild: a little past the last one's walkers, and twice a field that fell short. */
function atLeastFor(s: SimState, key: string, old: FlowField | null | undefined): number {
  const a = reach.get(s)?.get(key);
  // 13: where its walkers are now, not the farthest one since it was built.
  const last = a ? Math.max(a.d, a.was) : 0;
  return Math.max(last && last * LIMIT_GROW + LIMIT_SLACK, old && old.limit !== Infinity ? old.limit * 2 : 0);
}
/** Field builds since load, for tools that time them. */
export const fieldBuilds = { count: 0 };

/** What a cache leaves to the next one, or, if nobody walked since it was made, what it was left itself. */
function leftBy(c: Cache | undefined): Cache['before'] {
  return !c ? null : c.walk ? { villager: c.villager, walk: c.walk } : c.before;
}

function cacheOf(s: SimState): Cache {
  now = s.tick;
  let c = caches.get(s);
  if (!c || c.gridRev !== s.gridRev) {
    const solid = landBlocked(s).slice();
    const byId = new Map(s.buildings.map((b) => [b.id, b]));
    // 7c: an open gate is open ground to everyone.
    const grid = s.grid;
    for (let t = 0; t < solid.length; t++) if (grid[t] !== 0 && !isOpenGate(byId.get(grid[t]!))) solid[t] = 1;
    c = { gridRev: s.gridRev, pathRev: s.pathRev, byId, solid, raider: null, ram: null, raiderTo: new Map(), leave: null, villager: new Map(), walk: null, before: leftBy(c), roadRev: s.roadRev };
    caches.set(s, c);
  } else if (c.pathRev !== s.pathRev) {
    c.pathRev = s.pathRev;
    c.raider = null;
    c.ram = null;
    c.raiderTo = new Map();
  }
  if (c.roadRev !== s.roadRev) {
    c.roadRev = s.roadRev;
    c.before = leftBy(c);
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

/** `sound`: buildings as strong as their kind starts out, whatever has happened to them. */
function raiderCosts(s: SimState, c: Cache, sound = false): Float64Array {
  const cost = new Float64Array(GRID * GRID);
  const land = landBlocked(s);
  const grid = s.grid;
  for (let t = 0; t < cost.length; t++) {
    if (land[t]) {
      cost[t] = -1;
      continue;
    }
    const id = grid[t]!;
    if (id === 0) {
      cost[t] = STEP_COST;
      continue;
    }
    const b = c.byId.get(id);
    cost[t] = b && !isOpenGate(b) ? STEP_COST + breakCost(sound ? BUILDINGS[b.kind].hp : b.pathHp, RAIDER) : STEP_COST;
  }
  fieldBuilds.count++;
  return cost;
}

/**
 * M6: raiders whose target fell head back out: the goal is every wild edge tile (south, east, west, the pass).
 * 9l: it always covers the whole map, so it leaves out what each building has suffered and is searched again only when one comes or goes.
 */
export function leaveField(s: SimState, from = -1): FlowField {
  const c = cacheOf(s);
  if (c.leave && covers(c.leave, from)) return c.leave;
  const v = valleyFor(s.seed);
  const goals: number[] = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if ((x === 0 || y === 0 || x === GRID - 1 || y === GRID - 1) && isWildEdge(v, x, y)) goals.push(tileIndex(x, y));
  c.leave = buildFlow(GRID, goals, raiderCosts(s, c, true), c.solid, from, atLeastFor(s, 'l', c.leave));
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
  walkBase(s, c);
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
  walkBase(s, c);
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
  const grid = s.grid;
  for (let t = 0; t < cost.length; t++) {
    const id = grid[t]!;
    if (id === 0) {
      // 13: open country, nearly all of it.
      if (land[t]) (cost[t] = -1), (solid[t] = 1);
      else cost[t] = road[t] ? roadStep(road[t]!) : STEP_COST;
      continue;
    }
    // 7i: villagers walk round a lamp post's foot, so its tile doesn't block their way.
    const kind = c.byId.get(id)?.kind;
    const pass = !land[t] && (kind === 'gate' || kind === 'lamp');
    cost[t] = pass ? (road[t] ? roadStep(road[t]!) : STEP_COST) : -1;
    solid[t] = pass ? 0 : 1;
  }
  c.walk = { cost, solid, road, land, cut: fenceCuts(s, NEIGHBOURS) };
  if (c.before) carryOver(s, c, c.walk, c.before);
  c.before = null;
  return c.walk;
}

const NO_CUTS = new Uint8Array(GRID * GRID);
/** 13: past this many changed tiles (a new land, a stronghold down), every field is searched again. */
const CARRY_MOST = 600;
/**
 * 13: when the ground changes, keeps the villager fields as far out as the change didn't touch them. They used to be
 * dropped, and every walker's field was searched again in one tick (10-17 ms in a big town). A kept
 * field reads the same as a new one, so nothing in the game changes.
 */
function carryOver(s: SimState, c: Cache, walk: NonNullable<Cache['walk']>, before: NonNullable<Cache['before']>): void {
  const old = before.walk;
  const { cost, solid, cut } = walk;
  const touched = new Set<number>();
  let changed = 0;
  const c0 = old.cost, k1 = cut ?? NO_CUTS, k0 = old.cut ?? NO_CUTS;
  for (let t = 0; t < cost.length; t++) {
    // (`solid` goes with the cost: 1 where it is below 0.)
    if (cost[t] === c0[t] && k1[t] === k0[t]) continue;
    if (++changed > CARRY_MOST) return;
    const tx = t % GRID;
    const ty = (t - tx) / GRID;
    for (let y = Math.max(0, ty - 1); y <= Math.min(GRID - 1, ty + 1); y++) for (let x = Math.max(0, tx - 1); x <= Math.min(GRID - 1, tx + 1); x++) touched.add(y * GRID + x);
  }
  const goalCost = (t: number): number => (walk.land[t] ? -1 : walk.road[t] ? roadStep(walk.road[t]!) : STEP_COST);
  for (const [key, f] of before.villager) {
    if (key >= 0) {
      // Gone, or standing on other tiles.
      const b = c.byId.get(key);
      if (!b) continue;
      const fp = footprint(b);
      if (fp.length !== f.goals.length || fp.some((t, i) => t !== f.goals[i])) continue;
    } else if (walkableNear(s, -1 - key) !== f.goals[0]) continue;
    f.limit = holdsTo(f, cost, solid, cut, touched, goalCost);
    if (f.limit <= 0) continue;
    f.cost = cost;
    f.solid = solid;
    c.villager.set(key, f);
  }
}

/** A villager field to `goals`, with the `open` tiles (its own building) walkable while it is searched. */
function walkField(s: SimState, c: Cache, goals: readonly number[], open: readonly number[], from: number, atLeast: number): FlowField {
  const { cost, solid, road, land, cut } = walkBase(s, c);
  const saved = open.map((t) => [cost[t]!, solid[t]!] as const);
  for (const t of open) {
    if (land[t]) continue;
    cost[t] = road[t] ? roadStep(road[t]!) : STEP_COST;
    solid[t] = 0;
  }
  const f = buildFlow(GRID, goals, cost, solid, from, atLeast, cut);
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

/** Binary min-heap of tile indices keyed by distance, on typed arrays (the land generator's; paths use Buckets). */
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

/**
 * 9l: tile indices waiting in buckets by distance (a list in each, newest first), on typed arrays that
 * are kept between builds. A bucket is `width` wide; what's in one comes out in any order. Each
 * relaxation pushes once, so 8 per tile plus the goals is enough.
 */
class Buckets {
  private tile: Int32Array;
  private key: Float64Array;
  private after: Int32Array;
  private head = new Int32Array(4096).fill(-1);
  private size = 0;
  private at = 0;
  private top = -1;
  private width = 1;
  lastKey = 0;
  readonly cap: number;
  constructor(cap: number) {
    this.cap = cap;
    this.tile = new Int32Array(cap);
    this.key = new Float64Array(cap);
    this.after = new Int32Array(cap);
  }
  reset(width: number): void {
    this.head.fill(-1, 0, this.top + 1);
    this.size = this.at = 0;
    this.top = -1;
    this.width = width;
  }
  /** Where the bucket being emptied begins. */
  get floor(): number {
    return this.at * this.width;
  }
  push(t: number, key: number): void {
    const b = Math.floor(key / this.width), i = this.size++;
    if (b >= this.head.length) {
      const more = new Int32Array(Math.max(b + 1, this.head.length * 2)).fill(-1);
      more.set(this.head);
      this.head = more;
    }
    this.tile[i] = t;
    this.key[i] = key;
    this.after[i] = this.head[b]!;
    this.head[b] = i;
    if (b > this.top) this.top = b;
  }
  /** The next tile, its distance in lastKey; -1 when none is left. */
  pop(): number {
    while (this.at <= this.top) {
      const i = this.head[this.at]!;
      if (i < 0) {
        this.at++;
        continue;
      }
      this.head[this.at] = this.after[i]!;
      this.lastKey = this.key[i]!;
      return this.tile[i]!;
    }
    return -1;
  }
}

/** 6c: one scratch grid of distances (and 9l: ways back) per size; before each build the rows y0 to y1 the last one touched are reset. */
interface Scratch { dist: Float64Array; dir: Uint8Array; y0: number; y1: number }
const scratch = new Map<number, Scratch>();
function scratchFor(w: number): Scratch {
  let a = scratch.get(w);
  if (!a) scratch.set(w, (a = { dist: new Float64Array(w * w), dir: new Uint8Array(w * w), y0: 0, y1: w - 1 }));
  a.dist.fill(UNREACHABLE, a.y0 * w, (a.y1 + 1) * w);
  // Until this build says what it touched, all of it.
  a.y0 = 0;
  a.y1 = w - 1;
  return a;
}

/** 9l: the cheapest step in the game, and so how wide a bucket may be (a hair less, for rounding). */
const BUCKET = Math.min(STEP_COST, ROAD.stepCost, ROAD.cobbleStepCost) * 0.99;
let buckets: Buckets | null = null;
function queueFor(cap: number): Buckets {
  if (!buckets || buckets.cap < cap) buckets = new Buckets(cap);
  buckets.reset(BUCKET);
  return buckets;
}
