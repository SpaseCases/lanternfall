// 9m: the morgue and the graveyard (owner, 2026-12-23: "Stone dead-house", then "Make the graves much better, with
// varied stuff and gravestones. Also redo the morgue building"). Sober: nobody is seen uncovered.
//   morgue:    3 × 3 tiles, front to +z: a mortuary chapel of rough stone with crow-stepped gables, a pointed doorway, a
//              bell in its bellcote, and the coffin-maker's lean-to with the handcart before it
//   mound*:    what covers a grave (bare earth while it's new); mark*: what stands at its head (-z). A ledger stone and a
//              chest tomb (`WHOLE`) are both. gift*: a grave light, a bunch of flowers. arms*: soldiers' graves
//   pit*:      the raiders' mound, which grows with who's in it, and their broken arms on it
//   yard*:     a tile of low stone along x, piers, the roofed way in, the yew and its bench, the tall cross, flags

import { TILE } from '../../sim/config.ts';
import { cartParts, WHEEL, wheelParts } from '../haulModels.ts';
import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, blob, box, C, cone, cyl, lanternPost, rng, roof, shade, thing } from './kit.ts';
import { ashlar, centred, courseRoof, disc } from './masonry.ts';
import { swinging } from './moving.ts';
import { rod, roundShield } from './timber.ts';

const TURF = 0x6f8a45;
const LINEN = 0xd8d0bd;
const MOSS = 0x6d7d42;
const YEW = 0x3d5633;
const OAK = 0x7a5a3a;
const OAK_D = 0x5d4229;
const PINE = 0xa98556;

/** A pointed arch round an opening `a` to each side of x, springing at y: cut stones up both sides and over. */
function pointed(x: number, y: number, z: number, a: number, t: number, d: number, c: number, n = 6): Part[] {
  const R = 2 * a + t / 2;
  const top = Math.acos(a / R);
  const out: Part[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const f = ((i + 0.5) / n) * top;
    out.push(centred({ s: 'box', x: x + s * (Math.cos(f) * R - a), z: z + (s > 0 ? 0.004 : 0), w: t, h: (R * top) / n - 0.015, d: d - (i % 2) * 0.012, c: shade(c, [1, 0.92, 1.05, 0.96][(i + (s > 0 ? 1 : 0)) % 4]!), rz: s * f }, y + Math.sin(f) * R));
  }
  return out;
}
/** How high such an opening is, `o` from its middle, above its springing. */
const under = (a: number, o: number): number => Math.sqrt(Math.max(0, 4 * a * a - (Math.abs(o) + a) ** 2));

/** A lancet in a cut surround, its sill at y. */
const lancet = (x: number, y: number, z: number, h: number): Part[] => [
  box(x, y, z + 0.02, 0.2, h + 0.12, 0.05, C.WINDOW), ...pointed(x, y + h, z + 0.03, 0.1, 0.1, 0.1, C.STONE_L, 2),
  ...[-1, 1].map((s) => box(x + s * 0.15, y, z + 0.03, 0.1, h, 0.1, C.STONE_L)), box(x, y - 0.1, z + 0.045, 0.52, 0.1, 0.14, shade(C.STONE_L, 1.05)),
];

/** A shouldered coffin (or its lid): `l` long along z, its head at -z. */
function coffin(x: number, y: number, z: number, l: number, h: number, c: number): Part {
  const o = [[-0.14, -0.5], [-0.28, -0.2], [-0.15, 0.5], [0.15, 0.5], [0.28, -0.2], [0.14, -0.5]].map(([a, b]) => [a!, b! * l] as const);
  const v: number[] = [];
  const vc: number[] = [];
  const tri = (k: number, ...p: (readonly [number, number, number])[]): void => (v.push(...p.flat()), void vc.push(shade(c, k)));
  for (let i = 1; i < 5; i++) {
    const [a, b, e] = [o[0]!, o[i]!, o[i + 1]!];
    tri(1.06, [a[0], h, a[1]], [b[0], h, b[1]], [e[0], h, e[1]]);
    tri(0.7, [a[0], 0, a[1]], [e[0], 0, e[1]], [b[0], 0, b[1]]);
  }
  o.forEach((a, i) => {
    const b = o[(i + 1) % 6]!;
    tri(0.92, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]]);
    tri(0.92, [a[0], 0, a[1]], [b[0], h, b[1]], [a[0], h, a[1]]);
  });
  return { s: 'mesh', x, y, z, w: 0.56, h, d: l, c, v, vc, vox: [box(0, 0, 0, 0.46, h, l, c)] };
}

