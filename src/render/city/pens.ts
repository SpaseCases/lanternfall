// 9p-b: where the livestock lives, rough like the huts: the hens' coop (2x2: a hutch on legs with a
// ramp down into its run), the wattle pigpen with its low sty (3x3) and the timber byre with an open
// hay loft (3x3); a pasture's trough and hay crib, its standing grass, and the hayricks in front of a
// byre. The doors face +z. The spots the animals keep to (`COOP`, `PEN`, `CRIB`) are read by flockLife.ts.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { lantern, logs, shakeRoof, shakes } from './huts.ts';
import { gableBoards } from './dressing.ts';
import { at, barrel, blob, box, C, cone, cyl, rng, roof, shade, thing } from './kit.ts';
import { centred } from './masonry.ts';
import { litPanes, swinging } from './moving.ts';
import { brace, rod } from './timber.ts';
import { planks } from './worksites.ts';

const DARK = 0x2a2420;
const MUD = 0x5a4330;
const WATER = 0x6d93a8;
const SHAKE = 0x7a6c4c;

/** Circles (x, z, r) the animals go round, and the rectangles (x0, z0, x1, z1) they keep to, in a model's own metres. */
export interface Room { floor: number; in: readonly (readonly [number, number, number, number])[]; round: readonly (readonly [number, number, number])[]; eat: readonly (readonly [number, number])[] }
/** The coop's run; the ramp goes from its foot up to the pop hole. */
export const COOP: Room & { ramp: readonly [readonly [number, number, number], readonly [number, number, number]] } = {
  floor: 0.04, in: [[-1.55, 0.2, 1.5, 1.45], [0.95, -1.4, 1.5, 1.45]],
  round: [[-0.55, 0.05, 0.24], [-0.55, 0.42, 0.22], [-0.55, 0.74, 0.2], [0.85, 0.75, 0.26]], eat: [[0.4, 0.75], [1.3, 0.75], [0.85, 1.2], [0.85, 0.3]],
  ramp: [[-0.55, 0.04, 1.1], [-0.55, 0.7, -0.22]],
};
export const PEN: Room = { floor: 0.04, in: [[-2.05, -0.35, 2.05, 2.0]], round: [[1.0, 0.75, 0.42], [1.45, 0.75, 0.42], [0.55, 0.75, 0.42]], eat: [[0.5, 1.75], [1.0, 1.8], [1.5, 1.75], [0.5, -0.25], [1.05, -0.25], [1.55, -0.25]] };
/** A pasture's trough and crib: half its length along the fence (x). */
export const CRIB = { half: 1.35, deep: 0.45 } as const;

/** A shake roof on a second skin of laths, so the shakes of a steep one lie on something. */
const shaked = (seed: number, y: number, w: number, h: number, d: number, n: number, c: number, over: number, horns: number): Part[] => [...shakeRoof(seed, y, w, h, d, n, c, over, horns), roof(0, y + 0.005, 0, w - over * 2 - 0.04, h, d - 0.1, shade(c, 0.5))];

/** Woven wattle along x from x0 to x1 at z: stakes with withies in and out of them. */
function wattle(x0: number, x1: number, z: number, h: number, seed: number): Part[] {
  const r = rng(seed), p: Part[] = [], n = Math.max(2, Math.round((x1 - x0) / 0.42)), rows = Math.round((h - 0.14) / 0.1);
  for (let i = 0; i <= n; i++) p.push(cyl(x0 + ((x1 - x0) * i) / n, 0, z, 0.045, h + r() * 0.1, C.TIMBER, 5));
  for (let k = 0; k < rows; k++) p.push(box((x0 + x1) / 2, 0.07 + k * 0.1, z + (k % 2 ? 0.032 : -0.032), x1 - x0 - 0.02, 0.085, 0.045, shade(C.TIMBER_L, 0.86 + r() * 0.36)));
  return p;
}

