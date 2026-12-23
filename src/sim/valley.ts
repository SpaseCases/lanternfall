// 6c: the town's valley is 6b's land (src/sim/landgen.ts): a 768 m valley with mountains, a
// river and fords, its regions cut along the land. This module keeps the names the game used
// since M6 (`valleyFor`, `Valley`) so callers read one land; M6's ring generator is gone.
//
// Everything here is a pure function of the seed, so it is never saved: the state keeps only the
// regions' small records (claimed, outpost, camp, revealed) and the land is rebuilt from `s.seed`
// and cached by `landFor`.

import { GRID } from './config.ts';
import { landFor, NO_REGION, WILD, type Land, type LandRegion } from './landgen.ts';

export type Valley = Land;
export type ValleyRegion = LandRegion;
export { NO_REGION };

/** The valley for a town seed, built once and kept (a few at most). */
export function valleyFor(seed: number): Valley {
  return landFor(seed, GRID);
}

/** How many borders each region lies from the home region (0), by a breadth-first walk over neighbours. */
export function ringsOf(v: Valley): number[] {
  const ring = new Array<number>(v.regions.length).fill(-1);
  ring[0] = 0;
  const q = [0];
  for (let i = 0; i < q.length; i++) {
    for (const n of v.regions[q[i]!]!.neighbours) {
      if (ring[n] !== -1) continue;
      ring[n] = ring[q[i]!]! + 1;
      q.push(n);
    }
  }
  return ring;
}

/** Is tile (x, y) a wild-edge tile (a walkable map-edge tile: raids come in and leave there)? */
export function isWildEdge(v: Valley, x: number, y: number): boolean {
  return (v.flags[y * v.w + x]! & WILD) !== 0;
}
