// 7m: stair towers standing in the town: which way each one's stairs are turned, where its door is and
// which sides open onto a wall walk (all from what stands beside it), and how men move inside. The
// shape itself is stairTower.ts. The drawing reads `stairPlan` too, so an opening that's drawn is one
// men can use. A unit inside carries the tower's id (`tw`) and its height over the tower's floor (`h`).
// Pure: no DOM, no clock, no trig.

import { DT, GRID, TILE } from './config.ts';
import { buildingById, landBlocked } from './field.ts';
import { buildingAt, inGrid, keepOf, tileIndex } from './grid.ts';
import {
  BODY, clear, closedSlots, DOOR_W, FLOOR, floorFrom, floorsAt, OUT, outOf, pushOut, quarter, RAILS, ROOF, ROOF_POSTS, route, SLOTS, wallsOf,
  type Port, type Solid,
} from './stairTower.ts';
import type { Building, SimState, Unit, UnitInput } from './types.ts';

/** The tile outside each slot, from the tower's own first tile. */
export const SLOT_TILE: readonly (readonly [number, number])[] = [[0, -1], [1, -1], [2, 0], [2, 1], [1, 2], [0, 2], [-1, 1], [-1, 0]];
/** The four tiles off its corners: the slots a diagonal wall can come in by (east or west side first), and the tiles between. */
const CORNERS: readonly (readonly [number, number, number, number])[] = [[-1, -1, 7, 0], [2, -1, 2, 1], [2, 2, 3, 4], [-1, 2, 6, 5]];

/** Something of the town wall's against the tower: at which slot, on which tile, and how far to the side that tile's middle lies (tiles, clockwise; 0 = straight out). */
export interface Join {
  slot: number;
  tile: number;
  side: -1 | 0 | 1;
  /** A finished stone wall: the slot is a doorway onto its walk. */
  open: boolean;
  /** Stone (finished or not): it wants a doorway. */
  stone: boolean;
  /** A wall running past this side meets both its slots: one doorway does, and this is the other. */
  spare?: boolean;
}

export interface StairPlan {
  turn: number;
  /** The door's slot (as the world sees it) and the tile outside it, or -1. */
  door: number;
  doorTile: number;
  joins: Join[];
  /** The joins with a doorway. */
  walks: Join[];
  /** No turn of the stairs leaves every stone wall its doorway. */
  crowded: boolean;
}

/** Can a man stand on the ground at (x, y): open or only a lamp post, not river or mountain? */
export function openGround(s: SimState, x: number, y: number): boolean {
  if (!inGrid(x, y)) return false;
  const t = tileIndex(x, y);
  if (landBlocked(s)[t]) return false;
  const id = s.grid[t]!;
  return !id || buildingById(s, id)?.kind === 'lamp';
}

/** What of the town's walls touches a stair tower at (x, y). A wall that only meets a corner comes in by the side beside it. */
export function joinsAt(at: (x: number, y: number) => Pick<Building, 'kind' | 'grade' | 'work'> | null | undefined, x: number, y: number): Join[] {
  const out: Join[] = [];
  const walled = (dx: number, dy: number): Pick<Building, 'kind' | 'grade' | 'work'> | null => {
    const b = at(x + dx, y + dy);
    return b && (b.kind === 'wall' || b.kind === 'gate' || b.kind === 'tower') ? b : null;
  };
  const add = (slot: number, dx: number, dy: number, side: -1 | 0 | 1): void => {
    const b = walled(dx, dy)!;
    const stone = b.kind === 'wall' && b.grade === 1;
    out.push({ slot, tile: tileIndex(x + dx, y + dy), side, stone, open: stone && b.work === 0 });
  };
  SLOT_TILE.forEach(([dx, dy], k) => void (walled(dx, dy) && add(k, dx, dy, 0)));
  for (const [dx, dy, a, b] of CORNERS) {
    if (!walled(dx, dy) || walled(...SLOT_TILE[a]!) || walled(...SLOT_TILE[b]!)) continue;
    const slot = !at(x + SLOT_TILE[a]![0], y + SLOT_TILE[a]![1]) ? a : b;
    // Odd slots are the second on their side going clockwise, so the corner past them is one further on.
    add(slot, dx, dy, slot % 2 ? 1 : -1);
  }
  return out;
}

