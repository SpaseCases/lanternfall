// 9b: fields, the wheat chain, wild berries, food by kind and spoilage.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bushesNear } from '../src/sim/berries.ts';
import { layField } from '../src/sim/build.ts';
import { seasonOf } from '../src/sim/clock.ts';
import { BERRY, CROP, DAY_TICKS, DAYS_PER_SEASON, FIELD, GRID, SPOIL, START, STORE_KEEP } from '../src/sim/config.ts';
import { NEIGHBOURS } from '../src/sim/field.ts';
import { cropMax, fenceCuts, fieldAt, fieldPlan, fieldPrice, furrow, gapAt, starterField } from '../src/sim/fields.ts';
import { upkeep } from '../src/sim/economy.ts';
import { tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { eat, foodOf, inGranary, spoilFood, spoilRate } from '../src/sim/larder.ts';
import { migrate } from '../src/sim/migrate.ts';
import { clearTrees } from '../src/sim/nodes.ts';
import { buildRoad } from '../src/sim/roadWay.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import { capacity, nearestStore } from '../src/sim/stores.ts';
import type { Building, SimState } from '../src/sim/types.ts';

const MID = GRID / 2;

/** A cleared scripted town with one farmhouse south-east of the keep. */
function town(seed = 5): { s: SimState; farm: Building } {
  const s = createState(seed, { territory: false });
  s.nextRaid = 1e9;
  clearTrees(s, MID - 30, MID - 30, 60, 60);
  s.nodes = s.nodes.filter((n) => n.kind === 'tree');
  s.nodeRev++;
  s.wood = 300;
  s.stone = 100;
  return { s, farm: addBuilding(s, 'farm', MID + 8, MID + 8, true) };
}
const lay = (s: SimState, x: number, y: number, w: number, h: number): boolean => layField(s, x, y, x + w - 1, y + h - 1, 'veg');
const runTo = (s: SimState, done: () => boolean, days = 12): void => {
  for (let i = 0; i < days * DAY_TICKS && !done(); i++) step(s);
};

test('a field drag: sizes, reach, the most a farmhouse works, and what a bigger farm costs', () => {
  const { s, farm } = town();
  const at = (x: number, y: number, w: number, h: number): unknown => fieldPlan(s, x, y, x + w - 1, y + h - 1).problem;
  assert.equal(at(farm.x + 3, farm.y, 1, 4), 'small');
  assert.equal(at(farm.x + 2 + FIELD.reach, farm.y, 2, 2), 'noFarm');
  assert.equal(at(farm.x + 3, farm.y, 7, 7), 'full', 'more than one farmhouse can work');
  assert.equal(at(farm.x, farm.y, 3, 3), 'blocked');
  assert.equal(fieldPlan(s, farm.x + 6, farm.y + 3, farm.x + 3, farm.y).problem, null, 'dragged backwards');
  // Nine tiles are free, then a wood each, then two.
  assert.deepEqual([9, 10, 24, 25, 48].map(fieldPrice), [0, 1, 15, 17, 63]);
  const wood = s.wood;
  assert.ok(lay(s, farm.x + 3, farm.y, 3, 3));
  assert.equal(s.wood, wood);
  assert.ok(lay(s, farm.x + 6, farm.y, 3, 4));
  assert.equal(s.wood, wood - 12);
  assert.equal(at(farm.x + 7, farm.y, 2, 2), 'field');
  s.wood = 0;
  assert.equal(at(farm.x + 3, farm.y + 5, 3, 3), 'wood');
});

test('a field keeps off roads, moves lamps, and nothing else is laid over it; taking it up pays half back', () => {
  const { s, farm } = town();
  buildRoad(s, farm.x + 3, farm.y + 4, farm.x + 9, farm.y + 4);
  assert.equal(fieldPlan(s, farm.x + 3, farm.y + 2, farm.x + 6, farm.y + 5).problem, 'road');
  addBuilding(s, 'lamp', farm.x + 4, farm.y + 1, true);
  const wood = s.wood;
  assert.ok(lay(s, farm.x + 3, farm.y, 4, 4));
  assert.ok(!s.buildings.some((b) => b.kind === 'lamp'));
  const n = s.buildings.length;
  step(s, [
    { t: 'build', kind: 'house', x: farm.x + 4, y: farm.y + 1 },
    { t: 'wall', x0: farm.x + 4, y0: farm.y + 1, x1: farm.x + 5, y1: farm.y + 1 },
    { t: 'road', x0: farm.x + 4, y0: farm.y + 1, x1: farm.x + 5, y1: farm.y + 1 },
  ]);
  assert.equal(s.buildings.length, n);
  assert.equal(s.roads.length, 7);
  step(s, [{ t: 'demolish', x: farm.x + 3, y: farm.y }]);
  assert.equal(s.fields.length, 0);
  assert.equal(s.wood, wood - fieldPrice(16) + Math.floor(fieldPrice(16) / 2));
});

test('on the land: no field on water or on ground that is not yours', () => {
  const s = createState(3);
  s.wood = 1e4;
  const plan = (t: number): unknown => {
    const x = t % GRID;
    const y = (t - x) / GRID;
    const b = addBuilding(s, 'farm', x + 3, y, true);
    const why = fieldPlan(s, x, y, x + 1, y + 1).problem;
    step(s, [{ t: 'demolish', x: b.x, y: b.y }]);
    return why;
  };
  const seen = new Set<unknown>();
  for (let t = GRID * 20 + 20; t < GRID * (GRID - 20) && !(seen.has('water') && seen.has('unclaimed')); t += 1777) if (t % GRID > 10 && t % GRID < GRID - 10) seen.add(plan(t));
  assert.ok(seen.has('water'), [...seen].join());
  assert.ok(seen.has('unclaimed'), [...seen].join());
});

test('a farmhouse comes with a 3×3 field, and its fields go when it does', () => {
  const { s, farm } = town();
  step(s, [{ t: 'build', kind: 'farm', x: MID - 14, y: MID + 8 }]);
  assert.equal(s.fields.length, 1);
  assert.equal(s.fields[0]!.w * s.fields[0]!.h, FIELD.starter ** 2);
  assert.notEqual(s.fields[0]!.farm, farm.id);
  step(s, [{ t: 'demolish', x: MID - 14, y: MID + 8 }]);
  assert.equal(s.fields.length, 0);
});

test('two crops grow through summer, come in by kind in autumn, and the field rests in winter', () => {
  const { s, farm } = town();
  s.veg = 0;
  s.bread = 300; // so nobody eats the harvest first
  const veg = starterField(s, farm)!;
  assert.ok(lay(s, farm.x - 4, farm.y - 4, 3, 3));
  const wheat = s.fields[1]!;
  step(s, [{ t: 'crop', id: wheat.id, crop: 'wheat' }, { t: 'reserve', n: 0 }]);
  runTo(s, () => seasonOf(s.tick) === 'autumn');
  for (const f of [veg, wheat]) assert.equal(f.grown, cropMax(s, f), f.crop);
  assert.equal(cropMax(s, wheat), 9 * CROP.perTile.wheat);
  // The crop can't be changed with the harvest standing.
  step(s, [{ t: 'crop', id: wheat.id, crop: 'veg' }]);
  assert.equal(wheat.crop, 'wheat');
  runTo(s, () => seasonOf(s.tick) === 'winter');
  assert.equal(s.stats.made.wheat, cropMax(s, wheat));
  assert.equal(s.stats.made.veg, cropMax(s, veg));
  assert.ok(s.wheat > 0);
  runTo(s, () => false, 1);
  assert.deepEqual([veg.grown, wheat.peak], [0, 0]);
});

test('farmers step over a fence only at its gaps', () => {
  const { s, farm } = town();
  assert.ok(lay(s, farm.x + 3, farm.y - 1, 5, 5));
  const f = s.fields[0]!;
  const cut = fenceCuts(s, NEIGHBOURS)!;
  const north = NEIGHBOURS.findIndex((d) => d[0] === 0 && d[1] === -1);
  for (let i = 0; i < f.w; i++) assert.equal((cut[tileIndex(f.x + i, f.y)]! >> north) & 1, gapAt(i, f.w) ? 0 : 1);
  assert.equal(cut[tileIndex(f.x + 2, f.y + 2)], 0, 'no fence inside');
  // 9l: nor diagonally past its corners from outside, where walkers slipped onto the corner tile and went in circles.
  for (const [x, y, dx, dy] of [[f.x - 1, f.y, 1, -1], [f.x + f.w, f.y, -1, -1], [f.x - 1, f.y + f.h - 1, 1, 1], [f.x + f.w, f.y + f.h - 1, -1, 1]] as const) {
    const k = NEIGHBOURS.findIndex((d) => d[0] === dx && d[1] === dy), back = NEIGHBOURS.findIndex((d) => d[0] === -dx && d[1] === -dy);
    assert.deepEqual([(cut[tileIndex(x, y)]! >> k) & 1, (cut[tileIndex(x + dx, y + dy)]! >> back) & 1], [1, 1]);
  }
  // Watch them for a day.
  let crossed = 0;
  const was = new Map<number, number>();
  step(s, [{ t: 'reserve', n: 0 }]);
  for (let i = 0; i < DAY_TICKS / 2; i++) {
    step(s);
    for (const u of s.units) {
      const t = tileIndex(Math.floor(u.x / 2), Math.floor(u.z / 2));
      const from = was.get(u.id) ?? t;
      was.set(u.id, t);
      if (from === t || !!fieldAt(s, from) === !!fieldAt(s, t)) continue;
      const k = NEIGHBOURS.findIndex((d) => d[0] === (t % GRID) - (from % GRID) && d[1] === Math.floor(t / GRID) - Math.floor(from / GRID));
      if (k < 4) crossed++, assert.equal((cut[from]! >> k) & 1, 0, `over the fence at ${from}`);
    }
  }
  assert.ok(crossed > 0, 'nobody went in');
  assert.notEqual(furrow(f, 0), furrow(f, 1));
});

test('wheat becomes flour and flour bread, twice as much, and only as much as is soon eaten', () => {
  const { s, farm } = town();
  farm.staff = 0;
  addBuilding(s, 'windmill', MID - 6, MID + 4, true);
  addBuilding(s, 'bakery', MID + 4, MID + 4, true);
  s.veg = 400;
  s.wheat = 200;
  step(s, [{ t: 'reserve', n: 0 }]);
  runTo(s, () => false, 1);
  const { flour, bread } = s.stats.made;
  assert.ok(flour > 0 && bread > 0, `flour ${flour}, bread ${bread}`);
  // A batch may be on its way to the mill or in it.
  const ground = 200 - s.wheat - s.stats.spoiled.wheat;
  assert.ok(flour <= ground && ground - flour <= 20, `${ground} wheat, ${flour} flour`);
  const want = START.villagers * 2 * SPOIL.breadDays;
  assert.ok(s.bread <= want + 48, `bread ${s.bread}, wanted ${want}`);
  assert.ok(s.flour > 0, 'the rest stays flour');
});

test('15: berries are there from the first day, in winter too, until a hut picks them; every bush is full again in spring', () => {
  const s = createState(2, { territory: false });
  s.nextRaid = 1e9;
  s.veg = 400;
  assert.ok(s.bushes.length > 200, `${s.bushes.length} bushes`);
  assert.deepEqual(createState(2, { territory: false }).bushes, s.bushes, 'the same seed, the same bushes');
  // The best spot near the keep.
  let best: [number, number] = [0, 0];
  let most = 0;
  for (let y = MID - 40; y < MID + 40; y += 3) for (let x = MID - 40; x < MID + 40; x += 3) {
    const n = Math.max(Math.abs(x - MID), Math.abs(y - MID)) < 5 ? 0 : bushesNear(s, x, y).length;
    if (n > most) (most = n), (best = [x, y]);
  }
  assert.ok(most >= 3, `${most} in reach`);
  const hut = addBuilding(s, 'gatherer', best[0], best[1], true);
  clearTrees(s, hut.x, hut.y, 2, 2);
  step(s, [{ t: 'reserve', n: 0 }]);
  assert.ok(s.bushes.every((b) => b.left === BERRY.berries));
  runTo(s, () => s.stats.made.berries > 0, 2);
  assert.ok(s.stats.made.berries > 0, 'picked in the first spring');
  // Picked bare, a bush stays bare; the ones out of reach keep theirs through the winter.
  const reach = new Set(bushesNear(s, hut.x, hut.y).map((b) => b.t));
  for (const b of s.bushes) if (reach.has(b.t)) b.left = 0;
  s.veg = 400;
  s.wood = 400;
  runTo(s, () => seasonOf(s.tick) === 'winter');
  runTo(s, () => hut.note !== '', 1);
  assert.match(hut.note, /picked bare/);
  assert.ok(s.bushes.every((b) => b.left === (reach.has(b.t) ? 0 : BERRY.berries)));
  // One with fruit left is picked in the snow.
  const made = s.stats.made.berries;
  s.bushes.find((b) => reach.has(b.t))!.left = BERRY.berries;
  s.veg = 400;
  s.wood = 400;
  runTo(s, () => s.stats.made.berries > made, 2);
  assert.ok(s.stats.made.berries > made, 'picked in winter');
  assert.equal(seasonOf(s.tick), 'winter');
  hut.staff = 0; // nobody picks on the first morning
  runTo(s, () => seasonOf(s.tick) === 'spring');
  step(s);
  assert.ok(s.tick > DAY_TICKS * (DAYS_PER_SEASON * 4 - 1));
  assert.deepEqual(s.bushes.filter((b) => b.left !== BERRY.berries), [], 'full again');
});

test('food by kind: everyone eats a bit of each, and a pantry is filled the same way', () => {
  const l = { bread: 10, veg: 10, berries: 10, meat: 0, fish: 0, smoked: 0, eggs: 0, milk: 0 };
  assert.equal(eat(l, 9), 9);
  assert.deepEqual(l, { bread: 7, veg: 7, berries: 7, meat: 0, fish: 0, smoked: 0, eggs: 0, milk: 0 });
  assert.equal(eat(l, 100), 21);
  assert.equal(foodOf(l), 0);
  const { s } = town();
  [s.bread, s.veg, s.berries] = [50, 50, 50];
  upkeep(s);
  assert.equal(foodOf(s), 150 - START.villagers * 2);
  for (const k of ['bread', 'veg', 'berries'] as const) assert.ok(50 - s[k] >= 2 && 50 - s[k] <= 3, `${k} ${s[k]}`);
});

test('spoilage: each kind at its own rate, in stores and pantries, slower in winter and in a granary', () => {
  const { s } = town();
  const house = addBuilding(s, 'house', MID - 8, MID, true);
  const fill = (): void => {
    s.berries = s.bread = s.veg = s.wheat = s.flour = s.barley = s.ale = 200;
    house.larder = { bread: 100, veg: 100, berries: 100, meat: 0, fish: 0, smoked: 0, eggs: 0, milk: 0 };
    s.spoil.part = { berries: 0, bread: 0, veg: 0, wheat: 0, flour: 0, barley: 0, ale: 0, meat: 0, fish: 0, smoked: 0, eggs: 0, milk: 0 };
  };
  fill();
  spoilFood(s);
  assert.deepEqual(s.spoil.today, { berries: 45, bread: 36, veg: 18, wheat: 2, flour: 2, barley: 2, ale: 2, meat: 0, fish: 0, smoked: 0, eggs: 0, milk: 0 });
  assert.equal(house.larder!.bread, 88);
  // The granary takes what spoils fastest first: all the berries, then bread.
  addBuilding(s, 'granary', MID - 12, MID, true);
  assert.deepEqual(inGranary(s), { berries: s.berries, bread: SPOIL.holds - s.berries, veg: 0, wheat: 0, flour: 0, barley: 0, ale: 0, meat: 0, fish: 0, smoked: 0, eggs: 0, milk: 0 });
  fill();
  spoilFood(s);
  assert.deepEqual(s.spoil.today, { berries: 30, bread: 30, veg: 18, wheat: 2, flour: 2, barley: 2, ale: 2, meat: 0, fish: 0, smoked: 0, eggs: 0, milk: 0 });
  const summer = spoilRate(s, 'veg');
  s.tick = DAY_TICKS * DAYS_PER_SEASON * 3;
  assert.equal(spoilRate(s, 'veg'), summer / 2);
  s.level = 'hard';
  assert.ok(spoilRate(s, 'veg') > summer / 2);
  // Parts of a piece add up over the days.
  const few = town().s;
  few.veg = few.berries = few.bread = few.flour = 0;
  few.wheat = 20;
  for (let i = 0; i < 6; i++) spoilFood(few);
  assert.equal(few.wheat, 19);
});

test('a granary is a store for food and grain only', () => {
  const { s, farm } = town();
  const g = addBuilding(s, 'granary', farm.x + 4, farm.y, true);
  assert.equal(capacity(s, 'wheat'), STORE_KEEP + SPOIL.holds);
  assert.equal(capacity(s, 'wood'), STORE_KEEP);
  assert.equal(nearestStore(s, farm.x * 2, farm.y * 2, 'veg')?.id, g.id);
  assert.equal(nearestStore(s, farm.x * 2, farm.y * 2, 'wood')?.kind, 'keep');
});

test('a town with fields saves and loads, and runs on the same', () => {
  const { s, farm } = town();
  starterField(s, farm);
  runTo(s, () => false, 1);
  const back = migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(hashState(back), hashState(s));
  for (let i = 0; i < 600; i++) step(s), step(back);
  assert.equal(hashState(back), hashState(s));
});
