// What a villager is seen doing: the clip, its pace and what they face, from their sim state.
// Render-only, and no three here, so the tests can read it.

import { HAUL_LOAD } from '../sim/config.ts';
import { VCLIP, type VillagerClip } from '../data/villagerClips.ts';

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
/** Above this they run (m/s): the sim's villagers do 2.2 on grass and 3.1 on a road. */
export const RUN_ABOVE = 2.6;
const MOVING = new Set<number>((['walk', 'run', 'carry', 'carryrun', 'pull', 'pullrun'] as const).map((c) => VCLIP[c]));

export interface Gait { clip: number; rate: number; moving: boolean }
/** Standing, walking or running with what they carry, their feet matched to the ground. `now` is the clip they're in. */
export function villagerGait(speed: number, now: number, haul: Haul, paces: Paces, size: number): Gait {
  const g = GAIT[haul];
  const was = MOVING.has(now);
  if (speed < (was ? 0.2 : 0.35)) return { clip: VCLIP[g.stand], rate: 1, moving: false };
  const running = now === VCLIP[g.run];
  if (speed > RUN_ABOVE - (running ? 0.25 : 0)) return { clip: VCLIP[g.run], rate: clamp(speed / (paces.run * size), 0.75, 1.4), moving: true };
  return { clip: VCLIP[g.walk], rate: clamp(speed / (paces.walk * size), 0.6, 2.6), moving: true };
}
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
