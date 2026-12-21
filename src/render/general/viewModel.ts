// First-person arms and weapons (M4): the general's plate arms, sword, axe, crimson shield and
// longbow, built from three.js primitives in his palette (the same look as his baked body,
// tools/bake/generalBody.ts). Everything sits in camera space (-Z ahead, +X right, +Y up) on
// layer 1, drawn after the world so a blade never sinks into a wall (src/render/scene.ts draw).
// Poses are keyframes timed from the sim's swing ticks; all of it is render-only.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BOW, MELEE } from '../../sim/config.ts';
import type { General } from '../../sim/types.ts';
import { fpPlace, type Place } from '../../data/sockets.ts';

export const VIEW_LAYER = 1;

const PLATE = 0xb2b6be;
const PLATE_D = 0x686c76;
const PLATE_J = 0x34373e; // the dark joints between finger plates
const GOLD = 0xd6aa46;
const GOLD_D = 0x966e28;
const CRIMSON = 0x86161c;
const LEATHER = 0x482e1c;
const WOOD = 0x604026;
const WOOD_D = 0x3a281a;
const STEEL = 0xc4cad4;
const STEEL_D = 0x787e88;
const IRON = 0x5c5c62;
const STRING = 0xd8ceb4;
const FLETCH = 0xe6e2d6;

/** Collects vertex-coloured primitives into one geometry. */
class Build {
  private parts: THREE.BufferGeometry[] = [];
  private col = new THREE.Color();
  add(geo: THREE.BufferGeometry, c: number, m?: THREE.Matrix4): this {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g = g.applyMatrix4(m);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    this.col.setHex(c);
    const cols = new Float32Array(g.getAttribute('position').count * 3);
    for (let i = 0; i < cols.length; i += 3) this.col.toArray(cols, i);
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.parts.push(g);
    return this;
  }
  /** Box centred at (x, y, z). */
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: number, rx = 0, rz = 0): this {
    const m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
    return this.add(new THREE.BoxGeometry(w, h, d), c, m);
  }
  /** Cylinder along Y from y0 to y1, radii r0 at y0 and r1 at y1. */
  cyl(y0: number, y1: number, r0: number, r1: number, c: number, sides = 6, x = 0, z = 0): this {
    return this.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, sides, 1), c, new THREE.Matrix4().makeTranslation(x, (y0 + y1) / 2, z));
  }
  /** A square bar of side `t` from a to b (a little longer, so bars in a chain overlap). */
  bar(a: THREE.Vector3, b: THREE.Vector3, t: number, c: number, h = t): this {
    const d = b.clone().sub(a);
    const len = d.length();
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(X, d.divideScalar(len)), new THREE.Vector3(1, 1, 1));
    return this.add(new THREE.BoxGeometry(len + t * 0.35, h, t), c, m);
  }
  /** `mirror` flips X (a left hand from a right one) and turns the triangles back the right way out. */
  mesh(mat: THREE.Material, turn?: THREE.Matrix4, mirror = false): THREE.Mesh {
    const g = mergeGeometries(this.parts)!;
    if (turn) g.applyMatrix4(turn);
    if (mirror) {
      g.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
      for (const name of ['position', 'color']) {
        const a = g.getAttribute(name);
        for (let i = 0; i < a.count; i += 3) {
          const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1);
          a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
          a.setXYZ(i + 2, x, y, z);
        }
      }
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.layers.set(VIEW_LAYER);
    m.frustumCulled = false;
    return m;
  }
}

const X = new THREE.Vector3(1, 0, 0);

/** Y up the handle → Z toward the camera (for pieces built standing that lie along Z). */
const Y_TO_Z = new THREE.Matrix4().makeRotationX(Math.PI / 2);

const T_FINGER = 0.019; // finger thickness
const H_FINGER = 0.0158; // finger height along the grip (the rest of the 19 mm spacing is a gap between fingers)
const STEP = (70 * Math.PI) / 180; // angle per finger plate round the grip
/** Radius of the finger centres round a grip of radius r (plate middles clear the grip by 2 mm). */
const ringR = (r: number): number => (r + T_FINGER / 2 + 0.002) / Math.cos(STEP / 2);
const at = (deg: number, rad: number, y: number): THREE.Vector3 => new THREE.Vector3(rad * Math.cos((deg * Math.PI) / 180), y, rad * Math.sin((deg * Math.PI) / 180));

/**
 * A plate fist closed round a grip of radius `r` that runs along the hand's Y through its origin
 * (a right hand; the left is its mirror). The wrist is toward +Z, the back of the hand toward
 * +X. Each finger is a smooth curl from the knuckle round the front (-Z) to the far side and back
 * toward the palm; the thumb lies over the index finger. `fingers` gives each finger's height on
 * the grip (index first): a drawing hand leaves a gap for the arrow between index and middle.
 * Every piece stays outside the grip (test/viewModel.test.ts).
 */
/** One finger curled round a grip of radius `r` at height `y` (the little finger, `little`, shorter):
 * a raised knuckle on the back, then three plates (over the front, across the far side, tip tucked
 * toward the palm), with a darker joint between each, so the hand reads as fingers, not a ring. */
