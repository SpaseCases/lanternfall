// 7m: the clans' walls. Three looks of stone wall and three of log wall, each with its corner pier
// and its towers; a clan builds in one of each (clanWalls.ts pairs them and puts them on). The owner
// kept all six (2026-12-21). Every look fills the same model names, so nothing else has to know.
// Spans are one metre, x from -0.5 to 0.5, their inside (the town) toward +z, their feet SKIRT
// below their line.

import type { Part } from '../props.ts';
import { ROOF } from '../../sim/stairTower.ts';
import { SKIRT } from '../wallRuns.ts';
import type { Model } from './buildings.ts';
import { BREAK, broken, crack, LATE, round, rubbleAt, type Bite, type Face, type Innards } from './breaking.ts';
import { at, box, C, cone, cyl, log, rng, roof, shade } from './kit.ts';
import { ashlar, loop, loopHole, quoins, type Hole } from './masonry.ts';
import { flag } from './moving.ts';
import { pointCover } from './roofing.ts';
import { sorted, wearAt } from './wearing.ts';
import { STAIR_MODELS, stairModels, type StairLook } from './stairTower.ts';
import { brace, crest, ladder, roundShield } from './timber.ts';

type Look = Record<string, Model>;
const T = 1.3; // a stone wall's thickness
const SHINGLE = 0x6f5038;

/** An archer tower's pointed roof, laid in shakes (roofing.ts). Painted ones keep to the three shades that take the crest's dye (heraldry.ts `dyed`). */
function shakes(y: number, r: number, h: number, seed: number, c: number): Part[] {
  const parts = pointCover(y, r, h, 4, c, seed, { cover: 'shake' });
  if (c !== C.BANNER) return parts;
  const near = (v: number): number => {
    const k = (v >> 16) / (c >> 16);
    // (Fresh boards nailed over a hole stay bare wood.)
    return Math.abs(((v >> 8) & 255) - ((c >> 8) & 255) * k) > 3 ? v : k > 0.96 ? c : k > 0.78 ? shade(c, 0.9) : shade(shade(c, 0.9), 0.7);
  };
  return parts.map((p) => ({ ...p, c: near(p.c), ...(p.vc ? { vc: p.vc.map(near) } : {}) }));
}
const WALK = 2.2;
const DECK = 5.6; // the stone tower's fighting floor
const S = 2.31; // the stone tower's body
const STAIR_ROOF = ROOF; // the stair tower's (src/sim/stairTower.ts)
const QUARTERS = [0, 1, 2, 3].map((f) => (f * Math.PI) / 2);
const around = (f: (i: number) => Part[]): Part[] => QUARTERS.flatMap((r, i) => at(f(i), 0, 0, r));
/** Parts built facing +z, put on the outside (-z) of a wall. */
const outside = (p: Part[]): Part[] => at(p, 0, 0, Math.PI);

// ---------- stone A: dressed fortress stone ----------

/** Large even blocks from edge to edge, the joints dark lines between them. */
const dressed = (seed: number, x0: number, x1: number, y0: number, y1: number, z: number, holes: readonly Hole[] = []): Part[] => ashlar(seed, x0, x1, y0, y1, z, holes, 1, 0.42, C.STONE);

function fortSpan(seed: number, merlon: boolean): Model {
  const J = shade(C.STONE_D, 0.86);
  const p: Part[] = [
    box(0, -SKIRT, 0, 1, SKIRT + 0.26, T + 0.44, C.STONE_D),
    box(0, 0.26, 0, 1, 0.22, T + 0.24, shade(C.STONE_D, 1.1)),
    box(0, 0.48, 0, 1, WALK - 0.51, T, J),
    box(0, WALK - 0.05, 0.02, 1, 0.05, T - 0.1, shade(C.STONE_L, 0.86)),
    // Outside: the parapet stands out on corbels; inside: a low kerb.
    box(0, WALK - 0.06, -0.7, 1, 0.74, 0.34, J),
    box(0, WALK - 0.16, -0.7, 1, 0.1, 0.42, C.STONE_L),
    box(0, WALK + 0.68, -0.7, 1, 0.07, 0.42, C.STONE_L),
    box(0, WALK, 0.56, 1, 0.2, 0.2, C.STONE_L),
    ...dressed(seed, -0.5, 0.5, 0.5, WALK - 0.02, T / 2),
    ...outside(dressed(seed + 1, -0.5, 0.5, 0.5, WALK - 0.4, T / 2)),
    ...outside([box(-0.25, WALK - 0.06, 0.875, 0.45, 0.7, 0.03, C.STONE), box(0.25, WALK - 0.06, 0.875, 0.45, 0.7, 0.03, shade(C.STONE, 0.93))]),
  ];
  for (const x of [-0.25, 0.25]) p.push(box(x, WALK - 0.5, -0.74, 0.18, 0.36, 0.2, C.STONE), box(x, WALK - 0.34, -0.8, 0.18, 0.19, 0.18, C.STONE));
  if (merlon) p.push(box(0, WALK + 0.75, -0.7, 0.6, 0.62, 0.32, C.STONE), roof(0, WALK + 1.37, -0.7, 0.62, 0.16, 0.42, C.STONE_L), ...outside(loop(0, WALK + 0.86, 0.86, 0.36, C.STONE_L)));
  return { parts: p };
}

/** The piers: a floor level with the walk. What stands on it is laid by the ways in (`pierDress` in wallRuns.ts): a post for a corner, a parapet for a side (built on +z). */
function fortPier(): Model {
  const W = 1.98;
  const p: Part[] = [box(0, -0.3, 0, W + 0.44, 0.6, W + 0.44, C.STONE_D), box(0, 0.3, 0, W + 0.22, 0.26, W + 0.22, shade(C.STONE_D, 1.1)), box(0, 0.56, 0, W, WALK - 0.62, W, shade(C.STONE_D, 0.86))];
  p.push(...quoins(W, W, 0.58, WALK - 0.2, C.STONE_L, 0.42), box(0, WALK - 0.18, 0, W + 0.24, 0.14, W + 0.24, C.STONE_L), box(0, WALK - 0.06, 0, W + 0.06, 0.075, W + 0.06, shade(C.STONE_L, 0.88)));
  p.push(...around((f) => dressed(300 + f, -W / 2 + 0.4, W / 2 - 0.4, 0.58, WALK - 0.2, W / 2)));
  return { parts: p };
}
const fortPost = (): Model => ({ parts: [box(0.8, WALK, 0.8, 0.4, 1.12, 0.4, C.STONE), box(0.8, WALK + 1.1, 0.8, 0.5, 0.09, 0.5, C.STONE_L), roof(0.8, WALK + 1.18, 0.8, 0.42, 0.14, 0.44, C.STONE)] });
const fortSide = (): Model => ({ parts: [box(0, WALK, 0.82, 1.22, 0.7, 0.32, shade(C.STONE_D, 0.86)), box(0, WALK + 0.69, 0.82, 1.24, 0.07, 0.42, C.STONE_L), ...[-0.3, 0.3].flatMap((x) => [box(x, WALK + 0.03, 0.97, 0.56, 0.62, 0.05, C.STONE), box(x, WALK + 0.03, 0.67, 0.56, 0.62, 0.05, shade(C.STONE, 0.95))])] });

function fortTower(): Model {
  const O = 0.34;
  const W = S + O * 2;
  const J = shade(C.STONE_D, 0.86);
  const p: Part[] = [box(0, -0.3, 0, S + 0.6, 0.66, S + 0.6, C.STONE_D), box(0, 0.36, 0, S + 0.4, 0.4, S + 0.4, shade(C.STONE_D, 1.08)), box(0, 0.76, 0, S + 0.24, 0.36, S + 0.24, shade(C.STONE_D, 1.16)), box(0, 1.12, 0, S, DECK - 1.12, S, J)];
  p.push(...quoins(S, S, 1.14, DECK - 0.75, C.STONE_L, 0.44), box(0, DECK - 0.06, 0, W - 0.1, 0.12, W - 0.1, C.STONE_D), box(0.5, DECK + 0.06, -0.5, 0.5, 0.03, 0.5, C.TIMBER));
  p.push(...around((f) => {
    const holes: Hole[] = [loopHole(0, 1.7, 0.8, true), loopHole(0, 3.6, 0.8, true)];
    const q: Part[] = [...dressed(320 + f, -S / 2 + 0.48, S / 2 - 0.48, 1.14, DECK - 0.72, S / 2, holes), ...loop(0, 1.7, S / 2, 0.8, C.STONE_L, true), ...loop(0, 3.6, S / 2, 0.8, C.STONE_L, true)];
    q.push(box(0, 3.1, S / 2 + 0.03, S + 0.1, 0.1, 0.1, C.STONE_L));
    for (let i = 0; i < 6; i++) {
      const x = -W / 2 + 0.22 + (i * (W - 0.44)) / 5;
      q.push(box(x, DECK - 0.7, S / 2 + 0.1, 0.2, 0.3, 0.24, C.STONE), box(x, DECK - 0.42, S / 2 + O / 2, 0.2, 0.36, O, C.STONE));
    }
    q.push(box(0, DECK - 0.06, S / 2 + O - 0.16, W, 0.72, 0.32, C.STONE), box(0, DECK - 0.12, S / 2 + O - 0.14, W + 0.06, 0.1, 0.4, C.STONE_L), box(0, DECK + 0.66, S / 2 + O - 0.16, W + 0.02, 0.07, 0.4, C.STONE_L));
    for (const x of [-W / 2 + 0.36, 0, W / 2 - 0.36]) q.push(box(x, DECK + 0.73, S / 2 + O - 0.16, 0.68, 0.66, 0.3, C.STONE), roof(x, DECK + 1.39, S / 2 + O - 0.16, 0.74, 0.18, 0.4, C.STONE_L), ...loop(x, DECK + 0.84, S / 2 + O - 0.01, 0.4, C.STONE_L));
    return q;
  }));
  p.push(cyl(-0.7, DECK, 0.7, 0.045, 2.6, C.IRON, 5), ...flag(-0.66, DECK + 1.95, 0.7, 0.95, 0.56));
  return { parts: p, lights: [[0, DECK + 0.9, 0]] };
}

