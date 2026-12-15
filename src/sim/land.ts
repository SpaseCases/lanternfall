// The land as pure functions of world x, z (M3c, moved here from src/render/city/terrain.ts
// in M5): height, woodland density, rocky patches and meadows, from value noise over the
// stateless hash2 (never the sim's random). The renderer draws the land from these, and since
// M5 the sim reads them once, when a town is founded, to place its resource nodes: trees where
// the woods are, stone where the ground is rocky. Pure and deterministic; nothing here touches
// the state. (Math.exp, hypot, cos and sin may differ in the last bit between browsers; the
// sim only reads the land at founding, and a save keeps the nodes it placed.)

import { GRID, TILE } from './config.ts';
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
 * The ridge M6 drew behind its valley. 6c: the valley is 6b's land, whose mountains stand inside
 * it; 6d draws them from the sim's heights. Until then nothing rises here.
 */
export function ridgeAt(_x: number, _z: number): number {
  return 0;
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
  // 6c: 2.0 → 1.8: the 768 m valley met one at 0.378 per m (6d replaces this with the sim's heights).
  const knolls = eroded(x + 311, z - 173, 58, 4, 131) * 1.8;
  const tilt = (fbm(x, z, 150, 2, 137) - 0.5) * 4.5;
  const r = Math.hypot(x - SPAN / 2, z - SPAN / 2);
  // The keep's rise: the relief settles toward a low, broad knoll in the middle.
  const calm = 0.3 + 0.7 * smooth(8, 30, r);
  return (knolls + tilt) * calm + (1 - smooth(0, 26, r)) * 0.6;
}

// ---------- 6d: the land's drawn surface (render only; the sim never reads it) ----------

/** The river's surface stands this far (m) over its bed. */
export const WATER_DEPTH = 0.55;
/** A ford's gravel is drawn this far (m) under the surface, so units wade it. */
const FORD_UNDER = 0.22;

export interface Surface {
  w: number;
  /** Drawn ground height (m) at each tile corner, (w + 1)²: the mean of the tiles round it. */
  corner: Float32Array;
  /** Water surface (m) per tile, NaN on dry tiles. */
  water: Float32Array;
  /** Downstream direction (x, z, unit) per water tile. */
  flow: Float32Array;
}

let surf: Surface | null = null;
let surfFor: Valley | null = null;
/** The drawn surface of the current land (`useValley`), or null for the plain M5 land. */
export function landSurface(): Surface | null {
  if (!valley) return null;
  if (surfFor !== valley) {
    surf = buildSurface(valley);
    surfFor = valley;
  }
  return surf;
}

