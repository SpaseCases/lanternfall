// Runs the scripted test town through one raid per seed, headless, and
// prints what happened. Usage: node tools/headless-raid.ts [seeds=20] [size=12]
//   [--night] (wait for night before the raid) [--lit] (7i: a torch on every 4th wall tile of the ring)
//   [--stone] (7n: the same ring in stone, a stair tower and an engine tower in its north and south walls,
//   engine towers in the east and west ones and on two corners, 12 more villagers; `--engines=2b1c` on that
//   town: how many of the 4 in the walls carry a ballista and of the 2 on corners a catapult) [--rams=n]
//   [--twice] (7p: two raids on one town, a day apart, with a builder's hut and without)
//   [--weather=storm|blizzard|rain] (9h: held through the raid)
//   [--braziers] (7i: a brazier on each tower and on every 10th wall tile of the ring)

import { DAY_TICKS, TICK_HZ } from '../src/sim/config.ts';
import { isNight } from '../src/sim/clock.ts';
import { finishAll } from '../src/sim/economy.ts';
import { buildingAt } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import type { SimState, Weather } from '../src/sim/types.ts';
import { addBuilding, addVillager } from '../src/sim/state.ts';
import { RING, testTown } from '../src/sim/town.ts';

const args = process.argv.slice(2);
const nums = args.filter((a) => !a.startsWith('--')).map(Number);
const seeds = nums[0] ?? 20;
const size = nums[1] ?? 12;
const night = args.includes('--night');
const lit = args.includes('--lit');
const braziers = args.includes('--braziers');
const rams = Number(args.find((a) => a.startsWith('--rams='))?.slice(7) ?? 0);
const engines = args.find((a) => a.startsWith('--engines='))?.slice(10) ?? '0b0c';
const stone = args.includes('--stone') || engines !== '0b0c';
const weather = (args.find((a) => a.startsWith('--weather='))?.slice(10) ?? null) as Weather | null;
const LIMIT = 240 * TICK_HZ;

/** 7n: the test town with its ring in stone, small towers near its corners, a stair tower north and south, and six engine towers. */
function stoneTown(seed: number, engines: string): SimState {
  const [, balls, cats] = (/^(\d)b(\d)c$/.exec(engines) ?? ['', '0', '0']).map(Number) as [number, number, number];
  const s = testTown(seed);
  s.wood = s.stone = 5000;
  s.iron = 500;
  s.veg = 5000;
  const { min, max } = RING;
  const at = Math.floor((min + max) / 2);
  for (const b of s.buildings.filter((o) => o.kind === 'wall' || o.kind === 'gate')) step(s, [{ t: 'upgrade', x: b.x, y: b.y }]);
  finishAll(s);
  const stairs = [[at - 3, min], [at + 3, max - 1]] as const;
  const small = [[min, min + 4], [max, max - 4], [max, min + 4], [min, max - 4]] as const;
  const wide = [[at + 3, min], [at - 3, max - 1], [min, at + 2], [max - 1, at - 3]] as const;
  const corners = [[min, min], [max - 1, max - 1]] as const;
  step(s, [...[...wide, ...corners].map(([x, y]) => ({ t: 'build' as const, kind: 'enginetower' as const, x, y })), ...stairs.map(([x, y]) => ({ t: 'build' as const, kind: 'stairtower' as const, x, y })), ...small.map(([x, y]) => ({ t: 'build' as const, kind: 'tower' as const, x, y }))]);
  finishAll(s);
  for (let i = 0; i < 12; i++) addVillager(s);
  step(s, wide.slice(0, balls).map(([x, y]) => ({ t: 'engine' as const, kind: 'ballista' as const, x, y })));
  step(s, corners.slice(0, cats).map(([x, y]) => ({ t: 'engine' as const, kind: 'catapult' as const, x, y })));
  const got = s.buildings.filter((b) => b.engine).length;
  if (got !== balls + cats || stairs.some(([x, y]) => buildingAt(s, x, y)?.kind !== 'stairtower') || [...wide, ...corners].some(([x, y]) => buildingAt(s, x, y)?.kind !== 'enginetower')) throw new Error(`stone town ${seed}: ${got} engines of ${engines}: ${s.events.at(-1)?.msg}`);
  return s;
}

