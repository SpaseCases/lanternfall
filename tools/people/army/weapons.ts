// Army look study: everything the raiders, soldiers and the general carry, built new. Each piece
// is made in its own space and keeps today's lengths (tools/bake/gear.ts), so reach and the
// animations stay as they are:
//   held things: Y up the handle toward the thumb, X toward the knuckles (an axe's edge, a bow's
//   belly side is -X), the grip's middle at the origin;
//   shields: X along the forearm to the hand, Y toward the thumb (the top), Z out of the arm.
// `HOLD` gives each handle's thickness where the hand closes: the fist is built to it.

import { add, clamp, cross, dot, lerp, mix3, mul, norm, plain, put, shade, slot, sub, type Col, type Frame, type V3 } from '../mesh.ts';
import { gripFrame, handFrame } from './hand.ts';
import { joint, RIDE, type RigMesh } from './skin.ts';

export type Held = 'axe' | 'axe-broad' | 'axe-hook' | 'greataxe' | 'seax' | 'cleaver' | 'sword' | 'sword-fine' | 'spear' | 'bow' | 'bow-fine' | 'torch' | 'general-sword' | 'general-axe' | 'general-bow' | 'general-mace' | 'general-crossbow' | 'lance' | 'arrow' | 'sling' | 'slingstone' | 'banner' | 'firebrand' | 'glaive' | 'warhammer' | 'sabre';
/** Handle radius under the hand (m). */
export const HOLD: Record<Held, number> = { axe: 0.0165, 'axe-broad': 0.0165, 'axe-hook': 0.0165, greataxe: 0.0185, seax: 0.0155, cleaver: 0.016, sword: 0.0155, 'sword-fine': 0.0155, spear: 0.0165, bow: 0.019, 'bow-fine': 0.019, torch: 0.0175, 'general-sword': 0.0165, 'general-axe': 0.0175, 'general-bow': 0.0195, 'general-mace': 0.017, 'general-crossbow': 0.0175, lance: 0.0185, arrow: 0.004, sling: 0.0135, slingstone: 0.0135, banner: 0.0195, firebrand: 0.0175, glaive: 0.0175, warhammer: 0.0195, sabre: 0.0155 };
/** Two-handed things whose far hand holds another thickness, and how far it lies aslant the handle (degrees). */
export const FAR: Partial<Record<Held, { r: number; aslant: number }>> = { 'general-crossbow': { r: 0.012, aslant: 48 } };

const STEEL = plain('#a4abb6'), BRIGHT = plain('#d3d8e0'), DARKSTEEL = plain('#7b828e');
const IRON = plain('#5d5f66'), IRON_D = plain('#404248'), IRON_E = plain('#9ea3ab');
const ASH = plain('#9a7850'), OAK = plain('#6d4c30'), DARKWOOD = plain('#4a3322'), YEW = plain('#8c5a34'), SAP = plain('#c29a62');
const LEATHER = plain('#5b3a26'), LEATHER_D = plain('#38251a'), REDLEATHER = plain('#6e231e');
const GOLD = plain('#c99a3c'), GOLD_D = plain('#8e6a28'), BRASS = plain('#a9853f');
const HORN = plain('#cdbb95'), STRING = plain('#d9cfb2'), FEATHER = plain('#d9d2c2'), FEATHER_R = plain('#93382c');

type P2 = [number, number];
/** A piece's own space on the figure: `at` maps weapon space to the bind pose. */
const inFrame = (m: RigMesh, f: Frame, go: () => void): void => {
  const w = m.warp;
  m.warp = (p) => put(f, p);
  go();
  m.warp = w;
};

/** A round or oval stick along Y through (x, z) points. */
export function stick(m: RigMesh, pts: [number, number, number][], r: (number | P2)[], sides: number, col: (i: number) => Col, o: { cap0?: Col; cap1?: Col; bump?: (i: number, a: number) => number } = {}): void {
  // `face` X: the first radius is along Z, the second along X.
  m.tube(pts, r, sides, (i) => col(i), { face: [1, 0, 0], ...o });
}
/** Leather wound round a handle: soft ridges. */
export function wrap(m: RigMesh, y0: number, y1: number, r: number, col: Col, turns: number, sides = 8, x = 0): void {
  m.part('wrap', 55);
  const pts: V3[] = [], rr: number[] = [];
  const n = turns * 2;
  for (let i = 0; i <= n; i++) (pts.push([x, lerp(y0, y1, i / n), 0]), rr.push(i % 2 ? r : r * 0.93));
  m.tube(pts, rr, sides, (i) => (i % 2 ? col : shade(col, 0.7)), { face: [1, 0, 0], cap0: shade(col, 0.6), cap1: shade(col, 0.6) });
}
/** A band round a stick. */
export function band(m: RigMesh, y: number, h: number, r: number, col: Col, sides = 8, x = 0): void {
  m.part('band', 35);
  m.tube([[x, y - h / 2, 0], [x, y + h / 2, 0]], [r, r], sides, () => col, { face: [1, 0, 0], cap0: col, cap1: col });
}
/**
 * A two-edged or single-edged blade up Y: rows of [y, back x, edge x, half thickness], the ridge
 * `at` between back and edge. `edge`: the bright strip's width.
 */
function blade(m: RigMesh, rows: [number, number, number, number][], ridge: number, mid: Col, bright: Col, tip: V3): void {
  m.part('blade', 25);
  const S = rows.map(([y, a, b, t]) => {
    const r = lerp(a, b, ridge);
    return [[a, y, 0], [r, y, t], [b, y, 0], [r, y, -t]] as V3[];
  });
  const col = (_: number, j: number): Col => (j % 2 ? mid : bright);
  m.loft(S, col);
  const top = S[S.length - 1]!;
  for (let j = 0; j < 4; j++) {
    const a = top[j]!, b = top[(j + 1) % 4]!;
    const n = cross(sub(b, a), sub(tip, a));
    const out = add(a, b);
    const flip = n[0] * (out[0] - a[0] * 2 + (a[0] - (top[0]![0] + top[2]![0]) / 2) * 2) + n[2] * (a[2] + b[2]) < 0;
    if (flip) m.tri(b, a, tip, col(0, (j + 1) % 4), col(0, j), bright);
    else m.tri(a, b, tip, col(0, j), col(0, (j + 1) % 4), bright);
  }
}
/**
 * An axe head. `out`: [t 0 (eye) … 1 (edge), top y, bottom y] along X from `x0` to `x1`; the edge
 * bows forward by `bow`.
 */
function axeHead(m: RigMesh, x0: number, x1: number, out: [number, number, number][], bow: number, thick: number, body: Col, edge: Col): void {
  m.part('axehead', 28);
  const K = 5;
  const side = (s: number): V3[][] => out.map(([t, a, b]) => Array.from({ length: K }, (_, j) => {
    const v = j / (K - 1);
    const x = lerp(x0, x1, t) + bow * t ** 3 * (1 - (2 * v - 1) ** 2);
    return [x, lerp(a, b, v), s * thick * Math.max(0, 1 - t) ** 0.8] as V3;
  }));
  const A = side(1), B = side(-1);
  const n = out.length;
  const c = (i: number): Col => (i === n - 1 ? edge : i === n - 2 ? { slot: 0, c: mix3(body.c, edge.c, 0.55) } : shade(body, [0.85, 1, 1.05][Math.min(i, 2)]!));
  m.loft(A, (i) => c(i), { closed: false, out: [0, 0, 1] });
  m.loft(B, (i) => c(i), { closed: false, out: [0, 0, -1] });
  for (const j of [0, K - 1]) m.loft([A.map((r) => r[j]!), B.map((r) => r[j]!)], (_, i) => shade(c(i), 0.85), { closed: false, out: [0, j ? -1 : 1, 0] });
}
/** The iron eye a haft runs through, with a poll behind. */
function eye(m: RigMesh, y: number, h: number, r: number, poll: number, col: Col): void {
  m.part('eye', 30);
  const ring = (yy: number, k: number): V3[] => ([[r * 1.35, 0.6], [r * 0.6, 1.25], [-r * 0.7, 1.2], [-r - poll, 0.7], [-r - poll, -0.7], [-r * 0.7, -1.2], [r * 0.6, -1.25], [r * 1.35, -0.6]] as P2[]).map(([x, z]) => [x, yy, z * r * k]);
  m.loft([ring(y - h / 2, 1), ring(y + h / 2, 1)], () => col, { cap0: shade(col, 0.8), cap1: shade(col, 1.1) });
}
const RING: P2[] = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2 + Math.PI / 8), Math.sin((i / 8) * Math.PI * 2 + Math.PI / 8)]);

