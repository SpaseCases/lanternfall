// 7e: the rim check. For each seed, 20 spots on walkable ground in the valley (hashed from the
// seed), sight lines all round at eye level (1.7 m) and from the overhead camera's usual height
// (60 m) and higher (150 m); PASS if none from eye level or 60 m clears the ring of peaks: sees
// low ground behind it (past SIGHT_PAST m out, under SIGHT_LOW m) or the terrain's very end.
// Usage: node tools/rim-check.ts [seeds=1-8] [rays=180]
import { GRID, TILE } from '../src/sim/config.ts';
import { rimSightLines, SIGHT_LOW, SIGHT_PAST, useValley } from '../src/sim/land.ts';
import { walkable } from '../src/sim/landgen.ts';
import { hash2 } from '../src/sim/rng.ts';
import { valleyFor } from '../src/sim/valley.ts';

/** `a-b` or `a,b,c`. */
function seedList(arg: string): number[] {
  const m = /^(\d+)-(\d+)$/.exec(arg);
  if (m) return Array.from({ length: +m[2]! - +m[1]! + 1 }, (_, i) => +m[1]! + i);
  return arg.split(',').map(Number);
}

/** 20 walkable spots in seed's valley, spread out (the first is the keep). */
export function rimSpots(seed: number, n = 20): Array<[number, number]> {
  const v = valleyFor(seed);
  const out: Array<[number, number]> = [[(GRID / 2) * TILE, (GRID / 2) * TILE]];
  for (let i = 0; out.length < n && i < 5000; i++) {
    const t = Math.floor(hash2(seed, 8801 + i) * GRID * GRID);
    if (!walkable(v, t)) continue;
    out.push([((t % GRID) + 0.5) * TILE, (Math.floor(t / GRID) + 0.5) * TILE]);
  }
  return out;
}

export function rimCheck(seed: number, rays = 180): Record<string, number> {
  useValley(valleyFor(seed));
  const spots = rimSpots(seed);
  const res: Record<string, number> = {};
  for (const eye of [1.7, 60, 150]) res[`${eye} m`] = rimSightLines(spots.map(([x, z]) => [x, z, eye]), rays).length;
  return res;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const seeds = seedList(process.argv[2] ?? '1-8');
  const rays = Number(process.argv[3] ?? 180);
  let bad = 0;
  for (const seed of seeds) {
    const t0 = performance.now();
    const r = rimCheck(seed, rays);
    const fail = r['1.7 m']! + r['60 m']! > 0;
    if (fail) bad++;
    console.log(`seed ${seed}: open sight lines (of ${20 * rays} each) ${Object.entries(r).map(([k, n]) => `${k} ${n}`).join(', ')}  ${fail ? 'FAIL' : 'ok'}  ${Math.round(performance.now() - t0)} ms`);
  }
  console.log(bad ? `${bad} seeds see past the rim (eye level or 60 m).` : `PASS: no sight line from eye level or 60 m clears the rim (low ground under ${SIGHT_LOW} m past ${SIGHT_PAST} m out, or the terrain's end).`);
}
