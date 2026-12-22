// Nobody goes through a tree, a yard prop or a building: the player's general (his push is turned
// aside before the sim gets it) and the villagers as drawn. tools/collision-check.ts walks more towns.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { campCircles, campsOf, pileCircles, pilesOf } from '../src/render/landSolids.ts';
import { createObstacles, type Obstacles, steerGeneral } from '../src/render/motion.ts';
import { GENERAL, TICK_HZ, TILE } from '../src/sim/config.ts';
import { GEN_IDLE } from '../src/sim/general.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import { SLOT_TILE } from '../src/sim/stairs.ts';
import { walksOf } from '../src/sim/walks.ts';
import type { SimState, Unit } from '../src/sim/types.ts';
import { grownTown, watchTown } from '../tools/collision-check.ts';

const R = 0.4; // his body

/** The general out on open grass, and the circles round him: [dx, dz, r] from where he stands. */
function out(circles: number[][]): { s: SimState; u: Unit; go: (mx: number, mz: number, ticks: number) => number; o: Obstacles } {
  const s = createState(1);
  s.nextRaid = NO_RAIDS;
  step(s, [{ t: 'general', on: true }]);
  const u = s.units.find((o) => o.kind === 'general')!;
  const o = createObstacles();
  const at = circles.map(([x, z, r]) => [u.x + x!, u.z + z!, r!]);
  o.setCircles([new Float32Array(at.flat())]);
  o.setBuildings(s);
  const go = (mx: number, mz: number, ticks: number): number => {
    let nearest = Infinity;
    for (let i = 0; i < ticks; i++) {
      step(s, [{ t: 'gen', input: steerGeneral(o, s, u, { ...GEN_IDLE, mx, mz, fz: 1, sprint: true }) }]);
      for (const [x, z, r] of at) nearest = Math.min(nearest, Math.hypot(u.x - x!, u.z - z!) - r!);
    }
    return nearest;
  };
  return { s, u, go, o };
}

test('the general stops at a trunk, slides round one he meets off centre, and walks away freely', () => {
  const a = out([[0, 3, 0.4]]);
  const z = a.u.z;
  assert.ok(a.go(0, 1, 60) > R - 0.03, 'into the trunk');
  assert.ok(a.u.z < z + 3, 'it stopped him');
  const before = a.u.z;
  a.go(0, -1, 5);
  assert.ok(before - a.u.z > (GENERAL.sprint / TICK_HZ) * 4, 'free to walk away');

  const b = out([[0.3, 3, 0.4]]);
  const bz = b.u.z;
  assert.ok(b.go(0, 1, 60) > R - 0.03, 'round it, not through');
  assert.ok(b.u.z > bz + 4.5, 'and past');
});

test('the general does not squeeze between two trunks too close together, or start stuck', () => {
  const a = out([[-0.6, 3, 0.4], [0.6, 3, 0.4]]);
  const z = a.u.z;
  assert.ok(a.go(0, 1, 60) > R - 0.05, 'between them');
  assert.ok(a.u.z < z + 3);
  // A prop put down where he stands lets him out.
  const b = out([[0, -0.2, 0.9]]);
  const bz = b.u.z;
  b.go(0, 1, 20);
  assert.ok(b.u.z > bz + 2, 'out of it');
});

test('rock piles and camps are in the way: the ones being dug only for the general', () => {
  const s = grownTown(3, 12);
  const piles = pilesOf(s);
  assert.ok(piles.length > 10 && pileCircles(piles, false).length + pileCircles(piles, true).length === piles.length * 3);
  assert.ok(s.buildings.some((b) => b.kind === 'quarry') && piles.some((p) => p.dug), 'the quarry digs some');
  assert.equal(campCircles(campsOf(s)).length > 0, campsOf(s).length > 0);
  const { u, go, o } = out([]);
  const z = u.z;
  o.diggings = new Float32Array([u.x, z + 3, 0.7]);
  go(0, 1, 60);
  assert.ok(u.z < z + 3 - 0.7 - R + 0.03, 'stopped at the pile');
});

