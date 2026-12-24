// 9k: the bot mayor plays well enough that its games mean something: it digs stone, keeps its
// woodcutters near a store, meets the first band with a tower, and asks for no more hands than it has.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { DAY_TICKS, SEAT } from '../src/sim/config.ts';
import { villagerCount } from '../src/sim/economy.ts';
import { spawnRaid } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { siegeTown } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';

function play(seed: number, days: number, raids: boolean, each?: (s: SimState) => void): SimState {
  const s = createState(seed);
  if (!raids) s.nextRaid = 1e12;
  while (s.tick < days * DAY_TICKS && s.outcome === 'playing') {
    step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
    each?.(s);
  }
  return s;
}

test('9k: in a calm town the bot sends hands to the stone and stores wood by the woods', () => {
  let dug = 0;
  let was = Infinity;
  const s = play(1, 10, false, (t) => {
    dug += Math.max(0, t.stone - was);
    was = t.stone;
  });
  assert.ok(dug >= 20, `${dug} stone dug in ten days`);
  const stores = s.buildings.filter((b) => b.work <= 0 && (b.kind === 'keep' || b.kind === 'storehouse'));
  const cutters = s.buildings.filter((b) => b.kind === 'woodcutter' && b.work <= 0);
  assert.ok(cutters.some((b) => stores.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < 20)), 'every woodcutter is far from a store');
});

test('9k: with raids on the first band finds a tower, and the town outlives it', () => {
  let tower = -1;
  const s = play(3, 8, true, (t) => {
    if (tower < 0 && t.buildings.some((b) => b.kind === 'tower' && b.work <= 0)) tower = t.tick / DAY_TICKS;
  });
  assert.ok(tower >= 0 && tower < 6, `first tower on day ${tower}`);
  assert.equal(s.outcome, 'playing');
});

test('9k: the bot asks for no more hands than the town has', () => {
  const s = play(2, 6, false);
  s.reserve = 2;
  s.tick -= s.tick % DAY_TICKS; // its staffing hour
  step(s, botCommands(s));
  const asked = s.buildings.filter((b) => b.work <= 0 && !b.engine).reduce((a, b) => a + b.staff, 0);
  assert.ok(asked <= Math.max(0, villagerCount(s) - s.reserve), `${asked} asked of ${villagerCount(s)}`);
});

test('9l: spare stone faces the palisade, gates first, a few at a time; not while the next level needs it, nor with raiders about', () => {
  const s = siegeTown('closed', 1);
  s.buildings.find((b) => b.kind === 'keep')!.grade = 2;
  s.nextRaid = 0;
  const faced = (stone: number): string[] => {
    s.stone = stone;
    return botCommands(s).flatMap((c) => (c.t === 'upgrade' ? [s.buildings.find((b) => b.x === c.x && b.y === c.y)!.kind] : [])).filter((k) => k === 'wall' || k === 'gate');
  };
  assert.deepEqual(faced(SEAT.raise[3]!.stone), [], 'the keep comes first');
  const some = faced(1000);
  assert.ok(some.length > 0 && some.length <= 4, `${some.length} at once`);
  assert.equal(some[0], 'gate');
  spawnRaid(s, 6);
  assert.deepEqual(faced(1000), [], 'nobody works on the wall in a raid');
});
