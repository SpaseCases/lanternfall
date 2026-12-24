// M10: the player's towns: go on with one, rename or delete it, or found a new one in an empty place.

import './townList.css';
import { HOUSES } from '../data/houses.ts';
import type { Play } from '../game/newTown.ts';
import { cleanName, NAME_MAX, openTown, refusal, SLOTS, type TownCard } from '../game/saves.ts';
import { deleteTown, readTown, writeCard } from '../core/saveStore.ts';
import { shieldPicture } from './crestPicture.ts';
import { el } from './housePicker.ts';

const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);
const when = (ms: number): string => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const facts = (t: TownCard): string =>
  t.outcome === 'lost' ? `Fell on day ${t.day}` : `${cap(t.season)}, year ${t.year} · day ${t.day} · ${cap(t.seat)} · ${t.people} ${t.people === 1 ? 'villager' : 'villagers'}${t.outcome === 'won' ? ' · Great Siege won' : ''}`;

/** A town to go on with (`open`), or the empty slot a new one goes in. The screen stays up while a town opens. */
export type TownPick = Play | { slot: number; open: null };
/** `open`: a town to open straight away (Continue on the title screen). Null: back to the title. */

export function pickTown(root: HTMLElement, towns: TownCard[], go?: TownCard): Promise<TownPick | null> {
  const page = el('main', 'newtown towns');
  root.append(page);
  const bySlot = new Map(towns.map((t) => [t.slot, t]));

  return new Promise((done) => {
    const button = (text: string, go: () => void, cls = ''): HTMLButtonElement => {
      const b = el('button', cls, text);
      b.type = 'button';
      b.addEventListener('click', go);
      return b;
    };
    /** What went wrong, under the title. */
    const note = el('p', 'note');
    note.setAttribute('role', 'alert');
    const fail = (words: string): void => { note.textContent = words; };

    async function open(t: TownCard): Promise<void> {
      const h = el('h1', '', `Opening ${t.name}…`);
      page.replaceChildren(el('header', '', '', h), el('div', 'wait', '', shieldPicture(t.crest, 210)));
      try {
        const text = await readTown(t.slot);
        if (text === undefined) throw new Error('This town’s save is missing.');
        // The words reach the screen before the game's own building holds it up.
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        const town = openTown(text);
        const { noble, level, townEvents } = { noble: town.state.noble, level: town.state.level, townEvents: town.state.town.on };
        done({ town: { house: noble.id ?? 'frontier', crest: noble.crest, name: t.name, level, townEvents }, slot: t.slot, open: town });
      } catch (e) {
        fail(e instanceof Error ? e.message : 'This town can’t be opened.');
        show();
      }
    }

    function filled(t: TownCard): HTMLElement {
      const card = el('article', 'town');
      const why = refusal(t.version);
      const words = el('div', 'words', '', el('h2', '', t.name), el('span', 'facts', facts(t)), el('span', 'more', `${HOUSES[t.house].name} · ${cap(t.level)} · saved ${when(t.saved)}`));
      if (why) words.append(el('span', 'why', why));
      const acts = el('div', 'acts');
      const usual = (): void => {
        const go = button(t.outcome === 'lost' ? 'Look back' : 'Continue', () => void open(t), 'main');
        go.disabled = why !== null;
        acts.replaceChildren(go, button('Rename', rename), button('Delete', ask));
      };
      const rename = (): void => {
        const box = el('input');
        box.type = 'text';
        box.maxLength = NAME_MAX;
        box.value = t.name;
        box.setAttribute('aria-label', 'New name');
        const keep = async (): Promise<void> => {
          const next = { ...t, name: cleanName(box.value) };
          try {
            await writeCard(next);
            bySlot.set(t.slot, next);
          } catch { fail('The new name could not be saved.'); }
          show();
        };
        box.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') void keep();
          else if (e.key === 'Escape') show();
        });
        words.firstElementChild!.replaceWith(box);
        acts.replaceChildren(button('Save name', () => void keep(), 'main'), button('Cancel', show));
        box.select();
      };
      const ask = (): void => {
        const no = button('Keep it', usual);
        acts.replaceChildren(el('span', 'sure', `Delete ${t.name} for good?`), button('Delete', () => void remove(), 'danger'), no);
        no.focus();
      };
      const remove = async (): Promise<void> => {
        try {
          await deleteTown(t.slot);
          bySlot.delete(t.slot);
        } catch { fail('The town could not be deleted.'); }
        show();
      };
      usual();
      card.append(shieldPicture(t.crest, 84), words, acts);
      return card;
    }

    function show(): void {
      const list = el('div', 'list');
      for (let i = 0; i < SLOTS; i++) {
        const t = bySlot.get(i);
        list.append(t ? filled(t) : button('Found a new town', () => { page.remove(); done({ slot: i, open: null }); }, 'town empty'));
      }
      page.replaceChildren(el('header', '', '', el('h1', '', 'Your towns'), el('p', '', 'They are saved in this browser, at the start of each season and when you leave.'), note), list, el('footer', '', '', button('Back', () => { page.remove(); done(null); })));
    }
    if (go) void open(go);
    else show();
  });
}
