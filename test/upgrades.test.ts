// 9g: houses, workshops, storehouses, barracks and towers built up in place.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { damageBuilding } from '../src/sim/combat.ts';
import { costOf } from '../src/sim/seat.ts';
import { BETTER, BUILDINGS, DAY_TICKS, GRID, HOUSE, MOOD, REFUND, STORE_ADD, STORE_KEEP, TAXES, TOWER, UPGRADES, WORKSHOPS, type BuildingKind } from '../src/sim/config.ts';
import { finishAll, housingCap, upkeep } from '../src/sim/economy.ts';
import { buildingAt, buildingCentre, keepOf } from '../src/sim/grid.ts';
import { moodNow, workPace } from '../src/sim/happiness.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { clearTrees } from '../src/sim/nodes.ts';
import { ruinPrice } from '../src/sim/repairs.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addVillager, createState } from '../src/sim/state.ts';
import { stepTowers } from '../src/sim/combat.ts';
import { manned } from './crew.ts';
import { capacity } from '../src/sim/stores.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { nextStep, roomIn, squadsAt, stepProblem, streetPlan, towerRange } from '../src/sim/upgrades.ts';
import { maxHp } from '../src/sim/walls.ts';
import { streetSays } from '../src/ui/streetWords.ts';

const MID = GRID / 2;

function town(seed = 5): SimState {
  const s = createState(seed, { territory: false });
  s.nextRaid = 1e9;
  clearTrees(s, MID - 40, MID - 40, 80, 80);
  s.nodes = s.nodes.filter((n) => n.kind === 'tree');
  s.nodeRev++;
  s.wood = s.stone = s.veg = 300;
  return s;
}
const up = (b: Building) => ({ t: 'upgrade', x: b.x, y: b.y }) as const;
const goods = (s: SimState) => ({ wood: s.wood, stone: s.stone });

test('every kind: paid once, works on as it was, then a step better with its damage kept', () => {
  for (const kind of Object.keys(UPGRADES) as BuildingKind[]) {
    const s = town();
    const b = addBuilding(s, kind, MID + 6, MID - 10, true);
    b.hp -= 20;
    for (const [i, g] of UPGRADES[kind]!.entries()) {
      s.wood = s.stone = 300;
      step(s, [up(b), up(b)]); // the second is refused: it can't be paid for twice
      assert.deepEqual(goods(s), { wood: 300 - g.wood, stone: 300 - g.stone }, kind);
      assert.ok(b.up > 0 && b.work === 0 && b.grade === i, `${kind} still stands as it was`);
      assert.equal(stepProblem(s, b), 'building');
      finishAll(s);
      assert.deepEqual([b.grade, b.up, maxHp(b), b.hp], [i + 1, 0, g.hp, g.hp - 20], kind);
      assert.ok(g.hp > (UPGRADES[kind]![i - 1]?.hp ?? BUILDINGS[kind].hp));
    }
    assert.equal(stepProblem(s, b), 'top');
  }
  for (const k of WORKSHOPS) assert.ok(UPGRADES[k], k);
});

test('it waits for the hall or the manor, and says no when goods are short', () => {
  const s = town();
  const h = addBuilding(s, 'house', MID + 6, MID - 10, true);
  s.territory = true;
  const k = keepOf(s)!;
  k.grade = 0;
  assert.equal(stepProblem(s, h), 'locked');
  step(s, [up(h)]);
  assert.equal(h.up, 0);
  k.grade = 1;
  assert.equal(stepProblem(s, h), null);
  h.grade = 1;
  assert.equal(stepProblem(s, h), 'locked');
  k.grade = 2;
  assert.equal(stepProblem(s, h), null);
  s.stone = 0;
  assert.equal(stepProblem(s, h), 'stone');
});

test('villagers build it: nobody moves out, no goods or workers are lost, and new folk move in after', () => {
  const s = town();
  const h = addBuilding(s, 'house', MID + 6, MID - 10, true);
  const bakery = addBuilding(s, 'bakery', MID + 10, MID - 10, true);
  const store = addBuilding(s, 'storehouse', MID + 14, MID - 10, true);
  for (let i = 0; i < 2; i++) addVillager(s).home = h.id;
  s.flour = 200;
  step(s, []);
  const staff = bakery.workers.length;
  assert.ok(staff > 0);
  const [people, cap, room] = [s.units.filter((u) => u.kind === 'villager').length, capacity(s, 'wood'), housingCap(s)];
  assert.equal(cap, STORE_KEEP + STORE_ADD);
  step(s, [up(h), up(bakery), up(store)]);
  let working = 0;
  for (let i = 0; i < DAY_TICKS && (h.up || bakery.up || store.up); i++) {
    step(s);
    if (h.up) assert.equal(housingCap(s), room);
    if (store.up) assert.equal(capacity(s, 'wood'), cap);
    if (bakery.up && bakery.workers.length === staff) working++;
    assert.ok(s.units.filter((u) => u.home === h.id).length >= 2);
  }
  assert.deepEqual([h.grade, bakery.grade, store.grade], [1, 1, 1], 'done within a day');
  assert.ok(working > 0);
  assert.ok(s.units.filter((u) => u.kind === 'villager').length >= people);
  assert.equal(housingCap(s), room + 1);
  assert.equal(capacity(s, 'wood'), cap + STORE_ADD * (BETTER.store - 1));
});

