// 9n: what the general has in his hands when it isn't a weapon, for his own view: a hammer, a
// fishing rod, a trout to hang on his line, a deer over his shoulders (two pairs of legs and the
// hanging head), and (20) a hatchet and a bundle of logs. Written with the rest of ownEyes.ts by tools/bake-general-gear.ts.
//
// In weapon space (weapons.ts): Y up the handle through the middle of the fist, X ahead (the way the
// knuckles point). The deer's head is laid out as the view sees it: the poll at the origin, y up, -z ahead.

import { lerp, mix3, plain, shade, type Col, type V3 } from '../mesh.ts';
import type { RigMesh } from './skin.ts';
import { band, stick, wrap } from './weapons.ts';

const ASH = plain('#9a7850'), HAZEL = plain('#8a6238'), IRON = plain('#5d5f66'), IRON_D = plain('#404248'), IRON_E = plain('#a2a7af');
const LEATHER = plain('#5b3a26'), ROPE = plain('#b59c6c'), CORD = plain('#d9cfb2');
const COAT = plain('#8b5d38'), COAT_D = plain('#5f3f27'), PALE = plain('#c9ab83'), HOOF = plain('#2b2420'), DARK = plain('#1d1816');
const loop = (n: number, f: (c: number, s: number, a: number) => V3): V3[] => Array.from({ length: n }, (_, j) => { const a = (j / n) * Math.PI * 2; return f(Math.cos(a), Math.sin(a), a); });

/** How far up the rod its tip is (m), and how far that bends ahead. */
export const ROD_TIP: V3 = [0.1, 2.3, 0];

/** A carpenter's hammer: an ash haft in leather, a square iron head with a round face ahead and a wedge peen behind. */
export function hammer(m: RigMesh): void {
  m.part('haft', 50);
  stick(m, [[0, -0.115, 0], [0, -0.1, 0], [0, -0.06, 0], [0, 0.07, 0], [0, 0.17, 0], [0, 0.262, 0], [0, 0.275, 0]], [0.016, 0.0195, 0.0155, 0.0155, 0.013, 0.0145, 0.013], 8, (i) => shade(ASH, [0.6, 0.8, 0.9, 1, 1.05, 0.9, 1.25][i]!), { cap0: shade(ASH, 0.7), cap1: shade(ASH, 1.3) });
  wrap(m, -0.07, 0.07, 0.0183, LEATHER, 7);
  band(m, 0.205, 0.012, 0.0155, IRON_D);
  // The head: rows along x, each an eight-sided ring, square in the middle and round at the face.
  m.part('head', 28);
  const rows: [number, number, number, number, Col][] = [
    [-0.082, 0.003, 0.02, 0.4, IRON_E], [-0.07, 0.009, 0.0215, 0.4, IRON], [-0.036, 0.0195, 0.0205, 0.4, IRON_D], [-0.024, 0.0235, 0.024, 0.4, IRON], [0.024, 0.0235, 0.024, 0.4, IRON],
    [0.036, 0.0185, 0.0185, 0.5, IRON_D], [0.054, 0.0175, 0.0175, 0.7, IRON_D], [0.06, 0.0225, 0.0225, 0.75, IRON], [0.078, 0.0225, 0.0225, 0.75, IRON], [0.082, 0.0195, 0.0195, 0.75, IRON_E],
  ];
  m.loft(rows.map(([x, h, w, k]) => loop(8, (_c, _s, a) => {
    // A square with its corners cut by `k`.
    const c = Math.cos(a + Math.PI / 8), s = Math.sin(a + Math.PI / 8), q = lerp(1 / Math.max(Math.abs(c), Math.abs(s)), 1.05, k);
    return [x, 0.243 + c * h * q, s * w * q];
  })), (i) => rows[i]![4], { cap0: IRON_E, cap1: IRON_E });
}

