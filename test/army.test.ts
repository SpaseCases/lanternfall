// M7 army tests: barracks and recruiting, formations and slots, orders, morale, flanking,
// towers and raiders against soldiers, disbanding, desertion, v6 → v7 saves, determinism.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOOD_PER_DAY, SIM_VERSION, SOLDIER, SQUAD, TICK_HZ, TILE } from '../src/sim/config.ts';
import { fillSlots, formation, slotPos } from '../src/sim/army.ts';
import { upkeep } from '../src/sim/economy.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addRaider, addVillager } from '../src/sim/state.ts';
import { testTown } from '../src/sim/town.ts';
import type { SimState, Squad, Unit } from '../src/sim/types.ts';
import { band, field, keepCentre, menOf, runFor, squadOut } from '../tools/squad-check.ts';

type Obj = Record<string, unknown>;

function run(s: SimState, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(s);
}

const villagers = (s: SimState): number => s.units.filter((u) => u.kind === 'villager').length;

test('M7 recruit: a finished barracks raises a squad from villagers, pays the kit, keeps the reserve', () => {
  const s = field(1);
  s.weapons = 3;
  s.iron = 5;
  s.food = 500;
  // No barracks yet: refused.
  step(s, [{ t: 'recruit', barracks: -1, type: 'sword', size: 6 }]);
  assert.equal(s.squads.length, 0);
  assert.ok(s.events.some((e) => e.type === 'denied'));
  const b = addBuilding(s, 'barracks', 60, 70, true);
  while (villagers(s) < 12) addVillager(s);
  step(s, [{ t: 'recruit', barracks: b.id, type: 'sword', size: 6 }]);
  const q = s.squads[0]!;
  assert.equal(q.want, 6);
  run(s, 60 * TICK_HZ);
  // Three weapons: three swordsmen, then it waits for more.
  assert.equal(menOf(s, q).length, 3);
  assert.equal(s.weapons, 0);
  assert.equal(s.iron, 2);
  assert.equal(villagers(s), 9);
  s.weapons = 20;
  s.iron = 20;
  run(s, 60 * TICK_HZ);
  assert.equal(menOf(s, q).length, 6);
  // A second squad for this barracks, bigger than the town can spare: never below the reserve.
  step(s, [{ t: 'recruit', barracks: b.id, type: 'spear', size: 20 }]);
  run(s, 120 * TICK_HZ);
  assert.ok(villagers(s) >= s.reserve, `villagers ${villagers(s)} vs reserve ${s.reserve}`);
  // A third is refused: each barracks trains two.
  step(s, [{ t: 'recruit', barracks: b.id, type: 'archer', size: 6 }]);
  assert.equal(s.squads.length, SQUAD.perBarracks);
  for (const u of s.units) if (u.kind === 'soldier') assert.equal(u.hp > 0, true);
});

test('M7 formation: ranks and files, front rank first; a gap in the front closes from behind', () => {
  assert.deepEqual(formation('spear', 12), { ranks: 2, cols: 6 });
  assert.deepEqual(formation('spear', 20), { ranks: 3, cols: 7 });
  assert.deepEqual(formation('sword', 6), { ranks: 1, cols: 6 });
  const s = field(2);
  const q = squadOut(s, 'spear', 12, 100, 100, 0, -1);
  const men = menOf(s, q);
  const slots = men.map((u) => u.slot).sort((a, b) => a - b);
  assert.deepEqual(slots, [...Array(12).keys()]);
  // Facing north (-z): the front rank stands north of the second, side by side.
  const [x0, z0] = slotPos(q, 12, 0);
  const [x6, z6] = slotPos(q, 12, 6);
  assert.ok(z0 < z6 && Math.abs(x0 - x6) < 1e-9);
  // Kill a front-rank man: the man behind him steps up into his slot.
  const front = men.find((u) => u.slot === 2)!;
  const behind = men.find((u) => u.slot === 8)!;
  front.hp = 0;
  step(s);
  fillSlots(q, menOf(s, q));
  assert.equal(behind.slot, 2);
  assert.equal(new Set(menOf(s, q).map((u) => u.slot)).size, 11);
});

