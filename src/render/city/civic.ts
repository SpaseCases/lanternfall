// 9c: the church and the tavern a town starts with (owner, 2026-12-23: "a smaller wooden church that you upgrade to a
// gothic church", "Same with the tavern"). Each stands on the plot its grand one needs (church.ts, inn.ts), front to +z.
//   church: 5 × 5 tiles: boarded walls, a belfry with a shingled spire, a porch, graves and a yew in a picket fence
//   tavern: 4 × 4 tiles: a stone taproom under a jettied timber floor, a room over the porch, a great chimney, a
//           painted tankard swinging on its post, tables, a cart shed and a rail for horses in the yard

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, cyl, lanternPost, rng, roof, shade, stones, thing } from './kit.ts';
import { ashlar, centred, courseRoof, disc, quoins, type Hole } from './masonry.ts';
import { door, foot, frame, stack, storey, win } from './houses.ts';
import { litPanes, swinging } from './moving.ts';
import { brace, gableFrame, gables, rod, vergeBoards } from './timber.ts';

/** Boarded walls round a w × d block: each course of boards stands a little in or out from the next. */
function boards(w: number, d: number, y0: number, y1: number, c: number, n = Math.round((y1 - y0) / 0.24)): Part[] {
  const h = (y1 - y0) / n;
  return Array.from({ length: n }, (_, i) => box(0, y0 + i * h, 0, w + (i % 2) * 0.03, h, d + (i % 2) * 0.03, shade(c, [1, 0.93, 1.05, 0.96][i % 4]!)));
}

/** A run of picket fence along x from x0 to x1. */
function pickets(x0: number, x1: number, z: number, ry = 0): Part[] {
  const n = Math.max(2, Math.round((x1 - x0) / 0.36));
  const c = 0xb9a888;
  const p: Part[] = [0.2, 0.46].map((y) => box((x0 + x1) / 2, y, 0, x1 - x0, 0.05, 0.04, shade(c, 0.86)));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const post = i === 0 || i === n;
    p.push(box(x, 0, post ? 0 : 0.035, post ? 0.12 : 0.1, post ? 0.76 : 0.6 + (i % 2) * 0.05, post ? 0.12 : 0.035, shade(c, post ? 0.8 : 0.96 + (i % 3) * 0.04)));
  }
  return at(p, ...((ry ? [z, 0] : [0, z]) as [number, number]), ry);
}

