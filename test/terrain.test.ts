// M3c terrain: render-only. Round 2: the valley has gentle relief (knolls, dips, a tilt) that
// buildings sit on with footings, so its slopes must stay gentle and its heights low; the land
// must be the same on every machine (a stateless hash, no Math.random).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRID, TILE } from '../src/sim/config.ts';
import { edgeDistance, FLAT_BAND, forestDensity, groundAt, terrainHeight, valleyRelief } from '../src/render/city/terrain.ts';

const SPAN = GRID * TILE;

test('terrain: the valley rolls gently; every 2x2 site can take a footing', () => {
  let lo = Infinity, hi = -Infinity, maxSlope = 0, worstSpread = 0;
  for (let z = 0; z <= SPAN; z += 1) {
    for (let x = 0; x <= SPAN; x += 1) {
      const h = terrainHeight(x, z);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      maxSlope = Math.max(maxSlope, Math.abs(terrainHeight(x + 1, z) - h), Math.abs(terrainHeight(x, z + 1) - h));
    }
  }
  for (let ty = 0; ty < GRID - 1; ty += 1) {
    for (let tx = 0; tx < GRID - 1; tx += 1) {
      let a = Infinity, b = -Infinity;
      for (let k = 0; k < 9; k++) {
        const h = terrainHeight(tx * TILE + (k % 3) * TILE, ty * TILE + Math.floor(k / 3) * TILE);
        a = Math.min(a, h);
        b = Math.max(b, h);
      }
      worstSpread = Math.max(worstSpread, b - a);
    }
  }
  assert.ok(hi - lo > 2, `the valley isn't a flat plate (${lo.toFixed(2)}..${hi.toFixed(2)} m)`);
  assert.ok(lo > -4 && hi < 6, `valley heights stay low (${lo.toFixed(2)}..${hi.toFixed(2)} m)`);
  assert.ok(maxSlope < 0.35, `slopes stay gentle (max ${maxSlope.toFixed(3)} per m)`);
  assert.ok(worstSpread < 1.5, `worst 2x2 site spans ${worstSpread.toFixed(2)} m`);
});

test('terrain: the band past the valley edge is the valley relief; groundAt matches the land', () => {
  for (let i = 0; i < 400; i++) {
    const a = (i / 400) * Math.PI * 2;
    const x = SPAN / 2 + Math.cos(a) * (SPAN / 2 + FLAT_BAND) * ((i % 5) / 4);
    const z = SPAN / 2 + Math.sin(a) * (SPAN / 2 + FLAT_BAND) * ((i % 5) / 4);
    if (edgeDistance(x, z) <= FLAT_BAND) assert.equal(terrainHeight(x, z), valleyRelief(x, z));
    if (edgeDistance(x, z) === 0) assert.ok(Math.abs(groundAt(x, z) - terrainHeight(x, z)) < 0.05);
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
    assert.ok(h > -5 && h < 115, `height ${h}`);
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

test('terrain: groves reach into the valley but leave the keep clear', () => {
  let wooded = 0, n = 0;
  for (let z = 0; z <= SPAN; z += 2) {
    for (let x = 0; x <= SPAN; x += 2) {
      n++;
      if (forestDensity(x, z) > 0.3) wooded++;
      if (Math.hypot(x - SPAN / 2, z - SPAN / 2) < 16) assert.ok(forestDensity(x, z) < 0.01, 'no woods by the keep');
    }
  }
  assert.ok(wooded / n > 0.1 && wooded / n < 0.7, `valley wooded share ${((wooded / n) * 100).toFixed(0)}%`);
});