function axe(m: RigMesh, kind: 'axe' | 'axe-broad' | 'axe-hook' | 'general-axe', long = false): void {
  const g = kind === 'general-axe';
  const wood = g ? DARKWOOD : kind === 'axe-hook' ? OAK : ASH;
  const r = HOLD[kind];
  // The haft: oval, a slight sweep, a swelled foot that stops it slipping. Straight through the hand.
  m.part('haft', 50);
  if (long) {
    // In the general's own view both hands hold it: the haft runs on, with a second grip and a gold butt.
    stick(m, [[0, -0.345, 0], [0, -0.31, 0], [0, -0.235, 0], [0, -0.105, 0], [0, 0.06, 0], [0.004, 0.25, 0], [0, 0.51, 0]], [[0.0165, 0.0215], [r * 0.95, r * 1.02], r * 0.86, r * 0.86, r * 0.86, [0.0135, 0.0165], [0.0125, 0.016]], 9, (i) => shade(wood, [0.72, 0.85, 0.9, 0.92, 0.95, 1, 1.05][i]!), { cap0: shade(wood, 0.6), cap1: shade(wood, 1.15) });
    wrap(m, -0.224, -0.122, r, REDLEATHER, 6);
    for (const y of [-0.108, -0.238]) band(m, y, 0.014, r * 1.12, GOLD);
    band(m, -0.336, 0.03, 0.0225, GOLD_D);
  } else stick(m, [[-0.006, -0.13, 0], [-0.002, -0.095, 0], [0, -0.055, 0], [0, 0.06, 0], [0.004, 0.25, 0], [0, 0.51, 0]], [[0.0145, 0.022], [r * 0.95, r * 1.02], r * 0.86, r * 0.86, [0.0135, 0.0165], [0.0125, 0.016]], 7, (i) => shade(wood, [0.72, 0.85, 0.9, 0.95, 1, 1.05][i]!), { cap0: shade(wood, 0.6), cap1: shade(wood, 1.15) });
  wrap(m, -0.05, 0.052, r, g ? REDLEATHER : LEATHER, 6);
  if (g) { band(m, 0.066, 0.014, r * 1.12, GOLD); band(m, -0.064, 0.014, r * 1.12, GOLD); if (!long) band(m, -0.118, 0.03, 0.0225, GOLD_D); }
  const iron = g ? STEEL : IRON, edge = g ? BRIGHT : IRON_E;
  if (kind === 'axe') {
    eye(m, 0.462, 0.06, 0.0155, 0.012, iron);
    axeHead(m, 0.016, 0.124, [[0, 0.487, 0.437], [0.3, 0.487, 0.432], [0.68, 0.505, 0.394], [0.88, 0.52, 0.366], [1, 0.525, 0.354]], 0.012, 0.012, iron, edge);
  } else if (kind === 'axe-broad') {
    eye(m, 0.462, 0.066, 0.0155, 0.008, iron);
    axeHead(m, 0.016, 0.124, [[0, 0.49, 0.435], [0.3, 0.486, 0.44], [0.68, 0.52, 0.415], [0.88, 0.547, 0.39], [1, 0.558, 0.378]], 0.016, 0.012, iron, edge);
  } else if (kind === 'axe-hook') {
    eye(m, 0.462, 0.056, 0.0155, 0.03, iron);
    axeHead(m, 0.016, 0.128, [[0, 0.484, 0.44], [0.3, 0.482, 0.45], [0.68, 0.494, 0.43], [0.86, 0.506, 0.38], [1, 0.508, 0.352]], 0.01, 0.012, iron, edge);
  } else {
    eye(m, 0.462, 0.07, 0.016, 0.006, iron);
    axeHead(m, 0.016, 0.126, [[0, 0.492, 0.432], [0.28, 0.487, 0.437], [0.66, 0.516, 0.404], [0.88, 0.548, 0.372], [1, 0.56, 0.358]], 0.016, 0.013, iron, edge);
    // A hammer face behind, a gold collar.
    m.part('hammer', 25);
    const q = (x: number, s: number): V3[] => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [x, 0.462 + a! * s, b! * s * 0.8]);
    m.loft([q(-0.02, 0.014), q(-0.046, 0.013), q(-0.05, 0.02), q(-0.066, 0.02)], () => iron, { cap1: edge });
    band(m, 0.418, 0.014, 0.0185, GOLD);
  }
}
function greataxe(m: RigMesh): void {
  const r = HOLD.greataxe;
  m.part('haft', 50);
  stick(m, [[0, -0.2, 0], [0, -0.16, 0], [0, -0.1, 0], [0, 0.1, 0], [0.004, 0.36, 0], [0, 0.66, 0]], [[0.021, 0.024], r * 0.97, r * 0.86, r * 0.86, [0.0165, 0.019], [0.015, 0.0185]], 7, (i) => shade(DARKWOOD, [0.8, 0.9, 0.95, 1, 1.08, 1.15][i]!), { cap0: IRON_D, cap1: shade(DARKWOOD, 1.3) });
  wrap(m, -0.075, 0.075, r, LEATHER_D, 8);
  band(m, -0.186, 0.026, 0.0262, IRON);
  // A rag tied under the head.
  m.part('rag', 60, true);
  const rust = plain('#7a2f22');
  m.tube([[0.002, 0.5, 0], [0.002, 0.535, 0]], [0.024, 0.0235], 7, () => rust, { face: [1, 0, 0], cap0: rust, cap1: rust });
  for (const [z, d] of [[0.014, 0.1], [0.022, 0.075]] as const) m.loft([[[-0.012, 0.52, z], [-0.026, 0.515, z + 0.004]], [[-0.03, 0.52 - d * 0.6, z + 0.006], [-0.048, 0.52 - d * 0.55, z + 0.002]], [[-0.034, 0.52 - d, z], [-0.044, 0.52 - d * 1.06, z + 0.004]]], () => rust, { closed: false, out: [0, 0, 1], inner: shade(rust, 0.7) });
  eye(m, 0.605, 0.084, 0.0185, 0.02, IRON);
  axeHead(m, 0.02, 0.18, [[0, 0.642, 0.572], [0.26, 0.632, 0.578], [0.6, 0.66, 0.53], [0.84, 0.7, 0.462], [1, 0.714, 0.436]], 0.02, 0.0145, IRON, IRON_E);
}
function seax(m: RigMesh, kind: 'seax' | 'cleaver'): void {
  const r = HOLD[kind];
  wrap(m, -0.058, 0.055, r, kind === 'seax' ? LEATHER : LEATHER_D, 6);
  m.part('pommel', 35);
  m.loft([[0, -0.057], [0.7, -0.064], [1, -0.075], [0.75, -0.086]].map(([k, y]) => RING.map(([a, b]) => [a * 0.0235 * k! || 0, y!, b * 0.0175 * k!] as V3)), () => IRON, { cap1: IRON_D });
  m.part('guard', 30);
  const g = (y: number, k: number): V3[] => RING.map(([a, b]) => [a * 0.04 * k + 0.004, y, b * 0.0155 * k]);
  m.loft([g(0.056, 0.94), g(0.065, 1.04), g(0.073, 0.9)], () => IRON, { cap0: IRON_D, cap1: IRON });
  if (kind === 'seax') blade(m, [[0.07, -0.014, 0.025, 0.0052], [0.2, -0.015, 0.027, 0.005], [0.36, -0.015, 0.029, 0.0045], [0.44, 0.006, 0.0265, 0.0032]], 0.3, STEEL, IRON_E, [0.024, 0.485, 0]);
  else blade(m, [[0.07, -0.013, 0.02, 0.0055], [0.2, -0.015, 0.025, 0.005], [0.33, -0.014, 0.036, 0.0045], [0.41, -0.006, 0.034, 0.0036]], 0.3, DARKSTEEL, IRON_E, [0.012, 0.484, 0]);
}
function sword(m: RigMesh, kind: 'sword' | 'sword-fine' | 'general-sword'): void {
  const g = kind === 'general-sword', fine = kind !== 'sword';
  const r = HOLD[kind];
  const metal = g ? GOLD : fine ? BRASS : DARKSTEEL, dark = g ? GOLD_D : fine ? GOLD_D : IRON;
  wrap(m, -0.064, 0.062, r, g ? REDLEATHER : fine ? plain('#2f3d66') : LEATHER_D, 7);
  // Wheel pommel, its flat sides to the sides of the blade.
  m.part('pommel', 30);
  const W = (z: number, k: number): V3[] => Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; return [Math.sin(a) * 0.0225 * k, -0.085 + Math.cos(a) * 0.0225 * k, z]; });
  m.loft([W(-0.0165, 0.55), W(-0.0085, 1), W(0.0085, 1), W(0.0165, 0.55)], (i) => (i % 3 ? metal : dark), { cap0: g ? REDLEATHER : dark, cap1: g ? REDLEATHER : dark });
  // A crossguard that dips toward the blade at its ends.
  m.part('guard', 32);
  const xs = [-0.1, -0.088, -0.03, 0, 0.03, 0.088, 0.1];
  m.loft(xs.map((x) => { const k = Math.abs(x) / 0.1, h = lerp(0.0125, fine ? 0.0125 : 0.0095, k), t = lerp(0.0155, 0.0085, k), y = 0.0755 + (fine ? 0.016 : 0.006) * k * k; return [[x, y - h, -t], [x, y - h, t], [x, y + h, t], [x, y + h, -t]] as V3[]; }), (i) => (i === 0 || i === 6 ? dark : metal), { cap0: metal, cap1: metal });
  // The blade: a dark fuller down two thirds of it, a ridge after, bright edges.
  m.part('blade', 22);
  const tipY = 0.895;
  const row = (y: number, w: number, t: number, f: number): V3[] => [[-w, y, 0], [-w * 0.42, y, t], [0, y, t * f], [w * 0.42, y, t], [w, y, 0], [w * 0.42, y, -t], [0, y, -t * f], [-w * 0.42, y, -t]];
  const B = [row(0.085, 0.0265, 0.0056, 0.45), row(0.36, 0.0245, 0.0052, 0.45), row(0.62, 0.0215, 0.0046, 0.6), row(0.68, 0.0205, 0.0036, 1.3), row(0.82, 0.0155, 0.0028, 1.35)];
  const full = shade(STEEL, 0.62);
  m.loft(B, (i, j) => (j % 4 === 0 ? BRIGHT : j % 4 === 2 ? (i < 3 ? full : BRIGHT) : STEEL));
  const T = B[4]!;
  for (let j = 0; j < 8; j++) { const a = T[j]!, b = T[(j + 1) % 8]!; const front = a[2] + b[2] > 0; const C = (q: number): Col => (q % 4 === 0 ? BRIGHT : STEEL); if (front) m.tri(a, b, [0, tipY, 0], C(j), C(j + 1), BRIGHT); else m.tri(a, b, [0, tipY, 0], C(j), C(j + 1), BRIGHT); }
}
function spear(m: RigMesh): void {
  const r = HOLD.spear;
  wrap(m, -0.07, 0.07, r, LEATHER, 7, 7);
  // Held near its balance, so the butt just clears the ground when it stands upright beside him.
  const w = m.warp;
  m.warp = (p) => w([p[0], p[1] - 0.26, p[2]]);
  m.part('haft', 50);
  stick(m, [[0, -0.79, 0], [0, -0.2, 0], [0, 0.2, 0], [0, 1.19, 0]], [0.0145, r * 0.86, r * 0.86, 0.0135], 6, (i) => shade(ASH, [0.8, 0.95, 1, 1.08][i]!));
  m.part('butt', 35);
  stick(m, [[0, -0.84, 0], [0, -0.82, 0], [0, -0.76, 0]], [0.007, 0.0165, 0.0185], 6, () => IRON, { cap0: IRON_D, cap1: IRON });
  // Socket with two small lugs, a leaf blade with a mid rib.
  m.part('socket', 35);
  stick(m, [[0, 1.13, 0], [0, 1.18, 0], [0, 1.25, 0]], [0.0195, 0.0185, 0.0125], 6, (i) => [IRON, DARKSTEEL, STEEL][i]!, { cap0: IRON_D });
  m.part('lug', 30);
  for (const s of [-1, 1]) m.loft([[[s * 0.012, 1.17, -0.007], [s * 0.012, 1.17, 0.007], [s * 0.012, 1.195, 0.007], [s * 0.012, 1.195, -0.007]], [[s * 0.047, 1.19, -0.004], [s * 0.047, 1.19, 0.004], [s * 0.045, 1.203, 0.004], [s * 0.045, 1.203, -0.004]]], () => DARKSTEEL, { cap1: DARKSTEEL });
  blade(m, [[1.225, -0.01, 0.01, 0.01], [1.275, -0.031, 0.031, 0.0105], [1.33, -0.0375, 0.0375, 0.0095], [1.42, -0.0255, 0.0255, 0.0075]], 0.5, STEEL, BRIGHT, [0, 1.52, 0]);
  // A crest-coloured ribbon under the head.
  m.part('ribbon', 60, true);
  const c = slot(5), d = slot(5, 0.7);
  m.tube([[0, 1.08, 0], [0, 1.115, 0]], [0.0185, 0.0185], 6, () => slot(6), { face: [1, 0, 0], cap0: d, cap1: d });
  for (const s of [-1, 1]) m.loft([[[-0.012, 1.1, s * 0.013], [-0.02, 1.08, s * 0.013]], [[-0.06, 1.05, s * 0.02], [-0.05, 1.02, s * 0.018]], [[-0.1, 0.975 + s * 0.012, s * 0.014], [-0.076, 0.955 + s * 0.012, s * 0.016]]], () => c, { closed: false, out: [0, 0, s], inner: d });
  m.warp = w;
}
/** How far back the string sits (the limb tips' setback) at rest. */
export const STRING_X = -0.13;
/** Where the string leaves the upper limb of an undrawn bow (bow space: x back, y up). */
export const LIMB_NOCK: V3 = [-0.137, 0.685, 0];
/** `nock`: where the string is held (bow space), when drawn. The limbs bend to it. */
function bow(m: RigMesh, kind: 'bow' | 'bow-fine' | 'general-bow', nock?: V3, rigged = false): void {
  const g = kind === 'general-bow';
  const r = HOLD[kind];
  wrap(m, -0.062, 0.062, r, g ? REDLEATHER : LEATHER_D, 6);
  if (g) for (const y of [-0.068, 0.068]) band(m, y, 0.012, r * 1.08, GOLD);
  const draw = nock ? clamp((STRING_X - nock[0]) / 0.5) : 0;
  const tips: V3[] = [];
  for (const s of [1, -1]) {
    m.part('limb', 45);
    const Y = [0.055, 0.2, 0.36, 0.52, 0.64, 0.685], X = [0, -0.008, -0.034, -0.077, -0.116, -0.129];
    const pts: V3[] = Y.map((y, i) => { const k = (y / 0.685) ** 2 * draw; return [X[i]! - 0.17 * k, s * (y - 0.1 * k), 0]; });
    // Round belly toward the archer in dark yew, a flat pale back.
    m.tube(pts, [[0.0185, 0.0155], [0.0165, 0.0145], [0.0145, 0.013], [0.012, 0.011], [0.0095, 0.009], [0.0075, 0.0075]], 6, (_, j) => (j === 0 || j === 1 || j === 5 ? (g ? DARKWOOD : SAP) : g ? shade(DARKWOOD, 0.75) : YEW), { face: [1, 0, 0] });
    m.part('nock', 45);
    const e = pts[5]!, d = norm(sub(e, pts[4]!));
    const horn = g ? GOLD : HORN;
    const hook = add(add(e, mul(d, 0.045)), [0.012, 0, 0] as V3);
    m.tube([add(e, mul(d, -0.012)), add(e, mul(d, 0.012)), hook], [0.0088, 0.0082, 0.003], 5, () => horn, { face: [1, 0, 0], cap0: horn, cap1: horn });
    tips.push(add(e, [-0.008, 0, 0]));
  }
  m.part('string', 60, true);
  const mid: V3 = nock ?? [(tips[0]![0] + tips[1]![0]) / 2, 0, 0];
  for (const t of tips) m.tube([t, mid], [0.0016, 0.0016], 3, () => STRING, { face: [1, 0, 0] });
  if (!rigged) m.tube([add(mid, mul(norm(sub(tips[0]!, mid)), 0.035)), mid, add(mid, mul(norm(sub(tips[1]!, mid)), 0.035))], [0.0026, 0.0026, 0.0026], 4, () => (g ? REDLEATHER : LEATHER), { face: [1, 0, 0] });
}
/** An arrow up Y: nock at the origin, 0.74 m to the point. */
export const ARROW_LEN = 0.74;
function arrow(m: RigMesh, fine = false, vanes = 0.022): void {
  m.part('shaft', 60);
  m.tube([[0, 0, 0], [0, ARROW_LEN - 0.06, 0]], [0.0042, 0.0042], 5, () => shade(ASH, 1.15), { cap0: fine ? GOLD : HORN });
  m.part('head', 25);
  const y = ARROW_LEN - 0.075;
  const q = (yy: number, w: number, t: number): V3[] => [[-w, yy, 0], [0, yy, t], [w, yy, 0], [0, yy, -t]];
  m.loft([q(y, 0.0056, 0.0056), q(y + 0.025, 0.0062, 0.006), q(y + 0.03, 0.0125, 0.0045), q(ARROW_LEN, 0.0004, 0.0004)], (i) => (i < 2 ? DARKSTEEL : i === 2 ? STEEL : BRIGHT));
  fletch(m, [0, 0, 0], [0, 1, 0], FEATHER_R, FEATHER, vanes, vanes + 0.093);
}
/** Three feathers on a shaft from `o` along `d`. */
function fletch(m: RigMesh, o: V3, d: V3, cock: Col, hen: Col, from = 0.022, to = 0.115, w = 0.0165): void {
  m.part('feather', 60, true);
  const x = norm(cross(d, Math.abs(d[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0])), z = cross(d, x);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const out: V3 = add(mul(x, Math.cos(a)), mul(z, Math.sin(a)));
    const at = (l: number, h: number): V3 => add(add(o, mul(d, l)), mul(out, h));
    const c = i ? hen : cock;
    const n = cross(d, out);
    m.loft([[at(from, 0.004), at(from - 0.006, w)], [at(from + 0.03, 0.004), at(from + 0.03, w)], [at(to, 0.004), at(to, 0.005)]], () => c, { closed: false, out: n, inner: shade(c, 0.85) });
  }
}
function torch(m: RigMesh): void {
  const r = HOLD.torch;
  m.part('haft', 50);
  stick(m, [[0.003, -0.15, 0], [0, -0.06, 0], [0, 0.06, 0], [-0.002, 0.2, 0.002], [0, 0.32, 0]], [0.0165, r, r, 0.0165, 0.018], 7, (i) => shade(OAK, [0.7, 0.9, 1, 1, 0.55][i]!), { cap0: shade(ASH, 1.1), bump: (i, a) => 0.05 * Math.sin(a * 2 + i) * (i === 1 || i === 2 ? 0 : 1) });
  // Tarred rags wound in a swelling head, held by two iron straps.
  m.part('rags', 45);
  const tar = plain('#2b221c');
  m.tube([[0, 0.295, 0], [0, 0.318, 0], [0, 0.345, 0], [0, 0.372, 0], [0, 0.4, 0], [0, 0.425, 0]], [0.019, 0.03, 0.0285, 0.035, 0.034, 0.024], 8, (i, j) => shade(tar, i >= 4 ? [2.6, 1.3, 0.6] : (i + j) % 2 ? 1.15 : 0.85), { cap0: tar, cap1: plain('#d8641c'), bump: (i, a) => 0.07 * Math.sin(a * 3 + i * 2) });
  band(m, 0.33, 0.008, 0.0325, IRON);
  // The flame: an orange tongue with a bright heart, both leaning a little.
  m.part('flame', 70, true, 0);
  const fl = (k: number, h: number, c0: Col, c1: Col, c2: Col, tw: number): void => {
    const rows = [[0, 0.7], [0.2, 1], [0.45, 0.78], [0.72, 0.4], [1, 0.03]] as P2[];
    m.tube(rows.map(([t]) => [Math.sin(t * 3 + tw) * 0.012 * t, 0.402 + t * h, Math.cos(t * 4 + tw) * 0.009 * t] as V3), rows.map(([, w]) => w * k), 6, (i) => [c0, c0, c1, c1, c2][i]!, { bump: (i, a) => (i ? 0.16 * Math.sin(a * 3 + tw + i) : 0) });
  };
  fl(0.037, 0.215, plain('#ffb52e', 1.5), plain('#ff7a18', 1.3), plain('#e8420f', 1.1), 0);
  for (const s of [-1, 1]) m.tube([[s * 0.018, 0.4, 0.008 * s], [s * 0.032, 0.44, 0.012 * s], [s * 0.026, 0.5, 0.008 * s]], [0.013, 0.012, 0.001], 4, (i) => [plain('#ffb52e', 1.5), plain('#ff7a18', 1.3), plain('#e8420f', 1.1)][i]!);
}

