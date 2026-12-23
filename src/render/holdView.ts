// 8c: draws the warlords' strongholds, one merged mesh each, built when its region is first seen:
// the plan of holdModels.ts set down on the land. Taken, it's a ruin until the region is claimed.
// townView.ts calls it with the camps. Reads the sim, never writes it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRID, TILE } from '../sim/config.ts';
import { holdsOf, type Hold } from '../sim/holds.ts';
import { walkable, type Land } from '../sim/landgen.ts';
import type { SimState } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { rng, shade } from './city/kit.ts';
import { rod } from './city/timber.ts';
import { hearthParts } from './haulModels.ts';
import { HOLD_PROPS, hallParts, hallRuin, holdPlan, postParts, spikeParts, stakeParts, towerParts, towerRuin, type BannerSpot, type HoldPiece, type HoldPlan } from './holdModels.ts';
import { smoothGeometry, type Part } from './props.ts';
import { SIEGE_PARTS } from './siegeModels.ts';

type Ground = (x: number, z: number) => number;

const plans = new WeakMap<Hold, HoldPlan>();
/** A stronghold's plan, worked out once. */
export function planOf(v: Land, h: Hold): HoldPlan {
  let p = plans.get(h);
  if (!p) plans.set(h, (p = holdPlan(v, h)));
  return p;
}

/** Highest and lowest ground under a rectangle `w` × `d` turned by `yaw`. */
function span(ground: Ground, x: number, z: number, yaw: number, w: number, d: number): [number, number] {
  let [hi, lo] = [-Infinity, Infinity];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const [a, b] = [(i * w) / 4, (j * d) / 4];
    const y = ground(x + a * Math.cos(yaw) + b * Math.sin(yaw), z - a * Math.sin(yaw) + b * Math.cos(yaw));
    hi = Math.max(hi, y);
    lo = Math.min(lo, y);
  }
  return [hi, lo];
}
const hallSpan = (g: Ground, p: HoldPlan): [number, number] => span(g, p.hall.x, p.hall.z, p.hall.yaw, 9.2, 5.6);
const towerSpan = (g: Ground, p: HoldPlan): [number, number] => span(g, p.tower.x, p.tower.z, p.tower.yaw, 3.4, 3.4);

/** Where a standing stronghold flies its lord's banner. */
export function holdBanners(v: Land, h: Hold, ground: Ground): BannerSpot[] {
  const p = planOf(v, h);
  return p.banners.map((b) => ({ lord: h.lord, x: b.x, z: b.z, yaw: b.yaw, k: b.k, y: b.y + (b.on === 'hall' ? hallSpan(ground, p)[0] : b.on === 'tower' ? towerSpan(ground, p)[0] : ground(b.x, b.z)) }));
}

/** What people walk round in it, [x, z, r]: tents and gear, or the ruin's posts. */
export function holdCircles(p: HoldPlan, held: boolean): number[] {
  if (!held) return p.items.filter((i) => i.piece === 'post').flatMap((i) => [i.x, i.z, 0.25]);
  const out = [p.x, p.z, 0.8];
  for (const i of p.items) if (!i.m || i.piece === 'wheel') out.push(i.x, i.z, i.m ? 1.5 : i.piece.startsWith('tent') ? i.r * 0.85 : i.r * 0.75);
  return out;
}

const kept = new Map<string, THREE.BufferGeometry>();
const shape = (key: string, make: () => Part[]): THREE.BufferGeometry => {
  let g = kept.get(key);
  if (!g) kept.set(key, (g = smoothGeometry(make())));
  return g;
};
const itemShape = (k: HoldPiece): THREE.BufferGeometry => shape(k, k === 'post' ? postParts : k in HOLD_PROPS ? HOLD_PROPS[k as keyof typeof HOLD_PROPS] : SIEGE_PARTS[k as keyof typeof SIEGE_PARTS]);

/** The trodden yard: the land's own surface a hand higher, in earth colours, its edge wandering. */
function yard(v: Land, p: HoldPlan, ground: Ground, burnt: boolean): Part {
  const r = rng(8600 + Math.round(p.x));
  const pos: number[] = [];
  const col: number[] = [];
  const base = burnt ? 0x40352b : 0x6e5a42;
  const [x0, z0] = [Math.floor(p.x), Math.floor(p.z)];
  const [w1, w2] = [r() * 6, r() * 6];
  const edge = (a: number): number => 13.6 + 1.0 * Math.sin(3 * a + w1) + 0.6 * Math.sin(8 * a + w2);
  /** On the ground, drawn in to the edge if it's past it. */
  const at = (x: number, z: number): [number, number, number] => {
    const [dx, dz] = [x - p.x, z - p.z];
    const k = Math.min(1, edge(Math.atan2(dx, dz)) / (Math.hypot(dx, dz) || 1));
    return [p.x + dx * k, ground(p.x + dx * k, p.z + dz * k) + 0.07, p.z + dz * k];
  };
  for (let j = -16; j < 16; j++) for (let i = -16; i < 16; i++) {
    const [x, z] = [x0 + i, z0 + j];
    const c = shade(base, 1 + 0.05 * Math.sin(x * 0.45 + w1) * Math.cos(z * 0.38 + w2) + (r() - 0.5) * 0.03);
    if (Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z) > edge(Math.atan2(x + 0.5 - p.x, z + 0.5 - p.z)) + 0.5 || !walkable(v, Math.floor(z / TILE) * GRID + Math.floor(x / TILE))) continue;
    const [a, b, c2, d] = [at(x, z), at(x + 1, z), at(x, z + 1), at(x + 1, z + 1)];
    pos.push(...a, ...c2, ...b, ...b, ...c2, ...d);
    col.push(c, c);
  }
  return { s: 'mesh', x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, c: base, v: pos, vc: col };
}

