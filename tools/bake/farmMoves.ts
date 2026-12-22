// 7g: how the pig and the sheep move, on `quadruped.ts`'s bones (plus the ears). Hooves are placed first and the legs
// solved onto them, as the horse's are, but from each animal's own standing legs: a moment with nothing asked of it is
// exactly the still the owner approved. Feeding is solved so the mouth meets the ground; the fall ends lying on its side.
import * as THREE from 'three';
import { pushMatrix, type Baked } from './crowdFile.ts';
import type { Made } from './farm.ts';
import { curve } from './horseMoves.ts';
import { BONES, BONE_INDEX as B, hoofAt, LEGS, skinMatrix, twoBone, type BoneName, type Gait, type LegId, type Skeleton } from './quadruped.ts';

type V = THREE.Vector3;
type Q = THREE.Quaternion;
const v3 = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z), rad = (d: number): number => (d * Math.PI) / 180;
const X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1);
const q = (axis: V, deg: number): Q => new THREE.Quaternion().setFromAxisAngle(axis, rad(deg));
export const ease = (a: number, b: number, t: number): number => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
/** A quick there-and-back once at `at`, lasting `long` (both in the clip's own 0..1, wrapping). */
export const flick = (t: number, at: number, long: number): number => { const u = ((((t - at) % 1) + 1) % 1) / long; return u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2; };

/** One hoof: where its toe is, how the hoof is turned, fetlock sink and extra fold of knee or hock (radians). */
export interface Foot { toe: V; turn: Q; sink: number; fold: number }
/** What a moment asks of the animal. Degrees; metres. Down, left and up are positive. */
export interface Moment {
  shift?: [number, number, number]; pitch?: number; roll?: number; yaw?: number;
  /** The hind end's and the chest's own pitch against the trunk. */
  hind?: number; chest?: number;
  neck?: number; /** Down from the neck's root, the head keeping its own angle more than the neck does. */ dip?: number; /** The neck stretched out of its rest, a share of its length. */ reach?: number; neckYaw?: number; head?: number; headYaw?: number; headRoll?: number;
  tail?: number; swish?: number;
  /** Each ear's tip: up, and forward. */
  earL?: [number, number]; earR?: [number, number];
  /** How far the shoulders slide with the fore hooves. */
  follow?: number;
  feet?: Partial<Record<LegId, Foot>>;
}
export interface Posed { rot: Q[]; pos: V[]; /** How far a leg misses its hoof, metres. */ miss: number }

