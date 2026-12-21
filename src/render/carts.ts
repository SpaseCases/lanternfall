// M5 (owner's ask): goods go by handcart. Render-only: a villager carrying a full load (a
// harvest, a pantry or firewood run, HAUL_LOAD or more) pulls a small cart behind them; a
// smaller load is the box on their back, as before. The sim's haulers already prefer roads, so
// the carts keep to the roads. The cart sits a step behind the villager, turned with them.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HAUL_LOAD } from '../sim/config.ts';
import { SHAFT } from '../data/villagerHold.ts';

export interface Carts {
  /** Draw a cart for a villager standing at `m` (their position and facing) carrying `carry`; false if it's too small a load. */
  add(m: THREE.Matrix4, carry: number): boolean;
  /** After the units: how many were drawn this frame. */
  finish(): void;
  setShadows(on: boolean): void;
}

const CAP = 1024;

export function createCarts(scene: THREE.Scene): Carts {
  // Local frame: the villager faces +z; the cart's bed sits behind (-z), shafts reach their hands.
  const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const shaft = (s: number): THREE.BufferGeometry =>
    new THREE.BoxGeometry(0.05, 0.05, 1.04).rotateX(-Math.atan(SHAFT.slope)).translate(s * SHAFT.x, SHAFT.y - 0.35 * SHAFT.slope, SHAFT.z - 0.35);
  const body = mergeGeometries([
    box(0.95, 0.12, 1.1, 0, 0.55, -1.25), // bed
    box(0.06, 0.28, 1.1, -0.45, 0.72, -1.25), // sides
    box(0.06, 0.28, 1.1, 0.45, 0.72, -1.25),
    box(0.95, 0.28, 0.06, 0, 0.72, -1.78), // back board
    shaft(-1), // from the bed up to the hands (tools/people/rig.ts closes them there)
    shaft(1),
  ])!;
  const load = box(0.8, 0.46, 0.9, 0, 0.84, -1.25); // stands on the bed (it hung 19 cm over it)
  const wheel = mergeGeometries([
    new THREE.CylinderGeometry(0.38, 0.38, 0.08, 10).rotateZ(Math.PI / 2).translate(-0.53, 0.38, -1.25),
    new THREE.CylinderGeometry(0.38, 0.38, 0.08, 10).rotateZ(Math.PI / 2).translate(0.53, 0.38, -1.25),
  ])!;
  const mk = (g: THREE.BufferGeometry, color: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color }), CAP);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  const meshes = [mk(body, 0x8a5f36), mk(wheel, 0x3e2c1c), mk(load, 0xb58a52)];
  let n = 0;
  return {
    add(m, carry) {
      if (carry < HAUL_LOAD) return false;
      if (n >= CAP) return true;
      for (const mesh of meshes) mesh.setMatrixAt(n, m);
      n++;
      return true;
    },
    finish() {
      for (const mesh of meshes) {
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
      }
      n = 0;
    },
    setShadows(on) {
      for (const mesh of meshes) mesh.castShadow = on;
    },
  };
}
