// 32: does a second siege camp make a town harder to hold? The bot mayor plays each seed on Normal up to its first
// siege with two camps; from there the same town goes on twice, against two camps and against the one it was before.
//   node tools/two-camps-check.ts [--seeds=1-24] [--jobs=8] [--level=normal] [--save=<file>]     (about 10 minutes for 24)
//   --save: the first seed's town with both camps of its Great Siege pitched, by day, as a save (for pictures and frame times)
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { DAY_TICKS, DAYS_PER_SEASON, GREAT_SIEGE_YEAR, MARCH, RAID_WARNING, SIEGE, raidPlan, type Level } from '../src/sim/config.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { tickAt } from '../src/sim/clock.ts';
import { villagerCount } from '../src/sim/economy.ts';
import { twoCamps } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';

const arg = (n: string, d = ''): string => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const level = arg('level', 'normal') as Level;
const END = GREAT_SIEGE_YEAR * DAYS_PER_SEASON * 4 * DAY_TICKS;
interface Siege { year: number; camps: number; men: number; left: number; lost: number; people: number }
interface End { outcome: string; day: number; sieges: Siege[] }
interface Row { seed: number; fork: number; two: End | null; one: End | null; secs: number }

const people = (s: SimState): number => villagerCount(s) + s.units.filter((u) => u.kind === 'soldier').length;
const tick = (s: SimState): void => step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);

/** On to the end of the Great Siege's year: how it ends, and what each siege cost. */
function finish(s: SimState, save = ''): End {
  const sieges = new Map<number, Siege & { lost0: number; people0: number }>();
  while (s.tick < END && s.outcome === 'playing') {
    tick(s);
    if (s.tick % 30) continue;
    const live = s.raids.filter((r) => r.siege && !r.done);
    if (!live.length) continue;
    const y = live[0]!.siege;
    let q = sieges.get(y);
    if (!q) sieges.set(y, (q = { year: y, camps: live.length, men: live.reduce((a, r) => a + r.men, 0), left: 0, lost: 0, people: 0, lost0: s.stats.buildingsLost, people0: people(s) }));
    q.lost = s.stats.buildingsLost - q.lost0;
    q.people = q.people0 - people(s);
    q.left = live.reduce((a, r) => a + r.alive, 0);
    if (save && y === GREAT_SIEGE_YEAR && live.length === 2 && live.every((r) => r.phase === 'gather')) {
      writeFileSync(save, JSON.stringify(s));
      save = '';
    }
  }
  return { outcome: s.outcome, day: +(s.tick / DAY_TICKS).toFixed(1), sieges: [...sieges.values()].map(({ lost0: _a, people0: _b, ...r }) => r) };
}

function play(seed: number, save: string): Row {
  const t0 = performance.now();
  const s = createState(seed, { level });
  const fork = twoCamps(seed, 3) ? 3 : GREAT_SIEGE_YEAR;
  const p = Array.from({ length: 60 }, (_, i) => raidPlan(i, level)).find((o) => o.siege && o.year === fork)!;
  while (s.tick < tickAt(p.day, p.hour) - RAID_WARNING - MARCH.most - 1 && s.outcome === 'playing') tick(s);
  const row: Row = { seed, fork, two: null, one: null, secs: 0 };
  if (s.outcome === 'playing') {
    const text = JSON.stringify(s);
    row.two = finish(JSON.parse(text) as SimState, save);
    const table = SIEGE as { two: number };
    const from = table.two;
    table.two = 99;
    row.one = finish(JSON.parse(text) as SimState);
    table.two = from;
  }
  row.secs = Math.round((performance.now() - t0) / 1000);
  return row;
}

if (arg('one')) console.log(JSON.stringify(play(Number(arg('one')), arg('save'))));
else {
  const [from, to] = arg('seeds', '1-24').split('-').map(Number) as [number, number];
  const queue = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const rows: Row[] = [];
  const work = async (): Promise<void> => {
    for (let seed = queue.shift(); seed !== undefined; seed = queue.shift()) {
      const args = [import.meta.filename, `--one=${seed}`, `--level=${level}`, ...(arg('save') && seed === from ? [`--save=${arg('save')}`] : [])];
      const out = await new Promise<string>((done) => {
        const c = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
        let t = '';
        c.stdout.on('data', (d) => (t += d));
        c.on('close', () => done(t));
      });
      if (!out) { console.log(`seed ${seed}: FAILED`); process.exitCode = 1; continue; }
      const r = JSON.parse(out) as Row;
      rows.push(r);
      const say = (e: End): string => `${e.outcome} day ${e.day}, ${e.sieges.map((q) => `year ${q.year}: ${q.men} men in ${q.camps}, ${q.lost} buildings and ${q.people} people lost`).join('; ')}`;
      console.log(`seed ${r.seed} (${r.secs} s): ${r.two ? `TWO ${say(r.two)} | ONE ${say(r.one!)}` : `lost before its year ${r.fork} siege`}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(Number(arg('jobs', '8')), availableParallelism()) }, work));
  const got = rows.filter((r) => r.two);
  const won = (k: 'two' | 'one'): number => got.filter((r) => r[k]!.outcome === 'won').length;
  console.log(`${rows.length} towns, ${rows.length - got.length} lost before any second camp. Won: ${won('two')} of ${got.length} against two camps, ${won('one')} against one.`);
  for (const y of [3, 4]) for (const k of ['two', 'one'] as const) {
    const l = got.flatMap((r) => r[k]!.sieges.filter((q) => q.year === y));
    const mean = (f: (q: Siege) => number): string => (l.reduce((a, q) => a + f(q), 0) / l.length).toFixed(1);
    if (l.length) console.log(`  year ${y}, ${k}: ${l.length} sieges, ${mean((q) => q.men)} men, ${mean((q) => q.lost)} buildings and ${mean((q) => q.people)} people lost`);
  }
}
