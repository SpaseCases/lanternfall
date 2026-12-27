// The valley floor (M3b): a ground texture (4 texels a tile) with the season's grass, per-tile
// brightness so the grid still reads (7c: the worn dirt paths are gone; only drawn roads show); plus grass tufts and rocks, kept off buildings and paths. Repainted when
// the town's grid or the season changes. Render-only: a stateless hash, never the sim's random.
// M3c: muted olive and straw grass, large dry and lush meadow patches shared with the hills
// (src/render/city/terrain.ts) so the valley's edge has no seam, more tufts with their own
// colours, and the rocks outside the valley sit on the hills.
// Round 2: no build-plate look (no per-tile checker), the woods' leaf litter and the rocky
// patches show on the floor, roads are painted as packed gravel, tufts stand on the land, and
// the valley's boulders moved to forest.ts (cleared with the trees). `bare` marks each tile a
// road or a worn path covers, for clearing the woods.

import * as THREE from 'three';
import { BUILDINGS, GRID, TILE, type Season } from '../../sim/config.ts';
import { seasonOf } from '../../sim/clock.ts';
import { hash2 } from '../../sim/rng.ts';
import type { SimState } from '../../sim/types.ts';
import { buildGeometry, type Kit, type Part } from '../props.ts';
import { flower, rock, tuft, turfTuft } from './nature.ts';
import { warm } from '../lean.ts';
import { grown, roadsMoved, seasonAhead, within, type TileBox } from '../ahead.ts';
import type { PathView } from './pathView.ts';
import { sway } from './wind.ts';
import { QUALITY, type QualityDef } from '../quality.ts';
import { roadMask } from '../../sim/roads.ts';
import { CORE } from '../../sim/landgen.ts';
import { valleyFor } from '../../sim/valley.ts';
import { currentValley } from '../../sim/land.ts';
import { BED_C, edgeDistance, forestDensity, landSurface, meadowDry, mountainBare, mountainScree, mountainShape, MUD_C, rockiness, SCREE, SEASON_DRY, SEASON_GRASS, SNOW_LINE, snowShift, terrainHeight, valueNoise } from './terrain.ts';

const TEX = 4;
const N = GRID * TEX;
const SPAN = GRID * TILE;
const DIRT: Record<Season, number> = { spring: 0x7a6146, summer: 0x86694a, autumn: 0x735a40, winter: 0x9a9088 };
/** Packed gravel roads (round 2), paler and greyer than the worn dirt paths. */
const ROAD_C: Record<Season, number> = { spring: 0x8d7c62, summer: 0x978466, autumn: 0x86745c, winter: 0xa8a29a };
/** Leaf litter under the valley's groves, and grey stony ground in its rocky patches. */
const LITTER: Record<Season, number> = { spring: 0x55603a, summer: 0x535c37, autumn: 0x80582c, winter: 0xb3b8b6 };
const STONY: Record<Season, number> = { spring: 0x857f70, summer: 0x8a8371, autumn: 0x81786a, winter: 0xbfc2c2 };
// Round 3: more grass (five-blade tufts) and wildflowers among it.
// M6: the valley is 4× the area (256 m); grass and flowers ×2, rocks ×3.
// 6d: placed round the camera now (a 240 m window), not over the whole valley.
const TUFTS = 12600;
const FLOWERS = 3600;
/** Short grass at eye level: how far it reaches (m), a cell's size (m), tufts a cell, and the most drawn. */
const TURF_R = 17;
const TURF_CELL = 2;
const TURF_PER = 13;
const TURFS = 4000;
/** Not drawn with the camera this high over the ground (m): it would be under a pixel. */
const TURF_UP = 14;
/** Blade colours are a little under white: this brings them back to the ground's own brightness. */
const BLADE = 1.3;
/** Flower stems. */
const STEM = 0x71904a;
/** Dead stalks standing out of the snow. */
const DEAD_GRASS = 0x9a8a64;
/** Wildflower colours by season ([colour, weight]); autumn has a few late ones, winter none. */
const FLOWER_C: Record<Season, readonly (readonly [number, number])[]> = {
  spring: [[0xf2e8d8, 3], [0xe8c94a, 3], [0xb7a6e0, 2], [0xe7a3b8, 2]],
  summer: [[0xf0ead8, 2], [0xd8b23a, 2], [0xc8433a, 2], [0x8f86d0, 2], [0xe39cc0, 1]],
  autumn: [[0xc9a640, 2], [0x9a7fb8, 1]],
  winter: [],
};
const FLOWER_SHARE: Record<Season, number> = { spring: 0.5, summer: 0.55, autumn: 0.12, winter: 0 };
const ROCKS = 210;
/** 6d: the land's ground (sRGB): mountain rock by season, the river bed under the water, wet mud and dry sand on the banks, ford gravel. */
const ROCK_C: Record<Season, number> = { spring: 0x7a7870, summer: 0x807c72, autumn: 0x79746b, winter: 0x8f9192 };
const SNOW_C = 0xeef2f5;
const SAND_C: Record<Season, number> = { spring: 0x9a8f72, summer: 0xa39676, autumn: 0x948669, winter: 0xb2ada4 };
const GRAVEL_C = 0x9d927c;

const smoothB = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Ground {
  texture: THREE.DataTexture;
  /** Per tile: 1 under a road or a worn path (the woods clear there). */
  bare: Uint8Array;
  /** Bumped on every repaint of `bare`. */
  bareRev: number;
  /** Stage 4: the painted colour round a spot of the valley (sRGB 0..1 and grassiness), a couple of metres' mean: the land outside takes it along the edge. */
  colourAt(x: number, z: number, out: [number, number, number, number]): void;
  /** Repaints when the state, its grid or the season changed. `spare`: this frame may also do a row of the next season's (13). */
  update(state: SimState, season: Season, spare?: boolean): void;
  setKit(kit: Kit): void;
  /** Round 4: thins grass and flowers by the quality setting. */
  setQuality(q: QualityDef): void;
  /** Worn paths: places the plants of these cells (pathView.ts) again. */
  rewear(cells: Set<number>): void;
  /** 6d: grass and flowers follow the camera's look-at point; short grass the eye (and its height over the ground). True when the tall grass was laid out again. */
  setView(x: number, z: number, eyeX: number, eyeZ: number, eyeUp: number): boolean;
}