const FORT_STAIR: StairLook = {
  body: shade(C.STONE_D, 0.86), trim: C.STONE_L, floor: shade(C.STONE_L, 0.86), step: C.STONE_L, rail: C.TIMBER_L,
  plinth: [[0.36, 0.3, C.STONE_D], [0.76, 0.2, shade(C.STONE_D, 1.08)], [1.12, 0.12, shade(C.STONE_D, 1.16)]],
  face: (seed, x0, x1, y0, y1, z, holes) => dressed(seed, x0, x1, y0, y1, z, holes),
  corners: (y0, y1) => quoins(4, 4, y0, y1, C.STONE_L, 0.44),
  parapet: (_f, low) => {
    const [W, D, O] = [4.68, STAIR_ROOF, 0.34];
    // The band runs over the doorways, not across them.
    const q: Part[] = [box(0, 4.55, 2.03, 3.1, 0.1, 0.1, C.STONE_L)];
    for (let i = 0; i < 10; i++) {
      const x = -W / 2 + 0.22 + (i * (W - 0.44)) / 9;
      q.push(box(x, D - 0.7, 2.1, 0.2, 0.3, 0.24, C.STONE), box(x, D - 0.42, 2 + O / 2, 0.2, 0.36, O, C.STONE));
    }
    q.push(box(0, D - 0.06, 2 + O - 0.16, W, 0.72, 0.32, C.STONE), box(0, D - 0.12, 2 + O - 0.14, W + 0.06, 0.1, 0.4, C.STONE_L), box(0, D + 0.66, 2 + O - 0.16, W + 0.02, 0.07, 0.4, C.STONE_L));
    if (!low) for (const x of [-W / 2 + 0.36, -0.99, 0, 0.99, W / 2 - 0.36]) q.push(box(x, D + 0.73, 2 + O - 0.16, 0.62, 0.66, 0.3, C.STONE), roof(x, D + 1.39, 2 + O - 0.16, 0.68, 0.18, 0.4, C.STONE_L), ...loop(x, D + 0.84, 2 + O - 0.01, 0.4, C.STONE_L));
    return q;
  },
};

// ---------- stone B: frontier fieldstone and timber ----------

const FIELD = [0x8f8674, 0x7d7a73, 0x9c8f78, 0x726c62, 0x87806f, 0xa59b86];
const MORTAR = 0x5f594e;

/**
 * Field stones of every size fitted into rough courses, standing out by different amounts. */
function rubble(seed: number, x0: number, x1: number, y0: number, y1: number, z: number): Part[] {
  const r = rng(seed);
  const p: Part[] = [];
  for (let y = y0; y < y1 - 0.12; ) {
    const h = Math.min(0.24 + r() * 0.2, y1 - y);
    for (let x = x0; x < x1 - 0.08; ) {
      const w = Math.min(0.2 + r() * 0.36, x1 - x);
      const lift = r() * 0.05;
      const hh = h - 0.04 - lift;
      const n = p.length;
      p.push(box(x + w / 2, y + lift * 0.5, z + 0.005, w - 0.045, hh, 0.05 + r() * 0.07, shade(FIELD[Math.floor(r() * FIELD.length)]!, 0.94 + r() * 0.12)));
      if ((n * 5 + seed) % 6 === 0) p[n]!.gone = wearAt(((n * 37 + seed * 11) % 100) / 100); // 7p
      x += w;
    }
    y += h;
  }
  return p;
}

/** Squared field stones, for piers and towers: rubble walls run into them, so their faces stay flat and their corners long. */
const squared = (p: Part[]): Part[] => p.map((q, i) => ({ ...q, c: shade(FIELD[(i * 5 + (i >> 2)) % FIELD.length]!, 0.95 + ((i * 7) % 4) * 0.04) }));

function fieldSpan(seed: number, merlon: boolean): Model {
  // The plain span stands beside towers: this pattern's stones miss theirs.
  if (!merlon) seed += 2;
  const p: Part[] = [
    box(0, -SKIRT, 0, 1, SKIRT + 0.34, T + 0.3, shade(MORTAR, 0.9)),
    box(0, 0.34, 0, 1, WALK - 0.34, T - 0.06, MORTAR),
    // A plank walk on joists, its rail on the town side.
    box(0, WALK - 0.04, 0.174, 1, 0.07, 1.052, C.TIMBER_L),
    box(0, WALK - 0.18, 0.4, 0.12, 0.14, 0.84, C.TIMBER),
    box(0, WALK + 0.03, 0.72, 0.09, 0.67, 0.09, C.TIMBER),
    box(0, WALK + 0.667, 0.72, 1, 0.08, 0.116, C.TIMBER_L),
    box(0, WALK + 0.37, 0.72, 1, 0.06, 0.06, C.TIMBER_L),
    box(0, WALK - 0.02, -0.5, 1, 0.6, 0.3, MORTAR),
    ...rubble(seed, -0.5, 0.5, 0.36, WALK - 0.2, T / 2 - 0.03),
    ...outside(rubble(seed + 1, -0.5, 0.5, 0.36, WALK + 0.56, T / 2)),
    box(0, WALK + 0.58, -0.5, 1, 0.12, 0.49, 0xa0957f),
  ];
  // Broad merlons with a stone slab on top, and a plank shutter hung in every gap.
  if (merlon) p.push(box(0, WALK + 0.67, -0.5, 0.52, 0.56, 0.32, MORTAR), ...outside(rubble(seed + 2, -0.26, 0.26, WALK + 0.68, WALK + 1.22, 0.66)), ...at(rubble(seed + 3, -0.26, 0.26, WALK + 0.68, WALK + 1.22, 0), 0, -0.34), box(0, WALK + 1.23, -0.5, 0.62, 0.1, 0.46, 0xa0957f));
  if (merlon) for (const s of [-1, 1]) p.push(box(s * 0.385, WALK + 0.72, -0.5, 0.21, 0.4, 0.06, shade(C.TIMBER_L, s > 0 ? 1.1 : 0.96)), box(s * 0.385, WALK + 1.12, -0.5, 0.23, 0.06, 0.08, C.TIMBER));
  return { parts: p };
}

function fieldPier(): Model {
  const W = 1.64;
  const top = WALK + 2.05;
  const p: Part[] = [box(0, -0.3, 0, W + 0.36, 0.66, W + 0.36, shade(MORTAR, 0.9)), box(0, 0.36, 0, W, WALK - 0.44, W, MORTAR), box(0, WALK - 0.09, 0, W + 0.1, 0.105, W + 0.1, C.TIMBER_L), ...squared(quoins(W, W, 0.38, WALK - 0.1, C.STONE, 0.36))];
  p.push(...around((f) => squared(ashlar(400 + f, -W / 2 + 0.4, W / 2 - 0.4, 0.38, WALK - 0.1, W / 2, [], 1, 0.36))));
  // A little shingled roof over it, on the corners' posts.
  p.push(...around(() => [box(0, top - 0.12, 0.66, 1.5, 0.12, 0.12, C.TIMBER)]), box(0, top, 0, 1.62, 0.07, 1.62, C.TIMBER), cone(0, top + 0.07, 0, 1.28, 0.75, 0x6b4d35, 4, Math.PI / 4), cone(0, top + 0.42, 0, 0.8, 0.5, 0x7a593d, 4, Math.PI / 4));
  return { parts: p };
}
const fieldPost = (): Model => ({ parts: [box(0.66, WALK, 0.66, 0.17, 1.94, 0.17, C.TIMBER), box(0.66, WALK, 0.66, 0.3, 0.62, 0.3, MORTAR), box(0.66, WALK + 0.61, 0.66, 0.36, 0.07, 0.36, 0xa0957f)] });
const fieldSide = (): Model => ({ parts: [box(0, WALK, 0.66, 1.03, 0.56, 0.26, MORTAR), box(0, WALK + 0.55, 0.66, 1.04, 0.08, 0.36, 0xa0957f), ...rubble(431, -0.5, 0.5, WALK + 0.02, WALK + 0.54, 0.79), ...at(rubble(432, -0.5, 0.5, WALK + 0.02, WALK + 0.54, 0), 0, 0.53, Math.PI)] });