test('M7 orders: move walks the banner there and holds; the men keep their slots', () => {
  const s = field(3);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'sword', 8, kx, kz + 14, 0, 1);
  step(s, [{ t: 'order', squad: q.id, order: 'move', x: kx + 30, z: kz + 30, fx: 1, fz: 0 }]);
  assert.equal(q.order, 'move');
  run(s, 40 * TICK_HZ);
  assert.equal(q.order, 'hold');
  assert.ok(Math.hypot(q.ax - (kx + 30), q.az - (kz + 30)) < 0.5);
  assert.ok(q.fx > 0.95, `facing ${q.fx}, ${q.fz}`);
  for (const u of menOf(s, q)) {
    const [px, pz] = slotPos(q, 8, u.slot);
    assert.ok(Math.hypot(u.x - px, u.z - pz) < 0.8, `man ${u.slot} is ${Math.hypot(u.x - px, u.z - pz).toFixed(2)} m from his slot`);
  }
});

test('M7 hold the line: spears stop a band short of the keep that takes it without them', () => {
  for (const withSquad of [true, false]) {
    const s = field(4);
    const [kx, kz] = keepCentre(s);
    if (withSquad) squadOut(s, 'spear', 12, kx, kz - 18, 0, -1);
    const keep0 = s.buildings[0]!.hp;
    band(s, 12, kx, kz - 50);
    runFor(s, 120);
    const left = s.units.filter((u) => u.kind === 'raider').length;
    if (withSquad) {
      assert.equal(left, 0);
      assert.equal(s.buildings[0]!.hp, keep0);
    } else assert.ok(s.outcome === 'lost' || s.buildings[0]!.hp < keep0);
  }
});

test('M7 morale: a squad down to half the men it began the fight with breaks, runs home and rallies', () => {
  const s = field(5);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'sword', 6, kx, kz - 26, 0, -1);
  band(s, 20, kx, kz - 44);
  step(s, [{ t: 'order', squad: q.id, order: 'charge', x: kx, z: kz - 44 }]);
  const seen: string[] = [];
  for (let i = 0; i < 90 * TICK_HZ; i++) {
    step(s);
    for (const e of s.events) if ((e.type === 'squadBroken' || e.type === 'squadRallied') && !seen.includes(e.type)) seen.push(e.type);
    if (seen.includes('squadRallied')) break;
  }
  assert.deepEqual(seen, ['squadBroken', 'squadRallied']);
  assert.equal(q.state, 'ready');
  assert.equal(q.order, 'hold');
  assert.ok(menOf(s, q).length <= 3);
  // Rallied at the keep.
  assert.ok(Math.hypot(q.ax - kx, q.az - kz) < 16);
});

test('M7 archers: they stand behind a friendly line and shoot; a raider close by makes them step back', () => {
  const s = field(6);
  const [kx, kz] = keepCentre(s);
  const sp = squadOut(s, 'spear', 12, kx, kz - 18, 0, -1);
  const ar = squadOut(s, 'archer', 8, kx + 8, kz - 8, 0, -1);
  run(s, 10 * TICK_HZ);
  // The screen: SQUAD.screen behind the spears' banner.
  assert.ok(Math.hypot(ar.ax - sp.ax, ar.az - (sp.az + SQUAD.screen)) < 1, `archers at ${ar.ax}, ${ar.az}; spears at ${sp.ax}, ${sp.az}`);
  band(s, 8, kx, kz - 40);
  let shot = false;
  for (let i = 0; i < 30 * TICK_HZ; i++) {
    step(s);
    if (s.arrows.some((a) => a.dmg === SOLDIER.archer.arrow)) shot = true;
  }
  assert.ok(shot);
  // A lone archer with a raider walking up to him backs off.
  const t = field(7);
  const lone = squadOut(t, 'archer', 6, 100, 100, 0, -1);
  const man = menOf(t, lone)[0]!;
  const x0 = man.x;
  const z0 = man.z;
  const r = addRaider(t, man.x, man.z - 3, 30, -1);
  r.ctrl = 'player';
  step(t);
  assert.ok(Math.hypot(man.x - r.x, man.z - r.z) > Math.hypot(x0 - r.x, z0 - r.z));
});

test('M7 flank: a charge on a band another squad holds swings out to its side first', () => {
  const s = field(8);
  const [kx, kz] = keepCentre(s);
  const sp = squadOut(s, 'spear', 12, kx, kz - 18, 0, -1);
  const sw = squadOut(s, 'sword', 8, kx, kz - 9, 0, -1);
  band(s, 24, kx, kz - 46);
  const close = (): boolean => menOf(s, sp).some((m) => s.units.some((e) => e.kind === 'raider' && Math.hypot(e.x - m.x, e.z - m.z) < 3));
  for (let i = 0; i < 40 * TICK_HZ && !close(); i++) step(s);
  step(s, [{ t: 'order', squad: sw.id, order: 'charge', x: kx, z: kz - 30 }]);
  let out = 0;
  for (let i = 0; i < 20 * TICK_HZ; i++) {
    step(s);
    if (sw.flanking) out = Math.max(out, Math.abs(sw.ax - kx));
  }
  assert.ok(out >= 5, `swung ${out.toFixed(1)} m out`);
});

