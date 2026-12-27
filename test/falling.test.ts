// 19: what is put down drops, what goes collapses, what is cut tips over; none of it touches the sim.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { COLLAPSE, DROP, Falling, layDown, LIES, SINKS, tipped, TIP, type TreeFall } from '../src/render/falling.ts';
import { bitsOf, createFallingView, treeMatrix } from '../src/render/fallingView.ts';
import { MODELS, type ModelName } from '../src/render/city/buildings.ts';
import { modelGeometry } from '../src/render/hidden.ts';
import { createTownView } from '../src/render/townView.ts';
import { BUILDINGS, GRID, TICK_HZ, TILE, type BuildableKind } from '../src/sim/config.ts';
import { tileIndex, tileOfMetres } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { damageBuilding } from '../src/sim/combat.ts';
import { fell, treePos } from '../src/sim/nodes.ts';
import { layRoad, removeRoad } from '../src/sim/roads.ts';
import { applyCommands, step } from '../src/sim/sim.ts';
import { addBuilding, createState, removeBuilding } from '../src/sim/state.ts';
import { testTown } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';

const X = GRID / 2 + 20, Y = GRID / 2 + 20;
const bare = (): SimState => Object.assign(createState(1, { territory: false }), { nodes: [] });
const now = { dt: 0, paused: false, speed: 1 };
const after = (dt: number) => ({ ...now, dt });

test('19: every kind of building has its drop, and both its collapses', () => {
  for (const kind of Object.keys(BUILDINGS) as BuildableKind[]) {
    if ((kind as string) === 'keep') continue;
    for (const broke of [false, true]) {
      const s = bare(), f = new Falling();
      f.look(s, now);
      const b = addBuilding(s, kind, X, Y);
      f.look(s, now);
      assert.equal(f.drops.length, 1, kind);
      assert.ok(f.lifts.get(b.id)! > 1, `${kind} starts over its place`);
      assert.equal(f.cues.length, 0, 'no thud before it lands');
      f.look(s, after(DROP));
      assert.match(f.cues[0]!.id, /^place/, kind);
      assert.ok(f.puffs.length > 1, `${kind} raises dust`);
      f.look(s, after(0.5));
      assert.equal(f.lifts.size, 0);
      if (broke) damageBuilding(s, b, 1e6);
      else removeBuilding(s, b);
      f.look(s, now);
      assert.deepEqual(f.gone.map((g) => [g.id, g.broke]), [[b.id, broke]], kind);
      assert.equal(f.cues[0]!.id, broke ? 'collapse' : 'knockDown');
      f.look(s, after(COLLAPSE + 1));
      assert.equal(f.falls.length, 0);
    }
  }
});

test('19: the main building falls once, when the town is lost', () => {
  const s = bare(), f = new Falling(), keep = s.buildings.find((b) => b.kind === 'keep')!;
  f.look(s, now);
  damageBuilding(s, keep, 1e6);
  f.look(s, now);
  assert.equal(f.gone.length, 1);
  f.look(s, now);
  assert.equal(f.gone.length, 0);
  const opened = new Falling();
  opened.look(s, now);
  opened.look(s, now);
  assert.equal(opened.falls.length, 0, 'a lost town that is opened has fallen long ago');
});

test('19: roads drop and are taken up, but a gate over a road is not a road lost, nor a wall it replaces a wall lost', () => {
  const s = bare(), f = new Falling();
  f.look(s, now);
  layRoad(s, [[X, Y], [X + 1, Y], [X + 2, Y]]);
  f.look(s, now);
  assert.ok(f.stones.length >= 3 && f.stones.every((e) => !e.up));
  assert.deepEqual(f.cues.map((c) => c.id), ['gravel']);
  f.look(s, after(2));
  addBuilding(s, 'gate', X + 1, Y);
  f.look(s, now);
  assert.ok(!f.cues.some((c) => c.id === 'gravelUp'));
  removeRoad(s, tileIndex(X, Y));
  f.look(s, now);
  assert.ok(f.stones.some((e) => e.up) && f.cues.some((c) => c.id === 'gravelUp'));
  const w = addBuilding(s, 'wall', X, Y + 5);
  f.look(s, now);
  removeBuilding(s, w);
  addBuilding(s, 'gate', X, Y + 5);
  f.look(s, now);
  assert.equal(f.gone.length, 0);
});

test('19: a site that waits only puffs; paused, the player’s own clicks play on and the rest stands still', () => {
  const s = Object.assign(bare(), { wood: 0, stone: 0 }), f = new Falling();
  f.look(s, now);
  applyCommands(s, [{ t: 'build', kind: 'house', x: X, y: Y }]);
  assert.equal(s.waiting.length, 1);
  f.look(s, now);
  assert.equal(f.drops.length, 0);
  assert.ok(f.puffs.length > 0 && f.cues[0]!.gain! < 0.5);
  addBuilding(s, 'well', X + 8, Y);
  f.look(s, now);
  addBuilding(s, 'well', X + 12, Y);
  const still = { dt: 0.1, paused: true, speed: 3 };
  f.look(s, still);
  f.look(s, still);
  assert.deepEqual(f.drops.map((d) => +d.age.toFixed(2)), [0, 0.1]);
});

/** Is any of a falling tree's trunk over a building or a road, `t` seconds in? (Its foot is still being pushed off for the first half second.) */
const over = (s: SimState, t: TreeFall): boolean => {
  if (t.upright) return false;
  const roads = new Set(s.roads);
  for (let d = 0; d <= t.h * t.shrink; d += 0.2) {
    const i = tileIndex(tileOfMetres(t.x + t.dx * (t.shift + d)), tileOfMetres(t.z + t.dz * (t.shift + d)));
    if (s.grid[i] || roads.has(i)) return true;
  }
  return false;
};

