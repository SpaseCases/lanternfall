// The land (M3c): rolling wooded hills that rise with distance to a ridged skyline around the
// valley. Round 2 (owner's ask): the valley itself is no flat build plate any more: gentle
// knolls and dips, groves reaching in from the woods, open meadows and rocky patches, all
// continuing past the edge without a seam. The sim's grid stays flat; only the drawing sits on
// the land (buildings on footings, units on the ground).
// Height, forest density and meadow patches are pure functions of world x, z (value noise
// from the stateless hash2, never the sim's random), shared by the terrain mesh, the tree and
// bush placement, the valley ground's colour patches, the camera's ground clamp and
// tools/terrain-preview.ts. M5: the pure land functions moved to src/sim/land.ts, so the sim places its trees and stone on the same land; this file re-exports them and builds the mesh.

import * as THREE from 'three';
import { splitLand } from '../lean.ts';
import { turf } from './turf.ts';
import { GRID, TILE, type Season } from '../../sim/config.ts';
import { currentValley, edgeDistance, mountainShape, RING_CELL, ringHeight, ringSnowLine, FLAT_BAND, FLAT_Y, forestDensity, landSurface, meadowDry, riverPast, rockiness, smooth, splitAD, TERRAIN_REACH, terrainHeight, valleyRelief, valueNoise, fbm } from '../../sim/land.ts';
import { EXIT_RUN } from '../../sim/shores.ts';

export { edgeDistance, FLAT_BAND, FLAT_Y, forestDensity, landSurface, meadowDry, mountainShape, riverPast, rockiness, smooth, splitAD, TERRAIN_REACH, terrainHeight, valleyRelief, valueNoise, fbm };

const SPAN = GRID * TILE;

// ---------- colours ----------

type RGB = [number, number, number];
const hex = (c: number): RGB => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

/** Muted, earthy grass by season (olive and straw, not lawn green). The valley floor uses these too. */
export const SEASON_GRASS: Record<Season, number> = { spring: 0x6d8748, summer: 0x7a8647, autumn: 0x978650, winter: 0xd2d7d8 };
/** Dry straw meadow, by season. */
export const SEASON_DRY: Record<Season, number> = { spring: 0x8a8a52, summer: 0x9e9356, autumn: 0xa38a5a, winter: 0xc9ccc8 };
/** Forest floor (needles, leaf litter, shade), by season. */
const FOREST_FLOOR: Record<Season, number> = { spring: 0x45502f, summer: 0x444d2d, autumn: 0x5a4a30, winter: 0x9fa6a4 };
/** 6d: snow line (m) by season, shared with the valley floor's mountains (ground.ts). */
// Side session (owner: snow in every season, more in winter; peaks now 60–110 m).
export const SNOW_LINE: Record<Season, number> = { spring: 38, summer: 47, autumn: 42, winter: 24 };
const SNOW: RGB = [0.93, 0.95, 0.96];
/** Bare rock and scree on steep slopes and high ridges. */
const ROCK: Record<Season, number> = { spring: 0x7a7870, summer: 0x807c72, autumn: 0x79746b, winter: 0x8f9192 };

/** Loose stone on the mountains' lower slopes (shared with ground.ts). */
export const SCREE: Record<Season, number> = { spring: 0x8c8676, summer: 0x918a77, autumn: 0x8a8170, winter: 0xb4b7b6 };

/** Nature look, stage 5: a stream's bed, and the bare earth at its shore (shared with ground.ts). */
export const BED_C = 0x4b4a36;
export const MUD_C: Record<Season, number> = { spring: 0x5f5540, summer: 0x6a5d44, autumn: 0x5c4f3a, winter: 0x8a8580 };

/** Nature look: how bare a mountainside is at height h (m) and slope (rise over run), 0 pasture and woods .. 1 rock: a ragged treeline, lower where it is steep. One rule for the valley's mountains and the range round it. */
export function mountainBare(x: number, z: number, h: number, sl: number): number {
  const n = (valueNoise(x / 34, z / 34, 243) - 0.5) * 22 + (valueNoise(x / 9, z / 9, 245) - 0.5) * 12;
  return smooth(27, 41, h + n + 12 * smooth(0.55, 1.1, sl));
}

/** Stage 4: how much loose stone lies on a mountainside, 0..1: patches of it on its lower slopes (`mtn`: the land's mountain mask, 0..1), and all down its gullies, fanning out below (`rib`: `mountainShape`). One rule for the valley's mountains and the range round it. */
export function mountainScree(x: number, z: number, mtn: number, rib: number, wRock: number): number {
  const n1 = valueNoise(x / 5, z / 5, 63);
  const n2 = valueNoise(x / 17, z / 17, 65);
  const on = smooth(0.2, 0.55, mtn + (n1 - 0.5) * 0.3);
  return Math.max(on * (0.12 + 0.6 * smooth(0.42, 0.7, n1 * 0.55 + n2 * 0.45)) * (1 - wRock), on * smooth(0.12, 0.55, -rib + (n1 - 0.5) * 0.5) * 0.85);
}

