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
import { GRID, NODES, TILE, type Season } from '../../sim/config.ts';
import { hash2 } from '../../sim/rng.ts';
import { roadMask } from '../../sim/roads.ts';
import { onCampGround } from '../../sim/nodes.ts';
import { currentValley } from '../../sim/land.ts';
import { tileOfMetres } from '../../sim/grid.ts';
import type { SimState } from '../../sim/types.ts';
import { buildGeometry, type Kit, type Part } from '../props.ts';
import {
  birchCrown, birchTrunk, branches, bush, fallenLog, farBirch, fern, mossyRock, mushrooms, farOak, farPine, oakCrown, oakTrunk, pineCrown, pineSnow, pineTrunk, rock, snag, spruceCrown, spruceSnow, spruceTrunk,
  stump,
} from './nature.ts';
import { sway } from './wind.ts';
import { QUALITY, type QualityDef } from '../quality.ts';
import { edgeDistance, forestDensity, rockiness, terrainHeight, valueNoise } from './terrain.ts';

const SPAN = GRID * TILE;
/** Near woods reach this far (m) past the valley edge; far woods from there to FAR_REACH. */
const NEAR_REACH = 55;
const FAR_REACH = 220;
const NEAR_TREES = 700;
const FAR_TREES = 1300;
const BUSHES = 700;
/** Inside the valley (round 2): at most this many trees, bushes and boulders. */
/** The sim's tree nodes are these placements (src/sim/nodes.ts, same hashes): draw every one. */
const VALLEY_TREES = NODES.trees;
// M6: the valley is 256 m (4× the area): its undergrowth ×3.
const VALLEY_BUSHES = 780;
const VALLEY_ROCKS = 540;
/** Round 3: ferns (bracken) under the woods' edges, outside and in the valley. */
const FERNS = 900;
const VALLEY_FERNS = 900;
/** Round 4: the forest floor, outside and in the valley's groves (cleared like bushes). */
const LOGS = 320;
const VALLEY_LOGS = 270;
const BRANCHES = 420;
const VALLEY_BRANCHES = 420;
const SHROOMS = 260;
const VALLEY_SHROOMS = 240;
const MOSSY = 160;
const VALLEY_MOSSY = 180;