// ---- 34: the warlords' own

/** A tongue of flame up Y from (x, y0, z). */
function flame(m: RigMesh, x: number, y0: number, z: number, w: number, h: number, tw: number): void {
  m.part('flame', 70, true, 0);
  const c = [plain('#ffd257', 1.6), plain('#ffb52e', 1.5), plain('#ff7a18', 1.35), plain('#f0500f', 1.2), plain('#d8300c', 1.05)];
  const rows = [[0, 0.62], [0.18, 1], [0.42, 0.82], [0.7, 0.42], [1, 0.03]] as P2[];
  m.tube(rows.map(([t]) => [x + Math.sin(t * 3 + tw) * 0.03 * t, y0 + t * h, z + Math.cos(t * 4 + tw) * 0.022 * t] as V3), rows.map(([, k]) => k * w), 7, (i) => c[i]!, { bump: (i, a) => (i ? 0.17 * Math.sin(a * 3 + tw + i) : 0) });
}
/** The Torchman's brand: a long iron staff with a cage of fire. */
function firebrand(m: RigMesh): void {
  const r = HOLD.firebrand;
  m.part('haft', 50);
  stick(m, [[0, -0.2, 0], [0, -0.165, 0], [0, -0.07, 0], [0, 0.07, 0], [0, 0.4, 0]], [0.021, 0.0135, r * 0.86, r * 0.86, 0.0125], 7, (i) => shade(IRON_D, [1, 0.9, 1, 1, 1.15][i]!), { cap0: IRON_D });
  wrap(m, -0.068, 0.068, r, REDLEATHER, 7);
  for (const y of [-0.08, 0.08, 0.3]) band(m, y, 0.014, 0.0195, BRASS);
  // The cage: a cup, six bent bars with hooked ends, a ring round them.
  m.part('cage', 35);
  m.tube([[0, 0.375, 0], [0, 0.4, 0], [0, 0.42, 0]], [0.014, 0.036, 0.046], 8, () => IRON, { cap0: IRON_D, cap1: plain('#ff9a2a', 1.5) });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); m.part('cage', 35).tube([[c * 0.043, 0.405, s * 0.043], [c * 0.066, 0.46, s * 0.066], [c * 0.064, 0.53, s * 0.064], [c * 0.083, 0.58, s * 0.083]], [0.0065, 0.0065, 0.006, 0.002], 4, () => IRON); }
  m.part('cage', 35).loft([[0.061, 0.492], [0.074, 0.492], [0.074, 0.508], [0.061, 0.508], [0.061, 0.492]].map(([q, y]) => Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * 6.2832) * q!, y!, Math.sin((i / 10) * 6.2832) * q!] as V3)), () => IRON_D);
  flame(m, 0, 0.415, 0, 0.06, 0.4, 0);
  for (const [a, w, h] of [[0.6, 0.026, 0.27], [2.8, 0.03, 0.31], [4.7, 0.025, 0.24]] as const) flame(m, Math.cos(a) * 0.034, 0.43, Math.sin(a) * 0.034, w, h, a);
}
/** The Grey Widow's glaive: a crescent moon on a tall black staff. */
function glaive(m: RigMesh): void {
  const r = HOLD.glaive, black = plain('#2b2a33'), silver = plain('#c9ccd4');
  m.part('haft', 50);
  stick(m, [[0, -0.33, 0], [0, -0.3, 0], [0, -0.1, 0], [0, 0.35, 0], [0, 1.02, 0]], [0.012, r * 0.9, r * 0.86, r * 0.86, 0.0145], 7, (i) => shade(black, [0.8, 0.95, 1, 1.05, 1.15][i]!), { cap0: DARKSTEEL, cap1: silver });
  wrap(m, -0.21, 0.075, r, plain('#5d6170'), 12);
  for (const y of [-0.225, 0.09, 0.62]) band(m, y, 0.016, 0.0205, silver);
  // The moon, its back to the staff: held there by an arm at its middle and its lower horn.
  const cy = 0.86, at = (a: number, q: number): P2 => [0.025 + Math.cos(a) * q, cy + Math.sin(a) * q], N = 13;
  m.part('blade', 25);
  const S = Array.from({ length: N }, (_, i) => {
    const u = (i / (N - 1)) * 2 - 1, a = u * 2.05, w = 0.082 * (1 - Math.abs(u) ** 2.2) + 0.004, o = 0.2 + 0.03 * Math.abs(u) ** 3;
    const e = at(a, o), b = at(a, o - w * 0.34), k = at(a, o - w), t = 0.0085 * (1 - 0.7 * u * u);
    return [[e[0], e[1], 0], [b[0], b[1], t], [k[0], k[1], t * 0.5], [k[0], k[1], -t * 0.5], [b[0], b[1], -t]] as V3[];
  });
  m.loft(S, (_, j) => (j === 0 ? BRIGHT : j === 1 || j === 4 ? STEEL : shade(STEEL, 0.8)), { cap0: BRIGHT, cap1: BRIGHT });
  m.part('eye', 30);
  const q = (x: number, h: number, t: number): V3[] => [[x, cy - h, -t], [x, cy - h, t], [x, cy + h, t], [x, cy + h, -t]];
  m.loft([q(-0.026, 0.03, 0.02), q(0.02, 0.034, 0.02), q(0.09, 0.02, 0.008), q(0.158, 0.03, 0.005)], () => DARKSTEEL, { cap0: silver, cap1: silver });
  // Two strips of mourning cloth below it.
  m.part('rag', 60, true);
  for (const [z, d, w] of [[0.019, 0.26, 0.03], [-0.019, 0.2, 0.026]] as const) m.loft([[[-0.012, 0.63, z], [0.012, 0.63, z]], [[-0.03 - w, 0.63 - d * 0.5, z * 1.3], [-0.03, 0.63 - d * 0.55, z * 1.3]], [[-0.035 - w, 0.63 - d, z * 1.1], [-0.04, 0.63 - d * 1.08, z * 1.1]]], () => plain('#3a3b48'), { closed: false, out: [0, 0, Math.sign(z)], inner: plain('#22222a') });
}
/** The Hammer's hammer: a block of iron as long as a forearm, a beak behind. */
function warhammer(m: RigMesh): void {
  const r = HOLD.warhammer, cream = plain('#e4dcc4'), blue = plain('#2a5596');
  m.part('haft', 50);
  stick(m, [[0, -0.27, 0], [0, -0.235, 0], [0, -0.1, 0], [0, 0.1, 0], [0, 0.7, 0]], [0.024, r * 0.95, r * 0.86, r * 0.86, 0.018], 8, (i) => shade(DARKWOOD, [0.8, 0.9, 1, 1.05, 1.15][i]!), { cap0: IRON_D });
  wrap(m, -0.21, 0.08, r, LEATHER_D, 12);
  band(m, -0.25, 0.034, 0.0275, IRON);
  for (const s of [-1, 1]) { m.part('langet', 35, true); m.loft([[[-0.01, 0.38, s * 0.0205], [0.01, 0.38, s * 0.0205]], [[-0.012, 0.56, s * 0.021], [0.012, 0.56, s * 0.021]]], () => IRON, { closed: false, out: [0, 0, s] }); }
  const y = 0.62, q = (x: number, h: number, c = 0.72): V3[] => ([[1, c], [c, 1], [-c, 1], [-1, c], [-1, -c], [-c, -1], [c, -1], [1, -c]] as P2[]).map(([a, b]) => [x, y + a * h, b * h * 0.9]);
  m.part('hammer', 25);
  m.loft([q(-0.052, 0.036), q(-0.046, 0.046), q(0.046, 0.046), q(0.054, 0.05), q(0.128, 0.05), q(0.136, 0.063), q(0.178, 0.063), q(0.186, 0.056)], (i) => [IRON_D, IRON, IRON, shade(IRON, 1.1), shade(IRON, 1.1), DARKSTEEL, DARKSTEEL, IRON_E][i]!, { cap0: IRON, cap1: IRON_E });
  // The beak behind, a point on top, and his chequer painted round the neck.
  m.part('hammer', 25);
  const b = (x: number, h: number, t: number, d: number): V3[] => [[x, y + h - d, 0], [x, y - d, t], [x, y - h - d, 0], [x, y - d, -t]];
  m.loft([b(-0.05, 0.032, 0.026, 0), b(-0.1, 0.024, 0.018, 0.006), b(-0.16, 0.003, 0.003, 0.03)], (i) => [IRON, DARKSTEEL, IRON_E][i]!, { cap1: IRON_E });
  m.part('spike', 25).tube([[0, 0.66, 0], [0, 0.69, 0], [0, 0.77, 0]], [0.02, 0.017, 0.001], 6, (i) => [IRON, DARKSTEEL, IRON_E][i]!);
  m.part('band', 35);
  for (const [k, yy] of [[0, 0.5], [1, 0.525], [0, 0.55]] as const) m.tube([[0, yy - 0.0125, 0], [0, yy + 0.0125, 0]], [0.0225, 0.0225], 8, () => cream, { face: [1, 0, 0], strip: (_, j) => ((j + k) % 2 ? cream : blue), cap0: cream, cap1: cream });
}
/** The Red Rider's sabre: a long curve, brass at the hand. */
function sabre(m: RigMesh): void {
  const r = HOLD.sabre;
  wrap(m, -0.06, 0.06, r, REDLEATHER, 7);
  m.part('pommel', 30).ball([-0.006, -0.077, 0], [0.024, 0.019, 0.018], GOLD, 4, 7);
  m.part('guard', 32);
  const xs = [-0.075, -0.06, 0, 0.055, 0.072];
  m.loft(xs.map((x) => { const h = 0.009, t = 0.013 - 0.05 * Math.abs(x) * 0.8, y = 0.074 - x * 0.18; return [[x, y - h, -t], [x, y - h, t], [x, y + h, t], [x, y + h, -t]] as V3[]; }), () => GOLD, { cap0: GOLD_D, cap1: GOLD_D });
  // A bow of brass over the knuckles.
  m.part('guard', 32).tube([[0.066, 0.064, 0], [0.074, 0.02, 0], [0.062, -0.04, 0], [0.012, -0.08, 0]], [0.0055, 0.0055, 0.0055, 0.005], 5, () => GOLD);
  blade(m, [[0.082, -0.015, 0.018, 0.0055], [0.24, -0.012, 0.023, 0.0052], [0.42, -0.018, 0.02, 0.0048], [0.58, -0.038, 0.004, 0.0044], [0.7, -0.062, -0.012, 0.0042], [0.79, -0.092, -0.044, 0.0036]], 0.3, STEEL, BRIGHT, [-0.126, 0.875, 0]);
}

