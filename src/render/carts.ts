// M5 (owner's ask): goods go by handcart, or in a crate for a small load. Render-only: the models
// are parts (haulModels.ts) with what the villager really carries in them, held where the baked
// hands are (src/data/villagerHold.ts). The cart's wheels turn with the ground it covers.

import * as THREE from 'three';
import { cartGoods, cartParts, crateGoods, crateParts, GOODS, WHEEL, wheelParts, type Goods } from './haulModels.ts';
import { smoothGeometry, type Part } from './props.ts';

export interface Carts {
  /** A handcart behind a villager standing at `m` (their position, facing and size); `roll`: how far its wheels have turned. */
  cart(m: THREE.Matrix4, goods: Goods, roll: number): void;
  /** A crate in the arms of a villager at `m`. */
  crate(m: THREE.Matrix4, goods: Goods): void;
  /** After the units: draws this frame's. */
  finish(): void;
  setShadows(on: boolean): void;
}

const CAP = 1024;

export function createCarts(scene: THREE.Scene): Carts {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const all: THREE.InstancedMesh[] = [];
  const mk = (parts: Part[], cap = CAP): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(smoothGeometry(parts), mat, cap);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    all.push(mesh);
    return mesh;
  };
  const each = (f: (g: Goods) => Part[]): Record<Goods, THREE.InstancedMesh> => Object.fromEntries(GOODS.map((g) => [g, mk(f(g))])) as Record<Goods, THREE.InstancedMesh>;
  const body = mk(cartParts());
  const wheel = mk(wheelParts(), CAP * 2);
  const inCart = each(cartGoods);
  const box = mk(crateParts());
  const inBox = each(crateGoods);
  const put = (mesh: THREE.InstancedMesh, m: THREE.Matrix4): void => {
    if (mesh.count < mesh.instanceMatrix.count) mesh.setMatrixAt(mesh.count++, m);
  };
  const w = new THREE.Matrix4();
  let fresh = true;
  /** The counts start again with the first one of a frame. */
  const begin = (): void => {
    if (!fresh) return;
    fresh = false;
    for (const mesh of all) mesh.count = 0;
  };
  return {
    cart(m, goods, roll) {
      begin();
      put(body, m);
      put(inCart[goods], m);
      for (const s of [-1, 1]) put(wheel, w.makeRotationX(roll).setPosition(s * WHEEL.x, WHEEL.y, WHEEL.z).premultiply(m));
    },
    crate(m, goods) {
      begin();
      put(box, m);
      put(inBox[goods], m);
    },
    finish() {
      begin();
      fresh = true;
      for (const mesh of all) {
        mesh.visible = mesh.count > 0;
        if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
      }
    },
    setShadows(on) {
      for (const mesh of all) mesh.castShadow = on;
    },
  };
}
