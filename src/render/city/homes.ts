// 9g: the first and the last step of a home (owner, 2026-12-23: "New huts, sort today's"). A town starts with huts,
// the four houses of houses.ts are the cottages, and stone houses under slate come last. All on 2 x 2 tiles
// (±2 m), the door toward +z and of one size (doors.ts opens it).
//   huts    A wattle and daub under thatch, B a round one, C a log cabin under turf
//   stone   A two floors with a chimney at each end, B with a round stair turret, C a stepped gable to the street

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { billets, gablet } from './dressing.ts';
import { door, frame, stack, storey, thatch, win } from './houses.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, fence, log, rng, roof, shade, thing } from './kit.ts';
import { archHole, archWindow, ashlar, courseRoof, drumStones, onDrum, quoins, type Hole } from './masonry.ts';
import { litPanes } from './moving.ts';
import { pointCover } from './roofing.ts';
import { gableFrame, gables, rod, vergeBoards } from './timber.ts';

const DAUB = 0xb59a6e;
const TURF = 0x5f7f3d;
export const SLATES = 0x53607a;
const LIMESTONE = 0xb5ab95;
const TRIM = 0xd0c6ae;

const smoke = (x: number, y: number, z: number, size = 1): NonNullable<Model['fx']>[number] => ({ k: 'smoke', p: [x, y, z], size, when: 'hearth' });

/** A patch where the daub has come off the wattle, facing +z at depth z. */
function wattle(x: number, y: number, z: number, w: number, h: number): Part[] {
  const p: Part[] = [box(x, y, z, w, h, 0.03, shade(DAUB, 0.5))];
  for (let i = 0; i < 4; i++) p.push(box(x, y + 0.04 + (i * (h - 0.04)) / 4, z + 0.016, w - 0.03, 0.05, 0.04, shade(C.TIMBER_L, i % 2 ? 1.25 : 1.05)));
  for (const s of [-0.3, 0.05, 0.36]) p.push(box(x + s * w, y + 0.01, z + 0.026, 0.035, h - 0.02, 0.035, C.TIMBER_L));
  return p;
}

function hutA(): Model {
  const r = rng(201);
  const W = 2.6;
  const D = 2.0;
  const B = 0.2;
  const H = 1.88;
  const T = shade(C.TIMBER, 1.15);
  const q: Part[] = [box(0, 0, 0, W + 0.16, B, D + 0.16, C.WARM_D), ...storey(B, H, W, D, DAUB, T)];
  q.push(...frame(B, H, W, D / 2, [[1.15, '-'], [0.95, 'd'], [0.4, '-']], T), ...at(frame(B, H, W, D / 2, [[1, '-'], [1, '/']], T), 0, 0, Math.PI));
  for (const s of [-1, 1]) q.push(...at(frame(B, H, D, W / 2, [[1, '-'], [1, '-']], T, -0.004), 0, 0, (s * Math.PI) / 2));
  q.push(...wattle(-0.72, 0.36, D / 2 + 0.012, 0.6, 0.36), ...at(wattle(0.62, 1.12, D / 2 + 0.012, 0.66, 0.5), 0, 0, Math.PI), ...at(wattle(-0.48, 0.34, W / 2 + 0.008, 0.56, 0.4), 0, 0, Math.PI / 2));
  q.push(...door(0.36, B, D / 2, T, C.WARM_D, 0x6a4a2c), ...win(-0.72, 1.35, D / 2, { t: T, w: 0.36, h: 0.36 }), ...at(win(0, 1.35, W / 2, { t: T, w: 0.34, h: 0.34 }), 0, 0, -Math.PI / 2));
  const RH = 1.55;
  const RW = W + 0.5;
  const RD = D + 0.95;
  q.push(...thatch(H - 0.06, RW, RH, RD, shade(C.THATCH, 0.9)), ...gables(H - 0.04, 0, RW, RH, RD, DAUB));
  for (const s of [-1, 1]) q.push(...at(gableFrame(H, RW / 2 + 0.03, RH * 0.78, RD * 0.78, T), 0, 0, (s * Math.PI) / 2));
  const p = at(q, 0.05, -0.32);
  // A little yard: a hurdle fence, split logs, a water butt.
  p.push(...fence(-1.86, -0.5, 1.84, 0.5));
  for (let i = 0; i < 5; i++) p.push(log(-1.35, i > 2 ? 0.17 : 0, 1.3 + (i > 2 ? 0.1 : 0) + (i % 3) * 0.2, 0.095, 0.7, shade(C.LOG, 0.86 + r() * 0.28), 0, 6));
  p.push(...barrel(1.55, 1.35, 0.55));
  return { parts: litPanes(p), lights: [[-0.65, 1.1, 1.0]], fx: [smoke(0.7, H + RH + 0.15, -0.32, 0.8)] };
}

