// 8b: the general's gear: what he owns and buys, the mace, the crossbow, the torch, his war horse and the lance.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CROSSBOW, GEAR, GENERAL, HORSEBACK, LANCE, MELEE, SIM_VERSION, TICK_HZ, TILE, type GearItem } from '../src/sim/config.ts';
import { isNight } from '../src/sim/clock.ts';
import { gearProblem } from '../src/sim/gear.ts';
import { GEN_IDLE, generalUnit } from '../src/sim/general.ts';
import { isLit } from '../src/sim/lights.ts';
import { migrate } from '../src/sim/migrate.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { addRaider, createState, addBuilding } from '../src/sim/state.ts';
import type { Command, GeneralInput, SimState, Unit } from '../src/sim/types.ts';

const gin = (p: Partial<GeneralInput> = {}): Command => ({ t: 'gen', input: { ...GEN_IDLE, fx: 0, fz: 1, ...p } });
const ALL: GearItem[] = ['mace', 'axe', 'bow', 'crossbow', 'lance', 'horse'];
/** In the open, facing south (+z), with everything unless told otherwise. */
function out(items: GearItem[] = ALL, x = 40, z = 40): { s: SimState; u: Unit } {
  const s = createState(5, { territory: false });
  step(s, [{ t: 'giveGear', items }, { t: 'general', on: true }]);
  const u = generalUnit(s)!;
  u.x = x;
  u.z = z;
  return { s, u };
}
/** The same, in the saddle. */
function riding(z = 30): { s: SimState; u: Unit } {
  const o = out(ALL, 40, z);
  Object.assign(o.s.general.horse!, { x: 40.5, z, hx: 0, hz: 1 });
  step(o.s, [gin({ use: true })]);
  assert.ok(o.s.general.mounted);
  return o;
}
const still = (s: SimState, x: number, z: number, hp = 30): Unit => {
  const r = addRaider(s, x, z, hp, -1);
  r.ctrl = 'player';
  return r;
};
const go = (s: SimState, n: number, p: Partial<GeneralInput> = {}): void => { for (let i = 0; i < n; i++) step(s, [gin(p)]); };

test('gear: he starts with the sword; anything he does not own stays out of his hands', () => {
  const { s } = out([]);
  assert.deepEqual(s.general.owned, ['sword']);
  assert.equal(s.general.horse, null);
  for (const weapon of ['mace', 'axe', 'bow', 'crossbow', 'lance'] as const) {
    step(s, [gin({ weapon })]);
    assert.equal(s.general.weapon, 'sword');
  }
});

test('gear: each thing is bought once, at its own finished building, for its price', () => {
  const s = createState(5, { territory: false });
  Object.assign(s, { gold: 1000, iron: 100 });
  const smithy = addBuilding(s, 'smithy', 10, 10, true);
  smithy.work = 5;
  step(s, [{ t: 'gear', item: 'axe' }]);
  assert.deepEqual(s.general.owned, ['sword'], 'a smithy still going up sells nothing');
  smithy.work = 0;
  step(s, [{ t: 'gear', item: 'axe' }]);
  assert.deepEqual(s.general.owned, ['sword', 'axe']);
  assert.equal(s.gold, 1000 - GEAR.axe.gold);
  assert.equal(s.iron, 100 - GEAR.axe.iron);
  step(s, [{ t: 'gear', item: 'axe' }]);
  assert.equal(s.gold, 1000 - GEAR.axe.gold, 'not twice');
  assert.match(gearProblem(s, 'horse')!, /stable/);
  addBuilding(s, 'stable', 20, 10, true);
  step(s, [{ t: 'gear', item: 'horse' }]);
  assert.equal(s.gold, 1000 - GEAR.axe.gold - GEAR.horse.gold);
  assert.equal(s.general.horse!.out, false, 'in the stable until he comes out');
  s.gold = GEAR.bow.gold - 1;
  step(s, [{ t: 'gear', item: 'bow' }]);
  assert.ok(!s.general.owned.includes('bow'), 'too dear');
});

test('gear: he keeps what he bought when he falls', () => {
  const { s, u } = out(['axe', 'horse']);
  u.hp = 0;
  step(s, []);
  assert.equal(generalUnit(s), null);
  assert.deepEqual(s.general.owned, ['sword', 'axe']);
  assert.equal(s.general.horse!.out, false, 'the horse is home');
});

test('mace: one blow staggers longer than the sword, and the shield still blocks', () => {
  const { s } = out();
  const r = still(s, 40, 41.6, 60);
  step(s, [gin({ weapon: 'mace' })]);
  step(s, [gin({ click: true })]);
  go(s, MELEE.mace.windup[0] + 1);
  assert.equal(r.hp, 60 - MELEE.mace.damage);
  assert.ok(MELEE.mace.stagger > MELEE.sword.stagger);
  go(s, MELEE.mace.total[0]);
  step(s, [gin({ block: true })]);
  assert.ok(s.general.blocking);
});

