// 31: can the general burn an engine and get home? A scripted, careless sortie (straight in from the town's side in the
// dark, E at the nearest engine, straight home at a run) at several moments of the night. No care taken, so a player should do better.
// node tools/sortie-check.ts [seeds=4]     (seconds) A line per siege year: burnt, seen before the fire, home alive, his health left.
import { SIEGE, TICK_HZ, siegeForce } from '../src/sim/config.ts';
import { hourOf } from '../src/sim/clock.ts';
import { GEN_IDLE, generalUnit } from '../src/sim/general.ts';
import { keepOf } from '../src/sim/grid.ts';
import { spawnRaid } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { siegeFort } from '../src/sim/town.ts';
import type { GeneralInput, SimState } from '../src/sim/types.ts';

const seeds = Number(process.argv[2] ?? 4);
const go = (s: SimState, p: Partial<GeneralInput>): void => step(s, [{ t: 'gen', input: { ...GEN_IDLE, ...p } }]);
for (const year of [2, 3, 4]) {
  let tries = 0, burnt = 0, early = 0, home = 0, hp = 0;
  const secs: number[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const base = siegeFort(seed);
    while (Math.abs(hourOf(base.tick) - 12) > 0.05) step(base);
    spawnRaid(base, 1, { siege: year, edge: seed % 4 });
    const r0 = base.raids[0]!;
    r0.until = base.tick + SIEGE.camp;
    while (!r0.camp?.asleep) step(base);
    for (let i = 0; i < 300; i++) step(base);
    for (let wait = 0; wait < 3; wait++) {
      const s = JSON.parse(JSON.stringify(base)) as SimState;
      for (let i = 0; i < wait * 100; i++) step(s);
      const raid = s.raids[0]!;
      const k = keepOf(s)!;
      const [kx, kz] = [(k.x + 1.5) * 2, (k.y + 1.5) * 2];
      step(s, [{ t: 'general', on: true }]);
      const u = generalUnit(s)!;
      const l = Math.hypot(kx - raid.gx, kz - raid.gz);
      const from = [raid.gx + ((kx - raid.gx) / l) * 32, raid.gz + ((kz - raid.gz) / l) * 32] as const;
      [u.x, u.z] = from;
      const e = s.units.filter((o) => o.kind === 'ram').sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z))[0];
      if (!e) continue;
      tries++;
      let t = 0;
      const start = s.tick;
      while (!s.general.burnt && u.hp > 0 && t++ < 25 * TICK_HZ) {
        const [dx, dz] = [e.x - u.x, e.z - u.z];
        const d = Math.hypot(dx, dz);
        const near = d < 2.6;
        go(s, { fx: dx / d, fz: dz / d, mx: near ? 0 : dx / d, mz: near ? 0 : dz / d, held: near });
        if (raid.camp && raid.camp.shout >= 0 && !s.general.kindle && !s.general.burnt) early++;
        if (raid.camp && !raid.camp.asleep) break; // the whole camp is up: he gives up
      }
      if (s.general.burnt) (burnt++, secs.push((s.tick - start) / TICK_HZ));
      for (t = 0; t < 20 * TICK_HZ && u.hp > 0 && Math.hypot(u.x - raid.gx, u.z - raid.gz) < 45; t++) {
        const d = Math.hypot(from[0] - raid.gx, from[1] - raid.gz);
        go(s, { fx: 0, fz: 1, mx: (from[0] - raid.gx) / d, mz: (from[1] - raid.gz) / d, sprint: true, torch: t === 0 && s.general.torch });
      }
      if (u.hp > 0) (home++, (hp += u.hp));
    }
  }
  const f = siegeForce(year);
  console.log(`year ${year} (${f.men} men, ${f.engines.length} engines): ${tries} tries, burnt ${burnt}, away alive ${home} with ${home ? Math.round(hp / home) : 0} of 150 health, ${early ? `${early} ticks seen before he lit it` : 'never seen before he lit it'}, ${secs.length ? (secs.reduce((a, b) => a + b, 0) / secs.length).toFixed(1) : '-'} s to the fire`);
}