function morgue(): Model {
  const r = rng(77);
  const WALL = 0x948d7f;
  const SLATE = 0x4c4f56;
  const X = -0.8; // the chapel's middle
  const W = 3.1;
  const D = 4.0;
  const H = 2.25;
  const RH = 2.3;
  const Z = -0.6;
  const zf = D / 2;
  const q: Part[] = []; // built round the chapel's own middle

  q.push(box(0, 0, 0, W, H, D, shade(WALL, 0.8)), box(0, -0.05, 0, W + 0.2, 0.355, D + 0.19, C.DAMP), box(0, 0.31, 0, W + 0.13, 0.07, D + 0.13, C.STONE_L));
  const A = 0.68;
  const SPRING = 1.3;
  q.push(...ashlar(21, -W / 2 + 0.2, W / 2 - 0.2, 0.4, H, zf, [[-A - 0.28, A + 0.28, 0, H]], 0.82, 0.34, WALL));
  q.push(...at(ashlar(25, -W / 2 + 0.2, W / 2 - 0.2, 0.4, H, zf, [], 0.82, 0.34, WALL), 0, 0, Math.PI));
  // Long sides: buttresses with sloped heads, a lancet between each two.
  const BAYS = [-0.62, 0.62];
  for (const s of [-1, 1]) {
    const f: Part[] = ashlar(23 + s, -D / 2 + 0.2, D / 2 - 0.2, 0.4, H, W / 2, BAYS.map((b) => [b - 0.24, b + 0.24, 0.85, 1.95]), 0.82, 0.34, WALL);
    for (const b of BAYS) f.push(...lancet(b, 0.98, W / 2, 0.62));
    if (s < 0) for (const b of [-1.3, 0, 1.3]) {
      f.push(box(b, -0.05, W / 2 + 0.19, 0.36, 1.15, 0.38, shade(WALL, 0.93)), box(b, 1.1, W / 2 + 0.13, 0.335, 0.55, 0.26, shade(WALL, 1.02)));
      f.push(centred({ s: 'box', x: b, z: W / 2 + 0.3, w: 0.42, h: 0.07, d: 0.3, c: C.STONE_L, rx: 0.6 }, 1.16), centred({ s: 'box', x: b, z: W / 2 + 0.15, w: 0.38, h: 0.07, d: 0.36, c: C.STONE_L, rx: 0.6 }, 1.72));
    }
    q.push(...at(f, 0, 0, (s * Math.PI) / 2));
  }
  // The roof of stone slates lies between two crow-stepped gables, a coping on every step.
  const RL = D - 0.62;
  q.push(...at([...courseRoof(H - 0.04, 0, RL, RH, W + 0.5, 9, SLATE, 0.012, 0.045), roof(0, H + RH - 0.14, 0, RL - 0.02, 0.26, 0.34, shade(SLATE, 0.76))], 0, 0, -Math.PI / 2));
  const N = 6;
  const SH = RH / N;
  const wide = (k: number): number => (W + 0.36) * (1 - k / N) + 0.34 * (k / N) + 0.12;
  for (const s of [-1, 1]) {
    for (let k = 0; k < N; k++) {
      const [w, up] = [wide(k), k + 1 < N ? wide(k + 1) : 0];
      const y = H + k * SH;
      q.push(box(0, y, s * (zf - 0.16), w, SH, 0.4, shade(WALL, 0.84 + (k % 2) * 0.05)));
      if (w > 0.9) q.push(...at(ashlar(40 + k + s * 9, -w / 2 + 0.04, w / 2 - 0.04, y, y + SH, 0, s > 0 && k < 1 ? [[-0.5, 0.5, 0, 9]] : s > 0 && k < 4 ? [[-0.4, 0.4, H + 0.7, H + 1.45]] : [], 0.8, SH, WALL), 0, s * (zf + 0.04), s > 0 ? 0 : Math.PI));
      if (up) for (const t of [-1, 1]) q.push(box(t * (up / 2 + (w - up) / 4 + 0.03), y + SH, s * (zf - 0.16), (w - up) / 2 + 0.05, 0.075, 0.5, shade(C.STONE_L, 0.96 + r() * 0.1)));
    }
    // Kneelers at the eaves.
    for (const t of [-1, 1]) q.push(box(t * (W / 2 + 0.12), H - 0.2, s * (zf - 0.12), 0.3, 0.2, 0.34, C.STONE_L));
  }
  // The doorway: two orders of cut stone, two leaves of oak planks on iron straps, a wreath of yew.
  const z = zf + 0.04;
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) q.push(box(s * (A + 0.13), i * 0.325, z + 0.05, i % 2 ? 0.26 : 0.33, 0.31, 0.24, shade(C.STONE_L, [1, 0.93, 1.05, 0.97][i]!)));
  q.push(...pointed(0, SPRING, z + 0.05, A, 0.26, 0.24, C.STONE_L, 7), ...pointed(0, SPRING + 0.02, z, A + 0.24, 0.1, 0.16, shade(WALL, 0.72), 7));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) q.push(box(s * (0.09 + i * 0.17), 0.04, z + 0.02, 0.162, SPRING - 0.04 + under(A, i * 0.17 + 0.02), 0.1, shade(0x6a4a2f, [1, 0.88, 1.08, 0.94][i]!)));
    for (const y of [0.34, 1.2]) q.push(box(s * 0.38, y, z + 0.08, 0.6, 0.075, 0.03, C.IRON), disc(s * 0.1, y + 0.037, z + 0.082, 0.07, 0.034, C.IRON, 6));
  }
  q.push(disc(0.12, 0.82, z + 0.09, 0.06, 0.04, shade(C.IRON, 1.3), 8));
  for (let i = 0; i < 9; i++) q.push(blob(-0.34 + Math.cos((i / 9) * 6.283) * 0.15, 1.52 + Math.sin((i / 9) * 6.283) * 0.15, z + 0.11, 0.12, 0.12, 0.1, i % 3 ? YEW : 0x9c3a30));
  // Above it a round window with a cross in it.
  const oy = H + 1.07;
  q.push(disc(0, oy, z + 0.03, 0.34, 0.12, C.STONE_L, 14), disc(0, oy, z + 0.06, 0.24, 0.1, C.WINDOW, 14), box(0, oy - 0.24, z + 0.085, 0.07, 0.48, 0.09, C.STONE_L), box(0, oy - 0.035, z + 0.08, 0.48, 0.07, 0.09, C.STONE_L));
  // The bellcote on the front gable; a cross on the back one.
  const by = H + RH;
  const bz = zf - 0.16;
  q.push(box(0, by, bz, 0.92, 0.14, 0.52, C.STONE_L));
  for (const s of [-1, 1]) q.push(box(s * 0.33, by + 0.14, bz, 0.19, 0.62, 0.36, shade(WALL, 1.04)));
  q.push(...pointed(0, by + 0.72, bz, 0.235, 0.18, 0.39, WALL, 3), roof(0, by + 0.98, bz, 0.52, 0.42, 0.98, C.STONE_L), box(0, by + 1.34, bz, 0.08, 0.5, 0.08, C.STONE_L), box(0, by + 1.62, bz, 0.3, 0.08, 0.076, C.STONE_L));
  q[q.length - 3]!.ry = Math.PI / 2;
  q[q.length - 3]!.w = 0.46;
  q.push(rod([-0.26, by + 0.78, bz], [0.26, by + 0.78, bz], 0.025, C.IRON), ...swinging([box(0, by + 0.68, bz, 0.06, 0.12, 0.06, C.IRON), cyl(0, by + 0.5, bz, 0.09, 0.2, 0xa67c36, 9, 0.6), cyl(0, by + 0.28, bz, 0.15, 0.22, 0xa67c36, 9, 0.66), cyl(0, by + 0.22, bz, 0.03, 0.08, C.IRON, 6)], by + 0.78, 0.5, 0.05, 'x'));
  q.push(box(0, by, -bz, 0.5, 0.12, 0.46, C.STONE_L), box(0, by + 0.12, -bz, 0.11, 0.66, 0.11, C.STONE_L), box(0, by + 0.46, -bz, 0.42, 0.11, 0.106, C.STONE_L));
  // Two broad steps, and moss at the foot of the shady side.
  for (let k = 0; k < 2; k++) q.push(box(0, -0.05, zf + 0.42 - k * 0.12, 2.0 - k * 0.3, 0.12 + k * 0.1, 0.72 - k * 0.24, shade(C.WARM, 1.04 - k * 0.07)));
  for (let i = 0; i < 6; i++) q.push(blob(-W / 2 - 0.16 - r() * 0.1, -0.12, -1.75 + i * 0.68, 0.3, 0.24 + r() * 0.1, 0.36, shade(MOSS, 0.9 + r() * 0.2)));
  const p = at(q, X, Z);

  // The coffin-maker's lean-to against the right wall, open to the front and side.
  const lx = X + W / 2;
  for (const pz of [-2.35, -0.95, 0.45]) p.push(box(2.55, 0, pz, 0.13, 1.68, 0.13, C.TIMBER), box(2.55, -0.05, pz, 0.24, 0.14, 0.24, C.STONE_L));
  p.push(box(2.55, 1.68, -0.95, 0.15, 0.13, 3.06, C.TIMBER));
  for (const pz of [-2.35, -0.95, 0.45]) p.push(rod([lx, 2.14, pz], [2.62, 1.82, pz], 0.05, C.TIMBER_L, 4));
  const slope = Math.atan2(0.42, 1.95);
  for (let k = 0; k < 4; k++) p.push(centred({ s: 'box', x: lx + 0.27 + k * 0.5, z: -0.95, w: 0.58, h: 0.06, d: 3.3 - k * 0.014, c: shade(0x6b5c4b, [1, 0.9, 1.06, 0.95][k]!), rz: -slope }, 2.2 - k * 0.107 - (k % 2) * 0.014));
  for (let i = 0; i < 8; i++) p.push(box(lx + 0.16 + i * 0.212, 0, -2.36, 0.2, 1.66, 0.05, shade(OAK, 0.86 + r() * 0.24)));
  // Coffins: three stacked on bearers, one on trestles with its lid beside it; planks and a saw.
  p.push(...thing([box(1.2, 0, -1.9, 0.62, 0.09, 0.1, OAK_D), box(1.2, 0, -0.9, 0.62, 0.09, 0.1, OAK_D), ...[0, 1, 2].flatMap((k) => [coffin(1.2 + k * 0.02, 0.09 + k * 0.375, -1.4, 1.75, 0.33, shade(PINE, [0.92, 1.04, 0.97][k]!)), coffin(1.2 + k * 0.02, 0.42 + k * 0.375, -1.4, 1.81, 0.05, shade(PINE, 0.84))])]));
  p.push(...thing([...[-1.75, -0.75].flatMap((tz) => [box(2.05, 0.5, tz, 0.62, 0.07, 0.09, OAK), ...[-0.24, 0.24].map((o) => box(2.05 + o, 0, tz, 0.06, 0.5, 0.07, OAK_D))]), coffin(2.05, 0.57, -1.25, 1.75, 0.33, shade(PINE, 1.06)), box(2.05, 0.9, -1.55, 0.36, 0.05, 0.44, LINEN), box(2.05, 0.9, -0.95, 0.3, 0.035, 0.08, C.IRON)]));
  p.push(...thing(at([box(0, 0, 0, 0.34, 0.07, 1.1, shade(PINE, 0.95)), box(0.02, 0.07, 0.03, 0.3, 0.07, 1.1, PINE), box(-0.02, 0.14, 0, 0.32, 0.07, 1.04, shade(PINE, 1.07))], 1.16, 0.06, 0.05)));
  // The handcart before it, a folded cloth on its bed, propped level on a stick.
  p.push(...thing(at([...cartParts(), ...[-1, 1].flatMap((s) => wheelParts(0.2).map((w, i) => ({ ...w, w: w.w - (i < 12 && i % 2 ? 0.006 : 0), x: w.x + s * WHEEL.x, y: w.y + WHEEL.y, z: w.z + WHEEL.z }))), box(0, 0.6, -1.35, 0.6, 0.1, 0.5, LINEN), box(0.02, 0.7, -1.33, 0.54, 0.05, 0.44, shade(LINEN, 0.92))], 1.95, 2.72)));
  // Spades against the post, a clipped yew, a lantern, worn flags to the doors.
  for (const [i, x] of [2.44, 2.68].entries()) p.push(...thing([rod([x, 0.24, 0.86], [x, 1.26, 0.6 - i * 0.02], 0.022, PINE), centred({ s: 'box', x, z: 0.92, w: 0.17, h: 0.3, d: 0.03, c: C.IRON, rx: -0.25 }, 0.15)]));
  p.push(...thing([cyl(-2.4, 0, 1.95, 0.07, 0.4, C.TIMBER, 6), cone(-2.4, 0.2, 1.95, 0.42, 1.2, YEW, 8), cone(-2.4, 0.85, 1.95, 0.32, 1.1, shade(YEW, 1.14), 8)]));
  p.push(...lanternPost(0.72, 2.45, 1.8));
  for (let i = 0; i < 3; i++) for (const s of [-1, 0, 1]) if (s || i < 2) p.push(box(X + s * 0.55 + (i % 2) * 0.08, -0.04, 2.13 + i * 0.27, 0.5, 0.07 + r() * 0.025, 0.24, shade(C.WARM, 0.88 + r() * 0.2)));
  return { parts: p, lights: [[0.72, 1.55, 2.45]] };
}

