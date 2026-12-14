import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BUILDINGS, GRID, PATH_REFRESH_TICKS, SIM_VERSION, TICK_HZ, raidPlan } from '../src/sim/config.ts';
import { isNight, tickAt } from '../src/sim/clock.ts';
import { hashState } from '../src/sim/hash.ts';
import { raiderField, ramField } from '../src/sim/field.ts';
import { buildingAt, keepOf, tileIndex } from '../src/sim/grid.ts';
import { migrate } from '../src/sim/migrate.ts';
import { step } from '../src/sim/sim.ts';
import { isRoad, roadPlan } from '../src/sim/roads.ts';
import { villagerField } from '../src/sim/field.ts';
import { addRaider, createState } from '../src/sim/state.ts';
import { INNER_RING, OUTER_RING, siegeTown, testTown } from '../src/sim/town.ts';
import type { Building, SimState } from '../src/sim/types.ts';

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

// ---- M2: siege pathing ----

interface Lost { kind: Building['kind']; x: number; y: number }

/** Sends a band (and rams) from `edge` and runs until the keep is first hit (or `sec`). Returns what fell, in order. */
function siege(s: SimState, size: number, edge: number, rams = 0, sec = 120): { lost: Lost[]; keepHit: boolean; hit: Set<number> } {
  const all = new Map(s.buildings.map((b) => [b.id, b]));
  const hp0 = new Map(s.buildings.map((b) => [b.id, b.hp]));
  const keep = keepOf(s)!;
  step(s, [{ t: 'raid', size, edge, rams }]);
  const lost: Lost[] = [];
  let ids = new Set(s.buildings.map((b) => b.id));
  for (let i = 0; i < sec * TICK_HZ && keep.hp === BUILDINGS.keep.hp; i++) {
    step(s);
    if (s.buildings.length !== ids.size) {
      const now = new Set(s.buildings.map((b) => b.id));
      for (const id of ids) if (!now.has(id)) lost.push({ kind: all.get(id)!.kind, x: all.get(id)!.x, y: all.get(id)!.y });
      ids = now;
    }
  }
  const hit = new Set<number>();
  for (const [id, hp] of hp0) if (all.get(id)!.hp < hp) hit.add(id);
  return { lost, keepHit: keep.hp < BUILDINGS.keep.hp, hit };
}

const onRing = (l: Lost, r: { min: number; max: number }): boolean => (l.x === r.min || l.x === r.max || l.y === r.min || l.y === r.max) && l.x >= r.min && l.x <= r.max && l.y >= r.min && l.y <= r.max;

test('flow field: from every open tile outside a closed ring, the directions lead to the keep', () => {
  const s = siegeTown('closed', 1);
  const f = raiderField(s)!;
  const keep = keepOf(s)!;
  const goal = new Set([0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => tileIndex(keep.x + x, keep.y + y))));
  for (const start of [tileIndex(0, 0), tileIndex(63, 5), tileIndex(10, 63), tileIndex(63, 63)]) {
    let t = start;
    for (let i = 0; i < 400 && !goal.has(t); i++) t = f.next[t]!;
    assert.ok(goal.has(t), `no way from tile ${start}`);
  }
});

test('gap layout: the band walks through the gap and breaks nothing', () => {
  for (const edge of [0, 3]) {
    const r = siege(siegeTown('gap', 2), 20, edge);
    assert.ok(r.keepHit, 'never reached the keep');
    assert.deepEqual(r.lost, []);
  }
});

test('closed ring: the band breaks a wall on its own side, not the stronger gate', () => {
  for (const edge of [0, 1, 2, 3]) {
    const r = siege(siegeTown('closed', 3), 30, edge);
    assert.ok(r.keepHit, `edge ${edge}: never reached the keep`);
    const first = r.lost[0]!;
    assert.equal(first.kind, 'wall');
    const o = OUTER_RING.closed;
    const facing = edge === 0 ? first.y === o.min : edge === 1 ? first.x === o.max : edge === 2 ? first.y === o.max : first.x === o.min;
    assert.ok(facing, `edge ${edge}: breached at ${first.x},${first.y}`);
  }
});

test('double ring: the band breaks the outer ring, then the inner one', () => {
  const r = siege(siegeTown('double', 4), 30, 2);
  assert.ok(r.keepHit);
  const outer = r.lost.findIndex((l) => onRing(l, OUTER_RING.double));
  const inner = r.lost.findIndex((l) => onRing(l, INNER_RING));
  assert.ok(outer >= 0 && inner > outer, JSON.stringify(r.lost));
});

