// Army look study: the game's clips with the hold corrections the bake makes, plus arm IK for
// two-handed holds. Everything here is a rule on the skeleton, so it carries over to the bake.

import { add, clamp, cross, dot, len, mad, mul, norm, sub, type V3 } from '../mesh.ts';
import { handFrame } from './hand.ts';
import { bones, clip, minv, mm, mp, mv, org, qaxis, qfrom, rotOf, sample, setRot, turn, type Bones, type M, type Pose, type Q } from './rig.ts';
import { BIND, BINV } from './skin.ts';
import { gripFrame } from './hand.ts';

const D = Math.PI / 180;
const E = (s: number): 'l' | 'r' => (s > 0 ? 'l' : 'r');
/** A bind-space direction or point carried by a bone. */
export const carried = (b: Bones, bone: string): M => mm(b.get(bone)!, BINV.get(bone)!);
/** The held handle's axis now, thumb side up. */
export const fistAxis = (b: Bones, s: number): V3 => norm(mv(carried(b, `hand_${E(s)}`), gripFrame(s, 0.0165).y));
export const gripNow = (b: Bones, s: number, r: number, aslant = 0): { o: V3; x: V3; y: V3; z: V3 } => { const m = carried(b, `hand_${E(s)}`), g = gripFrame(s, r, aslant); return { o: mp(m, g.o), x: mv(m, g.x), y: mv(m, g.y), z: mv(m, g.z) }; };
/** Turn the wrist by the smallest turn that points the handle along `d`. */
export function aimFist(p: Pose, s: number, d: V3): void { turn(p, `hand_${E(s)}`, qfrom(fistAxis(bones(p), s), norm(d))); }
/** Roll the hand about the handle. */
export function rollFist(p: Pose, s: number, deg: number): void { turn(p, `hand_${E(s)}`, qaxis(fistAxis(bones(p), s), deg * D)); }

/** Put the wrist at `to` (two-bone IK); `pole` where the elbow should point. */
export function reach(p: Pose, s: number, to: V3, pole: V3): number {
  const e = E(s);
  const b0 = bones(p);
  const S = org(b0, `upperarm_${e}`), El = org(b0, `lowerarm_${e}`), W = org(b0, `hand_${e}`);
  const a = len(sub(El, S)), c = len(sub(W, El));
  let d = sub(to, S);
  const L = clamp(len(d), Math.abs(a - c) + 0.01, (a + c) * 0.998);
  const miss = Math.abs(len(d) - L);
  d = norm(d);
  const k = (a * a + L * L - c * c) / (2 * a * L);
  const q = norm(mad(pole, d, -dot(pole, d)));
  const elbow = add(S, add(mul(d, a * k), mul(q, a * Math.sqrt(Math.max(0, 1 - k * k)))));
  turn(p, `upperarm_${e}`, qfrom(norm(sub(El, S)), norm(sub(elbow, S))));
  const b1 = bones(p);
  const E1 = org(b1, `lowerarm_${e}`), W1 = org(b1, `hand_${e}`);
  turn(p, `lowerarm_${e}`, qfrom(norm(sub(W1, E1)), norm(sub(add(S, mul(d, L)), E1))));
  return miss;
}
/** Full hand placement: the grip's middle at `o`, the handle along `y`, knuckles toward `x`. */
export function grab(p: Pose, s: number, o: V3, y: V3, x: V3, r: number, pole: V3, aslant = 0): number {
  const g = gripFrame(s, r, aslant);
  y = norm(y);
  x = norm(mad(x, y, -dot(x, y)));
  const z = cross(x, y);
  // Rotation taking the bind grip frame to the wanted one, on the hand's bind rotation.
  const R = (f: { x: V3; y: V3; z: V3 }): M => [f.x[0], f.y[0], f.z[0], 0, f.x[1], f.y[1], f.z[1], 0, f.x[2], f.y[2], f.z[2], 0];
  const T = mm(R({ x, y, z }), minv(R(g)));
  const wrist = add(o, mv(T, sub(handFrame(s).o, g.o)));
  const miss = reach(p, s, wrist, pole);
  setRot(p, `hand_${E(s)}`, rotOf(mm(T, BIND.get(`hand_${E(s)}`)!)));
  return miss;
}
/** How far the wrist is bent from the forearm's line, degrees. */
export function wristBend(b: Bones, s: number): number {
  const e = E(s);
  const f = norm(sub(org(b, `hand_${e}`), org(b, `lowerarm_${e}`)));
  const h = norm(mv(carried(b, `hand_${e}`), handFrame(s).y));
  return Math.acos(clamp(dot(f, h), -1, 1)) / D;
}
const chestTurn = (b: Bones): Q => {
  const m = carried(b, 'spine_03');
  const f = mv(m, [0, 0, 1]);
  return qaxis([0, 1, 0], Math.atan2(f[0], f[2]));
};
const fwdOf = (b: Bones): V3 => { const f = mv(carried(b, 'spine_03'), [0, 0, 1]); return norm([f[0], 0, f[2]]); };

export type Move = 'idle' | 'walk' | 'run' | 'chop' | 'death' | 'interact';
export const CLIP: Record<Move, string> = { idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', chop: 'Sword_Attack', death: 'Death01', interact: 'Interact' };
export interface Hold {
  /** Degrees below level the weapon points while standing, walking and running. */
  carry?: number;
  torch?: boolean;
  /** Clip used for the strike. */
  strike?: string;
}
/** A game clip as the bake would write it. */
export function base(move: Move, t: number, h: Hold): Pose {
  const name = move === 'chop' ? h.strike ?? CLIP.chop : CLIP[move];
  const p = sample(name, t % (clip(name).seconds + 1e-6));
  if (h.torch && move !== 'death') {
    const q = sample('Idle_Torch_Loop', 0);
    const b = bones(p), hold = bones(q);
    void hold;
    copyArm(p, q);
    void b;
    const n = bones(p);
    aimFist(p, 1, [0, 1, 0]);
    void n;
  }
  if (h.carry !== undefined && (move === 'idle' || move === 'walk' || move === 'run')) {
    const b = bones(p), f = fwdOf(b), a = h.carry * D;
    const right: V3 = norm(cross(f, [0, 1, 0]));
    aimFist(p, -1, add(mad(mul(f, Math.cos(a)), [0, 1, 0], -Math.sin(a)), mul(right, 0.18)));
    if (move === 'idle') turn(p, 'upperarm_r', qaxis(f, -4 * D));
  }
  return p;
}
import { nodeOf } from './rig.ts';
function copyArm(p: Pose, q: Pose): void { for (const n of ['clavicle_l', 'upperarm_l', 'lowerarm_l']) p.r[nodeOf(n)] = [...q.r[nodeOf(n)]!] as Q; }
export { chestTurn, fwdOf, copyArm };
