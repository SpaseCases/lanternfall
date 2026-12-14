// The woods (M3c): trees placed by a low-frequency forest density (woods and clearings, not an
// even scatter), set on the terrain, bigger inside the woods, with bushes along the woods'
// edges. Near trees are the full models and cast shadows; far ones are simpler single meshes
// that don't. One InstancedMesh per part; crowns tinted by season.
// Round 2 (owner's ask): five kinds of tree (pine, spruce, oak, birch, and the odd dead snag)
// in stands that follow the land, and the woods reach into the valley as groves, with bushes
// and boulders in its rocky patches. Anything in the valley stands on tiles, and it is cleared
// (for the rest of the session) as soon as a building, a road or a worn path covers its tile.
// Render-only: placement is a stateless hash, never the sim's random; the sim knows no trees.

import * as THREE from 'three';
import { GRID, TILE, type Season } from '../../sim/config.ts';
import { hash2 } from '../../sim/rng.ts';
import { roadMask } from '../../sim/roads.ts';
import type { SimState } from '../../sim/types.ts';
import { buildGeometry, type Kit, type Part } from '../props.ts';
import {
  birchCrown, birchTrunk, bush, farBirch, farOak, farPine, oakCrown, oakTrunk, pineCrown, pineTrunk, rock, snag, spruceCrown, spruceTrunk, stump,
} from './nature.ts';
import { edgeDistance, forestDensity, rockiness, terrainHeight, valueNoise } from './terrain.ts';

const SPAN = GRID * TILE;
/** Near woods reach this far (m) past the valley edge; far woods from there to FAR_REACH. */
const NEAR_REACH = 55;
const FAR_REACH = 220;
const NEAR_TREES = 700;
const FAR_TREES = 1300;
const BUSHES = 700;
/** Inside the valley (round 2): at most this many trees, bushes and boulders. */
const VALLEY_TREES = 520;
const VALLEY_BUSHES = 260;
const VALLEY_ROCKS = 180;

const SEASON_PINES: Record<Season, number> = { spring: 0x3d5e3d, summer: 0x38573a, autumn: 0x3b503b, winter: 0x3f5546 };
const SEASON_SPRUCE: Record<Season, number> = { spring: 0x2f4a3f, summer: 0x2c463b, autumn: 0x2e4539, winter: 0x354b44 };
/** Oaks go gold in autumn and bare in winter (crowns hidden). */
const SEASON_OAKS: Record<Season, number> = { spring: 0x6b8a42, summer: 0x5e7a3a, autumn: 0xa66c32, winter: 0x000000 };
/** Birches are the lightest green, bright yellow in autumn, bare in winter. */
const SEASON_BIRCH: Record<Season, number> = { spring: 0x8aa452, summer: 0x7a9547, autumn: 0xc9a23c, winter: 0x000000 };
/** Bushes go russet in autumn and twiggy brown in winter. */
const SEASON_BUSHES: Record<Season, number> = { spring: 0x627c3f, summer: 0x586f38, autumn: 0x8c6838, winter: 0x6a5c4c };

type Species = 'pine' | 'spruce' | 'oak' | 'birch' | 'snag';

export interface Forest {
  setSeason(season: Season): void;
  setKit(kit: Kit): void;
  /** Clears valley trees, bushes and boulders under buildings, roads and worn paths. */
  update(state: SimState, bare: Uint8Array, bareRev: number): void;
  /** Placed: near and far trees outside; bushes; and in the valley, what can be standing. */
  counts: { near: number; far: number; bushes: number; valley: number };
}

/** Lowest ground under a footprint, so a trunk on a slope never floats on its downhill side. */
function seat(x: number, z: number, r: number): number {
  return Math.min(terrainHeight(x - r, z - r), terrainHeight(x + r, z - r), terrainHeight(x - r, z + r), terrainHeight(x + r, z + r), terrainHeight(x, z)) - 0.05;
}

