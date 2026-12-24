// Villager rig: bones, weights and frames for the new villagers. Bodies are built standing with
// their arms a little out ("rest"), and every bone's matrix takes that rest to a frame. The
// walk, run, idle and strike come from the game's own clips (skeleton.ts); on top of them:
//  - legs are solved again on the villagers' own shoes: a planted foot stays exactly where the
//    ground carries it, soles on the ground, a longer stride than the clip's stroll;
//  - skirts hang on a ring of eight directions by three heights, pushed out by the legs inside
//    and falling back a moment later, at the cloth's own length;
//  - hands that hold something (crate, cart, staff, basket) are reached for it;
//  - the tool, basket, staff and plait have bones of their own.
// All of it is baked into the frames, so the game pays nothing for it. No dependencies.

import { Mesh, add, aim, clamp, cross, dot, len, lerp, mad, mix3, mul, norm, rng, smooth, sub, type Corner, type V3 } from './mesh.ts';
import { Body, type Arm } from './body.ts';
import { atM, basisM, dirM, FPS, IDENT, invM, loadSkeleton, moveM, mulM, posM, ptM, turnM, type M34, type Skeleton } from './skeleton.ts';
import { VILLAGER_CLIPS, type VillagerClip } from '../../src/data/villagerClips.ts';
import { CRATE, SHAFT } from '../../src/data/villagerHold.ts';
import { actFrames, isAct, type ActId } from './acts.ts';
import { THING_NAMES } from './kit.ts';

const D = Math.PI / 180;

export type GroupName = 'men' | 'women' | 'elder';
export interface Group {
  name: GroupName;
  woman: boolean;
  /** Forward bend of the back, degrees. */
  stoop: number;
  /** Stride against the clip's walk. */
  stride: number;
  /** Heights of the skirt's bone rows, top first. */
  rows: number[];
  hem: number;
  flare: number;
}
export const GROUPS: Record<GroupName, Group> = {
  men: { name: 'men', woman: false, stoop: 0, stride: 1.47, rows: [0.94, 0.78, 0.6, 0.44], hem: 0.6, flare: 1 },
  women: { name: 'women', woman: true, stoop: 0, stride: 1.4, rows: [0.96, 0.66, 0.36, 0.075], hem: 0.075, flare: 1 },
  elder: { name: 'elder', woman: false, stoop: 17, stride: 1.32, rows: [0.94, 0.7, 0.45, 0.2], hem: 0.2, flare: 0.72 },
};

/** The clips every villager file has, in the order the game counts them. */
export const CLIPS = VILLAGER_CLIPS;
export type ClipId = VillagerClip;
const SOURCE: Record<Exclude<ClipId, ActId>, string> = {
  idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', flee: 'Jog_Fwd_Loop', death: 'Death01',
  carry: 'Walk_Loop', carryrun: 'Jog_Fwd_Loop', hold: 'Idle_Loop', pull: 'Walk_Loop', pullrun: 'Jog_Fwd_Loop', pullstand: 'Idle_Loop',
};
/** Frames for the clips that are made here rather than read. */
const MADE: Partial<Record<ClipId, number>> = { hold: 24, pullstand: 24 };

const SIDES = ['l', 'r'] as const;
const DIRS = 8;
export function boneNames(g: Group): string[] {
  const n = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck', 'head'];
  for (const b of ['clav', 'ua', 'fa', 'hand', 'f1', 'f2', 'th', 'thigh', 'calf', 'foot', 'toe']) for (const s of SIDES) n.push(`${b}_${s}`);
  n.push('tool');
  if (g.woman) n.push('braid', 'basket', 'ua_b', 'fa_b', 'hand_b', 'f1_b', 'f2_b', 'th_b');
  if (g.name === 'elder') n.push('staff');
  n.push(...THING_NAMES);
  for (let r = 0; r + 1 < g.rows.length; r++) for (let d = 0; d < DIRS; d++) n.push(`s${r}${d}`);
  return n;
}

// ---- Rest ------------------------------------------------------------------------------------

interface ArmRest { S: V3; E: V3; W: V3; dir: V3; palm: V3 }
export interface Rest {
  g: Group;
  body: Body;
  joint: Record<string, V3>;
  arm: Record<'l' | 'r', ArmRest>;
}
const SOLE = 0.075;
const ANKLE_Z = -0.052;
const BALL = 0.114;

export function restOf(g: Group): Rest {
  const body = new Body(new Mesh(), { woman: g.woman, girth: 1, belly: 0, shoulders: 1, stoop: 0, weight: 0 }, { hem: g.hem, flare: g.flare, folds: 0 }, rng(3));
  const arm = { l: body.arm(1, 'rest' as Arm), r: body.arm(-1, 'rest' as Arm) };
  const joint: Record<string, V3> = {
    pelvis: [0, 0.922, -0.038], spine_01: [0, 1.033, -0.036], spine_02: [0, 1.136, -0.04], spine_03: [0, 1.266, -0.05], neck: [0, 1.47, -0.045], head: [0, 1.555, -0.03],
  };
  for (const [k, s] of [['l', 1], ['r', -1]] as const) {
    const a = arm[k];
    Object.assign(joint, { [`clav_${k}`]: [s * 0.025, 1.42, -0.02], [`ua_${k}`]: a.S, [`fa_${k}`]: a.E, [`hand_${k}`]: a.W });
    Object.assign(joint, { [`thigh_${k}`]: [s * 0.08, 0.934, -0.027], [`calf_${k}`]: [s * 0.08, 0.473, -0.03], [`foot_${k}`]: [s * 0.08, SOLE, ANKLE_Z], [`toe_${k}`]: [s * 0.08, 0.02, ANKLE_Z + BALL] });
  }
  return { g, body, joint, arm };
}

// ---- Weights ---------------------------------------------------------------------------------

export interface Weight { a: string; b: string; w: number }
const one = (a: string): Weight => ({ a, b: a, w: 0 });
const two = (a: string, b: string, w: number): Weight => (w <= 0.004 ? one(a) : w >= 0.996 ? one(b) : { a, b, w });
const HEAD = new Set(['face', 'ear', 'eye', 'lash', 'brow', 'mouth', 'beard', 'moustache', 'hat', 'coif', 'ties', 'kerchief', 'knot', 'hood', 'tail', 'bun', 'feather', 'fringe', 'hair']);
const ARM = new Set(['sleeve', 'roll', 'forearm', 'undersleeve', 'cuff']);

