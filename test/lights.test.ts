// 7i: lights at night. Lit ground round each light, what the towers and archers see at night,
// wall torches, the dusk firewood, the villagers' lamp posts, raiders' torches, the v12 save.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, DAY_TICKS, GRID, LIGHT, SEAT, SIM_VERSION, TILE, TOWER } from '../src/sim/config.ts';
import { buildProblem } from '../src/sim/build.ts';
import { isNight, seasonOf, tickAt } from '../src/sim/clock.ts';
import { stepTowers } from '../src/sim/combat.ts';
import { finishAll } from '../src/sim/economy.ts';
import { keepOf, tileIndex } from '../src/sim/grid.ts';
import { buildable } from '../src/sim/landgen.ts';
import { canSee, carriesTorch, isDusk, isLit, lampsWanted, lightSources, lightUp, litMask, paidLights, planLamps, setBrazier, setTorch } from '../src/sim/lights.ts';
import { migrate } from '../src/sim/migrate.ts';
import { step } from '../src/sim/sim.ts';
import { capacity } from '../src/sim/stores.ts';
import { addBuilding, addRaider, createState } from '../src/sim/state.ts';
import { valleyOf } from '../src/sim/territory.ts';
import type { SimState, Unit } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';

const NIGHT = tickAt(3, 23);
const DAY = tickAt(3, 12);

/** A test town's bare ground (territory off: no land rules), the keep and nothing else. */
function bare(): SimState {
  const s = createState(1, { territory: false });
  s.nextRaid = 1e12;
  s.wood = s.stone = 5000;
  return s;
}

/** A raider at (x, z) metres that carries no torch. */
function darkRaider(s: SimState, x: number, z: number): Unit {
  for (;;) {
    const u = addRaider(s, x, z, 30, 1);
    s.tick = NIGHT;
    if (!carriesTorch(s, u)) return u;
    u.hp = 0;
    s.units = s.units.filter((v) => v !== u);
  }
}

test('7i: ground is lit round each light, out to its radius, and nowhere else', () => {
  const s = bare();
  const keep = keepOf(s)!;
  const lamp = addBuilding(s, 'lamp', keep.x + 60, keep.y + 60, true);
  const mask = litMask(s);
  const at = (x: number, y: number) => mask[tileIndex(x, y)] === 1;
  const r = LIGHT.radius.lamp;
  assert.ok(at(lamp.x, lamp.y), 'the lamp lights its own tile');
  assert.ok(at(lamp.x + r - 1, lamp.y), 'and out to its radius');
  assert.ok(!at(lamp.x + r + 1, lamp.y), 'not past it');
  assert.ok(!at(lamp.x + 30, lamp.y + 30), 'the dark between lights');
  // Every lit tile is within some light's reach.
  const lights = lightSources(s);
  for (let t = 0; t < GRID * GRID; t++) {
    if (!mask[t]) continue;
    const x = (t % GRID) + 0.5;
    const y = Math.floor(t / GRID) + 0.5;
    assert.ok(lights.some((l) => (l.x - x) ** 2 + (l.y - y) ** 2 <= l.r * l.r + 1e-9), `tile ${t} lit by nothing`);
  }
  // A wall without a torch lights nothing; with one it does; taking it off darkens again.
  const wall = addBuilding(s, 'wall', keep.x - 40, keep.y, true);
  assert.ok(!litMask(s)[tileIndex(wall.x, wall.y)]);
  assert.ok(setTorch(s, wall.x, wall.y, true));
  assert.ok(litMask(s)[tileIndex(wall.x, wall.y)], 'the cache sees the new torch');
  assert.ok(setTorch(s, wall.x, wall.y, false));
  assert.ok(!litMask(s)[tileIndex(wall.x, wall.y)]);
});

