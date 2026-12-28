// The army's animations: every clip of every kind of fighter as posed frames for the crowd files.
// Legs, hips and back come from the game's own clips; the arms are solved once at a few key
// poses (moments.ts: fists on handles, wrists and forearms inside what an arm does, nothing
// through the body), kept as bone turns against the chest, and blended from key to key. A second
// hand on a haft is put back on it in every frame, and a bow's string, limbs and arrow follow the hands.

import { add, clamp, cross, dot, len, lerp, mad, mul, norm, sub, type V3 } from '../mesh.ts';
import { buildFighter, rollFighter, type Fighter, type Role } from './cast.ts';
import { gripFrame, handFrame } from './hand.ts';
import { PLAIN_FACE } from '../head.ts';
import type { LordName } from './lords.ts';
import { asBroadAs, bulk, chest, clearArm, dirs, forearmRoll, hold, kitOf, lean, moment, shieldTo, straight, twist, type Kit } from './moments.ts';
import { base, carried, fwdOf, gripNow, reach, wristBend } from './pose.ts';
import { bones, clip, minv, mm, mp, mv, nodeOf, org, qaxis, qfrom, rotOf, sample, setRot, shift, slerp, trs, turn, type Bones, type M, type Pose, type Q } from './rig.ts';
import { bend, BIND, cloakAngle, cloakAt, type Rigged } from './skin.ts';
import { arrowFrame, DRAWN, HOLD, quiverFrame, shieldFrame, SLING_LEN, STRING_X } from './weapons.ts';
import { falls, groundArms } from './falls.ts';
import { HEAVY, ARMY_CLIPS, isFall, type ArmyClip } from '../../../src/data/armyClips.ts';

export const FPS = 30;
const D = Math.PI / 180;
export type Kind = 'raiders' | 'brute' | 'chief' | 'swords' | 'spear' | 'archer' | 'hunter' | 'slinger' | 'general' | 'general-axe' | 'general-bow' | 'general-held' | 'bearer' | `lord-${LordName}`;
const LORD = { height: 1, left: null, shield: null, quiver: false } as const;
/** Who shares each set of frames: [role, seed, outfit], the first outfit of each role is the plain-named file. */
export const KINDS: Record<Kind, { role: Role; seed: number; kit: number; force?: Partial<Fighter> }[]> = {
  raiders: [...[0, 1, 2].map((k) => ({ role: 'reaver' as Role, seed: [2, 3, 4][k]!, kit: k })), ...[0, 1, 2].map((k) => ({ role: 'scout' as Role, seed: [2, 3, 4][k]!, kit: k }))],
  brute: [0, 1, 2].map((k) => ({ role: 'brute' as Role, seed: 2 + k, kit: k })),
  chief: [0, 1, 2].map((k) => ({ role: 'chief' as Role, seed: 2 + k, kit: k })),
  swords: (['knight', 'sergeant', 'captain'] as Role[]).flatMap((role) => [0, 1, 2].map((k) => ({ role, seed: 2 + k, kit: k }))),
  spear: [0, 1, 2].map((k) => ({ role: 'spearman' as Role, seed: 2 + k, kit: k })),
  archer: [0, 1, 2].map((k) => ({ role: 'archer' as Role, seed: 2 + k, kit: k })),
  // 8: the raiders' shooters: hooded scouts with bows, and slingers out of both bands.
  hunter: [0, 1, 2].map((k) => ({ role: 'scout' as Role, seed: 5 + k, kit: k, force: { right: null, left: 'bow', quiver: true } })),
  slinger: ([['reaver', 1], ['scout', 1], ['reaver', 2]] as [Role, number][]).map(([role, kit], k) => ({ role, seed: 8 + k, kit, force: { right: 'sling', left: null } })),
  general: [{ role: 'general', seed: 2, kit: 0 }],
  'general-axe': [{ role: 'general', seed: 2, kit: 0, force: { right: 'general-axe', shield: null, left: null } }],
  'general-bow': [{ role: 'general', seed: 2, kit: 0, force: { right: null, left: 'general-bow', shield: null, quiver: true } }],
  // The squad's standard-bearer (foot): the banner where his weapon was.
  bearer: [0, 1, 2].map((k) => ({ role: 'knight' as Role, seed: 2 + k, kit: k, force: { right: 'banner', shield: null, left: null } })),
  // 34: the warlords, one of each, after their portraits.
  'lord-torch': [{ role: 'chief', seed: 3, kit: 0, force: { ...LORD, lord: 'torch', right: 'firebrand', girth: 1.04, skin: '#c07d55', hair: '#7a2513', face: { ...PLAIN_FACE, brow: 1.7, nose: 1.1, noseW: 1.15, cheek: 1.2, gaunt: 0.5, eye: 1.08, soft: 0.05 } } }],
  'lord-widow': [{ role: 'chief', seed: 4, kit: 0, force: { ...LORD, lord: 'widow', right: 'glaive', girth: 0.96, skin: '#ecd2c0', hair: '#55525c', face: { ...PLAIN_FACE, jaw: 0.86, chin: 0.92, nose: 1.0, noseW: 0.85, brow: 0.6, cheek: 1.3, gaunt: 0.75, eye: 1.1, lips: 1.15, soft: 0.35 } } }],
  'lord-hammer': [{ role: 'chief', seed: 5, kit: 0, force: { ...LORD, lord: 'hammer', right: 'warhammer', girth: 1.2, skin: '#d39a72', hair: '#5d5954', face: { ...PLAIN_FACE, jaw: 1.22, chin: 1.3, nose: 1.15, noseW: 1.2, brow: 1.6, eye: 0.98, soft: 0 } } }],
  'lord-rider': [{ role: 'chief', seed: 6, kit: 0, force: { ...LORD, lord: 'rider', right: 'sabre', shield: 'round-rays', girth: 1.0, skin: '#b47a52', hair: '#221813', face: { ...PLAIN_FACE, jaw: 0.98, chin: 1.1, nose: 1.12, hook: 1, brow: 1.4, cheek: 1.2, gaunt: 0.5, soft: 0.05 } } }],
  // 9: a captive, his weapons taken.
  'general-held': [{ role: 'general', seed: 2, kit: 0, force: { right: null, left: null, shield: null } }],
};
export const fighterOf = (o: { role: Role; seed: number; kit: number; force?: Partial<Fighter> }): Fighter => rollFighter(o.role, o.seed, { kit: o.kit, ...(o.role === 'reaver' || o.role === 'scout' ? { left: null } : {}), ...o.force });

// ---- Bones -----------------------------------------------------------------------------------

const BODY = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', ...['l', 'r'].flatMap((e) => ['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball'].map((n) => `${n}_${e}`))];
const CLOAKED: Kind[] = ['brute', 'chief', 'swords', 'general', 'general-axe', 'general-bow', 'general-held', 'bearer', 'lord-torch', 'lord-widow', 'lord-hammer', 'lord-rider'];
/** Who draws a bow: string, limbs and arrow on bones of their own. */
const BOWS: Kind[] = ['archer', 'hunter', 'general-bow'];
export const BONES_OF = (k: Kind): string[] => [...BODY, ...(CLOAKED.includes(k) ? ['cloak'] : []), ...(k === 'raiders' ? ['torch'] : []), ...(BOWS.includes(k) ? ['nock', 'limb_u', 'limb_d', 'arrow'] : []), ...(k === 'slinger' ? ['sling', 'stone'] : [])];

// ---- Arm keys --------------------------------------------------------------------------------

