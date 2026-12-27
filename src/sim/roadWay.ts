// 17: which way a road goes, and which roads count (owner, 2026-12-25 and 27). Two clicks lay the
// shortest way between them, side to side, round buildings, water and cliffs, and through a wall by
// a gate. A road counts when it reaches the main building. A building near such a road lays the
// missing piece itself. All of it is worked out from the state (nothing is saved): the ghost and the
// command read the same functions, so what is shown is what is laid.

import { BUILDINGS, GRID, ROAD, ROADLESS, type BuildableKind } from './config.ts';
import { landBlocked } from './field.ts';
import { buildingAt, inGrid, keepOf, lampAt, tileIndex } from './grid.ts';
import { COBBLE, layRoad, roadMask } from './roads.ts';
import type { Building, SimState } from './types.ts';
import { DEFENCE } from './walls.ts';
import { keptFromRoad } from './waiting.ts';
import { isLaid } from './yards.ts';

export type Tile = [number, number];

/** The four ways a road goes on: east, south, west, north (a tie takes the first). */
const DX = [1, 0, -1, 0] as const;
const DY = [0, 1, 0, -1] as const;

/** Can road lie on tile t: open ground or a lamp post's (it gives way), dry, no cliff, and no field, graveyard or pasture. */
function roadable(s: SimState, land: Uint8Array, t: number): boolean {
  if (land[t]) return false;
  if (s.grid[t] !== 0 && lampAt(s, t % GRID, Math.floor(t / GRID)) === null) return false;
  return !isLaid(s, t) && !keptFromRoad(s, t); // 18: nor where a site waits
}

// ---- Between two clicks ----

/** What a way costs, so that the shortest wins, then the one with fewest corners, then the one that uses the roads there are. */
const COST = { tile: 1000, corner: 5, fresh: 2, pave: 1, gate: 6000, rubble: 4000 };
/** The search gives up after this many steps (a way further round than anyone would lay in one piece). */
const TRIES = 24_000;

export interface Way {
  /** Every tile of the way, from the first click to the second, with the walls it goes through. */
  path: Tile[];
  /** The tiles it lays (or paves). */
  lay: Tile[];
  /** The walls it makes gates of. */
  gates: Tile[];
  /** Where it ends, and the next piece starts. */
  end: Tile;
  /** It stops short of the second click for want of this. */
  short: 'stone' | 'wood' | null;
  /** How many tiles there would be to lay with stone and wood enough. */
  want: number;
}

// The search's scratch: a cost and where it came from for each tile and each way of coming onto it.
let cost: Int32Array | null = null;
let seen: Int32Array | null = null;
let from: Uint8Array | null = null;
let round = 0;

/** The tiles a click on (x, y) means: itself, or all round the building that stands there. */
function ends(s: SimState, land: Uint8Array, x: number, y: number): number[] {
  if (!inGrid(x, y)) return [];
  const b = buildingAt(s, x, y);
  if (!b || b.kind === 'lamp') return roadable(s, land, tileIndex(x, y)) ? [tileIndex(x, y)] : [];
  return sides(b.x, b.y, BUILDINGS[b.kind].size).filter(([tx, ty]) => roadable(s, land, tileIndex(tx, ty))).map(([tx, ty]) => tileIndex(tx, ty));
}

/** The tiles along a footprint's sides (no corners): south (the camera's side), east, west, north, each with the turn that faces it. */
function sides(x: number, y: number, size: number): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let i = 0; i < size; i++) out.push([x + i, y + size, 0]);
  for (let i = 0; i < size; i++) out.push([x + size, y + i, 1]);
  for (let i = 0; i < size; i++) out.push([x - 1, y + i, 3]);
  for (let i = 0; i < size; i++) out.push([x + i, y - 1, 2]);
  return out.filter(([tx, ty]) => inGrid(tx, ty));
}

