// Milestone 11: small parts shared by the twelve rebuilt buildings: trodden ground with no square
// edge, caps along a pointed roof's corners, lean-to roofs, little gables, and what lies about a yard.

import type { Part } from '../props.ts';
import { at, blob, box, C, cyl, log, rng, roof, shade } from './kit.ts';
import { centred } from './masonry.ts';
import { coverOf, gableCover, laid, type Cover } from './roofing.ts';
import { gables, rod } from './timber.ts';
import { onSlope } from './wearing.ts';

export const DARK = 0x2a2420;

/** Trodden earth or stone dust: patches over one another, each a hair higher, so the yard has a ragged edge. [x, z, radius, tone]. */
export const trodden = (c: number, patches: readonly (readonly [number, number, number, number])[]): Part[] =>
  patches.map(([x, z, r, k], i) => ({ ...cyl(x, -0.05, z, r, 0.075 + i * 0.007, shade(c, k), 9 + (i % 3), 0.95), ry: i * 0.7 }));

/** Poles along the corners of a pointed roof (`pointCover`'s own numbers), over the line where its faces meet. */
export function hipCaps(y: number, r: number, h: number, n: number, c: number, cut = 1, thick = 0.055): Part[] {
  const poles = Array.from({ length: n }, (_, i) => {
    const a = ((2 * i + 1) * Math.PI) / n, [s, k] = [Math.sin(a), Math.cos(a)];
    const top = Math.max(r * (1 - cut), thick * 1.5), foot = r + 0.05;
    return rod([s * foot, y - (0.05 * h) / r + 0.035, k * foot], [s * top, y + h * (1 - top / r) + 0.035, k * top], thick, shade(c, i % 2 ? 0.94 : 1.06), 5);
  });
  // Where they meet, a turned cap covers their ends.
  return cut < 1 ? poles : [...poles, cyl(0, y + h - 0.16, 0, 0.21, 0.23, shade(c, 0.84), 8, 0.86)];
}

/** A single slope falling toward +z from (y1, z 0) to (y0, z run), `w` wide: boards under it and its cover. Turn it on with `at`. */
export function leanTo(seed: number, w: number, y1: number, y0: number, run: number, c: number, o: { cover?: Cover; holes?: number } = {}): Part[] {
  const tilt = Math.atan2(y1 - y0, run), len = Math.hypot(y1 - y0, run);
  return [
    { ...onSlope(0, (y1 + y0) / 2, run / 2, w - 0.03, len, 0.05, tilt, -0.03, shade(c, (o.cover ?? coverOf(c)) === 'thatch' ? 0.8 : 0.5)), laid: true },
    ...laid(seed, { top: [w / 2, y1, 0], low: [w / 2, y0, run] }, c, { holes: 1, ...o }),
  ];
}

/** A little gable facing +z whose ridge runs back into a bigger roof: its front at z 0, `len` deep, eaves at y. `wall`: what closes its front. */
export function gablet(y: number, w: number, h: number, len: number, c: number, wall: number, trim: number): Part[] {
  const over = 0.12;
  const p = at([...gableCover(y, len, h, w, c, 0.04), ...gables(y, 0, len, h, w, wall).slice(1)], 0, over - len / 2, -Math.PI / 2);
  const L = Math.hypot(h, w / 2), lean = Math.atan2(w / 2, h);
  for (const s of [-1, 1]) p.push(centred({ s: 'box', x: s * (w / 4 - 0.015), z: over + 0.015, w: 0.09, h: L + 0.05, d: 0.05, c: trim, rz: s * lean }, y + h / 2 - 0.02));
  return p;
}

/** A ridge covered by a log or a board cap, along x. */
export const ridgeLog = (y: number, z: number, len: number, c: number, r = 0.075): Part[] => [log(0, y - r, z, r, len, c, 0, 7), ...[-1, 1].map((s) => log(s * (len / 2 + 0.005), y - r * 0.8, z, r * 0.8, 0.02, C.LOG_END, 0, 7))];
export const ridgeCap = (y: number, z: number, len: number, c: number, wide = 0.34): Part => roof(0, y - 0.17, z, len, 0.25, wide, c);

