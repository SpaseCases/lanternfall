import * as THREE from 'three';
import { veil } from './veil.ts';

// 13: one walk over the scene before each frame, for what three.js would otherwise do the long way:
// - a mesh with no instances still costs a full draw's setup, twice with its shadow: it's put on no layer;
// - a changed instance buffer is sent whole, room for hundreds and all: only the instances in use are;
// - shadows share one material, set up anew whenever instanced and plain meshes take turns: one of each kind instead;
// - a mesh marked `keepInView` is skipped when none of its instances can be seen.
// It also puts the fog of war's veil on anything new. Nothing here changes the picture.

/** The shared shadow materials: plain, instanced, instanced with colours. */
const depths = [0, 1, 2].map(() => new THREE.MeshDepthMaterial());
/** Meshes that were taken off their layer for having no instances. */
const emptied = new WeakMap<THREE.Object3D, number>();
/** Per buffer: the version last looked at, and how many of its instances the card has as they are now. */
const seen = new WeakMap<THREE.InstancedBufferAttribute, { version: number; n: number }>();
/** Metres round a mesh's instances that parts moved by their shader (flags, sails) may reach. */
const REACH = 4;

/** Only the first `n` instances of a buffer waiting to be sent go to the graphics card. Exported for its test. */
export function trim(a: THREE.InstancedBufferAttribute, n: number): void {
  const s = seen.get(a);
  // The first time all of it is sent (three.js makes the buffer).
  if (!s) return void seen.set(a, { version: a.version, n: a.count });
  if (s.version === a.version) {
    if (n <= s.n) return;
    // More are shown than were sent (more grass at a higher quality).
    a.needsUpdate = true;
  }
  s.version = a.version;
  // A builder that sent only a part from the middle on knows what it is doing.
  if (a.updateRanges.length > 1 || (a.updateRanges[0] && a.updateRanges[0].start > 0)) return void (s.n = Math.max(s.n, n));
  // A range still here was never sent (the mesh was out of sight): keep what it covered.
  const want = Math.min(a.array.length, Math.max(a.updateRanges[0]?.count ?? 0, n * a.itemSize));
  a.clearUpdateRanges();
  if (want > 0) a.addUpdateRange(0, want);
  s.n = n;
}

/** Lets a mesh be skipped while none of its instances are in view (its instances' matrices must mark their changes). */
export function keepInView(mesh: THREE.InstancedMesh): void {
  mesh.frustumCulled = true;
  mesh.userData.at = -1;
}

export function leanScene(scene: THREE.Object3D): void {
  scene.traverseVisible(visit);
}

function visit(o: THREE.Object3D): void {
  const mesh = o as THREE.InstancedMesh;
  if (!mesh.isMesh || !mesh.material) return;
  if (Array.isArray(mesh.material)) for (const m of mesh.material) veil(m);
  else veil(mesh.material);
  if (mesh.isInstancedMesh) {
    if (mesh.count === 0) {
      if (mesh.layers.mask !== 0) {
        emptied.set(mesh, mesh.layers.mask);
        mesh.layers.mask = 0;
      }
      return;
    }
    if (mesh.layers.mask === 0) {
      const was = emptied.get(mesh);
      if (was !== undefined) mesh.layers.mask = was;
    }
    if (mesh.userData.at !== undefined) {
      const at = mesh.instanceMatrix.version * 4096 + mesh.count;
      if (mesh.userData.at !== at) {
        mesh.userData.at = at;
        mesh.computeBoundingSphere();
        mesh.boundingSphere!.radius += REACH;
      }
    }
    trim(mesh.instanceMatrix, mesh.count);
    if (mesh.instanceColor) trim(mesh.instanceColor, mesh.count);
  }
  if (mesh.castShadow && !mesh.customDepthMaterial) mesh.customDepthMaterial = depths[!mesh.isInstancedMesh ? 0 : mesh.instanceColor ? 2 : 1]!;
}