function fieldTower(): Model {
  const O = 0.3;
  const W = S + O * 2;
  const p: Part[] = [box(0, -0.3, 0, S + 0.5, 0.8, S + 0.5, shade(MORTAR, 0.9)), box(0, 0.5, 0, S, DECK - 0.5, S, MORTAR), ...squared(quoins(S, S, 0.56, DECK - 0.3, C.STONE, 0.38))];
  p.push(...around((f) => {
    const q: Part[] = [...squared(ashlar(480 + f, -S / 2 + 0.44, S / 2 - 0.44, 0.578, DECK - 0.33, S / 2, [loopHole(0.1, 1.9, 0.8), loopHole(-0.2, 3.7, 0.8)], 1, 0.37)), ...loop(0.1, 1.9, S / 2, 0.8, 0xa0957f), ...loop(-0.2, 3.7, S / 2, 0.8, 0xa0957f)];
    // A timber gallery hung out on braces: planks below, posts, a rail to shoot over.
    for (const x of [-0.95, 0, 0.95]) q.push({ ...box(x, DECK - 0.62, S / 2 + 0.17, 0.12, 0.56, 0.12, C.TIMBER), rx: 0.55 });
    q.push(box(0, DECK - 0.14, S / 2 + O - 0.08, W, 0.16, 0.16, C.TIMBER));
    for (let i = 0; i < 9; i++) q.push(box(-W / 2 + 0.17 + (i * (W - 0.34)) / 8, DECK - 0.1, S / 2 + O - 0.02, 0.31, 0.92 + (i % 2) * 0.04, 0.07, shade(C.TIMBER_L, 0.92 + ((i * 5 + f) % 4) * 0.07)));
    q.push(box(0, DECK + 0.84, S / 2 + O - 0.02, W + 0.06, 0.09, 0.14, C.TIMBER));
    for (const x of [-W / 2 + 0.08, -0.46, 0.46]) q.push(box(x, DECK, S / 2 + O - 0.12, 0.14, 1.95, 0.14, C.TIMBER));
    q.push(brace(-W / 2 + 0.12, DECK + 1.5, -W / 2 + 0.5, DECK + 1.92, S / 2 + O - 0.12, C.TIMBER, 0.09), brace(W / 2 - 0.12, DECK + 1.5, W / 2 - 0.5, DECK + 1.92, S / 2 + O - 0.12, C.TIMBER, 0.09));
    return q;
  }));
  p.push(box(0, DECK - 0.06, 0, W - 0.1, 0.12, W - 0.1, C.TIMBER_L), box(0, DECK + 1.92, 0, W + 0.12, 0.12, W + 0.12, C.TIMBER));
  p.push(...shakes(DECK + 2.04, 2.36, 1.98, 21, SHINGLE));
  p.push(cyl(0, DECK + 3.8, 0, 0.045, 1.1, C.IRON, 5), ...flag(0.04, DECK + 4.35, 0, 0.85, 0.5));
  return { parts: p, lights: [[0, DECK + 0.9, 0]] };
}

const FIELD_STAIR: StairLook = {
  body: MORTAR, trim: 0xa0957f, floor: C.TIMBER_L, step: 0xa0957f, rail: C.TIMBER,
  plinth: [[0.5, 0.25, shade(MORTAR, 0.9)]],
  face: (seed, x0, x1, y0, y1, z, holes) => squared(ashlar(seed, x0, x1, y0 + 0.012, y1, z, holes, 1, 0.37)),
  corners: (y0, y1) => squared(quoins(4, 4, y0, y1, C.STONE, 0.38)),
  parapet: (f, low) => {
    const [W, D, O] = [4.6, STAIR_ROOF, 0.3];
    const q: Part[] = [];
    for (const x of [-1.8, -0.9, 0, 0.9, 1.8]) q.push({ ...box(x, D - 0.62, 2.17, 0.12, 0.56, 0.12, C.TIMBER), rx: 0.55 });
    q.push(box(0, D - 0.14, 2 + O / 2 - 0.005, W, 0.16, O + 0.01, C.TIMBER));
    for (let i = 0; i < 15; i++) q.push(box(-W / 2 + 0.17 + (i * (W - 0.34)) / 14, D - 0.1, 2 + O - 0.02, 0.29, 0.92 + (i % 2) * 0.04, 0.07, shade(C.TIMBER_L, 0.92 + ((i * 5 + f) % 4) * 0.07)));
    q.push(box(0, D + 0.84, 2 + O - 0.02, W + 0.06, 0.09, 0.14, C.TIMBER));
    if (low) return q;
    // Posts with shutters hung between them.
    for (const x of [-W / 2 + 0.08, -0.77, 0.77]) q.push(box(x, D, 2 + O - 0.12, 0.14, 1.5, 0.14, C.TIMBER));
    for (const x of [-1.5, 0, 1.5]) q.push(box(x, D + 0.95, 2 + O - 0.03, 0.62, 0.5, 0.06, shade(C.TIMBER_L, 1.08)));
    q.push(box(0, D + 1.45, 2 + O - 0.08, W + 0.02, 0.09, 0.16, C.TIMBER));
    return q;
  },
};

// ---------- stone C: limewashed walls with brick bands and swallowtails ----------

const LIME = 0xd3cab4;
const BRICK = 0x9c5038;

/** A course of bricks standing a little out of a face. */
function bricks(x0: number, x1: number, y: number, z: number, seed: number): Part[] {
  const n = Math.round((x1 - x0) / 0.25);
  const w = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i) => box(x0 + (i + 0.5) * w, y, z + 0.015, w - 0.022, 0.11, 0.06, shade(BRICK, 0.86 + ((i * 7 + seed) % 5) * 0.07)));
}
/** A swallowtail merlon: two horns with a notch between. */
const tail = (x: number, y: number, z: number, w: number, h: number, t: number, c: number, cap: number): Part[] => [
  box(x, y, z, w, h * 0.62, t, c),
  ...[-1, 1].flatMap((s) => [box(x + s * w * 0.31, y + h * 0.62, z, w * 0.38, h * 0.2, t, c), roof(x + s * w * 0.31, y + h * 0.82, z, t + 0.05, h * 0.2, w * 0.42, cap, Math.PI / 2)]),
];

function limeSpan(seed: number, merlon: boolean): Model {
  const p: Part[] = [
    box(0, -SKIRT, 0, 1, SKIRT + 0.5, T + 0.24, C.WARM_D),
    box(0, 0.5, 0, 1, 0.08, T + 0.14, C.WARM),
    box(0, 0.58, 0, 1, WALK - 0.58, T, LIME),
    box(0, WALK - 0.02, 0.03, 1, 0.05, 0.846, 0xa96a4c),
    box(0, WALK, -0.52, 1, 0.56, 0.26, LIME),
    box(0, WALK - 0.135, 0.62, 1, 0.12, 0.18, BRICK),
    box(0, WALK, 0.55, 1, 0.22, 0.2, LIME),
    box(0, WALK + 0.22, 0.55, 1, 0.07, 0.3, C.TILE),
    ...outside(bricks(-0.5, 0.5, WALK - 0.12, T / 2, seed)),
    ...outside(bricks(-0.5, 0.5, 1.28, T / 2, seed + 2)),
    ...bricks(-0.5, 0.5, 1.28, T / 2, seed + 1),
    ...outside(ashlar(seed, -0.5, 0.5, 0.6, 1.2, T / 2, [], 0.4, 0.3, LIME)),
    ...ashlar(seed + 4, -0.5, 0.5, 0.6, 1.2, T / 2, [], 0.4, 0.3, LIME),
  ];
  if (merlon) p.push(...tail(0, WALK + 0.56, -0.52, 0.58, 0.86, 0.26, LIME, BRICK), ...outside([box(0, WALK + 0.68, 0.65, 0.08, 0.34, 0.03, C.WINDOW)]));
  else p.push(box(0, WALK + 0.56, -0.52, 1, 0.06, 0.32, BRICK));
  return { parts: p };
}

function limePier(): Model {
  const W = 1.66;
  const p: Part[] = [box(0, -0.3, 0, W + 0.3, 0.84, W + 0.3, C.WARM_D), box(0, 0.54, 0, W + 0.12, 0.1, W + 0.12, C.WARM), box(0, 0.64, 0, W, WALK - 0.72, W, LIME), ...quoins(W, W, 0.66, WALK - 0.18, C.WARM, 0.4), box(0, WALK - 0.17, 0, W + 0.18, 0.12, W + 0.18, BRICK), box(0, WALK - 0.06, 0, W + 0.04, 0.075, W + 0.04, 0xa96a4c)];
  p.push(...around((f) => bricks(-0.4, 0.4, 1.28, W / 2, f)));
  return { parts: p };
}
const limePost = (): Model => ({ parts: [box(0.68, WALK, 0.68, 0.32, 0.7, 0.32, LIME), box(0.68, WALK + 0.69, 0.68, 0.38, 0.08, 0.38, BRICK), ...tail(0.68, WALK + 0.76, 0.68, 0.34, 0.6, 0.28, LIME, BRICK)] });
const limeSide = (): Model => ({ parts: [box(0, WALK, 0.7, 1.05, 0.56, 0.24, LIME), box(0, WALK + 0.55, 0.7, 1.05, 0.07, 0.32, BRICK)] });

