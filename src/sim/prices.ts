// 9f: what goods cost. A price is the good's own (PRICES.goods) × the day's (a slow seeded drift and
// the season) × how far the town's own trade has pushed it. The town buys dear and sells cheap, by
// enough that nothing bought one day can be sold for more another (test/trade.test.ts searches for it).

import { DAY_TICKS, FOOD_KINDS, PRICES, TRADABLES, type Tradable } from './config.ts';
import { dayIndex, seasonOf } from './clock.ts';
import { hash2 } from './rng.ts';
import type { SimState } from './types.ts';

const EDIBLE: ReadonlySet<Tradable> = new Set<Tradable>([...FOOD_KINDS.filter((k) => k !== 'milk'), 'wheat', 'flour'] as Tradable[]);

export const lotOf = (g: Tradable): number => PRICES.goods[g][1];

/** The day's price of a good as a share of its ordinary one, before the town's own trade. */
export function dayPrice(seed: number, tick: number, g: Tradable): number {
  const at = dayIndex(tick) / PRICES.days + TRADABLES.indexOf(g) * 0.37; // so they don't all turn on one day
  const i = Math.floor(at);
  const f = at - i;
  const knot = (k: number): number => hash2(seed + 977, k * 64 + TRADABLES.indexOf(g)) * 2 - 1;
  const drift = knot(i) + (knot(i + 1) - knot(i)) * f * f * (3 - 2 * f);
  const p = (1 + drift * PRICES.drift) * (EDIBLE.has(g) ? PRICES.season[seasonOf(tick)] : 1);
  return Math.min(PRICES.span[1], Math.max(PRICES.span[0], p));
}

const pressOf = (s: SimState, g: Tradable): number => s.trade.press[g] ?? 0;
const held = (p: number): number => Math.min(PRICES.press[1], Math.max(PRICES.press[0], p));
const worth = (s: SimState, g: Tradable, press: number): number => PRICES.goods[g][0] * lotOf(g) * dayPrice(s.seed, s.tick, g) * (1 + press);

/** Gold the town pays for its next lot. */
export const buyPrice = (s: SimState, g: Tradable): number => Math.ceil(worth(s, g, pressOf(s, g)) * PRICES.buy - 1e-9);

/** Gold the town gets for its next lot: at the price it leaves behind, so a lot bought can't come back dearer. */
export const sellPrice = (s: SimState, g: Tradable): number => Math.floor(worth(s, g, held(pressOf(s, g) - PRICES.step)) * PRICES.sell + 1e-9);

/** A lot has changed hands: bought by the town (1) or sold (-1). */
export function pushPrice(s: SimState, g: Tradable, way: 1 | -1): void {
  s.trade.press[g] = held(pressOf(s, g) + way * PRICES.step);
}

/** Dawn: what the town's trade did to the prices wears off. */
export function calmPrices(s: SimState): void {
  for (const g of Object.keys(s.trade.press) as Tradable[]) {
    const p = pressOf(s, g) * (1 - PRICES.calm);
    if (Math.abs(p) < 0.005) delete s.trade.press[g];
    else s.trade.press[g] = p;
  }
}

/** Where a price stands today against an ordinary day: -1 cheap, 0, 1 dear. */
export function priceMood(s: SimState, g: Tradable): -1 | 0 | 1 {
  const p = dayPrice(s.seed, s.tick, g) * (1 + pressOf(s, g));
  return p > 1.08 ? 1 : p < 0.92 ? -1 : 0;
}

/** Whole days from now to a tick, for the panel. */
export const daysTo = (s: SimState, tick: number): number => Math.max(0, tick - s.tick) / DAY_TICKS;
