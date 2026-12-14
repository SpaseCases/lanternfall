// M5: the economy. Resource nodes, builders, jobs, storage, farms, workshops, upkeep, the
// bot mayor, and the v4 -> v5 save step.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, CROP, DAY_TICKS, DAYS_PER_SEASON, GRID, NODES, RECIPES, SIM_VERSION, START, STORE_ADD, STORE_KEEP, TICK_HZ, TREE_REGROW } from '../src/sim/config.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { seasonOf, tickAt } from '../src/sim/clock.ts';
import { upkeep, villagerCount } from '../src/sim/economy.ts';
import { buildingAt, tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { depositAt, digTiles, placeNodes, treesOn } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import { addToStores, capacity } from '../src/sim/stores.ts';
import { testTown } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';
import { addV6, stripV6 } from './v6.ts';

// M6: these tests check the economy's rules, so they run with territory off (build anywhere)
// round the keep in the middle of the 128-tile valley.
const MID = GRID / 2;
const town = (seed: number): SimState => createState(seed, { territory: false });

function run(s: SimState, ticks: number): SimState {
  for (let i = 0; i < ticks; i++) step(s);
  return s;
}

const YEAR = DAY_TICKS * DAYS_PER_SEASON * 4;

/** A tile with a live deposit of `kind`, at least `away` tiles from the keep. */
function depositTile(s: SimState, kind: 'stone' | 'ore', away = 6): [number, number] {
  for (const n of s.nodes) {
    if (n.kind !== kind || n.left <= 0 || s.grid[n.t]) continue;
    const x = n.t % GRID;
    const y = (n.t - x) / GRID;
    if (Math.abs(x - MID) + Math.abs(y - MID) >= away) return [x, y];
  }
  throw new Error(`no ${kind}`);
}

/** The top-left of a 2x2 spot, `away`+ tiles from the keep, with live trees and no deposit. */
function treeSpot2(s: SimState): [number, number] {
  for (let y = 10; y < GRID - 10; y++) {
    for (let x = 10; x < GRID - 10; x++) {
      if (Math.abs(x - MID) + Math.abs(y - MID) < 8) continue;
      let trees = 0;
      let bad = false;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const t = tileIndex(x + dx, y + dy);
          if (depositAt(s, t) || s.grid[t]) bad = true;
          trees += treesOn(s, t).filter((k) => s.nodes[k]!.left > 0).length;
        }
      }
      if (!bad && trees > 0) return [x, y];
    }
  }
  throw new Error('no trees');
}

test('M5: trees, stone and ore are placed from the seed, without drawing the sim rng', () => {
  assert.deepEqual(placeNodes(7), placeNodes(7));
  const a = placeNodes(1);
  const b = placeNodes(2);
  assert.equal(a.filter((n) => n.kind === 'tree').length, NODES.trees);
  assert.ok(a.some((n) => n.kind === 'stone'), 'no stone');
  const oreA = a.filter((n) => n.kind === 'ore').map((n) => n.t);
  const oreB = b.filter((n) => n.kind === 'ore').map((n) => n.t);
  assert.ok(oreA.length >= 9, `ore tiles ${oreA.length}`);
  assert.notDeepEqual(oreA, oreB, 'ore seams should move with the seed');
  // The keep's ground is cleared and the rng is where M4 left it (raid edges unchanged).
  const s = town(3);
  for (let y = MID - 1; y <= MID + 1; y++) for (let x = MID - 1; x <= MID + 1; x++) assert.ok(treesOn(s, tileIndex(x, y)).every((k) => s.nodes[k]!.left === 0));
  assert.equal(s.units.length, START.villagers);
});

test('M5: a quarry must touch stone and a mine ore; houses and farms stay off deposits', () => {
  const s = town(2);
  s.wood = s.stone = 1000;
  const [sx, sy] = depositTile(s, 'stone');
  step(s, [{ t: 'build', kind: 'house', x: sx, y: sy }]);
  assert.equal(buildingAt(s, sx, sy), null);
  assert.match(s.events.at(-1)!.msg, /deposit/);
  step(s, [{ t: 'build', kind: 'quarry', x: 2, y: 30 }]);
  assert.equal(buildingAt(s, 2, 30), null, 'quarry with no stone near');
  step(s, [{ t: 'build', kind: 'quarry', x: sx, y: sy }]);
  assert.equal(buildingAt(s, sx, sy)?.kind, 'quarry');
  const [ox, oy] = depositTile(s, 'ore');
  step(s, [{ t: 'build', kind: 'mine', x: 2, y: 30 }]);
  assert.equal(buildingAt(s, 2, 30), null, 'mine with no ore near');
  step(s, [{ t: 'build', kind: 'mine', x: ox - 1, y: oy - 1 }]);
  assert.equal(buildingAt(s, ox - 1, oy - 1)?.kind, 'mine');
  // Walls may cross a deposit.
  const [wx, wy] = depositTile(s, 'stone');
  step(s, [{ t: 'wall', x0: wx, y0: wy, x1: wx, y1: wy }]);
  assert.equal(buildingAt(s, wx, wy)?.kind, 'wall');
});