function limeTower(): Model {
  const O = 0.28;
  const W = S + O * 2;
  const p: Part[] = [box(0, -0.3, 0, S + 0.4, 0.86, S + 0.4, C.WARM_D), box(0, 0.56, 0, S + 0.2, 0.12, S + 0.2, C.WARM), box(0, 0.68, 0, S, DECK - 0.68, S, LIME), ...quoins(S, S, 0.7, DECK - 0.7, C.WARM, 0.42)];
  p.push(box(0, DECK - 0.06, 0, W - 0.1, 0.12, W - 0.1, 0xa96a4c), box(0.5, DECK + 0.06, -0.5, 0.5, 0.03, 0.5, C.TIMBER));
  p.push(...around((f) => {
    const q: Part[] = [];
    for (const y of [1.28, 2.6, 3.95]) q.push(...bricks(-S / 2 + 0.5, S / 2 - 0.5, y, S / 2, f + Math.round(y)));
    q.push(...loop(0, 1.62, S / 2, 0.75, C.WARM), ...(f % 2 ? loop(0, 2.95, S / 2, 0.75, C.WARM) : crest(0, 3.62, S / 2 + 0.03, 0.7)));
    // Little arches under the overhanging top.
    for (let i = 0; i < 6; i++) {
      const x = -W / 2 + 0.2 + (i * (W - 0.4)) / 5;
      q.push(box(x, DECK - 0.66, S / 2 + 0.1, 0.16, 0.24, 0.22, BRICK), box(x, DECK - 0.43, S / 2 + O / 2, 0.2, 0.36, O, LIME));
    }
    q.push(box(0, DECK - 0.1, S / 2 + O - 0.14, W, 0.6, 0.28, LIME), box(0, DECK - 0.16, S / 2 + O - 0.12, W + 0.06, 0.1, 0.34, BRICK));
    for (const x of [-W / 2 + 0.31, -0.42, 0.42]) q.push(...tail(x, DECK + 0.5, S / 2 + O - 0.14, 0.6, 1.0, 0.26, LIME, BRICK));
    return q;
  }));
  p.push(cyl(-0.7, DECK, 0.7, 0.045, 2.6, C.IRON, 5), ...flag(-0.66, DECK + 1.95, 0.7, 0.95, 0.56));
  return { parts: p, lights: [[0, DECK + 0.9, 0]] };
}

const LIME_STAIR: StairLook = {
  body: LIME, trim: C.WARM, floor: 0xa96a4c, step: C.WARM, rail: C.TIMBER_L,
  plinth: [[0.56, 0.2, C.WARM_D], [0.68, 0.1, C.WARM]],
  // Bands of brick, the limewash between them left almost plain.
  face: (seed, x0, x1, y0, y1, z, holes) => [
    ...[1.3, 2.6, 3.965].filter((y) => y > y0 && y + 0.15 < y1).flatMap((y) => bricks(x0, x1, y, z, seed + Math.round(y)).filter((b) => holes.every(([h0, h1, v0, v1]) => b.x + b.w / 2 <= h0 || b.x - b.w / 2 >= h1 || y + 0.11 <= v0 || y >= v1))),
    ...[[y0 + 0.05, 1.2], [1.45, 2.5], [2.78, 3.85], [4.12, y1]].flatMap(([a, b], i) => ashlar(seed + i, x0, x1, a!, b!, z, holes, 0.32, 0.3, LIME)),
  ],
  corners: (y0, y1) => quoins(4, 4, y0, y1, C.WARM, 0.42),
  parapet: (_f, low) => {
    const [W, D, O] = [4.56, STAIR_ROOF, 0.28];
    const q: Part[] = [...crest(0, 4.2, 2.045, 0.8)];
    for (let i = 0; i < 10; i++) {
      const x = -W / 2 + 0.2 + (i * (W - 0.4)) / 9;
      q.push(box(x, D - 0.66, 2.1, 0.16, 0.24, 0.22, BRICK), box(x, D - 0.43, 2 + O / 2, 0.2, 0.36, O, LIME));
    }
    q.push(box(0, D - 0.1, 2 + O - 0.14, W, 0.6, 0.28, LIME), box(0, D - 0.16, 2 + O - 0.12, W + 0.06, 0.1, 0.34, BRICK));
    if (!low) for (const x of [-W / 2 + 0.31, -1.18, -0.39, 0.39, 1.18]) q.push(...tail(x, D + 0.5, 2 + O - 0.14, 0.56, 1.0, 0.26, LIME, BRICK));
    return q;
  },
};

// ---------- log A: stout peeled logs, fresh-cut points ----------

const PEELED = [0x9a7148, 0x8c6540, 0xa57b50, 0x936b45];
const CUTWOOD = 0xd9b680;
const ROPE = 0xc0a878;

/** A thick pointed log, its point fresh pale wood. */
const stout = (x: number, z: number, h: number, c: number, r = 0.18, down = 0): Part[] => [cyl(x, -down, z, r, h + down, c, 8, 0.95), cone(x, h, z, r * 0.95, 0.46, CUTWOOD, 8)];

function stoutSpan(seed: number): Model {
  const p: Part[] = [box(0, -SKIRT, 0, 1, SKIRT + 0.14, 0.72, C.SOIL)];
  for (let i = 0; i < 3; i++) p.push(...stout(-1 / 3 + i / 3, 0, 2.36 + [0.05, -0.04, 0.1, 0, 0.08, -0.06][i + seed * 3]!, PEELED[(i + seed * 2) % 4]!, 0.178));
  // One heavy rail on the town side, lashed on with rope; field stones packed along the outside foot.
  p.push(log(0, 1.52, 0.24, 0.085, 1, shade(PEELED[1]!, 0.8), 0, 6));
  p.push(box(0, 1.41, 0.23, 0.1, 0.24, 0.26, ROPE));
  const r = rng(500 + seed);
  for (let i = 0; i < 3; i++) p.push(box(-0.33 + i * 0.33, -0.1, -0.33, 0.24 + r() * 0.07, 0.28 + r() * 0.16, 0.24, shade(C.ROCK, 0.84 + r() * 0.24)));
  return { parts: p };
}
function stoutPier(): Model {
  const p: Part[] = [cyl(0, -0.4, 0, 0.62, 0.56, C.SOIL, 8), ...stout(0, 0, 3.1, PEELED[0]!, 0.31, 0.3)];
  for (const y of [1.45, 2.5]) p.push(cyl(0, y, 0, 0.335, 0.2, ROPE, 8));
  for (let i = 0; i < 6; i++) p.push(box(Math.cos(i * 1.05) * 0.46, -0.1, Math.sin(i * 1.05) * 0.46, 0.27, 0.34, 0.27, shade(C.ROCK, 0.85 + (i % 3) * 0.1), i * 0.7));
  return { parts: p };
}

const WATCH_PITCH: Record<LogLook, number> = { A: 1.5, B: 1.7, C: 1.35 };
const LOOKOUT_PITCH: Record<LogLook, number> = { A: 1.35, B: 1.5, C: 1.2 };
/** The peaks of their roofs. */
const watchTop = (pitch: number): number => 6.02 + pitch * 1.04;
const lookoutTop = (pitch: number): number => 7.5 + pitch * 1.02;

/** What the three log watchtowers share: four posts, a floor at 4.1, a ladder up the back, a roof and flag. */
function watch(o: { post: number; floor: number; rail: number; body: (f: number) => Part[]; breast: (f: number, y: number) => Part[]; roof: number; pitch: number }): Model {
  const H = 4.1;
  const K = 0.86;
  const p: Part[] = [box(0, -0.35, 0, 2.2, 0.5, 2.2, C.SOIL)];
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) p.push(cyl(x * K, -0.2, z * K, 0.19, H + 1.95, o.post, 8, 0.94));
  p.push(...around(o.body), box(0, H, 0, 2.5, 0.12, 2.5, o.floor));
  for (const z of [-0.95, 0, 0.95]) p.push(log(0, H - 0.16, z, 0.09, 2.7, o.rail, 0, 6));
  p.push(...around((f) => o.breast(f, H + 0.12)));
  p.push(...at(ladder(0, 0.36, H + 0.3, 0.16, 0.42, o.rail), 0, -K - 0.46, Math.PI));
  p.push(box(0, H + 1.7, 0, 2.1, 0.12, 2.1, o.rail));
  p.push(...shakes(H + 1.8, 2.0, watchTop(o.pitch) - H - 1.8, 22, o.roof));
  p.push(cyl(0.75, H + 1.72 + o.pitch * 0.49, 0, 0.04, 0.2 + o.pitch * 0.55 + 0.95, C.IRON, 5), ...flag(0.78, H + 1.86 + o.pitch * 1.04 + 0.45, 0, 0.75, 0.44));
  return { parts: p, lights: [[0, H + 0.9, 0]] };
}