test('7i: a site under construction gives no light; the keep and houses light their own ground for free', () => {
  const s = bare();
  const keep = keepOf(s)!;
  assert.ok(litMask(s)[tileIndex(keep.x + 1, keep.y + 1)], 'the keep');
  const site = addBuilding(s, 'lamp', keep.x + 60, keep.y, false);
  assert.ok(site.work > 0);
  assert.ok(!litMask(s)[tileIndex(site.x, site.y)]);
  assert.equal(paidLights(s), 0, 'nor costs firewood');
  const house = addBuilding(s, 'house', keep.x - 60, keep.y, true);
  assert.ok(litMask(s)[tileIndex(house.x, house.y)]);
  assert.equal(paidLights(s), 0, 'houses burn their own');
});

test('7i: by day a tower shoots out to its range; at night only to 8 m in the dark, or further when the raider is lit', () => {
  const s = bare();
  const keep = keepOf(s)!;
  const tower = addBuilding(s, 'tower', keep.x + 60, keep.y + 60, true);
  const cx = (tower.x + 0.5) * TILE;
  const cz = (tower.y + 0.5) * TILE;
  const far = TOWER.range - 4; // 16 m: in range, past the dark range, outside the tower's own torch
  assert.ok(far > LIGHT.darkRange && far / TILE > LIGHT.radius.torch + 1);
  const u = darkRaider(s, cx + far, cz);

  s.tick = DAY;
  assert.ok(!isNight(s.tick));
  stepTowers(s);
  assert.equal(s.arrows.length, 1, 'by day: shot at 16 m');

  s.arrows = [];
  tower.cooldown = 0;
  s.tick = NIGHT;
  assert.ok(!isLit(s, u.x, u.z));
  assert.ok(!canSee(s, cx, cz, u));
  stepTowers(s);
  assert.equal(s.arrows.length, 0, 'at night: not seen at 16 m in the dark');

  u.x = cx + LIGHT.darkRange - 1;
  stepTowers(s);
  assert.equal(s.arrows.length, 1, 'at night: seen at 7 m');

  s.arrows = [];
  tower.cooldown = 0;
  u.x = cx + far;
  addBuilding(s, 'lamp', Math.floor(u.x / TILE), Math.floor(u.z / TILE) + 2, true);
  assert.ok(isLit(s, u.x, u.z));
  stepTowers(s);
  assert.equal(s.arrows.length, 1, 'at night: seen at 16 m under a lamp');
});

test('7i: a raider with a torch lights himself and whoever is beside him', () => {
  const s = bare();
  s.tick = NIGHT;
  let bearer: Unit | null = null;
  for (let i = 0; i < 12 && !bearer; i++) {
    const u = addRaider(s, 100 + i * 50, 100, 30, 1);
    if (carriesTorch(s, u)) bearer = u;
  }
  assert.ok(bearer, 'some raiders carry torches');
  assert.ok(isLit(s, bearer.x, bearer.z));
  assert.ok(isLit(s, bearer.x + LIGHT.raiderTorch - 0.5, bearer.z), 'his mate beside him');
  assert.ok(!isLit(s, bearer.x + LIGHT.raiderTorch + 4, bearer.z + 30));
  s.tick = DAY;
  assert.ok(!carriesTorch(s, bearer), 'no torches by day');
});

test('7i: a wall torch costs 1 wood, goes only on a wall, and falls with the wall', () => {
  const s = bare();
  const keep = keepOf(s)!;
  const wall = addBuilding(s, 'wall', keep.x + 30, keep.y, true);
  const wood = s.wood;
  step(s, [{ t: 'torch', x: wall.x, y: wall.y, on: true }]);
  assert.equal(wall.torch, true);
  assert.equal(s.wood, wood - LIGHT.wallTorch);
  step(s, [{ t: 'torch', x: wall.x + 5, y: wall.y + 5, on: true }]);
  assert.ok(s.events.some((e) => /goes on a wall/.test(e.msg)));
  s.wood = 0;
  const w2 = addBuilding(s, 'wall', keep.x + 31, keep.y, true);
  assert.equal(setTorch(s, w2.x, w2.y, true), false, 'no wood, no torch');
  assert.equal(paidLights(s), 1);
  s.buildings = s.buildings.filter((b) => b !== wall);
  assert.equal(paidLights(s), 0, 'the torch went with its wall');
});

