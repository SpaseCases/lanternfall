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
/** How far past the valley's edge the land is drawn (m). 7e: 640 → 480 once the ring moved in (owner: "Pull"); the overhead camera never looks past it (`minPitchFor`, `panInsetFor` in `src/game/cameraLimits.ts`). */
export const TERRAIN_REACH = 480;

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
/** 7e: a creek's drawn bed sits this far (m) under its tile, and its water this far over the bed. */
export const CREEK_SINK = 0.3;
export const CREEK_DEPTH = 0.2;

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
  // 7e: creeks. A creek is one tile wide, so the corner means would fill it in with its banks:
  // every corner of a creek tile is pulled down to its bed, and the water laid just over that.
  for (const p of v.creeks) {
    for (let i = 0; i < p.length; i++) {
      const t = p[i]!;
      const a = p[Math.max(0, i - 3)]!;
      const b = p[Math.min(p.length - 1, i + 3)]!;
      let fx = (b % w) - (a % w);
      let fz = Math.floor(b / w) - Math.floor(a / w);
      const l = Math.hypot(fx, fz) || 1;
      const bed = v.height[t]! - CREEK_SINK;
      const x = t % w;
      const y = (t - x) / w;
      for (const k of [y * W + x, y * W + x + 1, (y + 1) * W + x, (y + 1) * W + x + 1]) corner[k] = Math.min(corner[k]!, bed);
      if (!Number.isNaN(water[t]!)) continue;
      water[t] = bed + CREEK_DEPTH;
      flow[t * 2] = fx / l;
      flow[t * 2 + 1] = fz / l;
    }
  }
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
/**
 * 7e (owner: "I don't like how it's flat for miles, contain it"): a ring of peaks round the
 * valley. Past the edge the ground climbs to a crest about RING_CREST m out (it wanders; 230 m
 * at first, pulled in to 120 at the owner's word "Pull", then 140 when the owner found them "a
 * little too tall and dramatic"): a ridge 55–85 m high (was 90–140) with rounded tops up to
 * RING_PEAK m more along it (was 80, sharp), forested up its shoulders, then sinks only a little and
 * stays high to the end of the terrain, so no spot in the valley sees open land beyond. Where a
 * river leaves the valley it runs out through a gorge that bends away and closes behind the crest,
 * so even down the gorge the view ends on a mountain side.
 */
const RING_CREST = 140;
const RING_LOW = 55;
const RING_HIGH = 85;
const RING_PEAK = 30;
/** The lower part of the ring (m) keeps its woods; above it is bare rock (edgeMountain). */
const RING_WOODS = 72;
/** How much higher than the near ridge the far range behind it stands (× the ridge). */
const FAR_RANGE = 0.35;
export interface Gorge {
  ex: number;
  ez: number;
  nx: number;
  nz: number;
  bend: number;
}
let gorgesFor: Valley | null = null;
let gorges: Gorge[] = [];
/** Where each river leaves the valley: its mouth on the edge, the way out, and which way the gorge bends. */
function riverGorges(v: Valley): Gorge[] {
  if (gorgesFor === v) return gorges;
  gorgesFor = v;
  gorges = [];
  const w = v.w;
  for (const r of v.rivers) {
    const t = r.path[r.path.length - 1]!;
    const x = t % w;
    const y = (t - x) / w;
    const nx = x === 0 ? -1 : x === w - 1 ? 1 : 0;
    const nz = nx ? 0 : y === 0 ? -1 : y === w - 1 ? 1 : 0;
    if (!nx && !nz) continue;
    gorges.push({ ex: (x + 0.5) * TILE, ez: (y + 0.5) * TILE, nx, nz, bend: hash2(v.seed, 4411 + r.id) < 0.5 ? -1 : 1 });
  }
  return gorges;
}
/**
 * 7e (owner: "I like the mountain pass ideas but make it so you can't go out that direction"):
 * two or three passes notched into the ring, where the edge of the valley is low, away from the
 * river's gorges and each other. Each is a saddle a third of the ring's height, choked with a
 * rockfall, that closes again behind the crest, so you see a way out but never through it. Render
 * only: the sim's ground ends at the valley's edge, so nobody can walk out there anyway (raids
 * coming in through the passes is M8's).
 */