// ---- graves: 1 m wide, the head at -z ----

const L = 1.42;
/** A long low mound; `turfed`: how much of it has greened over. */
function mound(seed: number, h: number, turfed: number): Part[] {
  const r = rng(seed);
  const p = [blob(0, -h * 0.8, 0.1, 0.72, h * 1.8, L, shade(turfed > 0.5 ? TURF : C.SOIL, 0.88), 1)];
  for (let i = 0; i < 6; i++) p.push(blob((i % 2 ? 0.1 : -0.1) + (r() - 0.5) * 0.06, -h * 0.5, -0.4 + i * 0.2, 0.55, h * (1.36 + r() * 0.1), 0.56, r() < turfed ? shade(TURF, 0.92 + r() * 0.16) : shade(C.SOIL, 0.95 + r() * 0.25), 1));
  return p;
}
const bloom = (x: number, y: number, z: number, c: number): Part[] => [cyl(x, y - 0.17, z, 0.012, 0.2, 0x55702f, 3), blob(x, y, z, 0.085, 0.07, 0.085, c)];
function moundBloom(): Part[] {
  const r = rng(8);
  return [...mound(16, 0.15, 1), ...Array.from({ length: 11 }, (_, i) => bloom((r() - 0.5) * 0.42, 0.15 + r() * 0.05, -0.42 + i * 0.1, [0xe9e4d2, 0xd9b64a, 0x9a78b4, 0xc65a4a][i % 4]!)).flat()];
}
/** A bed of plants inside a kerb of cut stone. */
function moundKerb(): Part[] {
  const r = rng(14);
  const p: Part[] = [box(0, -0.2, 0.08, 0.6, 0.28, 1.36, shade(C.SOIL, 0.85))];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.push(box(s * 0.35, -0.2, -0.38 + i * 0.47, 0.12, 0.33 + r() * 0.02, 0.45, shade(C.STONE_L, 0.9 + r() * 0.16)));
  p.push(box(0, -0.2, 0.845, 0.82, 0.36, 0.12, C.STONE_L));
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) p.push(blob(s * 0.13 + (r() - 0.5) * 0.04, 0, -0.42 + i * 0.25, 0.24, 0.18 + r() * 0.07, 0.24, (i + s) % 3 ? shade(0x5f7a3c, 0.9 + r() * 0.2) : 0xb9a6cf));
  return p;
}

