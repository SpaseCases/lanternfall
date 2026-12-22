// 6b: the land generator, land first (owner, 2026-12-14: "land first, region follows it.
// Include rivers and mountains"; topology "random and procedural. Where there is a river you
// can defend"). One heightfield per seed for a w×w valley (384 = 768 m): rim mountains on some
// sides with a pass, inland massifs, a river with fords that guards one side of the keep, and
// regions cut along the land (src/sim/landRegions.ts).
//
// Everything is planned in a canonical frame (the back rim north, the river guarding the south,
// its source in the west) and turned and mirrored by the seed at the end (8 ways), so every seed
// differs in layout, not only in noise. Each feature reads its own salts (append-only): retuning
// the river doesn't re-roll the sites.
//
// Pure and seeded: only +, -, *, /, floor and the hash (no trig, exp, hypot, pow or sqrt), so
// every browser builds the same land. Not used by the game until 6c.

import { LAND, TILE, type RegionKind } from './config.ts';
import { MinHeap } from './field.ts';
import { eroded, smooth, valueNoise } from './land.ts';
import { cutRegions } from './landRegions.ts';
import { blurOn, carve } from './ridges.ts';
import { hash2 } from './rng.ts';

/** Tile flags. */
export const WATER = 1;
export const FORD = 2;
export const CORE = 4;
export const STEEP = 8;
export const FOOT = 16;
export const WILD = 32;
/** 7e: a shallow creek: walkable, roads cross it, only walls may be built on it. */
export const CREEK = 64;
/** `regionOf` for mountain cores: no region. */
export const NO_REGION = 255;

export interface LandRegion {
  id: number;
  kind: RegionKind;
  name: string;
  /** The region's heart: its deepest dry, buildable tile (labels, the camp). */
  hx: number;
  hy: number;
  tiles: number;
  /** Touches a wild edge. */
  wild: boolean;
  /** Touches a mountain core. */
  mountain: boolean;
  /** Touches the main river or the tributary. */
  river: boolean;
  /** Beyond the main river from the keep (most of its walkable ground can't be reached without a ford). */
  across: boolean;
  neighbours: number[];
  camp: boolean;
  /** Its wild-edge tiles, ascending. */
  edge: number[];
}

export interface River {
  id: 1 | 2;
  /** Centre-line tiles from the source to the mouth (4-connected). */
  path: number[];
  /** Bed height (m) at each path tile, never rising downstream. */
  bed: number[];
  /** Each ford's tiles. */
  fords: number[][];
  /** Region pairs (low id first) whose shared border is this river, each with the ford that joins them (-1 none). */
  pairs: Array<{ a: number; b: number; ford: number }>;
}

export interface Land {
  seed: number;
  w: number;
  /** 0..7: quarter turns (low 2 bits) and a mirror (4) from the canonical frame. */
  orient: number;
  variant: 'across' | 'bend';
  /** Ground height (m) per tile; on water, the river bed. */
  height: Float32Array;
  /** Mountain mask 0..1 per tile. */
  mountain: Float32Array;
  flags: Uint8Array;
  /** 0 none, else the river id of a water or ford tile. */
  riverOf: Uint8Array;
  rivers: River[];
  /** 7e: creeks' tiles from the spring down to where they meet a river or another creek (4-connected). */
  creeks: number[][];
  regionOf: Uint8Array;
  regions: LandRegion[];
  /** The land's lean per tile (woods ×, woods shift, rocks ×, rocks shift), blurred, as M6's valley. */
  bias: Float32Array;
  /** Preview densities 0..1 per tile (6c places nodes from them): woods and rocky ground. */
  woods: Float32Array;
  rocks: Float32Array;
  /** The start pair for 6c (claimed with the keep's region) and the region to claim next. */
  start: [number, number];
  next: number;
  /** Wild-edge tiles, ascending. */
  wildEdge: number[];
  /** Milliseconds this build took is measured by tools, not here (pure). */
}

const SQRT2 = 1.4142135623730951;
/** Path tiles below a spring before the river cuts a gorge (the head stays in the mountain). */
const SPRING = 14;

/** 16 compass directions × 1024 (x east, y south), as in valley.ts. */
export const DIR16: ReadonlyArray<readonly [number, number]> = [
  [1024, 0], [946, 392], [724, 724], [392, 946], [0, 1024], [-392, 946], [-724, 724], [-946, 392],
  [-1024, 0], [-946, -392], [-724, -724], [-392, -946], [0, -1024], [392, -946], [724, -724], [946, -392],
];

type Pt = { x: number; y: number };
const sq = (v: number): number => v * v;