test('19: hundreds of trees, cut by men and cleared for buildings and roads: none falls through a building', () => {
  let cut = 0, cleared = 0, whole = 0;
  for (const seed of [1, 2, 3]) {
    const s = testTown(seed), f = new Falling();
    f.look(s, now);
    const standing = (): number[] => s.nodes.flatMap((n, k) => (n.kind === 'tree' && n.left > 0 && !n.sap ? [k] : []));
    // Those nearest the town first: they have the least room.
    const keep = s.buildings[0]!, far = (k: number): number => { const p = treePos(s.nodes[k]!); return Math.hypot(p.x - keep.x * TILE, p.z - keep.y * TILE); };
    const near = standing().sort((a, b) => far(a) - far(b));
    // Houses packed in among them, so many a tree stands in a gap.
    for (const k of near.slice(0, 120).filter((_, i) => i % 6 === 0)) {
      const n = s.nodes[k]!, x = n.t % GRID, y = (n.t - x) / GRID;
      applyCommands(s, [{ t: 'build', kind: 'house', x, y }]);
      s.wood = s.stone = 5000;
    }
    layRoad(s, near.slice(120, 126).map((k) => [s.nodes[k]!.t % GRID, Math.floor(s.nodes[k]!.t / GRID)] as const).filter(([x, y]) => !s.grid[tileIndex(x, y)]));
    f.look(s, now);
    cleared += f.trees.length;
    for (const t of f.trees) assert.ok(!over(s, t), `cleared tree ${t.k}`);
    for (const k of near.slice(0, 260)) {
      if (s.nodes[k]!.left <= 0) continue;
      fell(s, k, 1e6);
      f.trees = [];
      f.look(s, now);
      assert.equal(f.trees.length, 1);
      const t = f.trees[0]!;
      assert.ok(!over(s, t), `tree ${k}`);
      cut++;
      if (t.shrink === 1 && !t.upright) whole++;
    }
  }
  assert.ok(cut > 400 && cleared > 10, `${cut} cut, ${cleared} cleared`);
  assert.ok(whole > cut * 0.6, `${whole} of ${cut} had room for all of them`);
});

test('19: a tree falls away from the man who cut it, lies, and sinks', () => {
  const free = layDown(() => false, 0, 0, 0, 1, 8, 2);
  assert.ok(Math.abs(free.dx) < 1e-9 && free.dz > 0.99 && free.len === 8);
  const t: TreeFall = { k: 0, x: 10, z: 10, dx: 1, dz: 0, shift: 0, shrink: 1, upright: false, lies: LIES, h: 8, landed: false, age: 0, own: false };
  const at = new THREE.Matrix4().setPosition(10, 5, 10), m = new THREE.Matrix4(), tip = (age: number): THREE.Vector3 => new THREE.Vector3(0, 8, 0).applyMatrix4(treeMatrix({ ...t, age }, at, 0, 5, m));
  assert.ok(tip(0).distanceTo(new THREE.Vector3(10, 13, 10)) < 1e-6);
  const down = tip(TIP + 1);
  assert.ok(down.x > 17.8 && Math.abs(down.y - 5) < 0.6 && Math.abs(down.z - 10) < 1e-6, `${down.toArray()}`);
  assert.ok(tip(TIP + LIES + SINKS).y < 3);
  assert.ok(tipped(TIP * 0.5) < 0.25, 'slowly at first');
});

test('19: a town drawn and heard through a raid keeps the same state as one that is not', () => {
  const s = testTown(1), quiet = testTown(1), f = new Falling(), scene = new THREE.Scene(), town = createTownView(scene);
  const view = createFallingView(scene, () => 0, (m) => town.geometryOf(m), () => null);
  let fell_ = 0;
  for (let i = 0; i < 400; i++) {
    const c = i === 5 ? [{ t: 'raid' as const, size: 8 }] : i % 40 === 20 ? [{ t: 'demolish' as const, x: s.buildings.at(-1)!.x, y: s.buildings.at(-1)!.y }] : [];
    step(s, c); step(quiet, c);
    f.look(s, { dt: 1 / TICK_HZ, paused: false, speed: 1 });
    town.setLifts(f.lifts);
    const pieces = f.gone.length ? town.piecesOf(new Set(f.gone.map((g) => g.id))) : [];
    if (i > 0 && f.gone.length) assert.ok(pieces.length > 0, 'it is drawn falling as it stood');
    fell_ += f.gone.length;
    view.update(f, pieces, false);
    town.update(s, 1, i / TICK_HZ, 1 / TICK_HZ);
  }
  assert.ok(fell_ > 5);
  assert.equal(hashState(s), hashState(quiet));
});

test('19: a building breaks into its parts: every corner of a part has the same middle', () => {
  for (const m of ['house0', 'keep', 'towerStone', 'gate'] as ModelName[]) {
    if (!MODELS[m]) continue;
    const g = modelGeometry(MODELS[m].parts, 'smooth'), bits = bitsOf(g), ends = g.userData.ends as Uint32Array;
    assert.equal(ends.at(-1)! * 3, g.getAttribute('position').count, m);
    for (let i = 0; i < bits.count; i += 3) assert.ok(bits.getX(i) === bits.getX(i + 1) && bits.getY(i) === bits.getY(i + 2), m);
  }
});
