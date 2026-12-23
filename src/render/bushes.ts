// 9b: where the wild berry bushes stand as drawn, their size, turn and colour by season, and the
// circles people walk round. Pure; `townView.ts` lays the models (city/farmstead.ts) from it. The
// pickers of villagerLife.ts stand round the same place (`plantSpot`).

import { BERRY, GRID } from '../sim/config.ts';
import { hash2 } from '../sim/rng.ts';
import { plantSpot } from '../sim/nodes.ts';
import type { SimState } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';

export interface DrawnBush {
  x: number;
  z: number;
  k: number;
  ry: number;
  /** sRGB. */
  c: number;
  /** How much fruit shows: 0 none, 1 picked over, 2 full. */
  fruit: 0 | 1 | 2;
}

/** Leaf colours by season: fresh, deep, russet, then bare twigs under a little snow. */
const LEAVES: Record<string, readonly number[]> = {
  spring: [0x7fa04c, 0x8cab58, 0x9fb56c],
  summer: [0x4f7a3a, 0x5a8541, 0x47703a],
  autumn: [0x8a7a38, 0x9a6a34, 0x7b7a3c],
  winter: [0x8b8378, 0xb9bcbc, 0x9a948a],
};

/** Every bush in explored land. */
export function bushesOf(state: SimState, season: string): DrawnBush[] {
  const v = state.territory ? valleyFor(state.seed) : null;
  const out: DrawnBush[] = [];
  for (const b of state.bushes) {
    if (v && state.regions[v.regionOf[b.t]!]?.revealed === false) continue;
    const { x, z } = plantSpot(b.t);
    const h = (k: number): number => hash2(b.t, 7001 + k);
    const tones = LEAVES[season]!;
    out.push({ x, z, k: 0.95 + h(0) * 0.3, ry: h(1) * Math.PI * 2, c: tones[Math.floor(h(2) * tones.length)]!, fruit: b.left <= 0 ? 0 : b.left * 2 <= BERRY.berries ? 1 : 2 });
  }
  return out;
}

/** What people walk round: x, z, radius (m) for each. */
export const bushCircles = (list: readonly DrawnBush[]): number[] => list.flatMap((b) => [b.x, b.z, 0.5 * b.k]);

/** The tiles with a bush, which the drawn woods leave clear. */
export function bushTiles(state: SimState): Uint8Array {
  const out = new Uint8Array(GRID * GRID);
  for (const b of state.bushes) out[b.t] = 1;
  return out;
}