/** The bones a corner follows, from its part and where it is at rest. `basket`: the left arm holds one. */
export function weigh(c: Corner, rest: Rest, body: Body, basket: boolean): Weight {
  const p = c.pos;
  const s = p[0] >= 0 ? 'l' : 'r';
  const L = (b: string): string => (basket && s === 'l' && /^(ua|fa|hand|f1|f2|th)$/.test(b) ? `${b}_b` : `${b}_${s}`);
  const g = rest.g;
  if (c.part === 'plait' && p[1] < 1.62) return two('braid', 'head', smooth(1.42, 1.6, p[1]));
  if (HEAD.has(c.part) || c.part === 'plait') {
    // Cloth and hair that lies on the shoulders follows them as it nears them.
    const loose = c.part === 'hair' || c.part === 'kerchief' || c.part === 'hood' || c.part === 'tail' || c.part === 'beard' ? 1 : 0;
    const low = c.part === 'beard' ? 0.45 : c.part === 'hood' ? 0.7 : 0.8;
    return two('head', 'spine_03', loose * low * smooth(1.56, 1.42, p[1]));
  }
  if (c.part === 'neck') return p[1] < 1.52 ? two('spine_03', 'neck', smooth(1.44, 1.52, p[1])) : two('neck', 'head', smooth(1.52, 1.6, p[1]));
  if (c.part === 'nape') return one('spine_03');
  if (c.part === 'quiver' || c.part === 'arrow' || c.part === 'fletch') return one('pelvis'); // 9q: stiff, on the belt
  // The wrist: forearm and hand share the ring where they meet, so a bent wrist stays whole.
  const wrist = (): number => { const a = rest.arm[s]; return smooth(-0.035, 0.03, dot(sub(p, a.W), norm(add(norm(sub(a.W, a.E)), a.dir)))); };
  if (c.part === 'palm') return two(L('fa'), L('hand'), wrist());
  if (c.part === 'finger' || c.part === 'thumb') {
    const side = s === 'l' ? 1 : -1;
    let best = 9, at = 0;
    for (const dg of body.digits) {
      if (dg.s !== side || dg.thumb !== (c.part === 'thumb')) continue;
      dg.at.forEach((q, i) => { const d = len(sub(p, q)); if (d < best) (best = d), (at = i); });
    }
    if (c.part === 'thumb') return at === 0 ? one(L('hand')) : one(L('th'));
    return at === 0 ? two(L('hand'), L('f1'), 0.5) : at === 1 ? two(L('f1'), L('f2'), 0.5) : one(L('f2'));
  }
  if (ARM.has(c.part)) {
    const a = rest.arm[s];
    const u = norm(sub(a.E, a.S)), f = norm(sub(a.W, a.E));
    const t = dot(sub(p, a.S), u);
    // The sleeve's open end stays inside the chest whichever way the arm goes.
    if (t < 0.075) {
      const x = Math.abs(p[0]) / Math.abs(a.S[0]);
      if (x < 0.62) return one('spine_03');
      return two(x < 0.8 ? 'spine_03' : `clav_${s}`, L('ua'), smooth(-0.05, 0.05, t) * smooth(0.62, 0.98, x));
    }
    if (c.part === 'forearm' && wrist() > 0.004) return two(L('fa'), L('hand'), wrist());
    const e = dot(sub(p, a.E), norm(add(u, f)));
    return two(L('ua'), L('fa'), smooth(-0.05, 0.05, e));
  }
  if (c.part === 'shoe') return two(`foot_${s}`, `toe_${s}`, smooth(ANKLE_Z + BALL - 0.03, ANKLE_Z + BALL + 0.03, p[2]));
  if (c.part === 'shaft') return two(`foot_${s}`, `calf_${s}`, smooth(0.06, 0.125, p[1]));
  if (c.part === 'leg' || c.part === 'wraps') return two(`calf_${s}`, `thigh_${s}`, smooth(0.42, 0.53, p[1]));
  // Shoulder cloth: a cape follows the arm where it lies over it.
  if (c.part === 'cape' || c.part === 'capetrim') {
    const side = smooth(0.13, 0.24, Math.abs(p[0]));
    return side > 0.01 ? two('spine_03', `ua_${s}`, 0.62 * side * smooth(1.46, 1.36, p[1])) : trunk(p[1]);
  }
  if (c.part === 'cloak') return p[1] > g.rows[0]! ? trunk(Math.max(p[1], g.rows[0]!)) : cloth(p, rest);
  if (p[1] > g.rows[0]!) {
    const w = trunk(p[1]);
    const sh = smooth(0.1, 0.17, Math.abs(p[0])) * smooth(1.34, 1.42, p[1]);
    return sh > 0.01 && w.a === 'spine_03' && w.w === 0 ? two('spine_03', `clav_${s}`, 0.7 * sh) : w;
  }
  return cloth(p, rest);
}
function trunk(y: number): Weight {
  const k: [number, string][] = [[0.99, 'pelvis'], [1.085, 'spine_01'], [1.19, 'spine_02'], [1.31, 'spine_03']];
  if (y <= k[0]![0]) return one('pelvis');
  for (let i = 0; i + 1 < k.length; i++) if (y < k[i + 1]![0]) return two(k[i]![1], k[i + 1]![1], (y - k[i]![0]) / (k[i + 1]![0] - k[i]![0]));
  return one('spine_03');
}
/** Skirt cloth: the two directions of the ring it hangs between. */
function cloth(p: V3, rest: Rest): Weight {
  const { rows } = rest.g;
  let r = 0;
  while (r + 2 < rows.length && p[1] < rows[r + 1]! - 1e-4) r++;
  const t = (((Math.atan2(p[0], p[2] + 0.022) / (Math.PI * 2)) * DIRS) + DIRS) % DIRS;
  const d = Math.floor(t);
  return two(`s${r}${d % DIRS}`, `s${r}${(d + 1) % DIRS}`, t - d);
}

// ---- Frames ----------------------------------------------------------------------------------

/** Turn from one (along, face) pair to another. */
const turnTo = (a0: V3, f0: V3, a1: V3, f1: V3): M34 => {
  const A = aim([0, 0, 0], a0, f0), B = aim([0, 0, 0], a1, f1);
  return mulM(basisM(B.x, B.y, B.z), invM(basisM(A.x, A.y, A.z)));
};
/** Two-bone reach: where the middle joint goes, and how far the end really gets. */
export function reach(S: V3, T: V3, L1: number, L2: number, pole: V3): { E: V3; W: V3 } {
  let v = sub(T, S);
  const d = clamp(len(v), Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.9985);
  v = norm(v);
  const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
  return { E: add(mad(S, v, x), mul(norm(mad(pole, v, -dot(pole, v))), h)), W: mad(S, v, d) };
}

/** One frame's pose: each bone's turn from rest and where its joint is. */
export interface Pose {
  R: Map<string, M34>;
  P: Map<string, V3>;
  /** An act's tools, and how far its hands close. */
  things?: Map<string, M34>;
  close?: { l: number; r: number };
}
export interface ClipOut {
  id: ClipId;
  count: number;
  seconds: number;
  /** Ground speed (m/s) its feet are planted at, at rate 1 and size 1. */
  speed: number;
  loop: boolean;
  /** Per frame, per bone: 12 floats. */
  frames: M34[][];
  poses: Pose[];
}

let skel: Skeleton | null = null;
const skeleton = (): Skeleton => (skel ??= loadSkeleton());
const rotX = (a: number): M34 => turnM([1, 0, 0], a);
const rotY = (a: number): M34 => turnM([0, 1, 0], a);
const rotZ = (a: number): M34 => turnM([0, 0, 1], a);

