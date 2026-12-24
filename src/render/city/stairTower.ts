// 7m: the stair tower as drawn (its shape is src/sim/stairTower.ts, the same numbers men walk by). A core
// (corners, floors, stairs, rails, parapet) and eight side panels, two to a side: blank, with the door,
// or with a doorway onto a wall walk. So one tower serves every way walls can meet it, and
// each panel breaks its own way (11c: breaking.ts). 7n: an engine tower is a core of its own (no way in, a clear roof with a
// low parapet) with the same blank panels, and a ladder at each slot its crew climb by.
// Panels are built for the +z side: `A` its left half (x < 0), `B` its right.

import { DOOR_H, DOOR_W, EDGE, FLOOR, FOOT, HATCH, IN, LAND, OUT, outOf, quarter, RAIL, RAIL_H, RISE, ROOF, SLOTS, TOP, TREAD, TREAD_N } from '../../sim/stairTower.ts';
import { STEP_DROP, STEP_OUT, STEPS } from '../wallWalk.ts';
import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { broken, crack, round, rubbleAt, type Bite, type Innards } from './breaking.ts';
import { at, box, C, cyl, shade } from './kit.ts';
import { loop, loopHole, type Hole } from './masonry.ts';
import { flag } from './moving.ts';
import { brace, ladder } from './timber.ts';

/** What makes a look: its colours, its stonework and what stands round its roof. */
export interface StairLook {
  body: number;
  trim: number;
  floor: number;
  step: number;
  rail: number;
  /** The foot's steps: how high each reaches, how far it stands out, its colour. */
  plinth: readonly (readonly [number, number, number])[];
  /** Stonework on a face at depth z. */
  face(seed: number, x0: number, x1: number, y0: number, y1: number, z: number, holes: readonly Hole[]): Part[];
  /** The corner stones. */
  corners(y0: number, y1: number): Part[];
  /** One side of the parapet, facing +z. `low` (7n): nothing over its rail, for an engine to shoot across. */
  parapet(side: number, low: boolean): Part[];
}

export const STAIR_MODELS = ['stairCore', 'stairSideA', 'stairSideB', 'stairDoorA', 'stairDoorB', 'stairWalkA', 'stairWalkB', 'engineCore', 'engineLadder'] as const;
export type StairModel = (typeof STAIR_MODELS)[number];

const SKIRT = 0.6;
/** The inside is limewashed: it gets no sun. */
const LIMED = 0xe6dcc6;
const WALL = OUT - IN;
const MID = (OUT + IN) / 2;
const MIDW = (IN + EDGE) / 2;
const WIDE = IN - EDGE;

/** An upright half of a corner step: the triangle on one side of the corner's diagonal. */
const wedge = (x: number, z: number, ry: number, y0: number, y1: number, c: number): Part => ({ s: 'roof', x, y: y0, z, w: y1 - y0, h: WIDE * Math.SQRT1_2, d: WIDE * Math.SQRT2, c, rz: Math.PI / 2, ry });

/** The stairs: the first flight solid to the ground, the second as slabs. */
function stairs(k: StairLook): Part[] {
  const p: Part[] = [];
  const tone = (n: number): number => shade(k.step, 0.94 + ((n * 3) % 4) * 0.04);
  const near = MIDW - WIDE / 4;
  const far = MIDW + WIDE / 4;
  for (const [base, thick] of [[0, 0], [FLOOR, 0.25]] as const) {
    const y0 = (n: number): number => (thick ? base + n * RISE - thick : -0.05);
    const y1 = (n: number): number => base + n * RISE;
    for (let n = 1; n <= 3; n++) p.push(box(-MIDW, y0(n), FOOT - (n - 0.5) * TREAD, WIDE, y1(n) - y0(n), TREAD, tone(n)));
    p.push(wedge(-far, -near, Math.PI / 4, y0(4), y1(4), tone(4)), wedge(-near, -far, (-3 * Math.PI) / 4, y0(5), y1(5), tone(5)));
    const [count, deep] = thick ? [6, TREAD_N] : [5, TREAD];
    for (let i = 0; i < count; i++) p.push(box(-EDGE + (i + 0.5) * deep, y0(6 + i), -MIDW, deep, y1(6 + i) - y0(6 + i), WIDE, tone(6 + i)));
    if (!thick) continue;
    p.push(wedge(near, -far, -Math.PI / 4, y0(12), y1(12), tone(12)), wedge(far, -near, (3 * Math.PI) / 4, y0(13), y1(13), tone(13)));
    for (let i = 0; i < 4; i++) p.push(box(MIDW, y0(14 + i), -EDGE + (i + 0.5) * TREAD, WIDE, y1(14 + i) - y0(14 + i), TREAD, tone(14 + i)));
  }
  return p;
}