const ARM = (s: number): string[] => ['clavicle', 'upperarm', 'lowerarm', 'hand'].map((n) => `${n}_${s > 0 ? 'l' : 'r'}`);
interface Off { l: number; q: Q }
/** An arm against the chest; `off`: for a second hand on a haft, how far up it from the first and turned how. */
interface Key { r: Q[]; off?: Off }
type Ease = 'lin' | 'smooth' | 'in' | 'out';
type Track = [t: number, key: Key, ease?: Ease][];
const EASE: Record<Ease, (u: number) => number> = { lin: (u) => u, smooth: (u) => u * u * (3 - 2 * u), in: (u) => u * u, out: (u) => 1 - (1 - u) * (1 - u) };
const key = (p: Pose, s: number, two = 0): Key => {
  const k: Key = { r: ARM(s).map((n) => [...p.r[nodeOf(n)]!] as Q) };
  if (two) {
    const b = bones(p), a = gripNow(b, -1, two), c = gripNow(b, 1, two);
    k.off = { l: dot(sub(c.o, a.o), a.y), q: rotOf(mm(minv(carried(b, 'hand_r')), carried(b, 'hand_l'))) };
  }
  return k;
};
const mix = (a: Key, b: Key, u: number): Key => ({ r: a.r.map((q, i) => slerp(q, b.r[i]!, u)), ...(a.off && b.off ? { off: { l: lerp(a.off.l, b.off.l, u), q: slerp(a.off.q, b.off.q, u) } } : {}) });
const at = (tr: Track, t: number): Key => {
  if (t <= tr[0]![0]) return tr[0]![1];
  for (let i = 1; i < tr.length; i++) if (t <= tr[i]![0]) return mix(tr[i - 1]![1], tr[i]![1], EASE[tr[i]![2] ?? 'smooth']((t - tr[i - 1]![0]) / (tr[i]![0] - tr[i - 1]![0])));
  return tr[tr.length - 1]![1];
};
const put = (p: Pose, s: number, k: Key): void => ARM(s).forEach((n, i) => { p.r[nodeOf(n)] = [...k.r[i]!] as Q; });
/** The left fist back on the haft in the right one. */
function attach(p: Pose, off: Off, r: number): void {
  const b = bones(p), R = carried(b, 'hand_r'), g = gripFrame(-1, r), h = gripFrame(1, r);
  const o = mp(R, mad(g.o, g.y, off.l)), q = trs([0, 0, 0], off.q), T = mm(R, q);
  const t = sub(o, mv(T, h.o)), H: M = T.map((v, i) => (i % 4 === 3 ? t[(i - 3) / 4]! : v));
  const E = org(b, 'lowerarm_l'), W = org(b, 'hand_l'), w = mp(H, handFrame(1).o), K = org(b, 'clavicle_l');
  let S = org(b, 'upperarm_l');
  const pole = sub(E, mul(add(S, W), 0.5)), arm = (len(sub(E, S)) + len(sub(W, E))) * 0.985;
  // Too far: the shoulder comes round toward it.
  for (let i = 0; i < 4 && len(sub(w, S)) > arm; i++) {
    const ax = norm(cross(sub(S, K), sub(w, K)));
    turn(p, 'clavicle_l', qaxis(ax, Math.min(0.14, (len(sub(w, S)) - arm) / len(sub(S, K)) + 0.01)));
    S = org(bones(p), 'upperarm_l');
  }
  reach(p, 1, w, pole);
  setRot(p, 'hand_l', rotOf(mm(H, BIND.get('hand_l')!)));
}

const copy = (p: Pose): Pose => ({ t: p.t.map((v) => [...v] as V3), r: p.r.map((q) => [...q] as Q) });
const mixPose = (a: Pose, b: Pose, u: number): Pose => ({ t: a.t.map((v, i) => [0, 1, 2].map((k) => lerp(v[k]!, b.t[i]![k]!, u)) as V3), r: a.r.map((q, i) => slerp(q, b.r[i]!, u)) });
const along = (l: [number, number][], t: number): number => {
  for (let i = 1; i < l.length; i++) if (t <= l[i]![0]) { const u = clamp((t - l[i - 1]![0]) / (l[i]![0] - l[i - 1]![0])); return lerp(l[i - 1]![1], l[i]![1], u * u * (3 - 2 * u)); }
  return l[l.length - 1]![1];
};
/** Move the hips while both feet stay where they are, or go where `at` puts them. */
function step(p: Pose, v: V3, at: (foot: V3) => V3 = (q) => q): void {
  const b0 = bones(p), F = ['l', 'r'].map((e) => ({ e, foot: at(org(b0, `foot_${e}`)), q: rotOf(b0.get(`foot_${e}`)!), knee: sub(org(b0, `calf_${e}`), mul(add(org(b0, `thigh_${e}`), org(b0, `foot_${e}`)), 0.5)) }));
  shift(p, v);
  for (const { e, foot, q, knee } of F) {
    const b = bones(p), S = org(b, `thigh_${e}`), K = org(b, `calf_${e}`), W = org(b, `foot_${e}`);
    const a = len(sub(K, S)), c = len(sub(W, K)), to = sub(foot, S), L = clamp(len(to), 0.1, (a + c) * 0.9995), d = norm(to);
    const k = (a * a + L * L - c * c) / (2 * a * L), n = norm(mad(knee, d, -dot(knee, d)));
    const kn = add(S, add(mul(d, a * k), mul(n, a * Math.sqrt(Math.max(0, 1 - k * k)))));
    turn(p, `thigh_${e}`, qfrom(norm(sub(K, S)), norm(sub(kn, S))));
    const b1 = bones(p), K1 = org(b1, `calf_${e}`);
    turn(p, `calf_${e}`, qfrom(norm(sub(org(b1, `foot_${e}`), K1)), norm(sub(foot, K1))));
    setRot(p, `foot_${e}`, q);
  }
}
/** The jog with a shorter stride: the pace men in the game run at. The feet still stay planted, at `TROT` metres a second. */
const TROT = 2.2, JOG = 3.55;
function trot(t: number): Pose {
  const p = sample(RUN, t);
  step(p, [0, 0.015, 0], (q) => [q[0], q[1], q[2] * (TROT / JOG)]);
  return p;
}
/** How far ahead of its middle the clip's own hand swings, metres, by time. */
const swings = new Map<string, number[]>();
function swing(name: string, s: number, t: number): number {
  const T = clip(name).seconds, id = `${name}${s}`, N = 40;
  let l = swings.get(id);
  if (!l) {
    l = Array.from({ length: N }, (_, i) => { const b = bones(sample(name, (i / N) * T)); return dot(sub(org(b, s > 0 ? 'hand_l' : 'hand_r'), org(b, s > 0 ? 'upperarm_l' : 'upperarm_r')), fwdOf(b)); });
    const mean = l.reduce((a, v) => a + v, 0) / N;
    swings.set(id, (l = l.map((v) => v - mean)));
  }
  const x = (((t / T) % 1) + 1) % 1 * N, i = Math.floor(x);
  return lerp(l[i % N]!, l[(i + 1) % N]!, x - i);
}
/** The right wrist to a place, nothing held to a line: hand and forearm at their ease. */
function easyHand(p: Pose, w: V3, pole: V3): void {
  reach(p, -1, w, pole);
  straight(p, -1);
  for (let i = 0; i < 2; i++) {
    const b = bones(p), ax = norm(sub(org(b, 'hand_r'), org(b, 'lowerarm_r')));
    turn(p, 'lowerarm_r', qaxis(ax, forearmRoll(b, -1) * D));
  }
}
/** Carry some of the clip's own arm swing over to an arm that holds something. */
function sway(p: Pose, s: number, name: string, t: number, k: number): void {
  const f = fwdOf(bones(p));
  turn(p, s > 0 ? 'upperarm_l' : 'upperarm_r', qaxis(cross([0, 1, 0], f), -(k * swing(name, s, t)) / 0.5));
}
/** Hold an arm a few degrees further out from the body, so a knee coming up misses what it carries. */
const spread = (p: Pose, s: number, deg = 4): void => turn(p, s > 0 ? 'upperarm_l' : 'upperarm_r', qaxis(fwdOf(bones(p)), s * deg * D));

// ---- Clips -----------------------------------------------------------------------------------

/** What hangs on hands rather than bones of his own. */
interface Extra { torch?: boolean; /** String held by the right hand: how tightly (0 none, 1 in the fingers). */ string?: number; /** The arrow: 0 not there, just over 0 leaving the quiver, 1 on the string. */ arrow?: number; /** The sling: which way it swings round him (radians from straight ahead toward his left), how far up from hanging, and whether its stone is in. */ sling?: { phi: number; tilt: number; stone?: boolean } }
interface Spec { id: ArmyClip; seconds: number; loop: boolean; /** Ground speed at its own pace, m/s. */ speed?: number; frame: (t: number) => { p: Pose; x?: Extra } }