/** The plan of a stair tower at (x, y); `turn` is kept while it still serves. */
export function planAt(s: SimState, x: number, y: number, turn = -1): StairPlan {
  const joins = joinsAt((a, b) => (inGrid(a, b) && s.grid[tileIndex(a, b)] ? buildingById(s, s.grid[tileIndex(a, b)]!) : null), x, y);
  const keep = keepOf(s);
  const [kx, ky] = keep ? [keep.x + 1.5, keep.y + 1.5] : [GRID / 2, GRID / 2];
  const doorOf = (q: number): { slot: number; d: number } => {
    const shut = closedSlots(q);
    let best = -1;
    let bd = Infinity;
    for (let k = 0; k < 8; k++) {
      if (shut.includes(k) || joins.some((j) => j.slot === k)) continue;
      const [dx, dy] = SLOT_TILE[k]!;
      if (!openGround(s, x + dx, y + dy)) continue;
      const d = (x + dx + 0.5 - kx) ** 2 + (y + dy + 0.5 - ky) ** 2;
      if (d < bd - 1e-9) {
        bd = d;
        best = k;
      }
    }
    return { slot: best, d: bd };
  };
  /** The other slot of this one's side, when stone meets both. */
  const pair = (j: Join): Join | undefined => (j.stone && !j.side ? joins.find((o) => o.slot === (j.slot ^ 1) && o.stone && !o.side) : undefined);
  const serves = (q: number): boolean => {
    const shut = closedSlots(q);
    // Of two slots a side only one is ever closed, so a pair always keeps a doorway.
    return !joins.some((j) => j.stone && shut.includes(j.slot) && !pair(j));
  };
  let pick = -1;
  if (turn >= 0 && serves(turn)) pick = turn;
  else {
    let bd = Infinity;
    for (let q = 0; q < 4; q++) {
      if (!serves(q)) continue;
      const { d } = doorOf(q);
      if (pick < 0 || d < bd - 1e-9) {
        bd = d;
        pick = q;
      }
    }
  }
  const crowded = pick < 0;
  const q = crowded ? Math.max(0, turn) : pick;
  const shut = closedSlots(q);
  const door = doorOf(q).slot;
  for (const j of joins) {
    const o = pair(j);
    if (o && (shut.includes(j.slot) || (!shut.includes(o.slot) && ((o.open && !j.open) || (o.open === j.open && o.slot < j.slot))))) j.spare = true;
  }
  return {
    turn: q,
    door,
    doorTile: door < 0 ? -1 : tileIndex(x + SLOT_TILE[door]![0], y + SLOT_TILE[door]![1]),
    joins,
    walks: joins.filter((j) => j.open && !j.spare && !shut.includes(j.slot)),
    crowded,
  };
}

/**
 * 7n: the slots of an engine tower at (x, y) its crew's ladders lean at: the open one nearest the keep,
 * and the next one on the town side that leads to another corner of the roof. None: nobody gets up.
 */
export function laddersAt(s: SimState, x: number, y: number): number[] {
  const joins = joinsAt((a, b) => (inGrid(a, b) && s.grid[tileIndex(a, b)] ? buildingById(s, s.grid[tileIndex(a, b)]!) : null), x, y);
  const keep = keepOf(s);
  const [kx, ky] = keep ? [keep.x + 1.5, keep.y + 1.5] : [GRID / 2, GRID / 2];
  const far = (px: number, py: number): number => (px - kx) ** 2 + (py - ky) ** 2;
  const open: { slot: number; d: number }[] = [];
  SLOT_TILE.forEach(([dx, dy], slot) => {
    if (!joins.some((j) => j.slot === slot) && openGround(s, x + dx, y + dy)) open.push({ slot, d: far(x + dx + 0.5, y + dy + 0.5) });
  });
  open.sort((a, b) => a.d - b.d || a.slot - b.slot);
  const first = open[0];
  if (!first) return [];
  const corner = (slot: number): number => ((slot + 1) >> 1) % 4;
  const next = open.find((o) => corner(o.slot) !== corner(first.slot) && o.d < far(x + 1, y + 1));
  return next ? [first.slot, next.slot] : [first.slot];
}
/** The tower's own tile (0 or 1 across and down) behind a slot. */
export const behindSlot = (slot: number): readonly [number, number] => ([[0, 0], [1, 0], [1, 1], [0, 1]] as const)[((slot + 1) >> 1) % 4]!;

/** A finished tower's id as a unit's `tw`, or null when it's gone. */
export function towerOf(s: SimState, id: number): Building | null {
  const b = id >= 0 ? buildingById(s, id) : null;
  return b && b.kind === 'stairtower' && b.work === 0 && b.hp > 0 ? b : null;
}