test('crossbow: a click looses one bolt; the next waits for the reload, which stops while he sprints or swaps away', () => {
  const { s } = out();
  const r = still(s, 40, 60, 100);
  step(s, [gin({ weapon: 'crossbow' })]);
  step(s, [gin({ click: true })]);
  assert.equal(s.bolts.length, 1);
  go(s, 15);
  assert.equal(r.hp, 100 - CROSSBOW.damage, 'flat enough to hit 20 m off');
  step(s, [gin({ click: true })]);
  assert.equal(s.bolts.length, 0, 'not loaded');
  const at = s.general.load;
  go(s, 10, { sprint: true, mx: 1, mz: 0 });
  assert.equal(s.general.load, at);
  step(s, [gin({ weapon: 'sword' })]);
  go(s, 10);
  assert.equal(s.general.load, at);
  step(s, [gin({ weapon: 'crossbow' })]);
  go(s, at);
  assert.equal(s.general.load, 0);
  step(s, [gin({ click: true })]);
  assert.equal(s.bolts.length, 1);
});

test('torch: it takes the shield hand, lights the ground round him at night, and a two-handed weapon puts it away', () => {
  const { s, u } = out(ALL, 40, 40);
  while (!isNight(s.tick)) s.tick++;
  u.x = 300;
  u.z = 300;
  assert.equal(isLit(s, 303, 303), false);
  step(s, [gin({ torch: true })]);
  assert.ok(s.general.torch);
  assert.ok(isLit(s, u.x + 3, u.z + 3));
  assert.equal(isLit(s, u.x + 20, u.z), false);
  step(s, [gin({ block: true })]);
  assert.equal(s.general.blocking, false, 'no shield, no block');
  step(s, [gin({ weapon: 'axe' })]);
  step(s, [gin()]);
  assert.equal(isLit(s, u.x + 3, u.z + 3), false);
  step(s, [gin({ weapon: 'sword' })]);
  step(s, [gin({ torch: true })]);
  step(s, [gin({ block: true })]);
  assert.ok(s.general.blocking, 'the shield is back');
});

test('horse: it waits by the door, he gets on within reach and off again beside it', () => {
  const s = createState(5, { territory: false });
  step(s, [{ t: 'giveGear', items: ['horse', 'axe'] }, { t: 'general', on: true }]);
  const u = generalUnit(s)!;
  const h = s.general.horse!;
  assert.ok(h.out);
  assert.equal(s.grid[Math.floor(h.z / TILE) * Math.sqrt(s.grid.length) + Math.floor(h.x / TILE)], 0, 'on free ground');
  u.x = h.x + 6;
  u.z = h.z;
  step(s, [gin({ use: true })]);
  assert.equal(s.general.mounted, false, 'too far');
  step(s, [gin({ weapon: 'axe' })]);
  u.x = h.x + 1.5;
  step(s, [gin({ use: true })]);
  assert.ok(s.general.mounted);
  assert.equal(s.general.weapon, 'sword', 'no axe in the saddle');
  step(s, [gin({ weapon: 'axe' })]);
  assert.equal(s.general.weapon, 'sword');
  step(s, [gin({ use: true })]);
  assert.equal(s.general.mounted, false);
  const d = Math.hypot(u.x - h.x, u.z - h.z);
  assert.ok(d > 0.85 && d < 1.6, `${d} m from it`);
});

test('horse: it gathers pace to a trot and a gallop, faster than he sprints, and comes round toward his look', () => {
  const { s, u } = riding();
  const h = s.general.horse!;
  go(s, 2 * TICK_HZ, { mz: 1 });
  assert.ok(Math.abs(h.pace - HORSEBACK.trot) < 1e-9);
  go(s, 2 * TICK_HZ, { mz: 1, sprint: true });
  assert.ok(Math.abs(h.pace - HORSEBACK.gallop) < 1e-9);
  assert.ok(HORSEBACK.gallop > GENERAL.sprint);
  const z = u.z;
  step(s, [gin({ mx: 1, fx: 1, fz: 0, sprint: true })]);
  assert.ok(h.hz > 0.99, 'not on the spot');
  assert.ok(u.z > z);
  go(s, 2 * TICK_HZ, { mx: 1, fx: 1, fz: 0, sprint: true });
  assert.ok(h.hx > 0.999);
  assert.ok(Math.abs(Math.hypot(h.hx, h.hz) - 1) < 1e-9);
  go(s, TICK_HZ, { mx: -1, fx: 1, fz: 0 });
  assert.ok(h.pace <= 0, 'reined in');
});

test('horse: a building stops it, and it never goes up a tower', () => {
  const { s, u } = riding(30);
  const b = addBuilding(s, 'stairtower', 19, 20, true);
  go(s, 4 * TICK_HZ, { mz: 1, sprint: true });
  assert.ok(u.z < b.y * TILE, 'short of it');
  assert.equal(u.tw, -1);
  assert.ok(s.general.horse!.pace < 1);
});

