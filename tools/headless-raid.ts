// Runs the scripted test town through one raid per seed, headless, and
// prints what happened. Usage: node tools/headless-raid.ts [seeds=20] [size=12]
//   [--night] (wait for night before the raid) [--lit] (7i: a torch on every 4th wall tile of the ring)
//   [--braziers] (7i: a brazier on each tower and on every 10th wall tile of the ring)

import { TICK_HZ } from '../src/sim/config.ts';
import { isNight } from '../src/sim/clock.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { RING, testTown } from '../src/sim/town.ts';

const args = process.argv.slice(2);
const nums = args.filter((a) => !a.startsWith('--')).map(Number);
const seeds = nums[0] ?? 20;
const size = nums[1] ?? 12;
const night = args.includes('--night');
const lit = args.includes('--lit');
const braziers = args.includes('--braziers');
const LIMIT = 240 * TICK_HZ;

export interface RaidResult {
  seed: number;
  edge: number;
  night: boolean;
  wallsHit: number;
  wallDamage: number;
  wallsLost: number;
  killed: number;
  keepHp: number;
  seconds: number;
  outcome: string;
  hash: string;
}

export function runRaid(seed: number, raidSize: number, atNight: boolean, withTorches = false, withBraziers = false): RaidResult {
  const s = testTown(seed);
  // 7i: torches round the ring, every 4th wall tile (paid in wood like a player would).
  if (withTorches) {
    const ring = s.buildings.filter((b) => b.kind === 'wall').sort((a, b) => a.id - b.id);
    s.wood += ring.length;
    step(s, ring.filter((_, i) => i % 4 === 0).map((b) => ({ t: 'torch' as const, x: b.x, y: b.y, on: true })));
  }
  // 7i: braziers on the towers and every 10th ring wall (paid like a player would).
  if (withBraziers) {
    const ring = s.buildings.filter((b) => b.kind === 'wall').sort((a, b) => a.id - b.id);
    const spots = [...s.buildings.filter((b) => b.kind === 'tower'), ...ring.filter((_, i) => i % 10 === 5)];
    s.wood += spots.length * 6;
    s.stone += spots.length * 4;
    step(s, spots.map((b) => ({ t: 'brazier' as const, x: b.x, y: b.y, on: true })));
  }
  // The tool runs its own raid: the schedule's raids never start.
  s.nextRaid = 1e6;
  // Let the town settle, then wait for night if asked.
  for (let i = 0; i < 5 * TICK_HZ; i++) step(s);
  if (atNight) while (!isNight(s.tick)) step(s);
  const before = new Map(s.buildings.map((b) => [b.id, b.hp]));
  const walls = s.buildings.filter((b) => b.kind === 'wall' || b.kind === 'gate').map((b) => b.id);
  step(s, [{ t: 'raid', size: raidSize }]);
  const raid = s.raids[s.raids.length - 1]!;
  const start = s.tick;
  while (!raid.done && s.outcome === 'playing' && s.tick - start < LIMIT) step(s);
  let wallsHit = 0;
  let wallDamage = 0;
  let wallsLost = 0;
  for (const id of walls) {
    const b = s.buildings.find((o) => o.id === id);
    const hp0 = before.get(id)!;
    if (!b) {
      wallsLost++;
      wallsHit++;
      wallDamage += hp0;
    } else if (b.hp < hp0) {
      wallsHit++;
      wallDamage += hp0 - b.hp;
    }
  }
  const keep = s.buildings.find((b) => b.kind === 'keep');
  return {
    seed, edge: raid.edge, night: raid.night, wallsHit, wallDamage, wallsLost,
    killed: raid.size - raid.alive, keepHp: keep ? keep.hp : 0,
    seconds: Math.round((s.tick - start) / TICK_HZ),
    outcome: s.outcome === 'lost' ? 'keep fell' : raid.done ? 'survived' : 'timeout',
    hash: hashState(s),
  };
}

if (import.meta.main) {
  const EDGE = ['N', 'E', 'S', 'W'];
  console.log(`Test town (ring ${RING.min}..${RING.max}, 2 towers), raid of ${size}, ${night ? 'night' : 'day'}${lit ? ', torches on the ring' : ''}${braziers ? ', braziers on the towers and ring' : ''}, ${seeds} seeds`);
  console.log('seed edge time  wallsHit dmg  lost killed keepHp secs outcome   hash');
  const rows: RaidResult[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const r = runRaid(seed, size, night, lit, braziers);
    rows.push(r);
    console.log(
      `${String(seed).padStart(4)} ${EDGE[r.edge]!.padEnd(4)} ${(r.night ? 'night' : 'day').padEnd(5)} ${String(r.wallsHit).padStart(8)} ${String(r.wallDamage).padStart(4)} ${String(r.wallsLost).padStart(5)} ${String(r.killed).padStart(6)} ${String(r.keepHp).padStart(6)} ${String(r.seconds).padStart(4)} ${r.outcome.padEnd(9)} ${r.hash}`,
    );
  }
  const avg = (f: (r: RaidResult) => number): string => (rows.reduce((a, r) => a + f(r), 0) / rows.length).toFixed(1);
  console.log(`avg: wallsHit ${avg((r) => r.wallsHit)}, wall damage ${avg((r) => r.wallDamage)}, walls lost ${avg((r) => r.wallsLost)}, killed ${avg((r) => r.killed)}/${size}, keep hp ${avg((r) => r.keepHp)}, ${avg((r) => r.seconds)} s`);
  console.log(`seeds where raiders damaged a wall: ${rows.filter((r) => r.wallsHit > 0).length}/${rows.length}; where archers killed some: ${rows.filter((r) => r.killed > 0).length}/${rows.length}`);
}