function church(): Model {
  const r = rng(91);
  const T = C.TIMBER;
  const WOOD = 0xa98a63;
  const TRIM = 0xe0d3b4;
  const SHINGLE = 0x5f5348;
  const GLASS = 0x2b3f66;
  const RUBY = 0x7a2430;
  const W = 3.5;
  const D = 5.2;
  const H = 2.75;
  const BASE = 0.34;
  const cz = -1.1;
  const p: Part[] = [];
  // A small pointed window in a painted wooden frame, facing +z.
  const pane = (y: number, z: number, w: number, h: number): Part[] => [
    box(0, y - 0.06, z + 0.03, w + 0.16, h + 0.06, 0.1, TRIM), box(0, y, z + 0.045, w, h, 0.1, GLASS), box(0, y + h * 0.42, z + 0.05, w * 0.94, h * 0.22, 0.1, RUBY), box(0, y - 0.1, z + 0.07, w + 0.28, 0.07, 0.16, TRIM),
    roof(0, y + h, z + 0.03, w + 0.16, 0.36, 0.1, TRIM), box(0, y + 0.005, z + 0.06, 0.04, h - 0.01, 0.1, TRIM),
  ].map((q) => (q.s === 'roof' ? { ...q, s: 'roof' as const, w: 0.1, d: w + 0.16, ry: Math.PI / 2 } : q));
  // The nave: a stone foot, boards, corner posts, three windows a side.
  const q: Part[] = [...foot(r, W, D, BASE, C.WARM_D), ...boards(W, D, BASE, H, WOOD), box(0, H - 0.1, 0, W + 0.12, 0.12, D + 0.12, T)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.push(box(sx * (W / 2 - 0.04), BASE, sz * (D / 2 - 0.04), 0.2, H - BASE - 0.05, 0.2, T));
  for (const s of [-1, 1]) for (const x of [-1.6, 0, 1.6]) q.push(...at(at(pane(1.12, W / 2, 0.42, 0.78), x, 0), 0, 0, (s * Math.PI) / 2));
  q.push(...at(pane(1.0, D / 2, 0.62, 1.0), 0, 0, Math.PI));
  const RH = 2.35;
  const RL = D + 0.4;
  const RD = W + 0.64;
  const g: Part[] = [roof(0, H - 0.05, 0, RL - 0.04, 0.24, RD + 0.05, shade(SHINGLE, 0.7)), ...courseRoof(H, 0, RL, RH, RD, 9, SHINGLE, 0.014, 0.042), roof(0, H + RH - 0.12, 0, RL + 0.03, 0.27, 0.34, shade(SHINGLE, 0.75)), ...gables(H + 0.01, 0, RL, RH, RD, WOOD), ...vergeBoards(H + 0.02, 0, RL + 0.02, RH, RD, T)];
  g.push(...at([box(0, H + 0.5, RL / 2 + 0.035, 0.07, 0.85, 0.05, TRIM), box(0, H + 1.05, RL / 2 + 0.036, 0.42, 0.07, 0.054, TRIM)], 0, 0, -Math.PI / 2));
  q.push(...at(g, 0, 0, -Math.PI / 2));
  p.push(...at(q, 0, cz));

  // The belfry stands before the nave, its foot the porch: boards, an open bell stage, a shingled spire.
  const w = 1.9;
  const tz = cz + D / 2 + w / 2 - 0.25;
  const A = 5.2;
  const B = 6.4;
  const t: Part[] = [...foot(r, w, w, BASE, C.WARM_D), ...boards(w, w, BASE, A, shade(WOOD, 1.05))];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) t.push(box(sx * (w / 2 - 0.05), BASE, sz * (w / 2 - 0.05), 0.2, B - BASE, 0.2, T));
  t.push(box(0, A, 0, w + 0.18, 0.13, w + 0.18, T), box(0, B, 0, w + 0.2, 0.13, w + 0.2, T));
  for (let k = 0; k < 4; k++) {
    const o = w / 2 - 0.06;
    t.push(...at([box(0, A + 0.5, o, w - 0.2, 0.08, 0.09, T), ...[-0.5, -0.25, 0, 0.25, 0.5].map((x) => box(x, A + 0.13, o, 0.06, 0.38, 0.05, shade(T, 1.35))), brace(-w / 2 + 0.16, B - 0.42, -w / 2 + 0.5, B + 0.02, o, T, 0.09), brace(w / 2 - 0.16, B - 0.42, w / 2 - 0.5, B + 0.02, o, T, 0.09)], 0, 0, (k * Math.PI) / 2));
  }
  const BRONZE = 0xa67c36;
  const hang = B - 0.16;
  t.push(box(0, hang, 0, w - 0.2, 0.15, 0.16, T), ...swinging([box(0, hang - 0.1, 0, 0.1, 0.12, 0.11, C.IRON), cyl(0, hang - 0.26, 0, 0.17, 0.17, BRONZE, 10, 0.7), cyl(0, hang - 0.6, 0, 0.25, 0.35, BRONZE, 10, 0.68), cyl(0, hang - 0.68, 0, 0.3, 0.09, shade(BRONZE, 1.2), 10, 0.86)], hang, 1.4, 0.08));
  const n = 10;
  const SHh = 3.0;
  t.push(cone(0, B + 0.12, 0, (w / 2 + 0.26) * Math.SQRT2, 0.6, shade(SHINGLE, 0.78), 4, Math.PI / 4));
  for (let k = 0; k < n; k++) t.push(cone(0, B + 0.26 + (k / n) * SHh, 0, (((w + 0.04) * (1 - k / n)) / 2 + 0.035) * Math.SQRT2, SHh * (1 - k / n) + 0.05, shade(SHINGLE, [1, 0.9, 1.08, 0.95][k % 4]!), 4, Math.PI / 4));
  t.push(cyl(0, B + SHh + 0.15, 0, 0.04, 0.8, C.GOLD, 5), blob(0, B + SHh + 0.24, 0, 0.17, 0.17, 0.17, C.GOLD), box(0, B + SHh + 0.66, 0, 0.36, 0.06, 0.06, C.GOLD));
  t.push(...door(0, BASE, w / 2 + 0.015, T, C.WARM, 0x6b3a26), ...at(pane(2.95, w / 2 + 0.015, 0.4, 0.7), 0, 0));
  for (const s of [-1, 1]) t.push(...at(pane(2.95, w / 2 + 0.015, 0.4, 0.7), 0, 0, (s * Math.PI) / 2));
  // A little gabled hood over the door on two posts.
  t.push(...at([roof(0, 2.16, 0, 0.94, 0.12, 1.66, shade(SHINGLE, 0.72)), ...courseRoof(2.2, 0, 0.98, 0.72, 1.62, 3, SHINGLE, 0.014, 0.04), ...gables(2.21, 0, 0.98, 0.72, 1.62, WOOD).slice(0, 2)], 0, w / 2 + 0.42, -Math.PI / 2));
  for (const s of [-1, 1]) t.push(box(s * 0.64, 0, w / 2 + 0.76, 0.24, 0.16, 0.24, C.WARM), box(s * 0.64, 0.16, w / 2 + 0.76, 0.13, 1.99, 0.13, T), box(s * 0.64, 2.08, w / 2 + 0.42, 0.1, 0.11, 0.8, T));
  p.push(...at(t, 0, tz));

  // The churchyard: a fence with a gate to the street, a yew, graves in the grass, a bench.
  const E = 4.55;
  p.push(...pickets(-E, -0.8, E), ...pickets(0.8, E, E), ...pickets(-E + 0.02, E - 0.02, -E), ...pickets(-E + 0.16, E - 0.16, -E, Math.PI / 2), ...pickets(-E + 0.16, E - 0.16, E, Math.PI / 2));
  for (const s of [-1, 1]) p.push(box(s * 0.8, 0, E, 0.17, 1.95, 0.17, T), brace(s * 0.78, 1.5, s * 0.36, 1.93, E, T, 0.08));
  p.push(box(0, 1.93, E, 1.86, 0.11, 0.2, T), ...courseRoof(2.03, E, 2.0, 0.46, 0.92, 2, SHINGLE, 0.014, 0.04));
  for (const [i, z] of [3.05, 3.6, 4.15].entries()) p.push(box((i % 2) * 0.08 - 0.04, 0, z + 0.12, 0.84, 0.13, 0.46, shade(C.WARM, 1 + (i % 2) * 0.06)));
  const YEW = 0x3d5633;
  p.push(...thing([cyl(-3.3, 0, -3.3, 0.13, 0.5, T, 6), blob(-3.3, 0.3, -3.3, 1.4, 1.7, 1.4, YEW, 1), blob(-3.26, 1.5, -3.3, 0.95, 1.25, 0.95, shade(YEW, 1.14), 1)]));
  for (const [x, z, h, k] of [[2.65, -3.6, 0.52, 1], [3.6, -3.5, 0.6, 0.92], [2.7, -2.1, 0.56, 1.06], [3.62, -2.0, 0.46, 0.96], [2.66, -0.6, 0.6, 0.9], [3.6, -0.5, 0.5, 1.04], [-3.5, 0.5, 0.56, 0.94], [-2.6, 0.6, 0.5, 1.02]] as const) {
    const c = shade(C.STONE_L, k);
    p.push(...thing([box(x, 0, z, 0.4, h, 0.11, c), disc(x, h, z, 0.2, 0.104, c, 10), box(x, 0, z + 0.38, 0.44, 0.13, 0.6, shade(C.SOIL, 0.95 + r() * 0.1))]));
  }
  p.push(...thing([box(-2.9, 0.36, 2.9, 1.2, 0.07, 0.34, C.TIMBER_L), ...[-0.42, 0.42].map((x) => box(-2.9 + x, 0, 2.9, 0.1, 0.36, 0.28, T))]));
  p.push(...lanternPost(1.35, 3.75, 1.9));
  return { parts: litPanes(litPanes(p, GLASS), RUBY), lights: [[1.35, 1.65, 3.75]] };
}

