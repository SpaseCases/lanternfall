// 6b: top-down PNG of a generated land (src/sim/landgen.ts): relief shading, mountains (rock,
// snow on the peaks), the river and its fords, regions by kind, borders, region numbers, bandit
// camps, the start pair and next claim, safe back regions, the wild edge, and a preview of trees,
// stone and ore. Used by `node tools/map-render.ts --land`.
//
// Legend: blue border = start pair; cyan border = the next claim; green square under a number =
// a safe back region (off the wild, against a mountain); red cross = bandit camp; red rim = wild
// edge; tan bars across the river = fords; dark green dots = trees; white = stone; orange = ore.

import fs from 'node:fs';
import path from 'node:path';
import { CORE, CREEK, FORD, NO_REGION, STEEP, WATER, WILD, makeLand, walkable, type Land } from '../src/sim/landgen.ts';
import { landChecks, landStats } from '../src/sim/landChecks.ts';
import { GRID, LAND, TILE } from '../src/sim/config.ts';
import { buildFlow } from '../src/sim/field.ts';
import { forestDensity } from '../src/sim/land.ts';
import { createState } from '../src/sim/state.ts';
import { hash2 } from '../src/sim/rng.ts';
import { writePng } from './png.ts';

const KIND_RGB: Record<string, [number, number, number]> = {
  home: [214, 196, 140],
  forest: [92, 128, 78],
  hills: [150, 146, 120],
  ore: [160, 120, 96],
  meadow: [168, 190, 108],
  fields: [210, 192, 110],
};
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