const IDLE = 'Idle_Loop', WALK = 'Walk_Loop', RUN = 'Jog_Fwd_Loop', GUARD = 'Sword_Idle', SWING = 'Sword_Attack', CROUCH = 'Crouch_Idle_Loop', EASY = 'Idle_Talking_Loop';
const LENGTH = 46 / 30;
export const SPEED: Partial<Record<ArmyClip, number>> = { walk: 0.97, 'walk-torch': 0.97, advance: 0.97, run: TROT, 'run-torch': TROT, charge: TROT, 'charge-torch': TROT, flee: TROT };

/** The swing clip, ending where it began so that blow can follow blow. */
function swingBody(t: number): Pose {
  const T = clip(SWING).seconds, p = sample(SWING, Math.min(t, T)), a = LENGTH - 0.45;
  if (t <= a) return p;
  const u = clamp((t - a) / 0.45);
  return mixPose(p, sample(SWING, 0), u * u * (3 - 2 * u));
}

function specs(f: Fighter, kind: Kind, low: (p: Pose) => number): Spec[] {
  const kit: Kit = kitOf(f), big = bulk(f), wide = Math.max(0, big.side - 0.17), R = f.right ? HOLD[f.right] : 0.017;
  const bent = (p: Pose) => { const b: Bones = bones(p); return { C: (v: V3) => chest(b, v), d: dirs(b) }; };
  const lit: Fighter = { ...f, left: 'torch' };
  asBroadAs(lit, [f]);
  const M = (name: string, t?: number, who = f): Pose => moment(who, name, t).pose;
  /** Solve arms on a clip's pose. */
  const on = (p: Pose, go: (p: Pose, C: (v: V3) => V3, d: (v: V3) => V3) => void): Pose => { const q = copy(p), { C, d } = bent(q); go(q, C, d); return q; };
  const R1 = (p: Pose): Key => key(p, -1), L1 = (p: Pose): Key => key(p, 1);
  const two = kit === 'greataxe';
  const torchArm = (p: Pose): void => { const { C, d } = bent(p); hold(p, 1, C([0.3 + wide, 1.27, 0.33]), [0.06, 1, 0.12], HOLD.torch, d([0.9, -1, -0.1]), undefined, 10); };

  // The keys everyone has: standing, walking, running, and running with the arms given up to speed.
  const idle = M('idle', 0.35), walk = M('walk', 0.35), run = M('run', 0.23);
  const guardBody = (t: number): Pose => { const p = sample(GUARD, t % clip(GUARD).seconds); lean(p, 5); return p; };
  const G0 = guardBody(0.3);
  // On guard
  const guard = kit === 'sword' || kit === 'spear' ? M('block') : on(G0, (p, C, d) => {
    if (two) {
      hold(p, -1, C([-0.15, 1.4, big.front + 0.29]), d([-0.62, 0.72, 0.32]), R, d([-1, -0.3, -0.2]), undefined, 15);
      const g = gripNow(bones(p), -1, R);
      hold(p, 1, mad(g.o, g.y, -0.17), g.y, R, d([1, -0.3, 0.1]));
    } else if (kit === 'onehand') {
      // A sling hangs clear of the front leg.
      const s = f.right === 'sling';
      hold(p, -1, C(s ? [-0.44 - wide, 1.24, 0.28] : [-0.28 - wide, 1.15, 0.3]), d([0.25, 0.8, 0.5]), R, d([-0.8, -0.6, -0.4]), undefined, 12);
      reach(p, 1, C([0.2 + wide, 1.2, 0.34]), d([0.8, -0.8, 0]));
    }
  });
  const H = two ? R : 0;
  const gR = R1(guard), gL = key(guard, 1, H);
  // Low and hidden
  const C0 = sample(CROUCH, 0.5);
  const crouch = on(C0, (p, C, d) => {
    if (kit === 'bow') { hold(p, 1, C([0.36 + wide, 1.04, 0.24]), d([0.1, 0.2, 1]), HOLD[f.left!], d([0.7, 0.1, -1]), undefined, 15); clearArm(p, -1, big.hip); return; }
    if (two) {
      // The long axe stood up beside him, the other hand ready.
      hold(p, -1, C([-0.44 - wide, 1.26, 0.3]), d([0.05, 0.85, 0.5]), R, d([-1, -0.3, -0.4]), undefined, 40);
      reach(p, 1, C([0.42 + wide, 1.2, 0.32]), d([1, 0, -0.3]));
      return;
    }
    if (kit === 'spear') hold(p, -1, C([-0.36 - wide, 1.08, 0.26]), d([0.08, 0.32, 1]), R, d([-0.7, -0.1, -0.9]), undefined, 12);
    else hold(p, -1, C([-0.4 - wide, 1.22, 0.3]), d([0.05, 0.65, 0.75]), R, d([-1, -0.3, -0.5]), undefined, 14);
    if (f.shield) shieldTo(p, C([0.42 + wide, 1.14, 0.24]), d([0.8, 0.2, -0.8]), d([1, 0.1, 0.35]));
    else reach(p, 1, C([0.4 + wide, 1.16, 0.32]), d([1, 0, -0.3]));
  });
  // Weapon up on the run
  const charge = kit === 'bow' || f.right === 'sling' ? run : on(sample(RUN, 0.23), (p, C, d) => {
    if (two) {
      hold(p, -1, C([-0.18, 1.6, big.front + 0.31]), d([-0.62, 0.74, 0.1]), R, d([-1, -0.2, -0.2]), undefined, 15);
      const g = gripNow(bones(p), -1, R);
      hold(p, 1, mad(g.o, g.y, -0.16), g.y, R, d([1, -0.3, 0.1]));
      return;
    }
    if (kit === 'spear') hold(p, -1, C([-0.36 - wide, 1.08, 0.12]), d([0.06, 0.1, 1]), R, d([-0.5, 0.1, -1]), undefined, 6);
    else hold(p, -1, C([-0.36 - wide, 1.5, 0.16]), d([0.02, 0.85, -0.5]), R, d([-1, -0.3, 0.1]), d([0, 0.5, 0.85]), 14);
    if (f.shield) shieldTo(p, C([0.27 + wide, 1.25, 0.38]), d([0.9, -0.7, -0.1]), d([0.8, 0.05, 0.6]));
  });
  // A cheer: the weapon pumped at the sky
  const cheers = kind.startsWith('general') ? [] : [1.74, 1.88].map((y) => on(sample(IDLE, 0.3), (p, C, d) => {
    if (kit === 'bow') { hold(p, 1, C([0.33, y - 0.03, 0.12]), d([0.12, 1, 0.1]), HOLD[f.left!], d([1, -0.2, 0.1]), undefined, 35); clearArm(p, -1, big.hip); return; }
    hold(p, -1, C([-0.33, y - (two ? 0.08 : 0), 0.1]), d([-0.12, 1, 0.12]), R, d([-1, -0.2, 0.1]), undefined, 30);
    if (f.shield) { const q = M('idle', 0.3); put(p, 1, L1(q)); }
  }));

  // The bearer holds the pole upright beside him in every clip but his fall.
  const staff: Key | null = kind === 'bearer' ? R1(on(guardBody(0.3), (p, C, d) => { hold(p, -1, C([-0.34 - wide, 1.2, 0.3]), d([0, 1, 0.08]), R, d([-1, -0.4, -0.3]), d([0, 0, 1]), 8); })) : null;
  /** The general runs flat out (he sprints); his men trot. */
  const gen = kind.startsWith('general');
  const list: Spec[] = [];
  const add1 = (id: ArmyClip, seconds: number, loop: boolean, frame: Spec['frame']): void => {
    const held: Spec['frame'] = staff && !isFall(id) ? (t) => { const r = frame(t), p = copy(r.p); put(p, -1, staff); return { ...r, p }; } : frame;
    list.push({ id, seconds, loop, speed: gen && id === 'run' ? JOG : SPEED[id], frame: held });
  };
  /** The arms while standing or moving: right and left by a pose's keys, or the clip's own arm where the hand is empty. */
  const carry = (p: Pose, name: string, t: number, from: Pose, k: number, torch?: Key): void => {
    if (f.right) { put(p, -1, R1(from)); if (k) sway(p, -1, name, t, k); if (kind === 'brute' && name === RUN) spread(p, -1); }
    else clearArm(p, -1, big.hip);
    if (torch) put(p, 1, torch);
    else if (f.shield || f.left) { put(p, 1, L1(from)); if (k) sway(p, 1, name, t, k * 0.6); if (f.shield && name === RUN) spread(p, 1); }
    else if (two && kind !== 'brute' && from !== run) { const o = key(from, 1, R); put(p, 1, o); attach(p, o.off!, R); }
    else clearArm(p, 1, big.hip);
  };
  /** 9: a captive: bowed a little, his wrists crossed behind him. */
  const tied = (p: Pose): void => {
    lean(p, 7);
    const { C, d } = bent(p);
    for (const s of [-1, 1] as const) reach(p, s, C([0.07 * s, 1.0 + 0.03 * s, -big.front - 0.1]), d([s, -0.2, -0.7]));
  };
  const loops = (torch: boolean): void => {
    const s = torch ? '-torch' : '', x: Extra = { torch };
    const T = (name: string): Key | undefined => (torch ? L1(on(sample(name, 0.3), (p) => torchArm(p))) : undefined);
    const ti = T(IDLE), tw = T(WALK), tr = T(RUN);
    add1(`idle${s}` as ArmyClip, clip(IDLE).seconds, true, (t) => { const p = sample(IDLE, t); carry(p, IDLE, t, idle, 0, ti); return { p, x }; });
    add1(`walk${s}` as ArmyClip, clip(WALK).seconds, true, (t) => { const p = sample(WALK, t); carry(p, WALK, t, walk, kit === 'spear' ? 0.08 : 0.3, tw); return { p, x }; });
    add1(`run${s}` as ArmyClip, clip(RUN).seconds, true, (t) => { const p = gen ? sample(RUN, t) : trot(t); carry(p, RUN, t, run, 0.25, tr); return { p, x }; });
  };
  const chop = (torch: boolean): void => {
    const x: Extra = { torch };
    const id = torch ? 'chop-torch' : 'chop';
    if (kit === 'bow') { list.push(bowShot()); return; }
    if (f.right === 'sling') { list.push(slingShot()); return; }
    if (kit === 'spear') {
      const body = (t: number): Pose => {
        const p = sample(GUARD, 0.3);
        lean(p, along([[0, 5], [0.24, 3], [0.47, 9], [0.62, 9], [1.15, 5], [LENGTH, 5]], t));
        twist(p, along([[0, 0], [0.24, -14], [0.47, 22], [0.62, 20], [1.15, 0], [LENGTH, 0]], t), 1);
        const f0 = fwdOf(bones(sample(GUARD, 0.3)));
        step(p, add(mul(f0, along([[0, 0], [0.24, -0.05], [0.47, 0.13], [0.64, 0.12], [1.15, 0], [LENGTH, 0]], t)), [0, along([[0, 0], [0.47, -0.035], [0.64, -0.03], [1.15, 0], [LENGTH, 0]], t), 0]));
        return p;
      };
      const back = on(body(0.24), (p, C, d) => { hold(p, -1, C([-big.side - 0.17, 1.17, 0.0]), d([0.1, 0.08, 1]), R, d([-0.5, 0.15, -1]), undefined, 8); shieldTo(p, C([0.05, 1.26, big.front + 0.24]), d([0.85, -0.7, 0]), d([0.12, 0.14, 1])); });
      const hit = on(body(0.47), (p, C, d) => { hold(p, -1, C([-big.side - 0.12, 1.17, 0.42]), d([0.12, 0.02, 1]), R, d([-0.6, 0.1, -0.8]), undefined, 6); shieldTo(p, C([0.17, 1.3, big.front + 0.24]), d([0.9, -0.5, 0]), d([0.5, 0.16, 1])); });
      const r: Track = [[0, gR], [0.24, R1(back)], [0.47, R1(hit), 'in'], [0.58, R1(hit)], [1.15, gR]], l: Track = [[0, gL], [0.24, L1(back)], [0.47, L1(hit), 'in'], [0.58, L1(hit)], [1.15, gL]];
      add1(id, LENGTH, true, (t) => { const p = body(t); put(p, -1, at(r, t)); put(p, 1, at(l, t)); return { p, x }; });
      return;
    }
    const who = torch ? lit : f, up = M('raise', 0.35, who), hit = M('strike', 0.35, who);
    const low = on(swingBody(0.66), (p, C, d) => {
      if (two) {
        hold(p, -1, C([0.14, 1.22, big.front + 0.36]), d([0.2, -0.12, 1]), R, d([-1, -0.2, -0.2]), d([0, -1, -0.12]), 34);
        const g = gripNow(bones(p), -1, R);
        hold(p, 1, mad(g.o, g.y, -0.135), g.y, R, d([1, 0.2, 0.1]));
      } else {
        hold(p, -1, C([-0.03, 1.25, big.front + 0.36]), d([0.35, 0.06, 1]), R, d([-0.8, -0.3, -0.5]), undefined, 30);
        if (f.shield) shieldTo(p, C([0.27, 1.14, big.front + 0.08]), d([0.8, -0.6, 0]), d([0.9, 0, 0.7]));
      }
    });
    const open = !two && !f.shield && !torch; // an empty left hand swings back for balance
    const lk = (p: Pose): Key => key(p, 1, H);
    const gl = torch ? L1(on(guardBody(0.3), (p) => torchArm(p))) : gL;
    const fling = open ? L1(on(swingBody(0.47), (p, C, d) => { reach(p, 1, C([0.42 + wide, 1.12, 0.02]), d([0.6, 0.2, -1])); })) : null;
    const forward = open ? L1(on(swingBody(0.24), (p, C, d) => { reach(p, 1, C([0.24 + wide, 1.3, 0.38]), d([1, -0.6, 0])); })) : null;
    const r: Track = [[0, gR], [0.25, R1(up)], [0.47, R1(hit), 'in'], [0.62, R1(low), 'out'], [1.18, gR]];
    const l: Track = open ? [[0, gl], [0.25, forward!], [0.5, fling!], [0.7, fling!], [1.18, gl]] : [[0, gl], [0.25, lk(up)], [0.47, lk(hit), 'in'], [0.62, torch ? lk(hit) : lk(low), 'out'], [1.18, gl]];
    add1(id, LENGTH, true, (t) => { const p = swingBody(t); put(p, -1, at(r, t)); const k = at(l, t); put(p, 1, k); if (k.off) attach(p, k.off, R); return { p, x }; });
    if (!f.lord) return;
    // 34: the heavy blow: drawn right back and held there, brought down with all his weight, and slow to come up again.
    const T = [[0, 0], [0.4, 0.25], [0.8, 0.25], [HEAVY.impact, 0.47], [1.22, 0.62], [1.8, 0.66], [HEAVY.seconds, LENGTH - 0.001]] as [number, number][];
    const hr: Track = [[0, gR], [0.4, R1(up)], [0.82, R1(up)], [HEAVY.impact, R1(hit), 'in'], [1.2, R1(low), 'out'], [1.8, R1(low)], [HEAVY.seconds, gR]];
    const hl: Track = open ? [[0, gl], [0.4, forward!], [0.82, forward!], [1.08, fling!], [1.8, fling!], [HEAVY.seconds, gl]] : [[0, gl], [0.4, lk(up)], [0.82, lk(up)], [HEAVY.impact, lk(hit), 'in'], [1.2, lk(low), 'out'], [1.8, lk(low)], [HEAVY.seconds, gl]];
    add1('heavy', HEAVY.seconds, false, (t) => {
      const p = swingBody(along(T, t));
      lean(p, along([[0, 0], [0.4, -8], [0.8, -12], [HEAVY.impact, 6], [1.2, 8], [1.8, 7], [HEAVY.seconds, 0]], t));
      step(p, [0, -along([[0, 0], [0.8, 0.01], [1.2, 0.03], [1.8, 0.03], [HEAVY.seconds, 0]], t), 0]);
      put(p, -1, at(hr, t));
      const k = at(hl, t);
      put(p, 1, k);
      if (k.off) attach(p, k.off, R);
      return { p, x };
    });
  };
  const guards = (torch: boolean): void => {
    const s = torch ? '-torch' : '', x: Extra = { torch };
    if (kit === 'bow') { list.push(bowGuard()); }
    else {
      const gl = torch ? L1(on(guardBody(0.3), (p) => torchArm(p))) : gL;
      add1(`guard${s}` as ArmyClip, clip(GUARD).seconds, true, (t) => { const p = guardBody(t); put(p, -1, gR); put(p, 1, gl); if (gl.off) attach(p, gl.off, R); return { p, x }; });
    }
    const cR = R1(charge), cL = key(charge, 1, H), tl = torch ? L1(on(sample(RUN, 0.23), (p) => torchArm(p))) : null;
    add1(`charge${s}` as ArmyClip, clip(RUN).seconds, true, (t) => {
      const p = trot(t);
      lean(p, 4);
      if (kit === 'bow') { carry(p, RUN, t, run, 0.25); return { p, x }; }
      put(p, -1, cR);
      sway(p, -1, RUN, t, 0.12);
      if (tl) put(p, 1, tl);
      else if (two) { put(p, 1, cL); attach(p, cL.off!, R); }
      else if (f.shield) { put(p, 1, cL); spread(p, 1); }
      else clearArm(p, 1, big.hip);
      return { p, x };
    });
  };
  const stagger = (torch: boolean): void => {
    const T = 0.9, tl = torch ? L1(on(sample(IDLE, 0.3), (p) => torchArm(p))) : null;
    const rk = f.right ? R1(kit === 'greataxe' && kind !== 'brute' ? guard : idle) : null, lk = f.shield || f.left ? L1(idle) : null;
    add1(torch ? 'stagger-torch' : 'stagger', T, false, (t) => {
      const h = sample('Hit_Chest', Math.min(t * 0.75, clip('Hit_Chest').seconds - 0.001)), g = guardBody(t);
      const p = mixPose(h, g, along([[0, 0], [0.4, 0], [0.85, 1]], t));
      lean(p, along([[0, 0], [0.16, -12], [0.4, -7], [0.85, 0]], t));
      const back = mul(fwdOf(bones(h)), -along([[0, 0], [0.2, 0.07], [0.5, 0.05], [0.9, 0]], t));
      step(p, add(back, [0, -along([[0, 0], [0.2, kit === 'spear' ? 0.02 : 0.05], [0.9, 0]], t), 0]));
      if (kit === 'bow') { put(p, 1, lk!); clearArm(p, -1, big.hip); return { p }; }
      const u = along([[0, 0], [0.4, 0], [0.9, 1]], t);
      put(p, -1, mix(rk!, gR, u));
      if (kit === 'sword' || kit === 'onehand') clearArm(p, -1, big.hip + 0.05);
      if (tl) put(p, 1, tl);
      else if (two) { const k = kind === 'brute' ? null : gL; if (k) { put(p, 1, k); attach(p, k.off!, R); } else { clearArm(p, 1, big.hip + 0.06); if (u > 0) { const m = mix(L1(p), { r: gL.r }, u); put(p, 1, m); } } }
      else if (lk) put(p, 1, mix(lk, gL, u));
      else clearArm(p, 1, big.hip);
      return { p, x: { torch } };
    });
  };

  /** 8: a sling shot: let go at the start, a stone into the pouch, twice round over his head. */
  function slingShot(): Spec {
    const T = 2, wind = 0.95;
    const body = (t: number): Pose => {
      const p = sample(GUARD, 0.3);
      lean(p, along([[0, 9], [0.16, 13], [0.55, 5], [wind, 4], [1.7, -3], [T, 9]], t));
      twist(p, along([[0, 14], [0.16, 24], [0.55, 0], [wind, 0], [1.6, -22], [T, 14]], t), 1);
      const f0 = fwdOf(bones(sample(GUARD, 0.3)));
      step(p, add(mul(f0, along([[0, 0.09], [0.16, 0.12], [0.6, 0], [1.5, -0.05], [T, 0.09]], t)), [0, along([[0, -0.02], [0.16, -0.035], [0.6, 0], [T, -0.02]], t), 0]));
      return p;
    };
    const grip = (t: number, at_: V3, y: V3, pole: V3): Key => R1(on(body(t), (p, C, d) => { hold(p, -1, C(at_), d(y), R, d(pole), undefined, 35); }));
    const left = (t: number, at_: V3, pole: V3): Key => L1(on(body(t), (p, C, d) => { reach(p, 1, C(at_), d(pole)); }));
    const let_ = grip(0, [-0.17, 1.8, 0.27], [0, 0.6, 0.8], [-1, 0.1, 0.3]), down = grip(0.16, [-0.06, 1.42, 0.46], [0.1, 0.2, 1], [-1, -0.4, 0]), load = grip(0.7, [-0.14, 1.6, 0.46], [0.2, 0.7, 0.7], [-1, -0.2, 0]);
    // Over his head the fist makes a small round of its own, ahead of the stone.
    const ahead = grip(1.5, [-0.25, 1.85, 0.12], [0, 0.8, 0.5], [-1, 0, 0.1]), behind = grip(1.5, [-0.28, 1.86, 0.02], [0, 0.8, 0.5], [-1, 0, 0.1]);
    const l: Track = [[0, left(0, [0.36 + wide, 1.05, -0.04], [0.7, 0.1, -1])], [0.2, left(0.2, [0.38 + wide, 1.05, 0], [0.8, 0, -1])], [0.55, left(0.55, [0.12, 1.2, 0.46], [1, -0.4, -0.1])], [0.85, left(0.85, [0.08, 1.18, 0.47], [1, -0.4, -0.1])], [1.3, left(1.3, [0.2, 1.42, 0.45], [1, -0.5, 0])], [1.8, left(1.8, [0.2, 1.42, 0.45], [1, -0.5, 0])], [T, left(0, [0.36 + wide, 1.05, -0.04], [0.7, 0.1, -1]), 'in']];
    const turnAt = (t: number): number => (t < wind ? 0 : 4 * Math.PI * (1 - ((t - wind) / (T - wind)) ** 1.5));
    return { id: 'chop', seconds: T, loop: true, frame: (t) => {
      const p = body(t), phi = turnAt(t), round = mix(behind, ahead, 0.5 + 0.5 * Math.cos(phi));
      const r: Track = [[0, let_], [0.16, down, 'out'], [0.5, load], [0.85, load], [1.2, round], [1.85, round], [T, let_, 'lin']];
      put(p, -1, at(r, t));
      put(p, 1, at(l, t));
      return { p, x: { sling: { phi, tilt: along([[0, 95], [0.1, 80], [0.4, 8], [0.55, -14], [0.72, 0], [wind, 0], [1.2, 84], [T, 95]], t) * D, stone: t > 0.72 } } };
    } };
  }

  // ---- Bows
  const rb = f.left ? HOLD[f.left] : 0;
  const bow = kit === 'bow' ? bowKeys() : null;
  function bowKeys() {
    const side = (t: number): Pose => { const p = sample(GUARD, 0.2 + 0 * t); twist(p, -50, 1); return p; };
    const full = M('draw');
    const helm = f.role === 'general';
    const low = norm(helm ? [-0.6, -0.08, 1] : [-0.06, -0.06, 1]);
    const B0 = side(0), down = on(B0, (p) => {
      // Bow arm eased down, the string back at rest, the hand coming to it.
      const S = org(bones(p), 'upperarm_l');
      hold(p, 1, add(S, mul(low, 0.53)), norm([helm ? -0.5 : -0.35, 1, 0.3]), rb, [0.7, -0.8, -0.1], low, 8);
    });
    /** The hand on the string, `u` of the way from rest to the cheek. */
    const drawn = (u: number): Pose => {
      const q = copy(B0);
      put(q, 1, mix(L1(down), L1(full), Math.min(1, u * 1.3)));
      const b = bones(q), g = gripNow(b, 1, rb), h = mad(add(g.o, mul(g.x, STRING_X)), sub(gripNow(bones(full), -1, DRAWN).o, add(g.o, mul(g.x, STRING_X))), u);
      const ad = norm(sub(add(mad(g.o, g.y, 0.062), mul(g.x, -0.01)), h));
      hold(q, -1, h, norm(mad(g.y, ad, -dot(ad, g.y))), DRAWN, [-0.8, helm ? lerp(0.35, 0.1, u) : lerp(-0.1, 0, u), -0.5], ad, 4, 30);
      return q;
    };
    const nocked = drawn(0), pulls = [0.33, 0.67].map(drawn);
    const loosed = on(B0, (p) => { put(p, 1, L1(full)); const b = bones(p), h = mp(carried(b, 'Head'), helm ? [-0.21, 1.45, 0.17] : [-0.17, 1.53, 0.05]), g = gripNow(b, 1, rb), ad = norm(sub(g.o, h)); hold(p, -1, h, norm(mad([0, 1, 0], ad, -ad[1])), DRAWN, [-0.8, 0.05, -0.6], ad, 25, 30); });
    const q = quiverFrame(helm ? 0.28 : 0.236), mouth = mad(q.o, q.y, 0.36);
    // Over the shoulder to the quiver and back past the ear, the hand straight on the forearm.
    const pick = on(B0, (p, C, d) => { easyHand(p, C(add(mouth, [-0.03, 0.17, 0.03])), d([-0.6, 1, 0.5])); });
    const lift = on(B0, (p, C, d) => { easyHand(p, C([-0.3, 1.6, 0.24]), d([-1, -0.25, 0])); });
    return { side, full, down, nocked, pulls, loosed, pick, lift };
  }
  function bowShot(): Spec {
    const k = bow!, gen = f.role === 'general', T = gen ? 1.0 : 1.6;
    if (gen) {
      const r: Track = [[0, R1(k.full)], [0.1, R1(k.loosed), 'out'], [0.4, R1(k.loosed)], [0.62, R1(k.pulls[1]!), 'in'], [0.82, R1(k.pulls[0]!), 'lin'], [1, R1(k.nocked), 'out']], l: Track = [[0, L1(k.full)], [0.35, L1(k.full)], [1, L1(k.down)]];
      return { id: 'chop', seconds: T, loop: false, frame: (t) => { const p = k.side(t); put(p, 1, at(l, t)); put(p, -1, at(r, t)); return { p, x: { string: clamp(1 - t / 0.05), arrow: 0 } }; } };
    }
    const r: Track = [[0, R1(k.full)], [0.1, R1(k.loosed), 'out'], [0.22, R1(k.loosed)], [0.48, R1(k.pick)], [0.56, R1(k.pick)], [0.7, R1(k.lift)], [0.82, R1(k.pulls[1]!)], [0.94, R1(k.nocked)], [1.0, R1(k.nocked)], [1.17, R1(k.pulls[0]!), 'in'], [1.3, R1(k.pulls[1]!), 'lin'], [1.45, R1(k.full), 'out'], [T, R1(k.full)]];
    const l: Track = [[0, L1(k.full)], [0.25, L1(k.full)], [0.7, L1(k.down)], [1.0, L1(k.down)], [1.17, L1(k.pulls[0]!), 'in'], [1.3, L1(k.pulls[1]!), 'lin'], [1.45, L1(k.full), 'out'], [T, L1(k.full)]];
    return { id: 'chop', seconds: T, loop: true, frame: (t) => { const p = k.side(t); put(p, 1, at(l, t)); put(p, -1, at(r, t)); return { p, x: { string: t < 0.05 ? 1 - t / 0.05 : t < 0.92 ? 0 : 1, arrow: t < 0.58 ? 0 : clamp(0.01 + (t - 0.6) / 0.3, 0.01, 1) } }; } };
  }
  function bowGuard(): Spec {
    const k = bow!;
    if (f.role === 'general') {
      // Played with the draw itself: nocked at the start, full at the end.
      const r: Track = [[0, R1(k.nocked)], [0.27, R1(k.pulls[0]!), 'in'], [0.53, R1(k.pulls[1]!), 'lin'], [0.8, R1(k.full), 'out']], l: Track = [[0, L1(k.down)], [0.27, L1(k.pulls[0]!), 'in'], [0.53, L1(k.pulls[1]!), 'lin'], [0.8, L1(k.full), 'out']];
      return { id: 'guard', seconds: 0.8, loop: false, frame: (t) => { const p = k.side(t); put(p, 1, at(l, t)); put(p, -1, at(r, t)); return { p, x: { string: 1, arrow: 1 } }; } };
    }
    return { id: 'guard', seconds: clip(GUARD).seconds, loop: true, frame: (t) => { const p = sample(GUARD, t); twist(p, -50, 1); put(p, 1, L1(k.full)); put(p, -1, R1(k.full)); return { p, x: { string: 1, arrow: 1 } }; } };
  }

  loops(false);
  chop(false);
  // 7k: killed. The crumple is the library's own fall, its arms laid down with what they hold.
  const fallen = { right: f.right ? R : 0, shield: !!f.shield, left: f.left ? HOLD[f.left] : 0, long: kit === 'spear' };
  const down = groundArms(sample('Death01', clip('Death01').seconds - 1e-4), 'death', fallen, low);
  const rests = low(sample('Death01', clip('Death01').seconds - 1e-4));
  add1('death', clip('Death01').seconds, false, (t) => {
    const p = sample('Death01', t), own = copy(p), u = along([[0, 0], [0.1, 0], [0.55, 1]], t), v = along([[0, 0], [0.75, 0], [1.25, 1]], t);
    if (f.right) put(p, -1, mix(mix(R1(idle), R1(own), u), R1(down), v));
    // The shield goes straight to its place: by way of the clip's own arm it would flip over in one frame.
    if (f.shield) put(p, 1, mix(L1(idle), L1(down), along([[0, 0], [0.45, 0], [1.2, 1]], t)));
    else if (f.left) put(p, 1, mix(mix(L1(idle), L1(own), u), L1(down), v));
    // 9l: as he lands his head whips back and a helmet goes far under: his neck gives, or all of him would hop up for it.
    if (low(p) < rests - 0.004) {
      let [a, b] = [0, 45];
      for (let k = 0; k < 7; k++) { const m = (a + b) / 2, q = copy(p); turn(q, 'Head', qaxis([1, 0, 0], m * D)); if (low(q) < rests) a = m; else b = m; }
      turn(p, 'Head', qaxis([1, 0, 0], b * D));
    }
    shift(p, [0, -low(p), 0]);
    return { p };
  });
  for (const q of falls(idle, fallen, low)) add1(q.id, q.seconds, false, (t) => ({ p: q.at(t) }));
  guards(false);
  add1('advance', clip(WALK).seconds, true, (t) => {
    const p = sample(WALK, t);
    if (kit === 'bow') { const k = bow!; twist(p, -50, 1); put(p, 1, L1(f.role === 'general' ? k.full : k.down)); put(p, -1, R1(f.role === 'general' ? k.full : k.nocked)); return { p, x: { string: 1, arrow: 1 } }; }
    lean(p, 4);
    put(p, -1, gR);
    put(p, 1, gL);
    if (gL.off) attach(p, gL.off, R);
    return { p };
  });
  stagger(false);
  if (!kind.startsWith('general')) {
    const T = clip(RUN).seconds;
    add1('flee', T * 2, true, (t) => {
      const p = trot(t % T);
      lean(p, 11);
      // A look over the shoulder on the second pair of strides.
      const g = along([[0, 0], [T * 0.9, 0], [T * 1.25, 1], [T * 1.6, 1], [T * 1.95, 0], [T * 2, 0]], t);
      turn(p, 'spine_03', qaxis([0, 1, 0], 12 * g * D));
      turn(p, 'neck_01', qaxis([0, 1, 0], 28 * g * D));
      turn(p, 'Head', qaxis([0, 1, 0], 34 * g * D));
      carry(p, RUN, t, run, 0.45);
      return { p };
    });
    add1('crouch', clip(CROUCH).seconds, true, (t) => { const p = sample(CROUCH, t); if (f.right) put(p, -1, R1(crouch)); else clearArm(p, -1, big.hip); put(p, 1, key(crouch, 1)); return { p }; });
    add1('rest', clip(EASY).seconds, true, (t) => { const p = sample(EASY, t); carry(p, EASY, t, idle, 0); return { p }; });
    const [lo, hi] = cheers as [Pose, Pose], s = kit === 'bow' ? 1 : -1, TC = 4 / 3;
    add1('cheer', TC, true, (t) => {
      const w = 0.5 - 0.5 * Math.cos((t / TC) * 4 * Math.PI), p = sample(IDLE, (t / TC) * 0.001);
      lean(p, -4);
      step(p, [0, -0.045 * (1 - w), 0]);
      if (kit !== 'bow') { if (f.shield) put(p, 1, L1(idle)); else clearArm(p, 1, big.hip); } else clearArm(p, -1, big.hip);
      put(p, s, mix(key(lo, s), key(hi, s), w));
      return { p, x: { sling: { phi: -Math.PI / 2, tilt: 0.6 } } };
    });
  }
  if (kind === 'raiders' || kind === 'brute' || kind === 'chief') {
    // 8a: hand over hand with the left, the weapon held up out of the way in the right, a foot to a rung.
    const T = 0.8, stood = sample(IDLE, 0.3);
    add1('climb', T, true, (t) => {
      const p = copy(stood), c = Math.cos((t / T) * 2 * Math.PI), off = Math.max(0, -Math.sin((t / T) * 2 * Math.PI)) * 0.05;
      lean(p, 7);
      step(p, [0.03 * c, -0.03, 0], (q) => { const k = (1 + (q[0] > 0 ? -c : c)) / 2; return [q[0] > 0 ? 0.12 : -0.12, q[1] + 0.04 + 0.34 * k, 0.12]; });
      const { C, d } = bent(p), k = (1 + c) / 2;
      reach(p, 1, [0.17, 1.2 + 0.36 * k, Math.max(0.34, big.front + 0.16) - off], [0.8, -0.9, -0.3]);
      hold(p, -1, C([-0.32 - wide, 1.2 + 0.16 * (1 - k), big.front + 0.18]), d([-0.12, 0.92, 0.3]), R, d([-1, -0.3, -0.3]), undefined, 14);
      return { p };
    });
  }
  if (kind === 'general-held') add1('rest', clip(EASY).seconds, true, (t) => { const p = sample(EASY, t); tied(p); return { p }; });
  if (kind === 'raiders') { loops(true); chop(true); guards(true); stagger(true); }
  const order = (id: string): number => ARMY_CLIPS.indexOf(id as ArmyClip);
  return list.sort((a, b) => order(a.id) - order(b.id));
}

