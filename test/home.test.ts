// 9a: nights at home, the watch, and hiding in houses.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addBuilding, addVillager, createState, removeBuilding } from '../src/sim/state.ts';
import { BED, DAY_TICKS, TICK_HZ, VILLAGERS_PER_HOUSE } from '../src/sim/config.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { hourOf, isNight, tickAt } from '../src/sim/clock.ts';
import { distToBuilding, findBuilding, keepOf } from '../src/sim/grid.ts';
import { bedOf } from '../src/sim/home.ts';
import { hashState } from '../src/sim/hash.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import type { Command, SimState, Unit } from '../src/sim/types.ts';

const folk = (s: SimState): Unit[] => s.units.filter((u) => u.kind === 'villager');
// 9l: no outposts: whoever builds one 180 m out walks home past midnight, because nobody sets off before BED.earliest (9l's notes).
const near = (s: SimState): Command[] => (s.tick % BOT_EVERY === 0 ? botCommands(s).filter((c) => c.t !== 'build' || c.kind !== 'outpost') : []);
const until = (s: SimState, tick: number): void => {
  while (s.tick < tick) step(s, near(s));
};
/** A bot's town at `hour` of day `day`, kept so each test starts from its own copy. */
const towns = new Map<string, string>();
function grown(day: number, hour: number): SimState {
  const key = `${day} ${hour}`;
  if (!towns.has(key)) {
    const s = createState(3);
    s.nextRaid = NO_RAIDS;
    until(s, tickAt(day, hour));
    towns.set(key, JSON.stringify(s));
  }
  return JSON.parse(towns.get(key)!) as SimState;
}
const RAID = [{ t: 'raid', size: 3 }] as const;
const inIts = (s: SimState, u: Unit): boolean => {
  const b = findBuilding(s, u.dest);
  return !!b && distToBuilding(b, u.x, u.z) === 0;
};

test('everyone is in bed at home by midnight but the watch, and back at work in the morning', () => {
  const s = grown(16, 19);
  assert.ok(folk(s).length >= BED.watch[0] && s.units.some((u) => u.home >= 0));
  until(s, tickAt(17, 0));
  assert.ok(s.watch.length > 0);
  for (const u of folk(s)) {
    if (s.watch.includes(u.id)) { assert.equal(u.task, 'watch'); continue; }
    assert.equal(u.task, 'asleep', `villager ${u.id} is ${u.task} at midnight`);
    assert.equal(u.dest, bedOf(s, u)!.id);
    if (u.job < 0 && u.home >= 0) assert.equal(u.dest, u.home);
    assert.ok(inIts(s, u));
  }
  until(s, tickAt(17, 6.2));
  for (const u of folk(s)) assert.equal(u.task === 'asleep' || u.task === 'toBed', s.watch.includes(u.id), 'only the watch lies in');
  until(s, tickAt(17, BED.watchUp + 0.2));
  assert.ok(folk(s).every((u) => u.task !== 'asleep' && u.task !== 'toBed'));
});

test('they leave at their own moments, and come home between about 20:00 and 21:00', () => {
  const s = grown(16, 16);
  const home = new Map<number, number>();
  while (hourOf(s.tick) >= 16) {
    step(s, near(s));
    for (const u of folk(s)) if (u.task === 'asleep' && !home.has(u.id)) home.set(u.id, hourOf(s.tick));
  }
  const t = [...home.values()].sort((a, b) => a - b);
  assert.ok(t.length >= 6 && t[Math.floor(t.length / 2)]! > 19.3 && t[Math.floor(t.length / 2)]! < 21.7, `home at ${t.map((h) => h.toFixed(1))}`);
  assert.ok(t[t.length - 1]! - t[0]! > 0.4, 'not all at once');
});

test('a night raid: sleepers stay in, hidden; the watch runs in; at the end they go back to bed', () => {
  const s = grown(17, 0);
  step(s, [...RAID]);
  for (let i = 0; i < 45 * TICK_HZ; i++) step(s); // the watch may be well out on its round
  assert.ok(folk(s).every((u) => u.task === 'sheltered' && inIts(s, u)), folk(s).map((u) => u.task).join());
  for (const r of s.raids) r.done = true;
  s.units = s.units.filter((u) => u.kind !== 'raider');
  step(s);
  assert.ok(isNight(s.tick));
  for (const u of folk(s)) if (!s.watch.includes(u.id)) assert.ok(u.task === 'asleep' || u.task === 'toBed', u.task);
});

test('a day raid: the nearest house with room, twice its folk at most; when it falls they run to another', () => {
  const s = createState(3);
  s.nextRaid = NO_RAIDS;
  const k = keepOf(s)!;
  const near = addBuilding(s, 'house', k.x + 14, k.y, true);
  const cap = VILLAGERS_PER_HOUSE * BED.crowd;
  s.units = s.units.filter((u) => u.kind !== 'villager');
  for (let i = 0; i < cap + 2; i++) Object.assign(addVillager(s), { x: near.x * 2 - 3, z: near.y * 2 + 1 });
  step(s, [...RAID]);
  const going = (id: number): number => folk(s).filter((u) => u.dest === id).length;
  assert.equal(going(near.id), cap);
  assert.equal(going(k.id), 2);
  for (let i = 0; i < 25 * TICK_HZ; i++) step(s);
  assert.equal(folk(s).filter((u) => u.task === 'sheltered').length, cap + 2);
  removeBuilding(s, near);
  step(s);
  step(s);
  assert.equal(folk(s).filter((u) => u.task === 'shelter' && u.dest === k.id).length, cap);
});

test('a house gone or on fire in the night: its folk go to the main building, and get a new home at the next dusk', () => {
  const s = grown(17, 0);
  const [a, b] = s.buildings.filter((h) => h.kind === 'house' && folk(s).some((u) => u.dest === h.id && u.task === 'asleep'));
  assert.ok(a && b);
  const lost = folk(s).filter((u) => u.dest === a.id);
  const burnt = folk(s).filter((u) => u.dest === b.id);
  removeBuilding(s, a);
  b.fire = 0.5;
  step(s);
  for (const u of lost) assert.ok(u.home !== a.id && (u.task === 'bucket' || (u.task === 'toBed' && u.dest === (bedOf(s, u) ?? keepOf(s)!).id)), u.task);
  for (const u of burnt) assert.ok(u.task === 'bucket' || (u.task === 'toBed' && u.dest === keepOf(s)!.id), u.task);
});

test('someone whose work is far from home sleeps there', () => {
  const s = createState(3);
  s.nextRaid = NO_RAIDS;
  const k = keepOf(s)!;
  const hut = addBuilding(s, 'woodcutter', k.x + 50, k.y, true);
  const u = folk(s)[0]!;
  assert.equal(bedOf(s, u), k);
  u.job = hut.id;
  assert.equal(bedOf(s, u), hut);
  hut.fire = 0.5;
  assert.equal(bedOf(s, u), k);
});

test('the same seed gives the same nights, also from a save', () => {
  const a = grown(16, 19);
  const b = grown(16, 19);
  for (let i = 0; i < DAY_TICKS / 2; i++) {
    step(a);
    step(b);
  }
  assert.equal(hashState(a), hashState(b));
});