const ZM = -0.76; // where a stone stands
/** A small cross cut proud of a face at z. */
const cut = (y: number, z: number, h: number, c: number): Part[] => [box(0, y, z, 0.05, h, 0.03, c), box(0, y + h * 0.58, z + 0.002, h * 0.62, 0.05, 0.03, c)];
const lines = (y: number, z: number, n: number, c: number): Part[] => Array.from({ length: n }, (_, i) => box(0, y - i * 0.06, z, 0.24 - (i % 2) * 0.06, 0.022, 0.02, c));

const markRound = (): Part[] => [
  box(0, -0.25, ZM, 0.56, 0.31, 0.22, C.STONE), box(0, 0.06, ZM, 0.44, 0.48, 0.12, C.STONE_L), disc(0, 0.54, ZM, 0.22, 0.12, C.STONE_L, 14), disc(0, 0.54, ZM + 0.012, 0.17, 0.12, shade(C.STONE_L, 0.84), 14),
  ...cut(0.42, ZM + 0.07, 0.25, shade(C.STONE_L, 1.12)), ...lines(0.33, ZM + 0.056, 4, C.STONE_D), blob(-0.18, 0.02, ZM + 0.09, 0.2, 0.1, 0.12, MOSS),
];
const markPoint = (): Part[] => {
  const c = 0xa89f8c;
  return [
    box(0, -0.25, ZM, 0.6, 0.29, 0.26, shade(c, 0.8)), box(0, 0.04, ZM, 0.5, 0.09, 0.19, shade(c, 0.92)), box(0, 0.13, ZM, 0.4, 0.52, 0.12, c), { ...roof(0, 0.65, ZM, 0.12, 0.34, 0.4, c), ry: Math.PI / 2 },
    ...[-1, 1].flatMap((s) => [box(s * 0.215, 0.13, ZM, 0.09, 0.5, 0.16, shade(c, 1.08)), cone(s * 0.215, 0.63, ZM, 0.07, 0.18, shade(c, 1.12), 4)]),
    box(0, 0.2, ZM + 0.05, 0.28, 0.36, 0.05, shade(c, 0.78)), disc(0, 0.7, ZM + 0.05, 0.085, 0.05, shade(c, 0.74), 8), ...lines(0.48, ZM + 0.072, 4, shade(c, 1.14)), box(0, 0.95, ZM, 0.05, 0.17, 0.05, c), box(0, 1.03, ZM, 0.14, 0.05, 0.048, c),
  ];
};
const markWheel = (): Part[] => {
  const c = 0x9a978b;
  return [
    box(0, -0.25, ZM + 0.02, 0.68, 0.33, 0.44, shade(c, 0.84)), box(0, 0.08, ZM + 0.02, 0.48, 0.14, 0.32, shade(c, 0.94)), { ...cyl(0, 0.22, ZM, 0.15, 0.62, c, 4, 0.8), ry: Math.PI / 4 },
    disc(0, 1.0, ZM, 0.255, 0.09, shade(c, 0.8), 14), box(0, 0.8, ZM, 0.15, 0.5, 0.14, c), box(0, 0.93, ZM, 0.64, 0.14, 0.136, c), disc(0, 1.0, ZM + 0.05, 0.075, 0.08, shade(c, 1.2), 8),
    ...[0.32, 0.46, 0.6].map((y, i) => ({ ...box(0, y, ZM + 0.09, 0.075, 0.075, 0.05, shade(c, i % 2 ? 1.16 : 0.76)), rz: Math.PI / 4 })), blob(0.2, 0.17, ZM + 0.1, 0.2, 0.09, 0.14, MOSS),
  ];
};
const markWood = (): Part[] => [
  box(0, -0.25, ZM, 0.1, 1.2, 0.08, OAK), box(0, 0.62, ZM + 0.004, 0.54, 0.1, 0.075, shade(OAK, 1.12)), box(0, 0.6, ZM + 0.044, 0.13, 0.14, 0.02, C.ROPE),
  ...Array.from({ length: 9 }, (_, i) => blob(Math.cos((i / 9) * 6.283) * 0.135, 0.46 + Math.sin((i / 9) * 6.283) * 0.135, ZM + 0.08, 0.11, 0.11, 0.08, i % 3 ? shade(YEW, 1.1) : 0xe4dcc4)),
  ...[[-0.14, 0.1], [0.12, 0.13], [0, 0.17]].map(([x, z]) => blob(x!, -0.05, ZM + z!, 0.2, 0.15, 0.16, shade(C.ROCK, 0.9 + x!))),
];
const markRoofed = (): Part[] => [
  box(0, -0.25, ZM, 0.1, 1.24, 0.08, OAK_D), box(0, 0.55, ZM + 0.004, 0.4, 0.09, 0.075, OAK), box(0, 0.2, ZM + 0.05, 0.34, 0.24, 0.035, PINE), ...lines(0.37, ZM + 0.068, 3, OAK_D),
  ...[-1, 1].map((s) => centred({ s: 'box', x: s * 0.17, z: ZM + 0.02 + s * 0.002, w: 0.46, h: 0.04, d: 0.26, c: shade(0x5d5044, s > 0 ? 1.1 : 0.94), rz: -s * 0.72 }, 0.88)),
];
const markOld = (): Part[] => [
  { ...box(0, -0.25, ZM, 0.58, 0.74, 0.18, C.ROCK_D) }, blob(-0.08, 0.32, ZM, 0.5, 0.34, 0.19, C.ROCK_D), ...cut(0.16, ZM + 0.095, 0.28, shade(C.ROCK_D, 1.3)),
  blob(-0.2, 0.42, ZM + 0.02, 0.26, 0.16, 0.2, MOSS), blob(0.2, -0.04, ZM + 0.1, 0.3, 0.2, 0.18, shade(MOSS, 0.9)), blob(0.25, 0.14, ZM + 0.06, 0.15, 0.26, 0.13, 0x4f6a34), blob(0.21, 0.32, ZM + 0.07, 0.13, 0.18, 0.1, shade(0x4f6a34, 1.12)),
];
/** A slab over the whole grave, a long cross on it. */
const markSlab = (): Part[] => [
  box(0, -0.2, 0.02, 0.84, 0.26, 1.72, shade(C.STONE, 0.86)), box(0, 0.06, 0.02, 0.74, 0.1, 1.62, C.STONE_L), box(0, 0.16, 0.05, 0.08, 0.035, 1.3, shade(C.STONE_L, 1.14)), box(0, 0.16, -0.28, 0.46, 0.033, 0.08, shade(C.STONE_L, 1.14)),
  ...[-1, 1].map((s) => box(s * 0.34, 0.16, 0.02, 0.035, 0.022, 1.56, C.STONE_D)), blob(0.3, 0.08, 0.72, 0.24, 0.12, 0.26, MOSS), blob(-0.38, -0.04, -0.2, 0.16, 0.14, 0.4, shade(MOSS, 1.1)),
];
/** A chest tomb: panelled sides, corner shafts, a heavy lid. */
const markTomb = (): Part[] => {
  const c = 0xb0a897;
  const p: Part[] = [box(0, -0.2, 0.02, 0.88, 0.29, 1.76, shade(c, 0.78)), box(0, 0.09, 0.02, 0.62, 0.42, 1.48, shade(c, 0.86)), box(0, 0.51, 0.02, 0.8, 0.09, 1.66, c), box(0, 0.6, 0.02, 0.66, 0.05, 1.5, shade(c, 1.08))];
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) p.push(cyl(s * 0.31, 0.09, 0.02 + e * 0.74, 0.06, 0.42, shade(c, 1.1), 8));
    for (let i = 0; i < 3; i++) p.push(box(s * 0.315, 0.15, -0.42 + i * 0.44, 0.03, 0.3, 0.32, shade(c, 1.08)), box(s * 0.326, 0.2, -0.42 + i * 0.44, 0.03, 0.2, 0.06, shade(c, 0.72)));
  }
  p.push(box(0, 0.65, 0.05, 0.09, 0.04, 1.2, shade(c, 1.2)), box(0, 0.65, -0.26, 0.4, 0.038, 0.09, shade(c, 1.2)), box(0, 0.2, 0.765, 0.3, 0.22, 0.03, shade(c, 1.1)));
  return p;
};
/** A soldier's stone: a sword cut down its face, the town's shield at its foot. */
const armsSword = (): Part[] => {
  const c = 0x86878a;
  return [
    box(0, -0.25, ZM, 0.66, 0.33, 0.28, shade(c, 0.78)), box(0, 0.08, ZM, 0.5, 0.74, 0.14, c), { ...roof(0, 0.82, ZM, 0.14, 0.16, 0.5, c), ry: Math.PI / 2 }, box(0, 0.12, ZM + 0.052, 0.4, 0.66, 0.05, shade(c, 0.82)),
    box(0, 0.16, ZM + 0.085, 0.06, 0.42, 0.03, 0xc9ccd0), box(0, 0.57, ZM + 0.086, 0.26, 0.05, 0.036, C.GOLD), box(0, 0.62, ZM + 0.085, 0.04, 0.12, 0.034, C.TIMBER), disc(0, 0.76, ZM + 0.086, 0.034, 0.036, C.GOLD, 6),
    ...at(roundShield(0, 0.19, 0, 0.19, C.BANNER, C.CHARGE), 0.2, ZM + 0.24, 0.12),
  ];
};
/** A soldier's cross: his helmet on it, his shield against it. */
const armsHelm = (): Part[] => [
  box(0, -0.25, ZM, 0.11, 1.24, 0.09, OAK_D), box(0, 0.56, ZM + 0.008, 0.58, 0.1, 0.09, shade(OAK, 0.95)),
  cyl(0, 0.86, ZM, 0.15, 0.13, 0x8d9197, 10), cone(0, 0.99, ZM, 0.15, 0.17, 0xa0a4aa, 10), cyl(0, 0.85, ZM, 0.163, 0.035, C.GOLD, 10), box(0, 0.75, ZM + 0.145, 0.035, 0.15, 0.03, 0x8d9197),
  ...roundShield(0, 0.27, ZM + 0.07, 0.25, C.BANNER, C.CHARGE), rod([0.36, -0.2, ZM], [0.36, 1.3, ZM], 0.02, PINE), cone(0.36, 1.28, ZM, 0.045, 0.2, 0xb6babf, 4),
];