const PARENTS: [BoneName, BoneName][] = [['hind', 'body'], ['chest', 'body'], ['neck1', 'chest'], ['neck2', 'neck1'], ['neck3', 'neck2'], ['head', 'neck3'], ['tail1', 'hind'], ['tail2', 'tail1'], ['tail3', 'tail2'], ['tail4', 'tail3']];
/** The turn that takes a bone's rest direction to its new one, its side axis going from X to `side`. */
export function aim(d0: V, d1: V, side: V): Q {
  const basis = (d: V, s0: V): THREE.Matrix4 => { const u = d.clone().normalize(), s = s0.clone().addScaledVector(u, -s0.dot(u)).normalize(); return new THREE.Matrix4().makeBasis(s, u, u.clone().cross(s)); };
  return new THREE.Quaternion().setFromRotationMatrix(basis(d1, side).multiply(basis(d0, X).invert()));
}
export function pose(m: Made, o: Moment): Posed {
  const sk = m.skeleton!, H = sk.head, rot: Q[] = m.bones.map(() => new THREE.Quaternion()), pos: V[] = m.bones.map((b) => (H[b as BoneName] ?? v3(0, 0, 0)).clone());
  const trunk = q(Y, o.yaw ?? 0).multiply(q(X, o.pitch ?? 0)).multiply(q(Z, o.roll ?? 0));
  rot[B.body] = trunk;
  pos[B.body] = H.body.clone().add(v3(...(o.shift ?? [0, 0, 0])));
  const put = (p: V, from: BoneName): V => p.clone().sub(H[from]).applyQuaternion(rot[B[from]]!).add(pos[B[from]]!);
  const nk = o.neck ?? 0, dip = o.dip ?? 0, ny = o.neckYaw ?? 0, sw = o.swish ?? 0, tl = o.tail ?? 0;
  const own: Partial<Record<BoneName, Q>> = {
    hind: q(X, o.hind ?? 0), chest: q(X, o.chest ?? 0),
    neck1: q(Y, ny * 0.35).multiply(q(X, nk * 0.42 + dip * 0.42)), neck2: q(Y, ny * 0.25).multiply(q(X, nk * 0.25 + dip * 0.3)), neck3: q(Y, ny * 0.2).multiply(q(X, nk * 0.2 + dip * 0.28)),
    head: q(Y, ny * 0.2 + (o.headYaw ?? 0)).multiply(q(X, nk * 0.13 - dip * 0.42 + (o.head ?? 0))).multiply(q(Z, o.headRoll ?? 0)),
    tail1: q(Y, sw * 0.5).multiply(q(X, tl)), tail2: q(Y, sw * 0.3).multiply(q(X, tl * 0.4)), tail3: q(Y, sw * 0.35), tail4: q(Y, sw * 0.35),
  };
  for (const [c, p] of PARENTS) (pos[B[c]] = put(o.reach && /^(neck[23]|head)$/.test(c) ? H[c].clone().lerp(H[p], -o.reach) : H[c], p)), (rot[B[c]] = rot[B[p]]!.clone().multiply(own[c]!));
  // Ears turn about their roots: tip up or down (about the fore-and-aft line), and forward or back.
  m.ears?.forEach((e, i) => {
    const b = BONES.length + i, [up, fore] = (i ? o.earR : o.earL) ?? [0, 0], s = i ? -1 : 1, at = v3(...e);
    pos[b] = put(at, 'head');
    rot[b] = rot[B.head]!.clone().multiply(q(Z, s * up)).multiply(m.upright ? q(X, fore) : q(Y, -s * fore));
  });
  const side = X.clone().applyQuaternion(trunk);
  let miss = 0;
  for (const leg of LEGS) {
    const s = leg[1] as 'l' | 'r', front = leg[0] === 'f', n = (a: string, b: string): BoneName => (front ? a : b) as BoneName;
    const hoof = n(`hoof_f${s}`, `hoof_h${s}`), past = n(`pastern_f${s}`, `pastern_h${s}`), can = n(`cannon_f${s}`, `cannon_h${s}`), mid = n(`forearm_${s}`, `tibia_${s}`), up = n(`humerus_${s}`, `femur_${s}`), on: BoneName = front ? 'chest' : 'hind';
    const ft = o.feet?.[leg] ?? { toe: sk.toe[leg].clone(), turn: new THREE.Quaternion(), sink: 0, fold: 0 };
    const C = H[hoof].clone().sub(sk.toe[leg]).applyQuaternion(ft.turn).add(ft.toe), pr = ft.turn.clone().multiply(q(X, (-ft.sink * 180) / Math.PI)), F = H[past].clone().sub(H[hoof]).applyQuaternion(pr).add(C);
    (rot[B[hoof]] = ft.turn.clone()), (pos[B[hoof]] = C), (rot[B[past]] = pr), (pos[B[past]] = F);
    const A = put(H[up], on);
    if (front) {
      const back = F.clone().sub(put(H[past], on)).applyQuaternion(trunk.clone().invert()).z, want = Math.max(-0.12, Math.min(0.12, back * (o.follow ?? 0))), sc = `scap_${s}` as BoneName;
      A.addScaledVector(Z.clone().applyQuaternion(trunk), want);
      pos[B[sc]] = put(H[sc], on);
      rot[B[sc]] = aim(H[up].clone().sub(H[sc]), A.clone().sub(pos[B[sc]]!), side);
    }
    // The standing leg's own bend at knee or hock, plus the fold; it opens when the hoof is further than that reaches.
    const [a, b, c] = sk.len[leg], ref = H[mid].distanceTo(H[past]), bend = Math.acos(Math.min(1, Math.max(-1, (ref * ref - b * b - c * c) / (2 * b * c)))) + ft.fold, d = A.distanceTo(F);
    let reach = Math.sqrt(b * b + c * c + 2 * b * c * Math.cos(Math.min(2.6, bend)));
    if (d > a + reach - 0.0015) reach = Math.min(b + c - 1e-4, d - a + 0.0015);
    miss = Math.max(miss, d - a - reach);
    // Joints bend to the side they bend to when standing.
    const pole = (j: V, p: V, r: V): V => { const u = r.clone().sub(p).normalize(), k = j.clone().sub(p); return k.addScaledVector(u, -k.dot(u)).applyQuaternion(trunk); };
    const J1 = twoBone(A, F, a, reach, pole(H[mid], H[up], H[past])).j, J2 = twoBone(J1, F, b, c, pole(H[can], H[mid], H[past])).j;
    (rot[B[up]] = aim(H[mid].clone().sub(H[up]), J1.clone().sub(A), side)), (pos[B[up]] = A);
    (rot[B[mid]] = aim(H[can].clone().sub(H[mid]), J2.clone().sub(J1), side)), (pos[B[mid]] = J1);
    (rot[B[can]] = aim(H[past].clone().sub(H[can]), F.clone().sub(J2), side)), (pos[B[can]] = J2);
  }
  return { rot, pos, miss };
}
/** A posed animal's bones as skin matrices. */
export const matrices = (m: Made, p: Posed): THREE.Matrix4[] => m.bones.map((b, i) => skinMatrix(p.rot[i]!, p.pos[i]!, m.skeleton!.head[b as BoneName] ?? v3(...m.ears![i - BONES.length]!)));