// Round 3 (owner's ask: trees by season). Each crown and bush gets its own colour from its
// kind's palette for the season, picked by a hash of where it stands: fresh light greens in
// spring with white and pink blossom on some bushes, full greens in summer, oaks turning orange,
// red, gold and brown and birches gold in autumn (a few still green, a few already bare), bare
// broadleaves and snow on the conifers in winter. Dead snags never change.
type Palette = readonly (readonly [number, number])[]; // [colour, weight]
const PAL: Record<'pine' | 'spruce' | 'oak' | 'birch' | 'bush' | 'farPine' | 'fern' | 'shroom', Record<Season, Palette>> = {
  pine: { spring: [[0x44683f, 1]], summer: [[0x38573a, 1]], autumn: [[0x3b503b, 1]], winter: [[0x3c5243, 1]] },
  spruce: { spring: [[0x33513f, 1]], summer: [[0x2c463b, 1]], autumn: [[0x2e4539, 1]], winter: [[0x33493f, 1]] },
  oak: {
    spring: [[0x7e9f45, 3], [0x93b354, 2], [0x6f8f3e, 2]],
    summer: [[0x5e7a3a, 3], [0x557236, 2], [0x6a8440, 1]],
    autumn: [[0xb8652a, 3], [0x9c3d24, 2], [0xc8973a, 2], [0x8c6a33, 2], [0x6c7a38, 1]],
    winter: [[0x000000, 1]],
  },
  birch: {
    spring: [[0x9cbc5a, 3], [0xacc866, 2]],
    summer: [[0x7a9547, 3], [0x84a04e, 2]],
    autumn: [[0xd9b03c, 4], [0xe6c75a, 2], [0xc28d2c, 2], [0x9fa040, 1]],
    winter: [[0x000000, 1]],
  },
  bush: {
    spring: [[0x6a8a42, 5], [0x7a9a48, 3], [0xe9e4e2, 2], [0xe2b6c6, 2]],
    summer: [[0x586f38, 3], [0x60793c, 2]],
    autumn: [[0x9a3a26, 2], [0xa8622c, 2], [0x8c6838, 2], [0x6f6a34, 1]],
    winter: [[0x6a5c4c, 3], [0x5c5044, 2], [0xa9aeae, 1]],
  },
  farPine: { spring: [[0x44683f, 1]], summer: [[0x38573a, 1]], autumn: [[0x3b503b, 1]], winter: [[0x7d8f88, 1]] },
  // Bracken: bright in spring, rust in autumn, dead brown and flattened-looking in winter.
  fern: {
    spring: [[0x7fa246, 3], [0x8eb050, 2]],
    summer: [[0x5f8037, 3], [0x6b8a3c, 2]],
    autumn: [[0xa2582a, 3], [0xb87434, 2], [0x8d6a36, 1]],
    winter: [[0x6e5440, 3], [0x5e4a3a, 2]],
  },
  // Mushrooms: browns and tans with the odd red cap; most in autumn, none in winter (hidden).
  shroom: {
    spring: [[0xc9b08a, 3], [0x9c7a52, 2]],
    summer: [[0xc9b08a, 3], [0x9c7a52, 2], [0xb0402e, 1]],
    autumn: [[0xb98a52, 3], [0x8a5f38, 2], [0xb63a28, 2], [0xd9c49a, 1]],
    winter: [[0x9c7a52, 1]],
  },
};
/** Autumn: this share of broadleaf crowns has already dropped its leaves (hidden like winter). */
const AUTUMN_BARE = 0.12;

function pick(pal: Palette, h: number): number {
  let total = 0;
  for (const [, w] of pal) total += w;
  let t = h * total;
  for (const [c, w] of pal) {
    if (t < w) return c;
    t -= w;
  }
  return pal[pal.length - 1]![0];
}

const WHITE = new THREE.Color(0xffffff);

type Species = 'pine' | 'spruce' | 'oak' | 'birch' | 'snag';

export interface Forest {
  setSeason(season: Season): void;
  setKit(kit: Kit): void;
  /** Round 4: ferns, forest floor and far woods by the quality setting. */
  setQuality(q: QualityDef): void;
  /** Clears bushes and boulders under buildings, roads and worn paths; valley trees follow the sim's nodes (M5). */
  update(state: SimState, bare: Uint8Array, bareRev: number): void;
  /** Placed: near and far trees outside; bushes; and in the valley, what can be standing. */
  counts: { near: number; far: number; bushes: number; valley: number };
  /**
   * Round 5: what a unit can't walk through in the valley (trunks, bushes, logs, boulders), as
   * flat [x, z, radius, ...] for what's still standing; `obstacleRev` changes when it does.
   */
  obstacles: Float32Array;
  obstacleRev: number;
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
  /** M5: a valley tree's placement index; the sim's node of that index says tree, stump or gone. */
  tree?: number;
  /** Round 5: circles units walk round, [x, z, r, ...] (none for ferns, twigs, mushrooms). */
  block: number[];
}

/**
 * Round 5: what a forest-floor piece blocks. A fallen log (3.4 m along its local x) is three
 * circles along its length; a mossy rock one; branches and mushrooms are stepped over.
 */
function floorBlock(k: 'log' | 'rock' | null, m: THREE.Matrix4): number[] {
  const e = m.elements;
  const x = e[12]!;
  const z = e[14]!;
  const sc = Math.hypot(e[0]!, e[1]!, e[2]!);
  if (k === 'rock') return [x, z, 0.5 * sc];
  if (k !== 'log') return [];
  const ax = e[0]! / sc;
  const az = e[2]! / sc;
  const out: number[] = [];
  for (const t of [-1.15, 0, 1.15]) out.push(x + ax * t * sc, z + az * t * sc, 0.32 * sc);
  return out;
}