test('what each gives: room, happiness and tax; pace; squads; range', () => {
  const s = town();
  const h = addBuilding(s, 'house', MID + 6, MID - 10, true);
  s.tax = 1;
  for (let i = 0; i < 2; i++) addVillager(s).home = h.id;
  h.larder!.veg = 100;
  h.fuel = 100;
  const day = (): number => { const g = s.gold; upkeep(s); return s.gold - g; };
  const base = day();
  const mood = moodNow(s).parts.homes;
  for (const grade of [1, 2]) {
    h.grade = grade;
    assert.equal(roomIn(h), 2 + grade);
    assert.equal(day(), base + HOUSE.tax[grade]! * TAXES[1]);
    assert.equal(moodNow(s).parts.homes, MOOD.parts.homes * HOUSE.mood[grade]!);
  }
  assert.equal(mood, 0);
  s.tax = 0;
  assert.equal(day(), 0, 'no taxes, no share');
  for (const kind of WORKSHOPS) {
    const b = addBuilding(s, kind, MID + 10, MID - 10, true);
    const slow = workPace(s, b);
    b.grade = 1;
    assert.equal(workPace(s, b), slow * BETTER.pace);
    s.buildings.pop();
  }
  assert.equal(squadsAt({ kind: 'barracks', grade: 1 }), squadsAt({ kind: 'barracks', grade: 0 }) + 1);
});

test('a great tower shoots at a raider a plain one cannot reach', () => {
  for (const grade of [0, 1]) {
    const s = town();
    const t = addBuilding(s, 'tower', MID + 12, MID - 10, true);
    t.grade = grade;
    const c = buildingCentre(t);
    step(s, []);
    manned(s, t);
    const d = (TOWER.range + BETTER.range) / 2;
    const r = addVillager(s);
    Object.assign(r, { kind: 'raider', x: c.x + d, z: c.z, hp: 30 });
    s.tick = Math.round(DAY_TICKS / 4); // daylight
    stepTowers(s);
    assert.equal(s.arrows.length, grade, `range ${towerRange(t)}`);
  }
});

test('taken down it pays back its steps, one under way in full; its ruin goes up again as good as it was', () => {
  const s = town();
  const h = addBuilding(s, 'house', MID + 6, MID - 10, true);
  h.grade = 1;
  const [a, b] = UPGRADES.house!;
  step(s, [up(h)]);
  const had = goods(s);
  step(s, [{ t: 'demolish', x: h.x, y: h.y }]);
  assert.equal(s.wood - had.wood, Math.floor(BUILDINGS.house.wood * REFUND) + Math.floor(a!.wood * REFUND) + b!.wood);
  assert.equal(s.stone - had.stone, Math.floor(a!.stone * REFUND) + b!.stone);
  const t = town();
  const tower = addBuilding(t, 'tower', MID + 6, MID - 10, true);
  const hut = addBuilding(t, 'builder', MID + 10, MID - 10, true);
  for (let i = 0; i < 3; i++) addVillager(t);
  tower.grade = 1;
  damageBuilding(t, tower, 1e6);
  const price = ruinPrice(t, t.ruins[0]!);
  const alone = costOf(t, 'tower', tower.x, tower.y); // a lookout: timber only
  assert.deepEqual(price, { wood: alone.wood + UPGRADES.tower![0]!.wood, stone: alone.stone + UPGRADES.tower![0]!.stone });
  const before = goods(t);
  let again: Building | undefined;
  for (let i = 0; i < DAY_TICKS && !again; i++) step(t), (again = t.buildings.find((o) => o.kind === 'tower'));
  assert.ok(again && hut.workers.length);
  assert.deepEqual([again!.grade, again!.hp], [1, UPGRADES.tower![0]!.hp]);
  assert.equal(before.stone - t.stone, price.stone);
});

