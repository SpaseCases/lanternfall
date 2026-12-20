// 7b B3: the first-person hold checks, moved out of test/viewModel.test.ts so the socket viewer
// (src/dev/viewer.ts) and the test run the same code: green in one is green in the other.
// Pure three.js, no Node and no DOM.
import * as THREE from 'three';
import type { createViewModel } from '../render/general/viewModel.ts';

export const byName = (vm: ReturnType<typeof createViewModel>, name: string): THREE.Mesh => {
  const o = vm.group.getObjectByName(name);
  if (!o) throw new Error(`no piece named ${name}`);
  return o as THREE.Mesh;
};
/** Is it drawn: it and every parent up to the group visible. */
export function shown(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** The mesh's triangles in the group's space (camera space). */
export function tris(m: THREE.Mesh): THREE.Triangle[] {
  m.updateWorldMatrix(true, false);
  const pos = m.geometry.getAttribute('position');
  const out: THREE.Triangle[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const t = new THREE.Triangle();
    t.a.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
    t.b.fromBufferAttribute(pos, i + 1).applyMatrix4(m.matrixWorld);
    t.c.fromBufferAttribute(pos, i + 2).applyMatrix4(m.matrixWorld);
    out.push(t);
  }
  return out;
}
export const boxOf = (ts: THREE.Triangle[]): THREE.Box3 => {
  const b = new THREE.Box3();
  for (const t of ts) b.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);
  return b;
};
/** Does an edge of any triangle in E pass through a triangle in T? */
export function edgesThrough(E: THREE.Triangle[], T: THREE.Triangle[]): boolean {
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (const e of E)
    for (const [p, q] of [[e.a, e.b], [e.b, e.c], [e.c, e.a]] as const) {
      const len = p.distanceTo(q);
      if (len < 1e-6) continue;
      ray.set(p, d.copy(q).sub(p).divideScalar(len));
      for (const t of T) {
        const h = ray.intersectTriangle(t.a, t.b, t.c, false, hit);
        if (h && p.distanceTo(hit) > 1e-4 && p.distanceTo(hit) < len - 1e-4) return true;
      }
    }
  return false;
}
export function crosses(a: THREE.Mesh, b: THREE.Mesh): boolean {
  if (!shown(a) || !shown(b)) return false;
  const A = tris(a);
  const B = tris(b);
  if (!boxOf(A).intersectsBox(boxOf(B))) return false;
  return edgesThrough(A, B) || edgesThrough(B, A);
}

export type VM = ReturnType<typeof createViewModel>;
/** Pieces that must never pass through each other, per weapon. */
export const PAIRS: Record<'sword' | 'axe' | 'bow', [string, string][]> = {
  sword: [['sword', 'arm-r'], ['sword', 'arm-l'], ['sword', 'upper-r'], ['sword', 'upper-l'], ['sword', 'elbow-r'], ['sword', 'elbow-l'], ['sword', 'fist-shield'], ['fist-sword', 'shield'], ['arm-r', 'shield'], ['arm-r', 'arm-l'], ['shield', 'elbow-r']],
  axe: [['axe', 'arm-r'], ['axe', 'arm-l'], ['axe', 'upper-r'], ['axe', 'upper-l'], ['axe', 'elbow-r'], ['axe', 'elbow-l'], ['arm-r', 'arm-l'], ['arm-r', 'upper-l'], ['arm-l', 'upper-r'], ['fist-axe', 'fist-axe-left'], ['fist-axe', 'arm-l'], ['fist-axe-left', 'arm-r'], ['elbow-r', 'elbow-l']],
  bow: [
    ['bow', 'arm-r'], ['bow', 'arm-l'], ['bow', 'upper-r'], ['bow', 'elbow-r'], ['bow', 'elbow-l'], ['bow', 'fist-draw'], ['bow-grip', 'fist-draw'],
    ['arrow', 'bow'], ['arrow', 'fist-bow'], ['arrow', 'fist-draw'], ['arrow', 'arm-r'], ['arrow', 'arm-l'], ['arrow', 'elbow-r'],
    ['string-top', 'arm-r'], ['string-bottom', 'arm-r'], ['string-top', 'arm-l'], ['string-bottom', 'arm-l'], ['string-bottom', 'elbow-l'],
    ['string-top', 'fist-bow'], ['string-bottom', 'fist-bow'], ['string-top', 'fist-draw'], ['string-bottom', 'fist-draw'],
    ['arm-r', 'arm-l'], ['fist-draw', 'arm-l'],
    ...[0, 1, 2].flatMap((k) => [['string-top', `draw-finger-${k}`], ['string-bottom', `draw-finger-${k}`], ['arrow', `draw-finger-${k}`]] as [string, string][]),
  ],
};
export const HANDS = { sword: ['fist-sword', 'fist-shield'], axe: ['fist-axe', 'fist-axe-left'], bow: ['fist-draw', 'fist-bow'] } as const;

