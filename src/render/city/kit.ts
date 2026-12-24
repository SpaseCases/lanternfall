// The city's building kit: palette and part helpers (M3b). "Cozy inside, grim walls": warm
// plaster, timber, thatch and red tile for homes and work sites; cold grey stone and dark
// slate for the keep, walls, gates and towers. Everything is code-built parts (src/render/props.ts).

import type { Part } from '../props.ts';

export const C = {
  // grim
  // Round 3: a touch lighter and warmer (weathered limestone, not concrete), so wall faces
  // show their courses instead of going black in shade.
  STONE: 0x88857e,
  STONE_D: 0x66635d,
  STONE_L: 0xa6a298,
  /** The damp course at the foot of a wall: dark stone (it was moss green, which read as grass showing through a gap). */
  DAMP: 0x716e67,
  SLATE: 0x414856,
  SLATE_D: 0x30353f,
  // cozy
  WARM: 0xa49781,
  WARM_D: 0x837866,
  PLASTER: 0xe6d8b6,
  TIMBER: 0x4a3020,
  TIMBER_L: 0x6e4c31,
  THATCH: 0xc49d4f,
  THATCH_D: 0x9f7f3b,
  TILE: 0xa14a31,
  TILE_D: 0x7f3727,
  SHUTTER: 0x3f5f4a,
  // details
  WINDOW: 0x24242a,
  DOOR: 0x5b3b22,
  IRON: 0x3a3b40,
  LOG: 0x7a5534,
  LOG_END: 0xc19b6b,
  ROCK: 0x8d8b86,
  ROCK_D: 0x6c6a66,
  CUT: 0xb3ada0,
  /** The town's cloth and what's drawn on it: 9j dyes both in the crest's colours (props.ts). */
  BANNER: 0x8c1e1e,
  CHARGE: 0xdec461,
  GOLD: 0xd2ab48,
  LAMP: 0xffd685,
  ROPE: 0xb39a6c,
  HAY: 0xd8bd6a,
  SOIL: 0x6b5238,
} as const;

/** Mulberry32: a render-only seeded random (never the sim's). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Colour times k (k < 1 darker), per channel, clamped. */
export function shade(c: number, k: number): number {
  const f = (v: number): number => Math.min(255, Math.max(0, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}

export const rgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
/** How much lighter or darker `c` is than `base`, if it is a shade of it; else 0. */
export function shadeOf(c: number, base: number): number {
  const a = rgb(c);
  const b = rgb(base);
  const k = (a[0] + a[1] + a[2]) / (b[0] + b[1] + b[2]);
  return a.every((v, i) => Math.abs(v - Math.min(255, b[i]! * k)) < 5) ? k : 0;
}
/** A colour's red, green and blue together. */
export const bright = (c: number): number => rgb(c).reduce((a, b) => a + b, 1);

export const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, ry = 0): Part => ({ s: 'box', x, y, z, w, h, d, c, ry });
export const cyl = (x: number, y: number, z: number, r: number, h: number, c: number, n = 8, t = 1): Part => ({ s: 'cyl', x, y, z, w: r * 2, h, d: r * 2, c, n, t });
export const cone = (x: number, y: number, z: number, r: number, h: number, c: number, n = 8, ry = 0): Part => ({ s: 'cone', x, y, z, w: r * 2, h, d: r * 2, c, n, ry });
/** Gable roof, ridge along x (before ry). */
export const roof = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, ry = 0): Part => ({ s: 'roof', x, y, z, w, h, d, c, ry });
export const blob = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, detail = 0): Part => ({ s: 'ico', x, y, z, w, h, d, c, n: detail });
/** A log lying along x (before ry), resting on y. */
export const log = (x: number, y: number, z: number, r: number, len: number, c: number, ry = 0, n = 7): Part => ({ s: 'cyl', x, y, z, w: r * 2, h: len, d: r * 2, c, n, rz: Math.PI / 2, ry });

/** Move parts (after building them around the origin). */
export function at(parts: Part[], dx: number, dz: number, ry = 0): Part[] {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return parts.map((p) => ({ ...p, x: dx + p.x * c + p.z * s, z: dz - p.x * s + p.z * c, ry: (p.ry ?? 0) + ry }));
}

/** One loose thing: the clip check (src/dev/clipChecks.ts) keeps its parts out of everything else. */
let things = 0;
export function thing(parts: Part[]): Part[] {
  const g = ++things;
  return parts.map((p) => ({ ...p, g }));
}

// ---------- small props ----------

export function barrel(x: number, z: number, h = 0.62): Part[] {
  return thing([cyl(x, 0, z, 0.24, h, 0x7b5531, 8, 0.92), cyl(x, h * 0.18, z, 0.255, 0.05, C.IRON, 8), cyl(x, h * 0.72, z, 0.245, 0.05, C.IRON, 8), cyl(x, h, z, 0.2, 0.02, 0x5e3f22, 8)]);
}

export function crate(x: number, z: number, s = 0.5, ry = 0, y = 0): Part[] {
  return thing([box(x, y, z, s, s, s, 0x8a6740, ry), box(x, y + s * 0.45, z, s + 0.02, 0.07, s + 0.02, 0x5e4228, ry)]);
}

export function lanternPost(x: number, z: number, h = 2.1): Part[] {
  return thing([cyl(x, 0, z, 0.06, h, C.IRON, 6), box(x, h - 0.05, z, 0.26, 0.06, 0.26, C.IRON), box(x, h - 0.32, z, 0.2, 0.27, 0.2, C.LAMP), box(x, h - 0.38, z, 0.24, 0.06, 0.24, C.IRON)]);
}

/** Fence along x from x0 to x1 at z (before `at`). */
export function fence(x0: number, x1: number, z: number, h = 0.8): Part[] {
  const out: Part[] = [];
  const n = Math.max(1, Math.round((x1 - x0) / 0.8));
  for (let i = 0; i <= n; i++) out.push(box(x0 + ((x1 - x0) * i) / n, 0, z, 0.09, h, 0.09, C.TIMBER_L));
  out.push(box((x0 + x1) / 2, h * 0.35, z, x1 - x0, 0.07, 0.05, C.TIMBER_L), box((x0 + x1) / 2, h * 0.75, z, x1 - x0, 0.07, 0.05, C.TIMBER_L));
  return out;
}

/** A few lighter and darker stones standing out of a face at depth z (faces +z), between x0..x1, y0..y1, none laid over another. */
export function stones(r: () => number, x0: number, x1: number, y0: number, y1: number, z: number, base: number, count: number, face = 1): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < count * 6 && out.length < count; i++) {
    const w = 0.3 + r() * 0.35;
    const h = 0.2 + r() * 0.12;
    const x = x0 + w / 2 + r() * Math.max(0, x1 - x0 - w);
    const y = y0 + r() * Math.max(0, y1 - y0 - h);
    const c = shade(base, 0.85 + r() * 0.3);
    if (out.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 0.03 && y < q.y + q.h + 0.03 && y + h > q.y - 0.03)) continue;
    out.push(box(x, y, z + face * 0.02, w, h, 0.06, c));
  }
  return out;
}