/** Split billets with their cut ends toward +z, `n` in the lowest row. */
export function billets(seed: number, x: number, z: number, n: number, rows: number, rad = 0.09, len = 0.5, c = 0x6f5138, square = false): Part[] {
  const r = rng(seed), p: Part[] = [];
  for (let k = 0; k < rows; k++) for (let i = 0; i < n - (square ? 0 : k); i++) {
    const [bx, by, l] = [x + (i - (n - 1 - (square ? 0 : k)) / 2 + (square && k % 2 ? 0.2 : 0)) * rad * 2.02, k * rad * 1.76 - rad * 0.14, len * (0.92 + r() * 0.16)];
    p.push(log(bx, by, z, rad, l, shade(c, 0.8 + r() * 0.35), Math.PI / 2, 6), log(bx, by + rad * 0.17, z + l / 2 + 0.004, rad * 0.83, 0.014, shade(C.LOG_END, 0.86 + r() * 0.24), Math.PI / 2, 6));
  }
  return p;
}

/** Broken stones thrown about: each [x, z, size]. */
export const chunks = (seed: number, list: readonly (readonly [number, number, number])[], c: number, y = -0.04): Part[] => {
  const r = rng(seed);
  return list.map(([x, z, s], i) => ({ ...blob(x, y, z, s, s * (0.6 + r() * 0.3), s * (0.7 + r() * 0.3), shade(c, 0.84 + r() * 0.3)), jag: seed + i, ry: r() * 6 }));
};

/**
 * A hill of broken rock as one skin of triangles: turf where it lies flat, bare rock where it stands
 * steep. `high(x, z)` is how tall it wants to be there (0 off it); heights settle on uneven ledges.
 * Its core is a few plain stumps inside it, which is what the clip check looks at.
 */
export function mound(seed: number, [x0, x1, z0, z1]: readonly [number, number, number, number], high: (x: number, z: number) => number, rock: number, turf: number, step = 0.29): Part[] {
  const r = rng(seed), nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
  const pt: [number, number, number][][] = [];
  for (let j = 0; j <= nz; j++) {
    pt.push([]);
    for (let i = 0; i <= nx; i++) {
      const rim = i === 0 || j === 0 || i === nx || j === nz;
      const x = x0 + (i / nx) * (x1 - x0) + (rim ? 0 : (r() - 0.5) * step * 0.55), z = z0 + (j / nz) * (z1 - z0) + (rim ? 0 : (r() - 0.5) * step * 0.55);
      const h = rim ? 0 : high(x, z);
      pt[j]!.push([x, h < 0.12 ? -0.08 : Math.round(h / 0.42) * 0.42 * 0.7 + h * 0.3 + (r() - 0.5) * 0.12, z]);
    }
  }
  const v: number[] = [], vc: number[] = [];
  const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]): void => {
    if (a[1] < 0 && b[1] < 0 && c[1] < 0) return;
    const [ux, uy, uz, wx, wy, wz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [n0, n1, n2] = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    const flat = n1 / Math.hypot(n0, n1, n2), low = Math.min(a[1], b[1], c[1]);
    v.push(...a, ...b, ...c);
    vc.push(flat > 0.6 && low > 0.25 ? shade(turf, 0.82 + r() * 0.34) : shade(rock, 0.8 + r() * 0.36));
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const [a, b, c, d] = [pt[j]![i]!, pt[j]![i + 1]!, pt[j + 1]![i]!, pt[j + 1]![i + 1]!];
    // Split along the shorter fall, so ledges run on.
    if (Math.abs(a[1] - d[1]) < Math.abs(b[1] - c[1])) tri(a, c, d), tri(a, d, b);
    else tri(a, c, b), tri(b, c, d);
  }
  const top = Math.max(...pt.flat().map((q) => q[1]));
  const p: Part[] = [{ s: 'mesh', x: 0, y: 0, z: 0, w: x1 - x0, h: top, d: z1 - z0, c: rock, v, vc, skin: true }];
  for (const f of [0.2, 0.4, 0.6, 0.8]) {
    const [x, z] = [x0 + f * (x1 - x0), (z0 + z1) / 2], h = high(x, z) * 0.62;
    if (h > 0.3) p.push({ ...cyl(x, 0, z, Math.min(step, (z1 - z0) * 0.2), h, shade(rock, 0.8), 6), laid: true });
  }
  return p;
}
/** How far into the span a..b something is, 0 at its ends and 1 from `soft` metres in. */
export const inFrom = (v: number, a: number, b: number, soft: number): number => Math.max(0, Math.min(1, Math.min(v - a, b - v) / soft));

