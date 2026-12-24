// 9l: towers need people, squads with no order defend the town, the hall's own squad, mercenaries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderSquad, spawnSquad } from '../src/sim/army.ts';
import { stepTowers } from '../src/sim/combat.ts';
import { BUILDINGS, DAY_TICKS, MERC_REST, MERCS, SQUAD, SQUAD_TYPES, TICK_HZ, TILE, TOWER, TOWER_CREW, WALK } from '../src/sim/config.ts';
import { upkeep } from '../src/sim/economy.ts';
import { buildingCentre, keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { eaters } from '../src/sim/larder.ts';
import { COMPANIES, companyOf, payOf } from '../src/sim/mercs.ts';
import { HOUSE_CREST } from '../src/sim/noble.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addRaider, addVillager } from '../src/sim/state.ts';
import { handsIn, towerPace } from '../src/sim/towerCrew.ts';
import type { SimState, Squad, Unit } from '../src/sim/types.ts';
import { field, keepCentre, menOf } from '../tools/squad-check.ts';
import { manned } from './crew.ts';

const run = (s: SimState, secs: number, each?: () => void): void => {
  for (let i = 0; i < secs * TICK_HZ; i++) step(s), each?.();
};
/** A flat town with a tower n tiles north of the keep and some villagers, at midday. */
function towerTown(folk = 8, n = 8): { s: SimState; b: ReturnType<typeof addBuilding> } {
  const s = field(5);
  s.veg = 500;
  s.tick = Math.floor(DAY_TICKS / 4);
  const k = keepOf(s)!;
  const b = addBuilding(s, 'tower', k.x + 1, k.y - n, true);
  while (s.units.filter((u) => u.kind === 'villager').length < folk) addVillager(s);
  return { s, b };
}
/** A raider of a raid who only stands there. */
function dummy(s: SimState, x: number, z: number, raid = 1): Unit {
  const u = addRaider(s, x, z, 1e6, raid);
  u.ctrl = 'player';
  return u;
}
const aRaid = (s: SimState): void => void step(s, [{ t: 'raid', size: 1, edge: 0, tactics: false }]);

test('an empty tower does not shoot; villagers make it shoot slowly, archers fast and further', () => {
  const shots = (villagers: number, archers: number, share = 0.8): number => {
    const { s, b } = towerTown();
    const c = buildingCentre(b);
    manned(s, b, villagers);
    if (archers) for (const u of menOf(s, spawnSquad(s, 'archer', 6, c.x, c.z)!).slice(0, archers)) Object.assign(u, { x: c.x, z: c.z, up: true });
    dummy(s, c.x + TOWER.range * share, c.z);
    let n = 0;
    for (let i = 0; i < 24 * TICK_HZ; i++) (s.arrows = []), stepTowers(s), (n += s.arrows.length);
    return n;
  };
  assert.equal(shots(0, 0), 0);
  const [one, two, bows] = [shots(1, 0), shots(2, 0), shots(0, 2)];
  assert.ok(one > 0 && Math.abs(two / one - 2) < 0.3 && Math.abs(bows / two - TOWER_CREW.archer / TOWER_CREW.villager) < 0.3, `${one} ${two} ${bows}`);
  assert.equal(shots(2, 0, 1.1), 0);
  assert.ok(shots(0, 2, 1.1) > 0, 'archers reach further');
  assert.equal(towerPace({ villagers: 9, archers: 9 }), 1);
});

test('when raiders come villagers climb the tower, at most half the town, and go back down to work after', () => {
  const { s, b } = towerTown(8);
  const b2 = addBuilding(s, 'tower', b.x + 6, b.y, true), b3 = addBuilding(s, 'tower', b.x - 6, b.y, true);
  aRaid(s);
  let most = 0;
  let up = 0;
  run(s, 40, () => {
    most = Math.max(most, s.units.filter((u) => u.kind === 'villager' && u.post >= 0).length);
    up = Math.max(up, handsIn(s, b).villagers + handsIn(s, b2).villagers + handsIn(s, b3).villagers);
  });
  assert.equal(most, 4, 'half of eight');
  assert.equal(up, 4, 'all four got up');
  s.units = s.units.filter((u) => u.kind !== 'raider');
  for (const r of s.raids) r.done = true;
  s.nextRaid = 1e6;
  run(s, 30);
  assert.ok(s.units.every((u) => u.post < 0 && !u.up && u.task !== 'crew'), 'down again');
});

test('archers sent up a tower take it over from the villagers', () => {
  const { s, b } = towerTown(8);
  const c = buildingCentre(b);
  aRaid(s);
  run(s, 25);
  assert.equal(handsIn(s, b).villagers, 2);
  const q = spawnSquad(s, 'archer', 6, c.x + 6, c.z + 6)!;
  orderSquad(s, { t: 'order', squad: q.id, order: 'walls', x: c.x, z: c.z });
  run(s, 40);
  assert.equal(handsIn(s, b).villagers, 0);
  assert.equal(handsIn(s, b).archers, WALK.perTower);
});

test('a squad with no order goes for a raider at a house and walks back; one told to hold stays', () => {
  for (const hold of [false, true]) {
    const s = field(6);
    const [kx, kz] = keepCentre(s);
    const h = addBuilding(s, 'house', Math.floor(kx / TILE) + 12, Math.floor(kz / TILE), true);
    const c = buildingCentre(h);
    const q = spawnSquad(s, 'knight', 6, kx, kz + 12)!;
    if (hold) step(s, [{ t: 'order', squad: q.id, order: 'hold' }]);
    const [ax, az] = [q.ax, q.az];
    const r = addRaider(s, c.x + 4, c.z, 40, 1);
    r.ctrl = 'player';
    run(s, 25);
    assert.equal(s.units.includes(r), hold, hold ? 'told to hold: nobody went' : 'killed');
    run(s, 25);
    assert.ok(Math.hypot(q.ax - ax, q.az - az) < 1.2, 'back at its place');
    assert.equal(q.order, 'hold');
  }
});

test('a small squad does not walk out to a big band, but fights it at the main building', () => {
  const s = field(7);
  const [kx, kz] = keepCentre(s);
  const h = addBuilding(s, 'house', Math.floor(kx / TILE) + 14, Math.floor(kz / TILE), true);
  const c = buildingCentre(h);
  const q = spawnSquad(s, 'pike', 6, kx, kz + 10)!;
  const band = Array.from({ length: 20 }, (_, i) => dummy(s, c.x + 3 + (i % 5) * 0.8, c.z + Math.floor(i / 5) * 0.8));
  run(s, 5);
  assert.equal(q.out, false);
  for (const u of band) u.x = kx + 5 + Math.abs(u.ox), u.z = kz + 2 + u.oz;
  run(s, 3);
  assert.equal(q.out, true);
});

test('a hall trains one squad of six, a camp none, and says how to get more', () => {
  const s = field(8);
  const k = keepOf(s)!;
  k.grade = 0;
  s.weapons = 30;
  s.wood = 500;
  s.veg = 500;
  while (s.units.filter((u) => u.kind === 'villager').length < 14) addVillager(s);
  const raise = (): void => step(s, [{ t: 'recruit', barracks: -1, type: 'pike', size: 20 }]);
  raise();
  assert.equal(s.squads.length, 0);
  k.grade = 1;
  raise();
  raise();
  assert.equal(s.squads.length, 1);
  const q = s.squads[0]!;
  assert.equal(q.want, SQUAD.hall);
  run(s, 40);
  assert.equal(menOf(s, q).length, SQUAD.hall);
  step(s, [{ t: 'resize', squad: q.id, size: 20 }]);
  assert.equal(q.want, SQUAD.hall);
  addBuilding(s, 'barracks', k.x + 10, k.y, true);
  raise();
  assert.equal(s.squads.length, 2);
  assert.equal(s.squads[1]!.want, 20);
});

/** A town with a hall and gold, and one company marching in. */
function hired(type: Squad['type'] = 'archer'): { s: SimState; q: Squad } {
  const s = field(9);
  s.gold = 1000;
  s.veg = 0;
  step(s, [{ t: 'hire', type }]);
  return { s, q: companyOf(s, type)! };
}

test('mercenaries: hired for gold, they march in and take a while to get there', () => {
  const { s, q } = hired();
  const m = MERCS.archer;
  assert.equal(s.gold, 1000 - m.hire);
  assert.equal(menOf(s, q).length, m.men);
  assert.equal(q.name, COMPANIES.archer.name);
  const k = keepOf(s)!;
  const [hx, hz] = [(k.x + 1.5) * TILE + 3.5, (k.y + BUILDINGS.keep.size) * TILE + 4];
  assert.ok(Math.hypot(q.ax - hx, q.az - hz) > 40, 'they start well outside');
  let secs = 0;
  while (q.order === 'move' && secs < 120) run(s, 1), secs++;
  assert.ok(secs > 15 && secs < 90, `${secs} s`);
  assert.ok(Math.hypot(q.ax - hx, q.az - hz) < 1.5);
  // Only one company of a kind at a time.
  step(s, [{ t: 'hire', type: 'archer' }]);
  assert.equal(s.squads.length, 1);
});

test('mercenaries want pay each dawn, eat nothing of yours, and leave unpaid; then they rest', () => {
  const { s, q } = hired('knight');
  assert.equal(eaters(s), s.units.filter((u) => u.kind === 'villager').length);
  const pay = payOf(s, q);
  assert.equal(pay, MERCS.knight.men * MERCS.knight.keep);
  const before = s.gold;
  for (const u of [...s.units]) if (u.kind === 'villager') s.units.splice(s.units.indexOf(u), 1); // no taxes
  upkeep(s);
  assert.equal(s.gold, before - pay);
  assert.ok(menOf(s, q).every((u) => u.hunger === 0));
  s.gold = pay - 1;
  upkeep(s);
  assert.equal(companyOf(s, 'knight'), undefined);
  assert.ok(!s.units.some((u) => u.kind === 'soldier'));
  assert.equal(s.gold, pay - 1);
  s.gold = 1000;
  step(s, [{ t: 'hire', type: 'knight' }]);
  assert.equal(companyOf(s, 'knight'), undefined, 'not again so soon');
  s.tick += MERC_REST;
  step(s, [{ t: 'hire', type: 'knight' }]);
  assert.ok(companyOf(s, 'knight'));
});

test('sent off, a company is gone and no villagers come of it; its crest is nobody else\'s', () => {
  const { s, q } = hired('pike');
  const folk = s.units.filter((u) => u.kind === 'villager').length;
  step(s, [{ t: 'disband', squad: q.id }]);
  assert.equal(s.squads.length, 0);
  assert.equal(s.units.filter((u) => u.kind === 'villager').length, folk);
  const all = [...SQUAD_TYPES.map((t) => COMPANIES[t].crest), ...Object.values(HOUSE_CREST)].map((c) => JSON.stringify(c));
  assert.equal(new Set(all).size, all.length);
  for (const t of SQUAD_TYPES) assert.notEqual(COMPANIES[t].crest.field, COMPANIES[t].crest.charge);
});

test('the same seed plays the same with crews, guards and mercenaries', () => {
  const play = (): number | string => {
    const { s } = towerTown(10);
    s.gold = 500;
    step(s, [{ t: 'hire', type: 'pike' }, { t: 'raid', size: 8, edge: 0 }]);
    run(s, 60);
    return hashState(s);
  };
  assert.equal(play(), play());
});
