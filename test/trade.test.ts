// 9f: the weaver, the market's stalls, prices, caravans, standing orders and robbers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY_TICKS, GRID, MARKET, TILE, TRADE, type Tradable } from '../src/sim/config.ts';
import { botCommands } from '../src/sim/bot.ts';
import { buildProblem } from '../src/sim/build.ts';
import { finishAll } from '../src/sim/economy.ts';
import { hashState } from '../src/sim/hash.ts';
import { homesOf } from '../src/sim/happiness.ts';
import { recipeOf } from '../src/sim/larder.ts';
import { marketDay, openStalls, STALLS } from '../src/sim/market.ts';
import { buyPrice, lotOf, sellPrice } from '../src/sim/prices.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addVillager, createState } from '../src/sim/state.ts';
import { capacity } from '../src/sim/stores.ts';
import { caravanHere, caravanRoad, tradeLots, tradeProblem } from '../src/sim/trade.ts';
import type { SimState } from '../src/sim/types.ts';

const MID = GRID / 2;
function town(seed = 6): SimState {
  const s = createState(seed, { territory: false });
  s.nextRaid = 1e9;
  s.wood = s.stone = s.veg = 300;
  return s;
}
const until = (s: SimState, days: number, done: () => boolean): boolean => {
  for (let i = 0; i < days * DAY_TICKS && !done(); i++) step(s);
  return done();
};
/** A town with a post and a caravan standing at it. */
function visited(seed = 6): SimState {
  const s = town(seed);
  addBuilding(s, 'tradepost', MID - 8, MID + 6, true);
  assert.ok(until(s, 1.5, () => caravanHere(s) !== null), 'no caravan came');
  return s;
}

test('9f: the weaver takes wool or flax, whichever makes more, and its cloth goes to the stores', () => {
  const s = town();
  addBuilding(s, 'weaver', MID - 6, MID + 4, true);
  step(s, [{ t: 'reserve', n: 0 }]);
  s.wool = 4;
  s.flax = 60;
  assert.deepEqual(recipeOf(s, 'weaver'), { flax: 6 });
  s.wool = 40;
  assert.deepEqual(recipeOf(s, 'weaver'), { wool: 2 });
  assert.ok(until(s, 1, () => s.cloth >= 2));
  assert.equal(s.cloth, s.stats.made.cloth);
});

test('9f: a town has one market and one trading post', () => {
  const s = town();
  assert.equal(buildProblem(s, 'market', MID + 6, MID + 6), null);
  addBuilding(s, 'market', MID + 6, MID + 6, true);
  assert.equal(buildProblem(s, 'market', MID + 12, MID + 6), 'hasOne');
});

test('9f: stalls open for the goods there are, as far as the homes go, pay rent, and shut in a raid', () => {
  const s = town();
  assert.deepEqual(openStalls(s), []);
  addBuilding(s, 'market', MID + 6, MID + 6, true);
  assert.deepEqual(openStalls(s).map((i) => STALLS[i]!.name), ['greengrocer']);
  s.bread = s.ale = s.cloth = s.wares = 50;
  assert.equal(openStalls(s).length, Math.min(STALLS.length, Math.ceil(homesOf(s).length / MARKET.homes)));
  for (let i = 0; i < 6; i++) addBuilding(s, 'house', MID - 20 + i * 3, MID - 12, true);
  for (let i = 0; i < 16; i++) addVillager(s);
  s.units.filter((u) => u.kind === 'villager').forEach((u, i) => (u.home = s.buildings.filter((b) => b.kind === 'house')[i % 6]!.id));
  s.gold = 0;
  const open = openStalls(s).map((i) => STALLS[i]!.name as string);
  const cloth = open.includes('clothier') ? sellPrice(s, 'cloth') : 0;
  const wares = open.includes('tinker') ? sellPrice(s, 'wares') : 0;
  marketDay(s);
  assert.equal(s.gold, open.length * MARKET.rent + cloth + wares);
  assert.equal(s.stats.trade.rent, open.length);
  step(s, [{ t: 'raid', size: 1 }]);
  assert.deepEqual(openStalls(s), []);
});