export function bakeClip(rest: Rest, id: ClipId): ClipOut {
  const { g, joint: J } = rest;
  const S = skeleton();
  const act = isAct(id) ? actFrames(rest, id) : null;
  const src = isAct(id) ? '' : SOURCE[id];
  const made = act?.count ?? MADE[id];
  const sec = made ? made / FPS : S.seconds(src);
  const count = made ?? Math.round(sec * FPS);
  const loop = id !== 'death';
  const gaitClip = src === 'Walk_Loop' || src === 'Jog_Fwd_Loop';
  const run = src === 'Jog_Fwd_Loop';
  const standing = src === 'Idle_Loop';
  const crate = id === 'carry' || id === 'carryrun' || id === 'hold';
  const cart = id === 'pull' || id === 'pullrun' || id === 'pullstand';
  const bindInv = new Map([...S.bind].map(([n, m]) => [n, invM(atM(m, [0, 0, 0]))]));
  /** Which way the palm of the bind pose faces: down. */
  const palmBind: V3 = [0, -1, 0];
  const poses: Pose[] = [];
  const legs: { A: V3; F: M34; T: M34; pole: V3; hip: V3 }[][] = [];

  for (const a of act?.frames ?? []) (poses.push(a.q), legs.push(a.legs));
  if (!act) for (let f = 0; f < count; f++) {
    const t = made ? 0 : loop ? (f / count) * sec : (f / Math.max(1, count - 1)) * sec;
    const C = S.pose(src, t);
    const turn = (n: string): M34 => mulM(atM(C.get(n)!, [0, 0, 0]), bindInv.get(n)!);
    const R = new Map<string, M34>(), P = new Map<string, V3>();
    const u = f / count, w2 = Math.PI * 2;
    // Trunk: the clip's turns, the elder's bend, the lean of a pull.
    const lean = g.stoop + (id === 'pull' ? 11 : id === 'flee' ? 13 : id === 'pullrun' ? 5 : id === 'pullstand' ? 3 : crate ? -5 : 0);
    const part: Record<string, number> = { pelvis: 0.12, spine_01: 0.4, spine_02: 0.72, spine_03: 1, neck: 0.62, head: 0.3 };
    const from: Record<string, string> = { pelvis: 'pelvis', spine_01: 'spine_01', spine_02: 'spine_02', spine_03: 'spine_03', neck: 'neck_01', head: 'Head' };
    for (const b of Object.keys(part)) {
      let m = turn(from[b]!);
      if (standing) m = calm(m, b === 'head' ? 0.7 : 0.45);
      if (run) m = calm(m, 0.72);
      m = mulM(rotX(lean * part[b]! * D), m);
      R.set(b, m);
    }
    const c0 = posM(C.get('pelvis')!);
    let root: V3 = [c0[0], c0[1], c0[2]];
    if (standing) root = [c0[0] * 0.5, 0.908 + (c0[1] - 0.874) * 0.4 + 0.002 * Math.sin(u * w2), -0.04 - lean * 0.0012];
    if (run) root[1] = 0.86 + (root[1] - 0.845) * (g.name === 'men' ? 0.55 : 0.38); // less of a bound than the clip's
    if (gaitClip && lean) root = [root[0], root[1], root[2] - lean * 0.0016];
    P.set('pelvis', root);
    const kid = (c: string, p: string): void => { P.set(c, add(P.get(p)!, dirM(R.get(p)!, sub(J[c]!, J[p]!)))); };
    kid('spine_01', 'pelvis'); kid('spine_02', 'spine_01'); kid('spine_03', 'spine_02'); kid('neck', 'spine_03'); kid('head', 'neck');

    // Arms: the clip's turns on arms that rest hanging.
    for (const [k, s] of [['l', 1], ['r', -1]] as const) {
      const a = rest.arm[k];
      const cl = calm(mulM(turn(`clavicle_${k}`), IDENT), standing ? 0.5 : 1);
      R.set(`clav_${k}`, mulM(rotX(lean * D * 0.9), cl));
      kid(`clav_${k}`, 'spine_03');
      kid(`ua_${k}`, `clav_${k}`);
      const bd = (x: string, y: string): V3 => norm(sub(S.joint(`${y}_${k}`), S.joint(`${x}_${k}`)));
      const U = mulM(turn(`upperarm_${k}`), turnTo(sub(a.E, a.S), [0, 0, 1], bd('upperarm', 'lowerarm'), [0, 0, 1]));
      const Fo = mulM(turn(`lowerarm_${k}`), turnTo(sub(a.W, a.E), [0, 0, 1], bd('lowerarm', 'hand'), [0, 0, 1]));
      const H = mulM(turn(`hand_${k}`), turnTo(a.dir, a.palm, bd('hand', 'middle_01'), palmBind));
      // A little out from the sides, clear of the skirt and the belt's things.
      const out = rotZ(s * ARM_OUT[g.name] * D * (id === 'death' ? 0 : run ? 0.8 : 1));
      R.set(`ua_${k}`, mulM(out, U));
      R.set(`fa_${k}`, mulM(out, Fo));
      R.set(`hand_${k}`, mulM(out, H));
      kid(`fa_${k}`, `ua_${k}`);
      kid(`hand_${k}`, `fa_${k}`);
    }
    poses.push({ R, P });
    legs.push(SIDES.map((k) => {
      const Fm = turn(`foot_${k}`), Tm = turn(`ball_${k}`), Th = turn(`thigh_${k}`);
      const jf = posM(C.get(`foot_${k}`)!);
      const A = add(jf, dirM(Fm, [0, SOLE - 0.047, 0.005]));
      return { A, F: Fm, T: Tm, pole: dirM(Th, [0, 0, 1]), hip: [0, 0, 0] };
    }));
  }

  // ---- Legs
  const speed = act ? 0 : plant(rest, id, legs, gaitClip, run);
  const Lt = J.thigh_l![1] - J.calf_l![1], Lc = J.calf_l![1] - J.foot_l![1];
  const full = (Lt + Lc) * 0.997;
  const drop = poses.map((q, f) => {
    let most = 0;
    SIDES.forEach((k, i) => {
      const hip = add(q.P.get('pelvis')!, dirM(q.R.get('pelvis')!, sub(J[`thigh_${k}`]!, J.pelvis!)));
      const A = legs[f]![i]!.A;
      const hz = Math.hypot(A[0] - hip[0], A[2] - hip[2]);
      most = Math.max(most, hip[1] - (A[1] + Math.sqrt(Math.max(0.01, full * full - hz * hz))));
    });
    return most;
  });
  const eased = ease(drop, loop, 2);
  if (gaitClip && !run) {
    // A walk keeps its hips low between steps too, on softer knees: brisk, without bobbing.
    const y = poses.map((q, f) => q.P.get('pelvis')![1] - Math.max(eased[f]!, drop[f]!));
    const low = Math.min(...y);
    y.forEach((v, f) => (eased[f] = Math.max(eased[f]!, drop[f]!) + (v - low) * BOB));
  }
  poses.forEach((q, f) => {
    const down: V3 = [0, -Math.max(eased[f]!, drop[f]!), 0];
    for (const [n, p] of q.P) q.P.set(n, add(p, down));
    SIDES.forEach((k, i) => {
      const l = legs[f]![i]!;
      const hip = add(q.P.get('pelvis')!, dirM(q.R.get('pelvis')!, sub(J[`thigh_${k}`]!, J.pelvis!)));
      const { E, W } = reach(hip, l.A, Lt, Lc, l.pole);
      const face = (d: V3): V3 => { const z = mad(l.pole, d, -dot(l.pole, d)); return len(z) > 0.05 ? z : dirM(l.F, [0, 0, 1]); };
      const d1 = norm(sub(E, hip)), d2 = norm(sub(W, E));
      q.R.set(`thigh_${k}`, turnTo(sub(J[`calf_${k}`]!, J[`thigh_${k}`]!), [0, 0, 1], d1, face(d1)));
      q.R.set(`calf_${k}`, turnTo(sub(J[`foot_${k}`]!, J[`calf_${k}`]!), [0, 0, 1], d2, face(d2)));
      q.R.set(`foot_${k}`, l.F);
      q.R.set(`toe_${k}`, l.T);
      q.P.set(`thigh_${k}`, hip);
      q.P.set(`calf_${k}`, E);
      q.P.set(`foot_${k}`, W);
      q.P.set(`toe_${k}`, add(W, dirM(l.F, sub(J[`toe_${k}`]!, J[`foot_${k}`]!))));
    });
  });

  // ---- Hands on things, then the cloth, then everything to matrices.
  const { bones: sk, rings } = skirt(rest, id, poses, loop);
  const o = { crate, cart, run, gait: gaitClip };
  if (id !== 'death' && !act) clearArms(rest, poses, rings, loop);
  // The basket arm and the staff keep as far out as the skirt needs.
  const wide = needed(poses.length, loop, 0.3, 0.02, (f, k) => {
    const q = poses[f]!;
    const held = holds(rest, id, { R: new Map(q.R), P: new Map(q.P) }, f, count, speed, { ...o, wide: k });
    const m = held.get(g.woman ? 'basket' : 'staff');
    if (!m || m === GONE || act || id === 'flee') return true;
    if (g.woman) return RIM.every((p) => outside(rings[f]!, atPoint(m, p)) > 0.012);
    for (let y = 0.1; y < 0.95; y += 0.1) if (outside(rings[f]!, atPoint(m, [0, y, 0])) < 0.03) return false;
    return true;
  });
  const extra = poses.map((q, f) => holds(rest, id, q, f, count, speed, { ...o, wide: wide[f]! }));
  const names = boneNames(g);
  const frames = poses.map((q, f) => names.map((n) => {
    const m = n[0] === 's' && /^s\d\d$/.test(n) ? sk[f]!.get(n) : extra[f]!.get(n);
    if (m) return m;
    const r = q.R.get(n)!, p = q.P.get(n)!, o = J[n.replace(/_b$/, '_l')]!;
    return atM(r, sub(p, dirM(r, o)));
  }));
  return { id, count, seconds: sec, speed, loop, frames, poses };
}
/** How much of a walk's rise and fall is taken out. */
const BOB = 0.45;
/** Degrees the hanging arms are held out from the sides. */
const ARM_OUT: Record<GroupName, number> = { men: 3, women: 8, elder: 5 };

/** Part of a turn: 1 all of it, 0 none. */
function calm(m: M34, k: number): M34 {
  const tr = m[0]! + m[5]! + m[10]!;
  const a = Math.acos(clamp((tr - 1) / 2, -1, 1));
  if (a < 1e-5) return m;
  return turnM([m[9]! - m[6]!, m[2]! - m[8]!, m[4]! - m[1]!], a * k);
}
/** Smooths a row of numbers over ±n frames (round the loop). */
function ease(v: number[], loop: boolean, n: number): number[] {
  const c = v.length;
  return v.map((_, i) => {
    let s = 0, w = 0;
    for (let j = -n; j <= n; j++) {
      const q = loop ? (i + j + c) % c : clamp(i + j, 0, c - 1);
      const k = n + 1 - Math.abs(j);
      s += v[q]! * k;
      w += k;
    }
    return s / w;
  });
}