/** The shortest way for a road from one tile to another, or null: none there, or too far round. `gate` says where it may go through a wall. */
function findWay(s: SimState, x0: number, y0: number, x1: number, y1: number, cobble: boolean, gate: (x: number, y: number) => boolean): Tile[] | null {
  const land = landBlocked(s);
  const starts = ends(s, land, x0, y0);
  const goals = new Set(ends(s, land, x1, y1));
  if (!starts.length || !goals.size) return null;
  const N = GRID * GRID;
  cost ??= new Int32Array(N * 4);
  seen ??= new Int32Array(N * 4);
  from ??= new Uint8Array(N * 4);
  round++;
  let gx0 = GRID, gx1 = 0, gy0 = GRID, gy1 = 0;
  for (const t of goals) {
    gx0 = Math.min(gx0, t % GRID);
    gx1 = Math.max(gx1, t % GRID);
    gy0 = Math.min(gy0, Math.floor(t / GRID));
    gy1 = Math.max(gy1, Math.floor(t / GRID));
  }
  const roads = roadMask(s);
  const rubble = new Set<number>();
  for (const r of s.ruins) for (let j = 0; j < BUILDINGS[r.kind].size; j++) for (let i = 0; i < BUILDINGS[r.kind].size; i++) rubble.add(tileIndex(r.x + i, r.y + j));
  /** At least what is left from a tile, coming onto it in direction d. */
  const left = (x: number, y: number, d: number): number => {
    const dx = x < gx0 ? gx0 - x : x > gx1 ? gx1 - x : 0;
    const dy = y < gy0 ? gy0 - y : y > gy1 ? gy1 - y : 0;
    const on = dx * DX[d]! > 0 || dy * DY[d]! > 0;
    return (Math.abs(dx) + Math.abs(dy)) * (COST.tile + COST.fresh) + (dx && dy ? COST.corner : 0) + (dx || dy ? (on ? 0 : COST.corner) : 0);
  };
  const work = (t: number): number => (roads[t] === 0 ? COST.fresh + (rubble.has(t) ? COST.rubble : 0) : cobble && roads[t] !== COBBLE ? COST.pave : 0);
  const heap = new Heap();
  const push = (t: number, d: number, g: number, back: number): void => {
    const n = t * 4 + d;
    if (seen![n] === round && cost![n]! <= g) return;
    seen![n] = round;
    cost![n] = g;
    from![n] = back;
    heap.push(g + left(t % GRID, Math.floor(t / GRID), d), g, n);
  };
  for (const t of starts) for (let d = 0; d < 4; d++) push(t, d, work(t), 255);
  const defence = (x: number, y: number): boolean => inGrid(x, y) && DEFENCE.has(buildingAt(s, x, y)?.kind ?? 'house');
  for (let i = 0; i < TRIES && heap.size; i++) {
    const n = heap.pop();
    const g = cost[n]!;
    if (heap.lastG !== g) continue; // a better way onto it was found since
    const t = n >> 2;
    const d = n & 3;
    if (goals.has(t)) return trace(n);
    const x = t % GRID;
    const y = Math.floor(t / GRID);
    const walled = defence(x, y); // in a gateway: straight on only
    for (let e = 0; e < 4; e++) {
      if (from[n] !== 255 && (e ^ 2) === d) continue; // never back the way it came
      if (walled && e !== d) continue;
      const nx = x + DX[e]!;
      const ny = y + DY[e]!;
      if (!inGrid(nx, ny)) continue;
      const m = tileIndex(nx, ny);
      const step = g + COST.tile + (e === d ? 0 : COST.corner);
      if (roadable(s, land, m)) {
        push(m, e, step + work(m), d);
        continue;
      }
      // Straight through a gate, or a wall that can be made one, onto open ground beyond.
      const b = walled ? null : buildingAt(s, nx, ny);
      if (!b || (b.kind !== 'gate' && b.kind !== 'wall')) continue;
      const bx = nx + DX[e]!;
      const by = ny + DY[e]!;
      if (!inGrid(bx, by) || !roadable(s, land, tileIndex(bx, by))) continue;
      if (b.kind === 'wall' && !gate(nx, ny)) continue;
      push(m, e, step + (b.kind === 'wall' ? COST.gate : 0), d);
    }
  }
  return null;
}

/** The way back from where the search ended, first tile first. */
function trace(n: number): Tile[] {
  const out: Tile[] = [];
  for (;;) {
    let t = n >> 2;
    const d = n & 3;
    out.push([t % GRID, Math.floor(t / GRID)]);
    const back = from![n]!;
    if (back === 255) break;
    t -= DX[d]! + DY[d]! * GRID;
    n = t * 4 + back;
  }
  return out.reverse();
}

/** A small binary heap: least total first, then the furthest along, then the lowest tile, so every machine finds the same way. */
class Heap {
  size = 0;
  lastG = 0;
  private f: number[] = [];
  private g: number[] = [];
  private n: number[] = [];

