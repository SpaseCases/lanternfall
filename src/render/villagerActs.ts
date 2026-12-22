// What a villager is seen doing: the clip, its pace and what they face, from their sim state.
// Render-only, and no three here, so the tests can read it.

import { HAUL_LOAD } from '../sim/config.ts';
import { hash2 } from '../sim/rng.ts';
import { SLOW_CLIPS, VCLIP, type VillagerClip } from '../data/villagerClips.ts';

/** Ground speeds (m/s, at size 1) a body's walk and run clips are planted at, from its file. */
export interface Paces { walk: number; run: number }
/** What a load does to the way a villager walks: nothing, a crate in front, or a cart behind. */
export type Haul = '' | 'crate' | 'cart';
export const haulOf = (carry: number): Haul => (carry <= 0 ? '' : carry < HAUL_LOAD ? 'crate' : 'cart');

const GAIT: Record<Haul, { stand: VillagerClip; walk: VillagerClip; run: VillagerClip }> = {
  '': { stand: 'idle', walk: 'walk', run: 'run' },
  crate: { stand: 'hold', walk: 'carry', run: 'carryrun' },
  cart: { stand: 'pullstand', walk: 'pull', run: 'pullrun' },
};
const MOVING = new Set<number>((['walk', 'run', 'carry', 'carryrun', 'pull', 'pullrun', 'flee'] as const).map((c) => VCLIP[c]));

/** Whether a frightened villager throws their hands up as they run; the rest just run. The same every time for each. */
export const panics = (id: number): boolean => hash2(id, 57) < 0.35;

export interface Gait { clip: number; rate: number; moving: boolean }
/**
 * Standing, walking or, only when `scared`, running with what they carry, their feet matched to
 * the ground. `now` is the clip they're in; `panic`: hands up as they run, with nothing in them.
 */
export function villagerGait(speed: number, now: number, haul: Haul, paces: Paces, size: number, scared = false, panic = false): Gait {
  const g = GAIT[haul];
  if (speed < (MOVING.has(now) ? 0.2 : 0.35)) return { clip: VCLIP[g.stand], rate: 1, moving: false };
  if (scared && speed > 1.9) return { clip: VCLIP[panic && !haul ? 'flee' : g.run], rate: clamp(speed / (paces.run * size), 0.65, 1.5), moving: true };
  return { clip: VCLIP[g.walk], rate: clamp(speed / (paces.walk * size), 0.6, 2.2), moving: true };
}
/** How fast a villager does what they're at: the slow clips at their own half rate, each person at a pace of their own. */
export const actRate = (act: VillagerClip, own: number): number => (SLOW_CLIPS.has(act) ? 0.5 : 1) * (0.9 + own * 0.2);
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