/** A post, and a level rail with a thinner one under it between two points. */
const post = (x: number, z: number, y0: number, y1: number, c: number): Part => box(x, y0, z, 0.09, y1 - y0, 0.09, c);
function level(x0: number, z0: number, x1: number, z1: number, y: number, c: number): Part[] {
  const along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const l = Math.abs(along ? x1 - x0 : z1 - z0);
  return [[0.8, 0.075], [0.42, 0.05]].map(([h, t]) => box((x0 + x1) / 2, y + h!, (z0 + z1) / 2, along ? l : t!, t!, along ? t! : l, c));
}

function rails(k: StairLook): Part[] {
  const c = k.rail;
  const e = EDGE - RAIL / 2;
  const x1 = LAND - 0.06;
  const p: Part[] = [];
  // Posts that both flights and the floor's opening share.
  p.push(post(-e, FOOT - 0.06, 0, FLOOR + RAIL_H, c), post(-e, -e, 0, 3.98, c), post(x1, -e, 0, FLOOR + RAIL_H, c));
  // Round the opening in the walk's floor.
  p.push(...level(-e, FOOT - 0.1, -e, -e + 0.04, FLOOR, c), ...level(-e + 0.04, -e, x1 - 0.04, -e, FLOOR, c));
  // Hand rails up the flights.
  const slope = (y0: number, y1: number, a: number, b: number, z: number): Part => brace(a, y0, b, y1, z, shade(c, 1.12), 0.07);
  p.push(slope(1.55, FLOOR - 0.28, -e + 0.05, 0.22, -e));
  p.push(slope(FLOOR + 1.72, FLOOR + 3.02, -e + 0.05, e - 0.05, -e));
  p.push(post(e, -e, 4.2, ROOF + RAIL_H, c), post(e, TOP - 0.05, ROOF - 0.05, ROOF + RAIL_H, c), post(HATCH - 0.06, -e, ROOF, ROOF + RAIL_H, c), post(HATCH - 0.06, -IN + 0.05, ROOF, ROOF + RAIL_H, c));
  // Round the roof's opening.
  p.push(...level(e, -e + 0.04, e, TOP - 0.09, ROOF, c), ...level(HATCH - 0.02, -e, e - 0.04, -e, ROOF, c), ...level(HATCH - 0.06, -IN + 0.09, HATCH - 0.06, -e - 0.04, ROOF, c));
  return p;
}

const slab = (x0: number, x1: number, z0: number, z1: number, y: number, t: number, c: number): Part => box((x0 + x1) / 2, y - t, (z0 + z1) / 2, x1 - x0, t, z1 - z0, c);
function floors(k: StairLook): Part[] {
  const p: Part[] = [slab(-IN, IN, -IN, IN, 0, SKIRT, shade(k.floor, 0.86))];
  for (const [y, x, z] of [[FLOOR, LAND, FOOT], [ROOF, HATCH, 0]] as const) {
    if (y === FLOOR) p.push(slab(-EDGE, IN, -EDGE, IN, y, 0.2, k.floor), slab(-IN, -EDGE, z, IN, y, 0.2, k.floor), slab(x, IN, -IN, -EDGE, y, 0.2, k.floor));
    else p.push(slab(-IN, EDGE, -EDGE, IN, y, 0.2, k.floor), slab(EDGE, IN, TOP, IN, y, 0.2, k.floor), slab(-IN, x, -IN, -EDGE, y, 0.2, k.floor));
  }
  return p;
}

/** The corners from the foot to the roof, and the parapet round it. */
function shell(k: StairLook, low: boolean): Part[] {
  const p: Part[] = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    let y = -SKIRT;
    for (const [top, out, c] of k.plinth) {
      p.push(box(sx * (MID + out / 2), y, sz * (MID + out / 2), WALL + out, top - y, WALL + out, c));
      y = top;
    }
    p.push(box(sx * MID, y, sz * MID, WALL, ROOF - y, WALL, k.body));
  }
  p.push(...k.corners(k.plinth[k.plinth.length - 1]![0] + 0.02, ROOF - 0.75));
  for (let s = 0; s < 4; s++) p.push(...at(k.parapet(s, low), 0, 0, (s * Math.PI) / 2));
  return p;
}

