// M5 (owner's ask): goods go by handcart, or in a crate for a small load. Render-only: the models
// are parts (haulModels.ts) with what the villager really carries in them, held where the baked
// hands are (src/data/villagerHold.ts). The cart's wheels turn with the ground it covers.

import * as THREE from 'three';
import { bowParts, cartGoods, cartParts, crateGoods, crateParts, GOODS, packParts, WHEEL, wheelParts, type Goods } from './haulModels.ts';
import { smoothGeometry, type Part } from './props.ts';

export interface Carts {
  /** A handcart behind a villager standing at `m` (their position, facing and size); `roll`: how far its wheels have turned. */
  cart(m: THREE.Matrix4, goods: Goods, roll: number): void;
  /** A crate in the arms of a villager at `m`. */
  crate(m: THREE.Matrix4, goods: Goods): void;
  /** 9d: a hunter's bow and quiver on his back, and the meat he brings home there. */
  bow(m: THREE.Matrix4): void;
  pack(m: THREE.Matrix4): void;
  /** 9a: a night watchman's lantern, out on its pole; `light`: where its flame is (world). */
  lantern(m: THREE.Matrix4, light: THREE.Vector3): void;
  /** After the units: draws this frame's. */
  finish(): void;
  setShadows(on: boolean): void;
}

const CAP = 1024;

/** 9a: a pole over the watchman's right shoulder with a lantern hung before him. */
const FLAME = [-0.3, 1.5, 0.92] as const;
const LANTERN: Part[] = [
  { s: 'cyl', x: -0.3, y: 1.42, z: 0.25, w: 0.035, h: 1.4, d: 0.035, c: 0x6a4a2c, n: 5, rx: 1.3 },
  { s: 'box', x: -0.3, y: 1.38, z: 0.92, w: 0.15, h: 0.03, d: 0.15, c: 0x2c2a28 },
  { s: 'box', x: -0.3, y: 1.41, z: 0.92, w: 0.11, h: 0.16, d: 0.11, c: 0xffd27a },
  { s: 'cone', x: -0.3, y: 1.57, z: 0.92, w: 0.2, h: 0.09, d: 0.2, c: 0x2c2a28, n: 4 },
];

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
  const lamp = mk(LANTERN, 8);
  const slung = mk(bowParts(), 64);
  const pack = mk(packParts(), 64);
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
    bow(m) {
      begin();
      put(slung, m);
    },
    pack(m) {
      begin();
      put(pack, m);
    },
    lantern(m, light) {
      begin();
      put(lamp, m);
      light.set(FLAME[0], FLAME[1], FLAME[2]).applyMatrix4(m);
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
