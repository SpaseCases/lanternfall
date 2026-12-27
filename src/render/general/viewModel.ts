// First-person arms and weapons (M4): the general's plate arms, sword, axe, crimson shield and
// longbow, the same models his body carries (built in tools/people/army/ownEyes.ts, written to
// src/data/generalGear.ts by tools/bake-general-gear.ts, read by gearMesh.ts). Everything sits in camera space (-Z ahead, +X right, +Y up) on
// layer 1, drawn after the world so a blade never sinks into a wall (src/render/scene.ts draw).
// Poses are keyframes timed from the sim's swing ticks; all of it is render-only.

import * as THREE from 'three';
import { BOW, CROSSBOW, HANDWORK, LANCE, MELEE, TICK_HZ } from '../../sim/config.ts';
import { handsFull, torchLit } from '../../sim/gear.ts';
import { biting } from '../../sim/handwork.ts';
import type { General } from '../../sim/types.ts';
import { fpPlace, type Place } from '../../data/sockets.ts';
import { BOW_NOCK, FINGERS, WRISTS } from '../../data/generalGear.ts';
import { SHIELD_GRIP as HOLD } from '../../data/generalHold.ts';
import { crested } from '../crest.ts';
import { ownShieldArms } from '../shieldArms.ts';
import { gearGeometry } from './gearMesh.ts';
import { createTorchFlame } from './torchFlame.ts';

export const VIEW_LAYER = 1;

const STRING = 0xd8ceb4;

/** Where the forearm joins a fist, behind the palm, in the hand's space (the wrist toward +Z; a right hand's back +X, a left's -X). */
function wristOf(fist: string, out: THREE.Vector3): THREE.Vector3 {
  return out.set(...WRISTS[fist]!);
}
/**
 * How far the forearm may turn from the hand's straight-back axis (+Z): bent toward the back of
 * the hand or the palm (flexion and extension), and up or down (toward the thumb or little
 * finger). A hammer grip sits with the forearm a little below the hand.
 */
export const WRIST = { flex: 0.85, up: 0.25, down: 1.05 } as const;
/**
 * Round 3 (owner: "the wrist on the sword is just a little too far"): the sword hand bends less
 * than the wrist can at its very limit: 37° toward the back or palm, 43° toward the little finger.
 */
export const SWORD_WRIST = { flex: 0.65, up: 0.22, down: 0.75 } as const;

/**
 * A weapon hand's key: where the fist is (camera space) and where the blade or head points from
 * it. The hand's turn about the grip is not keyed: the fist's back (+Z, the wrist) always faces
 * its elbow, so the forearm, the grip and the blade stay in one plane and the edge (the sword's
 * and the axe's both face the hand's -Z, the way the knuckles point) leads every cut.
 */
interface Key {
  p: [number, number, number];
  b: [number, number, number];
}

const SWORD_REST: Key = { p: [0.3, -0.32, -0.6], b: [-0.03, 1, 0.03] };
const AXE_REST: Key = { p: [0.24, -0.3, -0.6], b: [0.05, 1, 0.45] };
/**
 * [wind-up, strike, follow-through] for the forehand (combo 0, right to left) and backhand
 * (combo 1). The sword cuts diagonally across; its forehand finishes low and out in front,
 * past the tucked shield rather than into it. The axe chops down from over each shoulder.
 */
export const SWINGS: Record<'sword' | 'axe', [Key, Key, Key][]> = {
  sword: [
    [{ p: [0.28, -0.23, -0.49], b: [0.15, 0.26, 0.2] }, { p: [-0.28, -0.23, -0.67], b: [-0.38, 0.46, -0.44] }, { p: [-0.04, -0.45, -0.8], b: [-1, 0.35, -0.98] }],
    [{ p: [-0.06, -0.12, -0.58], b: [-0.3, 0.82, 0.41] }, { p: [0.32, -0.39, -0.77], b: [-0.51, 0.35, -0.62] }, { p: [0.53, -0.39, -0.78], b: [-0.33, -0.28, -0.56] }],
  ],
  axe: [
    [{ p: [0.3, -0.05, -0.44], b: [0.58, 0.68, 0.45] }, { p: [0.1, -0.25, -0.73], b: [0.14, 0.89, -0.44] }, { p: [-0.03, -0.52, -0.67], b: [0.13, 0.64, -0.76] }],
    [{ p: [0.11, 0.06, -0.47], b: [0.17, 0.86, 0.48] }, { p: [0.12, -0.29, -0.74], b: [0.43, 0.78, -0.46] }, { p: [0.08, -0.53, -0.68], b: [0.22, 0.65, -0.73] }],
  ],
};
/** 8b: the mace is swung with the sword's strokes, slower: `t` ticks into its swing as the sword's ticks. */
export function maceTicks(combo: number, t: number): number {
  const [m, s] = [MELEE.mace, MELEE.sword];
  const [wm, ws, tm, ts] = [m.windup[combo]!, s.windup[combo]!, m.total[combo]!, s.total[combo]!];
  if (t < wm) return (t / wm) * ws;
  return t < wm + 2 ? ws + t - wm : ws + 2 + ((t - wm - 2) / (tm - wm - 2)) * (ts - ws - 2);
}
/** 8b: how far up the torch its flame starts (m). */
const FLAME_FOOT = 0.4;
/** 8b: the torch in the left hand, out to the side and leaning ahead, clear of the middle. */
const TORCH_AT: Key = { p: [-0.36, -0.35, -0.66], b: [-0.1, 1, -0.16] };
/** 8b: the lance: upright in the saddle, and lowered under the arm with its point at the crosshair. */
const LANCE_UP: Key = { p: [0.406, -0.416, -0.592], b: [0.08, 1, -0.22] };
const LANCE_LOW: Key = { p: [0.309, -0.401, -0.44], b: [-0.056, 0.072, -1] };
/** Where his elbow goes: below, and out over the lance once it is lowered. */
const LANCE_POLE = { up: new THREE.Vector3(-0.035, -0.456, -0.216).normalize(), low: new THREE.Vector3(0.595, 0.924, 0.117).normalize() };
/**
 * 8b: the crossbow (`CROSS` in tools/people/army/weapons.ts): where its trigger hand is and which way it points; the
 * grip's lean on the stock; along the stock and over it from that hand (m): the left palm, the string slack and on the
 * nut, and the bow's tips slack and spanned with how far out they are.
 */
const CROSS_AT = new THREE.Vector3(0.18, -0.352, -0.466);
const CROSS_AIM = new THREE.Vector3(0, -0.1, -2.6).sub(CROSS_AT).normalize();
const CROSS_LEAN = [Math.cos((20 * Math.PI) / 180), Math.sin((20 * Math.PI) / 180)] as const;
const CROSS_PALM = [0.211, 0.052] as const;
const CROSS_STRING = { slack: [0.365, 0.101], nut: [0.104, 0.102] } as const;
const CROSS_TIPS = { slack: [0.418, 0.078, 0.305], spanned: [0.375, 0.078, 0.293] } as const;
const CROSS_POLE = { r: new THREE.Vector3(0.706, -0.49, -0.22).normalize(), l: new THREE.Vector3(0.227, 0.029, 0.767).normalize(), string: new THREE.Vector3(-0.895, 0.12, 0.028).normalize() };
/** Loading it: where his left hand goes for a bolt, how it is turned over the string (radians), and how far the wrist under the stock keeps off it. */
const CROSS_BELT = new THREE.Vector3(-0.305, -0.444, -0.6);
const CROSS_YAW = -0.331;
const CROSS_OUT = 0.026;
/** The parts of a reload (shares of it): muzzle down, hand to the string, the pull, away for a bolt, the bolt laid in, back under the stock. */
const RELOAD = { down: 0.1, reach: 0.2, pull: 0.48, fetch: 0.62, lay: 0.76, back: 0.92 } as const;
/**
 * The sword arm's forearm turn (radians, + palm down, - palm up; see `forearmTwist`) at rest and at
 * each stroke's keys. Each is set so the back of the fist faces square off the cut (the blade
 * sweeps flat in its edge's plane) and stays well inside `TWIST`; the arm turns smoothly between.
 */
export const SWORD_TWIST = { rest: -0.69, strokes: [[-1.01, -1.02, -1.22], [0.73, 1.02, 1.05]] as [number, number, number][] };
/** Where the sword arm's elbow points (round the shoulder-to-fist line) at rest and at each key. */
export const SWORD_POLE: { rest: [number, number, number]; strokes: [number, number, number][][] } = {
  rest: [0.6, -0.75, -0.27],
  strokes: [
    [[0.68, -0.78, -0.22], [1, 0.08, -0.09], [0.3, 1, -0.27]],
    [[-0.12, -0.5, 0.14], [-0.39, -1, 0.08], [0.4, -1, 0.37]],
  ],
};
/** The axe's guard: the haft across the body, head to the right, both hands on it. */
const AXE_BLOCK: Key = { p: [0.08, -0.22, -0.52], b: [0.8, 0.57, 0.2] };
/**
 * 7b C: the shield is strapped on (owner: "fix how the general holds the shield"). Its grip, in
 * the shield's own space (face out along -Z, the board's back at z = SHIELD_GRIP.back): the fist
 * closes round the bar at `bar`, the bar runs square to the strap line, and the forearm lies along
 * the board from the fist toward the elbow (`strap`), through the strap loop near the board's
 * edge. The hand rides the shield rigidly: its back faces the board, its +Z (the wrist) runs down
 * the strap line, so the wrist is straight in every pose.
 */