/** A place in the town as the tower's plan sees it, and back. */
export const toPlan = (b: Building, turn: number, x: number, z: number): [number, number] => quarter(x - (b.x + 1) * TILE, z - (b.y + 1) * TILE, -turn);
export function toWorld(b: Building, turn: number, x: number, z: number): [number, number] {
  const [px, pz] = quarter(x, z, turn);
  return [px + (b.x + 1) * TILE, pz + (b.y + 1) * TILE];
}
/** A slot of the world's as the plan numbers it. */
export const planSlot = (slot: number, turn: number): number => (slot + 8 - 2 * turn) % 8;

/** Its roof's spots for archers, in the town. */
export const roofPosts = (b: Building, turn: number): [number, number][] => ROOF_POSTS.map(([x, z]) => toWorld(b, turn, x, z));

const solidCache = new Map<string, Solid[]>();
/** Its walls with their openings, and the rails, in the plan's own turn. */
export function solidsOfPlan(p: StairPlan): Solid[] {
  const door = p.door < 0 ? -1 : planSlot(p.door, p.turn);
  const walks = p.walks.map((j) => planSlot(j.slot, p.turn)).sort();
  const key = `${door}|${walks.join()}`;
  let v = solidCache.get(key);
  if (!v) solidCache.set(key, (v = [...wallsOf(door, walks), ...RAILS]));
  return v;
}

/** How far out of an opening the tower still has hold of a man (m), and to each side of its middle. */
const HOLD = 0.35;
const HOLD_IN = 0.3;
const WIDE = DOOR_W / 2 + 0.25;

/** Is (x, z), in the plan's own metres, within the tower or in one of its openings at height h? */
function held(p: StairPlan, x: number, z: number, h: number, hold: number): boolean {
  if (Math.abs(x) <= OUT && Math.abs(z) <= OUT) return true;
  if (h > ROOF - 0.5) return Math.abs(x) <= OUT + 0.5 && Math.abs(z) <= OUT + 0.5;
  const at = (slot: number): boolean => {
    const [sx, sz] = SLOTS[slot]!;
    const [ox, oz] = outOf(slot);
    const out = (x - sx) * ox + (z - sz) * oz;
    const along = Math.abs((x - sx) * oz) + Math.abs((z - sz) * ox);
    return out <= hold && out > -1 && along <= WIDE;
  };
  if (h < FLOOR - 0.5) return p.door >= 0 && at(planSlot(p.door, p.turn));
  return p.walks.some((j) => at(planSlot(j.slot, p.turn)));
}

/** The general walks into an opening from outside: on the ground by the door, from a wall by a doorway. Returns the tower's id or -1. */
export function entersTower(towers: readonly { b: Building; plan: StairPlan }[], x: number, z: number, up: boolean): number {
  for (const { b, plan } of towers) {
    if (Math.abs(x - (b.x + 1) * TILE) > OUT + 1 || Math.abs(z - (b.y + 1) * TILE) > OUT + 1) continue;
    const [px, pz] = toPlan(b, plan.turn, x, z);
    if (held(plan, px, pz, up ? FLOOR : 0, HOLD_IN) && (up || Math.max(Math.abs(px), Math.abs(pz)) > OUT - 0.5)) return b.id;
  }
  return -1;
}

/** The tower whose door he stands before, near enough and square enough to walk in, or -1 (the general's steering lets him through there). */
export function atStairDoor(towers: readonly { b: Building; plan: StairPlan }[], x: number, z: number): number {
  for (const { b, plan } of towers) {
    if (plan.door < 0 || Math.abs(x - (b.x + 1) * TILE) > OUT + 2 || Math.abs(z - (b.y + 1) * TILE) > OUT + 2) continue;
    const [px, pz] = toPlan(b, plan.turn, x, z);
    if (held(plan, px, pz, 0, 1.2) && Math.max(Math.abs(px), Math.abs(pz)) > OUT - 0.5) return b.id;
  }
  return -1;
}

/**
 * One step inside a tower. The general walks freely: walls and rails push him back, the floor under
 * him sets his height. Soldiers keep to the ways in `stairRoute`, which are clear of stone. Out
 * through an opening he's on the ground or on the wall's walk again.
 */
