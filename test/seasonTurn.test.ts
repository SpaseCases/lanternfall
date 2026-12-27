// 13b: a season's turn is spread over frames, in order, with nothing left out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Season } from '../src/sim/config.ts';
import { createTurn } from '../src/render/ahead.ts';

const ALL = ['land', 'floor', 'edge', 'woods'];

test('13b: a season turns a step at a time, or all at once for a town being opened', () => {
  const done: string[] = [], frames: number[] = [];
  let f = 0, to: Season = 'spring';
  const turn = createTurn((step, season) => (assert.equal(season, to), done.push(step), frames.push(f)));
  const run = (n: number): void => { for (let k = 0; k < n; k++, f++) turn.frame(); };
  run(30);
  assert.deepEqual(done, [], 'nothing without a turn');
  turn.start('spring');
  run(30);
  assert.deepEqual(done, ALL);
  assert.ok(frames.every((n, i) => !i || n - frames[i - 1]! > 1), 'a quiet frame between any two');
  // Another season before the first is through: all of it for the new one.
  turn.start('spring');
  run(4);
  done.length = 0;
  to = 'summer';
  turn.start('summer');
  run(1);
  turn.finish();
  assert.deepEqual(done, ALL);
  run(30);
  assert.deepEqual(done, ALL, 'once');
});