test('9f: a caravan comes by road, waits, and goes; the next one comes later', () => {
  const s = visited();
  const c = caravanHere(s)!;
  assert.ok(Math.hypot(c.x / TILE - (MID - 6.5), c.z / TILE - (MID + 7.5)) < 5, 'it stands by the post');
  assert.ok(TRADE.always.every((g) => c.stock[g]! >= lotOf(g)));
  assert.ok(until(s, 1, () => s.trade.caravan === null), 'it goes home');
  assert.ok(until(s, 3, () => caravanHere(s) !== null), 'and another comes');
  assert.equal(s.stats.trade.came, 2);
});

test('9f: buying and selling move goods, gold and prices, and stop at gold, room, stock and purse', () => {
  const s = visited();
  const c = caravanHere(s)!;
  s.gold = 1000;
  const [cost, had, price] = [buyPrice(s, 'veg'), s.veg, s.gold];
  step(s, [{ t: 'trade', good: 'veg', lots: 1 }]);
  assert.deepEqual([s.veg, s.gold], [had + 20, price - cost]);
  assert.ok(buyPrice(s, 'veg') >= cost);
  assert.ok(sellPrice(s, 'veg') < buyPrice(s, 'veg'));
  s.gold = 0;
  assert.equal(tradeProblem(s, 'veg', 1), 'Not enough gold.');
  s.gold = 1e6;
  c.stock.veg = 1e6;
  s.veg = capacity(s, 'veg') - 5;
  assert.equal(tradeProblem(s, 'veg', 1), 'No room in the stores.');
  c.stock.bread = 0;
  assert.equal(tradeProblem(s, 'bread', 1), 'They have no more.');
  c.purse = 3;
  s.cloth = 50;
  assert.equal(tradeProblem(s, 'cloth', -1), 'Their purse is empty.');
  s.cloth = 2;
  assert.match(tradeProblem(s, 'cloth', -1)!, /You need 5/);
  assert.equal(tradeLots(s, 'gold' as Tradable, 1), 0);
  assert.ok([s.gold, s.veg, s.cloth].every((n) => n >= 0));
});

test('9f: a hungry town with gold can buy its food', () => {
  const s = visited();
  s.gold = 200;
  s.veg = 0;
  s.bread = 0;
  step(s, [{ t: 'trade', good: 'veg', lots: 5 }, { t: 'trade', good: 'bread', lots: 5 }]);
  assert.ok(s.veg + s.bread >= 80, `${s.veg} vegetables, ${s.bread} bread`);
});

test('9f: standing orders sell first, then buy, and bring what is ordered', () => {
  const s = town();
  addBuilding(s, 'tradepost', MID - 8, MID + 6, true);
  step(s, [{ t: 'tradeOrder', good: 'cloth', above: 5, below: null }, { t: 'tradeOrder', good: 'iron', above: null, below: 10 }, { t: 'tradeOrder', good: 'wood', above: 10, below: 100 }]);
  assert.deepEqual(s.trade.orders[2], { good: 'wood', above: 120, below: 100 }, 'an order never buys what it sells');
  step(s, [{ t: 'tradeOrder', good: 'wood', above: null, below: null }]);
  assert.equal(s.trade.orders.length, 2);
  s.cloth = 27;
  s.gold = 0;
  assert.ok(until(s, 1.5, () => caravanHere(s) !== null));
  assert.equal(s.cloth, 7);
  assert.ok(s.iron >= 10, `${s.iron} iron`);
});

