// M2 siege check: attackers vs three wall layouts, headless, over seeds.
// Each run says where the band broke in and whether that's where it should
// have, and the field rebuild time is measured at the real grid (128×128 since M6) and a scaled 64×64.
// Usage: node tools/siege-check.ts [seeds=8] [attackers=40] [--quick]
//   --quick skips the timing section
//   8a: ends with the siege's set pieces, one per engine (tools/siege-pieces.ts; run that alone with their names)

import { PIECES } from './siege-pieces.ts';
import { BUILDINGS, GRID, RAIDER, STEP_COST, TICK_HZ } from '../src/sim/config.ts';
import { breakCost, buildFlow, fieldBuilds, raiderField } from '../src/sim/field.ts';
import { hashState } from '../src/sim/hash.ts';
import { keepOf } from '../src/sim/grid.ts';
import { step } from '../src/sim/sim.ts';
import { GAP_TILES, INNER_RING, OUTER_RING, SIEGE_LAYOUTS, siegeTown, type SiegeLayout } from '../src/sim/town.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { OLD_OFFSET } from '../src/sim/raids.ts';

const args = process.argv.slice(2);
const nums = args.filter((a) => !a.startsWith('--')).map(Number);
const SEEDS = nums[0] ?? 8;
const N = nums[1] ?? 40;
const EDGE = ['N', 'E', 'S', 'W'];

interface Loss {
  kind: Building['kind'];
  x: number;
  y: number;
  sec: number;
}

export interface SiegeRun {
  layout: SiegeLayout | 'weak';
  seed: number;
  edge: number;
  lost: Loss[];
  segmentsHit: number;
  keepSec: number;
  fieldBuilds: number;
  hash: string;
  ok: boolean;
  why: string;
}

/** Is wall tile (x, y) of a ring min..max on the side facing `edge`? Corners face two sides. */
export function facesEdge(x: number, y: number, r: { min: number; max: number }, edge: number): boolean {
  return edge === 0 ? y === r.min : edge === 1 ? x === r.max : edge === 2 ? y === r.max : x === r.min;
}

function onRing(x: number, y: number, r: { min: number; max: number }): boolean {
  return (x === r.min || x === r.max || y === r.min || y === r.max) && x >= r.min && x <= r.max && y >= r.min && y <= r.max;
}

/** Runs one band (plus `rams`) at `edge` until the keep is first hit, or `limitSec`. */
export function runSiege(s: SimState, size: number, edge: number, rams: number, limitSec: number): { lost: Loss[]; segmentsHit: number; keepSec: number } {
  const keep = keepOf(s)!;
  const hp0 = new Map(s.buildings.map((b) => [b.id, b.hp]));
  const all = new Map(s.buildings.map((b) => [b.id, b]));
  step(s, [{ t: 'raid', size, edge, rams }]);
  const start = s.tick;
  const lost: Loss[] = [];
  let alive = new Set(s.buildings.map((b) => b.id));
  let keepSec = -1;
  while (s.tick - start < limitSec * TICK_HZ && s.outcome === 'playing') {
    step(s);
    if (s.buildings.length !== alive.size) {
      const now = new Set(s.buildings.map((b) => b.id));
      for (const id of alive) {
        if (now.has(id)) continue;
        const b = all.get(id)!;
        lost.push({ kind: b.kind, x: b.x, y: b.y, sec: Math.round((s.tick - start) / TICK_HZ) });
      }
      alive = now;
    }
    if (keepSec < 0 && keep.hp < BUILDINGS.keep.hp) {
      keepSec = (s.tick - start) / TICK_HZ;
      if (rams === 0 || size > 0) break;
    }
  }
  let segmentsHit = 0;
  for (const [id, hp] of hp0) {
    const b = all.get(id)!;
    if ((b.kind === 'wall' || b.kind === 'gate') && b.hp < hp) segmentsHit++;
  }
  return { lost, segmentsHit, keepSec };
}

