// Buildings pass, round 2: the moving town. What smokes and moves follows the sim, drawing it
// never changes the sim, and the clip check sees a swinging part or smoke going through a wall.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { clipProblems, smokeProblems } from '../src/dev/clipChecks.ts';
import { hearth } from '../src/render/city/buildingFx.ts';
import { box } from '../src/render/city/kit.ts';
import { hung, puffAt, wave } from '../src/render/city/moving.ts';
import { paneShare } from '../src/render/city/townMaterial.ts';
import { createTownView, townLife } from '../src/render/townView.ts';
import { DAY_TICKS } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { testTown } from '../src/sim/town.ts';

test('working parts run only where somebody is at work, and a house smokes only when lived in', () => {
  const state = testTown(1);
  for (let i = 0; i < DAY_TICKS * 0.55; i++) step(state, []);
  const { busy, lived } = townLife(state);
  assert.ok(busy.size > 0, 'nobody at work by midday');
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
