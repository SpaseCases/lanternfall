// 8c: the strongholds' ground on 40 seeds (the warlords' rules are in warlords.test.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRID, HOLD, LORD_IDS } from '../src/sim/config.ts';
import { UNREACHABLE, distAt, landBlocked, tileField } from '../src/sim/field.ts';
import { keepOf, tileIndex } from '../src/sim/grid.ts';
import { campHold, holdsOf } from '../src/sim/holds.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState, Unit } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';

const menIn = (s: SimState, r: number): Unit[] => s.units.filter((u) => u.camp === r && u.hp > 0);

for (const from of [1, 11, 21, 31]) test(`three strongholds on each of seeds ${from} to ${from + 9}: far out, apart, on dry ground, a way in from the town, room inside`, () => {
  for (let seed = from; seed < from + 10; seed++) {
    const s = createState(seed);
    const v = valleyFor(seed);
    const holds = holdsOf(v);
    assert.equal(holds.length, HOLD.count, `seed ${seed}`);
    assert.equal(new Set(holds.map((h) => h.lord)).size, 3, `seed ${seed}: three different lords`);
    const keep = keepOf(s)!;
    const home = tileIndex(keep.x + 1, keep.y + 4);
    for (const h of holds) {
      const at = `seed ${seed}, ${h.lord}`;
      assert.ok(Math.hypot(h.x - v.regions[0]!.hx, h.y - v.regions[0]!.hy) >= HOLD.far, `${at}: far out`);
      for (const o of holds) if (o !== h) assert.ok(Math.hypot(h.x - o.x, h.y - o.y) > 2 * HOLD.clearing + 10, `${at}: apart from ${o.lord}`);
      assert.ok(h.gates.length >= 2, `${at}: ${h.gates.length} openings`);
      assert.ok(h.spots.length >= HOLD.men[1] * 2, `${at}: room for its men`);
      const blocked = landBlocked(s);
      for (const t of h.spots) assert.equal(blocked[t], 0, `${at}: a man's place is open ground`);
      for (const t of h.solid) assert.equal(blocked[t], 1);
      // In through every opening, and not through the stakes.
      const f = tileField(s, tileIndex(h.x, h.y), home);
      assert.ok(distAt(f, home) < UNREACHABLE, `${at}: a way in from the town`);
      for (const g of h.gates) assert.ok(distAt(f, g.out) < (HOLD.ring + 3) * 16, `${at}: an opening leads in (${distAt(f, g.out)})`);
      assert.equal(menIn(s, h.region).length, HOLD.men[0]);
      for (const n of s.nodes) assert.ok((n.t % GRID - h.x) ** 2 + (Math.floor(n.t / GRID) - h.y) ** 2 > HOLD.clearing ** 2, `${at}: no trees in it`);
    }
    // Every camp is somebody's: the nearest stronghold's.
    for (const r of v.regions) assert.equal(campHold(v, r.id) >= 0, r.camp);
  }
});

test('each of the four warlords stays away from some valley', () => {
  const away = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((seed) => LORD_IDS.find((l) => !holdsOf(valleyFor(seed)).some((h) => h.lord === l))));
  assert.equal(away.size, 4);
});
