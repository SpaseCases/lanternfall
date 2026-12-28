// 29: are towns lost more often, or hurt much worse, since raiders start further out and stop lost workplaces (28) and
// carry off goods and people (29)? The bot mayor plays each land on Normal up to the last raid of year 2's autumn (17 men); from that
// town the same raid is played twice, with today's rules and with an older checkout's, to a day after it is over.
//   git worktree add /tmp/before 388bf7e && node tools/plunder-check.ts --before=/tmp/before [--seeds=1-12] [--jobs=4] [--raid=5] [--save=<folder>]
//   --save: each land's town just before the raid, and the first town with captives in a camp, as JSON.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DAY_TICKS, MARCH, PRICES, RAID_WARNING, TRADABLES, raidPlan } from '../src/sim/config.ts';
import { bodyOf } from '../src/data/villagers.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { tickAt } from '../src/sim/clock.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { tileOfMetres } from '../src/sim/grid.ts';
import type { SimState } from '../src/sim/types.ts';

const arg = (n: string, d = ''): string => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const RAID = Number(arg('raid', '5'));
interface End { outcome: string; men: number; how: string; buildings: number; killed: number; other: number; caught: number; freed: number; taken: number; men0: number; women0: number; menLeft: number; womenLeft: number; goods: number; share: number; soldiers: number }
interface Row { seed: number; folk: number; worth: number; before: End | null; after: End | null; early: string[]; secs: number }
type Rules = { step: typeof step; botCommands: typeof botCommands };

const count = (s: SimState, kind: string): number => s.units.filter((u) => u.kind === kind).length;
const worth = (s: SimState): number => TRADABLES.reduce((n, r) => n + s[r] * PRICES.goods[r][0], 0);
const valued = (goods: object): number => Object.entries(goods).reduce((n, [r, k]) => n + k * PRICES.goods[r as keyof typeof PRICES.goods][0], 0);

/** Plays the town through its next raid and a day more. */
function through(s: SimState, { step, botCommands }: Rules): End {
  const from = s.raids.reduce((a, r) => Math.max(a, r.id), 0);
  const [b0, m0, w0] = [s.stats.buildingsLost, count(s, 'soldier'), worth(s)];
  let over = -1;
  const lost = { killed: 0, other: 0, caught: 0, freed: 0 };
  const sexes = (): [number, number] => {
    const all = s.units.filter((u) => u.kind === 'villager');
    const women = all.filter((u) => bodyOf(u.id).woman).length;
    return [all.length - women, women];
  };
  const [men0, women0] = sexes();
  let had = new Map<number, { x: number; z: number }>();
  let held = new Set<number>();
  while (s.outcome === 'playing' && (over < 0 || s.tick < over + DAY_TICKS)) {
    step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
    // One by one: a villager gone from the town without being caught is among the dead, or enlisted, went scouting or left.
    const now = new Map(s.units.filter((u) => u.kind === 'villager').map((u) => [u.id, { x: u.x, z: u.z }]));
    const caught = new Set((s.plunder?.captives ?? []).map((c) => c.u.id));
    for (const [id, u] of had) {
      if (now.has(id) || caught.has(id)) continue;
      const ill = s.events.some((e) => e.type === 'villagerKilled' && /fever/.test(e.msg) && e.tick >= s.tick - 1 && e.at?.x === tileOfMetres(u.x) && e.at.y === tileOfMetres(u.z));
      if (!ill && s.dead.some((d) => d.id === id)) lost.killed++;
      else lost.other++;
    }
    for (const id of caught) if (!held.has(id)) lost.caught++;
    for (const id of held) if (!caught.has(id)) lost.freed++;
    (had = now), (held = caught);
    const r = s.raids.find((o) => o.id > from);
    if (over < 0 && r?.done) over = s.tick;
    if (over < 0 && s.tick % DAY_TICKS === 0 && s.tick > tickAt(raidPlan(RAID).day + 3, 0)) break;
  }
  const r = s.raids.find((o) => o.id > from);
  const home = r?.haul?.home ?? {};
  return {
    outcome: s.outcome, men: r?.men ?? 0, how: !r ? 'no raid' : r.fled === 0 ? 'all killed' : r.broke ? 'broke' : 'left', buildings: s.stats.buildingsLost - b0, ...lost, men0, women0, menLeft: sexes()[0], womenLeft: sexes()[1], taken: r?.haul?.gone.length ?? 0,
    goods: Object.values(home).reduce((a, n) => a + n!, 0), share: w0 ? Math.round((valued(home) / w0) * 100) : 0, soldiers: m0 - count(s, 'soldier'),
  };
}

