// First-person arms and weapons (M4): the general's plate arms, sword, axe, crimson shield and
// longbow, built from three.js primitives in his palette (the same look as his baked body,
// tools/bake/generalBody.ts). Everything sits in camera space (-Z ahead, +X right, +Y up) on
// layer 1, drawn after the world so a blade never sinks into a wall (src/render/scene.ts draw).
// Poses are keyframes timed from the sim's swing ticks; all of it is render-only.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BOW, MELEE } from '../../sim/config.ts';
import type { General } from '../../sim/types.ts';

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

/** A pose by Euler angles (the shield hand): position in camera space and rotation (XYZ, radians). */
type Pose = [number, number, number, number, number, number];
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
    [{ p: [0.41, -0.08, -0.46], b: [0.57, 0.7, 0.44] }, { p: [0.13, -0.17, -0.56], b: [-0.61, -0.5, -0.61] }, { p: [-0.19, -0.45, -0.69], b: [-0.56, -0.81, -0.17] }],
    [{ p: [-0.19, -0.07, -0.55], b: [-0.81, 0.32, 0.48] }, { p: [0.03, -0.23, -0.5], b: [0.66, 0.03, -0.75] }, { p: [0.4, -0.4, -0.62], b: [0.67, -0.65, -0.35] }],
  ],
  axe: [
    [{ p: [0.3, -0.05, -0.44], b: [0.58, 0.68, 0.45] }, { p: [0.1, -0.25, -0.73], b: [0.14, 0.89, -0.44] }, { p: [-0.03, -0.52, -0.67], b: [0.13, 0.64, -0.76] }],
    [{ p: [0.11, 0.06, -0.47], b: [0.17, 0.86, 0.48] }, { p: [0.12, -0.29, -0.74], b: [0.43, 0.78, -0.46] }, { p: [0.08, -0.53, -0.68], b: [0.22, 0.65, -0.73] }],
  ],
};
/** The axe's guard: the haft across the body, head to the right, both hands on it. */
const AXE_BLOCK: Key = { p: [0.08, -0.22, -0.52], b: [0.8, 0.57, 0.2] };
const SHIELD_REST: Pose = [-0.4, -0.42, -0.6, 0.1, 0.7, 0.15];
/** While the sword swings the shield draws in to the chest and low, out of the blade's path. */
const SHIELD_TUCK: Pose = [-0.5, -0.56, -0.42, 0.1, 0.9, 0.15];
const SHIELD_BLOCK: Pose = [-0.15, -0.31, -0.58, 0.0, 0.08, 0.0];
/** The bow fist out front, the bow canted (top to the right). */
/** How strongly the axe's edge turns to face ahead at rest (0 none, 1 fully). */
const AXE_FORWARD = 1;
const BOW_AT = new THREE.Vector3(0.17, -0.16, -0.78);
/** How far outside the grip the bow arm's wrist sits (the hand's +X). */
const BOW_WRIST_OUT = 0.045;
const BOW_CANT = -0.22;
/** The drawing hand between shots, low and left of the bow. */
const DRAW_REST = new THREE.Vector3(-0.08, -0.4, -0.62);
/** How far the string comes back at full draw (bow space, toward the eye). */
const DRAW_LEN = 0.27;
/** The drawing hand's fingers: index above the arrow, middle and ring below it. */
const DRAW_FINGERS = [0.034, -0.006, -0.0255];
/** The arrow's height in the drawing hand: the middle of the gap under the index finger. */
const DRAW_ARROW_Y = (DRAW_FINGERS[0]! - H_FINGER / 2 + (DRAW_FINGERS[1]! + H_FINGER / 2)) / 2;
/** The nock's height above the bow grip, so the arrow rides over the bow fist. */
const NOCK_Y = 0.085;
/** At full draw the nock comes down toward the chin, so the arrow rises to the bow and shows. */
const DRAW_DROP = 0.07;
/** Where the arrow rests (the bow's space): beside the bow on its outer side, just over the fist. */
const ARROW_REST = new THREE.Vector3(0.026, 0.075, 0);
/** How far down the haft the left hand holds the axe, below the right. */
const AXE_SPLIT = 0.17;
/** Grip radii the fists close round. */
const GRIP = { sword: 0.016, axe: 0.018, bow: 0.022, shut: 0.006, string: 0.008 } as const;
/** Forearm (wrist to elbow) and upper arm lengths, and the shoulders, in camera space. */
export const FOREARM = 0.4;
export const UPPER = 0.44;
export const SHOULDER = { r: new THREE.Vector3(0.22, -0.36, 0.1), l: new THREE.Vector3(-0.22, -0.36, 0.1) };
/** Which way each elbow bends: down and out, a little back. */
const POLE = { r: new THREE.Vector3(0.55, -1, 0.25).normalize(), l: new THREE.Vector3(-0.55, -1, 0.25).normalize() };
/** The bow arm's elbow turns out to the right; the drawing elbow drops low and left. */
const BOW_OUT = new THREE.Vector3(0.45, 0, 0);
/** The drawing forearm leaves the string back and down, a little to the left, below the bow arm. */
const DRAW_SIDE = new THREE.Vector3(-0.6, -0.7, 0);
const BOW_POLE = { r: new THREE.Vector3(1, -0.4, 0).normalize(), l: new THREE.Vector3(-0.8, -0.8, 0.3).normalize() };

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
export function elbowToward(s: THREE.Vector3, hand: THREE.Vector3, pole: THREE.Vector3, along: THREE.Vector3, want: THREE.Vector3, weight: number, out: THREE.Vector3, rise = 0.08): THREE.Vector3 {
  elbowFor(s, hand, pole, out);
  if (weight <= 0) return out;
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
    const score =
      (1 - weight) * Math.cos(phi) + weight * _d.dot(want) - 1.2 * Math.max(0, Math.abs(T) - 0.35) - 4 * Math.max(0, T - WRIST.down + 0.1) - 4 * Math.max(0, -WRIST.up + 0.05 - T) - 3 * Math.max(0, _e.y - s.y - rise) - 0.25 * Math.abs(phi) / Math.PI;
    if (score > best) {
      best = score;
      _pp.copy(_e);
    }
  }
  return out.copy(_pp);
}

