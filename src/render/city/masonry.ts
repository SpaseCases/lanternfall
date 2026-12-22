// Buildings pass: stonework shared by the grim models (keep, walls, towers, manor). Everything
// here faces +z and is turned on afterwards with `at`. The rules that keep it from flickering:
// blocks are cut away round openings instead of running through them, and each layer (wall,
// block, surround, glass) stands at its own depth.

import type { Part } from '../props.ts';
import { at, box, C, rng, roof, shade } from './kit.ts';
import { wearAt, wornRoof } from './wearing.ts';

/** A rectangle of a face kept clear of blocks: x0, x1, y0, y1. */
export type Hole = readonly [number, number, number, number];

/** A part given by its centre, whatever its tilt (props.ts sets a tilted part's centre at y + w / 2). */
export function centred(p: Omit<Part, 'y'>, cy: number): Part {
  const lying = Math.abs(p.rz ?? 0) > 0.1 || Math.abs(p.rx ?? 0) > 0.1;
  return { ...p, y: cy - (lying ? p.w : p.h) / 2 };
}

/** A round disc standing on edge, facing +z: its centre at (x, cy), its thickness centred on z. */
export const disc = (x: number, cy: number, z: number, r: number, t: number, c: number, n = 12): Part => centred({ s: 'cyl', x, z, w: r * 2, h: t, d: r * 2, c, n, rx: Math.PI / 2 }, cy);

/**
 * Ashlar blocks proud of a wall face (faces +z at depth z, between x0..x1): courses of
 * staggered blocks in three tones, so the face reads as laid stone, not a grey slab. Blocks stop
 * at the `holes` (windows, doors, loops). `fill`: the share of blocks shown; the gaps are the
 * plain face, which reads as mortar.
 */
export function ashlar(seed: number, x0: number, x1: number, y0: number, y1: number, z: number, holes: readonly Hole[] = [], fill = 0.72, course = 0.36, tone: number = C.STONE): Part[] {
  const r = rng(seed);
  const out: Part[] = [];
  let row = 0;
  for (let y = y0; y + course * 0.8 <= y1; y += course, row++) {
    let x = x0 - (row % 2 ? 0.18 : 0);
    const yb = y + 0.02;
    const h = Math.min(course - 0.05, y1 - yb);
    while (x < x1) {
      const w = (0.42 + r() * 0.3) * (course / 0.36);
      const show = r() < fill;
      const c = shade(tone, 0.86 + r() * 0.24);
      let runs: [number, number][] = show ? [[Math.max(x, x0), Math.min(x + w, x1) - 0.05]] : [];
      for (const [hx0, hx1, hy0, hy1] of holes) {
        if (yb >= hy1 || yb + h <= hy0) continue;
        runs = runs.flatMap(([a, e]): [number, number][] => (e <= hx0 || a >= hx1 ? [[a, e]] : [[a, Math.min(e, hx0)], [Math.max(a, hx1), e]]));
      }
      for (const [a, e] of runs) if (e - a > 0.1) out.push({ ...box((a + e) / 2, yb, z + 0.012, e - a, h, 0.036, c), ...fallen(seed, out.length) });
      x += w;
    }
  }
  return out;
}

/** 7p: one face stone in seven falls out as a building wears. */
const fallen = (seed: number, i: number): { gone?: number } => {
  const h = (Math.imul(i + 1, 2654435761) ^ Math.imul(seed + 7, 40503)) >>> 0;
  return h % 7 === 0 ? { gone: wearAt(((h >>> 8) % 100) / 100) } : {};
};

/** Corner stones, long and short in turn, wrapped round all four corners of a block w × d. */
export function quoins(w: number, d: number, y0: number, y1: number, c: number, step = 0.42): Part[] {
  const out: Part[] = [];
  let k = 0;
  for (let y = y0; y + step * 0.7 <= y1; y += step, k++) {
    const a = k % 2 ? 0.46 : 0.28;
    const b = k % 2 ? 0.28 : 0.46;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(box(sx * (w / 2 - a / 2 + 0.035), y, sz * (d / 2 - b / 2 + 0.035), a, step - 0.09, b, shade(c, k % 2 ? 0.96 : 1.04)));
  }
  return out;
}

/**
 * A round-headed window: a stone surround, dark glass with a mullion and a bar, a sill. (x, y) is
 * the middle of its sill's top; w × h the glass up to where the arch springs. `hole` below gives
 * the matching gap for `ashlar`.
 */