// ---- Second set: the general's mace and crossbow, the cavalry's lance

/** A flanged mace, as long as the axes: steel haft in red leather, six flanges, gold where the general's things have it. */
function mace(m: RigMesh): void {
  const r = HOLD['general-mace'];
  m.part('haft', 50);
  stick(m, [[0, -0.108, 0], [0, -0.06, 0], [0, 0.07, 0], [0, 0.26, 0], [0, 0.42, 0]], [0.0135, r * 0.86, r * 0.86, 0.0125, 0.0135], 8, (i) => shade(STEEL, [0.7, 0.8, 0.85, 0.95, 1][i]!));
  wrap(m, -0.075, 0.075, r, REDLEATHER, 8);
  // A stop disc over the hand, a round pommel under it.
  m.part('guard', 30);
  m.loft([[0.08, 0.015], [0.084, 0.031], [0.091, 0.031], [0.096, 0.015]].map(([y, k]) => RING.map(([a, b]) => [a * k!, y!, b * k!] as V3)), (i) => (i % 3 ? GOLD : GOLD_D), { cap0: GOLD_D, cap1: GOLD_D });
  m.part('pommel', 40);
  m.loft([[-0.082, 0.014], [-0.09, 0.022], [-0.106, 0.026], [-0.121, 0.019], [-0.127, 0.008]].map(([y, k]) => RING.map(([a, b]) => [a * k!, y!, b * k!] as V3)), (i) => (i === 2 ? GOLD : GOLD_D), { cap1: REDLEATHER });
  band(m, 0.25, 0.014, 0.0155, GOLD);
  band(m, 0.392, 0.018, 0.0185, GOLD);
  // The head's core and finial.
  m.part('head', 35);
  stick(m, [[0, 0.395, 0], [0, 0.42, 0], [0, 0.535, 0], [0, 0.553, 0], [0, 0.566, 0], [0, 0.592, 0]], [0.0165, 0.0205, 0.0205, 0.013, 0.0145, 0.003], 8, (i) => [STEEL, DARKSTEEL, DARKSTEEL, GOLD_D, GOLD, GOLD][i]!, { cap0: DARKSTEEL, cap1: GOLD });
  // Flanges: thick at the core, a bright worn edge, a point in the middle of each.
  const side: [number, number][] = [[0.412, 0.018], [0.43, 0.04], [0.462, 0.0515], [0.484, 0.0635], [0.502, 0.053], [0.53, 0.043], [0.548, 0.018]];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
    const P = (x: number, y: number, z: number): V3 => [x * c - z * n, y, x * n + z * c];
    m.part('flange', 25);
    for (const s of [1, -1]) m.loft(side.map(([y, x]) => [P(0.012, y, s * 0.0062), P(lerp(0.014, x, 0.72), y, s * 0.0048), P(x, y, 0)]), (_, j) => (j === 2 ? BRIGHT : j === 1 ? STEEL : DARKSTEEL), { closed: false, out: [-n * s, 0, c * s] });
  }
}

