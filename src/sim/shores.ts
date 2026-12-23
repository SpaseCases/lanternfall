// Nature look, stage 5: the drawn courses of the rivers and creeks. The sim's water is whole tiles
// along a stepped path; here each path becomes a smooth line with a width, a surface that only
// runs down, and how hard it bends, and every tile corner near it learns how far it lies from the
// drawn shore. The land (`buildSurface` in `land.ts`), the ground's paint, the water's mesh and the
// plants on the banks all read this one shape, so the shoreline is the same smooth curve in each.
// Render-only: the sim's water, ford and creek tiles are unchanged, and nothing in the sim calls it.

import { TILE } from './config.ts';
import { halfAt } from './landgen.ts';
import { hash2 } from './rng.ts';
import type { Valley } from './valley.ts';

/** How far (m) past the shore corners still know their water. */
export const SHORE_REACH = 14;
/** Half a creek's drawn width (m), before it wanders. */
const CREEK_HALF = 1.65;
const FORD_BIT = 2;
/** How far (m) a river is drawn on past the valley's edge, how much it falls on the way (m a m), and how wide its gorge swings. */
export const EXIT_RUN = 280;
export const EXIT_FALL = 0.012;
const EXIT_SWING = 112;
/** Path points over which a river grows from its spring to its full width. */
const SPRING_RUN = 12;
const step01 = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export interface Stream {
  river: boolean;
  /** 9d: a pond: no current. */
  still?: boolean;
  /** The middle line's points (m), the metres run so far, half the width (m) and the surface (m). */
  x: Float32Array;
  z: Float32Array;
  s: Float32Array;
  half: Float32Array;
  level: Float32Array;
  /** How hard it bends: + to its right (the side of +c), -1..1. */
  bend: Float32Array;
  /** 1 on a ford, 0 off it, eased between. */
  ford: Float32Array;
  /** How steeply it runs (m down per m). */
  drop: Float32Array;
  /** Half the width of the stream it runs into: its own water stops at that one's middle. */
  joins?: number;
  /** Where it leaves the valley, with its half width and its surface there. */
  exit?: Exit & { half: number; level: number };
}

/** Where a river leaves the valley: the point on its edge tile, straight out from there (n), and how its course wanders as it goes. */
export interface Exit {
  ex: number;
  ez: number;
  nx: number;
  nz: number;
  /** Which way the gorge swings, and how aslant the river meets the edge. */
  swing: number;
  lean: number;
}
/** How far a river's course lies to the side (m, + to the left of `n`) `a` m past the edge: on as it came, then a slow swing out and back, so the gorge never opens a straight view out. */
export const exitOff = (e: Exit, a: number): number => e.lean * 40 * (1 - Math.exp(-a / 40)) + (e.swing * EXIT_SWING * (1 - Math.cos((Math.PI * a) / 170))) / 2;
/** The exit of a river whose eased course is x, z over the tiles of `path`; null when it ends inside the valley. */
export function exitOf(path: readonly number[], x: Float32Array, z: Float32Array, w: number, swing: number): Exit | null {
  const n = path.length;
  const t = path[n - 1]!;
  const tx = t % w, ty = Math.floor(t / w);
  const nx = tx === 0 ? -1 : tx === w - 1 ? 1 : 0;
  const nz = nx ? 0 : ty === 0 ? -1 : ty === w - 1 ? 1 : 0;
  if (!nx && !nz) return null;
  const b = Math.max(0, n - 6);
  const dx = x[n - 1]! - x[b]!, dz = z[n - 1]! - z[b]!;
  const out = Math.max(0.1, dx * nx + dz * nz);
  return { ex: x[n - 1]!, ez: z[n - 1]!, nx, nz, swing, lean: Math.max(-1.2, Math.min(1.2, (dx * -nz + dz * nx) / out)) };
}

/** Corners near one stream (sparse): which, and where they lie along and across it. */
export interface Reach {
  k: Int32Array;
  /** Metres along, metres across (+ to its right), half width, surface, bend, ford and drop there. */
  s: Float32Array;
  c: Float32Array;
  half: Float32Array;
  level: Float32Array;
  bend: Float32Array;
  ford: Float32Array;
  drop: Float32Array;
  /** The current's direction (unit). */
  fx: Float32Array;
  fz: Float32Array;
}

export interface Shores {
  streams: Stream[];
  reaches: Reach[];
  /** Per corner: metres to the drawn shore, negative in the water, SHORE_REACH far from any. */
  dist: Float32Array;
  /** Per corner: the nearest water's surface (m), its stream (-1 none), + on an inner bend, ford. */
  level: Float32Array;
  owner: Int8Array;
  bend: Float32Array;
  ford: Float32Array;
}

