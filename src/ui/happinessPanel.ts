// 9c: the happiness panel: the score, what it does, and a bar for each part with how to raise it.
// Opened by the Happiness cell of the goods bar.

import { PANEL_SAYS } from './tipWords.ts';
import type { SimState } from '../sim/types.ts';
import { moodDoes, moodNext, moodRows, moodWord } from './moodWords.ts';

export interface HappinessPanel {
  toggle(): void;
  /** False if it wasn't open. */
  hide(): boolean;
  update(s: SimState): void;
}

export function mountHappinessPanel(root: HTMLElement): HappinessPanel {
  const el = (tag: string, cls: string, parent: HTMLElement): HTMLElement => {
    const e = document.createElement(tag);
    e.className = cls;
    parent.appendChild(e);
    return e;
  };
  const panel = el('div', 'panel gate-panel mood-panel', root);
  panel.hidden = true;
  const title = el('div', 'army-title', panel);
  title.title = PANEL_SAYS.mood;
  const does = el('div', '', panel);
  const next = el('div', 'army-note', panel);
  const list = el('div', 'mood-rows', panel);
  const close = el('button', '', panel);
  close.textContent = 'Close';
  close.addEventListener('click', () => (panel.hidden = true));
  const rows: { name: HTMLElement; n: HTMLElement; fill: HTMLElement; tip: HTMLElement }[] = [];
  let last = '';
  let at = -1;
  return {
    toggle: () => void ((panel.hidden = !panel.hidden), (at = -1)),
    hide: () => !panel.hidden && (panel.hidden = true),
    update(s) {
      // Twice a second is plenty: it looks at every home.
      if (panel.hidden || (at >= 0 && s.tick >= at && s.tick - at < 10)) return;
      at = s.tick;
      const parts = moodRows(s);
      const text = [`Happiness ${s.mood.score} of 100: ${moodWord(s.mood.score)}`, moodDoes(s), moodNext(s)];
      const key = text.join('|') + parts.map((p) => `${p.points}${p.tip}`).join('|');
      if (key === last) return;
      last = key;
      [title.textContent, does.textContent, next.textContent] = text as [string, string, string];
      next.hidden = !text[2];
      parts.forEach((p, i) => {
        let r = rows[i];
        if (!r) {
          const row = el('div', 'mood-row', list);
          const head = el('div', 'mood-head', row);
          rows[i] = r = { name: el('span', '', head), n: el('span', '', head), fill: el('div', '', el('div', 'cond', row)), tip: el('div', 'army-note', row) };
        }
        r.name.textContent = p.name;
        r.n.textContent = `${Math.round(p.points)} / ${p.most}`;
        const share = p.points / p.most;
        r.fill.style.width = `${share * 100}%`;
        r.fill.className = share < 0.34 ? 'bad' : share < 0.8 ? 'worn' : '';
        r.tip.textContent = p.tip;
      });
    },
  };
}