export function createForest(scene: THREE.Scene): Forest {
  /** Round 4: simpler oak and birch crowns at Low quality. */
  let lite = false;
  let kit: Kit = 'smooth';
  const leafMat = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
  // Round 3: crowns, bushes and ferns sway a little in the wind (vertex shader, no CPU).
  const pineMat = sway(leafMat(), 0.008);
  const spruceMat = sway(leafMat(), 0.006);
  const oakMat = sway(leafMat(), 0.012);
  const birchMat = sway(leafMat(), 0.016);
  const bushMat = sway(leafMat(), 0.03);
  const fernMat = sway(leafMat(), 0.09);
  const shroomMat = leafMat();
  const farPineMat = leafMat();
  const snowMat = new THREE.MeshLambertMaterial({ color: 0xf2f5f8, vertexColors: true, flatShading: true });
  const trunkMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const near = NEAR_TREES + VALLEY_TREES;
  // [parts, material, cap, casts shadow, voxel size]
  const kinds: [() => Part[], THREE.Material, number, boolean, number][] = [
    [pineCrown, pineMat, near, true, 0.3], // 0
    [pineTrunk, trunkMat, near, true, 0.3], // 1
    [spruceCrown, spruceMat, near, true, 0.3], // 2
    [spruceTrunk, trunkMat, near, true, 0.3], // 3
    [() => oakCrown(lite), oakMat, near, true, 0.3], // 4
    [oakTrunk, trunkMat, near, true, 0.3], // 5
    [() => birchCrown(lite), birchMat, near, true, 0.3], // 6
    [birchTrunk, trunkMat, near, true, 0.25], // 7
    [snag, trunkMat, near, true, 0.3], // 8
    [stump, trunkMat, near, true, 0.3], // 9
    [farPine, farPineMat, FAR_TREES, false, 0.5], // 10
    [farOak, oakMat, FAR_TREES, false, 0.5], // 11
    [farBirch, birchMat, FAR_TREES, false, 0.5], // 12
    [bush, bushMat, BUSHES + VALLEY_BUSHES, false, 0.3], // 13
    [() => rock(11), trunkMat, VALLEY_ROCKS, true, 0.18], // 14
    [pineSnow, snowMat, near, false, 0.3], // 15: winter only, follows the pine crowns
    [spruceSnow, snowMat, near, false, 0.3], // 16: follows the spruce crowns
    [fern, fernMat, FERNS + VALLEY_FERNS, false, 0.15], // 17
    [fallenLog, trunkMat, LOGS + VALLEY_LOGS, true, 0.2], // 18
    [branches, trunkMat, BRANCHES + VALLEY_BRANCHES, false, 0.1], // 19
    [mushrooms, shroomMat, SHROOMS + VALLEY_SHROOMS, false, 0.08], // 20
    [() => mossyRock(23), trunkMat, MOSSY + VALLEY_MOSSY, true, 0.18], // 21
  ];
  /** Which palette colours each mesh's instances (crowns, far trees, bushes). */
  const TINT: Partial<Record<number, keyof typeof PAL>> = { 0: 'pine', 2: 'spruce', 4: 'oak', 6: 'birch', 10: 'farPine', 11: 'oak', 12: 'birch', 13: 'bush', 17: 'fern', 20: 'shroom' };
  const SNOW: [number, number][] = [[15, 0], [16, 2]];
  const PARTS: Record<Species, number[]> = { pine: [0, 1], spruce: [2, 3], oak: [4, 5], birch: [6, 7], snag: [8] };
  const STUMP = 9;
  const FAR: Record<Species, number> = { pine: 10, spruce: 10, oak: 11, birch: 12, snag: 10 };
  const BUSH = 13;
  const BOULDER = 14;
  const FERN = 17;
  const LOG = 18;
  const TWIGS = 19;
  const SHROOM = 20;
  const MOSSY_ROCK = 21;
  const FLOOR = [LOG, TWIGS, SHROOM, MOSSY_ROCK];
  const meshes = kinds.map(([parts, mat, cap, shadow]) => {
    const mesh = new THREE.InstancedMesh(buildGeometry(parts(), 'smooth'), mat, cap);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  for (const k of Object.keys(TINT)) {
    const mesh = meshes[Number(k)]!;
    for (let i = 0; i < mesh.instanceMatrix.count; i++) mesh.setColorAt(i, WHITE);
  }
  for (const [k] of SNOW) meshes[k]!.visible = false;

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
  // Ferns: in drifts under the edges of the woods, none out in open meadow.
  for (let i = 0, n = 0; n < FERNS && i < FERNS * 16; i++) {
    const [x, z] = ringPoint(i, 651, 80);
    const d = edgeDistance(x, z);
    if (d < 1 || d > 80) continue;
    const f = forestDensity(x, z);
    const edge = f > 0.15 && f < 0.75 ? 1 - Math.abs(f - 0.42) / 0.33 : 0;
    // Drifts: a slow noise gathers them in patches.
    if (hash2(i, 653) > edge * valueNoise(x * 0.09, z * 0.09, 657) * 1.4) continue;
    const s = 0.6 + hash2(i, 654) * 0.7;
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(i, 655) * Math.PI * 2);
    m.compose(p.set(x, seat(x, z, 0.4 * s) - 0.03, z), q, sv.set(s, s * (0.8 + hash2(i, 656) * 0.4), s));
    put(FERN);
    n++;
  }
  // Round 4, the forest floor: fallen logs, branches, mushrooms and mossy rocks under the trees.
  const qTilt = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  /** A fallen log along its yaw, tilted to the slope so neither end floats (into `m`). */
  const lay = (i: number, x: number, z: number, s: number, salt: number): void => {
    const yaw = hash2(i, salt) * Math.PI * 2;
    const half = 1.7 * s;
    const dx = Math.cos(yaw) * half;
    const dz = -Math.sin(yaw) * half;
    const h0 = terrainHeight(x - dx, z - dz);
    const h1 = terrainHeight(x + dx, z + dz);
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
    qTilt.setFromAxisAngle(zAxis, Math.atan2(h1 - h0, 2 * half));
    q.multiply(qTilt);
    m.compose(p.set(x, (h0 + h1) / 2 - 0.06 * s, z), q, sv.set(s, s, s));
  };
  /** Where the floor detail goes: under the woods (density), with a little in their edges. */
  const floorPlace = (k: number, f: number, i: number, x: number, z: number, salt: number): boolean => {
    if (hash2(i, salt) > (f - 0.25) * 1.4) return false;
    if (k === LOG) lay(i, x, z, 0.7 + hash2(i, salt + 1) * 0.5, salt + 2);
    else {
      const s = k === MOSSY_ROCK ? 0.6 + hash2(i, salt + 1) * 0.8 : 0.8 + hash2(i, salt + 1) * 0.5;
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(i, salt + 2) * Math.PI * 2);
      m.compose(p.set(x, k === MOSSY_ROCK ? seat(x, z, 0.4 * s) + 0.05 : terrainHeight(x, z) - 0.01, z), q, sv.set(s, s * (k === MOSSY_ROCK ? 0.7 + hash2(i, salt + 3) * 0.5 : 1), s));
    }
    return true;
  };
  const FLOOR_COUNTS: [number, number, number][] = [[LOG, LOGS, 1001], [TWIGS, BRANCHES, 1101], [SHROOM, SHROOMS, 1201], [MOSSY_ROCK, MOSSY, 1301]];
  for (const [k, cap, salt] of FLOOR_COUNTS) {
    for (let i = 0, n = 0; n < cap && i < cap * 20; i++) {
      const [x, z] = ringPoint(i, salt, NEAR_REACH);
      const d = edgeDistance(x, z);
      if (d < 2 || d > NEAR_REACH) continue;
      if (!floorPlace(k, forestDensity(x, z), i, x, z, salt + 5)) continue;
      put(k);
      n++;
    }
  }
  /** Outside instances come first in every mesh; valley ones are written after them. */
  const base = meshes.map((mesh) => mesh.count);
  /** The outside instances as placed, so autumn's shrunk crowns can be put back. */
  const outside = meshes.map((mesh) => (mesh.instanceMatrix.array as Float32Array).slice(0, mesh.count * 16));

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
  // M6: a camp's ground stays clear (the sim skips the same trees, src/sim/nodes.ts).
  const valley = currentValley();
  const onCamp = (x: number, z: number): boolean => onCampGround(valley, tileOfMetres(x), tileOfMetres(z));
  let valleyTrees = 0;
  for (let i = 0; valleyTrees < VALLEY_TREES && i < VALLEY_TREES * 30; i++) {
    const [x, z] = inValley(i, 701);
    const f = forestDensity(x, z);
    if (hash2(i, 703) > f * f * 0.75 + 0.004) continue;
    if (onCamp(x, z)) continue;
    const s = (0.6 + hash2(i, 704) * 0.5) * (0.8 + f * 0.5);
    const sp = speciesAt(i, x, z, 705);
    pose(i, x, z, s, 708, shape(sp));
    items.push({ parts: PARTS[sp], matrix: m.clone(), tiles: tilesUnder(x, z, 0.8 * s), block: [x, z, (sp === 'oak' ? 0.34 : 0.26) * s], tree: i });
    valleyTrees++;
  }
  for (let i = 0, n = 0; n < VALLEY_BUSHES && i < VALLEY_BUSHES * 30; i++) {
    const [x, z] = inValley(i, 801);
    const f = forestDensity(x, z);
    const edge = f > 0.05 && f < 0.55 ? 1 - Math.abs(f - 0.28) / 0.28 : 0;
    if (hash2(i, 803) > edge * 0.6 + rockiness(x, z) * 0.08 + 0.006 || onCamp(x, z)) continue;
    const s = 0.45 + hash2(i, 804) * 0.65;
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(i, 805) * Math.PI * 2);
    m.compose(p.set(x, seat(x, z, 0.5 * s), z), q, sv.set(s, s * (0.75 + hash2(i, 806) * 0.4), s));
    items.push({ parts: [BUSH], matrix: m.clone(), tiles: tilesUnder(x, z, 0.6 * s), block: [x, z, 0.42 * s] });
    n++;
  }
  for (let i = 0, n = 0; n < VALLEY_FERNS && i < VALLEY_FERNS * 30; i++) {
    const [x, z] = inValley(i, 851);
    const f = forestDensity(x, z);
    const edge = f > 0.12 && f < 0.7 ? 1 - Math.abs(f - 0.38) / 0.32 : 0;
    if (hash2(i, 853) > edge * valueNoise(x * 0.09, z * 0.09, 657) * 1.2 || onCamp(x, z)) continue;
    const s = 0.55 + hash2(i, 854) * 0.6;
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(i, 855) * Math.PI * 2);
    m.compose(p.set(x, seat(x, z, 0.4 * s) - 0.03, z), q, sv.set(s, s * (0.8 + hash2(i, 856) * 0.4), s));
    items.push({ parts: [FERN], matrix: m.clone(), tiles: tilesUnder(x, z, 0.5 * s), block: [] });
    n++;
  }
  const VALLEY_FLOOR: [number, number, number][] = [[LOG, VALLEY_LOGS, 1401], [TWIGS, VALLEY_BRANCHES, 1501], [SHROOM, VALLEY_SHROOMS, 1601], [MOSSY_ROCK, VALLEY_MOSSY, 1701]];
  for (const [k, cap, salt] of VALLEY_FLOOR) {
    for (let i = 0, n = 0; n < cap && i < cap * 30; i++) {
      const [x, z] = inValley(i, salt);
      if (onCamp(x, z) || !floorPlace(k, forestDensity(x, z), i, x, z, salt + 5)) continue;
      items.push({ parts: [k], matrix: m.clone(), tiles: tilesUnder(x, z, k === LOG ? 1.7 : 0.5), block: floorBlock(k === LOG ? 'log' : k === MOSSY_ROCK ? 'rock' : null, m) });
      n++;
    }
  }
  for (let i = 0, n = 0; n < VALLEY_ROCKS && i < VALLEY_ROCKS * 40; i++) {
    const [x, z] = inValley(i, 901);
    const rk = rockiness(x, z);
    if (hash2(i, 903) > rk * 0.55 + 0.004 || onCamp(x, z)) continue;
    // Boulders cluster big in the middle of a rocky patch, small at its edge.
    const s = (0.35 + hash2(i, 904) * 0.6) * (0.7 + rk * 0.9);
    q.setFromEuler(e.set((hash2(i, 906) - 0.5) * 0.4, hash2(i, 905) * Math.PI * 2, (hash2(i, 907) - 0.5) * 0.4));
    m.compose(p.set(x, seat(x, z, 0.5 * s) + 0.05, z), q, sv.set(s, s * (0.7 + hash2(i, 908) * 0.5), s));
    items.push({ parts: [BOULDER], matrix: m.clone(), tiles: tilesUnder(x, z, 0.6 * s), block: [x, z, 0.62 * s] });
    n++;
  }

  let season: Season = 'spring';
  const col = new THREE.Color();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  /** Season colours per instance, picked by where it stands; autumn's early-bare broadleaves shrink to nothing. */
  const recolour = (): void => {
    for (const [ks, kind] of Object.entries(TINT)) {
      const k = Number(ks);
      const mesh = meshes[k]!;
      const arr = mesh.instanceMatrix.array;
      const broadleaf = kind === 'oak' || kind === 'birch';
      // Far woods may be thinned by quality: colour all of them, so raising it shows the right colours.
      const n = k >= 10 && k <= 12 ? Math.max(mesh.count, base[k]!) : mesh.count;
      for (let i = 0; i < n; i++) {
        const x = arr[i * 16 + 12]!;
        const z = arr[i * 16 + 14]!;
        const h = hash2(Math.round(x * 8) + 7919, Math.round(z * 8) - 104729);
        col.setHex(pick(PAL[kind!][season], h));
        // A little lightness variation within each colour.
        col.multiplyScalar(0.9 + hash2(Math.round(z * 8), Math.round(x * 8)) * 0.2);
        if (season === 'autumn' && broadleaf && h > 1 - AUTUMN_BARE) col.setRGB(0, 0, 0);
        mesh.setColorAt(i, col);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    // Early-bare autumn crowns: black would read as a dark blob, so shrink them away instead.
    for (const k of [4, 6, 11, 12]) {
      const mesh = meshes[k]!;
      if (season !== 'autumn') continue;
      for (let i = 0, n = k >= 11 ? Math.max(mesh.count, base[k]!) : mesh.count; i < n; i++) {
        mesh.getColorAt(i, col);
        if (col.r === 0 && col.g === 0 && col.b === 0) mesh.setMatrixAt(i, hidden);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    // Snow follows the conifer crowns.
    for (const [ks, kc] of SNOW) {
      const snow = meshes[ks]!;
      const crown = meshes[kc]!;
      snow.visible = season === 'winter';
      if (!snow.visible) continue;
      snow.count = crown.count;
      (snow.instanceMatrix.array as Float32Array).set((crown.instanceMatrix.array as Float32Array).subarray(0, crown.count * 16));
      snow.instanceMatrix.needsUpdate = true;
    }
  };

  let quality: QualityDef = QUALITY.high;
  /** Far woods thinned by count (they're placed in hash order); ferns, floor and mushrooms by visibility. */
  const applyQuality = (): void => {
    for (const k of [10, 11, 12]) meshes[k]!.count = Math.floor(base[k]! * quality.farTrees);
    meshes[FERN]!.visible = quality.ferns;
    for (const k of FLOOR) meshes[k]!.visible = quality.floor && (k !== SHROOM || season !== 'winter');
  };
  const cleared = new Uint8Array(GRID * GRID);
  let obstacles = new Float32Array(0);
  let obstacleRev = 0;
  let lastState: SimState | null = null;
  let lastKey = '';
  /** M5: valley tree placement index -> the sim's node index (nodes are never removed). */
  let treeNode = new Map<number, number>();
  const layoutValley = (): void => {
    meshes.forEach((mesh, k) => {
      mesh.count = base[k]!;
      (mesh.instanceMatrix.array as Float32Array).set(outside[k]!);
    });
    const nodes = lastState?.nodes;
    const block: number[] = [];
    for (const it of items) {
      if (it.tree !== undefined && nodes) {
        // The sim says: standing, a stump growing back, or cleared for good.
        const k = treeNode.get(it.tree);
        const n = k === undefined ? undefined : nodes[k];
        if (n) {
          const parts = n.left > 0 ? it.parts : n.grow > 0 ? [STUMP] : [];
          for (const p of parts) meshes[p]!.setMatrixAt(meshes[p]!.count++, it.matrix);
          if (n.left > 0) for (const v of it.block) block.push(v);
          continue;
        }
      }
      if (it.tiles.some((t) => cleared[t])) continue;
      for (const k of it.parts) meshes[k]!.setMatrixAt(meshes[k]!.count++, it.matrix);
      for (const v of it.block) block.push(v);
    }
    obstacles = new Float32Array(block);
    obstacleRev++;
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    recolour();
    applyQuality();
  };
  layoutValley();
  for (const mesh of meshes) mesh.computeBoundingSphere();

  return {
    counts: { near: nearCount, far: farCount, bushes: base[BUSH]!, valley: items.length },
    get obstacles() {
      return obstacles;
    },
    get obstacleRev() {
      return obstacleRev;
    },
    update(state, bare, bareRev) {
      // A new town grows its woods back.
      if (state !== lastState) {
        cleared.fill(0);
        lastState = state;
        lastKey = '';
        treeNode = new Map();
        state.nodes.forEach((n, k) => {
          if (n.kind === 'tree') treeNode.set(n.i, k);
        });
      }
      const key = `${state.gridRev}|${state.roadRev}|${bareRev}|${state.nodeRev}`;
      if (key === lastKey) return;
      const nodesOnly = lastKey !== '' && lastKey.slice(0, lastKey.lastIndexOf('|')) === key.slice(0, key.lastIndexOf('|'));
      lastKey = key;
      if (nodesOnly) {
        layoutValley();
        return;
      }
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
    setSeason(next) {
      const wasAutumn = season === 'autumn';
      season = next;
      // Oak and birch crowns are bare in winter.
      for (const k of [4, 6, 11, 12]) meshes[k]!.visible = season !== 'winter';
      // Leaving autumn puts its shrunk crowns back.
      if (wasAutumn) layoutValley();
      else recolour();
      applyQuality();
    },
    setQuality(q) {
      quality = q;
      if (q.liteCrowns !== lite) {
        lite = q.liteCrowns;
        for (const k of [4, 6]) {
          meshes[k]!.geometry.dispose();
          meshes[k]!.geometry = buildGeometry(kinds[k]![0](), kit, kinds[k]![4]);
        }
      }
      applyQuality();
    },
    setKit(next) {
      kit = next;
      meshes.forEach((mesh, i) => {
        mesh.geometry.dispose();
        mesh.geometry = buildGeometry(kinds[i]![0](), kit, kinds[i]![4]);
      });
    },
  };
}