/**
 * The crossbow, in its rear hand's space: Y up the dropped grip, X ahead. The stock runs along
 * `STOCK` (level when the grip leans 20° back); `CROSS.fore` is where the other hand lies under it.
 */
const LEAN = (20 * Math.PI) / 180;
const F_: V3 = [Math.cos(LEAN), Math.sin(LEAN), 0], U_: V3 = [-Math.sin(LEAN), Math.cos(LEAN), 0];
/** A point of the stock: `f` ahead of the grip, `u` above it, `z` to his right. */
const stockAt = (f: number, u: number, z = 0): V3 => [F_[0] * f + U_[0] * u, F_[1] * f + U_[1] * u, z];
export const CROSS = { f: F_, u: U_, at: stockAt, /** Under the fore-end, where the left palm lies. */ fore: stockAt(0.335, 0.052), top: 0.098, nut: 0.09, prod: 0.47, butt: -0.2 };
function crossbow(m: RigMesh, span: boolean): void {
  const r = HOLD['general-crossbow'];
  const wood = DARKWOOD;
  // The stock: rows along it of [ahead, underside, top, half width].
  const T = CROSS.top;
  const rows: [number, number, number, number][] = [[CROSS.butt, 0.03, 0.098, 0.0165], [-0.17, 0.03, 0.101, 0.019], [-0.09, 0.066, 0.1, 0.0165], [-0.03, 0.066, T, 0.0165], [0.05, 0.052, T, 0.02], [0.14, 0.047, T, 0.0215], [0.24, 0.052, T, 0.0195], [0.42, 0.053, T, 0.0185], [0.5, 0.055, T - 0.004, 0.0165]];
  const ring = ([f, a, b, w]: [number, number, number, number]): V3[] => {
    const d = Math.min(0.012, (b - a) * 0.3);
    return ([[w, a + d], [w, b - d * 0.45], [w * 0.72, b], [-w * 0.72, b], [-w, b - d * 0.45], [-w, a + d], [-w * 0.55, a], [w * 0.55, a]] as P2[]).map(([z, u]) => stockAt(f, u, z));
  };
  m.part('stock', 40);
  m.loft(rows.map(ring), (i, j) => shade(wood, (j === 2 || j === 3 ? 1.35 : j >= 5 ? 0.85 : 1.05) * [0.8, 1, 1, 1, 1, 1.05, 1.05, 1.05, 1][i]!), { cap0: GOLD_D, cap1: shade(wood, 1.2) });
  // The dropped grip his fist closes on.
  m.part('grip', 50);
  stick(m, [[-0.012, -0.072, 0], [-0.004, -0.055, 0], [0, -0.03, 0], [0, 0.045, 0], [0.004, 0.085, 0]], [[0.016, 0.02], [0.0165, 0.0195], r * 0.88, r * 0.88, 0.0165], 8, () => shade(wood, 0.95), { cap0: GOLD_D });
  wrap(m, -0.052, 0.05, r, REDLEATHER, 6);
  // Bone nut in the lock plate, gold bands, the release lever ahead of his fingers.
  m.part('lock', 30);
  for (const s of [1, -1]) m.loft([[[0.045, 0.066], [0.045, 0.09]], [[0.075, 0.06], [0.075, 0.092]], [[0.125, 0.063], [0.125, 0.09]]].map((q) => q.map(([f, u]) => stockAt(f!, u!, s * 0.0228))), (_, j) => (j ? STEEL : DARKSTEEL), { closed: false, out: [0, 0, s] });
  m.part('nut', 40);
  const nut = (z: number): V3[] => RING.map(([a, b]) => stockAt(CROSS.nut + a * 0.0125, T - 0.003 + b * 0.0125, z));
  m.loft([nut(-0.0075), nut(0.0075)], () => HORN, { cap0: HORN, cap1: HORN });
  for (const [f, w, a] of [[0.2, 0.0225, 0.048], [0.445, 0.0205, 0.051]] as const) {
    m.part('band', 35);
    const q = (ff: number): V3[] => ([[w, a], [w, T + 0.0015], [w * 0.45, T + 0.003], [0, T - 0.001], [-w * 0.45, T + 0.003], [-w, T + 0.0015], [-w, a], [0, a - 0.003]] as P2[]).map(([z, u]) => stockAt(ff, u, z));
    m.loft([q(f - 0.008), q(f + 0.008)], () => GOLD, { cap0: GOLD_D, cap1: GOLD_D });
  }
  m.part('lever', 45);
  m.tube([stockAt(0.15, 0.054), stockAt(0.146, 0.034), stockAt(0.112, 0.022), stockAt(0.085, 0.004), stockAt(0.088, -0.022)], [0.005, 0.0055, 0.005, 0.0048, 0.0042], 6, () => DARKSTEEL, { face: [0, 0, 1], cap1: DARKSTEEL });
  // The steel prod, thick at the middle; bent further when spanned.
  const bend = span ? 0.088 : 0.045;
  const U = 0.078;
  const N = 6;
  const tips: V3[] = [];
  for (const s of [1, -1]) {
    m.part('prod', 45);
    const pts: V3[] = [], rr: P2[] = [];
    for (let i = 0; i <= N; i++) { const t = i / N, z = 0.31 * t * (1 - (span ? 0.055 : 0.015) * t); pts.push(stockAt(CROSS.prod - bend * t * t, U, s * z)); rr.push([lerp(0.0155, 0.0085, t), lerp(0.0072, 0.0048, t)]); }
    m.tube(pts, rr, 6, (i) => shade(STEEL, [0.8, 0.92, 1, 1.05, 1.05, 1.1, 1.15][i]!), { face: U_ });
    m.part('nock', 40);
    const e = pts[N]!, d = norm(sub(e, pts[N - 1]!));
    m.tube([add(e, mul(d, -0.012)), add(e, mul(d, 0.008)), add(add(e, mul(d, 0.024)), mul(F_, 0.012))], [0.0098, 0.0092, 0.0035], 6, () => GOLD, { face: U_, cap0: GOLD, cap1: GOLD });
    tips.push(add(e, mul(F_, -0.007)));
  }
  // Cord lashing over the middle.
  m.part('lashing', 50);
  for (const s of [1, -1]) m.tube([stockAt(CROSS.prod - 0.022, T - 0.012, s * 0.02), stockAt(CROSS.prod + 0.012, U - 0.018, s * 0.021), stockAt(CROSS.prod - 0.02, 0.058, s * 0.02)], [0.006, 0.0075, 0.006], 5, () => shade(STRING, 0.7));
  // A stirrup to hold it down with a foot while it is spanned.
  m.part('stirrup', 45);
  const st: P2[] = [[0.016, 0.0], [0.034, 0.014], [0.042, 0.05], [0.03, 0.082], [0, 0.09], [-0.03, 0.082], [-0.042, 0.05], [-0.034, 0.014], [-0.016, 0.0]];
  m.tube(st.map(([z, f]) => stockAt(CROSS.prod + 0.022 + f, U - 0.002, z)), st.map(() => 0.0048), 5, () => DARKSTEEL, { face: U_ });
  // The string: across the front at rest, over the nut when spanned; then a bolt lies in the groove.
  const mid = span ? stockAt(CROSS.nut + 0.014, T + 0.004) : stockAt(CROSS.prod - 0.105, T + 0.003);
  m.part('string', 60, true);
  for (const t of tips) {
    const s = Math.sign(t[2]);
    // It comes up over the stock's edge to the groove.
    const edge: V3 = add(mid, [0, 0, s * 0.017]);
    m.tube([t, edge, mid], [0.0022, 0.0028, 0.0028], 4, () => STRING, { face: U_ });
  }
  if (span) {
    m.part('bolt', 60);
    const u = T + 0.0052, a = CROSS.nut + 0.02;
    m.tube([stockAt(a, u), stockAt(a + 0.37, u)], [0.0046, 0.0046], 5, () => shade(ASH, 1.15), { face: U_, cap0: HORN });
    m.part('bolthead', 25);
    const q = (f: number, w: number, h: number): V3[] => [stockAt(f, u, w), stockAt(f, u + h), stockAt(f, u, -w), stockAt(f, u - h)];
    m.loft([q(a + 0.36, 0.006, 0.0055), q(a + 0.378, 0.0105, 0.0065), q(a + 0.425, 0.0004, 0.0004)], (i) => [DARKSTEEL, STEEL, BRIGHT][i]!, { cap0: DARKSTEEL });
    // Two leather vanes, flat, clear of the groove.
    m.part('vane', 60, true);
    for (const s of [1, -1]) m.loft([[stockAt(a + 0.012, u + 0.001, s * 0.004), stockAt(a + 0.006, u + 0.0025, s * 0.015)], [stockAt(a + 0.05, u + 0.001, s * 0.004), stockAt(a + 0.046, u + 0.0025, s * 0.015)], [stockAt(a + 0.085, u + 0.001, s * 0.004), stockAt(a + 0.085, u + 0.0015, s * 0.005)]], () => FEATHER_R, { closed: false, out: U_, inner: shade(FEATHER_R, 0.8) });
  }
}