/** A running mean over ±r points, `n` times; the ends stay put. */
function ease(a: Float32Array, r: number, n: number): Float32Array {
  let f = a;
  for (let pass = 0; pass < n; pass++) {
    const o = new Float32Array(f.length);
    for (let i = 0; i < f.length; i++) {
      const m = Math.min(r, i, f.length - 1 - i);
      let sum = 0;
      for (let j = -m; j <= m; j++) sum += f[i + j]!;
      o[i] = sum / (2 * m + 1);
    }
    f = o;
  }
  return f;
}

function makeStream(river: boolean, x: Float32Array, z: Float32Array, half: Float32Array, level: Float32Array, ford: Float32Array): Stream {
  const n = x.length;
  const s = new Float32Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1]! + Math.hypot(x[i]! - x[i - 1]!, z[i]! - z[i - 1]!);
  let bend = new Float32Array(n);
  const drop = new Float32Array(n);
  const D = river ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - D), b = Math.min(n - 1, i + D);
    const ax = x[i]! - x[a]!, az = z[i]! - z[a]!, bx = x[b]! - x[i]!, bz = z[b]! - z[i]!;
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    if (la > 0.01 && lb > 0.01) bend[i] = Math.max(-1, Math.min(1, ((ax * bz - az * bx) / (la * lb)) * 1.6));
    drop[i] = Math.max(0, (level[a]! - level[b]!) / Math.max(1, s[b]! - s[a]!));
  }
  bend = ease(bend, 3, 2) as Float32Array<ArrayBuffer>;
  return { river, x, z, s, half, level, bend, ford, drop: ease(drop, 2, 1) };
}

/** The point of a stream nearest x, z: [index, metres away]. */
function nearestOn(st: Stream, x: number, z: number): [number, number] {
  let bi = 0, bd = Infinity;
  for (let i = 0; i < st.x.length; i++) {
    const d = Math.hypot(st.x[i]! - x, st.z[i]! - z);
    if (d < bd) (bd = d), (bi = i);
  }
  return [bi, bd];
}