export function moveInside(u: Unit, b: Building, p: StairPlan, dx: number, dz: number, free: boolean): void {
  const [x, z] = toPlan(b, p.turn, u.x, u.z);
  const [mx, mz] = quarter(dx, dz, -p.turn);
  let to: [number, number] | null = null;
  let h: number | null = null;
  if (free) {
    const solids = solidsOfPlan(p);
    // Caught in stone (the plan turned under him): out by any way.
    const far = clear(solids, x, z, u.h, BODY - 0.02) ? 0.3 + Math.sqrt(mx * mx + mz * mz) : 9;
    for (const [tx, tz] of [[mx, mz], [mx, 0], [0, mz]] as const) {
      const q = pushOut(solids, x + tx, z + tz, u.h);
      const f = floorFrom(q[0], q[1], u.h);
      if (f === null || (q[0] - x) ** 2 + (q[1] - z) ** 2 > far * far || !clear(solids, q[0], q[1], f, BODY - 0.02)) continue;
      to = q;
      h = f;
      break;
    }
  } else {
    to = [x + mx, z + mz];
    h = floorFrom(to[0], to[1], u.h) ?? u.h;
  }
  if (!to || h === null) return;
  [u.x, u.z] = toWorld(b, p.turn, to[0], to[1]);
  // On the stairs a man's height follows them; it never jumps more than a step a tick.
  u.h = h;
  if (free && !held(p, to[0], to[1], h, HOLD)) leave(u, h > FLOOR - 0.5);
}

/** Out of the tower: onto a wall's walk, or the ground. */
export function leave(u: Unit, up: boolean): void {
  u.tw = -1;
  u.h = 0;
  u.up = up;
  if (u.climb > 0) u.climb = 0;
}

/** After its plan has turned under him: the floor nearest his height. */
export function settleInside(u: Unit, b: Building, p: StairPlan): void {
  const [x, z] = toPlan(b, p.turn, u.x, u.z);
  if (floorFrom(x, z, u.h) !== null) return;
  let best = Infinity;
  for (const f of floorsAt(x, z)) if (Math.abs(f - u.h) < Math.abs(best - u.h)) best = f;
  if (best < Infinity) u.h = best;
}

// ---------- the ways through, for soldiers ----------

/** Where a man in the tower is going: a slot of the plan's (with the side its wall lies to), or a spot on the roof. */
export type Goal = { at: 'door' | 'walk'; slot: number; side: -1 | 0 | 1 } | { at: 'roof'; post: number };

/** A way through as points 0.1 m apart. */
interface Way { x: Float64Array; z: Float64Array; h: Float64Array; n: number }
const ways = new Map<string, Way>();
const nameOf = (g: Goal): string => (g.at === 'roof' ? `r${g.post}` : `${g.at[0]}${g.slot}${g.side}`);

function wayOf(from: Goal, to: Goal): Way {
  const key = `${nameOf(from)}>${nameOf(to)}`;
  const known = ways.get(key);
  if (known) return known;
  const port = (g: Goal): Port => (g.at === 'roof' ? { at: 'roof', x: ROOF_POSTS[g.post]![0], z: ROOF_POSTS[g.post]![1] } : { at: g.at, slot: g.slot });
  // The tile outside the opening: straight out of it, or off to the side for a wall that leaves by the corner.
  const outside = (g: Goal): [number, number, number][] => {
    if (g.at === 'roof') return [];
    const [x, z] = SLOTS[g.slot]!;
    const [ox, oz] = outOf(g.slot);
    return [[x + ox - oz * 2 * g.side, z + oz + ox * 2 * g.side, g.at === 'door' ? 0 : FLOOR]];
  };
  const pts = [...outside(from), ...route(port(from), port(to)), ...outside(to)];
  const x: number[] = [pts[0]![0]];
  const z: number[] = [pts[0]![1]];
  const h: number[] = [pts[0]![2]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1]!;
    const [bx, bz] = pts[i]!;
    const n = Math.max(1, Math.round(Math.sqrt((bx - ax) ** 2 + (bz - az) ** 2) / 0.1));
    for (let k = 1; k <= n; k++) {
      x.push(ax + ((bx - ax) * k) / n);
      z.push(az + ((bz - az) * k) / n);
      h.push(floorFrom(x[x.length - 1]!, z[z.length - 1]!, h[h.length - 1]!) ?? h[h.length - 1]!);
    }
  }
  const w: Way = { x: Float64Array.from(x), z: Float64Array.from(z), h: Float64Array.from(h), n: x.length };
  ways.set(key, w);
  return w;
}

/** A soldier's heading inside, kept in `climb`: 1 on, others by where he's bound, so men only queue behind men going their way. */
const headingOf = (g: Goal): number => (g.at === 'door' ? 1 : g.at === 'roof' ? 2 : 3 + g.slot);
const STILL: UnitInput = { mx: 0, mz: 0, attack: -1 };

/**
 * A soldier's input inside a tower: along the way to `goal` that he's nearest to. `arrived` once he's
 * at its end. He waits when a man bound the same way is just ahead of him.
 */