/** The foot in the air against the clip's: how high (a walk's own height, m: `high`), how far past the step, how much it tips. */
const SWING: Record<GroupName, Record<'walk' | 'run', { lift: number; reach: number; turn: number; high: number }>> = {
  men: { walk: { lift: 0, high: 0.085, reach: 0.35, turn: 0.85 }, run: { lift: 0.62, high: 0, reach: 0.45, turn: 0.75 } },
  women: { walk: { lift: 0, high: 0.05, reach: 0.15, turn: 0.6 }, run: { lift: 0.13, high: 0, reach: 0.05, turn: 0.3 } },
  elder: { walk: { lift: 0, high: 0.045, reach: 0.15, turn: 0.55 }, run: { lift: 0.13, high: 0, reach: 0.05, turn: 0.3 } },
};

/** Sole points from the ankle: heel, ball, toe. */
const HEEL: V3 = [0, -SOLE, -0.072], PAD: V3 = [0, -SOLE, BALL - 0.012], TIP: V3 = [0, -SOLE + 0.004, 0.186];
const JT: V3 = [0, 0.02 - SOLE, BALL];
export function solePoints(A: V3, F: M34, T: M34): V3[] {
  const j = add(A, dirM(F, JT));
  return [add(A, dirM(F, HEEL)), add(A, dirM(F, PAD)), add(j, dirM(T, sub(TIP, JT)))];
}

/**
 * Feet: in a walk or run, the foot that carries the weight moves back at one steady speed (so it
 * stands still on the ground when the game moves the body at that speed) with its sole on the
 * ground; other clips get planted, calmer feet. Returns the speed.
 */
function plant(rest: Rest, id: ClipId, legs: { A: V3; F: M34; T: M34; pole: V3 }[][], gaitClip: boolean, run: boolean): number {
  const n = legs.length;
  const { g } = rest;
  const low = (l: { A: V3; F: M34; T: M34 }): { h: number; z: number } => {
    const p = solePoints(l.A, l.F, l.T);
    const off = [HEEL[2], PAD[2], TIP[2]];
    let k = 0;
    for (let i = 1; i < 3; i++) if (p[i]![1] < p[k]![1]) k = i;
    // Where the middle of the shoe would be, lying flat on that contact.
    let z = 0, w = 0;
    p.forEach((q, i) => { const c = Math.max(0, 1 - (q[1] - p[k]![1]) / 0.012); z += (q[2] - off[i]!) * c; w += c; });
    return { h: p[k]![1], z: z / w };
  };
  if (!gaitClip) {
    for (const [i, s] of [[0, 1], [1, -1]] as const) {
      for (const f of legs.keys()) {
        const l = legs[f]![i]!;
        if (id !== 'death') {
          // Standing at ease: feet under the hips, one half a shoe ahead, toes a little out.
          const wide = 0.105, ahead = s > 0 ? 0.035 : -0.085;
          l.F = rotY(s * 13 * D);
          l.T = l.F;
          l.A = [s * wide, SOLE, ahead + ANKLE_Z + 0.02];
          l.pole = dirM(l.T, [0, 0, 1]);
        }
        const h = Math.min(...solePoints(l.A, l.F, l.T).map((p) => p[1]));
        if (id === 'death') { const side = 0.016 * (1 - Math.max(0, l.F[5]!)); if (h < side) l.A = [l.A[0], l.A[1] - h + side, l.A[2]]; } else l.A = [l.A[0], l.A[1] - (h < 0.05 ? h : h * smooth(0.12, 0.05, h)), l.A[2]];
      }
    }
    return 0;
  }
  // Contact frames, and the steady speed that fits both feet best.
  const info = [0, 1].map((i) => {
    const q = legs.map((l) => low(l[i]!));
    const floor = Math.min(...q.map((x) => x.h));
    return q.map((x) => ({ h: x.h - floor, z: x.z, on: x.h - floor < (run ? 0.052 : 0.05) }));
  });
  let v0 = 0, vn = 0;
  for (const q of info) for (let f = 0; f < n; f++) if (q[f]!.on && q[(f + 1) % n]!.on) (v0 += q[f]!.z - q[(f + 1) % n]!.z), vn++;
  v0 = (v0 / vn) * FPS;
  // The jog is cut down to the pace villagers run at.
  const K = run ? ({ men: 3.2, women: 2.9, elder: 2.4 } as const)[g.name] / v0 : g.stride;
  const v = v0 * K;
  info.forEach((q, i) => {
    // One stance a loop: find where it starts.
    let start = 0;
    for (let f = 0; f < n; f++) if (q[f]!.on && !q[(f + n - 1) % n]!.on) start = f;
    let m = 0;
    while (m < n && q[(start + m) % n]!.on) m++;
    // A walk's foot leaves at 62% of the loop, before the toe drags.
    if (!run) for (const most = Math.round(n * 0.62); m > most; m--) q[(start + m - 1) % n]!.on = false;
    const zs = Array.from({ length: m }, (_, j) => q[(start + j) % n]!.z);
    const mid = (Math.max(...zs) + Math.min(...zs)) / 2;
    const d = new Array<number>(n).fill(0);
    for (let j = 0; j < m; j++) d[(start + j) % n] = mid + (v / FPS) * ((m - 1) / 2 - j) - zs[j]!;
    const a = d[(start + m - 1) % n]!, b = d[start]!;
    for (let j = m; j < n; j++) d[(start + j) % n] = lerp(a, b, smooth(0, 1, (j - m + 1) / (n - m + 1)));
    // The swing: long skirts take lower, shorter steps (and nobody kicks up as high as the jog).
    const tame = SWING[g.name][run ? 'run' : 'walk'];
    const front = mid + ((v / FPS) * (m - 1)) / 2, back = mid - ((v / FPS) * (m - 1)) / 2;
    for (let f = 0; f < n; f++) {
      const l = legs[f]![i]!;
      const j = (f - start + n) % n;
      if (run && g.name !== 'men') (l.F = calm(l.F, 0.55)), (l.T = calm(l.T, 0.55));
      const b = j < m ? 0 : Math.sin((Math.PI * (j - m + 1)) / (n - m + 1)) ** 0.7;
      if (b > 0) {
        l.F = calm(l.F, lerp(1, tame.turn, b));
        l.T = calm(l.T, lerp(1, tame.turn, b));
        const z = l.A[2] + d[f]! - ANKLE_Z;
        const over = z > front ? z - front : z < back ? z - back : 0;
        // Under a long skirt it goes straight on to the next step instead of hanging behind.
        const on = lerp(back, front, smooth(0, 1, (j - m + 1) / (n - m + 1)));
        l.A = [l.A[0], l.A[1], l.A[2] - (run && g.name !== 'men' ? z - on : over * (1 - tame.reach))];
      }
      const h = low(l).h;
      const up = q[f]!.h;
      // Soles exactly on the ground while planted, eased back to the clip's lift.
      // (and clear of it as soon as they leave, so the foot in the air never drags).
      const air = j < m ? 0 : Math.sin(Math.PI * ((j - m + 1) / (n - m + 1)) ** 0.85);
      const want = q[f]!.on ? 0 : run ? Math.max(up * smooth(0, 0.07, up) * lerp(1, tame.lift, b), 0.034 * b) : tame.high * air;
      l.A = [l.A[0], l.A[1] + want - h, l.A[2] + d[f]!];
    }
  });
  return v;
}

/** Frame that puts the hand (or its grip point) somewhere. */
const GRIP: V3 = [0, 0.074, 0.03];
export function setArm(rest: Rest, q: Pose, k: 'l' | 'r', W: V3, dir: V3, palm: V3, pole: V3, to: string = k): void {
  const a = rest.arm[k];
  const S = q.P.get(`ua_${k}`)!;
  const r = reach(S, W, len(sub(a.E, a.S)), len(sub(a.W, a.E)), pole);
  const u = norm(sub(r.E, S)), f = norm(sub(r.W, r.E));
  const bend = len(cross(u, f)) > 0.05;
  const fu = bend ? f : mul(norm(pole), -1);
  const ff = bend ? mul(u, -1) : mul(norm(pole), -1);
  q.R.set(`ua_${to}`, turnTo(sub(a.E, a.S), [0, 0, 1], u, fu));
  q.R.set(`fa_${to}`, turnTo(sub(a.W, a.E), [0, 0, 1], f, ff));
  q.R.set(`hand_${to}`, turnTo(a.dir, a.palm, norm(dir), palm));
  q.P.set(`ua_${to}`, S);
  q.P.set(`fa_${to}`, r.E);
  q.P.set(`hand_${to}`, r.W);
}
/** Where a point of the hand's own frame is (x across to the thumb, y along, z out of the palm). */
export function handFrame(rest: Rest, q: Pose, k: 'l' | 'r', to: string = k): { o: V3; x: V3; y: V3; z: V3 } {
  const a = rest.arm[k];
  const A = aim([0, 0, 0], a.dir, a.palm);
  const R = q.R.get(`hand_${to}`)!;
  return { o: q.P.get(`hand_${to}`)!, x: dirM(R, A.x), y: dirM(R, A.y), z: dirM(R, A.z) };
}
export const wristFor = (grip: V3, dir: V3, palm: V3): V3 => {
  const f = aim([0, 0, 0], dir, palm);
  return sub(grip, add(mul(f.y, GRIP[1]), mul(f.z, GRIP[2])));
};
const inHand = (h: { o: V3; x: V3; y: V3; z: V3 }, p: V3): V3 => add(h.o, add(add(mul(h.x, p[0]), mul(h.y, p[1])), mul(h.z, p[2])));

