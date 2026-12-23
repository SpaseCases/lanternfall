// 9p: coops, pigpens, byres and their pastures; feed, breeding, hay, the winter, and foals.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botCommands } from '../src/sim/bot.ts';
import { buildProblem, demolish, layPasture } from '../src/sim/build.ts';
import { seasonOf } from '../src/sim/clock.ts';
import { BUILDINGS, DAY_TICKS, DAYS_PER_SEASON, GRID, HORSE, KEEPER, LIVESTOCK, PASTURE, type Grazer } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { herdings, roomOn, stepHerds, surplus, winterHay } from '../src/sim/livestock.ts';
import { migrate, OldSaveError } from '../src/sim/migrate.ts';
import { clearTrees } from '../src/sim/nodes.ts';
import { pasturePlan, pasturePrice } from '../src/sim/pastures.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import type { Building, Pasture, SimState } from '../src/sim/types.ts';
import { herdSays, keeperSays, pastureSays } from '../src/ui/herdWords.ts';

const MID = GRID / 2;
const SEASON = DAYS_PER_SEASON * DAY_TICKS;

function town(seed = 5): SimState {
  const s = createState(seed, { territory: false });
  s.nextRaid = 1e9;
  Object.assign(s, { veg: 400, wood: 300, stone: 100, reserve: 0 });
  return s;
}
const run = (s: SimState, days: number, done: () => boolean = () => false): void => {
  for (let i = 0; i < days * DAY_TICKS && !done(); i++) step(s);
};
/** A byre by the keep with a pasture of w by h. */
function byre(kind: Grazer = 'cow', w = 8, h = 6, s = town()): { s: SimState; b: Building; p: Pasture } {
  clearTrees(s, MID + 4, MID - 4, 14, 12);
  const b = addBuilding(s, 'byre', MID + 5, MID - 4, true);
  assert.ok(layPasture(s, MID + 5, MID, MID + 4 + w, MID - 1 + h, kind), s.events.at(-1)?.msg);
  return { s, b, p: s.pastures[0]! };
}
/** Dawns only: `n` of them from the start of a season (0 spring to 3 winter), the herds and nothing else. */
const dawns = (s: SimState, season: number, n: number): void => {
  for (let d = 0; d < n; d++) {
    s.tick = 4 * SEASON + season * SEASON + d * DAY_TICKS;
    stepHerds(s);
  }
};

test('a pasture: near a byre, fenced for wood, nothing built on it, taken up with it', () => {
  const s = town();
  clearTrees(s, MID + 4, MID - 4, 14, 14);
  assert.equal(pasturePlan(s, MID + 5, MID, MID + 9, MID + 4).problem, 'noByre');
  const b = addBuilding(s, 'byre', MID + 5, MID - 4, true);
  assert.equal(pasturePlan(s, MID + 5, MID, MID + 6, MID + 1).problem, 'small');
  assert.equal(pasturePlan(s, MID + 5, MID, MID + 5 + PASTURE.most, MID + 4).problem !== null, true);
  const wood = s.wood;
  assert.ok(layPasture(s, MID + 5, MID, MID + 12, MID + 5, 'cow'));
  const p = s.pastures[0]!;
  assert.ok(s.wood >= wood - pasturePrice(p));
  assert.equal(p.flock.n, LIVESTOCK.cow.found);
  assert.equal(roomOn(p), 8);
  assert.equal(buildProblem(s, 'house', MID + 6, MID + 1), 'pasture');
  assert.equal(pasturePlan(s, MID + 8, MID + 2, MID + 12, MID + 6).problem, 'pasture');
  assert.ok(demolish(s, MID + 6, MID + 1));
  assert.equal(s.pastures.length, 0);
  assert.ok(layPasture(s, MID + 5, MID, MID + 12, MID + 5, 'sheep'));
  demolish(s, b.x, b.y);
  assert.equal(s.pastures.length, 0);
});

test('a herd breeds with a keeper up to its room, faster by a well, and not without one', () => {
  const grown = (keeper: boolean, well = false): number => {
    const s = town();
    const b = addBuilding(s, 'coop', MID + 6, MID, true);
    if (well) addBuilding(s, 'well', MID + 9, MID, true);
    if (keeper) b.workers.push(1);
    dawns(s, 0, 4);
    return b.flock!.n + b.flock!.grow;
  };
  assert.equal(grown(false), LIVESTOCK.hen.found);
  assert.ok(grown(true) > LIVESTOCK.hen.found + 1);
  assert.ok(grown(true, true) > grown(true));
  const s = town();
  const b = addBuilding(s, 'coop', MID + 6, MID, true);
  b.workers.push(1);
  b.flock!.n = LIVESTOCK.hen.room;
  dawns(s, 0, 9);
  assert.equal(b.flock!.n, LIVESTOCK.hen.room + KEEPER.over);
});

test('with hay for the winter a herd comes through whole; without it, it shrinks', () => {
  const after = (hay: number): number => {
    const { s, p } = byre();
    p.flock.n = 8;
    s.hay = hay;
    dawns(s, 3, DAYS_PER_SEASON);
    return p.flock.n;
  };
  const need = 8 * LIVESTOCK.cow.feed * DAYS_PER_SEASON;
  assert.equal(after(need), 8);
  assert.ok(after(0) <= 3, `${after(0)} left`);
  assert.ok(after(need / 2) < 8 && after(need / 2) > after(0));
  // Hens and pigs: barley first, then wheat, then vegetables.
  const s = town();
  const b = addBuilding(s, 'pigpen', MID + 6, MID, true);
  b.flock!.n = 8;
  Object.assign(s, { barley: 4, wheat: 100, veg: 100 });
  dawns(s, 3, 1);
  assert.deepEqual([s.barley, s.wheat, s.veg, b.flock!.n], [0, 96, 100, 8]);
  s.wheat = s.veg = 0;
  dawns(s, 3, 3);
  assert.ok(b.flock!.n < 8);
  // A herd that died out starts again in spring.
  b.flock!.n = 0;
  dawns(s, 0, 1);
  assert.equal(b.flock!.n, LIVESTOCK.pig.found);
});

