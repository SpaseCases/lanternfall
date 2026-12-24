// 9l: how long a sim tick takes while raiders are on the map, in a real bot-grown town.
//   node tools/tick-times.ts --grow=<file> [--seed=1] [--level=normal] [--day=36]   plays a bot town to the first raid after that day and saves it
//   node tools/tick-times.ts <file> [--minutes=6]                                    replays that raid, timing each tick
// A tick over 4 ms here is about a whole frame on the target Mac (4× slower). Run it alone: other jobs beside it make spikes of their own. The hash at the end tells
// whether a change made for speed left the game exactly the same.
import { readFileSync, writeFileSync } from 'node:fs';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { DAY_TICKS, TICK_HZ, type Level } from '../src/sim/config.ts';
import { fieldBuilds } from '../src/sim/field.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';

const arg = (n: string, d = ''): string => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const foes = (s: SimState): number => s.units.filter((u) => (u.kind === 'raider' || u.kind === 'ram') && u.camp < 0).length;

const grow = arg('grow');
if (grow) {
  const s = createState(Number(arg('seed', '1')), { level: arg('level', 'normal') as Level });
  const day = Number(arg('day', '36'));
  while (s.outcome === 'playing' && !(s.tick > day * DAY_TICKS && foes(s) > 0)) step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
  writeFileSync(grow, JSON.stringify(s));
  console.log(`day ${Math.floor(s.tick / DAY_TICKS)}: ${s.outcome}, ${s.buildings.length} buildings, ${s.units.length - foes(s)} people, ${foes(s)} raiders`);
} else {
  const s = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as SimState;
  valleyFor(s.seed); // the land is made once, while the game loads
  const times: number[] = [];
  const slow: string[] = [];
  const until = s.tick + Number(arg('minutes', '6')) * 60 * TICK_HZ;
  while (s.tick < until && s.outcome === 'playing' && foes(s) > 0) {
    const cmds = s.tick % BOT_EVERY === 0 ? botCommands(s) : [];
    const n = fieldBuilds.count;
    const t = performance.now();
    step(s, cmds);
    const ms = performance.now() - t;
    times.push(ms);
    if (ms > 8) slow.push(`${ms.toFixed(0)}ms/${fieldBuilds.count - n}`);
  }
  const by = [...times].sort((a, b) => a - b);
  const at = (p: number): string => by[Math.min(by.length - 1, Math.floor(p * by.length))]!.toFixed(2);
  const over = (ms: number): number => times.filter((t) => t > ms).length;
  console.log(`${times.length} ticks (${(times.length / TICK_HZ).toFixed(0)} s), ${s.outcome}: mean ${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2)} ms, half under ${at(0.5)}, 95% ${at(0.95)}, 99% ${at(0.99)}, worst ${at(1)}; over 4 ms: ${over(4)}, over 16 ms: ${over(16)}`);
  console.log(`over 8 ms, the first 24 (ms/raider searches): ${slow.slice(0, 24).join(' ')}`);
  console.log(`hash ${hashState(s)}`);
}
