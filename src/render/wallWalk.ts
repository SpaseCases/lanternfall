// 7m: the walk on top of the stone walls as it's drawn. The sim keeps men on its 2 m tiles; the drawn
// wall is straightened and rounded, so on a curve it runs up to 1.7 m beside the tiles it stands for.
// Here is the walk's middle line, laid out with the walls (wallRuns.ts), and what goes by it: where a
// man up there is drawn, how high his feet are, and how far to the side the player's general may step.
// Also the stair towers' floors and doorsteps. Render-only and pure (no THREE, no DOM).

import { GRID, TILE, WALK } from '../sim/config.ts';
import { FLOOR, OUT, outOf, SLOTS, floorsAt } from '../sim/stairTower.ts';
import { planSlot, toPlan, type StairPlan } from '../sim/stairs.ts';
import { buildingById } from '../sim/field.ts';
import type { Building, SimState, Unit } from '../sim/types.ts';

/** What stands at a line's end: a pier, a gate, a small tower, a stair tower; 'loop' for a ring. */
export type LineEnd = 'pier' | 'gate' | 'tower' | 'stair' | 'loop';
/** A stretch of stone wall: points [x, y, z] along its middle, its foot's height, its town side to the right hand of its way (as the spans' +z). */
/** `log`: a palisade, with no walk on it: only something to keep off. */
export interface WalkLine { pts: [number, number, number][]; ends: [LineEnd, LineEnd]; log?: boolean }
export interface DrawnStair { b: Building; plan: StairPlan; base: number }

/** How far (metres) a man's middle may be from the walk's: toward the parapet, and toward the town. Clear of every look's parapet, kerb and rail. */
export const SIDE_OUT = 0.08;
export const SIDE_IN = 0.15;
/** Round the middle of a pier. */
const ON_PIER = 0.3;

interface Seg { ax: number; ay: number; az: number; ux: number; uz: number; len: number; rise: number; a: LineEnd | null; b: LineEnd | null; log: boolean }
let cells = new Map<number, Seg[]>();
let stairs = new Map<number, DrawnStair>();
const CELL = 4;
const REACH = 2.6;
const key = (i: number, j: number): number => j * 100003 + i;

/** The walls and stair towers as they're drawn now (from townView's layout). */
export function setWalks(lines: readonly WalkLine[], towers: readonly DrawnStair[]): void {
  cells = new Map();
  stairs = new Map(towers.map((t) => [t.b.id, t]));
  for (const l of lines) {
    for (let k = 0; k + 1 < l.pts.length; k++) {
      const [ax, ay, az] = l.pts[k]!;
      const [bx, by, bz] = l.pts[k + 1]!;
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-6) continue;
      const s: Seg = { ax, ay, az, ux: (bx - ax) / len, uz: (bz - az) / len, len, rise: (by - ay) / len, a: k === 0 && l.ends[0] !== 'loop' ? l.ends[0] : null, b: k + 2 === l.pts.length && l.ends[1] !== 'loop' ? l.ends[1] : null, log: !!l.log };
      const at = (v: number): number => Math.floor(v / CELL);
      for (let j = at(Math.min(az, bz) - REACH); j <= at(Math.max(az, bz) + REACH); j++) {
        for (let i = at(Math.min(ax, bx) - REACH); i <= at(Math.max(ax, bx) + REACH); i++) (cells.get(key(i, j)) ?? cells.set(key(i, j), []).get(key(i, j))!).push(s);
      }
    }
  }
}

export interface OnWalk {
  /** The spot on the walk for a man at (x, z): there if he's within its sides, else moved in. */
  x: number;
  z: number;
  /** The wall's foot under the walk's middle there. */
  y: number;
  /** How far he was moved. */
  off: number;
}

