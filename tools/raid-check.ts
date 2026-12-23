// M8: raids at each difficulty. Usage: node tools/raid-check.ts [--seeds=1-20] [--years=1,2,4] [--live=days]
//   Without --live: the same walled test town, with 8 pikemen by the gate and 8 archers inside, takes each
//   year's biggest raid at each level (with tactics). Prints per level what it cost, and PASS if a harder
//   level costs more. Split the seeds over several processes and add the lines up with --sum=<file,file>.
//   --level=normal: only that level.
//   --live=42: the bot mayor plays a real town for that many days with the raids on, at each level.
import { readFileSync } from 'node:fs';
import { BUILDINGS, LEVELS, TICK_HZ, bandMix, raidPlan, type Level } from '../src/sim/config.ts';
import { spawnSquad } from '../src/sim/army.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { dayIndex } from '../src/sim/clock.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { RING, testTown } from '../src/sim/town.ts';

const opt = (n: string, d: string): string => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const [from, to = from] = opt('seeds', '1-20').split('-').map(Number) as [number, number?];
const years = opt('years', '1,2,4').split(',').map(Number);
const levels = (Object.keys(LEVELS) as Level[]).filter((l) => opt('level', l) === l);

interface Row { level: Level; year: number; seed: number; size: number; lost: number; damage: number; men: number; fell: boolean; burnt: number; secs: number; fled: number; done: boolean }

function raid(level: Level, year: number, seed: number): Row {
  const s = testTown(seed);
  s.nextRaid = 1e6;
  let size = 0;
  for (let i = 0; i < 40; i++) if (raidPlan(i, level).year === year) size = Math.max(size, raidPlan(i, level).size);
  const mid = (RING.min + RING.max + 1);
  spawnSquad(s, 'pike', 8, mid, RING.max * 2 - 5);
  spawnSquad(s, 'archer', 8, mid, RING.min * 2 + 9);
  for (let i = 0; i < 30; i++) step(s);
  const men0 = s.units.filter((u) => u.kind === 'soldier').length;
  const hp0 = s.buildings.reduce((a, b) => a + b.hp, 0);
  step(s, [{ t: 'raid', size, edge: seed % 4, tactics: true, mix: bandMix(size, year) }]);
  const r = s.raids[0]!;
  let i = 0;
  while (!r.done && s.outcome === 'playing' && i < 420 * TICK_HZ) step(s), i++;
  return { level, year, seed, size, lost: s.stats.buildingsLost, damage: Math.round(hp0 - s.buildings.reduce((a, b) => a + b.hp, 0)), men: men0 - s.units.filter((u) => u.kind === 'soldier').length, fell: s.outcome === 'lost', burnt: s.stats.burnt, secs: Math.round(i / TICK_HZ), fled: r.fled, done: r.done || s.outcome === 'lost' };
}

if (process.argv.some((a) => a.startsWith('--live='))) {
  const days = Number(opt('live', '20'));
  for (let seed = from; seed <= to; seed++) for (const level of levels) {
    const s = createState(seed, { level });
    while (dayIndex(s.tick) < days && s.outcome === 'playing') step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
    const open = s.raids.filter((r) => !r.done).length;
    console.log(`seed ${seed} ${level}: ${s.outcome} on day ${dayIndex(s.tick) + 1}, ${s.raids.length} raids (${open} still out, ${s.raids.map((r) => `${r.siege ? `S${r.siege}:` : ''}${r.men}${r.gx >= 0 ? 'g' : ''}${r.broke ? 'b' : r.leaving ? 'p' : ''}`).join(' ')}), ${s.stats.raidersKilled} killed, ${s.stats.buildingsLost} buildings lost, ${s.units.filter((u) => u.kind === 'villager').length} villagers, ${s.squads.length} squads, ${s.buildings.filter((b) => b.kind === 'tower').length} towers of ${Object.keys(BUILDINGS).length} kinds`);
  }
} else {
  let rows: Row[] = [];
  const sum = opt('sum', '');
  if (sum) for (const f of sum.split(',')) rows.push(...readFileSync(f, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as Row));
  else for (let seed = from; seed <= to; seed++) for (const year of years) for (const level of levels) {
    const r = raid(level, year, seed);
    rows.push(r);
    console.log(JSON.stringify(r));
  }
  const mean = (l: Row[], f: (r: Row) => number): string => (l.reduce((a, r) => a + f(r), 0) / l.length).toFixed(1);
  const cost = (l: Row[]): number => l.reduce((a, r) => a + r.damage + r.men * 40 + (r.fell ? 2000 : 0), 0) / l.length;
  for (const year of years) for (const level of levels) {
    const l = rows.filter((r) => r.year === year && r.level === level);
    if (l.length) console.log(`year ${year} ${level.padEnd(6)} ${l[0]!.size} raiders, ${l.length} seeds: damage ${mean(l, (r) => r.damage)}, buildings lost ${mean(l, (r) => r.lost)} (burnt ${mean(l, (r) => r.burnt)}), men lost ${mean(l, (r) => r.men)}, keep fell ${l.filter((r) => r.fell).length}, fled ${mean(l, (r) => r.fled)}, ${mean(l, (r) => r.secs)} s, cost ${cost(l).toFixed(0)}`);
  }
  const [e, n, h] = levels.map((v) => cost(rows.filter((r) => r.level === v))) as [number, number, number];
  const stuck = rows.filter((r) => !r.done);
  console.log(`cost over all years: easy ${e.toFixed(0)}, normal ${n.toFixed(0)}, hard ${h.toFixed(0)}; raids that never ended: ${stuck.length}${stuck.length ? ` (${stuck.map((r) => `${r.level} year ${r.year} seed ${r.seed}`).join(', ')})` : ''}`);
  console.log(e < n && n < h && !stuck.length ? 'PASS' : 'FAIL');
  rows = [];
}