/** What the three fire lookouts share: splayed legs on stones, braces in bays, ladders, a railed walk at 5.4, a cab and a roof. */
function lookout(o: { leg: number; tie: number; plank: number; roof: number; pitch: number; cab: (f: number, y: number) => Part[]; rail: (f: number, y: number) => Part[] }): Model {
  const TOP = 5.4;
  const off = (y: number): number => 0.98 - 0.34 * (y / TOP);
  const lean = Math.atan2(0.34, TOP);
  const p: Part[] = [];
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    p.push(box(x * 0.98, -0.3, z * 0.98, 0.5, 0.56, 0.5, C.STONE_D));
    p.push({ s: 'cyl', x: x * off(TOP / 2), y: 0.14, z: z * off(TOP / 2), w: 0.3, h: TOP - 0.14, d: 0.3, c: o.leg, n: 8, t: 0.86, rx: -z * lean, rz: x * lean });
  }
  const bays = [0.5, 2.85, TOP - 0.16];
  p.push(...around(() => {
    const q: Part[] = [];
    bays.forEach((y, i) => {
      q.push(log(0, y - 0.07, off(y) + 0.03, 0.075, off(y) * 2 + 0.1, o.tie, 0, 6));
      if (!i) return;
      const y0 = bays[i - 1]! + 0.08;
      const z = (off(y) + off(y0)) / 2;
      q.push(brace(-off(y0) + 0.05, y0, off(y) - 0.05, y - 0.05, z + 0.08, o.tie, 0.1), brace(off(y0) - 0.05, y0, -off(y) + 0.05, y - 0.05, z + 0.13, o.tie, 0.1));
    });
    return q;
  }));
  p.push(...at(ladder(0, 0.62, TOP + 0.1, 0.42, 0.42, o.plank), 0, -0.95, Math.PI));
  p.push(box(0, TOP, 0, 2.6, 0.12, 2.6, o.plank), ...around((f) => o.rail(f, TOP + 0.12)), ...around((f) => o.cab(f, TOP + 0.12)));
  p.push(box(0, TOP + 1.95, 0, 1.8, 0.12, 1.8, o.tie));
  p.push(...shakes(TOP + 2.05, 1.95, lookoutTop(o.pitch) - TOP - 2.05, 23, o.roof));
  p.push(cyl(0.75, TOP + 1.97 + o.pitch * 0.473, 0, 0.04, 0.2 + o.pitch * 0.55 + 0.95, C.IRON, 5), ...flag(0.78, TOP + 2.1 + o.pitch + 0.45, 0, 0.75, 0.44));
  return { parts: p, lights: [[0, TOP + 1.2, 0]] };
}
/** A cab's side: a sill of boards, corner posts, open above. */
const openCab = (y: number, board: number, post: number): Part[] => [box(0, y, 0.72, 1.4, 0.78, 0.08, board), box(0, y + 0.78, 0.73, 1.56, 0.08, 0.14, post), box(-0.72, y, 0.72, 0.13, 1.85, 0.13, post)];
const poleRail = (y: number, c: number): Part[] => [log(0, y + 0.76, 1.22, 0.05, 2.5, c, 0, 6), log(0, y + 0.36, 1.22, 0.04, 2.5, c, 0, 6), ...[-1.22, -0.4, 0.4].map((x) => cyl(x, y, 1.22, 0.05, 0.88, c, 6))];

const stoutTower = (): Model => watch({
  post: PEELED[1]!, floor: 0xa98a60, rail: shade(PEELED[1]!, 0.8), roof: SHINGLE, pitch: WATCH_PITCH.A,
  body: (f) => [
    ...Array.from({ length: 4 }, (_, i) => cyl(-0.51 + i * 0.34, 0, 0.86, 0.172, 3.0, PEELED[(i + f) % 4]!, 8, 0.97)),
    log(0, 2.9, 0.86, 0.12, 2.0, shade(PEELED[1]!, 0.8), 0, 6), box(0, 1.6, 1.0, 0.13, 0.5, 0.12, C.WINDOW),
    brace(-0.76, 3.1, 0.76, 3.98, 0.84, shade(PEELED[1]!, 0.8), 0.11), brace(0.76, 3.1, -0.76, 3.98, 0.9, shade(PEELED[1]!, 0.8), 0.11),
  ],
  breast: (f, y) => [...Array.from({ length: 7 }, (_, i) => [cyl(-1.17 + i * 0.335, y - 0.2, 1.18, 0.15, 0.9 + (i % 2) * 0.16, PEELED[(i * 3 + f) % 4]!, 7), cone(-1.17 + i * 0.335, y + 0.7 + (i % 2) * 0.16, 1.18, 0.145, 0.2, CUTWOOD, 7)]).flat()],
});
const stoutLookout = (): Model => lookout({ leg: PEELED[1]!, tie: shade(PEELED[1]!, 0.8), plank: 0xa98a60, roof: SHINGLE, pitch: LOOKOUT_PITCH.A, cab: (_, y) => openCab(y, PEELED[2]!, shade(PEELED[1]!, 0.85)), rail: (_, y) => poleRail(y, PEELED[0]!) });

// ---------- log B: painted logs under a cap rail ----------

const TAR = 0x4a3626;
// The crest's two dyes (9j; heraldry.ts `dyed`).
const PAINT = C.BANNER;
const PALE = C.CHARGE;

function paintedSpan(seed: number): Model {
  const p: Part[] = [box(0, -SKIRT, 0, 1, SKIRT + 0.16, 0.66, C.SOIL)];
  for (let i = 0; i < 4; i++) {
    const x = -0.375 + i * 0.25;
    p.push(cyl(x, 0, 0, 0.145, 2.34, shade(0x7a5535, [1, 0.93, 1.06, 0.97][(i + seed) % 4]!), 8), cyl(x, 0, 0, 0.152, 0.42, TAR, 8), cyl(x, 1.72, 0, 0.153, 0.42, i % 2 ? PALE : PAINT, 8));
    p.push(cyl(x, 2.42, 0, 0.12, 0.16, 0x7a5535, 8), cone(x, 2.58, 0, 0.12, 0.26, i % 2 ? PALE : PAINT, 8));
  }
  p.push(box(0, 2.32, 0, 1, 0.1, 0.42, 0x5c3f28), box(0, 1.0, 0.18, 1, 0.12, 0.08, 0x5c3f28), box(0, 1.0, -0.18, 1, 0.12, 0.08, 0x5c3f28));
  if (seed) p.push(...at(roundShield(0, 1.38, 0.2, 0.3, PAINT, PALE), 0, 0, Math.PI));
  return { parts: p };
}
function paintedPier(): Model {
  const p: Part[] = [cyl(0, -0.4, 0, 0.56, 0.58, C.SOIL, 8), box(0, -0.2, 0, 0.5, 3.1, 0.5, 0x6b4a2f), box(0, 0.1, 0, 0.53, 0.5, 0.53, TAR), box(0, 1.72, 0, 0.54, 0.24, 0.54, PAINT), box(0, 1.96, 0, 0.56, 0.18, 0.56, PALE), box(0, 2.14, 0, 0.56, 0.2, 0.56, PAINT)];
  p.push(box(0, 2.9, 0, 0.64, 0.12, 0.64, 0x5c3f28), cone(0, 3.02, 0, 0.42, 0.5, PAINT, 4, Math.PI / 4), cyl(0, 3.44, 0, 0.09, 0.14, C.GOLD, 6));
  return { parts: p };
}
const paintedTower = (): Model => watch({
  post: 0x6b4a2f, floor: 0x8d6b46, rail: 0x5c3f28, roof: PAINT, pitch: WATCH_PITCH.B,
  body: (f) => [
    box(0, -0.2, 0.84, 1.5, 3.1, 0.16, 0x7a5535), box(0, 0.05, 0.86, 1.4, 0.5, 0.16, TAR),
    ...Array.from({ length: 5 }, (_, i) => box(-0.6 + i * 0.3, 2.16, 0.86, 0.285, 0.56, 0.15, i % 2 ? PALE : PAINT)),
    ...Array.from({ length: 4 }, (_, i) => box(-0.45 + i * 0.3, 0.56, 0.915, 0.03, 1.56, 0.03, shade(0x7a5535, 0.7))),
    box(0, 2.72, 0.87, 1.7, 0.14, 0.2, 0x5c3f28), ...(f % 2 ? roundShield(0, 1.45, 0.95, 0.36, PAINT, PALE) : [box(0, 1.15, 0.92, 0.13, 0.55, 0.05, C.WINDOW)]),
    brace(-0.72, 2.92, 0, 3.95, 0.86, 0x5c3f28, 0.12), brace(0.72, 2.92, 0, 3.95, 0.86, 0x5c3f28, 0.12),
  ],
  breast: (_, y) => [box(0, y, 1.2, 2.5, 0.78, 0.09, 0x7a5535), ...Array.from({ length: 5 }, (_, i) => box(-0.96 + i * 0.48, y + 0.12, 1.24, 0.24, 0.5, 0.06, i % 2 ? PALE : PAINT)), box(0, y + 0.78, 1.2, 2.6, 0.1, 0.18, 0x5c3f28)],
});
const paintedLookout = (): Model => lookout({ leg: 0x6b4a2f, tie: 0x5c3f28, plank: 0x8d6b46, roof: PAINT, pitch: LOOKOUT_PITCH.B, cab: (_, y) => [...openCab(y, PAINT, 0x5c3f28), box(0, y + 0.3, 0.75, 1.3, 0.16, 0.06, PALE)], rail: (_, y) => [box(0, y + 0.72, 1.22, 2.6, 0.09, 0.16, 0x5c3f28), box(0, y + 0.3, 1.22, 2.5, 0.26, 0.05, PALE), ...[-1.22, -0.4, 0.4].map((x) => box(x, y, 1.22, 0.1, 0.76, 0.1, PAINT))] });

// ---------- log C: laid logs between posts, stakes in front ----------

const DARKLOG = [0x6f4e31, 0x7b5838, 0x65462b, 0x745233];

