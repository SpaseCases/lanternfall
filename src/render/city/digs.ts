// The quarry and the mine (2x2 each; milestone 11: rebuilt). Workers stand at the plot's edge on
// whichever side they come from (villagerLife.ts), so neither has a door.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, blob, box, C, cone, cyl, log, rng, shade, thing } from './kit.ts';
import { chunks, DARK, inFrom, leanTo, mound, trodden, tuft } from './dressing.ts';
import { lantern } from './huts.ts';
import { ashlar, centred, disc } from './masonry.ts';
import { working } from './moving.ts';
import { brace, gables, ladder, rod } from './timber.ts';
import { wearAt } from './wearing.ts';
import { gabled } from './worksites.ts';

const SHAKE = 0x7a6a4e;
const TURF = 0x6a7f3d;
const DUST = 0xa89c84;

/** A bench of the quarry's face: blocks still in the rock, cut square in front, no two alike, a paler skin where they were last split. */
function bench(seed: number, x0: number, x1: number, z0: number, z1: number, h: number, c: number): Part[] {
  const r = rng(seed), p: Part[] = [];
  let x = x0;
  while (x < x1 - 0.12) {
    const w = Math.min(x1 - x, 0.34 + r() * 0.42), hh = h * (0.82 + r() * 0.26), d = z1 - z0 - r() * 0.14, tone = shade(c, 0.86 + r() * 0.26);
    const [mx, mz, ry] = [x + w / 2, z0 + d / 2, (r() - 0.5) * 0.1];
    const split = hh * (0.42 + r() * 0.2);
    // A bedding line runs through it: the upper bed is set back a little.
    p.push(box(mx, -0.08, mz, w - 0.015, split + 0.08, d, tone, ry), box(mx, split, mz - 0.02, w - 0.05, 0.03, d - 0.05, shade(c, 0.55), ry), box(mx + (r() - 0.5) * 0.03, split + 0.03, mz - 0.03, w - 0.03, hh - split - 0.03, d - 0.02, shade(tone, 1.08), ry));
    // Wedge holes along a few of them.
    if (r() < 0.55) for (let i = 0; i < 3; i++) p.push(box(mx + (i - 1) * w * 0.27, hh - 0.2, z0 + d - 0.035, 0.035, 0.206, 0.03, shade(c, 0.5), ry));
    x += w;
  }
  return p;
}

/** A tread wheel: two rims, boards to walk on, spokes. Its axle runs along x through (x, y, z). */
function treadWheel(x: number, y: number, z: number, r: number, w: number): Part[] {
  const p: Part[] = [], n = 14, T = C.TIMBER_L;
  const seg = 2 * r * Math.tan(Math.PI / n) + 0.02;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    for (const s of [-1, 1]) p.push(centred({ s: 'box', x: x + (s * w) / 2, z: z + Math.sin(a) * r, w: 0.06 + (i % 2) * 0.01, h: 0.12 + (i % 2) * 0.01, d: seg, c: shade(T, i % 2 ? 1.12 : 0.98), rx: a }, y + Math.cos(a) * r));
    p.push(centred({ s: 'box', x, z: z + Math.sin(a) * (r - 0.03), w: w - 0.04, h: 0.035, d: seg * 0.8, c: shade(T, 0.76 + (i % 3) * 0.08), rx: a }, y + Math.cos(a) * (r - 0.03)));
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + 0.2;
    p.push(rod([x + (s * w) / 2, y - Math.cos(a) * r, z - Math.sin(a) * r], [x + (s * w) / 2, y + Math.cos(a) * r, z + Math.sin(a) * r], 0.035, C.TIMBER, 4));
  }
  return p;
}