/** Stage 4: how far (m) the snow's lower edge moves with the shape of the slope: down the gullies, up the ribs. */
export function snowShift(rib: number): number {
  return rib < 0 ? rib * 9 : rib * 2;
}

/** Ground colour (sRGB 0..1) for a terrain vertex; returns how much of it is grass (for turf.ts). */
export function terrainColour(x: number, z: number, h: number, slope: number, season: Season, out: RGB): number {
  const g = hex(SEASON_GRASS[season]);
  const dry = hex(SEASON_DRY[season]);
  const floor = hex(FOREST_FLOOR[season]);
  const rock = hex(ROCK[season]);
  const wDry = meadowDry(x, z);
  const wForest = forestDensity(x, z);
  // Rock shows on steep faces and on the ridge crests.
  // 6d fix: and on the far side of a mountain standing on the valley's edge (no grassy back).
  // Nature look: the range's treeline stands higher than on the valley's own mountains (it is taller).
  const sl = Math.sqrt(Math.max(0, 1 / ((1 - slope) * (1 - slope)) - 1));
  const lift = 18 * smooth(0, 60, edgeDistance(x, z));
  // Stage 4: bare ribs, scree in the gullies, snow far down them (as on the valley's mountains, ground.ts).
  const rib = mountainShape(x, z);
  const wRock = Math.min(1, mountainBare(x, z, h - lift + rib * 12, sl) * 0.95 + smooth(0.75, 1.15, sl) * 0.5 + rockiness(x, z) * 0.55);
  const k = 0.93 + valueNoise(x / 6, z / 6, 229) * 0.12;
  // Nature look: the back of a mountain on the valley's edge is the same broken scree as its front (ground.ts), fading out with it.
  const land = currentValley();
  const d = edgeDistance(x, z);
  let wScree = 0;
  if (land && d < 60) {
    const t = (v: number): number => Math.max(0, Math.min(land.w - 1, Math.floor(v / TILE)));
    const mtn = land.mountain[t(z) * land.w + t(x)]! * (1 - smooth(0, 45, d));
    wScree = mountainScree(x, z, mtn, rib, wRock) * 0.8;
  }
  const high = smooth(18, 40, h);
  wScree = Math.max(wScree, smooth(0.12, 0.6, -rib + (valueNoise(x / 13, z / 13, 63) - 0.5) * 0.5) * high * 0.8);
  const scree = hex(SCREE[season]);
  // 6d: snow above the season's line (as on the valley's own mountains), thin on cliffs.
  // 7e: on the ring of peaks past the edge, snow only on its tops (else the whole ring is a white wall).
  const line = (season !== 'winter' && edgeDistance(x, z) > 0 && ringHeight(x, z, edgeDistance(x, z)) > 0 ? Math.max(SNOW_LINE[season], ringSnowLine(x, z) - 8) : SNOW_LINE[season]) + (valueNoise(x / 40, z / 40, 231) - 0.5) * 12 + snowShift(rib) * 1.7;
  const wSnow = smooth(line, line + 8, h) * (1 - smooth(0.62, 1.05, sl + rib * 0.35 + (valueNoise(x / 15, z / 15, 73) - 0.5) * 0.7 - (season === 'winter' ? 0 : 0.35) * smooth(line + 4, line + 22, h)) * 0.85);
  for (let i = 0; i < 3; i++) {
    let c = g[i]! + (dry[i]! - g[i]!) * wDry;
    c += (floor[i]! - c) * wForest * 0.85;
    c += (scree[i]! * 0.85 - c) * wScree;
    c += (rock[i]! * (1 + rib * 0.2) - c) * wRock;
    c += (SNOW[i]! - c) * wSnow;
    out[i] = c * k;
  }
  // Stage 5: the river that runs on through its gorge.
  const shore = d > 0 && d < EXIT_RUN ? riverPast(x, z) : 99;
  if (shore < 2) {
    const bed = hex(shore < -1.5 ? BED_C : MUD_C[season]);
    const w = 1 - smooth(0.2, 2, shore);
    for (let i = 0; i < 3; i++) out[i] = out[i]! + (bed[i]! - out[i]!) * w;
  }
  return (1 - wRock) * (1 - wScree) * (1 - wSnow) * (1 - wForest * 0.4) * (season === 'winter' ? 0.45 : 1);
}