const ease = (t: number): number => t * t * (3 - 2 * t);
function mix(a: Pose, b: Pose, t: number, out: Pose): Pose {
  for (let i = 0; i < 6; i++) out[i] = a[i]! + (b[i]! - a[i]!) * t;
  return out;
}
function apply(o: THREE.Object3D, p: Pose): void {
  o.position.set(p[0], p[1], p[2]);
  o.rotation.set(p[3], p[4], p[5]);
}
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

export interface ViewModel {
  group: THREE.Group;
  /**
   * Poses the arms for this frame. `swingT`: ticks into the current swing plus the frame's
   * alpha; `move`: metres walked this frame (the bob); `freeze`: hit-stop holds the pose.
   */
  update(g: General, swingT: number, dt: number, move: number, freeze: boolean): void;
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

  // Right hand: the sword, the axe (its upper hand) or the bow, each in a fist sized to its grip.
  const rHand = new THREE.Group();
  const rFist = { sword: fist(GRIP.sword, false, 'fist-sword'), axe: fist(GRIP.axe, false, 'fist-axe'), bow: fist(GRIP.bow, false, 'fist-bow') };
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
  // child of the right fist, turned each frame so it faces ahead whatever way the fist is turned.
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
  // Arrow: along -Z from the nock (origin); the fletchings start clear of the drawing fingers.
  const arrow = named(
    new Build()
      .cyl(0, 0.76, 0.006, 0.006, WOOD, 4)
      .add(new THREE.ConeGeometry(0.014, 0.05, 4), IRON, new THREE.Matrix4().makeTranslation(0, 0.785, 0))
      .box(0, 0.075, 0.012, 0.002, 0.06, 0.024, FLETCH)
      .box(0.011, 0.075, -0.006, 0.002, 0.06, 0.024, FLETCH)
      .box(-0.011, 0.075, -0.006, 0.002, 0.06, 0.024, FLETCH)
      .mesh(mat, new THREE.Matrix4().makeRotationX(-Math.PI / 2)),
    'arrow',
  );
  bow.add(arrow);
  rHand.add(rFist.sword, rFist.axe, rFist.bow, named(sword, 'sword'), named(axe, 'axe'), bow);

