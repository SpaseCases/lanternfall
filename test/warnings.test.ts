// 24: the alarm at the main building, what a band does when its target goes, the clock and winter's warning.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { damageBuilding } from '../src/sim/combat.ts';
import { dayOfSeason, daysToWinter, tickAt } from '../src/sim/clock.ts';
import { DAY_TICKS, DAYS_PER_SEASON, GRID, KEEP_ALARM, SEAT, TICK_HZ, TILE } from '../src/sim/config.ts';
import { setAlight } from '../src/sim/fire.ts';
import { keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { NO_RAIDS, newRaid } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addRaider, createState } from '../src/sim/state.ts';
import { claimStartPair } from '../src/sim/territory.ts';
import type { Building, EventType, Raid, SimState } from '../src/sim/types.ts';
import { valleyOf } from '../src/sim/territory.ts';
import { clockWords, keepAlarm, SlowDown } from '../src/ui/warnWords.ts';

const count = (s: SimState, type: EventType, from = 0): number => s.events.filter((e) => e.type === type && e.seq > from).length;
const run = (s: SimState, n: number): void => { for (let i = 0; i < n; i++) step(s); };

function quiet(seed = 3, territory = true): SimState {
  const s = createState(seed, { territory, townEvents: false });
  s.nextRaid = NO_RAIDS;
  return s;
}

test('24: one alarm for an attack, however many blows; another after a quiet minute', () => {
  const s = quiet();
  const k = keepOf(s)!;
  assert.equal(keepAlarm(s), null);
  for (let i = 0; i < 20; i++) damageBuilding(s, k, 1), (s.tick += TICK_HZ * 10);
  assert.equal(count(s, 'keepHit'), 1);
  assert.match(s.events.at(-1)!.msg, /They are at the camp!/);
  assert.equal(keepAlarm(s)!.text, 'They are at the camp!');
  assert.ok(Math.abs(keepAlarm(s)!.share - (SEAT.hp[0] - 20) / SEAT.hp[0]) < 1e-9);
  s.tick += KEEP_ALARM.shows;
  assert.equal(keepAlarm(s), null, 'the bar goes when they have stopped');
  s.tick += KEEP_ALARM.quiet;
  damageBuilding(s, k, 1);
  assert.equal(count(s, 'keepHit'), 2);
});

test('24: raiders at the door sound it once in the real game, and blows on other buildings never do', () => {
  const s = quiet(3, false);
  const k = keepOf(s)!, x = (k.x + 1.5) * TILE, z = k.y * TILE - 1;
  const raid = newRaid(s, 2);
  for (const dx of [-1, 1]) addRaider(s, x + dx, z, 30, raid.id);
  run(s, 20 * TICK_HZ);
  assert.ok(k.hp < SEAT.hp[3], 'they struck it');
  assert.equal(count(s, 'keepHit'), 1);
  const o = quiet(3, false);
  damageBuilding(o, addBuilding(o, 'house', 60, 60, true), 5);
  assert.equal(count(o, 'keepHit'), 0);
});

test('24: the main building is called by its level, on fire and when it falls', () => {
  for (const [grade, name] of SEAT.names.entries()) {
    const s = quiet();
    const k = keepOf(s)!;
    k.grade = grade;
    const lit = setAlight(s, (k.x + 1.5) * TILE, (k.y + 1.5) * TILE, 1);
    k.hp = 1;
    damageBuilding(s, k, 5);
    const said = s.events.map((e) => e.msg).join('|');
    assert.ok(said.includes(`The ${name} has fallen.`), said);
    if (lit) assert.ok(said.includes(`Fire! The ${name} is burning.`), said);
  }
  const s = quiet();
  const k = keepOf(s)!;
  assert.ok(setAlight(s, (k.x + 1.5) * TILE, (k.y + 1.5) * TILE, 1), 'a camp catches fire');
  assert.ok(s.events.some((e) => e.msg === 'Fire! The camp is burning.'));
});

/** A town that holds its start regions, and a band of six `away` m from the outpost of one of them, marching on it. */
function marched(away: number): { s: SimState; out: Building; raid: Raid; region: number } {
  const s = quiet(3);
  claimStartPair(s);
  s.wood = s.stone = 5000;
  const region = s.regions.findIndex((r, i) => i !== valleyOf(s).regionOf[keepOf(s)!.y * GRID + keepOf(s)!.x] && r.outpost >= 0);
  const out = s.buildings.find((b) => b.id === s.regions[region]!.outpost)!;
  const raid = newRaid(s, 6, 0, 0, region, out.id, true);
  raid.seen = true;
  for (let i = 0; i < 6; i++) addRaider(s, out.x * TILE + away, out.y * TILE + i * 0.8, 30, raid.id);
  return { s, out, raid, region };
}
/** A finished farmhouse beside the outpost, in its region. */
const farmBy = (s: SimState, out: Building): Building => addBuilding(s, 'house', out.x - 6, out.y, true);