// What people leave: a grave light, a bunch of flowers, beside the stone.
const giftLight = (): Part[] => [box(-0.32, -0.1, -0.5, 0.17, 0.13, 0.17, C.STONE), box(-0.32, 0.03, -0.5, 0.1, 0.14, 0.1, C.LAMP), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(-0.32 + a * 0.055, 0.03, -0.5 + b * 0.055, 0.022, 0.15, 0.022, C.IRON))), { ...cone(-0.32, 0.18, -0.5, 0.11, 0.1, C.IRON, 4), ry: Math.PI / 4 }];
const giftFlowers = (): Part[] => [cyl(0.32, -0.08, -0.5, 0.06, 0.2, 0xa4552f, 7, 1.3), ...[[0, 0], [0.045, 0.02], [-0.045, 0.02], [0.01, -0.05], [-0.01, 0.05]].flatMap(([x, z], i) => bloom(0.32 + x!, 0.2 + (i % 3) * 0.03, -0.5 + z!, [0xe9e4d2, 0xc65a4a, 0xd9b64a][i % 3]!))];

// ---- the pit and the yard ----

/** The pit's mound at its fullest, over two tiles along x; townView scales its height. */
function pitMound(): Part[] {
  const r = rng(31);
  const p: Part[] = [];
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) p.push(blob(-1.35 + i * 0.54, -0.4, s * 0.27, 0.98, 0.98 - Math.abs(i - 2.5) * 0.06 + r() * 0.12, 0.92, shade(r() < 0.25 ? TURF : C.SOIL, 0.88 + r() * 0.22), 1));
  return p;
}
/** What the raiders brought, broken, stuck round their mound, and a rim of field stones. */
function pitArms(): Part[] {
  const r = rng(52);
  const p: Part[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.1;
    p.push(blob(Math.cos(a) * 1.7, -0.1, Math.sin(a) * 0.72, 0.3 + r() * 0.12, 0.24 + r() * 0.12, 0.26, shade(C.ROCK, 0.84 + r() * 0.26)));
  }
  for (const [x, z, h, lean] of [[-1.25, 0.12, 1.15, 0.12], [-0.5, -0.2, 0.86, -0.1], [0.9, 0.05, 1.3, 0.07], [1.3, -0.1, 0.8, -0.16]] as const) p.push(rod([x, 0, z], [x + lean, h, z], 0.028, OAK_D), ...(h > 1 ? [cone(x + lean, h - 0.02, z, 0.05, 0.2, C.IRON, 4)] : []));
  p.push(...at(roundShield(0, 0.2, 0, 0.27, 0x4b4440, 0x6d5f50), -0.85, 0.62, -0.15), ...at(roundShield(0, 0.17, 0, 0.24, 0x5c4a38, 0x3d3a38), 0.42, 0.66, 0.2));
  return p;
}

