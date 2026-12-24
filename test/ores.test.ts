// 9e: seams of coal, copper and gold, the forge, steel weapons, copper wares and the mint.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALE, BUILDINGS, FORGE, GRID, MOOD, NODES, ORES, RECIPES, SOLDIER, STEEL, TICK_HZ } from '../src/sim/config.ts';
import { fullHp, kitOf, steelProblem } from '../src/sim/army.ts';
import { botCommands } from '../src/sim/bot.ts';
import { buildProblem } from '../src/sim/build.ts';
import { finishAll } from '../src/sim/economy.ts';
import { homesOf, moodShares, waresNeed } from '../src/sim/happiness.ts';
import { enoughAle, recipeOf } from '../src/sim/larder.ts';
import { addDeposit, clearDeposits, depositsAt, placeNodes } from '../src/sim/nodes.ts';
import { lockedBy } from '../src/sim/seat.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addVillager, createState } from '../src/sim/state.ts';
import { townChecks } from '../src/sim/territory.ts';
import type { SimState, Squad, Unit } from '../src/sim/types.ts';
import { marketDay } from '../src/sim/market.ts';

const MID = GRID / 2;
/** A town with no land rules and nothing in the ground near it. */
function town(seed = 6): SimState {
  const s = createState(seed, { territory: false });
  s.nextRaid = 1e9;
  clearDeposits(s, MID - 20, MID - 20, MID + 20, MID + 20);
  s.wood = 200;
  step(s, [{ t: 'reserve', n: 0 }]);
  return s;
}
const run = (s: SimState, seconds: number): void => { for (let i = 0; i < seconds * TICK_HZ; i++) step(s); };
const men = (s: SimState, q: Squad): Unit[] => s.units.filter((u) => u.kind === 'soldier' && u.squad === q.id && u.hp > 0);

test('9e: every seed has iron, coal and copper within reach and gold only far out, the same each time', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const s = createState(seed);
    assert.deepEqual(townChecks(s), [], `seed ${seed}`);
    for (const k of ORES) assert.ok(s.nodes.filter((n) => n.kind === k).length >= 9, `seed ${seed}: ${k}`);
    assert.ok(s.nodes.filter((n) => n.kind === 'goldore').every((n) => n.left === NODES.goldTile));
  }
  assert.deepEqual(placeNodes(3), placeNodes(3));
});

test('9e: a mine sits on any seam and digs what is there; between two it digs what the stores lack', () => {
  const s = town();
  assert.equal(buildProblem(s, 'mine', MID + 6, MID + 6), 'noOre');
  addDeposit(s, 'coal', MID + 6, MID + 6);
  assert.notEqual(buildProblem(s, 'mine', MID + 6, MID + 6), 'noOre');
  addDeposit(s, 'copper', MID + 8, MID + 6);
  const b = addBuilding(s, 'mine', MID + 6, MID + 6, true);
  assert.deepEqual(depositsAt(s, b), ['coal', 'copper']);
  run(s, 90);
  assert.ok(s.coal > 0 && s.copper > 0, `coal ${s.coal}, copper ${s.copper}`);
  assert.equal(s.ore, 0);
  assert.ok(s.stats.forged.coal >= s.coal);
});

test('9e: a worked-out seam says so', () => {
  const s = town();
  addDeposit(s, 'coal', MID + 6, MID + 6);
  s.nodes.find((n) => n.kind === 'coal' && n.t === (MID + 6) * GRID + MID + 6)!.left = 3;
  const b = addBuilding(s, 'mine', MID + 6, MID + 6, true);
  run(s, 60);
  assert.deepEqual(depositsAt(s, b), []);
  assert.equal(b.workers.length, 0);
});

test('9e: the forge makes steel, the smithy steel weapons, and both kinds go on being made', () => {
  const s = town();
  addBuilding(s, 'forge', MID - 5, MID + 4, true);
  addBuilding(s, 'smithy', MID + 3, MID + 4, true);
  s.iron = 60;
  s.coal = 40;
  run(s, 200);
  assert.ok(s.coal < 40 && s.stats.forged.steel > 0, `steel made ${s.stats.forged.steel}`);
  assert.ok(s.steelarms > 0 && s.weapons > 0, `steel weapons ${s.steelarms}, weapons ${s.weapons}`);
  assert.equal(s.stats.forged.steelarms, s.steelarms);
});

test('9e: the forge leaves the last iron for the smithy and stops when there is steel enough', () => {
  const s = town();
  const f = addBuilding(s, 'forge', MID - 5, MID + 4, true);
  s.iron = RECIPES.forge!.iron! + FORGE.iron - 1;
  s.coal = 40;
  run(s, 30);
  assert.equal(s.stats.forged.steel, 0);
  assert.match(f.note, /last iron/);
  s.iron = 50;
  s.steel = FORGE.enough;
  run(s, 30);
  assert.equal(s.steel, FORGE.enough);
  assert.match(f.note, /enough/);
});