export function makeLand(seed: number, w = LAND.size): Land {
  const n = w * w;
  const mid = w / 2;
  const H = (k: number): number => hash2(seed, 90000 + k);
  const span = (k: number, r: readonly [number, number]): number => r[0] + H(k) * (r[1] - r[0]);
  const ns = (k: number): number => (Math.imul(seed, 7919) + k * 131) | 0; // noise seeds
  const orient = Math.floor(H(1) * 8);
  const variant: Land['variant'] = H(300) < LAND.bendShare ? 'bend' : 'across';

  // ---- 1. the plan, in the canonical frame ----
  const rimD = span(100, LAND.rimDepth);
  const wrapW = span(101, LAND.wrap) * w;
  const wrapE = span(102, LAND.wrap) * w;
  const passHalf = span(200, LAND.passWidth) / 2;
  const yR = mid + span(301, LAND.riverDist);
  const tilt = (H(302) - 0.5) * 2 * LAND.riverTilt;
  const bow = (H(303) - 0.5) * 2 * LAND.riverBow;
  const yAt = (x: number): number => {
    const u = (x - mid) / mid;
    return yR + tilt * u - bow * u * u;
  };
  const massifs: Array<{ x: number; y: number; r: number; ex: number; ey: number }> = [];
  let ctrl: Pt[];
  let passX: number;
  if (variant === 'across') {
    // Source: a spring inside a massif on the west flank (so it can't be walked round); mouth: the east edge.
    // The massif straddles the west edge so its core walls the spring in from the edge.
    const r = span(305, LAND.massifR);
    const cx = r * (-0.2 + 0.3 * H(304));
    const x0 = cx + r * 0.45;
    massifs.push({ x: cx, y: yAt(x0) + (H(306) - 0.5) * 8, r, ex: 0.85 + H(307) * 0.3, ey: 0.8 + H(308) * 0.4 });
    ctrl = [{ x: x0, y: yAt(x0) }, { x: w * 0.25, y: yAt(w * 0.25) }, { x: mid, y: yAt(mid) }, { x: w * 0.75, y: yAt(w * 0.75) }, { x: w + 8, y: yAt(w) }];
    passX = span(201, [w * 0.22, w * 0.78]);
  } else {
    // Source: the back rim in the west; down the flank, then across the front to the east edge.
    const xs = span(309, [48, 88]);
    const yTurn = yR - span(310, [10, 30]);
    ctrl = [
      { x: xs, y: rimD * 0.3 },
      { x: xs + (H(311) - 0.5) * 24, y: mid - 10 },
      { x: xs + 20 + H(312) * 20, y: yTurn },
      { x: mid, y: yR },
      { x: w * 0.75, y: yR + tilt * 0.5 },
      { x: w + 8, y: yR + tilt },
    ];
    passX = span(201, [xs + 50, w * 0.8]);
  }
  const mainPath = tracePath(ctrl, w, seed, 320, LAND.riverDist[0] * 0.28);
  // Distance (tiles) to the main river, for placing massifs clear of it.
  const mainDist = riverDistance(w, [mainPath]).dist;

  // Inland massifs, clear of the vale, the river and each other.
  const inland = Math.floor(span(500, [LAND.massifs[0], LAND.massifs[1] + 0.999]));
  for (let i = 0; i < inland; i++) {
    const r = span(510 + i * 10, LAND.massifR);
    for (let tries = 0; tries < 24; tries++) {
      const cx = Math.floor(H(511 + i * 10 + tries * 1000) * w);
      const cy = Math.floor(H(512 + i * 10 + tries * 1000) * w);
      const dk = (cx - mid) * (cx - mid) + (cy - mid) * (cy - mid);
      const far = LAND.vale + r + 34;
      if (dk < far * far) continue;
      if (mainDist[cy * w + cx]! < r + 14) continue;
      // Not in the pass's way.
      if (cy < rimD + r && Math.abs(cx - passX) < r + passHalf + 12) continue;
      if (massifs.some((m) => (m.x - cx) * (m.x - cx) + (m.y - cy) * (m.y - cy) < (m.r + r + 12) * (m.r + r + 12))) continue;
      massifs.push({ x: cx, y: cy, r, ex: 0.75 + H(513 + i * 10) * 0.5, ey: 0.75 + H(514 + i * 10) * 0.5 });
      break;
    }
  }

  // The tributary: from a mountain's foot to the main river, never near the vale.
  const paths = [mainPath];
  let tribJoin = -1;
  if (H(400) < LAND.tributary) {
    const sources: Pt[] = [];
    // A massif straddling the front edge, beyond the river, if there's room.
    const fx = span(401, [w * 0.3, w * 0.8]);
    const fr = span(402, [16, 24]);
    const riverY = yAt(fx);
    if (w - riverY > fr + 40) sources.push({ x: fx, y: w - 4 - fr * 0.3 });
    for (const m of massifs.slice(variant === 'across' ? 1 : 0)) sources.push({ x: m.x, y: m.y });
    const pick = sources.length ? Math.floor(H(403) * sources.length) : -1;
    if (pick >= 0) {
      const src = sources[pick]!;
      const isFront = pick === 0 && sources.length > 0 && w - riverY > fr + 40;
      if (isFront) massifs.push({ x: src.x, y: src.y, r: fr, ex: 1.1, ey: 0.8 });
      // Join the main river where it's nearest the source, in its middle stretch.
      let best = -1;
      let bestD = Infinity;
      for (let i = Math.floor(mainPath.length * 0.25); i < Math.floor(mainPath.length * 0.85); i++) {
        const t = mainPath[i]!;
        const d = sq((t % w) - src.x) + sq(Math.floor(t / w) - src.y);
        if (d < bestD) (bestD = d), (best = i);
      }
      const m = isFront ? massifs[massifs.length - 1]! : massifs.find((q) => q.x === src.x && q.y === src.y)!;
      const jt = mainPath[best]!;
      const jx = jt % w;
      const jy = Math.floor(jt / w);
      // Leave the massif from its side facing the join.
      const dx = jx - src.x;
      const dy = jy - src.y;
      const len = Math.abs(dx) + Math.abs(dy) || 1;
      const start = { x: src.x + (dx / len) * m.r * 0.45, y: src.y + (dy / len) * m.r * 0.45 };
      const trib = tracePath([start, { x: (start.x + jx) / 2, y: (start.y + jy) / 2 }, { x: jx, y: jy }], w, seed, 420, 18);
      // Never within the vale's reach, and long enough to be a stream.
      const clear = trib.every((t) => sq((t % w) - mid) + sq(Math.floor(t / w) - mid) > sq(LAND.vale + 14));
      if (clear && trib.length > 30) {
        paths.push(trib);
        tribJoin = best;
      } else if (isFront) massifs.pop();
    }
  }
  const rd = riverDistance(w, paths);

  // ---- 2. mountains ----
  const mountain = new Float32Array(n);
  const sn1 = ns(1);
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const t = y * w + x;
      // The back rim, with the pass cut through it.
      const dB = rimD * (0.7 + 0.6 * valueNoise(x / 34, 0.5, sn1));
      const notch = 1 - smooth(passHalf, passHalf + 10 + y * 0.2, Math.abs(x - passX));
      let m = smooth(dB, dB * 0.25, y) * (1 - notch);
      // The flanks, walled down from the back corners as far as the seed says.
      const dW = rimD * (0.6 + 0.6 * valueNoise(0.5, y / 34, sn1 + 1));
      m = Math.max(m, smooth(dW, dW * 0.25, x) * (1 - smooth(wrapW - 28, wrapW + 28, y)));
      const dE = rimD * (0.6 + 0.6 * valueNoise(1.5, y / 34, sn1 + 2));
      m = Math.max(m, smooth(dE, dE * 0.25, w - 1 - x) * (1 - smooth(wrapE - 28, wrapE + 28, y)));
      for (let i = 0; i < massifs.length; i++) {
        const q = massifs[i]!;
        const wx = (x - q.x + (valueNoise(x / 15, y / 15, sn1 + 10 + i) - 0.5) * q.r * 0.8) * q.ex;
        const wy = (y - q.y + (valueNoise(x / 15, y / 15, sn1 + 20 + i) - 0.5) * q.r * 0.8) * q.ey;
        const k = 1 - (wx * wx + wy * wy) / (q.r * q.r);
        if (k > 0) m = Math.max(m, smooth(0, 0.7, k));
      }
      // Rugged crests; the river cuts its gorge through, below its spring (the spring stays walled in).
      m += (valueNoise(x / 7, y / 7, sn1 + 3) - 0.5) * 0.34 * smooth(0.05, 0.45, m);
      const half = halfAt(rd.which[t]!, rd.along[t]!, paths[rd.which[t]!]?.length ?? 0);
      const gorge = smooth(half + 1, half + 8, rd.dist[t]!);
      m *= gorge + (1 - gorge) * (1 - smooth(SPRING, SPRING + 8, rd.along[t]!));
      mountain[t] = Math.min(1, Math.max(0, m));
    }
  }

  // ---- 3. heights ----
  const height = new Float32Array(n);
  const sn2 = ns(2);
  const yard2 = (LAND.yard + 2) * (LAND.yard + 2);
  const valeOut2 = (LAND.vale + 36) * (LAND.vale + 36);
  const hillIn2 = LAND.hillFrom * LAND.hillFrom;
  const hillFull2 = LAND.hillFull * LAND.hillFull;
  const nearIn2 = (LAND.yard + 4) * (LAND.yard + 4);
  const nearFull2 = (LAND.yard + 16) * (LAND.yard + 16);
  // 6d fix: each tile's mountain lift from the mask (mountainLift swaps it for a gentler one).
  const lift = new Float32Array(n);
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const t = y * w + x;
      const X = (x + 0.5) * TILE;
      const Y = (y + 0.5) * TILE;
      const relief = eroded(X + 311, Y - 173, 70, 4, sn2) * 2.4 + (valueNoise(X / 260, Y / 260, sn2 + 1) - 0.5) * 8;
      const r2 = (x + 0.5 - mid) * (x + 0.5 - mid) + (y + 0.5 - mid) * (y + 0.5 - mid);
      // The keep's vale settles gently toward a low rise (a wide blend, so no ring shows).
      const calm = smooth(yard2, valeOut2, r2);
      let h = relief * (0.25 + 0.75 * calm) + 0.6 * (1 - calm);
      const hk = smooth(hillIn2, hillFull2, r2);
      // 7e: soft rises in the vale, for looks (never steep), fading out where the hills start.
      h += smooth(nearIn2, nearFull2, r2) * (1 - hk) * valueNoise(X / 48, Y / 48, sn2 + 7) * LAND.nearAmp;
      // 7e: small hills past the vale, in ledges with low banks between them.
      if (hk > 0) {
        const raw = (valueNoise(X / 110, Y / 110, sn2 + 5) * 0.65 + valueNoise(X / 42, Y / 42, sn2 + 6) * 0.35) * LAND.hillAmp * hk;
        const st = raw / LAND.hillStep;
        const fl = Math.floor(st);
        h += (fl + smooth(1 - LAND.hillBank, 1, st - fl)) * LAND.hillStep;
      }
      const m = mountain[t]!;
      if (m > 0.08) {
        const crag = 0.7 + 0.6 * valueNoise(x / 16, y / 16, sn2 + 2) + eroded(X, Y, 50, 3, sn2 + 3) * 0.25;
        lift[t] = smooth(0.08, 1, m) * LAND.peak * crag;
        h += lift[t]!;
      }
      height[t] = h;
    }
  }

  // 6d fix: the land before the rivers cut it (`settle` cuts them again from the new heights).
  const natural = height.slice();
  // ---- 4. the rivers carved in ----
  const beds = paths.map((p) => {
    const bed: number[] = [];
    let lo = height[p[0]!]! - 1.2;
    for (const t of p) {
      lo = Math.min(lo - 0.002, height[t]! - 1.4);
      bed.push(lo);
    }
    return bed;
  });
  if (tribJoin >= 0) {
    // The tributary meets the main river at or above its bed.
    const floor = beds[0]![tribJoin]!;
    const b = beds[1]!;
    for (let i = 0; i < b.length; i++) b[i] = Math.max(b[i]!, floor + (b.length - 1 - i) * 0.002);
  }
  const flags = new Uint8Array(n);
  const riverOf = new Uint8Array(n);
  for (let t = 0; t < n; t++) {
    const which = rd.which[t]!;
    if (which < 0) continue;
    const along = rd.along[t]!;
    const half = halfAt(which, along, paths[which]!.length);
    const d = rd.dist[t]!;
    if (d > half + LAND.bank) continue;
    const bed = beds[which]![along]!;
    if (d <= half) {
      height[t] = bed;
      flags[t] = flags[t]! | WATER;
      riverOf[t] = which + 1;
    } else {
      const k = smooth(half, half + LAND.bank, d);
      height[t] = bed + 0.9 + (height[t]! - bed - 0.9) * k;
    }
  }
  // The keep's yard stays dead level.
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const r2 = (x + 0.5 - mid) * (x + 0.5 - mid) + (y + 0.5 - mid) * (y + 0.5 - mid);
      const k = smooth(yard2, (LAND.yard + 8) * (LAND.yard + 8), r2);
      if (k < 1) height[y * w + x] = 0.6 + (height[y * w + x]! - 0.6) * (0.3 + 0.7 * k);
    }
  }

  // ---- 5. flags: cores, foothills, steep ground ----
  for (let t = 0; t < n; t++) {
    if (flags[t]! & WATER) continue;
    if (mountain[t]! >= LAND.core) flags[t] = flags[t]! | CORE;
    else if (mountain[t]! >= LAND.foot) flags[t] = flags[t]! | FOOT;
  }
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const t = y * w + x;
      const h0 = height[t]!;
      let s = 0;
      if (x > 0) s = Math.max(s, Math.abs(h0 - height[t - 1]!));
      if (x < w - 1) s = Math.max(s, Math.abs(h0 - height[t + 1]!));
      if (y > 0) s = Math.max(s, Math.abs(h0 - height[t - w]!));
      if (y < w - 1) s = Math.max(s, Math.abs(h0 - height[t + w]!));
      if (s / TILE > LAND.steep) flags[t] = flags[t]! | STEEP;
    }
  }
  // Walkable pockets walled off by mountains (water counts as crossable here) become crags.
  fillPockets(w, flags, mid);

  // ---- 6. regions, kinds, camps, the start (landRegions.ts) ----
  const rivers: River[] = paths.map((p, i) => ({ id: (i + 1) as 1 | 2, path: p, bed: beds[i]!, fords: [], pairs: [] }));
  const cut = cutRegions({ seed, w, mid, height, mountain, flags, riverOf, rivers, riverDist: rd.dist });
  // 6d fix (owner: "slope up then slope down", "way too steep and tall"): the mask's lift tops
  // out at 1, so mountains were a sheer wall under a flat shelf. Once the flags and regions are
  // set from it (so cores, steep ground and regions don't move), each mountain's height is
  // redrawn from how far a tile lies inside it: a gentle climb from its foot to a ridge along its
  // middle and down the far side. The grid's edge counts as a foot LAND.ridgeEdge tiles out, so
  // the rim's crest stands inside the valley and falls away past it.
  // Nature look: the creeks and their steep banks were laid out over the first, sheerer mountains,
  // and towns stand beside them, so they are still planned on those (`planLift`); the ground
  // itself takes the gentler shape (`mountainLift`), and nothing moves on the map.
  const inside = mountainDepth(w, mountain);
  const planned = height.slice();
  const settle = (to: Float32Array, now: Float32Array): void => {
    // The rivers cut again from the new heights (a spring inside a mountain kept the old, higher bed,
    // and its banks stood as cliffs over the lowered slopes); the water and ford tiles stay the same.
    const land = natural.slice();
    for (let t = 0; t < n; t++) if (inside[t]! > 0) land[t] = land[t]! + (now[t]! - lift[t]!);
    paths.forEach((p, i) => {
      const bed = beds[i]!;
      let lo = land[p[0]!]! - 1.2;
      p.forEach((t, j) => {
        lo = Math.min(lo - 0.002, land[t]! - 1.4);
        bed[j] = lo;
      });
    });
    if (tribJoin >= 0) {
      const floor = beds[0]![tribJoin]!;
      const b = beds[1]!;
      for (let i = 0; i < b.length; i++) b[i] = Math.max(b[i]!, floor + (b.length - 1 - i) * 0.002);
    }
    for (let t = 0; t < n; t++) {
      const which = rd.which[t]!;
      const half = which < 0 ? 0 : halfAt(which, rd.along[t]!, paths[which]!.length);
      const d = rd.dist[t]!;
      if (which < 0 || d > half + LAND.bank) {
        if (inside[t]! > 0) to[t] = to[t]! + (now[t]! - lift[t]!);
        continue;
      }
      const bed = beds[which]![rd.along[t]!]!;
      to[t] = d <= half ? bed : bed + 0.9 + (land[t]! - bed - 0.9) * smooth(half, half + LAND.bank, d);
    }
  };
  settle(planned, planLift(w, inside, sn2));
  const range = mountainLift(w, inside, sn2);
  settle(height, range.lift);

  // ---- 6b. 7e: creeks (owner: "small little creeks"; walls may cross them, nothing else is built on them) ----
  const creekPaths = makeCreeks(seed, w, mid, planned, mountain, flags, rd.dist, cut.regions.map((r) => r.hy * w + r.hx));
  for (const p of creekPaths) sinkCreek(w, p, height, flags);
  // Nature look, stage 4: ridges and gullies, last, so the rivers and creeks keep their beds; none on their banks.
  const cutBy = carvedLift(w, inside, sn2, range.lift, range.step);
  const dry = new Float32Array(n).fill(1);
  for (const p of creekPaths)
    for (const t of p)
      for (let dy = -5; dy <= 5; dy++)
        for (let dx = -5; dx <= 5; dx++) {
          const x = (t % w) + dx;
          const y = Math.floor(t / w) + dy;
          if (x >= 0 && y >= 0 && x < w && y < w) dry[y * w + x] = Math.min(dry[y * w + x]!, smooth(1, 5, Math.max(Math.abs(dx), Math.abs(dy))));
        }
  for (let t = 0; t < n; t++) {
    if (inside[t]! <= 0) continue;
    const which = rd.which[t]!;
    const half = which < 0 ? 0 : halfAt(which, rd.along[t]!, paths[which]!.length);
    const k = which < 0 ? 1 : smooth(half + 1, half + LAND.bank + 4, rd.dist[t]!);
    height[t] = height[t]! + (cutBy[t]! - range.lift[t]!) * k * dry[t]!;
  }

  // ---- 7. turn and mirror into the seed's frame ----
  const map = (x: number, y: number): number => {
    const mx = orient & 4 ? w - 1 - x : x;
    switch (orient & 3) {
      case 0: return y * w + mx;
      case 1: return mx * w + (w - 1 - y);
      case 2: return (w - 1 - y) * w + (w - 1 - mx);
      default: return (w - 1 - mx) * w + y;
    }
  };
  const tmap = (t: number): number => map(t % w, Math.floor(t / w));
  const remap = <A extends Float32Array | Uint8Array>(src: A, k = 1): A => {
    const out = new (src.constructor as { new (n: number): A })(src.length);
    for (let t = 0; t < n; t++) {
      const o = tmap(t);
      for (let c = 0; c < k; c++) out[o * k + c] = src[t * k + c]!;
    }
    return out;
  };
  const land: Land = {
    seed, w, orient, variant,
    height: remap(height),
    mountain: remap(mountain),
    flags: remap(flags),
    riverOf: remap(riverOf),
    rivers: rivers.map((r) => ({ ...r, path: r.path.map(tmap), fords: r.fords.map((f) => f.map(tmap).sort((a, b) => a - b)) })),
    creeks: creekPaths.map((p) => p.map(tmap)),
    regionOf: remap(cut.regionOf),
    regions: cut.regions.map((r) => {
      const o = tmap(r.hy * w + r.hx);
      return { ...r, hx: o % w, hy: Math.floor(o / w), edge: [] as number[], wild: false };
    }),
    bias: remap(cut.bias, 4),
    woods: remap(cut.woods),
    rocks: remap(cut.rocks),
    start: cut.start,
    next: cut.next,
    wildEdge: [],
  };
  land.regions[0]!.hx = mid;
  land.regions[0]!.hy = mid;
  // Wild edges: walkable rim tiles (not mountain, not water).
  for (let t = 0; t < n; t++) {
    const x = t % w;
    const y = (t - x) / w;
    if (x !== 0 && y !== 0 && x !== w - 1 && y !== w - 1) continue;
    if (land.flags[t]! & (CORE | WATER)) continue;
    land.flags[t] = land.flags[t]! | WILD;
    land.wildEdge.push(t);
    const r = land.regionOf[t]!;
    if (r !== NO_REGION) {
      land.regions[r]!.wild = true;
      land.regions[r]!.edge.push(t);
    }
  }
  return land;
}