  // Left hand: the shield (sword only), the axe's lower hand, or the hand that draws the string.
  const lHand = new THREE.Group();
  const lFist = { shut: fist(GRIP.shut, true, 'fist-shield'), axe: fist(GRIP.axe, true, 'fist-axe-left'), draw: fist(GRIP.string, true, 'fist-draw', DRAW_FINGERS, false) };
  // The drawing fingers are their own pieces: each hooks the string where it crosses that finger,
  // so the fingers follow the string's bend at full draw instead of the string cutting through.
  const drawFingers = DRAW_FINGERS.map((y, k) => {
    const f = named(buildFinger(new Build(), GRIP.string, 0).mesh(mat, undefined, true), `draw-finger-${k}`);
    f.position.y = y;
    return f;
  });
  lFist.draw.add(...drawFingers);
  const sh = new THREE.Shape();
  const W = 0.46;
  const H = 0.6;
  sh.moveTo(-W / 2, H * 0.42);
  sh.lineTo(W / 2, H * 0.42);
  sh.lineTo(W / 2, -H * 0.02);
  sh.quadraticCurveTo(W * 0.45, -H * 0.38, 0, -H * 0.58);
  sh.quadraticCurveTo(-W * 0.45, -H * 0.38, -W / 2, -H * 0.02);
  const ext = (d: number, k: number, z: number): THREE.BufferGeometry => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 4 }).scale(k, k, 1).translate(0, 0, z);
  // Crimson face out (away from us), steel rim, wood inside with leather straps toward us, and
  // an iron grip bar the fist closes round (at the hand's origin: the shield sits at SHIELD_AT).
  const SHIELD_AT = new THREE.Vector3(0.02, 0.06, -0.07);
  const gx = -SHIELD_AT.x;
  const gy = -SHIELD_AT.y;
  const gz = -SHIELD_AT.z;
  const shield = new Build()
    .add(ext(0.03, 1, -0.03), STEEL_D)
    .add(ext(0.006, 0.93, -0.038), CRIMSON)
    .box(0, 0.02, -0.04, 0.05, 0.38, 0.004, GOLD)
    .box(0, 0.12, -0.04, 0.3, 0.05, 0.004, GOLD)
    .add(ext(0.006, 0.9, 0.0), WOOD)
    .box(0, -0.02, 0.01, 0.36, 0.035, 0.012, LEATHER)
    .box(0, -0.2, 0.01, 0.36, 0.035, 0.012, LEATHER)
    .cyl(gy - 0.075, gy + 0.075, GRIP.shut, GRIP.shut, IRON, 6, gx, gz)
    .box(gx, gy + 0.07, (gz + 0.006) / 2, 0.014, 0.014, gz - 0.006, IRON)
    .box(gx, gy - 0.07, (gz + 0.006) / 2, 0.014, 0.014, gz - 0.006, IRON)
    .mesh(mat);
  shield.position.copy(SHIELD_AT);
  lHand.add(lFist.shut, lFist.axe, lFist.draw, named(shield, 'shield'));
  const arms = { r: forearm('arm-r'), l: forearm('arm-l') };
  const uppers = { r: upperArm('upper-r'), l: upperArm('upper-l') };
  const elbows = { r: elbowCop('elbow-r'), l: elbowCop('elbow-l') };
  group.add(rHand, arms.r, lHand, arms.l, uppers.r, uppers.l, elbows.r, elbows.l);
  group.traverse((o) => o.layers.set(VIEW_LAYER));

  const shieldPose: Pose = [...SHIELD_REST];
  const cantQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, BOW_CANT));
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cantQ);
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
  const elbowBehind = (side: 'r' | 'l', hand: THREE.Object3D, pole: THREE.Vector3, rise?: number): void => {
    _hy.set(0, 1, 0).applyQuaternion(hand.quaternion);
    _hz.set(0, 0, 1).applyQuaternion(hand.quaternion);
    elbowToward(shoulderAt[side], hand.position, pole, _hy, _hz, 0.75, elbowAt[side], rise);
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
  /**
   * Points a weapon hand along `along` at `at`, finds its elbow from its shoulder, and turns the
   * fist so its back faces that elbow.
   */
  const holdAt = (side: 'r' | 'l', hand: THREE.Object3D, at: THREE.Vector3, along: THREE.Vector3, pole: THREE.Vector3, cut = 0, twoEdges = false): void => {
    hand.position.copy(at);
    if (cut > 0) {
      // Mid-stroke the back of the fist turns away from the cut (a sword leads with either
      // edge), and the elbow swings round behind it.
      elbowFor(shoulderAt[side], at, pole, elbowAt[side]);
      bk.copy(elbowAt[side]).sub(at);
      bk.addScaledVector(along, -bk.dot(along)).normalize();
      _cz.copy(cutZ).addScaledVector(along, -cutZ.dot(along)).normalize();
      if (twoEdges && _cz.dot(bk) < 0) _cz.negate();
      elbowToward(shoulderAt[side], at, pole, along, _cz, cut, elbowAt[side]);
    } else elbowFor(shoulderAt[side], at, pole, elbowAt[side]);
    handTurn(along, bk.copy(elbowAt[side]).sub(at).normalize(), hand.quaternion);
  };

  return {
    group,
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
      rFist.bow.visible = w === 'bow';
      lFist.shut.visible = w === 'sword';
      lFist.axe.visible = w === 'axe';
      lFist.draw.visible = w === 'bow';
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
        holdAt('r', rHand, p, b, POLE.r, cut, w === 'sword');
        if (w === 'sword') {
          mix(SHIELD_REST, SHIELD_TUCK, tuck, shieldPose);
          mix(shieldPose, SHIELD_BLOCK, ease(guard), shieldPose);
          shieldPose[1] += by * 0.6 - dip;
          apply(lHand, shieldPose);
          elbowBehind('l', lHand, POLE.l);
        } else {
          // The left hand lower on the haft, its back toward its own elbow.
          holdAt('l', lHand, tmp.copy(p).addScaledVector(b, -AXE_SPLIT), b, POLE.l);
          elbowBehind('l', lHand, POLE.l);
        }
        placeArm('r', rHand, w === 'sword' ? GRIP.sword : GRIP.axe, elbowAt.r);
        placeArm('l', lHand, w === 'sword' ? GRIP.shut : GRIP.axe, elbowAt.l);
      } else {
        // Bow: right fist out front; the left hand draws the string back toward the eye.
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
        // The fist's back faces the bow arm's elbow, out to the right, so the string and the
        // arrow pass inside the forearm; the bow is turned back to face ahead, canted.
        p.set(BOW_AT.x + bx, BOW_AT.y + by - dip, BOW_AT.z);
        holdAt('r', rHand, p, up, BOW_POLE.r);
        // The back of the bow fist turns out a little (knuckles at an angle, as archers hold it).
        handTurn(up, bk.copy(elbowAt.r).sub(p).normalize().add(BOW_OUT), rHand.quaternion);
        elbowBehind('r', rHand, BOW_POLE.r);
        bow.quaternion.copy(rHand.quaternion).invert().multiply(cantQ);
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
        // The left hand holds the string at the nock, the arrow between its index and middle
        // fingers; after each shot it drops for a new arrow and comes back.
        nocked += ((renock > 0 ? 0 : 1) - nocked) * Math.min(1, dt * 14);
        rHand.updateMatrix();
        bow.updateMatrix();
        // The drawing hand stands square to the arrow, so the arrow lies in its finger gap.
        arrowDir.copy(NEG_Z).applyQuaternion(arrow.quaternion).applyQuaternion(bow.quaternion).applyQuaternion(rHand.quaternion);
        drawUp.copy(up).addScaledVector(arrowDir, -up.dot(arrowDir)).normalize();
        tmp.copy(nock).applyMatrix4(bow.matrix).applyMatrix4(rHand.matrix).addScaledVector(drawUp, -DRAW_ARROW_Y);
        // On the loose the string leaves the fingers: the hand stays back, then drops for a new
        // arrow, and comes back onto the string from behind it.
        if (renock > 0 && !loosed) {
          loosed = true;
          held.copy(lHand.position);
        }
        if (renock === 0 && loosed && nocked > 0.97) loosed = false;
        if (!loosed) held.copy(tmp);
        else if (renock === 0) held.copy(tmp).addScaledVector(Z, Math.min(0.07, (0.07 * (1 - nocked)) / 0.03));
        lHand.position.lerpVectors(DRAW_REST, held, ease(nocked));
        // Its back toward the drawing elbow and toward us.
        elbowFor(shoulderAt.l, lHand.position, BOW_POLE.l, elbowAt.l);
        // Its back straight behind the arrow, so the arrow runs out through the finger gap,
        // turned a little toward its elbow.
        bk.copy(DRAW_SIDE).sub(arrowDir);
        handTurn(drawUp, bk.normalize(), lHand.quaternion);
        elbowBehind('l', lHand, BOW_POLE.l);
        // Each drawing finger sits on the string at its own height (the hand's space).
        lHand.updateMatrix();
        bow.updateMatrixWorld(true);
        qInv.copy(lHand.quaternion).invert();
        const toHand = (v: THREE.Vector3): THREE.Vector3 => v.applyMatrix4(bow.matrix).applyMatrix4(rHand.matrix).sub(lHand.position).applyQuaternion(qInv);
        const nl = toHand(_n.copy(nock));
        const tl = toHand(_t.copy(tip));
        const bl = toHand(_t2.copy(tipBot));
        for (const f of drawFingers) {
          const end = f.position.y >= nl.y ? tl : bl;
          const k = (f.position.y - nl.y) / (end.y - nl.y);
          f.position.x = nl.x + (end.x - nl.x) * k;
          f.position.z = nl.z + (end.z - nl.z) * k;
        }
        placeArm('r', rHand, GRIP.bow, elbowAt.r, BOW_WRIST_OUT);
        placeArm('l', lHand, GRIP.string, elbowAt.l);
      }
    },
  };
}