test('7i: at dusk the town burns a firewood per 10 lamps and torches; short of it they stay dark', () => {
  const s = bare();
  const keep = keepOf(s)!;
  for (let i = 0; i < 11; i++) addBuilding(s, 'lamp', keep.x + 20 + i * 3, keep.y + 40, true);
  assert.equal(paidLights(s), 11);
  s.wood = 10;
  lightUp(s);
  assert.equal(s.wood, 8, '11 lights burn 2');
  assert.equal(s.lightsOut, false);
  s.wood = 1;
  lightUp(s);
  assert.equal(s.lightsOut, true);
  assert.equal(s.wood, 1, 'nothing burnt when there is not enough');
  assert.ok(s.events.some((e) => e.type === 'dark'));
  assert.ok(!lightSources(s).some((l) => l.paid), 'the paid lights are out');
  assert.ok(lightSources(s).some((l) => !l.paid), 'the keep still burns');
  // Dusk comes once a day, and the sim lights up there by itself.
  let dusks = 0;
  for (let t = 0; t < DAY_TICKS * 2; t++) if (isDusk(t)) dusks++;
  assert.equal(dusks, 2);
  s.wood = 100;
  s.tick = tickAt(4, 19);
  while (!isDusk(s.tick)) step(s, []);
  step(s, []);
  assert.equal(s.lightsOut, false, 'lit again once there is wood');
});

/** A new town (territory on) with lots of wood and n houses near the keep. */
function townWithHouses(seed: number, n: number): SimState {
  const s = createState(seed);
  s.nextRaid = 1e12;
  s.wood = s.stone = 5000;
  const keep = keepOf(s)!;
  keep.grade = 1; // a hall: villagers put up no lamps in a camp
  let placed = 0;
  for (let d = 4; d < 60 && placed < n; d += 3) {
    for (let k = 0; k < 8 && placed < n; k++) {
      const a = (k / 8) * Math.PI * 2 + d;
      const x = Math.round(keep.x + Math.cos(a) * d);
      const y = Math.round(keep.y + Math.sin(a) * d);
      // No roads here: they'd bring lamp posts of their own.
      if (buildProblem(s, 'house', x, y) !== 'noRoad') continue;
      addBuilding(s, 'house', x, y);
      placed++;
    }
  }
  finishAll(s);
  return s;
}

test('7i: villagers put up a lamp post per 4 houses, one at a time, only on good ground in your land', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const s = townWithHouses(seed, 12);
    const houses = s.buildings.filter((b) => b.kind === 'house').length;
    assert.ok(houses >= 8, `seed ${seed}: ${houses} houses`);
    const want = lampsWanted(s);
    assert.ok(want >= Math.floor(houses / LIGHT.perHouses));
    for (let round = 0; round < want + 3; round++) {
      s.tick = Math.ceil((s.tick + 1) / LIGHT.planEvery) * LIGHT.planEvery;
      planLamps(s);
      planLamps(s); // one site at a time: a second call does nothing
      assert.ok(s.buildings.filter((b) => b.kind === 'lamp' && b.work > 0).length <= 1);
      finishAll(s);
    }
    const lamps = s.buildings.filter((b) => b.kind === 'lamp');
    assert.equal(lamps.length, want, `seed ${seed}: as many lamps as wanted`);
    const v = valleyFor(s.seed);
    for (const l of lamps) {
      const t = tileIndex(l.x, l.y);
      assert.ok(buildable(v, t), `seed ${seed}: lamp on ground it can stand on`);
      assert.ok(s.regions[v.regionOf[t]!]?.claimed, `seed ${seed}: lamp in your land`);
      assert.ok(!s.roads.includes(t), 'not on a road');
    }
  }
});

