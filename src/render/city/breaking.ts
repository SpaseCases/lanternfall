// 11c: stone walls that break down in three steps (owner, 2026-12-24): cracks and chips first, then
// the top stones fall and bites open in the face, then a ragged, half-broken wall with rubble at its
// foot. It works on a finished model: a face's bites are rectangles; every part they touch is cut or
// dropped from that step's wear on (`gone`), and what's left of it takes its place (`worn`). So it's
// the rule of wearing.ts still: no new draws, no new layout, render-only. Nothing goes right through:
// a thick part keeps its heart behind `deep`, and a floor (a broad thin slab) is never touched.
// Below half condition is raiders' work, so steps 2 and 3 lie past WORN_MOST.

import type { Part } from '../props.ts';
import { at, box, cone, rng, shade } from './kit.ts';
import { centred } from './masonry.ts';

/** The wear each step starts from; a model may add a little (`late`) so neighbours don't break together. */
export const BREAK = [0.27, 0.52, 0.74] as const;
/** The most a model may be late. */
export const LATE = 0.06;

/** What isn't there any more, as you look at a face: x0, x1, y0, y1 (metres). */
export type Bite = readonly [number, number, number, number];

/** What a look is made of inside: the wall's heart, the stones in it, the dust of its rubble. */
export interface Innards { heart: number; stones: readonly number[]; dust: number }

export interface Face {
  /** Its turn from +z, how far out it lies, and how deep it can be bitten. */
  ry: number;
  z: number;
  deep: number;
  /** Up to here there's wall behind it; over it only a parapet, with nothing behind to show. */
  top: number;
  /** What each step takes; a later step keeps the bites of those before. */
  bites: readonly [readonly Bite[], readonly Bite[], readonly Bite[]];
}

const MANY = 9;
/** How much of a small stone a bite must take for it to fall. */
const TAKEN = 0.35;

const lies = (p: Part, ry: number): 'along' | 'across' | undefined => {
  if (p.s !== 'box' || p.rx || p.rz || p.mv || p.arms) return undefined;
  const t = (((p.ry ?? 0) - ry) / (Math.PI / 2)) % 2;
  const k = Math.round(t);
  return Math.abs(t - k) > 1e-3 ? undefined : k % 2 ? 'across' : 'along';
};

/** What bites leave of a rectangle: strips, joined up and down where they can be. */
function left([x0, x1, y0, y1]: Bite, bites: readonly Bite[]): Bite[] {
  const ys = [...new Set([y0, y1, ...bites.flatMap((b) => [b[2], b[3]])])].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b);
  const out: [number, number, number, number][] = [];
  for (let i = 0; i + 1 < ys.length; i++) {
    const [a, b] = [ys[i]!, ys[i + 1]!];
    let runs: [number, number][] = [[x0, x1]];
    for (const [bx0, bx1, by0, by1] of bites) if (by0 < b - 1e-6 && by1 > a + 1e-6) runs = runs.flatMap(([u, v]): [number, number][] => (bx1 <= u || bx0 >= v ? [[u, v]] : [[u, Math.min(v, bx0)], [Math.max(u, bx1), v]]));
    for (const [u, v] of runs) {
      if (v - u < 0.05) continue;
      const under = out.find((o) => Math.abs(o[3] - a) < 1e-6 && Math.abs(o[0] - u) < 1e-6 && Math.abs(o[1] - v) < 1e-6);
      if (under) under[3] = b;
      else out.push([u, v, a, b]);
    }
  }
  return out.filter((o) => o[3] - o[2] >= 0.03);
}
const touches = (r: Bite, b: Bite): boolean => b[0] < r[1] - 1e-3 && b[1] > r[0] + 1e-3 && b[2] < r[3] - 1e-3 && b[3] > r[2] + 1e-3;

