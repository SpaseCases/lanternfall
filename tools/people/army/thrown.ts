// 7g: how the lancer comes off when his horse falls. The horse rolls onto its left side, its back toward +x: he kicks
// out of the stirrups, lets lance and reins go, is thrown clear that way, lands on his left shoulder and rolls onto
// his back. The lance topples to the other side, the left stirrup is flung out from under the horse.

import { add, cross, dot, len, mad, mul, norm, sub, type V3 } from '../mesh.ts';
import { gripFrame } from './hand.ts';
import { chest, dirs, hold, shieldTo } from './moments.ts';
import { carried, grab } from './pose.ts';
import { bones, clip, minv, mm, mp, mv, org, qaxis, qfrom, qinv, qmul, rotOf, sample, slerp, trs, turn, type M, type Pose, type Q } from './rig.ts';
import { HOLD, LANCE } from './weapons.ts';

const D = Math.PI / 180, FPS = 60, G = 9.81;
export const THROWN = { frames: 100, /** He lets go of the lance; his boots are out. */ drop: 8, out: 8, /** How he leaves the saddle, m/s. */ v: [4.4, 1.0, -0.15] as V3, slide: 0.5, side: 30, back: 54 };
export const ease = (a: number, b: number, x: number): number => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const mix = (a: V3, b: V3, u: number): V3 => add(mul(a, 1 - u), mul(b, u));
const copy = (p: Pose): Pose => ({ t: p.t.map((v) => [...v] as V3), r: p.r.map((q) => [...q] as Q) });
/** Joint by joint from one pose to another. */
const blend = (a: Pose, b: Pose, u: number): Pose => ({ t: a.t.map((v, i) => mix(v, b.t[i]!, u)), r: a.r.map((q, i) => slerp(q, b.r[i]!, u)) });
/** Point a leg: thigh, calf and foot, in the way he faces. */
function leg(p: Pose, s: number, thigh: V3, calf: V3, foot: V3): void {
  const e = s > 0 ? 'l' : 'r';
  for (const [bone, next, w] of [[`thigh_${e}`, `calf_${e}`, thigh], [`calf_${e}`, `foot_${e}`, calf], [`foot_${e}`, `ball_${e}`, foot]] as [string, string, V3][]) {
    const b = bones(p);
    turn(p, bone, qfrom(norm(sub(org(b, next), org(b, bone))), norm([w[0] * s, w[1], w[2]])));
  }
}
/** An empty arm: upper arm and forearm. */
function arm(p: Pose, s: number, upper: V3, fore: V3): void {
  const e = s > 0 ? 'l' : 'r';
  for (const [bone, next, w] of [[`upperarm_${e}`, `lowerarm_${e}`, upper], [`lowerarm_${e}`, `hand_${e}`, fore]] as [string, string, V3][]) {
    const b = bones(p);
    turn(p, bone, qfrom(norm(sub(org(b, next), org(b, bone))), norm([w[0] * s, w[1], w[2]])));
  }
}

