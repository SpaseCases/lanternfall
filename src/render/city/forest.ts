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
import type { TreeLook } from '../fallingView.ts';
import { inSections } from '../lean.ts';
import { DAY_TICKS, FORESTER, GRID, NODES, TILE, type Season } from '../../sim/config.ts';
import { charredTrees } from '../../sim/fire.ts';
import { hash2 } from '../../sim/rng.ts';
import { isField } from '../../sim/fields.ts';
import { bushTiles } from '../bushes.ts';
import { roadMask } from '../../sim/roads.ts';
import { keptTree, onCampGround, plantSpot, TREE_TRIES } from '../../sim/nodes.ts';
import { currentValley, landSurface } from '../../sim/land.ts';
import { BANK_COUNTS, bankPieces, offWater, shoreDistance, type BankKind } from './banks.ts';
import { tileOfMetres } from '../../sim/grid.ts';
import { CORE, CREEK, WATER } from '../../sim/landgen.ts';
import type { SimState } from '../../sim/types.ts';
import { buildGeometry, type Kit, type Part } from '../props.ts';
import {
  birchCrown, birchFine, birchTrunk, birchTwigs, branches, bush, fallenLog, farBareBirch, farBareOak, farBirch, fern, mossyRock, mushrooms, pebbles, reeds, riverStone, sedge, farOak, farPine, oakCrown, oakFine, oakTrunk, oakTwigs,
  pineCrown, pineFine, pineSnow, pineTrunk, rock, snag, spruceCrown, spruceFine, spruceSnow, spruceTrunk, sapling, stump,
} from './nature.ts';
import { grain, type Grain } from './grain.ts';
import { sway } from './wind.ts';
import { QUALITY, type QualityDef } from '../quality.ts';
import { edgeDistance, forestDensity, mountainBare, mountainShape, riverPast, rockiness, smooth, terrainHeight, valueNoise } from './terrain.ts';

/** 7e: drawn tree sizes: every tree this much bigger than the sim's size; giants this much (one in about 15 overall). */
export const TREE_GROW = 1.25;
export const GIANT = 2;
const GIANT_BASE = 0.035;
const GIANT_DEEP = 0.22;

/** Nature look: leaf sprays (trees within `quality.treeFine` of the camera) are drawn on at most this many of a kind. */
const FINE_CAP = 1500;
/** Light bouncing about inside leaves: shaded foliage takes this much more of the sky's light than a wall would. */
const LEAF_LIFT = 1.8;
/** 13: the far trees' meshes (`kinds`), drawn in squares. */
const SECTIONED = [10, 11, 12, 29, 30];

