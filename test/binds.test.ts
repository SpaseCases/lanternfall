// M10: the player's keys, the build bar's tabs, the hints and the settings that hold them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TABS, TOOLS } from '../src/data/tools.ts';
import { ACTIONS, boundTo, readBinds, rebind, toGame, toKey, toolForKey, type Binds } from '../src/game/binds.ts';
import { HomeKey } from '../src/game/homeKey.ts';
import { SEAT } from '../src/sim/config.ts';
import { createState } from '../src/sim/state.ts';
import { HINTS, nextHint, opens } from '../src/ui/hintWords.ts';

const of = (b: Binds, id: string): string => boundTo(b, ACTIONS.find((a) => a.id === id)!);
/** No key does two things in one place. */
function clear(b: Binds): void {
  for (const at of ['over', 'general'] as const) {
    const codes = ACTIONS.filter((a) => a.place === at || a.place === 'both').map((a) => boundTo(b, a)).filter(Boolean);
    assert.equal(new Set(codes).size, codes.length, `${at}: ${codes.filter((c, i) => codes.indexOf(c) !== i)}`);
  }
}

test('M10: with the usual keys every press means itself, and none clash', () => {
  clear({});
  for (const c of ['KeyW', 'KeyT', 'Digit1', 'Escape', 'ArrowUp', 'Space']) for (const g of [true, false]) {
    assert.equal(toGame({}, g, c), c);
    assert.equal(toKey({}, g, c), c);
  }
});

test('M10: a changed key does the new thing and the old one stops', () => {
  const b = rebind({}, 'raiders', 'Slash');
  assert.equal(toGame(b, false, 'Slash'), 'KeyN');
  assert.equal(toGame(b, false, 'KeyN'), '');
  assert.equal(toKey(b, false, 'KeyN'), 'Slash');
  assert.deepEqual(rebind(b, 'raiders', 'KeyN'), {}, 'back to the usual key leaves nothing to save');
});

test('M10: a key that is taken changes places, or its old action goes without', () => {
  const swap = rebind({}, 'turnLeft', 'KeyN');
  assert.deepEqual([of(swap, 'turnLeft'), of(swap, 'raiders')], ['KeyN', 'KeyQ']);
  // T is the tower overhead and the torch as the general: one gets the old key of an action of both views, and nothing clashes.
  clear(rebind({}, 'general', 'KeyT'));
  // A tool with no key of its own has none to give back.
  const well = rebind({}, 'tool:well', 'KeyT');
  assert.equal(of(well, 'tool:tower'), '');
  assert.equal(toolForKey(toGame(well, false, 'KeyT')), 'well');
  let b: Binds = {};
  const codes = ['KeyW', 'KeyG', 'KeyT', 'Space', 'KeyQ', 'Slash', 'Digit9', 'AltLeft', 'KeyF'];
  ACTIONS.forEach((a, i) => { b = rebind(b, a.id, codes[(i * 7) % codes.length]!); clear(b); });
});

test('M10: kept keys stay, and a damaged save is cleaned', () => {
  for (const c of ['Escape', 'ShiftLeft', 'ArrowUp', 'Tab', 'F5']) assert.deepEqual(rebind({}, 'raiders', c), {});
  assert.deepEqual(rebind({}, 'strike', 'Digit3'), {});
  assert.deepEqual(readBinds({ raiders: 'Slash', nothing: 'KeyA', pause: 4, strike: 'Digit1' }), { raiders: 'Slash' });
  assert.deepEqual(readBinds('x'), {});
});

test('M10: every tool is on one tab', () => {
  assert.deepEqual([...TABS.flatMap((t) => t.tools), 'demolish'].sort(), [...TOOLS].sort());
});

test('M10: hints come one at a time, go when done, and each level says what it opens', () => {
  const s = createState(3);
  const seen = new Set<string>();
  assert.equal(nextHint(s, false, seen)?.id, 'look');
  const next = nextHint(s, true, seen)!;
  assert.ok(seen.has('look') && next.id !== 'look');
  for (const h of HINTS) for (const pad of [true, false]) {
    assert.ok(h.text(pad).length > 20 && !/undefined|NaN|  /.test(h.text(pad)), h.id);
    if (pad) assert.ok(!/right-|right button|wheel/i.test(h.text(pad)), `${h.id} asks for a right click`);
  }
  const all = [0, 1, 2, 3].flatMap(opens);
  assert.equal(all.length, Object.keys(SEAT.unlock).length + 1);
});

test('24: Backspace goes home and back, and can be changed', () => {
  assert.equal(of({}, 'home'), 'Backspace');
  assert.equal(toGame({}, false, 'Backspace'), 'Backspace');
  const b = rebind({}, 'home', 'Slash');
  assert.deepEqual([toGame(b, false, 'Slash'), toGame(b, false, 'Backspace')], ['Backspace', '']);
  assert.deepEqual(rebind(b, 'home', 'Backspace'), {}, 'its usual key again leaves nothing to save');
  assert.deepEqual(readBinds({ home: 'Slash' }), { home: 'Slash' });
});

test('24: home, back to where you were, and from a new place home again', () => {
  const k = new HomeKey(), home = [100, 100] as const, away = { tx: 300, tz: 40, dist: 90 };
  const there = k.press(away, home);
  assert.deepEqual(there, { tx: 100, tz: 100, dist: 60 });
  assert.deepEqual(k.press(there, home), away);
  const other = { tx: 20, tz: 20, dist: 30 };
  assert.deepEqual(k.press(other, home), { tx: 100, tz: 100, dist: 30 });
  assert.deepEqual(k.press({ tx: 50, tz: 60, dist: 30 }, home), { tx: 100, tz: 100, dist: 30 }, 'moved off by hand: the key goes home again');
  // The banner always goes there, and the key brings you back.
  const b = new HomeKey();
  b.go(b.go(away, home), home);
  assert.deepEqual(b.press(there, home), away);
  b.go(away, home);
  b.forget();
  assert.deepEqual(b.press(there, home), there, 'another town: nowhere to go back to');
});