/** The rivers' and creeks' smooth courses. `depth`, `creekRise`: the surface over a river's bed and over a creek tile's height. */
export function makeStreams(v: Valley, depth: number, creekRise: number): Stream[] {
  const w = v.w;
  const out: Stream[] = [];
  // A tributary ends in the middle of its river; so does a creek, at the river's own surface.
  const join = (path: readonly number[], among: readonly Stream[]): [Stream, number] | null => {
    const e = path[path.length - 1]!;
    let best: [Stream, number] | null = null, bd = Infinity;
    for (const st of among) {
      const [i, d] = nearestOn(st, ((e % w) + 0.5) * TILE, (Math.floor(e / w) + 0.5) * TILE);
      if (d - st.half[i]! < bd) (bd = d - st.half[i]!), (best = [st, i]);
    }
    return bd < 6 ? best : null;
  };
  /** The way on from a line's end to the middle of the stream it joins, `down` points downstream. */
  const onto = (x: Float32Array, z: Float32Array, st: Stream, j: number, down: number): [number[], number[]] => {
    const jj = Math.min(st.x.length - 1, j + down);
    const n = x.length;
    const steps = Math.max(1, Math.round(Math.hypot(st.x[jj]! - x[n - 1]!, st.z[jj]! - z[n - 1]!) / TILE));
    const ex: number[] = [], ez: number[] = [];
    for (let i = 1; i <= steps; i++) ex.push(x[n - 1]! + ((st.x[jj]! - x[n - 1]!) * i) / steps), ez.push(z[n - 1]! + ((st.z[jj]! - z[n - 1]!) * i) / steps);
    return [ex, ez];
  };
  const line = (path: readonly number[]): [Float32Array, Float32Array] => [Float32Array.from(path, (t) => ((t % w) + 0.5) * TILE), Float32Array.from(path, (t) => (Math.floor(t / w) + 0.5) * TILE)];
  v.rivers.forEach((r, id) => {
    const p = r.path.slice();
    let [x, z] = line(p);
    x = ease(x, 3, 3);
    z = ease(z, 3, 3);
    const n = p.length;
    const half = new Float32Array(n);
    const level = new Float32Array(n);
    const ford = new Float32Array(n);
    let lo = Infinity;
    for (let i = 0; i < n; i++) {
      // A tile is water when its middle lies within `halfAt`; a little wider, so few wet tiles are drawn dry or dry ones wet.
      // It rises small among the rocks of its mountainside, where nobody walks.
      half[i] = (halfAt(id, i, n) + 0.3) * TILE * (0.35 + 0.65 * step01(i / SPRING_RUN));
      lo = Math.min(lo, r.bed[i]! + depth);
      level[i] = lo;
    }
    // The shallows reach a tile past where people wade across, up and down the stream.
    for (let i = 0; i < n; i++) for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 1); j++) if (v.flags[p[j]!]! & FORD_BIT) ford[i] = 1;
    // Past the valley's edge it runs straight on, so the corners on the edge know it too.
    const ex: number[] = [], ez: number[] = [];
    const exit = exitOf(p, x, z, w, hash2(v.seed, 4411 + r.id) < 0.5 ? -1 : 1);
    const into = exit || !out.length ? null : join(p, out);
    let fall = 0;
    if (exit) {
      for (let a = TILE; a <= EXIT_RUN; a += TILE) {
        const o = exitOff(exit, a);
        ex.push(exit.ex + exit.nx * a - exit.nz * o);
        ez.push(exit.ez + exit.nz * a + exit.nx * o);
      }
      fall = EXIT_FALL * TILE;
    } else if (into) {
      const [mx, mz] = onto(x, z, into[0], into[1], 3);
      ex.push(...mx);
      ez.push(...mz);
      // The bigger river backs up into it: the two surfaces are one where they meet.
      const to = into[0].level[into[1]]!;
      for (let i = 0; i < n; i++) level[i] = Math.max(level[i]!, to);
      // It comes down to it slowly, with no drop at the mouth.
      for (let i = n - 1; i >= 0 && i > n - 40; i--) level[i] = to + (level[i]! - to) * step01((n - 1 - i) / 40);
    }
    const more = (a: Float32Array, b: readonly number[]): Float32Array => Float32Array.from([...a, ...b]);
    const hold = (a: Float32Array, down = 0): Float32Array => more(a, ex.map((_, i) => a[n - 1]! - down * (i + 1)));
    let X = more(x, ex), Z = more(z, ez);
    if (into) (X = ease(X, 1, 4)), (Z = ease(Z, 1, 4));
    const st = makeStream(true, X, Z, hold(half), ease(hold(level, fall), 3, 2), ease(hold(ford), 2, 2));
    if (exit) st.exit = { ...exit, half: half[n - 1]!, level: st.level[n - 1]! };
    if (into) st.joins = into[0].half[into[1]]!;
    out.push(st);
  });
  v.creeks.forEach((p, id) => {
    const into = join(p, out);
    let [x, z] = line(p);
    let level = Float32Array.from(p, (t) => v.height[t]! + creekRise);
    if (into) {
      const [st, j] = into;
      // Run on to the river's middle, a little downstream.
      const [ex, ez] = onto(x, z, st, j, st.river ? 3 : 1);
      const el = ex.map(() => st.level[j]!);
      x = Float32Array.from([...x, ...ex]);
      z = Float32Array.from([...z, ...ez]);
      level = Float32Array.from([...level, ...el]);
      // The river backs up into a creek whose bed lies lower than its surface.
      const to = st.level[j]!;
      for (let i = 0; i < level.length; i++) level[i] = Math.max(level[i]!, to);
    }
    for (let i = 1; i < level.length; i++) level[i] = Math.min(level[i]!, level[i - 1]!);
    x = ease(x, 1, 4);
    z = ease(z, 1, 4);
    const half = new Float32Array(x.length);
    for (let i = 0; i < half.length; i++) {
      // Narrow at the spring, wandering a little wider and tighter on its way down.
      const a = i * 0.23 + id * 2.1;
      half[i] = CREEK_HALF * Math.min(1, 0.62 + i * 0.06) + 0.22 * Math.sin(a) + 0.14 * Math.sin(a * 2.7 + 1);
    }
    const st = makeStream(false, x, z, half, ease(level, 1, 2), new Float32Array(x.length));
    if (into) st.joins = into[0].half[into[1]]!;
    out.push(st);
  });
  // 9d: a pond is a short, broad water that runs nowhere, a little wider than its tiles like the rivers.
  for (const p of v.ponds) {
    const n = p.line.length;
    const st = makeStream(true, Float32Array.from(p.line, (q) => q[0] * TILE), Float32Array.from(p.line, (q) => q[1] * TILE), Float32Array.from(p.line, (q) => (q[2] + 0.3) * TILE), new Float32Array(n).fill(p.level), new Float32Array(n));
    st.bend.fill(0);
    st.still = true;
    out.push(st);
  }
  return out;
}