/** A part bitten into on one face: itself until then, and what's left of it after. A thick wall's heart goes in `hearts`. */
function bitten(p: Part, f: Face, from: readonly number[], hearts: Set<Part>): Part[] {
  const [c, s] = [Math.cos(f.ry), Math.sin(f.ry)];
  const [lx, lz] = [p.x * c - p.z * s, p.x * s + p.z * c];
  const way = lies(p, f.ry);
  const round = p.s === 'box' || p.s === 'roof' ? undefined : p.w;
  const turned = !way && Math.abs(Math.cos((p.ry ?? 0) - f.ry)) < 0.5;
  const [w, d] = way === 'across' || turned ? [p.d, p.w] : [p.w, round ?? p.d];
  const lying = Math.abs(p.rz ?? 0) > 0.1 || Math.abs(p.rx ?? 0) > 0.1;
  const [y0, y1] = lying ? [p.y + p.w / 2 - 0.06, p.y + p.w / 2 + 0.06] : [p.y, p.y + p.h];
  const back = f.z - f.deep;
  if (p.mv || p.skin || lz + d / 2 < back + 0.02) return [p]; // behind it all
  if (way && w > 0.7 && d > 0.7 && p.h < 0.3) return [p]; // a floor
  const block = way && w > 0.25 && w <= 0.7 && d > 0.2 && d <= 0.7 && p.h <= 0.95; // a merlon, a post's foot
  const small = !way || (!block && w <= 0.7 && p.h <= 0.95);
  const thick = lz - d / 2 < back - 0.15; // a wall keeps a heart; a parapet's slab goes whole
  if (!small && !block && w <= 0.7) return [p]; // a post, or the next face's end
  if (small && ((thick && d > 0.7) || (w < 0.3 && p.h > 1.4 && !lying))) return [p]; // or a flagpole
  const me: Bite = [lx - w / 2, lx + w / 2, y0, y1];
  // The bites that touch it, step by step.
  const by = f.bites.map((_, i) => f.bites.slice(0, i + 1).flat().filter((b) => touches(me, b)));
  if (!by[2]!.length) return [p];
  const [born, dies] = [p.worn ?? 0, p.gone ?? MANY];
  const life = (a: number, b: number): Pick<Part, 'worn' | 'gone'> | undefined => {
    const [u, v] = [Math.max(a, born), Math.min(b, dies)];
    return u >= v ? undefined : { ...(u > 0 ? { worn: u } : {}), ...(v < MANY ? { gone: v } : {}) };
  };
  if (small) {
    const all = w * (y1 - y0);
    for (const [i, bites] of by.entries()) {
      const rest = left(me, bites).reduce((n, r) => n + (r[1] - r[0]) * (r[3] - r[2]), 0);
      if (rest > all * (1 - TAKEN)) continue;
      const l = life(0, from[i]!);
      return l ? [{ ...p, worn: undefined, gone: undefined, ...l }] : [];
    }
    return [p];
  }
  const out: Part[] = [];
  const put = (r: Bite, z0: number, z1: number, l: Pick<Part, 'worn' | 'gone'>): void => {
    const [x, z] = [(r[0] + r[1]) / 2, (z0 + z1) / 2];
    out.push({ s: 'box', x: x * c + z * s, y: r[2], z: -x * s + z * c, w: r[1] - r[0], h: r[3] - r[2], d: z1 - z0, c: p.c, ry: f.ry, ...l });
  };
  const [z0, z1] = [thick ? back : lz - d / 2, lz + d / 2];
  if (thick) {
    put(me, lz - d / 2, back, life(0, MANY)!);
    hearts.add(out[0]!);
  }
  // A step that takes nothing more of it leaves the pieces of the one before.
  let since = 0;
  for (let i = 0; i <= 3; i++) {
    const was = i ? by[i - 1]! : [];
    if (i < 3 && by[i]!.length === was.length) continue;
    const l = life(since, i < 3 ? from[i]! : MANY);
    // (A solid tower's, whole, reaches into the heart behind it: what's built into the wall still ends inside it, not through a thin slab.)
    if (l) for (const r of was.length ? left(me, was) : [me]) put(r, thick && d > 1.6 && !was.length ? z0 - 0.14 : z0, z1, l);
    if (i < 3) since = from[i]!;
  }
  return out;
}

/** Every part of a model, bitten on each of its faces. */
export function broken(parts: Part[], faces: readonly Face[], in_: Innards, late = 0): Part[] {
  const from = BREAK.map((b) => b + late);
  let p = parts;
  // Coloured last: a heart's other sides are still skin until their own face is cut.
  const hearts = new Set<Part>();
  for (const f of faces) p = p.flatMap((q) => bitten(q, f, from, hearts));
  p = p.map((q) => (hearts.has(q) ? { ...q, c: in_.heart } : q));
  for (const [i, f] of faces.entries()) p = [...p, ...at(torn(f, i * 31 + Math.round(late * 500), in_, from), 0, 0, f.ry)];
  return p;
}

/** The wall's own stones showing in a bite's back, and lying on its ledge. */
function torn(f: Face, seed: number, in_: Innards, from: readonly number[]): Part[] {
  const r = rng(9000 + seed);
  const p: Part[] = [];
  const back = f.z - f.deep;
  for (const [i, bites] of f.bites.entries()) {
    for (const [x0, x1, y0, y1] of bites) {
      if (y1 > f.top || (x1 - x0) * (y1 - y0) < 0.08) continue; // nothing behind a parapet
      const n = Math.max(1, Math.min(2, Math.round((x1 - x0) * (y1 - y0) * 4)));
      for (let k = 0; k < n; k++) {
        const w = Math.min(x1 - x0 - 0.04, 0.2 + r() * 0.16);
        const h = Math.min(y1 - y0, 0.14 + r() * 0.12);
        const x = x0 + w / 2 + ((k + r() * 0.8) / n) * Math.max(0, x1 - x0 - w);
        p.push({ ...box(x, k % 2 ? y0 + r() * (y1 - y0 - h) : y0, back + 0.03, w, h, 0.1 + r() * 0.2, shade(in_.stones[Math.floor(r() * in_.stones.length)]!, 0.8 + r() * 0.25)), worn: from[i]! });
      }
    }
  }
  return p;
}

