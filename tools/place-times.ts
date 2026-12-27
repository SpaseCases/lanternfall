// 13b: what placing a house costs the sim: the milliseconds of its tick and of the ones after it, in a grown town (`tick-times --grow`).
//   node tools/place-times.ts <town45.json> [--ghost] [--profile]   --ghost: as in play, where the building's ghost has already asked about the plot; --profile: where the time goes, by function
// The hash at the end tells whether a change made for speed left the game exactly the same.
import { readFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { siteProblem } from '../src/sim/build.ts';
import { hashState } from '../src/sim/hash.ts';
import { keepOf } from '../src/sim/grid.ts';
import { step } from '../src/sim/sim.ts';
import type { SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';

const s = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as SimState;
valleyFor(s.seed);
for (let i = 0; i < 300; i++) step(s, []);
const k = keepOf(s)!, ms: number[][] = [];
const session = process.argv.includes('--profile') ? new Session() : null;
session?.connect();
await session?.post('Profiler.enable');
await session?.post('Profiler.setSamplingInterval', { interval: 100 });
/** Ring by ring from the keep, the next plot a house can go on. */
let at = 0;
const plot = (): [number, number] | null => {
  const town = process.argv.includes('--ghost') ? s : structuredClone(s);
  for (; at < 4000; at++) {
    const r = 6 + Math.floor(at / 100), a = ((at % 100) / 100) * Math.PI * 2, x = Math.round(k.x + Math.cos(a) * r), y = Math.round(k.y + Math.sin(a) * r);
    if (!siteProblem(town, 'house', x, y)) return [x, y];
  }
  return null;
};
const total = new Map<string, number>();
let placed = 0;
for (let n = 0; n < 12; n++) {
  s.wood += 200;
  s.stone += 200;
  const p = plot();
  if (!p) break;
  placed++;
  await session?.post('Profiler.start');
  const row: number[] = [];
  for (let i = 0; i < 6; i++) {
    const t = performance.now();
    step(s, i ? [] : [{ t: 'build', kind: 'house', x: p[0], y: p[1] }]);
    row.push(performance.now() - t);
  }
  ms.push(row);
  if (session) {
    const { profile } = await session.post('Profiler.stop'), by = new Map(profile.nodes.map((n) => [n.id, { n, up: 0 }]));
    for (const n of profile.nodes) for (const c of n.children ?? []) by.get(c)!.up = n.id;
    profile.samples!.forEach((id, i) => {
      const seen = new Set<string>();
      for (let u = by.get(id); u; u = by.get(u.up)) {
        const name = `${u.n.callFrame.functionName || '(anon)'}:${u.n.callFrame.lineNumber + 1}`;
        if (!seen.has(name)) total.set(name, (total.get(name) ?? 0) + profile.timeDeltas![i]! / 1000);
        seen.add(name);
      }
    });
  }
  for (let i = 0; i < 40; i++) step(s, []);
}
const mid = (l: number[]): string => [...l].sort((a, b) => a - b)[l.length >> 1]!.toFixed(1);
console.log(`${placed} houses. The tick it's placed in: middle ${mid(ms.map((r) => r[0]!))} ms, worst ${Math.max(...ms.map((r) => r[0]!)).toFixed(1)}; the next five: ${[1, 2, 3, 4, 5].map((i) => mid(ms.map((r) => r[i]!))).join(' ')}`);
if (session) console.log([...total].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([n, t]) => `${n} ${(t / placed).toFixed(2)}`).join(' | '));
console.log(`hash ${hashState(s)}`);