/** Every corner near a stream: where it lies along and across it. */
function reachOf(st: Stream, w: number, seen: Float32Array): Reach {
  const W = w + 1;
  const n = st.x.length;
  const list: number[] = [];
  // Which segment and how far along it, per corner (`seen` holds the least distance, Infinity between calls).
  const at = new Map<number, number>();
  for (let i = 0; i < n - 1; i++) {
    const ax = st.x[i]!, az = st.z[i]!, dx = st.x[i + 1]! - ax, dz = st.z[i + 1]! - az;
    const l2 = dx * dx + dz * dz || 1e-6;
    const R = Math.max(st.half[i]!, st.half[i + 1]!) + SHORE_REACH;
    const x0 = Math.max(0, Math.ceil((Math.min(ax, ax + dx) - R) / TILE)), x1 = Math.min(w, Math.floor((Math.max(ax, ax + dx) + R) / TILE));
    const z0 = Math.max(0, Math.ceil((Math.min(az, az + dz) - R) / TILE)), z1 = Math.min(w, Math.floor((Math.max(az, az + dz) + R) / TILE));
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const px = cx * TILE - ax, pz = cz * TILE - az;
        const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / l2));
        const d = Math.hypot(px - dx * t, pz - dz * t);
        const k = cz * W + cx;
        if (d > R || d >= seen[k]!) continue;
        if (seen[k] === Infinity) list.push(k);
        seen[k] = d;
        at.set(k, i + Math.min(0.99999, t));
      }
    }
  }
  const m = list.length;
  const f = (): Float32Array => new Float32Array(m);
  const r: Reach = { k: Int32Array.from(list), s: f(), c: f(), half: f(), level: f(), bend: f(), ford: f(), drop: f(), fx: f(), fz: f() };
  for (let j = 0; j < m; j++) {
    const k = list[j]!;
    const a = at.get(k)!;
    const i = Math.min(n - 2, Math.floor(a));
    const t = a - i;
    const mix = (q: Float32Array): number => q[i]! + (q[i + 1]! - q[i]!) * t;
    const cx = (k % W) * TILE, cz = Math.floor(k / W) * TILE;
    // The current's direction eased from one piece of the line to the next.
    const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 2);
    let fx = st.x[i1]! - st.x[i0]!, fz = st.z[i1]! - st.z[i0]!;
    const l = Math.hypot(fx, fz) || 1;
    fx /= l;
    fz /= l;
    const sx = st.x[i + 1]! - st.x[i]!, sz = st.z[i + 1]! - st.z[i]!;
    const side = sx * (cz - st.z[i]!) - sz * (cx - st.x[i]!) >= 0 ? 1 : -1;
    r.s[j] = mix(st.s);
    r.c[j] = side * seen[k]!;
    r.half[j] = mix(st.half);
    r.level[j] = mix(st.level);
    r.bend[j] = mix(st.bend) * side;
    r.ford[j] = mix(st.ford);
    r.drop[j] = mix(st.drop);
    r.fx[j] = fx;
    r.fz[j] = fz;
  }
  for (const k of list) seen[k] = Infinity;
  return r;
}

export function makeShores(v: Valley, depth: number, creekRise: number): Shores {
  const w = v.w;
  const N = (w + 1) * (w + 1);
  const streams = makeStreams(v, depth, creekRise);
  const seen = new Float32Array(N).fill(Infinity);
  const reaches = streams.map((st) => reachOf(st, w, seen));
  const dist = new Float32Array(N).fill(SHORE_REACH);
  const level = new Float32Array(N).fill(NaN);
  const owner = new Int8Array(N).fill(-1);
  const bend = new Float32Array(N);
  const ford = new Float32Array(N);
  reaches.forEach((r, id) => {
    for (let j = 0; j < r.k.length; j++) {
      const k = r.k[j]!;
      const d = Math.abs(r.c[j]!) - r.half[j]!;
      const was = dist[k]!;
      if (d >= was) continue;
      dist[k] = d;
      level[k] = r.level[j]!;
      owner[k] = id;
      bend[k] = r.bend[j]!;
      ford[k] = r.ford[j]!;
    }
  });
  // Where two waters meet, the spit between them is rounded off a little (a smooth minimum).
  const sum = new Float32Array(N);
  for (const r of reaches) for (let j = 0; j < r.k.length; j++) sum[r.k[j]!] = sum[r.k[j]!]! + Math.exp(-(Math.abs(r.c[j]!) - r.half[j]!) / 0.9);
  for (let k = 0; k < N; k++) if (owner[k]! >= 0 && dist[k]! > -2 && dist[k]! < 6) dist[k] = Math.min(dist[k]!, -0.9 * Math.log(sum[k]!));
  return { streams, reaches, dist, level, owner, bend, ford };
}
