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

// ---- 6d: the drawn land on the sim's heights ----
import { landSurface, useValley } from '../src/sim/land.ts';
import { landFor, CORE, FORD, WATER } from '../src/sim/landgen.ts';

test('6d: the drawn land follows the sim: rivers under water, fords wadeable, peaks high, no seam at the edge', () => {
  for (const seed of [1, 2, 3]) {
    const land = landFor(seed, GRID);
    useValley(land);
    try {
      const s = landSurface()!;
      assert.ok(s, 'a land has a drawn surface');
      let water = 0, under = 0, fords = 0, fordsWet = 0, coreSum = 0, cores = 0;
      for (let t = 0; t < GRID * GRID; t++) {
        const f = land.flags[t]!;
        const x = ((t % GRID) + 0.5) * TILE;
        const z = (Math.floor(t / GRID) + 0.5) * TILE;
        const h = terrainHeight(x, z);
        assert.equal(groundAt(x, z), h, 'units stand on the drawn ground');
        if (f & CORE) {
          coreSum += h;
          cores++;
        }
        if (!(f & WATER)) continue;
        const top = s.water[t]!;
        assert.ok(Number.isFinite(top), `water tile ${t} has a surface`);
        if (f & FORD) {
          fords++;
          // Wadeable: never deep, never a dry hump over the water; most of it clearly under (edges meet the banks).
          assert.ok(h < top + 0.35 && h > top - 0.6, `seed ${seed}: a ford is shallow (${(top - h).toFixed(2)} m)`);
          if (h < top - 0.05) fordsWet++;
        } else {
          water++;
          if (h < top - 0.1) under++;
        }
      }
      assert.ok(fords > 0 && fordsWet / fords > 0.6, `seed ${seed}: fords drawn under the water (${fordsWet}/${fords})`);
      assert.ok(under / water > 0.9, `seed ${seed}: ${under}/${water} river tiles under the surface`);
      // Side session (owner: "dramatic, like the idaho sawtooths"): cores stand 22–28 m on average on seeds 1–3, peaks 86–112 m.
      assert.ok(coreSum / cores > 20, `seed ${seed}: mountain cores stand ${(coreSum / cores).toFixed(1)} m on average`);
      for (let i = 0; i <= 64; i++) {
        const v = (i / 64) * SPAN;
        for (const [a, b] of [[[-0.01, v], [0.01, v]], [[SPAN + 0.01, v], [SPAN - 0.01, v]], [[v, -0.01], [v, 0.01]], [[v, SPAN + 0.01], [v, SPAN - 0.01]]] as const) {
          const d = Math.abs(terrainHeight(a[0], a[1]) - terrainHeight(b[0], b[1]));
          assert.ok(d < 0.2, `seed ${seed}: no step at the valley's edge (${d.toFixed(2)} m at ${a})`);
        }
      }
    } finally {
      useValley(null);
    }
  }
});

test('6d: the drawn land is the same every run', () => {
  useValley(landFor(4, GRID));
  const a = [terrainHeight(101.3, 455.7), terrainHeight(-40, 300), terrainHeight(800, 12)];
  useValley(null);
  useValley(landFor(4, GRID));
  const b = [terrainHeight(101.3, 455.7), terrainHeight(-40, 300), terrainHeight(800, 12)];
  useValley(null);
  assert.deepEqual(a, b);
});

import { cameraCheck, rimCheck } from '../tools/rim-check.ts';
import { TERRAIN_REACH } from '../src/sim/land.ts';

test('7e: mountains close the valley all round: no sight line from eye level or 60 m clears the rim', () => {
  for (const seed of [1, 2]) {
    const r = rimCheck(seed, 48);
    assert.equal(r['1.7 m'], 0, `seed ${seed} eye level`);
    assert.equal(r['60 m'], 0, `seed ${seed} at 60 m`);
    assert.ok(r.passCount! >= 2 && r.passCount! <= 3, `seed ${seed}: 2 or 3 passes`);
    assert.equal(r.passes, 0, `seed ${seed}: nothing seen through a pass`);
  }
});

test('7e: zoomed all the way out, the overhead camera never looks past the drawn land', () => {
  for (const seed of [1, 3]) {
    const r = cameraCheck(seed);
    assert.ok(r.far <= TERRAIN_REACH, `seed ${seed}: ${r.far} m past the edge (${r.at})`);
  }
});