/** 20: a hatchet, smaller than his axe: a swelling ash haft in cord, a little bearded head with its edge ahead. */
export function hatchet(m: RigMesh): void {
  m.part('haft', 50);
  stick(m, [[-0.006, -0.125, 0], [-0.004, -0.11, 0], [0, -0.06, 0], [0, 0.07, 0], [0.003, 0.16, 0], [0, 0.262, 0], [0, 0.278, 0]], [0.0175, 0.021, 0.0155, 0.0155, 0.0135, 0.0145, 0.0125], 8, (i) => shade(ASH, [0.6, 0.8, 0.9, 1, 1.05, 0.9, 1.25][i]!), { cap0: shade(ASH, 0.7), cap1: shade(ASH, 1.3) });
  wrap(m, -0.07, 0.07, 0.0183, ROPE, 8);
  // The head along x: the poll, the eye round the haft, the neck, then the blade sweeping down to its edge.
  m.part('head', 28);
  const rows: [number, number, number, number, Col][] = [
    [-0.034, 0.243, 0.015, 0.0125, IRON_E], [-0.03, 0.243, 0.0185, 0.0165, IRON_D], [0.006, 0.243, 0.0205, 0.0205, IRON_D], [0.026, 0.242, 0.0175, 0.0125, IRON],
    [0.05, 0.238, 0.0205, 0.0085, IRON], [0.074, 0.23, 0.0325, 0.0055, IRON], [0.086, 0.226, 0.0395, 0.0035, IRON_E], [0.094, 0.225, 0.041, 0.0008, IRON_E],
  ];
  m.loft(rows.map(([x, y, h, w]) => loop(8, (_c, _s, a) => {
    const c = Math.cos(a + Math.PI / 8), s = Math.sin(a + Math.PI / 8), q = lerp(1 / Math.max(Math.abs(c), Math.abs(s)), 1.05, 0.35);
    return [x, y + c * h * q, s * w * q];
  })), (i) => rows[i]![4], { cap0: IRON_E, cap1: IRON_E });
}

/** 20: where the logs on his shoulder are roped (m ahead of their middle), over his fist. */
export const LOG_ROPE = -0.3;
/** 20: three logs roped together for his right shoulder, as the view sees them (x right, y up, -z ahead), their middle at the origin. */
export function logs(m: RigMesh): void {
  const BARK = plain('#8d6c4c'), RING = plain('#c09a69'), HEART = plain('#dcbb8a');
  const three: [number, number, number, number, number][] = [[-0.056, -0.046, 0.056, -0.52, 0.9], [0.058, -0.05, 0.058, -0.47, 1.06], [0.004, 0.05, 0.055, -0.56, 0.98]];
  for (const [k, [x, y, r, z0, tone]] of three.entries()) {
    m.part('log', 40);
    const at = [z0, z0 + 0.012, z0 + 0.13, z0 + 0.29, z0 + 0.52, z0 + 0.78];
    m.loft(at.map((z, i) => loop(10, (c, s, a) => {
      const q = (i === 0 ? 0.93 : 1) * r * (1 + 0.035 * Math.sin(a * 3 + k * 2 + i) + 0.02 * Math.sin(a * 5 + i * 2));
      return [x + c * q, y + s * q, z];
    })), (i, j) => shade(BARK, tone * ((j * 7 + i * 3 + k) % 5 < 2 ? 0.8 : j % 2 ? 1.08 : 0.96)), { cap0: RING, cap1: RING });
    // The paler heart of the cut end.
    m.part('heart', 30);
    m.loft([[z0 - 0.0035, 0.5], [z0 + 0.004, 0.56]].map(([z, q]) => loop(9, (c, s) => [x + c * r * q!, y + s * r * q!, z!])), () => HEART, { cap0: HEART, cap1: HEART });
  }
  // Two turns of rope round the lot.
  m.part('wrap', 45);
  for (const [z0, n] of [[LOG_ROPE, 3], [0.1, 2]] as const) for (let k = 0; k < n; k++) {
    const z = z0 + (k - (n - 1) / 2) * 0.017;
    m.loft([-0.008, 0, 0.008].map((d, i) => loop(16, (c, s) => {
      // Tight round three circles: as far out that way as the farthest of them.
      const q = Math.max(...three.map(([x, y, r]) => c * x + s * y + r)) + (i === 1 ? 0.012 : 0.003);
      return [c * q, s * q, z + d];
    })), (i) => (i === 1 ? ROPE : shade(ROPE, 0.65)));
  }
}
/** 20: the rope's end he holds the logs by, up through his fist to the turns round them. */
export function logRope(m: RigMesh): void {
  m.part('haft', 50);
  stick(m, [[0, -0.12, 0], [0, -0.1, 0], [0, -0.06, 0], [0, 0.06, 0], [0, 0.13, 0]], [0.008, 0.013, 0.0155, 0.0155, 0.013], 7, (i) => shade(ROPE, i % 2 ? 1.05 : 0.8), { cap0: ROPE, cap1: ROPE });
  wrap(m, -0.062, 0.062, 0.0185, ROPE, 9);
  m.part('knot', 40).ball([0, -0.082, 0], [0.023, 0.017, 0.023], shade(ROPE, 0.85), 4, 7);
}

