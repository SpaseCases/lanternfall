// 8a: ladders and docked siege towers against the walls as they're drawn (the drawn wall is
// straightened and rounded, so it runs beside its tiles): where a ladder's foot stands and how it
// leans, where a siege tower stops, and where a raider on his way over is. Pure and render-only.

import { GRID, SIEGE, TICK_HZ, TILE, WALK } from '../sim/config.ts';
import { climbTicks, isHigh } from '../sim/walks.ts';
import type { Ladder, SimState, Unit } from '../sim/types.ts';
import { groundAt } from './city/terrain.ts';
import { TOWER } from './siegeModels.ts';
import { wallFace, type WallFace } from './wallWalk.ts';

const midX = (t: number): number => ((t % GRID) + 0.5) * TILE;
const midZ = (t: number): number => (Math.floor(t / GRID) + 0.5) * TILE;
const clamp = (k: number): number => Math.max(0, Math.min(1, k));
const smooth = (k: number): number => { const t = clamp(k); return t * t * (3 - 2 * t); };

/** How far a wall's face is from its middle where a ladder rests on it, and how high that is: stone (its parapet), logs. */
const REST = { stone: { out: 0.92, up: 3.0 }, log: { out: 0.45, up: 2.85 } } as const;
/** How far a ladder's foot stands from the wall's face (m). */
const FOOT = 0.95;
/** A man on a ladder is this far off its rungs. */
const OFF = 0.3;

/** The drawn wall by a ladder's tile, seen from the ground tile outside it. */
export function wallAt(t: number, g: number): WallFace {
  const f = wallFace(midX(t), midZ(t), midX(g), midZ(g));
  if (f) return f;
  const [dx, dz] = [midX(g) - midX(t), midZ(g) - midZ(t)];
  const d = Math.hypot(dx, dz) || 1;
  return { x: midX(t), z: midZ(t), y: groundAt(midX(t), midZ(t)), nx: dx / d, nz: dz / d, log: false };
}

/** Where a siege tower stands with its bridge on the wall. `yaw`: facing it. */
export function dockAt(t: number, g: number): { x: number; z: number; yaw: number } {
  const w = wallAt(t, g);
  return { x: w.x + w.nx * TILE, z: w.z + w.nz * TILE, yaw: Math.atan2(-w.nx, -w.nz) };
}

/** A ladder's foot, the way it faces (out of the wall) and its lean to the wall (radians from upright). */
export function ladderFoot(t: number, g: number): { x: number; y: number; z: number; yaw: number; lean: number } {
  const w = wallAt(t, g);
  const rest = w.log ? REST.log : REST.stone;
  const [x, z] = [w.x + w.nx * (rest.out + FOOT), w.z + w.nz * (rest.out + FOOT)];
  const y = groundAt(x, z);
  return { x, y, z, yaw: Math.atan2(w.nx, w.nz), lean: Math.atan2(FOOT, Math.max(1.5, w.y + rest.up - y)) };
}

/** Flat on the ground, its top away from the wall. */
const FLAT = -(87 * Math.PI) / 180;
/** Seconds a pushed ladder takes to go over. */
const FALL = 0.95;
/** How a ladder stands now: radians from upright, toward the wall (`lean` when it's up), away from it below 0. `ago`: ticks (a share of one) since the sim's tick. */
export function ladderTilt(l: Pick<Ladder, 'raising' | 'down' | 'shove'>, lean: number, ago = 0): number {
  if (l.down > 0) {
    const k = clamp((SIEGE.lies - l.down + 1 + ago) / (FALL * TICK_HZ));
    return lean * 0.2 + (FLAT - lean * 0.2) * k * k;
  }
  if (l.raising > 0) return FLAT + (lean - FLAT) * smooth(1 - (l.raising - 1 - ago) / SIEGE.raise);
  return lean * (1 - 0.8 * smooth(l.shove / SIEGE.shove));
}

