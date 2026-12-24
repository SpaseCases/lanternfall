// 9j: the crest's drawing on the shields people carry. The bakes paint a cross, a chevron or a pale on
// them in the crest's two slots; this finds the painted face of a baked shield and gives its corners
// their place in the drawing (`arms`, crest.ts), so no body needs baking again. The general wears the
// house's dye too: his crimson cloth becomes the crest's field.

import * as THREE from 'three';
import { SHIELD_FACE } from './crestArt.ts';

type V3 = readonly [number, number, number];
/** Where a soldier's shield sits in the pose the bodies are baked in: `shieldFrame(0.8, 0.074)` in tools/people/army/weapons.ts (a test compares them). */
export const SHIELD_AT: { o: V3; x: V3; y: V3; z: V3 } = {
  o: [0.51880416, 1.03529828, -0.05145705], x: [-0.56346989, 0.81852447, -0.11189001], y: [0.01557975, 0.1459419, 0.98917048], z: [0.82598968, 0.55562456, -0.09498628],
};
/** The general's stands this much further out. */
const GENERAL_OUT = 0.01;

/** Half the shield's width at a height, and how far its curved front stands out (m; weapons.ts `heater`). */
const HIGH = [0.27, 0.2, 0.1, -0.012, -0.12, -0.22, -0.3, -0.35, -0.371], HALF = [0.25, 0.25, 0.25, 0.249, 0.231, 0.186, 0.12, 0.05, 0.006];
function halfAt(y: number): number {
  for (let i = 1; i < HIGH.length; i++) if (y >= HIGH[i]!) return HALF[i]! + ((HALF[i - 1]! - HALF[i]!) * (y - HIGH[i]!)) / (HIGH[i - 1]! - HIGH[i]!);
  return 0;
}
const front = (x: number): number => 0.046 - 0.72 * x * x;

/** The general's crimson, in linear light: how strong it is here (1 as dyed), or 0 for any other colour. */
const crimson = (r: number, g: number, b: number): number => (r > 0.03 && Math.abs(g / r - 0.04) < 0.012 && Math.abs(b / r - 0.057) < 0.012 ? r / 0.2542 : 0);

/** Marks the shield's painted face; `local` turns a point of the model into the shield's own space (x across, y up, z out of its face). Returns the triangles it found. */
function mark(g: THREE.BufferGeometry, local: (p: THREE.Vector3) => THREE.Vector3): number {
  const pos = g.getAttribute('position'), col = g.getAttribute('color'), slot = g.getAttribute('tintSlot') as THREE.BufferAttribute | undefined, index = g.index;
  const corners = index?.count ?? pos.count;
  const found: number[] = [];
  let painted = 0;
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const, n = new THREE.Vector3(), e = new THREE.Vector3();
  for (let t = 0; t < corners; t += 3) {
    const at = [0, 1, 2].map((k) => (index ? index.getX(t + k) : t + k));
    v.forEach((p, k) => local(p.fromBufferAttribute(pos as THREE.BufferAttribute, at[k]!)));
    const x = (v[0].x + v[1].x + v[2].x) / 3, y = (v[0].y + v[1].y + v[2].y) / 3, z = (v[0].z + v[1].z + v[2].z) / 3 - front(x);
    if (Math.abs(x) > 0.25 || y < -0.37 || y > 0.27 || z < -0.012 || z > 0.013) continue;
    if (n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])).normalize().z < 0.7) continue;
    const s = slot?.getX(at[0]!) ?? 0;
    const paint = s === 5 || s === 6 || crimson(col.getX(at[0]!), col.getY(at[0]!), col.getZ(at[0]!)) > 0;
    // The rim keeps its metal; what else is painted inside it goes under the drawing.
    if (!paint && Math.abs(x) > halfAt(y) - 0.027) continue;
    if (paint) painted++;
    found.push(...at);
  }
  if (!painted) return 0;
  const arms = new Float32Array(pos.count * 3);
  const p = v[0];
  for (const i of found) {
    local(p.fromBufferAttribute(pos as THREE.BufferAttribute, i));
    arms.set([0.5 + p.x / (2 * SHIELD_FACE.half), (SHIELD_FACE.top - p.y) / (SHIELD_FACE.top + SHIELD_FACE.foot), 1], i * 3);
  }
  g.setAttribute('arms', new THREE.BufferAttribute(arms, 3));
  return found.length / 3;
}

/** A baked body's shield, if it carries one with the crest, and the general's crimson as the crest's field. */
export function shieldArms(g: THREE.BufferGeometry): number {
  const col = g.getAttribute('color') as THREE.BufferAttribute, slot = g.getAttribute('tintSlot') as THREE.BufferAttribute;
  const { o, x, y, z } = SHIELD_AT;
  const dot = (a: V3, p: readonly [number, number, number]): number => a[0] * p[0] + a[1] * p[1] + a[2] * p[2];
  let slotted = false, his = false;
  for (let i = 0; i < slot.count && !slotted; i++) slotted = slot.getX(i) >= 5;
  for (let i = 0; i < col.count && !slotted; i++) {
    const k = crimson(col.getX(i), col.getY(i), col.getZ(i));
    if (!k) continue;
    his = true;
    slot.setX(i, 5);
    col.setXYZ(i, k, k, k);
  }
  if (!slotted && !his) return 0;
  return mark(g, (p) => {
    const d = [p.x - o[0], p.y - o[1], p.z - o[2]] as const;
    return p.set(dot(x, d), dot(y, d), dot(z, d) - (his ? GENERAL_OUT : 0));
  });
}

/** The general's shield in his own eyes: its own space faces -Z (src/data/generalHold.ts). */
export const ownShieldArms = (g: THREE.BufferGeometry): number => mark(g, (p) => p.set(-p.x, p.y, -p.z + 0.01));
