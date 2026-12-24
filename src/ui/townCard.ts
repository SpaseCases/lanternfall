// 9t: town events on screen: a tag at the side that you can't miss, and the card it opens in the middle.
// The game is paused while the card is open. The tag also says where to look for a lost child.

import { key } from '../game/binds.ts';
import { DAY_TICKS, GRID } from '../sim/config.ts';
import { generalUnit } from '../sim/general.ts';
import { tileCentre } from '../sim/grid.ts';
import { choicesOf, EVENTS, sideOf } from '../sim/townEvents.ts';
import type { SimState } from '../sim/types.ts';

export interface TownCardView {
  readonly open: boolean;
  /** Opens the card if one is waiting. */
  show(): void;
  hide(): void;
  update(s: SimState, firstPerson: boolean): void;
}

const hours = (ticks: number): string => {
  const h = Math.max(1, Math.ceil((ticks / DAY_TICKS) * 24));
  return `${h} hour${h === 1 ? '' : 's'}`;
};
const cost = (o: { gold?: number; food?: number; wood?: number }): string =>
  [o.gold && `${o.gold} gold`, o.food && `${o.food} food`, o.wood && `${o.wood} wood`].filter(Boolean).join(', ') || 'Free';

export function mountTownCard(root: HTMLElement, h: { choose(no: number, choice: number): void; setPaused(on: boolean): void; paused(): boolean; look(x: number, z: number): void }): TownCardView {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    e.className = cls;
    parent.appendChild(e);
    return e;
  };
  const tag = el('button', 'town-tag', root);
  const tagName = el('b', '', tag);
  const tagTime = el('span', '', tag);
  tag.hidden = true;
  const back = el('div', 'town-back', root);
  back.hidden = true;
  const card = el('div', 'sheet town-card', back);
  card.setAttribute('role', 'dialog');
  const title = el('h2', '', card);
  const says = el('p', '', card);
  const list = el('div', 'town-choices', card);
  const foot = el('div', 'town-foot', card);
  const note = el('span', '', foot);
  const later = el('button', '', foot);
  later.textContent = 'Decide later';

  let open = false;
  let wasPaused = false;
  let state: SimState | null = null;
  let drawn = '';
  const close = (): void => {
    if (!open) return;
    open = false;
    back.hidden = true;
    drawn = '';
    h.setPaused(wasPaused);
  };
  const show = (): void => {
    if (open || !state?.town.card) return;
    open = true;
    wasPaused = h.paused();
    h.setPaused(true);
    back.hidden = false;
    draw(state);
  };
  const draw = (s: SimState): void => {
    const c = s.town.card!;
    const all = choicesOf(s, c);
    const key = JSON.stringify([s.seed, c, all.map((o) => [o.label, o.does, o.problem])]);
    if (key === drawn) return;
    drawn = key;
    title.textContent = EVENTS[c.id].title;
    says.textContent = EVENTS[c.id].says(s, c);
    note.textContent = `Unanswered in ${hours(c.until - s.tick)}: “${all.at(-1)!.label}”.`;
    list.replaceChildren();
    all.forEach((o, i) => {
      const b = el('button', 'town-choice', list);
      el('b', '', b).textContent = o.label;
      el('i', o.problem ? 'short' : '', b).textContent = o.problem ?? cost(o);
      el('span', '', b).textContent = o.does;
      b.disabled = o.problem !== null;
      b.addEventListener('click', () => {
        close();
        h.choose(c.no, i);
      });
    });
  };
  later.addEventListener('click', close);
  back.addEventListener('click', (e) => e.target === back && close());
  tag.addEventListener('click', () => {
    if (state?.town.card) show();
    else if (state?.town.child) h.look(tileCentre(state.town.child.t % GRID), tileCentre(Math.floor(state.town.child.t / GRID)));
  });

  let seen = '';
  return {
    get open() { return open; },
    show,
    hide: close,
    update(s, firstPerson) {
      state = s;
      const { card: c, child } = s.town;
      if (open && (!c || s.outcome !== 'playing')) close();
      if (open) draw(s);
      let name = '';
      let time = '';
      if (c) (name = EVENTS[c.id].title), (time = firstPerson ? `${key('answer')} · Answer it (${hours(c.until - s.tick)} left)` : `${hours(c.until - s.tick)} left · click to answer`);
      else if (child) {
        const g = generalUnit(s);
        const m = g ? Math.hypot(tileCentre(child.t % GRID) - g.x, tileCentre(Math.floor(child.t / GRID)) - g.z) : 0;
        // In his eyes: near or far, never the spot itself.
        name = 'Find the lost child';
        time = g && firstPerson ? (m < 14 ? 'You hear crying close by' : `Woods to the ${sideOf(s, child.t)} · about ${Math.round(m / 10) * 10} m`) : `Woods to the ${sideOf(s, child.t)} · ${hours(child.until - s.tick)} left`;
      }
      const text = `${name}|${time}|${s.outcome}`;
      if (text === seen) return;
      seen = text;
      tag.hidden = !name || s.outcome !== 'playing';
      tag.classList.toggle('quiet', !c);
      tag.classList.toggle('late', !!c && c.until - s.tick < DAY_TICKS / 6);
      tagName.textContent = name;
      tagTime.textContent = time;
    },
  };
}