/**
 * 7e: two to four creeks, each from a spring (open ground or a mountain's foot, away from the
 * vale and the river) down to a river or into another creek, along the way water would drain
 * (a priority flood up from the river, with a little noise so they wander). Never through a
 * mountain core, a region's heart or the keep's vale; a creek whose bed would have to cut more
 * than creekCut into a rise to keep running downhill is dropped. Each is carved a little below
 * its banks and flagged CREEK (STEEP cleared on it, its banks re-checked). Changes `height` and
 * `flags` in place; returns the paths, spring first.
 */
function makeCreeks(seed: number, w: number, mid: number, height: Float32Array, mountain: Float32Array, flags: Uint8Array, riverDist: Float64Array, hearts: number[]): number[][] {
  const n = w * w;
  // Region hearts (outposts and camps stand there) stay dry.
  const dry = new Uint8Array(n);
  for (const h of hearts) {
    const hx = h % w;
    const hy = (h - hx) / w;
    for (let y = Math.max(0, hy - 5); y <= Math.min(w - 1, hy + 5); y++) for (let x = Math.max(0, hx - 5); x <= Math.min(w - 1, hx + 5); x++) dry[y * w + x] = 1;
  }
  const H = (k: number): number => hash2(seed, 97000 + k);
  const want = LAND.creeks[0] + Math.floor(H(0) * (LAND.creeks[1] - LAND.creeks[0] + 0.999));
  const keepOut2 = sq(LAND.vale + 14);
  const r2 = (t: number): number => sq((t % w) + 0.5 - mid) + sq(Math.floor(t / w) + 0.5 - mid);
  const springs: number[] = [];
  const paths: number[][] = [];
  const sn = (Math.imul(seed, 7919) + 77) | 0;
  const blocked = (u: number): boolean => !!(flags[u]! & CORE) || !!dry[u] || r2(u) < keepOut2;
  // A priority flood up from the water: each tile's level is the lowest it could drain at (its own
  // height, or the lowest rim it would spill over), and `down` points one step toward the water.
  // Followed from a spring, `down` is the way a creek would run.
  const level = new Float64Array(n).fill(Infinity);
  const down = new Int32Array(n).fill(-1);
  const heap = new MinHeap(n);
  const rough = (u: number): number => height[u]! + valueNoise((u % w) / 11, Math.floor(u / w) / 11, sn) * 1.4 + valueNoise((u % w) / 4, Math.floor(u / w) / 4, sn + 1) * 0.4;
  for (let t = 0; t < n; t++) if (flags[t]! & WATER) (level[t] = height[t]!), heap.push(t, height[t]!);
  while (heap.size) {
    const t = heap.popIndex();
    const x = t % w;
    const y = (t - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ux = x + dx;
      const uy = y + dy;
      if (ux < 1 || uy < 1 || ux >= w - 1 || uy >= w - 1) continue;
      const u = uy * w + ux;
      if (level[u] !== Infinity || blocked(u)) continue;
      level[u] = Math.max(rough(u), level[t]!) + 0.002;
      down[u] = t;
      heap.push(u, level[u]!);
    }
  }
  for (let k = 1; k < 4000 && paths.length < want; k++) {
    const s0 = Math.floor(H(k) * n);
    if (mountain[s0]! > LAND.foot + 0.12 || flags[s0]! & (WATER | CORE) || down[s0]! < 0) continue;
    if (r2(s0) < sq(LAND.vale + 40) || riverDist[s0]! < 24) continue;
    if (springs.some((o) => sq((o % w) - (s0 % w)) + sq(Math.floor(o / w) - Math.floor(s0 / w)) < sq(LAND.creekGap))) continue;
    const path: number[] = [];
    for (let t = s0; !(flags[t]! & (WATER | CREEK)); t = down[t]!) path.push(t);
    if (path.length < LAND.creekMin) continue;
    // Its bed never rises; a way down that would have to cut deeper than creekCut into a rise is dropped.
    const beds: number[] = [];
    let bed = height[path[0]!]! - 0.35;
    let deep = 0;
    for (const t of path) {
      bed = Math.min(bed - 0.004, height[t]! - 0.35);
      deep = Math.max(deep, height[t]! - bed);
      beds.push(bed);
    }
    if (deep > LAND.creekCut) continue;
    springs.push(s0);
    path.forEach((t, j) => {
      height[t] = beds[j]!;
      flags[t] = (flags[t]! & ~STEEP) | CREEK;
    });
    for (const t of path) {
      const x = t % w;
      const y = (t - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
        const u = (y + dy) * w + x + dx;
        if (flags[u]! & (CREEK | WATER | CORE)) continue;
        const top = height[t]! + 0.45;
        if (height[u]! > top) height[u] = top + (height[u]! - top) * 0.55;
      }
    }
    paths.push(path);
  }
  // Steep ground round the creeks again (their banks changed).
  for (const p of paths)
    for (const t of p) {
      const x = t % w;
      const y = (t - x) / w;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const u = (y + dy) * w + x + dx;
          if (u < 0 || u >= n || flags[u]! & (CREEK | WATER)) continue;
          const ux = u % w;
          const h0 = height[u]!;
          let st = 0;
          if (ux > 0) st = Math.max(st, Math.abs(h0 - height[u - 1]!));
          if (ux < w - 1) st = Math.max(st, Math.abs(h0 - height[u + 1]!));
          if (u >= w) st = Math.max(st, Math.abs(h0 - height[u - w]!));
          if (u < n - w) st = Math.max(st, Math.abs(h0 - height[u + w]!));
          flags[u] = st / TILE > LAND.steep ? flags[u]! | STEEP : flags[u]! & ~STEEP;
        }
    }
  return paths;
}