/** A whole stronghold, or its ruin, in world space. */
export function holdGeometry(v: Land, h: Hold, ground: Ground, held: boolean): THREE.BufferGeometry {
  const p = planOf(v, h);
  const r = rng(8700 + h.region);
  const all: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, yaw: number, k = 1, inner?: THREE.Matrix4, half = 0): void => {
    let [rx, rz] = [0, 0];
    if (half) {
      // Tipped with the land under it.
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      rx = -Math.atan2(ground(x + s * half, z + c * half) - ground(x - s * half, z - c * half), 2 * half);
      rz = Math.atan2(ground(x + c * half, z - s * half) - ground(x - c * half, z + s * half), 2 * half);
    }
    m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, yaw, rz, 'YXZ')), new THREE.Vector3(k, k, k));
    all.push(g.clone().applyMatrix4(inner ? m.multiply(inner) : m));
  };
  const [hHi, hLo] = hallSpan(ground, p);
  const [tHi, tLo] = towerSpan(ground, p);
  add(smoothGeometry([yard(v, p, ground, !held)]), 0, 0, 0, 0);
  add(smoothGeometry(held ? hallParts(h.lord, hHi - hLo) : hallRuin(hHi - hLo)), p.hall.x, hHi, p.hall.z, p.hall.yaw);
  add(smoothGeometry(held ? towerParts(h.lord, tHi - tLo) : towerRuin(tHi - tLo)), p.tower.x, tHi, p.tower.z, p.tower.yaw);
  const stake = (x: number, z: number, yaw: number, kind: number, broken: boolean): void => add(shape(`stake${kind}${broken ? 'b' : ''}`, () => stakeParts(kind, broken)), x, ground(x, z), z, yaw);
  if (held) {
    for (const o of p.stakes) stake(o.x, o.z, o.yaw, o.kind, false);
    for (const o of p.spikes) add(shape('spike', spikeParts), o.x, ground(o.x, o.z), o.z, o.yaw);
    all.push(smoothGeometry(p.rails.flatMap(([a, b]) => [0.55, 1.15].map((y) => {
      const on = (s: typeof a): [number, number, number] => [s.x - Math.sin(s.yaw) * 0.16, ground(s.x, s.z) + y, s.z - Math.cos(s.yaw) * 0.16];
      return rod(on(a), on(b), 0.055, 0x3a2a1e, 5);
    }))));
    for (const i of p.items) if (i.size > 0.01) add(itemShape(i.piece), i.x, ground(i.x, i.z) - 0.03, i.z, i.yaw, i.size, i.m, i.piece === 'post' || i.piece === 'totem' ? 0 : 1);
    add(shape('fire', hearthParts), p.x, ground(p.x, p.z) + 0.06, p.z, 0.4, 1.45, undefined, 0.8);
  } else {
    // In runs, so gaps show where it was torn down.
    let run = 0;
    let up = false;
    for (const o of p.stakes) {
      if (run-- <= 0) (run = 2 + Math.floor(r() * 9)), (up = r() < 0.38);
      if (up || r() < 0.12) stake(o.x, o.z, o.yaw, o.kind, r() < 0.6);
    }
    for (const i of p.items) if (i.piece === 'post') add(itemShape('post'), i.x, ground(i.x, i.z) - 1.1, i.z, i.yaw + 0.4);
    const ash = shape('ash', () => [{ s: 'cyl', x: 0, y: 0.05, z: 0, w: 1.7, h: 0.05, d: 1.7, c: 0x2a2623, n: 10 }, { s: 'ico', x: 0.2, y: 0, z: 0.1, w: 0.9, h: 0.25, d: 0.8, c: 0x3b3632, n: 1 }]);
    add(ash, p.x, ground(p.x, p.z), p.z, 0, 1.2, undefined, 0.8);
    for (const i of p.items) if (i.piece.startsWith('tent')) add(ash, i.x, ground(i.x, i.z), i.z, i.yaw, 0.8, undefined, 0.8);
  }
  const g = mergeGeometries(all)!;
  for (const o of all) o.dispose();
  g.computeBoundingSphere();
  return g;
}

export interface HoldView {
  /** Lays them out afresh; returns the circles people walk round and the standing ones' fires (a matrix each). */
  layout(state: SimState): { circles: number[]; fires: THREE.Matrix4[] };
}

export function createHoldView(scene: THREE.Scene, ground: Ground): HoldView {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const drawn = new Map<Hold, { held: boolean; mesh: THREE.Mesh }>();
  return {
    layout(state) {
      const circles: number[] = [];
      const fires: THREE.Matrix4[] = [];
      const v = state.territory ? valleyFor(state.seed) : null;
      const want = new Map<Hold, boolean>();
      if (v && state.warlords.length) for (const h of holdsOf(v)) {
        const r = state.regions[h.region];
        if (r?.revealed && r.camp !== 'none') want.set(h, r.camp === 'held');
      }
      for (const [h, d] of drawn) if (want.get(h) !== d.held) {
        scene.remove(d.mesh);
        d.mesh.geometry.dispose();
        drawn.delete(h);
      }
      for (const [h, held] of want) {
        const p = planOf(v!, h);
        circles.push(...holdCircles(p, held));
        if (held) fires.push(new THREE.Matrix4().makeScale(1.6, 1.6, 1.6).setPosition(p.x, ground(p.x, p.z), p.z));
        if (drawn.has(h)) continue;
        const mesh = new THREE.Mesh(holdGeometry(v!, h, ground, held), mat);
        mesh.name = `hold-${h.lord}`;
        mesh.castShadow = mesh.receiveShadow = true;
        scene.add(mesh);
        drawn.set(h, { held, mesh });
      }
      return { circles, fires };
    },
  };
}
