// M3c terrain: render-only, but the valley must stay flat (the town and the sim's grid sit on
// it) and the land must be the same on every machine (a stateless hash, no Math.random).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRID, TILE } from '../src/sim/config.ts';
import { edgeDistance, FLAT_BAND, FLAT_Y, forestDensity, terrainHeight } from '../src/render/city/terrain.ts';

const SPAN = GRID * TILE;

test('terrain: flat across the valley and the band past its edge', () => {
  for (let i = 0; i < 400; i++) {
    const a = (i / 400) * Math.PI * 2;
    // Points inside the valley and just outside it, all round.
    const x = SPAN / 2 + Math.cos(a) * (SPAN / 2 + FLAT_BAND) * ((i % 5) / 4);
    const z = SPAN / 2 + Math.sin(a) * (SPAN / 2 + FLAT_BAND) * ((i % 5) / 4);
    if (edgeDistance(x, z) <= FLAT_BAND) assert.equal(terrainHeight(x, z), FLAT_Y);
  }
});

test('terrain: hills rise with distance, within the planned heights', () => {
  let far = 0;
  let max = -Infinity;
  for (let i = 0; i < 2000; i++) {
    const a = (i / 2000) * Math.PI * 2;
    const x = SPAN / 2 + Math.cos(a) * (SPAN / 2 + 500);
    const z = SPAN / 2 + Math.sin(a) * (SPAN / 2 + 500);
    const h = terrainHeight(x, z);
    assert.ok(h >= FLAT_Y && h < 110, `height ${h}`);
    far += h / 2000;
    max = Math.max(max, h);
  }
  assert.ok(far > 20, `far hills average ${far.toFixed(1)} m`);
  assert.ok(max > 40, `skyline peaks reach ${max.toFixed(1)} m`);
});

test('terrain: same land every run (pure function of x, z)', () => {
  const a = [terrainHeight(-140.5, 77.25), terrainHeight(300, -260), forestDensity(-40, 190)];
  const b = [terrainHeight(-140.5, 77.25), terrainHeight(300, -260), forestDensity(-40, 190)];
  assert.deepEqual(a, b);
});

test('terrain: no woods right at the valley edge', () => {
  for (let x = -2; x <= SPAN + 2; x += 3) {
    assert.ok(forestDensity(x, -2) < 0.05);
    assert.ok(forestDensity(x, SPAN + 2) < 0.05);
  }
});
