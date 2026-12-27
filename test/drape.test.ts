// 15: the pools of light on the ground lie on the land (src/render/drape.ts), on slopes and on the banks under buildings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRID, TILE } from '../src/sim/config.ts';
import { useValley } from '../src/sim/land.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { BANK_TOP } from '../src/render/city/plots.ts';
import { groundAt } from '../src/render/city/terrain.ts';
import { drapeOver, groundPatch, landCorners, middleHeight, patchRadius } from '../src/render/drape.ts';
import { POOL_R, POOLS } from '../src/render/nightLights.ts';

const W = GRID + 1;

/** The patch round a light as the shader places it: triangles of [x, y, z] in metres. */
function placed(reach: number, x: number, z: number): number[][][] {
  const h = landCorners();
  const at = groundPatch(reach).getAttribute('position');
  const out: number[][][] = [];
  for (let v = 0; v < at.count; v++) {
    const gx = Math.floor(x / TILE) + at.getX(v), gz = Math.floor(z / TILE) + at.getZ(v);
    const k = Math.floor(gz) * W + Math.floor(gx);
    const y = gx % 1 ? middleHeight(h[k]!, h[k + 1]!, h[k + W]!, h[k + W + 1]!) : h[k]!;
    if (v % 3 === 0) out.push([]);
    out.at(-1)!.push([gx * TILE, y, gz * TILE]);
  }
  return out;
}

test('15: a pool of light lies on the drawn ground everywhere, on slopes too', () => {
  useValley(valleyFor(1));
  drapeOver([]);
  let steep = 0;
  for (const [x, z] of [[497.3, 254.9], [518, 254], [384, 384], [430.1, 233.7], [300.9, 512.2]] as const) {
    for (const tri of placed(2, x, z)) {
      const [a, b, c] = tri as [number[], number[], number[]];
      steep = Math.max(steep, Math.abs(a[1]! - b[1]!));
      for (const [u, v] of [[1 / 3, 1 / 3], [0.1, 0.8], [0.5, 0.45]] as const) {
        const p = [0, 1, 2].map((i) => a[i]! * u + b[i]! * v + c[i]! * (1 - u - v));
        assert.ok(Math.abs(p[1]! - groundAt(p[0]!, p[2]!)) < 0.01, `off the ground by ${p[1]! - groundAt(p[0]!, p[2]!)} at ${p[0]}, ${p[2]}`);
      }
      // Facing up, or it isn't drawn.
      assert.ok((b[2]! - a[2]!) * (c[0]! - a[0]!) - (b[0]! - a[0]!) * (c[2]! - a[2]!) > 0, 'faces up');
    }
  }
  assert.ok(steep > 0.4, 'a real slope was among them');
});

test('15: every kind of light has a patch wide enough for its pool', () => {
  for (const r of Object.values(POOL_R)) assert.ok(POOLS.some((p) => patchRadius(p.reach) >= r), `${r} m`);
});

test('15: a pool climbs onto the bank a building stands on', () => {
  useValley(valleyFor(1));
  const y = groundAt(400, 400) + 1;
  drapeOver([{ x: 401, z: 401, size: 2, y }]);
  const top = placed(2, 401, 401).flat().filter((p) => Math.abs(p[0]! - 401) <= 1 && Math.abs(p[2]! - 401) <= 1);
  assert.ok(top.length > 0 && top.every((p) => Math.abs(p[1]! - y - BANK_TOP) < 1e-4));
  drapeOver([]);
  assert.ok(Math.abs(landCorners()[200 * W + 200]! - groundAt(400, 400)) < 1e-4, 'and down again when it is gone');
});
