// 6b: the land generator (src/sim/landgen.ts): its checks over seeds, determinism, and the
// arithmetic rule (no trig, exp, hypot, pow or sqrt, so every browser builds the same land).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeLand } from '../src/sim/landgen.ts';
import { landChecks, landStats } from '../src/sim/landChecks.ts';
import { LAND } from '../src/sim/config.ts';

test('the land passes its checks over 24 seeds', () => {
  const bad: string[] = [];
  for (let seed = 1; seed <= 24; seed++) for (const p of landChecks(makeLand(seed))) bad.push(`seed ${seed}: ${p}`);
  assert.deepEqual(bad, []);
});

test('the same seed builds the same land; another seed a different one', () => {
  const a = makeLand(7);
  const b = makeLand(7);
  assert.deepEqual(a.height, b.height);
  assert.deepEqual(a.flags, b.flags);
  assert.deepEqual(a.regionOf, b.regionOf);
  assert.deepEqual(a.regions, b.regions);
  assert.deepEqual(a.rivers, b.rivers);
  assert.notDeepEqual(makeLand(8).regionOf, a.regionOf);
});

test('layouts vary by seed: both river families, turned every way, some with a tributary', () => {
  const seen = { across: 0, bend: 0, trib: 0, turns: new Set<number>() };
  for (let seed = 1; seed <= 24; seed++) {
    const l = makeLand(seed);
    seen[l.variant]++;
    if (l.rivers.length > 1) seen.trib++;
    seen.turns.add(l.orient & 3);
    const st = landStats(l);
    assert.ok(st.defended >= LAND.defend, `seed ${seed} river cuts off ${st.defended}`);
  }
  assert.ok(seen.across > 0 && seen.bend > 0 && seen.trib > 0, JSON.stringify(seen));
  assert.equal(seen.turns.size, 4);
});

test('the land modules use only exact arithmetic (no trig, exp, hypot, pow, sqrt or **)', () => {
  for (const f of ['landgen.ts', 'landRegions.ts', 'landChecks.ts']) {
    const src = readFileSync(new URL(`../src/sim/${f}`, import.meta.url), 'utf8')
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .join('\n');
    assert.doesNotMatch(src, /Math\.(cos|sin|tan|atan2?|exp|hypot|pow|sqrt|log|cbrt)\b|\*\*/, f);
  }
});