test('a full pasture grows its own winter hay, and a crowded one grows less', () => {
  for (const kind of ['cow', 'sheep'] as const) {
    const { s, p } = byre(kind);
    p.flock.n = roomOn(p);
    dawns(s, 0, 2 * DAYS_PER_SEASON);
    assert.ok(p.hay >= p.flock.n * LIVESTOCK[kind].feed * DAYS_PER_SEASON, `${kind}: ${p.hay}`);
    const few = byre(kind);
    dawns(few.s, 0, 2 * DAYS_PER_SEASON);
    assert.ok(few.p.hay > p.hay);
  }
});

test('the keeper slaughters what is over the room, and in late autumn what the hay will not feed', () => {
  const { s, p } = byre();
  const h = (): boolean => surplus(s, herdings(s)[0]!);
  p.flock.n = 8;
  s.tick = 2 * SEASON;
  assert.equal(h(), false);
  p.flock.n = 9;
  assert.equal(h(), true);
  p.flock.n = 8;
  s.tick = 3 * SEASON - DAY_TICKS / 2;
  s.hay = winterHay(s);
  assert.equal(h(), false);
  s.hay = 4 * LIVESTOCK.cow.feed * DAYS_PER_SEASON;
  while (h()) p.flock.n--;
  assert.equal(p.flock.n, 4);
  s.hay = 0;
  while (h()) p.flock.n--;
  assert.equal(p.flock.n, KEEPER.pair);
});

test('keepers at work: eggs, milk, hay and meat reach the stores', () => {
  const { s, p } = byre();
  const coop = addBuilding(s, 'coop', MID - 8, MID, true);
  coop.flock!.n = 12;
  s.tick = SEASON + 1; // summer
  p.hay = 40;
  p.flock.n = 9;
  p.flock.ready = 8;
  coop.flock!.ready = 6;
  run(s, 1, () => s.stats.made.eggs > 0 && s.stats.made.milk > 0 && s.stats.made.hay >= 16 && s.stats.slaughtered > 0 && s.hay > 0);
  assert.equal(s.stats.slaughtered, 1);
  assert.ok(s.stats.made.eggs > 0 && s.stats.made.milk > 0 && s.stats.made.hay >= 16 && s.hay > 0, JSON.stringify(s.stats.made));
  assert.equal(s.stats.made.meat, LIVESTOCK.cow.meat);
});

test('sheep are shorn once, at the start of summer', () => {
  const { s, p } = byre('sheep');
  dawns(s, 1, DAYS_PER_SEASON);
  assert.equal(p.flock.ready, p.flock.n * LIVESTOCK.sheep.rate);
});

test('horses foal with hay and room', () => {
  const foals = (horses: number, hay: number): number => {
    const s = town();
    addBuilding(s, 'stable', MID + 6, MID, true);
    s.horses = horses;
    s.hay = hay;
    dawns(s, 0, 9);
    return s.horses - horses;
  };
  assert.ok(foals(6, 100) >= 2);
  assert.equal(foals(6, HORSE.foalHay - 1), 0);
  assert.equal(foals(1, 100), 0);
  assert.equal(foals(HORSE.perStable, 100), 0);
});

test('the panel says how a herd is doing', () => {
  const { s, b, p } = byre();
  assert.equal(herdSays(herdings(s)[0]!), '3 of 8 cows');
  assert.match(keeperSays(s, b), /48 of 96 tiles of pasture\. Hay in store: 0; .* need 27 /);
  assert.equal(pastureSays(s, p)[0], 'Cow pasture');
  const coop = addBuilding(s, 'coop', MID - 8, MID, false);
  assert.equal(keeperSays(s, coop), '');
  assert.equal(herdings(s).length, 1);
});

test('the bot drags pastures round its byre', () => {
  const s = town();
  addBuilding(s, 'byre', MID + 5, MID - 4, true);
  for (let i = 0; i < 2; i++) {
    const c = botCommands(s).filter((o) => o.t === 'pasture');
    assert.equal(c.length, 1);
    step(s, c);
  }
  assert.deepEqual(s.pastures.map((p) => p.flock.kind), ['cow', 'sheep']);
});

test('the same seed runs the same with herds, through a save, and older saves are refused', () => {
  const make = (): SimState => {
    const { s } = byre('sheep', 8, 6, town(7));
    addBuilding(s, 'coop', MID - 8, MID, true);
    addBuilding(s, 'pigpen', MID - 8, MID + 5, true);
    s.tick = 3 * SEASON - DAY_TICKS;
    return s;
  };
  const a = make();
  let b = make();
  run(a, 0.6);
  run(b, 0.6);
  b = migrate(JSON.parse(JSON.stringify(b)));
  run(a, 0.6);
  run(b, 0.6);
  assert.equal(seasonOf(a.tick), 'winter');
  assert.equal(hashState(a), hashState(b));
  assert.throws(() => migrate({ ...JSON.parse(JSON.stringify(a)), version: 33 }), OldSaveError);
  assert.ok(BUILDINGS.byre.workers === 2);
});