function buildSurface(v: Valley): Surface {
  const w = v.w;
  const n = w * w;
  const water = new Float32Array(n).fill(NaN);
  const flow = new Float32Array(n * 2);
  // Each water tile takes the surface and the flow of its nearest centre-line tile (a breadth-first
  // spread from the path through its own river's water).
  let queue: number[] = [];
  for (const r of v.rivers) {
    const p = r.path;
    for (let i = 0; i < p.length; i++) {
      const t = p[i]!;
      const a = p[Math.max(0, i - 4)]!;
      const b = p[Math.min(p.length - 1, i + 4)]!;
      let fx = (b % w) - (a % w);
      let fz = Math.floor(b / w) - Math.floor(a / w);
      const l = Math.hypot(fx, fz) || 1;
      fx /= l;
      fz /= l;
      if (!Number.isNaN(water[t]!)) continue;
      water[t] = r.bed[i]! + WATER_DEPTH;
      flow[t * 2] = fx;
      flow[t * 2 + 1] = fz;
      queue.push(t);
    }
  }
  while (queue.length) {
    const next: number[] = [];
    for (const t of queue) {
      const x = t % w;
      const y = (t - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= w) continue;
        const o = ny * w + nx;
        if (!Number.isNaN(water[o]!) || !(v.flags[o]! & 1) || v.riverOf[o] !== v.riverOf[t]) continue;
        water[o] = water[t]!;
        flow[o * 2] = flow[t * 2]!;
        flow[o * 2 + 1] = flow[t * 2 + 1]!;
        next.push(o);
      }
    }
    queue = next;
  }
  // Drawn tile heights: the sim's, with fords lifted to just under the water.
  const th = new Float32Array(n);
  for (let t = 0; t < n; t++) {
    const f = v.flags[t]!;
    th[t] = f & 2 && !Number.isNaN(water[t]!) ? Math.max(v.height[t]!, water[t]! - FORD_UNDER) : v.height[t]!;
    if (f & 1 && Number.isNaN(water[t]!)) water[t] = v.height[t]! + WATER_DEPTH;
  }
  const W = w + 1;
  const corner = new Float32Array(W * W);
  for (let cy = 0; cy <= w; cy++) {
    for (let cx = 0; cx <= w; cx++) {
      let s = 0;
      let k = 0;
      for (let ty = cy - 1; ty <= cy; ty++) {
        for (let tx = cx - 1; tx <= cx; tx++) {
          if (tx < 0 || ty < 0 || tx >= w || ty >= w) continue;
          s += th[ty * w + tx]!;
          k++;
        }
      }
      corner[cy * W + cx] = s / k;
    }
  }
  smoothShores(v, th, corner, water);
  return { w, corner, water, flow };
}

/**
 * 6d fix: smooth river shores. The sim cuts the river by whole tiles (bed on water tiles, the bank
 * from bed + 0.9 m beside them), so the drawn shoreline stepped along the 2 m grid. Near the water,
 * each corner's height is redrawn from the water mask blurred over about two tiles (so its edge
 * becomes a curve that hugs the sim's water tiles): the bed where the blurred mask is wet, rising
 * to the bank's own dry height across the blurred edge. Fords and their corners keep their height.
 * Render only: the sim's water and ford tiles are unchanged.
 */
function smoothShores(v: Valley, th: Float32Array, corner: Float32Array, water: Float32Array): void {
  const w = v.w;
  const W = w + 1;
  // Wet = -1, dry = +1 per tile, box-blurred (5 wide, twice, separable).
  let f = new Float32Array(w * w);
  for (let t = 0; t < w * w; t++) f[t] = v.flags[t]! & 1 ? -1 : 1;
  const R = 2;
  for (let pass = 0; pass < 2; pass++) {
    for (const horiz of [true, false]) {
      const o = new Float32Array(w * w);
      for (let y = 0; y < w; y++) {
        for (let x = 0; x < w; x++) {
          let sum = 0;
          for (let k = -R; k <= R; k++) {
            const xx = horiz ? Math.min(w - 1, Math.max(0, x + k)) : x;
            const yy = horiz ? y : Math.min(w - 1, Math.max(0, y + k));
            sum += f[yy * w + xx]!;
          }
          o[y * w + x] = sum / (2 * R + 1);
        }
      }
      f = o;
    }
  }
  for (let cz = 0; cz <= w; cz++) {
    for (let cx = 0; cx <= w; cx++) {
      // Only near water: the water level and bed from the water tiles in the 6×6 block round the corner.
      let lvl = -Infinity;
      for (let ty = cz - 3; ty <= cz + 2; ty++) {
        for (let tx = cx - 3; tx <= cx + 2; tx++) {
          if (tx < 0 || ty < 0 || tx >= w || ty >= w) continue;
          const t = ty * w + tx;
          if (v.flags[t]! & 1 && water[t]! > lvl) lvl = water[t]!;
        }
      }
      if (lvl === -Infinity) continue;
      let dry = 0, nd = 0, nw = 0, fs = 0, nf = 0, ford = false;
      for (let ty = cz - 1; ty <= cz; ty++) {
        for (let tx = cx - 1; tx <= cx; tx++) {
          if (tx < 0 || ty < 0 || tx >= w || ty >= w) continue;
          const t = ty * w + tx;
          const fl = v.flags[t]!;
          if (fl & 2) ford = true;
          if (fl & 1) nw++;
          else (dry += th[t]!), nd++;
          fs += f[t]!;
          nf++;
        }
      }
      if (ford) continue;
      const bed = lvl - WATER_DEPTH;
      const top = nd ? Math.max(dry / nd, bed + 0.9) : bed + 0.9;
      // The blurred edge (0) sits where the tiles' edge was; the shore crosses the surface just past it.
      const k = smooth(-0.3, 0.7, fs / nf);
      let h = bed + (top - bed) * k;
      // All-water corners stay under the surface (mostly-water ones just under it); corners touching no water tile stay over it.
      if (!nd) h = Math.min(h, bed + 0.3);
      else if (nw >= 3) h = Math.min(h, bed + 0.42);
      else if (!nw) h = Math.max(h, bed + WATER_DEPTH + 0.12);
      corner[cz * W + cx] = h;
    }
  }
}

