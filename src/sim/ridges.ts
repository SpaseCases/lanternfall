// Mountains carved by running water (nature look, stage 4; owner: "I like the new mountain height,
// just make them look better"). Given how high a range stands (its envelope), finds the ridges and
// gullies rain would have cut into it: every cell drains to a lower neighbour, the more water comes
// down a cell the gentler its bed lies, and where little water runs the rock stands as steep as it
// can. Solved over and over until the divides settle, that is a tree of gullies with sharp ribs
// between them. The result is scaled back to the envelope, so the range is as high as it was.
// Pure, and exact arithmetic only (+, ×, ÷), like the rest of the land.

import { hash2 } from './rng.ts';

export interface Carve {
  /** Cells across and down, and a cell's size (m). */
  w: number;
  h: number;
  cell: number;
  /** The envelope (m): 0 or less is off the range, where the water runs out. */
  env: Float32Array;
  /** Slope (rise over run) of rock no stream has worn, and the catchment (m²) from which one does. */
  steep: number;
  rill: number;
  /** How far round (cells) the carved shape is scaled to the envelope. */
  reach: number;
  seed: number;
  /** Rounds of drainage; more settle the divides further. */
  rounds: number;
  /** How hard the rock is, per cell (1 = as `rill` says): hard rock keeps its slope under a stream, so gullies are few there; soft rock is cut deep. Uneven rock makes uneven ridges. */
  hard?: Float32Array;
}

/** A blur over `r` cells, twice, counting only cells on the range. */
export function blurOn(f: Float32Array, on: Uint8Array, w: number, h: number, r: number): Float32Array {
  let a = f;
  for (let pass = 0; pass < 4; pass++) {
    const flat = pass % 2 === 0;
    const out = new Float32Array(f.length);
    const lines = flat ? h : w;
    const len = flat ? w : h;
    const dt = flat ? 1 : w;
    for (let l = 0; l < lines; l++) {
      const t0 = flat ? l * w : l;
      let sum = 0;
      let k = 0;
      for (let i = -r; i < len; i++) {
        const add = i + r;
        if (add < len && on[t0 + add * dt]) (sum += a[t0 + add * dt]!), k++;
        const drop = i - r - 1;
        if (drop >= 0 && on[t0 + drop * dt]) (sum -= a[t0 + drop * dt]!), k--;
        if (i >= 0 && on[t0 + i * dt]) out[t0 + i * dt] = k > 0 ? sum / k : 0;
      }
    }
    a = out;
  }
  return a;
}

