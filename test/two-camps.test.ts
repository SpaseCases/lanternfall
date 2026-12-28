// 32: two camps. From year 3 some sieges, and always the Great Siege, camp on two sides of the town: the same seed gives
// the same plan, scouts are told both sides, both assault on the same tick, and the siege is won when both are beaten.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY_TICKS, EDGES, GREAT_SIEGE_YEAR, RAID_WARNING, SIEGE, TICK_HZ, TILE, raidPlan, siegeForce } from '../src/sim/config.ts';
import { spawnSquad } from '../src/sim/army.ts';
import { botCommands } from '../src/sim/bot.ts';
import { tickAt } from '../src/sim/clock.ts';
import { distToBuilding, keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { comingFrom, NO_RAIDS, spawnRaid, twoCamps } from '../src/sim/raids.ts';
import { isDefence, twinOf } from '../src/sim/siege.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { Raid, SimState } from '../src/sim/types.ts';
import { raidLine } from '../src/ui/siegeWords.ts';

const run = (s: SimState, n: number): void => { for (let i = 0; i < n; i++) step(s); };
const fall = (s: SimState, r: Raid): void => { for (const u of s.units) if (u.raid === r.id) u.hp = 0; run(s, 2); };
/** A town at its start, besieged in `year`; the wild's own army. */
function besieged(seed: number, year = GREAT_SIEGE_YEAR): SimState {
  const s = createState(seed);
  s.nextRaid = NO_RAIDS;
  s.warlords = [];
  spawnRaid(s, 1, { siege: year });
  return s;
}
/** Degrees between the two camps, seen from the main building. */
function apart(s: SimState): number {
  const k = keepOf(s)!;
  const [a, b] = s.raids.map((r) => Math.atan2(r.gz - (k.y + 1.5) * TILE, r.gx - (k.x + 1.5) * TILE) * 180 / Math.PI) as [number, number];
  const d = Math.abs(a - b);
  return Math.min(d, 360 - d);
}
const told = (s: SimState): string[] => s.events.map((e) => e.msg);

test('which winters: never before year 3, always the Great Siege, else about every second by the seed', () => {
  let n = 0;
  for (let seed = 1; seed <= 200; seed++) {
    assert.ok(!twoCamps(seed, 1) && !twoCamps(seed, 2) && twoCamps(seed, GREAT_SIEGE_YEAR));
    for (const y of [3, 5]) if (twoCamps(seed, y)) n++;
  }
  assert.ok(n > 160 && n < 240, `${n} of 400`);
  assert.equal(besieged(1, 2).raids.length, 1);
});

test('on every seed the two camps lie on two sides, about 60 and 40, the big engines with the bigger one', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const s = besieged(seed);
    assert.equal(s.raids.length, 2, `seed ${seed}`);
    const [a, b] = s.raids as [Raid, Raid];
    assert.ok(twinOf(s, a) === b && twinOf(s, b) === a);
    assert.notEqual(a.edge, b.edge);
    // A quarter turn as planned; men set out a few metres round their spot, so the camps can end a step off.
    assert.ok(apart(s) > 80, `seed ${seed}: ${apart(s).toFixed(0)} degrees`);
    assert.equal(a.until, b.until);
    assert.deepEqual([a.men, b.men], [36, 24]);
    const f = siegeForce(GREAT_SIEGE_YEAR);
    assert.deepEqual([...a.engines, ...b.engines].sort(), [...f.engines].sort());
    assert.equal(a.ladders + b.ladders, f.ladders);
    assert.ok(!b.engines.some((e) => e === 'tower' || e === 'trebuchet') && b.engines.includes('ram') && b.ladders > 0);
    for (const r of s.raids) assert.ok(s.buildings.filter((o) => isDefence(o) || o.kind === 'keep').every((o) => distToBuilding(o, r.gx, r.gz) >= SIEGE.clear));
  }
});

