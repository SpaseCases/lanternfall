import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BUILDINGS, GRID, SIM_VERSION, TICK_HZ, raidPlan } from '../src/sim/config.ts';
import { isNight, tickAt } from '../src/sim/clock.ts';
import { hashState } from '../src/sim/hash.ts';
import { buildingAt, keepOf } from '../src/sim/grid.ts';
import { step } from '../src/sim/sim.ts';
import { addRaider, createState } from '../src/sim/state.ts';
import { testTown } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';

function run(s: SimState, ticks: number): SimState {
  for (let i = 0; i < ticks; i++) step(s);
  return s;
}

// Adapted from OnlineDefuse (Saltline) test/sim.test.js (2026-12-13): scans .ts, recursively.
test('the sim is pure: no DOM, no timers, no Math.random, no Date, no three', () => {
  const dir = new URL('../src/sim/', import.meta.url);
  const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.ts'));
  assert.ok(files.length >= 10, `found only ${files.length} sim files`);
  for (const f of files) {
    const src = readFileSync(new URL(f.replace(/\\/g, '/'), dir), 'utf8');
    for (const banned of ['Math.random', 'Date.now', 'new Date', 'performance.', 'window.', 'document.', 'setTimeout', 'setInterval', 'requestAnimationFrame', "from 'three'", 'localStorage']) {
      assert.ok(!src.includes(banned), `${f} uses ${banned}`);
    }
  }
});

