// 13: the next season's ground is painted ahead of its turn, and kept up with the roads laid meanwhile (`groundView.test.ts` has the rest).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY_TICKS } from '../src/sim/config.ts';
import { seasonOf } from '../src/sim/clock.ts';
import { useValley } from '../src/sim/land.ts';
import { buildRoad } from '../src/sim/roadWay.ts';
import { groundCase } from './groundCase.ts';

test('13: the ground painted ahead of a season is as painted fresh', () => {
  const { s, season, keep, kept, same } = groundCase();
  // A row a frame at most: enough frames late in the season to have the next one done.
  s.tick += DAY_TICKS * 2;
  assert.equal(seasonOf(s.tick), season);
  for (let k = 0; k < 1700; k++) kept.update(s, season);
  buildRoad(s, keep.x - 6, keep.y + 6, keep.x - 6, keep.y + 16);
  same(season, 'a road laid with the next season painted');
  while (seasonOf(s.tick) === season) s.tick += 100;
  same(seasonOf(s.tick), 'the season turned');
  useValley(null);
});
