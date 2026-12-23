// M6, 6c: top-down map of a town on its land (no browser): regions by kind, the river, fords and
// mountains, borders, region numbers, bandit camps, trees, stone and ore, buildings and roads,
// and (from a town's state) claimed land, the frontier and the fog (darker). Also prints each
// region's line and runs the land's and the town's checks.
//
//   node tools/map-render.ts [seeds=1,2,3] [outDir=milestones/6c-land-rules] [--bot=days]
//   node tools/map-render.ts [seeds=1-6] [outDir=milestones/6b-land] --land [--no-png] [--verbose] [--cost]
//
// --bot=days grows a bot town for that many days first (raids off) and draws it.
// --land (6b): the land generator's own view and checks (tools/land-render.ts);
// seeds may be ranges (1-40); --no-png only checks; --cost also times a 384² raider flow field
// and estimates the tree count at today's density.

import fs from 'node:fs';
import path from 'node:path';
import { BUILDINGS, GRID } from '../src/sim/config.ts';
import { createState } from '../src/sim/state.ts';
import { step } from '../src/sim/sim.ts';
import type { SimState } from '../src/sim/types.ts';
import { valleyFor, type Valley } from '../src/sim/valley.ts';
import { frontierRegions, townChecks } from '../src/sim/territory.ts';
import { CORE, CREEK, FORD, NO_REGION, WATER } from '../src/sim/landgen.ts';
import { landChecks } from '../src/sim/landChecks.ts';
import { botCommands } from '../src/sim/bot.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { DAY_TICKS } from '../src/sim/config.ts';
import { writePng } from './png.ts';

const args = process.argv.slice(2);
const plain = args.filter((a) => !a.startsWith('--'));
const seeds = (plain[0] ?? '1,2,3').split(',').flatMap((p) => {
  const [a, b] = p.split('-').map(Number);
  return b === undefined ? [a!] : Array.from({ length: b - a! + 1 }, (_, i) => a! + i);
});
const landMode = args.includes('--land');
const outDir = plain[1] ?? (landMode ? 'milestones/6b-land' : 'milestones/6c-land-rules');
const botDays = Number(args.find((a) => a.startsWith('--bot='))?.slice(6) ?? 0);

const PX = 2; // pixels per tile (6c: 384 tiles a side)
const KIND_RGB: Record<string, [number, number, number]> = {
  home: [214, 196, 140],
  forest: [92, 128, 78],
  hills: [150, 146, 132],
  ore: [160, 120, 96],
  meadow: [170, 186, 112],
  fields: [206, 190, 108],
};

// 3×5 digits for region numbers.
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

export function renderMap(s: SimState, v: Valley, file: string): void {
  const W = GRID * PX;
  const top = 0;
  const H = W + top;
  const img = new Uint8Array(W * H * 3);
  const put = (x: number, y: number, c: readonly number[], a = 1): void => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 3;
    for (let k = 0; k < 3; k++) img[o + k] = Math.round(img[o + k]! * (1 - a) + c[k]! * a);
  };
  const tileRect = (tx: number, ty: number, c: readonly number[], a = 1, inset = 0): void => {
    for (let y = inset; y < PX - inset; y++) for (let x = inset; x < PX - inset; x++) put(tx * PX + x, top + ty * PX + y, c, a);
  };
  const claimed = s.regions.map((r) => r.claimed);
  const frontier = new Set(s.territory ? frontierRegions(s) : []);
  for (let ty = 0; ty < GRID; ty++) {
    for (let tx = 0; tx < GRID; tx++) {
      const t = ty * GRID + tx;
      const r = v.regionOf[t]!;
      const f = v.flags[t]!;
      const c = f & FORD ? [176, 160, 120] : f & CREEK ? [70, 150, 205] : f & WATER ? [52, 98, 160] : f & CORE || r === NO_REGION ? [112, 106, 100] : KIND_RGB[v.regions[r]!.kind]!;
      const shade = (r !== NO_REGION && claimed[r]) || f & (WATER | CORE | CREEK) ? 1 : 0.72;
      const fog = s.territory && r !== NO_REGION && !s.regions[r]!.revealed ? 0.5 : 1;
      tileRect(tx, ty, c.map((k) => k * shade * fog));
    }
  }
  // Nodes.
  for (const n of s.nodes) {
    const tx = n.t % GRID;
    const ty = (n.t - tx) / GRID;
    if (n.kind === 'tree') {
      if (n.sap) tileRect(tx, ty, [130, 205, 95], 0.6, 1); // 6e: a forester's sapling
      else if (n.grow >= 0 && n.left > 0) tileRect(tx, ty, n.i < 0 ? [24, 120, 52] : [40, 74, 38], 0.85, 1);
    } else if (n.left > 0) tileRect(tx, ty, n.kind === 'stone' ? [214, 214, 218] : [222, 120, 40], 0.9, 1);
  }
  // Roads and buildings.
  for (const t of s.roads) tileRect(t % GRID, Math.floor(t / GRID), [120, 92, 60], 0.9, 1);
  for (const b of s.buildings) {
    const size = BUILDINGS[b.kind].size;
    const c = b.kind === 'keep' ? [250, 240, 200] : b.kind === 'outpost' ? [70, 110, 220] : b.kind === 'wall' || b.kind === 'gate' || b.kind === 'tower' || b.kind === 'stairtower' || b.kind === 'enginetower' ? [60, 60, 66] : [150, 70, 50];
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) tileRect(b.x + dx, b.y + dy, c, b.work > 0 ? 0.5 : 1);
  }
  // Borders: dark between regions; red where a frontier region meets unclaimed land or the wild.
  for (let ty = 0; ty < GRID; ty++) {
    for (let tx = 0; tx < GRID; tx++) {
      const r = v.regionOf[ty * GRID + tx]!;
      const right = tx + 1 < GRID ? v.regionOf[ty * GRID + tx + 1]! : r;
      const down = ty + 1 < GRID ? v.regionOf[(ty + 1) * GRID + tx]! : r;
      const edgeCol = (o: number): number[] =>
        (frontier.has(r) && !claimed[o]) || (frontier.has(o) && !claimed[r]) ? [220, 40, 30] : [40, 34, 28];
      if (r === NO_REGION || right === NO_REGION || down === NO_REGION) continue;
      if (right !== r) for (let y = 0; y < PX; y++) put(tx * PX + PX - 1, top + ty * PX + y, edgeCol(right));
      if (down !== r) for (let x = 0; x < PX; x++) put(tx * PX + x, top + ty * PX + PX - 1, edgeCol(down));
    }
  }
  // Wild edges of frontier regions, in red.
  for (const r of frontier) {
    for (const t of v.regions[r]!.edge) {
      const tx = t % GRID;
      const ty = (t - tx) / GRID;
      tileRect(tx, ty, [220, 40, 30], 0.8, 1);
    }
  }
  // Camps (a red cross while held, grey when cleared) and region numbers at each heart.
  for (const reg of v.regions) {
    const st = s.regions[reg.id];
    if (reg.camp && st) {
      const col = st.camp === 'held' ? [200, 20, 20] : [110, 110, 110];
      for (let k = -2; k <= 2; k++) {
        tileRect(reg.hx + k, reg.hy + k, col);
        tileRect(reg.hx + k, reg.hy - k, col);
      }
    }
    const label = String(reg.id);
    const lx = reg.hx * PX - label.length * 8 + PX;
    const ly = top + (reg.hy + (reg.camp ? 4 : 0)) * PX;
    for (let i = 0; i < label.length; i++) {
      const g = DIGITS[Number(label[i])]!;
      for (let k = 0; k < 15; k++) {
        if (g[k] !== '1') continue;
        for (let yy = 0; yy < 2; yy++) for (let xx = 0; xx < 2; xx++) put(lx + i * 8 + (k % 3) * 2 + xx, ly + Math.floor(k / 3) * 2 + yy, [20, 16, 12]);
      }
    }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writePng(file, W, H, img);
}

