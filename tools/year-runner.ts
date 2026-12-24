// M5's check: the bot mayor (src/sim/bot.ts) runs a town for some years, headless, per seed.
// Raids are off (this is the economy on its own). Prints a row per seed and writes the daily
// resource curves to milestones/5-economy/ (curves.json, curves.svg).
// Usage: node tools/year-runner.ts [seeds=20] [years=5] [--quiet] [--seed=n]
// `--seed=n` runs that one seed and writes no files, so seeds can run side by side.
// Pass: no villager leaves the town for hunger on any seed.

import { mkdirSync, writeFileSync } from 'node:fs';
import { DAY_TICKS, DAYS_PER_SEASON, RESOURCES, type Resource } from '../src/sim/config.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { villagerCount } from '../src/sim/economy.ts';
import { step } from '../src/sim/sim.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { createState } from '../src/sim/state.ts';
import { capacity } from '../src/sim/stores.ts';
import type { SimState } from '../src/sim/types.ts';
import { foodOf } from '../src/sim/larder.ts';
import { condition } from '../src/sim/repairs.ts';
import { seatLevel, seatName } from '../src/sim/seat.ts';

const args = process.argv.slice(2);
const nums = args.filter((a) => !a.startsWith('--')).map(Number);
const seeds = nums[0] ?? 20;
const years = nums[1] ?? 4; // 9a: the Great Siege is in year 4
const only = Number(args.find((a) => a.startsWith('--seed='))?.slice(7) ?? 0);
const YEAR = DAY_TICKS * DAYS_PER_SEASON * 4;

export interface YearRun {
  seed: number;
  villagers: number;
  left: number;
  hungry: number;
  buildings: Record<string, number>;
  goods: Record<Resource, number>;
  /** One row a day: [day, villagers, ...RESOURCES]. */
  curve: number[][];
  ms: number;
  /** 7f: the main building's level at the end, the day each level stood (-1: never), regions held. */
  level: number;
  levelDay: number[];
  regions: number;
  /** 7p: wood and stone spent on repairs, the worst and the mean condition at the end. */
  /** 9b: food and grain made and spoiled over the whole run, and the tiles of field. */
  made: Record<string, number>;
  /** 9c: happiness each midnight-to-midnight day. */
  moods: number[];
  spoiled: Record<string, number>;
  tiles: string;
  upkeep: { wood: number; stone: number; worst: number; mean: number; worn: string };
}

export function runYears(seed: number, nYears: number): YearRun {
  const t0 = performance.now();
  const s: SimState = createState(seed);
  s.nextRaid = NO_RAIDS;
  const curve: number[][] = [];
  const moods: number[] = [];
  const end = nYears * YEAR;
  const levelDay = [0, -1, -1, -1];
  while (s.tick < end) {
    step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
    const lv = seatLevel(s);
    if (levelDay[lv] === -1) levelDay[lv] = Math.floor(s.tick / DAY_TICKS);
    if (s.tick % DAY_TICKS === 0) moods.push(s.mood.score), curve.push([s.tick / DAY_TICKS, villagerCount(s), ...RESOURCES.map((r) => s[r])]);
  }
  const buildings: Record<string, number> = {};
  for (const b of s.buildings) if (b.kind !== 'keep') buildings[b.kind] = (buildings[b.kind] ?? 0) + 1;
  const kept = s.buildings.filter((b) => b.work === 0 && b.kind !== 'lamp');
  const worn = kept.filter((b) => condition(b) < 0.75).map((b) => b.kind);
  const tiles = (c: string): number => s.fields.filter((f) => f.crop === c).reduce((a, f) => a + f.w * f.h, 0);
  return {
    moods, made: { ...s.stats.made }, spoiled: { ...s.stats.spoiled }, tiles: `${tiles('veg')} vegetables, ${tiles('wheat')} wheat, ${tiles('barley')} barley, ${tiles('flax')} flax; trade ${JSON.stringify(s.stats.trade)}; events (and the answer's place) ${JSON.stringify(s.stats.town)}; ${s.pastures.map((p) => `${p.flock.n} ${p.flock.kind}`).join(', ') || 'no'} on pasture, ${s.stats.slaughtered} slaughtered`,
    upkeep: { wood: s.stats.repairWood, stone: s.stats.repairStone, worst: Math.min(...kept.map(condition)), mean: kept.reduce((a, b) => a + condition(b), 0) / kept.length, worn: worn.join(' ') },
    seed, villagers: villagerCount(s), left: s.stats.villagersLeft, hungry: s.stats.hungryMornings, buildings,
    goods: Object.fromEntries(RESOURCES.map((r) => [r, s[r]])) as Record<Resource, number>, curve,
    ms: performance.now() - t0,
    level: seatLevel(s), levelDay, regions: s.regions.filter((r) => r.claimed).length,
  };
}

