// 7r: fire as drawn: flames and smoke on burning buildings and through burning woods, pitch on the
// ground, black ground and charred trunks where a wildfire went, a while of smoke after, and the
// buckets in people's hands. Reads the sim (src/sim/fire.ts), never writes it.

import { topOf } from '../sim/grand.ts';
import * as THREE from 'three';
import { ARROW_STOP_HEIGHT, BUILDINGS, GRID, SIEGE_NIGHT, TILE } from '../sim/config.ts';
import { charredTrees } from '../sim/fire.ts';
import { tileCentre } from '../sim/grid.ts';
import { treePos, treesOn } from '../sim/nodes.ts';
import { hash2 } from '../sim/rng.ts';
import type { Building, SimState, Unit } from '../sim/types.ts';
import { CRATE } from '../data/villagerHold.ts';
import { createBuildingFx, type Source } from './city/buildingFx.ts';
import { TREE_GROW } from './city/forest.ts';
import { snag } from './city/nature.ts';
import { groundAt } from './city/terrain.ts';
import { smoothGeometry, type Part } from './props.ts';

export interface FireView {
  /** `buckets`: where the villagers in bucket lines hold theirs (unitView.ts). */
  update(state: SimState, dt: number, daylight: number, buckets: readonly BucketHeld[]): void;
  setPuffs(n: number): void;
  /** The fires' light, for the night lights and the glow (world positions). */
  readonly lights: THREE.Vector3[];
  /** Flames and smoke drawn now (tests, the dev hook). */
  stats(): { sources: number; ash: number; trunks: number };
}
export interface BucketHeld { m: THREE.Matrix4; full: boolean }

/** Seconds a put-out building and a burnt shell go on smoking. */
const SMOULDER = 40;

type TopAt = (id: number, x: number, z: number) => number;

/**
 * Where flames stand on a building (world): on its roof as drawn, and out of its walls. `at`: the
 * fire (0 to 1) each comes in at.
 */
function flameSpots(b: Building, top: TopAt): { x: number; y: number; z: number; size: number; at: number }[] {
  const n = BUILDINGS[b.kind].size;
  const half = (n * TILE) / 2;
  const [X, Z] = [b.x * TILE + half, b.y * TILE + half];
  const count = n === 1 ? 4 : n === 2 ? 13 : 20;
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + hash2(b.id, 911) * 6.28;
    const wall = n > 1 && b.kind !== 'farm' && i % 3 === 2;
    let r = Math.sqrt((i + 0.5) / count) * half * 0.8;
    const ground = groundAt(X, Z);
    // Out of a wall: come in from outside till something stands there.
    if (wall) for (r = half * 1.3; r > 0.3 && top(b.id, X + Math.cos(a) * r, Z + Math.sin(a) * r) < ground + 1.6; ) r -= 0.12;
    const [x, z] = [X + Math.cos(a) * r, Z + Math.sin(a) * r];
    const h = top(b.id, x, z);
    const y = h === -Infinity ? groundAt(x, z) : wall ? Math.min(h, ground + 1.1 + hash2(b.id, 930 + i)) : h;
    out.push({ x, y: y - 0.15, z, size: (n === 1 ? 2.4 : 3.6) * (0.75 + hash2(b.id, 920 + i) * 0.5), at: (i / count) * 0.7 });
  }
  return out;
}

/** A coopered bucket in both hands, where the crate goes. */
function bucketParts(): Part[] {
  const [x, y, z] = CRATE.at;
  const b = y - 0.16;
  return [
    { s: 'cyl', x, y: b, z, w: 0.24, h: 0.28, d: 0.24, c: 0x8a6740, n: 9, t: 1.22 },
    { s: 'cyl', x, y: b + 0.05, z, w: 0.265, h: 0.025, d: 0.265, c: 0x44454b, n: 9, t: 1.02 },
    { s: 'cyl', x, y: b + 0.2, z, w: 0.295, h: 0.025, d: 0.295, c: 0x44454b, n: 9, t: 1.02 },
    { s: 'cyl', x, y: b + 0.275, z, w: 0.25, h: 0.008, d: 0.25, c: 0x2c2119, n: 9 },
  ];
}

