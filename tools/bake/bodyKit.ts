// The shared body kit (4b part 2): the parts every code-built character is made of, grown out of
// M4's generalBody.ts. Each piece is built from three.js primitives in bind space between the
// skeleton's own joints and rides one bone rigidly (or, for skirts and long coats, blends from
// the pelvis to a thigh), so the UAL clips move every body the same way.
//
// Sizes are metres of a 1.8 m figure (`s` converts to bind units). CORE is the body inside the
// clothes, as capsules per bone: the limbs are built round it and tools/cast-check.ts tests
// clearance against it.

import * as THREE from 'three';
import { Builder, frameMatrix, type BodyFrame, type Col, type GearPart, type RGB } from './gear.ts';

/** Core body capsule per bone: from joint `a` to joint `b` (extended by `ext` past each end), half-widths across (rx) and front-back (rz). */
export interface CoreSpec {
  bone: string;
  a: string;
  b: string;
  rx: number;
  rz: number;
  /** Extend past a (negative) and b (positive), metres. */
  ext?: [number, number];
  /** Offset along the body's forward direction, metres. */
  fwd?: number;
}

const sides = (f: (s: 'l' | 'r') => CoreSpec[]): CoreSpec[] => [...f('l'), ...f('r')];

export const CORE: CoreSpec[] = [
  { bone: 'pelvis', a: 'pelvis', b: 'spine_01', rx: 0.13, rz: 0.09, ext: [-0.06, 0] },
  { bone: 'spine_01', a: 'spine_01', b: 'spine_02', rx: 0.13, rz: 0.09 },
  { bone: 'spine_02', a: 'spine_02', b: 'spine_03', rx: 0.14, rz: 0.095 },
  { bone: 'spine_03', a: 'spine_03', b: 'neck_01', rx: 0.14, rz: 0.095, ext: [0, -0.03] },
  { bone: 'neck_01', a: 'neck_01', b: 'Head', rx: 0.045, rz: 0.045 },
  { bone: 'Head', a: 'Head', b: 'Head', rx: 0.08, rz: 0.09, ext: [0.03, 0.15], fwd: 0.02 },
  ...sides((s) => [
    { bone: `upperarm_${s}`, a: `upperarm_${s}`, b: `lowerarm_${s}`, rx: 0.042, rz: 0.042, ext: [0.04, 0] },
    { bone: `lowerarm_${s}`, a: `lowerarm_${s}`, b: `hand_${s}`, rx: 0.035, rz: 0.035 },
    { bone: `thigh_${s}`, a: `thigh_${s}`, b: `calf_${s}`, rx: 0.062, rz: 0.062, ext: [0.04, 0] },
    { bone: `calf_${s}`, a: `calf_${s}`, b: `foot_${s}`, rx: 0.045, rz: 0.045 },
    { bone: `foot_${s}`, a: `foot_${s}`, b: `ball_${s}`, rx: 0.035, rz: 0.035 },
  ]),
];

/** A core capsule in bind units: segment a → b, and the unit axes for its two half-widths. */
export interface Capsule {
  bone: string;
  a: THREE.Vector3;
  b: THREE.Vector3;
  rx: number;
  rz: number;
  /** Unit direction of the rx half-width (perpendicular to the segment); rz is across both. */
  xDir: THREE.Vector3;
}

/** The core capsules in bind space. */
export function coreCapsules(f: BodyFrame): Capsule[] {
  const s = f.height / 1.8;
  return CORE.map((c) => {
    const a = f.joint(c.a);
    let b = f.joint(c.b);
    if (c.a === c.b) b = a.clone().addScaledVector(f.up, 0.01 * s);
    const dir = b.clone().sub(a).normalize();
    const [e0, e1] = c.ext ?? [0, 0];
    const A = a.clone().addScaledVector(dir, e0 * s).addScaledVector(f.fwd, (c.fwd ?? 0) * s);
    const B = b.clone().addScaledVector(dir, e1 * s).addScaledVector(f.fwd, (c.fwd ?? 0) * s);
    // rx runs along the body's right where it can (torso, legs), else across the limb and up.
    let xDir = f.right.clone().addScaledVector(dir, -f.right.dot(dir));
    if (xDir.lengthSq() < 0.1) xDir = f.fwd.clone().addScaledVector(dir, -f.fwd.dot(dir));
    return { bone: c.bone, a: A, b: B, rx: c.rx * s, rz: c.rz * s, xDir: xDir.normalize() };
  });
}

/**
 * How deep point p sits inside capsule c (bind units, 0 when outside): the elliptic cross
 * section scaled so its surface is at 1, depth measured along the smaller half-width.
 */
export function capsuleDepth(c: Capsule, p: THREE.Vector3, tmp = new THREE.Vector3()): number {
  const ab = tmp.copy(c.b).sub(c.a);
  const L2 = ab.lengthSq();
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - c.a.x) * ab.x + (p.y - c.a.y) * ab.y + (p.z - c.a.z) * ab.z) / L2)) : 0;
  const dx = p.x - (c.a.x + ab.x * t);
  const dy = p.y - (c.a.y + ab.y * t);
  const dz = p.z - (c.a.z + ab.z * t);
  const u = dx * c.xDir.x + dy * c.xDir.y + dz * c.xDir.z;
  const rr = dx * dx + dy * dy + dz * dz - u * u; // squared distance along the third axis
  const n = Math.sqrt((u * u) / (c.rx * c.rx) + rr / (c.rz * c.rz));
  return n < 1 ? (1 - n) * Math.min(c.rx, c.rz) : 0;
}