const SPAN = GRID * TILE;
/** Near woods reach this far (m) past the valley edge; far woods from there to FAR_REACH. */
const NEAR_REACH = 55;
const FAR_REACH = 220;
const NEAR_TREES = 700;
const FAR_TREES = 2400;
/** Nature look: conifers on the lower flanks of the valley's mountains, where nobody walks or builds (render only). */
const MOUNTAIN_TREES = 1400;
const BUSHES = 700;
/** Inside the valley (round 2): at most this many trees, bushes and boulders. */
/** The sim's tree nodes are these placements (src/sim/nodes.ts, same hashes): draw every one. */
const VALLEY_TREES = NODES.trees;
/** 6e: room for trees a forester's workers plant (saplings, grown trees and their stumps), past the valley's own. */
const PLANTED = 2048;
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
const PAL: Record<'pine' | 'spruce' | 'oak' | 'birch' | 'bush' | 'farPine' | 'fern' | 'shroom' | 'reed' | 'sedge' | 'wetStone', Record<Season, Palette>> = {
  pine: { spring: [[0x4d7647, 1]], summer: [[0x3f6242, 1]], autumn: [[0x435a43, 1]], winter: [[0x445d4c, 1]] },
  spruce: { spring: [[0x3a5c47, 1]], summer: [[0x324f43, 1]], autumn: [[0x344e40, 1]], winter: [[0x3a5247, 1]] },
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
  farPine: { spring: [[0x4d7647, 1]], summer: [[0x3f6242, 1]], autumn: [[0x435a43, 1]], winter: [[0x7d8f88, 1]] },
  // Bracken: bright in spring, rust in autumn, dead brown and flattened-looking in winter.
  fern: {
    spring: [[0x7fa246, 3], [0x8eb050, 2]],
    summer: [[0x5f8037, 3], [0x6b8a3c, 2]],
    autumn: [[0xa2582a, 3], [0xb87434, 2], [0x8d6a36, 1]],
    winter: [[0x6e5440, 3], [0x5e4a3a, 2]],
  },
  // Stage 5: reeds and sedge by the water, straw that stands through the winter; river stones, grey and brown, snow-dusted in winter.
  reed: {
    spring: [[0x86a34c, 3], [0x9aac5a, 1]],
    summer: [[0x64853a, 3], [0x748f42, 2]],
    autumn: [[0xb5924a, 3], [0x9a8444, 2]],
    winter: [[0xa38d62, 3], [0x927c56, 2]],
  },
  sedge: {
    spring: [[0x7c9f44, 3], [0x8cab4e, 2]],
    summer: [[0x5c7c36, 3], [0x6d883c, 2]],
    autumn: [[0x8f8440, 3], [0xa8904a, 2]],
    winter: [[0x9a875f, 3], [0x857450, 1]],
  },
  wetStone: {
    spring: [[0x8f8c84, 3], [0x7d7a74, 2], [0x968a76, 2]],
    summer: [[0x928e85, 3], [0x807c75, 2], [0x998c77, 2]],
    autumn: [[0x8a867e, 3], [0x7a766f, 2], [0x8e816e, 2]],
    winter: [[0xb4b8ba, 3], [0x9c9d9c, 2], [0xc8ced2, 2]],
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
  treeLook(state: SimState, k: number): TreeLook | null;
  setSeason(season: Season): void;
  setKit(kit: Kit): void;
  /** Round 4: ferns, forest floor and far woods by the quality setting. */
  setQuality(q: QualityDef): void;
  /** Clears bushes and boulders under buildings, roads and worn paths; valley trees follow the sim's nodes (M5). */
  /** `trod`: tiles worn into a path (pathView.ts); `trodRev` goes up when they change. */
  update(state: SimState, bare: Uint8Array, bareRev: number, trod?: Uint8Array, trodRev?: number): void;
  /** Placed: near and far trees outside; bushes; and in the valley, what can be standing. */
  counts: { near: number; far: number; bushes: number; valley: number };
  /**
   * Round 5: what a unit can't walk through in the valley (trunks, bushes, logs, boulders), as
   * flat [x, z, radius, ...] for what's still standing; `obstacleRev` changes when it does.
   */
  obstacles: Float32Array;
  obstacleRev: number;
  /**
   * 6d: the camera's ground position and its height over it; trees near it are full models, the rest far ones.
   * `sx, sz, sr`: the middle and reach of the ground whose shadows show; only trees in it are drawn into the shadow map.
   */
  setView(x: number, z: number, up: number, sx: number, sz: number, sr: number): void;
}

/** 6d: a tree drawn full near the camera and as a far model past it (the far matrix is slimmer and taller for a spruce). */
interface LodTree {
  x: number;
  z: number;
  sp: Species;
  near: THREE.Matrix4;
  far: THREE.Matrix4;
  /** Season colours (near crown, far model; r g b each) and the season they're for; bare: an autumn broadleaf already bare. */
  col: Float32Array;
  colSeason: Season | null;
  bare: boolean;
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
  /** Stage 5: by the water; drawn while its rank is under the quality's share, and never on a tree, stone or ore. */
  bank?: number;
  /** Round 5: circles units walk round, [x, z, r, ...] (none for ferns, twigs, mushrooms). */
  block: number[];
  /** 6d: a tree's near and far poses (drawn by the camera split, not with the fixed items). */
  lod?: LodTree;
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
  const leaves = (amp: number, kind: Grain): THREE.MeshLambertMaterial => grain(sway(leafMat(), amp, LEAF_LIFT), kind);
  const pineMat = leaves(0.008, 'needle');
  const spruceMat = leaves(0.006, 'needle');
  const oakMat = leaves(0.012, 'leaf');
  const birchMat = leaves(0.016, 'leaf');
  const bushMat = leaves(0.03, 'leaf');
  const fernMat = leaves(0.09, 'leaf');
  fernMat.side = THREE.DoubleSide;
  // Reeds and sedge are lit like the ground they stand on, as the grass is (thin blades have no dark side).
  const reedMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide });
  sway(reedMat, 0.07);
  const swayed = reedMat.onBeforeCompile;
  reedMat.onBeforeCompile = (shader, gl) => {
    swayed.call(reedMat, shader, gl);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  };
  reedMat.customProgramCacheKey = () => 'reeds';
  // The leaf sprays move with their crown (same sway) and show from both sides.
  const fineMat = (amp: number, kind: Grain): THREE.MeshLambertMaterial => {
    const mat = leaves(amp, kind);
    mat.side = THREE.DoubleSide;
    return mat;
  };
  const shroomMat = leafMat();
  const farPineMat = sway(leafMat(), 0, LEAF_LIFT);
  const snowMat = new THREE.MeshLambertMaterial({ color: 0xf2f5f8, vertexColors: true, flatShading: true });
  const trunkMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  /** 13: the same for meshes with a colour per instance: one material for both had its shader looked up twice a frame. */
  const wetMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const barkMat = grain(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 'bark');
  const birchBarkMat = grain(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 'birch');
  // No depth: at a few centimetres each, the pixel looks' outlines would draw them all black (they're drawn after the ground).
  const pebbleMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, depthWrite: false });
  // Lit mostly from above, or all you see from the bank is their dark sides.
  pebbleMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(normal * 0.45 + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  };
  pebbleMat.customProgramCacheKey = () => 'pebbles';
  const saplingMat = sway(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 0.03);
  const near = NEAR_TREES + VALLEY_TREES + MOUNTAIN_TREES + PLANTED;
  // [parts, material, cap, casts shadow, voxel size]
  const kinds: [() => Part[], THREE.Material, number, boolean, number][] = [
    [pineCrown, pineMat, near, true, 0.3], // 0
    [pineTrunk, barkMat, near, true, 0.3], // 1
    [spruceCrown, spruceMat, near, true, 0.3], // 2
    [spruceTrunk, barkMat, near, true, 0.3], // 3
    [() => oakCrown(lite), oakMat, near, true, 0.3], // 4
    [oakTrunk, barkMat, near, true, 0.3], // 5
    [() => birchCrown(lite), birchMat, near, true, 0.3], // 6
    [birchTrunk, birchBarkMat, near, true, 0.25], // 7
    [snag, barkMat, near, true, 0.3], // 8
    [stump, barkMat, near, true, 0.3], // 9
    [farPine, farPineMat, FAR_TREES + near, false, 0.5], // 10: 6d also every tree past the camera's near band
    [farOak, oakMat, FAR_TREES + near, false, 0.5], // 11
    [farBirch, birchMat, FAR_TREES + near, false, 0.5], // 12
    [bush, bushMat, BUSHES + VALLEY_BUSHES, false, 0.3], // 13
    [() => rock(11), trunkMat, VALLEY_ROCKS, true, 0.18], // 14
    [pineSnow, snowMat, near, false, 0.3], // 15: winter only, follows the pine crowns
    [spruceSnow, snowMat, near, false, 0.3], // 16: follows the spruce crowns
    [fern, fernMat, FERNS + VALLEY_FERNS, false, 0.15], // 17
    [fallenLog, trunkMat, LOGS + VALLEY_LOGS, true, 0.2], // 18
    [branches, trunkMat, BRANCHES + VALLEY_BRANCHES, false, 0.1], // 19
    [mushrooms, shroomMat, SHROOMS + VALLEY_SHROOMS, false, 0.08], // 20
    [() => mossyRock(23), trunkMat, MOSSY + VALLEY_MOSSY, true, 0.18], // 21
    [sapling, saplingMat, PLANTED, true, 0.12], // 22: 6e planted saplings
    [pineFine, fineMat(0.008, 'needle'), FINE_CAP, false, 0.3], // 23: needle sprays, close to the camera
    [spruceFine, fineMat(0.006, 'needle'), FINE_CAP, false, 0.3], // 24
    [oakFine, fineMat(0.012, 'leaf'), FINE_CAP, false, 0.3], // 25: leaf sprays
    [birchFine, fineMat(0.016, 'leaf'), FINE_CAP, false, 0.3], // 26
    [oakTwigs, trunkMat, near, true, 0.3], // 27: bare branches, on trees without leaves
    [birchTwigs, trunkMat, near, true, 0.3], // 28
    [farBareOak, trunkMat, FAR_TREES + near, false, 0.5], // 29: far trees without leaves
    [farBareBirch, trunkMat, FAR_TREES + near, false, 0.5], // 30
    [reeds, reedMat, BANK_COUNTS.reeds, false, 0.12], // 31: stage 5, along the water
    [sedge, reedMat, BANK_COUNTS.sedge, false, 0.12], // 32
    [riverStone, wetMat, BANK_COUNTS.stone, true, 0.18], // 33
    [pebbles, pebbleMat, BANK_COUNTS.pebbles, false, 0.08], // 34
  ];
  /** Which palette colours each mesh's instances (crowns, far trees, bushes). */
  const TINT: Partial<Record<number, keyof typeof PAL>> = { 0: 'pine', 2: 'spruce', 4: 'oak', 6: 'birch', 10: 'farPine', 11: 'oak', 12: 'birch', 13: 'bush', 17: 'fern', 20: 'shroom', 23: 'pine', 24: 'spruce', 25: 'oak', 26: 'birch', 31: 'reed', 32: 'sedge', 33: 'wetStone', 34: 'wetStone' };
  const SNOW: [number, number][] = [[15, 0], [16, 2]];
  const PARTS: Record<Species, number[]> = { pine: [0, 1], spruce: [2, 3], oak: [4, 5], birch: [6, 7], snag: [8] };
  const STUMP = 9;
  const FAR: Record<Species, number> = { pine: 10, spruce: 10, oak: 11, birch: 12, snag: 10 };
  /** Close-up leaf sprays per kind; bare branches near and far for the broadleaves. */
  const FINE: Partial<Record<Species, number>> = { pine: 23, spruce: 24, oak: 25, birch: 26 };
  const TWIGGY: Partial<Record<Species, number>> = { oak: 27, birch: 28 };
  const FAR_BARE: Partial<Record<Species, number>> = { oak: 29, birch: 30 };
  /** Far meshes that also hold the fixed far woods, and in which seasons those show. */
  const FAR_FIXED: [number, boolean][] = [[10, true], [11, false], [12, false], [29, true], [30, true]];
  const BUSH = 13;
  const BOULDER = 14;
  const FERN = 17;
  const LOG = 18;
  const TWIGS = 19;
  const SHROOM = 20;
  const MOSSY_ROCK = 21;
  const SAPLING = 22;
  const BANK: Record<BankKind, number> = { reeds: 31, sedge: 32, stone: 33, pebbles: 34 };
  const FLOOR = [LOG, TWIGS, SHROOM, MOSSY_ROCK];
  const meshes = kinds.map(([parts, mat, cap, shadow]) => {
    const mesh = new THREE.InstancedMesh(buildGeometry(parts(), 'smooth'), mat, cap);
    mesh.castShadow = shadow;
    if (mat === pebbleMat) mesh.renderOrder = 1;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  // 13: the far woods cover the whole land: drawn a square at a time.
  for (const k of SECTIONED) inSections(meshes[k]!);
  /** How many of each mesh's instances stand where their shadow can show: the shadow map draws only those. */
  const casting = meshes.map(() => 0);
  meshes.forEach((mesh, k) => {
    let all = 0;
    mesh.onBeforeShadow = () => {
      all = mesh.count;
      mesh.count = Math.min(all, casting[k]!);
    };
    mesh.onAfterShadow = () => {
      mesh.count = all;
    };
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
  /**
   * 7e (owner: bigger trees): every tree a quarter bigger than its size, and about one in fifteen an
   * old giant at twice its size, more of them deep in a wood. Drawn only: the sim's wood is the same.
   */
  const grown = (i: number, x: number, z: number, salt: number): number => {
    const f = forestDensity(x, z);
    return hash2(i, salt) < GIANT_BASE + GIANT_DEEP * f * f ? GIANT : TREE_GROW;
  };
  /** Spruces stand taller and slimmer than their scale; birches a little slimmer. */
  const shape = (sp: Species): number => (sp === 'spruce' ? 1.15 : sp === 'birch' ? 1.05 : 1);
  /** 6d: a tree for the camera-distance split, posed as `pose` would (its far model a spruce's slimmer, taller far pine). */
  const lodTree = (i: number, x: number, z: number, s: number, salt: number, sp: Species): LodTree => {
    pose(i, x, z, s, salt, shape(sp));
    const nearM = m.clone();
    if (sp === 'spruce') pose(i, x, z, s * 0.82, salt, 1.45);
    return { x, z, sp, near: nearM, far: m.clone(), col: new Float32Array(6), colSeason: null, bare: false };
  };
  /** Outside near trees (fixed) for the camera split; valley trees join them while standing. */
  const outTrees: LodTree[] = [];

  // ---- Outside the valley (fixed) ----
  let nearCount = 0;
  for (let i = 0; nearCount < NEAR_TREES && i < NEAR_TREES * 12; i++) {
    const [x, z] = ringPoint(i, 401, NEAR_REACH);
    const d = edgeDistance(x, z);
    if (d < 3 || d > NEAR_REACH || riverPast(x, z) < 1.5) continue;
    const f = forestDensity(x, z);
    if (d < 16 && f < 0.5 && hash2(i, 403) < 0.06) {
      pose(i, x, z, 0.8 + hash2(i, 404) * 0.5, 405);
      put(STUMP);
      continue;
    }
    if (hash2(i, 406) > f * f * 0.95 + 0.012) continue;
    // Young, smaller trees at a wood's edge; old, big ones deep inside.
    const s = (0.6 + hash2(i, 407) * 0.55) * (0.8 + f * 0.55) * grown(i, x, z, 409);
    const sp = speciesAt(i, x, z, 412);
    outTrees.push(lodTree(i, x, z, s, 408, sp));
    nearCount++;
  }
  let farCount = 0;
  for (let i = 0; farCount < FAR_TREES && i < FAR_TREES * 14; i++) {
    const [x, z] = ringPoint(i, 501, FAR_REACH);
    const d = edgeDistance(x, z);
    if (d <= NEAR_REACH || d > FAR_REACH || riverPast(x, z) < 3) continue;
    const f = forestDensity(x, z);
    if (hash2(i, 503) > f * f) continue;
    const s = (0.8 + hash2(i, 504) * 0.6) * (0.85 + f * 0.5);
    const sp = speciesAt(i, x, z, 509);
    // A far spruce is the far pine drawn slimmer and taller.
    if (sp === 'spruce') {
      pose(i, x, z, s * 0.82, 505, 1.45);
    } else pose(i, x, z, s, 505);
    put(FAR[sp]);
    if (FAR_BARE[sp]) put(FAR_BARE[sp]!);
    farCount++;
  }
  // Bushes: thick along the woods' edges, a few out in the meadows.
  for (let i = 0, n = 0; n < BUSHES && i < BUSHES * 14; i++) {
    const [x, z] = ringPoint(i, 601, 120);
    const d = edgeDistance(x, z);
    if (d < 2 || d > 120 || riverPast(x, z) < 1) continue;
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
    if (d < 1 || d > 80 || riverPast(x, z) < 1) continue;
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
      if (d < 2 || d > NEAR_REACH || riverPast(x, z) < 1.5) continue;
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
  // 6d: nothing grows in the river or on a mountain core (the land's heights are real now).
  const surf = landSurface();
  const onCamp = (x: number, z: number): boolean => {
    // The drawn shore wanders a little off the sim's water tiles.
    if (surf && shoreDistance(surf, x, z) < 0.7) return true;
    const tx = tileOfMetres(x);
    const tz = tileOfMetres(z);
    if (valley && valley.flags[tz * GRID + tx]! & (WATER | CORE | CREEK)) return true;
    return onCampGround(valley, tx, tz);
  };
  let valleyTrees = 0;
  // 6c: the sim's own trees (src/sim/nodes.ts keptTree), from the land's woods.
  for (let i = 0; valley && valleyTrees < VALLEY_TREES && i < TREE_TRIES; i++) {
    const kept = keptTree(valley, i);
    if (!kept) continue;
    const [x, z] = offWater(surf, kept.x, kept.z);
    const s = kept.size * grown(i, x, z, 709);
    const sp = speciesAt(i, x, z, 705);
    const lt = lodTree(i, x, z, s, 708, sp);
    items.push({ parts: PARTS[sp], matrix: lt.near, tiles: tilesUnder(x, z, 0.8 * s), block: [x, z, (sp === 'oak' ? 0.34 : 0.26) * s], tree: i, lod: lt });
    valleyTrees++;
  }
  // Nature look: the woods climb the mountains to the ragged treeline that the rock starts at. Well
  // inside the cores only, so what the player can reach and cut is still exactly the sim's trees.
  for (let i = 0, n = 0; valley && n < MOUNTAIN_TREES && i < 60000; i++) {
    const [x, z] = inValley(i, 1901);
    if (!(valley.flags[tileOfMetres(z) * GRID + tileOfMetres(x)]! & CORE)) continue;
    const under = tilesUnder(x, z, 4.5);
    if (!under.every((t) => valley.flags[t]! & CORE)) continue;
    const h = terrainHeight(x, z);
    const sl = Math.hypot(terrainHeight(x + 2, z) - terrainHeight(x - 2, z), terrainHeight(x, z + 2) - terrainHeight(x, z - 2)) / 4;
    // Stage 4: they stand in tight clumps on the shoulders and low ribs, few on steep ground or in the
    // gullies (loose stone), thinner and smaller towards the treeline.
    const stand = valueNoise(x / 15, z / 15, 247) * 0.65 + valueNoise(x / 42, z / 42, 249) * 0.35;
    const rib = mountainShape(x, z);
    const thin = 1 - smooth(10, 34, h);
    const holds = (1 - mountainBare(x, z, h + 4, sl)) * (1 - 0.85 * smooth(0.6, 0.95, sl)) * (1 - 0.8 * smooth(0.2, 0.55, -rib));
    if (hash2(i, 1903) > holds * (0.02 + 0.98 * smooth(0.6 - 0.12 * thin, 0.68 - 0.12 * thin, stand))) continue;
    const s = (0.5 + hash2(i, 1904) * 0.55) * (1.15 - 0.5 * smooth(12, 34, h)) * (0.8 + 0.3 * smooth(0.5, 0.75, stand));
    const sp: Species = hash2(i, 1906) < 0.62 ? 'spruce' : hash2(i, 1906) < 0.97 ? 'pine' : 'snag';
    const lt = lodTree(i, x, z, s, 1905, sp);
    items.push({ parts: PARTS[sp], matrix: lt.near, tiles: under, block: [], lod: lt });
    n++;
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

  for (const b of valley && surf ? bankPieces(valley, surf) : []) {
    const k = BANK[b.kind];
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, b.yaw);
    const y = b.kind === 'stone' ? seat(b.x, b.z, 0.3 * b.s) + 0.03 : terrainHeight(b.x, b.z) - (b.kind === 'pebbles' ? 0 : 0.02);
    m.compose(p.set(b.x, y, b.z), q, sv.set(b.s, b.s * b.flat, b.s * (b.kind === 'stone' ? 0.75 + b.rank * 0.25 : 1)));
    items.push({ parts: [k], matrix: m.clone(), tiles: tilesUnder(b.x, b.z, 0.45 * b.s), block: b.solid ? [b.x, b.z, 0.5 * b.s] : [], bank: b.rank });
  }

  let season: Season = 'spring';
  const col = new THREE.Color();
  let colouredFor = '';
  /** Season colours per fixed instance, picked by where it stands. */
  const recolour = (): void => {
    // 13: what stands outside the valley keeps its colours until the season or the quality changes.
    const key = `${season}|${quality.farTrees}`, all = key !== colouredFor;
    colouredFor = key;
    for (const [ks, kind] of Object.entries(TINT)) {
      const k = Number(ks);
      const mesh = meshes[k]!;
      const arr = mesh.instanceMatrix.array;
      // Far woods may be thinned by quality: colour all of them, so raising it shows the right colours.
      // 6d: the camera-split trees colour themselves (placeTrees); this does the fixed instances.
      const n = k >= 10 && k <= 12 ? Math.floor(base[k]! * quality.farTrees) : fixed[k]!;
      const from = all ? 0 : base[k]!;
      if (from >= n) continue;
      for (let i = from; i < n; i++) {
        const x = arr[i * 16 + 12]!;
        const z = arr[i * 16 + 14]!;
        const h = hash2(Math.round(x * 8) + 7919, Math.round(z * 8) - 104729);
        col.setHex(pick(PAL[kind!][season], h));
        // A little lightness variation within each colour.
        col.multiplyScalar(0.9 + hash2(Math.round(z * 8), Math.round(x * 8)) * 0.2);
        mesh.setColorAt(i, col);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };

  let quality: QualityDef = QUALITY.high;
  /** Far woods thinned by count (they're placed in hash order); ferns, floor and mushrooms by visibility. */
  const applyQuality = (): void => {
    meshes[FERN]!.visible = quality.ferns;
    for (const k of FLOOR) meshes[k]!.visible = quality.floor && (k !== SHROOM || season !== 'winter');
  };
  const cleared = new Uint8Array(GRID * GRID);
  /** Worn paths (pathView.ts): what only the renderer strews about gives way there, and comes back. */
  let trodden: Uint8Array | null = null;
  let trodSeen = 0;
  let obstacles = new Float32Array(0);
  let obstacleRev = 0;
  let lastState: SimState | null = null;
  let lastKey = '';
  /** M5: valley tree placement index -> the sim's node index (nodes are never removed). */
  let treeNode = new Map<number, number>();
  /** 6e: node indices of planted trees (placement index -1), their camera-split trees once grown, and nodes seen so far. */
  let planted: number[] = [];
  let plantedLod = new Map<number, LodTree>();
  let nodesSeen = 0;
  /** 6e: saplings drawn at the last layout, and the day they were sized for (they grow a little each day). */
  let saplings = 0;
  let sapDay = -1;
  /** Valley trees standing now (set by layoutValley); with `outTrees`, what the camera split draws. */
  let standing: LodTree[] = [];
  /** Each mesh's count after the fixed instances (outside, and the valley's non-trees), before the split's trees. */
  const fixed = meshes.map(() => 0);
  let view = { x: SPAN / 2, z: SPAN / 2, up: 0, r: 0, sx: SPAN / 2, sz: SPAN / 2, sr: 1e4 };
  /**
   * 6d (owner's pick: full near, cheap far): every tree within `treeNear` of the camera is its
   * full model; the rest are far models. Outside far woods first (thinned by quality), then the split.
   */
  type Add = (k: number, at: THREE.Matrix4, t: LodTree, c: number) => void;
  /** Hands `add` each instance a tree is drawn with from where the camera is: which mesh, and where its colour starts in the tree's (or -1). */
  const drawTree = (t: LodTree, add: Add): void => {
    if (t.colSeason !== season) treeColours(t);
    const winter = season === 'winter';
    const dx = t.x - view.x;
    const dz = t.z - view.z;
    const d2 = dx * dx + dz * dz;
    const twigs = TWIGGY[t.sp];
    const leafless = twigs !== undefined && (winter || t.bare);
    if (d2 >= quality.treeNear * quality.treeNear && t.sp !== 'snag') {
      if (leafless) add(FAR_BARE[t.sp]!, t.far, t, -1);
      else add(FAR[t.sp], t.far, t, 3);
      return;
    }
    const parts = PARTS[t.sp];
    const fine = FINE[t.sp];
    if (parts.length === 1) add(parts[0]!, t.near, t, -1);
    else {
      // A crown in the tree's colour (or its bare branches), and its trunk.
      if (leafless) add(twigs, t.near, t, -1);
      else add(parts[0]!, t.near, t, 0);
      add(parts[1]!, t.near, t, -1);
    }
    if (d2 < quality.treeFine * quality.treeFine - view.up * view.up && fine !== undefined && !leafless && meshes[fine]!.count < FINE_CAP) add(fine, t.near, t, 0);
  };
  /** Trees whose shadows show come first, so the shadow map can stop after them. */
  const shows = (t: LodTree): boolean => (t.x - view.sx) ** 2 + (t.z - view.sz) ** 2 < view.sr * view.sr;
  /** 13: one more tree among the ones placed; if its shadow shows, the first tree without one makes room for it. Not in winter (the snow lies in the crowns' order). */
  const addTree = (t: LodTree): void => {
    drawTree(t, (k, at, _, c) => {
      const mesh = meshes[k]!, last = mesh.count++;
      let i = last;
      const im = mesh.instanceMatrix, a = im.array as Float32Array, tint = mesh.instanceColor;
      if (shows(t)) {
        i = casting[k]!++;
        mesh.castShadow = kinds[k]![3];
        a.copyWithin(last * 16, i * 16, i * 16 + 16);
        if (tint) (tint.array as Float32Array).copyWithin(last * 3, i * 3, i * 3 + 3);
      }
      mesh.setMatrixAt(i, at);
      if (c >= 0) (tint!.array as Float32Array).set(t.col.subarray(c, c + 3), i * 3);
      for (const j of i === last ? [i] : [i, last]) {
        im.addUpdateRange(j * 16, 16);
        tint?.addUpdateRange(j * 3, 3);
      }
      im.needsUpdate = true;
      if (tint) tint.needsUpdate = true;
    });
  };
  const placeTrees = (full = true): void => {
    meshes.forEach((mesh, k) => (mesh.count = fixed[k]!));
    // The fixed far woods: with leaves, or in winter their bare models.
    const winter = season === 'winter';
    for (const [k, inWinter] of FAR_FIXED) meshes[k]!.count = k === 10 || inWinter === winter ? Math.floor(base[k]! * quality.farTrees) : 0;
    const start = meshes.map((mesh) => mesh.count);
    const add: Add = (k, at, t, c) => {
      const mesh = meshes[k]!;
      if (c >= 0) (mesh.instanceColor!.array as Float32Array).set(t.col.subarray(c, c + 3), mesh.count * 3);
      mesh.setMatrixAt(mesh.count++, at);
    };
    const lists = [outTrees, standing];
    for (const l of lists) for (const t of l) if (shows(t)) drawTree(t, add);
    // 13: and one with none there stays out of it.
    meshes.forEach((mesh, k) => ((casting[k] = mesh.count), (mesh.castShadow = kinds[k]![3] && mesh.count > 0)));
    for (const l of lists) for (const t of l) if (!shows(t)) drawTree(t, add);
    view.r = quality.treeNear;
    // Snow follows the conifer crowns.
    for (const [ks, kc] of SNOW) {
      const snow = meshes[ks]!;
      const crown = meshes[kc]!;
      snow.visible = season === 'winter';
      if (!snow.visible) continue;
      snow.count = crown.count;
      (snow.instanceMatrix.array as Float32Array).set((crown.instanceMatrix.array as Float32Array).subarray(0, crown.count * 16));
      start[ks] = 0;
    }
    meshes.forEach((mesh, k) => {
      const im = mesh.instanceMatrix;
      im.clearUpdateRanges();
      // A re-split uploads only the split part of each buffer; a full layout uploads it all.
      if (!full && mesh.count > start[k]!) im.addUpdateRange(start[k]! * 16, (mesh.count - start[k]!) * 16);
      im.needsUpdate = true;
      const ic = mesh.instanceColor;
      if (ic && TINT[k]) {
        ic.clearUpdateRanges();
        if (!full && mesh.count > start[k]!) ic.addUpdateRange(start[k]! * 3, (mesh.count - start[k]!) * 3);
        ic.needsUpdate = true;
      }
    });
  };
  /** A tree's season colours, as `recolour` picks them by where it stands. */
  const treeColours = (t: LodTree): void => {
    const nearKind = TINT[PARTS[t.sp][0]!];
    const farKind = TINT[FAR[t.sp]];
    const h = hash2(Math.round(t.x * 8) + 7919, Math.round(t.z * 8) - 104729);
    const k = 0.9 + hash2(Math.round(t.z * 8), Math.round(t.x * 8)) * 0.2;
    if (nearKind) {
      col.setHex(pick(PAL[nearKind][season], h)).multiplyScalar(k);
      t.col[0] = col.r; t.col[1] = col.g; t.col[2] = col.b;
    }
    if (farKind) {
      col.setHex(pick(PAL[farKind][season], h)).multiplyScalar(k);
      t.col[3] = col.r; t.col[4] = col.g; t.col[5] = col.b;
    }
    t.bare = season === 'autumn' && (t.sp === 'oak' || t.sp === 'birch') && h > 1 - AUTUMN_BARE;
    t.colSeason = season;
  };
  /** 6e: the camera-split tree for a planted node: a pine or a spruce (the forester plants conifers) at its hashed spot. */
  const plantedTree = (k: number, t: number): LodTree => {
    let lod = plantedLod.get(k);
    if (!lod) {
      const p = plantSpot(t);
      const sp: Species = hash2(t, 721) < 0.55 ? 'pine' : 'spruce';
      const [x, z] = offWater(surf, p.x, p.z);
      lod = lodTree(1_000_003 + t, x, z, p.size * TREE_GROW, 708, sp);
      plantedLod.set(k, lod);
    }
    return lod;
  };
  /** 13: the meshes only trees are in: left as they are while the same trees stand. */
  const TREES = new Set([...Object.values(PARTS).flat(), ...Object.values(FAR), ...Object.values(FINE), ...Object.values(TWIGGY), ...Object.values(FAR_BARE), ...SNOW.map((s) => s[0])]);
  const reset = (k: number): void => {
    meshes[k]!.count = base[k]!;
    (meshes[k]!.instanceMatrix.array as Float32Array).set(outside[k]!);
  };
  /** 13: how each sim tree is drawn: 0 not at all, 1 standing, 2 a stump, 3 a sapling; as of the last layout or patch. */
  let drawnAs: Uint8Array = new Uint8Array(0);
  const looksOf = (nodes: SimState['nodes'], burnt: Set<number>): Uint8Array => {
    const out = new Uint8Array(nodes.length);
    for (let k = 0; k < out.length; k++) {
      const n = nodes[k]!;
      if (n.kind === 'tree') out[k] = n.sap ? 3 : n.left > 0 ? 1 : n.grow > 0 && !burnt.has(k) ? 2 : 0;
    }
    return out;
  };
  /** 13b: the worn tiles as the woods last saw them. */
  const trodWas = new Uint8Array(GRID * GRID);
  /** The valley trees by placement index. */
  const itemOf = new Map<number, ValleyItem>();
  for (const it of items) if (it.tree !== undefined) itemOf.set(it.tree, it);
  /** What the trees laid out last were laid out for. */
  let splitFor = '';
  /** A sapling grows from half to full size over its season; turned and leaned by its tile. */
  const putSapling = (n: SimState['nodes'][number], lod: LodTree): void => {
    const f = Math.min(1, Math.max(0, 1 - n.grow / FORESTER.growTicks));
    const sz = (0.45 + 0.55 * f) * (0.85 + hash2(n.t, 731) * 0.3);
    pose(n.t, lod.x, lod.z, sz, 733);
    meshes[SAPLING]!.setMatrixAt(meshes[SAPLING]!.count++, m);
    saplings++;
  };
  /** 13: takes whatever of these meshes stands exactly at (x, z) out of the picture (its instance shrinks to nothing until the next layout). */
  const hide = (ks: Iterable<number>, x: number, z: number): void => {
    const fx = Math.fround(x), fz = Math.fround(z);
    for (const k of ks) {
      const im = meshes[k]!.instanceMatrix, a = im.array;
      for (let i = base[k]!; i < meshes[k]!.count; i++) {
        if (a[i * 16 + 12] !== fx || a[i * 16 + 14] !== fz) continue;
        (a as Float32Array).fill(0, i * 16, i * 16 + 16);
        im.addUpdateRange(i * 16, 16);
        im.needsUpdate = true;
      }
    }
  };
  const appended = (k: number): void => {
    const mesh = meshes[k]!, i = mesh.count - 1;
    fixed[k] = casting[k] = mesh.count;
    mesh.castShadow = kinds[k]![3];
    mesh.instanceMatrix.addUpdateRange(i * 16, 16);
    mesh.instanceMatrix.needsUpdate = true;
  };
  /**
   * 13: only sim trees changed since the last layout: draws those few anew and leaves the rest (a full
   * layout for every tree felled was a 60 ms frame on a slow Mac). False when a full layout is needed.
   */
  const patchTrees = (state: SimState): boolean => {
    const now = looksOf(state.nodes, charredTrees(state));
    const changed: number[] = [];
    for (let k = 0; k < now.length; k++) {
      if (now[k] === (drawnAs[k] ?? 0)) continue;
      changed.push(k);
      if (changed.length > 12) return false;
    }
    if (!changed.length) return true;
    if (planted.length >= PLANTED) return false;
    let split = false;
    const gone: number[] = [], come: number[] = [];
    for (const k of changed) {
      const n = state.nodes[k]!, it = n.i >= 0 ? itemOf.get(n.i) : undefined;
      if (n.i >= 0 && !it) continue;
      const lod = it?.lod ?? plantedTree(k, n.t), block = it ? it.block : [lod.x, lod.z, 0.26 * TREE_GROW * plantSpot(n.t).size];
      const was = drawnAs[k] ?? 0, near = lod.near.elements, far = lod.far.elements;
      if (was === 1) {
        const at = standing.indexOf(lod);
        if (at >= 0) standing.splice(at, 1);
        hide(TREES, near[12]!, near[14]!);
        if (far[12] !== near[12] || far[14] !== near[14]) hide(TREES, far[12]!, far[14]!);
        gone.push(...block);
      } else if (was === 2) hide([STUMP], near[12]!, near[14]!);
      else if (was === 3) {
        hide([SAPLING], lod.x, lod.z);
        saplings--;
      }
      if (now[k] === 1) {
        standing.push(lod);
        come.push(...block);
        if (season === 'winter') split = true;
        else addTree(lod);
      } else if (now[k] === 2) {
        meshes[STUMP]!.setMatrixAt(meshes[STUMP]!.count++, lod.near);
        appended(STUMP);
      } else if (now[k] === 3) {
        putSapling(n, lod);
        appended(SAPLING);
      }
    }
    drawnAs = now;
    if (split) placeTrees(false);
    reblock(gone, come);
    return true;
  };
  const reblock = (gone: readonly number[], come: readonly number[]): void => {
    if (!gone.length && !come.length) return;
    // A trunk that's gone keeps its place in the list, off the map, so the rest needn't move.
    const next = new Float32Array(obstacles.length + come.length);
    next.set(obstacles);
    next.set(come, obstacles.length);
    for (let g = 0; g < gone.length; g += 3) {
      const x = Math.fround(gone[g]!), z = Math.fround(gone[g + 1]!);
      for (let i = 0; i < obstacles.length; i += 3) if (next[i] === x && next[i + 1] === z) next.fill(-1e4, i, i + 2), (next[i + 2] = 0);
    }
    obstacles = next;
    obstacleRev++;
  };
  /**
   * 13b: takes away what grew on these newly cleared tiles and leaves the rest as it is (laying all the woods out for one
   * house's plot was a 40 ms frame on a slow Mac). False when that is too much to do piece by piece.
   */
  const clearTiles = (tiles: ReadonlySet<number>): boolean => {
    const off: ValleyItem[] = [];
    for (const it of items) {
      // The sim says when its own trees go.
      if (it.tree !== undefined && treeNode.has(it.tree)) continue;
      if (!it.tiles.some((t) => tiles.has(t))) continue;
      off.push(it);
      if (off.length > 60) return false;
    }
    const gone: number[] = [];
    for (const it of off) {
      if (it.lod) {
        const at = standing.indexOf(it.lod), near = it.lod.near.elements, far = it.lod.far.elements;
        if (at < 0) continue;
        standing.splice(at, 1);
        hide(TREES, near[12]!, near[14]!);
        if (far[12] !== near[12] || far[14] !== near[14]) hide(TREES, far[12]!, far[14]!);
      } else hide(it.parts, it.matrix.elements[12]!, it.matrix.elements[14]!);
      gone.push(...it.block);
    }
    reblock(gone, []);
    return true;
  };
  const layoutValley = (): void => {
    const before = standing;
    standing = [];
    meshes.forEach((_, k) => {
      if (!TREES.has(k)) reset(k);
    });
    const nodes = lastState?.nodes;
    const block: number[] = [];
    const burnt = lastState ? charredTrees(lastState) : new Set<number>(); // 7r: fireView draws those as charred trunks
    const standsOn = new Set<number>();
    for (const n of nodes ?? []) if (n.left > 0) standsOn.add(n.t);
    const bankShare = quality.grass > 0 ? 0.4 + 0.6 * quality.grass : 0.25;
    for (const it of items) {
      if (it.bank !== undefined && (it.bank >= bankShare || (quality.grass === 0 && it.parts[0] !== BANK.stone) || it.tiles.some((t) => standsOn.has(t)))) continue;
      if (it.tree !== undefined && nodes) {
        // The sim says: standing, a stump growing back, or cleared for good.
        const k = treeNode.get(it.tree);
        const n = k === undefined ? undefined : nodes[k];
        if (n) {
          if (n.left > 0 && it.lod) standing.push(it.lod);
          else if (n.left <= 0 && n.grow > 0 && !burnt.has(k!)) meshes[STUMP]!.setMatrixAt(meshes[STUMP]!.count++, it.matrix);
          if (n.left > 0) for (const v of it.block) block.push(v);
          continue;
        }
      }
      if (it.tiles.some((t) => cleared[t] || trodden?.[t])) continue;
      if (it.lod) standing.push(it.lod);
      else for (const k of it.parts) meshes[k]!.setMatrixAt(meshes[k]!.count++, it.matrix);
      for (const v of it.block) block.push(v);
    }
    // 6e: what the foresters planted, from the sim (drawn even on worn ground: the sim planted it there).
    saplings = 0;
    sapDay = lastState ? Math.floor(lastState.tick / DAY_TICKS) : -1;
    let drawn = 0;
    for (const k of nodes ? planted : []) {
      const n = nodes![k]!;
      if (drawn >= PLANTED) break;
      const lod = plantedTree(k, n.t);
      if (n.sap) {
        putSapling(n, lod);
        drawn++;
      } else if (n.left > 0) {
        standing.push(lod);
        block.push(lod.x, lod.z, 0.26 * TREE_GROW * plantSpot(n.t).size);
        drawn++;
      } else if (n.grow > 0 && !burnt.has(k)) {
        meshes[STUMP]!.setMatrixAt(meshes[STUMP]!.count++, lod.near);
        drawn++;
      }
    }
    obstacles = new Float32Array(block);
    obstacleRev++;
    drawnAs = nodes ? looksOf(nodes, burnt) : new Uint8Array(0);
    meshes.forEach((mesh, k) => (fixed[k] = TREES.has(k) ? base[k]! : mesh.count));
    // 13: the same trees in the same season stay as they are drawn.
    const key = `${season}|${quality.treeNear}|${quality.treeFine}|${quality.farTrees}`;
    if (key === splitFor && before.length === standing.length && before.every((l, i) => l === standing[i])) {
      recolour();
      meshes.forEach((mesh, k) => {
        if (TREES.has(k)) return;
        casting[k] = mesh.count;
        mesh.castShadow = kinds[k]![3] && mesh.count > 0;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.needsUpdate = true;
      });
    } else {
      splitFor = key;
      for (const k of TREES) reset(k);
      recolour();
      placeTrees();
    }
    applyQuality();
  };
  layoutValley();
  for (const mesh of meshes) mesh.computeBoundingSphere();

  const tops = new Map<THREE.BufferGeometry, THREE.Box3>();
  /** 19: how a sim tree is drawn (falling.ts, also just after it was cut): its matrix, height and crown, and its parts. */
  const treeLook = (state: SimState, k: number): TreeLook | null => {
    const n = state.nodes[k]!;
    const t = n.i >= 0 ? itemOf.get(n.i)?.lod : plantedTree(k, n.t);
    if (!t) return null;
    const out: TreeLook = { at: t.near, h: 0, r: 0, parts: [] };
    drawTree(t, (kind, at, _, c) => {
      const mesh = meshes[kind]!;
      let box = tops.get(mesh.geometry);
      if (!box) {
        mesh.geometry.computeBoundingBox();
        tops.set(mesh.geometry, (box = mesh.geometry.boundingBox!));
      }
      const e = at.elements;
      out.at = at;
      out.h = Math.max(out.h, box.max.y * Math.hypot(e[4]!, e[5]!, e[6]!));
      out.r = Math.max(out.r, box.max.x * Math.hypot(e[0]!, e[1]!, e[2]!));
      out.parts.push({ geometry: mesh.geometry, material: mesh.material as THREE.Material, colour: c >= 0 ? new THREE.Color(t.col[c]!, t.col[c + 1]!, t.col[c + 2]!) : null });
    });
    return out;
  };

  return {
    treeLook,
    counts: { near: nearCount, far: farCount, bushes: base[BUSH]!, valley: items.length },
    get obstacles() {
      return obstacles;
    },
    get obstacleRev() {
      return obstacleRev;
    },
    update(state, bare, bareRev, trod, trodRev = 0) {
      // A new town grows its woods back.
      if (state !== lastState) {
        cleared.fill(0);
        lastState = state;
        lastKey = '';
        treeNode = new Map();
        planted = [];
        plantedLod = new Map();
        nodesSeen = 0;
        sapDay = -1;
      }
      // 6e: nodes are only ever added (a forester's planting): map the new ones.
      if (state.nodes.length !== nodesSeen) {
        for (let k = nodesSeen; k < state.nodes.length; k++) {
          const n = state.nodes[k]!;
          if (n.kind !== 'tree') continue;
          if (n.i >= 0) treeNode.set(n.i, k);
          else planted.push(k);
        }
        nodesSeen = state.nodes.length;
      }
      // Saplings get a little bigger each day.
      const day = Math.floor(state.tick / DAY_TICKS);
      trodden = trod ?? null;
      if (trodRev !== trodSeen) {
        trodSeen = trodRev;
        // 13b: where only new tiles were worn down, just what grew on them goes.
        const down = new Set<number>();
        let back = false;
        for (let t = 0; t < trodWas.length; t++) {
          const on = trodden?.[t] ? 1 : 0;
          if (on === trodWas[t]) continue;
          trodWas[t] = on;
          if (on) down.add(t);
          else back = true;
        }
        if (lastKey !== '' && (back || !clearTiles(down))) layoutValley();
      }
      if (saplings > 0 && day !== sapDay && lastKey !== '') layoutValley();
      const key = `${state.gridRev}|${state.roadRev}|${bareRev}|${state.nodeRev}:${state.ash.length ? charredTrees(state).size : 0}`;
      if (key === lastKey) return;
      const nodesOnly = lastKey !== '' && lastKey.slice(0, lastKey.lastIndexOf('|')) === key.slice(0, key.lastIndexOf('|'));
      const first = lastKey === '';
      lastKey = key;
      if (nodesOnly) {
        if (!patchTrees(state)) layoutValley();
        return;
      }
      const road = roadMask(state);
      const berries = bushTiles(state);
      const laid = new Uint8Array(GRID * GRID); // Graveyards and pastures: asked tile by tile over the whole map they were slow (13).
      for (const g of [...state.yards, ...state.pastures]) for (let y = g.y; y < g.y + g.h; y++) laid.fill(1, y * GRID + g.x, y * GRID + g.x + g.w);
      const fresh = new Set<number>();
      for (let t = 0; t < cleared.length; t++) {
        if (!cleared[t] && (state.grid[t] !== 0 || road[t] || bare[t] || berries[t] || laid[t] || isField(state, t))) {
          cleared[t] = 1;
          fresh.add(t);
        }
      }
      if (!fresh.size && first) return;
      if (first || !clearTiles(fresh) || !patchTrees(state)) layoutValley();
    },
    setSeason(next) {
      season = next;
      // Which far woods show changes with the leaves, so lay it all out again.
      layoutValley();
    },
    setView(x, z, up, sx, sz, sr) {
      const moved = (x - view.x) ** 2 + (z - view.z) ** 2 >= 144 || Math.abs(up - view.up) > 12 || (sx - view.sx) ** 2 + (sz - view.sz) ** 2 >= 144 || Math.abs(sr - view.sr) > 12;
      if (!moved && view.r === quality.treeNear) return;
      view = { x, z, up, r: view.r, sx, sz, sr };
      placeTrees(false);
    },
    setQuality(q) {
      quality = q;
      layoutValley();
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
