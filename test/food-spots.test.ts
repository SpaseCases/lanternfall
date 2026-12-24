// 9u: the tags over the food on the land say what the sim holds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bushesNear, ripenBushes } from '../src/sim/berries.ts';
import { BERRY, DAY_TICKS, GRID } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';
import { herdSize, herdsNear, killDeer } from '../src/sim/wildlife.ts';
import { foodSpots, patchesOf, spotsOf } from '../src/ui/foodSpots.ts';

const summer = (territory = false): SimState => {
  const s = createState(5, { territory });
  s.tick = Math.ceil(BERRY.from * DAY_TICKS);
  ripenBushes(s);
  return s;
};
const total = (s: SimState, kind: string): number => foodSpots(s).filter((p) => p.kind === kind).reduce((a, p) => a + p.left, 0);

test('9u: every berry, deer and fish is on one tag, before and after some are taken', () => {
  const s = summer();
  const check = (): void => {
    assert.equal(total(s, 'berries'), s.bushes.reduce((a, b) => a + b.left, 0));
    assert.equal(total(s, 'fish'), s.waters.reduce((a, w) => a + w.fish, 0));
    const spots = foodSpots(s);
    s.herds.forEach((_, i) => assert.equal(spots.find((p) => p.key === `d${i}`)!.left, herdSize(s, i)));
  };
  assert.ok(total(s, 'berries') > 0 && total(s, 'fish') > 0 && total(s, 'deer') > 0);
  assert.equal(patchesOf(s).flat().length, s.bushes.length, 'each bush in one patch');
  check();
  s.bushes[0]!.left -= 3;
  s.waters[0]!.fish -= 7;
  killDeer(s, s.deer[0]!, 0, 0);
  check();
});

test('9u: a hut’s tags are the spots it lives off, and reading them changes nothing', () => {
  const s = summer();
  const was = hashState(s);
  const herd = s.herds[0]!.home;
  const [x, y] = [herd % GRID, Math.floor(herd / GRID)];
  assert.deepEqual([...spotsOf(s, { kind: 'hunter', x, y })], herdsNear(s, x, y).map((i) => `d${i}`));
  const b = s.bushes[0]!.t;
  const at = { kind: 'gatherer' as const, x: b % GRID, y: Math.floor(b / GRID) };
  const near = new Set(bushesNear(s, at.x, at.y));
  const mine = spotsOf(s, at);
  patchesOf(s).forEach((p, i) => assert.equal(mine.has(`b${i}`), p.some((k) => near.has(s.bushes[k]!))));
  assert.ok(mine.size > 0);
  assert.equal(hashState(s), was);
});

test('9u: no tag gives away food in land nobody has seen', () => {
  const s = summer(true);
  const known = foodSpots(s).length;
  for (const r of s.regions) r.revealed = true;
  assert.ok(known < foodSpots(s).length, `${known} of ${foodSpots(s).length}`);
});