/** The cavalry's lance, 2.9 m: held a quarter up, a steel hand guard, a two-tailed pennon in the crest's colours. */
export const LANCE = { butt: -0.66, tip: 2.24 };
function lance(m: RigMesh, fly = 0): void {
  const r = HOLD.lance;
  wrap(m, -0.075, 0.07, r, LEATHER, 7);
  m.part('haft', 50);
  stick(m, [[0, LANCE.butt, 0], [0, -0.6, 0], [0, -0.17, 0], [0, -0.1, 0], [0, -0.07, 0], [0, 0.075, 0]], [0.019, 0.0245, 0.0265, 0.0245, r * 0.86, r * 0.86], 8, (i) => shade(ASH, [0.75, 0.9, 1, 0.95, 0.9, 0.9][i]!), { cap0: IRON_D });
  m.part('shaft', 50);
  stick(m, [[0, 0.075, 0], [0, 0.135, 0], [0, 0.3, 0], [0, 1.2, 0], [0, 1.98, 0]], [r * 0.86, 0.0265, 0.0265, 0.0215, 0.0145], 8, (i) => shade(ASH, [0.9, 1, 1, 1.06, 1.1][i]!));
  band(m, -0.63, 0.05, 0.0262, IRON);
  // The hand guard: a shallow steel cone round the shaft, open toward the hand.
  m.part('vamplate', 28);
  const N = 12, ring = (y: number, k: number): V3[] => Array.from({ length: N }, (_, i) => [Math.cos((i / N) * Math.PI * 2) * k, y, Math.sin((i / N) * Math.PI * 2) * k]);
  m.loft([ring(0.108, 0.082), ring(0.112, 0.086), ring(0.142, 0.062), ring(0.176, 0.036), ring(0.196, 0.0275)], (i) => [DARKSTEEL, STEEL, STEEL, BRIGHT, BRASS][i]!, { inner: shade(IRON, 0.7), cap1: BRASS });
  // Two painted bands, crest colours.
  for (const [y, k, c] of [[0.36, 0.0275, 5], [0.41, 0.0272, 6], [0.46, 0.0268, 5]] as const) { m.part('paint', 35); m.tube([[0, y - 0.022, 0], [0, y + 0.022, 0]], [k, k], 8, () => slot(c), { face: [1, 0, 0], cap0: slot(c, 0.8), cap1: slot(c, 0.8) }); }
  // Socket and a narrow leaf head.
  m.part('socket', 35);
  stick(m, [[0, 1.945, 0], [0, 1.99, 0], [0, 2.07, 0]], [0.0195, 0.0185, 0.0115], 8, (i) => [IRON, DARKSTEEL, STEEL][i]!, { cap0: IRON_D });
  blade(m, [[2.05, -0.009, 0.009, 0.009], [2.09, -0.026, 0.026, 0.0095], [2.13, -0.0295, 0.0295, 0.0085], [2.19, -0.018, 0.018, 0.006]], 0.5, STEEL, BRIGHT, [0, LANCE.tip, 0]);
  // The pennon flies back from the upright shaft, away from his knuckles' side; with the lance lowered (fly) it streams along it.
  m.part('pennon', 60, true);
  const hang = (t: number, v: number): V3 => { const w = 0.115 * (1 - 0.35 * t); return [-0.018 - t * 0.36 * Math.cos(fly), 1.77 + (v - 0.5) * 2 * w - 0.05 * t * t * Math.cos(fly) - t * 0.36 * Math.sin(fly), 0.024 * Math.sin(t * 7) * t]; };
  const ts = [0, 0.2, 0.4, 0.6];
  const stripe = (a: number, b: number, c: Col): void => m.loft(ts.map((t) => [hang(t, a), hang(t, b)]), () => c, { closed: false, out: [0, 0, 1], inner: shade(c, 0.85) });
  stripe(0, 0.36, slot(5)); stripe(0.36, 0.64, slot(6)); stripe(0.64, 1, slot(5));
  for (const [a, b, e] of [[0, 0.36, -0.08], [0.64, 1, 1.08]] as const) m.loft([[hang(0.6, a), hang(0.6, b)], [hang(0.8, lerp(a, e, 0.45)), hang(0.8, lerp(b, e, 0.55))], [hang(1, e), hang(1, e + 0.02)]], () => slot(5), { closed: false, out: [0, 0, 1], inner: slot(5, 0.85) });
  m.loft([[hang(0.6, 0.36), hang(0.6, 0.64)], [hang(0.66, 0.45), hang(0.66, 0.55)]], () => slot(6), { closed: false, out: [0, 0, 1], inner: slot(6, 0.85) });
  for (const y of [1.675, 1.865]) band(m, y, 0.012, 0.0205, LEATHER, 8);
}

/** The squad's banner in its bearer's fist: a long pole, the crest's colours flying behind him and a
 *  streamer over them in the colour of the squad's kind (tint slot 2). */
function banner(m: RigMesh): void {
  const r = HOLD.banner;
  wrap(m, -0.08, 0.08, r, LEATHER, 7);
  m.part('haft', 50);
  stick(m, [[0, -1.12, 0], [0, -0.08, 0], [0, 0.08, 0], [0, 2.02, 0]], [0.026, r * 0.9, r * 0.9, 0.022], 7, (i) => shade(OAK, [0.7, 0.9, 1, 1][i]!), { cap0: IRON_D });
  m.part('socket', 35);
  stick(m, [[0, 2.02, 0], [0, 2.08, 0], [0, 2.2, 0]], [0.04, 0.045, 0.002], 6, () => BRASS, { cap0: BRASS });
  // The cloth ripples a little toward its free edge.
  m.part('pennon', 60, true);
  const hang = (t: number, y: number): V3 => [-0.02 - t * 0.82, y - 0.09 * t * t, 0.05 * Math.sin(t * 6) * t];
  const ts = [0, 0.25, 0.5, 0.75, 1];
  const band1 = (from: number, to: number, a: number, b: number, c: Col): void => m.loft(ts.slice(from, to + 1).map((t) => [hang(t, a), hang(t, b)]), () => c, { closed: false, out: [0, 0, 1], inner: shade(c, 0.85) });
  // The crest's field with a cross in its charge.
  for (const [a, b, mid] of [[1.3, 1.52, 5], [1.52, 1.68, 6], [1.68, 1.9, 5]] as const) { band1(0, 1, a, b, slot(5)); band1(1, 2, a, b, slot(6)); band1(2, 4, a, b, slot(mid)); }
  m.part('pennon', 60, true);
  band1(0, 4, 1.92, 2.0, slot(2));
}

/** 8: how far below the fist a sling's pouch hangs (m). */
export const SLING_LEN = 0.5;
/** 8: a sling hanging from the fist: two cords and a leather pouch. Its stone (`slingstone`) is made apart, so it can be thrown. */
function sling(m: RigMesh): void {
  m.part('haft', 50);
  for (const s of [-1, 1]) stick(m, [[0, -SLING_LEN + 0.01, s * 0.034], [0, -0.3, s * 0.016], [0, -0.04, s * 0.004], [0, 0.03, s * 0.004]], [0.0055, 0.005, 0.005, 0.0055], 4, (i) => shade(STRING, [0.7, 0.85, 0.9, 0.75][i]!));
  m.part('haft', 40).ball([0, -SLING_LEN, 0], [0.036, 0.021, 0.052], LEATHER, 4, 7);
  // The knot that stops the cords slipping through his fingers.
  m.part('haft', 40).ball([0, 0.045, 0], [0.013, 0.012, 0.013], shade(STRING, 0.8), 3, 5);
}
function slingstone(m: RigMesh): void {
  m.part('stone', 40).ball([0, -SLING_LEN + 0.022, 0], [0.026, 0.024, 0.03], plain('#8d8a83'), 4, 6);
}

/** Builds a held thing in weapon space (picture sheets), or in a hand (`f` = its grip frame). */
export function buildHeld(m: RigMesh, kind: Held, f: Frame, o: { /** The lance's pennon, radians from square to the shaft. */ fly?: number; nock?: V3; /** The string in two straight halves, for bones to draw. */ rigged?: boolean; /** For his own view: the axe with room for both hands, the arrow's feathers clear of his knuckles. */ long?: boolean } = {}): void {
  m.kind = 'gear';
  inFrame(m, f, () => {
    if (kind === 'greataxe') greataxe(m);
    else if (kind === 'seax' || kind === 'cleaver') seax(m, kind);
    else if (kind === 'sword' || kind === 'sword-fine' || kind === 'general-sword') sword(m, kind);
    else if (kind === 'firebrand') firebrand(m);
    else if (kind === 'glaive') glaive(m);
    else if (kind === 'warhammer') warhammer(m);
    else if (kind === 'sabre') sabre(m);
    else if (kind === 'spear') spear(m);
    else if (kind === 'bow' || kind === 'bow-fine' || kind === 'general-bow') bow(m, kind, o.nock, o.rigged);
    else if (kind === 'torch') torch(m);
    else if (kind === 'sling') sling(m);
    else if (kind === 'banner') banner(m);
    else if (kind === 'slingstone') slingstone(m);
    else if (kind === 'general-mace') mace(m);
    else if (kind === 'general-crossbow') crossbow(m, !!o.nock);
    else if (kind === 'lance') lance(m, o.fly);
    else if (kind === 'arrow') arrow(m, false, o.long ? 0.05 : undefined);
    else axe(m, kind, kind === 'general-axe' && o.long);
  });
}

// ---- Shields ---------------------------------------------------------------------------------

