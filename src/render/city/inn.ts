// 9c: the coaching inn a tavern grows into (owner, 2026-12-23: "grand ... tavern inn"), a coaching inn of 4 × 4 tiles (±4 m), street toward
// +z: a three-storey range at the back with a gallery over the yard, a tall gabled wing leaning out over the
// street, a stable with a cart arch, two great chimneys, a swinging sign, a table and casks in the yard.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, cyl, rng, roof, shade, stones, thing } from './kit.ts';
import { ashlar, centred, courseRoof, disc, quoins, type Hole } from './masonry.ts';
import { tankard } from './civic.ts';
import { door, foot, frame, stack, storey, win, type Bay } from './houses.ts';
import { litPanes, swinging } from './moving.ts';
import { brace, gableFrame, gables, vergeBoards } from './timber.ts';

const T = 0x3f2a1c;
const T2 = shade(T, 1.4);
const PL = 0xecd3a0;
const WALL = 0xa99c86;
const TRIM = 0xc6bb9e;
const TILE = shade(C.TILE, 0.92);
const RED = 0x7a2f28;
const SH = 0x2f5a52;
const JET = 0.16;

type Look = { shut?: number; flowers?: boolean };
/** A framed face with a window in every 'w' bay. */
function face(y0: number, y1: number, len: number, out: number, bays: readonly Bay[], look: Look = {}, deep = 0): Part[] {
  const p = frame(y0, y1, len, out, bays, T, deep);
  const k = (len - 0.12) / bays.reduce((a, b) => a + b[0], 0);
  let x = -len / 2 + 0.06;
  for (const [share, kind] of bays) {
    if (kind === 'w') p.push(...win(x + (share * k) / 2, y0 + 0.93, out, { t: T, w: Math.min(0.6, share * k - 0.42), h: 0.5, ...look }));
    x += share * k;
  }
  return p;
}

interface Side { ground?: number[]; up?: (readonly Bay[] | undefined)[]; look?: Look; holes?: Hole[] }
/** One range, ridge along x, its middle at the origin: stone below, timber floors that lean out, a tiled roof.
 *  `sides`: +z, -z, -x, +x. `ys`: the ground floor's top and each floor's above it. */
function range(seed: number, w: number, d: number, ys: number[], rh: number, sides: [Side?, Side?, Side?, Side?]): Part[] {
  const r = rng(seed);
  const BASE = 0.36;
  const F1 = ys[0]!;
  const p: Part[] = [...foot(r, w, d, BASE, C.WARM_D), box(0, BASE, 0, w, F1 - BASE, d, WALL), ...quoins(w, d, BASE + 0.03, F1 - 0.12, TRIM, 0.38)];
  const turn = [0, Math.PI, -Math.PI / 2, Math.PI / 2];
  sides.forEach((s, i) => {
    if (!s) return;
    const len = i < 2 ? w : d;
    const out = (i < 2 ? d : w) / 2;
    const q: Part[] = ashlar(seed + i, -len / 2 + 0.48, len / 2 - 0.48, BASE + 0.04, F1 - 0.14, out, [...(s.ground ?? []).map((x): Hole => [x - 0.42, x + 0.42, 0.95, 1.95]), ...(s.holes ?? [])], 0.5, 0.3, WALL);
    for (const x of s.ground ?? []) q.push(...win(x, 1.4, out, { t: T, w: 0.54, h: 0.54, lights: 3 }), box(x, 1.75, out + 0.02, 0.8, 0.15, 0.1, TRIM));
    s.up?.forEach((b, k) => {
      const g = (k + 1) * JET;
      if (b) q.push(...face(ys[k]! + 0.13, ys[k + 1]!, len + g, out + g / 2, b, s.look, i < 2 ? 0 : -0.004));
    });
    p.push(...at(q, 0, 0, turn[i]!));
  });
  for (let k = 0; k + 1 < ys.length; k++) {
    const g = (k + 1) * JET;
    p.push(box(0, ys[k]!, 0, w + g + 0.06, 0.13, d + g + 0.06, T), ...storey(ys[k]! + 0.13, ys[k + 1]!, w + g, d + g, PL, T));
    // The joists' ends carry the floor above.
    sides.forEach((s, i) => {
      if (!s?.up?.[k]) return;
      const len = i < 2 ? w : d;
      const out = ((i < 2 ? d : w) + g - JET) / 2;
      const n = Math.max(3, Math.round(len / 0.62));
      p.push(...at(Array.from({ length: n }, (_, j) => box(-len / 2 + ((j + 0.5) * len) / n, ys[k]! - 0.1, out + 0.04, 0.11, 0.105, 0.12, shade(T, 1.35))), 0, 0, turn[i]!));
    });
  }
  const top = ys[ys.length - 1]!;
  const g = (ys.length - 1) * JET;
  const RW = w + g + 0.4;
  const RD = d + g + 0.6;
  p.push(roof(0, top - 0.06, 0, RW - 0.04, 0.24, RD + 0.05, C.TILE_D), ...courseRoof(top, 0, RW, rh, RD, 7, TILE, 0.016, 0.042), roof(0, top + rh - 0.15, 0, RW + 0.03, 0.3, 0.4, C.TILE_D), ...gables(top + 0.01, 0, RW, rh, RD, PL), ...vergeBoards(top + 0.02, 0, RW + 0.02, rh, RD, T));
  sides.forEach((s, i) => {
    if (i < 2 || !s) return;
    const gz = RW / 2 + 0.03;
    p.push(...at([...gableFrame(top + 0.05, gz, rh * 0.78, RD * 0.78, T, true), box(0, top + 0.2, gz + 0.006, 0.5, 0.46, 0.05, T2), box(0, top + 0.25, gz + 0.014, 0.38, 0.36, 0.05, C.WINDOW), box(0, top + 0.255, gz + 0.022, 0.036, 0.35, 0.05, T2)], 0, 0, turn[i]!));
  });
  return p;
}