test('the horn: scouts tell both sides a day ahead, and that is where they come from; without scouts nobody knows', () => {
  const i = Array.from({ length: 40 }, (_, k) => k).find((k) => raidPlan(k).siege && raidPlan(k).year === GREAT_SIEGE_YEAR)!;
  for (const scouts of [true, false]) {
    const play = (): SimState => {
      const s = createState(3);
      s.warlords = [];
      s.nextRaid = i;
      s.town.told = scouts ? i : -1;
      s.tick = tickAt(raidPlan(i).day, raidPlan(i).hour) - RAID_WARNING;
      step(s);
      return s;
    };
    const s = play();
    const c = s.coming!;
    assert.ok(c.second);
    const horn = told(s).find((m) => m.startsWith('The horn!'))!;
    const both = `${EDGES[c.edge]} and the ${EDGES[c.second.edge]}`;
    assert.equal(comingFrom(s), scouts ? both : null);
    assert.equal(horn.includes(`from the ${both}, in two camps`), scouts, horn);
    assert.equal(/north|east|south|west/.test(horn), scouts, horn);
    assert.equal(hashState(play()), hashState(s), 'the same seed gives the same plan');
    while (s.raids.length === 0) step(s);
    assert.deepEqual(s.raids.map((r) => r.edge), [c.edge, c.second.edge]);
  }
});

test('both camp, both assault on the same tick, and it goes the same from a save', () => {
  const s = besieged(6);
  for (const r of s.raids) r.engines = []; // so the bare town stands till the morning
  const [a, b] = s.raids as [Raid, Raid];
  for (let i = 0; i < 120 * TICK_HZ && !(a.phase === 'gather' && b.phase === 'gather'); i++) step(s);
  assert.deepEqual([a.phase, b.phase], ['gather', 'gather']);
  assert.ok(told(s).some((m) => /second camp/.test(m)));
  const t = migrate(JSON.parse(JSON.stringify(s)));
  while (s.tick < a.until - 1) { step(s); }
  assert.deepEqual([a.phase, b.phase], ['gather', 'gather']);
  run(s, 2);
  assert.deepEqual([a.phase, b.phase], ['assault', 'assault']);
  assert.equal(a.since, b.since);
  assert.equal(told(s).filter((m) => /assault begins/.test(m)).length, 1);
  while (t.tick < s.tick) step(t);
  assert.equal(hashState(t), hashState(s));
});

test('the Great Siege is won only when both camps are beaten, and counts as one siege', () => {
  for (const first of [0, 1]) {
    const s = besieged(4);
    run(s, 30);
    fall(s, s.raids[first]!);
    assert.ok(s.raids[first]!.done);
    assert.equal(s.outcome, 'playing');
    assert.equal(s.stats.raidsSurvived, 0);
    assert.ok(told(s).some((m) => /the other still stands/.test(m)));
    fall(s, s.raids[1 - first]!);
    assert.equal(s.outcome, 'won');
    assert.equal(s.stats.raidsSurvived, 1);
  }
});

test('the raid panel adds both up, and says nothing of a side nobody has seen', () => {
  const s = besieged(4);
  const [a, b] = s.raids as [Raid, Raid];
  a.seen = b.seen = false;
  assert.equal(raidLine(s).text, 'THE GREAT SIEGE! Not seen yet');
  b.seen = true;
  assert.match(raidLine(s).text, /^THE GREAT SIEGE: 24 men on the way$/);
  a.phase = b.phase = 'gather';
  assert.match(raidLine(s).more, /^There is a second camp that nobody has seen/);
  a.seen = true;
  assert.match(raidLine(s).text, /^THE GREAT SIEGE: 60 men on two sides, camped · assault in/);
  assert.ok(raidLine(s).more.startsWith(`They come from the ${EDGES[a.edge]} and the ${EDGES[b.edge]}.`));
});

test('the bot mayor posts part of his army toward each camp', () => {
  const s = besieged(4);
  const k = keepOf(s)!;
  const [kx, kz] = [(k.x + 1.5) * TILE, (k.y + 1.5) * TILE];
  for (let i = 0; i < 4; i++) spawnSquad(s, i % 2 ? 'archer' : 'pike', 8, kx + i * 3, kz + 12);
  for (const r of s.raids) r.seen = true;
  s.nextRaid = 1; // raids on, for the bot
  s.tick = DAY_TICKS;
  const goes = botCommands(s).filter((c) => c.t === 'order' && c.order === 'move') as { x: number; z: number }[];
  const near = s.raids.map((r) => goes.filter((g) => (g.x - kx) * (r.gx - kx) + (g.z - kz) * (r.gz - kz) > 0.9 * 12 * Math.hypot(r.gx - kx, r.gz - kz)).length);
  assert.deepEqual(near, [2, 2]);
});
