// 13: Auto graphics steps down when frames are late, up when there's room, and doesn't swing between two levels.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUTO, AutoQuality } from '../src/render/autoQuality.ts';
import type { Quality } from '../src/render/quality.ts';

/** Plays `secs` at the frame time each level costs (ms); counts the changes. */
const play = (a: AutoQuality, secs: number, ms: Record<Quality, number>, calm = true): number => {
  let n = 0;
  for (let t = 0; t < secs; ) {
    const dt = ms[a.level] / 1000;
    if (a.frame(dt, true, calm)) n++;
    t += dt;
  }
  return n;
};
const FAST = { low: 16.7, medium: 16.7, high: 16.7 };

test('a slow computer goes down to Low, and a level that stays slow stops it there', () => {
  const a = new AutoQuality('medium');
  play(a, 10, { low: 33, medium: 33, high: 33 });
  assert.equal(a.level, 'low');
});

test('a fast one climbs to High and stays', () => {
  const a = new AutoQuality('medium');
  assert.equal(play(a, 600, FAST), 1);
  assert.equal(a.level, 'high');
});

test('one that holds Medium only tries High now and then, ever more rarely', () => {
  const a = new AutoQuality('medium');
  const changes = play(a, 3600, { low: 16.7, medium: 16.7, high: 33 });
  assert.equal(a.level, 'medium');
  assert.ok(changes >= 4 && changes <= 10, `${changes} changes in an hour`);
});

test('after a heavy siege it comes back up, but not while the raiders are there', () => {
  const a = new AutoQuality('medium');
  play(a, 12, { low: 16.7, medium: 40, high: 60 }, false);
  assert.equal(a.level, 'low');
  play(a, AUTO.again * 2, { ...FAST, high: 40 }, false);
  assert.equal(a.level, 'low', 'not in a raid');
  play(a, 60, { ...FAST, high: 40 });
  assert.equal(a.level, 'medium');
});

test('a few hitches, a hidden tab or a pause change nothing', () => {
  const a = new AutoQuality('low');
  for (let i = 0; i < 4000; i++) assert.equal(a.frame(i % 20 === 0 ? 0.05 : 0.0167, true, true), false);
  for (let i = 0; i < 4000; i++) assert.equal(a.frame(i % 100 === 0 ? 2 : 0.0167, true, true), false);
  for (let i = 0; i < 4000; i++) assert.equal(a.frame(0.0167, false, true), false);
});