function judge(layout: SiegeLayout | 'weak', edge: number, r: { lost: Loss[]; keepSec: number }): { ok: boolean; why: string } {
  if (r.keepSec < 0) return { ok: false, why: 'never reached the keep' };
  const walls = r.lost.filter((l) => l.kind === 'wall' || l.kind === 'gate');
  if (layout === 'gap') {
    return walls.length === 0 ? { ok: true, why: 'went through the gap, broke nothing' } : { ok: false, why: `broke ${walls.length} piece(s) despite the gap` };
  }
  if (layout === 'weak') {
    const [wx, wy] = WEAK;
    const first = walls[0];
    return first && first.x === wx && first.y === wy ? { ok: true, why: 'broke the weakened segment' } : { ok: false, why: `first breach ${first ? `${first.kind}@${first.x},${first.y}` : 'none'}, not the weak spot` };
  }
  const outer = OUTER_RING[layout];
  const o = walls.find((l) => onRing(l.x, l.y, outer));
  if (!o) return { ok: false, why: 'no outer breach' };
  if (o.kind !== 'wall' || !facesEdge(o.x, o.y, outer, edge)) return { ok: false, why: `outer breach ${o.kind}@${o.x},${o.y} not a wall facing ${EDGE[edge]}` };
  if (layout === 'closed') return { ok: true, why: `wall@${o.x},${o.y} facing ${EDGE[edge]}` };
  const i = walls.find((l) => onRing(l.x, l.y, INNER_RING));
  if (!i) return { ok: false, why: 'no inner breach' };
  if (i.kind !== 'wall' || !facesEdge(i.x, i.y, INNER_RING, edge)) return { ok: false, why: `inner breach ${i.kind}@${i.x},${i.y} not a wall facing ${EDGE[edge]}` };
  return { ok: true, why: `outer wall@${o.x},${o.y}, then inner wall@${i.x},${i.y}` };
}

/** The weak-spot case: a closed ring with one east segment down to 10% hp; the band comes from the north. */
export const WEAK: readonly [number, number] = [39 + OLD_OFFSET, 32 + OLD_OFFSET];
export function weakTown(seed: number): SimState {
  const s = siegeTown('closed', seed);
  const b = s.buildings.find((o) => o.x === WEAK[0] && o.y === WEAK[1])!;
  b.hp = Math.round(BUILDINGS.wall.hp * 0.1);
  return s;
}

function bandRuns(): SiegeRun[] {
  const rows: SiegeRun[] = [];
  for (const layout of [...SIEGE_LAYOUTS, 'weak'] as const) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const edge = layout === 'weak' ? 0 : (seed - 1) % 4;
      const s = layout === 'weak' ? weakTown(seed) : siegeTown(layout, seed);
      const builds0 = fieldBuilds.count;
      const r = runSiege(s, N, edge, 0, 300);
      const j = judge(layout, edge, r);
      rows.push({ layout, seed, edge, ...r, fieldBuilds: fieldBuilds.count - builds0, hash: hashState(s), ...j });
    }
  }
  return rows;
}

