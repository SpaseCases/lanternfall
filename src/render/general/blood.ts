// Blood (M4, owner: "include blood"): render-only. When a raider's hp drops, a spray of dark-red
// drops flies from the hit and falls; a kill leaves a splat on the ground that fades over ~25 s.
// Hits are found by watching hp between frames, so the sim carries nothing for it.

import * as THREE from 'three';
import { groundAt } from '../city/terrain.ts';
import type { SimState } from '../../sim/types.ts';

const DROPS = 384;
const SPLATS = 48;
const SPLAT_LIFE = 25;

export interface Blood {
  update(state: SimState, dt: number, from: { x: number; z: number } | null): void;
  /** Hits seen this frame (for the hit feedback). */
  hits: number;
}

export function createBlood(scene: THREE.Scene): Blood {
  const dropMat = new THREE.MeshLambertMaterial({ color: 0x6a0a0c });
  const drops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), dropMat, DROPS);
  drops.frustumCulled = false;
  drops.count = 0;
  const splatGeo = new THREE.CircleGeometry(0.5, 7).rotateX(-Math.PI / 2);
  const splatMat = new THREE.MeshLambertMaterial({ color: 0x4a0608, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const splats = new THREE.InstancedMesh(splatGeo, splatMat, SPLATS);
  splats.frustumCulled = false;
  splats.count = 0;
  splats.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SPLATS * 3).fill(1), 3);
  scene.add(drops, splats);

  // Drops: position, velocity, life.
  const p = new Float32Array(DROPS * 3);
  const v = new Float32Array(DROPS * 3);
  const life = new Float32Array(DROPS);
  let nextDrop = 0;
  const sp: { x: number; y: number; z: number; r: number; age: number; turn: number }[] = [];
  const hp = new Map<number, number>();
  const where = new Map<number, [number, number]>();
  let seen = new Set<number>();
  let rnd = 12345;
  const rand = (): number => {
    rnd = (Math.imul(rnd, 1103515245) + 12345) >>> 0;
    return rnd / 4294967296;
  };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const e = new THREE.Euler();
  const col = new THREE.Color();

  const spray = (x: number, z: number, n: number, ax: number, az: number): void => {
    const y = groundAt(x, z) + 1.25;
    for (let i = 0; i < n; i++) {
      const k = nextDrop;
      nextDrop = (nextDrop + 1) % DROPS;
      p[k * 3] = x + (rand() - 0.5) * 0.2;
      p[k * 3 + 1] = y + (rand() - 0.5) * 0.3;
      p[k * 3 + 2] = z + (rand() - 0.5) * 0.2;
      const sp2 = 1.2 + rand() * 2.4;
      v[k * 3] = ax * sp2 + (rand() - 0.5) * 1.6;
      v[k * 3 + 1] = 0.8 + rand() * 2.2;
      v[k * 3 + 2] = az * sp2 + (rand() - 0.5) * 1.6;
      life[k] = 0.5 + rand() * 0.5;
    }
  };
  const splat = (x: number, z: number, r: number): void => {
    if (sp.length >= SPLATS) sp.shift();
    sp.push({ x, y: groundAt(x, z) + 0.03, z, r, age: 0, turn: rand() * 6.28 });
  };

  const out: Blood = {
    hits: 0,
    update(state, dt, from) {
      out.hits = 0;
      if (!from) {
        // The general isn't out: no new blood, just let what's there settle and fade.
        hp.clear();
        where.clear();
        seen.clear();
      } else {
        const next = new Set<number>();
        for (const u of state.units) {
          if (u.kind !== 'raider') continue;
          next.add(u.id);
          const was = hp.get(u.id);
          if (was !== undefined && u.hp < was) {
            // Spray away from the general.
            const dx = u.x - from.x;
            const dz = u.z - from.z;
            const d = Math.hypot(dx, dz) || 1;
            spray(u.x, u.z, 14, dx / d, dz / d);
            out.hits++;
          }
          hp.set(u.id, u.hp);
          where.set(u.id, [u.x, u.z]);
        }
        // Gone since last frame: a fallen raider leaves a pool where it dropped.
        for (const id of seen) {
          if (next.has(id)) continue;
          const w = where.get(id);
          if (w) {
            spray(w[0], w[1], 22, 0, 0);
            splat(w[0], w[1], 0.55 + rand() * 0.35);
          }
          hp.delete(id);
          where.delete(id);
        }
        seen = next;
      }

      let n = 0;
      for (let k = 0; k < DROPS; k++) {
        if (life[k]! <= 0) continue;
        life[k]! -= dt;
        v[k * 3 + 1]! -= 9.8 * dt;
        p[k * 3]! += v[k * 3]! * dt;
        p[k * 3 + 1]! += v[k * 3 + 1]! * dt;
        p[k * 3 + 2]! += v[k * 3 + 2]! * dt;
        const g = groundAt(p[k * 3]!, p[k * 3 + 2]!);
        if (p[k * 3 + 1]! < g + 0.02) {
          p[k * 3 + 1] = g + 0.02;
          v[k * 3] = v[k * 3 + 1] = v[k * 3 + 2] = 0;
        }
        pos.set(p[k * 3]!, p[k * 3 + 1]!, p[k * 3 + 2]!);
        const sc = Math.min(1, life[k]! * 3);
        m.compose(pos, q.identity(), s.set(sc, sc, sc));
        drops.setMatrixAt(n++, m);
      }
      drops.count = n;
      drops.instanceMatrix.needsUpdate = true;

      let ns = 0;
      for (const o of sp) {
        o.age += dt;
        if (o.age > SPLAT_LIFE) continue;
        const grow = Math.min(1, o.age * 3);
        pos.set(o.x, o.y, o.z);
        q.setFromEuler(e.set(0, o.turn, 0));
        m.compose(pos, q, s.set(o.r * grow, 1, o.r * grow * 0.8));
        splats.setMatrixAt(ns, m);
        // Fade toward the ground colour by darkening and thinning out (one material: fade by colour).
        const k = 1 - Math.max(0, (o.age - SPLAT_LIFE * 0.6) / (SPLAT_LIFE * 0.4));
        splats.setColorAt(ns, col.setScalar(0.35 + 0.65 * k));
        ns++;
      }
      while (sp.length && sp[0]!.age > SPLAT_LIFE) sp.shift();
      splats.count = ns;
      splats.instanceMatrix.needsUpdate = true;
      if (splats.instanceColor) splats.instanceColor.needsUpdate = true;
      splatMat.opacity = 0.85;
    },
  };
  return out;
}