// ---------- the mesh ----------

/** Where the fine strip along the valley's edge meets the range's own grid (m out). */
const JOINT = 4 * RING_CELL;
/** How far out (m) the floor's colours reach (`matchEdge`). */
const EDGE_BLEND = 18;
/** Past this (m), behind the crest, the range's grid widens. */
const BEHIND = 49 * RING_CELL;

/** Grid lines along one axis: `step` apart over the valley and `out` to its far side past each edge. */
function axisLines(from: number, step: number, out: number[]): number[] {
  const inside: number[] = [];
  for (let v = -from; v <= SPAN + from; v += step) inside.push(v);
  return [...out.map((o) => -o).reverse(), ...inside, ...out.map((o) => SPAN + o)];
}

export interface Terrain {
  mesh: THREE.Object3D;
  /** Stage 4: along the valley's edge the land takes the floor's painted colours (`from`), easing into its own over a few metres, so no line shows there. After every `setSeason`. */
  matchEdge(from: (x: number, z: number, out: [number, number, number, number]) => void): void;
  setSeason(season: Season): void;
  /** 13: works out a coming season's colours, a little at each call until `due` (0..1) of them are done, so `setSeason` only puts them in. */
  prepare(next: Season, due: number): void;
}

/** The valley floor and the land round it are two meshes: along their seam both take the land's own normals, so no line of light shows there. */
export function seamNormals(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const v = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k);
    const z = pos.getZ(k);
    if (x < 0 || z < 0 || x > SPAN || z > SPAN || (x > 0 && z > 0 && x < SPAN && z < SPAN)) continue;
    v.set(terrainHeight(x - TILE, z) - terrainHeight(x + TILE, z), 2 * TILE, terrainHeight(x, z - TILE) - terrainHeight(x, z + TILE)).normalize();
    nor.setXYZ(k, v.x, v.y, v.z);
  }
}

/**
 * The land round the valley, in two grids: a strip a tile fine along the valley's edge (so it meets
 * the floor's corners), then the range on the grid it was carved on (nature look, stage 4: as fine at
 * its crest as at its foot, with fewer triangles than one grid spreading out from the edge).
 */