/** A lone test ram per layout and edge: it should only ever break gates. */
function ramRuns(): Array<{ layout: SiegeLayout; edge: number; lost: Loss[]; damagedOther: number; atKeep: boolean; ok: boolean }> {
  const out = [];
  for (const layout of SIEGE_LAYOUTS) {
    const calm = siegeTown(layout, 1);
    for (let edge = 0; edge < 4; edge++) {
      const s = siegeTown(layout, 1);
      const r = runSiege(s, 0, edge, 1, 600);
      while (calm.tick < s.tick) step(calm);
      const quiet = new Map(calm.buildings.map((b) => [b.id, b.hp]));
      const ram = s.units.find((u) => u.kind === 'ram');
      const keep = keepOf(s)!;
      const atKeep = !!ram && Math.abs(ram.x - (keep.x + 1.5) * 2) <= 5 && Math.abs(ram.z - (keep.y + 1.5) * 2) <= 5;
      let damagedOther = 0;
      // 7p: everything wears with time, so against the same town left alone as long.
      for (const b of s.buildings) if (b.kind !== 'gate' && b.hp < quiet.get(b.id)! - 1) damagedOther++;
      const gatesLost = r.lost.filter((l) => l.kind === 'gate').length;
      const othersLost = r.lost.length - gatesLost;
      // The gap layout's ram may take the gap or the gate, whichever is cheaper from its edge.
      const gatesOk = layout === 'gap' ? gatesLost <= 1 : gatesLost === (layout === 'closed' ? 1 : 2);
      out.push({ layout, edge, lost: r.lost, damagedOther, atKeep, ok: atKeep && damagedOther === 0 && othersLost === 0 && gatesOk });
    }
  }
  return out;
}

const now = (): number => performance.now();

/** Field rebuild time on a real town state: a hp re-cost (pathRev) and a breach (gridRev, also redoes the lookup tables). */
function timeState(s: SimState, reps: number): { recost: number[]; breach: number[] } {
  const recost: number[] = [];
  const breach: number[] = [];
  raiderField(s);
  for (let i = 0; i < reps; i++) {
    s.pathRev++;
    let t = now();
    raiderField(s);
    recost.push(now() - t);
    s.gridRev++;
    t = now();
    raiderField(s);
    breach.push(now() - t);
  }
  return { recost, breach };
}

/** The same layouts scaled to a w×w grid, built straight into cost/solid arrays. */
function scaledTimes(w: number, layout: SiegeLayout, reps: number): number[] {
  const k = w / GRID;
  const cost = new Float64Array(w * w).fill(STEP_COST);
  const solid = new Uint8Array(w * w);
  const wallCost = STEP_COST + breakCost(BUILDINGS.wall.hp, RAIDER);
  const gateCost = STEP_COST + breakCost(BUILDINGS.gate.hp, RAIDER);
  const put = (x: number, y: number, c: number): void => {
    cost[y * w + x] = c;
    solid[y * w + x] = 1;
  };
  const ringAt = (r: { min: number; max: number }): void => {
    const a = Math.round(r.min * k);
    const b = Math.round(r.max * k);
    for (let i = a; i <= b; i++) {
      put(i, a, wallCost);
      put(i, b, wallCost);
      put(a, i, wallCost);
      put(b, i, wallCost);
    }
    put(w / 2, b, gateCost);
  };
  ringAt(OUTER_RING[layout]);
  if (layout === 'double') ringAt(INNER_RING);
  if (layout === 'gap') for (const [x, y] of GAP_TILES) for (let d = 0; d < k; d++) { cost[Math.round(y * k + d) * w + Math.round(x * k)] = STEP_COST; solid[Math.round(y * k + d) * w + Math.round(x * k)] = 0; }
  const kx = w / 2 - 1;
  const goals: number[] = [];
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
    goals.push((kx + y) * w + kx + x);
    put(kx + x, kx + y, STEP_COST);
  }
  const times: number[] = [];
  buildFlow(w, goals, cost, solid);
  for (let i = 0; i < reps; i++) {
    const t = now();
    buildFlow(w, goals, cost, solid);
    times.push(now() - t);
  }
  return times;
}

/** Sim cost per tick with a big band at a closed ring. */
function tickTimes(size: number, ticks: number): { avg: number; worst: number } {
  const s = siegeTown('closed', 1);
  step(s, [{ t: 'raid', size, edge: 0, rams: 1 }]);
  for (let i = 0; i < 20 * TICK_HZ; i++) step(s); // walk up to the wall
  const t: number[] = [];
  for (let i = 0; i < ticks; i++) {
    const a = now();
    step(s);
    t.push(now() - a);
  }
  return { avg: mean(t), worst: Math.max(...t) };
}