  private before(a: number, b: number): boolean {
    if (this.f[a] !== this.f[b]) return this.f[a]! < this.f[b]!;
    if (this.g[a] !== this.g[b]) return this.g[a]! > this.g[b]!;
    return this.n[a]! < this.n[b]!;
  }

  private swap(a: number, b: number): void {
    for (const q of [this.f, this.g, this.n]) {
      const v = q[a]!;
      q[a] = q[b]!;
      q[b] = v;
    }
  }

  push(f: number, g: number, n: number): void {
    let i = this.size++;
    this.f[i] = f;
    this.g[i] = g;
    this.n[i] = n;
    while (i > 0 && this.before(i, (i - 1) >> 1)) {
      this.swap(i, (i - 1) >> 1);
      i = (i - 1) >> 1;
    }
  }

  pop(): number {
    const top = this.n[0]!;
    this.lastG = this.g[0]!;
    const last = --this.size;
    this.swap(0, last);
    for (let i = 0; ; ) {
      let c = 2 * i + 1;
      if (c >= last) break;
      if (c + 1 < last && this.before(c + 1, c)) c++;
      if (!this.before(c, i)) break;
      this.swap(i, c);
      i = c;
    }
    return top;
  }
}

/** Nowhere: a road never makes a gate by itself. */
const NO_GATE = (): boolean => false;

/**
 * What a road from (x0, y0) to (x1, y1) would do, or null if there is no way. It goes as far as the
 * stone for its cobbles and the wood for its gates last.
 */
export function roadWay(s: SimState, x0: number, y0: number, x1: number, y1: number, cobble = false, gate: (x: number, y: number) => boolean = NO_GATE): Way | null {
  const path = findWay(s, x0, y0, x1, y1, cobble, gate);
  if (!path) return null;
  const mask = roadMask(s);
  const way: Way = { path: [], lay: [], gates: [], end: path[0]!, short: null, want: 0 };
  let stone = Math.floor(s.stone / ROAD.cobbleStone);
  let wood = Math.floor(s.wood / BUILDINGS.gate.wood);
  for (const at of path) {
    const t = tileIndex(at[0], at[1]);
    const b = buildingAt(s, at[0], at[1]);
    const fresh = b?.kind !== 'wall' && b?.kind !== 'gate' && (cobble ? mask[t] !== COBBLE : mask[t] === 0);
    if (fresh) way.want++;
    if (way.short) continue; // only counting now
    if (b?.kind === 'wall') {
      if (wood-- <= 0) way.short = 'wood';
      else way.gates.push(at);
    } else if (fresh) {
      if (cobble && stone-- <= 0) way.short = 'stone';
      else way.lay.push(at);
    }
    if (way.short) continue;
    way.path.push(at);
    if (b?.kind !== 'wall' && b?.kind !== 'gate') way.end = at;
  }
  return way;
}

/** The tiles a road between two tiles would lay (or pave), going through no wall. */
export const roadPlan = (s: SimState, x0: number, y0: number, x1: number, y1: number, cobble = false): Tile[] => roadWay(s, x0, y0, x1, y1, cobble)?.lay ?? [];

/** Lays a road between two tiles, through no wall; how many tiles were laid. (The player's command, with its gates and its words, is `buildRoadAcross` in build.ts.) */
export const buildRoad = (s: SimState, x0: number, y0: number, x1: number, y1: number, cobble = false): number => layRoad(s, roadPlan(s, x0, y0, x1, y1, cobble), cobble);

// ---- Which roads count ----

/** A cache for what hangs on the roads and on what stands (each change of either raises its count). */
function perTown<T>(work: (s: SimState) => T): (s: SimState) => T {
  const had = new WeakMap<SimState, { key: string; v: T }>();
  return (s) => {
    const key = `${s.roadRev}|${s.gridRev}|${s.roads.length}|${s.ruins.length}`;
    let h = had.get(s);
    if (!h || h.key !== key) had.set(s, (h = { key, v: work(s) }));
    return h.v;
  };
}

/**
 * 1 on every road tile and gate that reaches the main building. A corner joins two road tiles, so
 * the slanted roads of older towns hold; a gate carries the road, open, shut or fallen.
 */
