// 7e: the rim check. For each seed, 20 spots on walkable ground in the valley (hashed from the
// seed), sight lines all round at eye level (1.7 m) and from the overhead camera's usual height
// (60 m) and higher (150 m, 250 m); and from the mouth of each mountain pass (eye level and 60 m,
// on the edge in front of it and 30 m to each side), looking all round, so straight up the pass
// too. PASS if none from eye level, 60 m or a pass clears the ring of peaks: sees low ground
// behind it (past SIGHT_PAST m out, under SIGHT_LOW m) or the terrain's very end.
// --camera: the overhead camera at every zoom up to MAX_DIST, at every tilt it may take, panned
// as far as it may go (each edge's middle and each corner), turned all round on a 16:9 screen:
// from wherever it is above the mountain tops (90 m up), how far past the mountain ridge its top
// edge and corners meet the ground; FAIL past the ridge (owner: "you can't zoom out to see
// outside the mountain border"). Lower down the sight lines above hold it.
// Usage: node tools/rim-check.ts [seeds=1-8] [rays=180] [--camera]
import { GRID, TILE } from '../src/sim/config.ts';
import { MAX_DIST, minPitchFor, panInsetFor } from '../src/game/cameraLimits.ts';
import { crestAt, edgeDistance, rimSightLines, ringPasses, SIGHT_LOW, SIGHT_PAST, TERRAIN_REACH, terrainHeight, useValley } from '../src/sim/land.ts';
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
  const v = valleyFor(seed);
  useValley(v);
  const spots = rimSpots(seed);
  const res: Record<string, number> = {};
  for (const eye of [1.7, 60, 150, 250]) res[`${eye} m`] = rimSightLines(spots.map(([x, z]) => [x, z, eye]), rays).length;
  const mouths: Array<[number, number, number]> = [];
  for (const p of ringPasses(v)) {
    for (const side of [-30, 0, 30]) {
      for (const eye of [1.7, 60]) mouths.push([p.ex - p.nx * 4 - p.nz * side, p.ez - p.nz * 4 + p.nx * side, eye]);
    }
  }
  res.passes = rimSightLines(mouths, rays).length;
  res.passCount = ringPasses(v).length;
  return res;
}

/** Camera heights (m) from which the strict test applies: above the mountain tops, looking down over them. */
export const ABOVE_RIDGE = 90;

/**
 * How far past the mountain ridge (m; negative: short of it) the overhead camera's view meets the
 * ground at worst, over zooms, tilts, pans and turns, from wherever the camera is above the
 * mountain tops (ABOVE_RIDGE); and where. Lower than that the mountains frame the view from below,
 * as from the ground, and the sight lines above hold it.
 */
export function cameraCheck(seed: number, step = 10): { over: number; at: string } {
  useValley(valleyFor(seed));
  const SPAN = GRID * TILE;
  const vh = Math.tan((25 * Math.PI) / 180);
  const asp = 16 / 9;
  let over = -Infinity;
  let at = '';
  for (let D = 20; D <= MAX_DIST; D += step) {
    const p0 = minPitchFor(D);
    const m = panInsetFor(D);
    for (let k = 0; k <= 4; k++) {
      const p = p0 + ((1.45 - p0) * k) / 4;
      if (D * Math.sin(p) < ABOVE_RIDGE) continue;
      for (const [tx, tz] of [[SPAN / 2, m], [m, m], [SPAN - m, SPAN / 2], [SPAN / 2, SPAN - m], [SPAN - m, SPAN - m], [m, SPAN / 2], [SPAN - m, m], [m, SPAN - m]] as const) {
        for (let yd = 0; yd < 360; yd += 15) {
          const yaw = (yd * Math.PI) / 180;
          const f = [Math.sin(yaw) * Math.cos(p), -Math.sin(p), -Math.cos(yaw) * Math.cos(p)];
          const r = [Math.cos(yaw), 0, Math.sin(yaw)];
          const u = [Math.sin(yaw) * Math.sin(p), Math.cos(p), -Math.cos(yaw) * Math.sin(p)];
          const c = [tx - f[0]! * D, terrainHeight(tx, tz) - f[1]! * D, tz - f[2]! * D];
          for (const sx of [-1, 0, 1]) {
            const d = [0, 1, 2].map((i) => f[i]! + r[i]! * sx * vh * asp + u[i]! * vh);
            const l = Math.hypot(d[0]!, d[1]!, d[2]!);
            // A view edge that never comes down onto the land sees past everything.
            let o = Infinity;
            for (let t = 0; t < 6000; t += 5) {
              const x = c[0]! + (d[0]! / l) * t;
              const y = c[1]! + (d[1]! / l) * t;
              const z = c[2]! + (d[2]! / l) * t;
              if (Math.max(-x, x - SPAN, -z, z - SPAN) > TERRAIN_REACH + 50) break;
              if (y < terrainHeight(x, z)) {
                o = edgeDistance(x, z) - crestAt(x, z);
                break;
              }
            }
            if (o > over) {
              over = o;
              at = `zoom ${D} m, tilt ${p.toFixed(2)}, looking at ${Math.round(tx)},${Math.round(tz)}, turned ${yd}°`;
            }
          }
        }
      }
    }
  }
  return { over, at };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const seeds = seedList(pos[0] ?? '1-8');
  const rays = Number(pos[1] ?? 180);
  if (process.argv.includes('--camera')) {
    let worst = -Infinity;
    for (const seed of seeds) {
      const r = cameraCheck(seed);
      worst = Math.max(worst, r.over);
      const o = Number.isFinite(r.over) ? `${Math.abs(Math.round(r.over))} m ${r.over > 0 ? 'past' : 'short of'} the ridge` : 'past everything';
      console.log(`seed ${seed}: from above the mountains, the overhead camera's view reaches at worst ${o} (${r.at})`);
    }
    const ok = worst <= 0;
    console.log(ok ? `PASS: zoomed out (up to ${MAX_DIST} m), the overhead camera never sees past the mountain ridge.` : 'FAIL: the overhead camera sees past the mountain ridge.');
    process.exit(ok ? 0 : 1);
  }

  let bad = 0;
  for (const seed of seeds) {
    const t0 = performance.now();
    const r = rimCheck(seed, rays);
    const fail = r['1.7 m']! + r['60 m']! + r.passes! > 0;
    if (fail) bad++;
    console.log(`seed ${seed}: open sight lines (of ${20 * rays} each; passes ${r.passCount}, ${r.passCount! * 6 * rays} lines) ${Object.entries(r).filter(([k]) => k !== 'passCount').map(([k, n]) => `${k} ${n}`).join(', ')}  ${fail ? 'FAIL' : 'ok'}  ${Math.round(performance.now() - t0)} ms`);
  }
  console.log(bad ? `${bad} seeds see past the rim (eye level, 60 m or a pass).` : `PASS: no sight line from eye level, 60 m or a pass's mouth clears the rim (low ground under ${SIGHT_LOW} m past ${SIGHT_PAST} m out, or the terrain's end).`);
}
