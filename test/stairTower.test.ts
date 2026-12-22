// 7m: the stair tower. First its shape alone: a man fits on every way through it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from '../src/sim/stairTower.ts';

test('stair tower: a man fits on every way through it, for every door and doorway', () => {
  const open = [1, 2, 3, 4, 5, 6];
  let routes = 0;
  let headroom = Infinity;
  for (const door of open) {
    for (const w of open) {
      if (w === door) continue;
      const solids = [...T.wallsOf(door, open.filter((k) => k !== door)), ...T.RAILS];
      const ports: T.Port[] = [{ at: 'door', slot: door }, { at: 'walk', slot: w }, ...T.ROOF_POSTS.map(([x, z]) => ({ at: 'roof' as const, x, z }))];
      for (const a of ports) {
        for (const b of ports) {
          if (a === b) continue;
          routes++;
          const r = T.route(a, b);
          const where = `${JSON.stringify(a)} to ${JSON.stringify(b)}`;
          let h = r[0]![2];
          for (let i = 1; i < r.length; i++) {
            const [x0, z0] = r[i - 1]!;
            const [x1, z1] = r[i]!;
            const long = Math.hypot(x1 - x0, z1 - z0);
            const n = Math.ceil(long / 0.05);
            for (let k = 1; k <= n; k++) {
              const x = x0 + ((x1 - x0) * k) / n;
              const z = z0 + ((z1 - z0) * k) / n;
              const f = T.floorFrom(x, z, h);
              assert.notEqual(f, null, `no floor at ${x.toFixed(2)}, ${z.toFixed(2)}, ${h.toFixed(2)}: ${where}`);
              assert.ok(Math.abs(f! - h) / (long / n) < 1, `a jump at ${x.toFixed(2)}, ${z.toFixed(2)}, ${h.toFixed(2)}: ${where}`);
              h = f!;
              assert.ok(T.clear(solids, x, z, h), `touches stone at ${x.toFixed(2)}, ${z.toFixed(2)}, ${h.toFixed(2)}: ${where}`);
              if (Math.abs(x) < T.IN && Math.abs(z) < T.IN) headroom = Math.min(headroom, T.ceilingOver(x, z, h) - h);
            }
          }
          assert.ok(Math.abs(h - r[r.length - 1]![2]) < 0.11, `ends at ${h}: ${where}`);
        }
      }
    }
  }
  assert.ok(routes > 1500, `${routes} ways`);
  assert.ok(headroom > 1.8, `headroom ${headroom.toFixed(2)} m`);
});
