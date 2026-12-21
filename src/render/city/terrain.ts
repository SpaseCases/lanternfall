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
import { turf } from './turf.ts';
import { GRID, TILE, type Season } from '../../sim/config.ts';
import { currentValley, edgeDistance, ringHeight, ringSnowLine, FLAT_BAND, FLAT_Y, forestDensity, landSurface, meadowDry, rockiness, smooth, splitAD, TERRAIN_REACH, terrainHeight, valleyRelief, valueNoise, fbm } from '../../sim/land.ts';

export { edgeDistance, FLAT_BAND, FLAT_Y, forestDensity, landSurface, meadowDry, rockiness, smooth, splitAD, TERRAIN_REACH, terrainHeight, valleyRelief, valueNoise, fbm };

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
export const SNOW_LINE: Record<Season, number> = { spring: 42, summer: 52, autumn: 47, winter: 24 };
const SNOW: RGB = [0.93, 0.95, 0.96];
/** Bare rock and scree on steep slopes and high ridges. */
const ROCK: Record<Season, number> = { spring: 0x7a7870, summer: 0x807c72, autumn: 0x79746b, winter: 0xb8bcbd };

/** Loose stone on the mountains' lower slopes (shared with ground.ts). */
export const SCREE: Record<Season, number> = { spring: 0x8c8676, summer: 0x918a77, autumn: 0x8a8170, winter: 0xb4b7b6 };

/** Nature look: how bare a mountainside is at height h (m) and slope (rise over run), 0 pasture and woods .. 1 rock: a ragged treeline, lower where it is steep. One rule for the valley's mountains and the range round it. */
export function mountainBare(x: number, z: number, h: number, sl: number): number {
  const n = (valueNoise(x / 34, z / 34, 243) - 0.5) * 22 + (valueNoise(x / 9, z / 9, 245) - 0.5) * 12;
  return smooth(27, 41, h + n + 12 * smooth(0.55, 1.1, sl));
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
  const wRock = Math.min(1, mountainBare(x, z, h - lift, sl) * 0.95 + smooth(0.75, 1.15, sl) * 0.5 + rockiness(x, z) * 0.55);
  const k = 0.93 + valueNoise(x / 6, z / 6, 229) * 0.12;
  // Nature look: the back of a mountain on the valley's edge is the same broken scree as its front (ground.ts), fading out with it.
  const land = currentValley();
  const d = edgeDistance(x, z);
  let wScree = 0;
  if (land && d < 60) {
    const t = (v: number): number => Math.max(0, Math.min(land.w - 1, Math.floor(v / TILE)));
    const n1 = valueNoise(x / 5, z / 5, 63);
    const n2 = valueNoise(x / 17, z / 17, 65);
    const mtn = land.mountain[t(z) * land.w + t(x)]! * (1 - smooth(0, 45, d));
    wScree = Math.min(1, smooth(0.2, 0.55, mtn + (n1 - 0.5) * 0.3) * (0.3 + 0.7 * smooth(0.42, 0.7, n1 * 0.55 + n2 * 0.45))) * (1 - wRock) * 0.8;
  }
  const scree = hex(SCREE[season]);
  // 6d: snow above the season's line (as on the valley's own mountains), thin on cliffs.
  // 7e: on the ring of peaks past the edge, snow only on its tops (else the whole ring is a white wall).
  const line = (edgeDistance(x, z) > 0 && ringHeight(x, z, edgeDistance(x, z)) > 0 ? Math.max(SNOW_LINE[season], ringSnowLine(x, z)) : SNOW_LINE[season]) + (valueNoise(x / 40, z / 40, 231) - 0.5) * 12;
  const wSnow = season === 'winter' ? 0 : smooth(line, line + 8, h) * (1 - smooth(0.6, 0.9, slope) * 0.7);
  for (let i = 0; i < 3; i++) {
    let c = g[i]! + (dry[i]! - g[i]!) * wDry;
    c += (floor[i]! - c) * wForest * 0.85;
    c += (scree[i]! * 0.85 - c) * wScree;
    c += (rock[i]! - c) * wRock;
    c += (SNOW[i]! - c) * wSnow;
    out[i] = c * k;
  }
  return (1 - wRock) * (1 - wScree) * (1 - wSnow) * (1 - wForest * 0.4) * (season === 'winter' ? 0.45 : 1);
}

// ---------- the mesh ----------

/** Grid lines along one axis: a tile apart over the valley (6d: so its edge meets the floor's corners), spreading out with distance past it. */
function axisLines(): number[] {
  const inside: number[] = [];
  for (let v = 0; v <= SPAN; v += TILE) inside.push(v);
  const out: number[] = [];
  let d = 0;
  while (d < TERRAIN_REACH) {
    d += 3 + d * 0.04;
    out.push(Math.min(d, TERRAIN_REACH));
  }
  return [...out.map((o) => -o).reverse(), ...inside, ...out.map((o) => SPAN + o)];
}

export interface Terrain {
  mesh: THREE.Mesh;
  setSeason(season: Season): void;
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

/** One displaced grid around the valley (no quads over the valley itself, which the floor covers). */
// The mesh sits FLAT_Y under the true height, so where it meets the valley floor the floor wins.
export function createTerrain(): Terrain {
  const xs = axisLines();
  const n = xs.length;
  const pos = new Float32Array(n * n * 3);
  const col = new Float32Array(n * n * 4);
  const slope = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const x = xs[i]!;
      const z = xs[j]!;
      pos[k * 3] = x;
      pos[k * 3 + 1] = terrainHeight(x, z) + FLAT_Y;
      pos[k * 3 + 2] = z;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      // Skip quads wholly over the valley floor.
      if (xs[i]! >= 0 && xs[i + 1]! <= SPAN && xs[j]! >= 0 && xs[j + 1]! <= SPAN) continue;
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      // Split each quad along the diagonal that follows the land (no sawtooth ridges).
      if (splitAD(pos[a * 3 + 1]!, pos[b * 3 + 1]!, pos[c * 3 + 1]!, pos[d * 3 + 1]!)) idx.push(a, c, d, a, d, b);
      else idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  seamNormals(geo);
  const nor = geo.getAttribute('normal');
  for (let k = 0; k < n * n; k++) slope[k] = 1 - nor.getY(k);
  geo.computeBoundingSphere();

  const mat = turf(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  const c = new THREE.Color();
  const rgb: RGB = [0, 0, 0];
  return {
    mesh,
    setSeason(season) {
      for (let k = 0; k < n * n; k++) {
        col[k * 4 + 3] = terrainColour(pos[k * 3]!, pos[k * 3 + 2]!, pos[k * 3 + 1]!, slope[k]!, season, rgb);
        // Vertex colours are linear; the palette above is sRGB.
        c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
        col[k * 4] = c.r;
        col[k * 4 + 1] = c.g;
        col[k * 4 + 2] = c.b;
      }
      geo.getAttribute('color').needsUpdate = true;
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