// ---- Frames ----------------------------------------------------------------------------------

const GONE = (o: V3): M => [0, 0, 0, o[0], 0, 0, 0, o[1], 0, 0, 0, o[2]];
/** The hands' things: torch, string, limbs and arrow, as skin matrices (posed × inverse bind). */
function things(k: Kind, f: Fighter, p: Pose, x: Extra, out: Map<string, M>): void {
  const b = bones(p), L = carried(b, 'hand_l'), Rh = carried(b, 'hand_r');
  if (k === 'raiders') out.set('torch', x.torch ? L : GONE(org(b, 'hand_l')));
  if (k === 'slinger') {
    // It hangs from his fist; near the ground it trails out along it.
    const o = gripNow(b, -1, HOLD.sling).o, ahead = fwdOf(b), s = x.sling ?? { phi: 0, tilt: 0 }, far = SLING_LEN + 0.03;
    const phi = Math.atan2(ahead[0], ahead[2]) + s.phi, tilt = Math.abs(s.tilt) < 1 ? (Math.sign(s.tilt) || 1) * Math.max(Math.abs(s.tilt), Math.acos(clamp((o[1] - 0.02) / far, -0.2, 1))) : s.tilt;
    // Weapon space: the pouch down −Y, X across the swing.
    const X: V3 = [Math.cos(phi), 0, -Math.sin(phi)], Y: V3 = [-Math.sin(tilt) * Math.sin(phi), Math.cos(tilt), -Math.sin(tilt) * Math.cos(phi)], Z = cross(X, Y);
    const g = gripFrame(-1, HOLD.sling), at0: M = [g.x[0], g.y[0], g.z[0], g.o[0], g.x[1], g.y[1], g.z[1], g.o[1], g.x[2], g.y[2], g.z[2], g.o[2]];
    const m = mm([X[0], Y[0], Z[0], o[0], X[1], Y[1], Z[1], o[1], X[2], Y[2], Z[2], o[2]], minv(at0));
    out.set('sling', m);
    out.set('stone', x.sling?.stone ? m : GONE(o));
  }
  if (!BOWS.includes(k)) return;
  const rb = HOLD[f.left!], g0 = gripFrame(1, rb), G: M = [g0.x[0], g0.y[0], g0.z[0], g0.o[0], g0.x[1], g0.y[1], g0.z[1], g0.o[1], g0.x[2], g0.y[2], g0.z[2], g0.o[2]];
  const own = mm(L, G), inG = minv(own), Gi = minv(G);
  const h = gripNow(b, -1, DRAWN), s = x.string ?? 0;
  const held = mp(inG, h.o), n: V3 = [lerp(STRING_X, held[0], s), held[1] * s, held[2] * s];
  const draw = clamp((STRING_X - n[0]) / 0.5);
  out.set('nock', mm(mm(own, [1, 0, 0, n[0] - STRING_X, 0, 1, 0, n[1], 0, 0, 1, n[2]]), Gi));
  for (const [name, d] of [['limb_u', 1], ['limb_d', -1]] as const) {
    const a = LIMB.turn * draw * d, c = Math.cos(a), i = Math.sin(a), y = LIMB.at * d;
    // About z through (0, y): the tips come back toward him.
    out.set(name, mm(mm(own, [c, -i, 0, i * y, i, c, 0, y - c * y, 0, 0, 1, 0]), Gi));
  }
  const ar = x.arrow ?? 0;
  if (ar <= 0) { out.set('arrow', GONE(h.o)); return; }
  // Out of the quiver by its end, held out to his side, and swung round; on the string it lies across the top of the bow fist, whatever the hand does.
  const g = gripNow(b, 1, rb), rest = add(mad(g.o, g.y, 0.062), mul(g.x, -0.01)), A = arrowFrame();
  const y0 = mv(Rh, A.y), y1 = norm(sub(rest, h.o)), Q = norm(mv(carried(b, 'spine_03'), [-1, -0.5, 0]));
  const u = clamp(ar), q = slerp(qfrom(y0, Q), qfrom(y0, y1), u * u * (3 - 2 * u)), T = trs([0, 0, 0], q);
  const m = mm(T, Rh), o = mp(m, A.o), dv = sub(h.o, o);
  out.set('arrow', m.map((v, i) => (i % 4 === 3 ? v + dv[(i - 3) / 4]! : v)));
}
/** The limbs' hinge up the bow and how far a full draw bends them. */
export const LIMB = { at: 0.16, turn: 22 * D, from: 0.05, to: 0.46 };

