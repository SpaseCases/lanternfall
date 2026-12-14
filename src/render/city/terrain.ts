// The land around the valley (M3c): rolling wooded hills that rise with distance to a ridged
// skyline, flat for a few metres past the valley edge so the town's floor meets it cleanly.
// Height, forest density and meadow patches are pure functions of world x, z (value noise
// from the stateless hash2, never the sim's random), shared by the terrain mesh, the tree and
// bush placement, the valley ground's colour patches, the camera's ground clamp and
// tools/terrain-preview.ts. Render-only: the sim's grid is the valley and nothing out here.

import * as THREE from 'three';
import { GRID, TILE, type Season } from '../../sim/config.ts';
import { hash2 } from '../../sim/rng.ts';

const SPAN = GRID * TILE;
/** The terrain's flat level, just under the valley floor (y 0) so the two never fight. */
export const FLAT_Y = -0.03;
/** Hills start this far (m) past the valley edge at the least; the foot line wanders 6–12 m. */
export const FLAT_BAND = 6;
/** How far (m) the terrain mesh reaches past the valley edge. */
export const TERRAIN_REACH = 640;

// ---------- noise ----------

const lattice = (ix: number, iz: number, seed: number): number => hash2(Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663), seed);
const fade = (t: number): number => t * t * (3 - 2 * t);

