// 7p: wear, the builder's hut, repairs and rubble (src/sim/repairs.ts).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, DAY_TICKS, GRID, REPAIR, SIM_VERSION, STONE_GRADE, TICK_HZ, TILE, WEAR } from '../src/sim/config.ts';
import { damageBuilding } from '../src/sim/combat.ts';
import { finishAll } from '../src/sim/economy.ts';
import { buildingAt, tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { condition, needsRepair, planRepair, repairOnce, wearDown, workSpeed, workTicksAt } from '../src/sim/repairs.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addRaider, addVillager, createState } from '../src/sim/state.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { maxHp, toStone } from '../src/sim/walls.ts';

const K = Math.floor(GRID / 2) - 1;

/** A scripted town with full stores, no raids of its own, and (unless told not to) a hut. */
function town(hut = true, seed = 3): SimState {
  const s = createState(seed, { territory: false });
  s.nextRaid = NO_RAIDS;
  s.wood = s.stone = 200;
  s.food = 300;
  if (hut) addBuilding(s, 'builder', K + 6, K, true);
  for (let i = 0; i < 2; i++) addVillager(s);
  return s;
}
const put = (s: SimState, kind: Building['kind'], dx: number, dy: number, stone = false): Building => {
  const b = addBuilding(s, kind, K + dx, K + dy, true);
  if (stone) {
    toStone(b, true);
    b.work = 0;
  }
  return b;
};
const run = (s: SimState, ticks: number): void => {
  for (let i = 0; i < ticks; i++) step(s);
};
const until = (s: SimState, secs: number, done: () => boolean): boolean => {
  for (let i = 0; i < secs * TICK_HZ; i++) {
    if (done()) return true;
    step(s);
  }
  return done();
};
const plan = (s: SimState): ReturnType<typeof planRepair> => planRepair(s, s.units.find((u) => u.kind === 'villager')!, s.buildings.find((b) => b.kind === 'builder')!);

test('wear: a building left alone is at half in two years, and stays there', () => {
  const s = town(false);
  const h = put(s, 'house', 6, 0);
  const lamp = put(s, 'lamp', 10, 0);
  const site = addBuilding(s, 'house', K + 6, K + 6);
  for (let d = 0; d < 8; d++) wearDown(s);
  assert.equal(condition(h), 0.75, 'a year');
  for (let d = 0; d < 8; d++) wearDown(s);
  assert.equal(condition(h), WEAR.floor, 'two years');
  for (let d = 0; d < 30; d++) wearDown(s);
  assert.equal(condition(h), WEAR.floor);
  assert.equal(lamp.hp, BUILDINGS.lamp.hp, 'lamp posts do not wear');
  assert.equal(site.hp, BUILDINGS.house.hp, 'nor do sites');
  h.hp = 10;
  wearDown(s);
  assert.equal(h.hp, 10, 'one raiders left below half is neither worn nor lifted');
});

test('wear comes at dawn, once a day', () => {
  const s = town(false);
  const h = put(s, 'house', 6, 0);
  run(s, DAY_TICKS - 5);
  assert.equal(condition(h), 1);
  run(s, 10);
  assert.equal(condition(h), 1 - WEAR.perDay);
});

test('a run-down workplace works slower', () => {
  const s = town(false);
  const w = put(s, 'woodcutter', 6, 0);
  assert.equal(workSpeed(w), 1);
  w.hp = maxHp(w) * 0.85;
  assert.equal(workSpeed(w), 1, 'a little wear costs nothing');
  w.hp = maxHp(w) * WEAR.floor;
  assert.ok(Math.abs(workSpeed(w) - WEAR.slowest) < 1e-9);
  w.hp = 1;
  assert.equal(workSpeed(w), WEAR.slowest, 'and never slower than that');
  assert.equal(workTicksAt(w, 70), 100);
  assert.equal(workTicksAt(null, 70), 70, 'someone without a job there is not slowed');
});

test('builders repair wood with wood and stone with stone, at a quarter of the price', () => {
  for (const stone of [false, true]) {
    const s = town();
    const walls = Array.from({ length: 8 }, (_, i) => put(s, 'wall', 6 + i, 6, stone));
    for (const w of walls) w.hp = maxHp(w) / 2;
    const [wood0, stone0] = [s.wood, s.stone];
    assert.ok(until(s, 240, () => walls.every((w) => w.hp === maxHp(w))), 'all whole again');
    const price = 8 * 0.5 * REPAIR.share * (stone ? STONE_GRADE.wall.stone : BUILDINGS.wall.wood);
    const paid = stone ? stone0 - s.stone + s.owed.stone : s.stats.repairWood + s.owed.wood;
    assert.ok(Math.abs(paid - price) < 1e-6, `paid ${paid}, not ${price}`);
    if (stone) assert.equal(s.stats.repairWood, 0);
    else {
      assert.equal(s.stone, stone0);
      assert.equal(s.wood, wood0 - s.stats.repairWood);
    }
  }
});

test('the order: marked, walls and gates, towers, the rest; nearest first', () => {
  const s = town();
  const u = s.units.find((o) => o.kind === 'villager')!;
  u.x = (K + 6) * TILE;
  u.z = (K + 5) * TILE;
  const house = put(s, 'house', 6, 6);
  const tower = put(s, 'tower', 12, 6);
  const far = put(s, 'wall', 20, 6);
  const near = put(s, 'wall', 16, 6);
  const mine = put(s, 'storehouse', 6, 12);
  for (const b of [house, tower, far, near, mine]) b.hp = maxHp(b) * 0.6;
  step(s, [{ t: 'repairFirst', id: mine.id, on: true }]);
  u.x = (K + 6) * TILE;
  u.z = (K + 5) * TILE;
  for (const o of s.units) o.task = 'idle';
  const order: number[] = [];
  for (let i = 0; i < 5; i++) {
    const p = plan(s);
    assert.equal(p.do, 'repair');
    if (!p.do) return;
    order.push(p.b.id);
    p.b.hp = maxHp(p.b);
  }
  assert.deepEqual(order, [mine.id, near.id, far.id, tower.id, house.id]);
  assert.deepEqual(plan(s), { do: null, note: '' });
});

test('repair first: only on something damaged; it is cleared once whole', () => {
  const s = town();
  const h = put(s, 'house', 6, 6);
  step(s, [{ t: 'repairFirst', id: h.id, on: true }]);
  assert.equal(h.first, false, 'nothing to repair');
  h.hp = maxHp(h) - 5;
  assert.equal(needsRepair(h), false, 'not worn enough by itself');
  step(s, [{ t: 'repairFirst', id: h.id, on: true }]);
  assert.equal(needsRepair(h), true);
  assert.ok(until(s, 60, () => h.hp === maxHp(h)));
  assert.equal(h.first, false);
});

test('nobody repairs without a hut, nor out of its reach', () => {
  const s = town(false);
  const w = put(s, 'wall', 6, 6);
  w.hp = 100;
  run(s, 60 * TICK_HZ);
  assert.equal(w.hp, 100);
  addBuilding(s, 'builder', K + 6, K, true);
  const away = put(s, 'wall', 6 + REPAIR.reach + 5, 0);
  away.hp = 100;
  assert.ok(until(s, 120, () => w.hp === maxHp(w)));
  run(s, 60 * TICK_HZ);
  assert.equal(away.hp, 100);
});

test('with nothing to repair with, the hut says so and takes what it can pay for', () => {
  const s = town();
  s.reserve = 0;
  s.stone = 0;
  const w = put(s, 'wall', 6, 6, true);
  w.hp = 200;
  assert.deepEqual(plan(s), { do: null, note: 'Waiting for stone to repair with.' });
  assert.equal(repairOnce(s, w) && w.hp > 200, true, 'less than a whole stone is owed');
  const h = put(s, 'house', 10, 6);
  h.hp = 20;
  const p = plan(s);
  assert.equal(p.do === 'repair' && p.b.id, h.id);
});

test('what there is no way to is left, and holds up nothing else', () => {
  const s = town();
  s.reserve = 0;
  // A ring with no gate round the keep and the hut, a damaged wall and a ruin outside it.
  for (let i = -4; i <= 14; i++) for (const [x, y] of [[i, -4], [i, 14], [-4, i], [14, i]] as const) if (!buildingAt(s, K + x, K + y)) put(s, 'wall', x, y);
  const out = put(s, 'wall', 22, 6);
  out.hp = 100;
  damageBuilding(s, put(s, 'wall', 22, 10), 1e6);
  assert.deepEqual(plan(s), { do: null, note: 'No way to what needs repair: leave a gate or a gap.' });
  const h = put(s, 'house', 6, 6);
  h.hp = 60;
  assert.ok(until(s, 60, () => h.hp === maxHp(h)));
  damageBuilding(s, buildingAt(s, K + 14, K + 6)!, 1e6);
  assert.ok(until(s, 120, () => out.hp === maxHp(out) && s.ruins.length === 0), 'with a gap in the ring they get there');
});

test('nothing is repaired near raiders, nor while a raid is on', () => {
  const s = town();
  const w = put(s, 'wall', 6, 12);
  w.hp = 100;
  const r = addRaider(s, w.x * TILE, w.y * TILE + REPAIR.foes - 5, 30, -1);
  assert.equal(plan(s).do, null);
  r.z += 20;
  assert.equal(plan(s).do, 'repair');
  s.units = s.units.filter((u) => u !== r);
  assert.ok(until(s, 60, () => s.units.some((u) => u.task === 'repair')));
  step(s, [{ t: 'raid', size: 3 }]);
  step(s);
  assert.ok(!s.units.some((u) => u.task === 'repair' || u.task === 'toRepair'), 'they run for shelter');
});

test('the hut wears too, its builders mend it, and losing it frees them', () => {
  const s = town();
  const hut = s.buildings.find((b) => b.kind === 'builder')!;
  hut.hp = maxHp(hut) * 0.6;
  assert.ok(until(s, 60, () => hut.hp === maxHp(hut)));
  const w = put(s, 'wall', 6, 12);
  w.hp = 10;
  assert.ok(until(s, 60, () => s.units.some((u) => u.task === 'repair')));
  damageBuilding(s, hut, 1e6);
  assert.ok(!s.units.some((u) => u.task === 'repair' || u.task === 'toRepair' || u.job === hut.id));
  const hp = w.hp;
  run(s, 30 * TICK_HZ);
  assert.equal(w.hp, hp);
  assert.equal(s.ruins.length, 0, 'a hut leaves no rubble');
});

test('a fallen stone wall leaves rubble anyone walks over, and is put up again at full price', () => {
  const s = town();
  s.reserve = 0;
  const w = put(s, 'wall', 6, 12, true);
  const t = tileIndex(w.x, w.y);
  const [x, y] = [w.x, w.y];
  w.torch = true;
  damageBuilding(s, w, 1e6);
  assert.equal(s.ruins.length, 1);
  assert.equal(s.grid[t], 0, 'free ground');
  const [wood0, stone0] = [s.wood, s.stone];
  const p = plan(s);
  assert.equal(p.do, 'site');
  assert.equal(s.ruins.length, 0);
  assert.equal(stone0 - s.stone, STONE_GRADE.wall.stone);
  assert.ok(wood0 - s.wood <= 1, 'the torch');
  const b = buildingAt(s, x, y)!;
  assert.ok(b.kind === 'wall' && b.grade === 1 && b.torch && b.work > 0);
  assert.ok(until(s, 60, () => b.work === 0));
  assert.equal(b.hp, STONE_GRADE.wall.hp);
});

test('a gatehouse and the towers come back as they were; a house does not', () => {
  const s = town();
  const gate = put(s, 'gate', 6, 14, true);
  gate.hold = 2;
  put(s, 'tower', 10, 14);
  put(s, 'stairtower', 14, 14);
  put(s, 'enginetower', 18, 14);
  put(s, 'house', 22, 14);
  s.wood = s.stone = 250;
  for (const b of s.buildings.filter((o) => o.y === K + 14)) damageBuilding(s, b, 1e6);
  assert.deepEqual(s.ruins.map((r) => r.kind), ['gate', 'tower', 'stairtower', 'enginetower']);
  const kinds: string[] = [];
  for (let i = 0; i < 4; i++) {
    const p = plan(s);
    assert.equal(p.do, 'site', p.do ? '' : p.note);
    if (p.do) kinds.push(p.b.kind);
  }
  assert.equal(kinds[0], 'gate', 'gates before towers');
  assert.deepEqual([...kinds].sort(), ['enginetower', 'gate', 'stairtower', 'tower']);
  const g = s.buildings.find((b) => b.kind === 'gate')!;
  assert.ok(g.grade === 1 && g.hold === 2 && g.hp === STONE_GRADE.gate.hp);
  assert.ok(s.wood >= 0 && s.stone >= 0);
  finishAll(s);
});

test('rubble: cleared with demolish, by a new building or a road; it waits without a hut or the price', () => {
  const s = town(false);
  const down = (): void => damageBuilding(s, put(s, 'wall', 6, 12), 1e6);
  down();
  run(s, 30 * TICK_HZ);
  assert.equal(s.ruins.length, 1, 'nobody without a hut');
  const rev = s.gridRev;
  step(s, [{ t: 'demolish', x: K + 6, y: K + 12 }]);
  assert.equal(s.ruins.length, 0);
  assert.ok(s.gridRev > rev);
  down();
  put(s, 'house', 5, 11);
  assert.equal(s.ruins.length, 0, 'built over');
  damageBuilding(s, buildingAt(s, K + 5, K + 11)!, 1e6);
  down();
  step(s, [{ t: 'road', x0: K + 6, y0: K + 10, x1: K + 6, y1: K + 14 }]);
  assert.equal(s.ruins.length, 0, 'a road over it');
  addBuilding(s, 'builder', K + 6, K, true);
  damageBuilding(s, put(s, 'wall', 9, 12), 1e6);
  s.wood = 1;
  const p = plan(s);
  assert.deepEqual(p, { do: null, note: 'Waiting for wood to repair with.' });
  assert.equal(s.ruins.length, 1);
});

test("a hut's builder builds at twice the speed, and an odd count still ends", () => {
  const time = (hut: boolean): number => {
    const s = town(hut);
    if (hut) s.reserve = s.units.length - 2;
    const b = addBuilding(s, 'storehouse', K + 6, K + 6);
    b.work = 401;
    assert.ok(until(s, 60, () => s.units.some((u) => u.task === 'build' && (!hut || u.job >= 0))));
    for (const u of s.units) if (u.kind === 'villager' && u.task !== 'build') u.hp = 0;
    const one = s.units.find((u) => u.task === 'build' && (!hut || u.job >= 0))!;
    for (const u of s.units) if (u.kind === 'villager' && u !== one) u.hp = 0;
    s.reserve = 0;
    step(s);
    b.work = 401;
    let n = 0;
    while (b.work > 0 && n < 1000) step(s), n++;
    return n;
  };
  assert.equal(time(false), 401);
  assert.equal(time(true), 201);
});

test('the same seed gives the same town, a save in the middle or not; an older save gets the new fields', () => {
  const go = (save: boolean): string => {
    let s = town();
    for (let i = 0; i < 6; i++) put(s, 'wall', 6 + i, 12, i % 2 === 0).hp = 60 + i;
    damageBuilding(s, put(s, 'tower', 14, 12), 1e6);
    for (let i = 0; i < 900; i++) {
      if (save && i === 300) s = migrate(JSON.parse(JSON.stringify(s)));
      step(s);
    }
    return hashState(s);
  };
  assert.equal(go(false), go(true));
  const old = JSON.parse(JSON.stringify(town())) as Record<string, unknown> & { buildings: Record<string, unknown>[]; stats: Record<string, unknown> };
  old.version = 18;
  delete old.ruins;
  delete old.owed;
  for (const b of old.buildings) delete b.first;
  for (const k of ['repairWood', 'repairStone', 'rebuilt']) delete old.stats[k];
  const m = migrate(old);
  assert.equal(m.version, SIM_VERSION);
  // 8b: he had the axe and the bow before he had to buy them, and keeps them.
  const want = town();
  want.general.owned = ['sword', 'axe', 'bow'];
  assert.deepEqual(m, want);
});