function laidSpan(seed: number): Model {
  const p: Part[] = [box(0, -SKIRT, 0, 1, SKIRT + 0.183, 0.62, C.ROCK_D)];
  const R = 0.19;
  for (let i = 0; i < 6; i++) p.push(log(0, 0.18 + i * 0.355, 0, R, 1, DARKLOG[(i * 3 + i) % 4]!, 0, 8));
  // A post either side of the logs every other metre, pegged through; short stakes along the top.
  if (seed) for (const s of [-1, 1]) p.push(box(0, -0.3, s * 0.25, 0.22, 2.75, 0.16, C.TIMBER), box(0, 2.0, s * 0.34, 0.08, 0.08, 0.06, CUTWOOD), box(0, 0.9, s * 0.34, 0.08, 0.08, 0.06, CUTWOOD));
  for (const x of [-0.36, -0.12, 0.12, 0.36]) p.push(cyl(x, 2.26, 0, 0.07, 0.26 + (Math.abs(x) > 0.2 ? 0.05 : 0), DARKLOG[1]!, 6), cone(x, 2.52 + (Math.abs(x) > 0.2 ? 0.05 : 0), 0, 0.068, 0.24, CUTWOOD, 6));
  // Sharpened stakes leaning out at the foot.
  for (const x of seed ? [-0.3, 0.3] : [0]) p.push({ s: 'cone', x, y: 0.2, z: -0.66, w: 0.19, h: 1.35, d: 0.19, c: CUTWOOD, n: 6, rx: -0.75 });
  return { parts: p };
}
/** Laid logs crossing at the corners of a square, their ends sticking out. */
const cabin = (w: number, y0: number, rows: number, R = 0.17): Part[] => Array.from({ length: rows }, (_, i) => [-1, 1].flatMap((s) => {
  const c = DARKLOG[(i * 3 + (s > 0 ? 1 : 0)) % 4]!;
  const a = log(0, y0 + i * R * 1.88, s * w, R, w * 2 + 0.64 - (i % 3) * 0.06, c, 0, 8);
  const b = log(s * w, y0 + (i + 0.5) * R * 1.88, 0, R * 0.99, w * 2 + 0.61 - ((i + 1) % 3) * 0.06, c, Math.PI / 2, 8);
  return [a, b];
})).flat();
function laidPier(): Model {
  return { parts: [box(0, -0.4, 0, 1.3, 0.62, 1.3, C.ROCK_D), ...cabin(0.42, 0.18, 8, 0.165), box(0, 2.72, 0, 1.3, 0.12, 1.3, C.TIMBER), cone(0, 2.84, 0, 1.0, 0.62, 0x6b4d35, 4, Math.PI / 4), cone(0, 3.1, 0, 0.6, 0.42, 0x7a593d, 4, Math.PI / 4)] };
}
function laidTower(): Model {
  const m = watch({
    post: DARKLOG[0]!, floor: 0x8d6b46, rail: C.TIMBER, roof: SHINGLE, pitch: WATCH_PITCH.C,
    body: () => [brace(-0.76, 3.1, 0.76, 3.98, 0.86, C.TIMBER, 0.12), brace(0.76, 3.1, -0.76, 3.98, 0.92, C.TIMBER, 0.12), box(0, 1.5, 0.93, 0.13, 0.5, 0.28, C.WINDOW)],
    breast: (f, y) => Array.from({ length: 3 }, (_, i) => log(0, y - 0.02 + i * 0.27, 1.18, 0.145, 2.62 - ((i + f) % 3) * 0.05, DARKLOG[(i + f) % 4]!, 0, 8)),
  });
  return { ...m, parts: [...m.parts, ...cabin(0.86, 0.12, 9, 0.17)] };
}
const laidLookout = (): Model => lookout({ leg: DARKLOG[0]!, tie: C.TIMBER, plank: 0x8d6b46, roof: SHINGLE, pitch: LOOKOUT_PITCH.C, cab: (f, y) => [...Array.from({ length: 3 }, (_, i) => log(0, y + i * 0.26, 0.72, 0.14, 1.64 - ((i + f) % 3) * 0.05, DARKLOG[(i + f) % 4]!, 0, 8)), box(-0.72, y, 0.72, 0.14, 1.85, 0.14, C.TIMBER)], rail: (_, y) => poleRail(y, DARKLOG[1]!) });

// ---------- 7p, 11c: walls that nobody keeps up, and what raiders make of them ----------

const aged = (m: Look): Look => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, sorted(v)]));

/** What each look is made of inside: fortress rubble, field stones in mortar, brick behind the limewash. */
const INSIDE: Record<StoneLook, Innards> = {
  A: { heart: 0x4a4640, stones: [0x6f6b63, 0x7c776d, 0x5f5b54], dust: 0x6e6a60 },
  B: { heart: 0x453f35, stones: [0x8f8674, 0x7d7a73, 0x726c62], dust: 0x6f6858 },
  C: { heart: 0x6e4030, stones: [0x9c5038, 0x8a452f, 0xa49781], dust: 0xa08f76 },
};
type Steps = readonly [readonly Bite[], readonly Bite[], readonly Bite[]];
/** Where a look's walls can break: the face over its foot (y0 to the walk), the parapet up to its cap, what stands on it. */
interface Shape { y0: number; cap: number; merlon: number; front: number; inner: number }
const SHAPE: Record<StoneLook, Shape> = {
  A: { y0: 0.48, cap: 0.75, merlon: 0.78, front: 0.9, inner: 0.65 },
  B: { y0: 0.36, cap: 0.7, merlon: 0.64, front: 0.72, inner: 0.65 },
  C: { y0: 0.58, cap: 0.56, merlon: 0.86, front: 0.68, inner: 0.65 },
};
/**
 * The spans' breaks, as you look at the outside: x in metres, height 0 to 1 up the face, 1 to 2 up
 * the parapet, 2 to 3 up the merlon, 9 all that's above. Each span its own, so neighbours differ.
 */
const SPANS: readonly { out: Steps; in: Steps; late: number; crack: readonly [number, number] }[] = [
  {
    out: [[[0.1, 0.5, 2.7, 9], [-0.44, -0.2, 0.62, 0.8]], [[-0.34, 0.5, 1.95, 9], [-0.02, 0.5, 1.55, 9], [0.16, 0.42, 1.2, 9], [-0.14, 0.34, 0.5, 0.92], [-0.3, 0.16, 0.3, 0.5]], [[-0.5, 0.5, 1.6, 9], [-0.32, 0.5, 1.28, 9], [-0.14, 0.5, 0.9, 9], [-0.3, 0.5, 0.42, 0.97], [-0.42, 0.3, 0.12, 0.42]]],
    in: [[], [], [[-0.1, 0.4, 0.5, 0.88], [-0.25, 0.22, 0.25, 0.5], [0.1, 0.5, 1.02, 9]]], late: 0, crack: [-0.2, 1.8],
  },
  {
    out: [[[-0.5, -0.12, 2.55, 9], [0.3, 0.5, 1.75, 9]], [[-0.5, 0.34, 1.95, 9], [-0.5, -0.1, 1.5, 9], [-0.4, 0.06, 0.62, 0.94], [-0.18, 0.24, 0.36, 0.62]], [[-0.5, 0.5, 1.3, 9], [-0.5, 0.32, 0.9, 9], [-0.5, 0.3, 0.55, 0.97], [-0.38, 0.12, 0.2, 0.55]]],
    in: [[], [], [[-0.5, -0.1, 0.62, 0.9], [-0.5, -0.1, 1.02, 9]]], late: 0.04, crack: [0.18, 1.7],
  },
  {
    out: [[[-0.12, 0.12, 2.75, 9], [0.12, 0.36, 0.26, 0.44]], [[0.02, 0.5, 2.3, 9], [0.28, 0.5, 1.5, 9], [0.08, 0.5, 0.2, 0.52], [0.24, 0.5, 0.52, 0.72]], [[-0.5, 0.5, 2, 9], [-0.12, 0.5, 1.6, 9], [0.14, 0.5, 1.02, 9], [-0.1, 0.5, 0.14, 0.72], [0.12, 0.5, 0.72, 0.94]]],
    in: [[], [], [[-0.3, 0.14, 0.2, 0.62], [0.1, 0.5, 1.02, 9]]], late: LATE, crack: [-0.22, 1.9],
  },
  {
    out: [[[-0.2, 0.05, 1.8, 9]], [[-0.36, 0.2, 1.65, 9], [-0.2, 0.06, 1.3, 9], [-0.36, 0.1, 0.55, 0.9]], [[-0.42, 0.5, 1.7, 9], [-0.3, 0.36, 1.2, 9], [-0.44, 0.24, 0.3, 0.94], [-0.2, 0.4, 0.14, 0.4]]],
    in: [[], [], [[-0.3, 0.2, 0.5, 0.9]]], late: 0.02, crack: [0.25, 1.4],
  },
];

/** A stone span that breaks down in three steps, the walk's floor whole to the last. */
function crumbling(m: Model, look: StoneLook, k: number): Model {
  const [h, own] = [SHAPE[look], SPANS[k]!];
  const y = (v: number): number => (v > 8 ? 9 : v <= 1 ? h.y0 + (WALK - h.y0) * v : v <= 2 ? WALK + (v - 1) * h.cap : WALK + h.cap + (v - 2) * h.merlon);
  const real = (s: Steps): Steps => s.map((b) => b.map(([x0, x1, y0, y1]): Bite => [x0, x1, y(y0), y(y1)])) as unknown as Steps;
  const [cx, cy] = own.crack;
  const cracks = [
    ...round([...crack(k * 7 + 1, cx, y(cy), h.front, y(cy) - WALK + 0.1), ...crack(k * 7 + 2, cx + 0.1, WALK - 0.25, T / 2 + 0.045, 1.1)], Math.PI),
    ...crack(k * 7 + 3, -cx, WALK - 0.2, T / 2 + 0.045, 0.8, 0.05, BREAK[0] + 0.06),
  ];
  const faces: Face[] = [{ ry: Math.PI, z: T / 2, deep: 0.33, top: WALK, bites: real(own.out) }, { ry: 0, z: h.inner, deep: 0.2, top: WALK, bites: real(own.in) }];
  const heaps = [...outside(rubbleAt(900 + k * 5, -0.5, 0.5, T / 2 + 0.05, INSIDE[look], own.late)), ...rubbleAt(950 + k * 5, -0.45, 0.45, T / 2 + 0.05, INSIDE[look], own.late + 0.02, 0, 0.42).filter((_, i) => i % 2 === 0)];
  // A stone or two on the walk, by its edges.
  const strewn: Part[] = [[-0.3 + k * 0.17, -0.44], [0.28 - k * 0.15, 0.42]].map(([x, z], i) => ({ ...box(x!, WALK - 0.01, z!, 0.22, 0.13 - i * 0.03, 0.17, INSIDE[look].stones[(i + k) % 3]!, 0.5 + k + i), worn: BREAK[1 + i]! + own.late }));
  return { ...m, parts: [...broken([...m.parts, ...cracks], faces, INSIDE[look], own.late), ...heaps, ...strewn] };
}