/** Folded away under the ground: a thing this clip doesn't show. */
const GONE: M34 = [0, 0, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0];

/** The tool's own space: +Y up the handle from the grip, +Z the way the edge faces. */
function holds(rest: Rest, id: ClipId, q: Pose, f: number, count: number, speed: number, o: { crate: boolean; cart: boolean; run: boolean; gait: boolean; wide: number }): Map<string, M34> {
  const { g } = rest;
  const out = new Map<string, M34>();
  const u = f / count;
  const spine = q.R.get('spine_03')!;
  /** How far the fingers close past their rest: 0 as they hang, 1 round a handle. */
  const close: Record<string, number> = { l: 0, r: 0, b: 0.95 };
  if (o.crate) {
    const [, y, z] = CRATE.at, [w, h, d] = CRATE.size;
    for (const [k, s] of [['l', 1], ['r', -1]] as const) {
      // Flat hands on the sides, fingers under the bottom edge.
      setArm(rest, q, k, [s * (w / 2 + 0.032), y - h / 2 + 0.06, z - d / 2 + 0.035], [0, -0.34, 1], [-s, 0.25, 0.1], [s * 0.75, -0.9, -0.35]);
      close[k] = -0.12;
    }
  }
  if (o.cart)
    for (const [k, s] of [['l', 1], ['r', -1]] as const) {
      const along = norm([0, SHAFT.slope, 1]);
      const palm: V3 = [-s, 0, 0];
      const dir = norm(cross(palm, mul(along, -s)));
      const at: V3 = [s * SHAFT.x, SHAFT.y, SHAFT.z];
      setArm(rest, q, k, wristFor(at, dir, palm), dir, palm, [s * 0.5, 0, -1]);
      close[k] = 1;
    }
  if (id === 'flee')
    for (const [k, s] of [['l', 1], ['r', -1]] as const) {
      // Fright: both hands up before the face, elbows in, beating with the steps.
      const beat = Math.sin(u * Math.PI * 2 + (s > 0 ? 0.6 : 0.6 + Math.PI)), c = q.P.get('spine_03')!;
      setArm(rest, q, k, [c[0] + s * 0.19, c[1] + 0.13 + 0.055 * beat, c[2] + 0.35 + 0.05 * beat], [-s * 0.22, 0.85, 0.45], [-s * 0.35, -0.35, 0.8], [s * 0.7, -0.9, -0.1]);
      close[k] = 0.1;
    }
  const act = isAct(id);
  if (act) Object.assign(close, q.close);
  for (const n of THING_NAMES) out.set(n, q.things?.get(n) ?? GONE);

  // ---- The hatchet: through the belt at the back.
  const J = rest.joint;
  if (g.name !== 'men' || (act && id !== 'chat')) {
    out.set('tool', GONE); // under a long skirt a hatchet at the belt only gets in the way
  } else {
    const b = rest.body.torso(214 * D, rest.body.waist, 0.026);
    const R = q.R.get('pelvis')!;
    const at = add(q.P.get('pelvis')!, dirM(R, sub([b[0], rest.body.waist + 0.03, b[2]], J.pelvis!)));
    // Head up, handle hanging, lying flat along the back of the hip.
    const nrm = norm([b[0], 0, b[2] + 0.022]);
    const fr = aim(at, dirM(R, norm(add([0.05, 1, 0], mul(nrm, -0.16)))), dirM(R, cross([0, 1, 0], nrm)));
    out.set('tool', mulM(basisM(fr.x, fr.y, fr.z, fr.o), moveM([0, -0.25, 0])));
  }

  // ---- Women: the plait on the chest, and one arm's basket.
  if (g.woman) {
    const swing = o.gait ? Math.sin((u - 0.1) * Math.PI * 4) * 0.05 * (o.run ? 2 : 1) : 0;
    const side = o.gait ? Math.sin((u - 0.12) * Math.PI * 2) * 0.05 : 0;
    const top: V3 = [0.09, 1.56, 0.03];
    const R = act ? mulM(calm(spine, 0.45), IDENT) : mulM(mulM(spine, rotX(-Math.max(0, swing))), rotZ(side));
    out.set('braid', atM(R, sub(add(q.P.get('spine_03')!, dirM(spine, sub(top, J.spine_03!))), dirM(R, top))));

    const sw = o.gait ? Math.sin((u - 0.08) * Math.PI * 2) * (o.run ? 0.17 : 0.1) : Math.sin(u * Math.PI * 2) * 0.012;
    const bob = o.gait ? Math.sin((u - 0.05) * Math.PI * 4) * 0.012 : 0;
    const away = act || o.crate || o.cart || id === 'death' || id === 'flee';
    if (away) {
      for (const b of ['ua', 'fa', 'hand']) { q.R.set(`${b}_b`, q.R.get(`${b}_l`)!); q.P.set(`${b}_b`, q.P.get(`${b}_l`)!); }
      close.b = close.l!;
      // Set down by her feet while she works; left behind while she hauls.
      out.set('basket', o.crate || o.cart || id === 'flee' ? GONE : atM(rotY(0.5), [0.6, 0.05, -0.42]));
    } else {
      const sh = q.P.get('ua_l')!;
      const W: V3 = [sh[0] + 0.075 + o.wide, sh[1] - 0.345 + bob + o.wide * 0.25, sh[2] + 0.235 + sw * 0.12];
      setArm(rest, q, 'l', W, [-0.32, 0.02, 1], [-0.35, 0.94, 0.02], [0.75, -0.4, -1], 'b');
      close.b = 0.55;
      // It hangs from the forearm, a little behind the swing.
      const e = q.P.get('fa_b')!, w = q.P.get('hand_b')!;
      const at = mad(mix3(e, w, 0.6), [0, 1, 0], 0.044);
      const along = norm([w[0] - e[0], 0, w[2] - e[2]]);
      const R2 = mulM(rotX(-sw * 0.8), basisM(cross([0, 1, 0], along), [0, 1, 0], along));
      out.set('basket', atM(mulM(R2, rotY(Math.PI / 2)), add(at, dirM(R2, [0.0, -BASKET_DROP, 0]))));
    }
  }

  // ---- The elder's staff.
  if (g.name === 'elder') {
    const LG = 1.1;
    if (o.crate || o.cart || act || id === 'death' || id === 'flee') {
      if (id === 'flee') out.set('staff', GONE); // dropped
      else if (o.crate || o.cart || id === 'death') {
        // Slung across the back.
        const at = add(q.P.get('spine_03')!, dirM(spine, [0.02, -0.02, -0.2]));
        const fr = aim(at, dirM(spine, [0.55, 1, -0.04]), dirM(spine, [0, 0, -1]));
        out.set('staff', mulM(basisM(fr.x, fr.y, fr.z, fr.o), [1, 0, 0, 0, 0, 1, 0, -0.85, 0, 0, 1, 0]));
      } else out.set('staff', atM(mulM(rotY(0.25), rotX(90 * D)), [-0.62, 0.02, -0.95])); // laid on the ground beside him
    } else {
      // Planted as the left foot takes the weight, carried back by the ground, lifted, swung on.
      let tip: V3 = [-0.43, 0, 0.25], gz = 0.24, gy = 0;
      if (o.gait) {
        const T = count / FPS;
        const on = o.run ? 0.42 : 0.6;
        const span = speed * T * on;
        const ph = (u + (o.run ? 0.1 : 0.02) + 1) % 1;
        const zf = 0.3 + span * 0.42;
        if (ph < on) tip = [-0.43, 0, zf - speed * T * ph];
        else { const s = (ph - on) / (1 - on); tip = [-0.43 - 0.03 * Math.sin(s * Math.PI), 0.09 * Math.sin(s * Math.PI), zf - span * (1 - smooth(0, 1, s))]; }
        gz = 0.24 + 0.36 * (tip[2] - (zf - span / 2)) * 0.8;
      }
      const sh = q.P.get('ua_r')!;
      gz += sh[2] * 0.6;
      tip = [tip[0] - o.wide, tip[1], tip[2]];
      const gx = -0.37 - o.wide * 0.75;
      gy = tip[1] + Math.sqrt(Math.max(0.2, LG * LG - (gz - tip[2]) ** 2 - (gx - tip[0]) ** 2));
      const G: V3 = [gx, gy, gz];
      const up = norm(sub(G, tip));
      const palm: V3 = [1, 0, 0.12];
      // Right hand: its x (thumb side) runs up the staff.
      const dir = norm(cross(palm, up));
      setArm(rest, q, 'r', wristFor(G, dir, palm), dir, palm, [-0.7, -0.5, -1]);
      close.r = 1.02;
      const fr = aim(tip, up, [0, 0, 1]);
      out.set('staff', basisM(fr.x, fr.y, fr.z, fr.o));
    }
  }

  // ---- Fingers
  for (const [k, side] of [['l', 'l'], ['r', 'r'], ...(g.woman ? [['b', 'l']] : [])] as ['l' | 'r' | 'b', 'l' | 'r'][]) {
    const a = rest.arm[side];
    const A = aim(a.W, a.dir, a.palm);
    const H = q.R.get(`hand_${k}`)!, W = q.P.get(`hand_${k}`)!;
    const M = atM(H, sub(W, dirM(H, a.W)));
    const c = close[k]!;
    const s = side === 'l' ? 1 : -1;
    const at = (x: number, y: number, z: number): V3 => add(a.W, add(add(mul(A.x, -s * x), mul(A.y, y)), mul(A.z, z)));
    // Knuckles, then the middle joints (both turn about the line across the palm).
    const f1 = turnM(A.x, c * 40 * D, at(0, 0.076, -0.002));
    const f2 = turnM(A.x, c * 80 * D, at(0, 0.108, 0.012));
    out.set(`f1_${k}`, mulM(M, f1));
    out.set(`f2_${k}`, mulM(M, mulM(f1, f2)));
    out.set(`th_${k}`, mulM(M, turnM(A.y, -s * Math.max(0, c) * 48 * D, at(0.02, 0.012, 0.004))));
  }
  return out;
}
/** From the top of the basket's handle down to its base. */
export const BASKET_DROP = 0.29;

