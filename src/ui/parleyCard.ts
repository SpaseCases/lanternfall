// 9s: the warlords on screen. A tag at the side when one sends word; the card it opens, with him in the
// corner and your answers beside him; your own ruler speaking the answer before it goes; and a small note
// when he speaks up (first met, his band seen, after a raid, when he falls). The game is paused while the
// card is open. Reads the sim, never writes it.

import { key } from '../game/binds.ts';
import './parleyCard.css';
import { HOUSES } from '../data/houses.ts';
import { DAY_TICKS, LORDS, PARLEY, TICK_HZ, type LordId } from '../sim/config.ts';
import { parleyChoices } from '../sim/parley.ts';
import type { ParleyCard, SimState } from '../sim/types.ts';
import { parleyWords, REPLIES, STANCE, VOICES } from './lordWords.ts';
import { GOLD, PALE, papered, RED, sheet, slip } from './paper.ts';
import { faceUrl, type FaceId } from './paperFaces.ts';

export interface ParleyView {
  readonly open: boolean;
  /** Opens the card if one is waiting. */
  show(): void;
  hide(): void;
  update(s: SimState, firstPerson: boolean): void;
}

/** How long a note stays (ms), and how old a word may be and still be worth showing (ticks). */
const NOTE = 9000;
const FRESH = 5 * TICK_HZ;

const cap = (w: string): string => w[0]!.toUpperCase() + w.slice(1);
const hours = (ticks: number): string => {
  const h = Math.max(1, Math.ceil((ticks / DAY_TICKS) * 24));
  return `${h} hour${h === 1 ? '' : 's'}`;
};
const asks = (c: ParleyCard): string => `${c.price} ${c.kind === 'demand' ? 'gold' : PARLEY.wants[c.lord]}`;

