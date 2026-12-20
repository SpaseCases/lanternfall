// Code-built gear for the crowd characters: axes, a sword, a heater shield and a great helm.
// Each piece is built from three.js primitives in bind space, placed from the skeleton's own
// joints (grip from the hand and thumb, shield on the outer forearm, helm fitted to the head's
// vertices), and rides one bone rigidly.

import * as THREE from 'three';

/** Every kind of gear buildGear makes (7b: a list, so the asset viewer's test can check it has them all). */
export const GEAR_KINDS = ['axe', 'hatchet', 'sword', 'shield', 'helm', 'torch', 'bow', 'seax', 'greataxe', 'roundshield', 'spear', 'quiver'] as const;
export type GearKind = (typeof GEAR_KINDS)[number];

export interface GearSpec {
  kind: GearKind;
  /** Joint the piece rides (collapsed name). M7: the quiver rides spine_03. */
  joint: 'hand_r' | 'hand_l' | 'lowerarm_l' | 'Head' | 'spine_03';
  /** Shield face and its cross, when not the knight's blue and gold (M4: the general's crimson; part 2: crest tints). */
  colours?: { field: Col; cross: Col };
}

export interface BodyFrame {
  up: THREE.Vector3;
  fwd: THREE.Vector3;
  right: THREE.Vector3;
  /** Bind-space position of a skeleton joint by name. */
  joint: (name: string) => THREE.Vector3;
  /** Bind-space vertices riding the Head bone. */
  headPts: THREE.Vector3[];
  /** Body height in file units. */
  height: number;
  /** pinArm 'torch': the bind-space direction that stands upright once the arm is pinned. */
  torchDir?: THREE.Vector3;
  /** 4b: each hand's closed fist (bind space, fingers curled into the hand bone's pose). */
  fist?: { l?: Fist; r?: Fist };
  /** 4b part 2: a finger joint's bind-space position in the hand's kept finger pose (curled). */
  curled?: (name: string) => THREE.Vector3;
  /** 4b part 2: the radius (metres) of the handle each hand holds, so code-built fingers close round it. */
  grip?: { l?: number; r?: number };
}

/** Handle radius per held gear kind, metres of a 1.8 m figure (the sizes built below). */
export const HANDLE_R: Record<string, number> = { sword: 0.016, seax: 0.016, axe: 0.018, greataxe: 0.02, hatchet: 0.018, torch: 0.016, bow: 0.022, spear: 0.017 };

/** The hole a closed fist makes: a held handle runs through `centre` along `axis` (little finger → index). */
export interface Fist {
  centre: THREE.Vector3;
  axis: THREE.Vector3;
  /** Wrist joint → middle knuckle. */
  knuckles: THREE.Vector3;
  /** Middle knuckle's distance from the centre (the ring the finger makes). */
  ringRadius: number;
  /** The UAL clip the finger pose came from. */
  clip: string;
}

export interface GearPart {
  pos: number[];
  nor: number[];
  col: number[];
  idx: number[];
  /** 4b part 2: tint slot per vertex (0 = the vertex colour as is; see Tint). */
  slot: number[];
}

export type RGB = [number, number, number];
/**
 * 4b part 2: a colour picked at draw time. The vertex keeps a grey `shade` (sRGB, 0–1) and the
 * shader multiplies it by the slot's colour: 1 cloth A, 2 cloth B, 3 hair, 4 skin (per person),
 * 5 crest field, 6 crest charge (the player's crest, src/render/crest.ts).
 */
export interface Tint {
  slot: number;
  shade: number;
}
export type Col = RGB | Tint;
export const SLOT = { clothA: 1, clothB: 2, hair: 3, skin: 4, field: 5, charge: 6 } as const;
/** A tint slot at a shade (1 = the slot's colour itself). */
export const T = (slot: number, shade = 1): Tint => ({ slot, shade });
const STEEL: RGB = [196, 202, 212];
const STEEL_D: RGB = [120, 126, 136];
const IRON: RGB = [92, 92, 98];
const WOOD: RGB = [96, 64, 38];
const WOOD_D: RGB = [58, 40, 26];
const LEATHER: RGB = [70, 44, 28];
const BLUE: RGB = [34, 60, 140];
const CROSS: RGB = [222, 196, 96];
const PLUME: RGB = [168, 28, 30];
const SLIT: RGB = [18, 18, 22];
const CLOTH: RGB = [44, 34, 26];
const FLAME: RGB = [255, 176, 64];
const FLAME_HOT: RGB = [255, 232, 150];