// ---- Skirts ------------------------------------------------------------------------------------

function skirt(rest: Rest, id: ClipId, poses: Pose[], loop: boolean): { bones: Map<string, M34>[]; rings: V3[][][] } {
  const { g, body, joint: J } = rest;
  const R = g.rows.length;
  const y0 = g.rows[0]!;
  const dirs = Array.from({ length: DIRS }, (_, d): [number, number] => [Math.sin((d / DIRS) * Math.PI * 2), Math.cos((d / DIRS) * Math.PI * 2)]);
  // skirt() bends its angles a little: take the radius along each direction instead.
  const rad0 = g.rows.map((y) => dirs.map(([sx, sz]) => {
    let best = 0;
    for (let i = 0; i < 360; i++) {
      const p = body.skirt(i * D, y);
      const [x, z] = [p[0], p[2] + 0.022];
      const l = Math.hypot(x, z);
      if ((x * sx + z * sz) / l > 0.9995) best = Math.max(best, l);
    }
    return best;
  }));
  const restAt = (r: number, d: number): V3 => [dirs[d]![0] * rad0[r]![d]!, g.rows[r]!, dirs[d]![1] * rad0[r]![d]! - 0.022];
  const n = poses.length;
  interface Fr { o: V3; u: V3; side: V3; fwd: V3; k: number; need: number[][]; top: V3[]; base: number[][]; lap: { h: V3; k: V3; a: V3 }[] | null }
  const M = g.name === 'men' ? 0.02 : 0.016;
  const quick = /run|flee/.test(id) ? 0.02 : 0; // a kicking shin and heel need more room
  const thighs = g.name === 'men' && (quick || id === 'dig') ? 0.045 : 0;
  const frames: Fr[] = poses.map((q) => {
    const Rp = q.R.get('pelvis')!;
    const o = add(q.P.get('pelvis')!, dirM(Rp, sub([0, y0, -0.022], J.pelvis!)));
    const mid = mul(add(q.P.get('foot_l')!, q.P.get('foot_r')!), 0.5);
    const down = sub(mid, o);
    const plumb: V3 = [0, -1, 0];
    // It hangs straight down from someone upright, and along the legs of someone lying down.
    const lying = id === 'death' ? smooth(0.75, 0.35, -norm(down)[1]) : 0;
    const u = norm(mix3(add(mul(plumb, 0.8), mul(norm(down), 0.2)), norm(down), lying));
    const k = clamp(dot(down, u) / (y0 - SOLE), 0.3, 1);
    let fwd = mix3([0, 0, 1], dirM(Rp, [0, 0, 1]), id === 'death' ? 1 : 0.35);
    fwd = norm(mad(fwd, u, -dot(fwd, u)));
    const side = cross(mul(u, -1), fwd);
    // Spheres along both legs, in the ring's own frame.
    const balls: { s: number; x: number; z: number; r: number }[] = [];
    const push = (p: V3, r: number): void => { const v = sub(p, o); balls.push({ s: dot(v, u), x: dot(v, side), z: dot(v, fwd), r }); };
    for (const s of SIDES) {
      const [h, kn, a] = [q.P.get(`thigh_${s}`)!, q.P.get(`calf_${s}`)!, q.P.get(`foot_${s}`)!];
      for (let i = 1; i <= 7; i++) push(mix3(h, kn, i / 7), lerp(0.09, 0.066, i / 7) + thighs * (i / 7));
      for (let i = 1; i <= 7; i++) push(mix3(kn, a, i / 7), lerp(0.068, 0.044, i / 7) + (quick * i) / 7);
      if (g.name !== 'men') {
        // A long skirt has the shoe to clear as well, heel and toe.
        const F = q.R.get(`foot_${s}`)!;
        push(add(a, dirM(F, [0, -0.025, -0.045])), 0.06 + quick);
        push(add(a, dirM(F, [0, -0.035, 0.1])), 0.055 + quick);
      }
    }
    const depth = g.rows.map((y) => (y0 - y) * k);
    // Someone lying down: the cloth falls flat over the legs.
    const base = rad0.map((r, i) => r.map((v, d) => v * (1 - (i ? 0.72 : 0) * lying * dirs[d]![1] ** 2)));
    const rho = base.map((r) => [...r]);
    for (let it = 0; it < 30; it++)
      for (const b of balls) {
        let r = 0;
        while (r + 2 < R && b.s > depth[r + 1]!) r++;
        const past = b.s - depth[R - 1]!;
        // Legs below the hem don't push the cloth.
        if (past > b.r * 0.95) continue;
        const w = clamp((b.s - depth[r]!) / (depth[r + 1]! - depth[r]!));
        const br = past > 0 ? Math.sqrt(b.r * b.r - past * past) : b.r;
        for (let d = 0; d < DIRS; d++) {
          const e = (d + 1) % DIRS;
          const pd = lerp(rho[r]![d]!, rho[r + 1]![d]!, w), pe = lerp(rho[r]![e]!, rho[r + 1]![e]!, w);
          const ax = dirs[d]![0] * pd, az = dirs[d]![1] * pd, bx = dirs[e]![0] * pe, bz = dirs[e]![1] * pe;
          const ex = bx - ax, ez = bz - az, el = Math.hypot(ex, ez);
          const nx = -ez / el, nz = ex / el; // outward for this winding, checked below
          const sg = nx * (ax + bx) + nz * (az + bz) > 0 ? 1 : -1;
          const lam = ((b.x - ax) * ex + (b.z - az) * ez) / (el * el);
          if (lam < -0.15 || lam > 1.15) continue;
          const v = ((b.x - ax) * nx + (b.z - az) * nz) * sg + br + M;
          if (v <= 0) continue;
          const l = clamp(lam);
          const c = v / ((1 - l) ** 2 + l ** 2);
          const q2 = r === 0 ? w : 1; // the top row is sewn to the belt
          const wr = r === 0 ? 0 : 1 - w, we = w;
          const nn = wr * wr + we * we || 1;
          if (q2 < 0.15) continue;
          const nd = Math.max(0.5, (nx * dirs[d]![0] + nz * dirs[d]![1]) * sg), ne = Math.max(0.5, (nx * dirs[e]![0] + nz * dirs[e]![1]) * sg);
          rho[r]![d]! += (c * (1 - l) * wr) / nn / nd;
          rho[r]![e]! += (c * l * wr) / nn / ne;
          rho[r + 1]![d]! += (c * (1 - l) * we) / nn / nd;
          rho[r + 1]![e]! += (c * l * we) / nn / ne;
        }
      }
    // It goes no further out than round what pushes it (two pushes at one corner add up to a spike).
    if (!lying) for (let r = 1; r < R; r++) for (let d = 0; d < DIRS; d++) {
      let far = 0;
      for (const b of balls) if (b.s > depth[r - 1]! && b.s < (r + 1 < R ? depth[r + 1]! : depth[r]! + b.r)) far = Math.max(far, b.x * dirs[d]![0] + b.z * dirs[d]![1] + b.r + M);
      rho[r]![d] = Math.min(rho[r]![d]!, Math.max(base[r]![d]!, far / Math.cos(Math.PI / DIRS)));
    }
    // Pulled tight round what pushes it: no dents between two pushes, no points.
    for (let r = 1; r < R; r++)
      for (let it = 0; it < 6; it++)
        for (let d = 0; d < DIRS; d++) {
          const a = rho[r]![(d + 1) % DIRS]!, b = rho[r]![(d + DIRS - 1) % DIRS]!;
          const k = 1 - 0.75 * lying * dirs[d]![1] ** 2;
          rho[r]![d] = Math.max(rho[r]![d]!, ((2 * a * b) / (a + b)) * 0.78 * k, 0.6 * Math.max(a, b) * k);
        }
    // Cloth is only so long: a hem that is pushed out pulls the rows above it out too.
    if (!lying) for (let r = R - 1; r > 1; r--) for (let d = 0; d < DIRS; d++) rho[r - 1]![d] = Math.max(rho[r - 1]![d]!, rho[r]![d]! - (g.rows[r - 1]! - g.rows[r]!) * 0.72);
    // Cloth doesn't tuck back in under a push: each row at least hangs from the one above.
    for (let r = 2; r < R; r++) for (let d = 0; d < DIRS; d++) rho[r]![d] = Math.max(rho[r]![d]!, rho[r - 1]![d]! + (rad0[r]![d]! - rad0[r - 1]![d]!) * 0.6 * (1 - lying));
    // Knees up: the cloth lies over the thighs instead of hanging (sitting, kneeling, crouching).
    const legs = SIDES.map((s) => ({ h: q.P.get(`thigh_${s}`)!, k: q.P.get(`calf_${s}`)!, a: q.P.get(`foot_${s}`)! }));
    const lap = isAct(id) && legs.some((l) => l.k[1] > l.h[1] - 0.24) ? legs : null;
    return { o, u, side, fwd, k, lap, need: rho, base, top: dirs.map((_, d) => add(q.P.get('pelvis')!, dirM(Rp, sub(restAt(0, d), J.pelvis!)))) };
  });
  // In time: pushed out at once, falling back over a few frames; the cloth's girth is shared, so
  // where legs push it front and back it draws in at the sides.
  const rho = frames.map((f) => f.need.map((r) => [...r]));
  const fall = id === 'death' ? 0.3 : 0.16;
  for (let r = 1; r < R; r++)
    for (let d = 0; d < DIRS; d++) {
      let v = rad0[r]![d]!;
      for (let i = 0; i < n * (loop ? 3 : 1); i++) {
        const f = i % n;
        v = Math.max(frames[f]!.need[r]![d]!, v + (frames[f]!.base[r]![d]! - v) * fall);
        rho[f]![r]![d] = v;
      }
      const e = ease(rho.map((x) => x[r]![d]!), loop, 2);
      for (let f = 0; f < n; f++) rho[f]![r]![d] = Math.max(e[f]!, frames[f]!.need[r]![d]!);
    }
  const GIVE = g.name === 'men' && (/run|flee/.test(id) || id === 'dig') ? 1.15 : 1; // a short tunic rides up over a raised thigh
  const rings: V3[][][] = [];
  const bones = frames.map((fr, f) => {
    const P: V3[][] = [fr.top];
    rings.push(P);
    for (let r = 1; r < R; r++) {
      const row: V3[] = [];
      for (let d = 0; d < DIRS; d++) {
        const up = P[r - 1]![d]!;
        const L = len(sub(restAt(r, d), restAt(r - 1, d))) * GIVE;
        const c = add(fr.o, add(mul(fr.side, dirs[d]![0] * rho[f]![r]![d]!), mul(fr.fwd, dirs[d]![1] * rho[f]![r]![d]!)));
        // As far down as the cloth is long.
        const v = sub(c, up);
        const across = mad(v, fr.u, -dot(v, fr.u));
        const a = Math.min(len(across), L * 0.94);
        const fallTo = Math.sqrt(L * L - a * a);
        let p = add(up, add(len(across) > 1e-5 ? mul(norm(across), a) : [0, 0, 0], mul(fr.u, fallTo)));
        // What reaches the ground spreads out over it.
        if (p[1] < 0.014 && r > 0) {
          const out = len(across) > 0.02 ? norm(across) : add(mul(fr.side, dirs[d]![0]), mul(fr.fwd, dirs[d]![1]));
          const hy = Math.max(0, up[1] - 0.014), reachOut = Math.sqrt(Math.max(0, L * L - hy * hy)) * 0.8;
          p = [up[0] + out[0] * reachOut, 0.014, up[2] + out[2] * reachOut];
        }
        row.push(p);
      }
      P.push(row);
    }
    if (!fr.lap && GIVE > 1) offThighs(poses[f]!, P, 0.055);
    if (fr.lap) drape(fr.lap, P, (r, d) => len(sub(restAt(r, d), restAt(r - 1, d))), g.name === 'men' ? 0.022 : 0.018, g.name !== 'men');
    const out = new Map<string, M34>();
    for (let r = 0; r + 1 < R; r++)
      for (let d = 0; d < DIRS; d++) {
        const A0 = restAt(r, d), A1 = restAt(r + 1, d), B0 = P[r]![d]!, B1 = P[r + 1]![d]!;
        const wide = (pts: (r: number, d: number) => V3): number => {
          const a = (d + 1) % DIRS, b = (d + DIRS - 1) % DIRS;
          return (len(sub(pts(r, a), pts(r, b))) + len(sub(pts(r + 1, a), pts(r + 1, b)))) / 2;
        };
        const rest3: V3 = [dirs[d]![0], 0, dirs[d]![1]];
        let now3 = add(mul(fr.side, dirs[d]![0]), mul(fr.fwd, dirs[d]![1]));
        if (fr.lap) {
          // Cloth lying over a thigh faces up: its outside is found from the way it runs and the way round.
          const e = (d + 1) % DIRS, c = (d + DIRS - 1) % DIRS;
          const round = sub(add(P[r]![e]!, P[r + 1]![e]!), add(P[r]![c]!, P[r + 1]![c]!)), n3 = cross(sub(B1, B0), round);
          if (len(n3) > 1e-5) now3 = norm(n3);
        }
        const a = aim([0, 0, 0], sub(A0, A1), rest3), b = aim([0, 0, 0], sub(B0, B1), now3);
        const kx = clamp(wide((i, j) => P[i]![j]!) / wide(restAt), 0.6, 1.7), ky = len(sub(B0, B1)) / len(sub(A0, A1));
        const m = mulM(basisM(mul(b.x, kx), mul(b.y, ky), b.z), invM(basisM(a.x, a.y, a.z)));
        out.set(`s${r}${d}`, atM(m, sub(B0, dirM(m, A0))));
      }
    return out;
  });
  return { bones, rings };
}