export type Shield = 'cross' | 'pale' | 'chevron' | 'fine' | 'general' | 'round-rays' | 'round-half' | 'round-plain' | 'round-chief';
/** Where a shield sits: on the outside of the left forearm (bind pose). */
export function shieldFrame(at = 0.8, out = 0.072): Frame {
  const E = joint('lowerarm_l'), W = joint('hand_l');
  const x = norm(sub(W, E));
  const h = handFrame(1);
  // Out of the back of the forearm; the top toward the thumb.
  const back = mul(h.z, -1);
  const z = norm(sub(back, mul(x, back[0] * x[0] + back[1] * x[1] + back[2] * x[2])));
  const y = cross(z, x);
  const s = y[0] * h.x[0] + y[1] * h.x[1] + y[2] * h.x[2] > 0 ? 1 : -1;
  // Right-handed: on the left arm that puts X toward the elbow (every shield is the same both ways).
  return { o: add(add(E, mul(sub(W, E), at)), mul(z, out)), x: mul(x, s), y: mul(y, s), z };
}
export interface ShieldLook { field: Col; charge: Col; second?: Col }

export function buildShield(m: RigMesh, kind: Shield, look: ShieldLook, f: Frame): void {
  m.kind = 'shield';
  inFrame(m, f, () => (kind.startsWith('round') ? round(m, kind, look) : heater(m, kind, look)));
  // One strap round the forearm, and a leather grip for the fist: where the bones put each of them.
  const loc = (p: V3): V3 => { const d = sub(p, f.o); return [dot(d, f.x), dot(d, f.y), dot(d, f.z)]; };
  const E = loc(joint('lowerarm_l')), W = loc(joint('hand_l')), g = gripFrame(1, HOLD.sword), G = loc(g.o);
  const gy: V3 = [dot(g.y, f.x), dot(g.y, f.y), dot(g.y, f.z)];
  const wood = kind.startsWith('round') ? (x: number, y: number): number => 0.017 - 0.17 * (x * x + y * y) : (x: number): number => 0.03 - 0.72 * x * x;
  inFrame(m, f, () => {
    const x = lerp(E[0], W[0], 0.42);
    m.part('strap', 50, true);
    const row = (d: number): V3[] => [[0.066, 0], [0.062, -0.05], [0.045, -0.104], [0, -0.124], [-0.045, -0.104], [-0.062, -0.05], [-0.066, 0]].map(([y, z], i) => [x + d, y!, i === 0 || i === 6 ? wood(x, y!) : z!]);
    m.loft([row(-0.014), row(0.014)], () => LEATHER, { closed: false, out: [0, 0, -1], inner: LEATHER_D });
    m.part('grip', 50);
    const at = (t: number, z = 0): V3 => [G[0] + gy[0] * t, G[1] + gy[1] * t, G[2] + gy[2] * t + z];
    const a = at(0.075), b = at(-0.075);
    m.tube([[a[0], a[1] + 0.012, wood(a[0], a[1])], a, at(0.05), at(-0.05), b, [b[0], b[1] - 0.012, wood(b[0], b[1])]], [0.011, 0.012, HOLD.sword * 0.96, HOLD.sword * 0.96, 0.012, 0.011], 6, () => LEATHER_D);
  });
}
/** A curved heater, 0.50 by 0.64 m: wood behind, painted face, a raised rim, two arm straps. */
function heater(m: RigMesh, kind: Shield, look: ShieldLook): void {
  const H = [0.27, 0.2, 0.1, -0.012, -0.12, -0.22, -0.3, -0.35, -0.371], HW = [0.25, 0.25, 0.25, 0.249, 0.231, 0.186, 0.12, 0.05, 0.006];
  const N = 8;
  const bend = (x: number): number => 0.034 - 0.72 * x * x;
  const P = (i: number, j: number, dz: number, inset = 0): V3 => {
    const u = -1 + (2 * j) / N;
    const w = Math.max(0.002, HW[i]! - inset);
    const y = i === 0 ? H[0]! - inset : i === H.length - 1 ? H[i]! + inset * 1.9 : i === H.length - 2 ? H[i]! + inset * 0.7 : H[i]!;
    const top = i === 0 ? 0.012 * (1 - Math.abs(u)) : 0;
    return [u * w, y + top, bend(u * w) + dz];
  };
  const rows = (dz: number, inset = 0): V3[][] => H.map((_, i) => Array.from({ length: N + 1 }, (_, j) => P(i, j, dz, inset)));
  const g = kind === 'general', rim = g ? GOLD : kind === 'fine' ? BRASS : DARKSTEEL;
  const T = 0.012;
  const paint = (i: number, j: number): Col => {
    const u = (j + 0.5) / N * 2 - 1;
    const wash = 0.92 + 0.08 * ((i * 7 + j * 3) % 3) / 2;
    const F = shade(look.field, wash), C = shade(look.charge, wash);
    if (kind === 'pale') return u > 0 ? F : C;
    return F;
  };
  m.part('shield-face', 30);
  m.loft(rows(T, 0.02), paint, { closed: false, strip: paint, out: [0, 0, 1] });
  m.part('shield-back', 30);
  m.loft(rows(-0.004, 0.004), (_, j) => shade(OAK, j % 2 ? 0.8 : 0.95), { closed: false, out: [0, 0, -1], strip: (_, j) => shade(OAK, j % 2 ? 0.8 : 0.95) });
  // Rim: a band round the outline, proud of the face.
  m.part('shield-rim', 35);
  const loop = (dz: number, inset: number): V3[] => {
    const n = H.length;
    const l: V3[] = [];
    for (let j = 0; j <= N; j += 2) l.push(P(0, j, dz, inset));
    for (let i = 1; i < n; i++) l.push(P(i, N, dz, inset));
    for (let i = n - 2; i >= 1; i--) l.push(P(i, 0, dz, inset));
    return l;
  };
  m.loft([loop(-0.006, 0.004), loop(0.004, 0), loop(T + 0.004, 0.003), loop(T + 0.005, 0.02), loop(T - 0.004, 0.024)], (i) => shade(rim, [0.6, 0.85, 1.05, 0.95, 0.7][i]!));
  // The charge, painted just proud of the face.
  m.part('charge', 30, false, 0.5);
  const S = (x: number, y: number, e = 0.0035): V3 => [x, y, bend(x) + T + e];
  const patch = (pts: P2[][], c: Col): void => m.loft(pts.map((r) => r.map(([x, y]) => S(x, y))), () => c, { closed: false, out: [0, 0, 1] });
  const C = look.charge;
  if (kind === 'cross' || kind === 'fine' || kind === 'general') {
    const w = g ? 0.03 : 0.032;
    patch([0.246, 0.112, 0.048, -0.12, -0.318].map((y, i) => { const k = i === 4 ? 0.4 : 1; return [-w * k, 0, w * k].map((x) => [x, y] as P2); }), C);
    for (const s of [-1, 1]) patch([0.112, 0.048].map((y) => [w, 0.09, 0.16, 0.229].map((x) => [x * s, y] as P2)), C);
  }
  if (kind === 'chevron') patch([0, 1].map((k) => [-0.222, -0.11, 0, 0.11, 0.222].map((x) => [x * (k ? 0.985 : 1), (k ? -0.045 : 0.03) + 0.13 - Math.abs(x) * 0.95] as P2)), C);
  if (g || kind === 'fine') {
    // A lantern in the middle: the town's mark.
    m.part('lantern', 30, false, 0.3);
    const ox = 0, oy = 0.08;
    const dark = g ? plain('#5d1016') : slot(5, 0.55), glow = plain('#ffe9a6');
    const L = (pts: P2[], c: Col, e: number): void => { const p = pts.map(([x, y]) => S(x + ox, y + oy, e)); for (let i = 1; i + 1 < p.length; i++) m.tri(p[0]!, p[i]!, p[i + 1]!, c); };
    L([[-0.05, -0.052], [0.05, -0.052], [0.05, 0.052], [-0.05, 0.052]], dark, 0.0065);
    L([[-0.026, -0.036], [0.026, -0.036], [0.031, 0.014], [-0.031, 0.014]], glow, 0.0085);
    L([[-0.04, 0.014], [0.04, 0.014], [0.012, 0.038], [-0.012, 0.038]], C, 0.0095);
    L([[-0.034, -0.045], [0.034, -0.045], [0.034, -0.034], [-0.034, -0.034]], C, 0.0095);
  }
}
/** A raider's round board shield, 0.60 m across: planks, iron rim and boss, rough paint. */
function round(m: RigMesh, kind: Shield, look: ShieldLook): void {
  const R = 0.3, N = 16;
  const ring = (r: number, z: number): V3[] => Array.from({ length: N }, (_, i) => { const a = ((i + 0.5) / N) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, z]; });
  const dome = (r: number): number => 0.03 - 0.17 * r * r;
  const paint = (i: number, j: number): Col => {
    const wear = 0.86 + 0.14 * (((j * 5 + i * 3) % 4) / 3);
    const F = shade(look.field, wear), C = shade(look.charge, wear);
    if (kind === 'round-rays' || kind === 'round-chief') return (j >> 1) % 2 ? F : C;
    if (kind === 'round-half') return j < N / 2 ? F : C;
    return shade(OAK, 0.9 + 0.2 * ((j * 3) % 4) / 3);
  };
  m.part('shield-face', 30);
  m.loft([ring(0.06, dome(0.06)), ring(0.17, dome(0.17)), ring(0.284, dome(0.284))], paint, { strip: paint, out: [0, 0, 1] });
  m.part('shield-back', 30);
  // A dark band under the planks' ends, so no light shows between them and the rim.
  m.loft([ring(0.235, dome(0.235) - 0.008), ring(0.288, dome(0.288) - 0.009)], () => shade(OAK, 0.62), { out: [0, 0, -1] });
  // Planks behind.
  const K = 6;
  const z = (r: number): number => dome(r) - 0.013;
  for (let k = 0; k < K; k++) {
    const y0 = -R + (2 * R * k) / K, y1 = y0 + (2 * R) / K;
    const w = (y: number): number => Math.sqrt(Math.max(0, 0.29 ** 2 - y * y));
    const c = shade(OAK, 0.75 + 0.2 * (k % 2));
    const e = (y: number): V3[] => [-1, 0, 1].map((u) => [u * Math.max(0.05, w(y)), y * 0.965, z(Math.hypot(u * w(y), y))]);
    m.loft([e(y0), e(y1)], () => c, { closed: false, out: [0, 0, -1] });
  }
  m.part('shield-rim', 40);
  m.loft([ring(0.285, z(0.29) - 0.002), ring(R, z(0.29) + 0.002), ring(R, dome(0.29) + 0.004), ring(0.279, dome(0.279) + 0.006)], (i) => shade(IRON, [0.7, 0.9, 1.1, 0.95][i]!), {});
  m.part('boss', 35);
  m.loft([ring(0.084, dome(0.08) + 0.003), ring(0.066, dome(0.08) + 0.009), ring(0.057, 0.055), ring(0.03, 0.082)].map((r) => r.filter((_, i) => i % 2 === 0)), (i) => shade(kind === 'round-chief' ? BRASS : IRON, [0.8, 0.95, 1.1, 1.3][i]!), { cap1: shade(kind === 'round-chief' ? BRASS : IRON, 1.35), out: [0, 0, 1] });
  if (kind === 'round-chief') for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.ball([Math.cos(a) * 0.235, Math.sin(a) * 0.235, dome(0.235) + 0.003], [0.013, 0.013, 0.008], BRASS, 3, 5); }
}

