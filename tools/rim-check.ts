// 7e: the rim check. For each seed, 20 spots on walkable ground in the valley (hashed from the
// seed), sight lines all round at eye level (1.7 m) and from the overhead camera's usual height
// (60 m) and higher (150 m, 250 m); and from the mouth of each mountain pass (eye level and 60 m,
// on the edge in front of it and 30 m to each side), looking all round, so straight up the pass
// too. PASS if none from eye level, 60 m or a pass clears the ring of peaks: sees low ground
// behind it (past SIGHT_PAST m out, under SIGHT_LOW m) or the terrain's very end.
// --camera: also the overhead camera at every zoom from 150 m to MAX_DIST, at its lowest tilt and
// panned as far as it may go (each edge's middle and each corner), turned all round on a 16:10
// screen: how far past the edge its top edge and corners meet the ground; FAIL past TERRAIN_REACH.
// Zooms where the camera is under 150 m up are left to the sight lines above.
// Usage: node tools/rim-check.ts [seeds=1-8] [rays=180] [--camera]
import { GRID, TILE } from '../src/sim/config.ts';
import { MAX_DIST, minPitchFor, panInsetFor } from '../src/game/cameraLimits.ts';
import { rimSightLines, ringPasses, SIGHT_LOW, SIGHT_PAST, TERRAIN_REACH, terrainHeight, useValley } from '../src/sim/land.ts';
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

/** The furthest (m past the edge) the overhead camera's view reaches the ground, over zooms, pans and turns; where. */
export function cameraCheck(seed: number): { far: number; at: string } {
  useValley(valleyFor(seed));
  const SPAN = GRID * TILE;
  const vh = Math.tan((25 * Math.PI) / 180);
  const asp = 1.6;
  let far = 0;
  let at = '';
  for (let D = 150; D <= MAX_DIST; D += 30) {
    const p = minPitchFor(D);
    const m = panInsetFor(D);
    // Lower than this the ring of mountains hides what's behind it: the rim check's own spots cover it.
    if (D * Math.sin(p) < 150) continue;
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
          // A view edge looking upward sees sky over the mountains from up here only if the land runs out first.
          let hit = Infinity;
          for (let t = 0; t < 5000; t += 6) {
            const x = c[0]! + (d[0]! / l) * t;
            const y = c[1]! + (d[1]! / l) * t;
            const z = c[2]! + (d[2]! / l) * t;
            const ed = Math.max(-x, x - SPAN, -z, z - SPAN);
            if (ed > TERRAIN_REACH + 50) break;
            if (y < terrainHeight(x, z)) {
              hit = ed;
              break;
            }
          }
          if (hit > far) {
            far = hit;
            at = `zoom ${D} m, tilt ${p.toFixed(2)}, looking at ${Math.round(tx)},${Math.round(tz)}, turned ${yd}°`;
          }
        }
      }
    }
  }
  return { far, at };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const seeds = seedList(pos[0] ?? '1-8');
  const rays = Number(pos[1] ?? 180);
  if (process.argv.includes('--camera')) {
    let worst = 0;
    for (const seed of seeds) {
      const r = cameraCheck(seed);
      worst = Math.max(worst, r.far);
      console.log(`seed ${seed}: overhead camera sees ground up to ${Number.isFinite(r.far) ? Math.round(r.far) + ' m' : 'past the drawn land'} past the edge (${r.at})`);
    }
    console.log(worst <= TERRAIN_REACH ? `PASS: the overhead camera never looks past the drawn land (${TERRAIN_REACH} m past the edge).` : `FAIL: the overhead camera looks past the drawn land (${TERRAIN_REACH} m).`);
    process.exit(worst <= TERRAIN_REACH ? 0 : 1);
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
