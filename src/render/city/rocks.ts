// Buildings pass: broken rock. A crag is a clump of tilted five and six sided stumps of rock with
// weathered tops, so it reads as split stone from any side (the quarry and mine used round balls).
// Also the stone and ore piles you quarry and mine (townView scales them down as they are used up).

import type { Ore } from '../../sim/config.ts';
import type { Part } from '../props.ts';
import { blob, rng, shade } from './kit.ts';
import { centred } from './masonry.ts';

/** One stump of rock and what sits along its axis. */
interface Stump {
  x: number;
  z: number;
  /** Radius at the foot, height, sides, top radius as a share of the foot's. */
  r: number;
  h: number;
  n: number;
  t: number;
  ry: number;
  /** Lean, in radians, about x and z (before `ry`). */
  rx: number;
  rz: number;
}

/** A slice of a stump: from `from` to `to` (metres along its axis, 0 at the ground), `out` proud of its faces. */
function slice(s: Stump, from: number, to: number, out: number, c: number): Part {
  const mid = (from + to) / 2;
  const rad = (at: number): number => s.r * (1 - (1 - s.t) * (at / s.h)) + out;
  const ax = -Math.cos(s.rx) * Math.sin(s.rz);
  const az = Math.sin(s.rx);
  const up = Math.cos(s.rx) * Math.cos(s.rz);
  const x = s.x + mid * (ax * Math.cos(s.ry) + az * Math.sin(s.ry));
  const z = s.z + mid * (-ax * Math.sin(s.ry) + az * Math.cos(s.ry));
  return centred({ s: 'cyl', x, z, w: rad(from) * 2, h: to - from, d: rad(from) * 2, c, n: s.n, t: rad(to) / rad(from), rx: s.rx, rz: s.rz, ry: s.ry }, mid * up);
}

/** A stump with its weathered top; `sunk` metres of it are below the ground so a lean never lifts its foot. */
const stump = (s: Stump, c: number, top: number, sunk = 0.15): Part[] => [slice(s, -sunk, s.h, 0, c), slice(s, s.h - 0.02, s.h + 0.035, -0.035, top)];

/** One boulder of split rock: a faceted lump, turned and tipped, about half as wide as it is long; its foot is sunk. */
function lump(r: () => number, x: number, z: number, w: number, h: number, d: number, c: number): Part {
  // The lump runs from a quarter of its height below the ground up to h.
  const full = h * 1.32;
  return centred({ s: 'ico', x, z, w, h: full, d, c, n: 0, rx: (r() - 0.5) * 0.5, ry: r() * 6, rz: (r() - 0.5) * 0.5 }, h - full / 2);
}

/**
 * A crag filling an ellipse w × d at (x, z), `h` high in the middle and falling to its edges: big
 * faceted masses shouldering each other, with squat split stumps breaking out between them.
 */
export function crag(seed: number, x: number, z: number, w: number, d: number, h: number, c: number, count = 7): Part[] {
  const r = rng(seed);
  const out: Part[] = [];
  const m = Math.min(w, d);
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + r() * 0.5; // the golden angle: spread without rows
    const f = Math.sqrt(i / count);
    const rad = m * (0.44 - 0.17 * f);
    const px = x + Math.cos(a) * f * Math.max(0, w / 2 - rad * 0.85);
    const pz = z + Math.sin(a) * f * Math.max(0, d / 2 - rad * 0.85);
    const tone = shade(c, 0.86 + r() * 0.24);
    const hh = h * (1 - 0.66 * f * f) * (0.84 + r() * 0.22);
    if (i % 3 === 2) out.push(...stump({ x: px, z: pz, r: rad * 0.88, h: hh * 0.8, n: 5 + (i % 2), t: 0.7 + r() * 0.16, ry: r() * 6, rx: (r() - 0.5) * 0.36, rz: (r() - 0.5) * 0.36 }, tone, shade(tone, 1.1)));
    else out.push(lump(r, px, pz, rad * (2 + r() * 0.35), hh, rad * (1.7 + r() * 0.3), tone));
  }
  return out;
}