export function archWindow(x: number, y: number, z: number, w: number, h: number, trim: number, glass: number = C.WINDOW): Part[] {
  const r = w / 2;
  return [
    box(x, y, z + 0.02, w + 0.2, h, 0.08, trim),
    disc(x, y + h, z + 0.02, r + 0.1, 0.08, trim),
    box(x, y, z + 0.045, w, h, 0.05, glass),
    disc(x, y + h, z + 0.045, r, 0.05, glass),
    box(x, y, z + 0.06, 0.045, h + r - 0.03, 0.05, trim),
    box(x, y + h * 0.52, z + 0.055, w - 0.02, 0.04, 0.05, trim),
    box(x, y - 0.1, z + 0.06, w + 0.32, 0.1, 0.16, trim),
  ];
}
export const archHole = (x: number, y: number, w: number, h: number): Hole => [x - w / 2 - 0.16, x + w / 2 + 0.16, y - 0.12, y + h + w / 2 + 0.14];

/** An arrow loop in a cut surround, its sill below. (x, y) is the bottom of the loop. */
export function loop(x: number, y: number, z: number, h: number, trim: number, cross = false): Part[] {
  const q = [
    box(x, y - 0.06, z + 0.02, 0.26, h + 0.12, 0.07, trim),
    box(x, y, z + 0.04, 0.09, h, 0.05, C.WINDOW),
  ];
  if (cross) q.push(box(x, y + h * 0.55 - 0.07, z + 0.02, 0.44, 0.2, 0.066, trim), box(x, y + h * 0.55, z + 0.038, 0.32, 0.08, 0.05, C.WINDOW));
  return q;
}
export const loopHole = (x: number, y: number, h: number, cross = false): Hole => [x - (cross ? 0.24 : 0.15), x + (cross ? 0.24 : 0.15), y - 0.08, y + h + 0.08];

/** Parts for a round tower's face `f` of `n`: built facing +z at depth 0, set on the flat of that face. */
export function onDrum(parts: Part[], x: number, z: number, r: number, n: number, f: number): Part[] {
  const a = ((f + 0.5) / n) * Math.PI * 2;
  const flat = r * Math.cos(Math.PI / n);
  return at(parts, x + Math.sin(a) * flat, z + Math.cos(a) * flat, a);
}

/** Blocks on a round tower's faces: scattered, one or none to a face and course. */
export function drumStones(seed: number, x: number, z: number, r: number, n: number, y0: number, y1: number, fill: number, skip: (f: number, y: number) => boolean = () => false, tone: number = C.STONE): Part[] {
  const q = rng(seed);
  const out: Part[] = [];
  const side = 2 * r * Math.sin(Math.PI / n);
  for (let y = y0; y + 0.3 <= y1; y += 0.4) {
    for (let f = 0; f < n; f++) {
      const show = q() < fill;
      const c = shade(tone, 0.86 + q() * 0.24);
      if (show && !skip(f, y)) out.push(...onDrum([box(0, y, 0, side * (0.7 + q() * 0.24), 0.34, 0.05, c)], x, z, r, n, f));
    }
  }
  return out;
}

/** Merlons with weathered caps along a parapet from x0 to x1 (faces +z, thickness t centred on z). */
export function merlons(x0: number, x1: number, count: number, y: number, z: number, w: number, h: number, t: number, c: number, cap: number): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < count; i++) {
    const x = count === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (count - 1);
    out.push(box(x, y, z, w, h, t, c), box(x, y + h, z, w + 0.06, 0.06, t + 0.06, cap));
  }
  return out;
}

/** A slate or tile roof laid in courses, ridge along x: each course lies a little above the one below, so its lower edge shows as a step. */
export function courseRoof(y: number, z: number, w: number, h: number, d: number, n: number, c: number, lift = 0.02, step = 0.05): Part[] {
  const out: Part[] = [];
  for (let k = 0; k < n; k++) {
    const f = k / n;
    // The gable ends step in a hair too, so no two courses share an end plane.
    out.push(roof(0, y + f * h + k * lift, z, w - k * 0.012, h * (1 - f) + (step * 2 * h) / d, d * (1 - f) + step * 2, shade(c, [1, 0.9, 1.07, 0.95][k % 4]!)));
  }
  // 7p: what shows on it as it wears.
  out.push(...wornRoof(y, w, h, d, n, c, lift, step).map((p) => ({ ...p, z: p.z + z })));
  return out;
}