/** Cuts a planned creek into the drawn ground: a bed that never rises, its banks eased down to it. */
function sinkCreek(w: number, path: number[], height: Float32Array, flags: Uint8Array): void {
  let bed = Infinity;
  for (const t of path) {
    bed = Math.min(bed - 0.004, height[t]! - 0.35);
    height[t] = bed;
  }
  for (const t of path) {
    const x = t % w;
    const y = (t - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const u = (y + dy) * w + x + dx;
      if (flags[u]! & (CREEK | WATER | CORE)) continue;
      const top = height[t]! + 0.45;
      if (height[u]! > top) height[u] = top + (height[u]! - top) * 0.55;
    }
  }
}

/**
 * 6d fix: how far (tiles) each mountain tile lies inside its mountain, 0 off the mountains: the
 * chamfer distance from the mountain's foot (mask ≤ 0.08) or the grid edge (+ LAND.ridgeEdge).
 */
function mountainDepth(w: number, mountain: Float32Array): Float32Array {
  const n = w * w;
  const d = new Float32Array(n);
  const D = 1.41421356;
  // Water tiles too (a spring inside a mountain gets the new, gentler height; below it the gorge
  // already pulls the mask under 0.08, so the river is the mountain's foot there).
  const inside = (t: number): boolean => mountain[t]! > 0.08;
  const edge = (x: number, y: number): number => Math.min(x, y, w - 1 - x, w - 1 - y) + 1 + LAND.ridgeEdge;
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const t = y * w + x;
      if (!inside(t)) continue;
      let v = edge(x, y);
      if (x > 0) v = Math.min(v, d[t - 1]! + 1);
      if (y > 0) v = Math.min(v, d[t - w]! + 1);
      if (x > 0 && y > 0) v = Math.min(v, d[t - w - 1]! + D);
      if (x < w - 1 && y > 0) v = Math.min(v, d[t - w + 1]! + D);
      d[t] = v;
    }
  }
  for (let y = w - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const t = y * w + x;
      if (!inside(t)) continue;
      let v = d[t]!;
      if (x < w - 1) v = Math.min(v, d[t + 1]! + 1);
      if (y < w - 1) v = Math.min(v, d[t + w]! + 1);
      if (x < w - 1 && y < w - 1) v = Math.min(v, d[t + w + 1]! + D);
      if (x > 0 && y < w - 1) v = Math.min(v, d[t + w - 1]! + D);
      d[t] = v;
    }
  }
  return d;
}

