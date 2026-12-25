// 13: work done ahead of time or only where something changed, so no frame has the whole map to do.

import { DAY_TICKS, DAYS_PER_SEASON, GRID, type Season } from '../sim/config.ts';
import { dayIndex, hourOf, seasonOf } from '../sim/clock.ts';

/** The share of a season by which the next one's colours are ready. */
const READY_BY = 0.7;

/** The season after this one, and how much of its painting (0..1) should be done by now. */
export function seasonAhead(tick: number): { next: Season; due: number } {
  const gone = ((dayIndex(tick) % DAYS_PER_SEASON) + hourOf(tick) / 24) / DAYS_PER_SEASON;
  return { next: seasonOf(tick + DAY_TICKS * DAYS_PER_SEASON), due: Math.min(1, gone / READY_BY) };
}

/** Tiles x0..x1, y0..y1, both ends in. */
export interface TileBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The smallest box round every tile where two road masks differ, or null where they're the same. */
export function roadsMoved(a: Uint8Array, b: Uint8Array): TileBox | null {
  let box: TileBox | null = null;
  for (let t = 0; t < b.length; t++) {
    if (a[t] === b[t]) continue;
    const x = t % GRID;
    const y = (t - x) / GRID;
    if (!box) box = { x0: x, y0: y, x1: x, y1: y };
    else {
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y1 = y;
    }
  }
  return box;
}

export const grown = (b: TileBox, by: number): TileBox => ({ x0: Math.max(0, b.x0 - by), y0: Math.max(0, b.y0 - by), x1: Math.min(GRID - 1, b.x1 + by), y1: Math.min(GRID - 1, b.y1 + by) });
export const within = (b: TileBox, x: number, y: number): boolean => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