test('9e: the smelter burns coal to spare, else wood; the smithy uses steel while it has fewer steel weapons', () => {
  const s = town();
  assert.deepEqual(recipeOf(s, 'smelter'), RECIPES.smelter);
  s.coal = FORGE.coal;
  assert.deepEqual(recipeOf(s, 'smelter'), { ore: 4, coal: FORGE.coal });
  addBuilding(s, 'forge', MID - 5, MID + 4, true);
  assert.deepEqual(recipeOf(s, 'smelter'), RECIPES.smelter, 'the forge comes first');
  s.steel = 5;
  s.iron = 10;
  assert.equal(recipeOf(s, 'smithy'), FORGE.arms);
  s.steelarms = 1;
  assert.deepEqual(recipeOf(s, 'smithy'), RECIPES.smithy);
  s.iron = 0;
  assert.equal(recipeOf(s, 'smithy'), FORGE.arms, 'no iron: steel then');
});

test('9e: arming a squad with steel', () => {
  const s = town();
  step(s, [{ t: 'squad', type: 'pike', size: 8, x: 100, z: 100 }]);
  const q = s.squads[0]!;
  s.weapons = 0;
  s.steelarms = 7;
  step(s, [{ t: 'steel', squad: q.id }]);
  assert.equal(q.steel, false, 'one short');
  assert.match(steelProblem(s, q)!, /8 steel weapons/);
  s.steelarms = 10;
  step(s, [{ t: 'steel', squad: q.id }]);
  assert.equal(q.steel, true);
  assert.equal(s.steelarms, 2);
  assert.equal(s.weapons, 8, 'their old weapons go back');
  const hp = Math.round(SOLDIER.pike.hp * STEEL.hp);
  assert.equal(fullHp(s, q), hp);
  assert.ok(men(s, q).every((u) => u.hp === hp));
  assert.deepEqual(kitOf(q), { steelarms: 1 }, 'the next man needs steel too');
  step(s, [{ t: 'steel', squad: q.id }]);
  assert.equal(s.steelarms, 2, 'not paid twice');
  step(s, [{ t: 'disband', squad: q.id }]);
  assert.equal(s.steelarms, 10);
  assert.equal(s.weapons, 8);
});

test('9e: homes take the wares they use; without a market nobody buys the rest', () => {
  const s = town();
  const need = waresNeed(homesOf(s).length);
  assert.ok(need >= 1);
  s.gold = 0;
  marketDay(s);
  assert.equal(s.gold, 0);
  s.wares = need;
  assert.equal(moodShares(s).wares, 1);
  marketDay(s);
  assert.deepEqual([s.wares, s.gold], [0, 0], 'the homes come first');
  assert.equal(moodShares(s).wares, 0);
  s.wares = 100;
  marketDay(s);
  assert.deepEqual([s.wares, s.gold, s.stats.sold], [100 - need, 0, 0]);
  assert.equal(Object.values(MOOD.parts).reduce((a, b) => a + b, 0), 100);
});

test('9e: the coppersmith and the mint', () => {
  const s = town();
  addBuilding(s, 'coppersmith', MID - 5, MID + 4, true);
  addBuilding(s, 'mint', MID + 3, MID + 4, true);
  s.copper = 30;
  s.goldore = 40;
  s.gold = 0;
  run(s, 90);
  assert.ok(s.stats.forged.wares > 0, 'no wares');
  assert.ok(s.gold > 0 && s.stats.forged.gold > 0, `gold ${s.gold}`);
  assert.equal(BUILDINGS.mint.workers, 1);
});

test('9e: the mint needs a manor', () => {
  const s = createState(1);
  assert.equal(lockedBy(s, 'mint'), 2);
});

test('9e: the bot builds the forge, the coppersmith and the mint once it mines for them', () => {
  const s = town(4);
  const at: [number, number][] = [[-14, 14], [0, 16], [14, 14]];
  for (const [i, k] of (['coal', 'copper', 'goldore'] as const).entries()) for (let d = 0; d < 3; d++) addDeposit(s, k, MID + at[i]![0] + d, MID + at[i]![1]);
  s.wood = s.stone = s.veg = 5000;
  for (let i = 0; i < 24; i++) addVillager(s);
  const built = new Set<string>();
  // Whatever it asks for stands at once (it wants a good many other things first).
  for (let n = 0; n < 400 && !(built.has('forge') && built.has('coppersmith') && built.has('mint')); n++) {
    s.wood = s.stone = s.veg = 5000;
    for (const c of botCommands(s)) {
      step(s, [c]);
      if (c.t === 'build') built.add(c.kind);
    }
    finishAll(s);
    step(s);
  }
  for (const k of ['mine', 'forge', 'coppersmith', 'mint']) assert.ok(built.has(k), `no ${k}: ${[...built].join(', ')}`);
});

test('9l: the brewery stops at enough ale and leaves the barley, unless ale is ordered sold', () => {
  const s = town();
  addBuilding(s, 'brewery', MID + 6, MID + 6, true);
  s.barley = 200;
  run(s, 200);
  assert.ok(enoughAle(s) && s.ale < ALE.enough + 40, `ale ${s.ale}`);
  const kept = s.barley;
  assert.ok(kept > 100, `barley ${kept}`);
  s.trade.orders.push({ good: 'ale', above: ALE.enough, below: null });
  assert.equal(enoughAle(s), false);
  s.ale = ALE.enough + ALE.load;
  assert.equal(enoughAle(s), true);
});