/** 7n: the engine tower without its panels: nothing inside, the roof one floor, the flagpole out in the parapet's corner. */
function engineCore(k: StairLook): Model {
  const pole = 2.15;
  return { parts: [slab(-IN, IN, -IN, IN, 0, SKIRT, shade(k.floor, 0.86)), slab(-IN, IN, -IN, IN, ROOF, 0.2, k.floor), ...shell(k, true), cyl(-pole, ROOF, pole, 0.045, 2.9, C.IRON, 5), ...flag(-pole + 0.04, ROOF + 2.2, pole, 1.05, 0.62)] };
}

/** 7n: how far its foot stands from the face, how far it leans in, how deep it runs on and how long it is (m). */
export const LADDER = { foot: 0.95, lean: 0.5, down: 0.7, top: ROOF + 0.95 + 0.7 };
/** 7n: a ladder up its +z face, at x = 0 with the face at z = 0; it hooks over the parapet. Its foot runs on down for sloping ground. */
function engineLadder(): Model {
  const p = ladder(0, LADDER.foot, LADDER.top, LADDER.lean, 0.5).map((q) => ({ ...q, y: q.y - LADDER.down }));
  for (const s of [-1, 1]) p.push(box(s * 0.25, ROOF + 0.28, 0.38, 0.05, 0.06, 0.22, C.IRON));
  return { parts: p };
}

function core(k: StairLook): Model {
  const p: Part[] = [...floors(k), ...stairs(k), ...rails(k), ...shell(k, false)];
  p.push(cyl(-1.35, ROOF, 1.35, 0.045, 2.9, C.IRON, 5), ...flag(-1.31, ROOF + 2.2, 1.35, 1.05, 0.62));
  // A lantern on each floor, on the wall between two openings: nobody walks into it.
  const lights: [number, number, number][] = [[0, 1.66, IN - 0.14], [0, 4.0, IN - 0.14]];
  for (const [x, y, z] of lights) p.push(box(x, y + 0.13, z + 0.06, 0.03, 0.03, 0.2, C.IRON), box(x, y - 0.11, z, 0.17, 0.22, 0.17, C.LAMP), box(x, y + 0.11, z, 0.21, 0.04, 0.21, C.IRON), box(x, y - 0.14, z, 0.21, 0.03, 0.21, C.IRON));
  return { parts: p, lights };
}