test('horse: at the gallop raiders in the way are run down and it slows; at a walk they are only shoved', () => {
  const { s } = riding(30);
  const line = [0, 1, 2].map((k) => still(s, 40.5, 48 + k * 3, 60));
  go(s, 5 * TICK_HZ, { mz: 1, sprint: true });
  for (const r of line) assert.equal(r.hp, 60 - HORSEBACK.trample.damage);
  const slow = riding(30);
  const r = still(slow.s, 40.5, 33, 60);
  go(slow.s, 2 * TICK_HZ, { mz: 0.5 });
  assert.equal(r.hp, 60);
});

test('lance: only in the saddle; it hits far harder at the gallop than standing, then has to come up again', () => {
  const foot = out();
  step(foot.s, [gin({ weapon: 'lance' })]);
  assert.equal(foot.s.general.weapon, 'sword');
  const a = riding(30);
  step(a.s, [gin({ weapon: 'lance' })]);
  const near = still(a.s, 40.5, 33, 200);
  go(a.s, LANCE.ready + 1, { hold: true });
  assert.equal(near.hp, 200 - LANCE.jab);
  go(a.s, 5, { hold: true });
  assert.equal(near.hp, 200 - LANCE.jab, 'raising it');
  const b = riding(30);
  step(b.s, [gin({ weapon: 'lance' })]);
  const far = still(b.s, 40.5, 50, 200);
  for (let i = 0; i < 4 * TICK_HZ && far.hp === 200; i++) step(b.s, [gin({ hold: true, mz: 1, sprint: true })]);
  assert.ok(200 - far.hp > LANCE.charge * 0.8, `${200 - far.hp}`);
  step(b.s, [gin({ use: true })]);
  assert.equal(b.s.general.weapon, 'sword', 'off the horse, the lance is put away');
});

test('horse: it takes its share of blows, and killed it throws him, alive, to buy another', () => {
  const { s, u } = riding();
  const r = addRaider(s, 40.5, 32, 500, -1);
  for (let i = 0; i < 4 * TICK_HZ && s.general.horse!.hp === HORSEBACK.hp; i++) step(s, [gin()]);
  assert.ok(s.general.horse!.hp < HORSEBACK.hp);
  assert.ok(GENERAL.hp - u.hp < HORSEBACK.hp - s.general.horse!.hp, 'he takes the smaller part');
  s.general.horse!.hp = 0.5;
  for (let i = 0; i < 6 * TICK_HZ && s.general.horse; i++) step(s, [gin()]);
  assert.equal(s.general.horse, null);
  assert.equal(s.general.mounted, false);
  assert.ok(s.general.stagger > 0);
  assert.ok(generalUnit(s), 'on his feet');
  assert.ok(s.events.some((e) => e.type === 'horseLost'));
  assert.equal(gearProblem(s, 'horse') === null || /stable|costs/.test(gearProblem(s, 'horse')!), true);
  assert.ok(r.hp > 0);
});

test('horse: let go in the saddle he rides home, and it is stabled with him', () => {
  const s = createState(5, { territory: false });
  step(s, [{ t: 'giveGear', items: ['horse'] }, { t: 'general', on: true }]);
  const u = generalUnit(s)!;
  Object.assign(u, { x: s.general.horse!.x, z: s.general.horse!.z });
  step(s, [gin({ use: true })]);
  go(s, 3 * TICK_HZ, { mz: 1 });
  step(s, [{ t: 'general', on: false }]);
  for (let i = 0; i < 60 * TICK_HZ && generalUnit(s); i++) step(s, []);
  assert.equal(generalUnit(s), null);
  assert.equal(s.general.respawn, 0, 'not a fall');
  assert.equal(s.general.horse!.out, false);
  assert.equal(s.general.mounted, false);
});

test('gear: the same ride and fight give the same town, also from a saved copy', () => {
  const play = (from?: SimState): SimState => {
    const s = from ?? riding().s;
    for (let i = from ? 150 : 0; i < 400; i++) {
      if (i === 150 && !from) saved = JSON.stringify(s);
      if (i === 20) for (let k = 0; k < 8; k++) addRaider(s, 36 + k, 60, 30, -1);
      const a = i / 40;
      step(s, [gin({ mx: Math.sin(a), mz: Math.cos(a), fx: Math.sin(a), fz: Math.cos(a), sprint: i % 100 < 70, hold: i % 50 < 30, click: i % 25 === 0, weapon: i === 5 ? 'lance' : i === 200 ? 'mace' : i === 300 ? 'bow' : null, torch: i === 250, use: i === 370 })]);
    }
    return s;
  };
  let saved = '';
  const a = hashState(play());
  assert.equal(a, hashState(play()));
  assert.equal(a, hashState(play(migrate(JSON.parse(saved)))));
});

test('gear: a save from before 8b loads with the weapons he had', () => {
  const { s } = out([]);
  const old = JSON.parse(JSON.stringify(s));
  old.version = 22;
  for (const k of ['owned', 'torch', 'load', 'horse', 'mounted', 'couch']) delete old.general[k];
  const m = migrate(old);
  assert.equal(m.version, SIM_VERSION);
  assert.deepEqual(m.general.owned, ['sword', 'axe', 'bow']);
  step(m, [gin({ weapon: 'axe' })]);
  assert.equal(m.general.weapon, 'axe');
});