/** A square block (pier or tower) that breaks on all four sides: `bites` by side, as you look at it. */
function square(m: Model, look: StoneLook, z: number, deep: number, top: number, bites: readonly Steps[], extra: Part[] = []): Model {
  return { ...m, parts: [...broken([...m.parts, ...extra], QUARTERS.map((ry, f): Face => ({ ry, z, deep, top, bites: bites[f % bites.length]! })), INSIDE[look], 0.03)] };
}

const PIER: readonly Steps[] = [
  [[], [[0.2, 0.7, 1.5, 2.0], [0.4, 1.2, 1.1, 1.5]], [[-0.3, 0.75, 1.3, 2.0], [0.1, 1.2, 0.7, 1.3]]],
  [[], [[-0.5, 0.1, 1.0, 1.45]], [[-1.2, 0.2, 0.9, 1.6], [-0.7, 0.3, 1.6, 2.0]]],
  [[], [[-1.2, -0.45, 1.3, 1.8]], [[-1.2, -0.1, 1.0, 1.8], [-0.3, 0.45, 0.7, 1.3]]],
  [[], [[0.0, 0.5, 1.35, 1.95]], [[-0.4, 0.6, 1.2, 1.98], [-0.1, 0.4, 0.75, 1.2]]],
];
function brokenPier(m: Model, look: StoneLook): Model {
  const z = { A: 0.99, B: 0.82, C: 0.83 }[look];
  const cracks = [0, 2].flatMap((f) => round(crack(60 + f, -0.35, WALK - 0.2, z + 0.045, 1.2), QUARTERS[f]!));
  const out = square(m, look, z, 0.3, WALK, PIER, cracks);
  const heap = around((f) => rubbleAt(980 + f, -z, z, z + 0.05, INSIDE[look], 0.03, 1, f % 2 ? 0 : 0.55));
  if (look !== 'B') return { ...out, parts: [...out.parts, ...heap] };
  // The little roof falls in: its hips are left.
  const t3 = BREAK[2] + 0.03;
  const y = WALK + 2.1;
  return { ...out, parts: [...out.parts.map((p) => (p.s === 'cone' && p.y > WALK + 1 ? { ...p, gone: t3 } : p)), ...hips(y, 0.76, 0.72, 0.09, t3), ...heap] };
}
/** The four hip rafters of a roof whose covering is gone, `a` out at the foot and `h` high, with a lath or two. */
function hips(y: number, a: number, h: number, t: number, worn: number): Part[] {
  const run = Math.hypot(a * Math.SQRT2, h);
  const lean = Math.atan2(h, a * Math.SQRT2);
  const beam = (l: number, up: number, out: number, ry: number, tk: number, tilt: number): Part => ({ s: 'box', x: Math.cos(ry) * out, y: y + up - l / 2, z: -Math.sin(ry) * out, w: l, h: tk, d: tk, c: C.TIMBER, rz: -tilt, ry, worn });
  const p: Part[] = [];
  for (let k = 0; k < 4; k++) {
    p.push(beam(run, h / 2, (a * Math.SQRT2) / 2, Math.PI / 4 + (k * Math.PI) / 2, t, lean));
    if (k !== 2 && a > 1) p.push(beam(Math.hypot(a, h), h / 2, a / 2, (k * Math.PI) / 2, t * 0.8, Math.atan2(h, a)));
  }
  return p;
}

/** What stands on a pier: half its height is left at the last. */
function brokenDress(m: Model, look: StoneLook, z: number, x: number): Model {
  const c = SHAPE[look].cap;
  // (B's posts carry its roof beams.)
  const post: Steps = [[], [[x + 0.02, 2, WALK + c * 0.95, 9]], [[-2, 2, WALK + c * 0.72, 9], [x - 0.05, 2, WALK + c * 0.4, 9]]];
  const side: Steps = [[], [[-0.1, 0.35, WALK + c * 0.7, 9], [0.1, 0.35, WALK + c * 0.35, 9]], [[-0.45, 0.7, WALK + c * 0.55, 9], [-0.2, 0.4, WALK + c * 0.2, 9]]];
  const cracks = x ? [] : crack(77, -0.3, WALK + c - 0.05, z + 0.19, c * 0.8);
  return { ...m, parts: broken([...m.parts, ...cracks], [{ ry: 0, z: z + 0.2, deep: 0.6, top: 0, bites: x ? post : side }], INSIDE[look], 0.03) };
}

/** The bites in a tower's top: its parapet `w` wide from y (its cap `cap` over it), its merlons above; `top` where they stop. */
function crown(f: number, w: number, y: number, cap: number, top = 9): Steps {
  const h = w / 2;
  const q = (x0: number, x1: number, k: number): Bite => [x0 * h, x1 * h, y + cap * k, top];
  const by: Steps[] = [
    [[q(-0.12, 0.05, 0.8)], [q(-0.35, 0.4, 0.96), q(-0.1, 0.3, 0.5)], [q(-1.1, 0.5, 0.9), q(-0.75, 0.4, 0.5), q(-0.35, 0.25, 0.12)]],
    [[], [q(0.35, 1.1, 0.96)], [q(-0.3, 1.1, 0.85), q(0.1, 1.1, 0.4), q(0.35, 0.7, 0.1)]],
    [[q(-0.62, -0.45, 0.8)], [q(-1.1, -0.3, 0.96), q(-0.8, -0.45, 0.6)], [q(-1.1, 0.35, 0.8), q(-1.1, -0.2, 0.35)]],
    [[], [q(-0.3, 0.25, 0.7)], [q(-0.6, 1.1, 0.92), q(-0.4, 0.75, 0.45), q(0.1, 0.6, 0.15)]],
  ];
  return by[f % 4]!;
}
const both = (a: Steps, b: Steps): Steps => [0, 1, 2].map((i) => [...a[i]!, ...b[i]!]) as unknown as Steps;

const TOWER: readonly Steps[] = [
  [[[-0.9, -0.5, 3.0, 3.3]], [[0.2, 0.8, 2.6, 3.2], [0.0, 0.6, 3.2, 3.6]], [[-0.1, 1.2, 2.3, 3.2], [-0.3, 0.8, 3.2, 4.0], [0.3, 1.2, 1.6, 2.3]]],
  [[[0.3, 0.75, 2.3, 2.6]], [[-1.2, -0.6, 3.9, 4.6]], [[-1.2, -0.2, 3.5, 4.7], [-0.9, 0.2, 2.9, 3.5], [0.4, 1.0, 1.4, 2.1]]],
  [[[0.4, 0.8, 3.4, 3.7]], [[-0.7, 0.0, 1.7, 2.3]], [[-0.9, 0.3, 1.5, 2.6], [-0.5, 0.6, 2.6, 3.1], [0.6, 1.2, 3.8, 4.6]]],
  [[[-0.7, -0.3, 4.1, 4.4]], [[0.3, 1.2, 3.6, 4.2]], [[-0.2, 1.2, 3.4, 4.4], [0.1, 0.9, 2.7, 3.4], [-1.2, -0.5, 1.5, 2.2]]],
];
function brokenTower(m: Model, look: StoneLook): Model {
  const over = { A: 0.34, B: 0.3, C: 0.28 }[look];
  const cap = { A: 0.73, B: 0.93, C: 0.5 }[look];
  const cracks = QUARTERS.flatMap((ry, f) => round([...crack(130 + f, 0.5 - f * 0.3, 4.4 - f * 0.4, S / 2 + 0.045, 1.6, 0.075), ...crack(140 + f, f * 0.25 - 0.5, 2.3, S / 2 + 0.045, 1.0, 0.065, BREAK[0] + 0.08)], ry));
  const out = square(m, look, S / 2, 0.3, DECK - 0.3, [0, 1, 2, 3].map((f) => both(TOWER[f]!, crown(f, S + over * 2, DECK, cap, look === 'B' ? DECK + 1 : 9))), cracks);
  const heap = around((f) => rubbleAt(990 + f, -S / 2 - 0.1, S / 2 + 0.1, S / 2 + 0.15, INSIDE[look], 0.03, 2, 0.95));
  if (look !== 'B') return { ...out, parts: [...out.parts, ...heap] };
  // The roof falls in: its rafters are left, and the post its flag stands on.
  const t3 = BREAK[2] + 0.03;
  const y = DECK + 2.04;
  const king: Part = { ...box(0, y, 0, 0.13, 1.9, 0.13, C.TIMBER), worn: t3 };
  const parts = out.parts.map((p) => (p.skin || p.laid || (p.y > DECK + 1.2 && p.worn !== undefined && p.rx) ? { ...p, gone: t3 } : p));
  return { ...out, parts: [...parts, ...hips(y, 1.45, 1.85, 0.12, t3), king, ...heap] };
}