/** A dormer on a slope that faces +z: its window at depth z, its foot at y. */
const dormer = (x: number, y: number, z: number): Part[] => [
  ...at([box(0, y, z - 0.36, 0.72, 0.74, 0.7, PL), box(0, y + 0.12, z, 0.76, 0.62, 0.05, T), box(0, y + 0.2, z + 0.012, 0.5, 0.42, 0.06, C.WINDOW), box(0, y + 0.205, z + 0.02, 0.036, 0.41, 0.06, T2),
    ...at([...courseRoof(y + 0.73, 0, 1.3, 0.5, 1.02, 3, TILE, 0.016, 0.042), roof(0.655, y + 0.74, 0, 0.03, 0.37, 0.75, PL)], 0, z - 0.5, -Math.PI / 2)], x, 0),
];

/** A great chimney up a wall that faces +x: a broad breast that steps in, then the stack. */
function chimney(r: () => number, x: number, z: number, top: number, d: number): Part[] {
  const c = shade(C.WARM_D, 1.08);
  const cap = shade(c, 1.14);
  return [box(x, 0, z, 0.62, 2.0, d, c), box(x, 2.0, z, 0.66, 0.09, d + 0.04, cap), box(x, 2.09, z, 0.56, 2.5, d * 0.74, c), box(x, 4.59, z, 0.6, 0.09, d * 0.78, cap), ...stack(x, z, 4.68, top, 0.5, d * 0.56, c, 2),
    ...at(stones(r, -d * 0.42, d * 0.42, 0.1, 1.9, 0.31, c, 8), x, z, Math.PI / 2), ...at(stones(r, -d * 0.3, d * 0.3, 2.2, 4.5, 0.28, c, 7), x, z, Math.PI / 2)];
}

