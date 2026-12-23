// 9d: the fishing hut's deck as a floor: how high somebody on it stands, from the bank to the
// jetty's end. Render-only; the sim keeps the fisher on the hut's own tiles.

import { BUILDINGS, TILE } from '../sim/config.ts';
import type { Building, SimState } from '../sim/types.ts';
import { DECK } from './city/huts.ts';
import { footingSpan } from './townView.ts';

/** A place in a building's own metres (as its model is built) out in the world. */
export function outOf(b: Pick<Building, 'kind' | 'x' | 'y' | 'turn'>, x: number, z: number): [number, number] {
  const half = (BUILDINGS[b.kind].size * TILE) / 2, th = (b.turn * Math.PI) / 2, c = Math.cos(th), s = Math.sin(th);
  return [b.x * TILE + half + x * c + z * s, b.y * TILE + half - x * s + z * c];
}

/** How far before the deck's front edge the steps begin (m). */
const STEPS = 0.5;

/** The deck's height (m) at (x, z), rising over the steps; null away from any finished fishing hut. */
export function deckAt(s: SimState, x: number, z: number): number | null {
  for (const b of s.buildings) {
    if (b.kind !== 'fisher' || b.work > 0) continue;
    const dx = x - (b.x + 1) * TILE, dz = z - (b.y + 1) * TILE;
    if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
    const th = (b.turn * Math.PI) / 2, c = Math.cos(th), n = Math.sin(th);
    const lx = dx * c - dz * n, lz = dx * n + dz * c;
    const base = footingSpan(b.x * TILE, b.y * TILE, 2 * TILE)[0];
    if (DECK.floors.some(([x0, x1, z0, z1]) => lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1)) return base + DECK.y;
    const front = DECK.floors[0][3];
    if (lx > 0.1 && lx < 1.5 && lz > front && lz < front + STEPS) return base + DECK.y * (1 - (lz - front) / STEPS);
  }
  return null;
}
