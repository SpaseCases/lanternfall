// 7j: on the walls (owner, 2026-12-20: "Go with all five"). Archers and the general go up by a
// tower's ladder or a stone wall's steps from the keep's side; up top a raider's sword can't reach
// them and archers shoot a third further; a fire lookout and a log tower cost 30 wood and no stone.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, GRID, SIM_VERSION, SOLDIER, TICK_HZ, TILE, WALK } from '../src/sim/config.ts';
import { raiderFoe, stepArmy } from '../src/sim/army.ts';
import { damageBuilding } from '../src/sim/combat.ts';
import { finishAll } from '../src/sim/economy.ts';
import { buildingAt, keepOf, tileIndex } from '../src/sim/grid.ts';
import { migrate } from '../src/sim/migrate.ts';
import { clearDeposits } from '../src/sim/nodes.ts';
import { costOf } from '../src/sim/seat.ts';
import { step } from '../src/sim/sim.ts';
import { addRaider, createState } from '../src/sim/state.ts';
import { toStone } from '../src/sim/walls.ts';
import { deckAt, heightOf, towerKind } from '../src/sim/walks.ts';
import type { GeneralInput, SimState, Unit } from '../src/sim/types.ts';
import { menOf, squadOut } from '../tools/squad-check.ts';

const plain = (seed = 1): SimState => {
  const s = createState(seed, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  s.wood = 100000;
  s.stone = 100000;
  s.nextRaid = 1e6;
  return s;
};
const run = (s: SimState, ticks: number, cmds?: () => Parameters<typeof step>[1]): void => {
  for (let i = 0; i < ticks; i++) step(s, cmds?.());
};
const K = (s: SimState): { x: number; y: number } => {
  const k = keepOf(s)!;
  return { x: k.x + 1, y: k.y + 1 };
};
const mid = (t: number): number => (t + 0.5) * TILE;
const general = (s: SimState): Unit => s.units.find((u) => u.kind === 'general')!;
const walk = (mx: number, mz: number): GeneralInput => ({ mx, mz, fx: 0, fy: 0, fz: 1, click: false, hold: false, block: false, sprint: false, weapon: null });

/** A stone wall run north of the keep (row ky - 10, from kx - 6 to kx + 6) with a tower in it, and a lone tower east. */
function town(s: SimState): { wy: number; tx: number; lx: number; ly: number } {
  const { x: kx, y: ky } = K(s);
  const wy = ky - 10;
  step(s, [{ t: 'wall', x0: kx - 6, y0: wy, x1: kx + 6, y1: wy }]);
  for (const b of s.buildings) if (b.kind === 'wall') toStone(b, true);
  step(s, [{ t: 'build', kind: 'tower', x: kx, y: wy }, { t: 'build', kind: 'tower', x: kx + 14, y: ky }]);
  finishAll(s);
  return { wy, tx: kx, lx: kx + 14, ly: ky };
}

test('7j floors: a stone wall has a walk, a palisade none; each tower kind its own floor; a site none', () => {
  const s = plain();
  const { x: kx, y: ky } = K(s);
  const { wy, tx, lx, ly } = town(s);
  assert.equal(deckAt(s, kx - 3, wy), WALK.deck.wall);
  assert.equal(towerKind(s, tx, wy), 'stone');
  assert.equal(deckAt(s, tx, wy), WALK.deck.stone);
  assert.equal(towerKind(s, lx, ly), 'lookout');
  assert.equal(deckAt(s, lx, ly), WALK.deck.lookout);
  // A palisade run with a tower: no walk, a log tower's platform.
  step(s, [{ t: 'wall', x0: kx - 6, y0: ky + 12, x1: kx + 6, y1: ky + 12 }]);
  step(s, [{ t: 'build', kind: 'tower', x: kx, y: ky + 12 }]);
  assert.equal(deckAt(s, kx, ky + 12), -1, 'not up there while it is a site');
  finishAll(s);
  assert.equal(deckAt(s, kx - 3, ky + 12), -1);
  assert.equal(towerKind(s, kx, ky + 12), 'log');
  assert.equal(deckAt(s, kx, ky + 12), WALK.deck.log);
});

test('7j costs: a fire lookout and a log tower are 30 wood and no stone; the stone tower stays 20 wood and 10 stone', () => {
  const s = plain();
  const { x: kx, y: ky } = K(s);
  assert.deepEqual(costOf(s, 'tower', kx + 14, ky), { wood: 30, stone: 0 });
  step(s, [{ t: 'wall', x0: kx - 6, y0: ky - 10, x1: kx + 6, y1: ky - 10 }, { t: 'wall', x0: kx - 6, y0: ky + 10, x1: kx + 6, y1: ky + 10 }]);
  for (const b of s.buildings) if (b.kind === 'wall' && b.y === ky - 10) toStone(b, true);
  assert.deepEqual(costOf(s, 'tower', kx, ky + 10), { wood: 30, stone: 0 }, 'on a palisade');
  assert.deepEqual(costOf(s, 'tower', kx, ky - 10), { wood: BUILDINGS.tower.wood, stone: BUILDINGS.tower.stone }, 'on stone');
  const wood = s.wood;
  const stone = s.stone;
  step(s, [{ t: 'build', kind: 'tower', x: kx + 14, y: ky }, { t: 'build', kind: 'tower', x: kx, y: ky - 10 }]);
  assert.equal(s.wood, wood - 30 - BUILDINGS.tower.wood);
  assert.equal(s.stone, stone - BUILDINGS.tower.stone);
  // With 30 wood and no stone a lookout still goes up.
  s.wood = 30;
  s.stone = 0;
  step(s, [{ t: 'build', kind: 'tower', x: kx - 14, y: ky }]);
  assert.equal(buildingAt(s, kx - 14, ky)?.kind, 'tower');
});

test('7j the general climbs a lone lookout from any side, a small stone tower by its ladder on the keep\'s side and on down onto the wall, and back', () => {
  const s = plain();
  const { wy, tx, lx, ly } = town(s);
  step(s, [{ t: 'general', on: true }]);
  const g = general(s);
  // From the far side of the lookout: up its ladder in about two seconds.
  g.x = mid(lx + 1) + 0.4;
  g.z = mid(ly);
  run(s, 3 * TICK_HZ, () => [{ t: 'gen', input: walk(-1, 0) }]);
  assert.equal(g.up, true, 'up the lookout');
  assert.ok(Math.abs(heightOf(s, g) - WALK.deck.lookout) < 1e-9);
  // Pressing on into the parapet: he stays up there.
  run(s, 2 * TICK_HZ, () => [{ t: 'gen', input: walk(0, 1) }]);
  assert.equal(g.up, true);
  // Down again from a lone tower: any side is its foot.
  run(s, 4 * TICK_HZ, () => [{ t: 'gen', input: walk(1, 0) }]);
  assert.equal(g.up, false, 'down the ladder');
  // 7m: a stone wall has no way up of its own, inside or out.
  g.x = mid(tx - 3);
  g.z = mid(wy - 1);
  run(s, 3 * TICK_HZ, () => [{ t: 'gen', input: walk(0, 1) }]);
  assert.equal(g.up, false, 'no steps on the outside');
  g.x = mid(tx - 3);
  g.z = mid(wy + 1);
  run(s, 2 * TICK_HZ, () => [{ t: 'gen', input: walk(0, -1) }]);
  assert.equal(g.up, false, 'no steps on the inside');
  // The small stone tower's ladder from inside: slower than a lookout's.
  g.x = mid(tx);
  g.z = mid(wy + 1);
  run(s, 3 * TICK_HZ, () => [{ t: 'gen', input: walk(0, -1) }]);
  assert.equal(g.up, false, 'still on the ladder');
  run(s, 2 * TICK_HZ, () => [{ t: 'gen', input: walk(0, -1) }]);
  assert.equal(g.up, true, 'up the ladder');
  assert.ok(Math.abs(heightOf(s, g) - WALK.deck.stone) < 1e-9);
  // Down its other ladder onto the wall, along it, and up again: always eased, never a hop.
  let was = heightOf(s, g);
  const go = (mx: number, until: () => boolean): void => {
    for (let i = 0; i < 12 * TICK_HZ && !until(); i++) {
      step(s, [{ t: 'gen', input: walk(mx, 0) }]);
      assert.ok(Math.abs(heightOf(s, g) - was) < 0.15);
      was = heightOf(s, g);
    }
    assert.ok(until());
  };
  go(-1, () => g.x < mid(tx - 3));
  assert.ok(Math.abs(heightOf(s, g) - WALK.deck.wall) < 1e-9, 'on the wall');
  go(1, () => g.climbTo < 0 && Math.abs(heightOf(s, g) - WALK.deck.stone) < 1e-9);
  // Off the outer edge: the parapet holds him.
  run(s, 2 * TICK_HZ, () => [{ t: 'gen', input: walk(0, -1) }]);
  assert.equal(g.up, true);
  assert.ok(g.z > wy * TILE - WALK.edge - 0.01);
  // Let go of him: he climbs down and walks home.
  step(s, [{ t: 'general', on: false }]);
  run(s, 20 * TICK_HZ);
  assert.ok(!s.units.some((u) => u.kind === 'general' && u.hp > 0 && u.up));
});

test('7j up top no raider\'s sword reaches him; his own blade doesn\'t reach the ground; a floor torn down drops him', () => {
  const s = plain();
  const { lx, ly } = town(s);
  step(s, [{ t: 'general', on: true }]);
  const g = general(s);
  g.x = mid(lx - 1);
  g.z = mid(ly);
  run(s, 3 * TICK_HZ, () => [{ t: 'gen', input: walk(1, 0) }]);
  assert.equal(g.up, true);
  const r = addRaider(s, mid(lx - 1) + 0.6, mid(ly), 40, -1);
  const hp = g.hp;
  const kills = s.general.kills;
  const hit = s.general.hitTick;
  run(s, 6 * TICK_HZ, () => [{ t: 'gen', input: { ...walk(0, 0), fx: -1, fz: 0, click: true } }]);
  assert.equal(g.hp >= hp, true, 'unhurt up top');
  assert.equal(s.general.hitTick, hit, 'his sword swings over its head');
  assert.equal(s.general.kills, kills);
  // The lookout falls: so does he.
  const tower = buildingAt(s, lx, ly)!;
  r.hp = 0;
  const before = g.hp;
  damageBuilding(s, tower, 1e6);
  step(s, [{ t: 'gen', input: walk(0, 0) }]);
  assert.equal(g.up, false);
  assert.ok(g.hp <= before - WALK.fall + 1, `fell: ${before} → ${g.hp}`);
});

test('7j archers man the walls up top (towers and the stone walk first), one at a time by the small tower\'s ladder; raiders leave the ones up there alone', () => {
  const s = plain();
  const { x: kx, y: ky } = K(s);
  const { wy } = town(s);
  const archers = squadOut(s, 'archer', 8, mid(kx), mid(ky - 4));
  step(s, [{ t: 'order', squad: archers.id, order: 'walls', x: mid(kx), z: mid(wy) }]);
  for (let i = 0; i < 90 * TICK_HZ; i++) {
    step(s);
    assert.ok(menOf(s, archers).filter((m) => m.climbTo >= 0).length <= 1, 'one man on the ladder');
  }
  const up = menOf(s, archers).filter((m) => m.up);
  assert.ok(up.length >= 7, `archers up: ${up.length} of 8`);
  assert.ok(up.some((m) => Math.abs(heightOf(s, m) - WALK.deck.stone) < 1e-9), 'some on the tower');
  // A raider outside: it can't go for an archer up top.
  const r = addRaider(s, up[0]!.x, mid(wy - 1), 40, -1);
  stepArmy(s);
  const foe = raiderFoe(s, r);
  assert.ok(!foe || !foe.up);
});

test('7j an archer up top shoots a third further than one on the ground', () => {
  const s = plain();
  const { lx, ly } = town(s);
  const a = squadOut(s, 'archer', 6, mid(lx) - 6, mid(ly));
  step(s, [{ t: 'order', squad: a.id, order: 'walls', x: mid(lx), z: mid(ly) }]);
  run(s, 20 * TICK_HZ);
  const up = menOf(s, a).filter((m) => m.up);
  assert.ok(up.length >= 3, `up the lookout: ${up.length}`);
  const range = SOLDIER.archer.range;
  // A raider just past a ground archer's reach from every man up there, inside the bonus.
  const far = range * 1.15;
  const r = addRaider(s, mid(lx) + far, mid(ly), 400, -1);
  r.x = mid(lx) + far;
  const arrows = s.arrows.length;
  let shot = false;
  for (let i = 0; i < 3 * TICK_HZ && !shot; i++) {
    r.x = mid(lx) + far;
    r.z = mid(ly);
    step(s);
    if (s.arrows.some((ar) => ar.target === r.id)) shot = true;
  }
  assert.ok(shot, `shot at ${far.toFixed(1)} m (${arrows} arrows before)`);
  assert.ok(far > range && far < range * WALK.rangeUp);
});

test('7j saves: version 14 loads with everyone on the ground', () => {
  const s = plain();
  const raw = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
  raw.version = 14;
  for (const u of raw.units as Record<string, unknown>[]) {
    delete u.up;
    delete u.climb;
    delete u.climbTo;
  }
  const m = migrate(raw);
  assert.equal(m.version, SIM_VERSION);
  for (const u of m.units) {
    assert.equal(u.up, false);
    assert.equal(u.climb, 0);
    assert.equal(u.climbTo, -1);
  }
  assert.equal(tileIndex(0, 0), 0);
});