// The mesh sits FLAT_Y under the true height, so where it meets the valley floor the floor wins.
export function createTerrain(): Terrain {
  const at: number[] = [];
  const idx: number[] = [];
  const hash = new Map<number, number>();
  const grid = (xs: number[], lo: number, hi: number, inner: boolean): void => {
    const n = xs.length;
    const ids = new Int32Array(n * n).fill(-1);
    const vertex = (i: number, j: number): number => {
      const k = j * n + i;
      if (ids[k]! >= 0) return ids[k]!;
      const x = xs[i]!;
      const z = xs[j]!;
      // Along the joint both grids share the corners; the strip's corners between two of the range's lie on the line between them.
      const onX = x === -JOINT || x === SPAN + JOINT;
      const onZ = z === -JOINT || z === SPAN + JOINT;
      const key = (x + 4096) * 16384 + (z + 4096);
      const joint = (onX && z >= -JOINT && z <= SPAN + JOINT) || (onZ && x >= -JOINT && x <= SPAN + JOINT);
      if (joint && hash.has(key)) return (ids[k] = hash.get(key)!);
      let h: number;
      if (joint && inner) {
        const v = onX ? z : x;
        const a = Math.floor(v / RING_CELL) * RING_CELL;
        const f = (v - a) / RING_CELL;
        const ha = onX ? terrainHeight(x, a) : terrainHeight(a, z);
        h = f === 0 ? ha : ha + ((onX ? terrainHeight(x, a + RING_CELL) : terrainHeight(a + RING_CELL, z)) - ha) * f;
      } else h = terrainHeight(x, z);
      const id = at.length / 3;
      at.push(x, h + FLAT_Y, z);
      if (joint) hash.set(key, id);
      return (ids[k] = id);
    };
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        // Skip quads wholly over what lies inside this grid.
        if (xs[i]! >= lo && xs[i + 1]! <= hi && xs[j]! >= lo && xs[j + 1]! <= hi) continue;
        const a = vertex(i, j);
        const b = vertex(i + 1, j);
        const c = vertex(i, j + 1);
        const d = vertex(i + 1, j + 1);
        // Split each quad along the diagonal that follows the land (no sawtooth ridges).
        if (splitAD(at[a * 3 + 1]!, at[b * 3 + 1]!, at[c * 3 + 1]!, at[d * 3 + 1]!)) idx.push(a, c, d, a, d, b);
        else idx.push(a, c, b, b, c, d);
      }
    }
  };
  grid(axisLines(0, TILE, [2, 5, 9, 13, 18, JOINT]), 0, SPAN, true);
  const wide: number[] = [];
  for (let d = BEHIND + 9; d < TERRAIN_REACH; d += 6 + (d - BEHIND) * 0.18) wide.push(d);
  wide.push(TERRAIN_REACH);
  grid(axisLines(BEHIND, RING_CELL, wide), -JOINT, SPAN + JOINT, false);
  const pos = new Float32Array(at);
  const count = pos.length / 3;
  const col = new Float32Array(count * 4);
  const slope = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  seamNormals(geo);
  const nor = geo.getAttribute('normal');
  for (let k = 0; k < count; k++) slope[k] = 1 - nor.getY(k);
  geo.computeBoundingSphere();

  const mat = turf(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const mesh = splitLand(geo, mat, 400);
  const c = new THREE.Color();
  const rgb: RGB = [0, 0, 0];
  /** The land's own colours in a season, points a to b, into `out`. */
  const colour = (out: Float32Array, season: Season, a: number, b: number): void => {
    for (let k = a; k < b; k++) {
      out[k * 4 + 3] = terrainColour(pos[k * 3]!, pos[k * 3 + 2]!, pos[k * 3 + 1]!, slope[k]!, season, rgb);
      // Vertex colours are linear; the palette above is sRGB.
      c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
      out[k * 4] = c.r;
      out[k * 4 + 1] = c.g;
      out[k * 4 + 2] = c.b;
    }
  };
  let ready: { season: Season | null; n: number; col: Float32Array } = { season: null, n: 0, col: new Float32Array(0) };
  return {
    mesh,
    matchEdge(from) {
      const at: [number, number, number, number] = [0, 0, 0, 0];
      for (let k = 0; k < count; k++) {
        const x = pos[k * 3]!;
        const z = pos[k * 3 + 2]!;
        const d = edgeDistance(x, z);
        if (d >= EDGE_BLEND || d < 0) continue;
        // The floor as far inside as this lies outside: no streaks run out from the edge.
        const inside = (v: number): number => (v < 0 ? -v : v > SPAN ? 2 * SPAN - v : v);
        from(inside(x), inside(z), at);
        c.setRGB(at[0], at[1], at[2], THREE.SRGBColorSpace);
        const w = 1 - smooth(0, EDGE_BLEND, d);
        const o = k * 4;
        col[o]! += (c.r - col[o]!) * w;
        col[o + 1]! += (c.g - col[o + 1]!) * w;
        col[o + 2]! += (c.b - col[o + 2]!) * w;
        col[o + 3]! += (at[3] - col[o + 3]!) * w;
      }
      geo.getAttribute('color').needsUpdate = true;
    },
    setSeason(season) {
      const from = ready.season === season ? ready.n : 0;
      col.set(ready.col.subarray(0, from * 4));
      colour(col, season, from, count);
      ready = { season: null, n: 0, col: ready.col };
      geo.getAttribute('color').needsUpdate = true;
    },
    prepare(next, due) {
      if (ready.season !== next) ready = { season: next, n: 0, col: ready.col.length ? ready.col : new Float32Array(count * 4) };
      if (ready.n >= count * due) return;
      const to = Math.min(count, ready.n + Math.ceil(count / 1500));
      colour(ready.col, next, ready.n, to);
      ready.n = to;
    },
  };
}

// ---------- fast ground lookup for things that move ----------

let heightTable: Float32Array | null = null;
/** M6: the land depends on the town's seed (its valley); call after `useValley` changes it. */
export function resetGroundTable(): void {
  heightTable = null;
}
const HN = SPAN + 1;

/**
 * Ground height for units, arrows, ghosts and picking: the valley's heights at 1 m, read
 * bilinearly (cheap enough for every unit every frame); terrainHeight outside the valley.
 * The floor mesh uses the same 1 m points, so feet meet it to a few centimetres.
 */
export function groundAt(x: number, z: number): number {
  // 6d: on a land, the drawn surface is a cheap lookup already (and exactly the mesh).
  if (x < 0 || z < 0 || x > SPAN || z > SPAN || landSurface()) return terrainHeight(x, z);
  if (!heightTable) {
    heightTable = new Float32Array(HN * HN);
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) heightTable[j * HN + i] = terrainHeight(i, j);
  }
  const ix = Math.min(SPAN - 1, Math.floor(x));
  const iz = Math.min(SPAN - 1, Math.floor(z));
  const fx = x - ix;
  const fz = z - iz;
  const k = iz * HN + ix;
  const a = heightTable[k]!;
  const b = heightTable[k + 1]!;
  const c = heightTable[k + HN]!;
  const d = heightTable[k + HN + 1]!;
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