function hutB(): Model {
  const r = rng(202);
  const N = 10;
  const R = 1.4;
  const H = 1.8;
  const T = C.TIMBER;
  const flat = R * Math.cos(Math.PI / N);
  const turn = Math.PI / N;
  const drum = (y: number, rad: number, h: number, c: number, t = 1): Part => ({ ...cyl(0, y, 0, rad, h, c, N, t), ry: turn });
  const q: Part[] = [drum(0, R + 0.1, 0.22, C.WARM_D), drum(0.22, R, H - 0.22, shade(DAUB, 1.08)), drum(1.02, R + 0.03, 0.09, T)];
  // A post at every corner; the door's side is a small porch.
  for (let f = 0; f < N; f++) {
    const a = ((f + 0.5) / N) * Math.PI * 2;
    if (f !== 0 && f !== N - 1) q.push(box(Math.sin(a) * R, 0.2, Math.cos(a) * R, 0.13, H - 0.2, 0.13, T, a));
  }
  const side = (parts: Part[], f: number): Part[] => at(parts, Math.sin((f / N) * Math.PI * 2) * flat, Math.cos((f / N) * Math.PI * 2) * flat, (f / N) * Math.PI * 2);
  q.push(...side(win(0, 1.38, 0, { t: T, w: 0.34, h: 0.34 }), 2), ...side(win(0, 1.38, 0, { t: T, w: 0.34, h: 0.34 }), 7), ...side(wattle(0, 0.36, 0.012, 0.52, 0.42), 8), ...side(wattle(0, 0.36, 0.012, 0.5, 0.4), 5));
  const pz = flat + 0.12;
  q.push(box(0, 0, pz - 0.3, 1.24, 0.22, 0.62, C.WARM_D), box(0, 0.22, pz - 0.31, 1.16, H - 0.22, 0.6, DAUB));
  q.push(...door(0, 0.22, pz - 0.01, T, C.WARM_D, 0x54633d));
  // The thatch (11): a broad skirt, a steeper cap over it, a rope net pinned round the join, a knot of straw on top; a thatched brow over the door.
  const c = shade(C.THATCH, 0.96);
  q.push(...pointCover(H - 0.04, 1.93, 1.5, N, c, 203, { cut: 0.52, holes: 0 }), ...pointCover(H + 0.68, 1.12, 1.32, N, shade(c, 1.08), 204, { cut: 0.82, holes: 0 }));
  q.push(...Array.from({ length: N }, (_, i) => {
    const [a, b] = [((i + 0.5) / N) * Math.PI * 2, ((i + 1.5) / N) * Math.PI * 2];
    return rod([Math.sin(a) * 1.13, H + 0.72, Math.cos(a) * 1.13], [Math.sin(b) * 1.13, H + 0.72, Math.cos(b) * 1.13], 0.035, C.TIMBER_L, 4);
  }));
  q.push(drum(H + 1.7, 0.28, 0.34, C.THATCH_D, 0.55), drum(H + 1.78, 0.275, 0.06, C.ROPE));
  for (const [x, z] of [[0.14, 0.1], [-0.13, 0.12], [0, -0.16]] as const) q.push(rod([-x * 0.4, H + 1.96, -z * 0.4], [x, H + 2.24, z], 0.03, C.THATCH, 4));
  q.push(...at(gablet(H - 0.1, 1.5, 0.66, 1.15, shade(c, 1.02), DAUB, C.TIMBER_L), 0, pz + 0.3));
  const p = at(q, 0, -0.08);
  // The yard: a hurdle, a sack, billets, a few greens.
  p.push(...thing([blob(-1.55, -0.03, 1.6, 0.3, 0.4, 0.3, 0xc7b48a, 1), box(-1.55, 0.34, 1.6, 0.09, 0.08, 0.09, 0xb7a47a, 0.4)]));
  p.push(...billets(205, 1.5, 1.6, 3, 2, 0.095, 0.5));
  for (let i = 0; i < 3; i++) p.push(blob(-1.72 + i * 0.05, -0.05, 0.98 - i * 0.34 + r() * 0.05, 0.26, 0.24, 0.26, shade(0x6f8f45, 0.9 + i * 0.12)));
  return { parts: litPanes(p), lights: [[0.7, 1.4, 1.5]], fx: [smoke(0, H + 2.25, -0.08, 0.8)] };
}