/** The carved heights (m), 0 off the range. */
export function carve(c: Carve): Float32Array {
  const { w, h, cell, env } = c;
  const n = w * h;
  const D = 1.41421356;
  const on = new Uint8Array(n);
  let count = 0;
  for (let t = 0; t < n; t++) if (env[t]! > 0) (on[t] = 1), count++;
  const out = new Float32Array(n);
  if (!count) return out;
  // A border row round the grid, so a neighbour is always a cell. It is a wall: a range that goes on past the grid drains into it.
  const W = w + 2;
  const N = W * (h + 2);
  const cells = new Int32Array(count);
  const at = new Int32Array(N).fill(-1);
  for (let t = 0, k = 0; t < n; t++) {
    if (!on[t]) continue;
    const p = ((t - (t % w)) / w + 1) * W + (t % w) + 1;
    cells[k] = p;
    at[p] = k++;
  }
  const step = [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1];
  const far = [1, 1, 1, 1, D, D, D, D];
  const H = new Float64Array(N);
  // First streams: the cheapest way out over rough ground (a heap), so every cell has a lower neighbour.
  H.fill(Infinity);
  const heap: number[] = [];
  const up = (i: number): void => {
    const p = heap[i]!;
    while (i > 0) {
      const q = (i - 1) >> 1;
      if (H[heap[q]!]! <= H[p]!) break;
      heap[i] = heap[q]!;
      i = q;
    }
    heap[i] = p;
  };
  const pop = (): number => {
    const top = heap[0]!;
    const p = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let q = 2 * i + 1;
        if (q >= heap.length) break;
        if (q + 1 < heap.length && H[heap[q + 1]!]! < H[heap[q]!]!) q++;
        if (H[heap[q]!]! >= H[p]!) break;
        heap[i] = heap[q]!;
        i = q;
      }
      heap[i] = p;
    }
    return top;
  };
  for (let t = 0; t < n; t++) if (!on[t]) H[((t - (t % w)) / w + 1) * W + (t % w) + 1] = 0;
  const done = new Uint8Array(N);
  const rough = new Float64Array(count);
  const tough = new Float64Array(count).fill(1);
  if (c.hard) for (let t = 0; t < n; t++) if (on[t]) tough[at[((t - (t % w)) / w + 1) * W + (t % w) + 1]!] = c.hard[t]!;
  for (let k = 0; k < count; k++) {
    const p = cells[k]!;
    rough[k] = 0.35 + 1.3 * hash2(p, c.seed);
    for (let i = 0; i < 8; i++) if (at[p + step[i]!]! < 0) H[p] = Math.min(H[p]!, H[p + step[i]!]! + rough[k]! * far[i]!);
    if (H[p]! < Infinity) heap.push(p), up(heap.length - 1);
  }
  while (heap.length) {
    const p = pop();
    if (done[p]) continue;
    done[p] = 1;
    for (let i = 0; i < 8; i++) {
      const q = p + step[i]!;
      const k = at[q]!;
      if (k < 0 || done[q]) continue;
      const v = H[p]! + rough[k]! * far[i]!;
      if (v < H[q]!) (H[q] = v), heap.push(q), up(heap.length - 1);
    }
  }
  const to = new Int32Array(count);
  const run = new Float64Array(count);
  const kids = new Int32Array(count + 1);
  const next = new Int32Array(count);
  const order = new Int32Array(count);
  const water = new Int32Array(count);
  // How gently a stream lies by how many cells drain through it: 1 / √(catchment / rill), at most 1.
  // The roots by Newton's rule from the one before (exact arithmetic, and no √ needed).
  const worn = new Float64Array(count + 1);
  let root = 1;
  for (let i = 1; i <= count; i++) {
    const q = Math.max(1, (i * cell * cell) / c.rill);
    for (let j = 0; j < 3; j++) root = (root + q / root) / 2;
    worn[i] = 1 / root;
  }
  for (let round = 0; round < c.rounds; round++) {
    // Each cell drains down its steepest side; -1: straight off the range.
    kids.fill(0);
    for (let k = 0; k < count; k++) {
      const p = cells[k]!;
      let best = -1;
      let b = 0;
      for (let i = 0; i < 8; i++) {
        const s = (H[p]! - H[p + step[i]!]!) / far[i]!;
        if (s > best) (best = s), (b = i);
      }
      to[k] = at[p + step[b]!]!;
      run[k] = far[b]! * cell;
      if (to[k]! >= 0) kids[to[k]! + 1]!++;
    }
    // From the outlets up, each cell after the one it drains to.
    for (let k = 0; k < count; k++) kids[k + 1]! += kids[k]!;
    const slot = kids.slice(0, count);
    for (let k = 0; k < count; k++) if (to[k]! >= 0) next[slot[to[k]!]!++] = k;
    let e = 0;
    for (let k = 0; k < count; k++) if (to[k]! < 0) order[e++] = k;
    for (let i = 0; i < e; i++) for (let j = kids[order[i]!]!; j < kids[order[i]! + 1]!; j++) order[e++] = next[j]!;
    water.fill(1);
    for (let i = e - 1; i >= 0; i--) {
      const k = order[i]!;
      if (to[k]! >= 0) water[to[k]!]! += water[k]!;
    }
    for (let i = 0; i < e; i++) {
      const k = order[i]!;
      const s = c.steep * Math.min(1, worn[water[k]!]! * tough[k]!) * (0.8 + 0.25 * rough[k]!);
      H[cells[k]!] = (to[k]! >= 0 ? H[cells[to[k]!]!]! : 0) + s * run[k]!;
    }
  }
  const raw = new Float32Array(n);
  for (let k = 0; k < count; k++) {
    const p = cells[k]!;
    raw[((p - (p % W)) / W - 1) * w + (p % W) - 1] = H[p]!;
  }
  const lowEnv = blurOn(env, on, w, h, c.reach);
  const lowRaw = blurOn(raw, on, w, h, c.reach);
  for (let t = 0; t < n; t++) if (on[t]) out[t] = (raw[t]! * lowEnv[t]!) / Math.max(0.01, lowRaw[t]!);
  return out;
}