test('a new town: version, keep in the middle, villagers, plain JSON', () => {
  const s = createState(1);
  assert.equal(s.version, SIM_VERSION);
  const keep = keepOf(s)!;
  assert.ok(keep);
  assert.equal(buildingAt(s, GRID / 2, GRID / 2)?.id, keep.id);
  assert.equal(s.units.filter((u) => u.kind === 'villager').length, 4);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

test('determinism: the same seed gives the same hash twice; different seeds differ', () => {
  const play = (seed: number): string => {
    const s = testTown(seed);
    run(s, 60);
    step(s, [{ t: 'raid', size: 15 }]);
    run(s, 40 * TICK_HZ);
    return hashState(s);
  };
  assert.equal(play(7), play(7));
  const hashes = new Set([1, 2, 3, 4, 5].map(play));
  assert.equal(hashes.size, 5);
});

test('save round-trip: a JSON copy steps to the same hash (mid-raid)', () => {
  const a = testTown(3);
  run(a, 30);
  step(a, [{ t: 'raid', size: 10 }]);
  run(a, 20 * TICK_HZ);
  const b = JSON.parse(JSON.stringify(a)) as SimState;
  run(a, 30 * TICK_HZ);
  run(b, 30 * TICK_HZ);
  assert.equal(hashState(a), hashState(b));
});

test('building: no overlaps, costs paid, not enough wood refused', () => {
  const s = createState(1);
  const wood = s.wood;
  step(s, [{ t: 'build', kind: 'house', x: 10, y: 10 }]);
  assert.equal(buildingAt(s, 11, 11)?.kind, 'house');
  assert.equal(s.wood, wood - BUILDINGS.house.wood);
  const n = s.buildings.length;
  step(s, [{ t: 'build', kind: 'woodcutter', x: 11, y: 11 }]);
  assert.equal(s.buildings.length, n, 'overlapping building placed');
  assert.equal(s.events.at(-1)?.type, 'denied');
  s.wood = 1;
  step(s, [{ t: 'build', kind: 'house', x: 20, y: 10 }]);
  assert.equal(buildingAt(s, 20, 10), null);
  step(s, [{ t: 'build', kind: 'house', x: GRID - 1, y: 5 }]);
  assert.equal(buildingAt(s, GRID - 1, 5), null, 'placed half outside the valley');
});

test('a dragged wall fills the line, skips taken tiles and stops when wood runs out', () => {
  const s = createState(1);
  step(s, [{ t: 'build', kind: 'house', x: 14, y: 4 }]);
  s.wood = 1000;
  step(s, [{ t: 'wall', x0: 10, y0: 5, x1: 20, y1: 5 }]);
  const walls = s.buildings.filter((b) => b.kind === 'wall');
  assert.equal(walls.length, 9, '11 tiles minus 2 under the house');
  s.wood = BUILDINGS.wall.wood * 3;
  step(s, [{ t: 'wall', x0: 10, y0: 8, x1: 20, y1: 8 }]);
  assert.equal(s.buildings.filter((b) => b.kind === 'wall').length, 12);
  // Diagonal walls are sealed: no corner cutting between diagonal segments.
  s.wood = 1000;
  step(s, [{ t: 'wall', x0: 30, y0: 10, x1: 35, y1: 15 }]);
  assert.equal(buildingAt(s, 33, 13)?.kind, 'wall');
});

test('a gate replaces a wall segment; demolish refunds half', () => {
  const s = createState(1);
  step(s, [{ t: 'wall', x0: 5, y0: 5, x1: 9, y1: 5 }]);
  step(s, [{ t: 'build', kind: 'gate', x: 7, y: 5 }]);
  assert.equal(buildingAt(s, 7, 5)?.kind, 'gate');
  const wood = s.wood;
  step(s, [{ t: 'demolish', x: 7, y: 5 }]);
  assert.equal(buildingAt(s, 7, 5), null);
  assert.equal(s.wood, wood + Math.floor(BUILDINGS.gate.wood / 2));
  step(s, [{ t: 'demolish', x: GRID / 2, y: GRID / 2 }]);
  assert.ok(keepOf(s), 'the keep was demolished');
});

test('villagers carry wood and stone to the keep', () => {
  const s = createState(2);
  step(s, [{ t: 'build', kind: 'woodcutter', x: 24, y: 30 }, { t: 'build', kind: 'quarry', x: 38, y: 30 }]);
  const wood = s.wood;
  const stone = s.stone;
  run(s, 60 * TICK_HZ);
  assert.ok(s.wood > wood + 20, `wood ${wood} -> ${s.wood}`);
  assert.ok(s.stone > stone + 10, `stone ${stone} -> ${s.stone}`);
});

test('houses add villagers', () => {
  const s = createState(2);
  step(s, [{ t: 'build', kind: 'house', x: 24, y: 24 }]);
  run(s, 25 * TICK_HZ);
  assert.equal(s.units.filter((u) => u.kind === 'villager').length, 6);
});

test('villagers walk out through a gate, not through walls', () => {
  const s = testTown(4);
  run(s, 90 * TICK_HZ);
  const walls = s.buildings.filter((b) => b.kind === 'wall');
  for (const u of s.units) {
    for (const w of walls) {
      const inside = u.x > w.x * 2 + 0.2 && u.x < w.x * 2 + 1.8 && u.z > w.y * 2 + 0.2 && u.z < w.y * 2 + 1.8;
      assert.ok(!inside, `villager ${u.id} inside wall ${w.id}`);
    }
  }
});

test('the schedule brings a day raid, then a night raid', () => {
  const s = createState(5);
  const p0 = raidPlan(0);
  const p1 = raidPlan(1);
  run(s, tickAt(p0.day, p0.hour) + 1);
  assert.equal(s.raids.length, 1);
  assert.equal(s.raids[0]!.night, false);
  // Keep the first band from wandering into the keep while we wait.
  for (const u of s.units) if (u.kind === 'raider') u.hp = 0;
  run(s, tickAt(p1.day, p1.hour) - s.tick + 1);
  assert.equal(s.raids.length, 2);
  assert.equal(s.raids[1]!.night, true);
  assert.ok(isNight(s.raids[1]!.tick));
  assert.equal(s.raids[0]!.done, true);
});

test('raiders break a wall in their way, and towers shoot them', () => {
  const s = testTown(6);
  run(s, 30);
  step(s, [{ t: 'raid', size: 8, edge: 0 }]);
  const wallHp = () => s.buildings.filter((b) => b.kind === 'wall').reduce((a, b) => a + b.hp, 0);
  const before = wallHp();
  run(s, 60 * TICK_HZ);
  assert.ok(wallHp() < before, 'no wall damage');
  assert.ok(s.stats.raidersKilled > 0, 'no raider killed');
});

test('an undefended keep falls and the game is lost', () => {
  const s = createState(8);
  step(s, [{ t: 'raid', size: 30, edge: 1 }]);
  run(s, 200 * TICK_HZ);
  assert.equal(s.outcome, 'lost');
  const t = s.tick;
  step(s);
  assert.equal(s.tick, t, 'a lost town stops');
});

test('a player-driven unit moves only by its input commands (the general rule)', () => {
  const s = createState(9);
  const u = addRaider(s, 10, 10, 30, -1);
  u.ctrl = 'player';
  step(s);
  assert.equal(u.x, 10);
  for (let i = 0; i < TICK_HZ; i++) step(s, [{ t: 'unit', id: u.id, input: { mx: 1, mz: 0, attack: -1 } }]);
  assert.ok(Math.abs(u.x - 11.7) < 1e-9, `x ${u.x}`);
  assert.equal(u.z, 10);
});
