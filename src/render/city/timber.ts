// Buildings pass: carpentry shared by the building models.

import type { Part } from '../props.ts';
import { box, C, cone, cyl, roof, shade } from './kit.ts';
import { centred, disc } from './masonry.ts';
import { flag } from './moving.ts';

/** A timber between two points on a face in the x-y plane (z is the face depth). */
export function brace(x1: number, y1: number, x2: number, y2: number, z: number, c: number, t = 0.1): Part {
  const L = Math.hypot(x2 - x1, y2 - y1);
  const rz = Math.atan2(-(x2 - x1), y2 - y1);
  // A part turned on z sits with its centre at y + w / 2 (see props.ts), so lower it by that.
  return { s: 'box', x: (x1 + x2) / 2, y: (y1 + y2) / 2 - t / 2, z, w: t, h: L, d: 0.05, c, rz };
}

/** A ladder leaning toward -z: its foot stands at (x, z) and its top rests `top` up, `lean` metres nearer. */
export function ladder(x: number, z: number, top: number, lean: number, w = 0.38, c: number = C.LOG): Part[] {
  const a = Math.atan2(lean, top);
  const p: Part[] = [];
  for (const s of [-1, 1]) p.push(centred({ s: 'box', x: x + (s * w) / 2, z: z - lean / 2, w: 0.06, h: Math.hypot(top, lean), d: 0.06, c, rx: -a }, top / 2 + 0.01));
  for (let y = 0.28; y < top - 0.1; y += 0.32) p.push(box(x, y, z - (lean * (y + 0.02)) / top, w - 0.03, 0.045, 0.045, shade(c, 1.15)));
  return p;
}

/** Planked or plastered triangles closing a gable roof's ends (ridge along x), a hair proud of the courses. */
export const gables = (y: number, z: number, w: number, h: number, d: number, c: number): Part[] => [-1, 1].map((sx) => roof(sx * (w / 2 + 0.005), y + 0.01, z, 0.04, h * 0.78, d * 0.78, c));

/** A round pole or rope from one point to another, whatever its slant. */
export function rod(a: readonly [number, number, number], b: readonly [number, number, number], r: number, c: number, n = 5): Part {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const flat = Math.hypot(dx, dz);
  return centred({ s: 'cyl', x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, w: r * 2, h: Math.hypot(flat, dy), d: r * 2, c, n, rx: Math.atan2(flat, dy), ry: Math.atan2(dx, dz) }, (a[1] + b[1]) / 2);
}

/** The boards along both slopes of both gables (ridge along x), standing proud of the roof's ends. */
export function vergeBoards(y: number, z: number, w: number, h: number, d: number, c: number, wide = 0.16): Part[] {
  const L = Math.hypot(h, d / 2);
  const lean = Math.atan2(d / 2, h);
  const p: Part[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    // Set in from the slope by half the board's width, so its top edge lies along the roof's.
    p.push(centred({ s: 'box', x: sx * (w / 2 + 0.03), z: z + sz * (d / 4 - (wide / 2 - 0.02) * Math.cos(lean)), w: 0.07, h: L, d: wide, c, rx: -sz * lean }, y + h / 2 - (wide / 2 - 0.02) * Math.sin(lean)));
  }
  return p;
}

/** A gable end's frame, facing +z at depth `z` over a wall `d` wide: king post, collar, two braces, a tie beam. `win`: leave the middle for a window. */
export function gableFrame(y: number, z: number, h: number, d: number, c: number, win = false): Part[] {
  const collar = y + h * 0.4;
  const half = (d / 2) * (0.6 - 0.12 / h) - 0.05; // its top corners stay under the slope
  const p: Part[] = [box(0, collar, z, half * 2, 0.1, 0.05, c), box(0, y, z, d * (1 - 0.2 / h) - 0.02, 0.11, 0.054, c)];
  if (win) for (const s of [-1, 1]) p.push(box(s * 0.31, y, z, 0.09, h * 0.4, 0.05, c));
  else p.push(box(0, y, z, 0.11, h * 0.4, 0.05, c));
  p.push(box(0, collar, z, 0.11, h * 0.46, 0.05, c));
  for (const s of [-1, 1]) p.push(brace(s * d * 0.38, y + 0.05, s * d * 0.2, collar + 0.04, z, c, 0.09));
  return p;
}

/** The town's arms, facing +z: a red shield with a gilt band, `s` metres wide, its top at y. */
export function crest(x: number, y: number, z: number, s: number): Part[] {
  return [
    box(x, y - s * 0.62, z, s, s * 0.62, 0.05, C.BANNER),
    centred({ s: 'roof', x, z, w: 0.05, h: s * 0.52, d: s, c: C.BANNER, rx: Math.PI, ry: Math.PI / 2 }, y - s * 0.62 - s * 0.26),
    box(x, y - s * 0.52, z, s - Math.max(0.01 * s, 0.006), s * 0.24, 0.07, C.GOLD),
  ];
}

/** A round painted shield hung on a wall facing +z: a rim, a face in two colours, an iron boss. */
export function roundShield(x: number, y: number, z: number, r: number, a: number, b: number): Part[] {
  return [disc(x, y, z, r, 0.06, C.IRON, 12), disc(x, y, z + 0.02, r * 0.86, 0.06, a, 12), box(x, y - r * 0.8, z + 0.024, r * 0.42, r * 1.6, 0.065, b), disc(x, y, z + 0.045, r * 0.26, 0.09, shade(C.IRON, 1.5), 6)];
}

/** The town's flag on its own pole: a stone foot, a gilt finial. `h` is the pole's top. */
export function flagPole(x: number, z: number, h: number, w: number, foot = 0.34): Part[] {
  return [
    ...(foot > 0 ? [box(x, 0, z, foot, 0.2, foot, C.STONE_D)] : []),
    cyl(x, 0.02, z, 0.06, h, C.TIMBER, 6),
    ...flag(x + 0.05, h - w * 0.64 - 0.06, z, w, w * 0.64),
    cone(x, h + 0.02, z, 0.1, 0.24, C.GOLD, 5),
  ];
}
