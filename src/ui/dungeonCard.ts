// 34: the warlords you hold, as a paper page: once by itself when one is taken (bound before the gate: ransom, dungeon or truce),
// after that from the main building's panel (behind bars: how long, the signs that he's getting out, ransom or free him). The
// game is paused while it is open. Dressed by parleyCard.css. Reads the sim, never writes it.

import './parleyCard.css';
import './dungeonCard.css';
import { prisoners } from '../sim/chiefs.ts';
import { CHIEF, LORDS, type LordId } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';
import { CELL_H, CELL_W, cellSvg, gateSvg } from './dungeonArt.ts';
import { VOICES } from './lordWords.ts';
import { GOLD, PALE, papered, sheet, slip } from './paper.ts';
import { prisonerLines } from './siegeWords.ts';

export interface DungeonView {
  readonly open: boolean;
  visit(lord: LordId): void;
  hide(): void;
  /** `busy`: he is in first person, or another card is open: a new prisoner's page waits. */
  update(s: SimState, busy: boolean): void;
}
interface Choice { label: string; cost: string; does: string; colour: string; off: boolean; go(): void }

const STONE = '#c6c0ad';
const cap = (w: string): string => w[0]!.toUpperCase() + w.slice(1);

/**
 * The picture, drawn once onto a canvas: its hundred papers take about 0.4 s, and an <img> of them is drawn anew on every frame
 * of the slide-in. The last one is kept.
 */
let last: { svg: string; canvas: HTMLCanvasElement } | null = null;
function scene(svg: string): HTMLCanvasElement {
  if (last?.svg === svg) return last.canvas;
  const canvas = document.createElement('canvas');
  const k = Math.min(devicePixelRatio, 1.5);
  canvas.width = Math.round(CELL_W * k);
  canvas.height = Math.round(CELL_H * k);
  canvas.className = 'dungeon-scene';
  last = { svg, canvas };
  const img = new Image();
  img.onload = () => {
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.classList.add('drawn');
  };
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  return canvas;
}

export function mountDungeonCard(root: HTMLElement, h: { ransom(lord: LordId): void; free(lord: LordId): void; setPaused(on: boolean): void; paused(): boolean }): DungeonView {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  const back = el('div', 'parley-back', root);
  back.hidden = true;
  const card = el('div', 'parley dungeon', back);
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  papered(card, (w, k) => { card.style.setProperty('--sheet', sheet(w, k)); return ''; });

  let state: SimState | null = null;
  let who: LordId | null = null;
  let taken = false; // The page of the day he's taken, not the dungeon's.
  let wasPaused = false;
  let drawn = '';
  /** Prisoners whose first page has been up, by who and since when. Those of a town just opened count as seen. */
  let seen = new Set<string>();
  const mark = (w: { id: LordId; since: number }): string => `${w.id} ${w.since}`;

  const close = (): void => {
    if (!who) return;
    who = null;
    drawn = '';
    back.hidden = true;
    h.setPaused(wasPaused);
  };
  const show = (lord: LordId, first: boolean): void => {
    if (who || !state) return;
    who = lord;
    taken = first;
    wasPaused = h.paused();
    h.setPaused(true);
    back.hidden = false;
    draw(state);
  };
  function draw(s: SimState): void {
    const w = prisoners(s).find((o) => o.id === who);
    if (!w || s.outcome !== 'playing') return close();
    const o = prisonerLines(s, w);
    const key = JSON.stringify([w, o, taken]);
    if (key === drawn) return;
    drawn = key;
    const him = LORDS[w.id].their === 'her' ? 'her' : 'him';
    const act = (go: (lord: LordId) => void) => (): void => { close(); go(w.id); };
    const choices: Choice[] = [
      { label: `Ransom ${him}`, cost: `${CHIEF.gold} gold`, does: o.ransom, colour: GOLD, off: o.why !== null, go: act(h.ransom) },
      ...(taken && w.dungeon ? [{ label: `Keep ${him} in the dungeon`, cost: '', does: o.keep, colour: STONE, off: false, go: close }] : []),
      { label: `Free ${him} for a truce`, cost: 'Risky', does: o.free, colour: PALE, off: o.why !== null, go: act(h.free) },
    ];
    card.replaceChildren();
    const gate = taken || !w.dungeon;
    card.append(scene(gate ? gateSvg(w.id) : cellSvg(w.id, o.days, w.signs as 0 | 1 | 2)));
    const head = el('h2', '', card, cap(LORDS[w.id].name));
    head.tabIndex = -1;
    el('h3', '', card, taken ? 'is your prisoner' : o.since);
    el('p', '', card, `“${VOICES[w.id].held[gate ? 0 : 1 + w.signs]}”`);
    if (!taken || !w.dungeon) el('p', w.signs || !w.dungeon ? 'dungeon-sign' : '', card, o.text);
    if (o.why) el('p', 'dungeon-sign', card, o.why);
    const list = el('div', 'parley-choices', card);
    for (const c of choices) {
      const b = el('button', 'parley-choice', list);
      b.type = 'button';
      papered(b, (x, y) => slip(x, y, c.colour));
      el('b', '', b, c.label);
      if (c.cost) el('i', '', b, c.cost);
      el('span', '', b, c.does);
      b.disabled = c.off;
      b.addEventListener('click', c.go);
    }
    const foot = el('div', 'parley-foot', card);
    el('span', '', foot, taken ? 'You can come back to this at your main building.' : '');
    const later = el('button', '', foot, taken ? 'Decide later' : 'Back to town');
    later.type = 'button';
    later.addEventListener('click', close);
    head.focus({ preventScroll: true });
  }
  back.addEventListener('click', (e) => e.target === back && close());

  return {
    get open() { return who !== null; },
    visit: (lord) => show(lord, false),
    hide: close,
    update(s, busy) {
      if (s !== state) {
        close();
        state = s;
        seen = new Set(prisoners(s).map(mark));
      }
      if (who) return draw(s);
      if (busy || s.outcome !== 'playing') return;
      // Not in the middle of the fight: nobody can come for him before the raid is over.
      const next = prisoners(s).find((w) => !seen.has(mark(w)));
      if (!next || s.raids.some((r) => !r.done)) return;
      seen.add(mark(next));
      show(next.id, true);
    },
  };
}
