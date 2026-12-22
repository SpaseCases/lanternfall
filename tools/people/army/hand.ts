// Army look study: hands that hold. A fist is built round its handle: the palm lies on it, each
// finger is an arc whose inside touches it, the thumb closes from the other side. So the grip is
// right by construction for any handle thickness, and tools/army-preview.ts --check measures it.
//
// Hand space (both hands): X toward the index finger's side, Y from the wrist to the knuckles, Z
// out of the palm; origin at the wrist joint. The left hand is the mirror image. A handle lies
// across the palm on AXIS, the direction the game's own closed fists give it.

import { add, aim, cross, dot, lerp, mad, mul, norm, put, shade, sub, type Col, type Frame, type V3 } from '../mesh.ts';
import { RIDE, joint, type RigMesh } from './skin.ts';

const D = Math.PI / 180;
/** Palm surface, from the middle of the hand. */
const PALM = 0.0128;
/** The held handle's line: little finger to index, a little forward at the index. */
export const AXIS: V3 = norm([0.988, 0.15, 0]);
const ACROSS: V3 = norm([-0.15, 0.988, 0]);
const FINGER = 0.0093;
/** Where the handle's middle runs, along the hand. */
const U0 = 0.0745;

const side = (s: number): 'l' | 'r' => (s > 0 ? 'l' : 'r');
/** Hand space in the bind pose. `s` 1 = left. */
export function handFrame(s: number): Frame {
  const e = side(s);
  const o = joint(`hand_${e}`);
  const y = norm(sub(joint(`middle_01_${e}`), o));
  const i = sub(joint(`index_01_${e}`), joint(`pinky_01_${e}`));
  const x = norm(mad(i, y, -dot(i, y)));
  // Right hand: X × Y comes out of the palm; the left is its mirror.
  return { o, x, y, z: mul(cross(x, y), s > 0 ? -1 : 1) };
}
/**
 * Where a held thing goes (bind pose): Y up the handle toward the thumb, X toward the knuckles
 * (an axe's edge, a bow's back), Z the third, right-handed. `r` the handle's radius. `aslant`: a
 * thing resting on the open palm, turned that many degrees toward the fingers.
 */
export function gripFrame(s: number, r: number, aslant = 0): Frame {
  const f = handFrame(s), c = Math.cos(aslant * D), n = Math.sin(aslant * D);
  const dir = (v: V3): V3 => norm(sub(put(f, v), f.o));
  const o = put(f, add(mul(ACROSS, aslant ? 0.058 : U0), [-0.004, 0, PALM + r]));
  const y = dir(add(mul(AXIS, c), mul(ACROSS, n))), x = dir(add(mul(ACROSS, c), mul(AXIS, -n)));
  return { o, x, y, z: cross(x, y) };
}

export interface HandLook {
  skin: Col;
  /** Fingertips and nails a shade warmer; gloves stay plain. */
  bare: boolean;
  /** A thicker glove. */
  k?: number;
  /** Plates over the back of the hand and the fingers. */
  plate?: Col;
  /** The thumb folded across the palm, clear of a bowstring. */
  tuck?: boolean;
  /** An open palm under something that lies `aslant` across it, `half` wide each way: the fingers rise past its far side. */
  cup?: { aslant: number; half: number };
  /** Mitten: fingers as one. */
  mitten?: boolean;
}
/**
 * A hand. `r`: the radius of what it holds (0.017 for a hatchet); `open` 0 closed … 1 hanging
 * loose. Returns nothing; the parts ride the hand bone.
 */
