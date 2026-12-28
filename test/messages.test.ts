// 26: the list of messages: repeats merge and are counted, thirty at most, and a message keeps its place.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TILE } from '../src/sim/config.ts';
import { migrate } from '../src/sim/migrate.ts';
import { createState, emit, EVENT_KEEP } from '../src/sim/state.ts';
import type { SimEvent } from '../src/sim/types.ts';
import { counted, LOG_MAX, logEvent, whenWords, type LogLine } from '../src/ui/messageLog.ts';

const said = (seq: number, msg: string, type: SimEvent['type'] = 'idle'): SimEvent => ({ seq, tick: seq * 10, type, msg });

test('26: the same message again is one line with a count, at the top, with the newest time', () => {
  const lines: LogLine[] = [];
  for (const [i, msg] of ['full', 'sighted', 'full', 'full'].entries()) logEvent(lines, said(i + 1, msg));
  assert.deepEqual(lines.map((l) => [l.msg, l.count, l.tick]), [['full', 3, 40], ['sighted', 1, 20]]);
  assert.equal(counted('full', 3), 'full ×3');
  assert.equal(counted('sighted', 1), 'sighted');
  assert.match(whenWords(40), /^Day 1 · . \d\d:\d0$/u);
});

test('26: the list holds 30 lines, newest first, and a refused click is not news', () => {
  const lines: LogLine[] = [];
  for (let i = 1; i <= 45; i++) logEvent(lines, said(i, `m${i}`));
  logEvent(lines, said(46, 'Not enough wood.', 'denied'));
  assert.equal(LOG_MAX, 30);
  assert.deepEqual([lines.length, lines[0]!.msg, lines.at(-1)!.msg], [30, 'm45', 'm16']);
});

test('26: a message keeps the tile it happened on; the others none', () => {
  const s = createState(1);
  s.events.length = 0;
  emit(s, 'idle', 'nowhere');
  emit(s, 'built', 'a building', { kind: 'keep', x: 10, y: 20 });
  emit(s, 'generalFell', 'a man', { x: 31 * TILE + 0.5, z: 41 * TILE + 1 });
  emit(s, 'claimed', 'a region', { hx: 50, hy: 60 });
  const [a, b, c, d] = s.events;
  assert.ok(!('at' in a!), 'no empty place in the state');
  assert.ok(b!.at!.x >= 10 && b!.at!.y >= 20);
  assert.deepEqual([c!.at, d!.at], [{ x: 31, y: 41 }, { x: 50, y: 60 }]);
  for (let i = 0; i < 40; i++) emit(s, 'idle', 'more');
  assert.equal(s.events.length, EVENT_KEEP);
});

test('26: a version 52 save opens as it was', () => {
  const s = createState(1);
  const old = JSON.parse(JSON.stringify({ ...s, version: 52 }));
  assert.equal(migrate(old).events.length, s.events.length);
});