/** Where a raider on a ladder or in a docked siege tower is drawn, the way he faces, and what he's doing. */
export interface OnWay { x: number; y: number; z: number; face: number; act: 'climb' | 'run' }

/** The ladder (or siege tower) a raider is on, or null. */
function wayOf(s: SimState, u: Unit): Ladder | null {
  if (u.kind !== 'raider' || u.climbTo < 0 || u.tw >= 0) return null;
  let best: Ladder | null = null;
  let bd = 3.4 ** 2;
  for (const l of s.ladders) {
    if (l.raid !== u.raid) continue;
    if (u.up ? l.g !== u.climbTo : isHigh(s, l.t) ? l.t !== u.climbTo : (midX(l.t) - midX(u.climbTo)) ** 2 + (midZ(l.t) - midZ(u.climbTo)) ** 2 > (TILE * 1.5) ** 2) continue;
    const at = u.up ? l.t : l.g;
    const d = (u.x - midX(at)) ** 2 + (u.z - midZ(at)) ** 2;
    if (d < bd) (bd = d), (best = l);
  }
  return best;
}

export function climbOn(s: SimState, u: Unit): OnWay | null {
  const l = wayOf(s, u);
  if (!l) return null;
  const w = wallAt(l.t, l.g);
  const face = Math.atan2(-w.nx, -w.nz);
  const tower = l.tower >= 0;
  const left = clamp(u.climb / (tower && !u.up ? SIEGE.towerClimb : climbTicks(s, u)));
  // From the ground (0) to the walk, or the ground behind a palisade (1).
  const k = u.up ? left : 1 - left;
  const high = isHigh(s, l.t);
  const out = (d: number, y: number): [number, number, number] => [w.x + w.nx * d, y, w.z + w.nz * d];
  const from: [number, number, number] = u.up ? out(3.6, groundAt(w.x + w.nx * 3.6, w.z + w.nz * 3.6)) : [u.x, groundAt(u.x, u.z), u.z];
  const to: [number, number, number] = high || u.up ? out(0, w.y + WALK.deck.wall) : [midX(u.climbTo), groundAt(midX(u.climbTo), midZ(u.climbTo)), midZ(u.climbTo)];
  const mix = (a: [number, number, number], b: [number, number, number], q: number, hump = 0): [number, number, number] => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q + hump * 4 * q * (1 - q), a[2] + (b[2] - a[2]) * q];
  const give = (p: [number, number, number], act: OnWay['act']): OnWay => ({ x: p[0], y: p[1], z: p[2], face, act });
  if (tower) {
    // In at the open back, up inside, out over the bridge and down onto the walk.
    const base = groundAt(w.x + w.nx * TILE, w.z + w.nz * TILE);
    const back = out(TILE - TOWER.back - 0.5, base + 0.4);
    const floor = out(TILE - 0.2, base + TOWER.floor);
    const end = out(0.75, base + TOWER.hinge - 0.02);
    if (k < 0.2) return give(mix(from, back, k / 0.2), 'run');
    if (k < 0.5) return give(mix(back, floor, (k - 0.2) / 0.3), 'climb');
    if (k < 0.82) return give(mix(floor, end, (k - 0.5) / 0.32), 'run');
    return give(mix(end, to, (k - 0.82) / 0.18), 'run');
  }
  const foot = ladderFoot(l.t, l.g);
  const rest = w.log ? REST.log : REST.stone;
  // Up the rungs: `h` over the ladder's foot.
  const rung = (h: number): [number, number, number] => {
    const d = rest.out + FOOT - Math.tan(foot.lean) * h + OFF;
    return out(d, foot.y + h);
  };
  const top = w.y + rest.up - foot.y - 0.35;
  if (k < 0.07) return give(mix(from, rung(0), k / 0.07), 'climb');
  if (k < 0.76) return give(rung((top * (k - 0.07)) / 0.69), 'climb');
  // Over the top: a leg across the parapet, then down.
  return give(mix(rung(top), to, (k - 0.76) / 0.24, high || u.up ? 0.75 : 1.2), 'climb');
}
