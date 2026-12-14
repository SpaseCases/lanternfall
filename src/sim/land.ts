// The land as pure functions of world x, z (M3c, moved here from src/render/city/terrain.ts
// in M5): height, woodland density, rocky patches and meadows, from value noise over the
// stateless hash2 (never the sim's random). The renderer draws the land from these, and since
// M5 the sim reads them once, when a town is founded, to place its resource nodes: trees where
// the woods are, stone where the ground is rocky. Pure and deterministic; nothing here touches
// the state. (Math.exp, hypot, cos and sin may differ in the last bit between browsers; the
// sim only reads the land at founding, and a save keeps the nodes it placed.)

import { GRID, TILE, VALLEY } from './config.ts';
import { hash2 } from './rng.ts';
import type { Valley } from './valley.ts';

const SPAN = GRID * TILE;
/** The terrain mesh sits this far under the true ground so it never fights the valley floor. */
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
export function eroded(x: number, z: number, scale: number, oct: number, seed: number): number {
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

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------- the valley's regions (M6) ----------

/**
 * The valley whose regions lean the land (woods in forest regions, rocks in the hills), or null
 * for the plain M5 land. Set when a town is founded or loaded (`useValley`), and read by every
 * land function below, so the sim's nodes and the renderer's woods agree.
 */
let valley: Valley | null = null;
export function useValley(v: Valley | null): void {
  valley = v;
}
export function currentValley(): Valley | null {
  return valley;
}

const NEUTRAL = [1, 0, 1, 0] as const;
const lean: [number, number, number, number] = [1, 0, 1, 0];
/** The land's lean at world x, z (bilinear over tile centres), fading to none past the valley's edge. */
function leanAt(x: number, z: number): typeof lean {
  if (!valley) {
    lean[0] = 1; lean[1] = 0; lean[2] = 1; lean[3] = 0;
    return lean;
  }
  const fx = Math.min(GRID - 1, Math.max(0, x / TILE - 0.5));
  const fz = Math.min(GRID - 1, Math.max(0, z / TILE - 0.5));
  const ix = Math.min(GRID - 2, Math.floor(fx));
  const iz = Math.min(GRID - 2, Math.floor(fz));
  const ax = fx - ix;
  const az = fz - iz;
  const b = valley.bias;
  const fade = 1 - smooth(0, 60, edgeDistance(x, z));
  for (let c = 0; c < 4; c++) {
    const p = (iz * GRID + ix) * 4 + c;
    const q = p + GRID * 4;
    const v = (b[p]! * (1 - ax) + b[p + 4]! * ax) * (1 - az) + (b[q]! * (1 - ax) + b[q + 4]! * ax) * az;
    lean[c] = NEUTRAL[c]! + (v - NEUTRAL[c]!) * fade;
  }
  return lean;
}

/**
 * The ridge (M6, "mountain back"): 0..1 how much of the high wall stands at x, z outside the
 * valley: all along the north edge and down the west and east edges as far as the ridge wraps,
 * with a notch for the pass. 0 inside the valley and beside its open (wild) edges.
 */
export function ridgeAt(x: number, z: number): number {
  if (!valley) return 0;
  const wrapZ = VALLEY.ridgeWrap * TILE;
  const side = 1 - smooth(wrapZ - 24, wrapZ + 24, z);
  const north = -z;
  const d = Math.max(north, -x * side, (x - SPAN) * side);
  if (d <= 0) return 0;
  const passMid = ((valley.passX0 + valley.passX1 + 1) / 2) * TILE;
  const passHalf = ((valley.passX1 - valley.passX0 + 1) / 2) * TILE;
  // The pass: a notch through the north wall that widens as it climbs out of the valley.
  const notch = (1 - smooth(passHalf * 0.6, passHalf + 14 + Math.max(0, north) * 0.15, Math.abs(x - passMid))) * smooth(-6, 2, north);
  return smooth(2, 40, d) * (1 - notch);
}

// ---------- the land ----------

/** Metres outside the valley square (0 inside it), round at the corners. */
export function edgeDistance(x: number, z: number): number {
  const dx = Math.max(0, Math.abs(x - SPAN / 2) - SPAN / 2);
  const dz = Math.max(0, Math.abs(z - SPAN / 2) - SPAN / 2);
  return Math.hypot(dx, dz);
}

/**
 * The valley's own lie of the land (round 2), defined everywhere so it carries on under the
 * hills: weathered knolls and dips of a few metres, a slow tilt, and a calmer patch around the
 * keep. Slopes stay gentle (well under 1 in 4) so anything can be built anywhere on a footing.
 */
export function valleyRelief(x: number, z: number): number {
  // M6: 3.0 → 2.0: the 256 m valley met steeper knolls (0.51 per m, footings 1.9 m) at 3.0.
  const knolls = eroded(x + 311, z - 173, 58, 4, 131) * 2.0;
  const tilt = (fbm(x, z, 150, 2, 137) - 0.5) * 4.5;
  const r = Math.hypot(x - SPAN / 2, z - SPAN / 2);
  // The keep's rise: the relief settles toward a low, broad knoll in the middle.
  const calm = 0.3 + 0.7 * smooth(8, 30, r);
  return (knolls + tilt) * calm + (1 - smooth(0, 26, r)) * 0.6;
}

/** Ground height (m) at world x, z: the valley's relief, and the hills rising beyond its edge. */
export function terrainHeight(x: number, z: number): number {
  const base = valleyRelief(x, z);
  const d = edgeDistance(x, z);
  if (d <= FLAT_BAND) return base;
  // The hills' foot wanders between 6 and 12 m out.
  const foot = FLAT_BAND + 6 * valueNoise(x / 45, z / 45, 101);
  const t = d - foot;
  if (t <= 0) return base;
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
  // M6: the north ridge rises steeply behind the valley.
  const ridge = ridgeAt(x, z) * (34 + 30 * smooth(30, 200, d));
  return base + Math.max(0, h) + ridge;
}

/**
 * Woodland density 0..1: woods and clearings. Round 2: the woods reach into the valley as
 * groves, thinner toward the middle (felled for the town) and gone around the keep; thinned on
 * high ridges and in rocky patches.
 */
export function forestDensity(x: number, z: number): number {
  const d = edgeDistance(x, z);
  const wx = x + (valueNoise(x / 60, z / 60, 211) - 0.5) * 50;
  const wz = z + (valueNoise(x / 60, z / 60, 213) - 0.5) * 50;
  const n = fbm(wx, wz, 95, 3, 217);
  const h = terrainHeight(x, z) - valleyRelief(x, z);
  const l = leanAt(x, z);
  const woods = Math.min(1, smooth(0.38 - l[1], 0.56 - l[1], n) * l[0]);
  const r = Math.hypot(x - SPAN / 2, z - SPAN / 2);
  const reach = smooth(18, 54, r) * (0.5 + 0.5 * smooth(0, 24, d));
  return woods * reach * (1 - smooth(42, 60, h)) * (1 - 0.8 * rockiness(x, z));
}

/** Rocky patches 0..1 (round 2): bare stony ground and boulders, in the valley and on the hills. */
export function rockiness(x: number, z: number): number {
  const wx = x + (valueNoise(x / 40, z / 40, 233) - 0.5) * 30;
  const l = leanAt(x, z);
  return Math.min(1, smooth(0.6 - l[3], 0.74 - l[3], fbm(wx - 200, z + 150, 38, 3, 241)) * l[2]);
}

/** Large meadow patches 0..1 (0 lush, 1 dry straw), shared by the valley floor and the hills so they meet without a seam. */
export function meadowDry(x: number, z: number): number {
  return smooth(0.42, 0.7, fbm(x + 500, z - 300, 34, 3, 223));
}