function hutC(): Model {
  const r = rng(203);
  const W = 2.5;
  const D = 2.0;
  const R = 0.135;
  const T = C.TIMBER;
  const q: Part[] = [box(0, 0, 0, W + 0.2, 0.16, D + 0.2, C.STONE_D), box(0, 0.16, 0, W - 0.02, 1.78, D - 0.02, shade(C.LOG, 0.5))];
  // Laid logs, the ends crossing at the corners.
  for (let k = 0; k < 7; k++) {
    for (const s of [-1, 1]) {
      q.push(log(0, 0.14 + k * 0.25, (s * D) / 2, R, W + 0.34, shade(C.LOG, 0.86 + r() * 0.26), 0, 7));
      if (k < 7) q.push(log((s * W) / 2, 0.265 + k * 0.25, 0, R, D + 0.34, shade(C.LOG, 0.86 + r() * 0.26), Math.PI / 2, 7));
    }
  }
  q.push(...door(-0.34, 0.18, D / 2 + 0.13, T, C.STONE_D, 0x5b3b22), ...win(0.72, 1.2, D / 2 + 0.12, { t: T, w: 0.36, h: 0.36, shut: 0x7a5a2c }), ...at(win(0.3, 1.2, D / 2 + 0.12, { t: T, w: 0.36, h: 0.36 }), 0, 0, Math.PI));
  // Turf on boards; a fieldstone chimney.
  const H = 2.0;
  const RH = 1.05;
  const RW = W + 0.55;
  const RD = D + 0.95;
  q.push(roof(0, H - 0.09, 0, RW - 0.04, 0.24, RD + 0.05, shade(C.TIMBER_L, 0.8)), ...courseRoof(H, 0, RW, RH, RD, 4, TURF, 0.02, 0.05), ...gables(H + 0.01, 0, RW, RH, RD, shade(C.TIMBER_L, 1.05)), ...vergeBoards(H + 0.02, 0, RW + 0.03, RH + 0.1, RD + 0.05, T, 0.13));
  q.push(...stack(0.78, -0.4, H + 0.2, H + RH + 0.5, 0.44, 0.44, C.STONE, 1));
  const p = at(q, 0, -0.3);
  // A chopping block with an armful of logs, a crate.
  p.push(...thing([cyl(1.45, 0, 1.4, 0.2, 0.34, C.LOG, 8), cyl(1.45, 0.34, 1.4, 0.19, 0.015, C.LOG_END, 8)]), ...crate(-1.55, 1.5, 0.42, 0.25));
  return { parts: litPanes(p), lights: [[0.6, 1.0, 1.1]], fx: [smoke(0.78, H + RH + 0.9, -0.7)] };
}

