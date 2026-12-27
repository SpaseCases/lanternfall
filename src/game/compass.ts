// 30: the compass's maths, pure: directions in degrees clockwise from north (-z), as on a map with north up; and what it marks.

import { TILE } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';
import { raidBands } from './raidBands.ts';

const DEG = 180 / Math.PI;
/** How far to each side the strip shows (degrees). */
export const HALF = 90;

export const wrap = (deg: number): number => ((deg % 360) + 360) % 360;
/** The direction from (x, z) to (tx, tz). */
export const bearingTo = (x: number, z: number, tx: number, tz: number): number => wrap(Math.atan2(tx - x, z - tz) * DEG);
/** The direction the general's view looks in (his `yaw`: 0 is north, turning left goes up). */
export const facingOf = (yaw: number): number => wrap(-yaw * DEG);
/** The yaw that looks from (x, z) at (tx, tz). */
export const yawTo = (x: number, z: number, tx: number, tz: number): number => Math.atan2(x - tx, z - tz);
/** How far a direction lies to the right (+) or left (-) of the facing, -180 to 180. */
export const offBy = (bearing: number, facing: number): number => wrap(bearing - facing + 180) - 180;
/** Where that is on the strip: 0 its left end, 1 its right; `edge`: past an end (-1 left, 1 right), held there. */
export function onStrip(off: number): { at: number; edge: -1 | 0 | 1 } {
  if (off < -HALF) return { at: 0, edge: -1 };
  if (off > HALF) return { at: 1, edge: 1 };
  return { at: (off + HALF) / (2 * HALF), edge: 0 };
}
/** To the metre when near, to ten metres further off, so the number doesn't flicker as he walks. */
export const metresSay = (d: number): string => `${d < 100 ? Math.round(d) : Math.round(d / 10) * 10} m`;

export interface Mark { kind: 'keep' | 'squad' | 'band'; x: number; z: number }
/** Whom and what the strip marks, seen from (x, z). */
export function compassMarks(s: SimState, x: number, z: number): Mark[] {
  const out: Mark[] = [];
  const k = s.buildings.find((b) => b.kind === 'keep');
  if (k) out.push({ kind: 'keep', x: (k.x + 1.5) * TILE, z: (k.y + 1.5) * TILE });
  const at = new Map<number, { x: number; z: number; n: number }>();
  for (const q of s.squads) if (q.side === 0) at.set(q.id, { x: 0, z: 0, n: 0 });
  for (const u of s.units) {
    const a = u.kind === 'soldier' && u.hp > 0 ? at.get(u.squad) : undefined;
    if (a) (a.x += u.x), (a.z += u.z), a.n++;
  }
  for (const a of at.values()) if (a.n) out.push({ kind: 'squad', x: a.x / a.n, z: a.z / a.n });
  const band = raidBands(s.units, x, z, s.raids)[0];
  if (band) out.push({ kind: 'band', x: band.x, z: band.z });
  return out;
}