/** A soft cap: top × tanh(raw / top), by a rational fit (the land uses exact arithmetic only). */
function softCap(raw: number, top: number): number {
  const q = Math.min(3, raw / top);
  return top * Math.min(1, (q * (27 + q * q)) / (27 + 9 * q * q));
}

/** The first, sheer mountains (6d fix): only the creeks are still laid out on them. Its numbers are frozen: changing one moves creeks in towns people have built. */
function planLift(w: number, depth: Float32Array, sn: number): Float32Array {
  const out = new Float32Array(w * w);
  for (let t = 0; t < out.length; t++) {
    const v = depth[t]!;
    if (v <= 0) continue;
    const x = t % w;
    const y = (t - x) / w;
    const u = v * (0.85 + 0.3 * valueNoise(x / 30, y / 30, sn + 7));
    const up = Math.max(0, u - 9 * (0.8 + 0.4 * valueNoise(x / 26, y / 26, sn + 9)));
    const field = 0.55 + 0.8 * valueNoise(x / 45, y / 45, sn + 10);
    const r1 = 1 - Math.abs(2 * valueNoise(x / 9, y / 9, sn + 8) - 1);
    const r2 = 1 - Math.abs(2 * valueNoise(x / 3.5, y / 3.5, sn + 11) - 1);
    out[t] = softCap((u * u) / (u + 3) + 3.2 * ((up * up) / (up + 4)) * field * (0.3 + 1.0 * (r1 * r1 * (0.75 + 0.25 * r2))), 150);
  }
  return out;
}

