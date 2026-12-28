// Buildings pass, round 2: the moving town. What smokes and moves follows the sim, drawing it
// never changes the sim, and the clip check sees a swinging part or smoke going through a wall.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { clipProblems, smokeProblems } from '../src/dev/clipChecks.ts';
import { hearth } from '../src/render/city/buildingFx.ts';
import { box } from '../src/render/city/kit.ts';
import { cropLook, growingTime, patchesOf, standsOf } from '../src/render/city/crops.ts';
import { billow, hung, puffAt, wave, WINTER_SMOKE } from '../src/render/city/moving.ts';
import { paneShare } from '../src/render/city/townMaterial.ts';
import { createTownView, townLife } from '../src/render/townView.ts';
import { DAY_TICKS, DAYS_PER_SEASON } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { testTown } from '../src/sim/town.ts';

test('working parts run only where somebody is at work, and a house smokes only when lived in', () => {
  const state = testTown(1);
  // 25: the hut has no trees there and stays empty, so watch the quarry's men in the morning, before its few
  // stones are gone; between loads both can be on the road.
  for (let i = 0; i < DAY_TICKS * 0.1 || (i < DAY_TICKS * 0.2 && !townLife(state).busy.size); i++) step(state, []);
  const { busy, lived } = townLife(state);
  assert.ok(busy.size > 0, 'nobody at work in the morning');
  for (const id of busy) assert.ok(state.units.some((u) => u.kind === 'villager' && u.task === 'work' && u.job === id));
  for (const id of lived) assert.ok(state.units.some((u) => u.kind === 'villager' && u.home === id));
  state.units = [];
  const none = townLife(state);
  assert.equal(none.busy.size + none.lived.size, 0);
});

test('drawing the town leaves the sim as it was', () => {
  const state = testTown(1);
  const before = hashState(state);
  const town = createTownView(new THREE.Scene());
  for (let i = 0; i < 5; i++) town.update(state, 0.2, i, 0.3, 19);
  assert.equal(hashState(state), before);
});

test('hearths smoke at meals and all winter, windows go dark through the night', () => {
  assert.equal(hearth(19, false, 0.5), 1);
  assert.equal(hearth(13, false, 0.9), 0);
  assert.ok(hearth(13, true, 0.9) > 0.5);
  assert.ok(paneShare(19) > 0.7 && paneShare(3) < 0.2);
});

test('smoke rises, and waves stay inside their swing', () => {
  assert.ok(puffAt('smoke', 0.9, 0.3, 1).y > puffAt('smoke', 0.1, 0.3, 1).y);
  for (let a = 0; a < 40; a += 0.1) assert.ok(Math.abs(wave(a, true)) <= 1 && Math.abs(wave(a, false)) <= 1);
});

test('clip check: cloth that swings into a wall, and smoke through a roof', () => {
  const cloth = (z: number) => [box(0, 0, 0, 2, 2, 0.3, 0x888888), box(0, 1.9, z - 0.07, 1, 0.05, 0.3, 0x444444), ...hung([box(0, 0.9, z, 0.5, 1, 0.02, 0xaa2222)], 1.9, 1, 0.12)];
  assert.ok(clipProblems(cloth(0.2)).some((p) => p.kind === 'moves'));
  assert.ok(!clipProblems(cloth(0.42)).some((p) => p.kind === 'moves'));
  assert.deepEqual(smokeProblems([box(0, 0, 0, 1, 1, 1, 0x888888)], [{ k: 'smoke', p: [0, 1.05, 0] }]), []);
  assert.ok(smokeProblems([box(0, 2, 0, 3, 0.2, 3, 0x888888)], [{ k: 'smoke', p: [0, 0.5, 0] }]).length > 0);
});

const FULL = 117;
const N = patchesOf(3, 3).length;

test('a field sprouts, stands green, ripens to gold by autumn, is cut row by row and rests in winter', () => {
  const at = (held: number, time: number): string | null => cropLook(held, held, time < 0.5 ? 'spring' : 'summer', time, FULL, N).model;
  assert.equal(at(0, 0.1), null); // nothing sown yet
  assert.equal(at(FULL * 0.1, 0.1), 'cropSprout');
  assert.equal(at(FULL * 0.4, 0.4), 'cropGreen');
  assert.equal(at(FULL * 0.8, 0.7), 'cropGrain');
  // It never shrinks or goes greener as it grows.
  let last = 0;
  for (let t = 0.01; t <= 1; t += 0.01) {
    const l = cropLook(FULL * t, 0, 'summer', t, FULL, N);
    const size = ['cropSprout', 'cropGreen', 'cropGrain'].indexOf(l.model!) * 10 + l.h + l.ripe;
    assert.ok(size >= last - 1e-9, `shrank at ${t}`);
    last = size;
  }
  // A field sown late is ripe with the rest when autumn comes.
  assert.ok(cropLook(FULL * 0.5, 0, 'summer', 1, FULL, N).ripe > 0.99);
  const autumn = (held: number): number => cropLook(held, 100, 'autumn', 1, FULL, N).cut;
  assert.equal(autumn(100), 0);
  assert.ok(autumn(50) > 10 && autumn(50) < N - 10);
  assert.equal(autumn(1), N - 1);
  assert.equal(autumn(0), N);
  // 9b: a wheat field rests as stubble all winter, a vegetable plot bare.
  const rest = standsOf(cropLook(0, 0, 'winter', 1, FULL, N), 1, patchesOf(3, 3));
  assert.ok(rest.length === N && rest.every((s) => s.k === 'cropStubble'));
  assert.deepEqual(standsOf(cropLook(0, 0, 'winter', 1, FULL, N, 'veg'), 1, patchesOf(3, 3)), []);
  assert.ok(standsOf(cropLook(0, 100, 'autumn', 1, FULL, N), 1, patchesOf(3, 3)).every((s) => s.k === 'cropStubble'));
  assert.ok(growingTime(0) < 0.1);
  assert.equal(growingTime(DAY_TICKS * DAYS_PER_SEASON * 2), 1);
});

test('only winter thickens the smoke', () => {
  assert.equal(billow(0.5), 1);
  assert.equal(billow(1), 1);
  assert.ok(billow(WINTER_SMOKE) > 1.2);
});
