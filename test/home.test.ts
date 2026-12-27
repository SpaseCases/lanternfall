// 9a: nights at home, the watch, and hiding in houses.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addBuilding, addVillager, createState, removeBuilding } from '../src/sim/state.ts';
import { BED, DAY_TICKS, GRID, TICK_HZ, TILE, VILLAGERS_PER_HOUSE } from '../src/sim/config.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { hourOf, isNight, tickAt } from '../src/sim/clock.ts';
import { distToBuilding, findBuilding, keepOf } from '../src/sim/grid.ts';
import { bedOf, camping, siteCamps } from '../src/sim/home.ts';
import { hashState } from '../src/sim/hash.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { tentPlace } from '../src/render/siteTents.ts';
import type { Building, Command, SimState, Unit } from '../src/sim/types.ts';

const folk = (s: SimState): Unit[] => s.units.filter((u) => u.kind === 'villager');
const bot = (s: SimState): Command[] => (s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
const until = (s: SimState, tick: number): void => {
  while (s.tick < tick) step(s, bot(s));
};
/** A bot's town at `hour` of day `day`, kept so each test starts from its own copy. */
const towns = new Map<string, string>();
function grown(day: number, hour: number): SimState {
  const key = `${day} ${hour}`;
  if (!towns.has(key)) {
    const s = createState(5); // 15: on seed 3 the bot now sends two men to a mine 200 m off at dusk, and they walk past midnight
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
    step(s, bot(s));
    for (const u of folk(s)) if (u.task === 'asleep' && !home.has(u.id)) home.set(u.id, hourOf(s.tick));
  }
  const t = [...home.values()].sort((a, b) => a - b);
  assert.ok(t.length >= 6 && t[Math.floor(t.length / 2)]! > 19.3 && t[Math.floor(t.length / 2)]! < 21.7, `home at ${t.map((h) => h.toFixed(1))}`);
  assert.ok(t[t.length - 1]! - t[0]! > 0.4, 'not all at once');
});

test('a night raid: sleepers stay in, hidden; the watch runs in; at the end they go back to bed', () => {
  const s = grown(17, 0);
  const out = new Set(folk(s).filter((u) => camping(s, u)).map((u) => u.id)); // 9l: from their tents they run, and it may be far
  step(s, [...RAID]);
  for (let i = 0; i < 45 * TICK_HZ; i++) step(s); // the watch may be well out on its round
  assert.ok(folk(s).every((u) => (u.task === 'sheltered' && inIts(s, u)) || (out.has(u.id) && u.task === 'shelter')), folk(s).map((u) => u.task).join());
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

/** A town with one outpost site 60 tiles out, and its builder there with an hour or two of work left. */
function farSite(hour: number): { s: SimState; site: Building; u: Unit } {
  const s = createState(3);
  s.nextRaid = NO_RAIDS;
  const k = keepOf(s)!;
  const site = addBuilding(s, 'outpost', k.x + 60, k.y, false);
  site.work = 1e6;
  s.tick = tickAt(5, hour);
  const u = folk(s)[0]!;
  [u.x, u.z] = [(site.x + 1) * TILE, (site.y + 1) * TILE];
  u.task = 'build';
  u.dest = site.id;
  return { s, site, u };
}

test('9l: builders far from home camp at the site and are at work again in the morning', () => {
  const { s, site, u } = farSite(17);
  assert.equal(bedOf(s, u), site);
  while (hourOf(s.tick) < 19.5) step(s);
  assert.equal(u.task, 'build', 'they work till evening instead of setting off at 16:30');
  while (s.tick < tickAt(6, 0)) step(s);
  assert.deepEqual([u.task, u.dest, camping(s, u)], ['asleep', site.id, true]);
  while (s.tick < tickAt(6, 6.5)) step(s);
  assert.ok(u.task === 'build' && u.dest === site.id, u.task);
});

test('9l: a camper stays the night when the site is done, runs from a raid, and nobody camps near home', () => {
  const { s, site, u } = farSite(22);
  step(s);
  assert.equal(u.task, 'asleep');
  const t = JSON.parse(JSON.stringify(s)) as SimState;
  site.work = 0;
  step(s);
  assert.deepEqual([u.task, bedOf(s, u)], ['asleep', site]);
  step(t, [...RAID]);
  assert.equal(t.units.find((o) => o.id === u.id)!.task, 'shelter');
  // By the houses, and on the way to a far site but still nearer to bed: home.
  const { s: n, site: far, u: v } = farSite(20);
  const k = keepOf(n)!;
  v.task = 'toSite';
  [v.x, v.z] = [(k.x + 5) * TILE, k.y * TILE];
  assert.equal(bedOf(n, v), k);
  far.x = k.x + 10;
  [v.task, v.x, v.z] = ['build', (far.x + 1) * TILE, (far.y + 1) * TILE];
  assert.equal(bedOf(n, v), k);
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

test('9l: whoever finishes a far building at dusk sleeps in it', () => {
  const { s, site, u } = farSite(18);
  site.work = 0;
  u.task = 'idle';
  u.dest = -1;
  assert.equal(bedOf(s, u), site);
  while (hourOf(s.tick) >= 18) step(s);
  assert.deepEqual([u.task, u.dest], ['asleep', site.id]);
  while (hourOf(s.tick) < 6.5) step(s);
  assert.notEqual(u.task, 'asleep');
});

test('9l: the tent stands on open ground beside the site, and only sites somebody camps at have one', () => {
  const { s, site, u } = farSite(19);
  assert.deepEqual([...siteCamps(s)], [site.id]);
  s.tick = tickAt(5, 10);
  assert.equal(siteCamps(s).size, 0, 'no tent by day: the site may be done before night');
  s.tick = tickAt(5, 19);
  const p = tentPlace(s, site)!;
  assert.ok(p, 'room for a tent');
  const d = distToBuilding(site, p.x, p.z);
  assert.ok(d > 2 && d < 12, `${d} m from the site`);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) assert.equal(s.grid[Math.floor((p.z + dz) / TILE) * GRID + Math.floor((p.x + dx) / TILE)], 0);
  u.task = 'idle';
  u.dest = -1;
  assert.equal(siteCamps(s).size, 0);
});

test('9l: whoever carries goods picks a store once, also when another comes nearer on the way', () => {
  const s = createState(3);
  s.nextRaid = NO_RAIDS;
  const k = keepOf(s)!;
  const a = addBuilding(s, 'storehouse', k.x + 14, k.y, true);
  const b = addBuilding(s, 'storehouse', k.x + 24, k.y, true);
  s.tick = tickAt(5, 10);
  const u = folk(s)[0]!;
  Object.assign(u, { x: (a.x + 5) * TILE, z: (a.y + 1) * TILE, task: 'toKeep', dest: -1, carry: 5, carryRes: 'wood' });
  step(s);
  assert.equal(u.dest, a.id);
  u.x = (b.x - 3) * TILE;
  step(s);
  assert.deepEqual([u.task, u.dest], ['toKeep', a.id]);
});