/** The right half of the +z side. */
function panel(k: StairLook, kind: 'side' | 'door' | 'walk', seed: number): Part[] {
  const p: Part[] = [];
  const [a, b] = [1 - DOOR_W / 2, 1 + DOOR_W / 2];
  const lo = kind === 'door' ? 0 : kind === 'walk' ? FLOOR : Infinity;
  const hi = lo + DOOR_H;
  /** A slab of the wall from y0 to y1, `out` proud of its face, the opening left out. */
  const wall = (y0: number, y1: number, out: number, c: number): void => {
    const put = (x0: number, x1: number, h0: number, h1: number): void => {
      if (h1 - h0 > 1e-6) p.push(box((x0 + x1) / 2, h0, (IN + OUT + out) / 2, x1 - x0, h1 - h0, WALL + out, c));
    };
    if (y1 <= lo || y0 >= hi) return put(0, IN, y0, y1);
    // A doorway's sill lies a hair under the walk that runs in over it.
    put(0, IN, y0, Math.max(y0, kind === 'walk' ? lo - 0.004 : lo));
    // The foot's steps stop at the opening's dressed stones.
    const proud = out;
    for (const [x0, x1, o] of proud ? ([[0, a - 0.13, proud], [a - 0.13, a, 0], [b, IN, 0]] as const) : ([[0, a, 0], [b, IN, 0]] as const)) {
      out = o;
      put(x0, x1, Math.max(y0, lo), Math.min(y1, hi));
    }
    out = proud;
    put(0, IN, Math.min(y1, hi), y1);
  };
  let y = -SKIRT;
  for (const [top, out, c] of k.plinth) wall(y, top, out, c), (y = top);
  wall(y, ROOF, 0, k.body);
  const holes: Hole[] = kind === 'side' ? [] : [[a - 0.17, b + 0.17, lo - 0.14, hi + 0.26]];
  const slits: number[] = kind === 'side' ? [1.25, 3.35] : kind === 'door' ? [3.35] : [];
  for (const s of slits) holes.push(loopHole(1, s, 0.8, true)), p.push(...loop(1, s, OUT, 0.8, k.trim, true));
  p.push(...k.face(seed, 0.02, OUT - 0.47, y + 0.02, ROOF - 0.75, OUT, holes));
  // Inside: limewash, a stone showing through here and there, with the slits' light.
  // (Its end lies in the next side's lining, short of the corner steps' face.)
  const END = IN - 0.008;
  const lining = (x0: number, x1: number, h0: number, h1: number): void => void p.push(box((x0 + x1) / 2, h0, IN + 0.01, x1 - x0, h1 - h0, 0.04, LIMED));
  const top = ROOF - 0.21;
  if (kind === 'side') lining(0, END, 0.01, top);
  else {
    if (lo > 0) lining(0, END, 0.01, lo - 0.01);
    // (A finger's breadth back from the opening, so its edge isn't in the jamb's own face.)
    lining(0, a - 0.012, lo + 0.01, hi + 0.012);
    lining(b + 0.012, END, lo + 0.01, hi + 0.012);
    lining(0, END, hi + 0.012, top);
  }
  const within: Hole[] = kind === 'side' ? [] : [[a - 0.12, b + 0.12, lo - 0.1, hi + 0.1]];
  for (const s of slits) within.push([0.8, 1.2, s - 0.1, s + 0.9]);
  p.push(...at(k.face(seed + 7, -IN + 0.05, -0.02, 0.06, ROOF - 0.25, -IN, within.map(([x0, x1, h0, h1]): Hole => [-x1, -x0, h0, h1])).filter((_, i) => i % 5 === 0), 0, 0, Math.PI));
  for (const s of slits) p.push(box(1, s, IN - 0.012, 0.12, 0.8, 0.03, 0xb9c4c8), box(1, s - 0.09, IN - 0.03, 0.4, 0.07, 0.1, k.trim));
  if (kind === 'side') return p;
  // Dressed stones round the opening, a deep lintel over it.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) p.push(box(1 + s * (DOOR_W / 2 + (s > 0 ? 0.043 : 0.058)), lo + 0.02 + (i * DOOR_H) / 4, OUT + 0.02, s > 0 ? 0.11 : 0.14, DOOR_H / 4 - 0.03, 0.09, shade(k.trim, i % 2 ? 0.93 : 1.03)));
  p.push(box(1, hi - 0.012, OUT + 0.03, DOOR_W + 0.32, 0.24, 0.12, k.trim));
  if (kind === 'walk') return p;
  // The door stands open against the wall beside it; steps down where the ground falls away.
  p.push(box(IN - 0.035, 0.03, IN - 0.45, 0.06, DOOR_H - 0.08, 0.92, C.DOOR), ...[0.35, 1.5].map((h) => box(IN - 0.075, h, IN - 0.45, 0.025, 0.07, 0.9, C.IRON)));
  p.push({ ...box(1, -SKIRT, (IN + OUT) / 2 + 0.02, DOOR_W, SKIRT + 0.005, WALL + 0.04, shade(k.step, 0.96)), door: true });
  for (let i = 0; i < STEPS; i++) p.push(box(1, -1.4, OUT + 0.02 + (STEP_OUT / 2) * (i + 1), 1.3, 1.385 - i * STEP_DROP, STEP_OUT * (i + 1), shade(k.step, 1 - i * 0.03)));
  return p;
}

/** 11c: what each step takes of a panel (x from the side's middle), clear of its opening: one for each half, so a side doesn't break evenly. */
type Steps = readonly [readonly Bite[], readonly Bite[], readonly Bite[]];
const BITES: Record<'side' | 'door' | 'walk', readonly [Steps, Steps]> = {
  side: [
    [[], [[0.5, 1.2, 4.0, 4.7], [0.8, 1.7, 3.5, 4.0]], [[0.2, 1.3, 3.9, 5.0], [0.5, 1.8, 3.0, 3.9], [0.3, 0.9, 1.5, 2.3]]],
    [[], [[0.3, 1.0, 1.8, 2.5]], [[0.0, 1.1, 1.6, 2.8], [0.4, 1.5, 2.8, 3.4], [0.9, 1.7, 4.2, 4.9]]],
  ],
  door: [
    [[], [[0.6, 1.4, 4.2, 4.8]], [[0.3, 1.6, 4.0, 5.0], [0.0, 0.9, 3.0, 4.0]]],
    [[], [[0.0, 0.6, 2.9, 3.5]], [[0.0, 0.9, 2.7, 3.7], [0.6, 1.5, 3.7, 4.4]]],
  ],
  walk: [
    [[], [[0.4, 1.1, 1.0, 1.6]], [[0.2, 1.3, 0.8, 1.8], [0.0, 0.45, 2.7, 3.9]]],
    [[], [[0.0, 0.4, 3.0, 3.8]], [[0.0, 0.42, 2.6, 4.2], [0.6, 1.5, 1.2, 1.9]]],
  ],
};
/** A panel that breaks in the wall's three steps; what's inside stays whole. */
function breaking(k: StairLook, kind: 'side' | 'door' | 'walk', seed: number, half: 0 | 1, in_: Innards): Part[] {
  const late = half ? 0.05 : 0.01;
  const cracks = kind === 'side' ? [...crack(seed, 0.5, 5.0, OUT + 0.045, 1.8, 0.075), ...crack(seed + 1, 1.35, 2.6, OUT + 0.045, 1.1, 0.065)] : crack(seed, kind === 'door' ? 0.5 : 0.18, kind === 'door' ? 4.6 : 1.9, OUT + 0.045, 1.1, 0.07);
  const heap = kind === 'door' ? [] : rubbleAt(seed + 5, 0.1, 1.9, OUT + 0.15, in_, late, 2, half ? 0.7 : 0.95);
  return [...broken([...panel(k, kind, seed), ...cracks], [{ ry: 0, z: OUT, deep: 0.26, top: ROOF, bites: BITES[kind][half] }], in_, late), ...heap];
}

