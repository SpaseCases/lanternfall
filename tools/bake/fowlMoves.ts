// 7g: how the hen and the cock move. Feet are placed first and the legs solved onto them; the head goes where it is told
// and the neck is solved to it, so it can hold still over the ground between steps as a bird's does. A moment with
// nothing asked of it is exactly the still the owner approved.
import * as THREE from 'three';
import type { Made } from './farm.ts';
import { aim, ease, flick, lowest, type Move, type Posed } from './farmMoves.ts';
import { curve } from './horseMoves.ts';
import { twoBone } from './quadruped.ts';

type V = THREE.Vector3;
type Q = THREE.Quaternion;
const v3 = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);
const X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1);
const q = (axis: V, deg: number): Q => new THREE.Quaternion().setFromAxisAngle(axis, (deg * Math.PI) / 180);

/** A wing opened all the way, degrees. */
const OPEN = 74;
/** A wing, degrees: lifted from the flank, turned in its own plane so its tip goes outward, beaten up or down once open. */
export interface Wing { open?: number; sweep?: number; beat?: number }
export interface Claw { /** From where it stands, metres. */ at: [number, number, number]; /** Toes down, degrees. */ pitch: number; /** How far it goes with the body instead of the ground, 0 to 1. */ tied?: number }
export interface FowlMoment {
  shift?: [number, number, number]; pitch?: number; roll?: number; yaw?: number; tail?: number; tailYaw?: number;
  /** The head's place from where it is in the still, metres; its own nod, turn and tilt; how far it goes with the body (0 holds over the ground). */
  head?: [number, number, number]; nod?: number; turn?: number; tilt?: number; tied?: number; gape?: number;
  wingL?: Wing; wingR?: Wing; feet?: { l?: Claw; r?: Claw };
}
export function fowlPose(m: Made, o: FowlMoment): Posed & { ms: THREE.Matrix4[] } {
  const J = Object.fromEntries(Object.entries(m.joints!).map(([k, p]) => [k, v3(...p)])) as Record<string, V>, ms: Record<string, THREE.Matrix4> = {};
  const trunk = q(Y, o.yaw ?? 0).multiply(q(X, o.pitch ?? 0)).multiply(q(Z, o.roll ?? 0)), pivot = v3(0, J.thigh_l!.y, J.thigh_l!.z), at = pivot.clone().add(v3(...(o.shift ?? [0, 0, 0])));
  const put = (p: V): V => p.clone().sub(pivot).applyQuaternion(trunk).add(at);
  /** A bone turned about its joint, stretched `long` times along `d` (its rest direction). */
  const bone = (from: V, to: V, r: Q, d?: V, long = 1): THREE.Matrix4 => {
    const k = new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z);
    if (d && Math.abs(long - 1) > 1e-6) { const n = d.clone().normalize(), e = long - 1; k.premultiply(new THREE.Matrix4().set(1 + e * n.x * n.x, e * n.x * n.y, e * n.x * n.z, 0, e * n.y * n.x, 1 + e * n.y * n.y, e * n.y * n.z, 0, e * n.z * n.x, e * n.z * n.y, 1 + e * n.z * n.z, 0, 0, 0, 0, 1)); }
    return k.premultiply(new THREE.Matrix4().makeRotationFromQuaternion(r)).premultiply(new THREE.Matrix4().makeTranslation(to.x, to.y, to.z));
  };
  ms.body = bone(pivot, at, trunk);
  ms.tail = bone(J.tail!, put(J.tail!), trunk.clone().multiply(q(Y, o.tailYaw ?? 0)).multiply(q(X, o.tail ?? 0)));
  for (const s of ['l', 'r'] as const) {
    const k = s === 'l' ? 1 : -1, w = (s === 'l' ? o.wingL : o.wingR) ?? {}, p = v3(k * 0.05, J.wing_l!.y + 0.01, J.wing_l!.z - 0.012), a = (w.open ?? 0) / OPEN, out = p.clone().add(v3(k * -0.004 * a, -(0.049 + 0.6 * (J.neck2!.y - J.neck1!.y - 0.06)) * a, -0.04 * a));
    ms[`wing_${s}`] = bone(p, put(out), trunk.clone().multiply(q(Z, k * ((w.open ?? 0) + (w.beat ?? 0)))).multiply(q(X, -(w.sweep ?? 0))));
    // Opening, it comes out from under the cape, and unfolds: thinner, and longer along its feathers.
    ms[`wing_${s}`]!.multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeScale(1 - 0.5 * a, 1 + 0.2 * a, 1 + 0.85 * a)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
  }
  // The head first, then the neck to it; the neck gives a little in length.
  const tied = o.tied ?? 0, turn = o.turn ?? 0, own = q(Y, turn).multiply(q(X, o.nod ?? 0)).multiply(q(Z, o.tilt ?? 0)), hr = own.clone().slerp(trunk.clone().multiply(own), tied);
  const free = J.head!.clone().add(v3(...(o.head ?? [0, 0, 0]))), hd = free.clone().lerp(put(free), tied), n1 = put(J.neck1!);
  const [a, b] = [J.neck1!.distanceTo(J.neck2!), J.neck2!.distanceTo(J.head!)], d = n1.distanceTo(hd), long = Math.max(1, d / ((a + b) * 0.9955));
  const u0 = J.head!.clone().sub(J.neck1!).normalize(), fwd = J.neck2!.clone().sub(J.neck1!), pole = fwd.addScaledVector(u0, -fwd.dot(u0)).normalize().applyQuaternion(trunk), n2 = twoBone(n1, hd, a * long, b * long, pole).j;
  const side = (t: number): V => X.clone().applyQuaternion(new THREE.Quaternion().slerp(q(Y, turn), t)).applyQuaternion(trunk.clone().slerp(new THREE.Quaternion(), t * (1 - tied)));
  ms.neck1 = bone(J.neck1!, n1, aim(J.neck2!.clone().sub(J.neck1!), n2.clone().sub(n1), side(0.25)), J.neck2!.clone().sub(J.neck1!), long);
  ms.neck2 = bone(J.neck2!, n2, aim(J.head!.clone().sub(J.neck2!), hd.clone().sub(n2), side(0.65)), J.head!.clone().sub(J.neck2!), long);
  ms.head = bone(J.head!, hd, hr);
  const bk = J.beak!.clone().sub(J.head!).applyQuaternion(hr).add(hd);
  ms.beak = bone(J.beak!, bk, hr.clone().multiply(q(X, o.gape ?? 0)));
  let miss = Math.max(0, long - 1.32) * (a + b);
  for (const s of ['l', 'r'] as const) {
    const k = s === 'l' ? 1 : -1, flip = (p: V): V => v3(k * p.x, p.y, p.z), H = flip(J.thigh_l!), K = flip(J.shank_l!), F = flip(J.foot_l!), c = o.feet?.[s], t = c?.tied ?? 0;
    const off = F.clone().add(v3(...(c?.at ?? [0, 0, 0]))), turned = q(X, c?.pitch ?? 0), fr = turned.clone().slerp(trunk.clone().multiply(turned), t), h = put(H), [l1, l2] = [H.distanceTo(K), K.distanceTo(F)], f = off.clone().lerp(put(off), t), r = l1 + l2 - 1e-4, far = h.distanceTo(f);
    miss = Math.max(miss, far - r);
    const u = F.clone().sub(H).normalize(), kn = K.clone().sub(H), hock = twoBone(h, f, l1, l2, kn.addScaledVector(u, -kn.dot(u)).normalize().applyQuaternion(trunk)).j, sd = X.clone().applyQuaternion(trunk);
    ms[`thigh_${s}`] = bone(H, h, aim(K.clone().sub(H), hock.clone().sub(h), sd));
    ms[`shank_${s}`] = bone(K, hock, aim(F.clone().sub(K), f.clone().sub(hock), sd));
    ms[`foot_${s}`] = bone(F, f, fr);
  }
  return { rot: [], pos: [], miss, ms: m.bones.map((n) => ms[n]!) };
}