export const SHIELD_GRIP = {
  bar: new THREE.Vector3(...HOLD.bar),
  strap: new THREE.Vector3(...HOLD.strap).normalize(),
  back: HOLD.back,
  half: HOLD.half,
  r: HOLD.r,
};
/** The hand's turn in the shield's space: X out of the board's back, Y along the bar, Z down the strap. */
const GRIP_Q = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), SHIELD_GRIP.strap.clone().cross(new THREE.Vector3(0, 0, 1)), SHIELD_GRIP.strap),
);
/**
 * The shield's three keys: its place in camera space (as the socket file stores it). Rest
 * (owner's pick, 2026-12-20): low at the left side, the edge showing. Tuck: in to the side while
 * the sword swings. Block: up across the chest, facing ahead.
 */
/** A place with its quaternion made unit length (keys are typed to 4 places). */
const unitPlace = (p: Place): Place => {
  const q = new THREE.Quaternion(...p.q).normalize();
  return { p: [...p.p], q: [q.x, q.y, q.z, q.w] };
};
const SHIELD_KEYS: Record<'rest' | 'tuck' | 'block', Place> = {
  rest: unitPlace({ p: [-0.436, -0.519, -0.45], q: [-0.1088, 0.5632, -0.1554, 0.8043] }),
  tuck: unitPlace({ p: [-0.506, -0.46, -0.418], q: [-0.1088, 0.5632, -0.1554, 0.8043] }),
  block: unitPlace({ p: [-0.170939, -0.30305, -0.424151], q: [0.030925, 0.237919, 0.026001, 0.970444] }), // owner tuned 2026-12-20, as the arm reaches it (34.7° about the bar from the saved place)
};
/** 7b: a shield key from the socket file, or the built key when the file has no entry. */
function shieldKey(pose: 'rest' | 'tuck' | 'block'): Place {
  return fpPlace('shield', pose) ?? SHIELD_KEYS[pose];
}
/** 7b: the shield's built place (camera space) at a key, for the socket viewer's reset and its start. */
export function shieldDefault(pose: 'rest' | 'tuck' | 'block'): Place {
  const k = SHIELD_KEYS[pose];
  return { p: [...k.p], q: [...k.q] };
}
/** How strongly the axe's edge turns to face ahead at rest (0 none, 1 fully). */
const AXE_FORWARD = 1;
/**
 * Round 3 (owner): the left fist holds the bow out front and the right hand draws the string. The
 * bow is all but upright (a slight cant, top to the left). Round 3c (owner: "holding his bow too
 * far to the left ... when aiming it is not pointing straight but to the left"): the bow sits near
 * the middle and is turned so the arrow points at the crosshair (`aimBow`), at rest and aimed.
 * Round 3d (owner: "the bow body should be more on the right side of the face ... because you
 * pull back a bow towards your right shoulder"): a little right of centre, the drawing hand
 * toward the right shoulder; `DRAW_REST` moved right with it so the hand drops clear of the string.
 */
const BOW_AT = new THREE.Vector3(0.08, -0.27, -0.72);
/** Between draws the bow rests lower, a little right of centre, canted top to the right. */
export const BOW_LOW = new THREE.Vector3(0.05, -0.36, -0.68);
const BOW_LOW_CANT = -0.15;
/** The arrow points at the crosshair this far out (metres), so it runs straight into the middle of the view. */
const AIM_DIST = 4;
/** How far outside the grip the bow arm's wrist sits (toward the back of the hand). */
const BOW_WRIST_OUT = 0.012;
const BOW_CANT = 0.06;
/** The drawing hand between shots, low and right of the bow. */
const DRAW_REST = new THREE.Vector3(0.19, -0.4, -0.62);
/** How far the string comes back at full draw (bow space, toward the anchor). */
const DRAW_LEN = 0.21;
/** The drawing hand's fingers: the index lifted off the others, so the arrow lies in the gap between. */
const DRAW_FINGERS = FINGERS.map((y, k) => y + (k === 0 ? 0.006 : -0.005));
/** The arrow's height in the drawing hand: the middle of the gap under the index finger. */
const DRAW_ARROW_Y = (DRAW_FINGERS[0]! + DRAW_FINGERS[1]!) / 2;
/** The nock's height above the bow grip, so the arrow rides over the bow fist. */
const NOCK_Y = 0.09;
/** At full draw the nock comes down toward the chin, so the arrow rises to the bow and shows. */
const DRAW_DROP = 0.07;
/** Where the arrow rests (the bow's space): on the bow's right side (7b, owner: "the arrow should be on the right side of the bow"), just over the fist. */
const ARROW_REST = new THREE.Vector3(0.026, 0.082, 0);
/** How far down the haft the left hand holds the axe, below the right. */
const AXE_SPLIT = 0.17;
/** Forearm (wrist to elbow) and upper arm lengths, and the shoulders, in camera space. */
export const FOREARM = 0.4;
export const UPPER = 0.44;
export const SHOULDER = { r: new THREE.Vector3(0.22, -0.36, 0.1), l: new THREE.Vector3(-0.22, -0.36, 0.1) };
/** Which way each elbow bends: down and out, a little back. */
const POLE = { r: new THREE.Vector3(0.55, -1, 0.25).normalize(), l: new THREE.Vector3(-0.55, -1, 0.25).normalize() };
/** The bow arm's elbow turns out to the left; the drawing elbow drops low and right. */
const BOW_OUT = new THREE.Vector3(-0.45, 0, 0);
/** The drawing forearm leaves the string back and down, to the right, below the bow arm. 7b: x 0.6 → 0.7 with the arrow on the
 * bow's right; at 0.6 the drawing elbow sat 3.6 cm right and 3.4 cm lower and the forearm met the near plane at the view's
 * bottom edge (−90%) at full draw. */
const DRAW_SIDE = new THREE.Vector3(0.7, -0.7, 0);
/** How much of `DRAW_SIDE` the drawing hand itself turns by; the wrist bends for the rest. */
const DRAW_TURN = 0.5;
const BOW_POLE = { bow: new THREE.Vector3(-1, -0.4, 0).normalize(), draw: new THREE.Vector3(0.8, -0.8, 0.3).normalize() };

const _ax = new THREE.Vector3();
const _pp = new THREE.Vector3();
/**
 * Two-bone reach: where the elbow sits for a hand at `hand` from shoulder `s`, bending toward
 * `pole`. Out of reach, the arm points straight at the hand.
 */
export function elbowFor(s: THREE.Vector3, hand: THREE.Vector3, pole: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  const F = FOREARM + 0.03;
  _ax.copy(hand).sub(s);
  const d = THREE.MathUtils.clamp(_ax.length(), Math.abs(UPPER - F) + 0.01, UPPER + F - 1e-3);
  _ax.normalize();
  const a = (UPPER * UPPER - F * F + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, UPPER * UPPER - a * a));
  _pp.copy(pole).addScaledVector(_ax, -pole.dot(_ax)).normalize();
  return out.copy(s).addScaledVector(_ax, a).addScaledVector(_pp, h);
}

/** How far the forearm turns from a handshake grip (radians): palm down (`pro`) and palm up (`sup`). */
export const TWIST = { pro: (80 * Math.PI) / 180, sup: (85 * Math.PI) / 180 } as const;
const _tf = new THREE.Vector3();
const _ts = new THREE.Vector3();
const _tn = new THREE.Vector3();
const _tb = new THREE.Vector3();
/**
 * The forearm's turn for a hand at `hand` with its elbow at `elbow` and shoulder `s`: the angle
 * round the forearm from the elbow's plane (a handshake, back of the hand outward) to the back of
 * the hand, + palm down. The back is `back` (the hand's +X) if the hand is already turned, or
 * follows from the grip `along` (the hand turns so the forearm lies behind the grip). `k` is how
 * well the elbow's plane is defined (0 with the arm straight).
 */
export function forearmTwist(side: 'r' | 'l', hand: THREE.Vector3, elbow: THREE.Vector3, s: THREE.Vector3, along: THREE.Vector3, back: THREE.Vector3 | null = null): { tw: number; k: number } {
  const sg = side === 'l' ? -1 : 1;
  _tf.copy(elbow).sub(hand).normalize();
  _ts.copy(s).sub(elbow).normalize();
  _tn.crossVectors(_ts, _tf).multiplyScalar(sg);
  _tn.addScaledVector(_tf, -_tn.dot(_tf));
  const k = Math.min(1, _tn.length() / 0.5);
  _tn.normalize();
  if (back) _tb.copy(back).multiplyScalar(sg);
  else _tb.crossVectors(along, _tf).multiplyScalar(sg);
  _tb.addScaledVector(_tf, -_tb.dot(_tf)).normalize();
  let tw = Math.acos(THREE.MathUtils.clamp(_tb.dot(_tn), -1, 1));
  if (_tn.cross(_tb).dot(_tf) * sg < 0) tw = -tw;
  return { tw, k };
}

const _fx = new THREE.Vector3();
const _fy = new THREE.Vector3();
const _fz = new THREE.Vector3();
const _fd = new THREE.Vector3();
const _fq = new THREE.Quaternion();
const _fr = new THREE.Quaternion();
const _fm = new THREE.Matrix4();
/**
 * The right fist's turn from its arm: forearm from `hand` toward `elbow`, turned `tw` from the
 * elbow's plane (as `forearmTwist` measures it), then bent at the wrist toward blade `b` only as
 * far as `SWORD_WRIST` allows. The forearm's turn and the wrist's bend can't go past a real arm's.
 */
