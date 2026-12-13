// Buildings as grey boxes: one InstancedMesh per kind, so the whole town is
// a handful of draw calls. Damage darkens a building toward charred red.
// Lanterns on the keep, towers and gates light up at night.

import * as THREE from 'three';
import { BUILDINGS, TILE, type BuildingKind } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';

interface Look {
  width: number;
  height: number;
  color: number;
}

const LOOKS: Record<BuildingKind, Look> = {
  keep: { width: 5.6, height: 8, color: 0x8d929c },
  house: { width: 3.4, height: 3, color: 0xc9a46b },
  woodcutter: { width: 3.4, height: 2.4, color: 0x7a5530 },
  quarry: { width: 3.6, height: 1.2, color: 0xa3a3a3 },
  wall: { width: 2, height: 3.2, color: 0x8b6a45 },
  gate: { width: 2, height: 3.8, color: 0x4f3420 },
  tower: { width: 1.8, height: 7.5, color: 0x6e5a44 },
};

const KINDS = Object.keys(LOOKS) as BuildingKind[];
const CHARRED = new THREE.Color(0x3a140c);

export interface TownView {
  update(state: SimState, daylight: number): void;
}

export function createTownView(scene: THREE.Scene): TownView {
  const meshes = new Map<BuildingKind, THREE.InstancedMesh>();
  const base = new Map<BuildingKind, THREE.Color>();
  const capacity = new Map<BuildingKind, number>();

  const makeMesh = (kind: BuildingKind, cap: number): THREE.InstancedMesh => {
    const old = meshes.get(kind);
    if (old) {
      scene.remove(old);
      old.dispose();
    }
    const look = LOOKS[kind];
    const geo = new THREE.BoxGeometry(look.width, look.height, look.width);
    geo.translate(0, look.height / 2, 0);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), cap);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.setColorAt(0, new THREE.Color(look.color));
    scene.add(mesh);
    meshes.set(kind, mesh);
    capacity.set(kind, cap);
    return mesh;
  };
  for (const k of KINDS) {
    base.set(k, new THREE.Color(LOOKS[k].color));
    makeMesh(k, k === 'wall' ? 512 : 64);
  }

  const lanternGeo = new THREE.BoxGeometry(0.4, 0.5, 0.4);
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 1 });
  const lanterns = new THREE.InstancedMesh(lanternGeo, lanternMat, 512);
  lanterns.frustumCulled = false;
  lanterns.count = 0;
  scene.add(lanterns);

  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  let lastRev = -1;
  let lastState: SimState | null = null;

  return {
    update(state, daylight) {
      const rebuild = state !== lastState || state.gridRev !== lastRev;
      lastState = state;
      lastRev = state.gridRev;
      const counts = new Map<BuildingKind, number>();
      for (const b of state.buildings) counts.set(b.kind, (counts.get(b.kind) ?? 0) + 1);
      if (rebuild) {
        for (const k of KINDS) {
          const need = counts.get(k) ?? 0;
          if (need > capacity.get(k)!) makeMesh(k, Math.max(need, capacity.get(k)! * 2));
        }
      }
      const idx = new Map<BuildingKind, number>();
      let lantern = 0;
      for (const b of state.buildings) {
        const mesh = meshes.get(b.kind)!;
        const i = idx.get(b.kind) ?? 0;
        idx.set(b.kind, i + 1);
        const size = BUILDINGS[b.kind].size * TILE;
        const cx = b.x * TILE + size / 2;
        const cz = b.y * TILE + size / 2;
        if (rebuild) {
          m.makeTranslation(cx, 0, cz);
          mesh.setMatrixAt(i, m);
        }
        const hpFrac = b.hp / BUILDINGS[b.kind].hp;
        c.copy(base.get(b.kind)!).lerp(CHARRED, Math.min(1, (1 - hpFrac) * 0.9));
        mesh.setColorAt(i, c);
        // Lanterns: keep corners, tower tops, both sides of a gate.
        if (daylight < 0.7 && lantern < 508) {
          const h = LOOKS[b.kind].height;
          if (b.kind === 'keep') {
            for (const [ox, oz] of [[-2.9, -2.9], [2.9, -2.9], [-2.9, 2.9], [2.9, 2.9]] as const) {
              m.makeTranslation(cx + ox, h + 0.3, cz + oz);
              lanterns.setMatrixAt(lantern++, m);
            }
          } else if (b.kind === 'tower') {
            m.makeTranslation(cx, h + 0.3, cz);
            lanterns.setMatrixAt(lantern++, m);
          } else if (b.kind === 'gate') {
            m.makeTranslation(cx - 0.8, h + 0.25, cz);
            lanterns.setMatrixAt(lantern++, m);
            m.makeTranslation(cx + 0.8, h + 0.25, cz);
            lanterns.setMatrixAt(lantern++, m);
          }
        }
      }
      for (const k of KINDS) {
        const mesh = meshes.get(k)!;
        mesh.count = idx.get(k) ?? 0;
        if (rebuild) mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      lanterns.count = lantern;
      lanterns.instanceMatrix.needsUpdate = true;
      lanternMat.opacity = Math.min(1, (0.7 - daylight) / 0.4);
    },
  };
}