/**
 * Nature look (owner: "The mountain is way too steep"): the mountains' height over the land. They
 * ease in at the foot, climb about LAND.mtnSlope m per tile, then above the treeline at a rate that
 * changes along the range (no two summits alike) with broad spurs and gullies, no spires; soft-capped
 * toward LAND.mtnTop. Then no face stands steeper than loose rock lies: each tile at most about
 * LAND.mtnSteep m above its neighbours. Stage 4: that is only how high the range stands; its
 * ridges, gullies and rock steps are then carved into it (`carvedLift`).
 */
function mountainLift(w: number, depth: Float32Array, sn: number): { lift: Float32Array; step: Float32Array } {
  const n = w * w;
  const now = new Float32Array(n);
  const step = new Float32Array(n);
  for (let t = 0; t < n; t++) {
    const v = depth[t]!;
    if (v <= 0) continue;
    const x = t % w;
    const y = (t - x) / w;
    const u = v * (0.8 + 0.4 * valueNoise(x / 30, y / 30, sn + 7));
    const up = Math.max(0, u - LAND.treeline * (0.8 + 0.4 * valueNoise(x / 26, y / 26, sn + 9)));
    const field = 0.45 + 1.1 * valueNoise(x / 38, y / 38, sn + 10);
    const r1 = 1 - Math.abs(2 * valueNoise(x / 15, y / 15, sn + 8) - 1);
    const r2 = 1 - Math.abs(2 * valueNoise(x / 6, y / 6, sn + 11) - 1);
    now[t] = softCap(LAND.mtnSlope * ((u * u) / (u + 4)) + LAND.mtnClimb * ((up * up) / (up + 5)) * field * (0.5 + 0.7 * r1 + 0.2 * r2), LAND.mtnTop);
    step[t] = LAND.mtnSteep * (0.75 + 0.5 * valueNoise(x / 11, y / 11, sn + 12));
  }
  slack(w, depth, step, now);
  return { lift: now, step };
}