export function swordFist(hand: THREE.Vector3, elbow: THREE.Vector3, s: THREE.Vector3, tw: number, b: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  // The forearm runs from the wrist (behind the palm), not the fist's middle: found from the fist's
  // middle first, then again from the wrist where that turn puts it.
  _wo.copy(hand);
  for (let it = 0; it < 3; it++) {
    swordFistFrom(_wo, elbow, s, tw, b, out);
    _wo.copy(SWORD_HEEL).applyQuaternion(out).add(hand);
  }
  return out;
}
const _wo = new THREE.Vector3();
/** The heel of the sword hand, where these turns were tuned from: the approved strokes' fist and blade follow it exactly. */
const SWORD_HEEL = new THREE.Vector3(0.0101, -0.004, 0.0756);
function swordFistFrom(hand: THREE.Vector3, elbow: THREE.Vector3, s: THREE.Vector3, tw: number, b: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _tf.copy(elbow).sub(hand).normalize();
  _tn.copy(s).sub(elbow).normalize().cross(_tf);
  _tn.addScaledVector(_tf, -_tn.dot(_tf)).normalize();
  // The forearm's own frame: +Z back along it, +X the back of the hand as the forearm turns it.
  _fx.crossVectors(_tf, _tn).multiplyScalar(Math.sin(tw)).addScaledVector(_tn, Math.cos(tw));
  _fy.crossVectors(_tf, _fx);
  _fq.setFromRotationMatrix(_fm.makeBasis(_fx, _fy, _tf));
  // The wrist bends (no turn) as near the blade's way as its limits allow: coarse, then fine.
  _fd.copy(b).normalize().applyQuaternion(_fr.copy(_fq).invert());
  let bf = 0;
  let bt = 0.3;
  let best = -Infinity;
  const fLo = -SWORD_WRIST.flex + 0.02, fHi = SWORD_WRIST.flex - 0.02, tLo = -SWORD_WRIST.up + 0.02, tHi = SWORD_WRIST.down - 0.02;
  for (let pass = 0, span = 1; pass < 3; pass++, span /= 4) {
    const cf = bf, ct = bt;
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++) {
        const fl = pass === 0 ? fLo + ((fHi - fLo) * (i + 4)) / 8 : THREE.MathUtils.clamp(cf + (i / 4) * span * (fHi - fLo) * 0.25, fLo, fHi);
        const ti = pass === 0 ? tLo + ((tHi - tLo) * (j + 4)) / 8 : THREE.MathUtils.clamp(ct + (j / 4) * span * (tHi - tLo) * 0.25, tLo, tHi);
        wristTurn(fl, ti, _fr);
        _fz.set(0, 1, 0).applyQuaternion(_fr);
        const sc = _fz.dot(_fd);
        if (sc > best) {
          best = sc;
          bf = fl;
          bt = ti;
        }
      }
  }
  swordFist.last = { flex: bf, tilt: bt, miss: Math.acos(THREE.MathUtils.clamp(best, -1, 1)) };
  return out.copy(_fq).multiply(wristTurn(bf, bt, _fr));
}
/** The last fist placed: its wrist bend and how far the blade missed its key (radians), for tuning. */
swordFist.last = { flex: 0, tilt: 0, miss: 0 };
const _wc = new THREE.Vector3();
const _wz = new THREE.Vector3(0, 0, 1);
/** The wrist's bend: the turn from forearm space to fist space that puts the forearm at (flex, tilt) in the fist's space. */
function wristTurn(flex: number, tilt: number, out: THREE.Quaternion): THREE.Quaternion {
  _wc.set(Math.sin(flex) * Math.cos(tilt), -Math.sin(tilt), Math.cos(flex) * Math.cos(tilt));
  // The fist in forearm space: the turn R with R·c = +Z, so the forearm lies at c in the fist's space.
  return out.setFromUnitVectors(_wc, _wz);
}
const _pa = new THREE.Vector3();
/**
 * The sword arm `t` ticks into stroke `combo` (or at rest, `combo` < 0), on the same timing as the
 * fist's keys: its forearm turn (returned) and where its elbow points (`pole`).
 */
export function swordArm(combo: number, t: number, pole: THREE.Vector3): number {
  const r = SWORD_TWIST.rest;
  const rp = SWORD_POLE.rest;
  if (combo < 0) {
    pole.set(...rp).normalize();
    return r;
  }
  const wu = MELEE.sword.windup[combo]!;
  const tot = MELEE.sword.total[combo]!;
  const tw = SWORD_TWIST.strokes[combo]!;
  const pl = SWORD_POLE.strokes[combo]!;
  let i0: number, i1: number, u: number;
  if (t < wu) [i0, i1, u] = [-1, 0, ease(t / wu)];
  else if (t < wu + 2) {
    const v = ease((t - wu) / 2) * 2;
    [i0, i1, u] = v < 1 ? [0, 1, v] : [1, 2, v - 1];
  } else [i0, i1, u] = [2, -1, ease(Math.min(1, (t - wu - 2) / Math.max(1, tot - wu - 2)))];
  const t0 = i0 < 0 ? r : tw[i0]!;
  const t1 = i1 < 0 ? r : tw[i1]!;
  pole.set(...(i0 < 0 ? rp : pl[i0]!)).normalize();
  _pa.set(...(i1 < 0 ? rp : pl[i1]!)).normalize();
  pole.lerp(_pa, u).normalize();
  return t0 + (t1 - t0) * u;
}

const _c = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();
const _e = new THREE.Vector3();
const _d = new THREE.Vector3();
/**
 * Like `elbowFor`, but the elbow swings round the shoulder-to-hand line toward where the fist's
 * back should face (`want`, across the grip `along`), by `weight`: mid-stroke the elbow comes in
 * behind the cut, as a real arm does, so the wrist stays inside its limits.
 */
export function elbowToward(s: THREE.Vector3, hand: THREE.Vector3, pole: THREE.Vector3, along: THREE.Vector3, want: THREE.Vector3, weight: number, out: THREE.Vector3, rise = 0.08, side: 'r' | 'l' | null = null, back: THREE.Vector3 | null = null): THREE.Vector3 {
  elbowFor(s, hand, pole, out);
  if (weight <= 0 && !side) return out;
  // The circle the elbow can sit on: centre _c, radius h, in the plane of _u, _v.
  const F = FOREARM + 0.03;
  _ax.copy(hand).sub(s);
  const d = THREE.MathUtils.clamp(_ax.length(), Math.abs(UPPER - F) + 0.01, UPPER + F - 1e-3);
  _ax.normalize();
  const a = (UPPER * UPPER - F * F + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, UPPER * UPPER - a * a));
  _c.copy(s).addScaledVector(_ax, a);
  _u.copy(out).sub(_c).normalize();
  _v.crossVectors(_ax, _u);
  let best = -Infinity;
  for (let i = -24; i <= 24; i++) {
    const phi = (i / 24) * Math.PI;
    _e.copy(_c).addScaledVector(_u, h * Math.cos(phi)).addScaledVector(_v, h * Math.sin(phi));
    _d.copy(_e).sub(hand).normalize();
    // The wrist's bend toward the pommel must stay within its limits; the elbow stays low.
    const T = Math.asin(THREE.MathUtils.clamp(-_d.dot(along), -1, 1));
    _d.addScaledVector(along, -_d.dot(along)).normalize();
    let score =
      (1 - weight) * Math.cos(phi) + weight * _d.dot(want) - 1.2 * Math.max(0, Math.abs(T) - 0.35) - 4 * Math.max(0, T - WRIST.down + 0.1) - 4 * Math.max(0, -WRIST.up + 0.05 - T) - 3 * Math.max(0, _e.y - s.y - rise) - 0.25 * Math.abs(phi) / Math.PI;
    // The forearm can only turn so far (palm down or palm up) from the elbow's plane.
    if (side) {
      const { tw, k } = forearmTwist(side, hand, _e, s, along, back);
      score -= 3 * k * (Math.max(0, tw - TWIST.pro + 0.1) + Math.max(0, -TWIST.sup + 0.1 - tw));
    }
    if (score > best) {
      best = score;
      _pp.copy(_e);
    }
  }
  return out.copy(_pp);
}

const ease = (t: number): number => t * t * (3 - 2 * t);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
/** Blends two keys: position straight, direction round the arc between them. */
function blend(k1: Key, k2: Key, t: number, p: THREE.Vector3, b: THREE.Vector3): void {
  p.set(k1.p[0] + (k2.p[0] - k1.p[0]) * t, k1.p[1] + (k2.p[1] - k1.p[1]) * t, k1.p[2] + (k2.p[2] - k1.p[2]) * t);
  _a.set(...k1.b).normalize();
  _b.set(...k2.b).normalize();
  const th = Math.acos(THREE.MathUtils.clamp(_a.dot(_b), -1, 1));
  if (th < 1e-4) b.copy(_a);
  else b.copy(_a).multiplyScalar(Math.sin((1 - t) * th)).addScaledVector(_b, Math.sin(t * th)).divideScalar(Math.sin(th));
  b.normalize();
}
const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
/** The hand's turn: its Y along `b`, its back (+Z) toward `back` as far as `b` allows. */
function handTurn(b: THREE.Vector3, back: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _z.copy(back).addScaledVector(b, -back.dot(b));
  if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1).addScaledVector(b, -b.z);
  _z.normalize();
  _x.crossVectors(b, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, b, _z));
}

const Z = new THREE.Vector3(0, 0, 1);

const NEG_Z = new THREE.Vector3(0, 0, -1);
const _rx = new THREE.Vector3();
/** Places `o` at `from` with its +Z toward `to`; `stretch` scales Z to the distance (unit-length pieces). With `back` (a hand's X), its X keeps to it as far as the way allows, so the plates turn with the hand. */
function aim(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, stretch = false, back: THREE.Vector3 | null = null): void {
  const d = to.clone().sub(from);
  const len = d.length();
  o.position.copy(from);
  if (len > 1e-6) {
    d.divideScalar(len);
    if (back && _rx.copy(back).addScaledVector(d, -back.dot(d)).lengthSq() > 1e-4) o.quaternion.setFromRotationMatrix(_m.makeBasis(_rx.normalize(), d.clone().cross(_rx), d));
    else o.quaternion.setFromUnitVectors(Z, d);
  }
  if (stretch) o.scale.set(1, 1, len);
}