// ---------- the movements ----------
export interface Move { seconds: number; speed: number; loop: boolean; at: (t: number) => Moment; /** Which hooves are planted (they may not slide or sink). */ down?: (leg: LegId, t: number) => boolean; /** Metres the body is lifted by at t so the lowest point rests on the ground (0 none, 1 all the way). */ rest?: (t: number) => number }
const blank = { name: '', heave: [], pitch: [], roll: [], nod: [], flex: [], swish: [], drop: 0, neck: 0, tail: 0, follow: 0 } satisfies Partial<Gait>;
type Body = (t: number) => Moment;
/** A gait: hoof paths from `quadruped.ts` (planted hooves move back at exactly the ground speed), the body by its own curves. */
function gait(sk: Skeleton, g: Omit<Gait, keyof typeof blank>, body: Body): Move {
  const full = { ...blank, ...g } as Gait, n = Math.round(g.seconds * 60);
  full.speed = (g.speed * g.seconds) / (n / 60), full.seconds = n / 60;
  return {
    seconds: full.seconds, speed: full.speed, loop: true, down: (l, t) => hoofAt(sk, full, l, t).down,
    at: (t) => ({ ...body(t), feet: Object.fromEntries(LEGS.map((l) => { const h = hoofAt(sk, full, l, t); return [l, { toe: h.toe, turn: q(X, (h.pitch * 180) / Math.PI), sink: h.sink, fold: h.fold }]; })) as Moment['feet'] }),
  };
}
/** Skinned height of the lowest of some vertices. */
export function lowest(b: Baked, ids: number[], ms: THREE.Matrix4[]): number {
  let low = 9;
  for (const i of ids) {
    const x = b.positions[i * 3]!, y = b.positions[i * 3 + 1]!, z = b.positions[i * 3 + 2]!;
    let h = 0;
    for (let k = 0; k < 2; k++) { const w = b.weights[i * 2 + k]! / 255, e = ms[b.bones[i * 2 + k]!]!.elements; if (w) h += w * (e[1]! * x + e[5]! * y + e[9]! * z + e[13]!); }
    if (h < low) low = h;
  }
  return low;
}
/** Bends the neck until the mouth is `high(t)` over the ground. */
function feed(m: Made, body: Body, high: (t: number) => number, by: 'neck' | 'dip', to: number): Body {
  const b = m.baked, ids: number[] = [];
  for (let i = 0; i < b.positions.length / 3; i++) if (b.bones[i * 2] === B.head && b.positions[i * 3 + 2]! > m.skeleton!.muzzle.z - 0.12) ids.push(i);
  return (t) => {
    const o = body(t), at = (n: number): Moment => ({ ...o, [by]: n });
    let a = 0, c: number = to;
    for (let k = 0; k < 18; k++) { const n = (a + c) / 2; lowest(b, ids, matrices(m, pose(m, at(n)))) > high(t) ? (a = n) : (c = n); }
    return at(c);
  };
}