/** Small loose stones in a ring round a pile. */
function scree(r: () => number, count: number, from: number, to: number, c: number): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < count; i++) {
    const a = ((i + r() * 0.7) / count) * Math.PI * 2;
    const d = from + r() * (to - from);
    const s = 0.12 + r() * 0.1;
    out.push({ ...blob(Math.cos(a) * d, -0.03, Math.sin(a) * d, s, s * 0.75, s * 0.85, shade(c, 0.85 + r() * 0.25)), ry: r() * 6 });
  }
  return out;
}

/**
 * A stone pile: pale limestone standing in broken ledges, a dark bedding line through each, and
 * rough boulders broken off round the foot. Low and wide, with pale flat
 * tops, so it can't be taken for ore from overhead. A valley holds 500 to 900 of these, all drawn
 * at once: keep it under 464 triangles, what the pile before it cost.
 */
export function stonePile(): Part[] {
  const r = rng(72);
  const pale = 0xb4afa2;
  const p: Part[] = [];
  const ledges: [number, number, number, number, number][] = [
    [-0.12, -0.2, 0.5, 0.92, 6], [0.38, 0.06, 0.4, 0.66, 5], [-0.5, 0.14, 0.33, 0.52, 5], [0.12, -0.55, 0.3, 0.6, 5], [0.0, 0.45, 0.32, 0.36, 6],
  ];
  for (const [i, [x, z, rad, h, n]] of ledges.entries()) {
    const s: Stump = { x, z, r: rad, h, n, t: 0.78 + r() * 0.1, ry: r() * 6, rx: (r() - 0.5) * 0.16, rz: (r() - 0.5) * 0.16 };
    const tone = shade(pale, 0.9 + r() * 0.14);
    // The weathered top covers the whole stump and slopes in, so the stump needs no end faces.
    const top = slice(s, h - 0.03, h + 0.04, 0.004, shade(0xcfcabd, 0.96 + r() * 0.08));
    p.push({ ...slice(s, -0.15, h - 0.028, 0, tone), open: true }, { ...top, t: top.t! * 0.88 });
    // The bedding on the tall ones: a sunk-looking darker line, and a thin lip of rock over it.
    if (h > 0.5) p.push({ ...slice(s, h * 0.45, h * 0.45 + 0.03, 0.006 + i * 0.001, shade(tone, 0.68)), open: true });
    if (h > 0.55) p.push(slice(s, h * 0.45 + 0.03, h * 0.45 + 0.13, 0.022, shade(tone, 1.05)));
  }
  // Boulders and chips split off it, no two the same shape, sunk a little (owner, round 3: the even ones read as dice).
  for (const [i, [x, z, s, k]] of ([[-0.6, -0.42, 0.52, 0.74], [0.62, -0.38, 0.46, 0.9], [-0.4, 0.6, 0.44, 0.66], [0.52, 0.5, 0.62, 0.86]] as const).entries()) {
    // Barely tipped, so the broad foot stays under the grass all round.
    const q = lump(r, x, z, s, s * (0.46 + 0.1 * (i % 3)), s * k, shade(pale, 0.88 + r() * 0.16));
    p.push({ ...q, rx: q.rx! * 0.35, rz: q.rz! * 0.35, jag: 3 + i });
  }
  p.push(...scree(r, 5, 0.72, 0.84, pale).map((q, i) => ({ ...q, jag: 11 + i })));
  return p;
}