const DARK = 0x2b2723;

/** `at` round the origin, for parts with cracks among them: a mesh keeps no turn of its own, so its points turn. */
export function round(parts: Part[], ry: number): Part[] {
  const [c, s] = [Math.cos(ry), Math.sin(ry)];
  return at(parts, 0, 0, ry).map((p) => (p.s === 'mesh' ? { ...p, v: p.v!.map((n, i, v) => (i % 3 === 0 ? n * c + v[i + 2]! * s : i % 3 === 2 ? n * c - v[i - 2]! * s : n)) } : p));
}

/** A crack running down a face (built on +z at depth z) from (x, y), `len` long, jagged. */
export function crack(seed: number, x: number, y: number, z: number, len: number, wide = 0.07, from: number = BREAK[0]): Part[] {
  const r = rng(seed);
  const n = Math.max(2, Math.round(len / 0.22));
  const p: Part[] = [];
  let side = r() < 0.5 ? -1 : 1;
  // Flat strips facing out, two triangles each; a stretch is a part, so a bite takes just what it covers.
  const strip = (x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, worn: number): void => {
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const [a, b, c, d] = [[x0 - w0 / 2 - mx, y0 - my, 0], [x1 - w1 / 2 - mx, y1 - my, 0], [x1 + w1 / 2 - mx, y1 - my, 0], [x0 + w0 / 2 - mx, y0 - my, 0]] as const;
    p.push({ s: 'mesh', x: mx, y: my, z: z + 0.008, w: 0.06, h: 0.06, d: 0.01, c: DARK, v: [...a, ...b, ...c, ...a, ...c, ...d], worn });
  };
  for (let i = 0; i < n; i++) {
    const l = (len / n) * (0.85 + r() * 0.3);
    const nx = x + side * l * (0.1 + r() * 0.75);
    strip(x, y, nx, y - l, wide * 1.35 * (1.1 - (i / n) * 0.7), wide * 1.35 * (1.1 - ((i + 1) / n) * 0.7), from + 0.025 * i);
    // It forks once.
    if (i === 1) strip(x, y, x - side * 0.2, y - 0.24, wide * 0.8, 0.02, from + 0.1);
    (x = nx), (y -= l);
    if (r() < 0.7) side = -side;
  }
  return p;
}

/** Fallen stone at the foot of a face at depth z, from x0 to x1: a few stones from step 2 on, a bank of them at step 3. */
export function rubbleAt(seed: number, x0: number, x1: number, z: number, in_: Innards, late = 0, few = 3, bank = 0.75): Part[] {
  const r = rng(seed);
  const [t2, t3] = [BREAK[1] + late, BREAK[2] + late];
  const p: Part[] = [];
  const stone = (x: number, y: number, out: number, s: number, from: number): void => {
    p.push({ ...centred({ s: 'box', x, z: z + out, w: s * 1.3, h: s * 0.8, d: s, c: shade(in_.stones[Math.floor(r() * in_.stones.length)]!, 0.9 + r() * 0.22), ry: r() * 6.28, rx: 0.12 + r() * 0.35 }, y), worn: from });
  };
  const wide = x1 - x0;
  for (let i = 0; i < few; i++) stone(x0 + ((i + 0.2 + r() * 0.6) / few) * wide, 0.06, 0.25 + r() * 0.6, 0.2 + r() * 0.16, t2 + i * 0.03);
  if (bank <= 0) return p;
  const n = Math.max(1, Math.round(wide / 0.7));
  for (let i = 0; i < n; i++) {
    const h = bank * (0.8 + r() * 0.35);
    p.push({ ...cone(x0 + ((i + 0.3 + r() * 0.4) / n) * wide, -0.35, z + 0.16 + r() * 0.14, 0.95 + r() * 0.2, h + 0.35, shade(in_.dust, 0.92 + r() * 0.16), 6, r() * 3), open: true, worn: t3 });
  }
  const more = Math.round(wide * 4.5);
  for (let i = 0; i < more; i++) {
    const out = 0.18 + ((i * 0.618) % 1) * 0.85;
    stone(x0 + ((i + r()) / more) * wide, Math.max(0.05, bank * (1 - out / 1.05)), out, 0.25 + r() * 0.2, t3);
  }
  return p;
}