test('M5: a building clears the trees under it for their wood, and they stay gone after a save', () => {
  const s = town(4);
  const [x, y] = treeSpot2(s);
  const under: number[] = [];
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) under.push(...treesOn(s, tileIndex(x + dx, y + dy)).filter((k) => s.nodes[k]!.left > 0));
  const treeWood = under.reduce((a, k) => a + s.nodes[k]!.left, 0);
  const wood = s.wood;
  step(s, [{ t: 'build', kind: 'house', x, y }]);
  assert.equal(s.wood, wood - BUILDINGS.house.wood + treeWood);
  for (const k of under) assert.deepEqual([s.nodes[k]!.left, s.nodes[k]!.grow], [0, -1]);
  const b = JSON.parse(JSON.stringify(s)) as SimState;
  run(b, YEAR + 60);
  for (const k of under) assert.equal(b.nodes[k]!.left, 0, 'a cleared tree grew back');
});

test('M5: a site does nothing until free villagers build it; then it takes workers', () => {
  const s = town(2);
  s.nextRaid = 1e9;
  step(s, [{ t: 'build', kind: 'woodcutter', x: MID + 15, y: MID - 2 }, { t: 'reserve', n: 0 }]);
  const site = s.buildings.at(-1)!;
  assert.ok(site.work > 0);
  run(s, 3 * TICK_HZ);
  assert.equal(site.workers.length, 0, 'a site has workers');
  assert.ok(s.units.some((u) => u.task === 'toSite' && u.dest === site.id), 'nobody went to build');
  let t = 0;
  while (site.work > 0 && t++ < 60 * TICK_HZ) step(s);
  assert.equal(site.work, 0, 'never finished');
  assert.ok(s.events.some((e) => e.type === 'built'));
  step(s);
  assert.equal(site.workers.length, BUILDINGS.woodcutter.workers);
  // Demolishing a site gives its whole cost back.
  const wood = s.wood;
  step(s, [{ t: 'build', kind: 'house', x: MID - 6, y: MID - 6 }]);
  step(s, [{ t: 'demolish', x: MID - 6, y: MID - 6 }]);
  assert.equal(s.wood, wood);
});

test('M5: woodcutters fell trees in reach; a felled tree is a stump that regrows after a year', () => {
  const s = town(2);
  s.nextRaid = 1e9;
  const b = addBuilding(s, 'woodcutter', 47, 30, true);
  step(s, [{ t: 'reserve', n: 0 }]);
  const wood = s.wood;
  run(s, 120 * TICK_HZ);
  assert.ok(s.wood > wood, `wood ${wood} -> ${s.wood}`);
  const felled = s.nodes.findIndex((n) => n.kind === 'tree' && n.left === 0 && n.grow > 0);
  assert.ok(felled >= 0, 'no stump');
  const n = s.nodes[felled]!;
  assert.ok(n.grow <= TREE_REGROW);
  n.grow = 30;
  run(s, 31);
  assert.ok(n.left > 0, 'the stump never grew back');
  assert.ok(b.workers.length > 0);
});

test('M5: quarries run out; their workers go to other work', () => {
  const s = town(2);
  s.nextRaid = 1e9;
  const [sx, sy] = depositTile(s, 'stone');
  const q = addBuilding(s, 'quarry', sx, sy, true);
  step(s, [{ t: 'reserve', n: 0 }]);
  assert.equal(q.workers.length, 2);
  for (const k of digTiles(s, 'stone', q.x, q.y, 2)) s.nodes[k]!.left = 0;
  s.nodeRev++;
  step(s);
  assert.equal(q.workers.length, 0);
});

test('M5: farms grow in spring and summer, harvest in autumn, lie fallow in winter', () => {
  const s = town(5);
  s.nextRaid = 1e9;
  const f = addBuilding(s, 'farm', 26, 36, true);
  step(s, [{ t: 'reserve', n: 0 }]);
  while (seasonOf(s.tick) !== 'autumn') step(s);
  assert.ok(f.held > CROP.max / 2, `crop ${f.held}`);
  const food = s.food;
  while (seasonOf(s.tick) === 'autumn') step(s);
  assert.ok(s.food > food, `food ${food} -> ${s.food}`);
  run(s, DAY_TICKS / 2);
  assert.equal(f.held, 0, 'crop left standing in winter');
});

test('M5: storage: goods past the cap are lost; a storehouse adds room once built', () => {
  const s = town(1);
  assert.equal(capacity(s, 'stone'), STORE_KEEP);
  s.stone = STORE_KEEP - 5;
  assert.equal(addToStores(s, 'stone', 20), 5);
  assert.equal(s.stone, STORE_KEEP);
  const st = addBuilding(s, 'storehouse', 20, 20);
  assert.equal(capacity(s, 'stone'), STORE_KEEP, 'a site stores nothing');
  st.work = 0;
  assert.equal(capacity(s, 'stone'), STORE_KEEP + STORE_ADD);
  assert.equal(capacity(s, 'gold'), Infinity);
});