test('7i: villagers keep wood back before a lamp, put none up in a camp, while raising or in autumn and winter, and test towns (no land) get none', () => {
  const s = townWithHouses(1, 8);
  const lamps = () => s.buildings.filter((b) => b.kind === 'lamp').length;
  // A planning tick in spring, and one in autumn.
  const planTick = (season: string): number => {
    for (let t = LIGHT.planEvery * 100; ; t += LIGHT.planEvery) if (seasonOf(t) === season) return t;
  };
  s.tick = planTick('autumn');
  s.wood = 5000;
  planLamps(s);
  assert.equal(lamps(), 0, 'autumn');
  s.tick = planTick('spring');
  s.wood = BUILDINGS.lamp.wood + 5;
  planLamps(s);
  assert.equal(lamps(), 0, 'short of spare wood');
  // A hall keeps back the manor's wood too: 4 + 100 + 200.
  s.wood = BUILDINGS.lamp.wood + 100 + SEAT.raise[2].wood - 1;
  planLamps(s);
  assert.equal(lamps(), 0, "keeping the next level's wood");
  // With four storehouses (1100 wood room) it waits for the stores to be half full.
  for (let i = 0; i < 4; i++) addBuilding(s, 'storehouse', 4 + i * 4, 4, true);
  s.wood = capacity(s, 'wood') / 2 - 1;
  assert.ok(s.wood > BUILDINGS.lamp.wood + 100 + SEAT.raise[2].wood);
  planLamps(s);
  assert.equal(lamps(), 0, 'wood stores under half full');
  s.wood = 5000;
  const keep = keepOf(s)!;
  keep.grade = 0;
  planLamps(s);
  assert.equal(lamps(), 0, 'a camp');
  keep.grade = 2;
  keep.work = 50;
  planLamps(s);
  assert.equal(lamps(), 0, 'while raising');
  keep.work = 0;
  planLamps(s);
  assert.equal(lamps(), 1, 'a manor with wood to spare');
  const t = bare();
  for (let i = 0; i < 8; i++) addBuilding(t, 'house', 10 + i * 3, 10, true);
  assert.equal(lampsWanted(t), 0);
  void valleyOf;
});

test('7i: a v12 save loads with no torches and the lamps lit', () => {
  const a = createState(1);
  const old = JSON.parse(JSON.stringify(a));
  old.version = 12;
  delete old.lightRev;
  delete old.lightsOut;
  for (const b of old.buildings) { delete b.torch; delete b.brazier; }
  const b = migrate(old);
  assert.equal(b.version, SIM_VERSION);
  assert.equal(b.lightRev, 0);
  assert.equal(b.lightsOut, false);
  assert.ok(b.buildings.every((x) => x.torch === false && x.brazier === false));
});

test('7i: a lamp post gives way to a building, a wall or a road put over it', () => {
  const s = bare();
  const keep = keepOf(s)!;
  const x = keep.x + 30, y = keep.y + 30;
  const lamps = () => s.buildings.filter((b) => b.kind === 'lamp').length;
  addBuilding(s, 'lamp', x, y, true);
  assert.equal(buildProblem(s, 'lamp', x, y), 'blocked', 'not a lamp on a lamp');
  assert.equal(buildProblem(s, 'house', x, y), null);
  step(s, [{ t: 'build', kind: 'house', x, y }]);
  assert.equal(lamps(), 0);
  assert.ok(s.buildings.some((b) => b.kind === 'house' && b.x === x && b.y === y));
  addBuilding(s, 'lamp', x + 6, y, true);
  step(s, [{ t: 'wall', x0: x + 4, y0: y, x1: x + 8, y1: y }]);
  assert.equal(lamps(), 0);
  assert.equal(s.buildings.filter((b) => b.kind === 'wall').length, 5, 'no gap in the wall');
  addBuilding(s, 'lamp', x, y + 6, true);
  step(s, [{ t: 'road', x0: x - 2, y0: y + 6, x1: x + 3, y1: y + 6 }]);
  assert.equal(lamps(), 0);
  assert.ok(s.roads.includes(tileIndex(x, y + 6)), 'no gap in the road');
});

