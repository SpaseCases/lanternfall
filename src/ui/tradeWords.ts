// 9f: what the panels say of the market, the trading post and its caravan. No DOM, so tests can read it.

import { DAY_TICKS, MARKET, TRADABLES, TRADE, type Tradable } from '../sim/config.ts';
import { homesOf } from '../sim/happiness.ts';
import { GOOD_WORD } from '../sim/larder.ts';
import { openStalls, STALLS } from '../sim/market.ts';
import { daysTo, lotOf } from '../sim/prices.ts';
import { caravanHere } from '../sim/trade.ts';
import type { Building, SimState } from '../sim/types.ts';

const cap = (w: string): string => w[0]!.toUpperCase() + w.slice(1);
export const goodName = (g: Tradable): string => cap(GOOD_WORD[g]);

/** "2 days", "half a day", "soon". */
export function wait(days: number): string {
  if (days < 0.2) return 'very soon';
  if (days < 0.75) return 'in half a day';
  const n = Math.round(days);
  return `in about ${n === 1 ? 'a day' : `${n} days`}`;
}

/** Where the caravan is, over the trading post's card. */
export function caravanSays(s: SimState): string {
  const c = s.trade.caravan;
  if (!c || c.state === 'leaving') return s.trade.next < 0 ? 'No caravan yet.' : `The next caravan sets out ${wait(daysTo(s, s.trade.next))}.`;
  if (c.state === 'coming') return 'A caravan is on the road. Raiders rob it if no soldier is near.';
  const hours = Math.max(1, Math.round(((c.until - s.tick) / DAY_TICKS) * 24));
  return `A caravan is here for ${hours} more hour${hours === 1 ? '' : 's'}. Its purse holds ${c.purse} gold.`;
}

/** What a market or trading post adds to its panel ('' for the rest). */
export function tradeSays(s: SimState, b: Building): string {
  if (b.work > 0) return '';
  if (b.kind === 'tradepost') return `A caravan comes every ${Math.round(TRADE.every / DAY_TICKS)} days or so.`;
  if (b.kind !== 'market') return '';
  const open = openStalls(s);
  if (s.raids.some((r) => !r.done && r.near)) return 'Shut while there is a raid.';
  const room = Math.ceil(homesOf(s).length / MARKET.homes);
  const next = STALLS.filter((_, i) => !open.includes(i)).map((t) => t.name);
  const why = open.length >= STALLS.length ? '' : open.length >= room ? ` More homes bring more stalls (one for every ${MARKET.homes}).` : ` More goods in store would bring: ${next.join(', ')}.`;
  return `${open.length ? `Stalls: ${open.map((i) => STALLS[i]!.name).join(', ')}. They pay ${open.length * MARKET.rent} gold each morning.` : 'No stalls yet.'}${why}`;
}

/** The goods on the card: what the caravan sells first, then what else the town has enough of to sell it. */
export function cardGoods(s: SimState): Tradable[] {
  const c = caravanHere(s);
  if (!c) return [];
  const theirs = (g: Tradable): boolean => (c.stock[g] ?? 0) >= lotOf(g);
  return [...TRADABLES.filter(theirs), ...TRADABLES.filter((g) => !theirs(g) && s[g] >= lotOf(g))];
}