export type Pass = Gorge;
let passesFor: Valley | null = null;
let passes: Pass[] = [];
export function ringPasses(v: Valley): Pass[] {
  if (passesFor === v) return passes;
  passesFor = v;
  passes = [];
  const w = v.w;
  const span = w * TILE;
  const want = hash2(v.seed, 4501) < 0.5 ? 2 : 3;
  const mouths = riverGorges(v);
  const cands: Array<Pass & { score: number }> = [];
  for (let k = 0; k < 240; k++) {
    const side = Math.floor(hash2(v.seed, 4510 + k) * 4);
    const along = (0.14 + 0.72 * hash2(v.seed, 4760 + k)) * span;
    const [ex, ez, nx, nz] = side === 0 ? [along, 0, 0, -1] : side === 1 ? [span, along, 1, 0] : side === 2 ? [along, span, 0, 1] : [0, along, -1, 0];
    // The edge's own height there, a little inside: a pass is where the valley's rim is low.
    let edgeH = 0;
    for (let o = -12; o <= 12; o += 6) {
      const tx = Math.min(w - 1, Math.max(0, Math.floor((ex - nx * 3 + (nz ? o : 0)) / TILE)));
      const ty = Math.min(w - 1, Math.max(0, Math.floor((ez - nz * 3 + (nx ? o : 0)) / TILE)));
      edgeH = Math.max(edgeH, v.height[ty * w + tx]!);
    }
    if (mouths.some((g) => (g.ex - ex) * (g.ex - ex) + (g.ez - ez) * (g.ez - ez) < 170 * 170)) continue;
    cands.push({ ex, ez, nx, nz, bend: 0, score: edgeH + hash2(v.seed, 4990 + k) * 2 });
  }
  cands.sort((a, b) => a.score - b.score);
  for (const c of cands) {
    if (passes.length >= want) break;
    if (passes.some((p) => (p.ex - c.ex) * (p.ex - c.ex) + (p.ez - c.ez) * (p.ez - c.ez) < 300 * 300)) continue;
    passes.push({ ex: c.ex, ez: c.ez, nx: c.nx, nz: c.nz, bend: 0 });
  }
  return passes;
}
/** How much of a pass notch is at x, z (0..1), how far along it is (m past the edge) and the rockfall's height (m). */
function passAt(v: Valley, x: number, z: number, cd: number): { cut: number; rubble: number } {
  let cut = 0;
  let rubble = 0;
  for (const p of ringPasses(v)) {
    const along = (x - p.ex) * p.nx + (z - p.ez) * p.nz;
    if (along < -10) continue;
    const across = Math.abs((x - p.ex) * -p.nz + (z - p.ez) * p.nx);
    const half = 34 + 0.08 * along;
    const width = 1 - smooth(half, half + 55, across);
    if (width <= 0) continue;
    // Deep at the crest, closing again past it, so the view through ends on a mountain side.
    const c = 0.75 * width * smooth(-10, 50, along) * (1 - smooth(cd + 30, cd + 150, along));
    cut = Math.max(cut, c);
    // The rockfall: a heap of broken rock across the saddle, highest just behind the crest.
    const heap = 1 - smooth(18, 42, Math.abs(along - cd - 6));
    const lumps = 0.6 + 0.4 * eroded(x * 1.7, z * 1.7, 18, 3, 4521);
    rubble = Math.max(rubble, 20 * width * width * heap * lumps);
  }
  return { cut, rubble };
}
/** How far past the edge the ring's crest stands at x, z (m): it wanders ±25 m. */
export function crestAt(x: number, z: number): number {
  return RING_CREST + (valueNoise(x / 260, z / 260, 4401) - 0.5) * 50;
}
/** The ring's ridge height (m) at x, z, before its peaks: the snow starts a little under it. */
function ringRidge(x: number, z: number): number {
  return RING_LOW + (RING_HIGH - RING_LOW) * valueNoise(x / 210, z / 210, 4403);
}
/** Where the snow starts on the ring at x, z (m). */
export function ringSnowLine(x: number, z: number): number {
  return ringRidge(x, z) * (1 + FAR_RANGE) + 45;
}
/** The ring's height (m) at x, z, `d` m past the edge (0 inside the valley or off a land). */
export function ringHeight(x: number, z: number, d: number): number {
  if (!valley || d <= 0) return 0;
  // The crest's distance and height wander slowly round the valley; rounded tops along the ridge.
  const cd = crestAt(x, z);
  // Past the crest: a shallow dip, then a farther, higher range (hazed by distance) that tops out
  // near the end of the drawn land and falls away behind, so every view ends on a ridge line.
  const rise = d < cd ? smooth(0, cd, d) : 0.82 + FAR_RANGE * smooth(cd + 70, TERRAIN_REACH - 70, d) - 0.9 * smooth(TERRAIN_REACH - 50, TERRAIN_REACH + 10, d);
  // Round-topped (1 - t², not 1 - |t|): shoulders, not knife edges.
  const t1 = 2 * valueNoise(x / 95, z / 95, 4405) - 1;
  const t2 = 2 * valueNoise(x / 38, z / 38, 4407) - 1;
  const r1 = 1 - t1 * t1;
  const r2 = 1 - t2 * t2;
  const peaks = RING_PEAK * (r1 * r1 * 0.8 + r2 * 0.2);
  const knobs = (eroded(x + 97, z - 41, 55, 4, 4409) * 0.5 + 0.5) * 14;
  let h = ringRidge(x, z) * rise + peaks * rise * rise + knobs * rise;
  const pass = passAt(valley, x, z, cd);
  h = h * (1 - pass.cut) + pass.rubble;
  for (const g of riverGorges(valley)) {
    const along = (x - g.ex) * g.nx + (z - g.ez) * g.nz;
    if (along < -20) continue;
    const a = Math.max(0, along);
    // The gorge's middle bends off to one side as it goes, so it never opens a straight view out.
    const across = (x - g.ex) * -g.nz + (z - g.ez) * g.nx - g.bend * 0.0035 * a * a;
    const half = 18 + 0.12 * a;
    // Open (0.12 of the ring) in its bed; it closes up again past the crest, out of sight round its bend.
    const cut = 0.88 * (1 - smooth(half, half + 45, Math.abs(across))) * (1 - smooth(150, 250, a));
    h *= 1 - cut;
  }
  return h;
}