export const joined = perTown((s): Uint8Array => {
  const out = new Uint8Array(GRID * GRID);
  const k = keepOf(s);
  if (!k) return out;
  const mask = roadMask(s);
  const gates = new Set<number>();
  for (const b of s.buildings) if (b.kind === 'gate') gates.add(tileIndex(b.x, b.y));
  for (const r of s.ruins) if (r.kind === 'gate') gates.add(tileIndex(r.x, r.y));
  const list: number[] = [];
  const take = (t: number): void => {
    if (out[t] || (mask[t] === 0 && !gates.has(t))) return;
    out[t] = 1;
    list.push(t);
  };
  const size = BUILDINGS.keep.size;
  for (let y = k.y - 1; y <= k.y + size; y++) for (let x = k.x - 1; x <= k.x + size; x++) if (inGrid(x, y) && mask[tileIndex(x, y)]) take(tileIndex(x, y));
  const open = (x: number, y: number): boolean => s.grid[tileIndex(x, y)] === 0;
  for (let i = 0; i < list.length; i++) {
    const t = list[i]!;
    const x = t % GRID;
    const y = Math.floor(t / GRID);
    for (let d = 0; d < 4; d++) if (inGrid(x + DX[d]!, y + DY[d]!)) take(t + DX[d]! + DY[d]! * GRID);
    if (mask[t] === 0) continue; // a gate has no corners
    for (const [dx, dy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
      // Not between two buildings that touch: nobody walks through there.
      if (inGrid(x + dx, y + dy) && mask[tileIndex(x + dx, y + dy)] && (open(x + dx, y) || open(x, y + dy))) take(tileIndex(x + dx, y + dy));
    }
  }
  return out;
});

/** Whether a road that reaches the main building runs along a side of this footprint (a corner doesn't count). */
export function besideJoined(s: SimState, x: number, y: number, size: number): boolean {
  const j = joined(s);
  const mask = roadMask(s);
  return sides(x, y, size).some(([tx, ty]) => j[tileIndex(tx, ty)] !== 0 && mask[tileIndex(tx, ty)] !== 0);
}

/** Would road on these tiles reach the main building (they touch it, or a road that does)? */
export function reachesTown(s: SimState, path: readonly Tile[]): boolean {
  const j = joined(s);
  const k = keepOf(s);
  const mask = roadMask(s);
  const size = BUILDINGS.keep.size;
  return path.some(([x, y]) => {
    if (k && x >= k.x - 1 && x <= k.x + size && y >= k.y - 1 && y <= k.y + size) return true;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const t = inGrid(x + dx, y + dy) ? tileIndex(x + dx, y + dy) : -1;
      if (t >= 0 && j[t] && (!dx || !dy || mask[t])) return true; // a gate has no corners
    }
    return false;
  });
}

/** 17: a building whose road no longer reaches the main building. It keeps working; the game only says so. */
export const cutOff = (s: SimState, b: Building): boolean => s.territory && b.kind !== 'keep' && !ROADLESS.has(b.kind as BuildableKind) && !besideJoined(s, b.x, b.y, BUILDINGS[b.kind].size);

// ---- The piece a building lays itself ----

interface Reach {
  /** New road tiles from the roads that count to this one, itself too; NONE if there is no way (or it is past the limit). */
  far: Uint16Array;
  /** The order the tiles were reached in, so the way back always leads on. */
  turn: Int32Array;
}
const NONE = 0xffff;

/** Is tile t nothing new to lay: a road of any kind, or a gate? */
const laidAlready = (s: SimState, t: number): boolean => roadMask(s)[t] !== 0 || (s.grid[t] !== 0 && buildingAt(s, t % GRID, Math.floor(t / GRID))?.kind === 'gate');

