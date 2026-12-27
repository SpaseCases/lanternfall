// Round 5 (owner's ask: lanterns and torches that throw real light). At night the lanterns on
// buildings, the lantern posts by the roads and the raiders' torches light the ground, walls and
// units round them. A small fixed pool of real point lights (by the quality setting: none, 6 or
// 12) follows the sources nearest the camera, fading in and out as they change hands, so the
// shader never recompiles; torches flicker. Every other source gets a cheap pool of warm light
// on the ground (one instanced, additive patch each, 15: lying on the land), so a far street still reads as lit.
// 7i: braziers are a third kind, bright with a long reach, and take the real lights first (PICK);
// with more braziers in view than real lights, the rest get a wide ground pool and their glow.

import * as THREE from 'three';
import { GRID, TILE } from '../sim/config.ts';
import { groundAt } from './city/terrain.ts';
import { drape, groundPatch, landCorners, patchRadius } from './drape.ts';

/** Which kind each source list is: lanterns burn steady, torches flicker; 7i braziers flicker and throw light far. */
export type LightKind = 'lantern' | 'torch' | 'brazier' | 'fire' | 'hand'; // 7r: something burning

export interface NightLights {
  /** `lists` and `kinds` line up; `night` 0..1; `t` seconds (render clock). */
  update(lists: THREE.Vector3[][], kinds: LightKind[], night: number, t: number): void;
  /** Real point lights in use (by the quality setting). */
  setCount(n: number): void;
  /** How many point lights are lit and how many ground pools are drawn (dev hook). */
  stats(): { lights: number; pools: number };
}

const SPAN = GRID * TILE;
const MAX = 12;
const COLOR = { lantern: new THREE.Color(0xffb35c), torch: new THREE.Color(0xff8a33), brazier: new THREE.Color(0xff7a28), fire: new THREE.Color(0xff6a1f), hand: new THREE.Color(0xff9440) };
const POWER = { lantern: 9, torch: 14, brazier: 60, fire: 75, hand: 38 };
const RANGE = { lantern: 11, torch: 13, brazier: 26, fire: 26, hand: 19 };
export const POOL_R = { lantern: 3.2, torch: 3.8, brazier: 15, fire: 13, hand: 8 };
/** Tiles of ground drawn on every side of a pool's own, and how many such pools at most. */
export const POOLS = [{ reach: 2, cap: 1024 }, { reach: 8, cap: 256 }];
/** 7i: a brazier takes a real light first: its distance counts as this fraction of the true one when the pool picks. */
const PICK = { lantern: 1, torch: 1, brazier: 0.25, fire: 0.2, hand: 0.01 };

interface Slot {
  light: THREE.PointLight;
  /** The source it follows (world position) and its kind; null when free. */
  at: THREE.Vector3 | null;
  kind: LightKind;
  w: number;
  seed: number;
}

/** Cheap smooth 1D noise for flicker. */
function flick(t: number, seed: number): number {
  const a = Math.sin(t * 9.1 + seed) * 0.5 + Math.sin(t * 23.7 + seed * 1.7) * 0.3 + Math.sin(t * 5.3 + seed * 0.3) * 0.2;
  return a; // -1..1
}