/** 6d fix: how much of a valley-edge mountain stands at x, z past the edge (m; 0 inside the valley or off a land); the outside terrain paints it rock. 7e: the ring's high ground too. */
export function edgeMountain(x: number, z: number): number {
  const s = landSurface();
  const d = edgeDistance(x, z);
  if (!s || d <= 0) return 0;
  const cd = crestAt(x, z);
  return edgeMountainOf(surfaceAt(s, x, z), d) + Math.max(0, ringHeight(x, z, d) - RING_WOODS) + passAt(valley!, x, z, cd).rubble * 2;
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
  // 7e: the ring of peaks round a land.
  base += ringHeight(x, z, d);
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

/** 7e: ground more than SIGHT_PAST m past the edge (behind the crest, which stands at most about RING_CREST + 40 m out) and lower than SIGHT_LOW m is open land behind the ring. */
export const SIGHT_PAST = RING_CREST + 100;
export const SIGHT_LOW = 45;
/**
 * 7e: the rim check. From each spot (x, z, eye height over the ground) casts `rays` sight lines
 * over the drawn ground out to the end of the terrain, and returns those that clear the ring:
 * that see low ground behind it (past SIGHT_PAST, under SIGHT_LOW) or the terrain's very end.
 * More peaks seen over the crest are fine. Needs a land (`useValley`). Each open line is
 * [spot, ray, metres past the edge, height there].
 */
export function rimSightLines(spots: Array<[number, number, number]>, rays = 180): Array<[number, number, number, number]> {
  const open: Array<[number, number, number, number]> = [];
  spots.forEach(([sx, sz, eye], k) => {
    const ey = terrainHeight(sx, sz) + eye;
    for (let r = 0; r < rays; r++) {
      const a = (r / rays) * Math.PI * 2;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      let best = -Infinity;
      for (let t = 6; ; t += t < 400 ? 4 : 8) {
        const x = sx + dx * t;
        const z = sz + dz * t;
        const d = edgeDistance(x, z);
        const h = terrainHeight(x, z);
        const ang = (h - ey) / t;
        if (ang >= best) {
          best = ang;
          if (d > SIGHT_PAST && (h < SIGHT_LOW || d > TERRAIN_REACH - 12)) {
            open.push([k, r, Math.round(d), Math.round(h)]);
            break;
          }
        }
        if (d > TERRAIN_REACH - 12) break;
      }
    }
  });
  return open;
}
