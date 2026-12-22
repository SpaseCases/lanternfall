// The town's hearth, where idle villagers sit, warm their hands and talk (villagerLife.ts says
// where): a ring of stones, burning logs and a pot on a tripod. Parts as data, so the pictures
// without a browser and the asset viewer build it too; the flame is its own, to flicker.
import { smoothGeometry, type Part } from './props.ts';
import * as THREE from 'three';
import { hearthFlame, hearthParts } from './haulModels.ts';

/** How high the light sits. */
const GLOW = 0.55;

export interface HearthView {
  /** `at`: where (null: none), `y` the ground there, `t` seconds. */
  update(at: { x: number; z: number } | null, y: number, t: number): void;
  setShadows(on: boolean): void;
  /** Its light's place, for the night lights. */
  light: THREE.Vector3;
}

export function createHearth(scene: THREE.Scene): HearthView {
  const mesh = (parts: Part[], mat: THREE.Material): THREE.Mesh => {
    const m = new THREE.Mesh(smoothGeometry(parts), mat);
    m.visible = false;
    scene.add(m);
    return m;
  };
  const stones = mesh(hearthParts(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  stones.castShadow = stones.receiveShadow = true;
  const flame = mesh(hearthFlame(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  const light = new THREE.Vector3();
  return {
    light,
    update(at, y, t) {
      stones.visible = flame.visible = !!at;
      if (!at) return;
      stones.position.set(at.x, y, at.z);
      flame.position.set(at.x, y + 0.08, at.z);
      const f = 1 + 0.12 * Math.sin(t * 9.1) + 0.08 * Math.sin(t * 14.7 + 1);
      flame.scale.set(1 + 0.06 * Math.sin(t * 11.3), f, 1 + 0.06 * Math.cos(t * 10.1));
      flame.rotation.y = 0.25 * Math.sin(t * 2.3);
      light.set(at.x, y + GLOW, at.z);
    },
    setShadows(on) {
      stones.castShadow = on;
    },
  };
}