/** The quarry: a cliff cut back in steps, a tread-wheel crane lifting a block out of it, a banker mason's shelter, dressed stone waiting. */
export function quarry(): Model {
  const r = rng(9);
  const T = C.TIMBER;
  const p: Part[] = trodden(DUST, [[0.1, -0.2, 1.75, 0.92], [-0.75, 0.75, 1.12, 1.04], [0.85, 0.85, 1.05, 0.98], [0.05, 1.15, 0.7, 1.12]]);
  // The hill behind, turf still on it.
  p.push(...mound(12, [-1.92, 1.92, -1.93, -0.35], (x, z) => (x < -1.1 ? inFrom(z, -1.93, -0.35, 0.36) : inFrom(z, -1.93, -0.8, 0.3)) * inFrom(x, -1.92, 1.92, 0.4) * (2.62 - Math.abs(x + 0.75) * 0.72), C.ROCK, TURF));
  p.push(...bench(14, -1.55, 0.75, -1.5, -0.98, 1.72, C.CUT), ...bench(15, 0.75, 1.75, -1.6, -1.0, 0.98, C.ROCK), ...bench(16, -1.3, 1.1, -1.05, -0.5, 0.98, C.CUT), ...bench(17, -0.75, 0.55, -0.55, -0.12, 0.46, shade(C.CUT, 1.08)));
  // Loosened rubble along the foot of the cuts.
  p.push(...chunks(31, [[0.78, -0.42, 0.34], [1.0, -0.24, 0.22], [-1.05, -0.42, 0.3], [-0.92, -0.2, 0.18], [0.66, 0.02, 0.2], [1.72, 0.95, 0.24], [-0.08, 1.86, 0.17], [0.3, 1.86, 0.14], [-0.5, 0.1, 0.16]], C.CUT));

  // The crane: a tread wheel on the left, its axle winding a rope up the mast and out along the jib.
  const [ax, ay, az] = [-1.5, 0.84, 0.78];
  p.push(...treadWheel(ax, ay, az, 0.76, 0.42), log(-1.29, ay - 0.07, az, 0.07, 1.28, T, 0, 8), log(-0.95, ay - 0.13, az, 0.13, 0.2, C.ROPE, 0, 8));
  for (const x of [-1.83, -1.12]) for (const s of [-1, 1]) p.push(rod([x, 0, az + s * 0.46], [x, ay + 0.06, az - s * 0.04], 0.05, T, 5));
  const [mx, mz] = [-0.95, 0.3];
  p.push(box(mx, 0.02, mz, 0.9, 0.13, 0.18, T), box(mx, 0.02, mz, 0.18, 0.126, 0.9, T), box(mx, 0.1, mz, 0.19, 3.0, 0.19, C.TIMBER_L), box(mx, 3.06, mz, 0.26, 0.08, 0.26, C.IRON));
  for (const [dx, dz] of [[-0.4, 0], [0.4, 0], [0, 0.4]] as const) p.push(rod([mx + dx, 0.13, mz + dz], [mx + dx * 0.16, 1.0, mz + dz * 0.16], 0.045, T, 5));
  const tip: [number, number, number] = [0.28, 3.3, 0.3];
  p.push(rod([mx + 0.06, 1.95, mz], [tip[0] - 0.02, tip[1] - 0.03, mz], 0.075, C.TIMBER_L, 6), rod([mx, 2.98, mz], [tip[0], tip[1], mz], 0.02, C.ROPE, 4), rod([-0.95, ay + 0.1, az], [mx, 3.0, mz + 0.08], 0.018, C.ROPE, 4), rod([mx + 0.08, 1.25, mz], [mx + 0.62, 2.42, mz], 0.045, T, 5));
  p.push(disc(tip[0], tip[1] - 0.1, mz, 0.13, 0.08, T, 10));
  const lx = tip[0] + 0.11;
  p.push(...working([box(lx, 1.5, mz, 0.03, 1.66, 0.03, C.ROPE), box(lx, 1.43, mz, 0.36, 0.06, 0.07, C.IRON), box(lx, 1.0, mz, 0.52, 0.42, 0.4, shade(C.CUT, 1.1)), box(lx - 0.12, 0.985, mz, 0.05, 0.455, 0.43, C.ROPE), box(lx + 0.12, 0.985, mz, 0.05, 0.454, 0.43, C.ROPE)], [0, 0.14, 0], 1.1));

  // The mason's shelter on the right: a shake roof on poles over his bench, a half-cut capital on it.
  const [bx, bz] = [1.28, -0.42];
  p.push(...at(leanTo(41, 1.36, 2.02, 1.55, 1.2, SHAKE, { holes: 2 }), bx, bz));
  for (const x of [-0.56, 0.56]) p.push(cyl(bx + x, 0, bz + 0.1, 0.06, 1.96, T, 6), cyl(bx + x, 0, bz + 1.06, 0.06, 1.6, T, 6), rod([bx + x, 1.94, bz + 0.02], [bx + x, 1.54, bz + 1.14], 0.04, C.TIMBER_L, 5));
  for (const [y, z] of [[1.9, 0.1], [1.5, 1.06]] as const) p.push(rod([bx - 0.68, y, bz + z], [bx + 0.68, y, bz + z], 0.05, C.TIMBER_L, 5));
  p.push(box(bx, 0, bz + 0.5, 0.72, 0.6, 0.46, shade(C.ROCK, 0.9)), cyl(bx, 0.6, bz + 0.5, 0.17, 0.16, shade(C.CUT, 1.12), 8, 1.35), box(bx, 0.76, bz + 0.5, 0.5, 0.13, 0.42, shade(C.CUT, 1.16)), box(bx + 0.33, 0.6, bz + 0.62, 0.05, 0.05, 0.24, C.IRON, 0.5));
  // Dressed blocks on bearers, a column drum, chips, a sledge with one roped on for the road.
  for (const x of [1.0, 1.62]) p.push(box(x, 0, 1.36, 0.1, 0.1, 0.72, T));
  for (const [x, y, z, w, h, d] of [[1.08, 0.1, 1.18, 0.5, 0.3, 0.32], [1.6, 0.1, 1.18, 0.46, 0.3, 0.32], [1.1, 0.1, 1.54, 0.56, 0.3, 0.32], [1.64, 0.1, 1.54, 0.42, 0.3, 0.32], [1.2, 0.388, 1.2, 0.54, 0.28, 0.34], [1.4, 0.388, 1.56, 0.62, 0.28, 0.3], [1.3, 0.656, 1.36, 0.46, 0.26, 0.36]] as const) p.push(box(x, y, z, w, h - 0.012, d, shade(C.CUT, 0.92 + r() * 0.24), (r() - 0.5) * 0.06));
  p.push(...thing([log(0.42, 0.0, 1.5, 0.23, 0.42, shade(C.CUT, 1.06), 0.5, 12), log(0.42, 0.09, 1.5, 0.14, 0.44, shade(C.CUT, 0.9), 0.5, 10)]));
  const sledge: Part[] = [box(0, 0.12, 0, 0.92, 0.07, 0.6, C.TIMBER_L), box(-0.02, 0.19, 0, 0.62, 0.36, 0.42, shade(C.CUT, 1.02)), box(-0.18, 0.18, 0, 0.05, 0.385, 0.45, C.ROPE), box(0.14, 0.18, 0, 0.05, 0.384, 0.45, C.ROPE)];
  for (const s of [-1, 1]) sledge.push(box(0, 0, s * 0.24, 1.12, 0.13, 0.09, T), rod([0.54, 0.08, s * 0.24], [0.86, 0.02, s * 0.06], 0.018, C.ROPE, 4));
  p.push(...at(thing(sledge), -0.72, 1.55, -0.12));
  for (const [x, z, a] of [[0.0, 0.98, 0.3], [0.62, 0.86, 1.4], [0.15, 0.72, 2.1], [0.75, 0.6, 0.8]] as const) p.push(box(x, 0.04, z, 0.13, 0.05, 0.09, shade(C.CUT, 1.18), a));
  p.push(...ladder(-1.35, -0.32, 1.0, 0.2, 0.34, C.TIMBER_L));
  return { parts: p };
}

