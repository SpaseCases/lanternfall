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

/**
 * A plate fist closed round a handle of radius `r` that runs along the hand's Y through its
 * origin (a right hand; the left is its mirror). The wrist is toward +Z, the back of the hand
 * toward +X; the four fingers curl from the knuckles round the front (-Z) to the far side, the
 * thumb lies over the index finger, and thin gaps between the fingers show the grip. Every
 * piece stays outside the handle (test/viewModel.test.ts).
 */
function buildFist(b: Build, r: number): Build {
  const STEP = (55 * Math.PI) / 180;
  const T = 0.019; // finger thickness
  const R = (r + T / 2 + 0.002) / Math.cos(STEP / 2);
  const at = (deg: number, rad: number, y: number): THREE.Vector3 => new THREE.Vector3(rad * Math.cos((deg * Math.PI) / 180), y, rad * Math.sin((deg * Math.PI) / 180));
  // Index (top) to little finger (bottom), each a little shorter round the curl.
  const fingers: [number, number][] = [[0.029, 0], [0.0095, 0], [-0.0095, 10], [-0.029, 25]];
  for (const [y, short] of fingers) {
    const angles = [12, -43, -98, -153, -208 + short];
    for (let i = 0; i < angles.length - 1; i++) b.bar(at(angles[i]!, R, y), at(angles[i + 1]!, R, y), T, i === 0 ? PLATE : PLATE_D, 0.0175);
  }
  // Back of the hand from the wrist to the knuckles, the knuckle plate, and the palm.
  b.box(R + 0.004, 0, 0.032, 0.016, 0.082, 0.078, PLATE_D);
  b.box(R + 0.011, 0, 0.004, 0.006, 0.08, 0.03, GOLD_D);
  b.box(0.004, 0, R + 0.009, 0.06, 0.078, 0.02, LEATHER);
  // Thumb: from the heel of the palm on the far side, over the index finger toward the front.
  const tr = R + 0.006;
  b.bar(new THREE.Vector3(-0.01, 0.012, R + 0.02), at(150, tr, 0.04), 0.02, PLATE_D);
  b.bar(at(150, tr, 0.04), at(-150, tr, 0.046), 0.019, PLATE_D);
  b.bar(at(-150, tr, 0.046), at(-112, tr, 0.046), 0.017, PLATE);
  // Cuff round the wrist, cocked down: the forearm comes in from below and behind the grip.
  const c1 = wristAt(r, 0.04);
  const c2 = wristAt(r, 0.068);
  b.box(c1.x, c1.y, c1.z, 0.088, 0.088, 0.05, PLATE, WRIST_COCK);
  b.box(c2.x, c2.y, c2.z, 0.092, 0.092, 0.012, GOLD_D, WRIST_COCK);
  return b;
}
/** How far the wrist is cocked down from the hand's +Z (radians). */
const WRIST_COCK = 0.7;
/** A point `along` past the palm on the way to the forearm, in the hand's space (right hand). */
function wristAt(r: number, along: number, out = new THREE.Vector3()): THREE.Vector3 {
  const R = (r + 0.019 / 2 + 0.002) / Math.cos((27.5 * Math.PI) / 180);
  const d = R + 0.02 + along;
  return out.set(R * 0.35, -0.004 - Math.sin(WRIST_COCK) * d, Math.cos(WRIST_COCK) * d);
}

/** A pose: hand position in camera space and rotation (XYZ Euler, radians). */
type Pose = [number, number, number, number, number, number];

// Hand rotations: the weapon's handle runs along the hand's +Y; rx < 0 leans the blade ahead,
// rz > 0 leans it left.
const SWORD_REST: Pose = [0.3, -0.31, -0.58, -0.35, 0.0, -0.5];
const AXE_REST: Pose = [0.26, -0.3, -0.58, -0.4, 0.0, -0.4];
/**
 * [wind-up, follow-through] for the forehand (combo 0, right to left) and backhand (combo 1).
 * The forehand finishes low and out in front, past the tucked shield rather than into it.
 */