/** A tankard with a head of foam, facing +z: s metres tall, standing at y. */
export const tankard = (x: number, y: number, z: number, s: number, t: number, c: number): Part[] => [
  box(x, y, z, s * 0.62, s * 0.8, t, c),
  box(x, y + s * 0.1, z, s * 0.66, s * 0.08, t + 0.012, shade(c, 0.7)),
  box(x, y + s * 0.56, z, s * 0.66, s * 0.08, t + 0.012, shade(c, 0.7)),
  box(x, y + s * 0.8, z, s * 0.7, s * 0.2, t + 0.008, 0xf6f0de),
  box(x + s * 0.42, y + s * 0.6, z, s * 0.24, s * 0.09, t * 0.8, c),
  box(x + s * 0.42, y + s * 0.18, z, s * 0.24, s * 0.09, t * 0.8, c),
  box(x + s * 0.5, y + s * 0.26, z, s * 0.09, s * 0.36, t * 0.8, c),
];

function oldTavern(): Model {
  const r = rng(95);
  const T = 0x3f2a1c;
  const PL = 0xecd3a0;
  const WALL = 0xa99c86;
  const TRIM = 0xc6bb9e;
  const TILE = shade(C.TILE, 0.92);
  const SH = 0x2f5a52;
  const W = 4.6;
  const D = 2.9;
  const BASE = 0.36;
  const F1 = 2.2;
  const F2 = 3.72;
  const z0 = -1.02;
  const bx = -1.0; // the porch and the room over it
  const q: Part[] = [...foot(r, W, D, BASE, shade(C.WARM_D, 1)), box(0, BASE, 0, W, F1 - BASE, D, WALL), ...quoins(W, D, BASE + 0.03, F1 - 0.12, TRIM, 0.38)];
  // Stone below: broad windows on the street, so the taproom's fire shows.
  const wall = (seed: number, len: number, out: number, holes: Hole[], ry: number): void => void q.push(...at(ashlar(seed, -len / 2 + 0.48, len / 2 - 0.48, BASE + 0.04, F1 - 0.14, out, holes, 0.68, 0.3, WALL), 0, 0, ry));
  const wide: Hole[] = [0.5, 1.6].map((x) => [x - 0.42, x + 0.42, 1.0, 2.0]);
  wall(951, W, D / 2, [[bx - 0.62, bx + 0.62, 0, 2.2], ...wide], 0);
  wall(952, W, D / 2, [-1.4, 0, 1.4].map((x): Hole => [x - 0.4, x + 0.4, 1.0, 2.0]), Math.PI);
  wall(953, D, W / 2, [[-0.4, 0.4, 1.0, 2.0]], -Math.PI / 2);
  for (const x of [0.5, 1.6]) q.push(...win(x, 1.45, D / 2, { t: T, w: 0.68, h: 0.62, lights: 3 }), box(x, 1.84, D / 2 + 0.02, 0.92, 0.15, 0.1, TRIM));
  for (const x of [-1.4, 0, 1.4]) q.push(...at([...win(x, 1.45, D / 2, { t: T, w: 0.5, h: 0.5 }), box(x, 1.78, D / 2 + 0.02, 0.74, 0.15, 0.1, TRIM)], 0, 0, Math.PI));
  q.push(...at([...win(0, 1.45, W / 2, { t: T, w: 0.5, h: 0.5 }), box(0, 1.78, W / 2 + 0.02, 0.74, 0.15, 0.1, TRIM)], 0, 0, -Math.PI / 2));
  q.push(...door(bx, BASE, D / 2, T, C.WARM, 0x7a2f28));
  // Timber above, leaning out over the street on its joists.
  const w2 = W + 0.16;
  const d2 = D + 0.26;
  const y2 = F1 + 0.13;
  q.push(box(0, F1, 0, w2 + 0.06, 0.13, d2 + 0.06, T));
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
    const x = -2.07 + i * 0.46;
    if (s > 0 && Math.abs(x - bx) < 0.95) continue;
    q.push(box(x, F1 - 0.1, s * (D / 2 + 0.07), 0.11, 0.105, 0.17, shade(T, 1.35)));
  }
  q.push(...storey(y2, F2, w2, d2, PL, T));
  q.push(...frame(y2, F2, w2, d2 / 2, [[0.42, '-'], [1.74, 'd'], [0.24, '-'], [0.85, 'w'], [0.5, 'x'], [0.85, 'w'], [0.3, '-']], T));
  q.push(...at(frame(y2, F2, w2, d2 / 2, [[0.7, 'x'], [0.9, 'w'], [0.7, '/'], [0.7, '\\'], [0.9, 'w'], [0.7, 'x']], T), 0, 0, Math.PI));
  for (const s of [-1, 1]) q.push(...at(frame(y2, F2, d2, w2 / 2, [[0.8, '/'], [0.9, s < 0 ? 'w' : '-'], [0.8, '\\']], T, -0.004), 0, 0, (s * Math.PI) / 2));
  const wx = (from: number, share: number): number => -w2 / 2 + 0.06 + ((from + share / 2) * (w2 - 0.12)) / 4.9;
  for (const x of [wx(2.4, 0.85), wx(3.75, 0.85)]) q.push(...win(x, y2 + 0.95, d2 / 2, { t: T, w: 0.42, h: 0.46, shut: undefined, flowers: true }));
  for (const s of [-1, 1]) q.push(...at(win(s * 1.17, y2 + 0.95, d2 / 2, { t: T, w: 0.44, h: 0.46 }), 0, 0, Math.PI));
  q.push(...at(win(0, y2 + 0.95, w2 / 2, { t: T, w: 0.46, h: 0.46, shut: SH }), 0, 0, -Math.PI / 2));
  // The main roof, a dormer over the street.
  const RH = 1.95;
  const RW = w2 + 0.4;
  const RD = d2 + 0.62;
  q.push(roof(0, F2 - 0.06, 0, RW - 0.04, 0.24, RD + 0.05, C.TILE_D), ...courseRoof(F2, 0, RW, RH, RD, 6, TILE, 0.016, 0.042), roof(0, F2 + RH - 0.15, 0, RW + 0.03, 0.3, 0.4, C.TILE_D), ...gables(F2 + 0.01, 0, RW, RH, RD, PL), ...vergeBoards(F2 + 0.02, 0, RW + 0.05, RH + 0.12, RD + 0.06, T, 0.14));
  const gz = RW / 2 + 0.03;
  for (const s of [-1, 1]) q.push(...at([...gableFrame(F2 + 0.05, gz, RH * 0.78, RD * 0.78, T, s < 0), ...(s < 0 ? [box(0, F2 + 0.2, gz + 0.006, 0.52, 0.46, 0.05, shade(T, 1.4)), box(0, F2 + 0.25, gz + 0.014, 0.4, 0.36, 0.05, C.WINDOW), box(0, F2 + 0.255, gz + 0.022, 0.036, 0.35, 0.05, shade(T, 1.4))] : [])], 0, 0, (s * Math.PI) / 2));
  q.push(...at([box(0, F2 + 0.42, 0.98, 0.7, 0.66, 0.6, PL), box(0, F2 + 0.52, 1.27, 0.74, 0.55, 0.05, T), box(0, F2 + 0.59, 1.28, 0.5, 0.38, 0.06, C.WINDOW), box(0, F2 + 0.595, 1.288, 0.036, 0.37, 0.06, shade(T, 1.4)),
    ...at([...courseRoof(F2 + 1.07, 0, 1.1, 0.46, 0.98, 2, TILE, 0.016, 0.042), roof(0.555, F2 + 1.08, 0, 0.03, 0.34, 0.72, PL)], 0, 0.82, -Math.PI / 2)], 1.15, 0));
  // The room over the porch: a gable to the street, carried on two carved posts.
  const bw = 1.76;
  const reach = 0.86;
  const bz = d2 / 2 + reach - 0.6;
  const b: Part[] = [box(0, F1 - 0.004, 0, bw + 0.08, 0.135, 1.26, T), ...storey(y2 + 0.002, F2 + 0.003, bw, 1.2, PL, T), ...frame(y2, F2, bw, 0.6, [[0.42, '/'], [0.86, 'w'], [0.42, '\\']], T), ...win(0, y2 + 0.93, 0.6, { t: T, w: 0.6, h: 0.5, lights: 3, shut: SH })];
  for (const s of [-1, 1]) {
    b.push(...at([box(0.16, y2 + 0.67, bw / 2 + 0.011, 0.86, 0.09, 0.05, T), box(0.16, y2, bw / 2 + 0.011, 0.86, 0.12, 0.05, T), box(0.16, F2 - 0.12, bw / 2 + 0.011, 0.86, 0.12, 0.05, T)].map((k) => ({ ...k, x: -s * k.x })), 0, 0, (s * Math.PI) / 2));
    const x = s * (bw / 2 - 0.12);
    b.push(box(x, 0, 0.46, 0.34, 0.24, 0.34, C.WARM), box(x, 0.24, 0.46, 0.18, F1 - 0.24, 0.18, T), box(x, 1.2, 0.46, 0.23, 0.1, 0.23, shade(T, 1.4)), brace(x - s * 0.06, 1.72, x - s * 0.46, F1 - 0.02, 0.46, shade(T, 1.25), 0.1));
  }
  const bl = 2.5;
  const bh = 1.45;
  const bd = bw + 0.5;
  b.push(...at([roof(0, F2 - 0.055, 0, bl - 0.04, 0.22, bd + 0.05, C.TILE_D), ...courseRoof(F2 + 0.004, 0, bl, bh, bd, 5, TILE, 0.016, 0.042), roof(0, F2 + bh - 0.14, 0, bl + 0.03, 0.28, 0.38, C.TILE_D), gables(F2 + 0.012, 0, bl, bh, bd, PL)[1]!, ...vergeBoards(F2 + 0.02, 0, bl + 0.05, bh + 0.11, bd + 0.05, T, 0.13).filter((k) => k.x > 0), ...at(gableFrame(F2 + 0.05, bl / 2 + 0.03, bh * 0.78, bd * 0.78, T), 0, 0, Math.PI / 2)], 0, 0.6 + 0.2 - bl / 2, -Math.PI / 2));
  q.push(...at(b, bx, bz));
  // The great chimney on the end wall, stepping in as it climbs: two fires, two pots.
  const chx = W / 2 + 0.17;
  const ch = shade(C.WARM_D, 1.08);
  const cap = shade(ch, 1.14);
  q.push(box(chx, 0, 0, 0.6, 1.7, 1.5, ch), box(chx - 0.02, 1.7, 0, 0.56, 0.09, 1.4, cap), box(chx - 0.02, 1.79, 0, 0.52, 1.35, 1.05, ch), box(chx - 0.03, 3.14, 0, 0.48, 0.09, 0.95, cap));
  q.push(...stack(chx - 0.03, 0, 3.23, F2 + RH + 0.62, 0.52, 0.74, ch, 2));
  q.push(...at(stones(r, -0.7, 0.7, 0.3, 1.64, 0.3, ch, 7), chx, 0, Math.PI / 2), ...at(stones(r, -0.48, 0.48, 1.86, 3.1, 0.26, ch, 5), chx - 0.02, 0, Math.PI / 2));
  const p = at(q, 0, z0);

  // The sign on its post: a gilt tankard on a painted board, swinging.
  const px = 2.62;
  const pz = 2.45;
  p.push(box(px, 0, pz, 0.32, 0.18, 0.32, C.STONE_D), box(px, 0.18, pz, 0.14, 2.75, 0.14, T), box(px - 0.5, 2.62, pz, 1.16, 0.1, 0.09, T), brace(px - 0.05, 2.34, px - 0.2, 2.62, pz, shade(T, 1.3), 0.07), cone(px, 2.93, pz, 0.13, 0.18, C.GOLD, 4, Math.PI / 4));
  const hang = 2.62;
  const board: Part[] = [-0.24, 0.24].map((x) => box(px - 0.66 + x, hang - 0.18, pz, 0.025, 0.2, 0.025, C.IRON));
  board.push(box(px - 0.66, hang - 0.86, pz, 0.74, 0.7, 0.05, T), box(px - 0.66, hang - 0.81, pz, 0.64, 0.6, 0.07, 0x7a2f28), ...tankard(px - 0.663, hang - 0.74, pz, 0.44, 0.1, C.GOLD));
  p.push(...swinging(board, hang, 0.86, 0.11));
  // The yard: a trestle table with its benches and mugs, casks by the wall, one tapped on its side.
  const tx = 0.98;
  const tz = 1.86;
  p.push(...thing([box(tx, 0.62, tz, 1.5, 0.07, 0.52, C.TIMBER_L), ...[-0.55, 0.55].map((x) => box(tx + x, 0, tz, 0.09, 0.62, 0.4, T)), box(tx, 0.28, tz, 1.05, 0.06, 0.07, T), ...[[-0.46, 0.1], [-0.08, -0.13], [0.42, 0.08]].flatMap(([x, z]) => [cyl(tx + x!, 0.69, tz + z!, 0.06, 0.13, 0x8a6740, 7), cyl(tx + x!, 0.82, tz + z!, 0.052, 0.025, 0xf6f0de, 7)]), cyl(tx + 0.1, 0.69, tz + 0.04, 0.13, 0.04, C.WARM, 8), blob(tx + 0.1, 0.72, tz + 0.04, 0.2, 0.12, 0.16, 0xb9803f)]));
  for (const s of [-1, 1]) p.push(...thing([box(tx, 0.34, tz + s * 0.52, 1.4, 0.06, 0.24, C.TIMBER_L), ...[-0.52, 0.52].map((x) => box(tx + x, 0, tz + s * 0.52, 0.08, 0.34, 0.2, T))]));
  p.push(...barrel(-2.4, 0.86, 0.66), ...barrel(-2.52, 1.5, 0.58));
  p.push(...thing([box(-2.38, 0, 2.14, 0.5, 0.16, 0.1, T), box(-2.38, 0, 2.56, 0.5, 0.16, 0.1, T), centred({ s: 'cyl', x: -2.38, z: 2.35, w: 0.54, h: 0.66, d: 0.54, c: 0x7b5531, n: 9, rx: Math.PI / 2 }, 0.41), ...[2.13, 2.57].map((z) => centred({ s: 'cyl', x: -2.38, z, w: 0.57, h: 0.05, d: 0.57, c: C.IRON, n: 9, rx: Math.PI / 2 }, 0.41)), rod([-2.38, 0.27, 2.66], [-2.38, 0.27, 2.78], 0.03, C.GOLD, 5)]));
  // Lanterns on the porch posts.
  const lz = z0 + bz + 0.46 + 0.16;
  for (const s of [-1, 1]) p.push(box(bx + s * (bw / 2 - 0.12), 1.86, lz - 0.02, 0.05, 0.05, 0.14, C.IRON), box(bx + s * (bw / 2 - 0.12), 1.56, lz, 0.17, 0.24, 0.17, C.LAMP), box(bx + s * (bw / 2 - 0.12), 1.8, lz, 0.21, 0.06, 0.21, C.IRON), box(bx + s * (bw / 2 - 0.12), 1.51, lz, 0.2, 0.05, 0.2, C.IRON));
  const top = F2 + RH + 1.0;
  return { parts: litPanes(p), lights: [[bx + bw / 2, 1.6, lz + 0.1], [1.0, 1.4, 0.9]], fx: [-0.14, 0.14].map((s) => ({ k: 'smoke', p: [chx - 0.03, top, z0 + s], size: 1.05, when: 'hearth' })) };
}