/** The mine: a turfed hill with a timbered way in, rails and an ore tub before it, and a winding frame over a shaft beside it. */
export function mine(): Model {
  const r = rng(31);
  const T = C.TIMBER, L = C.TIMBER_L, ORE = 0x9a4c2c;
  const p: Part[] = trodden(shade(C.SOIL, 0.95), [[0, -0.2, 1.78, 0.96], [-0.6, 0.95, 0.98, 1.08], [0.85, 0.85, 1.05, 0.86], [1.25, 1.25, 0.62, 0.7]]);
  const mx = -0.62;
  // The hill: big split rock, turf and heather over the top.
  p.push(...mound(33, [-1.93, 1.93, -1.94, -0.1], (x, z) => inFrom(z, -1.94, Math.abs(x + 0.62) < 0.75 ? -0.3 : -0.05, 0.42) * inFrom(x, -1.93, 1.93, 0.45) * (z > -0.75 ? 0.62 : 1) * (2.62 - Math.abs(x + 0.6) * 0.62), C.ROCK_D, TURF));
  p.push(...chunks(34, [[-1.76, 0.05, 0.36], [0.4, -0.02, 0.32], [1.72, -0.12, 0.38]], C.ROCK));
  for (const [x, y, z, k] of [[-1.2, 2.0, -1.1, 1.3], [0.3, 1.95, -1.2, 1.2], [1.1, 1.4, -1.15, 1.1], [0.62, 1.66, -0.95, 1]] as const) p.push({ ...cyl(x, 0, z, 0.09, y + 0.05, C.ROCK_D, 5), laid: true }, ...tuft(x, y, z, k));
  for (const [x, y, z] of [[-0.92, 2.58, -1.42], [-0.3, 2.58, -1.02], [-0.4, 2.55, -1.53]] as const) p.push({ ...cyl(x, 0, z, 0.08, y, C.ROCK_D, 5), laid: true });
  p.push(blob(-0.92, 2.52, -1.42, 0.5, 0.42, 0.46, 0x4f6b34, 1), blob(-0.3, 2.52, -1.02, 0.34, 0.3, 0.34, 0x8a6a86, 1), rod([-0.42, 2.5, -1.55], [-0.36, 3.3, -1.5], 0.045, T, 5), cone(-0.37, 2.9, -1.5, 0.3, 0.55, 0x44612f, 7), cone(-0.36, 3.24, -1.5, 0.21, 0.46, 0x4d6c35, 7));

  // The way in: dry stone either side, frames going back into the dark, a shake porch.
  p.push(box(mx, 0, -0.5, 1.5, 1.72, 0.75, C.ROCK_D), box(mx, 0.02, -0.12, 0.98, 1.44, 0.06, 0x121113), box(mx, 0.02, -0.095, 0.7, 1.16, 0.04, 0x080808));
  for (const s of [-1, 1]) p.push(box(mx + s * 0.86, 0, 0.12, 0.34, 1.34, 0.62, C.ROCK_D), ...at(ashlar(36 + s, -0.16, 0.16, 0.05, 1.325, 0.31, [], 0.95, 0.22, C.ROCK), mx + s * 0.86, 0.12), ...at(ashlar(39 + s, -0.3, 0.3, 0.05, 1.325, 0.17, [], 0.95, 0.22, C.ROCK), mx + s * 0.86, 0.12, (s * Math.PI) / 2), ...chunks(43 + s, [[mx + s * 0.86, 0.02, 0.36], [mx + s * 0.88, 0.28, 0.3]], C.ROCK, 1.27));
  for (const [i, z] of [-0.03, 0.42, 0.86].entries()) {
    for (const s of [-1, 1]) p.push(cyl(mx + s * 0.6, 0, z, 0.095, 1.56, shade(T, 1 + i * 0.12), 7), brace(mx + s * 0.55, 1.12, mx + s * 0.24, 1.56, z, L, 0.09));
    p.push(log(mx, 1.53, z, 0.105, 1.4, shade(L, 0.86 + i * 0.1), 0, 7), ...[-1, 1].map((s) => log(mx + s * 0.705, 1.545, z, 0.09, 0.02, C.LOG_END, 0, 7)));
  }
  p.push(...at([...gabled(1.785, 0, 1.46, 0.66, 1.72, 4, SHAKE, T), ...gables(1.805, 0, 1.46, 0.66, 1.72, L).slice(1)], mx, 0.4, -Math.PI / 2));
  // Crossed picks over it, a lantern under the beam.
  for (const s of [-1, 1]) p.push(brace(mx - s * 0.2, 1.92, mx + s * 0.2, 2.26, 1.2 + (s > 0 ? 0.014 : 0), C.LOG_END, 0.05), brace(mx + s * 0.05, 2.29, mx + s * 0.27, 2.12, 1.21, 0x9aa0a4, 0.06));
  p.push(...lantern(mx + 0.38, 1.54, 0.945));

  // Rails out of the mouth, the tub that runs in and out while they work.
  for (const x of [-0.24, 0.24]) p.push(box(mx + x, 0.085, 0.88, 0.05, 0.05, 1.96, C.IRON));
  for (let i = 0; i < 6; i++) p.push(box(mx + (r() - 0.5) * 0.04, 0.045, 0.08 + i * 0.33, 0.74, 0.045, 0.12, shade(L, 0.8 + r() * 0.3), (r() - 0.5) * 0.08));
  const [tz, by] = [1.36, [0, 0, 0.2] as [number, number, number]];
  const tub: Part[] = [box(mx, 0.26, tz, 0.62, 0.42, 0.68, L), box(mx, 0.27, tz, 0.66, 0.06, 0.72, C.IRON), box(mx, 0.632, tz, 0.67, 0.06, 0.73, C.IRON)];
  for (const s of [-1, 1]) for (const z of [-0.24, 0, 0.24]) tub.push(box(mx + s * 0.318, 0.33, tz + z, 0.03, 0.3, 0.05, C.IRON));
  for (let i = 0; i < 6; i++) tub.push(blob(mx - 0.18 + (i % 3) * 0.18, 0.55, tz - 0.17 + Math.floor(i / 3) * 0.32, 0.28, 0.26, 0.3, shade(ORE, 0.84 + r() * 0.36)));
  for (const x of [-0.24, 0.24]) for (const z of [-0.2, 0.2]) tub.push(box(mx + x, 0.135, tz + z, 0.06, 0.16, 0.16, shade(C.IRON, 1.3)));
  p.push(...working(tub, by, 0.8));

  // The shaft: a log kerb round a black hole, four legs, a big wheel on top and a bucket that comes up on its rope.
  const [sx, sz, top] = [1.05, 0.28, 2.72];
  p.push(box(sx, 0, sz, 0.8, 0.33, 0.8, 0x0c0c0d));
  for (let k = 0; k < 2; k++) for (const s of [-1, 1]) p.push(log(sx, k * 0.19 + 0.0, sz + s * 0.44, 0.1, 1.18, shade(L, 0.86 + r() * 0.25), 0, 6), log(sx + s * 0.44, k * 0.19 + 0.09, sz, 0.1, 1.18, shade(L, 0.86 + r() * 0.25), Math.PI / 2, 6));
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.push(rod([sx + x * 0.6, 0, sz + z * 0.62], [sx + x * 0.2, top, sz + z * 0.17], 0.065, T, 6));
  for (const s of [-1, 1]) {
    p.push(box(sx + s * 0.2, top - 0.08, sz, 0.12, 0.13, 0.74, L), rod([sx + s * 0.5, 0.75, sz - 0.5], [sx + s * 0.3, 1.95, sz + 0.28], 0.035, L, 5), rod([sx + s * 0.5, 0.75, sz + 0.5], [sx + s * 0.32, 1.95, sz - 0.28], 0.035, L, 5));
    p.push(rod([sx - 0.45, 0.98, sz + s * 0.46], [sx + 0.45, 0.98, sz + s * 0.46], 0.04, L, 5), rod([sx - 0.32, 1.9, sz + s * 0.31], [sx + 0.32, 1.9, sz + s * 0.31], 0.04, L, 5));
  }
  // The wheel turns on an axle between the two top beams; its rope goes down the hole and back to the windlass.
  p.push(log(sx, top - 0.02, sz, 0.045, 0.62, C.IRON, 0, 6), log(sx, top + 0.03 - 0.4, sz, 0.4, 0.05, T, 0, 14), ...[-1, 1].map((s) => log(sx + s * 0.045, top + 0.03 - 0.43, sz, 0.43, 0.035, shade(C.IRON, 1.25), 0, 14)), log(sx, top + 0.03 - 0.13, sz, 0.13, 0.16, C.IRON, 0, 8));
  p.push(...working([box(sx, 1.02, sz, 0.028, 1.42, 0.028, C.ROPE), cyl(sx, 0.66, sz, 0.17, 0.28, L, 9, 1.18), cyl(sx, 0.72, sz, 0.19, 0.04, C.IRON, 9), box(sx, 0.93, sz, 0.34, 0.03, 0.03, C.IRON), box(sx, 0.95, sz, 0.05, 0.12, 0.04, C.IRON), blob(sx, 0.83, sz, 0.3, 0.18, 0.28, ORE)], [0, 0.16, 0], 0.8, 1.3));
  const wz = 1.42;
  p.push(rod([sx, top + 0.2, sz + 0.36], [sx, 0.66, wz], 0.016, C.ROPE, 4), log(sx, 0.48, wz, 0.12, 0.62, shade(L, 1.1), 0, 8), log(sx, 0.47, wz, 0.135, 0.22, C.ROPE, 0, 8), log(sx, 0.56, wz, 0.035, 0.98, C.IRON, 0, 6));
  for (const s of [-1, 1]) p.push(rod([sx + s * 0.38, 0, wz - 0.22], [sx + s * 0.38, 0.74, wz + 0.03], 0.045, T, 5), rod([sx + s * 0.38, 0, wz + 0.24], [sx + s * 0.38, 0.72, wz - 0.03], 0.045, T, 5), box(sx + s * 0.5, 0.4, wz, 0.035, 0.42, 0.05, C.IRON));
  // Broken ore heaped by the rails, a shovel stuck in it.
  p.push(...chunks(51, [[0.12, 1.42, 0.46], [0.3, 1.66, 0.36], [0.02, 1.76, 0.3], [0.38, 1.3, 0.26], [0.1, 1.12, 0.22], [1.78, 0.98, 0.26], [1.72, -0.35, 0.3], [-1.55, 0.72, 0.28], [-1.4, 1.0, 0.18]], ORE), ...chunks(61, [[0.16, 1.54, 0.34]], shade(ORE, 1.3), 0.2));
  p.push(rod([0.2, 0.3, 1.5], [0.44, 1.12, 1.44], 0.024, C.LOG_END, 5), box(-1.62, 0, 1.45, 0.42, 0.3, 0.5, L), box(-1.62, 0.28, 1.45, 0.46, 0.05, 0.54, T), box(-1.62, 0.3, 1.45, 0.34, 0.045, 0.42, DARK));
  for (const [i, x] of [-1.72, -1.56].entries()) p.push(rod([x, 0.32, 1.45], [x - 0.02 + i * 0.05, 0.96, 1.3 + i * 0.1], 0.02, C.LOG_END, 4), centred({ s: 'box', x: x - 0.02 + i * 0.05, z: 1.3 + i * 0.1, w: 0.34, h: 0.05, d: 0.05, c: 0x8d9298, ry: i * 0.6 }, 0.95));
  // As it wears, a post sags and stones roll down.
  p.push(...chunks(71, [[-1.2, 0.62, 0.26], [0.02, 0.5, 0.22], [0.55, -0.1, 0.24]], C.ROCK).map((q, i) => ({ ...q, worn: wearAt(0.2 + i * 0.25) })));
  return { parts: p, lights: [[mx + 0.38, 1.28, 1.0]] };
}