const SWINGS: Record<'sword' | 'axe', [Pose, Pose][]> = {
  sword: [
    [[0.42, -0.06, -0.58, -0.05, 0.0, -1.25], [-0.22, -0.4, -0.72, -1.45, 0.0, 1.5]],
    [[-0.22, -0.08, -0.6, -0.05, 0.0, 1.2], [0.38, -0.38, -0.6, -1.45, 0.0, -1.5]],
  ],
  axe: [
    [[0.36, 0.02, -0.6, 0.0, 0.0, -0.85], [-0.14, -0.44, -0.66, -1.7, 0.0, 1.1]],
    [[-0.14, 0.0, -0.6, 0.0, 0.0, 0.9], [0.32, -0.44, -0.64, -1.7, 0.0, -1.2]],
  ],
};
const SHIELD_REST: Pose = [-0.4, -0.42, -0.6, 0.1, 0.7, 0.15];
/** While the sword swings the shield draws in to the chest and low, out of the blade's path. */
const SHIELD_TUCK: Pose = [-0.5, -0.56, -0.42, 0.1, 0.9, 0.15];
const SHIELD_BLOCK: Pose = [-0.15, -0.31, -0.58, 0.0, 0.08, 0.0];
/** The axe's guard: the haft across the body, head to the right, both hands on it. */
const AXE_BLOCK: Pose = [0.1, -0.2, -0.52, 0.15, 0.0, -1.42];
/** The bow in the right fist, canted; the left hand draws. */
const BOW_HAND: Pose = [0.15, -0.17, -0.85, 0.0, 0.0, -0.22];
/** The drawing hand between shots, low and left of the bow. */
const DRAW_REST = new THREE.Vector3(-0.08, -0.4, -0.62);
/** How far down the haft the left hand holds the axe, below the right. */
const AXE_SPLIT = 0.17;
/** Handle radii the fists close round. */
const GRIP = { sword: 0.016, axe: 0.018, bow: 0.022, shut: 0.006 } as const;

const ease = (t: number): number => t * t * (3 - 2 * t);
function mix(a: Pose, b: Pose, t: number, out: Pose): Pose {
  for (let i = 0; i < 6; i++) out[i] = a[i]! + (b[i]! - a[i]!) * t;
  return out;
}
function apply(o: THREE.Object3D, p: Pose): void {
  o.position.set(p[0], p[1], p[2]);
  o.rotation.set(p[3], p[4], p[5]);
}

