// Round 5 probe: how much raiders' sim positions zig-zag tick to tick (direction flips) and how
// their per-tick heading changes, walking vs at a wall. Usage: node tools/jitter-probe.ts [seed=1] [size=20]
import { TICK_HZ } from '../src/sim/config.ts';
import { step } from '../src/sim/sim.ts';
import { testTown } from '../src/sim/town.ts';

const [seed = 1, size = 20] = process.argv.slice(2).map(Number);
const s = testTown(seed);
s.nextRaid = 1e6;
for (let i = 0; i < 5 * TICK_HZ; i++) step(s);
step(s, [{ t: 'raid', size }]);
const prev = new Map<number, [number, number, number, number]>();
let n = 0, flips = 0, bigTurn = 0, tiny = 0, slow = 0, sumSpeed = 0, moving = 0, toggles = 0;
const lastMoving = new Map<number, boolean>();
for (let t = 0; t < 60 * TICK_HZ; t++) {
  step(s);
  for (const u of s.units) {
    if (u.kind !== 'raider') continue;
    const p = prev.get(u.id);
    if (p) {
      const dx = u.x - p[0], dz = u.z - p[1];
      const sp = Math.hypot(dx, dz) * TICK_HZ;
      const mv = dx * dx + dz * dz > 1e-6;
      if (lastMoving.has(u.id) && lastMoving.get(u.id) !== mv) toggles++;
      lastMoving.set(u.id, mv);
      if (sp > 0.01) {
        moving++;
        sumSpeed += sp;
        if (sp < 0.6) slow++;
        if (sp < 0.15) tiny++;
        const pdx = p[2], pdz = p[3];
        if (pdx * pdx + pdz * pdz > 1e-8) {
          const a = Math.atan2(dx, dz) - Math.atan2(pdx, pdz);
          const d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
          n++;
          if (d > Math.PI / 2) flips++;
          if (d > Math.PI / 6) bigTurn++;
        }
      }
      prev.set(u.id, [u.x, u.z, dx, dz]);
    } else prev.set(u.id, [u.x, u.z, 0, 0]);
  }
}
console.log({ samples: n, reversals: (flips / n).toFixed(3), turnsOver30deg: (bigTurn / n).toFixed(3), movingTicks: moving, slowUnder0_6: (slow / moving).toFixed(3), tinyUnder0_15: (tiny / moving).toFixed(3), avgSpeed: (sumSpeed / moving).toFixed(2), movingIdleToggles: toggles });