export interface RaidResult {
  shots: number;
  keepLost: boolean;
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

export function runRaid(seed: number, raidSize: number, atNight: boolean, withTorches = false, withBraziers = false, stoneRing = false, withEngines = '0b0c', withRams = 0, weather: Weather | null = null): RaidResult {
  const s = stoneRing ? stoneTown(seed, withEngines) : testTown(seed);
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
  s.weather = weather; // 9h
  // Let the town settle, then wait for night if asked.
  for (let i = 0; i < 5 * TICK_HZ; i++) step(s);
  if (atNight) while (!isNight(s.tick)) step(s);
  const before = new Map(s.buildings.map((b) => [b.id, b.hp]));
  const walls = s.buildings.filter((b) => b.kind === 'wall' || b.kind === 'gate' || (stoneRing && (b.kind === 'tower' || b.kind === 'stairtower'))).map((b) => b.id);
  step(s, [withRams ? { t: 'raid', size: raidSize, rams: withRams } : { t: 'raid', size: raidSize }]);
  const raid = s.raids[s.raids.length - 1]!;
  const start = s.tick;
  const fired = new Map<number, number>();
  let shots = 0;
  while (!raid.done && s.outcome === 'playing' && s.tick - start < LIMIT) {
    step(s);
    for (const b of s.buildings) if (b.engine?.shot === s.tick - 1 || b.engine?.shot === s.tick) if (fired.get(b.id) !== b.engine.shot) {
      fired.set(b.id, b.engine.shot);
      shots++;
    }
  }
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
    shots, keepLost: s.outcome === 'lost',
    seed, edge: raid.edge, night: raid.night, wallsHit, wallDamage, wallsLost,
    killed: raid.size - raid.alive, keepHp: keep ? keep.hp : 0,
    seconds: Math.round((s.tick - start) / TICK_HZ),
    outcome: s.outcome === 'lost' ? 'keep fell' : raid.done ? 'survived' : 'timeout',
    hash: hashState(s),
  };
}

/** 7p: raid, a day to mend in, the same raid again. What the defences are worth (hp) and the gaps in them each time. */
function runTwice(seed: number, hut: boolean): string {
  const s = stone ? stoneTown(seed, engines) : testTown(seed);
  s.nextRaid = 1e6;
  s.wood = s.stone = 300;
  if (hut) addBuilding(s, 'builder', RING.min + 3, RING.max - 5, true);
  const kinds = new Set(['wall', 'gate', 'tower', 'stairtower', 'enginetower']);
  const hp = (): number => Math.round(s.buildings.reduce((a, b) => a + (kinds.has(b.kind) && b.work === 0 ? b.hp : 0), 0));
  const out: string[] = [`${hp()}`];
  const lost = (): boolean => s.outcome === 'lost';
  for (let k = 0; k < 2 && !lost(); k++) {
    step(s, [{ t: 'raid', size, rams, edge: 0 }]);
    const raid = s.raids[s.raids.length - 1]!;
    const start = s.tick;
    while (!raid.done && !lost() && s.tick - start < LIMIT) step(s);
    out.push(`raid ${k + 1} ${lost() ? 'keep fell' : raid.done ? 'beaten' : 'not over'}: ${hp()}, ${s.ruins.length} down`);
    for (let i = 0; i < DAY_TICKS && !lost(); i++) step(s);
    out.push(`a day on: ${hp()}, ${s.ruins.length} down`);
  }
  return `seed ${seed} ${hut ? 'hut   ' : 'no hut'} ${out.join(' | ')} | mended with ${s.stats.repairWood} wood ${s.stats.repairStone} stone, ${s.stats.rebuilt} put up again`;
}

if (import.meta.main && args.includes('--twice')) {
  for (let seed = 1; seed <= seeds; seed++) for (const hut of [true, false]) console.log(runTwice(seed, hut));
} else if (import.meta.main) {
  const EDGE = ['N', 'E', 'S', 'W'];
  console.log(`Test town (ring ${RING.min}..${RING.max}, 2 towers), raid of ${size}, ${night ? 'night' : 'day'}${lit ? ', torches on the ring' : ''}${braziers ? ', braziers on the towers and ring' : ''}, ${seeds} seeds`);
  if (stone) console.log(`7n: stone ring, 2 stair towers, 4 + 2 small towers, 6 engine towers; engines: ${engines}; rams: ${rams}`);
  console.log('seed edge time  wallsHit dmg  lost killed keepHp secs outcome   hash');
  const rows: RaidResult[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const r = runRaid(seed, size, night, lit, braziers, stone, engines, rams, weather);
    rows.push(r);
    if (!args.includes('--quiet')) console.log(
      `${String(seed).padStart(4)} ${EDGE[r.edge]!.padEnd(4)} ${(r.night ? 'night' : 'day').padEnd(5)} ${String(r.wallsHit).padStart(8)} ${String(r.wallDamage).padStart(4)} ${String(r.wallsLost).padStart(5)} ${String(r.killed).padStart(6)} ${String(r.keepHp).padStart(6)} ${String(r.seconds).padStart(4)} ${r.outcome.padEnd(9)} ${r.hash}`,
    );
  }
  const avg = (f: (r: RaidResult) => number): string => (rows.reduce((a, r) => a + f(r), 0) / rows.length).toFixed(1);
  console.log(`avg: wallsHit ${avg((r) => r.wallsHit)}, wall damage ${avg((r) => r.wallDamage)}, walls lost ${avg((r) => r.wallsLost)}, killed ${avg((r) => r.killed)}/${size}, keep hp ${avg((r) => r.keepHp)}, ${avg((r) => r.seconds)} s`);
  if (stone) console.log(`engine shots ${avg((r) => r.shots)}; keep fell on ${rows.filter((r) => r.keepLost).length}/${rows.length}; not over in time on ${rows.filter((r) => r.outcome === 'timeout').length}`);
  console.log(`seeds where raiders damaged a wall: ${rows.filter((r) => r.wallsHit > 0).length}/${rows.length}; where archers killed some: ${rows.filter((r) => r.killed > 0).length}/${rows.length}`);
}