/** Smooth value noise in [0, 1), one lattice cell per unit. */
export function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fz = fade(z - iz);
  const a = lattice(ix, iz, seed);
  const b = lattice(ix + 1, iz, seed);
  const c = lattice(ix, iz + 1, seed);
  const d = lattice(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/** Fractal value noise in about [0, 1): `oct` octaves from a base cell of `scale` metres. */
export function fbm(x: number, z: number, scale: number, oct: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1 / scale;
  for (let o = 0; o < oct; o++) {
    // Each octave turned a little, so the lattice's grid never lines up into rows.
    const c = Math.cos(o * 1.7);
    const s = Math.sin(o * 1.7);
    sum += amp * valueNoise((x * c - z * s) * f, (x * s + z * c) * f, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

/** Value noise in [-1, 1] with its slope (d/dx, d/dz), for the eroded fractal below. */
function noised(x: number, z: number, seed: number, out: [number, number, number]): [number, number, number] {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const dux = 6 * fx * (1 - fx);
  const duz = 6 * fz * (1 - fz);
  const a = lattice(ix, iz, seed) * 2 - 1;
  const b = lattice(ix + 1, iz, seed) * 2 - 1;
  const c = lattice(ix, iz + 1, seed) * 2 - 1;
  const d = lattice(ix + 1, iz + 1, seed) * 2 - 1;
  const k = a - b - c + d;
  out[0] = a + (b - a) * ux + (c - a) * uz + k * ux * uz;
  out[1] = dux * (b - a + k * uz);
  out[2] = duz * (c - a + k * ux);
  return out;
}

const nd: [number, number, number] = [0, 0, 0];
/**
 * Eroded fractal noise, about [-1, 1]: each octave counts for less where the octaves before
 * it are steep, so slopes stay smooth and gullied, valleys broaden and crests sharpen, the way
 * weathered hills look (Inigo Quilez's derivative-damped fBm).
 */
function eroded(x: number, z: number, scale: number, oct: number, seed: number): number {
  let px = x / scale;
  let pz = z / scale;
  let sum = 0;
  let amp = 1;
  let dx = 0;
  let dz = 0;
  for (let o = 0; o < oct; o++) {
    noised(px, pz, seed + o * 53, nd);
    dx += nd[1];
    dz += nd[2];
    sum += (amp * nd[0]) / (1 + dx * dx + dz * dz);
    amp *= 0.5;
    // Turn and double: (0.8, -0.6; 0.6, 0.8) × 2.
    const nx = 1.6 * px - 1.2 * pz;
    pz = 1.2 * px + 1.6 * pz;
    px = nx;
  }
  return sum;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------- the land ----------

/** Metres outside the valley square (0 inside it), round at the corners. */
export function edgeDistance(x: number, z: number): number {
  const dx = Math.max(0, Math.abs(x - SPAN / 2) - SPAN / 2);
  const dz = Math.max(0, Math.abs(z - SPAN / 2) - SPAN / 2);
  return Math.hypot(dx, dz);
}

/** Ground height (m) at world x, z: FLAT_Y in the valley and the flat band, hills beyond. */
export function terrainHeight(x: number, z: number): number {
  const d = edgeDistance(x, z);
  if (d <= FLAT_BAND) return FLAT_Y;
  // The hills' foot wanders between 6 and 12 m out.
  const foot = FLAT_BAND + 6 * valueNoise(x / 45, z / 45, 101);
  const t = d - foot;
  if (t <= 0) return FLAT_Y;
  // Warp the domain a little so hills lean and wander instead of sitting on a grid.
  const wx = x + (fbm(x, z, 160, 2, 103) - 0.5) * 70;
  const wz = z + (fbm(x, z, 160, 2, 107) - 0.5) * 70;
  // A slow climb away from the valley; on it, weathered hills whose relief grows with distance,
  // low and rolling near the town, steep-sided ridges on the skyline.
  const climb = 20 * (1 - Math.exp(-t / 220));
  const relief = 7 + 46 * smooth(40, 460, t);
  const hills = (eroded(wx, wz, 230, 6, 109) * 0.5 + 0.55) * relief;
  const bumps = (fbm(x, z, 14, 2, 127) - 0.5) * 1.0 * smooth(0, 20, t);
  const h = (climb + Math.max(0, hills)) * smooth(0, 34, t) + bumps;
  return FLAT_Y + Math.max(0, h);
}

/** Woodland density 0..1: woods and clearings, thinned near the valley (felled for the town) and on high ridges. */
export function forestDensity(x: number, z: number): number {
  const d = edgeDistance(x, z);
  const wx = x + (valueNoise(x / 60, z / 60, 211) - 0.5) * 50;
  const wz = z + (valueNoise(x / 60, z / 60, 213) - 0.5) * 50;
  const n = fbm(wx, wz, 95, 3, 217);
  const h = terrainHeight(x, z);
  const woods = smooth(0.38, 0.56, n);
  return woods * smooth(3, 26, d) * (1 - smooth(42, 60, h));
}

/** Large meadow patches 0..1 (0 lush, 1 dry straw), shared by the valley floor and the hills so they meet without a seam. */
export function meadowDry(x: number, z: number): number {
  return smooth(0.42, 0.7, fbm(x + 500, z - 300, 34, 3, 223));
}

// ---------- colours ----------

type RGB = [number, number, number];
const hex = (c: number): RGB => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

/** Muted, earthy grass by season (olive and straw, not lawn green). The valley floor uses these too. */
export const SEASON_GRASS: Record<Season, number> = { spring: 0x6d8748, summer: 0x7a8647, autumn: 0x978650, winter: 0xd2d7d8 };
/** Dry straw meadow, by season. */
export const SEASON_DRY: Record<Season, number> = { spring: 0x8a8a52, summer: 0x9e9356, autumn: 0xa38a5a, winter: 0xc9ccc8 };
/** Forest floor (needles, leaf litter, shade), by season. */
const FOREST_FLOOR: Record<Season, number> = { spring: 0x45502f, summer: 0x444d2d, autumn: 0x5a4a30, winter: 0x9fa6a4 };
/** Bare rock and scree on steep slopes and high ridges. */
const ROCK: Record<Season, number> = { spring: 0x7a7468, summer: 0x7f7869, autumn: 0x786f63, winter: 0xb8bcbd };

/** Ground colour (sRGB 0..1) for a terrain vertex. */
export function terrainColour(x: number, z: number, h: number, slope: number, season: Season, out: RGB): RGB {
  const g = hex(SEASON_GRASS[season]);
  const dry = hex(SEASON_DRY[season]);
  const floor = hex(FOREST_FLOOR[season]);
  const rock = hex(ROCK[season]);
  const wDry = meadowDry(x, z);
  const wForest = forestDensity(x, z);
  // Rock shows on steep faces and on the ridge crests.
  const wRock = Math.min(1, smooth(0.45, 0.85, slope) + smooth(46, 62, h) * 0.7);
  const k = 0.93 + valueNoise(x / 6, z / 6, 229) * 0.12;
  for (let i = 0; i < 3; i++) {
    let c = g[i]! + (dry[i]! - g[i]!) * wDry;
    c += (floor[i]! - c) * wForest * 0.85;
    c += (rock[i]! - c) * wRock;
    out[i] = c * k;
  }
  return out;
}

// ---------- the mesh ----------

/** Grid lines along one axis: 4 m apart over the valley, spreading out with distance past it. */
function axisLines(): number[] {
  const inside: number[] = [];
  for (let v = 0; v <= SPAN; v += 4) inside.push(v);
  const out: number[] = [];
  let d = 0;
  while (d < TERRAIN_REACH) {
    d += 3 + d * 0.06;
    out.push(Math.min(d, TERRAIN_REACH));
  }
  return [...out.map((o) => -o).reverse(), ...inside, ...out.map((o) => SPAN + o)];
}

export interface Terrain {
  mesh: THREE.Mesh;
  setSeason(season: Season): void;
}

/** One displaced grid around the valley (no quads over the valley itself, which the floor covers). */
export function createTerrain(): Terrain {
  const xs = axisLines();
  const n = xs.length;
  const pos = new Float32Array(n * n * 3);
  const col = new Float32Array(n * n * 3);
  const slope = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const x = xs[i]!;
      const z = xs[j]!;
      pos[k * 3] = x;
      pos[k * 3 + 1] = terrainHeight(x, z);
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
      if (Math.abs(pos[a * 3 + 1]! - pos[d * 3 + 1]!) < Math.abs(pos[b * 3 + 1]! - pos[c * 3 + 1]!)) idx.push(a, c, d, a, d, b);
      else idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nor = geo.getAttribute('normal');
  for (let k = 0; k < n * n; k++) slope[k] = 1 - nor.getY(k);
  geo.computeBoundingSphere();

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  const c = new THREE.Color();
  const rgb: RGB = [0, 0, 0];
  return {
    mesh,
    setSeason(season) {
      for (let k = 0; k < n * n; k++) {
        terrainColour(pos[k * 3]!, pos[k * 3 + 2]!, pos[k * 3 + 1]!, slope[k]!, season, rgb);
        // Vertex colours are linear; the palette above is sRGB.
        c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
        col[k * 3] = c.r;
        col[k * 3 + 1] = c.g;
        col[k * 3 + 2] = c.b;
      }
      geo.getAttribute('color').needsUpdate = true;
    },
  };
}