/** Which way a drawn quad splits: along a–d (true) or b–c, whichever follows the land (no sawtooth ridges). */
export function splitAD(a: number, b: number, c: number, d: number): boolean {
  return Math.abs(a - d) < Math.abs(b - c);
}

/** The drawn ground (m) at x, z inside the valley: the corners on the same two triangles the mesh draws. */
function surfaceAt(s: Surface, x: number, z: number): number {
  const W = s.w + 1;
  const gx = Math.min(s.w - 1e-6, Math.max(0, x / TILE));
  const gz = Math.min(s.w - 1e-6, Math.max(0, z / TILE));
  const i = Math.floor(gx);
  const j = Math.floor(gz);
  const fx = gx - i;
  const fz = gz - j;
  const k = j * W + i;
  const a = s.corner[k]!;
  const b = s.corner[k + 1]!;
  const c = s.corner[k + W]!;
  const d = s.corner[k + W + 1]!;
  if (splitAD(a, b, c, d)) return fx >= fz ? a + (b - a) * fx + (d - b) * fz : a + (c - a) * fz + (d - c) * fx;
  return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}

/** 6d fix: edge height (m) up to which the land past the edge fades slowly; above it is mountain, which falls away fast. */
const EDGE_LOW = 6;
/** The mountain left at `d` m past an edge `edgeH` high: down its far side over 20 m + 1.1 m per m of height. */
function edgeMountainOf(edgeH: number, d: number): number {
  const high = Math.max(0, edgeH - EDGE_LOW);
  return high > 0 ? high * (1 - smooth(0, 20 + 1.1 * high, d)) : 0;
}
/** 6d fix: how much of a valley-edge mountain stands at x, z past the edge (m; 0 inside the valley or off a land); the outside terrain paints it rock. */
export function edgeMountain(x: number, z: number): number {
  const s = landSurface();
  const d = edgeDistance(x, z);
  return s && d > 0 ? edgeMountainOf(surfaceAt(s, x, z), d) : 0;
}

/** Ground height (m) at world x, z: the valley's relief, and the hills rising beyond its edge. */
export function terrainHeight(x: number, z: number): number {
  const s = landSurface();
  const d = edgeDistance(x, z);
  if (s && d === 0) return surfaceAt(s, x, z);
  // 6d: past the edge of a land, its edge height fades out under the hills; a mountain on the
  // edge (6d fix) falls away like its valley side instead of holding its height as a shelf.
  const fadeOut = s ? smooth(0, 260, d) : 1;
  let base = valleyRelief(x, z);
  if (s) {
    const edgeH = surfaceAt(s, x, z);
    const low = Math.min(edgeH, EDGE_LOW);
    base = low * (1 - fadeOut) + base * fadeOut + edgeMountainOf(edgeH, d);
  }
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
  return woods * reach * (1 - smooth(42, 60, h)) * (1 - 0.8 * rockiness(x, z)) * (d > 0 ? 1 - smooth(4, 22, edgeMountain(x, z)) : 1);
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