/** A tile of low stone along x: rough courses under a coping of slabs, moss on it. */
function yardStone(): Part[] {
  const r = rng(12);
  const p: Part[] = [];
  let y = -0.3;
  for (const [n, h, d] of [[4, 0.5, 0.32], [6, 0.17, 0.29], [5, 0.15, 0.27]] as const) {
    const cuts = Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n ? i / n : (i + (r() - 0.5) * 0.4) / n) * TILE - TILE / 2);
    for (let i = 0; i < n; i++) p.push(box((cuts[i]! + cuts[i + 1]!) / 2, y, (r() - 0.5) * 0.02, cuts[i + 1]! - cuts[i]! - 0.02, h - 0.012, d + r() * 0.03, shade(C.STONE, 0.86 + r() * 0.3)));
    y += h;
  }
  for (let i = 0; i < 4; i++) p.push(box(-0.75 + i * 0.5, y, 0, 0.485, 0.075 + r() * 0.015, 0.39, shade(C.STONE_L, 0.92 + r() * 0.14)));
  p.push(blob(-0.55, y + 0.04, 0.08, 0.42, 0.08, 0.26, MOSS), blob(0.62, y - 0.16, 0.13, 0.3, 0.2, 0.1, shade(MOSS, 0.92)), blob(0.2, -0.06, 0.18, 0.5, 0.16, 0.16, shade(TURF, 0.9)));
  return p;
}
const yardPier = (): Part[] => [
  box(0, -0.3, 0, 0.5, 0.44, 0.5, shade(C.STONE, 0.88)), box(0, 0.15, 0, 0.45, 0.24, 0.45, C.STONE), box(0, 0.4, 0, 0.44, 0.24, 0.44, shade(C.STONE, 1.1)), box(0, 0.65, 0, 0.56, 0.08, 0.56, C.STONE_L), { ...cone(0, 0.73, 0, 0.34, 0.2, shade(C.STONE_L, 0.94), 4), ry: Math.PI / 4 }, blob(0, 0.86, 0, 0.19, 0.19, 0.19, C.STONE_L, 1),
];
/** The way in: a little shingled roof on four oak posts, a lantern under it. */
function yardPorch(): Part[] {
  const p: Part[] = [];
  for (const s of [-1, 1]) {
    p.push(box(s * 0.9, -0.3, 0, 0.34, 0.74, 1.2, shade(C.STONE, 0.96)), box(s * 0.9, 0.44, 0, 0.42, 0.08, 1.28, C.STONE_L), box(s * 0.9, 1.92, 0, 0.13, 0.13, 1.5, C.TIMBER));
    for (const e of [-1, 1]) p.push(box(s * 0.9, 0.52, e * 0.44, 0.14, 1.4, 0.14, C.TIMBER), rod([s * 0.88, 1.5, e * 0.44], [s * 0.46, 1.96, e * 0.44], 0.045, C.TIMBER_L, 4));
  }
  for (const e of [-1, 1]) p.push(box(0, 1.93, e * 0.44, 1.7, 0.14, 0.12, C.TIMBER), box(0, 2.07, e * 0.44, 0.1, 0.3, 0.1, C.TIMBER_L));
  p.push(...courseRoof(2.02, 0, 2.5, 0.86, 1.72, 5, 0x665a4d, 0.012, 0.04), roof(0, 2.81, 0, 2.52, 0.18, 0.3, 0x4a4138));
  p.push(box(0, 2.94, 0, 0.07, 0.44, 0.07, C.IRON), box(0, 3.18, 0, 0.27, 0.07, 0.068, C.IRON));
  p.push(rod([0, 2.0, -0.44], [0, 2.0, 0.44], 0.03, C.TIMBER_L, 4), box(0, 1.84, 0, 0.03, 0.16, 0.03, C.IRON), cone(0, 1.76, 0, 0.12, 0.1, C.IRON, 6), cyl(0, 1.58, 0, 0.075, 0.18, C.LAMP, 6), cyl(0, 1.54, 0, 0.1, 0.04, C.IRON, 6));
  return p;
}
/** An old yew in the corner, a bench under it. */
function yardYew(): Part[] {
  const p: Part[] = [cyl(0.15, -0.2, -0.2, 0.24, 1.0, 0x5a4334, 7, 0.7), rod([0.15, 0.6, -0.2], [-0.35, 1.35, 0.05], 0.1, 0x5a4334, 6), rod([0.15, 0.6, -0.2], [0.55, 1.4, -0.35], 0.1, 0x5a4334, 6)];
  for (const [x, y, z, w, h, k] of [[0.1, 0.95, -0.2, 1.85, 1.15, 0.86], [-0.42, 1.2, 0.12, 1.2, 0.95, 0.98], [0.58, 1.3, -0.4, 1.15, 1.0, 1.02], [0.1, 1.75, -0.2, 1.35, 1.05, 1.1], [-0.1, 2.4, -0.1, 0.8, 0.8, 1.2]] as const) p.push(blob(x, y, z, w, h, w * 0.94, shade(YEW, k), 1));
  for (const [x, y, z] of [[-0.75, 1.75, 0.45], [0.2, 1.5, 0.62], [0.72, 1.8, 0.12]] as const) p.push(blob(x, y, z, 0.09, 0.09, 0.09, 0xa8352c));
  for (const s of [-1, 1]) p.push(box(-0.05 + s * 0.45, -0.1, 0.74, 0.14, 0.42, 0.3, C.STONE));
  p.push(box(-0.05, 0.32, 0.74, 1.2, 0.07, 0.36, shade(OAK, 1.1)));
  return p;
}
/** The tall cross on three steps at the head of the pit. */
const yardCross = (): Part[] => [
  box(0, -0.25, 0, 1.0, 0.39, 0.78, shade(C.STONE, 0.9)), box(0, 0.14, 0, 0.74, 0.15, 0.58, C.STONE), box(0, 0.29, 0, 0.5, 0.2, 0.4, C.STONE_L), { ...cyl(0, 0.49, 0, 0.15, 1.2, C.STONE_L, 8, 0.72) },
  box(0, 1.69, 0, 0.28, 0.1, 0.26, shade(C.STONE_L, 1.08)), box(0, 1.79, 0, 0.17, 0.74, 0.15, C.STONE_L), box(0, 2.13, 0, 0.66, 0.16, 0.146, C.STONE_L), disc(0, 2.21, 0, 0.15, 0.2, shade(C.STONE_L, 0.86), 10),
];
/** Worn flags over the free tile inside the way in. */
function yardFlags(): Part[] {
  const r = rng(63);
  return Array.from({ length: 14 }, (_, i) => box(((i % 3) - 1) * 0.46 + (r() - 0.5) * 0.07, -0.06, -0.86 + Math.floor(i / 3) * 0.42, 0.4 + r() * 0.03, 0.085 + r() * 0.02, 0.37, shade(C.WARM, 0.86 + r() * 0.24), (r() - 0.5) * 0.06));
}

