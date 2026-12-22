// 7h: cavalry, horses and who beats whom (the full set pieces: tools/squad-check.ts --only=L).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAVALRY, HORSE, SOLDIER, TICK_HZ } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addVillager } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';
import { duel, field, menOf, squadOut } from '../tools/squad-check.ts';

const run = (s: SimState, ticks: number): void => {
  for (let i = 0; i < ticks; i++) step(s);
};
const denied = (s: SimState): number => s.events.filter((e) => e.type === 'denied').length;

test('7h stable: horses cost gold, need a finished stable and room', () => {
  const s = field(1);
  s.gold = 1000;
  step(s, [{ t: 'horses', n: 1 }]);
  assert.equal(s.horses, 0);
  assert.equal(denied(s), 1);
  addBuilding(s, 'stable', 60, 70, true);
  step(s, [{ t: 'horses', n: 3 }]);
  assert.equal(s.horses, 3);
  assert.equal(s.gold, 1000 - 3 * HORSE.gold);
  step(s, [{ t: 'horses', n: 99 }]);
  assert.equal(s.horses, HORSE.perStable);
  s.horses = 0;
  s.gold = HORSE.gold * 2 - 1;
  step(s, [{ t: 'horses', n: 5 }]);
  assert.equal(s.horses, 1, 'as many as the gold buys');
});

test('7h cavalry: each rider takes a horse and his kit; armour costs iron, adds hp, and new riders get it; disbanding gives it all back', () => {
  const s = field(2);
  const b = addBuilding(s, 'barracks', 60, 70, true);
  s.nextRaid = 1e6;
  for (let i = 0; i < 14; i++) addVillager(s);
  s.food = 500;
  s.weapons = 20;
  s.iron = 40;
  s.horses = 4;
  step(s, [{ t: 'recruit', barracks: b.id, type: 'cavalry', size: 6 }]);
  const q = s.squads[0]!;
  run(s, 40 * TICK_HZ);
  assert.equal(menOf(s, q).length, 4, 'one man a horse');
  assert.equal(s.horses, 0);
  assert.equal(s.iron, 36);
  step(s, [{ t: 'bard', squad: q.id }]);
  assert.equal(q.barded, false, 'needs a stable');
  addBuilding(s, 'stable', 70, 70, true);
  step(s, [{ t: 'bard', squad: q.id }]);
  assert.equal(q.barded, true);
  assert.equal(s.iron, 36 - 4 * CAVALRY.bardIron);
  assert.ok(menOf(s, q).every((u) => u.hp === SOLDIER.cavalry.hp + CAVALRY.bardHp));
  s.horses = 2;
  run(s, 20 * TICK_HZ);
  assert.equal(menOf(s, q).length, 6);
  assert.ok(menOf(s, q).every((u) => u.hp === SOLDIER.cavalry.hp + CAVALRY.bardHp));
  step(s, [{ t: 'disband', squad: q.id }]);
  assert.equal(s.horses, 6);
  assert.equal(s.iron, 40);
  assert.equal(s.weapons, 20);
});

test('7h troops: pikes beat cavalry, cavalry beat archers, knights beat pikes', () => {
  for (const [a, b] of [['pike', 'cavalry'], ['cavalry', 'archer'], ['knight', 'pike']] as const) {
    const [x, y] = duel(3, a, b);
    assert.ok(x > 0 && y === 0, `${a} ${x} : ${y} ${b}`);
  }
});

test('7h cavalry is faster than men on foot, and two runs match', () => {
  const go = (type: 'cavalry' | 'pike'): [number, string] => {
    const s = field(4);
    const q = squadOut(s, type, 8, 100, 100, 1, 0);
    step(s, [{ t: 'order', squad: q.id, order: 'move', x: 160, z: 100 }]);
    run(s, 12 * TICK_HZ);
    return [q.ax - 100, hashState(s)];
  };
  const [far, hash] = go('cavalry');
  assert.ok(far > go('pike')[0] * 1.3, `${far}`);
  assert.equal(go('cavalry')[1], hash);
});