// ---- Quiver ----------------------------------------------------------------------------------

/** On the back: tilted, the feathers over the right shoulder. `out`: how far behind the spine. */
export function quiverFrame(out: number): Frame {
  const c = joint('spine_03');
  const y = norm([-0.5, 0.87, 0.0]);
  return { o: [c[0] - 0.012, c[1] + 0.045, -out], x: cross(y, [0, 0, 1]), y, z: [0, 0, 1] };
}
export function buildQuiver(m: RigMesh, f: Frame, o: { col?: Col; trim?: Col; arrows?: number } = {}): void {
  m.kind = 'gear';
  m.skin = RIDE('spine_03');
  const c = o.col ?? LEATHER, t = o.trim ?? LEATHER_D;
  inFrame(m, f, () => {
    m.part('quiver', 40);
    const Y = [-0.26, -0.245, -0.05, 0.16, 0.225, 0.235, 0.19];
    m.tube(Y.map((y) => [0, y, 0] as V3), [[0.028, 0.022], [0.036, 0.029], [0.043, 0.034], [0.049, 0.038], [0.052, 0.041], [0.047, 0.036], [0.044, 0.033]], 9, (i) => shade(c, [0.7, 0.85, 1, 1, 1.1, 0.7, 0.25][i]!), { cap0: t, cap1: plain('#120c08') });
    for (const y of [-0.2, 0.07]) { m.part('band', 35); m.tube([[0, y - 0.011, 0], [0, y + 0.011, 0]], y < 0 ? [[0.0405, 0.0325], [0.0415, 0.0335]] : [[0.0495, 0.0385], [0.05, 0.039]], 9, () => t, { cap0: t, cap1: t }); }
    const n = o.arrows ?? 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4, k = i % 2 ? 0.6 : 1;
      const at: V3 = [Math.cos(a) * 0.029 * k, 0.17, Math.sin(a) * 0.02 * k];
      const d = norm([Math.cos(a) * 0.05, 1, Math.sin(a) * 0.04]);
      const top = 0.15 + 0.022 * ((i * 5) % 3);
      m.part('shaft', 60);
      m.tube([at, add(at, mul(d, top))], [0.0042, 0.0042], 3, () => ASH, { cap1: HORN });
      // Feathers run down from the nock.
      fletch(m, add(at, mul(d, top)), mul(d, -1), FEATHER_R, FEATHER, 0.02, 0.085, 0.0145);
    }
  });
}

// ---- Today's gear, for the side by side ------------------------------------------------------

/** The gear in the game now (tools/bake/gear.ts), box for box, in the same spaces. */
export function buildOld(m: RigMesh, kind: string, f: Frame): void {
  const C = (r: number, g: number, b: number): Col => plain('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''));
  const steel = C(196, 202, 212), steelD = C(120, 126, 136), iron = C(92, 92, 98), wood = C(96, 64, 38), woodD = C(58, 40, 26), leather = C(70, 44, 28), cloth = C(44, 34, 26);
  inFrame(m, f, () => {
    const T = (g: (p: V3) => V3, go: () => void): void => { const w = m.warp; m.warp = (p) => w(g(p)); go(); m.warp = w; };
    const cyl = (y0: number, y1: number, r: number, c: Col, sides = 6, r1 = r): void => { m.part('old', 40); m.tube([[0, y0, 0], [0, y1, 0]], [r, r1], sides, () => c, { cap0: c, cap1: c }); };
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: Col): void => { m.part('old', 10); const q = (yy: number): V3[] => [[x - w / 2, yy, z - d / 2], [x + w / 2, yy, z - d / 2], [x + w / 2, yy, z + d / 2], [x - w / 2, yy, z + d / 2]]; m.loft([q(y - h / 2), q(y + h / 2)], () => c, { cap0: c, cap1: c }); };
    const rotZ = (a: number, o: V3) => (p: V3): V3 => [o[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a), o[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a), o[2] + p[2]];
    if (kind === 'torch') { cyl(-0.15, 0.32, 0.016, wood); cyl(0.32, 0.42, 0.03, cloth); cyl(0.42, 0.56, 0.032, C(255, 176, 64), 5, 0.001); }
    if (kind === 'seax') { cyl(-0.065, 0.055, 0.016, leather); box(0, -0.075, 0, 0.035, 0.025, 0.035, iron); box(0, 0.065, 0, 0.08, 0.02, 0.03, iron); box(0.006, 0.25, 0, 0.046, 0.36, 0.01, steel); T(rotZ(0.45, [0.014, 0.45, 0]), () => box(0, 0, 0, 0.03, 0.07, 0.009, steel)); }
    if (kind === 'greataxe') { cyl(-0.2, 0.66, 0.02, woodD); for (const y of [-0.04, 0.04]) cyl(y, y + 0.02, 0.023, leather); box(0.06, 0.6, 0, 0.12, 0.1, 0.026, iron); box(0.15, 0.57, 0, 0.07, 0.24, 0.016, iron); box(0.19, 0.57, 0, 0.012, 0.25, 0.012, steel); box(-0.05, 0.62, 0, 0.07, 0.04, 0.032, iron); }
    if (kind === 'sword') { cyl(-0.07, 0.06, 0.016, leather); box(0, -0.085, 0, 0.04, 0.03, 0.04, steelD); box(0, 0.075, 0, 0.2, 0.025, 0.035, steelD); box(0, 0.47, 0, 0.052, 0.76, 0.012, steel); box(0, 0.87, 0, 0.03, 0.05, 0.01, steel); }
    if (kind === 'axe') { cyl(-0.13, 0.51, 0.018, woodD); box(0.05, 0.46, 0, 0.1, 0.08, 0.022, iron); box(0.11, 0.45, 0, 0.05, 0.17, 0.014, iron); box(-0.04, 0.47, 0, 0.06, 0.035, 0.03, iron); }
    if (kind === 'spear') { cyl(-0.78, 1.18, 0.017, wood); for (const y of [-0.05, 0.05]) cyl(y, y + 0.025, 0.02, leather); cyl(-0.84, -0.78, 0.02, iron); cyl(1.16, 1.24, 0.022, iron); m.part('old', 10); const q = (y: number, k: number): V3[] => [[-0.045 * k, y, 0], [0, y, 0.012 * k], [0.045 * k, y, 0], [0, y, -0.012 * k]]; m.loft([q(1.22, 0.02), q(1.37, 1), q(1.52, 0.02)], () => steel); }
    if (kind === 'quiver') { cyl(-0.26, 0.26, 0.045, leather, 6, 0.05); cyl(0.22, 0.26, 0.053, woodD); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; box(Math.cos(a) * 0.025, 0.3, Math.sin(a) * 0.025, 0.012, 0.08, 0.03, C(214, 206, 190)); } }
    if (kind === 'bow') {
      cyl(-0.06, 0.06, 0.022, leather);
      const L = [0.06, 0.24, 0.42, 0.58, 0.68], B = [0, 0.02, 0.05, 0.09, 0.13];
      for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const y0 = L[i]! * s, y1 = L[i + 1]! * s, x0 = -B[i]!, x1 = -B[i + 1]!; T(rotZ(Math.atan2(-(x1 - x0), y1 - y0), [(x0 + x1) / 2, (y0 + y1) / 2, 0]), () => box(0, 0, 0, 0.024 * (1 - i * 0.12), Math.hypot(y1 - y0, x1 - x0) * 1.08, 0.03 * (1 - i * 0.15), i === 3 ? woodD : wood)); }
      box(-0.13, 0, 0, 0.005, 1.36, 0.005, C(216, 206, 180));
    }
    if (kind === 'roundshield') { T((p) => [p[0], p[2], p[1]], () => { cyl(-0.012, 0.012, 0.3, wood, 12); cyl(0.011, 0.015, 0.288, woodD, 12); cyl(-0.006, 0.02, 0.312, iron, 12); m.part('old', 40); }); m.part('old', 40); m.ball([0, 0, 0.012], [0.07, 0.07, 0.07], iron, 6, 8); }
    if (kind === 'shield') {
      const out = (w: number, h: number): P2[] => [[-w / 2, h * 0.42], [w / 2, h * 0.42], [w / 2, -h * 0.02], [w * 0.44, -h * 0.25], [w * 0.27, -h * 0.44], [0, -h * 0.58], [-w * 0.27, -h * 0.44], [-w * 0.44, -h * 0.25], [-w / 2, -h * 0.02]];
      const ext = (o2: P2[], z0: number, z1: number, c: Col): void => { m.part('old', 20); m.loft([o2.map(([x, y]) => [x, y, z0] as V3), o2.map(([x, y]) => [x, y, z1] as V3)], () => c, { cap0: c, cap1: c }); };
      ext(out(0.5, 0.64), -0.015, 0.04, steelD);
      ext(out(0.44, 0.57).map(([x, y]) => [x, y + 0.01]), 0.04, 0.046, C(34, 60, 140));
      box(0, 0.01, 0.05, 0.06, 0.4, 0.004, C(222, 196, 96));
      box(0, 0.08, 0.05, 0.34, 0.06, 0.004, C(222, 196, 96));
    }
    if (kind === 'arrow') { cyl(0, 0.7, 0.005, wood, 4); box(0, 0.71, 0, 0.018, 0.05, 0.006, steel); for (const a of [0, 1]) box(0, 0.06, 0, a ? 0.03 : 0.002, 0.08, a ? 0.002 : 0.03, C(214, 206, 190)); }
  });
}
export { gripFrame };

/** The bowstring hand: how thin the string is between the fingers, and the frame an arrow lies in there. */
export const DRAWN = 0.006;
export const arrowFrame = (): Frame => { const g = gripFrame(-1, DRAWN); return { o: g.o, y: g.x, x: mul(g.y, -1), z: g.z }; };