/** A trough of boards along x: `fill` is what's in it. */
const trough = (x: number, z: number, w: number, fill: number, d = 0.36): Part[] => thing([
  box(x, 0.14, z, w - 0.1, 0.06, d - 0.06, shade(C.TIMBER_L, 0.8)), ...[-1, 1].map((s) => box(x, 0.14, z + s * (d / 2 - 0.02), w, 0.26, 0.05, shade(C.TIMBER_L, s > 0 ? 1.06 : 0.94))),
  ...[-1, 1].map((s) => box(x + s * (w / 2 - 0.07), 0.13, z, 0.06, 0.24, d - 0.09, C.TIMBER_L)), box(x, 0.2, z, w - 0.2, 0.12, d - 0.09, fill), ...[-1, 1].map((s) => box(x + s * (w / 2 - 0.2), 0, z, 0.1, 0.14, d + 0.06, C.TIMBER)),
]);

/** The coop: a boarded hutch on legs under shakes, nest boxes on its end, a ramp down to a wattle run. */
export function coop(): Model {
  const T = C.TIMBER, L = shade(C.TIMBER_L, 1.12), r = rng(171);
  const [W, D, F, H] = [2.05, 1.3, 0.66, 1.62];
  const p: Part[] = [box(0, 0, 0, 3.6, 0.04, 3.6, shade(C.SOIL, 1.05))];
  // Straw trodden into the run.
  for (const [x, z, k] of [[-1.2, 0.9, 1], [0.3, 1.3, 0.8], [1.25, -0.7, 0.9], [0.2, 0.4, 0.7]] as const) p.push(centred({ s: 'ico', x, z, w: 0.7 * k, h: 0.05, d: 0.5 * k, c: shade(C.HAY, 0.86 + r() * 0.16), n: 1, ry: x * 2 }, 0.04));
  const q: Part[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.push(box(sx * (W / 2 - 0.09), 0.02, sz * (D / 2 - 0.09), 0.26, 0.12, 0.26, C.ROCK), box(sx * (W / 2 - 0.09), 0.14, sz * (D / 2 - 0.09), 0.13, H - 0.14, 0.13, T));
  q.push(rod([-W / 2 + 0.1, 0.24, -D / 2 + 0.1], [W / 2 - 0.1, 0.6, -D / 2 + 0.1], 0.03, T, 5));
  q.push(box(0, F - 0.1, 0, W + 0.1, 0.1, D + 0.1, T), box(0, F, 0, W - 0.18, H - F, D - 0.18, DARK));
  // Boards all round; the pop hole with its lifted slide, a barred window, a hatch for the keeper.
  const front = D / 2 - 0.05, hx = 0;
  for (const s of [0, 1]) q.push(...at([...planks(-W / 2 + 0.15, s ? W / 2 - 0.15 : hx - 0.21, F, H, front, L, 0.2), ...(s ? [] : planks(hx + 0.21, W / 2 - 0.15, F, H, front, L, 0.2))], 0, 0, s * Math.PI));
  q.push(...planks(hx - 0.2, hx + 0.2, F + 0.46, H, front, shade(L, 0.94), 0.2), box(hx, F + 0.47, front + 0.075, 0.38, 0.38, 0.03, shade(L, 0.75)));
  for (const s of [-1, 1]) q.push(box(hx + s * 0.22, F, front + 0.065, 0.05, 0.9, 0.06, T));
  q.push(box(0.62, 1.12, front + 0.05, 0.44, 0.3, 0.05, DARK), ...[-0.14, 0, 0.14].map((x) => box(0.62 + x, 1.12, front + 0.075, 0.03, 0.3, 0.03, T)), ...[1.07, 1.42].map((y) => box(0.62, y, front + 0.07, 0.54, 0.05, 0.08, T)));
  for (const s of [-1, 1]) q.push(...at(planks(-D / 2 + 0.15, D / 2 - 0.15, F, H, W / 2 - 0.05, L, 0.2), 0, 0, (s * Math.PI) / 2));
  q.push(...at([box(0, 0.8, W / 2 + 0.03, 0.62, 0.7, 0.05, C.DOOR), ...[0.92, 1.32].map((y) => box(0, y, W / 2 + 0.06, 0.6, 0.06, 0.03, T)), box(0.2, 1.1, W / 2 + 0.07, 0.05, 0.12, 0.04, C.IRON)], 0, 0, Math.PI / 2));
  // Nest boxes on the other end, under a little lid, straw and an egg or two showing.
  q.push(...at([box(0, 0.76, W / 2 + 0.17, 0.96, 0.07, 0.36, T), ...[-0.46, 0, 0.46].map((x) => box(x, 0.83, W / 2 + 0.17, 0.05, 0.3, 0.34, L)), box(0, 0.83, W / 2 + 0.33, 0.96, 0.13, 0.04, L), ...[-0.23, 0.23].map((x) => blob(x, 0.79, W / 2 + 0.17, 0.36, 0.17, 0.26, C.HAY, 1)), ...[-0.27, 0.2].map((x) => blob(x, 0.92, W / 2 + 0.2, 0.08, 0.09, 0.08, 0xf0e4cc, 1)), ...shakes(rng(1721), -0.54, 0.54, [1.3, W / 2 + 0.03], [1.12, W / 2 + 0.44], 2, SHAKE, 0.24)], 0, 0, -Math.PI / 2));
  q.push(...shaked(1739, H - 0.02, W + 0.5, 0.72, D + 0.55, 5, SHAKE, 0.24, 0.16), ...gableBoards(174, H, W + 0.02, 0.72, D + 0.3, L, 0.18));
  p.push(...at(q, -0.55, -0.88));
  // The ramp and its treads.
  const [[rx, y0, z0], [, y1, z1]] = COOP.ramp, a = Math.atan2(y1 - y0, z0 - z1), len = Math.hypot(y1 - y0, z0 - z1);
  p.push(centred({ s: 'box', x: rx, z: (z0 + z1) / 2, w: 0.34, h: 0.05, d: len, c: L, rx: a }, (y0 + y1) / 2 - 0.03));
  for (let i = 1; i < 8; i++) p.push(centred({ s: 'box', x: rx, z: z0 + ((z1 - z0) * i) / 8, w: 0.34, h: 0.03, d: 0.045, c: T, rx: a }, y0 + ((y1 - y0) * i) / 8 + 0.018));
  // The run's fence, a hurdle for a gate on the right of the front.
  p.push(...wattle(-1.76, 0.55, 1.74, 0.66, 175), ...wattle(1.35, 1.76, 1.74, 0.66, 176), ...at(wattle(-1.7, 1.72, 1.76, 0.66, 177), 0, 0, Math.PI / 2), ...at(wattle(-1.7, 0.1, 1.76, 0.66, 178), 0, 0, -Math.PI / 2), ...at(wattle(-1.72, -0.72, 1.74, 0.66, 179), 0, 0, Math.PI));
  for (const x of [0.62, 1.28]) p.push(cyl(x, 0, 1.74, 0.055, 0.9, T, 6));
  p.push(...[0.16, 0.36, 0.56].map((y) => box(0.95, y, 1.74, 0.6, 0.06, 0.04, L)), brace(0.68, 0.14, 1.22, 0.62, 1.775, L, 0.05));
  // A feed trough, a water pan, a perch between two forked sticks.
  p.push(...trough(0.85, 0.75, 0.7, 0xd8b45a, 0.24), ...thing([cyl(-1.42, 0.03, 1.4, 0.19, 0.1, C.ROCK, 9, 1.15), cyl(-1.42, 0.12, 1.4, 0.18, 0.02, WATER, 9)]));
  p.push(...thing([cyl(1.55, 0, -1.55, 0.035, 0.62, T, 5), cyl(0.85, 0, -1.55, 0.035, 0.62, T, 5), rod([0.72, 0.6, -1.55], [1.66, 0.6, -1.55], 0.03, L, 5)]));
  return { parts: litPanes(p) };
}

/** The pigpen: a mud yard in stout wattle, a low log sty with bracken on its shakes, a slop trough, a wallow. */
export function pigpen(): Model {
  const T = C.TIMBER, L = shade(C.TIMBER_L, 1.05), r = rng(181);
  const p: Part[] = [box(0, 0, 0, 5.6, 0.04, 5.6, MUD)];
  // Trodden earth, the wallow with standing water, straw spilling from the sty.
  for (const [x, z, w, d, c] of [[-1.35, 1.15, 1.7, 1.25, shade(MUD, 0.7)], [-1.3, 1.12, 1.1, 0.75, 0x6a6558], [1.7, 1.9, 1.2, 0.8, shade(MUD, 1.16)], [0.2, 0.15, 1.5, 0.9, shade(MUD, 1.12)], [-0.75, -0.5, 1.1, 0.7, shade(C.HAY, 0.8)], [0.85, -0.55, 1.0, 0.6, shade(C.HAY, 0.88)]] as const) p.push(centred({ s: 'ico', x, z, w, h: c === 0x6a6558 ? 0.07 : 0.05, d, c, n: 1, ry: x }, 0.04));
  // The sty: logs on a stone foot, two low doorways, a lean of shakes from a high back.
  const [W, D, N, R] = [3.7, 1.45, 6, 0.11], H = 0.16 + N * R * 1.86;
  const q: Part[] = [box(0, 0, 0, W + 0.12, 0.18, D + 0.12, C.ROCK_D), box(0, 0.18, -0.06, W - 0.2, H - 0.24, D - 0.26, DARK)];
  for (let i = 0; i < 9; i++) q.push(blob(-W / 2 + 0.1 + (i * (W - 0.2)) / 8, -0.04, -D / 2, 0.42, 0.28 + r() * 0.08, 0.3, shade(C.ROCK, 0.86 + r() * 0.26), 1));
  q.push(...logs(r, W + 0.36, 0.17, -D / 2 + 0.12, N, R));
  for (const s of [-1, 1]) q.push(...at(logs(r, D + 0.24, 0.17 + R * 0.93, 0, N - 1, R), s * (W / 2 - 0.08), 0, Math.PI / 2));
  // The front: posts, boards between two dark doorways with bedding in them.
  const fz = D / 2 - 0.08;
  q.push(...planks(-W / 2 + 0.1, -1.3, 0.18, H - 0.04, fz, L, 0.2), ...planks(-0.45, 0.45, 0.18, H - 0.04, fz, L, 0.2), ...planks(1.3, W / 2 - 0.1, 0.18, H - 0.04, fz, L, 0.2));
  for (const s of [-1, 1]) {
    for (const x of [0.5, 1.25]) q.push(box(s * x, 0.02, fz + 0.01, 0.12, H - 0.02, 0.16, T));
    q.push(box(s * 0.875, H - 0.24, fz + 0.01, 0.64, 0.18, 0.12, T), blob(s * 0.875, 0.06, fz - 0.04, 0.6, 0.34, 0.4, shade(C.HAY, 0.92), 1));
  }
  q.push(box(0, H - 0.05, fz, W + 0.3, 0.13, 0.18, T), box(0, H - 0.05, -D / 2 + 0.12, W + 0.3, 0.13, 0.18, T));
  const RH = 0.78, RW = W + 0.62, RD = D + 0.72;
  q.push(...shaked(1829, H + 0.05, RW, RH, RD, 5, SHAKE, 0.28, 0.14), ...gableBoards(183, H + 0.06, RW - 0.56, RH, RD - 0.3, L, 0.2));
  // Bracken and moss lying on it, held by poles.
  const up = (z: number, o: number): number => H + 0.05 + RH * (1 - Math.abs(z) / (RD / 2)) + o;
  for (const [x, z, k] of [[-1.35, 0.5, 1], [-0.5, 0.75, 0.8], [0.9, 0.42, 1], [1.6, 0.8, 0.7], [-1.0, -0.55, 0.9], [0.4, -0.6, 1]] as const) q.push(centred({ s: 'ico', x, z, w: 0.8 * k, h: 0.13, d: 0.58 * k, c: shade(0x6f7d45, 0.84 + k * 0.2), n: 1, rx: Math.sign(z) * Math.atan2(RH, RD / 2) }, up(z, 0.09)));
  p.push(...at(q, 0, -1.62));
  // The fence: stout wattle with posts at the corners, a boarded gate in the front.
  p.push(...wattle(-2.6, 0.5, 2.66, 0.86, 184), ...wattle(1.7, 2.6, 2.66, 0.86, 185), ...at(wattle(-2.6, 0.55, 2.66, 0.86, 186), 0, 0, Math.PI / 2), ...at(wattle(-0.55, 2.6, 2.66, 0.86, 187), 0, 0, -Math.PI / 2));
  for (const [x, z] of [[-2.68, 2.68], [2.68, 2.68], [0.6, 2.66], [1.6, 2.66], [-2.68, -0.62], [2.68, -0.62]] as const) p.push(cyl(x, 0, z, 0.085, 1.1, shade(C.LOG, 0.86 + r() * 0.2), 7), cyl(x, 1.1, z, 0.07, 0.02, C.LOG_END, 7));
  p.push(...[-0.36, -0.12, 0.12, 0.36].map((x) => box(1.1 + x, 0.12, 2.66, 0.21, 0.76, 0.05, shade(L, 0.9 + r() * 0.2))), ...[0.24, 0.66].map((y) => box(1.1, y, 2.705, 0.9, 0.08, 0.04, T)), brace(0.72, 0.3, 1.46, 0.68, 2.705, T, 0.06));
  for (const [a, b] of [[-2.6, -1.98], [1.98, 2.6]] as const) p.push(...wattle(a, b, -0.62, 0.86, 188));
  // The trough with its slop, a rubbing post.
  p.push(...trough(1.0, 0.75, 1.5, 0xa8894a, 0.44), ...thing([cyl(-2.2, 0, 0.1, 0.1, 0.95, C.LOG, 7), cyl(-2.2, 0.95, 0.1, 0.085, 0.02, C.LOG_END, 7)]));
  // Turnips and cabbage leaves by the trough.
  for (const [x, z, c] of [[0.2, 1.35, 0xc9a0b0], [1.95, 1.3, 0x8fae52], [0.1, 0.55, 0x8fae52]] as const) p.push(...thing([blob(x, 0.03, z, 0.17, 0.14, 0.16, c, 1)]));
  return { parts: litPanes(p) };
}

/** Where the byre's hayricks stand, in the order they are raised. */
export const RICKS = [[-2.0, 2.0], [2.08, 2.0], [2.12, 0.62]] as const;

/** The byre: a boarded timber barn, its gable and great doors to the yard, an open loft full of hay with a hoist over it, a cattle shed along its side. */
export function byre(): Model {
  const T = C.TIMBER, L = shade(C.TIMBER_L, 1.16), r = rng(191);
  const p: Part[] = [box(0, 0, 0, 5.7, 0.04, 5.7, shade(C.SOIL, 1.02))];
  const [W, D, B, H, RH] = [3.3, 3.7, 0.4, 2.45, 1.75], cx = -0.72, cz = -0.78, hd = D / 2, hw = W / 2;
  const q: Part[] = [];
  // A fieldstone foot, and a dark inside behind the boards.
  q.push(box(0, 0, 0, W + 0.1, B, D + 0.1, C.STONE_D), box(0, B, 0, W - 0.2, H - B, D - 0.2, DARK));
  for (const [len, out, turns] of [[W, hd, [0, 2]], [D, hw, [1, 3]]] as const) for (const t of turns) for (let i = 0; i < 7; i++) {
    const x = -len / 2 + ((i + 0.5) * len) / 7;
    if (t === 0 && Math.abs(x) < 0.85) continue;
    q.push(...at([box(x, 0.05 + (i % 2) * 0.04, out + 0.05, len / 7 - 0.05, 0.27, 0.07, shade(C.ROCK, 0.82 + r() * 0.36))], 0, 0, (t * Math.PI) / 2));
  }
  // The frame: corner posts, sills, a middle rail and studs, with boards between.
  const wall = (len: number, out: number, bays: number, from = -len / 2, to = len / 2): Part[] => {
    const w: Part[] = [...planks(from + 0.08, to - 0.08, B, H, out - 0.02, L, 0.22), box((from + to) / 2, B, out + 0.01, to - from, 0.14, 0.16, T), box((from + to) / 2, H - 0.14, out + 0.01, to - from, 0.16, 0.16, T), box((from + to) / 2, 1.36, out + 0.02, to - from, 0.11, 0.1, T)];
    for (let i = 0; i <= bays; i++) w.push(box(from + ((to - from) * i) / bays, B, out + 0.01, 0.15, H - B, 0.15, T));
    return w;
  };
  const DW = 0.82; // half the doorway
  q.push(...wall(W, hd, 1, -hw, -DW), ...wall(W, hd, 1, DW, hw), box(0, 2.02, hd - 0.02, DW * 2, H - 2.02, 0.1, L), box(0, 1.96, hd + 0.02, DW * 2 + 0.3, 0.16, 0.2, T));
  q.push(...at([...wall(W, hd, 3), brace(-0.45, 0.6, 0.45, 1.32, hd + 0.04, T, 0.09)], 0, 0, Math.PI), ...at([...wall(D, hw, 4), brace(-1.75, 0.6, -1.0, 1.32, hw + 0.04, T, 0.09), brace(1.75, 0.6, 1.0, 1.32, hw + 0.04, T, 0.09)], 0, 0, -Math.PI / 2), ...at(wall(D, hw, 4), 0, 0, Math.PI / 2));
  // The great doors: one leaf shut, one swung open on straw and the dark.
  const leaf = (x: number): Part[] => [...Array.from({ length: 4 }, (_, i) => box(x - 0.3 + i * 0.2, 0.12, 0, 0.185, 1.82, 0.05, shade(C.DOOR, 1.05 + (i % 2) * 0.12))), ...[0.3, 1.62].map((y) => box(x, y, 0.035, 0.82, 0.1, 0.06, T)), brace(x - 0.32, 0.42, x + 0.32, 1.6, 0.045, T, 0.08), box(x + (x < 0 ? 0.3 : -0.3), 1.0, 0.05, 0.05, 0.16, 0.1, C.IRON)];
  q.push(box(0, 0.04, hd + 0.04, DW * 2, 0.08, 0.4, C.ROCK), box(0, 0.12, hd - 0.02, DW * 2, 1.86, 0.08, DARK), ...at(leaf(-0.41), 0, hd + 0.08).map((o) => ({ ...o, door: true })), ...at(leaf(0.41), DW + 0.06, hd + 0.12, -Math.PI / 2 + 0.35), ...[0.34, 1.66].map((y) => box(DW + 0.05, y, hd + 0.11, 0.09, 0.07, 0.12, C.IRON)), blob(0.42, 0.02, hd + 0.08, 0.66, 0.42, 0.34, C.HAY, 1));
  // The roof: long shakes, boarded gables; the loft's mouth in the front one, hay hanging out of it.
  const [RW, RD] = [D + 0.8, W + 0.8];
  q.push(...at([...shaked(1929, H + 0.02, RW, RH, RD, 8, SHAKE, 0.38, 0.22), ...gableBoards(193, H + 0.03, RW - 0.76, RH, RD - 0.3, L, 0.21)], 0, 0, -Math.PI / 2));
  const gz = (RW - 0.76) / 2 + 0.06, ly = H + 0.14;
  q.push(box(0, ly, gz + 0.02, 1.1, 0.92, 0.06, DARK), ...[-1, 1].map((s) => box(s * 0.6, ly - 0.06, gz + 0.05, 0.12, 1.04, 0.14, T)), box(0, ly - 0.12, gz + 0.09, 1.56, 0.1, 0.26, T), box(0, ly + 0.9, gz + 0.05, 1.34, 0.12, 0.14, T));
  q.push(blob(-0.22, ly - 0.06, gz + 0.06, 0.62, 0.6, 0.34, C.HAY, 1), blob(0.26, ly - 0.05, gz + 0.07, 0.52, 0.48, 0.36, shade(C.HAY, 0.9), 1), blob(0.02, ly + 0.24, gz + 0.03, 0.6, 0.42, 0.24, shade(C.HAY, 1.08), 1));
  // The hoist: a beam out from under the ridge, its rope and hook.
  q.push(box(0, ly + 1.12, gz + 0.32, 0.13, 0.14, 0.7, T), ...swinging([box(0, ly + 0.42, gz + 0.56, 0.025, 0.7, 0.025, C.ROPE), box(0, ly + 0.34, gz + 0.56, 0.05, 0.1, 0.05, C.IRON)], ly + 1.12, 0.8, 0.05, 'x'));
  p.push(...at(q, cx, cz));
  // The cattle shed along the right side: an open front on three posts, a manger of hay, a half wall.
  const x0 = cx + hw + 0.12, x1 = 2.42, zb = cz - hd + 0.1, zf = 0.05;
  const s: Part[] = [];
  for (const z of [zb, (zb + zf) / 2, zf]) s.push(box(x1, 0.02, z, 0.26, 0.12, 0.26, C.ROCK), cyl(x1, 0.12, z, 0.08, 1.5, C.LOG, 7));
  s.push(rod([x1, 1.6, zb - 0.2], [x1, 1.6, zf + 0.2], 0.075, shade(C.LOG, 1.1), 7), ...at(planks(-1.14, -0.12, 0.05, 0.9, 0, L, 0.2), x1, (zb + zf) / 2, Math.PI / 2), ...at([box(-0.63, 0.9, 0, 1.02, 0.08, 0.14, T)], x1, (zb + zf) / 2, Math.PI / 2));
  s.push(...at(planks(x0 + 0.06, x1 - 0.1, 0.08, 1.5, 0, L, 0.2), 0, zb, 0), box((x0 + x1) / 2, 0.035, (zb + zf) / 2, x1 - x0 - 0.2, 0.05, zf - zb - 0.2, shade(C.HAY, 0.85)));
  s.push(...thing([box(x0 + 0.3, 0.05, -1.1, 0.4, 0.45, 1.5, C.TIMBER_L), blob(x0 + 0.3, 0.32, -1.35, 0.36, 0.42, 0.7, C.HAY, 1), blob(x0 + 0.3, 0.32, -0.85, 0.36, 0.38, 0.62, shade(C.HAY, 0.92), 1)]));
  const slope = rng(194);
  s.push(...at(shakes(slope, -1.72, 1.72, [2.2, 0], [1.74, x1 - x0 + 0.42], 4, SHAKE), x0 - 0.04, (zb + zf) / 2, Math.PI / 2));
  for (const z of [zb, (zb + zf) / 2, zf]) s.push(rod([x0 - 0.04, 2.09, z], [x1 + 0.28, 1.66, z], 0.06, T, 5));
  p.push(...s);
  p.push(...lantern(cx + 1.25, 2.0, cz + hd + 0.28), box(cx + 1.25, 2.0, cz + hd + 0.16, 0.05, 0.05, 0.42, C.IRON));
  // The yard: milk pails, a barrel, a hay fork against the wall.
  p.push(...barrel(1.95, -2.18, 0.62));
  p.push(...thing([rod([-1.98, 0.02, 1.42], [-1.94, 1.5, 1.24], 0.022, C.TIMBER_L, 5)]));
  for (const x of [1.05, 1.32]) p.push(...thing([cyl(x, 0.03, 1.55, 0.11, 0.27, 0x9b7440, 8, 1.2), cyl(x, 0.2, 1.55, 0.135, 0.03, C.IRON, 8), cyl(x, 0.295, 1.55, 0.11, 0.015, 0xf3efe2, 8)]));
  return { parts: litPanes(p), lights: [[cx + 1.25, 1.75, cz + hd + 0.28]] };
}

/** A hayrick round its pole, built in rings, a straw cap roped down (townView raises it as the hay comes in). */
function rick(): Model {
  const p: Part[] = [], rings = [[0.6, 0.2, 1.07], [0.65, 0.2, 1.05], [0.69, 0.2, 1], [0.69, 0.2, 0.95], [0.655, 0.18, 0.88]] as const;
  // Forkfuls trodden down in rings, each its own shade, then the cap in three skirts of straw.
  let y = 0;
  for (const [i, [w, h, t]] of rings.entries()) p.push({ ...cyl(0, y, 0, w, h + 0.01, shade(C.HAY, i % 2 ? 0.98 : 0.88), 11, t), ry: i * 0.4 }), (y += h);
  for (const [i, [w, h, up]] of ([[0.74, 0.5, -0.08], [0.54, 0.46, 0.14], [0.33, 0.44, 0.36]] as const).entries()) p.push(cone(0, y + up, 0, w, h, shade(C.HAY, 0.78 + i * 0.07), 11, i * 0.3));
  p.push(cyl(0, 1.4, 0, 0.035, 0.5, C.TIMBER, 5));
  return { parts: thing(p) };
}

/** A pasture's water trough and hay crib, end to end along x. */
function crib(): Model {
  const T = C.TIMBER, p: Part[] = [...trough(-0.72, 0, 1.2, WATER, 0.5)];
  const q: Part[] = [];
  for (const x of [0.12, 1.28]) q.push(rod([x, 0, -0.3], [x, 0.98, 0.24], 0.04, T, 5), rod([x, 0, 0.3], [x, 0.98, -0.24], 0.04, T, 5));
  for (const s of [-1, 1]) { q.push(rod([0.02, 0.92, s * 0.22], [1.38, 0.92, s * 0.22], 0.032, C.TIMBER_L, 5)); for (let i = 0; i < 6; i++) q.push(rod([0.22 + i * 0.19, 0.5, s * 0.03], [0.22 + i * 0.19, 0.92, s * 0.21], 0.016, C.TIMBER_L, 4)); }
  q.push(blob(0.44, 0.52, 0, 0.62, 0.62, 0.32, C.HAY, 1), blob(0.94, 0.52, 0, 0.62, 0.56, 0.32, shade(C.HAY, 0.9), 1));
  return { parts: [...p, ...thing(q)] };
}

/** Meadow grass on a tile, in greys for the season's colour (townView scales it with the hay). */
function meadow(): Model {
  const r = rng(196), p: Part[] = [];
  for (let i = 0; i < 16; i++) {
    const x = -0.88 + ((i * 0.618) % 1) * 1.76, z = -0.88 + ((i + 0.5) / 16) * 1.76, a0 = r() * 6;
    // A tuft: thin blades leaning out from one root, the middle one tallest.
    for (let k = 0; k < 4; k++) {
      const a = a0 + (k * Math.PI * 2) / 3, h = (k === 3 ? 0.5 : 0.36) + r() * 0.12, lean = k === 3 ? 0.06 : 0.3 + r() * 0.18, o = Math.sin(lean) * h * 0.5;
      p.push({ ...centred({ s: 'cone', x: x + Math.sin(a) * o, z: z + Math.cos(a) * o, w: 0.045, h, d: 0.045, c: shade(0xe6e6e6, 0.74 + r() * 0.36), n: 3, rx: Math.cos(a) * lean, rz: -Math.sin(a) * lean, open: true }, Math.cos(lean) * h * 0.5 - 0.03), mv: { ax: 'y', from: -h / 2, len: h, by: [0.06, 0, 0.03], speed: 1.5, lag: 0.6 } });
    }
  }
  return { parts: p };
}

export const penModels = { coop: coop(), pigpen: pigpen(), byre: byre(), hayRick: rick(), pastureCrib: crib(), pastureGrass: meadow() } satisfies Record<string, Model>;
export type PastureModel = 'hayRick' | 'pastureCrib' | 'pastureGrass';
export const PASTURE_MODELS: readonly PastureModel[] = ['hayRick', 'pastureCrib', 'pastureGrass'];
