// 7r's check: what one fire does to a bot-grown town. Grows a town a seed (raids off), then from
// copies of it: sets each of a few houses alight, with firefighters and without; and starts
// wildfires in the woods nearest the town in summer. Prints buildings lost and trees burnt.
// Usage: node tools/fire-check.ts [seeds=20] [days=24] [--seed=n]  (seeds run side by side, half the processor's threads)
// Pass: no fire that's fought takes over a third of the buildings; no wildfire passes 40 trees.

import { spawn } from 'node:child_process';
import os from 'node:os';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { DAY_TICKS, DAYS_PER_SEASON, FIRE, GRID, TICK_HZ } from '../src/sim/config.ts';
import { tickAt } from '../src/sim/clock.ts';
import { fuelAt, setAlight } from '../src/sim/fire.ts';
import { buildingCentre, tileCentre } from '../src/sim/grid.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';

const args = process.argv.slice(2);
const nums = args.filter((a) => !a.startsWith('--')).map(Number);
const only = Number(args.find((a) => a.startsWith('--seed='))?.slice(7) ?? 0);
const days = nums[1] ?? 24;

const copy = (s: SimState): SimState => JSON.parse(JSON.stringify(s)) as SimState;
const solid = (s: SimState): number => s.buildings.filter((b) => b.kind !== 'lamp').length;

/** Runs until nothing burns (at most ten minutes). `alone`: nobody comes with a bucket. */
function burnOut(s: SimState, alone: boolean): number {
  let secs = 0;
  while (secs < 600 && (s.wild.length || s.buildings.some((b) => b.fire > 0))) {
    if (alone) for (const u of s.units) if (u.kind === 'villager') u.ctrl = 'player';
    for (let i = 0; i < TICK_HZ; i++) step(s);
    secs++;
  }
  return secs;
}

interface Row { all: number; fought: number[]; alone: number[]; trees: number[]; reached: number; wildLost: number }

function runSeed(seed: number): Row {
  const s = createState(seed);
  s.nextRaid = NO_RAIDS;
  while (s.tick < days * DAY_TICKS) step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
  // A morning in summer.
  const year = Math.ceil(days / (DAYS_PER_SEASON * 4));
  const houses = s.buildings.filter((b) => b.kind === 'house' && b.work === 0);
  const all = solid(s);
  const row: Row = { all, fought: [], alone: [], trees: [], reached: 0, wildLost: 0 };
  for (let k = 0; k < 4 && houses.length; k++) {
    const h = houses[Math.floor(((k + 0.5) / 4) * houses.length)]!;
    for (const alone of [false, true]) {
      const c = copy(s);
      c.tick = tickAt(year * DAYS_PER_SEASON * 4 + DAYS_PER_SEASON, 9);
      c.rng = (seed * 1000 + k) >>> 0;
      const p = buildingCentre(h);
      setAlight(c, p.x, p.z, 0.3);
      burnOut(c, alone);
      (alone ? row.alone : row.fought).push(c.stats.burnt - s.stats.burnt);
    }
  }
  // Wildfires: at trees 10 to 30 tiles from a building.
  const mid = GRID / 2;
  const near = s.nodes.filter((n) => {
    if (n.kind !== 'tree' || n.left <= 0) return false;
    const [x, y] = [n.t % GRID, Math.floor(n.t / GRID)];
    return Math.abs(x - mid) < 60 && Math.abs(y - mid) < 60 && s.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < 14);
  });
  for (let k = 0; k < 4 && near.length; k++) {
    const c = copy(s);
    c.tick = tickAt(year * DAYS_PER_SEASON * 4 + DAYS_PER_SEASON, 9);
    c.rng = (seed * 1000 + 500 + k) >>> 0;
    const n = near[Math.floor(((k + 0.5) / 4) * near.length)]!;
    if (fuelAt(c, n.t) <= 0) continue;
    setAlight(c, tileCentre(n.t % GRID), tileCentre(Math.floor(n.t / GRID)), 1);
    const was = c.stats.treesBurnt;
    let hit = false;
    for (let i = 0; i < 400 && c.wild.length; i++) {
      for (let j = 0; j < TICK_HZ; j++) step(c);
      hit ||= c.buildings.some((b) => b.fire > 0);
    }
    burnOut(c, false);
    row.trees.push(c.stats.treesBurnt - was);
    if (hit) row.reached++;
    row.wildLost += c.stats.burnt - s.stats.burnt;
  }
  console.log(`seed ${seed}: ${all} buildings, ${houses.length} houses, ${s.units.filter((u) => u.kind === 'villager').length} villagers | lost, fought ${row.fought.join(' ')} | alone ${row.alone.join(' ')} | trees ${row.trees.join(' ')}, reached a building ${row.reached}`);
  return row;
}

if (only) {
  console.log(`ROW ${JSON.stringify(runSeed(only))}`);
  process.exit(0);
}

const seeds = Array.from({ length: nums[0] ?? 20 }, (_, i) => i + 1);
const rows: Row[] = [];
const next = async (): Promise<void> => {
  for (let seed = seeds.shift(); seed !== undefined; seed = seeds.shift()) {
    const out = await new Promise<string>((done, fail) => {
      const p = spawn(process.execPath, [import.meta.filename, `--seed=${seed}`, '0', String(days)], { stdio: ['ignore', 'pipe', 'inherit'] });
      let text = '';
      p.stdout.on('data', (d) => (text += d));
      p.on('close', (code) => (code === 0 ? done(text) : fail(new Error(`seed ${seed} stopped with ${code}`))));
    });
    const at = out.indexOf('ROW ');
    process.stdout.write(out.slice(0, at));
    rows.push(JSON.parse(out.slice(at + 4)) as Row);
  }
};
await Promise.all(Array.from({ length: Math.max(1, Math.floor(os.availableParallelism() / 2)) }, next));

const fought = rows.flatMap((r) => r.fought);
const alone = rows.flatMap((r) => r.alone);
const trees = rows.flatMap((r) => r.trees);
const mean = (l: number[]): string => (l.reduce((a, b) => a + b, 0) / l.length).toFixed(1);
const share = (l: number[], is: (n: number) => boolean): string => `${Math.round((100 * l.filter(is).length) / l.length)}%`;
const worstOf = (k: 'fought' | 'alone'): number => Math.max(...rows.flatMap((r) => r[k].map((n) => n / r.all)));
console.log(`\n${fought.length} house fires. Fought: ${mean(fought)} buildings lost on average, ${share(fought, (n) => n === 0)} with none lost, worst ${Math.round(100 * worstOf('fought'))}% of the town.`);
console.log(`Nobody fighting: ${mean(alone)} on average, worst ${Math.round(100 * worstOf('alone'))}% of the town.`);
console.log(`${trees.length} wildfires: ${mean(trees)} trees on average, worst ${Math.max(...trees)}, ${share(trees, (n) => n < 5)} under 5 trees; ${rows.reduce((a, r) => a + r.reached, 0)} set a building alight, ${rows.reduce((a, r) => a + r.wildLost, 0)} buildings lost in all.`);
const ok = worstOf('fought') <= 1 / 3 && Math.max(...trees) <= FIRE.wild.trees[1];
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