/** A slate roof with its underside, ridge and boards, ridge along x. */
export function slated(y: number, w: number, h: number, d: number, n = 6, trim: number = C.TIMBER): Part[] {
  return [roof(0, y - 0.06, 0, w - 0.04, 0.24, d + 0.05, shade(SLATES, 0.66)), ...courseRoof(y, 0, w, h, d, n, SLATES, 0.016, 0.042), roof(0, y + h - 0.14, 0, w + 0.03, 0.29, 0.38, shade(SLATES, 0.66)), ...vergeBoards(y + 0.01, 0, w + 0.03, h + 0.1, d + 0.05, trim, 0.13)];
}
/** A gilt ball and spike on the point of a roof. */
export const finial = (x: number, y: number, z: number, k = 1): Part[] => [cyl(x, y, z, 0.035 * k, 0.3 * k, C.IRON, 5), blob(x, y + 0.2 * k, z, 0.15 * k, 0.15 * k, 0.15 * k, C.GOLD), cone(x, y + 0.32 * k, z, 0.035 * k, 0.26 * k, C.GOLD, 5)];

/** The four faces of a stone storey, `holes` by face (front, right, back, left). */
export function stoneFaces(seed: number, w: number, d: number, y0: number, y1: number, holes: readonly (readonly Hole[])[], tone = LIMESTONE): Part[] {
  const q: Part[] = [];
  for (let f = 0; f < 4; f++) {
    const [len, out] = f % 2 ? [d, w / 2] : [w, d / 2];
    q.push(...at(ashlar(seed + f, -len / 2 + 0.48, len / 2 - 0.48, y0, y1, out, holes[f] ?? [], 0.62, 0.32, tone), 0, 0, (f * Math.PI) / 2));
  }
  return q;
}
const doorHole = (x: number): Hole => [x - 0.62, x + 0.62, 0, 2.15];
const winHole = (x: number, y: number, w: number, h: number): Hole => [x - w / 2 - 0.28, x + w / 2 + 0.28, y - h / 2 - 0.16, y + h / 2 + 0.24];
/** A square window under a stone lintel. */
export const stoneWin = (x: number, y: number, out: number, w = 0.44, h = 0.52, shut?: number): Part[] => [...win(x, y, out, { t: C.TIMBER_L, w, h, shut }), box(x, y + h / 2 + 0.06, out + 0.02, w + 0.3, 0.14, 0.1, TRIM)];

