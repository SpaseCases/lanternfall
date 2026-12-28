// 29: what raiders carry off, as seen: the sack on a thief's back, the villager he leads behind him on a rope, sacks
// where they were dropped, and what a camp holds: its captives sitting by the fire, its loot heaped beside them.
// unitView.ts draws the captives' bodies from what `update` returns. Reads the sim, never writes it.

import * as THREE from 'three';
import { PLUNDER, TILE } from '../sim/config.ts';
import type { SimState, Unit } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { groundAt } from './city/terrain.ts';
import { coilParts, lootParts, sackParts } from './haulModels.ts';
import { smoothGeometry, type Part } from './props.ts';

/** A captive as drawn: where, facing where, and doing what. */
export interface Led { id: number; x: number; y: number; z: number; yaw: number; clip: 'walk' | 'idle' | 'sit' | 'cower' }
/** How fast a captive is led (m/s), as good as steady: their feet keep to it. */
export const LED_PACE = 1.45;

export interface PlunderView {
  /** A raider drawn at `pos` this frame; `size` 0: a rider, whose sack hangs behind his saddle. */
  man(u: Unit, pos: THREE.Vector3, yaw: number, size: number): void;
  /** After the units: draws the sacks and ropes and returns the captives to draw. */
  update(s: SimState, dt: number): Led[];
  setShadows(on: boolean): void;
}

/** The rope is held this high on him, and tied this high on them (m). */
const HAND = 0.98, WRIST = 0.92;
/** One heap by a camp's fire for every `each` goods, `most` at the most; `far` m from the fire. */
const HEAP = { each: 15, most: 7, far: 3.6 };
const UP = new THREE.Vector3(0, 1, 0);

export function createPlunderView(scene: THREE.Scene): PlunderView {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mk = (parts: Part[], cap: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(smoothGeometry(parts), mat, cap);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  };
  const loot = mk(lootParts(), 96);
  const heap = mk(sackParts(), 160);
  // One metre along +y, scaled to the rope's length.
  const rope = mk([{ s: 'cyl', x: 0, y: 0, z: 0, w: 0.035, h: 1, d: 0.035, c: 0x9a7d50, n: 5 }], 8);
  const coil = mk(coilParts(), 8);
  const all = [loot, heap, rope, coil];
  const men = new Map<number, { x: number; y: number; z: number; yaw: number }>();
  const drawn = new Map<number, Led & { moving: number }>();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), k = new THREE.Vector3(), dir = new THREE.Vector3();
  const add = (mesh: THREE.InstancedMesh, x: number, y: number, z: number, yaw: number, size: number): void => {
    if (mesh.count < mesh.instanceMatrix.count) mesh.setMatrixAt(mesh.count++, m.compose(p.set(x, y, z), q.setFromAxisAngle(UP, yaw), k.set(size, size, size)));
  };
  let fresh = true;
  const begin = (): void => {
    if (!fresh) return;
    fresh = false;
    men.clear();
    for (const mesh of all) mesh.count = 0;
  };
  return {
    man(u, pos, yaw, size) {
      begin();
      men.set(u.id, { x: pos.x, y: pos.y, z: pos.z, yaw });
      if (u.carry <= 0) return;
      if (size) add(loot, pos.x, pos.y, pos.z, yaw, size);
      else add(heap, pos.x - Math.sin(yaw) * 0.62, pos.y + 1.32, pos.z - Math.cos(yaw) * 0.62, yaw, 0.8);
    },
    update(s, dt) {
      begin();
      fresh = true;
      for (const o of s.plunder.sacks) add(heap, o.x, groundAt(o.x, o.z), o.z, o.id * 2.4, 1);
      for (const h of s.plunder.hoards) {
        const reg = valleyFor(s.seed).regions[h.region];
        if (!reg) continue;
        const n = Math.min(HEAP.most, Math.ceil(Object.values(h.goods).reduce((a, g) => a + g!, 0) / HEAP.each));
        for (let i = 0; i < n; i++) {
          const a = 3.5 + i * 0.32, r = HEAP.far + (i % 2) * 0.7;
          const x = (reg.hx + 0.5) * TILE + Math.sin(a) * r, z = (reg.hy + 0.5) * TILE + Math.cos(a) * r;
          add(heap, x, groundAt(x, z), z, i * 1.9, 1);
        }
      }
      const out: Led[] = [];
      for (const c of s.plunder.captives) {
        const was = drawn.get(c.u.id);
        const man = c.by >= 0 && !c.tied ? men.get(c.by) : undefined;
        const led = { id: c.u.id, x: c.u.x, y: 0, z: c.u.z, yaw: was?.yaw ?? 0, clip: 'idle' as Led['clip'], moving: 0 };
        if (man) {
          // Dragged behind him as he is drawn, never further back than the rope lets them.
          if (was && Math.hypot(was.x - c.u.x, was.z - c.u.z) < 3) (led.x = was.x), (led.z = was.z);
          const dx = man.x - led.x, dz = man.z - led.z, d = Math.hypot(dx, dz);
          if (d > PLUNDER.rope) (led.x = man.x - (dx / d) * PLUNDER.rope), (led.z = man.z - (dz / d) * PLUNDER.rope);
          if (d > 0.05) led.yaw = Math.atan2(dx, dz);
          led.moving = was && dt > 0 ? was.moving + (Math.hypot(led.x - was.x, led.z - was.z) / dt - was.moving) * Math.min(1, dt * 6) : 1;
          if (led.moving > 0.25) led.clip = 'walk';
          led.y = groundAt(led.x, led.z);
          const from = p.set(led.x + Math.sin(led.yaw) * 0.24, led.y + WRIST, led.z + Math.cos(led.yaw) * 0.24).clone();
          dir.set(man.x - Math.sin(man.yaw) * 0.12, man.y + HAND, man.z - Math.cos(man.yaw) * 0.12).sub(from);
          const long = dir.length();
          if (rope.count < rope.instanceMatrix.count) rope.setMatrixAt(rope.count++, m.compose(from, q.setFromUnitVectors(UP, dir.normalize()), k.set(1, long, 1)));
        } else {
          const reg = c.region >= 0 ? valleyFor(s.seed).regions[c.region] : undefined;
          if (reg) (led.yaw = Math.atan2((reg.hx + 0.5) * TILE - led.x, (reg.hy + 0.5) * TILE - led.z)), (led.clip = 'sit');
          led.y = groundAt(led.x, led.z);
          // Tied up where they were caught, till the band leaves.
          if (c.tied) (led.clip = 'cower'), add(coil, led.x, led.y, led.z, led.yaw, 1);
        }
        drawn.set(led.id, led);
        out.push(led);
      }
      for (const id of drawn.keys()) if (!s.plunder.captives.some((c) => c.u.id === id)) drawn.delete(id);
      for (const mesh of all) {
        mesh.visible = mesh.count > 0;
        if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
      }
      return out;
    },
    setShadows(on) {
      for (const mesh of all) mesh.castShadow = on;
    },
  };
}
