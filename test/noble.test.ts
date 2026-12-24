// 9j: the noble houses: one bonus each, none for a town without a house, and crests that can't be broken.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY_TICKS, GRID, MARKET, SOLDIER, STEEL } from '../src/sim/config.ts';
import { buildProblem } from '../src/sim/build.ts';
import { fullHp } from '../src/sim/army.ts';
import { labour } from '../src/sim/economy.ts';
import { moodNow } from '../src/sim/happiness.ts';
import { hashState } from '../src/sim/hash.ts';
import { marketDay, openStalls } from '../src/sim/market.ts';
import { migrate, OldSaveError } from '../src/sim/migrate.ts';
import { DYES, HOUSE_CREST, NOBLE, NOBLE_IDS, readCrest, withBonus, type NobleId } from '../src/sim/noble.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addVillager, createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';
import { HOUSES } from '../src/data/houses.ts';
import { CLAN_IDS } from '../src/render/city/clanWalls.ts';

const MID = GRID / 2;
function town(noble: NobleId | null, seed = 6): SimState {
  const s = createState(seed, { territory: false, noble });
  s.nextRaid = 1e9;
  s.wood = s.stone = s.veg = 500;
  return s;
}
const others = (id: NobleId): (NobleId | null)[] => [null, ...NOBLE_IDS.filter((o) => o !== id)];

test('9j: the six houses are the six wall styles, each with words and a crest of two dyes', () => {
  assert.deepEqual([...CLAN_IDS].sort(), [...NOBLE_IDS].sort());
  for (const id of NOBLE_IDS) {
    assert.ok(HOUSES[id].name && HOUSES[id].ruler && HOUSES[id].story && HOUSES[id].bonus);
    assert.notEqual(HOUSE_CREST[id].field, HOUSE_CREST[id].charge);
    assert.deepEqual(readCrest(HOUSE_CREST[id], id), HOUSE_CREST[id]);
  }
});

test('9j: Thornfield builds 15% faster, and nobody else does', () => {
  const left = (id: NobleId | null): number => {
    const s = town(id);
    const b = addBuilding(s, 'house', MID + 6, MID + 6);
    b.work = 1000;
    labour(s, b, 100);
    return b.work;
  };
  assert.ok(Math.abs(left('frontier') - 885) < 1e-6);
  for (const o of others('frontier')) assert.equal(left(o), 900);
});

test('9j: Garrick soldiers have 10% more health, with steel too', () => {
  const men = (id: NobleId | null): { hp: number; full: number; steel: number } => {
    const s = town(id);
    step(s, [{ t: 'squad', type: 'pike', size: 8, x: 100, z: 100 }]);
    const q = s.squads[0]!;
    const hp = s.units.find((u) => u.squad === q.id)!.hp;
    const full = fullHp(s, q);
    s.steelarms = 10;
    step(s, [{ t: 'steel', squad: q.id }]);
    const steel = s.units.find((u) => u.squad === q.id)!.hp;
    assert.equal(steel, fullHp(s, q));
    return { hp, full, steel };
  };
  const ours = men('bastion');
  assert.equal(ours.hp, Math.round(SOLDIER.pike.hp * 1.1));
  assert.equal(ours.full, ours.hp);
  assert.equal(ours.steel, Math.round(SOLDIER.pike.hp * STEEL.hp * 1.1));
  for (const o of others('bastion')) assert.equal(men(o).hp, SOLDIER.pike.hp);
});

test('9j: Aldermere towns are 5 points happier', () => {
  const at = (id: NobleId | null): number => {
    const s = town(id);
    s.tax = 1;
    for (let i = 0; i < 4; i++) addVillager(s);
    return moodNow(s).score;
  };
  const plain = at(null);
  assert.ok(plain < 95);
  assert.equal(at('royal'), plain + NOBLE.mood);
  for (const o of others('royal')) assert.equal(at(o), plain);
});