/** The mountains' drawn shape: gullies and sharp ribs carved to the height `env`, then rock steps that hold ledges, nowhere steeper than `step` allows (a third more on the bare rock). */
function carvedLift(w: number, depth: Float32Array, sn: number, env: Float32Array, step: Float32Array): Float32Array {
  const now = new Float32Array(w * w);
  const on = new Uint8Array(w * w);
  // Hard and soft rock in patches of no one size, so gullies don't come evenly spaced and a ridge isn't a row of teeth.
  const hard = new Float32Array(w * w);
  for (let t = 0; t < now.length; t++) {
    if (depth[t]! <= 0) continue;
    on[t] = 1;
    const x = t % w;
    const y = (t - x) / w;
    const k = 0.6 * valueNoise(x / 19 + 3, y / 19, sn + 14) + 0.4 * valueNoise(x / 8, y / 8, sn + 15);
    hard[t] = 0.55 + 1.9 * k * k;
  }
  const cut = carve({ w, h: w, cell: TILE, env, steep: LAND.mtnRib, rill: LAND.mtnRill, reach: LAND.mtnReach, seed: sn, rounds: 14, hard });
  const soft = blurOn(cut, on, w, w, 3);
  const low = blurOn(env, on, w, w, 6);
  for (let t = 0; t < now.length; t++) {
    if (depth[t]! <= 0) continue;
    const x = t % w;
    const y = (t - x) / w;
    // The ribs stand out more than water alone leaves them.
    let h = Math.max(0, cut[t]! * 1.06 + 0.4 * (cut[t]! - soft[t]!));
    // Along the crest some saddles are filled, so peaks run together into long shoulders, and some summits stand well over others.
    const crest = smooth(1, 1.35, env[t]! / Math.max(0.5, low[t]!));
    const join = smooth(0.42, 0.62, valueNoise(x / 13 + 7, y / 13, sn + 16));
    if (h < env[t]!) h += (env[t]! - h) * 0.85 * join * crest;
    h *= 1 + (valueNoise(x / 16, y / 16 + 5, sn + 17) - 0.5) * 0.5 * crest;
    // Bands of harder rock: a step up, then a ledge; tilted, broken along the face, none on the grassy foot.
    const rise = 7;
    const at = h / rise + (x * 0.035 + y * 0.02) + 1.6 * valueNoise(x / 9, y / 9, sn + 13);
    const f = at - Math.floor(at);
    const hard = smooth(0.4, 0.62, valueNoise(x / 12, y / 12, sn + 14)) * smooth(14, 26, h);
    // Outcrops: small knobs and notches in the bare rock, so its ridges are never a smooth line.
    const knob = 1 - Math.abs(2 * valueNoise(x / 4.2, y / 4.2, sn + 15) - 1);
    const rough = (knob * knob - 0.4) * 3.4 * smooth(13, 30, h);
    now[t] = Math.max(0, h + rise * (smooth(0.3, 0.8, f) - f) * 0.7 * hard + rough);
    step[t] = step[t]! * (1 + 0.35 * smooth(16, 30, h));
  }
  slack(w, depth, step, now);
  return now;
}

/** No tile more than `step` above its neighbours: swept both ways, twice. */
function slack(w: number, depth: Float32Array, step: Float32Array, now: Float32Array): void {
  const n = w * w;
  const D = 1.41421356;
  for (let pass = 0; pass < 4; pass++) {
    const f = pass & 1 ? -1 : 1;
    for (let k = 0; k < n; k++) {
      const t = f > 0 ? k : n - 1 - k;
      if (depth[t]! <= 0) continue;
      const x = t % w;
      const y = (t - x) / w;
      const s = step[t]!;
      let h = now[t]!;
      const back = f > 0 ? x > 0 : x < w - 1;
      const fore = f > 0 ? x < w - 1 : x > 0;
      if (back) h = Math.min(h, now[t - f]! + s);
      if (f > 0 ? y > 0 : y < w - 1) {
        h = Math.min(h, now[t - f * w]! + s);
        if (back) h = Math.min(h, now[t - f * w - f]! + s * D);
        if (fore) h = Math.min(h, now[t - f * w + f]! + s * D);
      }
      now[t] = h;
    }
  }
}

