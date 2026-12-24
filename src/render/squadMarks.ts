// M7, render-only: a banner over each squad, where a chosen one
// is heading, and the spot under the mouse while an order waits for a click.
// 9v: a small circle under every man of the chosen squads (the owner's ask; until then one ring round
// each squad): orders still go to whole squads. 7d: a goal for every chosen squad, and a dot for each man's place while a line is laid.

import * as THREE from 'three';
import type { SquadType } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';
import { heightOf } from '../sim/walks.ts';
import { crested } from './crest.ts';
import { smoothGeometry } from './props.ts';
import { box, C } from './city/kit.ts';
import { groundAt } from './city/terrain.ts';

/** 9j: every squad flies the town's crest; a streamer over it says what kind of men they are. */
const FLAG: Record<SquadType, number> = { pike: 0x2f5d8a, knight: 0x8c1e1e, archer: 0x3d6b2f, cavalry: 0xb58a2a };

export interface SquadMarks {
  group: THREE.Group;
  update(s: SimState, ui: { selected: readonly number[]; cursor: [number, number] | null; dots: readonly number[] | null; /** Where a man is drawn now (metres), or null. */ drawn(id: number): readonly [number, number] | null }, dt: number): void;
}

export function createSquadMarks(scene: THREE.Scene): SquadMarks {
  const group = new THREE.Group();
  scene.add(group);
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 3.4, 5).translate(0, 1.7, 0);
  const flagGeo = smoothGeometry([{ ...box(0.6, 2.35, 0, 1.2, 0.8, 0.03, C.BANNER), arms: 'flag' }]);
  const flagMat = crested(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const streamGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 3.38, 0, 0, 3.18, 0, 1.15, 3.28, 0], 3));
  streamGeo.computeVertexNormals();
  const capGeo = new THREE.ConeGeometry(0.09, 0.22, 5).translate(0, 3.5, 0);
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x4b3622 });
  const capMat = new THREE.MeshLambertMaterial({ color: 0xd2ab48 });
  const streamMats = new Map<SquadType, THREE.MeshLambertMaterial>();
  for (const [t, c] of Object.entries(FLAG) as [SquadType, number][]) streamMats.set(t, new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const goalMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  /** Radius of the circle under a man on foot, and × for a horseman (m). */
  const FOOT_R = 0.52;
  const HORSE = 2.3;
  const goalGeo = new THREE.RingGeometry(0.5, 0.7, 24).rotateX(-Math.PI / 2);
  const cursor = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.8, 24).rotateX(-Math.PI / 2), goalMat);
  cursor.renderOrder = 2;
  cursor.visible = false;
  group.add(cursor);
  // One goal mark per chosen squad, made as needed.
  const goals: THREE.Mesh[] = [];
  const mark = (pool: THREE.Mesh[], i: number, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
    let m = pool[i];
    if (!m) {
      m = new THREE.Mesh(geo, mat);
      m.renderOrder = 2;
      group.add(m);
      pool[i] = m;
    }
    m.visible = true;
    return m;
  };
  // 7d: the men's places while a line is laid, one small disc each.
  const DOTS = 400;
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.3, 10).rotateX(-Math.PI / 2), dotMat, DOTS);
  dots.renderOrder = 3;
  dots.frustumCulled = false;
  dots.count = 0;
  group.add(dots);
  // 9v: the chosen men's circles, all in one draw; room is made as needed.
  const ringGeo = new THREE.RingGeometry(FOOT_R - 0.09, FOOT_R, 20).rotateX(-Math.PI / 2);
  let rings = new THREE.InstancedMesh(ringGeo, ringMat, 128);
  const ringRoom = (n: number): void => {
    if (n <= rings.instanceMatrix.count) return;
    group.remove(rings);
    rings.dispose();
    rings = new THREE.InstancedMesh(ringGeo, ringMat, n * 2);
    addRings();
  };
  const addRings = (): void => {
    rings.renderOrder = 2;
    rings.frustumCulled = false;
    rings.count = 0;
    group.add(rings);
  };
  addRings();
  const m4 = new THREE.Matrix4();
  const banners = new Map<number, { g: THREE.Group; flag: THREE.Object3D; x: number; z: number; yaw: number }>();
  let time = 0;

  return {
    group,
    update(s, ui, dt) {
      time += dt;
      let nGoal = 0;
      const live = new Set<number>();
      // The middle of each squad's men, for the banner.
      const sum = new Map<number, [number, number, number]>();
      for (const u of s.units) {
        if (u.kind !== 'soldier' || u.hp <= 0) continue;
        const a = sum.get(u.squad) ?? [0, 0, 0];
        a[0] += u.x;
        a[1] += u.z;
        a[2]++;
        sum.set(u.squad, a);
      }
      const picked = new Map(s.squads.filter((q) => ui.selected.includes(q.id)).map((q) => [q.id, q.type === 'cavalry' ? HORSE : 1]));
      let nRing = 0;
      if (picked.size) {
        ringRoom([...picked.keys()].reduce((n, id) => n + (sum.get(id)?.[2] ?? 0), 0));
        for (const u of s.units) {
          const k = u.kind === 'soldier' && u.hp > 0 ? picked.get(u.squad) : undefined;
          if (!k) continue;
          const [x, z] = ui.drawn(u.id) ?? [u.x, u.z];
          rings.setMatrixAt(nRing++, m4.makeScale(k, 1, k).setPosition(x, groundAt(x, z) + heightOf(s, u) + 0.06, z));
        }
        rings.instanceMatrix.needsUpdate = true;
      }
      rings.count = nRing;
      for (const q of s.squads) {
        const a = sum.get(q.id);
        if (!a) continue;
        live.add(q.id);
        const cx = a[0] / a[2];
        const cz = a[1] / a[2];
        let b = banners.get(q.id);
        if (!b) {
          const g = new THREE.Group();
          const flag = new THREE.Group().add(new THREE.Mesh(flagGeo, flagMat), new THREE.Mesh(streamGeo, streamMats.get(q.type)!));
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
        if (ui.selected.includes(q.id)) {
          if (Math.hypot(q.gx - cx, q.gz - cz) > 2.5) mark(goals, nGoal++, goalGeo, goalMat).position.set(q.gx, groundAt(q.gx, q.gz) + 0.05, q.gz);
        }
      }
      for (let i = nGoal; i < goals.length; i++) goals[i]!.visible = false;
      const d = ui.dots ?? [];
      dots.count = Math.min(DOTS, d.length / 2);
      for (let i = 0; i < dots.count; i++) {
        const x = d[i * 2]!;
        const z = d[i * 2 + 1]!;
        dots.setMatrixAt(i, m4.makeTranslation(x, groundAt(x, z) + 0.06, z));
      }
      if (dots.count) dots.instanceMatrix.needsUpdate = true;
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
