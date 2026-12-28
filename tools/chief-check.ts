// 33: is a raid a warlord leads at least as hard as the same raid without him? The bot mayor plays each land up to a raid of
// year 2 or later, and from that town the raid is played twice, with him at its head and without, to a day after it is over.
// The towns are kept, so another run (after a change of CHIEF's numbers) takes seconds.
//   node tools/chief-check.ts --towns=<folder> [--seeds=1-12] [--jobs=8] [--raid=5]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DAY_TICKS, MARCH, RAID_WARNING, SIM_VERSION, raidPlan } from '../src/sim/config.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { tickAt } from '../src/sim/clock.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';

const arg = (n: string, d = ''): string => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const RAID = Number(arg('raid', '5'));
interface End { outcome: string; lord: string; men: number; led: boolean; how: string; fate: string; buildings: number; folk: number; soldiers: number; goods: number; secs: number }

const play = (s: SimState): void => step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);

function town(seed: number): string {
  const file = join(arg('towns'), `v${SIM_VERSION}-raid${RAID}-${seed}.json`);
  if (existsSync(file)) return readFileSync(file, 'utf8');
  const s = createState(seed, { level: 'normal' });
  const p = raidPlan(RAID, 'normal');
  while (s.outcome === 'playing' && s.tick < tickAt(p.day, p.hour) - RAID_WARNING - MARCH.most - 1) play(s);
  const text = JSON.stringify(s);
  writeFileSync(file, text);
  return text;
}

function through(text: string, with_: boolean): End {
  const s = JSON.parse(text) as SimState;
  for (const w of s.warlords) w.led = with_ ? 0 : 99;
  const from = s.raids.reduce((a, r) => Math.max(a, r.id), 0);
  const count = (kind: string): number => s.units.filter((u) => u.kind === kind).length;
  const [b0, m0] = [s.stats.buildingsLost, count('soldier')];
  let folk = 0;
  let seq = s.eventSeq;
  let over = -1;
  let start = -1;
  let led = false;
  const end = tickAt(raidPlan(RAID).day + 3, 0);
  while (s.outcome === 'playing' && (over < 0 || s.tick < over + DAY_TICKS) && (over >= 0 || s.tick < end)) {
    play(s);
    for (const e of s.events) if (e.seq > seq && (e.type === 'villagerKilled' || e.type === 'villagerTaken')) folk++;
    seq = s.eventSeq;
    const r = s.raids.find((o) => o.id > from);
    if (r && start < 0) (start = s.tick), (led = s.warlords.some((w) => w.at === 'raid'));
    if (over < 0 && r?.done) over = s.tick;
  }
  const r = s.raids.find((o) => o.id > from);
  return {
    outcome: s.outcome, lord: r?.lord ?? '', men: r?.men ?? 0, led, how: !r ? 'no raid' : !r.done ? 'not over' : r.fled === 0 ? 'all killed' : r.broke ? 'broke' : 'left', fate: s.warlords.find((w) => w.id === r?.lord)?.at ?? '',
    buildings: s.stats.buildingsLost - b0, folk, soldiers: m0 - count('soldier'), goods: Object.values(r?.haul?.home ?? {}).reduce((a, n) => a + n!, 0), secs: over < 0 ? -1 : Math.round((over - start) / 30),
  };
}

const say = (e: End): string => `${e.outcome}, ${e.lord || 'the wild'}, ${e.men} men ${e.how} after ${e.secs} s${e.led ? `, he is ${e.fate}` : ''}; ${e.buildings} buildings, ${e.folk} villagers killed or caught, ${e.soldiers} soldiers, ${e.goods} goods`;
if (arg('one')) {
  const text = town(Number(arg('one')));
  console.log(JSON.stringify((JSON.parse(text) as SimState).outcome === 'playing' ? [through(text, false), through(text, true)] : null));
} else {
  if (!arg('towns')) throw new Error('--towns=<folder> to keep the towns in');
  mkdirSync(arg('towns'), { recursive: true });
  const [a, b] = arg('seeds', '1-12').split('-').map(Number) as [number, number];
  const queue = Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const rows: [End, End][] = [];
  const work = async (): Promise<void> => {
    for (let seed = queue.shift(); seed !== undefined; seed = queue.shift()) {
      const out = await new Promise<string>((done) => {
        const c = spawn(process.execPath, [import.meta.filename, `--one=${seed}`, `--towns=${arg('towns')}`, `--raid=${RAID}`], { stdio: ['ignore', 'pipe', 'inherit'] });
        let t = '';
        c.stdout.on('data', (d) => (t += d));
        c.on('close', () => done(t));
      });
      const r = out ? (JSON.parse(out) as [End, End] | null) : null;
      if (!r) { console.log(`land ${seed}: ${out ? 'lost before the raid' : 'FAILED'}`); if (!out) process.exitCode = 1; continue; }
      if (!r[1].led) { console.log(`land ${seed}: he did not lead it (${say(r[1])})`); continue; }
      rows.push(r);
      console.log(`land ${seed}\n  without: ${say(r[0])}\n  with:    ${say(r[1])}`);
    }
  };
  await Promise.all(Array.from({ length: Number(arg('jobs', '8')) }, work));
  for (const k of [0, 1] as const) {
    const sum = (f: (e: End) => number): number => rows.reduce((n, r) => n + f(r[k]), 0);
    console.log(`${k ? 'with him' : 'without'}: ${rows.length} raids, ${sum((e) => Number(e.outcome === 'lost'))} towns lost, ${sum((e) => Number(e.how === 'left'))} left with what they came for; ${sum((e) => e.buildings)} buildings, ${sum((e) => e.folk)} villagers, ${sum((e) => e.soldiers)} soldiers, ${sum((e) => e.goods)} goods`);
  }
}
