// 9d: the fish you can see in the ponds: how many, of which kind, and where each is at a moment.
// Pure and by the clock alone, so nothing is remembered; fishView.ts draws them.

import { hash2 } from '../sim/rng.ts';
import { TILE } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';

export const POND_FISH = ['trout', 'pike', 'perch'] as const;
export type PondFish = (typeof POND_FISH)[number];
/** The most seen in one pond at once. */
export const MOST = 11;
const LEAP = 0.95;

export interface FishAt {
  kind: PondFish;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Nose up (radians). */
  pitch: number;
  /** 0 in the water to 1 clear of it. */
  out: number;
  phase: number;
}
export interface Ring { x: number; y: number; z: number; /** 0 to 1 of its life. */ age: number }

/** How many show for a stock: none in an empty pond, one or two in a poor one. */
export const showing = (fish: number, cap: number): number => (fish <= 0 ? 0 : Math.max(1, Math.round((MOST * fish) / cap)));

/** Every pond fish in explored land at `t` seconds, and the rings where one leapt. `still`: winter, no leaps. */
export function fishAt(s: SimState, t: number, still = false): { fish: FishAt[]; rings: Ring[] } {
  const v = valleyFor(s.seed), fish: FishAt[] = [], rings: Ring[] = [];
  v.ponds.forEach((p, i) => {
    const w = s.waters[i];
    if (!w?.pond || (s.territory && s.regions[v.regionOf[w.t]!]?.revealed === false)) return;
    const n = p.line.length - 1;
    for (let k = 0; k < showing(w.fish, w.cap); k++) {
      const h = (q: number): number => hash2(s.seed * 31 + i * 977 + k * 13, 7100 + q);
      const kind = h(0) < 0.5 ? 'trout' : h(0) < 0.85 ? 'perch' : 'pike', a = 0.045 + h(1) * 0.05, b = 0.08 + h(2) * 0.09;
      const at = (q: number): [number, number] => {
        // Up and down the pond's line and from side to side, well inside its banks.
        const u = (0.5 + 0.36 * Math.sin(q * a + h(3) * 9)) * n, j = Math.min(n - 1, Math.floor(u)), f = u - j, A = p.line[j]!, B = p.line[j + 1]!;
        const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, c = (A[2] + (B[2] - A[2]) * f) * 0.62 * Math.sin(q * b + h(4) * 9);
        return [(A[0] + dx * f - (dy / l) * c) * TILE, (A[1] + dy * f + (dx / l) * c) * TILE];
      };
      const [x, z] = at(t), [x1, z1] = at(t + 0.4), yaw = Math.atan2(x1 - x, z1 - z);
      const every = 55 + h(5) * 70, since = (t + h(6) * every) % every, leaps = !still && kind !== 'perch';
      const o: FishAt = { kind, x, z, y: p.level - 0.05 - 0.1 * h(7), yaw, pitch: 0, out: 0, phase: h(8) * 6.28 };
      if (leaps && since < LEAP) {
        const f = since / LEAP;
        o.y = p.level - 0.12 + 0.72 * 4 * f * (1 - f);
        o.pitch = 0.95 * (1 - 2 * f);
        o.out = Math.min(1, Math.max(0, (o.y - p.level + 0.04) * 8));
      }
      if (leaps) for (const d of [0.05, LEAP - 0.05]) if (since > d && since < d + 1.8) rings.push({ x: at(t - since + d)[0], z: at(t - since + d)[1], y: p.level + 0.02, age: (since - d) / 1.8 });
      fish.push(o);
    }
  });
  return { fish, rings };
}
