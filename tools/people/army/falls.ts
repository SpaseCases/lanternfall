// 7k: how a man on foot goes down when he's killed, besides the library's own crumple (`death`): knocked on his back by a
// blow from the front, down on his knees and his face by one from behind, dropped on his side by an arrow.
// Each is a handful of key poses blended joint by joint. The feet are the pivot and the lowest part of him rests on the
// ground in every frame, so nobody sinks in or hangs in the air. Weapon and shield stay in his hands and end flat on the
// ground. x is his left, y up, z the way he faced.

import { add, clamp, lerp, mul, norm, sub, type V3 } from '../mesh.ts';
import { hold, shieldTo } from './moments.ts';
import { bones, nodeOf, org, qaxis, qfrom, qmul, shift, slerp, turn, type Pose, type Q } from './rig.ts';
import type { Fall } from '../../../src/data/armyClips.ts';

const D = Math.PI / 180;
/** What he holds: the radius of what's in each hand (0: nothing), and whether there's a shield on the left arm. */
export interface Held { right: number; shield: boolean; left: number; /** A spear: too long to swing down point first. */ long: boolean }
type Low = (p: Pose) => number;
type Ease = 'in' | 'out' | 'smooth';
const EASE: Record<Ease, (u: number) => number> = { in: (u) => u * u, out: (u) => 1 - (1 - u) ** 2, smooth: (u) => u * u * (3 - 2 * u) };

const copy = (p: Pose): Pose => ({ t: p.t.map((v) => [...v] as V3), r: p.r.map((q) => [...q] as Q) });
const blend = (a: Pose, b: Pose, u: number): Pose => ({ t: a.t.map((v, i) => v.map((x, k) => lerp(x, b.t[i]![k]!, u)) as V3), r: a.r.map((q, i) => slerp(q, b.r[i]!, u)) });
const side = (s: number): 'l' | 'r' => (s > 0 ? 'l' : 'r');
/** Turn a limb's bones to point along `ways`, from the root out. */
function limb(p: Pose, names: string[], ways: V3[]): void {
  ways.forEach((w, i) => { const b = bones(p); turn(p, names[i]!, qfrom(norm(sub(org(b, names[i + 1]!), org(b, names[i]!))), norm(w))); });
}
const leg = (p: Pose, s: number, ...ways: [thigh: V3, calf: V3, foot: V3]): void => limb(p, [`thigh_${side(s)}`, `calf_${side(s)}`, `foot_${side(s)}`, `ball_${side(s)}`], ways);
const arm = (p: Pose, s: number, ...ways: [upper: V3, fore: V3]): void => limb(p, [`upperarm_${side(s)}`, `lowerarm_${side(s)}`, `hand_${side(s)}`], ways);
const pitch = (deg: number): Q => qaxis([1, 0, 0], deg * D); // + is forward
const roll = (deg: number): Q => qaxis([0, 0, 1], deg * D); // + is to his right
const spin = (deg: number): Q => qaxis([0, 1, 0], deg * D); // + is to his left
const settle = (p: Pose, low: Low): Pose => { shift(p, [0, -low(p), 0]); return p; };