/** Orthonormal axes: `a` kept, `b` made perpendicular to it, third = a × b. */
export function axes(a: THREE.Vector3, b: THREE.Vector3): [THREE.Vector3, THREE.Vector3, THREE.Vector3] {
  const x = a.clone().normalize();
  const y = b.clone().addScaledVector(x, -b.dot(x)).normalize();
  return [x, y, new THREE.Vector3().crossVectors(x, y)];
}

export class Builder {
  out: GearPart = { pos: [], nor: [], col: [], idx: [], slot: [] };
  /** Local frame: X, Y, Z axes and origin in bind space. */
  private m: THREE.Matrix4;
  constructor(m: THREE.Matrix4) {
    this.m = m;
  }
  add(geo: THREE.BufferGeometry, c: Col, local = new THREE.Matrix4()): void {
    const rgb: RGB = Array.isArray(c) ? c : [Math.round(c.shade * 255), Math.round(c.shade * 255), Math.round(c.shade * 255)];
    const slot = Array.isArray(c) ? 0 : c.slot;
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(local).applyMatrix4(this.m);
    g.computeVertexNormals();
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const base = this.out.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      this.out.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.out.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.out.col.push(...rgb);
      this.out.slot.push(slot);
      this.out.idx.push(base + i);
    }
  }
  /** Box centred at (x, y, z) in the local frame. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: Col): void {
    this.add(new THREE.BoxGeometry(w, h, d), c, new THREE.Matrix4().makeTranslation(x, y, z));
  }
  /** Cylinder along local Y from y0 to y1. */
  cyl(y0: number, y1: number, r: number, c: Col, sides = 6, x = 0, z = 0): void {
    this.add(new THREE.CylinderGeometry(r, r, y1 - y0, sides, 1), c, new THREE.Matrix4().makeTranslation(x, (y0 + y1) / 2, z));
  }
}

export function frameMatrix(x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, o: THREE.Vector3): THREE.Matrix4 {
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(o);
}

/** Grip frame for a hand: Y along the held handle (thumb side), X toward the knuckles, Z palm-out. */
export function grip(f: BodyFrame, side: 'l' | 'r'): THREE.Matrix4 {
  const fist = f.fist?.[side];
  if (fist) {
    // 4b: the handle through the closed fist; X toward the knuckles (an axe's edge, a bow's back).
    const [y, x] = axes(fist.axis, fist.knuckles);
    return frameMatrix(x, y, new THREE.Vector3().crossVectors(x, y), fist.centre);
  }
  const h = f.joint(`hand_${side}`);
  const knuckles = f.joint(`middle_01_${side}`).sub(h);
  const thumb = f.joint(`thumb_01_${side}`).sub(h);
  const [x, y] = axes(knuckles, thumb);
  // Palm side: away from the back of the hand (bind pose has palms down).
  let z = new THREE.Vector3().crossVectors(x, y);
  const palm = f.up.clone().negate();
  if (z.dot(palm) < 0) z = z.negate();
  const o = h.clone().addScaledVector(x, knuckles.length() * 0.95).addScaledVector(z, knuckles.length() * 0.35);
  return frameMatrix(x, y, z, o);
}

/** The torch's frame: Y up the shaft (f.torchDir), origin at the left grip. */
function torchFrame(f: BodyFrame): THREE.Matrix4 {
  const y = (f.torchDir ?? f.up).clone().normalize();
  const g = grip(f, 'l');
  const o = new THREE.Vector3().setFromMatrixPosition(g);
  const ref = Math.abs(f.fwd.dot(y)) < 0.99 ? f.fwd : f.right;
  const [shaft, across, c] = axes(y, ref); // c = shaft × across, so X × Y = -c
  return frameMatrix(across, shaft, c.negate(), o);
}