// ---- The shield off the knees ----------------------------------------------------------------

/** Clothes and legs of every outfit, as points on their bones. */
function shins(l: Rigged[], what: RegExp): { a: string; b: string; w: number; p: V3 }[] {
  const seen = new Set<string>(), o: { a: string; b: string; w: number; p: V3 }[] = [];
  for (const r of l) for (let i = 0; i < r.b0.length; i++) {
    if (!what.test(r.kind[Math.floor(i / 3)]!)) continue;
    const p: V3 = [r.pos[i * 3]!, r.pos[i * 3 + 1]!, r.pos[i * 3 + 2]!], id = p.map((v) => Math.round(v * 60)).join();
    if (!seen.has(id)) { seen.add(id); o.push({ a: r.b0[i]!, b: r.b1[i]!, w: r.w0[i]!, p }); }
  }
  return o;
}
const SF = shieldFrame(0.8, 0.08);
/** How far anything stands through the shield's back, metres. */
function through(now: Bones, pts: V3[], round: boolean): number {
  const m = carried(now, 'lowerarm_l'), o = mp(m, SF.o), x = mv(m, SF.x), y = mv(m, SF.y), z = mv(m, SF.z);
  let v = 0;
  for (const p of pts) {
    const dx = p[0] - o[0], dy = p[1] - o[1], dz = p[2] - o[2], c = dx * z[0] + dy * z[1] + dz * z[2];
    if (c < -0.12 + v || c > 0.45) continue;
    const a = dx * x[0] + dy * x[1] + dz * x[2], b = dx * y[0] + dy * y[1] + dz * y[2];
    if (round ? a * a + b * b > 0.36 * 0.36 : Math.abs(a) > (b < -0.1 ? lerp(0.28, 0.05, clamp((-0.1 - b) / 0.3)) : 0.28) || b > 0.3 || b < -0.41) continue;
    v = Math.max(v, c - ((round ? 0.013 - 0.17 * (a * a + b * b) : 0.028 - 0.72 * a * a) - 0.02));
  }
  return v;
}
/** The shield pushed out, up and its foot forward, by `u`. */
function push(p: Pose, u: number): Pose {
  const q = copy(p), b = bones(q), n = mv(carried(b, 'lowerarm_l'), SF.z), S = org(b, 'upperarm_l'), E = org(b, 'lowerarm_l'), W = org(b, 'hand_l');
  shieldTo(q, add(mad(W, n, 0.26 * u), [0, 0.14 * u, 0]), sub(E, mul(add(S, W), 0.5)), norm(add(n, [0, 0.45 * u, 0])));
  return q;
}

