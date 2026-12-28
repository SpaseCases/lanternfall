// 29: the people raiders took, camp by camp: who is where, what they were taken with, and the two ways home: buy them
// back one at a time, or storm the camp. Writes the DOM only when something changes. Goods alone show in the camp's
// hover text (siegeWords.ts), not here, or the panel would never go away.

import type { SimState } from '../sim/types.ts';
import { heldLines } from './siegeWords.ts';

export interface PlunderPanel {
  update(s: SimState, firstPerson: boolean): void;
}

export function mountPlunderPanel(root: HTMLElement, h: { buy: (region: number) => void; look: (region: number) => void }): PlunderPanel {
  const el = document.createElement('div');
  el.className = 'panel held-panel';
  el.hidden = true;
  root.append(el);
  let last = '';
  return {
    update(s, firstPerson) {
      const camps = firstPerson ? [] : [...new Set(s.plunder.captives.map((c) => c.region))].filter((r) => r >= 0).sort((a, b) => a - b);
      const rows = camps.flatMap((r) => { const o = heldLines(s, r); return o ? [{ r, ...o }] : []; });
      const key = JSON.stringify(rows);
      if (key === last) return;
      last = key;
      el.hidden = !rows.length;
      el.replaceChildren(...rows.flatMap((o) => {
        const text = document.createElement('div');
        text.textContent = [o.who, o.goods].filter(Boolean).join(' ');
        const pay = document.createElement('button');
        pay.textContent = o.pay;
        pay.disabled = o.why !== null;
        pay.title = o.why ?? 'Home at once';
        pay.addEventListener('click', () => h.buy(o.r));
        const look = document.createElement('button');
        look.textContent = 'Show the camp';
        look.addEventListener('click', () => h.look(o.r));
        return [text, pay, look];
      }));
    },
  };
}
