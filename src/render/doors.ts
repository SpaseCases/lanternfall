// 9a: the houses' front doors, opening for whoever goes in or out (villagerLife.ts says how far).
// The model's own door is drawn shut; while one is open, a dark doorway covers it and a leaf stands
// out from it on its hinge. Only open doors are drawn, so a quiet town pays nothing.

import * as THREE from 'three';
import { BUILDINGS, TILE } from '../sim/config.ts';
import type { Building } from '../sim/types.ts';
import { HOMES, MODELS, houseOf, type ModelName } from './city/buildings.ts';
import { box } from './city/kit.ts';
import { smoothGeometry, type Part } from './props.ts';

/** How far a door swings (radians), and how far before it people stand while it opens (m). */
const SWING = 1.75;
const FRONT = 1.25;
/** This open (0 to 1), a door lets people through. */
export const OPEN = 0.8;

export interface DoorPlace {
  /** Before the door, and just inside it. */
  front: [number, number];
  inside: [number, number];
  /** Facing in (radians, 0 = +z), and its floor over the building's own (m). */
  face: number;
  floor: number;
}

const leaves = new Map<ModelName, Part>(HOMES.flat().map((h) => [h, MODELS[h].parts.find((p) => p.door)!]));
const turnOf = (b: Building): number => (b.turn * Math.PI) / 2;

/** A finished house's front door; null for everything else (people slip in at the wall). */
export function doorOf(b: Building | undefined): DoorPlace | null {
  if (!b || b.kind !== 'house' || b.work > 0) return null;
  const p = leaves.get(houseOf(b.id, b.grade))!;
  const half = (BUILDINGS.house.size * TILE) / 2;
  const [c, s] = [Math.cos(turnOf(b)), Math.sin(turnOf(b))];
  const place = (z: number): [number, number] => [b.x * TILE + half + p.x * c + z * s, b.y * TILE + half - p.x * s + z * c];
  return { front: place(Math.max(half + 0.15, p.z + FRONT)), inside: place(p.z - 0.45), face: turnOf(b) + Math.PI, floor: p.y };
}

export interface Doors {
  /** Draws the open ones. `open`: how far (0 to 1) by building id; `floorAt`: the height a building stands at. */
  update(open: ReadonlyMap<number, number>, byId: ReadonlyMap<number, Building>, floorAt: (b: Building) => number, daylight: number): void;
}

export function createDoors(scene: THREE.Scene, cap = 128): Doors {
  const { w, h } = leaves.get(HOMES[0]![0]!)!;
  const leafParts = [
    box(w / 2, 0.01, 0, w, h - 0.02, 0.05, 0xffffff),
    ...[0.2, 0.39, 0.58].map((x) => box(x, 0.02, 0, 0.02, h - 0.04, 0.056, 0xa8a8a8)),
    ...[0.28, 1.06].map((y) => box(0.33, y, 0, 0.6, 0.055, 0.066, 0x6a6a6a)),
  ];
  const dark = new THREE.MeshLambertMaterial({ color: 0x120c08, emissive: 0xffa050, emissiveIntensity: 0 });
  const make = (g: THREE.BufferGeometry, m: THREE.Material): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(g, m, cap);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  };
  const leaf = make(smoothGeometry(leafParts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  const hole = make(smoothGeometry([box(0, 0.005, 0, w - 0.01, h - 0.01, 0.012, 0xffffff)]), dark);
  leaf.castShadow = true;
  const base = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const t = new THREE.Matrix4();
  const tint = new THREE.Color();
  return {
    update(open, byId, floorAt, daylight) {
      let n = 0;
      for (const [id, o] of open) {
        const b = byId.get(id);
        if (!b || o <= 0.01 || n >= cap || !doorOf(b)) continue;
        const p = leaves.get(houseOf(id, b!.grade))!;
        const half = (BUILDINGS.house.size * TILE) / 2;
        base.makeRotationY(turnOf(b)).setPosition(b.x * TILE + half, floorAt(b), b.y * TILE + half);
        hole.setMatrixAt(n, m.copy(base).multiply(t.makeTranslation(p.x, p.y, p.z + p.d / 2 + 0.036)));
        const ease = o * o * (3 - 2 * o);
        m.copy(base).multiply(t.makeTranslation(p.x - w / 2, p.y, p.z + p.d / 2 + 0.07));
        leaf.setMatrixAt(n, m.multiply(t.makeRotationY(-SWING * ease)));
        leaf.setColorAt(n, tint.set(p.c));
        n++;
      }
      dark.emissiveIntensity = 0.55 * Math.min(1, Math.max(0, (0.62 - daylight) / 0.3));
      for (const mesh of [leaf, hole]) {
        mesh.count = n;
        mesh.visible = n > 0;
        if (n) mesh.instanceMatrix.needsUpdate = true;
      }
      if (n) leaf.instanceColor!.needsUpdate = true;
    },
  };
}