const _sh = new THREE.Vector3();
const _sq = new THREE.Quaternion();
const _sb = new THREE.Vector3();
const _sr = new THREE.Quaternion();
const _sw = new THREE.Vector3();
const _se = new THREE.Vector3();
const _sz = new THREE.Vector3();
/**
 * 7b C: the strapped arm's reach. With the shield at (p, q) the fist is on its bar and the forearm
 * down the strap line; when that puts the elbow more than 1 cm off UPPER from the shoulder, the
 * shield turns about the bar by the least angle that reaches (1° steps out from 0, then bisected).
 * Out of reach it takes the nearest and `reached` is false (the upper arm then stretches).
 */
export function strapTurn(p: THREE.Vector3, q: THREE.Quaternion, shoulder: THREE.Vector3, out = { turn: 0, reached: true }): { turn: number; reached: boolean } {
  const hq = _sq.copy(q).multiply(GRIP_Q);
  _sh.copy(SHIELD_GRIP.bar).applyQuaternion(q).add(p);
  _sb.set(0, 1, 0).applyQuaternion(hq);
  wristOf('shield', _sw);
  const off = (th: number): number => {
    _sr.setFromAxisAngle(_sb, th).multiply(hq);
    _se.copy(_sw).applyQuaternion(_sr).add(_sh).addScaledVector(_sz.set(0, 0, 1).applyQuaternion(_sr), FOREARM);
    const d = _se.distanceTo(shoulder) - UPPER;
    return d > 0.01 ? d - 0.01 : d < -0.01 ? d + 0.01 : 0;
  };
  let th = 0;
  out.reached = true;
  const o0 = off(0);
  if (o0 !== 0) {
    let found = false;
    let best = 0;
    let bestErr = Math.abs(o0);
    for (let k = 1; k <= 180 && !found; k++)
      for (const sg of [1, -1]) {
        const t1 = (sg * k * Math.PI) / 180;
        const o1 = off(t1);
        if (Math.abs(o1) < bestErr) {
          bestErr = Math.abs(o1);
          best = t1;
        }
        if (o1 === 0 || Math.sign(o1) !== Math.sign(o0)) {
          let lo = (sg * (k - 1) * Math.PI) / 180;
          let hi = t1;
          for (let i = 0; i < 30; i++) {
            const mid = (lo + hi) / 2;
            if (off(mid) === 0 || Math.sign(off(mid)) !== Math.sign(o0)) hi = mid;
            else lo = mid;
          }
          th = hi;
          found = true;
          break;
        }
      }
    if (!found) {
      th = best;
      out.reached = false;
    }
  }
  out.turn = th;
  return out;
}
/** 7b C: a shield key's reach with the shoulder at rest (the socket viewer paints a turned key red). */
export function keyReach(pl: Place): { turn: number; reached: boolean } {
  return strapTurn(new THREE.Vector3(...pl.p), new THREE.Quaternion(...pl.q).normalize(), SHOULDER.l);
}

export interface ViewModel {
  group: THREE.Group;
  /** 9n: the rod's tip in the world as last posed, or null with no rod out. */
  rodTip(out: THREE.Vector3): THREE.Vector3 | null;
  /**
   * Poses the arms for this frame. `swingT`: ticks into the current swing plus the frame's
   * alpha; `move`: metres walked this frame (the bob); `freeze`: hit-stop holds the pose.
   */
  update(g: General, swingT: number, dt: number, move: number, freeze: boolean): void;
  /** 7b C: the last frame's strapped-arm solve: how far the shield turned about its bar (radians) to let the elbow reach, and whether it could. */
  shield: { turn: number; reached: boolean };
}

// 9n: the hammer at rest, raised and landing; the rod held, drawn back and thrown; fish held up on
// their withy; a deer's bound feet, one pair a hand, the legs running back over his shoulders.
const HAMMER: Record<'rest' | 'up' | 'hit', Key> = { rest: { p: [0.25, -0.34, -0.6], b: [-0.05, 1, -0.12] }, up: { p: [0.27, -0.2, -0.54], b: [0.02, 1, 0.22] }, hit: { p: [0.15, -0.28, -0.74], b: [-0.14, 0.62, -0.78] } };
const ROD: Record<'rest' | 'back' | 'out' | 'dip', Key> = { rest: { p: [0.28, -0.39, -0.69], b: [-0.1, 0.62, -0.78] }, back: { p: [0.28, -0.31, -0.58], b: [0.03, 1, 0.1] }, out: { p: [0.26, -0.37, -0.73], b: [-0.12, 0.4, -0.91] }, dip: { p: [0.27, -0.425, -0.72], b: [-0.13, 0.5, -0.86] } };
/** The rod's tip in the hand's space (as handTools.ts builds it). */
const ROD_TIP = new THREE.Vector3(0, 2.3, -0.1);
/** 20: the hatchet bites into a trunk ahead of him, down and across from his right shoulder. */
const HATCHET: typeof HAMMER = { rest: { p: [0.25, -0.34, -0.6], b: [-0.05, 1, -0.12] }, up: { p: [0.33, -0.17, -0.52], b: [0.36, 0.9, 0.24] }, hit: { p: [0.13, -0.24, -0.74], b: [-0.42, 0.42, -0.8] } };
/** 20: his fist on the logs' rope, and the logs on his shoulder over it (their middle). */
const LOGS_AT: Key = { p: [0.4, -0.35, -0.6], b: [0.06, 1, 0] };
const LOGS_LIE = new THREE.Vector3(0.44, -0.13, -0.3);
const FISH_AT: Key = { p: [-0.33, -0.07, -0.64], b: [-0.08, 1, -0.05] };
/** The tool arm's elbow: down, a little out and back, so the knuckles (and the hammer's face) lead ahead. */
const TOOL_POLE = new THREE.Vector3(0.3, -1, 0.25).normalize();
const DEER_AT: Record<'r' | 'l', Key> = { r: { p: [0.245, -0.32, -0.56], b: [0.56, 0.42, 0.7] }, l: { p: [-0.245, -0.32, -0.56], b: [-0.56, 0.42, 0.7] } };
const DEER_POLE = { r: new THREE.Vector3(0.5, -1, 0.1).normalize(), l: new THREE.Vector3(-0.5, -1, 0.1).normalize() };
/** The rod arm: the elbow out, the thumb on top, and the wrist's last bit of lean. */
const ROD_POLE = new THREE.Vector3(0.966, -0.26, 0.3).normalize();
const ROD_TWIST = -0.9;
const ROD_LEAN = -0.27;
const X = new THREE.Vector3(1, 0, 0);
/** How far that forearm turns from a handshake grip (radians, + palm down). */
const TOOL_TWIST = -0.1;
/** How each fish hangs from the knot: aside, ahead, down, its turn and its lean. */
const HANG = [[0, 0.02, 0, 2.1, 0.05], [0.034, 0.012, -0.012, 2.5, -0.13], [-0.034, 0.008, -0.02, -1.9, 0.16], [0.016, -0.026, -0.03, 1.7, -0.06], [-0.02, -0.03, -0.006, -2.4, 0.1]] as const;