/** A hazel rod, whipped with cord where the line runs up it, bending a little to its tip. */
export function rod(m: RigMesh): void {
  const at = (y: number): V3 => [ROD_TIP[0] * Math.max(0, y / ROD_TIP[1]) ** 2.2, y, 0.006 * Math.sin(y * 5)];
  const ys = [-0.3, -0.285, -0.1, 0, 0.1, 0.4, 0.8, 1.2, 1.6, 2, ROD_TIP[1]];
  m.part('haft', 50);
  stick(m, ys.map((y) => (Math.abs(y) <= 0.1 ? [0, y, 0] : at(y))), [0.0155, 0.0185, 0.0165, 0.016, 0.0155, 0.0135, 0.0115, 0.0095, 0.0075, 0.0055, 0.0035], 7, (i) => shade(HAZEL, i % 2 ? 1.08 : 0.88), { cap0: shade(ASH, 1.2), cap1: CORD });
  wrap(m, -0.085, 0.085, 0.0183, LEATHER, 8);
  for (const y of [0.34, 0.76, 1.18, 1.6, 2.02]) {
    const [x] = at(y);
    band(m, y, 0.03, lerp(0.0165, 0.0065, y / 2.3), CORD, 7, x);
    m.part('knot', 40).ball([x + lerp(0.016, 0.007, y / 2.3), y, 0], [0.006, 0.009, 0.006], CORD, 3, 5);
  }
}

/** A withy to thread fish on: the handle, a stop knob, and the fork the cord hangs from. */
export function withy(m: RigMesh): void {
  m.part('haft', 50);
  stick(m, [[0, -0.1, 0], [0, -0.06, 0], [0, 0.06, 0], [0.004, 0.1, 0]], [0.013, 0.016, 0.016, 0.012], 7, (i) => shade(HAZEL, [0.7, 0.9, 1, 1.2][i]!), { cap0: shade(ASH, 1.2), cap1: shade(ASH, 1.2) });
  wrap(m, -0.062, 0.062, 0.0188, ROPE, 9);
  m.part('knot', 40).ball([0, -0.1, 0], [0.021, 0.014, 0.021], shade(ROPE, 0.85), 4, 7);
  m.part('haft', 50);
  stick(m, [[0, -0.1, 0], [0, -0.14, 0], [0, -0.19, 0]], [0.004, 0.004, 0.003], 5, () => CORD);
}

/** A brown trout hung by its jaw: the mouth at the origin, the tail 0.36 m below, its back ahead. */
export function trout(m: RigMesh): void {
  const BACK = plain('#43472a'), SIDE = plain('#8c7a40'), BELLY = plain('#d8c894'), FIN = plain('#8a6a34'), SPOT = plain('#3a3420');
  // Down the body: y, half depth, half width, how far the middle sits toward the back.
  const rows: [number, number, number, number][] = [[0, 0.006, 0.006, 0], [-0.012, 0.0165, 0.012, 0.001], [-0.036, 0.026, 0.0185, 0.002], [-0.066, 0.034, 0.0225, 0.001], [-0.105, 0.0395, 0.0245, 0], [-0.15, 0.0385, 0.023, 0], [-0.195, 0.032, 0.0185, 0], [-0.24, 0.0225, 0.0125, 0.001], [-0.28, 0.0145, 0.0075, 0.002], [-0.302, 0.0135, 0.005, 0.002]];
  const N = 12;
  m.part('body', 50);
  m.loft(rows.map(([y, d, w, o]) => loop(N, (c, s) => [o + c * d, y, s * w])), (i, j) => {
    const c = Math.cos((j / N) * Math.PI * 2);
    const base = c > 0.4 ? BACK : c > -0.6 ? SIDE : BELLY;
    return i > 2 && c > -0.1 && (i * 5 + j * 3) % 7 < 2 ? SPOT : i < 3 && c > -0.3 ? shade(base, 0.85) : base;
  }, { cap0: DARK, cap1: FIN });
  for (const s of [-1, 1]) {
    m.part('eye', 40).ball([0.008, -0.026, s * 0.0155], [0.0058, 0.0058, 0.0032], plain('#d8b44a'), 3, 6);
    m.part('eye', 40).ball([0.008, -0.026, s * 0.0178], [0.0032, 0.0032, 0.002], DARK, 3, 5);
    // The gill cover's edge.
    m.part('gill', 40);
    m.tube([[0.02, -0.062, s * 0.0165], [0.002, -0.07, s * 0.0225], [-0.018, -0.063, s * 0.0165]], [0.0022, 0.003, 0.0022], 4, () => shade(SIDE, 0.6));
  }
  // Fins: thin wedges, thick at the root.
  const fin = (pts: [V3, V3, V3], t: number, c: Col): void => {
    m.part('fin', 30);
    const [a, b, d] = pts, side = (p: V3, z: number): V3 => [p[0], p[1], p[2] + z];
    m.quad(side(a, t), side(b, t), b, d, shade(c, 0.8), shade(c, 0.8), c, c);
    m.quad(d, b, side(b, -t), side(a, -t), c, c, shade(c, 0.8), shade(c, 0.8));
    m.quad(side(a, -t), side(b, -t), b, d, shade(c, 0.8), shade(c, 0.8), c, c);
    m.quad(d, b, side(b, t), side(a, t), c, c, shade(c, 0.8), shade(c, 0.8));
  };
  fin([[0.033, -0.125, 0], [0.026, -0.185, 0], [0.064, -0.162, 0]], 0.0025, FIN);
  fin([[0.016, -0.245, 0], [0.012, -0.262, 0], [0.028, -0.264, 0]], 0.002, FIN);
  fin([[-0.022, -0.225, 0], [-0.014, -0.256, 0], [-0.046, -0.256, 0]], 0.002, FIN);
  fin([[0.014, -0.296, 0], [0.002, -0.302, 0], [0.043, -0.362, 0]], 0.0025, FIN);
  fin([[-0.01, -0.296, 0], [0.002, -0.302, 0], [-0.039, -0.362, 0]], 0.0025, FIN);
  for (const s of [-1, 1]) fin([[-0.012, -0.078, s * 0.019], [-0.02, -0.09, s * 0.019], [-0.03, -0.128, s * 0.034]], 0.002, FIN);
}

