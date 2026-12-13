// Villagers, raiders (with torches at night), test rams and arrows as instanced boxes,
// drawn between the last two sim ticks so motion is smooth at any frame rate.

import * as THREE from 'three';
import type { SimState } from '../sim/types.ts';

export interface UnitView {
  /** Call just before each sim step: remembers where everything was. */
  beforeStep(state: SimState): void;
  update(state: SimState, alpha: number, daylight: number): void;
}

function boxMesh(scene: THREE.Scene, w: number, h: number, d: number, y: number, mat: THREE.Material, cap: number, shadow = true): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(0, y, 0);
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.frustumCulled = false;
  mesh.castShadow = shadow;
  mesh.count = 0;
  scene.add(mesh);
  return mesh;
}

export function createUnitView(scene: THREE.Scene): UnitView {
  const CAP = 1024;
  const villagers = boxMesh(scene, 0.55, 1.45, 0.55, 0.72, new THREE.MeshLambertMaterial({ color: 0xe2cfa4 }), CAP);
  const loads = boxMesh(scene, 0.5, 0.35, 0.5, 1.65, new THREE.MeshLambertMaterial({ color: 0x9a6a3a }), CAP);
  const raiders = boxMesh(scene, 0.65, 1.75, 0.65, 0.87, new THREE.MeshLambertMaterial({ color: 0xa8322a }), CAP);
  const torchMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true });
  const torches = boxMesh(scene, 0.16, 0.55, 0.16, 0, torchMat, CAP, false);
  const rams = boxMesh(scene, 1.4, 1.3, 2.8, 0.65, new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), 64);
  const arrows = boxMesh(scene, 0.07, 0.07, 1.0, 0, new THREE.MeshBasicMaterial({ color: 0x2a2018 }), CAP, false);

  let prev = new Map<number, number[]>();
  /** Last facing per unit, so one that stops (to hit a wall) keeps facing it. */
  const yaws = new Map<number, number>();
  let spare = new Map<number, number[]>();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);

  return {
    beforeStep(state) {
      const next = spare;
      next.clear();
      for (const u of state.units) {
        const a = prev.get(u.id);
        if (a) {
          a[0] = u.x;
          a[1] = u.z;
          next.set(u.id, a);
        } else next.set(u.id, [u.x, u.z]);
      }
      for (const a of state.arrows) next.set(a.id, [a.x, a.z, a.y]);
      spare = prev;
      prev = next;
    },
    update(state, alpha, daylight) {
      let nv = 0;
      let nl = 0;
      let nr = 0;
      let nt = 0;
      let nm = 0;
      const torchesOn = daylight < 0.6;
      for (const u of state.units) {
        if (u.task === 'sheltered') continue;
        const p = prev.get(u.id);
        const px = p ? p[0]! : u.x;
        const pz = p ? p[1]! : u.z;
        const x = px + (u.x - px) * alpha;
        const z = pz + (u.z - pz) * alpha;
        const dx = u.x - px;
        const dz = u.z - pz;
        const moving = dx * dx + dz * dz > 1e-6;
        const bob = moving ? Math.abs(Math.sin((x + z) * 2.2)) * 0.14 : 0;
        const yaw = moving ? Math.atan2(dx, dz) : (yaws.get(u.id) ?? 0);
        if (moving) yaws.set(u.id, yaw);
        q.setFromEuler(e.set(0, yaw, 0));
        pos.set(x, bob, z);
        m.compose(pos, q, one);
        if (u.kind === 'villager') {
          if (nv >= CAP) continue;
          villagers.setMatrixAt(nv++, m);
          if (u.carry > 0) loads.setMatrixAt(nl++, m);
        } else if (u.kind === 'ram') {
          if (nm >= 64) continue;
          pos.set(x, 0, z);
          m.compose(pos, q, one);
          rams.setMatrixAt(nm++, m);
        } else {
          if (nr >= CAP) continue;
          raiders.setMatrixAt(nr++, m);
          if (torchesOn) {
            pos.set(x + Math.cos(yaw) * 0.42, bob + 1.85, z - Math.sin(yaw) * 0.42);
            m.compose(pos, q, one);
            torches.setMatrixAt(nt++, m);
          }
        }
      }
      let na = 0;
      for (const a of state.arrows) {
        if (na >= CAP) break;
        const p = prev.get(a.id);
        const px = p ? p[0]! : a.x;
        const pz = p ? p[1]! : a.z;
        const py = p ? p[2]! : a.y;
        pos.set(px + (a.x - px) * alpha, py + (a.y - py) * alpha, pz + (a.z - pz) * alpha);
        dir.set(a.x - px, a.y - py, a.z - pz);
        if (dir.lengthSq() > 1e-8) q.setFromUnitVectors(Z, dir.normalize());
        m.compose(pos, q, one);
        arrows.setMatrixAt(na++, m);
      }
      villagers.count = nv;
      loads.count = nl;
      raiders.count = nr;
      torches.count = nt;
      arrows.count = na;
      rams.count = nm;
      if (yaws.size > 4 * state.units.length + 64) for (const id of [...yaws.keys()]) if (!prev.has(id)) yaws.delete(id);
      for (const mesh of [villagers, loads, raiders, torches, rams, arrows]) mesh.instanceMatrix.needsUpdate = true;
      torchMat.opacity = Math.min(1, (0.6 - daylight) / 0.3);
    },
  };
}