function stoneA(): Model {
  const W = 2.95;
  const D = 2.45;
  const F = 2.2;
  const H = 3.95;
  const DX = 0.0;
  const SH = 0x34506b;
  const q: Part[] = [box(0, 0, 0, W + 0.18, 0.34, D + 0.18, C.WARM_D), box(0, 0.34, 0, W, H - 0.34, D, LIMESTONE), box(0, F, 0, W + 0.12, 0.13, D + 0.12, TRIM), box(0, H - 0.21, 0, W + 0.16, 0.13, D + 0.16, TRIM)];
  q.push(...quoins(W, D, 0.36, F, TRIM, 0.4), ...quoins(W, D, F + 0.14, H - 0.21, TRIM, 0.4));
  const lo = [[doorHole(DX), archHole(-0.98, 0.95, 0.42, 0.46), archHole(0.98, 0.95, 0.42, 0.46)], [], [winHole(-0.7, 1.3, 0.44, 0.52), winHole(0.7, 1.3, 0.44, 0.52)], []] as Hole[][];
  const xs = [-0.98, 0, 0.98];
  const up = [xs.map((x) => winHole(x, 3.0, 0.44, 0.6)), [], xs.slice(0, 2).map((x) => winHole(x + 0.45, 3.0, 0.44, 0.6)), []];
  q.push(...stoneFaces(211, W, D, 0.38, F, lo), ...stoneFaces(221, W, D, F + 0.14, H - 0.14, up));
  for (const x of [-0.98, 0.98]) q.push(...archWindow(x, 0.95, D / 2, 0.42, 0.46, TRIM));
  for (const x of xs) q.push(...stoneWin(x, 3.0, D / 2, 0.42, 0.6, x ? SH : undefined));
  for (const x of [-0.7, 0.7]) q.push(...at(stoneWin(x, 1.3, D / 2), 0, 0, Math.PI));
  for (const x of [-0.53, 0.45]) q.push(...at(stoneWin(x, 3.0, D / 2, 0.44, 0.6), 0, 0, Math.PI));
  // The door between two half pillars under a little pediment.
  q.push(...door(DX, 0.36, D / 2, C.TIMBER, C.WARM, SH), box(DX, 1.92, D / 2 + 0.08, 1.36, 0.12, 0.26, TRIM), ...at([roof(0, 2.04, 0, 0.24, 0.26, 1.3, TRIM)], DX, D / 2 + 0.07, Math.PI / 2));
  for (const s of [-1, 1]) q.push(box(DX + s * 0.6, 0.34, D / 2 + 0.06, 0.15, 1.58, 0.16, TRIM));
  const RH = 1.45;
  const RW = W + 0.2;
  const RD = D + 0.62;
  q.push(...slated(H, RW, RH, RD, 6), ...gables(H + 0.01, 0, RW, RH, RD, LIMESTONE));
  // Two dormers over the street.
  for (const x of [-0.72, 0.72]) q.push(...at([box(0, H + 0.3, 0.86, 0.6, 0.66, 0.62, LIMESTONE), box(0, H + 0.42, 1.16, 0.42, 0.42, 0.06, C.TIMBER_L), box(0, H + 0.47, 1.17, 0.31, 0.32, 0.06, C.WINDOW), box(0, H + 0.475, 1.178, 0.036, 0.31, 0.06, C.TIMBER_L), ...at(courseRoof(H + 0.96, 0, 0.98, 0.36, 0.82, 2, SLATES, 0.016, 0.04), 0, 0.78, -Math.PI / 2)], x, 0));
  for (const s of [-1, 1]) q.push(...stack(s * (W / 2 - 0.2), 0, H + 0.6, H + RH + 0.62, 0.36, 0.72, C.WARM, 2));
  const p = at(q, 0, -0.3);
  for (const s of [-1, 1]) p.push(...thing([box(s * 1.3, 0, 1.45, 0.5, 0.32, 0.36, TRIM), blob(s * 1.3, 0.24, 1.45, 0.46, 0.42, 0.4, 0x4f7a3a, 1), blob(s * 1.3 + 0.1, 0.52, 1.52, 0.13, 0.13, 0.13, s < 0 ? 0xc8473c : 0xe2c04a)]));
  return { parts: litPanes(p), lights: [[-0.98, 1.2, 1.3], [0.98, 1.2, 1.3]], fx: [-1, 1].map((s) => smoke(s * (W / 2 - 0.2), H + RH + 1.05, -0.3, 0.9)) };
}

