// 7g: the four-legged skeleton and its motions, made in code (no clips from anywhere).
//
// One skeleton for every animal, with proportions from a `Build` (the horse is all ones). Every
// bone's bind rotation is the identity in model space, so a bone is just its head joint, and its
// skin matrix is [R | P - R·head]. Model space: +Z forward, +Y up, +X the animal's left; metres,
// hooves on y = 0.
//
// Motions are written as hoof paths first, then solved (game-design holds.md: pose the contact,
// solve the limb onto it):
//   - each hoof's toe is planted on the ground for its stance and moves back at exactly the gait's
//     speed (the clip is played in place), so feet can't slide at the clip's own speed;
//   - in swing the toe follows a Hermite arc that leaves and lands at ground speed;
//   - the hoof's pitch (breakover, fold), the knee and hock fold come from per-gait curves;
//   - two two-bone IK solves per leg place the elbow and knee (front) or stifle and hock (hind).

import * as THREE from 'three';

export type V = THREE.Vector3;
const v3 = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);
const X = v3(1, 0, 0);
const rotX = (a: number): THREE.Quaternion => new THREE.Quaternion().setFromAxisAngle(X, a);
const rad = (d: number): number => (d * Math.PI) / 180;

// ---------- proportions ----------

/** Proportions relative to the courser (1 = the horse). */
export interface Build {
  /** Overall size (the horse's withers 1.55 m). */
  size: number;
  /** Leg length below the body. */
  leg: number;
  /** Neck length. */
  neck: number;
  /** Body length (shoulder to buttock). */
  length: number;
  /** Barrel width and depth. */
  girth: number;
  /** Head length. */
  head: number;
  /** Neck carriage: degrees the neck leans forward from upright (the courser 52). */
  neckLean: number;
}

export const HORSE_BUILD: Build = { size: 1, leg: 1, neck: 1, length: 1, girth: 1, head: 1, neckLean: 52 };

export type LegId = 'fl' | 'fr' | 'hl' | 'hr';
export const LEGS: LegId[] = ['fl', 'fr', 'hl', 'hr'];
const isFront = (l: LegId): boolean => l[0] === 'f';

type Side = 'l' | 'r';
export type BoneName =
  | 'body' | 'hind' | 'chest' | 'neck1' | 'neck2' | 'neck3' | 'head' | 'tail1' | 'tail2' | 'tail3' | 'tail4'
  | `scap_${Side}` | `humerus_${Side}` | `forearm_${Side}` | `cannon_f${Side}` | `pastern_f${Side}` | `hoof_f${Side}`
  | `femur_${Side}` | `tibia_${Side}` | `cannon_h${Side}` | `pastern_h${Side}` | `hoof_h${Side}`;
/** Bone names in order; the order is the bone index in the baked file. */
export const BONES: readonly BoneName[] = [
  'body', 'hind', 'chest', 'neck1', 'neck2', 'neck3', 'head', 'tail1', 'tail2', 'tail3', 'tail4',
  ...(['l', 'r'] as const).flatMap((s) => [`scap_${s}`, `humerus_${s}`, `forearm_${s}`, `cannon_f${s}`, `pastern_f${s}`, `hoof_f${s}`] as const),
  ...(['l', 'r'] as const).flatMap((s) => [`femur_${s}`, `tibia_${s}`, `cannon_h${s}`, `pastern_h${s}`, `hoof_h${s}`] as const),
];
export const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;

const PARENT: Partial<Record<BoneName, BoneName>> = {
  hind: 'body', chest: 'body', neck1: 'chest', neck2: 'neck1', neck3: 'neck2', head: 'neck3',
  tail1: 'hind', tail2: 'tail1', tail3: 'tail2', tail4: 'tail3',
};

/** The bind skeleton: every joint the body and the motions use, in model space. */
export interface Skeleton {
  build: Build;
  /** Head joint of each bone. */
  head: Record<BoneName, V>;
  /** Points that aren't bone heads: the muzzle tip, the tail's end, each hoof's toe and heel. */
  muzzle: V;
  tailEnd: V;
  toe: Record<LegId, V>;
  heel: Record<LegId, V>;
  /** Segment lengths per leg: [upper, middle, cannon] (front: humerus, forearm, cannon; hind: femur, tibia, cannon). */
  len: Record<LegId, [number, number, number]>;
  withers: number;
}