const Z = new THREE.Vector3(0, 0, 1);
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
  const fist = (r: number, left: boolean, name: string): THREE.Mesh => named(buildFist(new Build(), r).mesh(mat, undefined, left), name);
  // Forearm: built standing (y = 0 at the wrist), turned to run along +Z toward the elbow.
  const forearm = (): THREE.Mesh => new Build().cyl(0.0, 0.46, 0.046, 0.058, PLATE, 8).cyl(0.1, 0.135, 0.052, 0.054, GOLD_D, 8).mesh(mat, Y_TO_Z);

  // Right hand: the sword, the axe (its upper hand) or the bow, each in a fist sized to its grip.
  const rHand = new THREE.Group();
  const rFist = { sword: fist(GRIP.sword, false, 'fist-sword'), axe: fist(GRIP.axe, false, 'fist-axe'), bow: fist(GRIP.bow, false, 'fist-bow') };
  const sword = new Build()
    .cyl(-0.12, 0.06, 0.016, 0.016, LEATHER)
    .box(0, -0.14, 0, 0.04, 0.035, 0.04, STEEL_D)
    .box(0, 0.075, 0, 0.2, 0.026, 0.036, GOLD_D)
    .box(0, 0.45, 0, 0.052, 0.72, 0.012, STEEL)
    .box(0, 0.44, 0, 0.012, 0.68, 0.016, STEEL_D)
    .add(new THREE.ConeGeometry(0.026, 0.08, 4), STEEL, new THREE.Matrix4().makeTranslation(0, 0.85, 0))
    .mesh(mat);
  // A longer haft now that both hands hold it.
  const axe = new Build()
    .cyl(-0.34, 0.5, 0.019, 0.017, WOOD_D)
    .cyl(-0.36, -0.33, 0.023, 0.021, IRON)
    .box(0.06, 0.42, 0, 0.12, 0.09, 0.026, IRON)
    .box(0.13, 0.38, 0, 0.06, 0.19, 0.016, STEEL_D)
    .box(-0.05, 0.43, 0, 0.07, 0.04, 0.034, IRON)
    .cyl(0.49, 0.52, 0.024, 0.02, IRON)
    .mesh(mat);
  // Longbow upright in the right fist; the limb tips sit back toward us, the string between them.
  const bow = new THREE.Group();
  const ys = [0.06, 0.22, 0.38, 0.52, 0.62];
  const back = [0, 0.02, 0.05, 0.09, 0.13];
  const limbs = new Build().cyl(-0.07, 0.07, GRIP.bow, GRIP.bow, LEATHER);
  for (const sg of [1, -1]) {
    for (let i = 0; i < ys.length - 1; i++) {
      const y0 = ys[i]! * sg;
      const y1 = ys[i + 1]! * sg;
      const z0 = back[i]!;
      const z1 = back[i + 1]!;
      limbs.box(0, (y0 + y1) / 2, (z0 + z1) / 2, 0.028 * (1 - i * 0.12), Math.hypot(y1 - y0, z1 - z0) * 1.08, 0.022, i === ys.length - 2 ? WOOD_D : WOOD, Math.atan2(z1 - z0, y1 - y0));
    }
  }
  bow.add(named(limbs.mesh(mat), 'bow'));
  const tip = new THREE.Vector3(0, ys[ys.length - 1]!, back[back.length - 1]!);
  // String halves: unit length along +Z from their origin, stretched each frame.
  const half = (): THREE.Mesh => new Build().box(0, 0, 0.5, 0.004, 0.004, 1, STRING).mesh(mat);
  const stringTop = half();
  const stringBot = half();
  bow.add(stringTop, stringBot);
  // Arrow: along -Z from the nock (origin); it rests on top of the bow fist.
  const arrow = named(
    new Build()
      .cyl(0, 0.76, 0.006, 0.006, WOOD, 4)
      .add(new THREE.ConeGeometry(0.014, 0.05, 4), IRON, new THREE.Matrix4().makeTranslation(0, 0.785, 0))
      .box(0, 0.05, 0.012, 0.002, 0.08, 0.024, FLETCH)
      .box(0.011, 0.05, -0.006, 0.002, 0.08, 0.024, FLETCH)
      .box(-0.011, 0.05, -0.006, 0.002, 0.08, 0.024, FLETCH)
      .mesh(mat, new THREE.Matrix4().makeRotationX(-Math.PI / 2)),
    'arrow',
  );
  bow.add(arrow);
  rHand.add(rFist.sword, rFist.axe, rFist.bow, named(sword, 'sword'), named(axe, 'axe'), bow);
  const rArm = named(forearm(), 'arm-r');

  // Left hand: the shield (sword only), the axe's lower hand, or the hand that draws the string.
  const lHand = new THREE.Group();
  const lFist = { shut: fist(GRIP.shut, true, 'fist-left'), axe: fist(GRIP.axe, true, 'fist-axe-left') };
  const sh = new THREE.Shape();
  const W = 0.46;
  const H = 0.6;
  sh.moveTo(-W / 2, H * 0.42);
  sh.lineTo(W / 2, H * 0.42);
  sh.lineTo(W / 2, -H * 0.02);
  sh.quadraticCurveTo(W * 0.45, -H * 0.38, 0, -H * 0.58);
  sh.quadraticCurveTo(-W * 0.45, -H * 0.38, -W / 2, -H * 0.02);
  const ext = (d: number, k: number, z: number): THREE.BufferGeometry => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 4 }).scale(k, k, 1).translate(0, 0, z);
  // Crimson face out (away from us), steel rim, wood inside with leather straps toward us; the
  // fist holds the inner grip bar.
  const shield = new Build()
    .add(ext(0.03, 1, -0.03), STEEL_D)
    .add(ext(0.006, 0.93, -0.038), CRIMSON)
    .box(0, 0.02, -0.04, 0.05, 0.38, 0.004, GOLD)
    .box(0, 0.12, -0.04, 0.3, 0.05, 0.004, GOLD)
    .add(ext(0.006, 0.9, 0.0), WOOD)
    .box(0, -0.02, 0.01, 0.36, 0.035, 0.012, LEATHER)
    .box(0, -0.2, 0.01, 0.36, 0.035, 0.012, LEATHER)
    .mesh(mat);
  shield.position.set(0.02, 0.06, -0.06);
  lHand.add(lFist.shut, lFist.axe, named(shield, 'shield'));
  const lArm = named(forearm(), 'arm-l');
  group.add(rHand, rArm, lHand, lArm);
  group.traverse((o) => o.layers.set(VIEW_LAYER));

  const pose: Pose = [0, 0, 0, 0, 0, 0];
  const shieldPose: Pose = [...SHIELD_REST];
  const elbowR = new THREE.Vector3(0.44, -0.78, -0.16);
  const elbowL = new THREE.Vector3(-0.46, -0.78, -0.16);
  // On the bow the right arm reaches out straight and the left elbow draws back high beside us.
  const bowElbowR = new THREE.Vector3(0.3, -0.42, -0.25);
  const bowElbowL = new THREE.Vector3(-0.55, -0.38, -0.08);
  const nock = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const tipBot = new THREE.Vector3();
  let bob = 0;
  let guard = 0;
  let drawShown = 0;
  let lastLoose = -1;
  let renock = 0;
  let nocked = 0;
  let lastWeapon = '';
  let swap = 1;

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
      sword.visible = w === 'sword';
      axe.visible = w === 'axe';
      shield.visible = w === 'sword';
      bow.visible = w === 'bow';
      rFist.sword.visible = w === 'sword';
      rFist.axe.visible = w === 'axe';
      rFist.bow.visible = w === 'bow';
      lFist.axe.visible = w === 'axe';
      lFist.shut.visible = w !== 'axe';
      arrow.visible = false;
      // Guard: the shield (or the haft) comes up in about 0.12 s.
      guard += ((g.blocking ? 1 : 0) - guard) * Math.min(1, dt * 16);

      if (w !== 'bow') {
        const rest = w === 'sword' ? SWORD_REST : AXE_REST;
        let tuck = 0;
        if (g.swing >= 0) {
          const def = MELEE[w];
          const wu = def.windup[g.combo]!;
          const tot = def.total[g.combo]!;
          const [k1, k2] = SWINGS[w][g.combo]!;
          const t = swingT;
          if (t < wu) mix(rest, k1, ease(t / wu), pose);
          else if (t < wu + 2) mix(k1, k2, ease((t - wu) / 2), pose);
          else mix(k2, rest, ease(Math.min(1, (t - wu - 2) / Math.max(1, tot - wu - 2))), pose);
          // The shield draws in as the wind-up starts and goes back out over the recovery.
          tuck = t < wu + 2 ? ease(Math.min(1, t / 2)) : 1 - ease(Math.min(1, (t - wu - 2) / Math.max(1, tot - wu - 2)));
        } else mix(rest, rest, 0, pose);
        if (w === 'axe') mix(pose, AXE_BLOCK, ease(guard), pose);
        pose[0] += bx;
        pose[1] += by - dip;
        apply(rHand, pose);
        if (w === 'sword') {
          mix(SHIELD_REST, SHIELD_TUCK, tuck, shieldPose);
          mix(shieldPose, SHIELD_BLOCK, ease(guard), shieldPose);
          shieldPose[1] += by * 0.6 - dip;
          apply(lHand, shieldPose);
        } else {
          // The left hand lower on the haft, turned the same way.
          rHand.updateMatrix();
          lHand.position.copy(tmp.set(0, -AXE_SPLIT, 0).applyMatrix4(rHand.matrix));
          lHand.quaternion.copy(rHand.quaternion);
        }
      } else {
        // Bow: right fist out front; the left hand draws the string back toward the eye.
        const target = g.draw > 0 ? Math.min(1, g.draw / BOW.fullDraw) : 0;
        drawShown += (target - drawShown) * Math.min(1, dt * (target > drawShown ? 14 : 30));
        if (g.swingTick !== lastLoose) {
          if (lastLoose >= 0) {
            renock = 0.35;
            drawShown = 0;
          }
          lastLoose = g.swingTick;
        }
        renock = Math.max(0, renock - dt);
        mix(BOW_HAND, BOW_HAND, 0, pose);
        pose[0] += bx;
        pose[1] += by - dip;
        apply(rHand, pose);
        // In the fist's space: the nock between the tips, a little above the grip so the arrow
        // rides over the fist, pulled toward us by the draw.
        nock.set(0, 0.06, tip.z + drawShown * 0.3);
        aim(stringTop, tip, nock, true);
        aim(stringBot, tipBot.set(0, -tip.y, tip.z), nock, true);
        arrow.visible = renock === 0;
        arrow.position.copy(nock).setX(0.012);
        // The left hand pinches the nock while drawing (camera space); between shots it drops
        // low beside the bow so the bow fist shows.
        nocked += ((g.draw > 0 ? 1 : 0) - nocked) * Math.min(1, dt * 14);
        rHand.updateMatrix();
        tmp.copy(nock).applyMatrix4(rHand.matrix);
        tmp.x -= 0.04;
        lHand.position.lerpVectors(DRAW_REST, tmp, ease(nocked));
        lHand.rotation.set(0.3, 0, 1.3);
      }
      // Forearms from each wrist back to its elbow.
      rHand.updateMatrix();
      lHand.updateMatrix();
      const rGrip = w === 'sword' ? GRIP.sword : w === 'axe' ? GRIP.axe : GRIP.bow;
      const lGrip = w === 'axe' ? GRIP.axe : GRIP.shut;
      const eR = w === 'bow' ? bowElbowR : elbowR;
      const eL = w === 'bow' ? bowElbowL : elbowL;
      aim(rArm, wristAt(rGrip, 0.074, tmp).applyMatrix4(rHand.matrix), tmp2.copy(eR).setY(eR.y - dip));
      wristAt(lGrip, 0.074, tmp).x *= -1;
      aim(lArm, tmp.applyMatrix4(lHand.matrix), tmp2.copy(eL).setY(eL.y - dip));
    },
  };
}