function buildFinger(b: Build, r: number, y: number, little = false): Build {
  const R = ringR(r);
  const s = little ? 0.86 : 1;
  const joints = little ? [25, -40, -100, -150] : [25, -45, -115, -180];
  const t = [T_FINGER, T_FINGER * 0.92, T_FINGER * 0.84];
  const h = H_FINGER * s;
  const col = [PLATE, PLATE_D, PLATE];
  for (let i = 0; i < 3; i++) b.bar(at(joints[i]!, R, y), at(joints[i + 1]!, R, y), t[i]! * s, col[i]!, h * (1 - 0.06 * i));
  // Knuckle on the back of the hand, and a dark joint ring between the plates.
  const k = at(joints[0]! + 8, R + 0.004, y);
  b.box(k.x, y, k.z, 0.017 * s, h * 1.05, 0.017 * s, PLATE);
  for (const a of [joints[1]!, joints[2]!]) {
    b.bar(at(a + 6, R + 0.001, y), at(a - 6, R + 0.001, y), T_FINGER * 1.05 * s, PLATE_J, h * 1.04);
  }
  return b;
}
function buildFist(b: Build, r: number, fingers: number[] = [0.0285, 0.0095, -0.0095, -0.0285], curled = true): Build {
  const R = ringR(r);
  if (curled) fingers.forEach((y, k) => buildFinger(b, r, y, k === 3));
  const top = Math.max(...fingers) + H_FINGER / 2;
  const bot = Math.min(...fingers) - H_FINGER / 2;
  const mid = (top + bot) / 2;
  const tall = top - bot;
  // Back of the hand from the wrist to the knuckles, a gold knuckle ridge, and the palm.
  b.box(R + 0.004, mid, 0.034, 0.016, tall, 0.074, PLATE);
  b.box(R + 0.012, mid, 0.012, 0.006, tall, 0.022, GOLD_D);
  b.box(0.004, mid, R + 0.009, 0.064, tall, 0.022, LEATHER);
  // Thumb: from the heel of the palm on the far side, over the index finger toward the front.
  const tr = R + 0.004;
  const ty = top + 0.008;
  b.bar(new THREE.Vector3(-0.012, top - 0.012, R + 0.022), at(140, tr, ty), 0.021, PLATE_D);
  b.bar(at(140, tr, ty), at(-160, tr, ty), 0.02, PLATE_D);
  b.bar(at(-160, tr, ty), at(-120, tr, ty), 0.018, PLATE);
  return b;
}
/** Where the forearm joins the hand, behind the palm, in the hand's space (right hand). */
function wristOf(r: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(ringR(r) * 0.3, -0.004, ringR(r) + 0.042);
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

const SWORD_REST: Key = { p: [0.3, -0.39, -0.64], b: [-0.1, 0.98, -0.17] };
const AXE_REST: Key = { p: [0.24, -0.3, -0.6], b: [0.05, 1, 0.45] };
/**
 * [wind-up, strike, follow-through] for the forehand (combo 0, right to left) and backhand
 * (combo 1). The sword (7b sword pass, found arm-first by tools/sword-keys.ts) loads high over
 * the shoulder with the blade back, sweeps its whole length across the view, and carries on low
 * past the middle; the arm never locks and the wrist stays inside 85% of its range at every key.
 * The axe chops down from over each shoulder.
 */
export const SWINGS: Record<'sword' | 'axe', [Key, Key, Key][]> = {
  sword: [
    [{ p: [0.4, -0.1, -0.56], b: [0.53, 0.77, 0.37] }, { p: [0.06, -0.3, -0.6], b: [-0.71, 0.71, 0.05] }, { p: [-0.06, -0.38, -0.66], b: [-0.82, 0.57, -0.09] }],
    [{ p: [-0.16, -0.08, -0.48], b: [-0.11, 0.92, 0.38] }, { p: [0.12, -0.19, -0.56], b: [0.86, 0.43, -0.27] }, { p: [0.3, -0.32, -0.64], b: [0.82, -0.51, -0.26] }],
  ],
  axe: [
    [{ p: [0.3, -0.05, -0.44], b: [0.58, 0.68, 0.45] }, { p: [0.1, -0.25, -0.73], b: [0.14, 0.89, -0.44] }, { p: [-0.03, -0.52, -0.67], b: [0.13, 0.64, -0.76] }],
    [{ p: [0.11, 0.06, -0.47], b: [0.17, 0.86, 0.48] }, { p: [0.12, -0.29, -0.74], b: [0.43, 0.78, -0.46] }, { p: [0.08, -0.53, -0.68], b: [0.22, 0.65, -0.73] }],
  ],
};
/**
 * The sword arm's forearm turn (radians, + palm down, - palm up; see `forearmTwist`) at rest and at
 * each stroke's keys. Each is set so the back of the fist faces square off the cut (the blade
 * sweeps flat in its edge's plane) and stays well inside `TWIST`; the arm turns smoothly between.
 */
export const SWORD_TWIST = { rest: -1.3, strokes: [[-1.23, -1.02, -0.95], [-0.67, -1.3, -1.3]] as [number, number, number][] };
/** Where the sword arm's elbow points (round the shoulder-to-fist line) at rest and at each key. */
export const SWORD_POLE: { rest: [number, number, number]; strokes: [number, number, number][][] } = {
  rest: [0.97, -0.21, 0.11],
  strokes: [
    [[0.56, -0.81, -0.17], [0.97, 0, -0.22], [0.89, 0.31, -0.34]],
    [[0.48, -0.62, -0.62], [-0.24, -0.95, -0.21], [-0.91, -0.41, -0.12]],
  ],
};
/** 7b sword pass: the sword wrist's bend (radians: flex toward the back +, tilt toward the little finger +) at rest and at each key. */
export const SWORD_BEND: { rest: [number, number]; strokes: [number, number][][] } = { rest: [0.28, 0.32], strokes: [[[0.14, 0.32], [-0.55, 0.64], [0.55, 0.64]], [[-0.55, 0.64], [-0.55, 0.64], [-0.55, 0.64]]] };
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
  bar: new THREE.Vector3(0.07, 0.0, 0.094),
  strap: new THREE.Vector3(-0.8, -0.6, 0).normalize(),
  back: 0.006,
  /** The bar's half length and radius (25 mm across: a fist closes round it, not a pencil). */
  half: 0.06,
  r: 0.0125,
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
const BOW_WRIST_OUT = 0.045;
const BOW_CANT = 0.06;
/** The drawing hand between shots, low and right of the bow. */
const DRAW_REST = new THREE.Vector3(0.19, -0.4, -0.62);
/** How far the string comes back at full draw (bow space, toward the anchor). */
const DRAW_LEN = 0.19;
/** The drawing hand's fingers: index above the arrow, middle and ring below it. */
const DRAW_FINGERS = [0.034, -0.006, -0.0255];
/** The arrow's height in the drawing hand: the middle of the gap under the index finger. */
const DRAW_ARROW_Y = (DRAW_FINGERS[0]! - H_FINGER / 2 + (DRAW_FINGERS[1]! + H_FINGER / 2)) / 2;
/** The nock's height above the bow grip, so the arrow rides over the bow fist. */
const NOCK_Y = 0.085;
/** At full draw the nock comes down toward the chin, so the arrow rises to the bow and shows. */
const DRAW_DROP = 0.07;
/** Where the arrow rests (the bow's space): on the bow's right side (7b, owner: "the arrow should be on the right side of the bow"), just over the fist. */
const ARROW_REST = new THREE.Vector3(0.026, 0.075, 0);
/** How far down the haft the left hand holds the axe, below the right. */
const AXE_SPLIT = 0.17;
/** Grip radii the fists close round. */
const GRIP = { sword: 0.016, axe: 0.018, bow: 0.022, shut: SHIELD_GRIP.r, string: 0.008 } as const;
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
    wristOf(GRIP.sword, _wo).applyQuaternion(out).add(hand);
  }
  return out;
}
const _wo = new THREE.Vector3();
/** 7b sword pass (tools/sword-keys.ts): like `swordFist`, but with the wrist bent as given (radians), not toward a blade. */
export function swordFistBent(hand: THREE.Vector3, elbow: THREE.Vector3, s: THREE.Vector3, tw: number, flex: number, tilt: number, out: THREE.Quaternion): THREE.Quaternion {
  _bent = { flex, tilt };
  try {
    return swordFist(hand, elbow, s, tw, _wz, out);
  } finally {
    _bent = null;
  }
}
let _bent: { flex: number; tilt: number } | null = null;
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
  if (_bent) {
    bf = _bent.flex;
    bt = _bent.tilt;
    best = 1;
  } else for (let pass = 0, span = 1; pass < 3; pass++, span /= 4) {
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
 * 7b sword pass (owner: "no weight, too stiff"): the sword's timing, in ticks round the sim's hit
 * tick (the wind-up). The fist eases out into the load `lead` ticks before the hit, speeds up
 * through the cut and crosses the middle (the strike key) `mid` after it, then slows through the
 * follow-through until `through` after it, and comes back to rest over what is left.
 */
export const SWORD_TIME = { lead: 1, mid: 0.4, through: 2.4 } as const;
/**
 * Where `t` ticks into sword stroke `combo` falls among its keys: [from, to, u], -1 being rest.
 * The fist's place, its blade, and (without a table) its arm all blend on this one clock.
 */
export function swordPhase(combo: number, t: number): [number, number, number] {
  const wu = MELEE.sword.windup[combo]!;
  const tot = MELEE.sword.total[combo]!;
  const load = wu - SWORD_TIME.lead;
  const hit = wu + SWORD_TIME.mid;
  const end = wu + SWORD_TIME.through;
  const cl = (x: number): number => THREE.MathUtils.clamp(x, 0, 1);
  if (t < load) return [-1, 0, 1 - (1 - cl(t / load)) ** 2];
  if (t < hit) return [0, 1, cl((t - load) / (hit - load)) ** 2];
  if (t < end) return [1, 2, 1 - (1 - cl((t - hit) / (end - hit))) ** 2];
  return [2, -1, ease(cl((t - end) / Math.max(1, tot - end)))];
}
/** The sword fist's place `p` and blade `b`, `t` ticks into stroke `combo` (at rest when `combo` < 0). */
export function swordPose(combo: number, t: number, p: THREE.Vector3, b: THREE.Vector3): void {
  if (combo < 0) return blend(SWORD_REST, SWORD_REST, 0, p, b);
  const [i0, i1, u] = swordPhase(combo, t);
  const k = SWINGS.sword[combo]!;
  blend(i0 < 0 ? SWORD_REST : k[i0]!, i1 < 0 ? SWORD_REST : k[i1]!, u, p, b);
}
/**
 * The sword arm `t` ticks into stroke `combo` (or at rest, `combo` < 0): its forearm turn
 * (returned), where its elbow points (`pole`) and (7b sword pass) its wrist's bend (`wrist`),
 * blended between the keys on the fist's clock. The arm is blended, not the blade: the blade
 * follows the fist, so between keys the wrist stays inside its limits as it is at the keys.
 */
export function swordArm(combo: number, t: number, pole: THREE.Vector3, wrist?: { flex: number; tilt: number }): number {
  const r = SWORD_TWIST.rest;
  const rp = SWORD_POLE.rest;
  const rw = SWORD_BEND.rest;
  if (combo < 0) {
    pole.set(...rp).normalize();
    if (wrist) [wrist.flex, wrist.tilt] = rw;
    return r;
  }
  const tw = SWORD_TWIST.strokes[combo]!;
  const pl = SWORD_POLE.strokes[combo]!;
  const [i0, i1, u] = swordPhase(combo, t);
  const t0 = i0 < 0 ? r : tw[i0]!;
  const t1 = i1 < 0 ? r : tw[i1]!;
  pole.set(...(i0 < 0 ? rp : pl[i0]!)).normalize();
  _pa.set(...(i1 < 0 ? rp : pl[i1]!)).normalize();
  pole.lerp(_pa, u).normalize();
  if (wrist) {
    const w0 = i0 < 0 ? rw : SWORD_BEND.strokes[combo]![i0]!;
    const w1 = i1 < 0 ? rw : SWORD_BEND.strokes[combo]![i1]!;
    wrist.flex = w0[0] + (w1[0] - w0[0]) * u;
    wrist.tilt = w0[1] + (w1[1] - w0[1]) * u;
  }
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
/** Places `o` at `from` with its +Z toward `to`; `stretch` scales Z to the distance (unit-length pieces). */
function aim(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, stretch = false): void {
  const d = to.clone().sub(from);
  const len = d.length();
  o.position.copy(from);
  if (len > 1e-6) o.quaternion.setFromUnitVectors(Z, d.divideScalar(len));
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
  wristOf(GRIP.shut, _sw);
  _sw.x = -_sw.x;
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
  /**
   * Poses the arms for this frame. `swingT`: ticks into the current swing plus the frame's
   * alpha; `move`: metres walked this frame (the bob); `freeze`: hit-stop holds the pose.
   */
  update(g: General, swingT: number, dt: number, move: number, freeze: boolean): void;
  /** 7b C: the last frame's strapped-arm solve: how far the shield turned about its bar (radians) to let the elbow reach, and whether it could. */
  shield: { turn: number; reached: boolean };
}

export function createViewModel(): ViewModel {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const group = new THREE.Group();
  const named = <T extends THREE.Object3D>(o: T, name: string): T => {
    o.name = name;
    return o;
  };
  const fist = (r: number, left: boolean, name: string, fingers?: number[], curled = true): THREE.Mesh => named(buildFist(new Build(), r, fingers, curled).mesh(mat, undefined, left), name);
  // Forearm with its cuff (built standing, y = 0 at the wrist, turned to run along +Z), and the
  // upper arm (unit length along +Z, stretched from the elbow to the shoulder).
  const forearm = (name: string): THREE.Mesh =>
    named(
      new Build()
        .cyl(-0.005, 0.045, 0.047, 0.05, PLATE, 8)
        .cyl(0.045, 0.058, 0.053, 0.053, GOLD_D, 8)
        .cyl(0.05, FOREARM + 0.03, 0.046, 0.058, PLATE, 8)
        .cyl(0.16, 0.19, 0.06, 0.061, GOLD_D, 8)
        .mesh(mat, Y_TO_Z),
      name,
    );
  const upperArm = (name: string): THREE.Mesh => named(new Build().cyl(0, 1, 0.062, 0.07, PLATE_D, 8).mesh(mat, Y_TO_Z), name);
  // The elbow cop: a plate cap over the joint, so the forearm and upper arm meet cleanly.
  const elbowCop = (name: string): THREE.Mesh => named(new Build().add(new THREE.IcosahedronGeometry(0.072, 0), PLATE).box(0, 0, -0.05, 0.11, 0.012, 0.03, GOLD_D).mesh(mat), name);

  // Right hand: the sword, the axe (its upper hand) or the bowstring, each in a fist sized to its grip.
  const rHand = new THREE.Group();
  const rFist = { sword: fist(GRIP.sword, false, 'fist-sword'), axe: fist(GRIP.axe, false, 'fist-axe'), draw: fist(GRIP.string, false, 'fist-draw', DRAW_FINGERS, false) };
  // The drawing fingers are their own pieces: each hooks the string where it crosses that finger,
  // so the fingers follow the string's bend at full draw instead of the string cutting through.
  const drawFingers = DRAW_FINGERS.map((y, k) => {
    const f = named(buildFinger(new Build(), GRIP.string, 0).mesh(mat), `draw-finger-${k}`);
    f.position.y = y;
    return f;
  });
  rFist.draw.add(...drawFingers);
  // The sword's edges face the hand's ±Z: the cross-guard and the blade's width run along Z.
  const sword = new Build()
    .cyl(-0.12, 0.06, 0.016, 0.016, LEATHER)
    .box(0, -0.14, 0, 0.04, 0.035, 0.04, STEEL_D)
    .box(0, 0.075, 0, 0.036, 0.026, 0.2, GOLD_D)
    .box(0, 0.45, 0, 0.012, 0.72, 0.052, STEEL)
    .box(0, 0.44, 0, 0.016, 0.68, 0.012, STEEL_D)
    .add(new THREE.ConeGeometry(0.026, 0.08, 4), STEEL, new THREE.Matrix4().makeTranslation(0, 0.85, 0))
    .mesh(mat);
  // A two-handed haft; the bit faces the hand's -Z, the way the knuckles point.
  const axe = new Build()
    .cyl(-0.34, 0.5, 0.019, 0.017, WOOD_D)
    .cyl(-0.36, -0.33, 0.023, 0.021, IRON)
    .box(0, 0.42, -0.06, 0.026, 0.09, 0.12, IRON)
    .box(0, 0.38, -0.13, 0.016, 0.19, 0.06, STEEL_D)
    .box(0, 0.43, 0.05, 0.034, 0.04, 0.07, IRON)
    .cyl(0.49, 0.52, 0.024, 0.02, IRON)
    .mesh(mat);
  // Longbow upright; the limb tips sit back toward us, the string between them. The bow is a
  // child of the left fist, turned each frame so it faces ahead whatever way the fist is turned.
  const bow = new THREE.Group();
  const ys = [0.06, 0.22, 0.38, 0.52, 0.62];
  const back = [0, 0.025, 0.06, 0.11, 0.16];
  const limbs = new Build();
  for (const sg of [1, -1]) {
    for (let i = 0; i < ys.length - 1; i++) {
      const y0 = ys[i]! * sg;
      const y1 = ys[i + 1]! * sg;
      const z0 = back[i]!;
      const z1 = back[i + 1]!;
      limbs.box(0, (y0 + y1) / 2, (z0 + z1) / 2, 0.028 * (1 - i * 0.12), Math.hypot(y1 - y0, z1 - z0) * 1.04, 0.022, i === ys.length - 2 ? WOOD_D : WOOD, Math.atan2(z1 - z0, y1 - y0));
    }
  }
  bow.add(named(limbs.mesh(mat), 'bow'));
  bow.add(named(new Build().cyl(-0.07, 0.07, GRIP.bow, GRIP.bow, LEATHER, 8).mesh(mat), 'bow-grip'));
  const tip = new THREE.Vector3(0, ys[ys.length - 1]!, back[back.length - 1]!);
  // String halves: unit length along +Z from their origin, stretched each frame.
  const half = (name: string): THREE.Mesh => named(new Build().box(0, 0, 0.5, 0.004, 0.004, 1, STRING).mesh(mat), name);
  const stringTop = half('string-top');
  const stringBot = half('string-bottom');
  bow.add(stringTop, stringBot);
  // Arrow (round 3, owner: "work on the arrow itself"): built along +Y from the nock at the
  // origin, then laid along -Z. A forked nock round the string, a round shaft, three swept vanes
  // (the red cock feather out to the right, away from the bow) and a flat iron broadhead on a socket.
  const vane = (ang: number, c: number, b: Build): Build => {
    const v = new THREE.Shape();
    v.moveTo(0.004, 0.045);
    v.lineTo(0.017, 0.052);
    v.lineTo(0.013, 0.115);
    v.lineTo(0.004, 0.15);
    const g = new THREE.ExtrudeGeometry(v, { depth: 0.0016, bevelEnabled: false }).translate(0, 0, -0.0008);
    return b.add(g, c, new THREE.Matrix4().makeRotationY(ang));
  };
  const arrowB = new Build()
    .cyl(0.008, 0.745, 0.0052, 0.0052, WOOD, 6)
    .cyl(-0.004, 0.012, 0.0062, 0.0062, WOOD_D, 6)
    .box(0.0038, -0.008, 0, 0.002, 0.008, 0.008, WOOD_D)
    .box(-0.0038, -0.008, 0, 0.002, 0.008, 0.008, WOOD_D)
    .cyl(0.04, 0.046, 0.0059, 0.0059, CRIMSON, 6)
    .cyl(0.152, 0.158, 0.0059, 0.0059, CRIMSON, 6)
    .cyl(0.74, 0.77, 0.0064, 0.0076, IRON, 6)
    .add(new THREE.ConeGeometry(0.018, 0.065, 4).scale(1, 1, 0.28), STEEL_D, new THREE.Matrix4().makeTranslation(0, 0.8, 0));
  // 7b: the arrow rides on the bow's right now, so the cock feather points right, away from it.
  vane(0, CRIMSON, arrowB);
  vane((2 * Math.PI) / 3, FLETCH, arrowB);
  vane(-(2 * Math.PI) / 3, FLETCH, arrowB);
  const arrow = named(arrowB.mesh(mat, new THREE.Matrix4().makeRotationX(-Math.PI / 2)), 'arrow');
  bow.add(arrow);
  rHand.add(rFist.sword, rFist.axe, rFist.draw, named(sword, 'sword'), named(axe, 'axe'));

  // Left hand: the shield (sword only), the axe's lower hand, or the bow.
  const lHand = new THREE.Group();
  const lFist = { shut: fist(GRIP.shut, true, 'fist-shield'), axe: fist(GRIP.axe, true, 'fist-axe-left'), bow: fist(GRIP.bow, true, 'fist-bow') };
  const sh = new THREE.Shape();
  const W = 0.46;
  const H = 0.6;
  sh.moveTo(-W / 2, H * 0.42);
  sh.lineTo(W / 2, H * 0.42);
  sh.lineTo(W / 2, -H * 0.02);
  sh.quadraticCurveTo(W * 0.45, -H * 0.38, 0, -H * 0.58);
  sh.quadraticCurveTo(-W * 0.45, -H * 0.38, -W / 2, -H * 0.02);
  const ext = (d: number, k: number, z: number): THREE.BufferGeometry => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 4 }).scale(k, k, 1).translate(0, 0, z);
  // Crimson face out (away from us), steel rim, wood inside. 7b C: built in the shield's own
  // space (SHIELD_GRIP): an iron bar on two posts for the fist, a leather pad under the forearm
  // and a strap loop over it near the board's edge, all on the strap line.
  // 7b (owner: "paper thin"): the board is 5.5 cm (was 3), thickened outward so the inside,
  // the straps and the grip stay where the fist holds them.
  const G = SHIELD_GRIP;
  const along = G.strap;
  const across = along.clone().cross(new THREE.Vector3(0, 0, 1));
  const onLine = (t: number, u: number, z: number): THREE.Vector3 => G.bar.clone().setZ(z).addScaledVector(along, t).addScaledVector(across, u);
  // The forearm's axis above the board (the wrist sits a little toward the hand's back) and its radius at the loop.
  const armZ = G.bar.z - ringR(G.r) * 0.3;
  const loopT = 0.28;
  const loopR = 0.056;
  const turnIn = new THREE.Matrix4().makeBasis(along, across, new THREE.Vector3(0, 0, 1));
  const shieldB = new Build()
    .add(ext(0.055, 1, -0.055), STEEL_D)
    .add(ext(0.006, 0.93, -0.063), CRIMSON)
    .box(0, 0.02, -0.065, 0.05, 0.38, 0.004, GOLD)
    .box(0, 0.12, -0.065, 0.3, 0.05, 0.004, GOLD)
    .add(ext(0.006, 0.9, 0.0), WOOD);
  // The bar (along `across`), its two posts down to the board.
  shieldB.add(new THREE.CylinderGeometry(G.r, G.r, G.half * 2 + 0.03, 8), IRON, new THREE.Matrix4().makeBasis(along, across, new THREE.Vector3(0, 0, 1)).setPosition(G.bar));
  for (const u of [-1, 1]) {
    const p = onLine(0, u * (G.half + 0.008), (G.back + G.bar.z) / 2);
    shieldB.add(new THREE.BoxGeometry(0.018, 0.016, G.bar.z - G.back), IRON, turnIn.clone().setPosition(p));
  }
  // The pad under the forearm, from past the wrist to the loop.
  const padTop = armZ - 0.064;
  shieldB.add(new THREE.BoxGeometry(0.24, 0.075, padTop - G.back), LEATHER, turnIn.clone().setPosition(onLine(0.2, 0, (G.back + padTop) / 2)));
  // The strap loop over the forearm: two sides up from the board and a top across.
  const side = loopR + 0.016;
  const top = armZ + loopR + 0.014;
  for (const u of [-1, 1]) shieldB.add(new THREE.BoxGeometry(0.035, 0.012, top - G.back), LEATHER, turnIn.clone().setPosition(onLine(loopT, u * side, (G.back + top) / 2)));
  shieldB.add(new THREE.BoxGeometry(0.035, side * 2 + 0.012, 0.012), LEATHER, turnIn.clone().setPosition(onLine(loopT, 0, top)));
  const shield = shieldB.mesh(mat);
  // The shield rides the fist: the grip's inverse.
  shield.quaternion.copy(GRIP_Q).invert();
  shield.position.copy(G.bar).applyQuaternion(shield.quaternion).negate();
  lHand.add(lFist.shut, lFist.axe, lFist.bow, named(shield, 'shield'), bow);
  const arms = { r: forearm('arm-r'), l: forearm('arm-l') };
  const uppers = { r: upperArm('upper-r'), l: upperArm('upper-l') };
  const elbows = { r: elbowCop('elbow-r'), l: elbowCop('elbow-l') };
  group.add(rHand, arms.r, lHand, arms.l, uppers.r, uppers.l, elbows.r, elbows.l);
  group.traverse((o) => o.layers.set(VIEW_LAYER));

  // 7b C: the shield's place this frame (blended from its keys), and the strapped arm's solve.
  const shP = new THREE.Vector3();
  const shQ = new THREE.Quaternion();
  const _kp = new THREE.Vector3();
  const _kq = new THREE.Quaternion();
  const solve = { turn: 0, reached: true };
  const _hq = new THREE.Quaternion();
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
    wristOf(GRIP.shut, _wl);
    _wl.x = -_wl.x;
    lHand.quaternion.copy(_rq).multiply(_hq);
    wrist.copy(_wl).applyQuaternion(lHand.quaternion).add(lHand.position);
    elbow.copy(wrist).addScaledVector(_t.set(0, 0, 1).applyQuaternion(lHand.quaternion), FOREARM);
    aim(arms.l, wrist, elbow);
    elbows.l.position.copy(elbow);
    elbows.l.quaternion.copy(arms.l.quaternion);
    aim(uppers.l, elbow, shoulderAt.l, true);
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
  let lastWeapon = '';
  let swap = 1;

  /**
   * The forearm from the hand's wrist toward its elbow target, but never bent past the wrist's
   * limits (WRIST): the elbow follows the hand. The upper arm runs on to the shoulder.
   */
  const placeArm = (side: 'r' | 'l', hand: THREE.Object3D, r: number, target: THREE.Vector3, outward = 0): void => {
    const left = side === 'l';
    hand.updateMatrix();
    wristOf(r, wrist);
    // The bow sits in the web of the thumb, so the forearm runs outside the grip, clear of the string.
    wrist.x += outward;
    if (left) wrist.x = -wrist.x;
    wrist.applyMatrix4(hand.matrix);
    // The way to the elbow, in the hand's space; right and left hands mirror in X.
    qInv.copy(hand.quaternion).invert();
    dir.copy(target).sub(wrist).applyQuaternion(qInv);
    const sx = left ? -dir.x : dir.x;
    const flex = THREE.MathUtils.clamp(Math.atan2(sx, dir.z), -WRIST.flex, WRIST.flex);
    const tilt = THREE.MathUtils.clamp(Math.atan2(-dir.y, Math.hypot(dir.x, dir.z)), -WRIST.up, WRIST.down);
    dir.set(Math.sin(flex) * Math.cos(tilt) * (left ? -1 : 1), -Math.sin(tilt), Math.cos(flex) * Math.cos(tilt)).applyQuaternion(hand.quaternion);
    elbow.copy(wrist).addScaledVector(dir, FOREARM);
    aim(arms[side], wrist, elbow);
    elbows[side].position.copy(elbow);
    elbows[side].quaternion.copy(arms[side].quaternion);
    aim(uppers[side], elbow, shoulderAt[side], true);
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
  const _hx = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const bNext = new THREE.Vector3();
  const cutZ = new THREE.Vector3();
  const _cz = new THREE.Vector3();
  /** Hand position and blade direction `t` ticks into a swing. */
  const swingPose = (w: 'sword' | 'axe', combo: number, t: number, p: THREE.Vector3, b: THREE.Vector3): void => {
    if (w === 'sword') return swordPose(combo, t, p, b);
    const rest = AXE_REST;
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
  const swordBend = { flex: 0, tilt: 0 };
  /**
   * 7b sword pass (owner: "the combo"): with the next stroke queued, the recovery carries the arm
   * on to the next stroke's load instead of back to rest, and that stroke's wind-up starts from
   * wherever the last one left the arm. Arm blends only (fist place, forearm turn, elbow, wrist),
   * so the wrist stays inside its limits; `last` is the arm as last drawn.
   */
  const chain = {
    combo: -1,
    t: 0,
    going: false,
    from: null as null | { p: THREE.Vector3; tw: number; pole: THREE.Vector3; flex: number; tilt: number },
    last: { p: new THREE.Vector3(), tw: 0, pole: new THREE.Vector3(), flex: 0, tilt: 0 },
  };
  const _cp = new THREE.Vector3();
  const _cq = new THREE.Vector3();
  /** Moves the arm at `p` (and `swordPole`, `swordBend`, the returned turn) by `k` of (`to` - rest). */
  const shiftArm = (p: THREE.Vector3, tw: number, to: { p: THREE.Vector3; tw: number; pole: THREE.Vector3; flex: number; tilt: number }, k: number): number => {
    p.addScaledVector(_cp.set(...SWORD_REST.p).negate().add(to.p), k);
    _cq.copy(swordPole).addScaledVector(to.pole, k).addScaledVector(_cp.set(...SWORD_POLE.rest).normalize(), -k);
    if (_cq.lengthSq() > 1e-6) swordPole.copy(_cq).normalize();
    swordBend.flex += (to.flex - SWORD_BEND.rest[0]) * k;
    swordBend.tilt += (to.tilt - SWORD_BEND.rest[1]) * k;
    return tw + (to.tw - SWORD_TWIST.rest) * k;
  };
  const bobAt = new THREE.Vector3();
  const nextLoad = { p: new THREE.Vector3(), tw: 0, pole: new THREE.Vector3(), flex: 0, tilt: 0 };
  const chainSword = (combo: number, t: number, queued: boolean, p: THREE.Vector3, tw: number): number => {
    if (combo !== chain.combo || t < chain.t) {
      // A new stroke: chained on from the last one's recovery, or from rest.
      chain.from = chain.going ? { p: chain.last.p.clone(), tw: chain.last.tw, pole: chain.last.pole.clone(), flex: chain.last.flex, tilt: chain.last.tilt } : null;
      chain.going = false;
    }
    const [i0, , u] = swordPhase(combo, t);
    if (i0 < 0 && chain.from) tw = shiftArm(p, tw, chain.from, 1 - u);
    chain.going = i0 === 2 && queued;
    if (chain.going) {
      const n = 1 - combo;
      nextLoad.p.set(...SWINGS.sword[n]![0]!.p);
      nextLoad.tw = SWORD_TWIST.strokes[n]![0]!;
      nextLoad.pole.set(...SWORD_POLE.strokes[n]![0]!).normalize();
      [nextLoad.flex, nextLoad.tilt] = SWORD_BEND.strokes[n]![0]!;
      tw = shiftArm(p, tw, nextLoad, u);
    }
    // Kept without the walk's bob, which the next frame adds again.
    chain.last.p.copy(p).sub(bobAt);
    chain.last.tw = tw;
    chain.last.pole.copy(swordPole);
    chain.last.flex = swordBend.flex;
    chain.last.tilt = swordBend.tilt;
    return tw;
  };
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
    shield: solve,
    update(g, swingT, dt, move, freeze) {
      if (!freeze) bob += move * 2.4;
      const by = Math.sin(bob * 2) * 0.012;
      const bx = Math.sin(bob) * 0.01;
      // A quick dip when the weapon changes.
      if (g.weapon !== lastWeapon) {
        lastWeapon = g.weapon;
        swap = 0;
      }
      swap = Math.min(1, swap + dt * 4);
      const dip = (1 - ease(swap)) * 0.3;
      const w = g.weapon;
      shoulderAt.r.copy(SHOULDER.r).setY(SHOULDER.r.y - dip + by * 0.5);
      shoulderAt.l.copy(SHOULDER.l).setY(SHOULDER.l.y - dip + by * 0.5);
      sword.visible = w === 'sword';
      axe.visible = w === 'axe';
      shield.visible = w === 'sword';
      bow.visible = w === 'bow';
      rFist.sword.visible = w === 'sword';
      rFist.axe.visible = w === 'axe';
      rFist.draw.visible = w === 'bow';
      lFist.shut.visible = w === 'sword';
      lFist.axe.visible = w === 'axe';
      lFist.bow.visible = w === 'bow';
      arrow.visible = false;
      // Guard: the shield (or the haft) comes up in about 0.12 s.
      guard += ((g.blocking ? 1 : 0) - guard) * Math.min(1, dt * 16);

      if (w !== 'bow') {
        const rest = w === 'sword' ? SWORD_REST : AXE_REST;
        let tuck = 0;
        let cut = 0;
        if (g.swing >= 0) {
          const def = MELEE[w];
          const wu = def.windup[g.combo]!;
          const tot = def.total[g.combo]!;
          const t = swingT;
          swingPose(w, g.combo, t, p, b);
          // Through the stroke the edge turns into the cut: the way the blade is sweeping.
          if (t > wu - 1 && t < wu + 3) {
            swingPose(w, g.combo, t + 0.05, pNext, bNext);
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
        if (w === 'sword') {
          // The sword arm is posed from the shoulder out: elbow, then the forearm's turn, then the
          // wrist's bend (7b sword pass: all blended between keys; the blade follows the fist).
          const combo = g.swing >= 0 ? g.combo : -1;
          bobAt.set(bx, by - dip, 0);
          let tw = swordArm(combo, swingT, swordPole, swordBend);
          if (combo >= 0) tw = chainSword(combo, swingT, g.queued, p, tw);
          else chain.going = false;
          chain.combo = combo;
          chain.t = swingT;
          rHand.position.copy(p);
          elbowFor(shoulderAt.r, p, swordPole, elbowAt.r);
          swordFistBent(p, elbowAt.r, shoulderAt.r, tw, swordBend.flex, swordBend.tilt, rHand.quaternion);
        } else holdAt('r', rHand, p, b, POLE.r, cut);
        if (w === 'sword') {
          // 7b C: the shield's place is blended (quaternions turn the short way), then the arm is
          // solved from it.
          const kr = shieldKey('rest');
          const kt = shieldKey('tuck');
          const kb = shieldKey('block');
          shP.set(...kr.p).lerp(_kp.set(...kt.p), tuck);
          shQ.set(...kr.q).normalize().slerp(_kq.set(...kt.q).normalize(), tuck);
          shP.lerp(_kp.set(...kb.p), ease(guard));
          shQ.slerp(_kq.set(...kb.q).normalize(), ease(guard)).normalize();
          shP.y += by * 0.6 - dip;
          strapArm();
        } else {
          // The left hand lower on the haft, its back toward its own elbow.
          holdAt('l', lHand, tmp.copy(p).addScaledVector(b, -AXE_SPLIT), b, POLE.l);
          elbowBehind('l', lHand, POLE.l);
        }
        placeArm('r', rHand, w === 'sword' ? GRIP.sword : GRIP.axe, elbowAt.r);
        if (w !== 'sword') placeArm('l', lHand, GRIP.axe, elbowAt.l);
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
        placeArm('l', lHand, GRIP.bow, elbowAt.l, BOW_WRIST_OUT);
        placeArm('r', rHand, GRIP.string, elbowAt.r);
      }
    },
  };
}
