// Cobblestone roads (owner, 2026-12-21: "make more road types"): laid, paved over gravel, paid for,
// taken up, walked on, saved and drawn.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { roadField } from '../src/render/city/pathView.ts';
import { PATH_N } from '../src/render/paths.ts';
import { GRID, ROAD } from '../src/sim/config.ts';
import { tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { COBBLE, GRAVEL, isRoad, roadMask, roadPlan } from '../src/sim/roads.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { keepOf } from '../src/sim/grid.ts';
import type { SimState } from '../src/sim/types.ts';

/** A town with stone in store, and a clear row of tiles east of its keep. */
const town = (stone = 100): SimState & { rx: number; ry: number } => {
  const s = createState(3, { territory: false });
  const keep = keepOf(s)!;
  s.stone = stone;
  return Object.assign(s, { rx: keep.x + 6, ry: keep.y + 7 });
};

test('cobblestone: a drag costs 1 stone a tile, paves the gravel it crosses, and gravel never replaces it', () => {
  const s = town();
  const { rx, ry } = s;
  step(s, [{ t: 'road', x0: rx, y0: ry, x1: rx + 4, y1: ry }]);
  assert.equal(s.stone, 100, 'gravel is free');
  assert.equal(s.cobbles.length, 0);
  // Over the last 3 gravel tiles and 3 of grass.
  step(s, [{ t: 'road', x0: rx + 2, y0: ry, x1: rx + 7, y1: ry, cobble: true }]);
  assert.equal(s.stone, 100 - 6 * ROAD.cobbleStone);
  assert.equal(s.roads.length, 8);
  assert.equal(s.cobbles.length, 6);
  assert.ok(s.cobbles.every((t) => s.roads.includes(t)), 'every cobble is a road');
  assert.equal(roadMask(s)[tileIndex(rx, ry)], GRAVEL);
  assert.equal(roadMask(s)[tileIndex(rx + 3, ry)], COBBLE);
  // The same drag again has nothing to do; a gravel drag leaves it cobbled.
  assert.equal(roadPlan(s, rx + 2, ry, rx + 7, ry, true).length, 0);
  step(s, [{ t: 'road', x0: rx, y0: ry, x1: rx + 7, y1: ry }, { t: 'road', x0: rx + 2, y0: ry, x1: rx + 7, y1: ry, cobble: true }]);
  assert.equal(s.cobbles.length, 6);
  assert.equal(s.stone, 94);
});

test('cobblestone: goes as far as the stone does and says so; none at all without stone', () => {
  const s = town(3);
  const { rx, ry } = s;
  step(s, [{ t: 'road', x0: rx, y0: ry, x1: rx + 5, y1: ry, cobble: true }]);
  assert.equal(s.stone, 0);
  assert.equal(s.cobbles.length, 3);
  assert.ok(isRoad(s, tileIndex(rx + 2, ry)) && !isRoad(s, tileIndex(rx + 3, ry)), 'laid from the start of the drag');
  assert.match(s.events.at(-1)!.msg, /Stone ran out: 3 of 6/);
  step(s, [{ t: 'road', x0: rx + 3, y0: ry, x1: rx + 5, y1: ry, cobble: true }]);
  assert.equal(s.roads.length, 3);
  assert.match(s.events.at(-1)!.msg, /Not enough stone/);
});

test('cobblestone: demolish and a building over it take it up', () => {
  const s = town();
  const { rx, ry } = s;
  s.wood = 500;
  step(s, [{ t: 'road', x0: rx, y0: ry, x1: rx + 6, y1: ry, cobble: true }]);
  step(s, [{ t: 'demolish', x: rx, y: ry }]);
  assert.ok(!isRoad(s, tileIndex(rx, ry)));
  assert.equal(s.cobbles.length, 6);
  step(s, [{ t: 'build', kind: 'house', x: rx + 2, y: ry }]);
  assert.equal(s.roads.length, 4);
  assert.deepEqual(s.cobbles, s.roads);
  // Gravel laid where cobblestone was taken up is gravel again.
  step(s, [{ t: 'road', x0: rx, y0: ry, x1: rx, y1: ry }]);
  assert.equal(roadMask(s)[tileIndex(rx, ry)], GRAVEL);
});

test('cobblestone: across a wall it leaves a gate, like any road', () => {
  const s = town();
  const { rx, ry } = s;
  s.wood = 500;
  step(s, [{ t: 'wall', x0: rx, y0: ry - 3, x1: rx, y1: ry + 3 }]);
  step(s, [{ t: 'road', x0: rx - 3, y0: ry, x1: rx + 3, y1: ry, cobble: true }]);
  assert.equal(s.buildings.filter((b) => b.kind === 'gate').length, 1);
  assert.equal(s.cobbles.length, 6);
});

test('cobblestone: villagers walk faster on it than on gravel, and raiders not at all', () => {
  const pace = (kind: 'none' | 'gravel' | 'cobble', who: 'villager' | 'raider'): number => {
    const s = createState(5, { territory: false });
    s.stone = 100;
    if (who === 'raider') step(s, [{ t: 'raid', size: 1, edge: 3 }]);
    const u = s.units.find((q) => q.kind === who)!;
    const [x, y] = [Math.floor(u.x / 2), Math.floor(u.z / 2)];
    if (kind !== 'none') step(s, [{ t: 'road', x0: x - 3, y0: y, x1: x + 3, y1: y, cobble: kind === 'cobble' }]);
    else step(s, []);
    u.ctrl = 'player';
    const from = u.x;
    step(s, [{ t: 'unit', id: u.id, input: { mx: 1, mz: 0, attack: -1 } }]);
    return u.x - from;
  };
  const bare = pace('none', 'villager');
  assert.ok(Math.abs(pace('gravel', 'villager') / bare - ROAD.villagerSpeed) < 1e-9);
  assert.ok(Math.abs(pace('cobble', 'villager') / bare - ROAD.cobbleSpeed) < 1e-9);
  assert.equal(pace('cobble', 'raider'), pace('none', 'raider'));
});

test('cobblestone: a save from before it loads with every road as gravel; one with it loads as it was', () => {
  const s = town();
  const { rx, ry } = s;
  step(s, [{ t: 'road', x0: rx, y0: ry, x1: rx + 4, y1: ry }]);
  const old = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
  delete old.cobbles;
  old.version = 15;
  const loaded = migrate(old);
  assert.deepEqual(loaded.cobbles, []);
  assert.equal(loaded.roads.length, 5);
  assert.equal(roadMask(loaded)[tileIndex(rx, ry)], GRAVEL);
  step(s, [{ t: 'road', x0: rx, y0: ry, x1: rx + 2, y1: ry, cobble: true }]);
  const back = migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(back.cobbles.length, 3);
  assert.equal(hashState(back), hashState(s));
});

test('cobblestone: drawn a road wide, joined to its neighbours, only near its own tiles', () => {
  const s = town();
  const { rx, ry } = s;
  step(s, [{ t: 'road', x0: rx, y0: ry, x1: rx + 4, y1: ry, cobble: true }, { t: 'road', x0: rx + 5, y0: ry, x1: rx + 8, y1: ry }]);
  const at = (f: Map<number, number>, x: number, z: number): number => f.get(Math.floor(z) * PATH_N + Math.floor(x)) ?? 0;
  const stones = roadField(s, COBBLE);
  const gravel = roadField(s, GRAVEL);
  const z = ry * 2 + 0.5;
  for (let x = rx * 2; x < rx * 2 + 10; x++) assert.ok(at(stones, x, z) > 150, `paved all along (${x})`);
  for (let x = rx * 2 + 10; x < rx * 2 + 18; x++) assert.ok(at(gravel, x, z) > 150, `gravel all along (${x})`);
  assert.ok(at(stones, rx * 2 + 4, z - 2) < 128 && at(stones, rx * 2 + 4, z + 3) < 128, 'no wider than the tile');
  assert.ok(at(stones, rx * 2 + 14, z) < 40 && at(gravel, rx * 2 + 4, z) < 40, 'each keeps to its own');
  assert.ok(GRID * 2 === PATH_N);
});