const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
const pct = (a: number[], p: number): number => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]!;
const ms = (v: number): string => v.toFixed(3);

if (import.meta.main) {
  console.log(`Siege check: ${N} raiders vs 3 layouts + a weak spot, ${SEEDS} seeds each (edge = seed order N,E,S,W; no towers)`);
  console.log('layout  seed edge keep@s segsHit fields breaches                                   ok  why');
  const rows = bandRuns();
  for (const r of rows) {
    const br = r.lost.map((l) => `${l.kind}@${l.x},${l.y}@${l.sec}s`).join(' ') || '-';
    console.log(`${r.layout.padEnd(7)} ${String(r.seed).padStart(4)} ${EDGE[r.edge]!.padEnd(4)} ${r.keepSec.toFixed(1).padStart(6)} ${String(r.segmentsHit).padStart(7)} ${String(r.fieldBuilds).padStart(6)} ${br.padEnd(42).slice(0, 42)} ${r.ok ? 'yes' : 'NO '} ${r.why}`);
  }
  for (const layout of [...SIEGE_LAYOUTS, 'weak'] as const) {
    const g = rows.filter((r) => r.layout === layout);
    console.log(`  ${layout}: ${g.filter((r) => r.ok).length}/${g.length} as expected; keep reached avg ${mean(g.map((r) => r.keepSec)).toFixed(1)} s; segments hit avg ${mean(g.map((r) => r.segmentsHit)).toFixed(1)}; field builds avg ${mean(g.map((r) => r.fieldBuilds)).toFixed(0)}`);
  }

  console.log('\nTest ram alone (gates only):');
  const rams = ramRuns();
  for (const r of rams) console.log(`  ${r.layout.padEnd(7)} ${EDGE[r.edge]} lost: ${r.lost.map((l) => `${l.kind}@${l.x},${l.y}@${l.sec}s`).join(' ') || '-'}; other damage ${r.damagedOther}; at keep ${r.atKeep ? 'yes' : 'no'}  ${r.ok ? 'ok' : 'NOT AS EXPECTED'}`);
  console.log(`  ${rams.filter((r) => r.ok).length}/${rams.length} as expected`);

  console.log('\nSet pieces (8a):');
  const pieces = Object.values(PIECES).flatMap((f) => f());
  for (const p of pieces) console.log(`  ${p.name}: ${p.say}  ${p.ok ? 'ok' : 'NOT AS EXPECTED'}`);

  if (!args.includes('--quick')) {
    console.log('\nField rebuild time (ms; raider field incl. directions):');
    for (const layout of SIEGE_LAYOUTS) {
      const t = timeState(siegeTown(layout, 1), 300);
      console.log(`  ${GRID}x${GRID} ${layout.padEnd(7)} re-cost avg ${ms(mean(t.recost))} p95 ${ms(pct(t.recost, 0.95))} max ${ms(Math.max(...t.recost))} | breach avg ${ms(mean(t.breach))} p95 ${ms(pct(t.breach, 0.95))} max ${ms(Math.max(...t.breach))}`);
    }
    for (const layout of SIEGE_LAYOUTS) {
      const t = scaledTimes(64, layout, 200);
      console.log(`  64x64 (scaled) ${layout.padEnd(7)} avg ${ms(mean(t))} p95 ${ms(pct(t, 0.95))} max ${ms(Math.max(...t))}`);
    }
    for (const size of [100, 200, 400]) {
      const t = tickTimes(size, 150);
      console.log(`  sim tick with ${size} raiders + 1 ram at a closed ring: avg ${ms(t.avg)} ms, worst ${ms(t.worst)} ms`);
    }
  }
  const bad = rows.filter((r) => !r.ok).length + rams.filter((r) => !r.ok).length + pieces.filter((p) => !p.ok).length;
  console.log(bad === 0 ? '\nAll runs as expected.' : `\n${bad} run(s) not as expected.`);
}
