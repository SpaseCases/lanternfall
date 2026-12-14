// M7, render-only: a banner over each squad, a ring under the chosen one, where
// it's heading, and the spot under the mouse while an order waits for a click.

import * as THREE from 'three';
import type { SquadType } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';
import { groundAt } from './city/terrain.ts';

const FLAG: Record<SquadType, number> = { spear: 0x2f5d8a, sword: 0x8c1e1e, archer: 0x3d6b2f };

export interface SquadMarks {
  group: THREE.Group;
  update(s: SimState, ui: { selected: number | null; cursor: [number, number] | null }, dt: number): void;
}

export function createSquadMarks(scene: THREE.Scene): SquadMarks {
  const group = new THREE.Group();
  scene.add(group);
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 3.4, 5).translate(0, 1.7, 0);
  const flagGeo = new THREE.PlaneGeometry(0.9, 0.6).translate(0.45, 2.95, 0);
  const capGeo = new THREE.ConeGeometry(0.09, 0.22, 5).translate(0, 3.5, 0);
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x4b3622 });
  const capMat = new THREE.MeshLambertMaterial({ color: 0xd2ab48 });
  const flagMats = new Map<SquadType, THREE.MeshLambertMaterial>();
  for (const [t, c] of Object.entries(FLAG) as [SquadType, number][]) flagMats.set(t, new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const goalMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2), ringMat);
  const goal = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.7, 24).rotateX(-Math.PI / 2), goalMat);
  const cursor = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.8, 24).rotateX(-Math.PI / 2), goalMat);
  for (const m of [ring, goal, cursor]) {
    m.renderOrder = 2;
    m.visible = false;
    group.add(m);
  }
  const banners = new Map<number, { g: THREE.Group; flag: THREE.Mesh; x: number; z: number; yaw: number }>();
  let time = 0;

  return {
    group,
    update(s, ui, dt) {
      time += dt;
      const live = new Set<number>();
      // Where each squad's men stand (centre and spread), for the banner and the ring.
      const sum = new Map<number, [number, number, number, number]>();
      for (const u of s.units) {
        if (u.kind !== 'soldier' || u.hp <= 0) continue;
        const a = sum.get(u.squad) ?? [0, 0, 0, 0];
        a[0] += u.x;
        a[1] += u.z;
        a[2]++;
        sum.set(u.squad, a);
      }
      for (const u of s.units) {
        if (u.kind !== 'soldier' || u.hp <= 0) continue;
        const a = sum.get(u.squad)!;
        a[3] = Math.max(a[3], Math.hypot(u.x - a[0] / a[2], u.z - a[1] / a[2]));
      }
      for (const q of s.squads) {
        const a = sum.get(q.id);
        if (!a) continue;
        live.add(q.id);
        const cx = a[0] / a[2];
        const cz = a[1] / a[2];
        let b = banners.get(q.id);
        if (!b) {
          const g = new THREE.Group();
          const flag = new THREE.Mesh(flagGeo, flagMats.get(q.type)!);
          g.add(new THREE.Mesh(poleGeo, poleMat), flag, new THREE.Mesh(capGeo, capMat));
          group.add(g);
          b = { g, flag, x: cx, z: cz, yaw: Math.atan2(q.fx, q.fz) };
          banners.set(q.id, b);
        }
        // Eased toward the men's middle; the flag streams back from the way they face.
        const k = Math.min(1, dt * 4);
        b.x += (cx - b.x) * k;
        b.z += (cz - b.z) * k;
        const want = Math.atan2(q.fx, q.fz);
        let d = want - b.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        b.yaw += d * k;
        b.g.position.set(b.x, groundAt(b.x, b.z), b.z);
        b.g.rotation.y = b.yaw + Math.PI / 2;
        b.flag.rotation.y = Math.sin(time * 2.3 + q.id) * 0.25;
        b.flag.scale.y = q.state === 'broken' ? 0.4 : 1;
        if (q.id === ui.selected) {
          const r = Math.max(2, a[3] + 1);
          ring.visible = true;
          ring.scale.set(r, 1, r);
          ring.position.set(b.x, groundAt(b.x, b.z) + 0.05, b.z);
          const far = Math.hypot(q.gx - cx, q.gz - cz) > 2.5;
          goal.visible = far;
          if (far) goal.position.set(q.gx, groundAt(q.gx, q.gz) + 0.05, q.gz);
        }
      }
      if (ui.selected === null || !live.has(ui.selected)) ring.visible = goal.visible = false;
      for (const [id, b] of banners)
        if (!live.has(id)) {
          group.remove(b.g);
          banners.delete(id);
        }
      cursor.visible = !!ui.cursor;
      if (ui.cursor) {
        const [x, z] = ui.cursor;
        cursor.position.set(x, groundAt(x, z) + 0.05, z);
        cursor.scale.setScalar(1 + Math.sin(time * 6) * 0.1);
      }
    },
  };
}