/** Where each arm comes to rest in each fall, from its shoulder: the fist, the way the haft points, the elbow; and the shield's wrist and face. */
const REST: Record<Fall, { r: [V3, V3, V3]; l: [V3, V3, V3]; shield: [V3, V3, V3]; bare: [V3, V3][] }> = {
  // On his back, his head away: arms fallen open.
  death: { r: [[-0.4, 0.05, 0.2], [-0.45, 0, 1], [-1, 0.1, 0]], l: [[0.42, 0.05, 0.12], [0.3, 0, 1], [1, 0.1, 0]], shield: [[0.44, 0.15, 0.12], [1, 0.35, -0.3], [-0.08, -1, 0]], bare: [[[-0.9, -0.1, 0.35], [-0.7, 0, 0.7]], [[0.95, -0.1, 0.1], [0.8, 0, 0.6]]] },
  'fall-back': { r: [[-0.43, 0.07, -0.12], [-0.8, 0, -0.6], [-1, 0.1, 0.3]], l: [[0.42, 0.05, 0.14], [0.35, 0, 1], [1, 0.1, 0]], shield: [[0.44, 0.15, 0.1], [1, 0.35, -0.3], [-0.08, -1, 0]], bare: [[[-0.95, -0.1, -0.15], [-0.5, 0, -0.85]], [[0.9, -0.1, 0.4], [0.75, 0, 0.6]]] },
  // On his face, his head ahead: the weapon arm thrown out in front, the other by his side.
  'fall-front': { r: [[-0.28, 0.05, 0.36], [-0.3, 0, 1], [-1, 0.1, 0]], l: [[0.36, 0.05, -0.2], [0.5, 0, -1], [1, 0.1, 0]], shield: [[0.4, 0.1, 0.16], [1, 0.1, -0.2], [0.05, 1, 0]], bare: [[[-0.75, -0.1, 0.6], [0.1, 0, 1]], [[0.8, -0.1, -0.5], [0.35, 0, -0.95]]] },
  // On his right side, his head to his right: both arms out ahead of him.
  'fall-side': { r: [[-0.12, 0.08, 0.46], [-1, 0, 0.35], [-0.3, 1, 0.2]], l: [[0.1, 0.05, 0.42], [0.4, 0, 1], [0.6, 0.6, 0.4]], shield: [[0.16, 0.12, 0.4], [0.6, 0.7, 0.2], [0.05, 1, 0.1]], bare: [[[-0.3, -0.05, 0.95], [-0.5, 0, 0.8]], [[0.2, -0.45, 0.85], [0.1, -0.1, 1]]] },
};
/** Lay the arms, and what they hold, on the ground. `p` lies there already. */
export function groundArms(p: Pose, id: Fall, h: Held, low: Low): Pose {
  const q = settle(copy(p), low), w = REST[id];
  for (const s of [-1, 1]) {
    const S = org(bones(q), `upperarm_${side(s)}`), at = (v: V3): V3 => [S[0] + v[0], v[1], S[2] + v[2]];
    const [o, y, pole] = s < 0 ? w.r : w.l;
    if (s > 0 && h.shield) shieldTo(q, at(w.shield[0]), w.shield[1], w.shield[2]);
    else if (s < 0 ? h.right : h.left) hold(q, s, at(o), y, s < 0 ? h.right : h.left, pole, undefined, 0.02);
    else arm(q, s, ...(w.bare[s < 0 ? 0 : 1]! as [V3, V3]));
  }
  return q;
}

/** The arms of one pose on another: what he holds comes down already flat, instead of point first through the ground. */
const armsOf = (p: Pose, from: Pose): void => { for (const s of [-1, 1]) for (const n of ['clavicle', 'upperarm', 'lowerarm', 'hand']) { const i = nodeOf(`${n}_${side(s)}`); p.r[i] = [...from.r[i]!] as Q; } };

export interface FallClip { id: Fall; seconds: number; at: (t: number) => Pose }
type Key = [t: number, pose: Pose, ease: Ease, feet: [x: number, z: number]];