/** The drawn walk's nearest spot to (x, z), or null with no stone wall within a couple of metres. */
export function onWalk(x: number, z: number): OnWalk | null {
  let best: Seg | null = null;
  let bt = 0;
  let bd = REACH * REACH;
  for (const s of cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
    if (s.log) continue;
    const t = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz));
    const d = (s.ax + s.ux * t - x) ** 2 + (s.az + s.uz * t - z) ** 2;
    if (d < bd - 1e-9) (bd = d), (bt = t), (best = s);
  }
  if (!best) return null;
  const s = best;
  const qx = s.ax + s.ux * bt;
  const qz = s.az + s.uz * bt;
  const [ex, ez] = [x - qx, z - qz];
  const side = -ex * s.uz + ez * s.ux;
  const clamp = (v: number): number => Math.max(-SIDE_OUT, Math.min(SIDE_IN, v));
  const end = bt <= 1e-9 ? s.a : bt >= s.len - 1e-9 ? s.b : null;
  let [nx, nz] = [0, 0];
  if (end === 'stair' || end === 'tower') {
    // Off the wall's end into a tower: only his side of the line is held.
    const on = ex * s.ux + ez * s.uz;
    [nx, nz] = [s.ux * on - s.uz * clamp(side), s.uz * on + s.ux * clamp(side)];
  } else if (end === 'pier') {
    const d = Math.hypot(ex, ez);
    const k = d > ON_PIER ? ON_PIER / d : 1;
    [nx, nz] = [ex * k, ez * k];
  } else if (end !== 'gate') {
    const d = Math.hypot(ex, ez);
    if (d > 1e-9) {
      const k = Math.abs(clamp(side < 0 ? -d : d)) / d;
      [nx, nz] = [ex * k, ez * k];
    }
  }
  return { x: qx + nx, z: qz + nz, y: s.ay + s.rise * bt, off: Math.hypot(ex - nx, ez - nz) };
}

/** Half a wall's thickness at its foot: stone, logs. */
const HALF = { stone: 0.87, log: 0.4 };

/**
 * Someone on the ground at (x, z), `r` round, kept out of the walls as they're drawn; the place comes
 * back in `out`. (ux, uz) is where the sim has him: the side of the wall's own tiles he's on is his side.
 */
export function offWalls(s: SimState, x: number, z: number, r: number, ux: number, uz: number, out: [number, number]): void {
  out[0] = x;
  out[1] = z;
  let from: readonly [number, number] | null | undefined;
  for (const g of cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
    const t = Math.max(0, Math.min(g.len, (out[0] - g.ax) * g.ux + (out[1] - g.az) * g.uz));
    // Past the line's end there's a gate, a pier or a tower: those have their own tiles.
    if ((t <= 0 && g.a) || (t >= g.len && g.b)) continue;
    const [ex, ez] = [out[0] - g.ax - g.ux * t, out[1] - g.az - g.uz * t];
    const need = (g.log ? HALF.log : HALF.stone) + r;
    const side = -ex * g.uz + ez * g.ux;
    // (Up to 1.7 m through it, on a curve.)
    if (ex * ex + ez * ez >= (need + 1.7) ** 2) continue;
    // (Looked up once: it's the same wall tile for every piece of the line.)
    if (from === undefined) from = nearestWall(s, ux, uz);
    if (!from) return;
    const mine = Math.sign(-from[0] * g.uz + from[1] * g.ux);
    if (!mine || side * mine >= need || (side * mine > 0 && ex * ex + ez * ez >= need * need)) continue;
    out[0] += -g.uz * (need * mine - side);
    out[1] += g.ux * (need * mine - side);
  }
}

/** 8a: the drawn wall nearest (x, z), palisades too: the spot on its middle line, its foot's height, and the level way out of its face toward (ox, oz). */
export interface WallFace { x: number; z: number; y: number; nx: number; nz: number; log: boolean }
export function wallFace(x: number, z: number, ox: number, oz: number): WallFace | null {
  let best: WallFace | null = null;
  let bd = REACH * REACH;
  for (const g of cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
    const t = Math.max(0, Math.min(g.len, (x - g.ax) * g.ux + (z - g.az) * g.uz));
    const [qx, qz] = [g.ax + g.ux * t, g.az + g.uz * t];
    const d = (qx - x) ** 2 + (qz - z) ** 2;
    if (d >= bd - 1e-9) continue;
    bd = d;
    const side = -(ox - qx) * g.uz + (oz - qz) * g.ux < 0 ? -1 : 1;
    best = { x: qx, z: qz, y: g.ay + g.rise * t, nx: -g.uz * side, nz: g.ux * side, log: g.log };
  }
  return best;
}

/** Points every 10 cm along the middle of every wall as drawn, for the tests. */
export function drawnMiddle(): [number, number][] {
  const out: [number, number][] = [];
  for (const g of new Set([...cells.values()].flat())) for (let t = 0; t <= g.len; t += 0.1) out.push([g.ax + g.ux * t, g.az + g.uz * t]);
  return out;
}