export function renderLand(land: Land, file: string, px = 3): void {
  const { w } = land;
  const W = w * px;
  const img = new Uint8Array(W * W * 3);
  const put = (x: number, y: number, c: readonly number[], a = 1): void => {
    if (x < 0 || y < 0 || x >= W || y >= W) return;
    const o = (y * W + x) * 3;
    for (let k = 0; k < 3; k++) img[o + k] = Math.round(img[o + k]! * (1 - a) + c[k]! * a);
  };
  const tile = (tx: number, ty: number, c: readonly number[], a = 1, inset = 0): void => {
    for (let y = inset; y < px - inset; y++) for (let x = inset; x < px - inset; x++) put(tx * px + x, ty * px + y, c, a);
  };
  const startSet = new Set([0, land.start[0], land.start[1]]);
  const hAt = (x: number, y: number): number => land.height[Math.min(w - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))]!;
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const t = y * w + x;
      const f = land.flags[t]!;
      const r = land.regionOf[t]!;
      const h = land.height[t]!;
      // Light from the north-west.
      const shade = Math.min(1.35, Math.max(0.55, 1 + (hAt(x - 1, y - 1) - hAt(x + 1, y + 1)) * -0.12));
      let c: number[];
      if (f & CREEK) c = [70, 150, 205];
      else if (f & WATER) {
        c = f & FORD ? [176, 160, 120] : [52, 98, 160];
      } else if (f & CORE) {
        c = h > LAND.peak * 0.78 ? [236, 238, 242] : [118, 112, 106];
      } else {
        const base = KIND_RGB[r === NO_REGION ? 'hills' : land.regions[r]!.kind]!;
        const m = land.mountain[t]!;
        const rock = Math.min(1, Math.max(0, (m - LAND.foot) / (LAND.core - LAND.foot)));
        c = base.map((k, i) => k * (1 - rock * 0.6) + [130, 120, 108][i]! * rock * 0.6);
        if (!startSet.has(r)) c = c.map((k) => k * 0.8);
        if (f & STEEP) c = c.map((k) => k * 0.85);
      }
      if (!(f & WATER)) c = c.map((k) => Math.min(255, k * shade));
      tile(x, y, c);
    }
  }
  // Trees, stone, ore (a preview: one mark per tile by chance).
  for (let t = 0; t < w * w; t++) {
    const x = t % w;
    const y = (t - x) / w;
    const r = land.regionOf[t]!;
    if (land.rocks[t]! >= 0.8) {
      const ore = r !== NO_REGION && land.regions[r]!.kind === 'ore' && (x - land.regions[r]!.hx) ** 2 + (y - land.regions[r]!.hy) ** 2 < (LAND.outcropR + 3) ** 2;
      tile(x, y, ore ? [230, 120, 30] : [222, 222, 226], 0.85, 1);
    } else if (hash2(t, land.seed + 77) < land.woods[t]! * 0.55) tile(x, y, [34, 66, 34], 0.9, px > 2 ? 1 : 0);
  }
  // Borders: dark; the start pair's in blue, the next claim's in cyan.
  const edgeCol = (a: number, b: number): number[] | null => {
    if (a === b) return null;
    if (a === NO_REGION || b === NO_REGION) return null;
    const inS = startSet.has(a) !== startSet.has(b) && (startSet.has(a) || startSet.has(b));
    if (inS) return [40, 90, 230];
    if (a === land.next || b === land.next) return [40, 200, 220];
    return [36, 30, 24];
  };
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const r = land.regionOf[y * w + x]!;
      if (x + 1 < w) {
        const c = edgeCol(r, land.regionOf[y * w + x + 1]!);
        if (c) for (let k = 0; k < px; k++) put(x * px + px - 1, y * px + k, c), put(x * px + px, y * px + k, c);
      }
      if (y + 1 < w) {
        const c = edgeCol(r, land.regionOf[(y + 1) * w + x]!);
        if (c) for (let k = 0; k < px; k++) put(x * px + k, y * px + px - 1, c), put(x * px + k, y * px + px, c);
      }
    }
  }
  // The wild edge in red.
  for (let t = 0; t < w * w; t++) if (land.flags[t]! & WILD) tile(t % w, Math.floor(t / w), [220, 40, 30]);
  // Camps, safe-back marks, numbers.
  for (const reg of land.regions) {
    if (reg.camp) for (let k = -3; k <= 3; k++) tile(reg.hx + k, reg.hy + k, [200, 20, 20]), tile(reg.hx + k, reg.hy - k, [200, 20, 20]);
    const label = String(reg.id);
    const lx = reg.hx * px - label.length * 7 + px;
    const ly = (reg.hy + (reg.camp ? 5 : -2)) * px;
    if (reg.id > 0 && !reg.wild && reg.mountain) for (let yy = -3; yy < 18; yy++) for (let xx = -3; xx < label.length * 14 + 1; xx++) put(lx + xx, ly + yy, [60, 170, 70]);
    else for (let yy = -2; yy < 17; yy++) for (let xx = -2; xx < label.length * 14; xx++) put(lx + xx, ly + yy, [240, 236, 220], 0.7);
    for (let i = 0; i < label.length; i++) {
      const g = DIGITS[Number(label[i])]!;
      for (let k = 0; k < 15; k++) {
        if (g[k] !== '1') continue;
        for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < 3; xx++) put(lx + i * 14 + (k % 3) * 3 + xx, ly + Math.floor(k / 3) * 3 + yy, [20, 16, 12]);
      }
    }
  }
  // The keep.
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) tile(w / 2 + x, w / 2 + y, [250, 240, 200]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writePng(file, W, W, img);
}