/** Triangles mirrored in x, still facing out. */
const flip = (v: number[]): number[] => Array.from({ length: v.length / 9 }, (_, t) => [0, 2, 1].flatMap((k) => [-v[t * 9 + k * 3]!, v[t * 9 + k * 3 + 1]!, v[t * 9 + k * 3 + 2]!])).flat();
const mirror = (p: Part[]): Part[] => p.map((q) => ({ ...q, x: -q.x, ry: -(q.ry ?? 0), rz: q.rz === undefined ? undefined : -q.rz, ...(q.v ? { v: flip(q.v) } : {}) }));

export function stairModels(k: StairLook, in_: Innards): Record<StairModel, Model> {
  const both = (kind: 'side' | 'door' | 'walk', seed: number): [Model, Model] => [{ parts: mirror(breaking(k, kind, seed, 0, in_)) }, { parts: breaking(k, kind, seed + 3, 1, in_) }];
  const [sa, sb] = both('side', 704);
  const [da, db] = both('door', 720);
  const [wa, wb] = both('walk', 740);
  return { stairCore: core(k), stairSideA: sa, stairSideB: sb, stairDoorA: da, stairDoorB: db, stairWalkA: wa, stairWalkB: wb, engineCore: engineCore(k), engineLadder: engineLadder() };
}

/** Slot k's panel: its model, and its turn (radians) in the plan's own turn. Slot 4 is the +z side's right half. */
export function panelFor(slot: number, door: number, walks: readonly number[]): { model: StairModel; ry: number } {
  const half = slot % 2 ? 'A' : 'B';
  const kind = slot === door ? 'stairDoor' : walks.includes(slot) ? 'stairWalk' : 'stairSide';
  return { model: `${kind}${half}` as StairModel, ry: (-((slot >> 1) - 2) * Math.PI) / 2 };
}

/** The whole tower as one list of parts, for pictures and the clip check. */
export function stairTowerParts(models: Record<StairModel, Model>, turn = 0, door = 4, walks: readonly number[] = []): Part[] {
  const own = (k: number): number => (k + 8 - 2 * turn) % 8;
  const p = [...models.stairCore.parts];
  for (let k = 0; k < 8; k++) {
    const q = panelFor(k, own(door), walks.map(own));
    p.push(...round(models[q.model].parts, q.ry));
  }
  return round(p, (-turn * Math.PI) / 2);
}

/** 7n: where a ladder at `slot` stands from the tower's middle: the foot of its face, and its turn. */
export function ladderSpot(slot: number): { x: number; z: number; ry: number } {
  const [x, z] = SLOTS[slot]!;
  const [ox, oz] = outOf(slot);
  return { x, z, ry: Math.atan2(ox, oz) };
}
/** 7n: the panel at each of its slots. */
export const enginePanels = Array.from({ length: 8 }, (_, slot) => panelFor(slot, -1, []));
/** 7n: the whole engine tower with its ladders, for pictures and the clip check. */
export function engineTowerParts(models: Record<StairModel, Model>, ladders: readonly number[] = [4, 5]): Part[] {
  const p = [...models.engineCore.parts];
  for (const q of enginePanels) p.push(...round(models[q.model].parts, q.ry));
  for (const l of ladders.map(ladderSpot)) p.push(...at(models.engineLadder.parts, l.x, l.z, l.ry));
  return p;
}
export { quarter };
