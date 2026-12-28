// 33: the warlords the town holds: how long, the signs that he's getting out, and the two ways to let him go. Doing nothing
// keeps him. Milestone 34 draws the dungeon; this is the plain card. Writes the DOM only when something changes.

import type { LordId } from '../sim/config.ts';
import { prisoners } from '../sim/chiefs.ts';
import type { SimState } from '../sim/types.ts';
import { prisonerLines } from './siegeWords.ts';

export interface PrisonerPanel {
  update(s: SimState, firstPerson: boolean): void;
}

export function mountPrisonerPanel(root: HTMLElement, h: { ransom: (lord: LordId) => void; free: (lord: LordId) => void }): PrisonerPanel {
  const el = document.createElement('div');
  el.className = 'panel held-panel';
  el.hidden = true;
  root.append(el);
  let last = '';
  return {
    update(s, firstPerson) {
      const rows = firstPerson ? [] : prisoners(s).map((w) => ({ id: w.id, ...prisonerLines(s, w) }));
      const key = JSON.stringify(rows);
      if (key === last) return;
      last = key;
      el.hidden = !rows.length;
      el.replaceChildren(...rows.flatMap((o) => {
        const text = document.createElement('div');
        text.textContent = o.text;
        const button = (label: string, tip: string, go: (lord: LordId) => void): HTMLButtonElement => {
          const b = document.createElement('button');
          b.textContent = label;
          b.disabled = o.why !== null;
          b.title = o.why ?? tip;
          b.addEventListener('click', () => go(o.id));
          return b;
        };
        return [text, button(o.ransom, 'The gold is yours, and the raids go on as before', h.ransom), button(o.free, o.tip, h.free)];
      }));
    },
  };
}