test('M5: the smelter turns ore and wood into iron, the smithy iron into weapons', () => {
  const s = town(6);
  s.nextRaid = 1e9;
  addBuilding(s, 'smelter', MID - 4, MID + 4, true);
  addBuilding(s, 'smithy', MID + 3, MID + 4, true);
  s.ore = 40;
  s.wood = 200;
  step(s, [{ t: 'reserve', n: 0 }]);
  run(s, 150 * TICK_HZ);
  assert.ok(s.ore < 40, 'no ore used');
  assert.ok(s.weapons > 0, `weapons ${s.weapons}, iron ${s.iron}`);
  assert.ok(RECIPES.smelter!.ore! > 0);
});

test('M5: villagers eat at dawn; two hungry mornings and they leave', () => {
  const s = town(1);
  s.food = START.villagers * 2;
  upkeep(s);
  assert.equal(s.food, 0);
  assert.equal(s.gold, START.villagers, 'keep folk pay their tax');
  upkeep(s);
  assert.equal(villagerCount(s), START.villagers, 'one hungry morning is not enough to leave');
  upkeep(s);
  assert.equal(villagerCount(s), 0);
  assert.equal(s.stats.villagersLeft, START.villagers);
  // In the sim the upkeep comes at dawn of every day after the first.
  const t = town(1);
  t.nextRaid = 1e9;
  t.food = 0;
  run(t, tickAt(1, 6) + 1);
  assert.equal(t.stats.hungryMornings, START.villagers);
});

test('M5: the reserve keeps builders free; staff limits a workplace', () => {
  const s = town(2);
  s.nextRaid = 1e9;
  const b = addBuilding(s, 'woodcutter', 47, 30, true);
  step(s, [{ t: 'reserve', n: 3 }]);
  assert.equal(b.workers.length, 1);
  step(s, [{ t: 'reserve', n: 0 }]);
  assert.equal(b.workers.length, 2);
  step(s, [{ t: 'staff', id: b.id, n: 1 }]);
  assert.equal(b.workers.length, 1);
  assert.equal(b.staff, 1);
});

test('M5: the bot mayor grows a fed town through a year', () => {
  const s = town(3);
  s.nextRaid = 1e12;
  while (s.tick < YEAR) step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
  assert.equal(s.stats.villagersLeft, 0);
  assert.ok(villagerCount(s) > START.villagers + 4, `villagers ${villagerCount(s)}`);
  for (const k of ['farm', 'woodcutter', 'house'] as const) assert.ok(s.buildings.some((b) => b.kind === k && b.work === 0), `no ${k}`);
});

test('saves: a version-4 save migrates to version 5 with the town as built, and plays on', () => {
  const a = testTown(12);
  run(a, 15);
  const v4 = stripV6(JSON.parse(JSON.stringify(a)) as Record<string, unknown>);
  v4.version = 4;
  for (const k of ['food', 'ore', 'iron', 'weapons', 'gold', 'nodes', 'nodeRev', 'reserve']) delete v4[k];
  for (const b of v4.buildings as Array<Record<string, unknown>>) for (const k of ['work', 'staff', 'held', 'fuel', 'note']) delete b[k];
  for (const u of v4.units as Array<Record<string, unknown>>) for (const k of ['node', 'dest', 'home', 'hunger']) delete u[k];
  const stats = v4.stats as Record<string, unknown>;
  delete stats.villagersLeft;
  delete stats.hungryMornings;
  const text = JSON.stringify(v4);
  const b = addV6(migrate(JSON.parse(text), 5), a);
  assert.equal(b.version, SIM_VERSION);
  assert.deepEqual(Object.keys(b), Object.keys(a), 'key order kept');
  assert.deepEqual(Object.keys(b.buildings[0]!), Object.keys(a.buildings[0]!));
  assert.deepEqual(Object.keys(b.units[0]!), Object.keys(a.units[0]!));
  assert.deepEqual(Object.keys(b.stats), Object.keys(a.stats));
  assert.equal(b.food, START.food);
  assert.ok(b.buildings.every((x) => x.work === 0 && x.staff === BUILDINGS[x.kind].workers));
  assert.equal(b.nodes.length, placeNodes(12).length);
  // No tree stands under a building.
  for (const x of b.buildings) {
    const size = BUILDINGS[x.kind].size;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
      for (const k of treesOn(b, tileIndex(x.x + dx, x.y + dy))) assert.equal(b.nodes[k]!.left, 0);
    }
  }
  // It plays on, the same every time.
  const c = addV6(migrate(JSON.parse(text), 5), a);
  run(b, 30 * TICK_HZ);
  run(c, 30 * TICK_HZ);
  assert.equal(hashState(b), hashState(c));
});