// ---------- building pieces ----------

export interface BodyPiece {
  joint: string;
  part: GearPart;
  /** Per-vertex influences (collapsed joint names); default: every vertex rides `joint`. */
  inf?: [string, number][][];
  /** What the piece is (legs, torso, skirt, hood…), for tools/cast-check.ts. */
  name?: string;
}

type Side = 'l' | 'r';
const M = (): THREE.Matrix4 => new THREE.Matrix4();
const tr = (x: number, y: number, z: number): THREE.Matrix4 => M().makeTranslation(x, y, z);
const sc = (x: number, y: number, z: number): THREE.Matrix4 => M().makeScale(x, y, z);

/** Reverse every triangle's winding: the inside face of a cloth panel. */
export function flipped(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g.clone();
  const p = ng.getAttribute('position');
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1);
    p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
    p.setXYZ(i + 2, x, y, z);
  }
  return ng;
}

/** A grid surface from rows of points (rows × cols), as triangles facing the winding's front. */
export function sheet(rows: THREE.Vector3[][], closed = false): THREE.BufferGeometry {
  const pos: number[] = [];
  const cols = rows[0]!.length;
  const cmax = closed ? cols : cols - 1;
  for (let r = 0; r < rows.length - 1; r++)
    for (let c = 0; c < cmax; c++) {
      const a = rows[r]![c]!, b = rows[r]![(c + 1) % cols]!, d = rows[r + 1]![c]!, e = rows[r + 1]![(c + 1) % cols]!;
      pos.push(a.x, a.y, a.z, d.x, d.y, d.z, b.x, b.y, b.z, b.x, b.y, b.z, d.x, d.y, d.z, e.x, e.y, e.z);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** A tube of `sides` round a polyline (closed loop or open), each cross-section facing along the line. */
export function tube(pts: THREE.Vector3[], r: number, closed = false, sides = 4): THREE.BufferGeometry {
  const n = pts.length;
  const rings: THREE.Vector3[][] = [];
  const c = new THREE.Vector3();
  for (const p of pts) c.add(p);
  c.divideScalar(n);
  for (let i = 0; i < n; i++) {
    const prev = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]!;
    const next = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!;
    const t = next.clone().sub(prev).normalize();
    let nx = pts[i]!.clone().sub(c);
    nx.addScaledVector(t, -nx.dot(t));
    if (nx.lengthSq() < 1e-12) nx = new THREE.Vector3(0, 1, 0).cross(t);
    nx.normalize();
    const ny = new THREE.Vector3().crossVectors(t, nx);
    rings.push(Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2;
      return pts[i]!.clone().addScaledVector(nx, Math.cos(a) * r).addScaledVector(ny, Math.sin(a) * r);
    }));
  }
  if (closed) rings.push(rings[0]!);
  // Rows = points along the line, columns = round the section; flip if it faces inward.
  const g = sheet(rings, true);
  const p = g.getAttribute('position');
  const a = new THREE.Vector3(p.getX(0), p.getY(0), p.getZ(0));
  const b = new THREE.Vector3(p.getX(1), p.getY(1), p.getZ(1));
  const d = new THREE.Vector3(p.getX(2), p.getY(2), p.getZ(2));
  const nrm = b.sub(a).cross(d.sub(a));
  const mid = a.clone();
  const ring0 = rings[0]!.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(sides);
  return nrm.dot(mid.sub(ring0)) < 0 ? flipped(g) : g;
}

/**
 * The body builder: frames from the skeleton's joints and parts riding bones. Every helper takes
 * sizes in metres of a 1.8 m figure.
 */