test('a damaged segment draws the band (weak spot), even round the side', () => {
  const s = siegeTown('closed', 5);
  const weak = s.buildings.find((b) => b.x === 39 && b.y === 32)!;
  weak.hp = 40;
  const r = siege(s, 20, 0);
  assert.deepEqual(r.lost[0], { kind: 'wall', x: 39, y: 32 });
});

test('crowding: a band spreads along the wall instead of stacking on one segment', () => {
  const s = siegeTown('closed', 6);
  const r = siege(s, 40, 0);
  const segs = [...r.hit].filter((id) => s.buildings.find((b) => b.id === id)?.kind !== 'keep').length;
  assert.ok(segs >= 3, `only ${segs} segments hit`);
  // Nobody stands inside a building's tile.
  for (const u of s.units) {
    if (u.kind === 'villager') continue;
    const id = s.grid[tileIndex(Math.floor(u.x / 2), Math.floor(u.z / 2))]!;
    assert.equal(id, 0, `attacker ${u.id} inside building ${id}`);
  }
});

test('the test ram only ever hits gates, and goes round to find one', () => {
  const s = siegeTown('closed', 7);
  const before = new Map(s.buildings.map((b) => [b.id, b.hp]));
  const gate = s.buildings.find((b) => b.kind === 'gate')!;
  siege(s, 0, 0, 1, 400);
  assert.equal(s.buildings.some((b) => b.id === gate.id), false, 'gate still standing');
  for (const b of s.buildings) assert.equal(b.hp, before.get(b.id), `${b.kind} at ${b.x},${b.y} damaged`);
  // With no gate in the ring, a ram has no way in at all.
  const s2 = siegeTown('closed', 7);
  step(s2, [{ t: 'demolish', x: gate.x, y: gate.y }, { t: 'wall', x0: gate.x, y0: gate.y, x1: gate.x, y1: gate.y }]);
  const f = ramField(s2)!;
  assert.ok(f.dist[tileIndex(0, 0)]! >= 1e9);
});

test('path costs: damage shows up at the next 0.5 s refresh; a breach rebuilds at once', () => {
  const s = siegeTown('closed', 8);
  while (s.tick % PATH_REFRESH_TICKS !== 1) step(s);
  const wall = s.buildings.find((b) => b.kind === 'wall' && b.x === 30 && b.y === 23)!;
  const t = tileIndex(wall.x, wall.y);
  const full = raiderField(s)!.cost[t]!;
  wall.hp = 100;
  step(s);
  assert.equal(raiderField(s)!.cost[t], full, 'damage re-costed before the refresh');
  while (s.tick % PATH_REFRESH_TICKS !== 0) step(s);
  step(s);
  assert.ok(raiderField(s)!.cost[t]! < full, 'damage never re-costed');
  step(s, [{ t: 'demolish', x: wall.x, y: wall.y }]);
  assert.equal(raiderField(s)!.cost[t], 10, 'breach not rebuilt at once');
});

test('saves: a version-1 save migrates to version 2 and plays on the same as a fresh one', () => {
  const a = testTown(9);
  run(a, 15);
  const v1 = JSON.parse(JSON.stringify(a)) as Record<string, unknown>;
  v1.version = 1;
  delete v1.pathRev;
  delete v1.roads;
  delete v1.roadRev;
  for (const b of v1.buildings as Array<Record<string, unknown>>) delete b.pathHp;
  const b = migrate(v1);
  assert.equal(b.version, SIM_VERSION);
  // The fresh town has pathRev from building it; a v1 save starts at 0, so compare play, not the counter.
  b.pathRev = a.pathRev;
  assert.deepEqual(b, a);
  step(a, [{ t: 'raid', size: 8, edge: 1 }]);
  step(b, [{ t: 'raid', size: 8, edge: 1 }]);
  run(a, 30 * TICK_HZ);
  run(b, 30 * TICK_HZ);
  assert.equal(hashState(a), hashState(b));
  assert.throws(() => migrate({ version: SIM_VERSION + 1 }));
  assert.throws(() => migrate({}));
});

// ---- Roads (M3c round 2) ----