type FowlMove = Omit<Move, 'at' | 'down'> & { at: (t: number) => FowlMoment; down?: (leg: string, t: number) => boolean };
const TOE = 0.062, HEEL = 0.036, rad = (d: number): number => (d * Math.PI) / 180;
/** One foot's path: flat on the ground going back at the ground's speed, then picked up toes last, folded, and set down flat. */
function step(u0: number, g: { seconds: number; speed: number; duty: number; lift: number; droop: number; centre: number }): { claw: Claw; down: boolean } {
  const u = ((u0 % 1) + 1) % 1, long = g.speed * g.seconds * g.duty;
  if (u < g.duty) return { claw: { at: [0, 0, g.centre + long / 2 - (long * u) / g.duty], pitch: 0 }, down: true };
  const s = (u - g.duty) / (1 - g.duty), v = -g.speed * g.seconds * (1 - g.duty), z0 = -long / 2, z1 = long / 2, s2 = s * s, s3 = s2 * s;
  const z = (2 * s3 - 3 * s2 + 1) * z0 + (s3 - 2 * s2 + s) * v + (-2 * s3 + 3 * s2) * z1 + (s3 - s2) * v;
  const pitch = g.droop * Math.sin(Math.PI * Math.min(1, s / 0.75)) ** 1.2 - 12 * Math.sin(Math.PI * ease(0.7, 1, s));
  const y = g.lift * Math.sin(Math.PI * s) ** 1.5 + (pitch > 0 ? TOE : HEEL) * Math.sin(rad(Math.abs(pitch)));
  return { claw: { at: [0, y, g.centre + z + (pitch > 0 ? TOE * (1 - Math.cos(rad(pitch))) * 0.5 : 0)], pitch }, down: false };
}