function stoneB(): Model {
  const W = 2.6;
  const D = 2.4;
  const H = 3.5;
  const F = 2.1;
  const SH = 0x7c2a26;
  const TONE = 0xa9a090;
  const x0 = 0.42;
  const DX = 0.42;
  const q: Part[] = [box(0, 0, 0, W + 0.18, 0.34, D + 0.18, C.STONE_D), box(0, 0.34, 0, W, H - 0.34, D, TONE), box(0, F, 0, W + 0.1, 0.12, D + 0.1, TRIM), ...quoins(W, D, 0.36, F, TRIM, 0.4), ...quoins(W, D, F + 0.13, H - 0.1, TRIM, 0.4)];
  const lo = [[doorHole(DX), [-1.3, -0.35, 0, 3]], [winHole(0, 1.3, 0.44, 0.52)], [winHole(-0.6, 1.3, 0.44, 0.52), winHole(0.6, 1.3, 0.44, 0.52)], []] as Hole[][];
  const up = [[winHole(0.05, 2.85, 0.42, 0.52), winHole(0.86, 2.85, 0.42, 0.52), [-1.3, -0.35, 2, 4]], [winHole(0, 2.85, 0.44, 0.52)], [winHole(0, 2.85, 0.44, 0.52)], [winHole(-0.4, 2.85, 0.42, 0.52)]] as Hole[][];
  q.push(...stoneFaces(231, W, D, 0.38, F, lo, TONE), ...stoneFaces(241, W, D, F + 0.13, H - 0.08, up, TONE));
  q.push(...door(DX, 0.36, D / 2, C.TIMBER, C.STONE, SH), box(DX, 1.92, D / 2 + 0.04, 1.24, 0.16, 0.16, TRIM));
  for (const x of [0.05, 0.86]) q.push(...stoneWin(x, 2.85, D / 2, 0.38, 0.52));
  for (const [x, y, ry] of [[0, 1.3, 1], [0, 2.85, 1], [-0.6, 1.3, 2], [0.6, 1.3, 2], [0, 2.85, 2], [-0.4, 2.85, 3]] as const) q.push(...at(stoneWin(x, y, ry === 2 ? D / 2 : W / 2, 0.42, 0.52, ry === 2 ? undefined : SH), 0, 0, (ry * Math.PI) / 2));
  const RH = 1.6;
  const RW = W + 0.24;
  const RD = D + 0.62;
  q.push(...slated(H, RW, RH, RD, 6), ...gables(H + 0.01, 0, RW, RH, RD, TONE), ...stack(0.92, -0.42, H + 0.5, H + RH + 0.55, 0.46, 0.46, C.STONE, 2));
  const p = at(q, x0, -0.34);
  // The stair turret on the street corner, its own steep slate cap.
  const [tx, tz, R, N, TH] = [-0.98, 0.72, 0.68, 10, 4.35];
  const drum = (y: number, rad: number, h: number, c: number, t = 1): Part => cyl(tx, y, tz, rad, h, c, N, t);
  p.push(drum(0, R + 0.1, 0.36, C.STONE_D), drum(0.36, R, TH - 0.36, TONE), drum(F, R + 0.05, 0.12, TRIM), drum(TH - 0.14, R + 0.1, 0.16, TRIM), ...drumStones(251, tx, tz, R, N, 0.42, TH - 0.2, 0.45, (f, y) => Math.abs(y - F) < 0.42 || f === 0 || f === N - 1, TONE));
  for (const [f, y] of [[0, 1.15], [N - 1, 2.55], [0, 3.45]] as const) p.push(...onDrum([box(0, y - 0.05, 0.01, 0.3, 0.6, 0.07, TRIM), box(0, y, 0.02, 0.18, 0.48, 0.07, C.WINDOW)], tx, tz, R, N, f));
  p.push(drum(TH - 0.02, R + 0.24, 0.12, shade(SLATES, 0.66)));
  for (let k = 0; k < 4; k++) p.push(drum(TH + 0.08 + k * 0.42, (R + 0.22) * (1 - k / 4.15), 0.5, shade(SLATES, [1, 0.9, 1.07, 0.95][k]!), Math.max(0.05, (1 - (k + 1.12) / 4.15) / (1 - k / 4.15))));
  p.push(...finial(tx, TH + 1.72, tz));
  p.push(...barrel(1.7, 1.6, 0.6));
  return { parts: litPanes(p), lights: [[0.84, 2.0, 1.2], [-0.8, 1.3, 1.6]], fx: [smoke(x0 + 0.92, H + RH + 1.0, -0.76)] };
}