test('7i: a brazier goes on a wall or a tower, costs wood and stone, and swaps with a wall torch', () => {
  const s = bare();
  const keep = keepOf(s)!;
  const wall = addBuilding(s, 'wall', keep.x + 30, keep.y, true);
  const tower = addBuilding(s, 'tower', keep.x - 30, keep.y, true);
  const wood = s.wood, stone = s.stone;
  step(s, [{ t: 'brazier', x: wall.x, y: wall.y, on: true }]);
  assert.equal(wall.brazier, true);
  assert.equal(s.wood, wood - LIGHT.brazier.wood);
  assert.equal(s.stone, stone - LIGHT.brazier.stone);
  assert.ok(setBrazier(s, tower.x, tower.y, true));
  step(s, [{ t: 'brazier', x: keep.x + 60, y: keep.y + 60, on: true }]);
  assert.ok(s.events.some((e) => /wall or a tower/.test(e.msg)), 'not on bare ground');
  const house = addBuilding(s, 'house', keep.x + 60, keep.y - 40, true);
  assert.equal(setBrazier(s, house.x, house.y, true), false, 'not on a house');
  // A torch and a brazier take each other's place on a wall.
  assert.ok(setTorch(s, wall.x, wall.y, true));
  assert.equal(wall.brazier, false);
  assert.ok(setBrazier(s, wall.x, wall.y, true));
  assert.equal(wall.torch, false);
  // Short of stone, no brazier.
  const w2 = addBuilding(s, 'wall', keep.x + 31, keep.y, true);
  s.stone = LIGHT.brazier.stone - 1;
  assert.equal(setBrazier(s, w2.x, w2.y, true), false);
  assert.equal(w2.brazier, false);
  // Taken off: dark again.
  assert.ok(setBrazier(s, tower.x, tower.y, false));
  assert.equal(tower.brazier, false);
});

test('7i: a brazier lights far round itself, so its tower sees a raider at night well past the dark range', () => {
  const s = bare();
  const keep = keepOf(s)!;
  const tower = addBuilding(s, 'tower', keep.x + 60, keep.y + 60, true);
  const cx = (tower.x + 0.5) * TILE;
  const cz = (tower.y + 0.5) * TILE;
  const far = TOWER.range - 2; // 18 m
  const u = darkRaider(s, cx + far, cz);
  s.tick = NIGHT;
  assert.ok(!canSee(s, cx, cz, u), 'the tower torch alone does not reach 18 m');
  assert.ok(setBrazier(s, tower.x, tower.y, true));
  assert.ok(isLit(s, u.x, u.z), 'lit by the brazier');
  stepTowers(s);
  assert.equal(s.arrows.length, 1, 'shot at 18 m in the dark');
  const mask = litMask(s);
  const r = LIGHT.radius.brazier;
  assert.ok(r > 2 * LIGHT.radius.torch, 'much bigger than a torch');
  assert.ok(mask[tileIndex(tower.x + r - 1, tower.y)] === 1);
  assert.ok(mask[tileIndex(tower.x + r + 1, tower.y)] === 0);
});

test('7i: a brazier burns as much firewood as LIGHT.brazierBurn lamps, and goes out with the rest', () => {
  const s = bare();
  const keep = keepOf(s)!;
  for (let i = 0; i < 2; i++) {
    const t = addBuilding(s, 'tower', keep.x + 30 + i * 4, keep.y + 30, true);
    assert.ok(setBrazier(s, t.x, t.y, true));
  }
  assert.equal(paidLights(s), 2);
  s.wood = 10;
  lightUp(s);
  assert.equal(s.wood, 10 - Math.ceil((2 * LIGHT.brazierBurn) / LIGHT.burnPer), 'two braziers burn 1');
  s.wood = 0;
  lightUp(s);
  assert.equal(s.lightsOut, true);
  assert.ok(!lightSources(s).some((l) => l.r === LIGHT.radius.brazier), 'the braziers are out');
  // Out for the night, a brazier tower still has its own free torch.
  assert.ok(lightSources(s).some((l) => l.r === LIGHT.radius.torch));
});

test('7i: a tower clipped onto a wall keeps the wall brazier', () => {
  const s = bare();
  const keep = keepOf(s)!;
  const wall = addBuilding(s, 'wall', keep.x + 30, keep.y, true);
  assert.ok(setBrazier(s, wall.x, wall.y, true));
  step(s, [{ t: 'build', kind: 'tower', x: wall.x, y: wall.y }]);
  const t = s.buildings.find((b) => b.x === wall.x && b.y === wall.y);
  assert.equal(t?.kind, 'tower');
  assert.equal(t?.brazier, true);
});