export function createViewModel(): ViewModel {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const group = new THREE.Group();
  const crestMat = crested(new THREE.MeshLambertMaterial({ vertexColors: true })); // 9j
  const piece = (name: string, model = name): THREE.Mesh => {
    const geo = gearGeometry(model);
    if (name === 'shield') ownShieldArms(geo);
    const m = new THREE.Mesh(geo, name === 'shield' ? crestMat : mat);
    m.name = name;
    m.layers.set(VIEW_LAYER);
    m.frustumCulled = false;
    return m;
  };

  // Right hand: the sword, the axe (its upper hand) or the bowstring, each in a fist closed on it.
  // The sword's edges face the hand's ±Z; the axe's bit faces -Z, the way the knuckles point.
  const rHand = new THREE.Group();
  const rFist = { sword: piece('fist-sword'), axe: piece('fist-axe'), draw: piece('fist-draw'), mace: piece('fist-mace'), crossbow: piece('fist-crossbow'), lance: piece('fist-lance') };
  // The drawing fingers are their own pieces: each hooks the string where it crosses that finger,
  // so the fingers follow the string's bend at full draw instead of the string cutting through.
  const drawFingers = DRAW_FINGERS.map((y, k) => {
    const f = piece(`draw-finger-${k}`);
    f.position.y = y;
    return f;
  });
  rFist.draw.add(...drawFingers);
  const sword = piece('sword');
  const axe = piece('axe');
  // 8b: the mace, the lance, and the crossbow with its bow slack or spanned, its bolt and its string.
  const mace = piece('mace');
  const lance = piece('lance');
  const crossbow = new THREE.Group();
  const prod = { slack: piece('prod-slack'), spanned: piece('prod-spanned') };
  const quarrel = piece('bolt');
  // The bow upright; the limb tips sit back toward us, the string between them. The bow is a
  // child of the left fist, turned each frame so it faces ahead whatever way the fist is turned.
  const bow = new THREE.Group();
  bow.add(piece('bow'), piece('bow-grip'));
  const tip = new THREE.Vector3(...BOW_NOCK);
  // String halves: unit length along +Z from their origin, stretched each frame.
  const half = (name: string): THREE.Mesh => {
    const g = new THREE.BoxGeometry(0.004, 0.004, 1).translate(0, 0, 0.5).toNonIndexed();
    const c = new THREE.Color(STRING), n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3));
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.layers.set(VIEW_LAYER);
    m.frustumCulled = false;
    return m;
  };
  const stringTop = half('string-top');
  const stringBot = half('string-bottom');
  bow.add(stringTop, stringBot);
  // The arrow lies along -Z from its nock at the origin; the red cock feather points right, away from the bow.
  const arrow = piece('arrow');
  bow.add(arrow);
  const cord = { r: half('cord-r'), l: half('cord-l') };
  crossbow.add(piece('crossbow'), prod.slack, prod.spanned, quarrel, cord.r, cord.l);
  // 9n
  const hammer = piece('hammer');
  const rod = piece('rod');
  const hatchet = piece('hatchet'); // 20
  const logRope = piece('log-rope');
  const logs = piece('logs');
  group.add(logs);
  const fore = piece('deer-fore');
  const hind = piece('deer-hind');
  const withy = piece('withy');
  const caught = HANG.map(([x, z, y, turn, lean], k) => {
    const f = piece(`fish-${k}`, 'trout');
    f.position.set(x, -0.15 + y, z);
    f.rotation.set(lean, turn, lean * 0.7, 'YXZ');
    return f;
  });
  withy.add(...caught);
  rHand.add(hammer, rod, fore, hatchet, logRope);
  rHand.add(...Object.values(rFist), sword, axe, mace, lance, crossbow);

  // Left hand: the shield (sword only), the axe's lower hand, or the bow.
  const lHand = new THREE.Group();
  const lFist = { shut: piece('fist-shield'), axe: piece('fist-axe-left'), bow: piece('fist-bow'), crossbow: piece('fist-crossbow-left'), torch: piece('fist-torch') };
  // 8b: the torch and its live flame.
  const torch = piece('torch');
  const flame = createTorchFlame(FLAME_FOOT, VIEW_LAYER);
  torch.add(flame.group);
  group.add(flame.light);
  // The shield rides the fist: the grip's inverse. Its bar, pad and strap loop are built on the
  // same numbers (src/data/generalHold.ts).
  const shield = piece('shield');
  shield.quaternion.copy(GRIP_Q).invert();
  shield.position.copy(SHIELD_GRIP.bar).applyQuaternion(shield.quaternion).negate();
  lHand.add(...Object.values(lFist), shield, bow, torch, hind, withy);
  // Forearms run along +Z from the wrist; the upper arms are unit length, stretched from the elbow to
  // the shoulder; the elbow cops cover the joint between.
  const arms = { r: piece('arm-r', 'forearm'), l: piece('arm-l', 'forearm') };
  const uppers = { r: piece('upper-r', 'upper'), l: piece('upper-l', 'upper') };
  const elbows = { r: piece('elbow-r', 'elbow'), l: piece('elbow-l', 'elbow') };
  group.add(rHand, arms.r, lHand, arms.l, uppers.r, uppers.l, elbows.r, elbows.l);

  // 7b C: the shield's place this frame (blended from its keys), and the strapped arm's solve.
  const shP = new THREE.Vector3();
  const shQ = new THREE.Quaternion();
  const _kp = new THREE.Vector3();
  const _kq = new THREE.Quaternion();
  const solve = { turn: 0, reached: true };
  const _hq = new THREE.Quaternion();
  const _hx = new THREE.Vector3();
  const _rq = new THREE.Quaternion();
  const _wl = new THREE.Vector3();
  /**
   * Puts the left fist on the shield's bar (the shield at shP, shQ) and lays the forearm down the
   * strap line, turned about the bar as `strapTurn` says (the socket viewer shows a turned key red).
   */
  const strapArm = (): void => {
    const th = strapTurn(shP, shQ, shoulderAt.l, solve).turn;
    _hq.copy(shQ).multiply(GRIP_Q);
    lHand.position.copy(SHIELD_GRIP.bar).applyQuaternion(shQ).add(shP);
    _rq.setFromAxisAngle(_t.set(0, 1, 0).applyQuaternion(_hq), th);
    wristOf('shield', _wl);
    lHand.quaternion.copy(_rq).multiply(_hq);
    wrist.copy(_wl).applyQuaternion(lHand.quaternion).add(lHand.position);
    elbow.copy(wrist).addScaledVector(_t.set(0, 0, 1).applyQuaternion(lHand.quaternion), FOREARM);
    aim(arms.l, wrist, elbow, false, _hx.set(1, 0, 0).applyQuaternion(lHand.quaternion));
    elbows.l.position.copy(elbow);
    elbows.l.quaternion.copy(arms.l.quaternion);
    aim(uppers.l, elbow, shoulderAt.l, true, _hx);
  };
  // The bow is posed first and the hands follow it: turned so the arrow on the string (at full
  // draw aimed, nocked at rest) points from the bow at the crosshair, the bow's up kept near
  // straight up, then canted round the arrow.
  const aimBow = (at: THREE.Vector3, drawn: number, cant: number): THREE.Quaternion => {
    const nockB = new THREE.Vector3(0, NOCK_Y - drawn * DRAW_DROP, tip.z + drawn * DRAW_LEN);
    const frame = (fwd: THREE.Vector3): THREE.Quaternion => {
      const z = fwd.clone().negate();
      const y = new THREE.Vector3(0, 1, 0).addScaledVector(z, -z.y).normalize();
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
    };
    const inBow = frame(ARROW_REST.clone().sub(nockB).normalize());
    const want = frame(new THREE.Vector3(0, 0, -AIM_DIST).sub(at).sub(new THREE.Vector3(0, NOCK_Y, 0)).normalize());
    return want.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), cant)).multiply(inBow.invert());
  };
  const cantQ = aimBow(BOW_AT, 1, BOW_CANT);
  const lowQ = aimBow(BOW_LOW, 0, BOW_LOW_CANT);
  const bowQ = new THREE.Quaternion();
  const bowUp = new THREE.Vector3();
  const p = new THREE.Vector3();
  const b = new THREE.Vector3();
  const bk = new THREE.Vector3();
  const pBlock = new THREE.Vector3();
  const bBlock = new THREE.Vector3();
  const nock = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const wrist = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const qInv = new THREE.Quaternion();
  const tipBot = new THREE.Vector3();
  const arrowDir = new THREE.Vector3();
  const drawUp = new THREE.Vector3();
  const _n = new THREE.Vector3();
  const _t = new THREE.Vector3();
  const _t2 = new THREE.Vector3();
  let bob = 0;
  let guard = 0;
  let drawShown = 0;
  /** How far the bow is raised to aim (0 low between draws, 1 up). */
  let raised = 0;
  let nocked = 0;
  let lastLoose = -1;
  let renock = 0;
  let loosed = false;
  const held = new THREE.Vector3();
  // 8b
  let couch = 0;
  let loaded = 1;
  let kick = 0;
  let lastBolt = -1;
  const cF = new THREE.Vector3();
  const cU = new THREE.Vector3();
  const cZ = new THREE.Vector3();
  const cY = new THREE.Vector3();
  const cX = new THREE.Vector3();
  const under = new THREE.Vector3();
  const lM = new THREE.Matrix4();
  /** A point of the crossbow's stock in camera space (`f` along it from the trigger hand, `u` over it). */
  const onStock = (at: THREE.Vector3, f: number, u: number, out: THREE.Vector3): THREE.Vector3 => out.copy(at).addScaledVector(cF, f).addScaledVector(cU, u);
  /** The same in the hand's space, `z` out to the right: where the string and bolt are drawn. */
  const stockIn = (f: number, u: number, z: number, out: THREE.Vector3): THREE.Vector3 => out.set(z, CROSS_LEAN[1] * f + CROSS_LEAN[0] * u, -(CROSS_LEAN[0] * f - CROSS_LEAN[1] * u));
  const part = (t: number, a: number, b: number): number => ease(THREE.MathUtils.clamp((t - a) / (b - a), 0, 1));
  /** The torch in the left hand; `walk`: his pace (m/s), which blows the flame back. */
  const holdTorch = (dt: number, walk: number, dip: number, by: number): void => {
    p.set(...TORCH_AT.p);
    p.y += by - dip;
    b.set(...TORCH_AT.b).normalize();
    holdAt('l', lHand, p, b, POLE.l);
    elbowBehind('l', lHand, POLE.l);
    placeArm('l', lHand, 'torch', elbowAt.l);
    lHand.updateMatrix();
    flame.update(dt, _n.set(0, FLAME_FOOT, 0).applyMatrix4(lHand.matrix), _t.set(0, 1, 0).applyQuaternion(qInv.copy(lHand.quaternion).invert()), walk);
  };
  const poseLance = (g: General, swingT: number, dt: number, dip: number, bx: number, by: number): void => {
    // Down while he holds it ready; after a blow it is thrown back and comes up again.
    const want = g.swing >= 0 ? Math.max(0, 0.85 - swingT / LANCE.recover) : g.couch / LANCE.ready;
    couch += (want - couch) * Math.min(1, dt * 14);
    const k = ease(THREE.MathUtils.clamp(couch, 0, 1));
    p.set(...LANCE_UP.p).lerp(pNext.set(...LANCE_LOW.p), k);
    if (g.swing >= 0) p.z += 0.07 * Math.max(0, 1 - swingT / 6);
    p.x += bx;
    p.y += by - dip;
    // It swings down in an arc, ahead of him.
    b.set(...LANCE_UP.b).normalize();
    bNext.set(...LANCE_LOW.b).normalize();
    const a = Math.acos(THREE.MathUtils.clamp(b.dot(bNext), -1, 1));
    bk.copy(b);
    b.multiplyScalar(Math.sin((1 - k) * a) / Math.sin(a)).addScaledVector(bNext, Math.sin(k * a) / Math.sin(a)).normalize();
    _t.copy(LANCE_POLE.up).lerp(LANCE_POLE.low, k).normalize();
    holdAt('r', rHand, p, b, _t);
    elbowBehind('r', rHand, _t);
    placeArm('r', rHand, 'lance', elbowAt.r);
  };
  const poseCrossbow = (g: General, dt: number, dip: number, bx: number, by: number): void => {
    const now = 1 - g.load / CROSSBOW.reload;
    loaded = now < loaded ? now : Math.min(now, loaded + dt * 1.5);
    if (g.swingTick !== lastBolt) {
      if (lastBolt >= 0) kick = 1;
      lastBolt = g.swingTick;
    }
    kick = Math.max(0, kick - dt * 5);
    const t = loaded;
    // To load it he braces the butt low against his hip, the muzzle up and the string toward him.
    const low = part(t, 0, RELOAD.down) * (1 - part(t, RELOAD.back, 1));
    const pulled = part(t, RELOAD.reach, RELOAD.pull);
    cF.copy(CROSS_AIM).applyAxisAngle(_t.set(1, 0, 0), kick * kick * 0.07 + low * 0.17);
    cU.set(0, 1, 0).addScaledVector(cF, -cF.y).normalize();
    cZ.crossVectors(cF, cU);
    cY.copy(cF).multiplyScalar(CROSS_LEAN[1]).addScaledVector(cU, CROSS_LEAN[0]);
    cX.copy(cF).multiplyScalar(CROSS_LEAN[0]).addScaledVector(cU, -CROSS_LEAN[1]);
    p.copy(CROSS_AT);
    p.x += bx;
    p.y += by - dip - low * 0.083;
    p.z += kick * kick * 0.05 - low * 0.061;
    rHand.position.copy(p);
    rHand.quaternion.setFromRotationMatrix(lM.makeBasis(cZ, cY, _t.copy(cX).negate()));
    elbowFor(shoulderAt.r, p, CROSS_POLE.r, elbowAt.r);
    placeArm('r', rHand, 'crossbow', elbowAt.r);
    // The string: from the bow's tips to its middle, slack at the front or back on the nut.
    const spanned = pulled > 0.5;
    prod.slack.visible = !spanned;
    prod.spanned.visible = spanned;
    const [S, N, T] = [CROSS_STRING.slack, CROSS_STRING.nut, CROSS_TIPS[spanned ? 'spanned' : 'slack']];
    const f = S[0] + (N[0] - S[0]) * pulled;
    const u = S[1] + (N[1] - S[1]) * pulled;
    for (const [m, s] of [[cord.r, 1], [cord.l, -1]] as const) aim(m, stockIn(T[0], T[1], T[2] * s, _n), stockIn(f, u, s * 0.004, _t), true);
    // The left hand: under the stock, or on the string, or fetching the bolt from his belt and laying it in.
    const busy = t > RELOAD.down && t < RELOAD.back;
    lFist.crossbow.visible = !busy;
    lFist.shut.visible = busy;
    onStock(p, CROSS_PALM[0], CROSS_PALM[1], under);
    const carry = part(t, RELOAD.fetch, RELOAD.lay);
    // The bolt comes in under his hand.
    quarrel.visible = carry > 0.6;
    quarrel.position.set(0, (1 - carry) * 0.08, (1 - carry) * 0.1);
    if (!busy) {
      lHand.position.copy(under);
      lHand.quaternion.setFromRotationMatrix(lM.makeBasis(_t.crossVectors(cZ, cF), cF, _n.copy(cZ).negate()));
      elbowFor(shoulderAt.l, under, CROSS_POLE.l, elbowAt.l);
      placeArm('l', lHand, 'crossbow-left', elbowAt.l, CROSS_OUT);
      return;
    }
    // Over the string, its knuckles just clear of the stock.
    onStock(p, f - 0.012, u + 0.054, tmp).addScaledVector(cZ, -0.07);
    const reach = part(t, RELOAD.down, RELOAD.reach);
    const away = part(t, RELOAD.pull, (RELOAD.pull + RELOAD.fetch) / 2) * (1 - carry) + part(t, RELOAD.lay, RELOAD.back);
    const belt = CROSS_BELT;
    tmp.addScaledVector(cU, 0.05 * carry);
    tmp.lerp(t < RELOAD.lay ? belt : under.addScaledVector(cU, -0.12), away);
    if (reach < 1) tmp.lerpVectors(_n.copy(under).addScaledVector(cU, -0.06).addScaledVector(cZ, -0.1), tmp.clone(), reach);
    // Between the string and anywhere else his hand goes round the stock's left side, never through it.
    tmp.addScaledVector(cZ, -0.06 * (Math.sin(Math.PI * reach) + Math.sin(Math.PI * Math.min(1, away))));
    _n.copy(cZ).multiplyScalar(Math.cos(CROSS_YAW)).addScaledVector(cF, Math.sin(CROSS_YAW));
    holdAt('l', lHand, tmp, _n, CROSS_POLE.string);
    elbowBehind('l', lHand, CROSS_POLE.string);
    placeArm('l', lHand, 'shield', elbowAt.l);
  };
  let lastWeapon = '';
  let swap = 1;
  // 9n: the blow in ticks as shown (the sim's, run on between ticks), the line's, and the pull on the rod.
  let blowT = -1;
  let lineT = -1;
  let pull = 0;
  let dipped = 0;
  let hadFish = 0;
  let sway = 0;
  /** `t`, run on by dt from the sim's own count of ticks. */
  const runOn = (t: number, sim: number, dt: number): number => (sim < 0 ? -1 : Math.abs(t + dt * TICK_HZ - sim) > 1.6 || t < 0 ? sim : t + dt * TICK_HZ);
  /** 9n: a tool, fish or a deer. */
  const poseHands = (g: General, dt: number, move: number, dip: number, bx: number, by: number): void => {
    const right = !!g.tool || g.deer >= 0 || g.logs > 0;
    const left = g.deer >= 0 || g.fish > 0;
    hammer.visible = g.tool === 'hammer';
    hatchet.visible = g.tool === 'hatchet';
    logs.visible = logRope.visible = g.logs > 0;
    rod.visible = g.tool === 'rod';
    fore.visible = hind.visible = g.deer >= 0; // (owner: its head stays out of his view)
    withy.visible = g.fish > 0 && g.deer < 0;
    caught.forEach((f, k) => (f.visible = k < g.fish));
    rFist.lance.visible = g.tool === 'rod' && g.deer < 0;
    rFist.mace.visible = right && !rFist.lance.visible;
    lFist.torch.visible = left;
    arms.r.visible = uppers.r.visible = elbows.r.visible = right;
    arms.l.visible = uppers.l.visible = elbows.l.visible = left;
    blowT = runOn(blowT, g.tool === 'hammer' || g.tool === 'hatchet' ? g.blow : -1, dt);
    lineT = runOn(lineT, g.line ? g.line.t : -1, dt);
    if (g.deer >= 0) {
      // The whole beast rides his shoulders: it rocks as he walks.
      for (const side of ['r', 'l'] as const) {
        const hand = side === 'r' ? rHand : lHand;
        p.set(...DEER_AT[side].p);
        p.x += bx;
        p.y += by - dip;
        holdAt(side, hand, p, b.set(...DEER_AT[side].b).normalize(), DEER_POLE[side]);
        elbowBehind(side, hand, DEER_POLE[side]);
        placeArm(side, hand, side === 'r' ? 'mace' : 'torch', elbowAt[side]);
      }
      return;
    }
    if (g.logs > 0) {
      // 20: they lie on his shoulder and rock with it, his fist on the rope.
      p.set(...LOGS_AT.p);
      p.x += bx;
      p.y += by - dip;
      logs.position.copy(LOGS_LIE);
      logs.position.x += bx;
      logs.position.y += by - dip;
      logs.rotation.set(0.05, 0.03, bx * 1.5);
      holdAt('r', rHand, p, b.set(...LOGS_AT.b).normalize(), POLE.r);
      elbowBehind('r', rHand, POLE.r);
      placeArm('r', rHand, 'mace', elbowAt.r);
      return;
    }
    if (g.tool === 'hammer' || g.tool === 'hatchet') {
      const T = g.tool === 'hammer' ? HAMMER : HATCHET;
      if (blowT < 0) blend(T.rest, T.rest, 0, p, b);
      else {
        const k = (blowT % HANDWORK.blow) / HANDWORK.blow;
        if (k < 0.42) blend(blowT < HANDWORK.blow ? T.rest : T.hit, T.up, ease(k / 0.42), p, b);
        else if (k < 0.58) blend(T.up, T.hit, ((k - 0.42) / 0.16) ** 2, p, b);
        // It bounces a hair, and rests on the work before it goes up again.
        else blend(T.hit, T.up, 0.09 * Math.sin(Math.min(1, (k - 0.58) / 0.2) * Math.PI), p, b);
      }
    } else if (g.tool === 'rod') {
      if (g.fish > hadFish) pull = 1;
      pull = Math.max(0, pull - dt * 2.2);
      const t = lineT / TICK_HZ;
      if (lineT >= 0 && t < 0.25) blend(ROD.rest, ROD.back, ease(t / 0.25), p, b);
      else if (lineT >= 0 && t < 0.42) blend(ROD.back, ROD.out, ease((t - 0.25) / 0.17), p, b);
      else if (lineT >= 0 && t < 0.95) blend(ROD.out, ROD.rest, ease((t - 0.42) / 0.53), p, b);
      else blend(ROD.rest, ROD.back, ease(pull), p, b);
      // A fish on: the tip nods.
      dipped += ((g.line && biting(g) ? 1 : 0) - dipped) * Math.min(1, dt === 0 ? 1 : dt * 18);
      if (dipped > 0.01) {
        blend(ROD.dip, ROD.dip, 0, pNext, bNext);
        const n = dipped * (0.75 + 0.25 * Math.sin(lineT * 1.3));
        p.lerp(pNext, n);
        b.lerp(bNext, n).normalize();
      }
    }
    if (right) {
      p.x += bx;
      p.y += by - dip;
      // From the shoulder out, as the sword arm: a handshake grip, then the wrist bends the tool its way.
      rHand.position.copy(p);
      const angling = g.tool === 'rod';
      const pole = angling ? ROD_POLE : TOOL_POLE;
      elbowFor(shoulderAt.r, p, pole, elbowAt.r);
      swordFist(p, elbowAt.r, shoulderAt.r, angling ? ROD_TWIST : TOOL_TWIST, b, rHand.quaternion);
      // The rod leans farther ahead than a sword's wrist goes, as far as any wrist does.
      if (angling) rHand.quaternion.multiply(_rq.setFromAxisAngle(X, ROD_LEAN));
      placeArm('r', rHand, g.tool === 'rod' ? 'lance' : 'mace', elbowAt.r);
    }
    if (left) {
      p.set(...FISH_AT.p);
      p.x += bx;
      p.y += by - dip;
      holdAt('l', lHand, p, b.set(...FISH_AT.b).normalize(), POLE.l);
      elbowBehind('l', lHand, POLE.l);
      placeArm('l', lHand, 'torch', elbowAt.l);
      // They swing as he walks.
      sway += move * 3.1;
      for (const [k, f] of caught.entries()) f.rotation.z = HANG[k]![4] * 0.7 + Math.sin(sway + k) * 0.05 * Math.min(1, move * 30);
    }
    hadFish = g.fish;
  };

  /**
   * The forearm from the hand's wrist toward its elbow target, but never bent past the wrist's
   * limits (WRIST): the elbow follows the hand. The upper arm runs on to the shoulder.
   */
  const placeArm = (side: 'r' | 'l', hand: THREE.Object3D, fist: string, target: THREE.Vector3, outward = 0): void => {
    const left = side === 'l';
    hand.updateMatrix();
    wristOf(fist, wrist);
    // The bow sits in the web of the thumb, so the forearm runs outside the grip, clear of the string.
    wrist.x += left ? -outward : outward;
    wrist.applyMatrix4(hand.matrix);
    // The way to the elbow, in the hand's space; right and left hands mirror in X.
    qInv.copy(hand.quaternion).invert();
    dir.copy(target).sub(wrist).applyQuaternion(qInv);
    const sx = left ? -dir.x : dir.x;
    const lim = fist === 'sword' || fist === 'mace' ? SWORD_WRIST : WRIST;
    const flex = THREE.MathUtils.clamp(Math.atan2(sx, dir.z), -lim.flex, lim.flex);
    const tilt = THREE.MathUtils.clamp(Math.atan2(-dir.y, Math.hypot(dir.x, dir.z)), -lim.up, lim.down);
    dir.set(Math.sin(flex) * Math.cos(tilt) * (left ? -1 : 1), -Math.sin(tilt), Math.cos(flex) * Math.cos(tilt)).applyQuaternion(hand.quaternion);
    elbow.copy(wrist).addScaledVector(dir, FOREARM);
    aim(arms[side], wrist, elbow, false, _hx.set(1, 0, 0).applyQuaternion(hand.quaternion));
    elbows[side].position.copy(elbow);
    elbows[side].quaternion.copy(arms[side].quaternion);
    aim(uppers[side], elbow, shoulderAt[side], true, _hx);
  };
  const shoulderAt = { r: new THREE.Vector3(), l: new THREE.Vector3() };
  const _hy = new THREE.Vector3();
  const _hz = new THREE.Vector3();
  /** Swings an elbow round behind a hand already turned: as near its back (+Z) as the arm allows. */
  const elbowBehind = (side: 'r' | 'l', hand: THREE.Object3D, pole: THREE.Vector3, rise?: number, twistLimit = false): void => {
    _hy.set(0, 1, 0).applyQuaternion(hand.quaternion);
    _hz.set(0, 0, 1).applyQuaternion(hand.quaternion);
    _hx.set(1, 0, 0).applyQuaternion(hand.quaternion);
    elbowToward(shoulderAt[side], hand.position, pole, _hy, _hz, 0.75, elbowAt[side], rise, twistLimit ? side : null, _hx);
  };
  const pNext = new THREE.Vector3();
  const bNext = new THREE.Vector3();
  const cutZ = new THREE.Vector3();
  const _cz = new THREE.Vector3();
  /** Hand position and blade direction `t` ticks into a swing. */
  const swingPose = (w: 'sword' | 'axe', combo: number, t: number, p: THREE.Vector3, b: THREE.Vector3): void => {
    const rest = w === 'sword' ? SWORD_REST : AXE_REST;
    const def = MELEE[w];
    const wu = def.windup[combo]!;
    const tot = def.total[combo]!;
    const [k1, k2, k3] = SWINGS[w][combo]!;
    if (t < wu) blend(rest, k1, ease(t / wu), p, b);
    else if (t < wu + 2) {
      const u = ease((t - wu) / 2) * 2;
      if (u < 1) blend(k1, k2, u, p, b);
      else blend(k2, k3, u - 1, p, b);
    } else blend(k3, rest, ease(Math.min(1, (t - wu - 2) / Math.max(1, tot - wu - 2))), p, b);
  };
  const elbowAt = { r: new THREE.Vector3(), l: new THREE.Vector3() };
  const swordPole = new THREE.Vector3();
  /**
   * Points a weapon hand along `along` at `at`, finds its elbow from its shoulder, and turns the
   * fist so its back faces that elbow.
   */
  const holdAt = (side: 'r' | 'l', hand: THREE.Object3D, at: THREE.Vector3, along: THREE.Vector3, pole: THREE.Vector3, cut = 0): void => {
    hand.position.copy(at);
    if (cut > 0) {
      // Mid-stroke the back of the fist turns away from the cut (a sword leads with either
      // edge), and the elbow swings round behind it.
      elbowFor(shoulderAt[side], at, pole, elbowAt[side]);
      bk.copy(elbowAt[side]).sub(at);
      bk.addScaledVector(along, -bk.dot(along)).normalize();
      _cz.copy(cutZ).addScaledVector(along, -cutZ.dot(along)).normalize();
      elbowToward(shoulderAt[side], at, pole, along, _cz, cut, elbowAt[side]);
    } else elbowFor(shoulderAt[side], at, pole, elbowAt[side]);
    handTurn(along, bk.copy(elbowAt[side]).sub(at).normalize(), hand.quaternion);
  };

  return {
    group,
    rodTip(out) {
      if (!rod.visible || !group.visible) return null;
      rod.updateWorldMatrix(true, false);
      return out.copy(ROD_TIP).applyMatrix4(rod.matrixWorld);
    },
    shield: solve,
    update(g, swingT, dt, move, freeze) {
      if (!freeze) bob += move * 2.4;
      const by = Math.sin(bob * 2) * 0.012;
      const bx = Math.sin(bob) * 0.01;
      // A quick dip when the weapon changes.
      const hands = handsFull(g);
      const now = hands ? `${g.tool ?? ''}${g.deer >= 0 ? 'deer' : g.logs > 0 ? 'logs' : ''}` : g.weapon;
      if (now !== lastWeapon) {
        lastWeapon = now;
        swap = 0;
      }
      swap = Math.min(1, swap + dt * 4);
      const dip = (1 - ease(swap)) * 0.3;
      const w = hands ? 'hands' : g.weapon;
      /** 8b: sword or mace: one hand, the other free for shield, torch or reins. */
      const one = w === 'sword' || w === 'mace';
      const lit = torchLit(g);
      if (w === 'mace') swingT = maceTicks(g.combo, swingT);
      shoulderAt.r.copy(SHOULDER.r).setY(SHOULDER.r.y - dip + by * 0.5);
      shoulderAt.l.copy(SHOULDER.l).setY(SHOULDER.l.y - dip + by * 0.5);
      sword.visible = w === 'sword';
      axe.visible = w === 'axe';
      mace.visible = w === 'mace';
      lance.visible = w === 'lance';
      crossbow.visible = w === 'crossbow';
      torch.visible = lit;
      flame.light.intensity = 0;
      bow.visible = w === 'bow';
      rFist.sword.visible = w === 'sword';
      rFist.axe.visible = w === 'axe';
      rFist.draw.visible = w === 'bow';
      rFist.mace.visible = w === 'mace';
      rFist.lance.visible = w === 'lance';
      rFist.crossbow.visible = w === 'crossbow';
      lFist.torch.visible = lit;
      lFist.crossbow.visible = false;
      lFist.axe.visible = w === 'axe';
      lFist.bow.visible = w === 'bow';
      arrow.visible = false;
      // Guard: the shield (or the haft) comes up in about 0.12 s.
      guard += ((g.blocking ? 1 : 0) - guard) * Math.min(1, dt * 16);
      // 8b: in the saddle his left hand has the reins, down out of sight, until he blocks.
      const reins = g.mounted && one && !lit;
      shield.visible = one && !lit && (!reins || guard > 0.02);
      lFist.shut.visible = shield.visible;
      arms.l.visible = uppers.l.visible = elbows.l.visible = w !== 'lance' && (!reins || shield.visible);

      if (w === 'hands') return poseHands(g, dt, move, dip, bx, by);
      hammer.visible = rod.visible = fore.visible = hind.visible = withy.visible = hatchet.visible = logRope.visible = logs.visible = false;
      arms.r.visible = uppers.r.visible = elbows.r.visible = true;
      hadFish = 0;
      if (w === 'crossbow') poseCrossbow(g, dt, dip, bx, by);
      else if (w === 'lance') poseLance(g, swingT, dt, dip, bx, by);
      else if (w !== 'bow') {
        const as = w === 'axe' ? 'axe' : 'sword';
        const rest = one ? SWORD_REST : AXE_REST;
        let tuck = 0;
        let cut = 0;
        if (g.swing >= 0) {
          const def = MELEE[as];
          const wu = def.windup[g.combo]!;
          const tot = def.total[g.combo]!;
          const t = swingT;
          swingPose(as, g.combo, t, p, b);
          // Through the stroke the edge turns into the cut: the way the blade is sweeping.
          if (t > wu - 1 && t < wu + 3) {
            swingPose(as, g.combo, t + 0.05, pNext, bNext);
            const sweep = bNext.sub(b);
            if (sweep.lengthSq() > 1e-10) {
              cut = Math.sin((Math.PI * (t - wu + 1)) / 4);
              cutZ.copy(sweep).normalize().negate();
            }
          }
          // The axe leaves rest with its edge forward and comes back to it over the recovery.
          if (w === 'axe' && cut === 0) {
            const k = t < wu ? 1 - THREE.MathUtils.clamp(t / Math.max(1, wu - 1), 0, 1) : THREE.MathUtils.clamp((t - wu - 3) / Math.max(1, tot - wu - 3), 0, 1);
            if (k > 0) {
              cut = AXE_FORWARD * ease(k);
              cutZ.copy(Z);
            }
          }
          // The shield draws in as the wind-up starts and goes back out over the recovery.
          const rec = Math.max(1, tot - wu - 2);
          tuck = t < wu + 2 ? ease(Math.min(1, t / 2)) : 1 - ease(THREE.MathUtils.clamp((t - wu - 2 - 0.45 * rec) / (0.55 * rec), 0, 1));
        } else {
          blend(rest, rest, 0, p, b);
          // At rest the axe's edge faces ahead, toward the enemy, not across the view.
          if (w === 'axe') {
            cut = AXE_FORWARD * (1 - ease(guard));
            cutZ.copy(Z);
          }
        }
        if (w === 'axe' && guard > 1e-3) {
          blend(rest, AXE_BLOCK, 1, pBlock, bBlock);
          p.lerp(pBlock, ease(guard));
          b.lerp(bBlock, ease(guard)).normalize();
        }
        p.x += bx;
        p.y += by - dip;
        // Its thick head would come back past his eye: raised, it stays ahead of him, and a little farther right.
        if (w === 'mace') {
          p.x += 0.02;
          b.z = Math.min(b.z, 0.06);
          b.normalize();
        }
        if (one) {
          // The sword arm is posed from the shoulder out: elbow, then the forearm's turn, then the
          // wrist bends the blade toward the stroke's way within its limits.
          rHand.position.copy(p);
          const tw = swordArm(g.swing >= 0 ? g.combo : -1, swingT, swordPole);
          elbowFor(shoulderAt.r, p, swordPole, elbowAt.r);
          swordFist(p, elbowAt.r, shoulderAt.r, tw, b, rHand.quaternion);
        } else holdAt('r', rHand, p, b, POLE.r, cut);
        const [px, py, pz] = [p.x, p.y, p.z];
        if (lit) holdTorch(dt, dt > 0 ? Math.min(8, move / dt) : 0, dip, by);
        else if (one) {
          // 7b C: the shield's place is blended (quaternions turn the short way), then the arm is
          // solved from it.
          const kr = shieldKey('rest');
          const kt = shieldKey('tuck');
          const kb = shieldKey('block');
          shP.set(...kr.p).lerp(_kp.set(...kt.p), tuck);
          shQ.set(...kr.q).normalize().slerp(_kq.set(...kt.q).normalize(), tuck);
          shP.lerp(_kp.set(...kb.p), ease(guard));
          shQ.slerp(_kq.set(...kb.q).normalize(), ease(guard)).normalize();
          shP.y += by * 0.6 - dip - (reins ? 0.2 * (1 - ease(Math.min(1, guard))) : 0);
          strapArm();
        } else {
          // The left hand lower on the haft, its back toward its own elbow.
          holdAt('l', lHand, tmp.copy(p).addScaledVector(b, -AXE_SPLIT), b, POLE.l);
          elbowBehind('l', lHand, POLE.l);
        }
        p.set(px, py, pz);
        placeArm('r', rHand, w, elbowAt.r);
        if (!one) placeArm('l', lHand, 'axe-left', elbowAt.l);
      } else {
        // Bow: left fist out front; the right hand draws the string back toward the face.
        const target = g.draw > 0 ? Math.min(1, g.draw / BOW.fullDraw) : 0;
        drawShown += (target - drawShown) * Math.min(1, dt * (target > drawShown ? 14 : 30));
        if (g.swingTick !== lastLoose) {
          if (lastLoose >= 0) {
            renock = 0.45;
            drawShown = 0;
          }
          lastLoose = g.swingTick;
        }
        renock = Math.max(0, renock - dt);
        // The fist's back faces the bow arm's elbow, out to the left, so the string and the
        // arrow pass inside the forearm; the bow is turned back to face ahead, canted.
        // The bow comes up to aim as the draw starts and settles low a while after the last loose.
        raised += ((g.draw > 0 || renock > 0 ? 1 : 0) - raised) * Math.min(1, dt * (g.draw > 0 ? 10 : 2.5));
        const rz = ease(THREE.MathUtils.clamp(raised, 0, 1));
        p.lerpVectors(BOW_LOW, BOW_AT, rz);
        p.x += bx;
        p.y += by - dip;
        bowQ.slerpQuaternions(lowQ, cantQ, rz);
        bowUp.set(0, 1, 0).applyQuaternion(bowQ);
        holdAt('l', lHand, p, bowUp, BOW_POLE.bow);
        // The back of the bow fist turns out a little (knuckles at an angle, as archers hold it).
        handTurn(bowUp, bk.copy(elbowAt.l).sub(p).normalize().add(BOW_OUT), lHand.quaternion);
        elbowBehind('l', lHand, BOW_POLE.bow);
        bow.quaternion.copy(lHand.quaternion).invert().multiply(bowQ);
        // In the bow's space: the nock between the tips, above the grip so the arrow rides over
        // the fist, pulled toward us by the draw.
        nock.set(0, NOCK_Y - drawShown * DRAW_DROP, tip.z + drawShown * DRAW_LEN);
        aim(stringTop, tip, nock, true);
        aim(stringBot, tipBot.set(0, -tip.y, tip.z), nock, true);
        // A new arrow shows once the hand is back on the string with it.
        arrow.visible = renock === 0 && nocked > 0.97;
        arrow.position.copy(nock);
        // The arrow (built along -Z from its nock) points from the nock past the rest.
        arrow.quaternion.setFromUnitVectors(NEG_Z, tmp.copy(ARROW_REST).sub(nock).normalize());
        // The right hand holds the string at the nock, the arrow between its index and middle
        // fingers; after each shot it drops for a new arrow and comes back.
        nocked += ((renock > 0 ? 0 : 1) - nocked) * Math.min(1, dt * 14);
        lHand.updateMatrix();
        bow.updateMatrix();
        // The drawing hand stands square to the arrow, so the arrow lies in its finger gap.
        arrowDir.copy(NEG_Z).applyQuaternion(arrow.quaternion).applyQuaternion(bow.quaternion).applyQuaternion(lHand.quaternion);
        drawUp.copy(bowUp).addScaledVector(arrowDir, -bowUp.dot(arrowDir)).normalize();
        tmp.copy(nock).applyMatrix4(bow.matrix).applyMatrix4(lHand.matrix).addScaledVector(drawUp, -DRAW_ARROW_Y);
        // On the loose the string leaves the fingers: the hand stays back, then drops for a new
        // arrow, and comes back onto the string from behind it.
        if (renock > 0 && !loosed) {
          loosed = true;
          held.copy(rHand.position);
        }
        if (renock === 0 && loosed && nocked > 0.97) loosed = false;
        if (!loosed) held.copy(tmp);
        else if (renock === 0) held.copy(tmp).addScaledVector(Z, Math.min(0.07, (0.07 * (1 - nocked)) / 0.03));
        rHand.position.lerpVectors(DRAW_REST, held, ease(nocked));
        // Its back toward the drawing elbow and toward us.
        elbowFor(shoulderAt.r, rHand.position, BOW_POLE.draw, elbowAt.r);
        // Its back straight behind the arrow, so the arrow runs out through the finger gap,
        // turned a little toward its elbow.
        bk.copy(DRAW_SIDE).sub(arrowDir);
        handTurn(drawUp, bk.normalize(), rHand.quaternion);
        elbowBehind('r', rHand, BOW_POLE.draw, undefined, true);
        // The elbow found, the hand comes square behind the arrow, which then runs out between its knuckles.
        bk.copy(DRAW_SIDE).multiplyScalar(DRAW_TURN).sub(arrowDir);
        handTurn(drawUp, bk.normalize(), rHand.quaternion);
        // Each drawing finger sits on the string at its own height (the hand's space).
        rHand.updateMatrix();
        bow.updateMatrixWorld(true);
        qInv.copy(rHand.quaternion).invert();
        const toHand = (v: THREE.Vector3): THREE.Vector3 => v.applyMatrix4(bow.matrix).applyMatrix4(lHand.matrix).sub(rHand.position).applyQuaternion(qInv);
        const nl = toHand(_n.copy(nock));
        const tl = toHand(_t.copy(tip));
        const bl = toHand(_t2.copy(tipBot));
        for (const f of drawFingers) {
          const end = f.position.y >= nl.y ? tl : bl;
          const k = (f.position.y - nl.y) / (end.y - nl.y);
          f.position.x = nl.x + (end.x - nl.x) * k;
          f.position.z = nl.z + (end.z - nl.z) * k;
        }
        placeArm('l', lHand, 'bow', elbowAt.l, BOW_WRIST_OUT);
        placeArm('r', rHand, 'draw', elbowAt.r);
      }
    },
  };
}