/** From the middle of the wall tile nearest to someone in the sim to him: the side of a wall's line that points to is his side. */
function nearestWall(s: SimState, ux: number, uz: number): readonly [number, number] | null {
  const i = Math.floor(ux / TILE);
  const j = Math.floor(uz / TILE);
  let best = Infinity;
  let bx = 0;
  let bz = 0;
  for (let y = Math.max(0, j - 2); y <= Math.min(GRID - 1, j + 2); y++) {
    for (let x = Math.max(0, i - 2); x <= Math.min(GRID - 1, i + 2); x++) {
      const id = s.grid[y * GRID + x]!;
      if (!id) continue;
      const dx = ux - (x + 0.5) * TILE;
      const dz = uz - (y + 0.5) * TILE;
      const d = dx * dx + dz * dz;
      if (d >= best - 1e-9 || buildingById(s, id)?.kind !== 'wall') continue;
      best = d;
      bx = dx;
      bz = dz;
    }
  }
  return best < Infinity ? [bx, bz] : null;
}

/** How far out of the tower's face a spot (in its plan) is, in metres; 0 or less inside. */
const outside = (x: number, z: number): number => Math.max(Math.abs(x), Math.abs(z)) - OUT;
/** Within this of a doorway the floor inside becomes the wall's walk. */
const SILL = 0.3;

/** Where a man off the ground is drawn, for his place in the sim: men on a wall stand on the walk as drawn. */
export function drawnAt(u: Unit, x: number, z: number, out: [number, number]): void {
  out[0] = x;
  out[1] = z;
  let w = 1;
  if (u.tw >= 0) {
    const t = stairs.get(u.tw);
    if (!t || Math.abs(u.h - FLOOR) > 0.5) return;
    const [px, pz] = toPlan(t.b, t.plan.turn, x, z);
    w = Math.max(0, Math.min(1, outside(px, pz) / 0.6));
  } else if (!u.up) return;
  if (w <= 0) return;
  const q = onWalk(x, z);
  if (!q) return;
  out[0] += (q.x - x) * w;
  out[1] += (q.z - z) * w;
}

/** The doorstep's steps: how far each reaches out and drops, and how many. */
export const STEP_OUT = 0.3;
export const STEP_DROP = 0.2;
export const STEPS = 6;

/** The height of a stair tower's doorstep at (x, z), or -Infinity off it. */
export function doorstepAt(x: number, z: number): number {
  for (const { b, plan, base } of stairs.values()) {
    if (plan.door < 0 || Math.abs(x - (b.x + 1) * TILE) > OUT + 2.2 || Math.abs(z - (b.y + 1) * TILE) > OUT + 2.2) continue;
    const [px, pz] = toPlan(b, plan.turn, x, z);
    const k = planSlot(plan.door, plan.turn);
    const [sx, sz] = SLOTS[k]!;
    const [ox, oz] = outOf(k);
    const d = (px - sx) * ox + (pz - sz) * oz;
    if (Math.abs((px - sx) * oz) + Math.abs((pz - sz) * ox) > 0.75 || d < -0.8 || d > STEP_OUT * STEPS) continue;
    return base - Math.max(0, ((d - STEP_OUT / 2) / STEP_OUT) * STEP_DROP);
  }
  return -Infinity;
}

/** The height of a man's feet inside a stair tower or on a wall's walk, at (x, z) as drawn; null when he's on neither. `ground`: the land there. */
export function floorAt(u: Unit, x: number, z: number, ground: number): number | null {
  if (u.tw >= 0) {
    const t = stairs.get(u.tw);
    if (!t) return null;
    const [px, pz] = toPlan(t.b, t.plan.turn, x, z);
    const d = outside(px, pz);
    const low = u.h < FLOOR - 0.5;
    if (d > 0 && u.h < FLOOR + 0.5) {
      const inside = t.base + (low ? 0 : FLOOR);
      const there = low ? Math.max(ground, doorstepAt(x, z)) : (onWalk(x, z)?.y ?? t.base) + WALK.deck.wall;
      return inside + (there - inside) * Math.min(1, d / SILL);
    }
    // The stairs' slope where he's drawn: the floor nearest to the one he's on.
    let h = u.h;
    let bd = 0.5;
    for (const f of floorsAt(px, pz)) if (Math.abs(f - u.h) < bd) (bd = Math.abs(f - u.h)), (h = f);
    return t.base + h;
  }
  if (!u.up) return null;
  const q = onWalk(x, z);
  return q ? q.y + WALK.deck.wall : null;
}

/**
 * 7m: the near plane in first person. Its corners are up to twice as far off as its middle, and what's
 * nearer than that is cut open. On the ground and along a wall the general keeps 0.22 m off the stone;
 * inside a stair tower, under the upper steps, only 0.055 m. `test/wallWalk.test.ts` measures both.
 */
export const EYE_NEAR = 0.11;
export const EYE_NEAR_INSIDE = 0.025;