/** The wrist: the forearm's direction in the hand's space, as bend toward the back or palm (flex)
 * and toward the little finger (tilt, + down) or the thumb (-). */
export function wrist(vm: VM, side: 'r' | 'l', fist: string): { flex: number; tilt: number } {
  const arm = byName(vm, `arm-${side}`);
  const hand = byName(vm, fist).parent!;
  const d = new THREE.Vector3(0, 0, 1).transformDirection(arm.matrixWorld);
  d.applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()).invert());
  const sx = side === 'l' ? -d.x : d.x;
  return { flex: Math.atan2(sx, d.z), tilt: Math.atan2(-d.y, Math.hypot(d.x, d.z)) };
}

/**
 * Round 3: the forearm's turn (pronation +, supination -) from the elbow's plane, as the angle of
 * the back of the hand round the forearm, and how much it counts (a straight arm has no plane).
 */
export function forearmTurn(vm: VM, side: 'r' | 'l', fist: string): { tw: number; k: number } {
  const sg = side === 'l' ? -1 : 1;
  const f = new THREE.Vector3(0, 0, 1).transformDirection(byName(vm, `arm-${side}`).matrixWorld);
  const s = new THREE.Vector3(0, 0, 1).transformDirection(byName(vm, `upper-${side}`).matrixWorld);
  const n = new THREE.Vector3().crossVectors(s, f).multiplyScalar(sg);
  n.addScaledVector(f, -n.dot(f));
  const k = Math.min(1, n.length() / 0.5);
  n.normalize();
  const back = new THREE.Vector3(sg, 0, 0).applyQuaternion(byName(vm, fist).parent!.getWorldQuaternion(new THREE.Quaternion()));
  back.addScaledVector(f, -back.dot(f)).normalize();
  let tw = Math.acos(THREE.MathUtils.clamp(back.dot(n), -1, 1));
  if (new THREE.Vector3().crossVectors(n, back).dot(f) * sg < 0) tw = -tw;
  return { tw, k };
}
/** Which arms the forearm-turn check covers (the axe's chop was approved as it is, so it is left out). */
export const TURN_CHECKED = { sword: ['r', 'l'], axe: [], bow: ['r', 'l'] } as const;

/** The camera's near plane and view (16:10, 72° tall): a piece cut by the near plane in view shows as a squashed stump. */
export const NEAR = 0.3;
export const TAN_Y = Math.tan((36 * Math.PI) / 180);
export const TAN_X = TAN_Y * 1.6;
/** The first piece that the near plane cuts well inside the view (not at its very edge), if any. */
export function cutByNear(vm: VM): string | null {
  let hit: string | null = null;
  vm.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (hit || !m.isMesh || !shown(m)) return;
    for (const t of tris(m)) {
      const pts = [t.a, t.b, t.c];
      for (let i = 0; i < 3; i++) {
        const a = pts[i]!;
        const b = pts[(i + 1) % 3]!;
        if ((a.z + NEAR) * (b.z + NEAR) >= 0) continue;
        const u = (-NEAR - a.z) / (b.z - a.z);
        const x = a.x + (b.x - a.x) * u;
        const y = a.y + (b.y - a.y) * u;
        if (Math.abs(x) < 0.9 * TAN_X * NEAR && Math.abs(y) < 0.9 * TAN_Y * NEAR) {
          hit = `${m.name || m.parent?.name || 'a piece'} (${Math.round((100 * x) / (TAN_X * NEAR))}% of the way right, ${Math.round((100 * y) / (TAN_Y * NEAR))}% up from the middle)`;
          return;
        }
      }
    }
  });
  return hit;
}