export type FowlClip = 'idle' | 'walk' | 'gallop' | 'graze' | 'fall' | 'rear';
export function fowlMoves(m: Made): Record<FowlClip, FowlMove> {
  const b = m.baked, w = 2 * Math.PI, sin = (t: number, k: number, p = 0): number => Math.sin(w * (k * t - p)), some = (on: (b: string) => boolean): number[] => Array.from({ length: b.positions.length / 3 }, (_, i) => i).filter((i) => on(m.bones[b.bones[i * 2]!]!));
  const face = some((x) => x === 'head' || x === 'beak'), WALK = { seconds: 0.6, speed: 0.38, duty: 0.62, lift: 0.007, droop: 17, centre: 0.004 }, RUN = { seconds: 22 / 60, speed: 1.4, duty: 0.27, lift: 0.007, droop: 18, centre: 0.005 };
  /** Where the head is over the walking body: still over the ground for most of a step, then a quick reach forward. */
  const bob = (t: number): number => { const s = (((2 * t + 0.1) % 1) + 1) % 1, go = (WALK.speed * WALK.seconds) / 2, hold = 0.58, back = go * hold; if (s < hold) return back / 2 - go * s; const u = (s - hold) / (1 - hold), v = -go * (1 - hold), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * (-back / 2) + (u3 - 2 * u2 + u) * v + (-2 * u3 + 3 * u2) * (back / 2) + (u3 - u2) * v; };
  const gaitFeet = (g: typeof WALK, t: number): { l: Claw; r: Claw } => ({ l: step(t, g).claw, r: step(t + 0.5, g).claw });
  // The head turns in quick looks with rests between.
  const look = curve([[0, 0], [0.06, 24], [0.28, 24], [0.33, -10], [0.5, -10], [0.55, -34], [0.76, -34], [0.82, 0]], 1), tilt = curve([[0, 0], [0.06, 0], [0.3, 0], [0.34, 14], [0.5, 14], [0.55, 0]], 1);
  // Feeding: down, three pecks with a pause to swallow, up for a look round.
  const down = curve([[0, 0], [0.13, 1], [0.66, 1], [0.8, 0]], 1), jab = (t: number): number => Math.max(...[0.2, 0.33, 0.44, 0.58].map((p) => Math.max(0, 1 - Math.abs(t - p) / 0.04) ** 1.0)), soft = (k: number): number => k * k * (3 - 2 * k);
  const [n1, n2, n3] = ['neck1', 'neck2', 'head'].map((n) => v3(...m.joints![n]!)) as [V, V, V], reach = n1.distanceTo(n2) + n2.distanceTo(n3);
  const peck = (t: number): FowlMoment => {
    const k = down(t), j = soft(jab(t)), o: FowlMoment = { shift: [0, -0.04 * k, -0.012 * k], pitch: (59 + 3 * j) * k, tail: -18 * k, nod: (79 - 5 * j) * k, turn: 16 * flick(t, 0.8, 0.2), head: [0, 0, 0] };
    if (k > 0) {
      // Head height: from the still's down to a beak on the ground (or lifted between pecks).
      const z = 0.058 + 0.8 * (reach - 0.117), high = 0.0015 + 0.032 * (1 - j);
      let y = -0.28;
      for (let i = 0; i < 4; i++) y += high - lowest(b, face, fowlPose(m, { ...o, pitch: 59 + 3 * j, shift: [0, -0.04, -0.012], nod: 79 - 5 * j, head: [0, y, z] }).ms);
      o.head = [0.004 * sin(t, 1) * k, y * k, z * Math.sin((Math.PI / 2) * k) + 0.055 * Math.sin(Math.PI * k)];
    }
    return o;
  };
  // Wings out and beating while it stands tall, then folded with a shake.
  const spread = (t: number): number => ease(0.08, 0.24, t) * (1 - ease(0.74, 0.92, t)), beat = (t: number): number => Math.sin(w * 5 * (t - 0.18)) * ease(0.16, 0.26, t) * (1 - ease(0.72, 0.84, t));
  const flapWing = (t: number): Wing => ({ open: OPEN * spread(t), sweep: 60 * spread(t) ** 2, beat: 24 * beat(t) });
  const end = { head: 0, foot: 0 };
  const roll = curve([[0, 0], [0.12, -4], [0.26, 14], [0.42, 70], [0.52, 88], [0.62, 82], [0.72, 85], [1, 85]]);
  const fall: FowlMove = {
    seconds: 1.15, speed: 0, loop: false, rest: (t) => ease(0.2, 0.36, t),
    at: (t) => {
      const k = ease(0.16, 0.4, t), kick = Math.sin(t * 38) * Math.sin(Math.PI * ease(0.4, 0.85, t)), fl = Math.sin(Math.PI * ease(0.08, 0.62, t)), leg = (top: boolean, p: number): Claw => ({ at: [top ? -0.003 * k : end.foot * k, (0.026 + 0.01 * p * kick) * k, (0.014 + 0.02 * p * kick) * k], pitch: (38 + 14 * p * kick) * k, tied: k });
      return { shift: [-0.05 * Math.sin(rad(Math.min(90, roll(t)))), -0.045 * ease(0.08, 0.34, t), 0], pitch: 8 * ease(0.05, 0.3, t) + 3 * ease(0.36, 0.6, t), roll: roll(t), tied: k, head: [-end.head * ease(0.4, 0.62, t) , -0.012 * k, 0.045 * k], nod: 4 * k, tilt: (Math.atan(end.head / 0.12) * 40 * ease(0.4, 0.62, t)), gape: 9 * k * (1 - 0.6 * ease(0.7, 1, t)), tail: -8 * k, wingL: { open: 46 * fl * (0.6 + 0.4 * Math.sin(t * 44)) }, wingR: { open: 20 * Math.sin(Math.PI * ease(0.04, 0.34, t)) }, feet: { l: leg(true, 1), r: leg(false, -0.6) } };
    },
  };
  const trunk = some((x) => /^(body|wing_r|thigh_r)$/.test(x)), gap = (ids: number[]): number => { const ms = fowlPose(m, fall.at(1)).ms; return lowest(b, ids, ms) - lowest(b, trunk, ms); };
  for (const [k, ids, to] of [['foot', some((x) => x === 'foot_r' || x === 'shank_r'), 0.06], ['head', face, 0.08]] as const) { let a = k === 'foot' ? -0.03 : 0, c = to as number; for (let i = 0; i < 14; i++) { const n = (a + c) / 2; end[k] = k === 'foot' ? -n : n; gap(ids) > 0 ? (a = n) : (c = n); } end[k] = k === 'foot' ? -a : a; }
  return {
    idle: { seconds: 4.4, speed: 0, loop: true, down: () => true, at: (t) => ({ shift: [0.002 * sin(t, 1), -0.004 + 0.0012 * sin(t, 2), 0], roll: 0.8 * sin(t, 1, 0.1), pitch: 1.2 * sin(t, 2, 0.2), turn: look(t), tilt: tilt(t), head: [0.0006 * look(t) * 0.2, -0.004 + 0.002 * sin(t, 2), -0.004], tail: 3 * sin(t, 2, 0.4), tailYaw: 9 * flick(t, 0.84, 0.06) - 9 * flick(t, 0.88, 0.06) }) },
    walk: { ...WALK, loop: true, down: (l, t) => step(l === 'l' ? t : t + 0.5, WALK).down, at: (t) => ({ shift: [0.004 * sin(t, 1, 0.06), -0.0125 + 0.0025 * sin(t, 2, 0.1), 0], pitch: 4 + 1.5 * sin(t, 2, 0.3), roll: 2.2 * sin(t, 1, 0.06), yaw: 2.4 * sin(t, 1, 0.3), head: [0, -0.009, 0.018 + bob(t)], tail: 3 * sin(t, 2, 0.45), feet: gaitFeet(WALK, t) }) },
    gallop: { ...RUN, loop: true, down: (l, t) => step(l === 'l' ? t : t + 0.5, RUN).down, at: (t) => ({ shift: [0.003 * sin(t, 1, 0.1), -0.0168 + 0.0035 * sin(t, 2, 0.35), 0], pitch: 17 + 1.5 * sin(t, 2, 0.2), roll: 3 * sin(t, 1, 0.1), yaw: 3 * sin(t, 1, 0.3), head: [0, -0.034 + 0.003 * sin(t, 2, 0.35), 0.042], nod: 4, tail: -4 + 4 * sin(t, 2, 0.4), wingL: { open: 9 + 3 * sin(t, 2) }, wingR: { open: 9 + 3 * sin(t, 2) }, feet: gaitFeet(RUN, t) }) },
    graze: { seconds: 3.4, speed: 0, loop: true, down: () => true, at: peck },
    rear: { seconds: 2, speed: 0, loop: true, down: () => true, at: (t) => { const k = spread(t), sh = Math.sin(w * 9 * t) * Math.sin(Math.PI * ease(0.86, 1, t)); return { shift: [0, -0.004 - 0.003 * beat(t), 0], pitch: -17 * k, roll: 3 * sh, yaw: 3 * sh, head: [0, 0.012 * k, -0.022 * k], tail: 12 * k, tailYaw: 8 * sh, wingL: flapWing(t), wingR: flapWing(t) }; } },
    fall,
  };
}