/** Pushes a short tunic's cloth out of the thighs and knees, the shortest way. */
function offThighs(q: Pose, P: V3[][], room: number): void {
  for (const s of SIDES) {
    const h = q.P.get(`thigh_${s}`)!, k = q.P.get(`calf_${s}`)!, v = sub(k, h), l2 = dot(v, v);
    for (let r = 1; r < P.length; r++) for (let d = 0; d < DIRS; d++) {
      const p = P[r]![d]!, t = clamp(dot(sub(p, h), v) / l2), at = mad(h, v, t), n = sub(p, at), l = len(n), R = lerp(0.1, 0.075, t) + room;
      if (l < R && l > 1e-4 && t > 0.1) P[r]![d] = mad(at, n, R / l);
    }
  }
}

/** Lays the front of a skirt along raised thighs and over the knees, keeping its length, clear of the legs. */
function drape(legs: { h: V3; k: V3; a: V3 }[], P: V3[][], L: (r: number, d: number) => number, M: number, gown: boolean): void {
  const caps = legs.flatMap((l) => [{ a: l.h, b: l.k, r0: 0.1, r1: 0.075 }, { a: l.k, b: l.a, r0: 0.075, r1: 0.05 }]);
  // Out of the legs, the shortest way, but never down under a thigh.
  const clear = (p: V3, d: number): V3 => {
    const front = smooth(-0.1, 0.5, Math.cos((d / DIRS) * Math.PI * 2));
    for (let it = 0; it < 3; it++) for (const c of caps) {
      const v = sub(c.b, c.a), t = clamp(dot(sub(p, c.a), v) / dot(v, v));
      const at = mad(c.a, v, t), n = sub(p, at), r = lerp(c.r0, c.r1, t) + M, l = len(n);
      if (l >= r || (c === caps[0] || c === caps[2] ? t < 0.12 : false)) continue;
      const w = add(l > 1e-4 ? mul(n, 1 / l) : [0, 0, 0.1], [0, 0.7 * front, 0.15 * front]);
      p = mad(at, norm(w), r);
    }
    return p;
  };
  const thigh = legs.map((l) => norm(sub(l.k, l.h))), long = legs.map((l) => len(sub(l.k, l.h)));
  const hang = P.map((r) => r.map((p) => p));
  for (let r = 1; r < P.length; r++) for (let d = 0; d < DIRS; d++) {
    const a = (d / DIRS) * Math.PI * 2, front = Math.cos(a), left = smooth(-0.45, 0.45, Math.sin(a));
    const T = norm(mix3(thigh[1]!, thigh[0]!, left)), flat = clamp(-T[1] < 0.6 ? 1 : (1 + T[1]) / 0.4);
    const k = smooth(-0.25, 0.55, front) * flat;
    const was = norm(sub(hang[r]![d]!, hang[r - 1]![d]!));
    let run = 0;
    for (let i = 1; i < r; i++) run += L(i, d);
    const over = smooth(lerp(long[1]!, long[0]!, left) - 0.12, lerp(long[1]!, long[0]!, left) + 0.05, run + L(r, d) * 0.5);
    const go = norm(mix3(was, norm(mix3(T, [0, -1, 0.12], over)), k));
    P[r]![d] = mad(P[r - 1]![d]!, go, L(r, d));
  }
  for (let it = 0; it < 24; it++)
    for (let r = 1; r < P.length; r++) {
      for (let d = 0; d < DIRS; d++) {
        P[r]![d] = clear(P[r]![d]!, d);
        // Between two folds, and halfway down to this row, the cloth has to clear the legs too.
        const e = (d + 1) % DIRS;
        for (const [p, q] of [[P[r]![d]!, P[r]![e]!], [P[r - 1]![d]!, P[r]![d]!]] as [V3, V3][]) {
          const m = mix3(p, q, 0.5), by = sub(clear(m, q === P[r]![e] ? d + 0.5 : d), m);
          if (len(by) < 1e-5) continue;
          for (let i = 0; i < 3; i++) (q[i]! += by[i]! * 1.0), p !== P[0]![d] && r > 1 && (p[i]! += by[i]! * 0.6);
        }
      }
      for (let d = 0; d < DIRS; d++) {
        // It lies on the thighs, never up in a peak of its own; between the knees it hangs from one to the other.
        if (gown && (d === 1 || d === DIRS - 1)) {
          const c = caps[d === 1 ? 0 : 2]!, v = sub(c.b, c.a), t = clamp(dot(sub(P[r]![d]!, c.a), v) / dot(v, v)), at = mad(c.a, v, t), top = lerp(c.r0, c.r1, t) + M + 0.03;
          const n = sub(P[r]![d]!, at), l = len(n);
          if (n[1] > 0 && l > top) P[r]![d] = mad(at, n, top / l);
        } else if (gown && d === 0) P[r]![0]![1] = Math.min(P[r]![0]![1], (P[r]![1]![1] + P[r]![DIRS - 1]![1]) / 2 + 0.01);
        const up = P[r - 1]![d]!, v = sub(P[r]![d]!, up);
        P[r]![d] = mad(up, norm(v), clamp(len(v), L(r, d) * 0.7, L(r, d) * 1.06));
        if (P[r]![d]![1] < 0.014) P[r]![d]![1] = 0.014;
      }
    }
}