test('the general cannot walk into a house', () => {
  const { s, u, go } = out([]);
  const h = addBuilding(s, 'house', Math.floor(u.x / TILE), Math.floor(u.z / TILE) + 3, true);
  go(0, 1, 90);
  assert.ok(u.z <= h.y * TILE - R, `he stands at ${u.z}, the house starts at ${h.y * TILE}`);
  assert.ok(u.z > h.y * TILE - R - 0.1, 'right up to it');
  const x = u.x;
  go(0.7, 0.7, 30);
  assert.ok(u.x > x + 2, 'and slides along it');
});

test('shoved right up to a wall, the general still walks along it and off it', () => {
  for (const [mx, mz] of [[1, 0], [0.7, 0.7], [-1, 0], [-0.7, 0.7]] as const) {
    const { s, u, go } = out([]);
    const tx = Math.floor(u.x / TILE), ty = Math.floor(u.z / TILE) + 4;
    for (let i = -6; i <= 6; i++) addBuilding(s, 'house', tx + i * 2, ty, true);
    u.z = ty * TILE - 0.15; // a raider pushed him there
    const x = u.x;
    go(mx, mz, 45);
    assert.ok(Math.abs(u.x - x) > 4, `pushing ${mx}, ${mz} he went ${(u.x - x).toFixed(2)} m along it`);
    go(0, -1, 10);
    assert.ok(u.z < ty * TILE - 1.2, 'and away');
  }
});

test('the general walks in at a stair tower\'s door, and stops a body\'s width off its walls everywhere else', () => {
  // 0 is the middle of the door's opening (1 m wide): past its edges he slides in or stands off the wall.
  for (const off of [-1.3, -1, -0.6, -0.3, 0, 0.3, 0.6, 1, 1.3]) {
    const { s, u, go } = out([]);
    const tx = Math.floor(u.x / TILE), ty = Math.floor(u.z / TILE) + 5;
    const b = addBuilding(s, 'stairtower', tx, ty, true);
    const { door } = walksOf(s).towers[0]!.plan;
    const [dx, dy] = SLOT_TILE[door]!;
    // Before the door, facing it, and off to the side along the wall.
    const [ox, oz] = [dx < 0 ? -1 : dx > 1 ? 1 : 0, dy < 0 ? -1 : dy > 1 ? 1 : 0];
    u.x = (b.x + dx + 0.5) * TILE + ox * 0.6 - oz * off;
    u.z = (b.y + dy + 0.5) * TILE + oz * 0.6 + ox * off;
    const wall = ox ? (b.x + (ox > 0 ? 2 : 0)) * TILE : (b.y + (oz > 0 ? 2 : 0)) * TILE;
    let nearest = Infinity;
    for (let i = 0; i < 60 && u.tw < 0; i++) {
      go(-ox, -oz, 1);
      if (u.tw < 0) nearest = Math.min(nearest, ((ox ? u.x : u.z) - wall) * (ox || oz));
    }
    if (Math.abs(off) < 0.5) assert.equal(u.tw, b.id, `${off} m from the door's middle: in`);
    if (Math.abs(off) > 0.9) assert.ok(u.tw < 0 && nearest > R - 0.03, `${off} m: held ${nearest} off the wall`);
  }
});

test('the general still climbs a tower by its ladder and goes out by a gate', () => {
  const { s, u, go } = out([]);
  const tx = Math.floor(u.x / TILE), ty = Math.floor(u.z / TILE);
  addBuilding(s, 'gate', tx, ty + 2, true);
  addBuilding(s, 'tower', tx, ty + 6, true);
  u.x = (tx + 0.5) * TILE;
  go(0, 1, 60);
  assert.ok(u.z > (ty + 3) * TILE, 'through the gate');
  for (let i = 0; i < 90 && !u.up; i++) go(0, 1, 1);
  assert.ok(u.up, 'up the tower');
});

test('villagers walk round trees, props, lamp posts and buildings', () => {
  const w = watchTown(grownTown(3, 12), 45 * TICK_HZ);
  assert.ok(w.metres > 300, `${w.metres} m walked`);
  assert.deepEqual(w.where, []);
});