/** 9e: what tells the seams apart: the rock, the ore bedded in it, its fleck of metal, the scree and the stain on the ground. */
const SEAMS: Record<Ore, { rock: number; ore: number; fleck: number; scree: number; soil: number; big: number }> = {
  ore: { rock: 0x4a4442, ore: 0xa24a26, fleck: 0xd9c48c, scree: 0x743c25, soil: 0x5b3a2b, big: 1 },
  coal: { rock: 0x24242a, ore: 0x0f1014, fleck: 0x8f98a8, scree: 0x1a1a1e, soil: 0x2e2a28, big: 1.25 },
  copper: { rock: 0x6d6a5e, ore: 0x2f9a86, fleck: 0xe08a4e, scree: 0x3f7f70, soil: 0x5d5a42, big: 1.12 },
  goldore: { rock: 0xd2cbbd, ore: 0xd99a1e, fleck: 0xffd95a, scree: 0xb7a27a, soil: 0x8a7550, big: 1 },
};

/**
 * An ore pile: a hump of near-black broken rock with steep splinters standing out of it, rust-red
 * ore bedded in the breaks between them, red scree on stained ground, a few bright flecks of metal.
 * 9e: coal is black and glinting, copper green with orange flecks, gold yellow in white quartz.
 */
export function orePile(kind: Ore = 'ore'): Part[] {
  const S = SEAMS[kind];
  const r = rng(77);
  const dark = S.rock;
  const rust = S.ore;
  const p: Part[] = [{ ...blob(0, -0.12, 0, 1.76, 0.25, 1.66, S.soil, 1), ry: 0.3 }];
  // The hump, then splinters: tall narrow lumps, each leaning its own way.
  for (const [x, z, w, h, d] of [[0.02, -0.02, 1.1, 0.8, 1.0], [-0.46, 0.2, 0.78, 0.6, 0.7], [0.44, 0.24, 0.8, 0.56, 0.74], [0.16, -0.5, 0.84, 0.66, 0.64], [-0.44, -0.36, 0.7, 0.48, 0.66]] as const) p.push(lump(r, x, z, w, h, d, shade(dark, 0.84 + r() * 0.3)));
  for (const [x, z, w, h, rx, rz, k] of [[-0.12, -0.12, 0.62, 1.66, 0.12, 0.16, 1.14], [0.3, 0.06, 0.5, 1.3, 0.2, -0.26, 0.92], [-0.16, 0.36, 0.44, 1.06, -0.16, 0.26, 1.04]] as const) p.push(centred({ s: 'ico', x, z, w, h, d: w * 0.84, c: shade(dark, k), n: 0, rx, rz, ry: r() * 6 }, h * 0.38));
  // Ore bedded in the breaks: half-sunk red lumps up the sides of the hump, each with a fleck of metal on it.
  for (const [i, [a, d, y, s]] of ([[0.5, 0.5, 0.5, 0.36], [1.7, 0.56, 0.4, 0.34], [2.9, 0.5, 0.52, 0.34], [4.1, 0.52, 0.46, 0.38], [5.3, 0.55, 0.4, 0.33]] as const).entries()) {
    // The lumps of some seams are bigger, sunk as deep.
    const k = S.big;
    const x = Math.sin(a) * d;
    const z = Math.cos(a) * d;
    p.push(centred({ s: 'ico', x, z, w: s * 1.1 * k, h: s * k, d: s * k, c: shade(rust, 0.86 + (i % 3) * 0.13), n: 0, ry: r() * 6, rx: 0.3 }, y));
    // Off to one side of the lump, or it reads as an eye.
    if (i !== 2) p.push({ ...blob(Math.sin(a + 0.2) * (d + 0.11), y + 0.02, Math.cos(a + 0.2) * (d + 0.11), 0.09, 0.08, 0.09, S.fleck), ry: r() * 6 });
  }
  // Broken out at the foot.
  for (const [x, z, s] of [[0.66, -0.22, 0.28], [-0.7, 0.0, 0.25], [0.34, 0.66, 0.26], [-0.42, 0.62, 0.23], [-0.2, -0.72, 0.22]] as const) p.push(lump(r, x, z, s, s * 0.62, s * 0.9, shade(rust, 0.76 + r() * 0.34)));
  p.push(...scree(r, 8, 0.74, 0.84, S.scree));
  return p;
}
