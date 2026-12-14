// The general's body (M4, owner: "a look of his own", "make the model with 3 js"): a commander in
// burnished plate with gold trim, a crimson tabard and a long crimson cloak, and a great helm
// with a gold crown band and a crimson crest. Every piece is built from three.js primitives in
// bind space between the skeleton's own joints and rides one bone rigidly, so the UAL clips
// move him like the rest of the cast. Plate is rigid anyway; balls at the elbows and knees
// (riding the lower bone) cover the gaps when a joint bends.

import * as THREE from 'three';
import { Builder, frameMatrix, type BodyFrame, type GearPart, type RGB } from './gear.ts';

const PLATE: RGB = [178, 182, 190];
const PLATE_D: RGB = [104, 108, 118];
const BLACK: RGB = [34, 34, 38];
const GOLD: RGB = [214, 170, 70];
const GOLD_D: RGB = [150, 110, 40];
const CRIMSON: RGB = [134, 22, 28];
const CRIMSON_D: RGB = [84, 14, 18];
const LEATHER: RGB = [72, 46, 28];
const FLETCH: RGB = [230, 226, 214];

export interface BodyPiece {
  joint: string;
  part: GearPart;
}

/** Pieces of the general's body, each with the (collapsed) joint it rides. `quiver` adds the bow variant's quiver. */
export function buildGeneralBody(f: BodyFrame, opts: { quiver?: boolean } = {}): BodyPiece[] {
  const s = f.height / 1.8;
  const J = f.joint;
  const up = f.up;
  const fwd = f.fwd;
  const right = f.right;
  const out: BodyPiece[] = [];
  const piece = (joint: string, m: THREE.Matrix4, build: (b: Builder) => void): void => {
    const b = new Builder(m);
    build(b);
    out.push({ joint, part: b.out });
  };
  /** A frame with Y along a → b (origin at a), Z as close to `face` as it can be. */
  const along = (a: THREE.Vector3, b: THREE.Vector3, face: THREE.Vector3 = fwd): THREE.Matrix4 => {
    const y = b.clone().sub(a).normalize();
    let z = face.clone().addScaledVector(y, -face.dot(y));
    if (z.lengthSq() < 1e-6) z = up.clone().addScaledVector(y, -up.dot(y));
    z.normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    return frameMatrix(x, y, z, a);
  };
  const body = (o: THREE.Vector3): THREE.Matrix4 => frameMatrix(right, up, fwd, o);
  /** A tapered, slightly flattened tube from a to b (overlapping both ends a little). */
  const limb = (joint: string, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, c: RGB, flat = 1, face = fwd): void => {
    const len = a.distanceTo(b);
    piece(joint, along(a, b, face), (k) => {
      const g = new THREE.CylinderGeometry(r1 * s, r0 * s, len * 1.06, 8, 1);
      k.add(g, c, new THREE.Matrix4().makeTranslation(0, len / 2, 0).multiply(new THREE.Matrix4().makeScale(1, 1, flat)));
    });
  };
  const ball = (joint: string, at: THREE.Vector3, r: number, c: RGB): void => {
    piece(joint, body(at), (k) => k.add(new THREE.IcosahedronGeometry(r * s, 1), c));
  };

  // ---- legs: cuisses, poleyns, greaves, sabatons ----
  for (const side of ['l', 'r'] as const) {
    const hip = J(`thigh_${side}`);
    const knee = J(`calf_${side}`);
    const ankle = J(`foot_${side}`);
    const toe = J(`ball_${side}`);
    limb(`thigh_${side}`, hip, knee, 0.088, 0.066, PLATE, 0.9);
    ball(`calf_${side}`, knee, 0.064, PLATE_D);
    piece(`calf_${side}`, body(knee.clone().addScaledVector(fwd, 0.05 * s)), (k) => k.box(0, 0, 0, 0.09 * s, 0.07 * s, 0.03 * s, GOLD)); // knee cop
    limb(`calf_${side}`, knee, ankle, 0.062, 0.048, PLATE, 0.95);
    piece(`calf_${side}`, along(knee, ankle), (k) => k.cyl(knee.distanceTo(ankle) * 0.84, knee.distanceTo(ankle) * 0.9, 0.054 * s, GOLD_D, 8)); // greave band
    // Sabaton: heel to toe, flat on the ground in the bind pose.
    const foot = toe.clone().sub(ankle);
    const flatFwd = foot.clone().addScaledVector(up, -foot.dot(up)).normalize();
    const ground = ankle.clone().addScaledVector(up, -ankle.clone().sub(toe).dot(up) - 0.03 * s);
    piece(`foot_${side}`, frameMatrix(new THREE.Vector3().crossVectors(up, flatFwd), up, flatFwd, ground), (k) => {
      const l = foot.clone().addScaledVector(up, -foot.dot(up)).length();
      k.box(0, 0.045 * s, l * 0.35, 0.1 * s, 0.09 * s, l * 1.15, PLATE_D);
      k.box(0, 0.05 * s, -0.02 * s, 0.085 * s, 0.11 * s, 0.07 * s, PLATE); // heel and ankle
    });
    piece(`ball_${side}`, frameMatrix(new THREE.Vector3().crossVectors(up, flatFwd), up, flatFwd, ground.clone().addScaledVector(flatFwd, foot.clone().addScaledVector(up, -foot.dot(up)).length())), (k) => {
      k.box(0, 0.035 * s, 0.045 * s, 0.085 * s, 0.07 * s, 0.1 * s, PLATE_D); // toe cap
    });
  }

  // ---- hips and torso ----
  const pelvis = J('pelvis');
  const sp1 = J('spine_01');
  const sp3 = J('spine_03');
  const neck = J('neck_01');
  const head = J('Head');
  // Faulds: a flared skirt of plate round the hips.
  piece('pelvis', body(pelvis), (k) => {
    k.add(new THREE.CylinderGeometry(0.17 * s, 0.2 * s, 0.16 * s, 10, 1), PLATE_D, new THREE.Matrix4().makeTranslation(0, -0.02 * s, 0).multiply(new THREE.Matrix4().makeScale(1, 1, 0.78)));
    k.add(new THREE.CylinderGeometry(0.2 * s, 0.205 * s, 0.025 * s, 10, 1), GOLD_D, new THREE.Matrix4().makeTranslation(0, -0.1 * s, 0).multiply(new THREE.Matrix4().makeScale(1, 1, 0.78)));
    // Tabard skirt, back panel (the front panels ride the thighs).
    k.box(0, -0.24 * s, -0.13 * s, 0.3 * s, 0.34 * s, 0.02 * s, CRIMSON);
    k.box(0, -0.4 * s, -0.13 * s, 0.31 * s, 0.025 * s, 0.022 * s, GOLD);
  });
  for (const side of ['l', 'r'] as const) {
    const hip = J(`thigh_${side}`);
    const sx = side === 'l' ? 1 : -1;
    const sideDir = J('thigh_l').sub(J('thigh_r')).normalize().multiplyScalar(sx);
    piece(`thigh_${side}`, body(hip), (k) => {
      // Front tabard flap over the thigh: hangs to the knee.
      const off = sideDir.dot(right) * -0.02 * s;
      k.box(off, -0.2 * s, 0.13 * s, 0.17 * s, 0.36 * s, 0.02 * s, CRIMSON);
      k.box(off, -0.385 * s, 0.13 * s, 0.175 * s, 0.025 * s, 0.022 * s, GOLD);
    });
  }
  // Cuirass: belly plate on spine_01, chest plate on spine_03.
  const belly = sp1.clone().lerp(sp3, 0.2);
  piece('spine_01', body(belly), (k) => {
    k.add(new THREE.CylinderGeometry(0.165 * s, 0.17 * s, 0.2 * s, 10, 1), PLATE, new THREE.Matrix4().makeScale(1, 1, 0.74));
    k.add(new THREE.CylinderGeometry(0.178 * s, 0.178 * s, 0.045 * s, 10, 1), LEATHER, new THREE.Matrix4().makeTranslation(0, -0.07 * s, 0).multiply(new THREE.Matrix4().makeScale(1, 1, 0.78))); // belt
    k.box(0, -0.07 * s, 0.135 * s, 0.07 * s, 0.05 * s, 0.02 * s, GOLD); // buckle
  });
  const chestH = neck.clone().sub(sp3).dot(up) + 0.06 * s;
  piece('spine_03', body(sp3), (k) => {
    // Chest: wider at the shoulders.
    k.add(new THREE.CylinderGeometry(0.2 * s, 0.17 * s, chestH + 0.14 * s, 10, 1), PLATE, new THREE.Matrix4().makeTranslation(0, chestH / 2 - 0.08 * s, 0).multiply(new THREE.Matrix4().makeScale(1, 1, 0.72)));
    // Tabard on the chest and back, gold border, a gold lion-ish emblem bar.
    const ty = chestH / 2 - 0.1 * s;
    k.box(0, ty, 0.148 * s, 0.26 * s, chestH * 0.95, 0.012 * s, CRIMSON);
    k.box(0, ty, -0.148 * s, 0.28 * s, chestH * 0.95, 0.012 * s, CRIMSON);
    k.box(0, ty - chestH * 0.47, 0.152 * s, 0.27 * s, 0.022 * s, 0.014 * s, GOLD);
    k.box(0, ty + 0.02 * s, 0.156 * s, 0.05 * s, 0.16 * s, 0.01 * s, GOLD); // emblem: a sword
    k.box(0, ty + 0.06 * s, 0.156 * s, 0.12 * s, 0.03 * s, 0.01 * s, GOLD);
    // Cloak: from the shoulders down the back to the calves, flaring a little as it falls.
    const top = chestH - 0.02 * s;
    const rows: [number, number, number][] = [
      // [height below the top, half width, distance behind the spine]
      [0, 0.2, 0.17],
      [0.3, 0.23, 0.19],
      [0.6, 0.27, 0.22],
      [0.9, 0.3, 0.26],
      [1.12, 0.32, 0.3],
    ];
    const pos: number[] = [];
    for (const [dy, hw, bz] of rows) for (const x of [-1, -0.33, 0.33, 1]) pos.push(x * hw * s, top - dy * s, -(bz + (1 - x * x) * 0.03) * s);
    const idx: number[] = [];
    for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < 3; c++) {
      const a = r * 4 + c;
      idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
    }
    const cloak = new THREE.BufferGeometry();
    cloak.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cloak.setIndex(idx);
    const back = cloak.clone();
    back.setIndex(idx.map((_, i) => idx[i - (i % 3) + 2 - (i % 3)]!)); // reversed winding: the inside
    k.add(cloak, CRIMSON_D);
    k.add(back, CRIMSON);
    // Collar and clasps.
    k.add(new THREE.TorusGeometry(0.13 * s, 0.03 * s, 4, 10), CRIMSON, new THREE.Matrix4().makeTranslation(0, top + 0.02 * s, -0.02 * s).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(1.15, 0.9, 1)));
    for (const x of [-1, 1]) k.box(x * 0.13 * s, top - 0.02 * s, 0.07 * s, 0.045 * s, 0.045 * s, 0.03 * s, GOLD);
    if (opts.quiver) {
      // Quiver across the back, over the cloak, with fletchings showing at the right shoulder.
      const q = new THREE.Matrix4().makeTranslation(0.06 * s, ty, -0.22 * s).multiply(new THREE.Matrix4().makeRotationZ(-0.45));
      k.add(new THREE.CylinderGeometry(0.05 * s, 0.045 * s, 0.55 * s, 6, 1), LEATHER, q);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        k.add(new THREE.BoxGeometry(0.012 * s, 0.08 * s, 0.03 * s), FLETCH, q.clone().multiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.025 * s, 0.31 * s, Math.sin(a) * 0.025 * s)));
      }
    }
  });
  // Gorget.
  piece('neck_01', body(neck), (k) => {
    k.add(new THREE.CylinderGeometry(0.075 * s, 0.11 * s, 0.1 * s, 10, 1), PLATE_D, new THREE.Matrix4().makeTranslation(0, 0.01 * s, 0));
    k.add(new THREE.CylinderGeometry(0.112 * s, 0.112 * s, 0.02 * s, 10, 1), GOLD_D, new THREE.Matrix4().makeTranslation(0, -0.035 * s, 0));
  });

  // ---- arms: pauldrons, rerebraces, couters, vambraces, gauntlets ----
  for (const side of ['l', 'r'] as const) {
    const sh = J(`upperarm_${side}`);
    const el = J(`lowerarm_${side}`);
    const wr = J(`hand_${side}`);
    const kn = J(`middle_01_${side}`);
    const outDir = sh.clone().sub(J(side === 'l' ? 'upperarm_r' : 'upperarm_l')).normalize();
    // Pauldron: a dome over the shoulder, gold-rimmed, riding the upper arm.
    piece(`upperarm_${side}`, frameMatrix(new THREE.Vector3().crossVectors(outDir, fwd).normalize(), outDir, fwd, sh.clone().addScaledVector(up, 0.02 * s)), (k) => {
      k.add(new THREE.SphereGeometry(0.115 * s, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), PLATE, new THREE.Matrix4().makeScale(1, 0.85, 1.05));
      k.add(new THREE.CylinderGeometry(0.118 * s, 0.118 * s, 0.022 * s, 8, 1), GOLD, new THREE.Matrix4().makeTranslation(0, -0.005 * s, 0).multiply(new THREE.Matrix4().makeScale(1, 1, 1.05)));
    });
    limb(`upperarm_${side}`, sh, el, 0.062, 0.055, PLATE, 1, up);
    ball(`lowerarm_${side}`, el, 0.058, PLATE_D);
    limb(`lowerarm_${side}`, el, wr, 0.054, 0.046, PLATE, 1, up);
    piece(`lowerarm_${side}`, along(el, wr, up), (k) => {
      const l = el.distanceTo(wr);
      k.cyl(l * 0.12, l * 0.2, 0.06 * s, GOLD_D, 8);
      k.cyl(l * 0.82, l * 1.02, 0.058 * s, PLATE_D, 8); // gauntlet cuff
    });
    // Gauntlet: the back of the hand and a fist of plate to the knuckles.
    const len = wr.distanceTo(kn);
    piece(`hand_${side}`, along(wr, kn, up), (k) => {
      k.box(0, len * 0.5, 0, 0.085 * s, len * 1.25, 0.05 * s, PLATE_D);
      k.box(0, len * 1.05, -0.012 * s, 0.08 * s, 0.05 * s, 0.06 * s, BLACK); // curled fingers
    });
  }

  // ---- the great helm ----
  const skull = head.clone().addScaledVector(up, 0.07 * s);
  piece('Head', body(skull), (k) => {
    const r = 0.125 * s;
    const y0 = -0.13 * s;
    const y1 = 0.1 * s;
    k.add(new THREE.CylinderGeometry(r, r * 1.04, y1 - y0, 10, 1), PLATE, new THREE.Matrix4().makeTranslation(0, (y0 + y1) / 2, 0.01 * s).multiply(new THREE.Matrix4().makeScale(1, 1, 1.1)));
    k.add(new THREE.SphereGeometry(r, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2), PLATE, new THREE.Matrix4().makeTranslation(0, y1, 0.01 * s).multiply(new THREE.Matrix4().makeScale(1, 0.6, 1.1)));
    // Eye slit and breaths.
    k.box(0, 0.015 * s, r * 1.08, r * 1.45, 0.022 * s, 0.03 * s, BLACK);
    for (let i = 0; i < 3; i++) k.box(0.04 * s, -0.04 * s - i * 0.025 * s, r * 1.08, 0.03 * s, 0.01 * s, 0.03 * s, BLACK);
    k.box(0, -0.02 * s, r * 1.12, 0.018 * s, 0.11 * s, 0.015 * s, GOLD); // nasal cross
    k.box(0, 0.015 * s, r * 1.13, 0.08 * s, 0.014 * s, 0.012 * s, GOLD);
    // Gold crown band with points.
    k.add(new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.03 * s, 10, 1), GOLD, new THREE.Matrix4().makeTranslation(0, y1 - 0.01 * s, 0.01 * s).multiply(new THREE.Matrix4().makeScale(1, 1, 1.1)));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.add(new THREE.ConeGeometry(0.014 * s, 0.045 * s, 4), GOLD, new THREE.Matrix4().makeTranslation(Math.sin(a) * r * 1.02, y1 + 0.025 * s, Math.cos(a) * r * 1.12 + 0.01 * s));
    }
    // Crimson crest, front to back over the crown.
    for (let i = 0; i < 6; i++) {
      const a = -0.9 + (i / 5) * 2.2;
      const ry = Math.cos(a) * 0.1 * s;
      const rz = Math.sin(a) * 0.14 * s;
      k.box(0, y1 + 0.03 * s + ry, rz - 0.01 * s, 0.03 * s, 0.07 * s, 0.06 * s, i % 2 ? CRIMSON : CRIMSON_D);
    }
  });
  return out;
}