/** 31: the siege engines burning, and the ticks each has left (read afresh each frame). */
const alight = (s: SimState): { u: Unit; left: () => number }[] => s.raids.flatMap((r) => r.alight.flatMap((a) => {
  const u = s.units.find((o) => o.id === a.id);
  return u ? [{ u, left: () => r.alight.find((o) => o.id === a.id)?.left ?? 0 }] : [];
}));

export function createFireView(scene: THREE.Scene, topAt: TopAt): FireView {
  const fx = createBuildingFx(scene, 7, true);
  fx.mesh.name = 'fireFx';
  const lights: THREE.Vector3[] = [];

  // Burnt ground: soft black patches lying on the slope, one a tile, wider than a tile so they run together.
  const S = 64;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const [dx, dy] = [(x + 0.5) / S - 0.5, (y + 0.5) / S - 0.5];
    const a = Math.atan2(dy, dx);
    const r = Math.hypot(dx, dy) * 2 * (1 + 0.1 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7));
    const k = Math.max(0, Math.min(1, (1 - r) / 0.45));
    const speck = 0.8 + 0.4 * hash2(x >> 1, (y >> 1) + 77);
    data.set([44 * speck, 37 * speck, 32 * speck, 235 * k * k * (3 - 2 * k)], (y * S + x) * 4);
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.rotateX(-Math.PI / 2);
  const ashMat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, name: string): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.visible = false;
    mesh.name = name;
    scene.add(mesh);
    return mesh;
  };
  const ash = mk(plane, ashMat, 2048, 'ash');
  ash.renderOrder = 2;
  const trunks = mk(smoothGeometry(snag()), new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x3a3330 }), 512, 'charred');
  trunks.castShadow = true;
  const wood = new THREE.MeshLambertMaterial({ vertexColors: true });
  const pails = mk(smoothGeometry(bucketParts()), wood, 256, 'buckets');
  const [cx, cy, cz] = CRATE.at;
  const water = mk(smoothGeometry([{ s: 'cyl', x: cx, y: cy + 0.1, z: cz, w: 0.262, h: 0.022, d: 0.262, c: 0x5d8296, n: 9 }]), wood, 256, 'pailWater');

  let last: SimState | null = null;
  let key = '';
  let groundKey = '';
  /** What drives each source's strength this frame. */
  let drive: { s: Source; on: () => number }[] = [];
  const embers = new Map<number, { x: number; y: number; z: number; size: number; left: number }>();
  const level = new Map<number, number>();
  const ruins = new Set<number>();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  const flat = (mesh: THREE.InstancedMesh, x: number, z: number, w: number, seed: number): void => {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    n.set(groundAt(x - 0.8, z) - groundAt(x + 0.8, z), 1.6, groundAt(x, z - 0.8) - groundAt(x, z + 0.8)).normalize();
    q.setFromUnitVectors(up, n).multiply(turn.setFromAxisAngle(up, hash2(seed, 941) * 6.28));
    mesh.setMatrixAt(mesh.count++, m.compose(p.set(x, groundAt(x, z) + 0.05, z), q, scale.set(w, 1, w)));
  };

  /** Black ground and dead trunks (only when they change). */
  const layGround = (s: SimState): void => {
    ash.count = trunks.count = 0;
    for (const a of s.ash) {
      const x = tileCentre(a.t % GRID);
      const z = tileCentre(Math.floor(a.t / GRID));
      flat(ash, x + (hash2(a.t, 942) - 0.5) * 0.7, z + (hash2(a.t, 943) - 0.5) * 0.7, TILE * (1.9 + hash2(a.t, 944) * 0.5), a.t);
    }
    for (const k of charredTrees(s)) {
      if (trunks.count >= 512) break;
      const t = s.nodes[k]!;
      const at = treePos(t);
      const w = at.size * TREE_GROW;
      q.setFromEuler(new THREE.Euler((hash2(k, 945) - 0.5) * 0.24, hash2(k, 946) * 6.28, (hash2(k, 947) - 0.5) * 0.24));
      trunks.setMatrixAt(trunks.count++, m.compose(p.set(at.x, groundAt(at.x, at.z) - 0.05, at.z), q, scale.set(w, w * (0.75 + hash2(k, 948) * 0.6), w)));
    }
    for (const r of s.ruins) if (r.burnt && !r.left) {
      const half = (BUILDINGS[r.kind].size * TILE) / 2;
      flat(ash, r.x * TILE + half, r.y * TILE + half, half * 3.4, r.id);
    }
    for (const mesh of [ash, trunks]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  const layFlames = (s: SimState): void => {
    drive = [];
    const add = (k: Source['k'], x: number, y: number, z: number, size: number, dark: boolean, on: () => number): void => void drive.push({ s: { k, x, y, z, size, dark, want: 1 }, on });
    for (const b of s.buildings) {
      if (b.fire <= 0) continue;
      const half = (BUILDINGS[b.kind].size * TILE) / 2;
      const [X, Z] = [b.x * TILE + half, b.y * TILE + half];
      const now = (): number => level.get(b.id) ?? 0;
      const spots = flameSpots(b, topAt);
      for (const f of spots) add('fire', f.x, f.y, f.z, f.size, false, () => Math.max(0, Math.min(1, (now() - f.at) * 5)));
      const top = Math.max(...spots.map((f) => f.y));
      add('smoke', X, top - 0.3, Z, half * 2.4, true, () => Math.min(1.5, 0.35 + now() * 1.3));
      if (half > 1) add('smoke', X + half * 0.4, top - 1, Z - half * 0.4, half * 2, true, () => Math.max(0, now() * 1.8 - 0.5));
      add('sparks', X, top, Z, half * 2.4, false, () => Math.max(0, now() * 1.5 - 0.5));
    }
    for (const w of s.wild) for (const c of w.burning) {
      const x = tileCentre(c.t % GRID);
      const z = tileCentre(Math.floor(c.t / GRID));
      const trees = treesOn(s, c.t).filter((k) => s.nodes[k]!.left > 0);
      const one = (): number => 1;
      for (const k of trees) {
        const at = treePos(s.nodes[k]!);
        const g = groundAt(at.x, at.z);
        const h = at.size * TREE_GROW;
        for (const [i, y] of [0.5, 1.7, 2.9].entries()) add('fire', at.x + (hash2(k, 951 + i) - 0.5) * h, g + y * h, at.z + (hash2(k, 961 + i) - 0.5) * h, 3.4 - i * 0.6, false, one);
        add('smoke', at.x, g + 3 * h, at.z, 3.2, true, one);
      }
      if (trees.length) continue;
      // Grass: low licks of all sizes over the whole tile, and thin smoke here and there.
      for (let i = 0; i < 3; i++) {
        const [gx, gz] = [x + (hash2(c.t, 971 + i) - 0.5) * TILE, z + (hash2(c.t, 981 + i) - 0.5) * TILE];
        add('fire', gx, groundAt(gx, gz) - 0.1, gz, 0.45 + hash2(c.t, 991 + i) ** 2 * 1.1, false, one);
      }
      if (hash2(c.t, 977) < 0.3) add('smoke', x, groundAt(x, z) + 0.4, z, 1.8, true, () => 0.45);
    }
    for (const o of s.pools) for (let i = 0; i < 6; i++) {
      const a = i * 1.047;
      const r = i ? 1.7 : 0;
      add('fire', o.x + Math.cos(a) * r, groundAt(o.x, o.z), o.z + Math.sin(a) * r, 2.4, false, () => 1);
    }
    // 31: a siege engine the general set alight: low at first, then all of it.
    for (const { u, left } of alight(s)) {
      const [y, k] = [groundAt(u.x, u.z), u.engine === 'tower' || u.engine === 'trebuchet' ? 1.7 : 1];
      const on = (at: number) => (): number => Math.max(0, Math.min(1, ((1 - left() / SIEGE_NIGHT.burns) - at) * 6));
      for (const [i, [fx, fy, fz]] of ([[0, 0.3, 0.9], [0.5, 0.5, -0.2], [-0.5, 0.6, 0.3], [0.1, 1.4, 0], [-0.2, 1, -0.9], [0.1, 2.2, 0.2]] as const).entries()) add('fire', u.x + fx * k, y + fy * k, u.z + fz * k, (2.6 - fy * 0.4) * k, false, on(i * 0.07 - 0.12));
      add('smoke', u.x, y + 2 * k, u.z, 3 * k, true, on(0));
      add('sparks', u.x, y + 1.6 * k, u.z, 3 * k, false, on(0.2));
    }
    for (const e of embers.values()) add('smoke', e.x, e.y, e.z, e.size, true, () => Math.min(0.5, (e.left / SMOULDER) * 0.8));
    fx.setSources(drive.map((d) => d.s));
  };

  return {
    lights,
    setPuffs: (k) => fx.setPuffs(k),
    stats: () => ({ sources: drive.length, ash: ash.count, trunks: trunks.count }),
    update(s, dt, daylight, buckets) {
      const fresh = s !== last;
      if (fresh) {
        embers.clear();
        level.clear();
        ruins.clear();
        for (const r of s.ruins) ruins.add(r.id);
      }
      last = s;
      // A fire just out, or a building just burnt down, goes on smoking a while.
      const ember = (id: number, x: number, z: number, size: number, y: number): void => void embers.set(id, { x: x * TILE + size, y: groundAt(x * TILE + size, z * TILE + size) + y, z: z * TILE + size, size: size * 1.2, left: SMOULDER });
      const was = new Set(level.keys());
      for (const b of s.buildings) {
        if (b.fire > 0) {
          // Eased, so a bucket's worth doesn't jump.
          const v = level.get(b.id) ?? 0;
          level.set(b.id, v + (b.fire - v) * Math.min(1, dt * 1.5));
          was.delete(b.id);
          embers.delete(b.id);
        } else if (was.has(b.id)) ember(b.id, b.x, b.y, BUILDINGS[b.kind].size * TILE / 2, ARROW_STOP_HEIGHT[b.kind] * 0.6);
      }
      for (const id of was) level.delete(id);
      for (const r of s.ruins) {
        if (ruins.has(r.id)) continue;
        ruins.add(r.id);
        if (r.burnt && !r.left) ember(r.id, r.x, r.y, BUILDINGS[r.kind].size * TILE / 2, 0.5);
      }
      for (const [id, e] of embers) if ((e.left -= dt) <= 0) embers.delete(id);
      const next = `${[...level.keys()].join()}|${s.wild.map((w) => `${w.id}:${w.burning.map((c) => c.t).join()}`).join(';')}|${s.pools.map((o) => o.until + o.x).join()}|${[...embers.keys()].join()}|${s.raids.flatMap((r) => r.alight.map((a) => a.id)).join()}`;
      if (fresh || next !== key) {
        key = next;
        layFlames(s);
      }
      for (const d of drive) d.s.want = d.on();
      fx.update(dt, daylight);
      const g = `${s.ash.length}:${s.ash[0]?.tick}:${s.ash[s.ash.length - 1]?.t}:${s.ruins.filter((r) => r.burnt && !r.left).map((r) => r.id).join()}:${s.ash.length ? s.nodeRev : 0}`;
      if (fresh || g !== groundKey) {
        groundKey = g;
        layGround(s);
      }
      lights.length = 0;
      for (const b of s.buildings) {
        if (b.fire <= 0.05) continue;
        const half = (BUILDINGS[b.kind].size * TILE) / 2;
        lights.push(new THREE.Vector3(b.x * TILE + half, groundAt(b.x * TILE + half, b.y * TILE + half) + topOf(b) * 0.8 + 0.8, b.y * TILE + half));
      }
      // One for each four tiles square of burning woods, as the sim lights them.
      const cells = new Set<number>();
      for (const w of s.wild) for (const c of w.burning) {
        const cell = Math.floor(Math.floor(c.t / GRID) / 4) * GRID + Math.floor((c.t % GRID) / 4);
        if (cells.has(cell)) continue;
        cells.add(cell);
        const [x, z] = [tileCentre(c.t % GRID), tileCentre(Math.floor(c.t / GRID))];
        lights.push(new THREE.Vector3(x, groundAt(x, z) + 1.6, z));
      }
      for (const o of s.pools) lights.push(new THREE.Vector3(o.x, groundAt(o.x, o.z) + 1, o.z));
      for (const { u } of alight(s)) lights.push(new THREE.Vector3(u.x, groundAt(u.x, u.z) + 1.6, u.z));
      pails.count = water.count = 0;
      for (const b of buckets) {
        if (pails.count >= 256) break;
        pails.setMatrixAt(pails.count++, b.m);
        if (b.full) water.setMatrixAt(water.count++, b.m);
      }
      for (const mesh of [pails, water]) {
        mesh.visible = mesh.count > 0;
        if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
