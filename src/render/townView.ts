// Buildings from parts (src/render/props.ts), low-poly or voxel: one InstancedMesh per
// kind, so the whole town is a handful of draw calls. Damage darkens a building toward
// charred red. Lanterns on the keep, towers and gates light up at night.

import * as THREE from 'three';
import { BUILDINGS, TILE, type BuildingKind } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';
import { BUILDING_PARTS, buildGeometry, type Kit } from './props.ts';

/** Lantern height per kind (top of the model). */
const HEIGHT: Record<BuildingKind, number> = { keep: 6.8, house: 3, woodcutter: 2.4, quarry: 1.2, wall: 3.2, gate: 3.8, tower: 7.0 };

const KINDS = Object.keys(BUILDING_PARTS) as BuildingKind[];
const CHARRED = new THREE.Color(0x3a140c);

export interface TownView {
  update(state: SimState, daylight: number): void;
  setKit(kit: Kit): void;
  /** Night glow points (lanterns), world positions, read by the glow layer. */
  lanternPoints: THREE.Vector3[];
}

export function createTownView(scene: THREE.Scene, startKit: Kit = 'smooth'): TownView {
  let kit = startKit;
  const geos = new Map<BuildingKind, THREE.BufferGeometry>();
  const geoFor = (k: BuildingKind): THREE.BufferGeometry => {
    let g = geos.get(k);
    if (!g) {
      g = buildGeometry(BUILDING_PARTS[k], kit);
      geos.set(k, g);
    }
    return g;
  };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const meshes = new Map<BuildingKind, THREE.InstancedMesh>();
  const base = new Map<BuildingKind, THREE.Color>();
  const capacity = new Map<BuildingKind, number>();

  const makeMesh = (kind: BuildingKind, cap: number): THREE.InstancedMesh => {
    const old = meshes.get(kind);
    if (old) {
      scene.remove(old);
      old.dispose();
    }
    const mesh = new THREE.InstancedMesh(geoFor(kind), material, cap);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.setColorAt(0, new THREE.Color(0xffffff));
    scene.add(mesh);
    meshes.set(kind, mesh);
    capacity.set(kind, cap);
    return mesh;
  };
  for (const k of KINDS) {
    base.set(k, new THREE.Color(0xffffff));
    makeMesh(k, k === 'wall' ? 512 : 64);
  }

  const lanternGeo = new THREE.BoxGeometry(0.3, 0.4, 0.3);
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 1 });
  const lanterns = new THREE.InstancedMesh(lanternGeo, lanternMat, 512);
  lanterns.frustumCulled = false;
  lanterns.count = 0;
  scene.add(lanterns);

  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  let lastRev = -1;
  let lastState: SimState | null = null;

  const lanternPoints: THREE.Vector3[] = [];
  const lanternAt = (x: number, y: number, z: number): void => {
    m.makeTranslation(x, y, z);
    lanterns.setMatrixAt(lantern, m);
    (lanternPoints[lantern] ??= new THREE.Vector3()).set(x, y, z);
    lantern++;
  };
  let lantern = 0;

  return {
    lanternPoints,
    setKit(next) {
      if (next === kit) return;
      kit = next;
      for (const g of geos.values()) g.dispose();
      geos.clear();
      for (const k of KINDS) meshes.get(k)!.geometry = geoFor(k);
    },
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
      lantern = 0;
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
          const h = HEIGHT[b.kind];
          if (b.kind === 'keep') {
            for (const [ox, oz] of [[-1.6, 2.6], [1.6, 2.6], [-1.6, -2.6], [1.6, -2.6]] as const) lanternAt(cx + ox, 3.2, cz + oz);
          } else if (b.kind === 'tower') {
            lanternAt(cx, h, cz);
          } else if (b.kind === 'gate') {
            lanternAt(cx - 0.8, h + 0.25, cz + 0.6);
            lanternAt(cx + 0.8, h + 0.25, cz + 0.6);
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
      lanternPoints.length = lantern;
      lanterns.instanceMatrix.needsUpdate = true;
      lanternMat.opacity = Math.min(1, (0.7 - daylight) / 0.4);
    },
  };
}