const made = {
  morgue: morgue(),
  ...Object.fromEntries(Object.entries({
    moundFresh: mound(5, 0.22, 0), moundHalf: mound(11, 0.18, 0.5), moundTurf: mound(9, 0.14, 1), moundBloom: moundBloom(), moundKerb: moundKerb(),
    markRound: markRound(), markPoint: markPoint(), markWheel: markWheel(), markWood: markWood(), markRoofed: markRoofed(), markOld: markOld(), markSlab: markSlab(), markTomb: markTomb(), armsSword: armsSword(), armsHelm: armsHelm(),
    giftLight: giftLight(), giftFlowers: giftFlowers(), pitMound: pitMound(), pitArms: pitArms(),
    yardStone: yardStone(), yardPier: yardPier(), yardPorch: yardPorch(), yardYew: yardYew(), yardCross: yardCross(), yardFlags: yardFlags(),
  }).map(([k, parts]) => [k, { parts }])) as Record<YardModel, Model>,
};
export type YardModel =
  | 'moundFresh' | 'moundHalf' | 'moundTurf' | 'moundBloom' | 'moundKerb' | 'markRound' | 'markPoint' | 'markWheel' | 'markWood' | 'markRoofed' | 'markOld' | 'markSlab' | 'markTomb' | 'armsSword' | 'armsHelm'
  | 'giftLight' | 'giftFlowers' | 'pitMound' | 'pitArms' | 'yardStone' | 'yardPier' | 'yardPorch' | 'yardYew' | 'yardCross' | 'yardFlags';