/**
 * The skeleton for a build. Numbers are the courser's (metres, withers 1.55), scaled by the build.
 * Leg joints are scaled by `leg` from the ground up; the body rides on top of the legs.
 */
export function skeleton(b: Build = HORSE_BUILD): Skeleton {
  const L = b.leg;
  const lift = 1.12 * (L - 1); // how much higher the body sits when the legs are longer
  const z = b.length;
  const w = b.girth;
  const head = {} as Record<BoneName, V>;
  const set = (n: BoneName, x: number, y: number, zz: number): void => void (head[n] = v3(x, y, zz).multiplyScalar(b.size));
  set('body', 0, 1.22 + lift, -0.05 * z);
  set('hind', 0, 1.3 + lift, -0.42 * z);
  set('chest', 0, 1.28 + lift, 0.32 * z);
  // Neck: from its base on the chest, leaning forward by neckLean, in three equal bones.
  const nb = v3(0, 1.36 + lift, 0.6 * z);
  const nl = 0.74 * b.neck;
  const lean = rad(b.neckLean);
  const nd = v3(0, Math.cos(lean), Math.sin(lean));
  // A slight arch: the middle of the neck sits a little forward of the straight line.
  const arch = v3(0, -Math.sin(lean), Math.cos(lean)).multiplyScalar(0.035 * b.neck);
  set('neck1', nb.x, nb.y, nb.z);
  const n2 = nb.clone().addScaledVector(nd, nl / 3).add(arch);
  const n3 = nb.clone().addScaledVector(nd, (2 * nl) / 3).add(arch);
  const poll = nb.clone().addScaledVector(nd, nl);
  set('neck2', n2.x, n2.y, n2.z);
  set('neck3', n3.x, n3.y, n3.z);
  set('head', poll.x, poll.y + 0.02, poll.z);
  // Head points down and forward about 52° from upright.
  const hl = 0.6 * b.head;
  const muzzle = v3(0, poll.y + 0.02 - hl * Math.cos(rad(52)), poll.z + hl * Math.sin(rad(52))).multiplyScalar(b.size);
  // Tail: set on the croup, falling to the hocks.
  set('tail1', 0, 1.46 + lift, -0.86 * z);
  set('tail2', 0, 1.38 + lift, -0.95 * z);
  set('tail3', 0, 1.14 + lift, -0.99 * z);
  set('tail4', 0, 0.88 + lift * 0.7, -1.0 * z);
  const tailEnd = v3(0, 0.56 + lift * 0.5, -0.99 * z).multiplyScalar(b.size);
  const toe = {} as Record<LegId, V>;
  const heel = {} as Record<LegId, V>;
  const len = {} as Record<LegId, [number, number, number]>;
  for (const s of ['l', 'r'] as const) {
    const sx = s === 'l' ? 1 : -1;
    // Front: scapula top on the withers, shoulder point, elbow, knee (carpus), fetlock, coronet.
    set(`scap_${s}`, sx * 0.15 * w, 1.44 + lift, 0.4 * z);
    set(`humerus_${s}`, sx * 0.19 * w, 1.12 + lift, 0.66 * z);
    set(`forearm_${s}`, sx * 0.2 * w, 0.86 * L, 0.45 * z);
    set(`cannon_f${s}`, sx * 0.19 * w, 0.48 * L, 0.5 * z);
    set(`pastern_f${s}`, sx * 0.19 * w, 0.162 * L, 0.5 * z);
    set(`hoof_f${s}`, sx * 0.19 * w, 0.08 * L, 0.557 * z);
    toe[`f${s}`] = v3(sx * 0.19 * w, 0, 0.627 * z).multiplyScalar(b.size);
    heel[`f${s}`] = v3(sx * 0.19 * w, 0, 0.52 * z).multiplyScalar(b.size);
    // Hind: hip joint, stifle, hock, fetlock, coronet.
    set(`femur_${s}`, sx * 0.2 * w, 1.2 + lift, -0.58 * z);
    set(`tibia_${s}`, sx * 0.22 * w, 0.9 * L, -0.36 * z);
    set(`cannon_h${s}`, sx * 0.18 * w, 0.56 * L, -0.72 * z);
    set(`pastern_h${s}`, sx * 0.18 * w, 0.162 * L, -0.7 * z);
    set(`hoof_h${s}`, sx * 0.18 * w, 0.08 * L, -0.643 * z);
    toe[`h${s}`] = v3(sx * 0.18 * w, 0, -0.573 * z).multiplyScalar(b.size);
    heel[`h${s}`] = v3(sx * 0.18 * w, 0, -0.68 * z).multiplyScalar(b.size);
  }
  const d = (a: BoneName, c: BoneName): number => head[a].distanceTo(head[c]);
  for (const s of ['l', 'r'] as const) {
    len[`f${s}`] = [d(`humerus_${s}`, `forearm_${s}`), d(`forearm_${s}`, `cannon_f${s}`), d(`cannon_f${s}`, `pastern_f${s}`)];
    len[`h${s}`] = [d(`femur_${s}`, `tibia_${s}`), d(`tibia_${s}`, `cannon_h${s}`), d(`cannon_h${s}`, `pastern_h${s}`)];
  }
  return { build: b, head, muzzle, tailEnd, toe, heel, len, withers: 1.55 * b.size };
}

