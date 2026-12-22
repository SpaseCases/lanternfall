// 7g: moving a leg on a pose: two-bone IK and turning a bone in the world. Shared by the foot lock
// (animals.ts) and the movements made here (horseMoves.ts).
import * as THREE from 'three';
import { worldMatrices, type Pose } from './gltf.ts';

export const posOf = (m: THREE.Matrix4): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(m);

/** Two-bone IK on a pose: re-aim `upper` and `lower` (its child) so `toe` (in lower's space) reaches T. */
export function aimLeg(pose: Pose, parent: number[], upper: number, lower: number, toe: THREE.Vector3, T: THREE.Vector3, bend?: THREE.Vector3): void {
  let w = worldMatrices(pose, parent);
  const A = posOf(w[upper]!);
  const B = posOf(w[lower]!);
  const C = toe.clone().applyMatrix4(w[lower]!);
  const l1 = B.distanceTo(A);
  const l2 = C.distanceTo(B);
  const toT = T.clone().sub(A);
  // Soft reach: over the last SOFT of its length the leg straightens ever more slowly instead of
  // hitting a stop (the knee snapped coming off it); the stretch below makes up the rest.
  const soft = SOFT * (l1 + l2);
  const over = toT.length() - (l1 + l2 - soft);
  const d = Math.max(over > 0 ? l1 + l2 - soft * Math.exp(-over / soft) : toT.length(), Math.abs(l1 - l2) * 1.01);
  const u = toT.normalize();
  const ab = B.clone().sub(A);
  // The knee goes toward `bend` (the leg's pole side), or else where it already is.
  const pole = (bend ?? ab).clone().sub(u.clone().multiplyScalar((bend ?? ab).dot(u)));
  if (pole.lengthSq() < 1e-12) return;
  pole.normalize();
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const B2 = A.clone().add(u.clone().multiplyScalar(cos * l1)).add(pole.multiplyScalar(sin * l1));
  turnBone(pose, parent, w, upper, A, new THREE.Quaternion().setFromUnitVectors(ab.normalize(), B2.clone().sub(A).normalize()));
  w = worldMatrices(pose, parent);
  const B3 = posOf(w[lower]!);
  const C3 = toe.clone().applyMatrix4(w[lower]!);
  const far = T.distanceTo(A) > d + 1e-6;
  // Out of reach (a planted hoof a little past the leg's length): aim the lower bone at T itself and
  // stretch it to reach, by at most STRETCH (a few percent on a shin doesn't show; a gap does).
  const goal = far ? T : A.clone().add(u.clone().multiplyScalar(d));
  turnBone(pose, parent, w, lower, B3, new THREE.Quaternion().setFromUnitVectors(C3.clone().sub(B3).normalize(), goal.clone().sub(B3).normalize()));
  if (far) pose.s[lower]!.multiplyScalar(Math.min(STRETCH, T.distanceTo(B3) / C3.distanceTo(B3)));
}

/** The end share of a leg's length over which it straightens softly. */
const SOFT = 0.015;
/** The most a lower leg may stretch to reach its planted hoof. */
const STRETCH = 1.1;

/** Turn a node by world rotation q about world point p, written back into its local pose. */
export function turnBone(pose: Pose, parent: number[], w: THREE.Matrix4[], node: number, p: THREE.Vector3, q: THREE.Quaternion): void {
  const m = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)).multiply(w[node]!);
  const local = parent[node]! < 0 ? m : w[parent[node]!]!.clone().invert().multiply(m);
  local.decompose(pose.t[node]!, pose.r[node]!, pose.s[node]!);
}

/** Put a node at a world matrix, given its parent's. */
export function putNode(pose: Pose, parent: number[], w: THREE.Matrix4[], node: number, world: THREE.Matrix4): void {
  const local = parent[node]! < 0 ? world : w[parent[node]!]!.clone().invert().multiply(world);
  local.decompose(pose.t[node]!, pose.r[node]!, pose.s[node]!);
}