/** Two of the deer's legs bound together: his fist on the shanks at the origin, the hooves below it, the rest up over his shoulder. */
export function legs(m: RigMesh, hind: boolean): void {
  // y, radius, how far each is off the middle, and how far the joint stands forward.
  const rows: [number, number, number, number][] = [
    [-0.185, 0.0155, 0.019, 0.012], [-0.17, 0.0135, 0.018, 0.007], [-0.14, 0.018, 0.018, 0], [-0.115, 0.0155, 0.016, 0], [-0.07, 0.0118, 0.0105, 0], [-0.03, 0.0102, 0.0082, 0], [0.03, 0.0102, 0.0082, 0], [0.07, 0.0125, 0.0115, 0],
    [0.115, 0.0165, 0.018, 0], [0.165, 0.0225, 0.022, hind ? -0.012 : 0.006], [0.2, 0.0215, 0.023, hind ? -0.01 : 0.004], [0.27, 0.027, 0.028, 0], [0.38, 0.042, 0.041, 0], [0.52, 0.06, 0.055, 0],
  ];
  for (const s of [-1, 1]) {
    const slip = s * 0.012;
    m.part('leg', 60);
    m.loft(rows.map(([y, r, o, f]) => loop(9, (c, n) => [f + c * r * 1.12, y + slip, s * o + n * r])), (i, j) => {
      const c = Math.cos((j / 9) * Math.PI * 2), base = i < 5 ? mix(COAT_D, COAT, i / 6) : COAT;
      return c < -0.5 && i > 7 ? PALE : shade(base, i % 2 ? 1.06 : 0.94);
    }, { cap0: COAT_D, cap1: COAT_D });
    // A cloven hoof: two toes, and the two dew claws behind.
    for (const k of [-1, 1]) {
      m.part('hoof', 35);
      const z = s * 0.019 + k * 0.0078;
      m.loft([[-0.18, 0.012, 0.0066, 0.012], [-0.202, 0.0165, 0.0074, 0.018], [-0.228, 0.0185, 0.0076, 0.024], [-0.243, 0.0125, 0.0058, 0.034]].map(([y, a, b, f]) => loop(7, (c, n) => [f! + c * a!, y! + slip, z + n * b!])), (i) => shade(HOOF, 1.5 - i * 0.2), { cap0: HOOF, cap1: shade(HOOF, 1.6) });
      m.part('hoof', 35).ball([-0.016, -0.152 + slip, z], [0.0065, 0.01, 0.0055], HOOF, 3, 5);
    }
  }
  // The thong round both, over and under his fist.
  for (const y of [-0.075, 0.075]) {
    m.part('wrap', 45);
    for (const d of [-0.009, 0, 0.009]) m.loft([-0.0045, 0, 0.0045].map((e, i) => loop(12, (c, n) => [c * (0.0155 + (i === 1 ? 0.0035 : 0.001)), y + d + e, n * (0.026 + (i === 1 ? 0.0035 : 0.001))])), (i) => (i === 1 ? ROPE : shade(ROPE, 0.65)));
  }
}
const mix = (a: Col, b: Col, t: number): Col => ({ slot: 0, c: mix3(a.c, b.c, Math.min(1, t)) });
