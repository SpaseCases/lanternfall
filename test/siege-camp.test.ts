// 8a: a siege army stays in its camp, all of it, until the assault.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { step } from '../src/sim/sim.ts';
import { siegeFort } from '../src/sim/town.ts';

test("the Great Siege's whole army makes camp, and nobody storms the town before the assault", () => {
  for (const edge of [0, 1] as const) {
    const s = siegeFort(1);
    step(s, [{ t: 'raid', size: 1, edge, siege: 5 }]);
    const raid = s.raids.at(-1)!;
    for (let n = 0; n < 3000 && raid.phase !== 'gather'; n++) step(s, []);
    assert.equal(raid.phase, 'gather');
    const since = s.tick;
    while (s.tick < since + 1300 && s.outcome === 'playing') step(s, []);
    const men = s.units.filter((u) => u.kind === 'raider' && u.raid === raid.id);
    assert.equal(men.length, 50);
    const astray = men.filter((u) => Math.hypot(u.x - raid.gx, u.z - raid.gz) > 25).length;
    assert.equal(astray, 0, `edge ${edge}: ${astray} men away from the camp`);
  }
});