/** The elbow swung out about the line from shoulder to wrist; the hand stays as it is. */
function elbowOut(p: Pose, s: number, deg: number): Pose {
  const q = copy(p), e = s > 0 ? 'l' : 'r', b = bones(q), S = org(b, `upperarm_${e}`), W = org(b, `hand_${e}`), h = rotOf(b.get(`hand_${e}`)!);
  turn(q, `upperarm_${e}`, qaxis(norm(sub(W, S)), deg * D * s));
  setRot(q, `hand_${e}`, h);
  return q;
}
/** How deep the clothes and body stand in a forearm, metres. */
function inArm(b: Bones, s: number, pts: V3[], fat: number, to = 1.1): number {
  const e = s > 0 ? 'l' : 'r', E = org(b, `lowerarm_${e}`), W = org(b, `hand_${e}`), a = sub(W, E), L = dot(a, a);
  let v = 0;
  for (const p of pts) { const u = clamp(dot(sub(p, E), a) / L, 0.12, to), d = len(sub(p, mad(E, a, u))); if (d < fat) v = Math.max(v, fat - d); }
  return v;
}

/** 7k: what a fallen man rests on (arms and skirts give way). */
const FLESH = /^(body|leg|head|helm|neck|belt|mantle|cowl|spaulder)$/;
export interface Baked { id: ArmyClip; count: number; seconds: number; speed?: number; loop: boolean; frames: number[][][]; poses: { p: Pose; now: Bones; x: Extra; m: Map<string, M> }[] }
/** Every clip of a kind: per frame, per bone, the 3 × 4 skin matrix. `cloaks`: meshes whose cloak must hang clear. */
export function bakeKind(kind: Kind, cloaks: Rigged[], only?: string[], every = 1): Baked[] {
  const all = KINDS[kind].map(fighterOf), f = asBroadAs({ ...all[0]! }, all), names = BONES_OF(kind), cloth = shins(cloaks, /^(leg|skirt|belt|body)$/), legs = f.shield ? shins(cloaks, /^(leg|skirt|belt|body|helm|head)$/).filter((q) => q.p[0] > -0.2) : [], fat = f.role === 'general' ? 0.068 : 0.058;
  /** 7k: the lowest point of anyone's body and clothes in a pose (cloak and gear aside). */
  const low = (p: Pose): number => {
    const now = bones(p), mats = new Map(names.filter((n) => n !== 'cloak').map((n) => [n, BODY.includes(n) ? carried(now, n) : GONE([0, 9, 0])]));
    mats.set('cloak', carried(now, 'spine_03'));
    let y = Infinity;
    for (const r of cloaks) { const s = bend(r, (b) => mats.get(b) ?? GONE([0, 9, 0])).pos; for (let v = 1; v < s.length; v += 3) if (s[v]! < y && FLESH.test(r.kind[Math.floor(v / 9)]!)) y = s[v]!; }
    return y;
  };
  return specs(f, kind, low).filter((c) => (!only || only.includes(c.id)) && (kind !== 'general-held' || c.id === 'idle' || c.id === 'rest')).map((c) => {
    const n = Math.round(c.seconds * FPS), poses: Baked['poses'] = [];
    const made: { p: Pose; x: Extra }[] = [];
    for (let i = 0; i < n; i += every) {
      const t = c.loop ? (i / n) * c.seconds : (i / (n - 1)) * c.seconds, { p, x = {} } = c.frame(Math.min(t, c.seconds - 1e-5));
      made.push({ p, x });
    }
    /** The most any frame near asks for, eased over the frames round it. */
    const eased = (a: number[], w = Math.max(1, Math.round(3 / every))): number[] => {
      const N = a.length, g = (l: number[], i: number): number => (c.loop ? l[((i % N) + N) % N]! : l[clamp(i, 0, N - 1)]!);
      const m = a.map((_, i) => Math.max(...Array.from({ length: 2 * w + 1 }, (_, j) => g(a, i + j - w))));
      return m.map((_, i) => { let s = 0; for (let j = -w; j <= w; j++) s += g(m, i + j); return s / (2 * w + 1); });
    };
    const about = (now: Bones, l: typeof cloth, near: V3, far: number): V3[] => {
      const mats = new Map(BODY.map((b) => [b, carried(now, b)])), o: V3[] = [];
      for (const q of l) { const a = mp(mats.get(q.a)!, q.p); let v = a; if (q.w <= 0.999) { const b = mp(mats.get(q.b)!, q.p); v = [0, 1, 2].map((k) => lerp(b[k]!, a[k]!, q.w)) as V3; } if (len(sub(v, near)) < far) o.push(v); }
      return o;
    };
    // Elbows swing out where a forearm would lie in the clothes.
    if (!isFall(c.id)) for (const s of f.shield ? [-1] : [-1, 1]) {
      const e = s > 0 ? 'l' : 'r';
      const u = eased(made.map(({ p }) => {
        const now = bones(p), pts = about(now, cloth, mul(add(org(now, `lowerarm_${e}`), org(now, `hand_${e}`)), 0.5), 0.5);
        const cost = (deg: number): number => { const b = deg ? bones(elbowOut(p, s, deg)) : now; return Math.max(0, inArm(b, s, pts, fat) - 0.004) * 1500 + Math.max(0, wristBend(b, s) - 40) * 2 + Math.max(0, Math.abs(forearmRoll(b, s)) - 60) + deg * 0.12; };
        let best = 0, least = cost(0);
        if (least > 1) for (let k = 8; k <= 88; k += 8) { const v = cost(k); if (v < least - 0.2) { least = v; best = k; } }
        return best;
      }));
      made.forEach((q, i) => { if (u[i]! > 0.5) q.p = elbowOut(q.p, s, u[i]!); });
    }
    if (f.shield && !isFall(c.id)) {
      const round = f.shield.startsWith('round');
      const u = eased(made.map(({ p }) => {
        const now = bones(p), pts = about(now, legs, org(now, 'hand_l'), 0.8);
        const cut = (b: Bones): number => Math.max(through(b, pts, round), inArm(b, 1, pts, fat, 1.35) - 0.004);
        let best = 0, least = cut(now);
        for (let k = 1; k <= 12 && least > 0; k++) { const v = cut(bones(push(p, k / 10))); if (v < least - 0.002) { least = v; best = k / 10; } }
        return best;
      }));
      made.forEach((q, i) => { if (u[i]! > 0.01) q.p = push(q.p, u[i]!); });
    }
    for (const { p, x } of made) {
      const now = bones(p), m = new Map<string, M>();
      for (const b of BODY) m.set(b, carried(now, b));
      things(kind, f, p, x, m);
      poses.push({ p, now, x, m });
    }
    if (names.includes('cloak')) {
      // The widest swing any of them needs, eased over the frames round it so it falls like cloth.
      const a = eased(poses.map(({ now }) => Math.max(0, ...cloaks.map((r) => cloakAngle(r, now)))));
      poses.forEach((q, i) => {
        const hang = cloakAt(cloaks[0]!, q.now, a[i]!);
        if (!isFall(c.id)) { q.m.set('cloak', hang); return; }
        // 7k: as he goes over it lies along his back instead of hanging straight down through the ground.
        const back = carried(q.now, 'spine_03'), u = clamp((0.94 - back[5]!) / 0.35), k = u * u * (3 - 2 * u);
        q.m.set('cloak', hang.map((v, j) => lerp(v, back[j]!, k)));
      });
    }
    return { id: c.id, count: poses.length, seconds: poses.length / (FPS / every), speed: c.speed, loop: c.loop, poses, frames: poses.map((q) => names.map((b) => q.m.get(b)!)) };
  });
}
void buildFighter; void base;
