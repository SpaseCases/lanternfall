// 9a: front doors (11: every building's that has one), opening for whoever goes in or out (villagerLife.ts says how far).
// The model's own door is drawn shut; while one is open, a dark doorway covers it and a leaf stands
// out from it on its hinge. Only open doors are drawn, so a quiet town pays nothing.

import * as THREE from 'three';
import { BUILDINGS, TILE } from '../sim/config.ts';
import type { Building } from '../sim/types.ts';
import { HOMES, MODELS, SEAT_MODELS, modelOf, type ModelName } from './city/buildings.ts';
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
  /** Between the two, clear of what stands about the yard (11). */
  bend: [number, number];
  /** Facing in (radians, 0 = +z), and its floor over the building's own (m). */
  face: number;
  floor: number;
}

/** Doors that are for the animals: people go in at the wall. */
const PENS = new Set<Building['kind']>(['byre', 'stable']);
interface Way { leaf: Part; front: [number, number]; bend: [number, number]; proud: number }
const ways = new Map<string, Way | null>();
const turnOf = (b: Building): number => (b.kind === 'keep' ? 0 : (b.turn * Math.PI) / 2);
const halfOf = (b: Building): number => (BUILDINGS[b.kind].size * TILE) / 2;

/** 13: the parts that can stand in the way (not the wall itself), with their reach along x and z worked out once: this ran for 55 ms on a slow Mac. */
interface Block { x: number; z: number; y: number; top: number; rx: number; rz: number }
const blocksOf = (parts: readonly Part[], leaf: Part): Block[] => parts.filter((q) => !(q.door || q.skin || q.v || q.rx || q.rz || q.z < leaf.z)).map((q) => {
  const c = Math.abs(Math.cos(q.ry ?? 0)), s = Math.abs(Math.sin(q.ry ?? 0));
  return { x: q.x, z: q.z, y: q.y, top: q.y + q.h, rx: (q.w * c + q.d * s) / 2 + 0.14, rz: (q.d * c + q.w * s) / 2 + 0.1 };
});
/** What stands in somebody's way at (x, z) in a model, their feet `y` up: not a sill, not a lintel. */
const blocks = (parts: readonly Block[], x: number, z: number, y: number): boolean => {
  for (const q of parts) if (Math.abs(q.x - x) < q.rx && Math.abs(q.z - z) < q.rz && q.y <= y + 1.25 && q.top >= y + 0.3) return true;
  return false;
};

/** 11: the shortest clear way from a model's front edge to its door, with one bend in it; null if its yard is too full for one. */
export function wayIn(name: ModelName, half: number): Way | null {
  const known = ways.get(name);
  if (known !== undefined) return known;
  const parts = MODELS[name].parts, leaf = parts.find((p) => p.door);
  let best: Way | null = null;
  if (leaf) {
    const near = parts.filter((q) => Math.abs(q.x - leaf.x) < 3 + q.w / 2 && q.z + (q.d + q.w) / 2 > leaf.z);
    const way = blocksOf(near, leaf);
    const z0 = Math.max(half + 0.15, leaf.z + FRONT), z1 = leaf.z + 0.45, deep = z0 - z1;
    const clear = (ax: number, az: number, bx: number, bz: number): boolean => {
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.08);
      for (let k = 0; k <= n; k++) {
        const z = az + ((bz - az) * k) / n;
        if (blocks(way, ax + ((bx - ax) * k) / n, z, leaf.y * Math.min(1, 1.6 * (1 - (z - z1) / deep)))) return false;
      }
      return true;
    };
    const proud = near.reduce((m, q) => (q !== leaf && !q.rx && !q.rz && Math.abs(q.x - leaf.x) < leaf.w / 2 && q.y > leaf.y - 0.05 && q.y + q.h < leaf.y + leaf.h + 0.05 && q.z < leaf.z + 0.2 ? Math.max(m, q.z + q.d / 2 - leaf.z - leaf.d / 2) : m), 0);
    let least = Infinity;
    for (const fz of [0.75, 0.5, 0.25]) for (const ex of SIDE) for (const dx of SIDE) {
      const ez = z1 + deep * (1 - fz), long = Math.hypot(dx - ex, z0 - ez) + Math.hypot(ex, ez - z1);
      if (long >= least - 1e-6 || Math.abs(leaf.x + dx) > half - 0.2 || !clear(leaf.x + ex, ez, leaf.x, z1) || !clear(leaf.x + dx, z0, leaf.x + ex, ez)) continue;
      least = long;
      best = { leaf, front: [leaf.x + dx, z0], bend: [leaf.x + ex, ez], proud };
    }
  }
  ways.set(name, best);
  return best;
}
const SIDE = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5];

/** The model a building shows its door on. */
const shown = (b: Building): ModelName => (b.kind === 'keep' ? SEAT_MODELS[Math.max(0, Math.min(3, b.grade))]! : modelOf(b));
const wayOf = (b: Building | undefined): Way | null => (!b || b.work > 0 || PENS.has(b.kind) || !MODELS[shown(b)] ? null : wayIn(shown(b), halfOf(b)));

/** A finished building's front door (11: the main building's and the work huts' too); null for one without (people slip in at the wall). */
export function doorOf(b: Building | undefined): DoorPlace | null {
  const w = wayOf(b);
  if (!b || !w) return null;
  const half = halfOf(b), c = Math.cos(turnOf(b)), s = Math.sin(turnOf(b));
  const place = ([x, z]: [number, number]): [number, number] => [b.x * TILE + half + x * c + z * s, b.y * TILE + half - x * s + z * c];
  return { front: place(w.front), bend: place(w.bend), inside: place([w.leaf.x, w.leaf.z - 0.45]), face: turnOf(b) + Math.PI, floor: w.leaf.y };
}

export interface Doors {
  /** Draws the open ones. `open`: how far (0 to 1) by building id; `floorAt`: the height a building stands at. */
  update(open: ReadonlyMap<number, number>, byId: ReadonlyMap<number, Building>, floorAt: (b: Building) => number, daylight: number): void;
}

export function createDoors(scene: THREE.Scene, cap = 128): Doors {
  const { w, h } = MODELS[HOMES[0]![0]!].parts.find((p) => p.door)!;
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
        const b = byId.get(id), way = wayOf(b);
        if (!b || !way || o <= 0.01 || n + 1 >= cap) continue;
        const p = way.leaf, half = halfOf(b), out = p.z + p.d / 2 + Math.max(0, way.proud - 0.02);
        base.makeRotationY(turnOf(b)).setPosition(b.x * TILE + half, floorAt(b), b.y * TILE + half);
        const ease = o * o * (3 - 2 * o);
        // 11: a wide door is a pair of leaves, one hung on each side.
        const pair = p.w > 1.1, one = pair ? p.w / 2 : p.w;
        for (const side of pair ? [-1, 1] : [-1]) {
          m.copy(base).multiply(t.makeTranslation(p.x + (pair ? (side * one) / 2 : 0), p.y, out + 0.036));
          hole.setMatrixAt(n, m.multiply(t.makeScale(one / w, p.h / h, 1)));
          m.copy(base).multiply(t.makeTranslation(p.x + (side * p.w) / 2, p.y, out + 0.07));
          m.multiply(t.makeRotationY(side < 0 ? -SWING * ease : Math.PI + SWING * ease));
          leaf.setMatrixAt(n, m.multiply(t.makeScale(one / w, p.h / h, 1)));
          leaf.setColorAt(n, tint.set(p.c));
          n++;
        }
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
