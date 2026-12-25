// 13. What the slowest sim ticks spend their time on: replays a town saved by `tick-times --grow` twice, and profiles only
// the slow ones the second time (the sim is the same each run).
//   node tools/slow-ticks.ts <file> [--minutes=2] [--ms=6]
import { readFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { TICK_HZ } from '../src/sim/config.ts';
import { step } from '../src/sim/sim.ts';
import type { SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';

const arg = (n: string, d: string): number => Number(process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d);
const text = readFileSync(process.argv[2]!, 'utf8');
const ticks = arg('minutes', '2') * 60 * TICK_HZ;
const open = (): SimState => {
  const s = JSON.parse(text) as SimState;
  valleyFor(s.seed);
  return s;
};
const slow = new Map<number, number>();
const a = open();
for (let i = 0; i < ticks && a.outcome === 'playing'; i++) {
  const cmds = a.tick % BOT_EVERY === 0 ? botCommands(a) : [];
  const t = performance.now();
  step(a, cmds);
  const ms = performance.now() - t;
  if (ms > arg('ms', '6')) slow.set(i, ms);
}
const ses = new Session();
ses.connect();
await ses.post('Profiler.enable');
await ses.post('Profiler.setSamplingInterval', { interval: 200 });
const b = open();
const last = Math.max(-1, ...slow.keys());
for (let i = 0; i <= last; i++) {
  const cmds = b.tick % BOT_EVERY === 0 ? botCommands(b) : [];
  if (!slow.has(i)) {
    step(b, cmds);
    continue;
  }
  await ses.post('Profiler.start');
  step(b, cmds);
  const { profile } = await ses.post('Profiler.stop');
  const kids = new Map(profile.nodes.map((n) => [n.id, n]));
  const up = new Map<number, number>();
  for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  const total = new Map<string, number>();
  profile.samples!.forEach((id, k) => {
    const seen = new Set<string>();
    for (let n: number | undefined = id; n !== undefined; n = up.get(n)) {
      const f = kids.get(n)!.callFrame;
      if (f.url.includes('/src/') && !seen.has(f.functionName)) {
        seen.add(f.functionName);
        total.set(f.functionName, (total.get(f.functionName) ?? 0) + Math.max(0, profile.timeDeltas![k]!) / 1000);
      }
    }
  });
  const top = [...total].sort((x, y) => y[1] - x[1]).slice(0, 9).map(([n, ms]) => `${n} ${ms.toFixed(1)}`);
  console.log(`tick ${i}: ${slow.get(i)!.toFixed(0)} ms: ${top.join(', ')}`);
}
ses.disconnect();
