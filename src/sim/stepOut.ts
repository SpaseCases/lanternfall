// 30: where the general steps out: at a squad or a manned gate the player picked, else at the keep's door
// (general.ts `commandGeneral`). The sim decides; the screen only asks (`mayStepOut`).

import { GRID, STEP_OUT, TILE } from './config.ts';
import { distAt, landBlocked, UNREACHABLE, villagerField } from './field.ts';
import { keepOf } from './grid.ts';
import type { Building, SimState, Squad, Unit } from './types.ts';

/** What the player picked from above: a squad's id or a gate's. */
export interface StepOutPlace { squad?: number; gate?: number }

const menOf = (s: SimState, id: number): Unit[] => s.units.filter((u) => u.kind === 'soldier' && u.squad === id && u.hp > 0);

/** A squad of the town's that stands or fights, not one that is running or rallying. */
function squadFor(s: SimState, id: number): Squad | null {
  const q = s.squads.find((o) => o.id === id);
  return q && q.side === 0 && (q.state === 'ready' || q.state === 'fighting') ? q : null;
}
/** A finished gate with one of the town's soldiers by it. */
function gateFor(s: SimState, id: number): Building | null {
  const b = s.buildings.find((o) => o.id === id && o.kind === 'gate' && o.work === 0);
  if (!b) return null;
  const x = (b.x + 0.5) * TILE;
  const z = (b.y + 0.5) * TILE;
  const ours = new Set(s.squads.filter((q) => q.side === 0).map((q) => q.id));
  return s.units.some((u) => u.kind === 'soldier' && u.hp > 0 && ours.has(u.squad) && (u.x - x) ** 2 + (u.z - z) ** 2 <= STEP_OUT.manned ** 2) ? b : null;
}

/** Can he step out there? (Else he uses the keep's door.) */
export function mayStepOut(s: SimState, p: StepOutPlace): boolean {
  if (p.gate !== undefined) return gateFor(s, p.gate) !== null;
  return p.squad !== undefined && squadFor(s, p.squad) !== null && menOf(s, p.squad).length > 0;
}

/** The ground he steps out on (metres), or null: not a place for him, or no free ground there with a way home. */
export function stepOutAt(s: SimState, p: StepOutPlace): { x: number; z: number } | null {
  const keep = keepOf(s);
  if (!keep || !mayStepOut(s, p)) return null;
  let x = 0;
  let z = 0;
  // Which way is behind the squad's front (0, 0: no front).
  let fx = 0;
  let fz = 0;
  if (p.gate !== undefined) {
    const b = gateFor(s, p.gate)!;
    x = (b.x + 0.5) * TILE;
    z = (b.y + 0.5) * TILE;
  } else {
    const men = menOf(s, p.squad!);
    const q = squadFor(s, p.squad!)!;
    const mx = men.reduce((n, u) => n + u.x, 0) / men.length;
    const mz = men.reduce((n, u) => n + u.z, 0) / men.length;
    // The man nearest their middle: the middle itself may be in a house or a pond.
    const far = (u: Unit): number => (u.x - mx) ** 2 + (u.z - mz) ** 2;
    const man = men.reduce((a, u) => (far(u) < far(a) ? u : a));
    ({ x, z } = man);
    fx = q.fx;
    fz = q.fz;
  }
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(z / TILE);
  // On a wall, a tower or in a gate: the town's side of it, so the nearest to the keep on foot.
  const onWork = s.grid[ty * GRID + tx] !== 0;
  const r = onWork ? STEP_OUT.wallTiles : STEP_OUT.tiles;
  const land = landBlocked(s);
  const near = s.units.filter((u) => u.hp > 0 && Math.abs(u.x - x) <= (r + 1) * TILE && Math.abs(u.z - z) <= (r + 1) * TILE);
  let best: { x: number; z: number } | null = null;
  let score = Infinity;
  for (let j = ty - r; j <= ty + r; j++) for (let i = tx - r; i <= tx + r; i++) {
    if (i < 0 || j < 0 || i >= GRID || j >= GRID) continue;
    const t = j * GRID + i;
    if (s.grid[t] !== 0 || land[t]) continue;
    const cx = (i + 0.5) * TILE;
    const cz = (j + 0.5) * TILE;
    const home = distAt(villagerField(s, keep, t), t);
    if (home >= UNREACHABLE) continue;
    let v = onWork ? home : (cx - x) ** 2 + (cz - z) ** 2;
    if (!onWork && (cx - x) * fx + (cz - z) * fz > 0) v += 1e3; // rather behind them than in front
    if (near.some((u) => (u.x - cx) ** 2 + (u.z - cz) ** 2 < STEP_OUT.room ** 2)) v += 1e5; // rather where nobody stands
    if (v < score) {
      score = v;
      best = { x: cx, z: cz };
    }
  }
  return best;
}
