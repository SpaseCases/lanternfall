// 25: the list of workplaces that are stuck on something the player can put right: a slip in the left
// column that unfolds; a click on a line goes there and opens its panel. Hidden while nothing is stuck.

import type { SimState } from '../sim/types.ts';
import { farmsSay, farmsShort, stuckPlaces } from '../sim/work.ts';
import { stuckLine, stuckTitle } from './workWords.ts';

export interface StuckList {
  update(s: SimState, hidden: boolean): void;
}

/** Looked up again this often (ms), and at once in a new town. */
const EVERY = 500;

export function mountStuckList(root: HTMLElement, go: (id: number) => void): StuckList {
  const box = document.createElement('div');
  box.className = 'panel stuck';
  box.hidden = true;
  const head = document.createElement('button');
  head.title = 'What stands idle until you do something about it';
  const farms = document.createElement('div');
  farms.className = 'short';
  const rows = document.createElement('div');
  rows.className = 'rows';
  box.append(head, farms, rows);
  root.append(box);
  let open = false;
  let looked = -Infinity;
  let of: SimState | null = null;
  let last = '';
  const fold = (): void => {
    rows.hidden = !open;
    head.setAttribute('aria-expanded', String(open));
  };
  head.addEventListener('click', () => ((open = !open), fold()));
  fold();
  return {
    update(s, hidden) {
      const now = performance.now();
      if (hidden) return void (box.hidden = true);
      if (s === of && now - looked < EVERY && last) return void (box.hidden = last === '-');
      of = s;
      looked = now;
      const list = stuckPlaces(s);
      const short = farmsShort(s);
      const key = list.length || short ? JSON.stringify([short, list]) : '-';
      box.hidden = key === '-';
      if (key === last) return;
      last = key;
      farms.hidden = !short;
      farms.textContent = short ? farmsSay(short) : '';
      head.hidden = !list.length;
      head.textContent = stuckTitle(list.length);
      rows.replaceChildren(...list.map((p) => {
        const { name, why } = stuckLine(s, p);
        const b = document.createElement('button');
        const what = document.createElement('b');
        what.textContent = `${name}:`;
        b.append(what, ` ${why}`);
        b.title = 'Go there';
        b.addEventListener('click', () => go(p.id));
        return b;
      }));
    },
  };
}