export const morgueModels: Record<'morgue' | YardModel, Model> = made;
export const YARD_MODELS = Object.keys(made).filter((k) => k !== 'morgue') as YardModel[];

/** The stones villagers get, some oftener than others, and what lies over a grave once the grass is back. */
const MARKS: readonly YardModel[] = ['markRound', 'markWood', 'markPoint', 'markRound', 'markRoofed', 'markWheel', 'markOld', 'markSlab', 'markWood', 'markPoint', 'markTomb', 'markOld'];
const COVERS: readonly YardModel[] = ['moundTurf', 'moundTurf', 'moundBloom', 'moundKerb', 'moundHalf'];
/** Those that cover the whole grave: nothing lies before them. */
const WHOLE: readonly YardModel[] = ['markSlab', 'markTomb'];
/** What is drawn on a grave: `age` graves have been dug since; `edge`: by the wall, where no tomb fits; `h` gives a number from 0 to 1 for each question. */
export function graveModels(age: number, arms: boolean, edge: boolean, h: (q: number) => number): YardModel[] {
  const any = MARKS[Math.floor(h(1) * MARKS.length)]!;
  const mark = arms ? (h(1) < 0.55 ? 'armsSword' : 'armsHelm') : edge && WHOLE.includes(any) ? 'markWheel' : any;
  const out: YardModel[] = [mark];
  if (!WHOLE.includes(mark)) out.push(age < 4 ? 'moundFresh' : age < 8 ? 'moundHalf' : COVERS[Math.floor(h(2) * COVERS.length)]!);
  const gift = h(3);
  if (gift < 0.2 && !WHOLE.includes(mark)) out.push('giftLight');
  else if (gift < 0.45 && !WHOLE.includes(mark) && !arms) out.push('giftFlowers');
  return out;
}
