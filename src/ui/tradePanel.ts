// 9f: the trading post's card: buy and sell by the lot while a caravan is here, and the standing
// orders every caravan follows. Buttons only (no text boxes), so the game's keys keep working.

import { goodTip, PANEL_SAYS } from './tipWords.ts';
import { TRADABLES, type Tradable } from '../sim/config.ts';
import { buyPrice, lotOf, priceMood, sellPrice } from '../sim/prices.ts';
import { caravanHere, tradeProblem } from '../sim/trade.ts';
import type { SimState } from '../sim/types.ts';
import type { Picked } from './buildingPanel.ts';
import { caravanSays, cardGoods, goodName } from './tradeWords.ts';

export interface TradePanel {
  update(s: SimState, picked: Picked): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  parent.appendChild(e);
  return e;
};

export function mountTradePanel(root: HTMLElement, h: { trade: (good: Tradable, lots: number) => void; order: (good: Tradable, above: number | null, below: number | null) => void }): TradePanel {
  const panel = el('div', 'panel gate-panel trade-panel', root);
  panel.hidden = true;
  el('div', 'army-title', panel, 'Trade').title = PANEL_SAYS.trade;
  const says = el('div', 'army-note', panel);
  const list = el('div', 'trade-list', panel);
  el('div', 'army-title', panel, 'Standing orders').title = PANEL_SAYS.orders;
  el('div', 'army-note', panel, 'Every caravan follows these by itself, and brings what you order.');
  const orders = el('div', 'trade-orders', panel);
  const add = el('button', '', panel, 'Add an order…');
  const picks = el('div', 'army-orders trade-picks', panel);
  let adding = false;
  let now: SimState | null = null;
  let last = '';
  add.addEventListener('click', () => ((adding = !adding), (last = '')));
  for (const g of TRADABLES) {
    el('button', '', picks, goodName(g)).addEventListener('click', () => {
      if (!now) return;
      // Starts where nothing happens yet: sell what's over a lot more than the stores hold now.
      h.order(g, Math.ceil((now[g] + lotOf(g)) / lotOf(g)) * lotOf(g), null);
      adding = false;
      last = '';
    });
  }

  const drawCard = (s: SimState): void => {
    list.replaceChildren();
    for (const g of cardGoods(s)) {
      const lot = lotOf(g);
      const mood = priceMood(s, g);
      const row = el('div', 'trade-row', list);
      const name = el('span', 'trade-name', row, goodName(g));
      name.title = goodTip(g);
      if (mood) el('span', mood > 0 ? 'dear' : 'cheap', name, mood > 0 ? ' ▲' : ' ▼').title = mood > 0 ? 'Dearer than usual today' : 'Cheaper than usual today';
      el('span', 'trade-have', row, `${s[g]}`).title = 'In your stores';
      const theirs = s.trade.caravan!.stock[g] ?? 0;
      for (const way of [1, -1] as const) {
        const b = el('button', '', row, way > 0 ? (theirs >= lot ? `Buy ${lot} · ${buyPrice(s, g)}g` : '–') : `Sell ${lot} · ${sellPrice(s, g)}g`);
        const why = tradeProblem(s, g, way);
        b.disabled = why !== null;
        b.title = why ?? (way > 0 ? `They have ${theirs}. Shift + click buys 5 lots` : 'Shift + click sells 5 lots');
        // On the press, not the click: the row is drawn anew whenever a number on it changes.
        b.addEventListener('pointerdown', (e) => !b.disabled && h.trade(g, way * (e.shiftKey ? 5 : 1)));
      }
    }
  };

  const drawOrders = (s: SimState): void => {
    orders.replaceChildren();
    for (const o of s.trade.orders) {
      const lot = lotOf(o.good);
      const row = el('div', 'trade-order', orders);
      const head = el('div', 'trade-row', row);
      el('span', 'trade-name', head, goodName(o.good)).title = goodTip(o.good);
      el('span', 'trade-have', head, `${s[o.good]}`).title = 'In your stores';
      const off = el('button', '', head, '✕');
      off.title = 'Take this order off';
      off.addEventListener('pointerdown', () => h.order(o.good, null, null));
      const line = (word: string, n: number | null, set: (n: number | null) => void): void => {
        const r = el('div', 'trade-set', row);
        el('span', '', r, word);
        const less = el('button', '', r, '−');
        el('b', '', r, n === null ? 'off' : `${n}`);
        const more = el('button', '', r, '+');
        const by = (e: MouseEvent): number => lot * (e.shiftKey ? 5 : 1);
        less.disabled = n === null;
        less.title = more.title = `${lot} at a time, with Shift ${lot * 5}`;
        less.addEventListener('pointerdown', (e) => !less.disabled && set(n! - by(e) < 0 ? null : n! - by(e)));
        more.addEventListener('pointerdown', (e) => set(n === null ? lot * Math.max(1, Math.ceil(s[o.good] / lot)) : n + by(e)));
      };
      line('Sell what is over', o.above, (n) => h.order(o.good, n, n !== null && o.below !== null ? Math.min(o.below, Math.max(0, n - lot)) : o.below));
      line('Buy when under', o.below, (n) => h.order(o.good, o.above, n === 0 ? null : n));
    }
  };

  return {
    update(s, picked) {
      now = s;
      const b = picked && 'id' in picked ? s.buildings.find((o) => o.id === picked.id) : undefined;
      const show = b?.kind === 'tradepost' && b.work === 0;
      panel.hidden = !show;
      if (!show) {
        last = '';
        adding = false;
        return;
      }
      const goods = cardGoods(s);
      const key = JSON.stringify([adding, caravanSays(s), s.trade.orders.map((o) => [o, s[o.good]]), goods.map((g) => [g, s[g], s.trade.caravan!.stock[g], buyPrice(s, g), sellPrice(s, g), tradeProblem(s, g, 1), tradeProblem(s, g, -1)])]);
      if (key === last) return;
      last = key;
      says.textContent = caravanSays(s);
      list.hidden = !caravanHere(s);
      if (!list.hidden) drawCard(s);
      drawOrders(s);
      add.textContent = adding ? 'Never mind' : 'Add an order…';
      picks.hidden = !adding;
      [...picks.children].forEach((c, i) => ((c as HTMLElement).hidden = s.trade.orders.some((o) => o.good === TRADABLES[i])));
    },
  };
}