async function play(seed: number): Promise<Row> {
  const t0 = performance.now();
  const s = createState(seed, { level: 'normal' });
  const p = raidPlan(RAID, 'normal');
  const early: string[] = [];
  const told = new Set<number>();
  let kept = false;
  while (s.tick < tickAt(p.day, p.hour) - RAID_WARNING - MARCH.most - 1 && s.outcome === 'playing') {
    step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
    for (const r of s.raids) {
      if (!r.done || told.has(r.id)) continue;
      told.add(r.id);
      early.push(`${r.men} men ${r.fled === 0 ? 'killed' : r.broke ? 'broke' : 'left'}${r.haul ? `, took ${Object.values(r.haul.took).reduce((a, n) => a + n!, 0)} goods and ${r.haul.people} people, got home with ${Object.values(r.haul.home).reduce((a, n) => a + n!, 0)} and ${r.haul.gone.length}` : ''}`);
      if (arg('save') && !kept && r.haul?.gone.length) (kept = true), writeFileSync(join(arg('save'), `held-${seed}.json`), JSON.stringify(s));
    }
  }
  const row: Row = { seed, folk: count(s, 'villager'), worth: Math.round(worth(s)), before: null, after: null, early, secs: 0 };
  if (s.outcome === 'playing') {
    const text = JSON.stringify(s);
    if (arg('save')) writeFileSync(join(arg('save'), `town-${seed}.json`), text);
    row.after = through(JSON.parse(text) as SimState, { step, botCommands });
    if (arg('before')) {
      const at = (f: string): string => join(resolve(arg('before')), 'src/sim', f);
      row.before = through(JSON.parse(text) as SimState, { step: (await import(at('sim.ts'))).step, botCommands: (await import(at('bot.ts'))).botCommands });
    }
  }
  row.secs = Math.round((performance.now() - t0) / 1000);
  return row;
}

const say = (e: End | null): string => (e ? `${e.outcome}, ${e.men} men ${e.how}; ${e.buildings} buildings, ${e.killed} villagers killed, ${e.caught} caught, ${e.freed} freed, ${e.other} enlisted, ill or left; ${e.men0} men and ${e.women0} women, a day later ${e.menLeft} and ${e.womenLeft}; ${e.soldiers} soldiers lost${e.goods || e.taken ? `; carried off ${e.goods} goods (${e.share}% of the stores' worth) and ${e.taken} people` : ''}` : '-');
if (arg('one')) console.log(JSON.stringify(await play(Number(arg('one')))));
else {
  const [from, to] = arg('seeds', '1-12').split('-').map(Number) as [number, number];
  const queue = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const rows: Row[] = [];
  const work = async (): Promise<void> => {
    for (let seed = queue.shift(); seed !== undefined; seed = queue.shift()) {
      const args = [import.meta.filename, `--one=${seed}`, ...['before', 'raid', 'save'].flatMap((n) => (arg(n) ? [`--${n}=${arg(n)}`] : []))];
      const out = await new Promise<string>((done) => {
        const c = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
        let t = '';
        c.stdout.on('data', (d) => (t += d));
        c.on('close', () => done(t));
      });
      if (!out) { console.log(`land ${seed}: FAILED`); process.exitCode = 1; continue; }
      const r = JSON.parse(out) as Row;
      rows.push(r);
      console.log(`land ${r.seed} (${r.folk} villagers, stores worth ${r.worth}, ${r.secs} s)\n  before: ${say(r.before)}\n  after:  ${say(r.after)}\n  earlier raids: ${r.early.join(' | ')}`);
    }
  };
  await Promise.all(Array.from({ length: Number(arg('jobs', '4')) }, work));
  for (const k of ['before', 'after'] as const) {
    const list = rows.flatMap((r) => (r[k] ? [r[k]] : []));
    const sum = (f: (e: End) => number): number => list.reduce((a, e) => a + f(e), 0);
    console.log(`${k}: ${list.length} towns, ${list.filter((e) => e.outcome === 'lost').length} lost; ${sum((e) => e.buildings)} buildings, ${sum((e) => e.killed)} villagers killed, ${sum((e) => e.caught)} caught, ${sum((e) => e.freed)} freed, ${sum((e) => e.other)} enlisted, ill or left, men ${sum((e) => e.men0)} to ${sum((e) => e.menLeft)}, women ${sum((e) => e.women0)} to ${sum((e) => e.womenLeft)}, ${sum((e) => e.soldiers)} soldiers lost; ${sum((e) => e.goods)} goods and ${sum((e) => e.taken)} people carried off`);
  }
}
