// 9e: copper wares at dawn: the homes take what they use, then pedlars buy some of the rest for gold.

import { WARES } from './config.ts';
import { homesOf, waresNeed } from './happiness.ts';
import type { SimState } from './types.ts';

/** What pedlars would buy now of what's over `need` (a day's worth for the homes). */
export const pedlarsBuy = (s: SimState, need: number): number => (s.raids.some((r) => !r.done) ? 0 : Math.min(WARES.most, Math.max(0, s.wares - need)));

/** Dawn, once the day's happiness is worked out. */
export function tradeWares(s: SimState): void {
  if (s.wares <= 0) return;
  const need = waresNeed(homesOf(s).length);
  s.wares -= Math.min(s.wares, need);
  const n = pedlarsBuy(s, need);
  s.wares -= n;
  s.gold += n * WARES.gold;
  s.stats.sold += n;
}