export function createNightLights(scene: THREE.Scene, camera: THREE.Camera): NightLights {
  const slots: Slot[] = [];
  let count = 0;
  const addSlots = (n: number): void => {
    for (const s of slots) {
      scene.remove(s.light);
      s.light.dispose();
    }
    slots.length = 0;
    for (let i = 0; i < n; i++) {
      const light = new THREE.PointLight(0xffb35c, 0, 9, 2);
      light.castShadow = false;
      scene.add(light);
      slots.push({ light, at: null, kind: 'lantern', w: 0, seed: i * 2.3 + 0.7 });
    }
  };

  // Ground pools: a disc with a soft warm falloff, laid over the land and added on top of the lit ground.
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const r = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
      const a = Math.pow(1 - r, 2.2);
      const i = (y * size + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const mat = drape(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff, vertexColors: false }));
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -2;
  mat.polygonOffsetUnits = -2;
  /** The small patches of the many lanterns and torches, and the wide ones of braziers and fires: only as much ground as each needs. */
  const pools = POOLS.map(({ reach, cap }) => {
    const mesh = new THREE.InstancedMesh(groundPatch(reach), mat, cap);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.count = 0;
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    scene.add(mesh);
    return mesh;
  });
  const wide = patchRadius(POOLS[0]!.reach);

  const cand: { p: THREE.Vector3; kind: LightKind; d: number; taken: boolean }[] = [];
  const camPos = new THREE.Vector3();
  const frustum = new THREE.Frustum();
  const pm = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  let litNow = 0;
  let last = 0;

  return {
    setCount(n) {
      count = Math.min(MAX, Math.max(0, n));
      if (count !== slots.length) addSlots(count);
    },
    stats: () => ({ lights: litNow, pools: pools.reduce((n, p) => n + p.count, 0) }),
    update(lists, kinds, night, t) {
      const dt = Math.min(0.1, Math.max(0, t - last));
      last = t;
      camera.getWorldPosition(camPos);
      camera.updateMatrixWorld();
      pm.multiplyMatrices((camera as THREE.PerspectiveCamera).projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pm);
      cand.length = 0;
      if (night > 0.01) {
        lists.forEach((list, li) => {
          const kind = kinds[li] ?? 'lantern';
          for (const p of list) {
            sphere.set(p, RANGE[kind]);
            if (!frustum.intersectsSphere(sphere)) continue;
            cand.push({ p, kind, d: p.distanceToSquared(camPos) * PICK[kind] ** 2, taken: false });
          }
        });
      }
      cand.sort((a, b) => a.d - b.d);
      const best = cand.slice(0, slots.length);
      // Keep each slot on its source if that source is still among the best (torches move a little each frame).
      for (const s of slots) {
        let hit = -1;
        if (s.at) {
          let bd = 2.25;
          for (let i = 0; i < best.length; i++) {
            const c = best[i]!;
            if (c.taken || c.kind !== s.kind) continue;
            const d = c.p.distanceToSquared(s.at);
            if (d < bd) {
              bd = d;
              hit = i;
            }
          }
        }
        if (hit >= 0) {
          best[hit]!.taken = true;
          s.at!.copy(best[hit]!.p);
          s.w = Math.min(1, s.w + dt * 4);
        } else {
          s.w = Math.max(0, s.w - dt * 4);
          if (s.w === 0) s.at = null;
        }
      }
      // Free slots pick up the best sources nobody has yet, fading in.
      for (const s of slots) {
        if (s.at) continue;
        const c = best.find((o) => !o.taken);
        if (!c) break;
        c.taken = true;
        s.at = c.p.clone();
        s.kind = c.kind;
        s.w = dt > 0 ? 0 : 1;
      }
      litNow = 0;
      for (const s of slots) {
        const L = s.light;
        if (!s.at || night <= 0.01) {
          L.intensity = 0;
          continue;
        }
        const f = s.kind === 'lantern' ? 1 + 0.05 * flick(t * 0.6, s.seed) : 1 + (s.kind === 'brazier' ? 0.14 : 0.22) * flick(t, s.seed);
        L.color.copy(COLOR[s.kind]);
        L.distance = RANGE[s.kind];
        L.intensity = POWER[s.kind] * night * s.w * f;
        L.position.copy(s.at);
        if (s.kind !== 'lantern') L.position.y += 0.05 * flick(t * 1.3, s.seed + 4);
        if (L.intensity > 0.01) litNow++;
      }
      // Ground pools for every lit source a real light isn't on (fully), fading as one takes it.
      for (const p of pools) p.count = 0;
      if (night > 0.01) {
        landCorners();
        for (const c of cand) {
          const mesh = pools[POOL_R[c.kind] > wide ? 1 : 0]!;
          if (mesh.count >= mesh.instanceMatrix.count) continue;
          let cover = 0;
          for (const s of slots) if (s.at && s.kind === c.kind && s.at.distanceToSquared(c.p) < 0.25) cover = Math.max(cover, s.w);
          const k = night * (1 - cover);
          if (k < 0.02) continue;
          const r = POOL_R[c.kind] * 2;
          // Past the valley's edge the patch only knows the edge's height: lift it to where the light stands.
          const { x, z } = c.p;
          const out = x < 0 || z < 0 || x > SPAN || z > SPAN ? groundAt(x, z) - groundAt(Math.min(SPAN, Math.max(0, x)), Math.min(SPAN, Math.max(0, z))) : 0;
          m.makeScale(r, 1, r).setPosition(x, out + 0.06, z);
          mesh.setMatrixAt(mesh.count, m);
          const f = c.kind !== 'lantern' ? 1 + 0.2 * flick(t, x * 0.7 + z) : 1;
          col.copy(COLOR[c.kind]).multiplyScalar(0.4 * k * f);
          mesh.setColorAt(mesh.count++, col);
        }
      }
      for (const p of pools) {
        p.visible = p.count > 0;
        p.instanceMatrix.needsUpdate = true;
        p.instanceColor!.needsUpdate = true;
      }
    },
  };
}