export function mountParleyCard(root: HTMLElement, h: { choose(no: number, choice: number): void; setPaused(on: boolean): void; paused(): boolean }): ParleyView {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  /** The sheet behind it, drawn at its size. */
  const onSheet = (e: HTMLElement, plain: boolean): void => papered(e, (w, k) => { e.style.setProperty('--sheet', sheet(w, k, plain)); return ''; });
  const picture = (parent: HTMLElement, cls = ''): HTMLImageElement => {
    const i = el('img', cls, parent);
    i.alt = '';
    i.draggable = false;
    return i;
  };
  const show1 = (i: HTMLImageElement, id: FaceId): void => { if (i.dataset.face !== id) (i.dataset.face = id), (i.src = faceUrl(id)); };

  const tag = el('button', 'lord-tag', root);
  tag.type = 'button';
  const tagFace = picture(tag);
  const tagName = el('b', '', tag);
  const tagTime = el('span', '', tag);
  tag.hidden = true;
  onSheet(tag, true);
  const note = el('div', 'lord-note', root);
  note.setAttribute('role', 'status');
  const noteFace = picture(note);
  const noteName = el('b', '', note);
  const noteSays = el('p', '', note);
  note.hidden = true;
  onSheet(note, true);
  const back = el('div', 'parley-back', root);
  back.hidden = true;
  const card = el('div', 'parley', back);
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  onSheet(card, false);

  let open = false;
  let wasPaused = false;
  let state: SimState | null = null;
  let drawn = '';
  let noteTimer = 0;

  const close = (): void => {
    if (!open) return;
    open = false;
    back.hidden = true;
    drawn = '';
    h.setPaused(wasPaused);
  };
  /** One side of the talk: a face in the corner, his words, what can be chosen, and a line at the foot. */
  function page(face: FaceId, title: string, sub: string, says: readonly string[], choices: { label: string; cost: string; does: string; colour: string; off?: boolean; go(): void }[], foot: string, later: string, onLater: () => void): void {
    card.replaceChildren();
    show1(picture(card, 'parley-face'), face);
    const head = el('h2', '', card, title);
    head.tabIndex = -1;
    el('h3', '', card, sub);
    for (const w of says) el('p', '', card, w);
    const list = el('div', 'parley-choices', card);
    for (const c of choices) {
      const b = el('button', 'parley-choice', list);
      b.type = 'button';
      papered(b, (w, k) => slip(w, k, c.colour));
      el('b', '', b, c.label);
      if (c.cost) el('i', '', b, c.cost);
      if (c.does) el('span', '', b, c.does);
      b.disabled = !!c.off;
      b.addEventListener('click', c.go);
    }
    const f = el('div', 'parley-foot', card);
    el('span', '', f, foot);
    const l = el('button', '', f, later);
    l.type = 'button';
    l.addEventListener('click', onLater);
    head.focus({ preventScroll: true });
  }
  function ask(s: SimState, c: ParleyCard): void {
    const all = parleyChoices(s, c);
    const key = JSON.stringify([s.seed, c, all.map((o) => o.problem)]);
    if (key === drawn) return;
    drawn = key;
    const ruler = s.noble.id ? HOUSES[s.noble.id].ruler : 'your town';
    page(
      c.lord, cap(LORDS[c.lord].name), `${c.kind === 'truce' ? 'offers a truce to' : c.kind === 'threat' ? 'sends a warning to' : 'sends word to'} ${ruler}`,
      [...(c.first ? [VOICES[c.lord].said.met] : []), ...parleyWords(c.lord, c.kind, asks(c))],
      all.map((o, i) => ({
        label: i === 1 && c.kind !== 'truce' ? VOICES[c.lord].back[c.kind] : o.label,
        cost: o.problem ?? (o.gold ? `${o.gold} gold` : o.wood ? `${o.wood} wood` : o.food ? `${o.food} food` : o.risky ? 'Risky' : 'Free'),
        does: o.does, colour: i === 0 ? GOLD : o.risky || i === 1 ? RED : PALE, off: o.problem !== null,
        go: () => reply(s, c, i),
      })),
      `${LORDS[c.lord].their === 'her' ? 'She' : 'He'} waits ${hours(c.until - s.tick)}. No answer means “${all.at(-1)!.label}”.`, 'Decide later', close,
    );
  }
  /** Your ruler says it; only then does it go. */
  function reply(s: SimState, c: ParleyCard, i: number): void {
    const send = (): void => {
      close();
      h.choose(c.no, i);
    };
    const id = s.noble.id;
    if (!id) return send();
    const house = HOUSES[id];
    const o = parleyChoices(s, c)[i]!;
    drawn = 'reply';
    page(id, house.ruler, `answers ${LORDS[c.lord].name}`, [REPLIES[id][STANCE[c.kind][i]!]],
      [{ label: 'Send the rider', cost: '', does: o.does, colour: GOLD, go: send }], '', 'Think again', () => { drawn = ''; ask(s, c); });
  }
  const show = (): void => {
    if (open || !state?.parley.card) return;
    open = true;
    wasPaused = h.paused();
    h.setPaused(true);
    back.hidden = false;
    ask(state, state.parley.card);
  };
  back.addEventListener('click', (e) => e.target === back && close());
  tag.addEventListener('click', show);
  const hush = (): void => void (note.hidden = true);
  note.addEventListener('click', hush);

  /** Which town, and the last word shown in it. */
  let town: number | null = null;
  let heard = 0;
  let seen = '';
  return {
    get open() { return open; },
    show,
    hide: close,
    update(s, firstPerson) {
      if (town !== s.seed || (s.parley.words < heard)) (town = s.seed), (heard = s.parley.word && s.tick - s.parley.word.tick > FRESH ? s.parley.words : 0), hush();
      state = s;
      const c = s.parley.card;
      if (open && (!c || s.outcome !== 'playing')) close();
      if (open && drawn !== 'reply') ask(s, c!);
      const w = s.parley.word;
      if (w && w.no > heard) {
        heard = w.no;
        say(w.lord, w.first && w.moment !== 'met' ? `${VOICES[w.lord].said.met} ${VOICES[w.lord].said[w.moment]}` : VOICES[w.lord].said[w.moment]);
      }
      const left = c ? hours(c.until - s.tick) : '';
      const text = c && s.outcome === 'playing' ? `${c.lord}|${left}|${firstPerson}` : '';
      if (text === seen) return;
      seen = text;
      tag.hidden = !text;
      if (!c) return;
      show1(tagFace, c.lord);
      tagName.textContent = cap(LORDS[c.lord].name);
      tagTime.textContent = firstPerson ? `${key('answer')} to answer · ${left}` : `${c.kind === 'truce' ? 'Offers a truce' : 'Sends word'} · ${left}`;
    },
  };
  function say(lord: LordId, words: string): void {
    show1(noteFace, lord);
    noteName.textContent = cap(LORDS[lord].name);
    noteSays.textContent = `“${words}”`;
    note.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = window.setTimeout(hush, NOTE);
  }
}
