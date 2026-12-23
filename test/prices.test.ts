// 9f: prices (src/sim/prices.ts): how they move, and the search that nothing bought can be sold again for more.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY_TICKS, PRICES, TRADABLES } from '../src/sim/config.ts';
import { buyPrice, calmPrices, dayPrice, sellPrice } from '../src/sim/prices.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';

const town = (): SimState => createState(6, { territory: false });

test('9f: prices move from day to day, within their span, and wear back', () => {
  let low = 9, high = 0;
  for (let seed = 1; seed <= 20; seed++) for (const g of TRADABLES) for (let d = 0; d < 60; d++) {
    const p = dayPrice(seed, d * DAY_TICKS, g);
    (low = Math.min(low, p)), (high = Math.max(high, p));
  }
  assert.ok(low >= PRICES.span[0] && high <= PRICES.span[1] && high - low > 0.3, `${low} to ${high}`);
  assert.ok(PRICES.span[1] * PRICES.sell < PRICES.span[0] * PRICES.buy);
  const s = town();
  const was = buyPrice(s, 'steel');
  for (let i = 0; i < 10; i++) s.trade.press.steel = (s.trade.press.steel ?? 0) + PRICES.step;
  assert.ok(buyPrice(s, 'steel') > was);
  for (let i = 0; i < 60; i++) calmPrices(s);
  assert.equal(buyPrice(s, 'steel'), was);
});

test('9f: no buying and selling again makes gold: 5 years, 40 seeds, every good, knowing all the prices', () => {
  // For each good, the best a trader with perfect foresight could do. State: lots held (0 to 6) and how
  // hard the price is pressed; every day he may trade one way as far as he likes, then the press wears off.
  const s = town();
  const DAYS = 60;
  const MOST = 6;
  let worst = -Infinity;
  for (let seed = 1; seed <= 40; seed++) {
    s.seed = seed;
    for (const g of TRADABLES) {
      let at = new Map<string, { lots: number; press: number; gold: number }>([['0', { lots: 0, press: 0, gold: 0 }]]);
      for (let d = 0; d < DAYS; d += 2) {
        s.tick = d * DAY_TICKS;
        const next: typeof at = new Map();
        const keep = (lots: number, press: number, gold: number): void => {
          const p = press * (1 - PRICES.calm) ** 2;
          const k = `${lots}|${Math.round(p * 100)}`;
          const o = next.get(k);
          if (!o || o.gold < gold) next.set(k, { lots, press: p, gold });
        };
        for (const o of at.values()) {
          for (const way of [1, -1] as const) {
            s.trade.press[g] = o.press;
            let { lots, gold } = o;
            if (way > 0) keep(lots, o.press, gold);
            while (way > 0 ? lots < MOST : lots > 0) {
              gold += way > 0 ? -buyPrice(s, g) : sellPrice(s, g);
              s.trade.press[g] = Math.min(PRICES.press[1], Math.max(PRICES.press[0], s.trade.press[g]! + way * PRICES.step));
              lots += way;
              keep(lots, s.trade.press[g]!, gold);
            }
          }
        }
        at = next;
      }
      // Only a trader who has traded: the best with nothing left over, against never having started (0).
      for (const o of at.values()) if (o.lots === 0) worst = Math.max(worst, o.gold);
    }
  }
  assert.equal(worst, 0);
});
