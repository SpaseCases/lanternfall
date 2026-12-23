// Blood (M4, owner: "include blood"): render-only. While the general is out, a raider's hp drop sprays dark-red drops
// away from him. 7k: everyone who falls (src/render/fallen.ts) gets a pool under him in both views, which spreads as he
// lies there and goes when he does. A setting turns all of it off.
// Hits are found by watching hp between frames, so the sim carries nothing for it.

import * as THREE from 'three';
import { hash2 } from '../../sim/rng.ts';
import { groundAt } from '../city/terrain.ts';
import { FALLEN_CAP, SINK_SECONDS, type Fallen } from '../fallen.ts';
import type { SimState } from '../../sim/types.ts';

const DROPS = 384;
/** Room for the ones sinking away too. */
const POOLS = FALLEN_CAP + 60;

export interface Blood {
  /** `from`: the general, if he's out; `time`: the animation clock the fallen go by. */
  update(state: SimState, dt: number, from: { x: number; z: number } | null, fallen: readonly Fallen[], time: number): void;
  /** The Blood setting. */
  on: boolean;
  /** Hits seen this frame (for the hit feedback). */
  hits: number;
}

export function createBlood(scene: THREE.Scene): Blood {
  const dropMat = new THREE.MeshLambertMaterial({ color: 0x6a0a0c });
  const drops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), dropMat, DROPS);
  drops.frustumCulled = false;
  drops.count = 0;
  // A lobed edge, so it doesn't read as a disc.
  const poolGeo = new THREE.CircleGeometry(0.5, 14);
  const edge = poolGeo.attributes.position!;
  for (let i = 1; i < edge.count; i++) { const a = Math.atan2(edge.getY(i), edge.getX(i)), k = 1 + 0.13 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 5); edge.setXY(i, edge.getX(i) * k, edge.getY(i) * k); }
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshLambertMaterial({ color: 0x4a0608, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, POOLS);
  pools.frustumCulled = false;
  pools.count = 0;
  scene.add(drops, pools);

  // Drops: position, velocity, life.
  const p = new Float32Array(DROPS * 3);
  const v = new Float32Array(DROPS * 3);
  const life = new Float32Array(DROPS);
  let nextDrop = 0;
  const hp = new Map<number, number>();
  let last = -1;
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
  const out: Blood = {
    hits: 0,
    on: true,
    update(state, dt, from, fallen, time) {
      out.hits = 0;
      if (!from) {
        // The general isn't out: no new spray, just let what's there settle.
        hp.clear();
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
            if (out.on) spray(u.x, u.z, 14, dx / d, dz / d);
            out.hits++;
          }
          hp.set(u.id, u.hp);
        }
        for (const id of hp.keys()) if (!next.has(id)) hp.delete(id);
        for (const f of fallen) if (out.on && f.at > last && f.kind === 'raider') spray(f.x, f.z, 22, 0, 0);
      }
      last = time;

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
      for (const f of out.on ? fallen : []) {
        // It starts once he's down and spreads for a while; it dries up as he goes.
        const age = time - f.at - 0.9, left = 1 - Math.max(0, time - f.sinkAt) / SINK_SECONDS;
        if (age <= 0 || left <= 0 || ns >= POOLS) continue;
        const own = hash2(f.id, 73), r = (0.62 + 0.4 * own) * (f.coat ? 1.5 : 1) * (0.25 + 0.75 * (1 - Math.exp(-age / 3))) * left;
        pos.set(f.px, f.py + 0.035, f.pz);
        q.setFromEuler(e.set(0, own * 6.28, 0)).premultiply(f.tilt);
        pools.setMatrixAt(ns++, m.compose(pos, q, s.set(r, 1, r * 0.8)));
      }
      pools.count = ns;
      pools.instanceMatrix.needsUpdate = true;
    },
  };
  return out;
}