export function buildHand(m: RigMesh, s: number, look: HandLook, r: number, open = 0): void {
  const f = handFrame(s);
  const P = (p: V3): V3 => put(f, p);
  const old = m.warp;
  m.warp = (p) => p;
  m.skin = RIDE(`hand_${side(s)}`);
  m.kind = `hand_${side(s)}`;
  const g = look.k ?? 1;
  const c = look.skin;
  const fr = FINGER * g;
  m.part('palm', 62);
  // Flat on the palm's side, round on the back.
  const row = (y: number, w: number, t: number, x0: number, z0 = PALM): V3[] =>
    Array.from({ length: 8 }, (_, j) => {
      const a = (j / 8) * Math.PI * 2 + Math.PI / 8;
      const cx = Math.cos(a), sz = Math.sin(a);
      return P([x0 + Math.sign(cx) * Math.abs(cx) ** 0.7 * w * 1.02, y, sz > 0 ? z0 - 0.0035 * (1 - sz) : z0 - 0.0035 - Math.abs(sz) * t]);
    });
  m.loft([row(-0.016, 0.0235 * g, 0.03 * g, -0.001, 0.0145), row(0.012, 0.028 * g, 0.027 * g, -0.003, 0.0145), row(0.045, 0.0385 * g, 0.024 * g, -0.009), row(0.078, 0.0425 * g, 0.021 * g, -0.0105, 0.011), row(0.099, 0.0405 * g, 0.014 * g, -0.0105, 0.0065)], (i) => shade(c, i === 0 ? 0.92 : 1), { cap1: c });
  // Fingers: from the knuckle over the handle and back to the palm.
  const zc = PALM + r;
  const knuckle: [number, number][] = [[0.0265, 0.0985], [0.0045, 0.0995], [-0.018, 0.096], [-0.0395, 0.089]];
  const long = [0.098, 0.106, 0.099, 0.083];
  const tip = look.bare ? shade(c, [1, 0.92, 0.9]) : c;
  knuckle.forEach(([x, y], i) => {
    const k: V3 = [x, y, 0.0005];
    const pts: V3[] = [];
    if (look.cup) {
      // Flat under the load, then up beside it.
      const q = look.cup, n: V3 = [-Math.sin(q.aslant * D), Math.cos(q.aslant * D), 0];
      let p = k, a = 0.1;
      pts.push(p);
      for (const l of [0.3, 0.25, 0.23, 0.22]) {
        const past = dot(sub(p, [-0.004, 0.058, 0]), n) - q.half - fr;
        a = Math.min(1.15, Math.max(a, 0.1 + Math.max(0, past) / 0.022));
        p = add(p, [0, Math.cos(a) * long[i]! * l, Math.sin(a) * long[i]! * l]);
        pts.push(p);
      }
    } else if (open > 0) {
      // Loose: three bones, each bending on a little further.
      const b = lerp(62, 20, open) * D;
      let p = k, a = b * (0.62 + 0.1 * i);
      pts.push(p);
      for (const q of [0.46, 0.3, 0.24]) {
        p = add(p, [0, Math.cos(a) * long[i]! * q, Math.sin(a) * long[i]! * q]);
        pts.push(p);
        a += b * 0.95;
      }
    } else {
      const R = r + fr + 0.0004;
      const t0 = dot(k, AXIS);
      const u = dot(k, ACROSS) - U0 + (-0.004 * 0.15);
      const at = (th: number): V3 => add(mul(AXIS, t0), add(mul(ACROSS, U0 + Math.cos(th) * R), [0, 0, zc + Math.sin(th) * R]));
      // Leave the knuckle on the line that just touches the finger's circle round the handle.
      const kz = k[2] - zc, d = Math.hypot(u, kz);
      const th0 = Math.atan2(kz, u) + Math.acos(Math.min(1, R / d));
      const lead = Math.sqrt(Math.max(0, d * d - R * R));
      const th1 = Math.min(th0 + (long[i]! - lead) / R, 196 * D);
      pts.push(k);
      // Points on the finger's mid-line; a polygon's middles cut inside its circle, so push the corners out.
      const n = 4;
      const out = 1 / Math.cos((th1 - th0) / (n - 1) / 2);
      for (let q = 0; q < n; q++) {
        const th = lerp(th0, th1, q / (n - 1));
        const p = at(th);
        pts.push(q === 0 || q === n - 1 ? p : (() => { const m0 = add(mul(AXIS, t0), add(mul(ACROSS, U0), [0, 0, zc])); return mad(m0, sub(p, m0), out); })());
      }
    }
    m.part('finger', 62);
    const n = pts.length;
    m.tube(pts.map(P), pts.map((_, q) => fr * [1.12, 1.08, 1.02, 0.96, 0.94, 0.72][q === n - 1 ? 5 : Math.min(q, 4)]!), 5, (q) => (q >= n - 1 ? tip : c), { face: f.x, cap1: tip });
  });
  // Thumb.
  m.part('thumb', 62);
  const tr = 0.0108 * g;
  if (look.cup) m.tube([[0.012, 0.0, 0.002], [0.034, 0.014, 0.006], [0.056, 0.03, 0.014], [0.07, 0.044, 0.024]].map((p) => P(p as V3)), [0.0165 * g, 0.0145 * g, tr, tr * 0.74], 5, (q) => (q === 3 ? tip : c), { face: f.z, cap1: tip });
  else if (look.tuck) m.tube([[0.014, 0.004, 0.004], [0.031, 0.022, 0.012], [0.026, 0.04, 0.023], [0.012, 0.05, 0.027]].map((p) => P(p as V3)), [0.0165 * g, 0.0148 * g, tr, tr * 0.76], 5, (q) => (q === 3 ? tip : c), { face: f.z, cap1: tip });
  else if (open > 0) m.tube([[0.016, 0.004, 0.004], [0.032, 0.03, 0.012], [0.038, 0.062, 0.02], [0.034, 0.088, 0.028]].map((p) => P(p as V3)), [0.0165 * g, 0.0145 * g, tr, tr * 0.72], 5, (q) => (q === 3 ? tip : c), { face: f.z, cap1: tip });
  else {
    const R = r + tr + 0.0006;
    const at = (th: number, t: number, k = 1): V3 => add(mul(AXIS, t), add(mul(ACROSS, U0 + Math.cos(th * D) * R * k), [0, 0, zc + Math.sin(th * D) * R * k]));
    const t1 = 0.0585 * g + 0.001;
    m.tube([[0.012, 0.002, 0.004] as V3, [0.031, 0.026, 0.0105] as V3, at(196, t1 - 0.008, 1.06), at(140, t1, 1.07), at(82, t1 + 0.002, 1.04), at(48, t1 + 0.002)].map(P), [0.0165 * g, 0.0155 * g, 0.0128 * g, tr, tr, tr * 0.74], 5, (q) => (q === 5 ? tip : c), { face: f.x, cap1: tip });
  }
  if (look.plate) {
    // A plate over the back of the hand, and one for each finger's first bone.
    const pl = look.plate;
    m.part('handplate', 30);
    const q = (y: number, w: number, z: number, x0: number): V3[] => [-1, -0.55, 0, 0.55, 1].map((u) => P([x0 + u * w, y, z + 0.011 * u * u]));
    m.loft([q(-0.004, 0.03 * g, -0.0235 * g, -0.003), q(0.04, 0.041 * g, -0.0225 * g, -0.008), q(0.085, 0.0465 * g, -0.0175 * g, -0.0105), q(0.103, 0.044 * g, -0.0115 * g, -0.0105)], (i) => shade(pl, [0.85, 1, 1.04, 0.9][i]!), { closed: false, out: sub(P([0, 0, -1]), P([0, 0, 0])), inner: shade(pl, 0.4) });
  }
  m.warp = old;
}
/** A wrist's frame along the forearm: for cuffs and bracers. */
export const wristFrame = (s: number): Frame => {
  const e = side(s);
  return aim(joint(`hand_${e}`), sub(joint(`hand_${e}`), joint(`lowerarm_${e}`)), handFrame(s).z);
};