// ---------- gaits ----------

/** One motion. Phases are fractions of the cycle; angles in degrees. */
export interface Gait {
  name: string;
  /** Cycle length, seconds. */
  seconds: number;
  /** Ground speed at rate 1, m/s (0: stands still). */
  speed: number;
  /** Fraction of the cycle each hoof is down. */
  duty: number;
  /** When each hoof lands. */
  land: Record<LegId, number>;
  /** Where each stance is centred along z, relative to the toe's bind place (m), front and hind. */
  centre: [number, number];
  /** Peak toe lift in swing (m), front and hind. */
  lift: [number, number];
  /** Peak knee fold (front) and extra hock fold (hind) in swing. */
  fold: [number, number];
  /** Peak hoof fold in swing (front, hind); heel lift at breakover. */
  hoofFold: [number, number];
  breakover: number;
  /** Fetlock sink at mid-stance (pastern flattens). */
  sink: number;
  /** Body: heave (m) and pitch (°) as harmonics: [amplitude, phase, harmonic]. */
  heave: [number, number, number][];
  pitch: [number, number, number][];
  roll: [number, number, number][];
  /** Body height offset (m). */
  drop: number;
  /** Neck pitch: base (°, + = head up) and harmonics. */
  neck: number;
  nod: [number, number, number][];
  /** Spine: hind and chest flex harmonics (°). */
  flex: [number, number, number][];
  /** How far the shoulder joint follows the fetlock forward and back (0..1; the scapula turns). */
  follow: number;
  /** Tail lift (°, + = up) and swish harmonics (° about y). */
  tail: number;
  swish: [number, number, number][];
}

const harm = (t: number, hs: [number, number, number][]): number => hs.reduce((s, [a, p, k]) => s + a * Math.sin(2 * Math.PI * (k * t - p)), 0);