test('9j: the gold, digging and growing bonuses add up to 15% in whole pieces, each for its own house', () => {
  for (const [what, id] of [['gold', 'merchant'], ['dug', 'highland'], ['grown', 'river']] as const) {
    const s = town(id);
    let got = 0;
    for (let i = 0; i < 100; i++) {
      const n = withBonus(s, what, 3);
      assert.ok(Number.isInteger(n));
      got += n;
    }
    assert.equal(got, 345);
    assert.equal(withBonus(s, what, 0), 0);
    for (const o of others(id)) assert.equal(withBonus(town(o), what, 100), 100);
  }
});

test('9j: Vellacourt market rents pay more', () => {
  const rent = (id: NobleId | null): number => {
    const s = town(id);
    addBuilding(s, 'market', MID + 6, MID + 6, true);
    s.cloth = s.wares = 0;
    const n = openStalls(s).length;
    assert.ok(n > 0, 'no stall opened');
    for (let i = 0; i < 20; i++) marketDay(s);
    assert.ok(s.stats.trade.rent >= n * MARKET.rent);
    return s.stats.trade.rent;
  };
  assert.ok(Math.abs(rent('merchant') / rent(null) - 1.15) < 0.02);
});

test('9j: a Craigmoor quarry and a Fenwater hut bring in 15% more, by the same work', () => {
  const brings = (id: NobleId | null, kind: 'quarry' | 'fisher'): number => {
    const s = town(id);
    s.wood = 100;
    s.stone = 0;
    let at: [number, number] | null = null;
    for (let r = 4; r < 90 && !at; r++) for (let x = -r; x <= r && !at; x++) for (let y = -r; y <= r && !at; y++) {
      if (Math.max(Math.abs(x), Math.abs(y)) === r && !buildProblem(s, kind, MID + x, MID + y)) at = [MID + x, MID + y];
    }
    assert.ok(at, `no place for a ${kind}`);
    addBuilding(s, kind, at[0], at[1], true);
    s.fish = 0;
    let got = 0;
    const had = new Map<number, number>();
    const res = kind === 'quarry' ? 'stone' : 'fish';
    for (let i = 0; i < 3 * DAY_TICKS; i++) {
      step(s);
      for (const u of s.units) {
        const n = u.carryRes === res ? u.carry : 0;
        if (n > (had.get(u.id) ?? 0)) got += n - (had.get(u.id) ?? 0);
        had.set(u.id, n);
      }
    }
    return got;
  };
  for (const [kind, id] of [['quarry', 'highland'], ['fisher', 'river']] as const) {
    const plain = brings(null, kind);
    assert.ok(plain > 20, `${kind}: only ${plain}`);
    assert.ok(Math.abs(brings(id, kind) / plain - 1.15) < 0.05, `${kind}: ${brings(id, kind)} against ${plain}`);
  }
});

test('9j: the same seed and house give the same town; the house is in the save, and an older save is refused', () => {
  const run = (id: NobleId | null): string => {
    const s = createState(9, { noble: id });
    for (let i = 0; i < 600; i++) step(s);
    return hashState(s);
  };
  assert.equal(run('river'), run('river'));
  const s = createState(9, { noble: 'merchant', crest: { pattern: 'cross', symbol: 'raven', cut: 'tongues', field: 'sky', charge: 'black' } });
  const back = migrate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.noble, s.noble);
  assert.equal(hashState(back), hashState(s));
  assert.throws(() => migrate({ ...JSON.parse(JSON.stringify(s)), version: 40 }), OldSaveError);
});

test('9j: a broken crest falls back to the house’s own', () => {
  assert.deepEqual(readCrest(null, 'river'), HOUSE_CREST.river);
  assert.deepEqual(readCrest({ pattern: 'nope', symbol: 3, field: '#fff' }, 'royal'), HOUSE_CREST.royal);
  const c = readCrest({ ...HOUSE_CREST.royal, field: 'gold' }, 'royal');
  assert.notEqual(DYES[c.field], DYES[c.charge]);
});