function stoneC(): Model {
  const W = 2.7; // the street front
  const D = 3.0;
  const F = 2.15;
  const H = 3.7;
  const TONE = 0xbcab8c;
  const SH = 0x3f5f4a;
  const DX = -0.66;
  const q: Part[] = [box(0, 0, 0, W + 0.18, 0.34, D + 0.18, C.WARM_D), box(0, 0.34, 0, W, H - 0.34, D, TONE), box(0, F, 0, W + 0.1, 0.12, D + 0.1, TRIM), ...quoins(W, D, 0.36, F, TRIM, 0.4), ...quoins(W, D, F + 0.13, H - 0.05, TRIM, 0.4)];
  const lo = [[doorHole(DX), winHole(0.56, 1.32, 0.86, 0.6)], [winHole(-0.6, 1.3, 0.44, 0.52)], [winHole(0, 1.3, 0.44, 0.52)], [winHole(0.6, 1.3, 0.44, 0.52)]] as Hole[][];
  const xs = [-0.74, 0.74];
  const up = [[winHole(-0.62, 2.95, 0.48, 0.6), winHole(0.62, 2.95, 0.48, 0.6)], xs.map((x) => winHole(x, 2.95, 0.42, 0.56)), [winHole(0, 2.95, 0.44, 0.56)], xs.map((x) => winHole(x, 2.95, 0.42, 0.56))];
  q.push(...stoneFaces(261, W, D, 0.38, F, lo, TONE), ...stoneFaces(271, W, D, F + 0.13, H - 0.05, up, TONE));
  q.push(...door(DX, 0.36, D / 2, C.TIMBER, C.WARM, SH), box(DX, 1.92, D / 2 + 0.04, 1.24, 0.16, 0.16, TRIM));
  q.push(...win(0.56, 1.32, D / 2, { t: C.TIMBER_L, w: 0.86, h: 0.6, lights: 4, flowers: true }), box(0.56, 1.68, D / 2 + 0.02, 1.16, 0.14, 0.1, TRIM));
  for (const x of [-0.62, 0.62]) q.push(...stoneWin(x, 2.95, D / 2, 0.46, 0.6, SH));
  q.push(...at([...stoneWin(0, 1.3, D / 2), ...stoneWin(0, 2.95, D / 2, 0.44, 0.56)], 0, 0, Math.PI));
  for (const s of [-1, 1]) q.push(...at([...stoneWin(-s * 0.6, 1.3, W / 2), ...xs.flatMap((x) => stoneWin(x, 2.95, W / 2, 0.42, 0.56))], 0, 0, (s * Math.PI) / 2));
  // The roof runs back from the street between two stepped gables.
  const RH = 1.75;
  const RD = W + 0.44;
  const RW = D - 0.5;
  q.push(...at([roof(0, H - 0.06, 0, RW, 0.24, RD + 0.05, shade(SLATES, 0.66)), ...courseRoof(H, 0, RW, RH, RD, 6, SLATES, 0.016, 0.042), roof(0, H + RH - 0.14, 0, RW, 0.29, 0.38, shade(SLATES, 0.66))], 0, 0, -Math.PI / 2));
  const n = 5;
  const step = (RH + 0.42) / n;
  for (const s of [-1, 1]) {
    for (let k = 0; k < n; k++) {
      const w = (W + 0.14) * (1 - k / n) + 0.1;
      q.push(box(0, H + k * step - (k ? 0 : 0.03), s * (D / 2 - 0.15), w, step + (k ? 0 : 0.03), 0.33 - k * 0.004, shade(TONE, k % 2 ? 0.95 : 1.03)));
      // The cap of each tread, either side of the step above it.
      const next = k < n - 1 ? (W + 0.14) * (1 - (k + 1) / n) + 0.1 : 0;
      if (next) for (const e of [-1, 1]) q.push(box(e * (next / 2 + (w - next) / 4), H + (k + 1) * step, s * (D / 2 - 0.15), (w - next) / 2 + 0.03, 0.07, 0.42, TRIM));
      else q.push(box(0, H + n * step, s * (D / 2 - 0.15), w + 0.06, 0.08, 0.42, TRIM));
    }
    q.push(...at(archWindow(0, H + 0.36, D / 2 + 0.015, 0.36, 0.4, TRIM), 0, 0, s < 0 ? Math.PI : 0));
  }
  q.push(...finial(0, H + n * step + 0.08, D / 2 - 0.15));
  q.push(...stack(0.62, -0.5, H + 0.5, H + RH + 0.55, 0.46, 0.6, C.WARM_D, 2));
  const p = at(q, 0, -0.32);
  p.push(...crate(1.6, 1.62, 0.42, 0.2), ...thing([box(0.42, 0.34, 1.66, 0.9, 0.06, 0.28, C.TIMBER_L), box(0.08, 0, 1.66, 0.08, 0.34, 0.24, C.TIMBER), box(0.76, 0, 1.66, 0.08, 0.34, 0.24, C.TIMBER)]));
  return { parts: litPanes(p), lights: [[0.56, 1.2, 1.5], [DX, 2.1, 1.4]], fx: [smoke(0.62, H + RH + 1.0, -0.82)] };
}

export const homeModels = { hutA: hutA(), hutB: hutB(), hutC: hutC(), stoneHouseA: stoneA(), stoneHouseB: stoneB(), stoneHouseC: stoneC() } satisfies Record<string, Model>;