export const GAITS: Record<string, Gait> = {
  idle: {
    name: 'idle', seconds: 4, speed: 0, duty: 1,
    land: { fl: 0, fr: 0, hl: 0, hr: 0 }, centre: [0, 0], lift: [0, 0], fold: [0, 0], hoofFold: [0, 0], breakover: 0, sink: 0,
    heave: [[0.006, 0, 1]], pitch: [[0.4, 0.2, 1]], roll: [[0.5, 0, 1]], drop: 0,
    neck: -4, nod: [[3, 0.1, 1], [1.2, 0.4, 2]], flex: [[0.4, 0, 1]], follow: 0.4,
    tail: -2, swish: [[9, 0.3, 1], [4, 0.1, 3]],
  },
  // Four-beat lateral walk: hind left, fore left, hind right, fore right; each hoof down 62%.
  walk: {
    name: 'walk', seconds: 1.0, speed: 1.5, duty: 0.62,
    land: { hl: 0, fl: 0.25, hr: 0.5, fr: 0.75 }, centre: [-0.05, 0.0], lift: [0.11, 0.09], fold: [55, 35], hoofFold: [70, 55], breakover: 28, sink: 6,
    heave: [[0.014, 0.05, 2]], pitch: [[0.8, 0.2, 2]], roll: [[1.4, 0.1, 1]], drop: -0.03,
    neck: -3, nod: [[4.5, 0.32, 2]], flex: [[0.8, 0.1, 2]], follow: 0.55,
    tail: 0, swish: [[5, 0.2, 1]],
  },
  // Transverse gallop on the right lead: hind left, hind right, fore left, fore right, then a moment
  // in the air; each hoof down 33%.
  gallop: {
    name: 'gallop', seconds: 0.46, speed: 8, duty: 0.28,
    land: { hl: 0, hr: 0.11, fl: 0.36, fr: 0.48 }, centre: [0.03, -0.02], lift: [0.36, 0.3], fold: [105, 55], hoofFold: [115, 95], breakover: 35, sink: 18,
    heave: [[0.05, 0.12, 1]], pitch: [[4.5, 0.05, 1]], roll: [[1.2, 0.3, 1]], drop: -0.1,
    neck: 6, nod: [[9, 0.12, 1]], flex: [[5, 0.25, 1]], follow: 0.55,
    tail: 18, swish: [[4, 0.1, 1]],
  },
};

// ---------- solving ----------

/** World pose of every bone at one moment: rotation and head position. */
export interface PoseOut {
  rot: THREE.Quaternion[];
  pos: V[];
  /** Diagnostics for the checks. */
  stretched: LegId[];
  toe: Record<LegId, V>;
  down: Record<LegId, boolean>;
}

/**
 * Two-bone IK: the joint between A and T with segment lengths a, b, bent toward `pole`.
 * Returns the joint and whether T was out of reach (then the chain points straight at T).
 */
export function twoBone(A: V, T: V, a: number, b: number, pole: V): { j: V; out: boolean } {
  const d = T.clone().sub(A);
  let dl = d.length();
  const out = dl > a + b - 1e-6 || dl < Math.abs(a - b) + 1e-6;
  dl = Math.min(a + b - 1e-6, Math.max(Math.abs(a - b) + 1e-6, dl));
  const dir = d.normalize();
  const x = (a * a - b * b + dl * dl) / (2 * dl);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  const up = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return { j: A.clone().addScaledVector(dir, x).addScaledVector(up, h), out };
}