export function coachingInn(): Model {
  const r = rng(95);
  const p: Part[] = [];
  const MZ = -2.0; // the back range
  const MF = MZ + 1.5; // its front wall
  const M = [2.2, 3.78, 5.2];
  const DX = 0.42; // the taproom's door
  const three: readonly Bay[] = [[0.5, '/'], [0.9, 'w'], [0.6, 'x'], [0.9, 'w'], [0.6, '-'], [0.9, 'w'], [0.6, 'x'], [0.9, 'w'], [0.5, '\\']];
  // Seen between the wing and the stable: x from -0.75 to 1.65 below, on to the right-hand end above.
  p.push(...at(range(951, 7, 3, M, 2.2, [
    { ground: [1.3], up: [[[2.72, '-'], [0.85, 'w'], [0.85, '-'], [0.85, '-'], [1.73, '-']], [[2.72, '-'], [0.85, 'w'], [0.4, 'x'], [0.85, 'w'], [0.5, 'x'], [0.85, 'w'], [0.65, '\\']]], holes: [[DX - 0.55, DX + 0.55, 0, 2.2]] },
    { ground: [-2.4, -0.8, 0.8, 2.4], up: [three, three] },
    { up: [[[0.8, 'x'], [0.9, 'w'], [0.8, 'x']], [[0.8, '/'], [0.9, 'w'], [0.8, '\\']]] },
    { up: [[[0.8, '-'], [0.9, '-'], [0.8, 'x']], [[0.8, '/'], [0.9, '-'], [0.8, '\\']]] },
  ]), 0, MZ));
  p.push(...door(DX, 0.36, MF, T, C.WARM, RED));
  for (const x of [0.35, 2.3]) p.push(...dormer(x, 5.62, MZ + 1.36));
  p.push(...at([-1.7, 0, 1.7].flatMap((x) => dormer(x, 5.62, 1.36)), 0, MZ, Math.PI));

  // The wing: its gable leans out over the street, one floor past the other.
  const WX = -2.35;
  const wl = 4.5;
  const wz = 0.6;
  const WF = wz + wl / 2;
  const W = [2.26, 3.84, 5.27];
  p.push(...at(range(961, wl, 2.7, W, 1.95, [
    { ground: [0.1, 1.4], up: [[[1.35, '-'], [0.6, 'x'], [0.9, 'w'], [0.5, '/'], [0.9, 'w'], [0.5, '\\']], [[1.35, '-'], [0.6, '/'], [0.9, 'w'], [0.5, 'x'], [0.9, 'w'], [0.5, '\\']]], look: { shut: SH } },
    { up: [[[0.5, '/'], [0.9, 'w'], [0.5, 'x'], [0.9, 'w'], [1.95, '-']], [[0.5, '/'], [0.9, 'w'], [0.5, 'x'], [0.9, 'w'], [1.95, '-']]] },
    undefined,
    { up: [[[0.55, '/'], [1.5, '-'], [0.55, '\\']], [[0.5, 'x'], [0.8, 'w'], [0.8, 'w'], [0.5, 'x']]], look: { flowers: true }, holes: [[-1.4, 1.4, 0.9, 2.2]] },
  ]), WX, wz, -Math.PI / 2));
  p.push(...door(WX + 0.62, 0.36, WF, T, C.WARM, SH));
  p.push(...win(WX - 0.55, 1.38, WF, { t: T, w: 0.86, h: 0.66, lights: 4, flowers: true }), box(WX - 0.55, 1.8, WF + 0.02, 1.12, 0.15, 0.1, TRIM));
  // An oriel on its first floor: a window that stands out on a carved foot under its own little roof.
  const oz = WF + 0.08;
  p.push(box(WX, 2.62, oz + 0.2, 1.34, 0.95, 0.42, PL), box(WX, 2.52, oz + 0.2, 1.44, 0.11, 0.5, T), box(WX, 2.42, oz + 0.14, 1.1, 0.11, 0.34, T2), box(WX, 3.56, oz + 0.2, 1.44, 0.1, 0.5, T));
  p.push(...win(WX, 3.12, oz + 0.41, { t: T, w: 1.0, h: 0.62, lights: 4 }));
  for (const s of [-1, 1]) p.push(box(WX + s * 0.63, 2.63, oz + 0.38, 0.11, 0.93, 0.1, T), ...at([box(0, 2.86, 0.67, 0.22, 0.52, 0.03, T2), box(0, 2.9, 0.676, 0.15, 0.44, 0.03, C.WINDOW)], WX, oz + 0.2, (s * Math.PI) / 2));

  // The stable: a cart arch to the street, a hayloft over it with its hoist.
  const SX = 2.7;
  const sl = 3.24;
  const sz = 1.08;
  const SF = sz + sl / 2;
  p.push(...at(range(971, sl, 1.84, [1.98, 3.16], 1.18, [
    { up: [[[0.7, 'x'], [0.8, '-'], [0.7, 'x'], [0.8, '-'], [0.7, 'x']]] },
    { ground: [0.35], up: [[[0.5, '/'], [0.8, 'x'], [0.7, '-'], [0.8, 'x'], [0.9, '-']]] },
    undefined,
    { up: [[[0.5, '/'], [0.8, 'd'], [0.5, '\\']]], holes: [[-1, 1, 0, 2]] },
  ]), SX, sz, -Math.PI / 2));
  const DARK = 0x2a211b;
  p.push(box(SX, 0.3, SF + 0.05, 1.06, 1.02, 0.11, DARK), centred({ s: 'box', x: SX, z: SF + 0.4, w: 1.02, h: 0.12, d: 0.84, c: shade(C.WARM, 0.96), rx: 0.42 }, 0.17), disc(SX, 1.3, SF + 0.05, 0.53, 0.11, DARK, 14));
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * Math.PI;
    p.push(centred({ s: 'box', x: SX - Math.cos(a) * 0.61, z: SF + 0.07 + (i % 2) * 0.008, w: 0.17, h: 0.285, d: 0.18, c: shade(TRIM, i % 2 ? 0.94 : 1.04), rz: Math.PI / 2 - a + Math.PI / 2 }, 1.3 + Math.sin(a) * 0.61));
  }
  for (const s of [-1, 1]) {
    p.push(box(SX + s * 0.61, 0, SF + 0.06, 0.17, 1.3, 0.18, TRIM), box(SX + s * 0.64, 0, SF + 0.08, 0.3, 0.42, 0.28, C.WARM));
    // The leaves stand open against the wall's face.
    p.push(...at([box(s * 0.26, 0.05, 0, 0.5, 1.46, 0.06, RED), ...[0.3, 1.1].map((y) => box(s * 0.26, y, 0.012, 0.46, 0.07, 0.06, C.IRON))], SX + s * 0.56, SF + 0.14, -s * 1.3));
  }
  p.push(box(SX, 2.2, SF + 0.11, 0.6, 0.78, 0.06, T2), box(SX, 2.24, SF + 0.126, 0.5, 0.7, 0.06, RED), box(SX, 2.25, SF + 0.146, 0.03, 0.68, 0.06, T));
  p.push(box(SX, 3.62, SF + 0.5, 0.14, 0.12, 0.66, T), cyl(SX, 3.12, SF + 0.72, 0.018, 0.53, C.ROPE, 5), blob(SX, 3.0, SF + 0.72, 0.13, 0.15, 0.13, C.IRON));

  // The gallery over the yard, with its stair up the wing's side and a pent roof.
  const gx0 = -0.78;
  const gx1 = 1.44;
  const gm = (gx0 + gx1) / 2;
  const gw = gx1 - gx0;
  const gf = 0.5;
  const G = 2.2;
  p.push(box(gm, G - 0.02, (MF + gf) / 2 + 0.06, gw, 0.12, gf - MF - 0.02, C.TIMBER_L), box(gm, G - 0.16, gf - 0.02, gw - 0.03, 0.17, 0.11, T));
  for (const x of [gx0 + 0.1, 0.92, gx1 - 0.08]) p.push(box(x, 0, gf - 0.02, 0.24, 0.16, 0.24, C.WARM), box(x, 0.16, gf - 0.02, 0.13, G - 0.3, 0.13, T), box(x, G + 0.09, gf - 0.021, 0.12, 1.22, 0.12, T));
  for (const x of [0.92, gx1 - 0.08]) p.push(brace(x - 0.05, 1.62, x - 0.34, G - 0.14, gf - 0.02, T2, 0.09));
  p.push(box(gm, 3.4, gf - 0.02, gw + 0.02, 0.11, 0.13, T), box(0.72, G + 0.66, gf - 0.02, 1.62, 0.08, 0.1, T2), box(0.72, G + 0.18, gf - 0.02, 1.62, 0.05, 0.06, T2));
  for (let i = 0; i < 9; i++) p.push(box(0.03 + i * 0.17, G + 0.2, gf - 0.02, 0.05, 0.48, 0.045, T2));
  for (const [k, c] of [[0, 1], [1, 0.9], [2, 1.06]] as const) p.push(centred({ s: 'box', x: gm, z: gf + 0.14 - k * 0.31, w: gw - 0.04 - k * 0.012, h: 0.07, d: 0.38, c: shade(TILE, c), rx: 0.42 }, 3.49 + k * 0.145));
  for (let i = 0; i < 10; i++) p.push(box(-0.48, i * 0.215, gf + 2.12 - i * 0.215, 0.52, 0.09, 0.27, C.TIMBER_L));
  for (const x of [-0.76, -0.2]) p.push({ s: 'box', x, y: 1.0, z: gf + 1.07, w: 0.06, h: 0.2, d: 2.95, c: T, rx: Math.PI / 4 });
  p.push({ s: 'box', x: -0.2, y: 1.83, z: gf + 1.09, w: 0.065, h: 0.07, d: 2.86, c: T2, rx: Math.PI / 4 });
  for (const [z, y] of [[2.05, 0], [1.05, 1.0]] as const) p.push(box(-0.2, y, gf + z, 0.075, 0.95, 0.075, T));

  // Two great chimneys: the taproom's on the end wall, the kitchen's up the wing's outer side.
  p.push(...chimney(r, 3.66, MZ - 0.2, 8.15, 1.4));
  p.push(...at(chimney(r, 3.7, 0, 8.0, 1.2), 0, -1.2, Math.PI));

  // The sign on its post: a gilt tankard on a painted board, swinging.
  const px = 1.42;
  const pz = 3.6;
  const hang = 2.92;
  p.push(box(px, 0, pz, 0.34, 0.2, 0.34, C.STONE_D), box(px, 0.2, pz, 0.15, 3.05, 0.15, T), box(px - 0.52, hang, pz, 1.24, 0.11, 0.1, T), brace(px - 0.05, 2.6, px - 0.24, hang + 0.01, pz, shade(T, 1.3), 0.08), cone(px, 3.23, pz, 0.14, 0.22, C.GOLD, 4, Math.PI / 4));
  const board: Part[] = [-0.28, 0.28].map((x) => box(px - 0.7 + x, hang - 0.18, pz, 0.028, 0.2, 0.028, C.IRON));
  board.push(box(px - 0.7, hang - 1.0, pz, 0.9, 0.84, 0.055, T), box(px - 0.7, hang - 0.94, pz, 0.78, 0.72, 0.075, RED), ...tankard(px - 0.703, hang - 0.86, pz, 0.54, 0.11, C.GOLD));
  p.push(...swinging(board, hang, 0.86, 0.11));

  // The yard: a long trestle table with benches and mugs, casks by the wall, hay by the stable.
  const tx = 0.98;
  const tz = 1.95;
  const table: Part[] = [box(0, 0.62, 0, 1.7, 0.07, 0.5, C.TIMBER_L), ...[-0.62, 0.62].map((x) => box(x, 0, 0, 0.09, 0.62, 0.38, T)), box(0, 0.28, 0, 1.2, 0.06, 0.07, T), ...[[-0.6, 0.1], [-0.2, -0.13], [0.16, 0.1], [0.6, -0.08]].flatMap(([x, z]) => [cyl(x!, 0.69, z!, 0.055, 0.14, C.TIMBER_L, 7), cyl(x!, 0.82, z!, 0.05, 0.03, 0xf6f0de, 7)])];
  p.push(...thing(at(table, tx, tz, Math.PI / 2)));
  for (const s of [-1, 1]) p.push(...thing(at([box(0, 0.34, s * 0.45, 1.6, 0.06, 0.2, C.TIMBER_L), ...[-0.6, 0.6].map((x) => box(x, 0, s * 0.45, 0.08, 0.34, 0.17, T))], tx, tz, Math.PI / 2)));
  p.push(...barrel(-3.5, 3.42, 0.68), ...barrel(-2.96, 3.5, 0.56));
  p.push(...thing([box(3.72, 0, 3.5, 0.44, 0.36, 0.7, 0xc9a64e), box(3.72, 0.08, 3.5, 0.46, 0.04, 0.72, 0x8f7434), box(3.72, 0.24, 3.5, 0.46, 0.04, 0.72, 0x8f7434)]));
  // Lanterns on the gallery's posts and by the street door.
  const lamps: [number, number, number][] = [[0.92, 1.5, gf + 0.14], [WX + 0.05, 1.5, WF + 0.17]];
  for (const [x, y, z] of lamps) p.push(box(x, y + 0.3, z - 0.05, 0.05, 0.05, 0.2, C.IRON), box(x, y, z, 0.17, 0.24, 0.17, C.LAMP), box(x, y + 0.23, z, 0.21, 0.06, 0.21, C.IRON), box(x, y - 0.03, z, 0.2, 0.04, 0.2, C.IRON));
  return {
    parts: litPanes(p),
    lights: lamps.map(([x, y, z]) => [x, y + 0.1, z + 0.1]),
    fx: [[3.66, 8.5, MZ - 0.2], [-3.7, 8.35, -1.2]].map(([x, y, z]) => ({ k: 'smoke', p: [x!, y!, z!], size: 1.05, when: 'hearth' })),
  };
}