const LAND = {
  walk: { hl: 0, fl: 0.24, hr: 0.5, fr: 0.74 }, trot: { hl: 0, fr: 0.02, hr: 0.5, fl: 0.52 }, run: { hl: 0, hr: 0.1, fl: 0.46, fr: 0.57 },
} as const;
/** The way down: knees give, it tips over and the head follows; the last frame lies still. `lie` is how the legs and head end up. */
function fall(m: Made, o: { seconds: number; sink: number; lie: { neck: number; head: number; roll: number; low: [number, number, number]; high: [number, number, number, number] } }): Move {
  const sk = m.skeleton!, b = m.baked, end = { yaw: 0, ear: 0, fore: 0, hind: 0 }, some = (on: (b: number) => boolean): number[] => Array.from({ length: b.positions.length / 3 }, (_, i) => i).filter((i) => on(b.bones[i * 2]!));
  const { lie } = o, down = curve([[0, 0], [0.12, -0.2], [0.3, -1], [1, -1]]), roll = curve([[0, 0], [0.14, 2], [0.28, 11], [0.36, 30], [0.48, 72], [0.58, lie.roll + 3], [0.67, lie.roll - 2.5], [0.76, lie.roll], [1, lie.roll]]);
  const nk = curve([[0, 0], [0.12, -9], [0.3, 12], [0.5, -10], [0.64, lie.neck], [1, lie.neck]]), flop = curve([[0, 0], [0.42, 0], [0.54, -0.35], [0.68, 1.02], [0.74, 0.9], [0.82, 1], [1, 1]]);
  const move: Move = {
    seconds: o.seconds, speed: 0, loop: false, rest: (t) => ease(0.22, 0.36, t),
    at: (t) => {
      const free = ease(0.22, 0.42, t), kick = Math.sin(Math.PI * ease(0.46, 0.86, t)) * Math.sin(t * 40) * 3.5, r = roll(t);
      const base: Moment = { shift: [-0.9 * sk.head.body.y * Math.sin(rad(Math.min(90, r))) * 0.6, down(t) * o.sink, 0.02 * down(t)], pitch: 7 * ease(0.05, 0.3, t) * (1 - ease(0.4, 0.62, t)), roll: r, neck: nk(t), neckYaw: -end.yaw * flop(t), head: lie.head * ease(0.4, 0.66, t), headYaw: -0.5 * end.yaw * flop(t), swish: 14 * flick(t, 0.5, 0.3), tail: 0, earL: [-18 * flick(t, 0.42, 0.3), 0], earR: m.upright ? [end.ear * ease(0.45, 0.68, t), 0] : [0, -end.ear * ease(0.45, 0.68, t)] };
      const T = q(Y, base.yaw ?? 0).multiply(q(X, base.pitch!)).multiply(q(Z, r)), at = sk.head.body.clone().add(v3(...base.shift!));
      const feet = Object.fromEntries(LEGS.map((l) => {
        // Rolling to its right: the left legs end up on top and sag, the right ones lie along the ground.
        const top = l[1] === 'l', [dy, dz, turn, dx = 0] = top ? lie.high : lie.low, fore = l[0] === 'f' ? 1 : -1, k = free;
        const tuck = o.sink * (1 - ease(0.42, 0.7, t)), sag = top ? dx : -(fore > 0 ? end.fore : end.hind);
        const own = sk.toe[l].clone().add(v3(sag * ease(0.36, 0.62, t), dy + tuck, dz * fore)).sub(sk.head.body).applyQuaternion(T).add(at), stay = sk.toe[l].clone();
        const tq = new THREE.Quaternion().slerp(T.clone().multiply(q(X, turn * (fore > 0 ? 1 : 0.7) + kick * (top ? 1 : 0.5))), k);
        return [l, { toe: stay.lerp(own, k), turn: tq, sink: 0, fold: 0.5 * Math.sin(Math.PI * ease(0.1, 0.6, t)) }];
      })) as Moment['feet'];
      return { ...base, feet };
    },
  };
  // The head comes down until it lies on the ground beside the body, and the ear under it folds away.
  const head = some((x) => x === B.head), ear = some((x) => x === BONES.length + 1), trunk = some((x) => x < B.head), under = (f: boolean): number[] => some((x) => /_[fh]?r$/.test(BONES[x] ?? '') && /cannon|pastern|hoof/.test(BONES[x]!) && /_fr$/.test(BONES[x]!) === f), gap = (ids: number[]): number => { const ms = matrices(m, pose(m, move.at(1))); return lowest(b, ids, ms) - lowest(b, trunk, ms); };
  for (const [k, ids, to] of [['yaw', head, 45], ['ear', ear, 100], ['fore', under(true), 0.16], ['hind', under(false), 0.16]] as const) {
    let a = 0, c: number = to;
    for (let i = 0; i < 14; i++) { const n = (a + c) / 2; end[k] = n; (k !== 'ear' ? gap(ids) > 0 : gap(ids) < 0) ? (a = n) : (c = n); }
    end[k] = k !== 'ear' ? a : c;
  }
  return move;
}