/** The three falls, from standing as in `P0`. */
export function falls(P0: Pose, h: Held, low: Low): FallClip[] {
  /** Upright, turned as a whole by `q` about the hips: the start of every key. */
  const body = (q: Q, arms: Pose = P0): Pose => { const p = copy(arms); turn(p, 'pelvis', q); return p; };
  const bow = (p: Pose, back: number, head = 0): void => { for (const b of ['spine_01', 'spine_02', 'spine_03']) turn(p, b, pitch(back / 3)); if (head) { turn(p, 'neck_01', pitch(head / 2)); turn(p, 'Head', pitch(head / 2)); } };
  const clips: FallClip[] = [];
  const make = (id: Fall, seconds: number, keys: Key[]): void => {
    const ball = (p: Pose): V3 => { const b = bones(p); return mul(add(org(b, 'ball_l'), org(b, 'ball_r')), 0.5); }, home = ball(P0);
    clips.push({
      id, seconds,
      at: (t) => {
        let k = 0;
        while (k + 2 < keys.length && keys[k + 1]![0] <= t) k++;
        const [t0, a, , f0] = keys[k]!, [t1, b, e, f1] = keys[k + 1]!, u = EASE[e](clamp((t - t0) / (t1 - t0))), p = blend(a, b, u), now = ball(p);
        shift(p, [home[0] + lerp(f0[0], f1[0], u) - now[0], 0, home[2] + lerp(f0[1], f1[1], u) - now[2]]);
        return settle(p, low);
      },
    });
  };

  {
    // Knocked back: the chest caves in, the feet go out from under him, flat on his back with his heels up, then still.
    const jolt = body(pitch(-6));
    bow(jolt, 16, 14);
    leg(jolt, 1, [0.1, -1, 0.25], [0.02, -1, -0.12], [0.12, -0.3, 1]);
    leg(jolt, -1, [-0.1, -1, -0.12], [-0.04, -1, -0.45], [-0.15, -0.5, 0.9]);
    const tip = body(pitch(-42));
    bow(tip, 24, 18);
    leg(tip, 1, [0.12, -0.5, 0.85], [0.04, -0.95, 0.25], [0.12, 0.2, 1]);
    leg(tip, -1, [-0.14, -0.8, 0.55], [-0.06, -1, 0.05], [-0.15, 0, 1]);
    if (!h.shield) arm(tip, 1, [0.75, 0.1, 0.6], [0.35, 0.5, 0.75]);
    arm(tip, -1, [-0.8, 0, 0.55], [-0.45, 0.5, 0.7]);
    const land = body(pitch(-88));
    bow(land, 10, 16);
    leg(land, 1, [0.14, 0.4, 0.9], [0.06, 0.05, 1], [0.1, 0.9, 0.5]);
    leg(land, -1, [-0.18, 0.28, 0.95], [-0.08, -0.25, 1], [-0.15, 0.9, 0.4]);
    arm(land, -1, [-0.85, 0.35, -0.2], [-0.6, 0.5, -0.5]);
    if (!h.shield) arm(land, 1, [0.9, 0.3, 0.1], [0.7, 0.55, 0.2]);
    let lie = body(pitch(-90));
    leg(lie, 1, [0.2, 0, 1], [0.12, -0.02, 1], [0.45, 0.85, 0.3]);
    leg(lie, -1, [-0.4, 0.42, 0.85], [0.1, -0.5, 0.9], [-0.35, 0.35, 0.9]);
    turn(lie, 'neck_01', spin(0));
    turn(lie, 'Head', qmul(roll(0), qaxis([0, 0, 1], 38 * D)));
    lie = groundArms(lie, 'fall-back', h, low);
    make('fall-back', 1.5, [[0, P0, 'out', [0, 0]], [0.13, jolt, 'out', [0, 0]], [0.42, tip, 'smooth', [0, 0.1]], [0.74, land, 'in', [0, 0.3]], [1.06, lie, 'smooth', [0, 0.3]], [1.5, lie, 'smooth', [0, 0.3]]]);
  }
  {
    // Struck from behind: thrown onto his toes, his knees give, and he goes over on his face.
    const jolt = body(pitch(8));
    bow(jolt, -16, -22);
    leg(jolt, 1, [0.1, -1, 0.35], [0.02, -1, -0.25], [0.12, -0.3, 1]);
    leg(jolt, -1, [-0.1, -1, -0.2], [-0.03, -0.85, -0.6], [-0.1, -0.8, 0.6]);
    const knees = body(pitch(10));
    bow(knees, 20, 22);
    leg(knees, 1, [0.16, -1, 0.22], [0.06, -0.16, -1], [0.05, -0.55, -0.85]);
    leg(knees, -1, [-0.16, -1, 0.02], [-0.06, -0.14, -1], [-0.05, -0.55, -0.85]);
    const land = body(pitch(84));
    bow(land, -6, -14);
    for (const s of [1, -1]) leg(land, s, [0.12 * s, -0.1, -1], [0.05 * s, s > 0 ? 0.45 : 0.25, -1], [0.05 * s, 0.1, -1]);
    arm(land, -1, [-0.7, -0.1, 0.7], [-0.3, 0.1, 0.95]);
    // The shield arm too: folded under him it would go through the ground.
    arm(land, 1, [0.85, -0.1, 0.2], [0.3, 0, 0.9]);
    let lie = body(pitch(89));
    leg(lie, 1, [0.32, 0, -1], [0.05, 0.03, -1], [0.35, -0.2, -0.9]);
    leg(lie, -1, [-0.14, 0, -1], [-0.1, 0.03, -1], [-0.3, -0.2, -0.95]);
    turn(lie, 'neck_01', roll(-24));
    turn(lie, 'Head', roll(-42));
    lie = groundArms(lie, 'fall-front', h, low);
    if (h.right || h.left || h.shield) armsOf(land, lie);
    make('fall-front', 1.6, [[0, P0, 'out', [0, 0]], [0.15, jolt, 'out', [0, 0]], [0.55, knees, 'in', [0, -0.05]], [0.98, land, 'in', [0, -0.1]], [1.25, lie, 'smooth', [0, -0.1]], [1.6, lie, 'smooth', [0, -0.1]]]);
  }
  {
    // An arrow: he jerks, his legs go at once, and he drops on his right side and curls.
    const jolt = body(spin(-14));
    bow(jolt, 14, -16);
    turn(jolt, 'spine_03', spin(-16));
    leg(jolt, 1, [0.12, -1, 0.3], [0.02, -1, -0.2], [0.2, -0.3, 1]);
    leg(jolt, -1, [-0.12, -1, 0.15], [-0.02, -1, -0.3], [-0.2, -0.3, 1]);
    const buckle = body(qmul(roll(38), spin(-10)));
    bow(buckle, 28, 20);
    leg(buckle, 1, [0.35, -0.75, 0.7], [0.3, -0.95, -0.4], [0.15, -0.3, 1]);
    leg(buckle, -1, [0.1, -0.75, 0.75], [0.25, -0.75, -0.75], [-0.05, -0.4, 1]);
    arm(buckle, -1, [-0.45, -0.25, 0.85], [-0.5, 0.35, 0.8]);
    const land = body(roll(86));
    bow(land, 20, 10);
    arm(land, -1, [-0.25, 0.1, 0.95], [-0.6, 0.25, 0.75]);
    leg(land, 1, [0.85, 0.12, 0.55], [0.85, 0, -0.4], [0.75, 0, 0.6]);
    leg(land, -1, [0.8, -0.05, 0.7], [0.7, 0, -0.7], [0.7, 0, 0.7]);
    let lie = body(qmul(pitch(0), roll(90)));
    for (const b of ['spine_01', 'spine_02', 'spine_03']) turn(lie, b, spin(-9));
    turn(lie, 'Head', spin(-16));
    leg(lie, 1, [0.72, -0.06, 0.75], [0.8, -0.1, -0.62], [0.72, 0, 0.7]);
    leg(lie, -1, [0.95, 0, 0.3], [0.85, 0, -0.52], [0.8, 0, 0.6]);
    lie = groundArms(lie, 'fall-side', h, low);
    if (h.long) armsOf(land, lie);
    make('fall-side', 1.2, [[0, P0, 'out', [0, 0]], [0.09, jolt, 'out', [0, 0]], [0.34, buckle, 'smooth', [0, 0]], [0.62, land, 'in', [0.1, 0]], [0.86, lie, 'smooth', [0.12, 0]], [1.2, lie, 'smooth', [0.12, 0]]]);
  }
  return clips;
}