/** A tuft of grass: three blades. */
export const tuft = (x: number, y: number, z: number, k = 1, c = 0x6f8a3f): Part[] => [[-0.05, 0.02, 0.2], [0.05, 0.03, 0.26], [0, -0.05, 0.17]].map(([dx, dz, h], i) => ({ s: 'cone', x: x + dx! * k, y, z: z + dz! * k, w: 0.09 * k, h: h! * k, d: 0.09 * k, c: shade(c, 0.85 + i * 0.15), n: 3 }) as Part);

/** Upright round posts sharpened at the top. */
export const stakeAt = (x: number, y: number, z: number, h: number, r: number, c: number, n = 6): Part[] => [cyl(x, y, z, r, h, c, n), { ...cyl(x, y + h, z, r, r * 2.4, shade(C.LOG_END, 0.9), n), s: 'cone', t: undefined }];
/** Boards lying flat side by side along z, from x0 to x1. */
export function deck(seed: number, x0: number, x1: number, y: number, z: number, d: number, c: number, step = 0.24): Part[] {
  const r = rng(seed), n = Math.round((x1 - x0) / step), w = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i) => box(x0 + (i + 0.5) * w, y, z, w - 0.014, 0.06, d + (r() - 0.5) * 0.06, shade(c, 0.84 + r() * 0.28)));
}
/** Upright boards of uneven tone facing +z at depth z, over a dark back. */
export function boarding(seed: number, x0: number, x1: number, y0: number, y1: number, z: number, c: number, step = 0.2, rag = 0): Part[] {
  const r = rng(seed), n = Math.max(1, Math.round((x1 - x0) / step)), w = (x1 - x0) / n;
  return [box((x0 + x1) / 2, y0 + 0.01, z - 0.02, x1 - x0 - 0.01, y1 - y0 - 0.02 - rag, 0.03, shade(c, 0.5)), ...Array.from({ length: n }, (_, i) => box(x0 + (i + 0.5) * w, y0, z + (i % 2) * 0.012, w - 0.018, y1 - y0 - r() * rag, 0.05, shade(c, 0.8 + r() * 0.36)))];
}
/** Upright boards closing both gables of a roof whose ridge runs along x: `w` apart, `d` wide at the foot. */
export function gableBoards(seed: number, y: number, w: number, h: number, d: number, c: number, step = 0.21): Part[] {
  const r = rng(seed), p: Part[] = [], n = Math.round(d / step);
  for (const sx of [-1, 1]) for (let i = 0; i < n; i++) {
    const z = -d / 2 + ((i + 0.5) * d) / n, top = h * (1 - (Math.abs(z) + d / n / 2) / (d / 2));
    if (top > 0.05) p.push(box(sx * (w / 2 + 0.03), y, z, 0.05 + (i % 2) * 0.012, top - 0.05, d / n - 0.016, shade(c, 0.82 + r() * 0.34)));
  }
  return p;
}