export type FarmClip = 'idle' | 'walk' | 'gallop' | 'graze' | 'fall' | 'trot';
export function pigMoves(m: Made): Record<FarmClip, Move> {
  const sk = m.skeleton!, w = 2 * Math.PI, s = (t: number, k: number, p = 0): number => Math.sin(w * (k * t - p));
  /** A pig's ears nod at the tip with every step. */
  const ears = (a: number): Pick<Moment, 'earL' | 'earR'> => ({ earL: [a, a * 1.2], earR: [a, a * 1.2] });
  return {
    idle: { seconds: 4, speed: 0, loop: true, at: (t) => ({ shift: [0.004 * s(t, 1, 0.2), -0.002 + 0.002 * s(t, 2), 0], roll: 0.5 * s(t, 1, 0.2), chest: 0.5 * s(t, 2, 0.1), neck: 3 * s(t, 1, 0.25) + 1.6 * s(t, 3), neckYaw: 8 * s(t, 1) + 3 * s(t, 2, 0.2), headRoll: 2 * s(t, 1, 0.1), swish: 16 * flick(t, 0.1, 0.12) - 16 * flick(t, 0.17, 0.12) + 14 * flick(t, 0.62, 0.1), tail: 5 * s(t, 2), earL: [-9 * flick(t, 0.3, 0.07) - 7 * flick(t, 0.39, 0.06), 2 * s(t, 1)], earR: [-9 * flick(t, 0.72, 0.07), 2 * s(t, 1, 0.3)] }), down: () => true },
    walk: gait(sk, { seconds: 0.9, speed: 0.8, duty: 0.64, land: LAND.walk, centre: [-0.02, 0.01], lift: [0.12, 0.1], fold: [38, 24], hoofFold: [48, 38], breakover: 16, sink: 3 }, (t) => ({ shift: [0.006 * s(t, 1, 0.12), -0.013 + 0.005 * s(t, 2, 0.05), 0], pitch: 0.7 * s(t, 2, 0.2), roll: 1.6 * s(t, 1, 0.12), yaw: 0.9 * s(t, 1, 0.35), neck: 5 + 3.2 * s(t, 2, 0.3), neckYaw: -1.6 * s(t, 1, 0.35), swish: 12 * s(t, 1, 0.2), follow: 0.5, ...ears(-3 + 5 * s(t, 2, 0.48)) })),
    trot: gait(sk, { seconds: 0.5, speed: 1.8, duty: 0.42, land: LAND.trot, centre: [-0.01, 0.0], lift: [0.17, 0.14], fold: [58, 34], hoofFold: [66, 52], breakover: 20, sink: 4 }, (t) => ({ shift: [0, -0.014 + 0.011 * s(t, 2, 0.32), 0], pitch: 0.8 * s(t, 2, 0.1), roll: 1.2 * s(t, 1, 0.1), neck: 1 + 2.4 * s(t, 2, 0.45), swish: 14 * s(t, 1, 0.2), tail: -5, follow: 0.5, ...ears(-3 + 5 * s(t, 2, 0.55)) })),
    gallop: gait(sk, { seconds: 0.4, speed: 3.5, duty: 0.29, land: LAND.run, centre: [0.0, 0.03], lift: [0.24, 0.24], fold: [78, 42], hoofFold: [70, 58], breakover: 26, sink: 5 }, (t) => ({ shift: [0, -0.02 + 0.02 * s(t, 1, 0.55), 0], pitch: 4.2 * s(t, 1, 0.52), hind: -4 * s(t, 1, 0.3), chest: 2.5 * s(t, 1, 0.3), roll: 1.2 * s(t, 1, 0.3), neck: -1 - 6 * s(t, 1, 0.5), tail: -7, swish: 8 * s(t, 1), follow: 0.5, ...ears(-3 + 7 * s(t, 1, 0.75)) })),
    // Rooting: the snout shoves through the ground in short strokes, forward and up, working from side to side.
    graze: { seconds: 4, speed: 0, loop: true, down: () => true, at: feed(m, (t) => { const push = s(t, 5); return { shift: [0, -0.042, 0.012 + 0.006 * push], pitch: 6.5 + 0.5 * push, chest: 2, head: 4 - 5 * push, neckYaw: 9 * s(t, 1), headYaw: 5 * s(t, 1, 0.1), headRoll: 3 * s(t, 1, 0.2), follow: 0, swish: 15 * flick(t, 0.2, 0.12) - 15 * flick(t, 0.27, 0.12) + 13 * flick(t, 0.75, 0.1), tail: -4, ...ears(-3 + 3 * s(t, 5, 0.2)) }; }, (t) => 0.004 + 0.006 * Math.max(0, s(t, 5, 0.1)), 'neck', 85) },
    fall: fall(m, { seconds: 1.35, sink: 0.16, lie: { neck: -6, head: 0, roll: 88, low: [0.05, 0.06, 26], high: [0.03, 0.02, 22, -0.1] } }),
  };
}
export function sheepMoves(m: Made): Record<FarmClip, Move> {
  const sk = m.skeleton!, w = 2 * Math.PI, s = (t: number, k: number, p = 0): number => Math.sin(w * (k * t - p));
  /** Grazing with one fore hoof behind the other, out of the mouth's way. */
  const step = (l: LegId, z: number): Foot => ({ toe: sk.toe[l].clone().add(v3(0, 0, z)), turn: new THREE.Quaternion(), sink: 0, fold: 0 }), stood = { fl: step('fl', -0.03), fr: step('fr', -0.095) };
  return {
    idle: { seconds: 4, speed: 0, loop: true, down: () => true, at: (t) => ({ shift: [0.003 * s(t, 1, 0.2), -0.002 + 0.002 * s(t, 2), 0], roll: 0.4 * s(t, 1, 0.2), chest: 0.4 * s(t, 2, 0.1), neck: 2.5 * s(t, 1, 0.3) + 1.2 * s(t, 3, 0.1), neckYaw: 13 * curveYaw(t), headRoll: 2 * s(t, 1, 0.1), swish: 9 * flick(t, 0.55, 0.1) - 9 * flick(t, 0.61, 0.1), earL: [-13 * flick(t, 0.22, 0.06) - 10 * flick(t, 0.3, 0.05), 6 * s(t, 1)], earR: [-13 * flick(t, 0.68, 0.06), 6 * s(t, 1, 0.4)] }) },
    walk: gait(sk, { seconds: 0.85, speed: 0.75, duty: 0.63, land: LAND.walk, centre: [-0.02, 0.01], lift: [0.13, 0.11], fold: [42, 26], hoofFold: [52, 40], breakover: 17, sink: 3 }, (t) => ({ shift: [0.005 * s(t, 1, 0.12), -0.012 + 0.005 * s(t, 2, 0.05), 0], pitch: 0.6 * s(t, 2, 0.2), roll: 1.3 * s(t, 1, 0.12), yaw: 0.8 * s(t, 1, 0.35), neck: 6 + 3.5 * s(t, 2, 0.3), neckYaw: -1.2 * s(t, 1, 0.35), swish: 6 * s(t, 1, 0.2), follow: 0.5, earL: [-4 + 3 * s(t, 2, 0.5), 0], earR: [-4 + 3 * s(t, 2, 0.5), 0] })),
    trot: gait(sk, { seconds: 0.46, speed: 1.8, duty: 0.41, land: LAND.trot, centre: [-0.01, 0.0], lift: [0.2, 0.16], fold: [62, 38], hoofFold: [70, 54], breakover: 20, sink: 4 }, (t) => ({ shift: [0, -0.013 + 0.012 * s(t, 2, 0.32), 0], pitch: 0.8 * s(t, 2, 0.1), roll: 1 * s(t, 1, 0.1), neck: 1 + 2.4 * s(t, 2, 0.45), swish: 7 * s(t, 1, 0.2), tail: -4, follow: 0.5, earL: [-6 + 6 * s(t, 2, 0.55), -5], earR: [-6 + 6 * s(t, 2, 0.55), -5] })),
    gallop: gait(sk, { seconds: 0.4, speed: 3.6, duty: 0.27, land: LAND.run, centre: [0.0, 0.03], lift: [0.3, 0.28], fold: [86, 46], hoofFold: [88, 70], breakover: 26, sink: 5 }, (t) => ({ shift: [0, -0.016 + 0.026 * s(t, 1, 0.55), 0], pitch: 5 * s(t, 1, 0.52), hind: -4.5 * s(t, 1, 0.3), chest: 3 * s(t, 1, 0.3), roll: 1 * s(t, 1, 0.3), neck: 3 - 7 * s(t, 1, 0.5), tail: -8, swish: 4 * s(t, 1), follow: 0.5, earL: [-8 + 8 * s(t, 1, 0.75), -12], earR: [-8 + 8 * s(t, 1, 0.75), -12] })),
    // Grazing: the head goes over a small arc of grass, biting and tugging.
    graze: { seconds: 4, speed: 0, loop: true, down: () => true, at: feed(m, (t) => { const tug = s(t, 6); return { shift: [0, -0.03, 0], pitch: 6, chest: 6, reach: 0.45, head: -16 + 3 * tug, neckYaw: 6 * s(t, 1), headYaw: 4 * s(t, 1, 0.12), feet: stood, headRoll: 2 * s(t, 2), swish: 9 * flick(t, 0.4, 0.1) - 9 * flick(t, 0.46, 0.1), earL: [-3 - 11 * flick(t, 0.62, 0.06), 0], earR: [-3 - 11 * flick(t, 0.15, 0.06) - 8 * flick(t, 0.22, 0.05), 0] }; }, (t) => 0.004 + 0.007 * Math.max(0, s(t, 6, 0.1)), 'dip', 125) },
    fall: fall(m, { seconds: 1.25, sink: 0.15, lie: { neck: 4, head: 4, roll: 88, low: [0.04, 0.05, 26], high: [0.02, 0.02, 22, -0.09] } }),
  };
}
/** Looks one way, holds, looks the other way, holds. */
const curveYaw = curve([[0, 0], [0.12, 1], [0.36, 0.9], [0.52, -0.55], [0.8, -0.6]], 1);