/** A small multiple per good: every seed's line, thin, and the mean, thick. */
function chart(runs: YearRun[]): string {
  const series = ['villagers', ...RESOURCES];
  const W = 300;
  const H = 150;
  const PAD = 34;
  const cols = 4;
  const rows = Math.ceil(series.length / cols);
  const days = runs[0]!.curve.length;
  const cap: Record<string, number> = {};
  const probe = createState(1);
  for (const r of RESOURCES) cap[r] = capacity(probe, r);
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * (W + PAD)}" height="${rows * (H + PAD * 1.6)}" font-family="sans-serif" font-size="11">`;
  svg += '<rect width="100%" height="100%" fill="#fbfaf7"/>';
  series.forEach((name, k) => {
    const ox = (k % cols) * (W + PAD) + PAD;
    const oy = Math.floor(k / cols) * (H + PAD * 1.6) + PAD;
    let max = 1;
    for (const run of runs) for (const row of run.curve) max = Math.max(max, row[k + 1]!);
    const x = (d: number): number => ox + (d / Math.max(1, days - 1)) * W;
    const y = (v: number): number => oy + H - (v / max) * H;
    svg += `<text x="${ox}" y="${oy - 8}" font-weight="600" fill="#333">${name} (max ${Math.round(max)})</text>`;
    svg += `<line x1="${ox}" y1="${oy + H}" x2="${ox + W}" y2="${oy + H}" stroke="#bbb"/>`;
    for (let yr = 1; yr < years; yr++) {
      const xx = x((yr * days) / years);
      svg += `<line x1="${xx}" y1="${oy}" x2="${xx}" y2="${oy + H}" stroke="#e4e1da"/>`;
    }
    for (const run of runs) {
      const pts = run.curve.map((row, i) => `${x(i).toFixed(1)},${y(row[k + 1]!).toFixed(1)}`).join(' ');
      svg += `<polyline points="${pts}" fill="none" stroke="#7aa6c2" stroke-opacity="0.35" stroke-width="1"/>`;
    }
    const mean = runs[0]!.curve.map((_, i) => runs.reduce((a, r) => a + r.curve[i]![k + 1]!, 0) / runs.length);
    svg += `<polyline points="${mean.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="#1f4e79" stroke-width="2"/>`;
    svg += `<text x="${ox}" y="${oy + H + 13}" fill="#777">year 1</text><text x="${ox + W - 34}" y="${oy + H + 13}" fill="#777">year ${years}</text>`;
  });
  return svg + '</svg>';
}

if (import.meta.main) {
  console.log(`Bot mayor, ${seeds} seeds, ${years} years each, raids off`);
  console.log('seed vill left hungry  wood stone food(bread/veg/berries) wheat flour  ore iron weap  gold  level (day hall/manor/keep) regions  buildings');
  const runs: YearRun[] = [];
  for (let seed = only || 1; seed <= (only || seeds); seed++) {
    const r = runYears(seed, years);
    runs.push(r);
    const g = r.goods;
    const b = Object.entries(r.buildings).map(([k, v]) => `${k} ${v}`).join(', ');
    console.log(
      `${String(seed).padStart(4)} ${String(r.villagers).padStart(4)} ${String(r.left).padStart(4)} ${String(r.hungry).padStart(6)} ${String(g.wood).padStart(5)} ${String(g.stone).padStart(5)} ${foodOf(g)} (${g.bread}/${g.veg}/${g.berries}) ${String(g.wheat).padStart(4)} ${String(g.flour).padStart(4)} ${String(g.ore).padStart(4)} ${String(g.iron).padStart(4)} ${String(g.weapons).padStart(4)} ${String(g.gold).padStart(5)}  ${seatName(r.level)} (${r.levelDay.slice(1).join('/')}) ${r.regions}  ${b}  (${(r.ms / 1000).toFixed(1)} s)`,
    );
  }
  // 7p: what upkeep cost.
  for (const r of runs) console.log(`seed ${r.seed} upkeep: ${r.upkeep.wood} wood, ${r.upkeep.stone} stone; condition: mean ${Math.round(r.upkeep.mean * 100)}%, worst ${Math.round(r.upkeep.worst * 100)}%${r.upkeep.worn ? `; under 75%: ${r.upkeep.worn}` : ''}`);
  // 9b: the fields and the food chain, a year.
  const each = (o: Record<string, number>): string => Object.entries(o).map(([k, v]) => `${k} ${Math.round(v / years)}`).join(', ');
  for (const r of runs) console.log(`seed ${r.seed} food a year: made ${each(r.made)}; spoiled ${each(r.spoiled)}; field tiles: ${r.tiles}`);
  // 9c: happiness, a value a season.
  for (const r of runs) console.log(`seed ${r.seed} happiness by season: ${r.moods.filter((_, i) => i % DAYS_PER_SEASON === DAYS_PER_SEASON - 1).join(' ')}`);
  const ok = runs.filter((r) => r.left === 0).length;
  const keep = runs.filter((r) => r.level === 3).length;
  const avg = (f: (r: YearRun) => number): string => (runs.reduce((a, r) => a + f(r), 0) / runs.length).toFixed(1);
  console.log(`avg: villagers ${avg((r) => r.villagers)}, hungry mornings ${avg((r) => r.hungry)}, food ${avg((r) => foodOf(r.goods))}, weapons ${avg((r) => r.goods.weapons)}, gold ${avg((r) => r.goods.gold)}`);
  console.log(`${ok}/${runs.length} towns lost nobody to hunger over ${years} years; 7f: ${keep}/${runs.length} raised their camp to a keep: ${ok === runs.length && keep === runs.length ? 'PASS' : 'FAIL'}`);
  if (only) process.exit(ok === runs.length ? 0 : 1);
  const dir = new URL('../milestones/5-economy/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL('curves.json', dir), JSON.stringify({ years, series: ['day', 'villagers', ...RESOURCES], runs: runs.map((r) => ({ seed: r.seed, curve: r.curve })) }));
  writeFileSync(new URL('curves.svg', dir), chart(runs));
  console.log('Wrote milestones/5-economy/curves.json and curves.svg');
  if (ok !== runs.length) process.exitCode = 1;
}