/** Torch dimensions (metres of a 1.8 m figure, along the shaft from the grip). */
const TORCH = { foot: -0.15, head0: 0.32, head1: 0.42, tip: 0.62 };

/** Bind-space position of the torch's flame tip (for the night glow, printed by the bake). */
export function torchTip(f: BodyFrame): THREE.Vector3 {
  const s = f.height / 1.8;
  return new THREE.Vector3(0, (TORCH.head1 + 0.1) * s, 0).applyMatrix4(torchFrame(f));
}

/** Bind-space position of the torch's grip (the frame origin). */
export function torchGrip(f: BodyFrame): THREE.Vector3 {
  return new THREE.Vector3().setFromMatrixPosition(torchFrame(f));
}

/**
 * 7b: moves a built piece by a socket entry: `place` is a turn and an offset (metres) in the
 * frame of the bone with bind matrix `bind` (the joint's position and turn, its scale dropped),
 * `s` file units per metre. Normals turn by the turn alone.
 */
export function moveGear(gp: GearPart, bind: THREE.Matrix4, s: number, place: { p: number[]; q: number[] }): GearPart {
  const at = new THREE.Vector3().setFromMatrixPosition(bind);
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(bind));
  const frame = new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1));
  const q = new THREE.Quaternion(place.q[0], place.q[1], place.q[2], place.q[3]);
  const m = frame.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(place.p[0]! * s, place.p[1]! * s, place.p[2]! * s), q, new THREE.Vector3(1, 1, 1))).multiply(frame.clone().invert());
  const nq = turn.clone().multiply(q).multiply(turn.clone().invert());
  const pos = gp.pos.slice();
  const nor = gp.nor.slice();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) {
    v.set(pos[i]!, pos[i + 1]!, pos[i + 2]!).applyMatrix4(m);
    pos[i] = v.x;
    pos[i + 1] = v.y;
    pos[i + 2] = v.z;
    v.set(nor[i]!, nor[i + 1]!, nor[i + 2]!).applyQuaternion(nq);
    nor[i] = v.x;
    nor[i + 1] = v.y;
    nor[i + 2] = v.z;
  }
  return { ...gp, pos, nor };
}