export function createGround(scene: THREE.Scene, paths: PathView): Ground {
  const data = new Uint8Array(N * N * 4);
  const texture = new THREE.DataTexture(data, N, N);
  // Nature look: read smoothly, so no half-metre squares show; turf.ts draws the fine part.
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  const wear = new Float32Array(N * N);
  const paved = new Float32Array(N * N);
  const bare = new Uint8Array(GRID * GRID);
  // Per-texel noise never changes: worked out once.
  const bright = new Float32Array(N * N);
  const grit = new Float32Array(N * N);
  /** Meadow patches: 0 lush, 1 dry straw (large scale, the same field as the hills). */
  const dryness = new Float32Array(N * N);
  /** Leaf litter under groves, and stony ground in rocky patches, 0..1. */
  const litter = new Float32Array(N * N);
  const stony = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const wx = ((x + 0.5) / TEX) * TILE;
      const wz = ((y + 0.5) / TEX) * TILE;
      // Per texel and a soft lush/dark swell over ~10 m (no per-tile checker: no build-plate look).
      bright[i] = 0.94 + (hash2(i, 13) - 0.5) * 0.03 + (valueNoise(wx / 9, wz / 9, 19) - 0.5) * 0.13 + (valueNoise(wx / 2.5, wz / 2.5, 23) - 0.5) * 0.05;
      grit[i] = 0.85 + hash2(i, 17) * 0.15;
      dryness[i] = meadowDry(wx, wz);
      litter[i] = Math.min(1, forestDensity(wx, wz) * 1.25) * 0.8;
      stony[i] = Math.min(1, rockiness(wx, wz) * (0.75 + hash2(i, 21) * 0.4));
    }
  }

  // 6d: the land under the paint, per texel: height, and per tile: slope and how near the water.
  const land0 = currentValley();
  const surf = landSurface();
  const texH = new Float32Array(land0 ? N * N : 0);
  const tileSlope = new Float32Array(land0 ? GRID * GRID : 0);
  /** A corner field of the water's shores (`shores.ts`) at x, z. */
  const shoreAt = (f: Float32Array, x: number, z: number): number => {
    const gx = Math.min(GRID - 1e-4, Math.max(0, x / TILE));
    const gz = Math.min(GRID - 1e-4, Math.max(0, z / TILE));
    const cx = Math.floor(gx), cz = Math.floor(gz);
    const k = cz * (GRID + 1) + cx;
    const u = gx - cx, v = gz - cz;
    return (f[k]! * (1 - u) + f[k + 1]! * u) * (1 - v) + (f[k + GRID + 1]! * (1 - u) + f[k + GRID + 2]! * u) * v;
  };
  if (land0 && surf) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) texH[y * N + x] = terrainHeight(((x + 0.5) / TEX) * TILE, ((y + 0.5) / TEX) * TILE);
    const W = GRID + 1;
    for (let ty = 0; ty < GRID; ty++) {
      for (let tx = 0; tx < GRID; tx++) {
        const k = ty * W + tx;
        const a = surf.corner[k]!, b = surf.corner[k + 1]!, c = surf.corner[k + W]!, d = surf.corner[k + W + 1]!;
        tileSlope[ty * GRID + tx] = Math.hypot((b + d - a - c) / (2 * TILE), (c + d - a - b) / (2 * TILE));
      }
    }
  }

  // Grass normals point up, so tufts light like the ground they stand on (no dark sides).
  const upright = (parts: Part[], kit: Kit): THREE.BufferGeometry => {
    const g = buildGeometry(parts, kit, 0.12);
    const n = g.getAttribute('position').count;
    const up = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) up[i * 3 + 1] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
    return g;
  };
  // Blades are single sheets: drawn from both sides, and lit the same from both.
  const sheet = (mat: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial => {
    const before = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey.bind(mat);
    mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = (shader, renderer) => {
      before.call(mat, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    mat.customProgramCacheKey = () => `${key()}|sheet`;
    return mat;
  };
  // Round 3: grass and flowers bend a little in the wind (vertex shader).
  const tuftMat = sheet(sway(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.07));
  const tufts = new THREE.InstancedMesh(upright(tuft(), 'smooth'), tuftMat, TUFTS);
  tufts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TUFTS * 3), 3);
  tufts.receiveShadow = true;
  tufts.frustumCulled = false;
  // No depth writes: the pixel looks outline depth breaks, and a thousand tiny tufts
  // outlined read as dark speckle from above. Drawn after the ground so it can't cover them.
  tuftMat.depthWrite = false;
  tufts.renderOrder = 1;
  const flowerMat = sheet(sway(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.07));
  {
    // The season's colour tints the petals only: stems are marked pure green in the model (`blossoms`) and keep their own.
    const before = flowerMat.onBeforeCompile;
    const key = flowerMat.customProgramCacheKey.bind(flowerMat);
    flowerMat.onBeforeCompile = (shader, renderer) => {
      before.call(flowerMat, shader, renderer);
      const g = dryC.setHex(STEM);
      shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\nif (color.r < 0.02 && color.g > 0.9) vColor.rgb = vec3(${g.r.toFixed(4)}, ${g.g.toFixed(4)}, ${g.b.toFixed(4)});`);
    };
    flowerMat.customProgramCacheKey = () => `${key()}|stems`;
  }
  flowerMat.depthWrite = false;
  const flowers = new THREE.InstancedMesh(upright(flower(), 'smooth'), flowerMat, FLOWERS);
  flowers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FLOWERS * 3), 3);
  flowers.frustumCulled = false;
  flowers.renderOrder = 2;
  flowers.count = 0;
  // Nature look: short grass all round the camera at eye level. It grows out of the ground over the
  // last metres of its reach (vertex shader), so none pops in, and overhead it isn't drawn at all.
  const turfMat = sheet(sway(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.1));
  {
    const before = turfMat.onBeforeCompile;
    const key = turfMat.customProgramCacheKey.bind(turfMat);
    turfMat.onBeforeCompile = (shader, renderer) => {
      before.call(turfMat, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntransformed *= 1.0 - smoothstep(${(TURF_R * 0.6).toFixed(1)}, ${TURF_R.toFixed(1)}, distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz));`,
      );
    };
    turfMat.customProgramCacheKey = () => `${key()}|turf-near`;
  }
  turfMat.depthWrite = false;
  const turfs = new THREE.InstancedMesh(upright(turfTuft(), 'smooth'), turfMat, TURFS);
  turfs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TURFS * 3), 3);
  turfs.receiveShadow = true;
  turfs.frustumCulled = false;
  turfs.renderOrder = 1;
  turfs.count = 0;
  warm(turfs);
  // Round 4: tufts and flowers are placed in hash order, so drawing the first share of them
  // thins the meadow evenly.
  let quality: QualityDef = QUALITY.high;
  let fullTufts = 0;
  let fullFlowers = 0;
  const applyQuality = (): void => {
    tufts.count = Math.floor(fullTufts * quality.grass);
    flowers.count = Math.floor(fullFlowers * quality.flowers);
    tufts.visible = tufts.count > 0;
    flowers.visible = flowers.count > 0;
  };
  const rockMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const rocks = new THREE.InstancedMesh(buildGeometry(rock(5), 'smooth'), rockMat, ROCKS);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  rocks.frustumCulled = false;
  scene.add(tufts, flowers, turfs, rocks);

  /** Soft disc of wear at texel (u, v). */
  const stamp = (u: number, v: number, r: number, k: number): void => {
    const r2 = r * r;
    for (let y = Math.floor(v - r); y <= Math.ceil(v + r); y++) {
      for (let x = Math.floor(u - r); x <= Math.ceil(u + r); x++) {
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const d2 = (x + 0.5 - u) ** 2 + (y + 0.5 - v) ** 2;
        if (d2 > r2) continue;
        wear[y * N + x] = Math.min(1.6, wear[y * N + x]! + k * (1 - d2 / r2));
      }
    }
  };
  let lastKey = '';
  /** What the marks on the ground came from, but for the roads: now, and when it was last painted. */
  let markKey = '';
  let lastMark = '';
  let lastTerr = -1;
  let lastState: SimState | null = null;
  let lastRev = -1;
  let lastRoadRev = -1;
  let lastSeason: Season | null = null;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const tuftC = new THREE.Color();
  const dryC = new THREE.Color();

  /** Footprints, for keeping tufts and rocks off buildings. */
  const solidTiles = (state: SimState): Uint8Array => {
    const solid = new Uint8Array(GRID * GRID);
    for (const b of state.buildings) {
      const s = BUILDINGS[b.kind].size;
      for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) if (x >= 0 && y >= 0 && x < GRID && y < GRID) solid[y * GRID + x] = 1;
    }
    return solid;
  };

  /** Marks what the player's town wears into the ground: the square at the keep's door, the roads and the bare tiles. `only`: just the roads, in these tiles. */
  const mark = (state: SimState, road: Uint8Array, only?: TileBox): void => {
    if (!only) markKeep(state);
    markRoads(state, road, only ?? { x0: 0, y0: 0, x1: GRID - 1, y1: GRID - 1 });
    // Bare tiles (roads and well-worn paths), for clearing the woods there.
    bare.set(trod);
    for (const t of state.roads) bare[t] = 1;
    ground.bareRev++;
  };
  /** The tiles bare for the keep's door. */
  const trod = new Uint8Array(GRID * GRID);
  const markKeep = (state: SimState): void => {
    // 7c (owner's notes): no painted dirt paths any more, only the roads the player draws; just
    // a trodden square in front of the keep's door (its +z face).
    wear.fill(0);
    const keep = state.buildings.find((b) => b.kind === 'keep');
    if (keep) {
      const ks = BUILDINGS.keep.size * TILE;
      const kx = keep.x * TILE + ks / 2;
      const kz = keep.y * TILE + ks + 1.2;
      stamp((kx / TILE) * TEX, (kz / TILE) * TEX, TEX * 1.3, 1.2);
    }
    trod.fill(0);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (wear[y * N + x]! > 0.45) trod[(y >> 2) * GRID + (x >> 2)] = 1;
  };
  /** Roads: a soft disc on every road tile, joined to its road neighbours (diagonals too). */
  const markRoads = (state: SimState, road: Uint8Array, box: TileBox): void => {
    const lo = box.x0 * TEX;
    const hi = (box.x1 + 1) * TEX;
    for (let y = box.y0 * TEX; y < (box.y1 + 1) * TEX; y++) paved.fill(0, y * N + lo, y * N + hi);
    const pave = (u: number, v: number, r: number): void => {
      const r2 = r * r;
      for (let y = Math.floor(v - r); y <= Math.ceil(v + r); y++) {
        for (let x = Math.floor(u - r); x <= Math.ceil(u + r); x++) {
          if (x < lo || y < box.y0 * TEX || x >= hi || y >= (box.y1 + 1) * TEX) continue;
          const d2 = (x + 0.5 - u) ** 2 + (y + 0.5 - v) ** 2;
          if (d2 > r2) continue;
          paved[y * N + x] = Math.max(paved[y * N + x]!, d2 < r2 * 0.55 ? 1 : 0.55);
        }
      }
    };
    const from = grown(box, 2); // A road tile paves this far past its own.
    for (const t of state.roads) {
      const tx = t % GRID;
      const ty = (t - tx) / GRID;
      if (!within(from, tx, ty)) continue;
      const u = (tx + 0.5) * TEX;
      const v = (ty + 0.5) * TEX;
      pave(u, v, TEX * 0.62);
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || !road[ny * GRID + nx]) continue;
        // Skip a diagonal that two straight neighbours already join.
        if (dx && dy && (road[ty * GRID + nx] || road[ny * GRID + tx])) continue;
        for (let k = 1; k < 8; k++) pave(u + dx * TEX * (k / 8), v + dy * TEX * (k / 8), TEX * 0.62);
      }
    }
  };

  /** One row of the ground's picture, texels x0 to x1, into `out`. */
  const shade = (out: Uint8Array, season: Season, land: ReturnType<typeof valleyFor> | null, y: number, x0: number, x1: number): void => {
    // Mixed straight in sRGB bytes (no colour conversions per texel: this runs on a build).
    const g = SEASON_GRASS[season];
    const dy = SEASON_DRY[season];
    const d = DIRT[season];
    const rc = ROAD_C[season];
    const lc = LITTER[season];
    const sc = STONY[season];
    const rr = (rc >> 16) & 255, rg = (rc >> 8) & 255, rb = rc & 255;
    const lr = (lc >> 16) & 255, lg = (lc >> 8) & 255, lb = lc & 255;
    const sr = (sc >> 16) & 255, sg = (sc >> 8) & 255, sb = sc & 255;
    const g0r = (g >> 16) & 255, g0g = (g >> 8) & 255, g0b = g & 255;
    const yr = (dy >> 16) & 255, yg = (dy >> 8) & 255, yb = dy & 255;
    const dr = (d >> 16) & 255, dg = (d >> 8) & 255, db = d & 255;
    // The ground plane's v runs from world z = SPAN down to 0, so rows go in flipped.
    let o = ((N - 1 - y) * N + x0) * 4;
    for (let x = x0; x <= x1; x++, o += 4) {
      const i = y * N + x;
      const w = wear[i]!;
      const k = bright[i]!;
      const t0 = dryness[i]!;
      let gr = g0r + (yr - g0r) * t0;
      let gg = g0g + (yg - g0g) * t0;
      let gb = g0b + (yb - g0b) * t0;
      const tl = litter[i]!;
      gr += (lr - gr) * tl;
      gg += (lg - gg) * tl;
      gb += (lb - gb) * tl;
      const ts = stony[i]!;
      gr += (sr - gr) * ts;
      gg += (sg - gg) * ts;
      gb += (sb - gb) * ts;
      /** How much of this spot is grass (the texture's alpha; turf.ts reads it). */
      let grassy = 1 - ts * 0.8;
      let r = gr * k;
      let gch = gg * k;
      let b = gb * k;
      if (w > 0) {
        const t = Math.min(1, w * 1.4) * grit[i]!;
        r += (dr - r) * t;
        gch += (dg - gch) * t;
        b += (db - b) * t;
        grassy *= 1 - t;
      }
      const pv = paved[i]!;
      if (pv > 0) {
        // Gravel: the road colour with grit, a darker rut along its edge.
        const kk = (pv < 1 ? 0.86 : 1) * (0.9 + (grit[i]! - 0.85) * 1.3);
        r += (rr * kk - r) * pv;
        gch += (rg * kk - gch) * pv;
        b += (rb * kk - b) * pv;
        grassy *= 1 - pv;
      }
      // 6d: the land: rock on steep faces and mountain cores (strata by height), scree at
      // their feet, snow above the season's line, mud and sand on the banks, gravel fords,
      // the dark bed under the water. (The fog of war is drawn by src/render/veil.ts.)
      if (land) {
        const lt = (y >> 2) * GRID + (x >> 2);
        const h = texH[i]!;
        // Between tile centres (stage 4: read per tile, the snow and the rock ended in steps).
        const sx = Math.min(GRID - 1.001, Math.max(0, (x + 0.5) / TEX - 0.5));
        const sy = Math.min(GRID - 1.001, Math.max(0, (y + 0.5) / TEX - 0.5));
        const st = Math.floor(sy) * GRID + Math.floor(sx);
        const su = sx - Math.floor(sx);
        const sv = sy - Math.floor(sy);
        const sl = (tileSlope[st]! * (1 - su) + tileSlope[st + 1]! * su) * (1 - sv) + (tileSlope[st + GRID]! * (1 - su) + tileSlope[st + GRID + 1]! * su) * sv;
        const mtn = land.mountain[lt]!;
        const wx = ((x + 0.5) / TEX) * TILE;
        const wz = ((y + 0.5) / TEX) * TILE;
        // Nature look, stage 5: beds and banks by the distance to the drawn shore (`shores.ts`), so
        // they follow its curve. The bed: gravel in the shallows and on fords, silt where it is deep.
        // The bank: a bar of sand and stones on the inside of a bend, bare earth where the stream
        // cuts, and grass down to the water in between.
        const sd = surf ? shoreAt(surf.shores.dist, wx, wz) : 99;
        const inWater = sd < 0;
        if (inWater) {
          const fd = shoreAt(surf!.shores.ford, wx, wz);
          const peb = valueNoise(wx / 0.7, wz / 0.7, 61) * 0.6 + grit[i]! * 6.67 * 0.4 - 2.27;
          const silt = smoothB(0.4, 2.6, -sd + (valueNoise(wx / 2.4, wz / 2.4, 67) - 0.5) * 1.4) * (1 - fd * 0.85);
          const kk = 0.78 + peb * 0.4;
          const mc = GRAVEL_C;
          r = (((mc >> 16) & 255) * 0.82 + (((BED_C >> 16) & 255) - ((mc >> 16) & 255) * 0.82) * silt) * kk;
          gch = (((mc >> 8) & 255) * 0.82 + (((BED_C >> 8) & 255) - ((mc >> 8) & 255) * 0.82) * silt) * kk;
          b = ((mc & 255) * 0.82 + ((BED_C & 255) - (mc & 255) * 0.82) * silt) * kk;
          grassy = 0;
        } else {
          if (sd < 9 && pv === 0) {
            const bend = shoreAt(surf!.shores.bend, wx, wz);
            const fd = shoreAt(surf!.shores.ford, wx, wz);
            const own = surf!.shores.owner[Math.round(wz / TILE) * (GRID + 1) + Math.round(wx / TILE)]!;
            const creek = own >= 0 && !surf!.shores.streams[own]!.river;
            const patch = smoothB(0.5, 0.75, valueNoise(wx / 13, wz / 13, 69));
            const torn = (valueNoise(wx / 1.7, wz / 1.7, 71) - 0.5) * 1.5;
            const peb = valueNoise(wx / 0.7, wz / 0.7, 61) * 0.6 + grit[i]! * 6.67 * 0.4 - 2.27;
            // How wide the bar is here (m); under about half a metre only the wet lip shows.
            const wide = -0.9 + (creek ? 2 : 4.4) * Math.max(0, bend - 0.1) * (0.5 + patch) + (creek ? 0.9 : 1.6) * patch + 2.6 * fd;
            const bar = 1 - smoothB(wide - 0.5, wide + 0.9, sd + torn);
            const sandy = smoothB(0.35, 0.65, valueNoise(wx / 6, wz / 6, 73));
            const kk = 0.78 + peb * 0.42;
            const sc2 = SAND_C[season];
            const gc = season === 'winter' ? 0xa9a59e : GRAVEL_C;
            r += ((((gc >> 16) & 255) + (((sc2 >> 16) & 255) - ((gc >> 16) & 255)) * sandy) * kk - r) * bar * 0.92;
            gch += ((((gc >> 8) & 255) + (((sc2 >> 8) & 255) - ((gc >> 8) & 255)) * sandy) * kk - gch) * bar * 0.92;
            b += (((gc & 255) + ((sc2 & 255) - (gc & 255)) * sandy) * kk - b) * bar * 0.92;
            // Bare earth where the stream cuts its bank, and a dark, wet lip all along.
            const mc = MUD_C[season];
            const mud = Math.max((1 - smoothB(0.3, 1.5, sd + torn * 0.5)) * smoothB(0.1, 0.45, -bend), (1 - smoothB(0.0, 0.5, sd + torn * 0.45)) * (0.15 + 0.5 * smoothB(0.35, 0.65, valueNoise(wx / 5, wz / 5, 77)))) * (1 - bar * 0.6);
            r += (((mc >> 16) & 255) * kk - r) * mud;
            gch += (((mc >> 8) & 255) * kk - gch) * mud;
            b += ((mc & 255) * kk - b) * mud;
            const damp = 1 - 0.3 * (1 - smoothB(0.1, 0.7, sd + torn * 0.15));
            // Greener for a few metres back from the water.
            const lush = (1 - smoothB(2, 8, sd + torn)) * (season === 'winter' ? 0 : 0.16) * (1 - bar) * (1 - mud);
            r *= damp * (1 - lush);
            gch *= damp;
            b *= damp * (1 - lush * 0.6);
            grassy *= (1 - mud) * (1 - bar);
          }
          const n1 = valueNoise(wx / 5, wz / 5, 63);
          // Nature look: bare rock above a ragged treeline and on the steepest faces; below it the
          // mountain is rough pasture broken by scree, so it grows out of the land instead of
          // standing on it in a hard brown outline. Its feet stay stony: that's where building stops.
          const n2 = valueNoise(wx / 17, wz / 17, 65);
          const inM = smoothB(0.2, 0.55, mtn + (n1 - 0.5) * 0.3);
          // Stage 4: ribs of bare rock, scree lying in the gullies between them and fanning out below.
          const rib = mtn > 0.08 ? mountainShape(wx, wz) : 0;
          const bare = mountainBare(wx, wz, h + rib * 9, sl);
          const wRock = Math.min(1, Math.max(smoothB(0.62, 1.0, sl + (n1 - 0.5) * 0.5) * (0.35 + 0.65 * bare), inM * bare, (1 - inM) * smoothB(0.42, 0.9, sl + (n1 - 0.5) * 0.25)));
          const wScree = mountainScree(wx, wz, mtn, rib, wRock);
          if (wScree > 0) {
            const c = SCREE[season];
            const kk = 0.86 + (grit[i]! - 0.85) * 2;
            r += (((c >> 16) & 255) * kk - r) * wScree * 0.8;
            gch += (((c >> 8) & 255) * kk - gch) * wScree * 0.8;
            b += ((c & 255) * kk - b) * wScree * 0.8;
            grassy *= 1 - wScree * 0.8;
          }
          if (wRock > 0) {
            const c = ROCK_C[season];
            // Strata: bands across the face, broken up by noise. The steepest rock is paler: a shaded cliff
            // only gets the sky's fill light and read near-black at eye level (6d QA).
            const band = 0.93 + (n2 - 0.5) * 0.16 + (valueNoise(wx / 2, wz / 2, 71) - 0.5) * 0.14 + (grit[i]! - 0.85) * 0.5;
            // (Side session: × 0.25, was 0.6: on the Sawtooth faces 0.6 bleached whole peaks near white.)
            const kk = band * (1 + smoothB(0.9, 2.2, sl) * 0.2 + rib * 0.16);
            r += (((c >> 16) & 255) * kk - r) * wRock;
            gch += (((c >> 8) & 255) * kk - gch) * wRock;
            b += ((c & 255) * kk - b) * wRock;
            grassy *= 1 - wRock;
          }
          // It reaches far down the gullies and lies thin on the ribs.
          const line = SNOW_LINE[season] + (valueNoise(wx / 14, wz / 14, 69) - 0.5) * 8 + snowShift(rib);
          // Snow lies on the ledges and in the gullies, not on the steep faces: thinned by slope (with
          // noise, so it breaks into couloirs and patches), more of it lower down in winter.
          const ledge = 1 - smoothB(0.62, 1.05, sl + rib * 0.3 + (valueNoise(wx / 4, wz / 4, 73) - 0.5) * 0.7 - (season === 'winter' ? 0.1 : 0.45) * smoothB(line + 2, line + 16, h)) * (season === 'winter' ? 0.85 : 1);
          const wSnow = smoothB(line, line + 6, h) * ledge * (season === 'winter' ? 1 : smoothB(0.3, 0.6, mtn));
          if (wSnow > 0) {
            const kk = 0.93 + (grit[i]! - 0.85) * 0.5;
            r += (((SNOW_C >> 16) & 255) * kk - r) * wSnow;
            gch += (((SNOW_C >> 8) & 255) * kk - gch) * wSnow;
            b += ((SNOW_C & 255) * kk - b) * wSnow;
            grassy *= 1 - wSnow;
          }
        }
      }
      out[o] = Math.min(255, r);
      out[o + 1] = Math.min(255, gch);
      out[o + 2] = Math.min(255, b);
      out[o + 3] = Math.round((season === 'winter' ? grassy * 0.45 : grassy) * 255);
    }
  };

  /**
   * 13: the next season's picture, painted a row at a time while this one lasts: all at once is over two
   * seconds on the target laptop. `y` is the rows done; the swap is made in the frame the season turns.
   */
  let ahead: { season: Season; land: ReturnType<typeof valleyFor> | null; y: number; data: Uint8Array } | null = null;
  const paintAhead = (state: SimState, season: Season): void => {
    if (seasonOf(state.tick) !== season) return; // Another season is only being shown (screenshots).
    const { next, due } = seasonAhead(state.tick);
    if (!ahead || ahead.season !== next || ahead.land !== paintLand) ahead = { season: next, land: paintLand, y: 0, data: ahead?.data ?? new Uint8Array(N * N * 4) };
    if (ahead.y < N * due) shade(ahead.data, next, paintLand, ahead.y++, 0, N - 1);
  };
  /** True until the whole picture is sent: only then may a part be sent alone. */
  let unsent = true;
  texture.onUpdate = () => void (unsent = false);

  /** 13b: after a season's turn its grass is worked out over the next frames, a part of the window (`GROW` of them) in each, and then placed at once. */
  const GROW = 5;
  let regrowIn = 0, growing = new Map<number, CellGrass>();
  const growOn = (): void => {
    if (--regrowIn === 0) {
      cells = growing;
      turfCells.clear();
      placeGrass(view.x, view.z);
      return placeTurf(true);
    }
    if (regrowIn > GROW) return;
    const was = cells, c0x = Math.floor(view.x / CELL) - WIN / 2, c0z = Math.floor(view.z / CELL) - WIN / 2;
    cells = growing;
    for (let j = Math.floor(((GROW - regrowIn) * WIN) / GROW); j < ((GROW - regrowIn + 1) * WIN) / GROW; j++) for (let i = 0; i < WIN; i++) if (c0x + i >= 0 && c0z + j >= 0 && (c0x + i) * CELL < SPAN && (c0z + j) * CELL < SPAN) cellGrass(c0x + i, c0z + j);
    cells = was;
  };
  const regrow = (): void => {
    regrowIn = 0;
    cells.clear();
    turfCells.clear();
    placeGrass(view.x, view.z);
    placeTurf(true);
  };

  const paint = (state: SimState, season: Season, asPainted: boolean): void => {
    const solid = solidTiles(state);
    const road = roadMask(state);
    mark(state, road);
    const land = state.territory ? valleyFor(state.seed) : null;
    // What was painted ahead holds only with the same marks as now (`repave` keeps it up with the roads).
    const from = asPainted && ahead && ahead.season === season && ahead.land === land && markKey === lastMark ? ahead.y : 0;
    if (from) data.set(ahead!.data);
    for (let y = from; y < N; y++) shade(data, season, land, y, 0, N - 1);
    if (ahead) ahead.y = 0;
    lastMark = markKey;
    texture.clearUpdateRanges();
    unsent = true;
    texture.needsUpdate = true;

    // 6d: grass is placed round the camera (placeGrass); a repaint drops the cached cells.
    paintSolid = solid;
    paintRoad = road;
    paintSeason = season;
    paintLand = land;
    if (asPainted) (regrowIn = GROW + 2), (growing = new Map());
    else regrow();

    // Rocks just outside the valley, among the trees (the valley's own boulders are in forest.ts).
    let n = 0;
    for (let i = 0; n < ROCKS && i < ROCKS * 8; i++) {
      let x = hash2(i, 41) * SPAN;
      let z = hash2(i, 42) * SPAN;
      const side = Math.floor(hash2(i, 43) * 4);
      const d = -2 - hash2(i, 44) * 14;
      if (side === 0) z = d;
      else if (side === 1) z = SPAN - d;
      else if (side === 2) x = d;
      else x = SPAN - d;
      if (edgeDistance(x, z) < 1 || hash2(i, 47) > 0.35 + rockiness(x, z)) continue;
      const s = 0.6 + hash2(i, 45) * 1.1;
      q.setFromAxisAngle(up, hash2(i, 46) * Math.PI * 2);
      rocks.setMatrixAt(n++, m.compose(pos.set(x, terrainHeight(x, z), z), q, scl.set(s, s, s)));
    }
    rocks.count = n;
    rocks.instanceMatrix.needsUpdate = true;
  };

  // ---- 6d: grass and flowers round the camera ----
  // The valley is 768 m: spreading a fixed number of tufts over all of it left the ground bare
  // near the camera. Tufts and flowers come from world-anchored cells (each the same every time,
  // a stateless hash), worked out once a repaint and drawn for the cells within the window.
  const CELL = 8;
  const WIN = 30;
  const PER_CELL = 14;
  interface CellGrass { tm: Float32Array; tc: Float32Array; n: number; fm: Float32Array; fc: Float32Array; nf: number }
  let cells = new Map<number, CellGrass>();
  let paintSolid: Uint8Array = new Uint8Array(0);
  let paintRoad: Uint8Array = new Uint8Array(0);
  let paintSeason: Season = 'spring';
  let paintLand: ReturnType<typeof valleyFor> | null = null;
  const view = { x: SPAN / 2, z: SPAN / 2 };
  const cellGrass = (cx: number, cz: number): CellGrass => {
    const key = cz * 1024 + cx;
    const hit = cells.get(key);
    if (hit) return hit;
    const season = paintSeason;
    const land = paintLand;
    const fpal = FLOWER_C[season];
    let fsum = 0;
    for (const [, w] of fpal) fsum += w;
    const tm: number[] = [];
    const tc: number[] = [];
    const fm: number[] = [];
    const fc: number[] = [];
    for (let j = 0; j < PER_CELL; j++) {
      const i = key * 32 + j;
      const x = (cx + hash2(i, 31)) * CELL;
      const z = (cz + hash2(i, 32)) * CELL;
      if (x <= 0 || z <= 0 || x >= SPAN || z >= SPAN) continue;
      const tx = Math.floor(x / TILE);
      const tz = Math.floor(z / TILE);
      if (paintSolid[tz * GRID + tx] || paintRoad[tz * GRID + tx]) continue;
      if (land && (land.flags[tz * GRID + tx]! & CORE || tileSlope[tz * GRID + tx]! > 0.7)) continue;
      // Down to the water's edge, thinly at the lip.
      if (surf && shoreAt(surf.shores.dist, x, z) < 0.2 + hash2(i, 42) * 0.9) continue;
      if (wear[Math.floor((z / TILE) * TEX) * N + Math.floor((x / TILE) * TEX)]! > 0.15) continue;
      // Trodden down one by one as a path wears in, and back one by one.
      if (paths.at(x, z) > 0.1 + hash2(i, 41) * 0.25) continue;
      // Fewer tufts on stony ground.
      if (rockiness(x, z) > 0.5 && hash2(i, 37) < 0.6) continue;
      const sz = 0.7 + hash2(i, 33) * 0.8;
      q.setFromAxisAngle(up, hash2(i, 34) * Math.PI * 2);
      // Each tuft takes its patch's colour (lush or straw), a little lighter or darker.
      const t0 = meadowDry(x, z);
      const k = (season === 'winter' ? 0.8 : 0.88) * (0.85 + hash2(i, 36) * 0.3);
      tuftC.setHex(SEASON_GRASS[season]).lerp(dryC.setHex(SEASON_DRY[season]), t0).multiplyScalar(k * BLADE);
      tc.push(tuftC.r, tuftC.g, tuftC.b);
      m.compose(pos.set(x, terrainHeight(x, z), z), q, scl.set(sz, sz * (0.8 + hash2(i, 35) * 0.5), sz));
      for (const e of m.elements) tm.push(e);
      if (fsum > 0) {
        const drift = valueNoise(x * 0.06, z * 0.06, 77) * (1 - t0 * 0.6);
        if (hash2(i, 38) < drift * FLOWER_SHARE[season] * 1.6) {
          // One colour per drift, with a few strays.
          let t = (hash2(i, 39) < 0.75 ? valueNoise(x * 0.11, z * 0.11, 79) : hash2(i, 40)) * fsum;
          let c = fpal[0]![0];
          for (const [fcol, w] of fpal) {
            if (t < w) {
              c = fcol;
              break;
            }
            t -= w;
          }
          tuftC.setHex(c);
          fc.push(tuftC.r, tuftC.g, tuftC.b);
          q.setFromAxisAngle(up, hash2(i, 48) * Math.PI * 2);
          const fs = 0.8 + hash2(i, 49) * 0.5;
          m.compose(pos.set(x + 0.12, terrainHeight(x + 0.12, z - 0.08), z - 0.08), q, scl.set(fs, fs, fs));
          for (const e of m.elements) fm.push(e);
        }
      }
    }
    const out = { tm: new Float32Array(tm), tc: new Float32Array(tc), n: tc.length / 3, fm: new Float32Array(fm), fc: new Float32Array(fc), nf: fc.length / 3 };
    cells.set(key, out);
    return out;
  };
  /** Fills the tuft and flower meshes from the cells round (x, z), nearest rings first. */
  const placeGrass = (x: number, z: number): void => {
    view.x = x;
    view.z = z;
    const c0x = Math.floor(x / CELL) - WIN / 2;
    const c0z = Math.floor(z / CELL) - WIN / 2;
    const tmA = tufts.instanceMatrix.array as Float32Array;
    const tcA = tufts.instanceColor!.array as Float32Array;
    const fmA = flowers.instanceMatrix.array as Float32Array;
    const fcA = flowers.instanceColor!.array as Float32Array;
    let n = 0;
    let nf = 0;
    for (let cz = c0z; cz < c0z + WIN; cz++) {
      for (let cx = c0x; cx < c0x + WIN; cx++) {
        if (cx < 0 || cz < 0 || cx * CELL >= SPAN || cz * CELL >= SPAN) continue;
        const g = cellGrass(cx, cz);
        const kt = Math.min(g.n, TUFTS - n);
        tmA.set(g.tm.subarray(0, kt * 16), n * 16);
        tcA.set(g.tc.subarray(0, kt * 3), n * 3);
        n += kt;
        const kf = Math.min(g.nf, FLOWERS - nf);
        fmA.set(g.fm.subarray(0, kf * 16), nf * 16);
        fcA.set(g.fc.subarray(0, kf * 3), nf * 3);
        nf += kf;
      }
    }
    fullTufts = n;
    fullFlowers = nf;
    applyQuality();
    tufts.instanceMatrix.needsUpdate = true;
    tufts.instanceColor!.needsUpdate = true;
    flowers.instanceMatrix.needsUpdate = true;
    flowers.instanceColor!.needsUpdate = true;
  };

  // ---- short grass at eye level ----
  // Its colour and where it grows come from the painted ground itself, so it always matches: none on
  // roads, mud, rock or under water, thin where the ground is only partly grass.
  const turfCells = new Map<number, Float32Array>();
  const eye = { x: -1e9, z: -1e9, up: 1e9, cx: -1e9, cz: -1e9 };
  /** One cell's tufts: x, y, z, turn, size, r, g, b each. */
  const turfCell = (cx: number, cz: number): Float32Array => {
    const key = cz * 4096 + cx;
    const hit = turfCells.get(key);
    if (hit) return hit;
    const out: number[] = [];
    for (let j = 0; j < TURF_PER; j++) {
      const i = key * 16 + j;
      const x = (cx + hash2(i, 81)) * TURF_CELL;
      const z = (cz + hash2(i, 82)) * TURF_CELL;
      if (x <= 0.3 || z <= 0.3 || x >= SPAN - 0.3 || z >= SPAN - 0.3) continue;
      const t = Math.floor(z / TILE) * GRID + Math.floor(x / TILE);
      if (paintSolid[t]) continue;
      const o = ((N - 1 - Math.floor((z / TILE) * TEX)) * N + Math.floor((x / TILE) * TEX)) * 4;
      if (data[o + 3]! < 60 + hash2(i, 83) * 150 * (paintSeason === 'winter' ? 0.6 : 1)) continue;
      if (paths.at(x, z) > 0.12 + hash2(i, 90) * 0.4) continue;
      // Winter: only a few dead stalks stand out of the snow.
      const winter = paintSeason === 'winter';
      if (winter && hash2(i, 88) < 0.6) continue;
      const k = 0.82 + hash2(i, 84) * 0.4;
      const lean = (hash2(i, 85) - 0.5) * 0.12;
      tuftC.setRGB(Math.min(1, (data[o]! / 255) * k * (1 + lean)), Math.min(1, (data[o + 1]! / 255) * k), Math.min(1, (data[o + 2]! / 255) * k * (1 - lean)), THREE.SRGBColorSpace).multiplyScalar(BLADE);
      if (winter) tuftC.lerp(dryC.setHex(DEAD_GRASS), 0.35 + hash2(i, 89) * 0.45);
      out.push(x, terrainHeight(x, z), z, hash2(i, 86) * Math.PI * 2, 0.7 + hash2(i, 87) * 0.75, tuftC.r, tuftC.g, tuftC.b);
    }
    if (turfCells.size > 4000) turfCells.clear();
    const cell = new Float32Array(out);
    turfCells.set(key, cell);
    return cell;
  };
  const placeTurf = (force: boolean): void => {
    const on = eye.up < TURF_UP && quality.grass > 0;
    if (!on) {
      turfs.count = 0;
      // Placed afresh when the eye comes back down: a repaint (a new season) may have passed it by.
      eye.cx = -1e9;
      return;
    }
    const cx0 = Math.round(eye.x / TURF_CELL);
    const cz0 = Math.round(eye.z / TURF_CELL);
    if (!force && cx0 === eye.cx && cz0 === eye.cz) return;
    eye.cx = cx0;
    eye.cz = cz0;
    const R = Math.ceil(TURF_R / TURF_CELL);
    let n = 0;
    for (let dz = -R; dz < R; dz++) {
      for (let dx = -R; dx < R; dx++) {
        const cx = cx0 + dx;
        const cz = cz0 + dz;
        if (cx < 0 || cz < 0 || (dx + 0.5) ** 2 + (dz + 0.5) ** 2 > (R + 0.5) ** 2) continue;
        const g = turfCell(cx, cz);
        const most = Math.ceil((g.length / 8) * quality.grass);
        for (let i = 0; i < most && n < TURFS; i++, n++) {
          const o = i * 8;
          const s = g[o + 4]!;
          q.setFromAxisAngle(up, g[o + 3]!);
          turfs.setMatrixAt(n, m.compose(pos.set(g[o]!, g[o + 1]!, g[o + 2]!), q, scl.set(s, s, s)));
          turfs.instanceColor!.setXYZ(n, g[o + 5]!, g[o + 6]!, g[o + 7]!);
        }
      }
    }
    turfs.count = n;
    turfs.instanceMatrix.needsUpdate = true;
    turfs.instanceColor!.needsUpdate = true;
  };

  /** 13: a road laid or taken up: only the texels it changed are painted, here and in the picture for the next season. */
  const was = new Float32Array(N * N);
  const repave = (state: SimState, season: Season): void => {
    const road = roadMask(state);
    const moved = roadsMoved(paintRoad, road);
    paintRoad = road;
    if (!moved) return restand(state, true);
    const box = grown(moved, 2);
    for (let y = box.y0 * TEX; y < (box.y1 + 1) * TEX; y++) was.set(paved.subarray(y * N + box.x0 * TEX, y * N + (box.x1 + 1) * TEX), y * N + box.x0 * TEX);
    mark(state, road, box);
    for (let y = box.y0 * TEX; y < (box.y1 + 1) * TEX; y++) {
      let x0 = -1;
      let x1 = -1;
      for (let x = box.x0 * TEX, i = y * N + x; x < (box.x1 + 1) * TEX; x++, i++) {
        if (paved[i] === was[i]) continue;
        if (x0 < 0) x0 = x;
        x1 = x;
        const wx = (x / TEX) * TILE;
        const wz = (y / TEX) * TILE;
        cells.delete(Math.floor(wz / CELL) * 1024 + Math.floor(wx / CELL));
        turfCells.delete(Math.floor(wz / TURF_CELL) * 4096 + Math.floor(wx / TURF_CELL));
      }
      if (x0 < 0) continue;
      shade(data, season, paintLand, y, x0, x1);
      if (ahead && y < ahead.y) shade(ahead.data, ahead.season, ahead.land, y, x0, x1);
      if (!unsent) texture.addUpdateRange(((N - 1 - y) * N + x0) * 4, (x1 - x0 + 1) * 4);
    }
    texture.needsUpdate = true;
    restand(state, true);
  };

  /** Buildings come and go without a repaint (none but the keep marks the ground): grass must not stand up through a new one. */
  const restand = (state: SimState, force = false): void => {
    const solid = solidTiles(state);
    let moved = force;
    for (let t = 0; t < solid.length; t++) {
      if (solid[t] === paintSolid[t]) continue;
      moved = true;
      const x = t % GRID;
      const y = (t - x) / GRID;
      cells.delete(Math.floor((y * TILE) / CELL) * 1024 + Math.floor((x * TILE) / CELL));
      turfCells.delete(y * 4096 + x);
    }
    if (!moved) return;
    paintSolid = solid;
    placeGrass(view.x, view.z);
    placeTurf(true);
  };

  /** 13: frames until the grass is placed again round walls that came or went: not in the frame that has the walls and paths to do. */
  let restandIn = 0;

  const ground: Ground = {
    texture,
    bare,
    bareRev: 0,
    update(state, season, spare = true) {
      if (regrowIn > 0) growOn();
      if (restandIn > 0 && --restandIn === 0) restand(state);
      if (spare && state === lastState && season === lastSeason) paintAhead(state, season);
      // Repaint only when the season, the land or the keep changed (nothing else built marks the ground), and
      // round the roads that changed. Buildings come and go in a siege (every breach bumps gridRev): only
      // the grass on their tiles is placed again (restand).
      if (state === lastState && state.gridRev === lastRev && state.roadRev === lastRoadRev && season === lastSeason && state.territoryRev === lastTerr) return;
      if (regrowIn > 0) regrow(); // (something changed while it grew)
      const fresh = state !== lastState;
      const roads = state.roadRev !== lastRoadRev;
      lastState = state;
      lastRev = state.gridRev;
      lastRoadRev = state.roadRev;
      lastSeason = season;
      lastTerr = state.territoryRev;
      // 6d: the fog is the veil now (src/render/veil.ts), so revealing a region needs no repaint.
      const keep = state.buildings.find((b) => b.kind === 'keep');
      markKey = `${state.seed}|${!!state.territory}|${keep ? `${keep.x},${keep.y}` : ''}`;
      const key = `${season}|${markKey}`;
      if (key === lastKey && !fresh) {
        if (roads) repave(state, season);
        else restandIn = 3;
        return;
      }
      lastKey = key;
      paint(state, season, !fresh && !roads);
    },
    colourAt(x, z, out) {
      const u = Math.round((x / TILE) * TEX);
      const v = Math.round((z / TILE) * TEX);
      out[0] = out[1] = out[2] = out[3] = 0;
      for (let j = -2; j < 2; j++) {
        for (let i = -2; i < 2; i++) {
          const o = ((N - 1 - Math.min(N - 1, Math.max(0, v + j))) * N + Math.min(N - 1, Math.max(0, u + i))) * 4;
          for (let c = 0; c < 4; c++) out[c]! += data[o + c]! / (255 * 16);
        }
      }
    },
    rewear(worn) {
      if (!lastState) return;
      if (regrowIn > 0) regrow();
      let tall = false;
      let short = false;
      for (const k of worn) {
        const x = (k % (GRID * TILE)) + 0.5;
        const z = Math.floor(k / (GRID * TILE)) + 0.5;
        if (cells.delete(Math.floor(z / CELL) * 1024 + Math.floor(x / CELL))) tall = true;
        if (turfCells.delete(Math.floor(z / TURF_CELL) * 4096 + Math.floor(x / TURF_CELL))) short = true;
      }
      if (tall) placeGrass(view.x, view.z);
      if (short) placeTurf(true);
    },
    setQuality(q) {
      quality = q;
      applyQuality();
      placeTurf(true);
    },
    setView(x, z, ex, ez, up) {
      eye.x = ex;
      eye.z = ez;
      eye.up = up;
      if (lastState) placeTurf(false);
      if ((x - view.x) ** 2 + (z - view.z) ** 2 < 16 * 16 || !lastState) return false;
      placeGrass(x, z);
      return true;
    },
    setKit(kit) {
      tufts.geometry.dispose();
      rocks.geometry.dispose();
      tufts.geometry = upright(tuft(), kit);
      turfs.geometry.dispose();
      turfs.geometry = upright(turfTuft(), kit);
      flowers.geometry.dispose();
      flowers.geometry = upright(flower(), kit);
      rocks.geometry = buildGeometry(rock(5), kit, 0.18);
    },
  };
  return ground;
}
