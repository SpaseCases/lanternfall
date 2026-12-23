// Ponds (9d; owner, 2026-12-21: "ponds for the fishing holes"): two to four small still waters a
// valley. They're placed last, in the finished land and with a seeded random of their own, on open,
// level ground clear of the stone and ore, so the rest of the land stays as it was. A pond's tiles
// are WATER like a river's (nobody walks on them, nothing is built there), and POND besides.

import { GRID, NODES, POND_SHAPE } from './config.ts';
import { CORE, CREEK, FOOT, NO_REGION, POND, STEEP, WATER, type Land } from './landgen.ts';
import { placeNodes } from './nodes.ts';
import { hash2 } from './rng.ts';

export interface Pond {
  /** Its middle, in tiles (tile t's own middle is at + 0.5). */
  x: number;
  y: number;
  /** The line it is drawn round: points (tiles) and half the width there (tiles). */
  line: [number, number, number][];
  tiles: number[];
  /** Its surface's height (m). */
  level: number;
}

/** A pond's line round (cx, cy): a short bow, widest in the middle. `h`: its own random numbers. */
function shape(cx: number, cy: number, h: (k: number) => number): [number, number, number][] {
  const S = POND_SHAPE;
  let dx = h(3) - 0.5;
  let dy = h(4) - 0.5;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  dx /= len;
  dy /= len;
  const long = S.long[0] + h(5) * (S.long[1] - S.long[0]);
  const half = S.half[0] + h(6) * (S.half[1] - S.half[0]);
  const bow = (h(7) - 0.5) * 2 * S.bow;
  const lean = (h(8) - 0.5) * 0.3;
  const out: [number, number, number][] = [];
  for (let i = 0; i < S.points; i++) {
    const u = (i / (S.points - 1)) * 2 - 1;
    const a = (u * long) / 2;
    const b = bow * (1 - u * u);
    out.push([cx + dx * a - dy * b, cy + dy * a + dx * b, half * (1 - 0.35 * u * u + lean * u)]);
  }
  return out;
}

/** How far (tiles) a point lies outside a pond's line and width: negative in the water. */
export function pondOff(line: readonly (readonly [number, number, number])[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay, ah] = line[i]!;
    const [bx, by, bh] = line[i + 1]!;
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const ox = x - ax - dx * t;
    const oy = y - ay - dy * t;
    best = Math.min(best, Math.sqrt(ox * ox + oy * oy) - ah - (bh - ah) * t);
  }
  return best;
}

/** Puts the ponds in a finished land: marks their tiles and returns them (the first one near the keep). */
export function placePonds(land: Land): Pond[] {
  const { w, seed, flags } = land;
  if (w !== GRID) return [];
  const S = POND_SHAPE;
  const mid = w / 2;
  const stony = new Uint8Array(w * w);
  for (const n of placeNodes(seed, land)) if (n.kind !== 'tree') stony[n.t] = 1;
  const out: Pond[] = [];
  const want = S.count[0] + Math.floor(hash2(seed, 50021) * (S.count[1] - S.count[0] + 1));

  const attempt = (cx: number, cy: number, salt: number, flat: number): Pond | null => {
    if (land.regions.some((r) => (r.hx - cx) ** 2 + (r.hy - cy) ** 2 < S.heart ** 2)) return null;
    if (out.some((p) => (p.x - cx) ** 2 + (p.y - cy) ** 2 < S.apart ** 2)) return null;
    const line = shape(cx, cy, (k) => hash2(seed, salt + k));
    const R = Math.ceil(S.long[1] / 2 + S.half[1] + S.bow + S.dry);
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    if (x0 - R < 2 || y0 - R < 2 || x0 + R > w - 3 || y0 + R > w - 3) return null;
    const region = land.regionOf[y0 * w + x0]!;
    if (region === NO_REGION) return null;
    const tiles: number[] = [];
    let lo = Infinity;
    let hi = -Infinity;
    for (let y = y0 - R; y <= y0 + R; y++) {
      for (let x = x0 - R; x <= x0 + R; x++) {
        const off = pondOff(line, x + 0.5, y + 0.5);
        if (off > S.dry) continue;
        const t = y * w + x;
        // Other waters keep their distance; near the shore the ground is dry, gentle, bare of rock and all of one region.
        if (flags[t]! & (WATER | CREEK)) return null;
        if (off > S.rim) continue;
        if (flags[t]! & (CORE | STEEP | FOOT) || stony[t] || land.rocks[t]! >= NODES.stoneRock || land.regionOf[t] !== region) return null;
        lo = Math.min(lo, land.height[t]!);
        hi = Math.max(hi, land.height[t]!);
        if (off <= 0) tiles.push(t);
      }
    }
    if (hi - lo > flat) return null;
    return { x: cx, y: cy, line, tiles, level: lo - S.under };
  };

  // The first one lies near the keep, so a fishing hut is in reach on every seed; the others anywhere.
  for (let k = 0; k < want; k++) {
    let got: Pond | null = null;
    for (let i = 0; i < S.tries && !got; i++) {
      const salt = 50100 + k * 100000 + i * 16;
      const ease = i / S.tries;
      let r = 0;
      if (k === 0) r = S.near[1] + ease * S.farther;
      const cx = k === 0 ? mid + (hash2(seed, salt) - 0.5) * 2 * r : hash2(seed, salt) * w;
      const cy = k === 0 ? mid + (hash2(seed, salt + 1) - 0.5) * 2 * r : hash2(seed, salt + 1) * w;
      const d2 = (cx - mid) ** 2 + (cy - mid) ** 2;
      if (d2 < (k === 0 ? S.near[0] : S.near[1]) ** 2 || (k === 0 && d2 > r * r)) continue;
      got = attempt(cx, cy, salt, S.flat * (1 + 2 * ease));
    }
    if (!got) continue;
    for (const t of got.tiles) flags[t] = flags[t]! | WATER | POND;
    out.push(got);
  }
  return out;
}
