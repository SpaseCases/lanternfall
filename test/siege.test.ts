// 8a: the winter siege: each engine does its job, men fight on the walk, engines can be stopped,
// the Great Siege is won or the keep falls, and a siege is the same from a save.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINE, GREAT_SIEGE_YEAR, SIEGE, SIEGE_SHOT, SIM_VERSION, TICK_HZ, raidPlan, siegeForce } from '../src/sim/config.ts';
import { seasonOf, tickAt } from '../src/sim/clock.ts';
import { damageBuilding } from '../src/sim/combat.ts';
import { distToBuilding, keepOf } from '../src/sim/grid.ts';
import { migrate } from '../src/sim/migrate.ts';
import { spawnRaid } from '../src/sim/raids.ts';
import { isDefence } from '../src/sim/siege.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { siegeFort } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';
import { PIECES, besiege } from '../tools/siege-pieces.ts';

const run = (s: SimState, n: number): void => {
  for (let i = 0; i < n; i++) step(s);
};

for (const [name, piece] of Object.entries(PIECES)) test(`set piece: ${name}`, () => {
  for (const p of piece()) assert.ok(p.ok, `${p.name}: ${p.say}`);
});

test('a siege every winter, each bigger; the fifth is the Great Siege with every engine', () => {
  const sieges = Array.from({ length: 30 }, (_, i) => raidPlan(i)).filter((p) => p.siege);
  sieges.slice(0, 6).forEach((p, i) => {
    assert.equal(p.year, i + 1);
    assert.equal(seasonOf(tickAt(p.day, p.hour)), 'winter');
    if (i) assert.ok(p.size > sieges[i - 1]!.size);
  });
  assert.equal(GREAT_SIEGE_YEAR, 5);
  assert.deepEqual([4, 5, 6].map((y) => siegeForce(y).great), [false, true, false]);
  assert.deepEqual([...new Set(siegeForce(5).engines)].sort(), ['catapult', 'ram', 'tower', 'trebuchet']);
  assert.ok(siegeForce(3, 'easy').men < siegeForce(3).men && siegeForce(3).men < siegeForce(3, 'hard').men);
  assert.ok(SIEGE.clear - 6 > Math.max(ENGINE.ballista.range, ENGINE.catapult.range), 'the trebuchet stands beyond your engines');
  assert.ok(SIEGE_SHOT.trebuchet.range > SIEGE.clear);
});

test('on the land: the army makes for the keep, camps out of range of everything, and attacks when its time comes', () => {
  const s = createState(6);
  s.nextRaid = 1e9;
  spawnRaid(s, 1, { siege: 4 });
  const r = s.raids[0]!;
  assert.equal(r.target, keepOf(s)!.id);
  assert.equal(r.men, siegeForce(4).men);
  for (let i = 0; i < 100 * TICK_HZ && r.phase === 'march'; i++) step(s);
  assert.equal(r.phase, 'gather');
  const things = s.buildings.filter((b) => isDefence(b) || b.kind === 'keep');
  assert.ok(things.every((b) => distToBuilding(b, r.gx, r.gz) >= SIEGE.clear));
  const engines = s.units.filter((u) => u.kind === 'ram');
  assert.ok(engines.length >= 2 && engines.every((u) => u.timer > 0), 'they are being built');
  assert.ok(!s.units.some((u) => u.engine === 'ram' || u.engine === 'tower'), 'nothing here for a ram or a siege tower');
  while (r.phase === 'gather') step(s);
  assert.ok(s.tick >= r.until);
});

test('beating the Great Siege wins the game, and it can be played on; the keep falling loses it', () => {
  for (const win of [true, false]) {
    const s = siegeFort(3);
    step(s, [{ t: 'raid', size: 1, edge: 0, siege: GREAT_SIEGE_YEAR }]);
    const r = s.raids[0]!;
    assert.ok(r.great);
    run(s, 30);
    if (!win) {
      damageBuilding(s, keepOf(s)!, 1e6);
      assert.equal(s.outcome, 'lost');
      continue;
    }
    for (const u of s.units) if (u.raid === r.id) u.hp = 0;
    run(s, 2);
    assert.equal(s.outcome, 'won');
    assert.ok(s.events.some((e) => e.type === 'won'));
    const t = s.tick;
    step(s);
    assert.equal(s.tick, t, 'time stands still until the player goes on');
    step(s, [{ t: 'playOn' }]);
    assert.equal(s.outcome, 'playing');
    run(s, 10);
    assert.equal(s.tick, t + 11);
  }
});

test('an ordinary siege beaten is not the end', () => {
  const s = siegeFort(3);
  const r = besiege(s, 0, [], 1, 2);
  run(s, 5);
  for (const u of s.units) if (u.raid === r.id) u.hp = 0;
  run(s, 2);
  assert.ok(r.done);
  assert.equal(s.outcome, 'playing');
});

test('a siege goes the same from a save, ladders and stones in the air and all', () => {
  const play = (save: boolean): string => {
    let s = siegeFort(4);
    besiege(s, 0, ['tower', 'catapult', 'trebuchet', 'ram'], 2, 4);
    for (let i = 0; i < 230 * TICK_HZ; i++) {
      if (save && i % 1500 === 1499) s = migrate(JSON.parse(JSON.stringify(s)));
      step(s);
    }
    return JSON.stringify(s);
  };
  assert.equal(play(false), play(true));
});

test('a save from before the siege loads, and its next raid is found from the date', () => {
  const s = createState(2);
  run(s, 30);
  const old = JSON.parse(JSON.stringify(s));
  old.version = 22;
  delete old.ladders;
  for (const u of old.units) delete u.engine;
  old.tick = tickAt(raidPlan(3).day, 0);
  old.nextRaid = 9;
  const m = migrate(old);
  assert.equal(m.version, SIM_VERSION);
  assert.equal(m.nextRaid, 3);
  assert.deepEqual(m.ladders, []);
  run(m, 5);
});