if (process.argv[1] && path.resolve(process.argv[1]).endsWith('map-render.ts') && landMode) {
  const { runLand } = await import('./land-render.ts');
  process.exitCode = runLand(seeds, outDir, { png: !args.includes('--no-png'), verbose: args.includes('--verbose'), cost: args.includes('--cost') });
} else if (process.argv[1] && path.resolve(process.argv[1]).endsWith('map-render.ts')) {
  let bad = 0;
  for (const seed of seeds) {
    const s = createState(seed);
    if (botDays > 0) {
      s.nextRaid = NO_RAIDS;
      for (let t = 0; t < botDays * DAY_TICKS; t++) step(s, botCommands(s));
    }
    const v = valleyFor(seed);
    const file = path.join(outDir, `map-seed${seed}${botDays ? `-day${botDays}` : ''}.png`);
    renderMap(s, v, file);
    const front = new Set(frontierRegions(s));
    console.log(`seed ${seed}: ${v.regions.length} regions (${v.variant}), start ${v.start.join(' + ')}, next ${v.next} -> ${file}`);
    for (const reg of v.regions) {
      const st = s.regions[reg.id]!;
      const ore = s.nodes.filter((n) => n.kind === 'ore' && v.regionOf[n.t] === reg.id).length;
      const seam = (k: string): number => s.nodes.filter((n) => n.kind === k && v.regionOf[n.t] === reg.id).length;
      const stone = s.nodes.filter((n) => n.kind === 'stone' && v.regionOf[n.t] === reg.id).length;
      const trees = s.nodes.filter((n) => n.kind === 'tree' && v.regionOf[n.t] === reg.id).length;
      console.log(
        `  ${String(reg.id).padStart(2)} ${reg.name.padEnd(12)} ${reg.kind.padEnd(6)} ${reg.across ? 'across' : '      '} ${String(reg.tiles).padStart(5)} tiles  trees ${String(trees).padStart(4)} stone ${String(stone).padStart(3)} iron ${String(ore).padStart(2)} coal ${String(seam('coal')).padStart(2)} copper ${String(seam('copper')).padStart(2)} gold ${String(seam('goldore')).padStart(2)}` +
          `  ${reg.wild ? 'wild' : '    '} ${st.claimed ? 'claimed' : st.revealed ? 'seen   ' : 'fog    '} ${front.has(reg.id) ? 'FRONTIER' : '        '} camp ${st.camp}  nb ${reg.neighbours.join(',')}`,
      );
    }
    const problems = [...landChecks(v), ...townChecks(s)];
    for (const p of problems) console.log(`  PROBLEM: ${p}`);
    bad += problems.length;
  }
  console.log(bad === 0 ? 'All land and town checks pass.' : `${bad} problems.`);
  process.exitCode = bad === 0 ? 0 : 1;
}
