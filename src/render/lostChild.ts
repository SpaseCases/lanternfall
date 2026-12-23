// 9t: the lost child: the ring of woods to search, seen from above, and the child in it. The ring isn't
// centred on the child, so the general has to look. The child is a villager's body at two thirds.

import * as THREE from 'three';
import { GRID } from '../sim/config.ts';
import { tileCentre } from '../sim/grid.ts';
import { hash2 } from '../sim/rng.ts';
import type { SimState } from '../sim/types.ts';
import { groundAt } from './city/terrain.ts';
import type { UnitView } from './unitView.ts';

const RING = 16; // m
const OFF = 9; // the most its middle is off the child
const SIDES = 72;

export interface LostChildView {
  update(s: SimState, firstPerson: boolean, units: UnitView): void;
}

export function createLostChildView(scene: THREE.Scene): LostChildView {
  let ring: THREE.Mesh | null = null;
  let at = -1;
  let seed = -1;
  /** A band of ground 0.7 m wide, draped over the land. */
  const lay = (s: SimState, t: number): void => {
    const a0 = hash2(s.seed, t) * Math.PI * 2;
    const off = OFF * (0.4 + 0.6 * hash2(t, s.seed));
    const cx = tileCentre(t % GRID) + Math.sin(a0) * off;
    const cz = tileCentre(Math.floor(t / GRID)) + Math.cos(a0) * off;
    const pos = new Float32Array((SIDES + 1) * 6);
    const index: number[] = [];
    for (let i = 0; i <= SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      [RING, RING + 0.7].forEach((r, k) => {
        const x = cx + Math.sin(a) * r;
        const z = cz + Math.cos(a) * r;
        pos.set([x, groundAt(x, z) + 0.35, z], (i * 2 + k) * 3);
      });
      if (i < SIDES) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    ring ??= new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffd682, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
    ring.geometry.dispose();
    ring.geometry = new THREE.BufferGeometry();
    ring.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    ring.geometry.setIndex(index);
    ring.renderOrder = 5;
    scene.add(ring);
  };
  return {
    // After caravanView, which empties `units.train` each frame.
    update(s, firstPerson, units) {
      const c = s.town.child;
      if (c && (c.t !== at || s.seed !== seed)) lay(s, c.t);
      at = c ? c.t : -1;
      seed = s.seed;
      if (ring) ring.visible = c !== null && !firstPerson;
      if (c) units.train.push({ kind: 'villager', x: tileCentre(c.t % GRID), z: tileCentre(Math.floor(c.t / GRID)), yaw: hash2(c.t, 3) * 6.28, clip: 'idle', size: 0.66 });
    },
  };
}