test('M7 towers shoot raiders, never soldiers; raiders turn on soldiers only with a clear line', () => {
  const s = testTown(9);
  s.nextRaid = 1e6;
  // Soldiers right under a tower, nobody else about: the tower holds its fire.
  const tower = s.buildings.find((b) => b.kind === 'tower')!;
  const q = squadOut(s, 'spear', 6, (tower.x + 3) * TILE, (tower.y + 3) * TILE, 0, -1);
  run(s, 5 * TICK_HZ);
  assert.equal(s.arrows.length, 0);
  assert.equal(menOf(s, q).every((u) => u.hp === SOLDIER.spear.hp), true);
  // A raider beside soldiers in the open fights them.
  const f = field(10);
  const g = squadOut(f, 'spear', 6, 100, 100, 0, -1);
  band(f, 1, 100, 96.5);
  run(f, 3 * TICK_HZ);
  assert.ok(menOf(f, g).some((u) => u.hp < SOLDIER.spear.hp) || f.units.every((u) => u.kind !== 'raider'));
});

test('M7 disband: the men go back to being villagers and their kit back to the stores', () => {
  const s = field(11);
  const q = squadOut(s, 'sword', 6, 120, 120, 0, -1);
  const before = villagers(s);
  const w = s.weapons;
  const iron = s.iron;
  step(s, [{ t: 'disband', squad: q.id }]);
  assert.equal(s.squads.length, 0);
  assert.equal(villagers(s), before + 6);
  assert.equal(s.weapons, w + 6);
  assert.equal(s.iron, iron + 6);
  assert.equal(s.units.some((u) => u.kind === 'soldier'), false);
  run(s, 5 * TICK_HZ);
});

test('M7 upkeep: soldiers eat after villagers; two hungry mornings and they desert', () => {
  const s = field(12);
  const q = squadOut(s, 'spear', 6, 120, 120, 0, -1);
  s.food = villagers(s) * FOOD_PER_DAY + 6 * FOOD_PER_DAY;
  upkeep(s);
  assert.equal(s.food, 0);
  assert.equal(menOf(s, q).every((u) => u.hunger === 0), true);
  upkeep(s);
  assert.equal(menOf(s, q).length, 6);
  upkeep(s);
  assert.equal(menOf(s, q).length, 0);
  assert.ok(s.events.some((e) => e.type === 'deserted'));
});

test('M7 saves: a version-6 save migrates to version 7 with no squads and plays on the same', () => {
  const a = testTown(13);
  run(a, 3 * TICK_HZ);
  step(a, [{ t: 'raid', size: 6, edge: 2 }]);
  run(a, 20 * TICK_HZ);
  assert.ok(a.arrows.length > 0 || a.units.some((u) => u.kind === 'raider'));
  const o = JSON.parse(JSON.stringify(a)) as Obj;
  o.version = 6;
  delete o.squads;
  for (const u of o.units as Obj[]) {
    delete u.squad;
    delete u.slot;
  }
  for (const ar of o.arrows as Obj[]) delete ar.dmg;
  const b = migrate(JSON.parse(JSON.stringify(o)));
  assert.equal(b.version, SIM_VERSION);
  assert.equal(hashState(b), hashState(a));
  run(a, 20 * TICK_HZ);
  run(b, 20 * TICK_HZ);
  assert.equal(hashState(a), hashState(b));
});

test('M7 determinism: the same battle twice gives the same state', () => {
  const play = (): string => {
    const s = field(14);
    const [kx, kz] = keepCentre(s);
    squadOut(s, 'spear', 10, kx, kz - 18, 0, -1);
    const sw: Squad = squadOut(s, 'sword', 8, kx + 10, kz - 10, 0, -1);
    squadOut(s, 'archer', 8, kx - 6, kz - 10, 0, -1);
    band(s, 16, kx, kz - 46, 1);
    run(s, 12 * TICK_HZ);
    step(s, [{ t: 'order', squad: sw.id, order: 'charge', x: kx, z: kz - 30 }]);
    run(s, 40 * TICK_HZ);
    return hashState(s);
  };
  assert.equal(play(), play());
});

export type { Unit };
