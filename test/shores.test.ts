// Nature look, stage 5: the drawn rivers and creeks keep to the sim's water, run only downhill, and nothing stands in them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bankPieces, offWater, shoreDistance } from '../src/render/city/banks.ts';
import { GRID, TILE } from '../src/sim/config.ts';
import { landSurface, terrainHeight, useValley } from '../src/sim/land.ts';
import { CREEK, FORD, landFor, WATER } from '../src/sim/landgen.ts';
import { treePos } from '../src/sim/nodes.ts';
import { createState } from '../src/sim/state.ts';

for (const seed of [1, 4]) {
  test(`shores, seed ${seed}: smooth water on the sim's water, trees and stones clear of it`, () => {
    const v = landFor(seed, GRID);
    useValley(v);
    try {
      const surf = landSurface()!;
      let wrong = 0, wet = 0, dry = 0;
      for (let t = 0; t < GRID * GRID; t++) {
        const d = shoreDistance(surf, ((t % GRID) + 0.5) * TILE, (Math.floor(t / GRID) + 0.5) * TILE);
        if (v.flags[t]! & (WATER | CREEK)) {
          wet++;
          if (d > 0.3) dry++;
        } else if (d < -1) wrong++;
      }
      assert.ok(wrong < 12, `${wrong} dry tiles drawn over a metre into the water`);
      assert.ok(dry / wet < 0.03, `${dry} of ${wet} water tiles drawn dry`);
      for (const st of surf.shores.streams) {
        // A creek the river backs up into may lie level, never climb.
        for (let i = 1; i < st.level.length; i++) assert.ok(st.level[i]! <= st.level[i - 1]! + 1e-3, `a ${st.river ? 'river' : 'creek'} runs uphill at ${i} (${(st.level[i]! - st.level[i - 1]!).toFixed(3)} m)`);
        // Past the valley's edge the river has a bed of its own.
        if (st.exit) {
          const i = st.x.length - 60;
          assert.ok(terrainHeight(st.x[i]!, st.z[i]!) < st.level[i]!, 'the river past the edge lies in its bed');
        }
      }
      for (const n of createState(seed).nodes) {
        if (n.kind !== 'tree') continue;
        const p = treePos(n);
        const [x, z] = offWater(surf, p.x, p.z);
        assert.ok(shoreDistance(surf, x, z) > 0.3, `a tree stands in the water at ${x.toFixed(0)}, ${z.toFixed(0)}`);
        assert.ok(Math.hypot(x - p.x, z - p.z) < 3, 'a tree is drawn far from its tile');
      }
      for (const b of bankPieces(v, surf)) {
        const t = Math.floor(b.z / TILE) * GRID + Math.floor(b.x / TILE);
        assert.ok(shoreDistance(surf, b.x, b.z) < 4, `${b.kind} away from the water`);
        assert.ok(!(b.solid && v.flags[t]! & FORD), 'a stone blocks a ford');
      }
    } finally {
      useValley(null);
    }
  });
}