/** map-render --land: build, check and draw each seed's land; returns the exit code. */
export function runLand(seeds: number[], outDir: string, opt: { png: boolean; verbose: boolean; cost: boolean }): number {
  let bad = 0;
  const ms: number[] = [];
  const counts: number[] = [];
  const fords: number[] = [];
  const defended: number[] = [];
  const variants: Record<string, number> = {};
  for (const seed of seeds) {
    const t0 = performance.now();
    const land = makeLand(seed);
    ms.push(performance.now() - t0);
    const st = landStats(land);
    const problems = landChecks(land);
    counts.push(st.regions);
    fords.push(st.fords[0]!);
    defended.push(st.defended);
    const key = `${land.variant}${land.rivers.length > 1 ? '+trib' : ''}`;
    variants[key] = (variants[key] ?? 0) + 1;
    const file = path.join(outDir, `land-seed${seed}.png`);
    if (opt.png) renderLand(land, file);
    console.log(
      `seed ${seed}: ${land.variant}${land.rivers.length > 1 ? '+trib' : ''} turn ${land.orient & 3}${land.orient & 4 ? ' mirrored' : ''}, ${st.regions} regions (${st.smallest}–${st.largest} tiles), fords ${st.fords.join('+')}, river cuts off ${(st.defended * 100).toFixed(0)}% of the wild edge, mountain ${(st.coreShare * 100).toFixed(0)}%, ${ms[ms.length - 1]!.toFixed(0)} ms, start ${land.start.join('+')} next ${land.next}${opt.png ? ` -> ${file}` : ''}`,
    );
    if (opt.verbose) {
      for (const r of land.regions) {
        console.log(`  ${String(r.id).padStart(2)} ${r.name.padEnd(12)} ${r.kind.padEnd(6)} ${String(r.tiles).padStart(6)} tiles  ${r.wild ? 'wild' : '    '} ${r.mountain ? 'mtn' : '   '} ${r.river ? 'river' : '     '} ${r.across ? 'across' : '      '} camp ${r.camp ? 'yes' : 'no '} nb ${r.neighbours.join(',')}`);
      }
    }
    for (const p of problems) console.log(`  PROBLEM: ${p}`);
    bad += problems.length;
  }
  const range = (a: number[]): string => `${Math.min(...a)}–${Math.max(...a)}`;
  console.log(`regions ${range(counts)}, main-river fords ${range(fords)}, cut off ${(Math.min(...defended) * 100).toFixed(0)}–${(Math.max(...defended) * 100).toFixed(0)}%, build ${range(ms.map(Math.round))} ms (avg ${Math.round(ms.reduce((a, b) => a + b, 0) / ms.length)}), layouts ${JSON.stringify(variants)}`);
  if (opt.cost) costs(seeds[0]!);
  console.log(bad === 0 ? 'All land checks pass.' : `${bad} problems.`);
  return bad === 0 ? 0 : 1;
}

/** One raider flow field over the land (walkable tiles cost 1, the rest solid), at 384² and at today's 128², and the tree estimate. */
function costs(seed: number): void {
  const land = makeLand(seed);
  const time = (w: number, blocked: (t: number) => boolean): number => {
    const cost = new Float64Array(w * w);
    const solid = new Uint8Array(w * w);
    for (let t = 0; t < w * w; t++) {
      if (blocked(t)) (cost[t] = -1), (solid[t] = 1);
      else cost[t] = 1;
    }
    const m = w / 2;
    const goals = [m - 1, m, m + 1].flatMap((y) => [m - 1, m, m + 1].map((x) => y * w + x));
    const runs: number[] = [];
    for (let i = 0; i < 7; i++) {
      const t0 = performance.now();
      buildFlow(w, goals, cost, solid);
      runs.push(performance.now() - t0);
    }
    runs.sort((a, b) => a - b);
    return runs[3]!;
  };
  const big = time(land.w, (t) => !walkable(land, t));
  const small = time(GRID, () => false);
  // Trees: today's valley places NODES.trees over its forest density; the same trees per unit of woods here.
  const s = createState(seed);
  let dOld = 0;
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) dOld += forestDensity((x + 0.5) * TILE, (y + 0.5) * TILE);
  const treesOld = s.nodes.filter((n) => n.kind === 'tree').length;
  let dNew = 0;
  for (let t = 0; t < land.w * land.w; t++) dNew += land.woods[t]!;
  console.log(`cost (seed ${seed}): raider flow field ${big.toFixed(1)} ms at ${land.w}² vs ${small.toFixed(1)} ms at ${GRID}² (median of 7); trees at today's density about ${Math.round((dNew * treesOld) / dOld)} (today ${treesOld}).`);
}