/** The stair and engine towers' tops (their sides break panel by panel: stairTower.ts). */
function brokenCore(m: Model, look: StoneLook): Model {
  const w = { A: 4.68, B: 4.6, C: 4.56 }[look];
  const cap = { A: 0.73, B: 0.93, C: 0.5 }[look];
  const faces = QUARTERS.map((ry, f): Face => ({ ry, z: 2, deep: 0.1, top: 0, bites: crown(f, w, STAIR_ROOF, cap, look === 'B' ? STAIR_ROOF + 1.44 : 9) }));
  return { ...m, parts: broken(m.parts, faces, INSIDE[look], 0.03) };
}

/** A log span whose points rot off here and there, with fresh boards nailed across the worst of it on both faces. */
function splitting(m: Model, seed: number): Model {
  let n = 0;
  const parts = m.parts.map((p) => (p.s === 'cone' && p.y > 1 && (n++ + seed) % 2 === 0 ? { ...p, gone: wearAt(((n * 29 + seed * 53) % 90) / 100) } : p));
  // As far out as the logs themselves.
  const face = Math.max(...m.parts.filter((p) => p.s === 'cyl' && p.h > 0.9).map((p) => p.w / 2));
  const board = (y: number, z: number, w: number, tilt: number, c: number, from: number): Part => ({ s: 'box', x: 0, y: y - w / 2, z, w, h: 0.17, d: 0.05, c, rz: tilt, worn: wearAt(from) });
  // (Tilted parts stand by their middle: props.ts.)
  for (const s of [-1, 1]) parts.push(board(seed ? 1.95 : 1.2, s * (face + 0.03), 0.86, 0.14 * s, 0xc39a63, 0.35 + seed * 0.3));
  parts.push(board(seed ? 0.75 : 1.98, -face - 0.03, 0.7, -0.2, 0xb08a58, 0.8));
  return { ...m, parts: snapped(parts, seed) };
}

/** 11c: past half condition the logs snap: some at step 2, all but a few at step 3, each at its own height, splintered; laid logs break short. */
function snapped(parts: Part[], seed: number): Part[] {
  const out: Part[] = [];
  const cutAt = new Map<string, readonly [number, number]>();
  const laid = parts.some((p) => p.s === 'cyl' && Math.abs(p.rz ?? 0) > 0.1 && p.w > 0.3);
  for (const p of parts) {
    const lying = Math.abs(p.rz ?? 0) > 0.1;
    if (lying && p.s === 'cyl' && p.y > 1.4 && p.h > 0.9 && p.w > 0.3) {
      // The upper laid logs: half of one is left, then nothing of the top ones.
      const t = BREAK[p.y > 1.8 ? 1 : 2] + seed * 0.04;
      const l = 0.4 + seed * 0.15;
      out.push({ ...p, gone: t }, { ...p, x: (seed ? 1 : -1) * (0.5 - l / 2), h: l, worn: t });
      continue;
    }
    const upright = !lying && !p.rx && (p.s === 'cyl' || p.s === 'cone') && p.y + p.h > 1.3;
    if (!upright) {
      // Rails, shields and boards up there go with the logs they're on.
      const high = p.y + (lying ? p.w / 2 : p.h / 2);
      const t = p.worn && high > 1.5 ? BREAK[1] : (p.worn ? high > 1 : high > 1.3) ? BREAK[2] : 0;
      out.push(t ? { ...p, gone: Math.min(p.gone ?? 9, t) } : p);
      continue;
    }
    if (laid) {
      // Laid logs: the short stakes along the top go with the log under them.
      out.push({ ...p, gone: Math.min(p.gone ?? 9, BREAK[1] + seed * 0.04) });
      continue;
    }
    const key = p.x.toFixed(2);
    if (!cutAt.has(key)) {
      const n = cutAt.size + seed * 2;
      cutAt.set(key, [n % 3 === 0 ? BREAK[1] + seed * 0.04 : BREAK[2] + seed * 0.04, n % 3 === 0 ? 1.45 : [1.75, 1.15, 0.85][n % 3]!]);
    }
    const [t, y] = cutAt.get(key)!;
    out.push({ ...p, gone: Math.min(p.gone ?? 9, t) });
    if (p.y < y && p.h > 0.9) out.push({ ...p, h: y - p.y, worn: t, gone: undefined }, { ...cone(p.x + 0.04, y - 0.02, p.z, p.w * 0.36, 0.34, CUTWOOD, 5), worn: t }, { ...cone(p.x - 0.07, y - 0.02, p.z + 0.03, p.w * 0.2, 0.2, CUTWOOD, 4), worn: t });
    else if (p.y < y && p.y + p.h > y) out.push({ ...p, h: y - p.y, worn: t, gone: undefined });
  }
  // Splintered lengths at the foot.
  for (const [i, x] of [-0.2, 0.25].entries()) out.push({ ...log(x, 0.0, -0.62 - i * 0.22 - seed * 0.08, 0.11, 0.8 - i * 0.2, i ? 0x8c6540 : 0x7a5638, 0.3 - i * 0.9 + seed, 6), worn: BREAK[1 + i]! });
  return out;
}

const STONE: Record<StoneLook, () => Look> = {
  A: () => stone('A', fortSpan, [fortPier(), fortPost(), fortSide()], fortTower, FORT_STAIR),
  B: () => stone('B', fieldSpan, [fieldPier(), fieldPost(), fieldSide()], fieldTower, FIELD_STAIR),
  C: () => stone('C', limeSpan, [limePier(), limePost(), limeSide()], limeTower, LIME_STAIR),
};
const LOGS: Record<LogLook, () => Look> = {
  A: () => logs(stoutSpan, stoutPier, stoutTower, stoutLookout),
  B: () => logs(paintedSpan, paintedPier, paintedTower, paintedLookout),
  C: () => logs(laidSpan, laidPier, laidTower, laidLookout),
};
function stone(look: StoneLook, span: (seed: number, merlon: boolean) => Model, [pier, post, side]: [Model, Model, Model], tower: () => Model, stair: StairLook): Look {
  const m = stairModels(stair, INSIDE[look]);
  return aged({
    ...m, stairCore: brokenCore(m.stairCore, look), engineCore: brokenCore(m.engineCore, look),
    wallSpanA: crumbling(span(81, true), look, 0), wallSpanB: crumbling(span(93, true), look, 1), wallSpanC: crumbling(span(105, true), look, 2), wallSpanPlain: crumbling(span(117, false), look, 3),
    wallPier: brokenPier(pier, look), wallPierPost: brokenDress(post, look, { A: 0.8, B: 0.66, C: 0.68 }[look], { A: 0.8, B: 0.66, C: 0.68 }[look]), wallPierSide: brokenDress(side, look, { A: 0.82, B: 0.66, C: 0.7 }[look], 0), towerWall: brokenTower(tower(), look),
  });
}
function logs(span: (seed: number) => Model, pier: () => Model, tower: () => Model, look: () => Model): Look {
  return aged({ palisadeSpanA: splitting(span(0), 0), palisadeSpanB: splitting(span(1), 1), palisadePier: pier(), towerTimber: tower(), towerLookout: look() });
}

/** A: fortress stone, B: frontier fieldstone, C: limewash and brick. */
export type StoneLook = 'A' | 'B' | 'C';
/** A: stout peeled logs, B: painted, C: laid logs and stakes. */
export type LogLook = 'A' | 'B' | 'C';
export const WALL_MODELS = ['wallSpanA', 'wallSpanB', 'wallSpanC', 'wallSpanPlain', 'wallPier', 'wallPierPost', 'wallPierSide', 'towerWall', 'palisadeSpanA', 'palisadeSpanB', 'palisadePier', 'towerTimber', 'towerLookout', ...STAIR_MODELS] as const;
export type WallModel = (typeof WALL_MODELS)[number];
export const wallModels = (s: StoneLook, l: LogLook): Look => ({ ...STONE[s](), ...LOGS[l]() });
/** How high a brazier stands on each tower: on the stone one's floor, on the roof's peak of the timber ones. */
export const towerLifts = (l: LogLook): Record<string, number> => ({ towerWall: 5.62, towerTimber: watchTop(WATCH_PITCH[l]), towerLookout: lookoutTop(LOOKOUT_PITCH[l]) });

/** The gates keep their shapes and take the look's colours: stone parts by how light they were, timber by a tint. */
export function gateColours(parts: Part[], s: StoneLook, l: LogLook): Part[] {
  const lum = (c: number): number => (((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255)) / 3;
  let n = 0;
  return parts.map((p) => {
    const [r, g, b] = [(p.c >> 16) & 255, (p.c >> 8) & 255, p.c & 255];
    const grey = r >= g && g > b && r - b < 22 && r > 70;
    if (grey) {
      const k = lum(p.c) / lum(C.STONE);
      if (s === 'A') return p;
      if (s === 'B') return { ...p, c: shade(FIELD[(n++ * 5) % FIELD.length]!, Math.min(1.15, k)) };
      return { ...p, c: k < 0.85 ? C.WARM_D : k > 1.15 ? BRICK : shade(LIME, 0.96 + ((n++ * 3) % 4) * 0.02) };
    }
    const brown = r > g && g > b && r - b > 25 && r - b < 95 && r < 160 && g / r > 0.55;
    if (!brown) return p;
    if (l === 'A') return { ...p, c: p.s === 'cone' ? CUTWOOD : shade(p.c, 1.18) };
    if (l === 'B') return { ...p, c: p.s === 'cone' ? (n++ % 2 ? PALE : PAINT) : shade(p.c, 0.92) };
    return { ...p, c: p.s === 'cone' ? CUTWOOD : shade(p.c, 0.88) };
  });
}