// ---- Keeping clear of the skirt ------------------------------------------------------------------

const atPoint = (m: M34, p: V3): V3 => add(posM(m), dirM(m, p));
/** Round the basket's rim, belly and base, in its own space. */
const RIM: V3[] = [0, 0.09, 0.17].flatMap((y) => Array.from({ length: 12 }, (_, i): V3 => [0.15 * Math.sin((i / 12) * Math.PI * 2), y, 0.12 * Math.cos((i / 12) * Math.PI * 2)]));

/** How far a point is outside the skirt's rings (below 0: under the cloth); 1 above or below it. */
function outside(rings: V3[][], p: V3): number {
  const ring: [number, number][] = [];
  for (let d = 0; d < DIRS; d++) {
    let at: [number, number] | null = null;
    for (let r = 0; r + 1 < rings.length && !at; r++) {
      const a = rings[r]![d]!, b = rings[r + 1]![d]!;
      if (p[1] <= a[1] && p[1] >= b[1]) { const k = (a[1] - p[1]) / Math.max(1e-6, a[1] - b[1]); at = [lerp(a[0], b[0], k), lerp(a[2], b[2], k)]; }
    }
    if (!at) return 1;
    ring.push(at);
  }
  let worst = -9;
  for (let d = 0; d < DIRS; d++) {
    const a = ring[d]!, b = ring[(d + 1) % DIRS]!;
    const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1;
    // The rings go round from +Z to +X: outward is to this side. The cloth bulges a little past the straight line.
    worst = Math.max(worst, ((p[0] - a[0]) * -ez + (p[2] - a[1]) * ex) / l);
  }
  return worst - 0.018;
}
/** The least amount per frame that satisfies `ok`, eased so nothing jumps. */
function needed(n: number, loop: boolean, max: number, step: number, ok: (f: number, k: number) => boolean): number[] {
  const need = Array.from({ length: n }, (_, f) => { let k = 0; while (k < max && !ok(f, k)) k += step; return k; });
  const wide = need.map((_, f) => { let m = 0; for (let j = -4; j <= 4; j++) m = Math.max(m, need[loop ? (f + j + n) % n : clamp(f + j, 0, n - 1)]!); return m; });
  return ease(wide, loop, 4);
}
/** Hanging arms swing out past the skirt instead of through it. */
function clearArms(rest: Rest, poses: Pose[], rings: V3[][][], loop: boolean): void {
  for (const [k, s] of [['l', 1], ['r', -1]] as const) {
    const turned = (q: Pose, a: number): Pose => {
      const m = rotZ(s * a), S = q.P.get(`ua_${k}`)!;
      const R = new Map(q.R), P = new Map(q.P);
      for (const b of ['ua', 'fa', 'hand']) (R.set(`${b}_${k}`, mulM(m, q.R.get(`${b}_${k}`)!)), P.set(`${b}_${k}`, add(S, dirM(m, sub(q.P.get(`${b}_${k}`)!, S)))));
      return { R, P };
    };
    const ang = needed(poses.length, loop, 0.7, 0.04, (f, a) => {
      const q = turned(poses[f]!, a);
      const h = handFrame(rest, q, k);
      const pts = [mix3(q.P.get(`fa_${k}`)!, h.o, 0.5), h.o, ...[-0.035, 0.035].flatMap((x) => [0.05, 0.1, 0.15].flatMap((y) => [inHand(h, [x, y, 0]), inHand(h, [x, y, 0.03])]))];
      return pts.every((p) => outside(rings[f]!, p) > (rest.g.woman ? 0.02 : 0.006));
    });
    poses.forEach((q, f) => { const t = turned(q, ang[f]!); q.R = t.R; q.P = t.P; });
  }
}
void ptM;