test('roads: drag lays free tiles round buildings; demolish and building over them take them up', () => {
  const s = createState(3);
  const keep = keepOf(s)!;
  const wood = s.wood;
  // A road straight through the keep skips the keep's tiles.
  step(s, [{ t: 'road', x0: keep.x - 5, y0: keep.y + 1, x1: keep.x + 8, y1: keep.y + 1 }]);
  assert.equal(s.wood, wood, 'roads are free');
  assert.equal(s.roads.length, 14 - 3);
  assert.deepEqual([...s.roads].sort((a, b) => a - b), s.roads, 'kept sorted');
  assert.ok(!s.roads.includes(tileIndex(keep.x + 1, keep.y + 1)));
  assert.equal(roadPlan(s, keep.x - 5, keep.y + 1, keep.x - 3, keep.y + 1).length, 0, 'no double tiles');
  // Demolish on a bare road tile takes it up.
  step(s, [{ t: 'demolish', x: keep.x - 5, y: keep.y + 1 }]);
  assert.ok(!isRoad(s, tileIndex(keep.x - 5, keep.y + 1)));
  // A house over the road replaces the two road tiles under it.
  const before = s.roads.length;
  step(s, [{ t: 'build', kind: 'house', x: keep.x - 3, y: keep.y + 1 }]);
  assert.equal(s.roads.length, before - 2);
  assert.ok(!isRoad(s, tileIndex(keep.x - 3, keep.y + 1)));
  assert.equal(JSON.parse(JSON.stringify(s)).roads.length, s.roads.length, 'plain JSON');
});

test('roads: villagers walk 1.4x faster on them and their paths prefer them; raiders ignore them', () => {
  // Paths: a road makes the walk to the keep cheaper from far along it.
  const s = createState(4);
  const keep = keepOf(s)!;
  const plain = villagerField(s, keep).dist.slice();
  const ty = keep.y + 6;
  step(s, [{ t: 'road', x0: 2, y0: ty, x1: GRID - 3, y1: ty }]);
  const far = tileIndex(4, ty);
  assert.ok(villagerField(s, keep).dist[far]! < plain[far]!, 'the road made the walk cheaper');
  // From off to one side, the path steps onto the road, follows it, and leaves it near the keep.
  const field = villagerField(s, keep);
  let t = tileIndex(4, ty - 2), onRoad = 0, steps = 0;
  while (field.next[t]! >= 0 && steps < 500) {
    if (isRoad(s, t)) onRoad++;
    t = field.next[t]!;
    steps++;
  }
  assert.ok(onRoad > steps / 2, `most of the walk is on the road (${onRoad} of ${steps})`);
  // Speed: the same input, off and on a road.
  const a = createState(5);
  const b = createState(5);
  const ua = a.units.find((u) => u.kind === 'villager')!;
  const ub = b.units.find((u) => u.kind === 'villager')!;
  const tile = (m: number): number => Math.floor(m / 2);
  step(b, [{ t: 'road', x0: tile(ub.x) - 3, y0: tile(ub.z), x1: tile(ub.x) + 3, y1: tile(ub.z) }]);
  ua.ctrl = ub.ctrl = 'player';
  const xa = ua.x;
  const xb = ub.x;
  step(a, [{ t: 'unit', id: ua.id, input: { mx: 1, mz: 0, attack: -1 } }]);
  step(b, [{ t: 'unit', id: ub.id, input: { mx: 1, mz: 0, attack: -1 } }]);
  assert.ok(Math.abs((ub.x - xb) / (ua.x - xa) - 1.4) < 1e-9, `on-road step ${ub.x - xb} vs ${ua.x - xa}`);
  // A raid on a town with roads goes exactly as it does without them.
  const plainTown = testTown(6);
  const roadTown = testTown(6);
  step(roadTown, [{ t: 'road', x0: 2, y0: 2, x1: 2, y1: GRID - 3 }]);
  step(plainTown, [{ t: 'raid', size: 10, edge: 3 }]);
  step(roadTown, [{ t: 'raid', size: 10, edge: 3 }]);
  run(plainTown, 60 * TICK_HZ);
  run(roadTown, 60 * TICK_HZ);
  assert.deepEqual(roadTown.buildings.map((q) => q.hp), plainTown.buildings.map((q) => q.hp));
  assert.deepEqual(roadTown.stats, plainTown.stats);
});

test('saves: a version-2 save (no roads) migrates to version 3 and plays on the same', () => {
  const a = testTown(10);
  run(a, 15);
  const v2 = JSON.parse(JSON.stringify(a)) as Record<string, unknown>;
  v2.version = 2;
  delete v2.roads;
  delete v2.roadRev;
  const b = migrate(v2);
  assert.equal(b.version, SIM_VERSION);
  assert.deepEqual(b, a);
  assert.deepEqual(Object.keys(b), Object.keys(a), 'key order kept (the hash is over the JSON text)');
  step(a, [{ t: 'raid', size: 8, edge: 2 }]);
  step(b, [{ t: 'raid', size: 8, edge: 2 }]);
  run(a, 20 * TICK_HZ);
  run(b, 20 * TICK_HZ);
  assert.equal(hashState(a), hashState(b));
});