test('9f: raiders at the wagon rob it, but not with a soldier by', () => {
  const s = town();
  addBuilding(s, 'tradepost', MID - 8, MID + 6, true);
  assert.ok(until(s, 1, () => s.trade.caravan !== null));
  step(s, [{ t: 'raid', size: 1 }, { t: 'squad', type: 'pike', size: 1, x: 20, z: 20 }]);
  const c = s.trade.caravan!;
  const foe = s.units.find((u) => u.kind === 'raider')!;
  const man = s.units.find((u) => u.kind === 'soldier');
  assert.ok(man, 'a soldier');
  const stand = (): void => {
    (foe.x = c.x + 3), (foe.z = c.z), (foe.hp = 1000);
  };
  for (let i = 0; i < TRADE.look; i++) (stand(), (man.x = c.x), (man.z = c.z), (man.hp = 1000), step(s));
  assert.ok(s.trade.caravan, 'guarded');
  man.x = man.z = 20;
  for (let i = 0; i < TRADE.look && s.trade.caravan; i++) (stand(), step(s));
  assert.equal(s.trade.caravan, null);
  assert.equal(s.stats.trade.robbed, 1);
  assert.ok(s.trade.next > s.tick + TRADE.every);
});

test('9f: a caravan waits at a shut gate, goes round what is built across its road, and turns back in the end', () => {
  const s = town();
  const post = addBuilding(s, 'tradepost', MID - 8, MID + 6, true);
  const road = caravanRoad(s, post)!;
  assert.ok(road.length > 40);
  assert.ok(until(s, 1, () => s.trade.caravan !== null));
  const t = s.trade.caravan!.path[30]!;
  addBuilding(s, 'house', t % GRID, Math.floor(t / GRID), true);
  assert.ok(until(s, 1, () => caravanHere(s) !== null), 'it finds another way');
  // Walled in all round: nothing comes, and the post says why.
  const shut = town();
  const p = addBuilding(shut, 'tradepost', MID - 8, MID + 6, true);
  for (let i = -2; i <= 4; i++) for (const [x, y] of [[p.x + i, p.y - 2], [p.x + i, p.y + 4], [p.x - 2, p.y + i], [p.x + 4, p.y + i]] as const) if (!shut.grid[y * GRID + x]) addBuilding(shut, 'wall', x, y, true);
  assert.ok(until(shut, 1, () => p.note !== ''));
  assert.equal(shut.trade.caravan, null);
});

test('9f: in the real valley every seed has a road for the caravans, never the same tile twice', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = createState(seed);
    const keep = s.buildings[0]!;
    const road = caravanRoad(s, keep);
    assert.ok(road && road.length > 30, `seed ${seed}`);
    assert.equal(new Set(road).size, road.length);
  }
});

test('9f: the same seed and commands make the same trade, and a save carries on with it', () => {
  const run = (save: boolean): unknown => {
    let s = town(9);
    addBuilding(s, 'tradepost', MID - 8, MID + 6, true);
    addBuilding(s, 'market', MID + 6, MID + 6, true);
    step(s, [{ t: 'tradeOrder', good: 'wood', above: 100, below: null }]);
    for (let i = 0; i < 1.2 * DAY_TICKS; i++) {
      if (save && i === 3000) s = JSON.parse(JSON.stringify(s)) as SimState;
      step(s);
    }
    assert.ok(s.stats.trade.came > 0);
    return hashState(s);
  };
  assert.equal(run(false), run(true));
});

test('9f: the bot builds the market, the trading post and the weaver, grows flax and gives orders', () => {
  const s = town(4);
  for (let i = 0; i < 24; i++) addVillager(s);
  const built = new Set<string>();
  for (let n = 0; n < 500 && !(s.trade.orders.length && s.fields.some((f) => f.crop === 'flax')); n++) {
    s.wood = s.stone = s.veg = 5000;
    for (const c of botCommands(s)) {
      step(s, [c]);
      if (c.t === 'build') built.add(c.kind);
    }
    finishAll(s);
    step(s);
  }
  for (const k of ['market', 'tradepost', 'weaver']) assert.ok(built.has(k), `no ${k}: ${[...built].join(', ')}`);
  assert.ok(s.trade.orders.some((o) => o.good === 'cloth'));
  assert.ok(s.fields.some((f) => f.crop === 'flax'));
});