/** Which tree grows here: stands that follow the land, with a little mixing. */
function speciesAt(i: number, x: number, z: number, salt: number): Species {
  const r = hash2(i, salt);
  if (r < 0.02) return 'snag';
  const h = terrainHeight(x, z);
  const oakStand = valueNoise(x / 70, z / 70, 307) > 0.58 && h < 30;
  const birchStand = valueNoise(x / 48, z / 48, 311) > 0.6;
  const k = hash2(i, salt + 1);
  if (birchStand) return k < 0.7 ? 'birch' : k < 0.85 ? 'pine' : 'spruce';
  if (oakStand) return k < 0.65 ? 'oak' : k < 0.8 ? 'birch' : 'pine';
  if (h > 18) return k < 0.6 ? 'spruce' : 'pine';
  return k < 0.58 ? 'pine' : k < 0.82 ? 'spruce' : k < 0.93 ? 'birch' : 'oak';
}

interface ValleyItem {
  /** Meshes (by index in the mesh list) and the matrix each instance takes. */
  parts: number[];
  matrix: THREE.Matrix4;
  /** Tiles the item stands on: cleared if any is built on, paved or worn. */
  tiles: number[];
}

export function createForest(scene: THREE.Scene): Forest {
  const pineMat = new THREE.MeshLambertMaterial({ color: SEASON_PINES.spring, vertexColors: true, flatShading: true });
  const spruceMat = new THREE.MeshLambertMaterial({ color: SEASON_SPRUCE.spring, vertexColors: true, flatShading: true });
  const oakMat = new THREE.MeshLambertMaterial({ color: SEASON_OAKS.spring, vertexColors: true, flatShading: true });
  const birchMat = new THREE.MeshLambertMaterial({ color: SEASON_BIRCH.spring, vertexColors: true, flatShading: true });
  const bushMat = new THREE.MeshLambertMaterial({ color: SEASON_BUSHES.spring, vertexColors: true, flatShading: true });
  const trunkMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const near = NEAR_TREES + VALLEY_TREES;
  // [parts, material, cap, casts shadow, voxel size]
  const kinds: [() => Part[], THREE.Material, number, boolean, number][] = [
    [pineCrown, pineMat, near, true, 0.3], // 0
    [pineTrunk, trunkMat, near, true, 0.3], // 1
    [spruceCrown, spruceMat, near, true, 0.3], // 2
    [spruceTrunk, trunkMat, near, true, 0.3], // 3
    [oakCrown, oakMat, near, true, 0.3], // 4
    [oakTrunk, trunkMat, near, true, 0.3], // 5
    [birchCrown, birchMat, near, true, 0.3], // 6
    [birchTrunk, trunkMat, near, true, 0.25], // 7
    [snag, trunkMat, near, true, 0.3], // 8
    [stump, trunkMat, near, true, 0.3], // 9
    [farPine, pineMat, FAR_TREES, false, 0.5], // 10
    [farOak, oakMat, FAR_TREES, false, 0.5], // 11
    [farBirch, birchMat, FAR_TREES, false, 0.5], // 12
    [bush, bushMat, BUSHES + VALLEY_BUSHES, false, 0.3], // 13
    [() => rock(11), trunkMat, VALLEY_ROCKS, true, 0.18], // 14
  ];
  const PARTS: Record<Species, number[]> = { pine: [0, 1], spruce: [2, 3], oak: [4, 5], birch: [6, 7], snag: [8] };
  const STUMP = 9;
  const FAR: Record<Species, number> = { pine: 10, spruce: 10, oak: 11, birch: 12, snag: 10 };
  const BUSH = 13;
  const BOULDER = 14;
  const meshes = kinds.map(([parts, mat, cap, shadow]) => {
    const mesh = new THREE.InstancedMesh(buildGeometry(parts(), 'smooth'), mat, cap);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tilt = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const sv = new THREE.Vector3();
  const put = (idx: number): void => {
    const mesh = meshes[idx]!;
    mesh.setMatrixAt(mesh.count++, m);
  };
  /** Turned at random, leaning a touch, scaled, seated on the ground (into `m`). */
  const pose = (i: number, x: number, z: number, s: number, salt: number, sy = 1): void => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(i, salt) * Math.PI * 2);
    tilt.setFromEuler(e.set((hash2(i, salt + 1) - 0.5) * 0.1, 0, (hash2(i, salt + 2) - 0.5) * 0.1));
    q.premultiply(tilt);
    m.compose(p.set(x, seat(x, z, 0.6 * s), z), q, sv.set(s, s * (0.85 + hash2(i, salt + 3) * 0.4) * sy, s));
  };
  /** A point within `outer` metres of the valley square. */
  const ringPoint = (i: number, salt: number, outer: number): [number, number] => [-outer + hash2(i, salt) * (SPAN + 2 * outer), -outer + hash2(i, salt + 1) * (SPAN + 2 * outer)];
  /** Spruces stand taller and slimmer than their scale; birches a little slimmer. */
  const shape = (sp: Species): number => (sp === 'spruce' ? 1.15 : sp === 'birch' ? 1.05 : 1);

  // ---- Outside the valley (fixed) ----
  let nearCount = 0;
  for (let i = 0; nearCount < NEAR_TREES && i < NEAR_TREES * 12; i++) {
    const [x, z] = ringPoint(i, 401, NEAR_REACH);
    const d = edgeDistance(x, z);
    if (d < 3 || d > NEAR_REACH) continue;
    const f = forestDensity(x, z);
    if (d < 16 && f < 0.5 && hash2(i, 403) < 0.06) {
      pose(i, x, z, 0.8 + hash2(i, 404) * 0.5, 405);
      put(STUMP);
      continue;
    }
    if (hash2(i, 406) > f * f * 0.95 + 0.012) continue;
    // Young, smaller trees at a wood's edge; old, big ones deep inside.
    const s = (0.6 + hash2(i, 407) * 0.55) * (0.8 + f * 0.55);
    const sp = speciesAt(i, x, z, 412);
    pose(i, x, z, s, 408, shape(sp));
    for (const k of PARTS[sp]) put(k);
    nearCount++;
  }
  let farCount = 0;
  for (let i = 0; farCount < FAR_TREES && i < FAR_TREES * 14; i++) {
    const [x, z] = ringPoint(i, 501, FAR_REACH);
    const d = edgeDistance(x, z);
    if (d <= NEAR_REACH || d > FAR_REACH) continue;
    const f = forestDensity(x, z);
    if (hash2(i, 503) > f * f) continue;
    const s = (0.8 + hash2(i, 504) * 0.6) * (0.85 + f * 0.5);
    const sp = speciesAt(i, x, z, 509);
    // A far spruce is the far pine drawn slimmer and taller.
    if (sp === 'spruce') {
      pose(i, x, z, s * 0.82, 505, 1.45);
    } else pose(i, x, z, s, 505);
    put(FAR[sp]);
    farCount++;
  }
  // Bushes: thick along the woods' edges, a few out in the meadows.
  for (let i = 0, n = 0; n < BUSHES && i < BUSHES * 14; i++) {
    const [x, z] = ringPoint(i, 601, 120);
    const d = edgeDistance(x, z);
    if (d < 2 || d > 120) continue;
    const f = forestDensity(x, z);
    const edge = f > 0.08 && f < 0.6 ? 1 - Math.abs(f - 0.3) / 0.3 : 0;
    if (hash2(i, 603) > edge * 0.8 + 0.03) continue;
    const s = 0.55 + hash2(i, 604) * 0.8;
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(i, 605) * Math.PI * 2);
    m.compose(p.set(x, seat(x, z, 0.5 * s), z), q, sv.set(s, s * (0.75 + hash2(i, 606) * 0.4), s));
    put(BUSH);
    n++;
  }
  /** Outside instances come first in every mesh; valley ones are written after them. */
  const base = meshes.map((mesh) => mesh.count);

  // ---- Inside the valley (cleared by the town) ----
  const items: ValleyItem[] = [];
  const tilesUnder = (x: number, z: number, r: number): number[] => {
    const out: number[] = [];
    const x0 = Math.max(0, Math.floor((x - r) / TILE));
    const x1 = Math.min(GRID - 1, Math.floor((x + r) / TILE));
    const z0 = Math.max(0, Math.floor((z - r) / TILE));
    const z1 = Math.min(GRID - 1, Math.floor((z + r) / TILE));
    for (let ty = z0; ty <= z1; ty++) for (let tx = x0; tx <= x1; tx++) out.push(ty * GRID + tx);
    return out;
  };
  const inValley = (i: number, salt: number): [number, number] => [hash2(i, salt) * SPAN, hash2(i, salt + 1) * SPAN];
  let valleyTrees = 0;
  for (let i = 0; valleyTrees < VALLEY_TREES && i < VALLEY_TREES * 30; i++) {
    const [x, z] = inValley(i, 701);
    const f = forestDensity(x, z);
    if (hash2(i, 703) > f * f * 0.75 + 0.004) continue;
    const s = (0.6 + hash2(i, 704) * 0.5) * (0.8 + f * 0.5);
    const sp = speciesAt(i, x, z, 705);
    pose(i, x, z, s, 708, shape(sp));
    items.push({ parts: PARTS[sp], matrix: m.clone(), tiles: tilesUnder(x, z, 0.8 * s) });
    valleyTrees++;
  }
  for (let i = 0, n = 0; n < VALLEY_BUSHES && i < VALLEY_BUSHES * 30; i++) {
    const [x, z] = inValley(i, 801);
    const f = forestDensity(x, z);
    const edge = f > 0.05 && f < 0.55 ? 1 - Math.abs(f - 0.28) / 0.28 : 0;
    if (hash2(i, 803) > edge * 0.6 + rockiness(x, z) * 0.08 + 0.006) continue;
    const s = 0.45 + hash2(i, 804) * 0.65;
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(i, 805) * Math.PI * 2);
    m.compose(p.set(x, seat(x, z, 0.5 * s), z), q, sv.set(s, s * (0.75 + hash2(i, 806) * 0.4), s));
    items.push({ parts: [BUSH], matrix: m.clone(), tiles: tilesUnder(x, z, 0.6 * s) });
    n++;
  }
  for (let i = 0, n = 0; n < VALLEY_ROCKS && i < VALLEY_ROCKS * 40; i++) {
    const [x, z] = inValley(i, 901);
    const rk = rockiness(x, z);
    if (hash2(i, 903) > rk * 0.55 + 0.004) continue;
    // Boulders cluster big in the middle of a rocky patch, small at its edge.
    const s = (0.35 + hash2(i, 904) * 0.6) * (0.7 + rk * 0.9);
    q.setFromEuler(e.set((hash2(i, 906) - 0.5) * 0.4, hash2(i, 905) * Math.PI * 2, (hash2(i, 907) - 0.5) * 0.4));
    m.compose(p.set(x, seat(x, z, 0.5 * s) + 0.05, z), q, sv.set(s, s * (0.7 + hash2(i, 908) * 0.5), s));
    items.push({ parts: [BOULDER], matrix: m.clone(), tiles: tilesUnder(x, z, 0.6 * s) });
    n++;
  }

  const cleared = new Uint8Array(GRID * GRID);
  let lastState: SimState | null = null;
  let lastKey = '';
  const layoutValley = (): void => {
    meshes.forEach((mesh, k) => (mesh.count = base[k]!));
    for (const it of items) {
      if (it.tiles.some((t) => cleared[t])) continue;
      for (const k of it.parts) meshes[k]!.setMatrixAt(meshes[k]!.count++, it.matrix);
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  };
  layoutValley();
  for (const mesh of meshes) mesh.computeBoundingSphere();

  return {
    counts: { near: nearCount, far: farCount, bushes: base[BUSH]!, valley: items.length },
    update(state, bare, bareRev) {
      // A new town grows its woods back.
      if (state !== lastState) {
        cleared.fill(0);
        lastState = state;
        lastKey = '';
      }
      const key = `${state.gridRev}|${state.roadRev}|${bareRev}`;
      if (key === lastKey) return;
      lastKey = key;
      const road = roadMask(state);
      let changed = false;
      for (let t = 0; t < cleared.length; t++) {
        if (!cleared[t] && (state.grid[t] !== 0 || road[t] || bare[t])) {
          cleared[t] = 1;
          changed = true;
        }
      }
      if (changed) layoutValley();
    },
    setSeason(season) {
      pineMat.color.setHex(SEASON_PINES[season]);
      spruceMat.color.setHex(SEASON_SPRUCE[season]);
      oakMat.color.setHex(SEASON_OAKS[season]);
      birchMat.color.setHex(SEASON_BIRCH[season]);
      bushMat.color.setHex(SEASON_BUSHES[season]);
      // Oak and birch crowns are bare in winter.
      for (const k of [4, 6, 11, 12]) meshes[k]!.visible = season !== 'winter';
    },
    setKit(kit) {
      meshes.forEach((mesh, i) => {
        mesh.geometry.dispose();
        mesh.geometry = buildGeometry(kinds[i]![0](), kit, kinds[i]![4]);
      });
    },
  };
}