/** How far every tile near the joined roads is from them, in new road tiles; loose roads and gates on the way are free. */
const reachUpTo = (max: number): ((s: SimState) => Reach) =>
  perTown((s) => {
    const far = new Uint16Array(GRID * GRID).fill(NONE);
    const turn = new Int32Array(GRID * GRID);
    const j = joined(s);
    const land = landBlocked(s);
    const rubble = new Set<number>();
    for (const r of s.ruins) for (let y = 0; y < BUILDINGS[r.kind].size; y++) for (let x = 0; x < BUILDINGS[r.kind].size; x++) rubble.add(tileIndex(r.x + x, r.y + y));
    let now: number[] = [];
    let next: number[] = [];
    let order = 0;
    const onto = (t: number, d: number): void => {
      const free = j[t] !== 0 || laidAlready(s, t);
      const n = d + (free ? 0 : 1);
      if (far[t]! <= n || n > max) return;
      if (!free && (rubble.has(t) || !roadable(s, land, t))) return;
      far[t] = n;
      (free ? now : next).push(t);
    };
    for (let t = 0; t < j.length; t++) if (j[t]) onto(t, 0);
    const k = keepOf(s);
    if (k) for (const [x, y] of sides(k.x, k.y, BUILDINGS.keep.size)) onto(tileIndex(x, y), 0);
    for (let d = 0; now.length || next.length; d++) {
      for (let i = 0; i < now.length; i++) {
        const t = now[i]!;
        if (far[t] !== d || turn[t]) continue;
        turn[t] = ++order;
        const x = t % GRID;
        const y = Math.floor(t / GRID);
        for (let e = 0; e < 4; e++) if (inGrid(x + DX[e]!, y + DY[e]!)) onto(t + DX[e]! + DY[e]! * GRID, d);
      }
      now = next;
      next = [];
    }
    return { far, turn };
  });
const nearReach = reachUpTo(ROAD.ownPiece);
const farReach = reachUpTo(NONE - 1);

export interface Piece {
  /** The new tiles, from the building to the road it joins. */
  lay: Tile[];
  /** The whole way, loose road and gates on it too. */
  path: Tile[];
  /** The turn that puts the door on it. */
  turn: number;
}

/**
 * The road missing between a footprint and the nearest road that counts: the fewest new tiles, going
 * straight where it can. Null if there is no way, or none within ROAD.ownPiece tiles (`any`: at any
 * distance, for the bot).
 */
export function missingPiece(s: SimState, x: number, y: number, size: number, any = false): Piece | null {
  const { far, turn } = (any ? farReach : nearReach)(s);
  /** The tile the way goes on to from t, straight on (d) if it can. */
  const on = (t: number, d: number): number => {
    const left = far[t]!;
    const own = left - (laidAlready(s, t) ? 0 : 1);
    let best = -1;
    for (const e of [d, 0, 1, 2, 3]) {
      const nx = (t % GRID) + DX[e]!;
      const ny = Math.floor(t / GRID) + DY[e]!;
      if (best >= 0 || !inGrid(nx, ny)) continue;
      const n = tileIndex(nx, ny);
      if (far[n]! <= left && far[n] === own && turn[n]! < turn[t]! && turn[n]! > 0) best = e;
    }
    return best;
  };
  const OUT = [1, 0, 3, 2] as const; // the direction out of the side a turn faces
  let at: [number, number, number] | null = null;
  let score = Infinity;
  for (const side of sides(x, y, size)) {
    const t = tileIndex(side[0], side[1]);
    if (far[t] === NONE || buildingAt(s, side[0], side[1])?.kind === 'gate') continue;
    // The fewest tiles; then the way that leaves the wall straight.
    const v = far[t]! * 2 + (far[t]! > 1 && on(t, OUT[side[2]]!) !== OUT[side[2]] ? 1 : 0);
    if (v < score) {
      score = v;
      at = side;
    }
  }
  if (!at) return null;
  const j = joined(s);
  const out: Piece = { lay: [], path: [], turn: at[2] };
  let t = tileIndex(at[0], at[1]);
  let d: number = OUT[at[2]]!;
  for (;;) {
    const p: Tile = [t % GRID, Math.floor(t / GRID)];
    out.path.push(p);
    if (j[t]) break;
    if (!laidAlready(s, t)) out.lay.push(p);
    d = on(t, d);
    if (d < 0) break; // beside the main building
    t += DX[d]! + DY[d]! * GRID;
  }
  return out;
}

/**
 * The turn that puts a building's door on its road: the side with the most road that reaches the
 * main building (a tie goes to the south side, then east, west, north), or the end of the piece it
 * lays itself. Undefined where there is neither.
 */
export function doorTurn(s: SimState, x: number, y: number, size: number): number | undefined {
  const j = joined(s);
  const mask = roadMask(s);
  const n = [0, 0, 0, 0];
  for (const [tx, ty, turn] of sides(x, y, size)) if (j[tileIndex(tx, ty)] && mask[tileIndex(tx, ty)]) n[turn]!++;
  const most = Math.max(...n);
  if (most > 0) return ([0, 1, 3, 2] as const).find((t) => n[t] === most);
  return missingPiece(s, x, y, size)?.turn;
}