/** The tavern on its plot: the house to the left, a cart shed beside it, a second table and a rail for horses. */
function tavern(): Model {
  const T = C.TIMBER;
  const DX = -0.85;
  const DZ = -0.75;
  const m = oldTavern();
  const p: Part[] = at(m.parts, DX, DZ);
  // The shed: posts, a pent roof of tiles, hay and firewood under it.
  const sx = 3.0;
  const sz = -1.9;
  for (const x of [-0.72, 0.72]) for (const [z, h] of [[-1.4, 2.25], [1.4, 2.25]] as const) p.push(box(sx + x, 0, sz + z, 0.14, h - (x > 0 ? 0.35 : 0), 0.14, T));
  for (const x of [-0.72, 0.72]) p.push(box(sx + x, 2.15 - (x > 0 ? 0.35 : 0), sz, 0.12, 0.13, 3.1, T));
  for (const [k, c] of [1, 0.9, 1.06, 0.94].entries()) p.push(centred({ s: 'box', x: sx + 0.72 - k * 0.47, z: sz, w: 0.56, h: 0.06, d: 3.3 - k * 0.014, c: shade(C.TILE, 0.92 * c), rz: -0.19 }, 1.965 + k * 0.1143));
  for (let k = 0; k < 6; k++) p.push(box(sx, 0.05 + k * 0.29, sz - 1.4, 1.36, 0.25, 0.05, shade(C.TIMBER_L, k % 2 ? 0.92 : 1.04)));
  const HAY = 0xc9a64e;
  for (const [x, y, z] of [[0.1, 0, -0.85], [0.12, 0.4, -0.85], [0.1, 0, -0.05]] as const) p.push(...thing([box(sx + x, y, sz + z, 0.9, 0.4, 0.66, shade(HAY, y ? 1.06 : 0.97)), ...[-0.25, 0.25].map((d) => box(sx + x + d, y + 0.004, sz + z, 0.05, 0.4, 0.68, 0x8f7434))]));
  p.push(...thing([0, 1, 2].flatMap((row) => Array.from({ length: 4 - row }, (_, i) => centred({ s: 'cyl', x: sx + 0.1, z: sz + 0.62 + row * 0.1 + i * 0.2, w: 0.2, h: 0.8, d: 0.2, c: shade(C.TIMBER_L, 0.9 + ((i + row) % 3) * 0.08), n: 6, rz: Math.PI / 2 }, 0.086 + row * 0.165)))));
  // The rail and the trough by the street, a second table in the yard.
  p.push(...thing([...[-0.9, 0.9].map((x) => box(-2.4 + x, 0, 3.5, 0.13, 0.98, 0.13, T)), box(-2.4, 0.78, 3.5, 2.1, 0.09, 0.09, C.TIMBER_L)]));
  p.push(...thing([box(-2.4, 0, 3.05, 1.3, 0.36, 0.44, C.TIMBER_L), box(-2.4, 0.3, 3.05, 1.16, 0.075, 0.3, 0x4d6f7c)]));
  const tx = 2.95;
  const tz = 1.35;
  p.push(...thing([box(tx, 0.62, tz, 0.52, 0.07, 1.4, C.TIMBER_L), ...[-0.5, 0.5].map((z) => box(tx, 0, tz + z, 0.4, 0.62, 0.09, T)), cyl(tx + 0.1, 0.69, tz - 0.35, 0.055, 0.14, C.TIMBER_L, 7), cyl(tx - 0.12, 0.69, tz + 0.3, 0.055, 0.14, C.TIMBER_L, 7)]));
  for (const s of [-1, 1]) p.push(...thing([box(tx + s * 0.5, 0.34, tz, 0.22, 0.06, 1.3, C.TIMBER_L), ...[-0.48, 0.48].map((z) => box(tx + s * 0.5, 0, tz + z, 0.18, 0.34, 0.08, T))]));
  return { parts: p, lights: m.lights!.map(([x, y, z]) => [x + DX, y, z + DZ]), fx: m.fx!.map((f) => ({ ...f, p: [f.p[0] + DX, f.p[1], f.p[2] + DZ] })) };
}

export const civicModels = { church: church(), tavern: tavern() } satisfies Record<string, Model>;