export function stairRoute(s: SimState, u: Unit, b: Building, p: StairPlan, goal: Goal): { input: UnitInput; arrived: boolean } {
  const [x, z] = toPlan(b, p.turn, u.x, u.z);
  const from: Goal[] = [];
  if (p.door >= 0) from.push({ at: 'door', slot: planSlot(p.door, p.turn), side: 0 });
  for (const j of p.walks) from.push({ at: 'walk', slot: planSlot(j.slot, p.turn), side: j.side });
  for (let post = 0; post < ROOF_POSTS.length; post++) from.push({ at: 'roof', post });
  let way: Way | null = null;
  let at = 0;
  let best = Infinity;
  const same = nameOf(goal);
  for (const f of from) {
    if (nameOf(f) === same) continue;
    const w = wayOf(f, goal);
    for (let i = 0; i < w.n; i += 2) {
      const d = (w.x[i]! - x) ** 2 + (w.z[i]! - z) ** 2 + 4 * (w.h[i]! - u.h) ** 2 + (w.n - i) * 1e-5;
      if (d < best) {
        best = d;
        at = i;
        way = w;
      }
    }
  }
  if (!way) return { input: STILL, arrived: false };
  const last = way.n - 1;
  const ex = way.x[last]! - x;
  const ez = way.z[last]! - z;
  if (last - at <= 2 && ex * ex + ez * ez < 0.15 * 0.15 && Math.abs(way.h[last]! - u.h) < 0.5) {
    u.climb = 0;
    return { input: STILL, arrived: true };
  }
  const heading = headingOf(goal);
  u.climb = heading;
  const aheadAt = Math.min(last, at + 6);
  // Now and then he squeezes past, so two men can't wait for each other for good.
  if ((s.tick + u.id * 37) % 90 < 72) for (const o of s.units) {
    if (o === u || o.tw !== u.tw || o.climb !== heading || o.hp <= 0) continue;
    const [px, pz] = toPlan(b, p.turn, o.x, o.z);
    if ((px - way.x[aheadAt]!) ** 2 + (pz - way.z[aheadAt]!) ** 2 < 0.45 * 0.45 && Math.abs(o.h - way.h[aheadAt]!) < 0.8 && ((px - x) ** 2 + (pz - z) ** 2 > 1e-9 || o.id < u.id)) return { input: STILL, arrived: false };
  }
  const next = Math.min(last, at + 4);
  const dx = way.x[next]! - x;
  const dz = way.z[next]! - z;
  const d = Math.sqrt(dx * dx + dz * dz) || 1e-6;
  // Slower on the stairs.
  const pace = Math.min(1, d / (4 * DT)) * (Math.abs(way.h[next]! - way.h[at]!) > 0.05 ? 0.7 : 1);
  const [mx, mz] = quarter(dx / d, dz / d, p.turn);
  return { input: { mx: mx * pace, mz: mz * pace, attack: -1 }, arrived: false };
}

/** The post on its roof nearest to a place in the town. */
export function roofPostAt(b: Building, p: StairPlan, x: number, z: number): number {
  const [px, pz] = toPlan(b, p.turn, x, z);
  let best = 0;
  let bd = Infinity;
  ROOF_POSTS.forEach(([rx, rz], i) => {
    const d = (rx - px) ** 2 + (rz - pz) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** Does an arrow going from (x0, y0, z0) to (x1, y1, z1) hit the tower's stone? Heights are over its floor. */
export function hitsStone(b: Building, p: StairPlan, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  const [ax, az] = toPlan(b, p.turn, x0, z0);
  const [bx, bz] = toPlan(b, p.turn, x1, z1);
  const walls = solidsOfPlan(p);
  for (let i = 1; i <= 3; i++) {
    const x = ax + ((bx - ax) * i) / 3;
    const y = y0 + ((y1 - y0) * i) / 3;
    const z = az + ((bz - az) * i) / 3;
    // The rails are open work: only the walls stop it.
    for (let k = 0; k < walls.length - RAILS.length; k++) {
      const w = walls[k]!;
      if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && y > w.y0 && y < w.y1) return true;
    }
  }
  if (Math.abs(bx) > OUT || Math.abs(bz) > OUT) return false;
  for (const f of [FLOOR, ROOF]) if ((y0 - f) * (y1 - f) < 0 && floorsAt(bx, bz).includes(f)) return true;
  return false;
}

/** The finished stair tower on tile (x, y), if one stands there. */
export function stairTowerAt(s: SimState, x: number, y: number): Building | null {
  const b = buildingAt(s, x, y);
  return b && b.kind === 'stairtower' && b.work === 0 && b.hp > 0 ? b : null;
}