/** Rotation taking a bone's bind direction to its new one, keeping its side axis (X) as level as it can. */
function aim(d0: V, d1: V, side: V): THREE.Quaternion {
  const basis = (d: V): THREE.Matrix4 => {
    const s = side.clone().addScaledVector(d, -side.dot(d)).normalize();
    const u = d.clone().cross(s).normalize();
    return new THREE.Matrix4().makeBasis(s, d, u);
  };
  const m = basis(d1.clone().normalize()).multiply(basis(d0.clone().normalize()).invert());
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** 0 → 1 → 0 bump peaking at `peak`, zero at both ends with zero slope. */
function bump(s: number, peak: number): number {
  if (s <= 0 || s >= 1) return 0;
  return s < peak ? smooth(s / peak) : smooth((1 - s) / (1 - peak));
}

/** Where a leg is in its cycle at t (0..1): stance progress or swing progress. */
function legPhase(g: Gait, leg: LegId, t: number): { down: boolean; s: number } {
  const p = (((t - g.land[leg]) % 1) + 1) % 1;
  return p < g.duty ? { down: true, s: p / g.duty } : { down: false, s: (p - g.duty) / (1 - g.duty) };
}

/** The toe's place and the hoof's pitch for a leg at t, in model space (the clip runs in place). */
export function hoofAt(sk: Skeleton, g: Gait, leg: LegId, t: number): { toe: V; pitch: number; sink: number; fold: number; down: boolean } {
  const base = sk.toe[leg];
  if (g.duty >= 1) return { toe: base.clone(), pitch: 0, sink: 0, fold: 0, down: true };
  const front = isFront(leg);
  const T = g.seconds;
  const stanceLen = g.speed * g.duty * T;
  const zc = base.z + g.centre[front ? 0 : 1] * sk.build.size;
  const zLand = zc + stanceLen / 2;
  const zOff = zc - stanceLen / 2;
  const { down, s } = legPhase(g, leg, t);
  if (down) {
    // Planted: the toe moves back at exactly the ground speed.
    const toe = v3(base.x, 0, zLand - stanceLen * s);
    // Breakover in the last quarter: the heel lifts, the toe stays.
    const pitch = rad(g.breakover) * smooth((s - 0.72) / 0.28);
    const sink = rad(g.sink) * Math.sin(Math.PI * s) ** 1.5;
    return { toe, pitch, sink, fold: 0, down };
  }
  // Swing: a Hermite arc from lift-off to landing, leaving and arriving at ground speed (backward
  // in model space), so the hoof doesn't scuff at either end.
  const Ts = (1 - g.duty) * T;
  const m = -g.speed * Ts;
  const h00 = 2 * s ** 3 - 3 * s ** 2 + 1;
  const h10 = s ** 3 - 2 * s ** 2 + s;
  const h01 = -2 * s ** 3 + 3 * s ** 2;
  const h11 = s ** 3 - s ** 2;
  const z = h00 * zOff + h10 * m + h01 * zLand + h11 * m;
  const lift = g.lift[front ? 0 : 1] * sk.build.size * Math.sin(Math.PI * s) ** 1.2;
  const fold = rad(g.fold[front ? 0 : 1]) * bump(s, front ? 0.42 : 0.38);
  // Hoof: from breakover pitch, folds up, then levels for landing.
  const pitch = rad(g.breakover) * (1 - smooth(s / 0.3)) + rad(g.hoofFold[front ? 0 : 1]) * bump(s, 0.36);
  return { toe: v3(base.x, Math.max(0, lift), z), pitch, sink: 0, fold, down };
}

/** Every bone's world pose for gait g at cycle fraction t. */
export function poseAt(sk: Skeleton, g: Gait, t: number): PoseOut {
  const H = sk.head;
  const sz = sk.build.size;
  const rot: THREE.Quaternion[] = BONES.map(() => new THREE.Quaternion());
  const pos: V[] = BONES.map((b) => H[b].clone());
  const I = BONE_INDEX;

  // Trunk.
  const bodyRot = rotX(rad(-harm(t, g.pitch))).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), rad(harm(t, g.roll))));
  const bodyPos = H.body.clone().add(v3(0, (harm(t, g.heave) + g.drop) * sz, 0));
  rot[I.body] = bodyRot;
  pos[I.body] = bodyPos;
  const fk = (child: BoneName, local: THREE.Quaternion): void => {
    const p = PARENT[child]!;
    const pi = I[p];
    pos[I[child]] = pos[pi]!.clone().add(H[child].clone().sub(H[p]).applyQuaternion(rot[pi]!));
    rot[I[child]] = rot[pi]!.clone().multiply(local);
  };
  const flex = rad(harm(t, g.flex));
  fk('hind', rotX(flex));
  fk('chest', rotX(-flex * 0.6));
  // Neck and head: the neck pitches up by `neck` + nod, spread over its bones; the head counters a little.
  const neckA = rad(g.neck + harm(t, g.nod));
  fk('neck1', rotX(-neckA * 0.45));
  fk('neck2', rotX(-neckA * 0.3));
  fk('neck3', rotX(-neckA * 0.25));
  fk('head', rotX(neckA * 0.35));
  // Tail: lifted, swishing about the vertical, each bone lagging the one before.
  const tailUp = rad(g.tail);
  for (const [k, n] of (['tail1', 'tail2', 'tail3', 'tail4'] as const).entries()) {
    const sw = rad(harm(t - k * 0.06, g.swish)) * (0.5 + k * 0.25);
    fk(n, rotX(tailUp * (k === 0 ? 1 : 0.5)).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), sw)));
  }

  const stretched: LegId[] = [];
  const toes = {} as Record<LegId, V>;
  const downs = {} as Record<LegId, boolean>;
  for (const leg of LEGS) {
    const s = leg[1] as 'l' | 'r';
    const front = isFront(leg);
    const hf = hoofAt(sk, g, leg, t);
    toes[leg] = hf.toe;
    downs[leg] = hf.down;
    const hoofB = front ? (`hoof_f${s}` as BoneName) : (`hoof_h${s}` as BoneName);
    const pastB = front ? (`pastern_f${s}` as BoneName) : (`pastern_h${s}` as BoneName);
    const canB = front ? (`cannon_f${s}` as BoneName) : (`cannon_h${s}` as BoneName);
    const midB = front ? (`forearm_${s}` as BoneName) : (`tibia_${s}` as BoneName);
    const upB = front ? (`humerus_${s}` as BoneName) : (`femur_${s}` as BoneName);
    // Hoof rigid about the toe; pastern rotated further back by the fetlock's sink (and fold).
    const hoofRot = rotX(hf.pitch);
    const C = hf.toe.clone().add(H[hoofB].clone().sub(sk.toe[leg]).applyQuaternion(hoofRot));
    const pastRot = hoofRot.clone().multiply(rotX(-hf.sink + hf.pitch * 0.15));
    const F = C.clone().add(H[pastB].clone().sub(H[hoofB]).applyQuaternion(pastRot));
    rot[I[hoofB]] = hoofRot;
    pos[I[hoofB]] = C;
    rot[I[pastB]] = pastRot;
    pos[I[pastB]] = F;
    // Root of the leg: the shoulder joint (on a swinging scapula) or the hip joint.
    let A: V;
    if (front) {
      const sc = `scap_${s}` as BoneName;
      // The shoulder joint slides forward and back with the fetlock (`follow` of its travel), at
      // the same height: the scapula's turn, which is where a horse's front reach comes from. The
      // scapula bone is aimed at it (no vertices ride it, so its length may give a little).
      const want = Math.max(-0.2, Math.min(0.2, (F.z - H[pastB].z) * g.follow)) * sk.build.size;
      pos[I[sc]] = pos[I.chest]!.clone().add(H[sc].clone().sub(H.chest).applyQuaternion(rot[I.chest]!));
      A = pos[I.chest]!.clone().add(H[upB].clone().sub(H.chest).applyQuaternion(rot[I.chest]!)).addScaledVector(v3(0, 0, 1).applyQuaternion(rot[I.body]!), want);
      rot[I[sc]] = aim(H[upB].clone().sub(H[sc]), A.clone().sub(pos[I[sc]]!), X.clone().applyQuaternion(rot[I.body]!));
    } else {
      A = pos[I.hind]!.clone().add(H[upB].clone().sub(H.hind).applyQuaternion(rot[I.hind]!));
    }
    const [a, b, c] = sk.len[leg];
    // Middle joint angle: knee straight in stance (front), hock bent ~30° plus load (hind).
    const bend = front ? hf.fold : rad(28) + hf.fold + hf.sink * 0.6;
    const beff = Math.sqrt(b * b + c * c + 2 * b * c * Math.cos(bend));
    const fwd = v3(0, 0, 1).applyQuaternion(rot[I.body]!);
    const r1 = twoBone(A, F, a, beff, front ? fwd.clone().negate() : fwd);
    const J1 = r1.j;
    const r2 = twoBone(J1, F, b, c, front ? fwd : fwd.clone().negate());
    const J2 = r2.j;
    if (r1.out) stretched.push(leg);
    const side = X.clone().applyQuaternion(rot[I.body]!);
    rot[I[upB]] = aim(H[midB].clone().sub(H[upB]), J1.clone().sub(A), side);
    pos[I[upB]] = A;
    rot[I[midB]] = aim(H[canB].clone().sub(H[midB]), J2.clone().sub(J1), side);
    pos[I[midB]] = J1;
    rot[I[canB]] = aim(H[pastB].clone().sub(H[canB]), F.clone().sub(J2), side);
    pos[I[canB]] = J2;
  }
  return { rot, pos, stretched, toe: toes, down: downs };
}

/** A bone's skin matrix from its world pose (bind rotation is the identity, so [R | P - R·head]). */
export function skinMatrix(rot: THREE.Quaternion, pos: V, bindHead: V): THREE.Matrix4 {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(rot);
  const off = pos.clone().sub(bindHead.clone().applyQuaternion(rot));
  m.setPosition(off);
  return m;
}