test('24: an outpost the player takes down: its raiders turn on the nearest building in the region, and get there', () => {
  const { s, out, raid, region } = marched(40);
  const house = farmBy(s, out);
  assert.equal(valleyOf(s).regionOf[house.y * GRID + house.x], region);
  run(s, 5);
  const seq = s.eventSeq;
  step(s, [{ t: 'demolish', x: out.x, y: out.y }]);
  assert.ok(!s.buildings.includes(out), 'taken down');
  assert.equal(raid.target, house.id);
  assert.equal(raid.leaving, false);
  assert.ok(s.events.some((e) => e.seq > seq && e.msg === 'The raiders make for a house instead!'));
  for (let i = 0; i < 120 * TICK_HZ && !raid.leaving; i++) step(s);
  assert.ok(!s.buildings.some((b) => b.id === house.id), 'they brought the house down');
  assert.ok(raid.leaving, 'and that one was their own work, so they go home');
});

test('24: with nothing else in the region they make for the main building, and nobody hears of a band not yet seen', () => {
  const { s, out, raid } = marched(40);
  raid.seen = false;
  step(s, [{ t: 'demolish', x: out.x, y: out.y }]);
  assert.equal(raid.target, keepOf(s)!.id);
  run(s, 10);
  assert.equal(raid.leaving, false);
  assert.ok(!s.events.some((e) => /instead/.test(e.msg)));
});

test('24: raiders who bring the outpost down themselves go home; one lost before they came is no reason to', () => {
  const near = marched(3);
  farmBy(near.s, near.out);
  damageBuilding(near.s, near.out, 1e6);
  step(near.s);
  assert.equal(near.raid.leaving, true);
  const far = marched(60);
  const house = farmBy(far.s, far.out);
  damageBuilding(far.s, far.out, 1e6);
  step(far.s);
  assert.deepEqual([far.raid.leaving, far.raid.target], [false, house.id]);
});

test('24: the clock names the day of the season, and counts the days to winter', () => {
  const at = (day: number) => clockWords(tickAt(day, 12));
  assert.equal(at(0).date, 'Spring, day 1 of 3 · year 1');
  assert.equal(at(1).date, 'Spring, day 2 of 3 · year 1');
  assert.equal(at(8).date, 'Autumn, day 3 of 3 · year 1');
  assert.equal(at(9).date, 'Winter, day 1 of 3 · year 1');
  assert.equal(at(12).date, 'Spring, day 1 of 3 · year 2');
  assert.deepEqual([0, 7, 8, 9, 11, 12].map((d) => at(d).winter), ['Winter in 9 days', 'Winter in 2 days', 'Winter starts tomorrow', 'It is winter', 'It is winter', 'Winter in 9 days']);
  assert.equal(at(0).hour, '☀ 12:00');
  for (let d = 0; d < 24; d++) assert.equal(dayOfSeason(tickAt(d, 1)), (d % DAYS_PER_SEASON) + 1);
  assert.equal(daysToWinter(tickAt(8, 23.9)), 1);
});

test('24: winter is announced once, on the morning before it, with the food and the wood', () => {
  const s = quiet();
  s.tick = tickAt(7, 12);
  s.veg = 500;
  s.wood = 210;
  let told = 0, day = -1;
  for (let i = 0; i < 2.5 * DAY_TICKS; i++) {
    const seq = s.eventSeq;
    step(s);
    for (const e of s.events) if (e.seq > seq && e.type === 'winter') {
      told++;
      day = daysToWinter(e.tick);
      assert.match(e.msg, /^Winter tomorrow: food for \d+ days?, wood \d+\.$/);
    }
  }
  assert.deepEqual([told, day], [1, 1]);
});

test('24: the game slows once for a band seen and once for the alarm, never for a town just opened; and it is no rule of the game', () => {
  const s = quiet(3, false), slow = new SlowDown();
  newRaid(s, 3).seen = true;
  assert.equal(slow.look(s), false, 'a town saved in the middle of a raid');
  const raid = newRaid(s, 3);
  assert.equal(slow.look(s), false, 'nobody has seen them');
  raid.seen = true;
  const h = hashState(s);
  assert.deepEqual([slow.look(s), slow.look(s)], [true, false]);
  assert.equal(hashState(s), h);
  damageBuilding(s, keepOf(s)!, 1);
  assert.deepEqual([slow.look(s), slow.look(s)], [true, false]);
  damageBuilding(s, keepOf(s)!, 1);
  assert.equal(slow.look(s), false);
});

test('24: a town from before opens, with nobody at its door', () => {
  const { keepHit, ...rest } = quiet();
  assert.equal(keepHit, -1);
  assert.equal(migrate({ ...rest, version: 47 }).keepHit, -1);
});