/** Every movement as frames, in the crowd's slot order; slots with none of their own show the idle. Bodies of one shape share them: `m` is the shape that lies lowest. */
export function bakeMoves(m: Made, moves: Partial<Record<string, Move>>, slots: readonly string[], solve: (m: Made, o: any) => Posed = pose): { frames: Float32Array; clips: Baked['clips']; miss: Record<string, number> } {
  const frames: number[] = [], made = new Map<string, Baked['clips'][number]>(), miss: Record<string, number> = {}, all = Array.from({ length: m.baked.positions.length / 3 }, (_, i) => i), I = new THREE.Matrix4();
  let start = 0;
  for (const name of slots) {
    const v = moves[name];
    if (!v) continue;
    const count = Math.round(v.seconds * 60);
    miss[name] = 0;
    for (let f = 0; f < count; f++) {
      const t = f / (v.loop ? count : count - 1), p = solve(m, v.at(t)), ms = (m.skeleton ? matrices(m, p) : (p as Posed & { ms: THREE.Matrix4[] }).ms);
      miss[name] = Math.max(miss[name]!, p.miss);
      const k = v.rest?.(t) ?? 0, low = v.rest ? lowest(m.baked, all, ms) : 0, up = low < 0 ? -low : -low * k;
      for (const x of ms) { if (up) x.elements[13]! += up; pushMatrix(frames, x, I); }
    }
    made.set(name, { name, start, count, seconds: count / 60, speed: v.speed });
    start += count;
  }
  const idle = made.get('idle')!;
  return { frames: new Float32Array(frames), miss, clips: slots.map((n) => made.get(n) ?? { ...idle, name: `${n} (idle for now)` }) };
}