/** Half the river's width at path index `along` of `points` (the tributary narrower, both widening downstream). */
export function halfAt(which: number, along: number, points: number): number {
  if (which < 0) return 0;
  const f = along / Math.max(1, points - 1);
  const [a, b] = LAND.riverHalf;
  return which === 0 ? a + (b - a) * f : a * 0.8 + (a - a * 0.8) * f;
}

/**
 * A wandering 4-connected tile path through control points: each segment's midpoint pushed
 * sideways by the seed (amp shrinking each pass), then smoothed (Chaikin). Points past the grid
 * end the path at the edge.
 */
export function tracePath(ctrl: Pt[], w: number, seed: number, salt: number, amp: number): number[] {
  let pts = ctrl.map((p) => ({ ...p }));
  let a = amp / 100;
  for (let pass = 0; pass < 4; pass++) {
    const next: Pt[] = [pts[0]!];
    for (let i = 0; i + 1 < pts.length; i++) {
      const p = pts[i]!;
      const q = pts[i + 1]!;
      const k = (hash2(seed, 91000 + salt * 50 + pass * 1000 + i) - 0.5) * 2 * a;
      next.push({ x: (p.x + q.x) / 2 - (q.y - p.y) * k, y: (p.y + q.y) / 2 + (q.x - p.x) * k });
      next.push(q);
    }
    pts = next;
    a *= 0.62;
  }
  for (let pass = 0; pass < 2; pass++) {
    const next: Pt[] = [pts[0]!];
    for (let i = 0; i + 1 < pts.length; i++) {
      const p = pts[i]!;
      const q = pts[i + 1]!;
      next.push({ x: p.x * 0.75 + q.x * 0.25, y: p.y * 0.75 + q.y * 0.25 });
      next.push({ x: p.x * 0.25 + q.x * 0.75, y: p.y * 0.25 + q.y * 0.75 });
    }
    next.push(pts[pts.length - 1]!);
    pts = next;
  }
  const out: number[] = [];
  let lx = -1;
  let ly = -1;
  const add = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= w) return false;
    if (x === lx && y === ly) return true;
    if (lx >= 0 && x !== lx && y !== ly) {
      // Diagonal step: go through a side tile so the path stays 4-connected.
      if (!add(x, ly)) return false;
    }
    if (out.length > 1 && out[out.length - 2] === y * w + x) {
      out.pop(); // a step straight back: drop the spur
    } else out.push(y * w + x);
    lx = x;
    ly = y;
    return true;
  };
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y))));
    for (let s = 0; s < steps; s++) {
      const f = s / steps;
      if (!add(Math.floor(p.x + (q.x - p.x) * f), Math.floor(p.y + (q.y - p.y) * f))) return out;
    }
  }
  const last = pts[pts.length - 1]!;
  add(Math.floor(last.x), Math.floor(last.y));
  return out;
}

/** Distance (tiles, 8-way chamfer) to the nearest river path tile, which river, and the index along it. */
function riverDistance(w: number, paths: number[][]): { dist: Float64Array; which: Int8Array; along: Int32Array } {
  const n = w * w;
  const dist = new Float64Array(n).fill(1e9);
  const which = new Int8Array(n).fill(-1);
  const along = new Int32Array(n);
  const heap = new MinHeap(n * 8 + 4096);
  paths.forEach((p, k) =>
    p.forEach((t, i) => {
      if (dist[t]! === 0) return;
      dist[t] = 0;
      which[t] = k;
      along[t] = i;
      heap.push(t, 0);
    }),
  );
  while (heap.size > 0) {
    const t = heap.popIndex();
    const d = heap.lastKey;
    if (d > dist[t]!) continue;
    const x = t % w;
    const y = (t - x) / w;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= w) continue;
        const o = ny * w + nx;
        const nd = d + (dx && dy ? SQRT2 : 1);
        if (nd < dist[o]!) {
          dist[o] = nd;
          which[o] = which[t]!;
          along[o] = along[t]!;
          heap.push(o, nd);
        }
      }
    }
  }
  return { dist, which, along };
}

/** Walkable tiles (water crossable) cut off from the keep by mountain cores become cores too. */
function fillPockets(w: number, flags: Uint8Array, mid: number): void {
  const n = w * w;
  const seen = new Uint8Array(n);
  const q = new Int32Array(n);
  let tail = 0;
  const s = mid * w + mid;
  seen[s] = 1;
  q[tail++] = s;
  for (let head = 0; head < tail; head++) {
    const t = q[head]!;
    const x = t % w;
    for (const o of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w]) {
      if (o < 0 || o >= n || seen[o] || flags[o]! & CORE) continue;
      seen[o] = 1;
      q[tail++] = o;
    }
  }
  for (let t = 0; t < n; t++) if (!seen[t] && !(flags[t]! & CORE)) flags[t] = (flags[t]! & ~(FOOT | WATER)) | CORE;
}

// ---- cache ----

const cache = new Map<string, Land>();

/** The land for a seed (and size), built once and kept (a few at most). */
export function landFor(seed: number, w = LAND.size): Land {
  const key = `${seed}:${w}`;
  let l = cache.get(key);
  if (!l) {
    l = makeLand(seed, w);
    if (cache.size >= 3) cache.delete(cache.keys().next().value!);
    cache.set(key, l);
  }
  return l;
}

/** Can a walker stand on (or cross) tile t: not a mountain core, and water only at a ford. */
export function walkable(land: Land, t: number): boolean {
  const f = land.flags[t]!;
  return !(f & CORE) && (!(f & WATER) || (f & FORD) !== 0);
}

/** Can anything be built on tile t: dry, not a ford, not a creek, not a mountain core, not too steep (7e: walls may cross a creek; see groundProblem). */
export function buildable(land: Land, t: number): boolean {
  return (land.flags[t]! & (WATER | FORD | CORE | STEEP | CREEK)) === 0;
}
