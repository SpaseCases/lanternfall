// 9f: the market square. Its stalls open by themselves as the town has goods for them, and pay rent.
// Dawn is also when the homes take the copper wares they use (9e); what's over, and cloth, the
// pedlars at the market buy. Without a market they don't come.

import { MARKET, type Resource, type Tradable } from './config.ts';
import { homesOf, waresNeed } from './happiness.ts';
import { withBonus } from './noble.ts';
import { calmPrices, lotOf, pushPrice, sellPrice } from './prices.ts';
import type { Building, SimState } from './types.ts';

/** The kinds of stall, in the order they open: the goods each sells and how many the town must have. */
export const STALLS = [
  { name: 'greengrocer', goods: ['veg', 'berries'], needs: 20 },
  { name: 'baker', goods: ['bread'], needs: 20 },
  { name: 'butcher', goods: ['meat', 'smoked'], needs: 15 },
  { name: 'fishmonger', goods: ['fish'], needs: 10 },
  { name: 'dairy', goods: ['eggs', 'milk'], needs: 10 },
  { name: 'alewife', goods: ['ale'], needs: 15 },
  { name: 'clothier', goods: ['cloth'], needs: 5 },
  { name: 'tinker', goods: ['wares'], needs: 5 },
] as const satisfies readonly { name: string; goods: readonly Resource[]; needs: number }[];

export const marketOf = (s: SimState): Building | null => s.buildings.find((b) => b.kind === 'market' && b.work === 0) ?? null;

const raided = (s: SimState): boolean => s.raids.some((r) => !r.done && r.near);

/** Which stalls have goods and custom now, as places in STALLS. */
export function openStalls(s: SimState): number[] {
  const m = marketOf(s);
  if (!m || m.fire > 0 || raided(s)) return [];
  const room = Math.ceil(homesOf(s).length / MARKET.homes);
  const out: number[] = [];
  STALLS.forEach((stall, i) => {
    if (out.length < room && stall.goods.reduce((n, g) => n + s[g], 0) >= stall.needs) out.push(i);
  });
  return out;
}

/** Dawn, once the day's happiness is worked out. */
export function marketDay(s: SimState): void {
  const stalls = openStalls(s);
  const need = waresNeed(homesOf(s).length);
  s.wares -= Math.min(s.wares, need);
  const rent = withBonus(s, 'gold', stalls.length * MARKET.rent);
  s.gold += rent;
  s.stats.trade.rent += rent;
  for (const [good, keep] of [['cloth', 0], ['wares', need]] as const satisfies readonly (readonly [Tradable, number])[]) {
    if (!stalls.some((i) => (STALLS[i]!.goods as readonly Resource[]).includes(good))) continue;
    for (let k = 0; k < MARKET.lots && s[good] >= keep + lotOf(good); k++) {
      const gold = sellPrice(s, good);
      s[good] -= lotOf(good);
      s.gold += withBonus(s, 'gold', gold);
      s.stats.sold += lotOf(good);
      pushPrice(s, good, -1);
    }
  }
  calmPrices(s);
}