test('the bot mayor builds up a full house once there is stone to spare', () => {
  const s = createState(3);
  s.nextRaid = 1e6; // 29: raids cut people down now, and a town short of hands asks days later
  keepOf(s)!.grade = 2;
  let asked = false;
  for (let i = 0; i < DAY_TICKS * 16 && !asked; i++) { // 9k: its towers, quarry and stores come first; 9l: and a hunter and houses; 15: and a gatherer
    for (const r of ['wood', 'stone', 'veg'] as const) s[r] = 380;
    s.wood = 600; // 9k: it keeps the keep's wood back before it builds anything up
    const cmds = i % BOT_EVERY === 0 ? botCommands(s) : [];
    asked = cmds.some((c) => c.t === 'upgrade' && !!UPGRADES[buildingAt(s, c.x, c.y)!.kind]);
    step(s, cmds);
  }
  assert.ok(asked);
  assert.ok(s.buildings.some((b) => b.up > 0));
});

test('same seed, same town; a save in the middle of an upgrade goes on the same', () => {
  const run = (save: boolean): string => {
    let s = town();
    const h = addBuilding(s, 'house', MID + 6, MID - 10, true);
    step(s, [up(h)]);
    for (let i = 0; i < 300; i++) step(s);
    if (save) s = migrate(JSON.parse(JSON.stringify(s)));
    for (let i = 0; i < 1500; i++) step(s);
    assert.equal(nextStep(s.buildings.find((b) => b.id === h.id)!)?.name, 'Stone house');
    return hashState(s);
  };
  assert.equal(run(true), run(false));
});

// ---- 25: a whole street with one order ----

/** Houses at 6, 10, 14 … tiles to the right of the middle. */
const street = (s: SimState, n: number): Building[] => Array.from({ length: n }, (_, i) => addBuilding(s, 'house', MID + 6 + i * 4, MID - 10, true));

test('25: one order builds up many houses, stops at the stores, and charges what it said', () => {
  const s = town();
  const row = street(s, 6);
  const g = UPGRADES.house![0]!;
  s.wood = g.wood * 4 + 3;
  s.stone = 300;
  const ids = row.map((b) => b.id).reverse();
  const p = streetPlan(s, ids);
  assert.deepEqual(p.now.map((b) => b.id), row.slice(0, 4).map((b) => b.id), 'nearest the main building first');
  assert.deepEqual([p.wood, p.stone, p.left, p.locked], [g.wood * 4, g.stone * 4, 2, 0]);
  assert.equal(streetSays(p, 6, true), `4 houses: ${p.wood} wood, ${p.stone} stone. 2 houses more can't be paid for yet. Let go to order`);
  const had = goods(s);
  step(s, [{ t: 'upgradeHouses', ids }]);
  assert.deepEqual([had.wood - s.wood, had.stone - s.stone], [p.wood, p.stone]);
  assert.deepEqual(row.map((b) => b.up > 0), [true, true, true, true, false, false]);
  assert.ok(s.events.some((e) => /4 houses are being built up.*other 2/.test(e.msg)));
  // Asked again with nothing to pay: refused, and nothing is taken.
  const left = goods(s);
  step(s, [{ t: 'upgradeHouses', ids }]);
  assert.deepEqual(goods(s), left);
  assert.equal(s.events.at(-1)!.type, 'denied');
});

test('25: only houses that can be built up count; the ones that wait for a better main building are told apart', () => {
  const s = town();
  const row = street(s, 4);
  const bakery = addBuilding(s, 'bakery', MID + 6, MID - 16, true);
  row[0]!.grade = 1; // its next step needs a manor
  row[1]!.fire = 1;
  s.territory = true;
  keepOf(s)!.grade = 1;
  s.wood = s.stone = 300;
  const p = streetPlan(s, [...row, bakery].map((b) => b.id));
  assert.deepEqual([p.now.map((b) => b.id), p.locked, p.level, p.left], [[row[2]!.id, row[3]!.id], 1, 2, 0]);
  assert.match(streetSays(p, 4, false), /1 house waits for a manor/i);
  assert.deepEqual(streetPlan(s, [bakery.id, 99999]).now, []);
  assert.equal(streetSays(streetPlan(s, []), 0, true), 'No houses in the box');
});

test('25: the order replays the same: same seed, same town', () => {
  const play = (): string => {
    const s = town();
    const ids = street(s, 5).map((b) => b.id);
    for (let i = 0; i < 1500; i++) step(s, i === 40 ? [{ t: 'upgradeHouses', ids }] : []);
    return hashState(s);
  };
  assert.equal(play(), play());
});