export class Body {
  readonly f: BodyFrame;
  readonly s: number;
  readonly up: THREE.Vector3;
  readonly fwd: THREE.Vector3;
  readonly right: THREE.Vector3;
  readonly out: BodyPiece[] = [];
  /** Name given to the pieces built next (cast-check reports and allows overlaps by name). */
  tag = 'body';
  constructor(f: BodyFrame) {
    this.f = f;
    this.s = f.height / 1.8;
    this.up = f.up;
    this.fwd = f.fwd;
    this.right = f.right;
  }
  J(n: string): THREE.Vector3 {
    return this.f.joint(n);
  }
  piece(joint: string, m: THREE.Matrix4, build: (b: Builder) => void): void {
    const b = new Builder(m);
    build(b);
    this.out.push({ joint, part: b.out, name: this.tag });
  }
  /** A piece built in bind space whose vertices blend bones by position (skirts, coat tails). */
  blended(joint: string, m: THREE.Matrix4, build: (b: Builder) => void, weights: (p: THREE.Vector3) => [string, number][]): void {
    const b = new Builder(m);
    build(b);
    const inf: [string, number][][] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < b.out.pos.length; i += 3) inf.push(weights(v.fromArray(b.out.pos, i)));
    this.out.push({ joint, part: b.out, inf, name: this.tag });
  }
  /** A frame with Y along a → b (origin at a), Z as close to `face` as it can be. */
  along(a: THREE.Vector3, b: THREE.Vector3, face: THREE.Vector3 = this.fwd): THREE.Matrix4 {
    const y = b.clone().sub(a).normalize();
    let z = face.clone().addScaledVector(y, -face.dot(y));
    if (z.lengthSq() < 1e-6) z = this.up.clone().addScaledVector(y, -this.up.dot(y));
    z.normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    return frameMatrix(x, y, z, a);
  }
  /** The body's frame (X right, Y up, Z forward) at o. */
  at(o: THREE.Vector3): THREE.Matrix4 {
    return frameMatrix(this.right, this.up, this.fwd, o);
  }
  /** A tapered, slightly flattened tube from a to b (overlapping both ends a little). */
  limb(joint: string, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, c: Col, flat = 1, face = this.fwd, sides = 8): void {
    const s = this.s;
    const len = a.distanceTo(b);
    this.piece(joint, this.along(a, b, face), (k) => {
      k.add(new THREE.CylinderGeometry(r1 * s, r0 * s, len * 1.06, sides, 1), c, tr(0, len / 2, 0).multiply(sc(1, 1, flat)));
    });
  }
  ball(joint: string, o: THREE.Vector3, r: number, c: Col): void {
    this.piece(joint, this.at(o), (k) => k.add(new THREE.IcosahedronGeometry(r * this.s, 1), c));
  }
  /** Direction from the body's middle out to a side (+right for 'r'... the figure's own right). */
  outward(side: Side): THREE.Vector3 {
    return this.J(`upperarm_${side}`).sub(this.J(side === 'l' ? 'upperarm_r' : 'upperarm_l')).normalize();
  }

  // ---- hands ----

  /**
   * A hand from the kept finger pose: a palm block from the wrist to the knuckles and each finger
   * as three segments through its curled joints, so a closed fist wraps a held handle and an open
   * hand hangs relaxed. `plate`: gauntlet (bigger, squarer segments and a cuff plate).
   */
  hand(side: Side, c: Col, opts: { plate?: Col; knuckle?: Col; clearPalm?: boolean } = {}): void {
    this.tag = 'hand';
    const f = this.f;
    const s = this.s;
    const cur = f.curled ?? ((n: string) => f.joint(n));
    const wr = this.J(`hand_${side}`);
    const fist = f.fist?.[side];
    const plate = opts.plate !== undefined;
    const fr = (plate ? 0.0105 : 0.0095) * s; // finger half-thickness
    const out: [THREE.Vector3, THREE.Vector3, number][] = [];
    const seg = (a: THREE.Vector3, b: THREE.Vector3, r: number): void => {
      out.push([a, b, r]);
    };
    for (const fg of ['index', 'middle', 'ring', 'pinky'] as const) {
      const j1 = cur(`${fg}_01_${side}`);
      const j2 = cur(`${fg}_02_${side}`);
      const j3 = cur(`${fg}_03_${side}`);
      const tip = j3.clone().add(j3.clone().sub(j2).multiplyScalar(0.85));
      const k = fg === 'pinky' ? 0.85 : 1;
      seg(j1, j2, fr * k);
      seg(j2, j3, fr * k * 0.95);
      seg(j3, tip, fr * k * 0.9);
    }
    const t1 = cur(`thumb_01_${side}`);
    const t2 = cur(`thumb_02_${side}`);
    const t3 = cur(`thumb_03_${side}`);
    seg(t1, t2, fr * 1.15);
    seg(t2, t3, fr * 1.05);
    seg(t3, t3.clone().add(t3.clone().sub(t2).multiplyScalar(0.8)), fr);
    // Fingers that would sit inside a held handle are pushed out to its surface.
    if (fist && f.grip?.[side]) {
      const hr = f.grip[side]! * s;
      for (const sg of out)
        for (const p of [sg[0], sg[1]]) {
          const d = p.clone().sub(fist.centre);
          const t = d.dot(fist.axis);
          if (Math.abs(t) > 0.06 * s) continue;
          const radial = d.addScaledVector(fist.axis, -t);
          const want = hr + sg[2] * 0.9;
          if (radial.length() < want) p.copy(fist.centre).addScaledVector(fist.axis, t).addScaledVector(radial.normalize(), want);
        }
    }
    // `clearPalm` also keeps each plated finger box's corners out of the handle: a straight box
    // between two points on the handle's surface cuts inside it (a chord), more on a thick bow grip.
    if (plate && opts.clearPalm && fist && f.grip?.[side]) {
      const hr = f.grip[side]! * s;
      const corner = new THREE.Vector3();
      const radialOf = (p: THREE.Vector3): THREE.Vector3 => {
        const d = p.clone().sub(fist.centre);
        return d.addScaledVector(fist.axis, -d.dot(fist.axis));
      };
      for (const sg of out) {
        const [a, b, r] = sg;
        for (let i = 0; i < 20; i++) {
          const len = a.distanceTo(b);
          if (len < 1e-6) break;
          const m = this.along(a, b, this.up);
          let hit = false;
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const yy of [-0.06, 1.06]) {
            corner.set(sx * r * 1.05, yy * len, sz * r * 1.05).applyMatrix4(m);
            const d = corner.sub(fist.centre);
            if (Math.abs(d.dot(fist.axis)) < 0.06 * s && d.addScaledVector(fist.axis, -d.dot(fist.axis)).length() < hr) hit = true;
          }
          if (!hit) break;
          for (const p of [a, b]) {
            const rad = radialOf(p);
            if (rad.lengthSq() > 1e-12) p.addScaledVector(rad.normalize(), 0.001 * s);
          }
        }
      }
    }
    for (const [a, b, r] of out) {
      const len = a.distanceTo(b);
      if (len < 1e-6) continue;
      this.piece(`hand_${side}`, this.along(a, b, this.up), (k) => {
        if (plate) k.box(0, len / 2, 0, r * 2.1, len * 1.12, r * 2.1, opts.plate!);
        else k.add(new THREE.CylinderGeometry(r, r, len * 1.15, 5, 1), c, tr(0, len / 2, 0));
      });
    }
    // Palm: wrist → knuckle line, as wide as index to pinky.
    const i1 = cur(`index_01_${side}`);
    const p1 = cur(`pinky_01_${side}`);
    const kn = i1.clone().add(p1).multiplyScalar(0.5);
    const across = i1.clone().sub(p1);
    const len = wr.distanceTo(kn);
    const y = kn.clone().sub(wr).normalize();
    const x = across.clone().addScaledVector(y, -across.dot(y)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    const w = across.length() + fr * 2.2;
    // Sit the palm a little back from a held handle (toward the back of the hand).
    let back = fist && f.grip?.[side] ? (fist.centre.clone().sub(wr).dot(z) > 0 ? -1 : 1) * 0.006 * s : 0;
    const th = (plate ? 0.034 : 0.028) * s;
    // `clearPalm` (the general's gauntlets): keep backing the palm and knuckle plates off the
    // handle until no corner of either sits inside it (a thicker haft, like the axe's, met the palm).
    if (opts.clearPalm && fist && f.grip?.[side]) {
      const hr = f.grip[side]! * s;
      const m = frameMatrix(x, y, z, wr);
      const away = Math.sign(back) || 1;
      const corner = new THREE.Vector3();
      const inside = (): boolean => {
        for (const [cy, hy, hw, hz, zk] of [[len * 0.47, len * 1.02, w, th, 1], [len * 0.5, len * 0.62, w * 1.04, th * 1.1, 1.6]] as const)
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
            corner.set((sx * hw) / 2, cy + (sy * hy) / 2, back * zk + (sz * hz) / 2).applyMatrix4(m);
            const d = corner.sub(fist.centre);
            const t = d.dot(fist.axis);
            if (d.addScaledVector(fist.axis, -t).length() < hr) return true;
          }
        return false;
      };
      for (let i = 0; i < 20 && inside(); i++) back += away * 0.001 * s;
    }
    this.piece(`hand_${side}`, frameMatrix(x, y, z, wr), (k) => {
      k.box(0, len * 0.47, back, w, len * 1.02, th, plate ? opts.plate! : c);
      if (plate) k.box(0, len * 0.5, back * 1.6, w * 1.04, len * 0.62, th * 1.1, opts.knuckle ?? opts.plate!);
    });
  }

  // ---- heads ----

  /** Skull centre (bind space) and head radius. */
  skull(): { o: THREE.Vector3; r: number } {
    return { o: this.J('Head').addScaledVector(this.up, 0.085 * this.s).addScaledVector(this.fwd, 0.01 * this.s), r: 0.1 * this.s };
  }
  /** A bare head with a simple face: eyes, brows, nose, ears. Brows take `brow`. */
  head(skin: Col, opts: { brow?: Col; eye?: Col; jaw?: number; nose?: number } = {}): void {
    this.tag = 'head';
    const s = this.s;
    const { o } = this.skull();
    const eye: RGB = [24, 20, 18];
    this.piece('Head', this.at(o), (k) => {
      k.add(new THREE.SphereGeometry(0.1 * s, 8, 6), skin, sc(0.88, 1.06, 1));
      // Jaw and chin, a little squarer.
      k.add(new THREE.BoxGeometry(0.13 * s, 0.07 * s, 0.11 * s), skin, tr(0, -0.06 * s, 0.025 * s).multiply(sc(opts.jaw ?? 1, 1, 1)));
      // Nose: a wedge on the face.
      k.add(new THREE.BoxGeometry(0.026 * s, 0.045 * s, 0.03 * s), skin, tr(0, -0.012 * s, 0.1 * s).multiply(sc(1, opts.nose ?? 1, 1)));
      for (const x of [-1, 1]) {
        k.box(x * 0.033 * s, 0.012 * s, 0.093 * s, 0.022 * s, 0.014 * s, 0.012 * s, opts.eye ?? eye); // eyes
        if (opts.brow) k.box(x * 0.035 * s, 0.035 * s, 0.092 * s, 0.034 * s, 0.01 * s, 0.014 * s, opts.brow);
        k.box(x * 0.088 * s, -0.005 * s, 0, 0.016 * s, 0.04 * s, 0.03 * s, skin); // ears
      }
    });
    // Neck.
    this.limb('neck_01', this.J('neck_01').addScaledVector(this.up, -0.02 * s), this.J('Head').addScaledVector(this.up, 0.03 * s), 0.05, 0.045, skin);
  }

  /** Hair styles over the bare head (slot colour `c`). */
  hair(style: 'short' | 'cropped' | 'long' | 'bun' | 'fringe', c: Col): void {
    this.tag = 'hair';
    const s = this.s;
    const { o } = this.skull();
    this.piece('Head', this.at(o), (k) => {
      if (style === 'fringe') {
        // Bald on top: a ring of hair round the back and sides.
        k.add(new THREE.CylinderGeometry(0.093 * s, 0.09 * s, 0.05 * s, 8, 1, false, Math.PI * 0.3, Math.PI * 1.4), c, tr(0, -0.005 * s, -0.008 * s).multiply(M().makeRotationY(Math.PI)));
        return;
      }
      // A cap over the crown and back of the head, the face left clear.
      const cap = new THREE.SphereGeometry(0.106 * s, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.42);
      k.add(cap, c, tr(0, 0.008 * s, -0.004 * s).multiply(sc(0.92, 1.08, 1.04)));
      k.add(new THREE.BoxGeometry(0.17 * s, 0.09 * s, 0.05 * s), c, tr(0, -0.015 * s, -0.07 * s)); // back of the head
      if (style === 'short' || style === 'long' || style === 'bun') for (const x of [-1, 1]) k.box(x * 0.083 * s, 0.025 * s, 0.03 * s, 0.025 * s, 0.05 * s, 0.07 * s, c); // over the temples
      if (style === 'long') k.add(new THREE.BoxGeometry(0.17 * s, 0.17 * s, 0.04 * s), c, tr(0, -0.09 * s, -0.082 * s)); // to the shoulders
      if (style === 'bun') k.add(new THREE.IcosahedronGeometry(0.045 * s, 0), c, tr(0, 0.02 * s, -0.115 * s));
    });
  }

  beard(style: 'full' | 'long' | 'stubble' | 'moustache', c: Col): void {
    this.tag = 'beard';
    const s = this.s;
    const { o } = this.skull();
    this.piece('Head', this.at(o), (k) => {
      k.box(0, -0.04 * s, 0.103 * s, 0.05 * s, 0.012 * s, 0.014 * s, c); // moustache
      if (style === 'moustache') return;
      const deep = style === 'long' ? 0.14 : style === 'full' ? 0.085 : 0.06;
      const thick = style === 'stubble' ? 0.012 : 0.03;
      k.add(new THREE.BoxGeometry(0.14 * s, deep * s, thick * s), c, tr(0, (-0.06 - deep / 2 + 0.03) * s, (0.085 - thick / 2 + 0.01) * s));
      for (const x of [-1, 1]) k.box(x * 0.066 * s, -0.04 * s, 0.045 * s, 0.022 * s, 0.07 * s, 0.07 * s, c); // cheeks
      if (style === 'long') k.add(new THREE.ConeGeometry(0.05 * s, 0.08 * s, 4), c, tr(0, -0.2 * s, 0.09 * s).multiply(M().makeRotationX(Math.PI)));
    });
  }

  // ---- clothes and armour ----

  /** Thighs, knees and shins (trousers, hose or plate). */
  /** `from`: under a long dress the thigh and knee are slim (full ones poke through the cloth when
   *  the knee bends) and there is no knee ball. */
  legs(c: { thigh: Col; shin: Col; knee?: Col }, r: { thigh?: [number, number]; calf?: [number, number]; knee?: number; from?: number } = {}): void {
    this.tag = 'legs';
    for (const side of ['l', 'r'] as const) {
      const hip = this.J(`thigh_${side}`);
      const knee = this.J(`calf_${side}`);
      const ankle = this.J(`foot_${side}`);
      const [t0, t1] = r.thigh ?? [0.078, 0.06];
      const [c0, c1] = r.calf ?? [0.056, 0.044];
      if (r.from !== undefined) {
        // A slim thigh and shin keep the leg whole when it kicks back out of the hem.
        this.limb(`thigh_${side}`, hip.clone().addScaledVector(this.up, 0.03 * this.s), knee, t0 * 0.55, c0 * 0.7, c.thigh, 0.92);
        this.limb(`calf_${side}`, knee, ankle, c0 * 0.7, c1, c.shin, 0.95);
        continue;
      }
      this.limb(`thigh_${side}`, hip.clone().addScaledVector(this.up, 0.03 * this.s), knee, t0, t1, c.thigh, 0.92);
      this.ball(`calf_${side}`, knee, r.knee ?? Math.max(t1, c0) * 0.98, c.knee ?? c.thigh);
      this.limb(`calf_${side}`, knee, ankle, c0, c1, c.shin, 0.95);
    }
  }

  /** Boots: a shaft from `top` (0 knee … 1 ankle) to the ankle, a foot to the toe, flat on the ground in the bind pose. */
  boots(c: Col, opts: { top?: number; cuff?: Col; sole?: Col; r?: number; wide?: number } = {}): void {
    this.tag = 'boots';
    const s = this.s;
    const up = this.up;
    for (const side of ['l', 'r'] as const) {
      const knee = this.J(`calf_${side}`);
      const ankle = this.J(`foot_${side}`);
      const toe = this.J(`ball_${side}`);
      const top = knee.clone().lerp(ankle, opts.top ?? 0.45);
      const r = opts.r ?? 0.058;
      this.limb(`calf_${side}`, top, ankle.clone().addScaledVector(up, -0.02 * s), r, r * 0.92, c, 0.95);
      if (opts.cuff) this.piece(`calf_${side}`, this.along(top, ankle), (k) => k.cyl(-0.012 * s, 0.022 * s, (r + 0.008) * s, opts.cuff!, 8));
      const foot = toe.clone().sub(ankle);
      const flat = foot.clone().addScaledVector(up, -foot.dot(up));
      const flatFwd = flat.clone().normalize();
      const ground = ankle.clone().addScaledVector(up, -ankle.clone().sub(toe).dot(up) - 0.03 * s);
      const xr = new THREE.Vector3().crossVectors(up, flatFwd);
      const l = flat.length();
      const w = (opts.wide ?? 1) * 0.095 * s;
      this.piece(`foot_${side}`, frameMatrix(xr, up, flatFwd, ground), (k) => {
        k.box(0, 0.05 * s, l * 0.3, w, 0.1 * s, l * 1.15, c);
        k.box(0, 0.06 * s, -0.025 * s, w * 0.92, 0.12 * s, 0.075 * s, c); // heel
        k.box(0, 0.008 * s, l * 0.32, w * 1.04, 0.018 * s, l * 1.25, opts.sole ?? ([40, 30, 24] as RGB));
      });
      this.piece(`ball_${side}`, frameMatrix(xr, up, flatFwd, ground.clone().addScaledVector(flatFwd, l)), (k) => {
        k.box(0, 0.035 * s, 0.035 * s, w * 0.95, 0.07 * s, 0.09 * s, c); // toe
        k.box(0, 0.008 * s, 0.035 * s, w, 0.018 * s, 0.095 * s, opts.sole ?? ([40, 30, 24] as RGB));
      });
    }
  }

  /** Hips, belly and chest as closed shells (tunic, gambeson, mail or plate). */
  torso(c: { chest: Col; belly?: Col; hips?: Col }, r: { chest?: [number, number]; belly?: number; hips?: number; depth?: number } = {}): void {
    this.tag = 'torso';
    const s = this.s;
    const depth = r.depth ?? 0.74;
    const pelvis = this.J('pelvis');
    const sp1 = this.J('spine_01');
    const sp3 = this.J('spine_03');
    const neck = this.J('neck_01');
    const hr = r.hips ?? 0.165;
    this.piece('pelvis', this.at(pelvis), (k) => k.add(new THREE.CylinderGeometry(hr * s, hr * 1.04 * s, 0.17 * s, 10, 1), c.hips ?? c.belly ?? c.chest, tr(0, -0.01 * s, 0).multiply(sc(1, 1, depth + 0.04))));
    const br = r.belly ?? 0.16;
    this.piece('spine_01', this.at(sp1.clone().lerp(sp3, 0.2)), (k) => k.add(new THREE.CylinderGeometry(br * s, br * 1.02 * s, 0.22 * s, 10, 1), c.belly ?? c.chest, sc(1, 1, depth)));
    const [ct, cb] = r.chest ?? [0.19, 0.16];
    const chestH = neck.clone().sub(sp3).dot(this.up) + 0.06 * s;
    this.piece('spine_03', this.at(sp3), (k) => k.add(new THREE.CylinderGeometry(ct * s, cb * s, chestH + 0.14 * s, 10, 1), c.chest, tr(0, chestH / 2 - 0.08 * s, 0).multiply(sc(1, 1, depth - 0.02))));
  }
  /** Top of the chest shell, above spine_03 (for collars, mantles, cloaks). */
  chestTop(): number {
    return this.J('neck_01').sub(this.J('spine_03')).dot(this.up) + 0.04 * this.s;
  }

  /** A belt round the waist (on spine_01, at the bottom of the belly shell). */
  belt(c: Col, buckle: Col, opts: { r?: number; pouch?: Col; depth?: number } = {}): void {
    this.tag = 'belt';
    const s = this.s;
    const sp1 = this.J('spine_01');
    const sp3 = this.J('spine_03');
    const r = opts.r ?? 0.172;
    const d = opts.depth ?? 0.76;
    this.piece('spine_01', this.at(sp1.clone().lerp(sp3, 0.2)), (k) => {
      k.add(new THREE.CylinderGeometry(r * s, r * s, 0.045 * s, 10, 1), c, tr(0, -0.085 * s, 0).multiply(sc(1, 1, d)));
      k.box(0, -0.085 * s, r * d * s, 0.055 * s, 0.05 * s, 0.018 * s, buckle);
      if (opts.pouch) k.box(0.1 * s, -0.12 * s, r * d * 0.75 * s, 0.07 * s, 0.08 * s, 0.04 * s, opts.pouch);
    });
  }

  /** Sleeves (or bare arms, or armour): shoulder cap, upper arm, elbow, forearm. */
  arms(c: { upper: Col; lower: Col; elbow?: Col; shoulder?: Col; cuff?: Col }, r: { upper?: [number, number]; lower?: [number, number]; shoulder?: number } = {}): void {
    this.tag = 'arms';
    const s = this.s;
    for (const side of ['l', 'r'] as const) {
      const sh = this.J(`upperarm_${side}`);
      const el = this.J(`lowerarm_${side}`);
      const wr = this.J(`hand_${side}`);
      const [u0, u1] = r.upper ?? [0.058, 0.05];
      const [l0, l1] = r.lower ?? [0.048, 0.04];
      this.ball(`upperarm_${side}`, sh.clone().addScaledVector(this.up, 0.005 * s), r.shoulder ?? 0.072, c.shoulder ?? c.upper);
      this.limb(`upperarm_${side}`, sh, el, u0, u1, c.upper, 1, this.up);
      this.ball(`lowerarm_${side}`, el, Math.max(u1, l0) * 0.98, c.elbow ?? c.lower);
      this.limb(`lowerarm_${side}`, el, wr, l0, l1, c.lower, 1, this.up);
      if (c.cuff) this.piece(`lowerarm_${side}`, this.along(el, wr, this.up), (k) => k.cyl(el.distanceTo(wr) * 0.8, el.distanceTo(wr) * 1.0, (l1 + 0.008) * s, c.cuff!, 8));
    }
  }

  /**
   * A skirt (tunic hem, dress, mail hauberk, coat) from the waist down `len` metres, flaring to
   * `flare` × its top radius. Rides the pelvis at the top and blends into the nearer thigh further
   * down, so the legs swing inside it. Double-sided (`inner` is the inside colour).
   */
  skirt(c: Col, inner: Col, opts: { len: number; top?: number; flare?: number; depth?: number; y0?: number; open?: 'front' | null; hem?: Col; rows?: number; arc?: number; name?: string }): void {
    this.tag = 'skirt';
    const s = this.s;
    const pelvis = this.J('pelvis');
    const top = opts.top ?? 0.175;
    const flare = opts.flare ?? 1.25;
    const depth = opts.depth ?? 0.8;
    const y0 = (opts.y0 ?? 0.06) * s;
    const rowsN = opts.rows ?? 4;
    const N = 12;
    const rows: THREE.Vector3[][] = [];
    const gap = opts.arc ? 1 : opts.open === 'front' ? 0.5 : 0; // radians left open at the front (arc: only a front panel)
    if (opts.name) this.tag = opts.name;
    for (let r = 0; r <= rowsN; r++) {
      const t = r / rowsN;
      const rad = top + (top * flare - top) * t ** 0.8;
      const y = y0 - opts.len * s * t;
      const row: THREE.Vector3[] = [];
      for (let i = 0; i <= N; i++) {
        if (!gap && i === N) break;
        const a = opts.arc ? -opts.arc / 2 + (i / N) * opts.arc : gap ? gap / 2 + (i / N) * (Math.PI * 2 - gap) : (i / N) * Math.PI * 2;
        // a = 0 at the front (+Z), going round through the figure's left (+X in body space).
        row.push(new THREE.Vector3(Math.sin(a) * rad * s, y, Math.cos(a) * rad * depth * s));
      }
      rows.push(row);
    }
    const m = this.at(pelvis);
    const L = this.J('thigh_l');
    const R = this.J('thigh_r');
    const wFn = (p: THREE.Vector3): [string, number][] => {
      const below = Math.max(0, Math.min(1, pelvis.clone().sub(p).dot(this.up) / (opts.len * s)));
      const x = p.clone().sub(pelvis).dot(L.clone().sub(R).normalize());
      const side = x >= 0 ? 'thigh_l' : 'thigh_r';
      // Toward the middle the cloth is shared by both legs: follow the pelvis more there.
      const across = Math.min(1, Math.abs(x) / (0.1 * s));
      // A long dress hangs from the hips: down to the knee it follows the thigh closely (or the
      // knee pokes through), below that less and less, so the hem only half follows the legs.
      const follow = opts.len > 0.45 ? 0.9 - 0.4 * Math.max(0, (below - 0.55) / 0.45) : 1;
      const w = Math.min(0.95, below * (0.35 + 0.6 * across) * 1.15 * follow);
      return [[side, w], ['pelvis', 1 - w]];
    };
    this.blended('pelvis', m, (k) => {
      const g = sheet(rows, !gap); // rows going down, columns round through +X: faces outward
      k.add(g, c);
      k.add(flipped(g), inner);
      if (opts.hem) {
        const last = rows[rows.length - 1]!;
        const hemRows = [last.map((p) => p.clone().add(new THREE.Vector3(0, 0.03 * s, 0))), last]; // going down: faces outward
        const hg = sheet(hemRows.map((row) => row.map((p) => new THREE.Vector3(p.x * 1.02, p.y, p.z * 1.02))), !gap);
        k.add(hg, opts.hem);
        k.add(flipped(hg), opts.hem);
      }
    }, wFn);
  }

  /** A cloak from the shoulders down the back, the lower part following the hips. */
  cloak(c: Col, inner: Col, opts: { len?: number; width?: number; collar?: Col; clasp?: Col } = {}): void {
    this.tag = 'cloak';
    const s = this.s;
    const sp3 = this.J('spine_03');
    const pelvis = this.J('pelvis');
    const top = this.chestTop() - 0.04 * s;
    const len = opts.len ?? 1.1;
    const w = opts.width ?? 1;
    const prof: [number, number, number][] = [
      [0, 0.2, 0.15],
      [0.25, 0.23, 0.18],
      [0.5, 0.27, 0.21],
      [0.75, 0.3, 0.25],
      [1, 0.32, 0.28],
    ];
    const rows = prof.map(([t, hw, bz]) => [-1, -0.6, -0.2, 0.2, 0.6, 1].map((x) => new THREE.Vector3(x * hw * w * s, top - t * len * s, -(bz + (1 - x * x) * 0.035) * s)));
    const m = this.at(sp3);
    const pelvisU = pelvis.clone().sub(sp3).dot(this.up);
    this.blended('spine_03', m, (k) => {
      const g = sheet(rows); // faces +Z (toward the back of the body): the inside
      k.add(flipped(g), c);
      k.add(g, inner);
      if (opts.collar) k.add(new THREE.TorusGeometry(0.13 * s, 0.03 * s, 4, 10), opts.collar, tr(0, top + 0.02 * s, -0.02 * s).multiply(M().makeRotationX(Math.PI / 2)).multiply(sc(1.15, 0.9, 1)));
      if (opts.clasp) for (const x of [-1, 1]) k.box(x * 0.13 * s, top - 0.02 * s, 0.07 * s, 0.045 * s, 0.045 * s, 0.03 * s, opts.clasp);
    }, (p) => {
      // Height below the chest bone (bind space): from the hips down the cloak follows the pelvis.
      const u = p.clone().sub(sp3).dot(this.up);
      const t = Math.max(0, Math.min(1, (u - (pelvisU + 0.25 * s)) / (-0.35 * s)));
      return [['spine_03', 1 - t * 0.85], ['pelvis', t * 0.85]];
    });
  }

  /** A short shoulder cape round the neck (hood mantle, fur), double-sided; `ragged` cuts the hem. */
  mantle(c: Col, inner: Col, opts: { r0?: number; r1?: number; drop?: number; ragged?: number; depth?: number } = {}): void {
    this.tag = 'mantle';
    const s = this.s;
    const top = this.chestTop();
    const r0 = (opts.r0 ?? 0.12) * s;
    const r1 = (opts.r1 ?? 0.27) * s;
    const drop = (opts.drop ?? 0.2) * s;
    const depth = opts.depth ?? 0.78;
    const N = 14;
    const ring = (rad: number, y: number, jag = 0): THREE.Vector3[] =>
      Array.from({ length: N }, (_, i) => {
        const a = (i / N) * Math.PI * 2;
        return new THREE.Vector3(Math.sin(a) * rad, y - (i % 2 ? jag : 0), Math.cos(a) * rad * depth);
      });
    // Arched over the shoulders: nearly flat across them, then falling to the hem.
    const rows = [ring(r0, top + 0.03 * s), ring(r1 * 0.8, top - drop * 0.12), ring(r1 * 0.95, top - drop * 0.5), ring(r1, top - drop, (opts.ragged ?? 0) * s)];
    this.piece('spine_03', this.at(this.J('spine_03')), (k) => {
      const g = sheet(rows, true);
      k.add(g, c);
      k.add(flipped(g), inner);
    });
  }

  /**
   * A hood up over the head (a cowl): lofted rings round the head from the crown to a collar
   * that sits over the shoulder cape, open in an oval at the face. The front reaches ~2 cm past
   * the face so the face sits back in its shadow; a rolled rim runs round the opening; the crown
   * peaks into a short tail falling behind. Inside face darker (`inner`).
   */
  hood(c: Col, inner: Col, opts: { tail?: number; rim?: Col; scale?: number } = {}): void {
    this.tag = 'hood';
    const s = this.s * (opts.scale ?? 1);
    const { o } = this.skull();
    // [height over the skull centre, half-width, depth in front, depth behind, face opening half-angle]
    const prof: [number, number, number, number, number][] = [
      [0.146, 0.004, 0.004, 0.004, 0],
      [0.14, 0.05, 0.05, 0.06, 0],
      [0.124, 0.085, 0.09, 0.1, 0],
      [0.1, 0.108, 0.12, 0.122, 0],
      [0.066, 0.122, 0.15, 0.132, 0.4],
      [0.03, 0.128, 0.163, 0.136, 0.66],
      [-0.01, 0.131, 0.168, 0.14, 0.75],
      [-0.05, 0.132, 0.164, 0.146, 0.73],
      [-0.088, 0.131, 0.155, 0.154, 0.55],
      [-0.118, 0.135, 0.142, 0.162, 0.24],
      [-0.148, 0.148, 0.15, 0.172, 0],
      [-0.174, 0.162, 0.162, 0.185, 0],
    ];
    const N = 16;
    const at = (y: number, rx: number, zf: number, zb: number, a: number): THREE.Vector3 =>
      new THREE.Vector3(Math.sin(a) * rx * s, y * s, Math.cos(a) * (Math.cos(a) > 0 ? zf : zb) * s);
    const rows = prof.map(([y, rx, zf, zb, open]) => Array.from({ length: N + 1 }, (_, j) => at(y, rx, zf, zb, open + (j / N) * (Math.PI * 2 - 2 * open))));
    // Rim: round the opening, from the top's front down the left edge, across under the chin, up the right.
    const first = prof.findIndex((p) => p[4] > 0) - 1;
    const last = prof.length - 1 - [...prof].reverse().findIndex((p) => p[4] > 0) + 1;
    const loop: THREE.Vector3[] = [];
    for (let r = first; r <= last; r++) loop.push(rows[r]![0]!);
    for (let r = last - 1; r > first; r--) loop.push(rows[r]![N]!);
    this.piece('Head', this.at(o), (k) => {
      const g = sheet(rows);
      k.add(g, c);
      k.add(flipped(g), inner);
      k.add(tube(loop, 0.013 * s, true), opts.rim ?? c);
      // Optionally a short tail falling back from the crown.
      if (!opts.tail) return;
      const len = opts.tail * s;
      const base = new THREE.Vector3(0, 0.1 * s, -0.085 * s);
      const dir = new THREE.Vector3(0, -0.86, -0.5).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      k.add(new THREE.ConeGeometry(0.042 * s, len, 6), c, new THREE.Matrix4().compose(base.clone().addScaledVector(dir, len / 2), q, new THREE.Vector3(1, 1, 0.75)));
    });
  }


}