export function buildGear(spec: GearSpec, f: BodyFrame): GearPart {
  const s = f.height / 1.8; // file units per metre of a 1.8 m figure
  if (spec.kind === 'torch') {
    // A ~0.55 m handle from 0.15 m below the grip, a cloth-wrapped head and a small flame.
    const b = new Builder(torchFrame(f));
    b.cyl(TORCH.foot * s, TORCH.head0 * s, 0.016 * s, WOOD);
    b.cyl(TORCH.head0 * s, TORCH.head1 * s, 0.03 * s, CLOTH, 6);
    b.add(new THREE.ConeGeometry(0.032 * s, 0.14 * s, 5), FLAME, new THREE.Matrix4().makeTranslation(0, (TORCH.head1 + 0.07) * s, 0));
    b.add(new THREE.ConeGeometry(0.016 * s, 0.1 * s, 4), FLAME_HOT, new THREE.Matrix4().makeTranslation(0, (TORCH.head1 + 0.05) * s, 0));
    return b.out;
  }
  if (spec.kind === 'seax') {
    // 4b part 2: the scout's long knife: a single-edged blade with a clipped point.
    const b = new Builder(grip(f, spec.joint === 'hand_l' ? 'l' : 'r'));
    b.cyl(-0.065 * s, 0.055 * s, 0.016 * s, LEATHER);
    b.box(0, -0.075 * s, 0, 0.035 * s, 0.025 * s, 0.035 * s, IRON);
    b.box(0, 0.065 * s, 0, 0.08 * s, 0.02 * s, 0.03 * s, IRON);
    b.box(0.006 * s, 0.25 * s, 0, 0.046 * s, 0.36 * s, 0.01 * s, STEEL);
    b.add(new THREE.BoxGeometry(0.03 * s, 0.07 * s, 0.009 * s), STEEL, new THREE.Matrix4().makeTranslation(0.014 * s, 0.45 * s, 0).multiply(new THREE.Matrix4().makeRotationZ(0.45)));
    return b.out;
  }
  if (spec.kind === 'greataxe') {
    // 4b part 2: the brute's long-hafted axe, a broad bearded head.
    const b = new Builder(grip(f, spec.joint === 'hand_l' ? 'l' : 'r'));
    const top = 0.62 * s;
    b.cyl(-0.2 * s, top + 0.04 * s, 0.02 * s, WOOD_D, 6);
    for (const y of [-0.04, 0.04]) b.cyl(y * s, (y + 0.02) * s, 0.023 * s, LEATHER, 6); // grip wraps
    b.box(0.06 * s, top - 0.02 * s, 0, 0.12 * s, 0.1 * s, 0.026 * s, IRON);
    b.box(0.15 * s, top - 0.05 * s, 0, 0.07 * s, 0.24 * s, 0.016 * s, IRON); // bearded edge
    b.box(0.19 * s, top - 0.05 * s, 0, 0.012 * s, 0.25 * s, 0.012 * s, STEEL); // bright edge
    b.box(-0.05 * s, top, 0, 0.07 * s, 0.04 * s, 0.032 * s, IRON);
    return b.out;
  }
  if (spec.kind === 'axe' || spec.kind === 'hatchet' || spec.kind === 'sword') {
    const b = new Builder(grip(f, spec.joint === 'hand_l' ? 'l' : 'r'));
    if (spec.kind === 'sword') {
      b.cyl(-0.07 * s, 0.06 * s, 0.016 * s, LEATHER);
      b.box(0, -0.085 * s, 0, 0.04 * s, 0.03 * s, 0.04 * s, STEEL_D); // pommel
      b.box(0, 0.075 * s, 0, 0.2 * s, 0.025 * s, 0.035 * s, STEEL_D); // crossguard, along the knuckles
      b.box(0, 0.47 * s, 0, 0.052 * s, 0.76 * s, 0.012 * s, STEEL); // blade
      b.box(0, 0.87 * s, 0, 0.03 * s, 0.05 * s, 0.01 * s, STEEL); // tip
    } else {
      const k = spec.kind === 'axe' ? 1 : 0.7;
      const top = 0.48 * s * k;
      b.cyl(-0.13 * s * k, top + 0.03 * s, 0.018 * s, spec.kind === 'axe' ? WOOD_D : WOOD);
      // Head: a wedge-ish blade toward the knuckles, a short spike behind.
      const iron = spec.kind === 'axe' ? IRON : STEEL_D;
      b.box(0.05 * s * k, top - 0.02 * s, 0, 0.1 * s * k, 0.08 * s * k, 0.022 * s, iron);
      b.box(0.11 * s * k, top - 0.03 * s * k, 0, 0.05 * s * k, 0.17 * s * k, 0.014 * s, iron); // bearded edge
      b.box(-0.04 * s * k, top - 0.01 * s, 0, 0.06 * s * k, 0.035 * s, 0.03 * s, iron);
    }
    return b.out;
  }
  if (spec.kind === 'spear') {
    // M7: a spearman's spear (~2.2 m): an ash shaft held a third of the way up, a socketed leaf
    // blade, an iron butt cap. Grip frame: Y up the shaft toward the point.
    const b = new Builder(grip(f, spec.joint === 'hand_l' ? 'l' : 'r'));
    b.cyl(-0.78 * s, 1.18 * s, 0.017 * s, WOOD, 6);
    for (const y of [-0.05, 0.05]) b.cyl(y * s, (y + 0.025) * s, 0.02 * s, LEATHER, 6); // grip wraps
    b.cyl(-0.84 * s, -0.78 * s, 0.02 * s, IRON, 6); // butt cap
    b.cyl(1.16 * s, 1.24 * s, 0.022 * s, IRON, 6); // socket
    b.add(new THREE.OctahedronGeometry(1, 0), STEEL, new THREE.Matrix4().makeTranslation(0, 1.37 * s, 0).multiply(new THREE.Matrix4().makeScale(0.045 * s, 0.15 * s, 0.012 * s))); // leaf blade
    return b.out;
  }
  if (spec.kind === 'quiver') {
    // M7: an archer's quiver across the upper back, fletchings over the right shoulder (he holds
    // the bow in his left fist and draws with the right).
    const c = f.joint('spine_03').addScaledVector(f.fwd, -0.15 * s).addScaledVector(f.up, 0.02 * s);
    const b = new Builder(frameMatrix(f.right, f.up, f.fwd, c));
    const q = new THREE.Matrix4().makeRotationZ(0.45);
    b.add(new THREE.CylinderGeometry(0.05 * s, 0.045 * s, 0.52 * s, 6, 1), LEATHER, q);
    b.add(new THREE.CylinderGeometry(0.053 * s, 0.053 * s, 0.04 * s, 6, 1), WOOD_D, q.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.24 * s, 0)));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.add(new THREE.BoxGeometry(0.012 * s, 0.08 * s, 0.03 * s), [214, 206, 190], q.clone().multiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.025 * s, 0.3 * s, Math.sin(a) * 0.025 * s)));
    }
    return b.out;
  }
  if (spec.kind === 'bow') {
    // A longbow (~1.35 m) held upright in the fist. Grip frame: X toward the knuckles (the
    // target), Y up the handle. The limb tips sit back toward the archer, the string between them.
    const b = new Builder(grip(f, spec.joint === 'hand_l' ? 'l' : 'r'));
    b.cyl(-0.06 * s, 0.06 * s, 0.022 * s, LEATHER);
    const limb = [0.06, 0.24, 0.42, 0.58, 0.68];
    const back = [0, 0.02, 0.05, 0.09, 0.13];
    for (const sign of [1, -1]) {
      for (let i = 0; i < limb.length - 1; i++) {
        const y0 = limb[i]! * s * sign;
        const y1 = limb[i + 1]! * s * sign;
        const x0 = -back[i]! * s;
        const x1 = -back[i + 1]! * s;
        const len = Math.hypot(y1 - y0, x1 - x0);
        const geo = new THREE.BoxGeometry(0.024 * s * (1 - i * 0.12), len * 1.08, 0.03 * s * (1 - i * 0.15));
        const m = new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(-(x1 - x0), y1 - y0)));
        b.add(geo, i === limb.length - 2 ? WOOD_D : WOOD, m);
      }
    }
    const tip = limb[limb.length - 1]! * s;
    b.box(-back[back.length - 1]! * s, 0, 0, 0.005 * s, tip * 2, 0.005 * s, [216, 206, 180]); // string
    return b.out;
  }
  if (spec.kind === 'shield' || spec.kind === 'roundshield') {
    const elbow = f.joint('lowerarm_l');
    const wrist = f.joint('hand_l');
    const along = wrist.clone().sub(elbow);
    const thumb = f.joint('thumb_01_l').sub(wrist);
    // X along the forearm, Z out of the back of the forearm (palms down: up), Y toward the thumb.
    const x = along.clone().normalize();
    const zUp = f.up.clone().addScaledVector(x, -f.up.dot(x)).normalize();
    const y0 = new THREE.Vector3().crossVectors(zUp, x);
    const y = y0.dot(thumb) < 0 ? y0.negate() : y0;
    const z = new THREE.Vector3().crossVectors(x, y);
    const o = elbow.clone().addScaledVector(x, along.length() * 0.55).addScaledVector(z.dot(zUp) > 0 ? z : z.clone().negate(), 0.07 * s);
    const zOut = z.dot(zUp) > 0 ? z : z.clone().negate();
    const b = new Builder(frameMatrix(x, y, zOut, o));
    if (spec.kind === 'roundshield') {
      // 4b part 2: a raider's round board shield: painted face, iron rim and boss.
      const R = 0.3 * s;
      const face = new THREE.Matrix4().makeRotationX(Math.PI / 2);
      b.add(new THREE.CylinderGeometry(R, R, 0.024 * s, 12, 1), WOOD, face);
      b.add(new THREE.CylinderGeometry(R * 0.96, R * 0.96, 0.004 * s, 12, 1), spec.colours?.field ?? WOOD_D, new THREE.Matrix4().makeTranslation(0, 0, 0.013 * s).multiply(face));
      b.add(new THREE.TorusGeometry(R, 0.012 * s, 4, 12), spec.colours?.cross ?? IRON, new THREE.Matrix4().makeTranslation(0, 0, 0.004 * s));
      b.add(new THREE.SphereGeometry(0.07 * s, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), spec.colours?.cross ?? IRON, new THREE.Matrix4().makeTranslation(0, 0, 0.012 * s).multiply(face));
      return b.out;
    }
    // Heater outline in (width along the forearm, height toward the thumb).
    const heater = (w: number, h: number): THREE.Shape => {
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, h * 0.42);
      sh.lineTo(w / 2, h * 0.42);
      sh.lineTo(w / 2, -h * 0.02);
      sh.quadraticCurveTo(w * 0.45, -h * 0.38, 0, -h * 0.58);
      sh.quadraticCurveTo(-w * 0.45, -h * 0.38, -w / 2, -h * 0.02);
      sh.closePath();
      return sh;
    };
    const ext = (sh: THREE.Shape, depth: number): THREE.BufferGeometry => new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 3 });
    // Shape X runs along the forearm, shape Y toward the thumb (the shield's top in guard).
    const turn = new THREE.Matrix4();
    // 7b (owner: "paper thin"): the board is 5.5 cm (was 3), thickened outward, off the forearm.
    const T = 0.025 * s;
    b.add(ext(heater(0.5 * s, 0.64 * s), 0.03 * s + T), STEEL_D, turn.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.015 * s)));
    const field = spec.colours?.field ?? BLUE;
    const cross = spec.colours?.cross ?? CROSS;
    b.add(ext(heater(0.44 * s, 0.57 * s), 0.006 * s), field, turn.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.01 * s, 0.015 * s + T)));
    b.add(new THREE.BoxGeometry(0.06 * s, 0.4 * s, 0.004 * s), cross, turn.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.01 * s, 0.023 * s + T)));
    b.add(new THREE.BoxGeometry(0.34 * s, 0.06 * s, 0.004 * s), cross, turn.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.08 * s, 0.023 * s + T)));
    return b.out;
  }
  // Great helm fitted to the head's vertices.
  const pts = f.headPts;
  const head = f.joint('Head');
  let top = -Infinity;
  for (const p of pts) top = Math.max(top, p.clone().sub(head).dot(f.up));
  const c = new THREE.Vector3();
  let n = 0;
  for (const p of pts) {
    if (p.clone().sub(head).dot(f.up) > 0.02 * s) {
      c.add(p);
      n++;
    }
  }
  c.divideScalar(Math.max(1, n));
  c.addScaledVector(f.up, -c.clone().sub(head).dot(f.up)); // centre axis at the Head joint's height
  let r = 0;
  for (const p of pts) {
    const d = p.clone().sub(c);
    if (d.dot(f.up) < 0.01 * s) continue;
    d.addScaledVector(f.up, -d.dot(f.up));
    r = Math.max(r, d.length());
  }
  r *= 1.1;
  const b = new Builder(frameMatrix(f.right, f.up, f.fwd, c));
  const y0 = -0.035 * s;
  const y1 = top + 0.01 * s - r * 0.35;
  b.cyl(y0, y1, r, STEEL, 10);
  b.add(new THREE.SphereGeometry(r, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2), STEEL, new THREE.Matrix4().makeTranslation(0, y1, 0).multiply(new THREE.Matrix4().makeScale(1, 0.55, 1)));
  const eye = y0 + (y1 - y0) * 0.62;
  b.box(0, eye, r * 0.93, r * 1.3, 0.022 * s, r * 0.2, SLIT); // eye slit
  b.box(0, (y0 + eye) / 2, r * 0.98, 0.016 * s, (eye - y0) * 0.8, 0.012 * s, STEEL_D); // nose ridge
  b.box(0, y1 + r * 0.62, -r * 0.1, 0.03 * s, 0.09 * s, r * 1.5, PLUME); // crest
  return b.out;
}