export interface Off { pose: Pose; /** His own space to the world. */ at: M; lance: M }
/** `P0`: how he sat; `seat`: his own space to the world on the saddle, per frame; `low`: his lowest point with a pose placed. */
export function thrown(P0: Pose, seat: M[], low: (p: Pose, at: M) => number): Off[] {
  const N = THROWN.frames, S = (i: number): M => seat[Math.min(seat.length - 1, i)]!;
  const slip = copy(P0), out = copy(P0), kick = copy(P0), land = copy(P0), lie = sample('Death01', clip('Death01').seconds - 1e-4);
  for (const s of [1, -1]) {
    // Back out of the stirrups along the sole first, then the legs away from the horse, and only then together.
    leg(slip, s, [0.76, -0.4, 0.8], [-0.08, -1, -0.62], [0.2, -0.12, 1]);
    leg(out, s, [0.76, -0.34, 0.66], [0.12, -0.8, -0.8], [0.2, -0.4, 0.8]);
  }
  leg(kick, 1, [0.95, -0.06, 0.4], [0.62, -0.7, -0.3], [0.4, -0.5, 0.75]);
  leg(kick, -1, [0.85, -0.3, 0.55], [0.35, -0.75, -0.55], [0.3, -0.5, 0.75]);
  for (const b of ['spine_01', 'spine_02', 'neck_01']) turn(kick, b, qaxis([1, 0, 0], 8 * D));
  // The lance pushed out to his right, its point away from the horse.
  const at0 = bones(P0), up = mv(carried(at0, 'hand_r'), gripFrame(-1, HOLD.lance).y)[1] > 0.6;
  for (const [p, u] of [[slip, 0.5], [out, 1]] as const) hold(p, -1, add(org(at0, 'upperarm_r'), up ? [-0.42 - 0.06 * u, -0.34 + 0.2 * u, 0.24] : [-0.1 - 0.26 * u, -0.26 + 0.04 * u, 0.05 + 0.15 * u]), norm(up ? [-0.03 - 0.09 * u, 1, 0.06 - 0.08 * u] : [-0.22 * u, 0.02 * u, 1]), HOLD.lance, [-0.65, -0.6, -0.5], undefined, 0, 40);
  arm(kick, -1, [0.85, 0.3, 0.35], [0.5, 0.75, 0.4]);
  leg(land, 1, [0.12, -0.35, 0.85], [0.02, -0.7, -0.7], [0.05, -0.6, 0.75]);
  leg(land, -1, [0.3, -0.75, 0.55], [0.1, -0.85, -0.45], [0.05, -0.6, 0.75]);
  arm(land, -1, [0.5, -0.2, 0.8], [0.1, 0.1, 1]);
  for (const p of [kick, land]) { const b = bones(p), d = dirs(b); shieldTo(p, chest(b, [0.36, 1.42, 0.42]), d([0.7, -0.6, 0]), d([1, 0.1, 0.25])); }
  turn(land, 'neck_01', qaxis([0, 0, 1], 14 * D));
  // On his back: the shield arm out on the ground, face down, as the arm turns when it falls open.
  shieldTo(lie, [0.7, 0.165, -0.86], [1, 0.2, -0.3], [-0.3, -1, 0]);
  const keys: [number, Pose][] = [[0, P0], [1, P0], [5, slip], [THROWN.out, out], [14, kick], [27, kick], [THROWN.side + 7, land], [THROWN.back, lie]];
  const keyed = (i: number): Pose => { let k = 0; while (k + 1 < keys.length && keys[k + 1]![0] <= i) k++; const a = keys[k]!, b = keys[k + 1]; return b ? blend(a[1], b[1], ease(a[0], b[0], i)) : copy(a[1]); };
  // A lowered lance is three metres of leverage: joint by joint its tip would jerk half a metre a frame. So its own way
  // out is drawn first, from where he held it to where he lets go, and the arm follows it.
  const g = gripFrame(-1, HOLD.lance), grip = (p: Pose): { o: V3; q: Q; e: V3 } => { const b = bones(p), m = carried(b, 'hand_r'); return { o: mp(m, g.o), q: rotOf(m), e: norm(sub(org(b, 'lowerarm_r'), org(b, 'upperarm_r'))) }; }, A = grip(P0), B = grip(out);
  const poseAt = (i: number): Pose => {
    const p = keyed(i);
    if (up || i < 1 || i > THROWN.drop) return p;
    const u = ease(0, THROWN.drop, i), R = trs([0, 0, 0], slerp(A.q, B.q, u));
    grab(p, -1, mix(A.o, B.o, u), mv(R, g.y), mv(R, g.x), HOLD.lance, norm(mix(A.e, B.e, u)));
    return p;
  };
  const hipRot = (p: Pose): Q => rotOf(bones(p).get('pelvis')!), sit = hipRot(P0);
  const side = qmul(qaxis([1, 0, 0], -8 * D), qmul(qaxis([0, 0, 1], -90 * D), sit)), back = qmul(qaxis([0, 1, 0], -82 * D), hipRot(lie));
  const turnAt = (i: number): Q => {
    const on = qmul(rotOf(S(i)), sit), a = slerp(on, side, ease(THROWN.out, THROWN.side, i));
    return i <= THROWN.side ? a : slerp(side, back, ease(THROWN.side, THROWN.back, i));
  };
  const hip0 = org(bones(P0), 'pelvis'), from = mp(S(THROWN.out), hip0), o: Off[] = [];
  let hit = -1, x = 0, z = 0;
  for (let i = 0; i < N; i++) {
    const p = poseAt(i), q = turnAt(i), hip = org(bones(p), 'pelvis'), t = (i - THROWN.out) / FPS;
    let c = mp(S(i), hip0);
    if (i > THROWN.out - 2) {
      const free: V3 = [from[0] + THROWN.v[0] * t, from[1] + THROWN.v[1] * t - (G / 2) * t * t, from[2] + THROWN.v[2] * t];
      c = mix(c, free, ease(THROWN.out - 2, THROWN.out + 6, i));
    }
    if (hit >= 0) { const s = (i - hit) / FPS, tau = THROWN.slide / THROWN.v[0]; c = [x + THROWN.slide * (1 - Math.exp(-s / tau)), c[1], z + THROWN.v[2] * tau * (1 - Math.exp(-s / tau))]; }
    const R = qmul(q, qinv(hipRot(p))), put = (v: V3): M => mm(trs(v, R), [1, 0, 0, -hip[0], 0, 1, 0, -hip[1], 0, 0, 1, -hip[2]]);
    let at = put(c);
    const l = i > THROWN.out ? low(p, at) : 1;
    if (l < 0) { if (hit < 0) { hit = i; x = c[0]; z = c[2]; } at = put([c[0], c[1] - l, c[2]]); }
    o.push({ pose: p, at, lance: at });
  }
  dropped(o);
  return o;
}
/** The lance let go: a rod under gravity, resting on its hand guard and its tip. */
function dropped(o: Off[]): void {
  const g = gripFrame(-1, HOLD.lance), held = (i: number): M => mm(o[i]!.at, carried(bones(o[i]!.pose), 'hand_r')), E = [LANCE.butt, LANCE.tip] as const, L = E[1] - E[0], guard = (0.12 - E[0]) / L;
  const at = (m: M, y: number): V3 => mp(m, mad(g.o, g.y, y)), k = THROWN.drop;
  for (let i = 0; i <= k; i++) o[i]!.lance = held(i);
  let a = at(held(k), E[0]), b = at(held(k), E[1]), X = mv(held(k), g.x);
  const stands = norm(sub(b, a))[1] > 0.6, h = 1 / 240;
  // Thrown away from the horse, an upright one tip first.
  let va: V3 = stands ? [-0.5, 0, 0] : [-1.3, 0.2, 0.1], vb: V3 = stands ? [-1.9, 0, -0.25] : [-1.1, 0.35, 0.1];
  for (let i = k + 1; i < o.length; i++) {
    for (let s = 0; s < 4; s++) {
      const a0 = a, b0 = b;
      va = add(va, [0, -G * h, 0]); vb = add(vb, [0, -G * h, 0]);
      a = mad(a, va, h); b = mad(b, vb, h);
      let touchA = false, touchB = false;
      for (let q = 0; q < 6; q++) {
        const d = sub(b, a), e = (len(d) - L) / (2 * len(d));
        a = mad(a, d, e); b = mad(b, d, -e);
        if (a[1] < 0.024) { a = [a[0], 0.024, a[2]]; touchA = true; }
        if (b[1] < 0.02) { b = [b[0], 0.02, b[2]]; touchB = true; }
        const mid = a[1] * (1 - guard) + b[1] * guard;
        if (mid < 0.085) { const u = 0.085 - mid, w = (1 - guard) ** 2 + guard ** 2; a = add(a, [0, (u * (1 - guard)) / w, 0]); b = add(b, [0, (u * guard) / w, 0]); touchA = true; }
      }
      const drag = (v: V3, on: boolean): V3 => (on ? [v[0] * 0.95, v[1] * 0.6, v[2] * 0.95] : v);
      va = drag(mul(sub(a, a0), 1 / h), touchA); vb = drag(mul(sub(b, b0), 1 / h), touchB);
    }
    // Rolling so that the pennon ends flat on the grass.
    const y = norm(sub(b, a)), flat = norm(cross([0, 1, 0], Math.abs(y[1]) > 0.98 ? [0, 0, 1] : y)), want = dot(flat, X) < 0 ? mul(flat, -1) : flat, u = 0.12 * ease(k, k + 20, i);
    X = add(mul(X, 1 - u), mul(want, u));
    X = norm(mad(X, y, -dot(X, y)));
    const Z = cross(X, y), Rw: M = [X[0], y[0], Z[0], 0, X[1], y[1], Z[1], 0, X[2], y[2], Z[2], 0], Rb: M = [g.x[0], g.y[0], g.z[0], 0, g.x[1], g.y[1], g.z[1], 0, g.x[2], g.y[2], g.z[2], 0];
    const T = mm(Rw, minv(Rb)), c = sub(mad(a, y, -E[0]), mv(T, g.o));
    o[i]!.lance = [T[0]!, T[1]!, T[2]!, c[0], T[4]!, T[5]!, T[6]!, c[1], T[8]!, T[9]!, T[10]!, c[2]];
  }
}
