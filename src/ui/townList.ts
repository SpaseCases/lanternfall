// M10: the player's towns: go on with one, rename or delete it, or found a new one in an empty place.
// 26: save one to a file, or open one from a file.

import './townList.css';
import { HOUSES } from '../data/houses.ts';
import type { Play } from '../game/newTown.ts';
import { cardOf, cleanName, FILE_MAX, NAME_MAX, NewerTown, openTown, readTownFile, refusal, SLOTS, type TownCard } from '../game/saves.ts';
import { askToKeep, deleteTown, listTowns, readKept, renameTown, writeTown } from '../core/saveStore.ts';
import { downloadTown } from './downloadTown.ts';
import { shieldPicture } from './crestPicture.ts';
import { foundingScene } from './foundingScene.ts';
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
      const scene = foundingScene(t.crest);
      page.replaceChildren(el('header', '', '', h), scene.view);
      try {
        const { card, text } = await readKept(t.slot);
        if (text === undefined || !card) throw new Error('This town’s save is missing.');
        await scene.up; // on the screen, and moving, before the game's own building holds the page up
        const town = openTown(text);
        const { noble, level, townEvents } = { noble: town.state.noble, level: town.state.level, townEvents: town.state.town.on };
        done({ town: { house: noble.id ?? 'frontier', crest: noble.crest, name: t.name, level, townEvents }, slot: t.slot, open: town, saved: card.saved });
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
        acts.replaceChildren(go, button('Rename', rename), button('Save to file', () => void toFile()), button('Delete', ask));
      };
      const rename = (): void => {
        const box = el('input');
        box.type = 'text';
        box.maxLength = NAME_MAX;
        box.value = t.name;
        box.setAttribute('aria-label', 'New name');
        const keep = async (): Promise<void> => {
          try {
            await renameTown(t.slot, cleanName(box.value));
            await reread();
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
          await deleteTown(t.slot, (kept) => !kept || kept.saved === t.saved);
          bySlot.delete(t.slot);
        } catch (e) {
          if (e instanceof NewerTown) {
            await reread();
            fail('That town was played in another tab since this list was made. Nothing was deleted.');
          } else fail('The town could not be deleted.');
        }
        show();
      };
      const toFile = async (): Promise<void> => {
        try {
          const { text } = await readKept(t.slot);
          if (text === undefined) throw new Error('missing');
          fail(`Saved as ${downloadTown(t.name, text)}.`);
        } catch { fail('The town could not be saved to a file.'); }
      };
      usual();
      card.append(shieldPicture(t.crest, 84), words, acts);
      return card;
    }

    /** The list as it is kept now: another tab may have changed it. */
    async function reread(): Promise<void> {
      const now = await listTowns();
      bySlot.clear();
      for (const t of now) bySlot.set(t.slot, t);
    }

    const chooser = el('input');
    chooser.type = 'file';
    chooser.accept = '.json,application/json';
    chooser.addEventListener('change', () => {
      const file = chooser.files?.[0];
      chooser.value = ''; // the same file may be picked again
      if (file) void fromFile(file);
    });

    async function fromFile(file: File): Promise<void> {
      fail('');
      try {
        if (file.size > FILE_MAX) throw new Error('That file is far too big to be a town.');
        const town = readTownFile(await file.text());
        await reread();
        const free = Array.from({ length: SLOTS }, (_, i) => i).find((i) => !bySlot.has(i));
        if (free === undefined) replace(town);
        else await keep(town, free);
      } catch (e) {
        fail(e instanceof Error ? e.message : 'That file can’t be opened.');
        show();
      }
    }

    /** Puts a town from a file in a slot; `old` is the town the player agreed to lose there. */
    async function keep(town: ReturnType<typeof readTownFile>, slot: number, old?: TownCard): Promise<void> {
      try {
        await writeTown(cardOf(town.state, slot, town.name, Date.now()), town.text, (kept) => kept?.saved === old?.saved);
        askToKeep();
        await reread();
        fail(`${town.name} is here.`);
      } catch (e) {
        await reread().catch(() => {});
        fail(e instanceof NewerTown ? 'That place was changed in another tab. Nothing was written.' : 'The town could not be kept: the browser’s storage is full or blocked.');
      }
      show();
    }

    /** All five places are full: which town goes, asked twice. */
    function replace(town: ReturnType<typeof readTownFile>): void {
      const list = el('div', 'list');
      for (const t of [...bySlot.values()].sort((a, b) => a.slot - b.slot)) {
        const acts = el('div', 'acts');
        const usual = (): void => acts.replaceChildren(button('Replace this one', () => {
          const no = button('Keep it', usual);
          acts.replaceChildren(el('span', 'sure', `Delete ${t.name} for good and keep ${town.name} here?`), button('Replace', () => void keep(town, t.slot, t), 'danger'), no);
          no.focus();
        }));
        usual();
        list.append(el('article', 'town', '', shieldPicture(t.crest, 84), el('div', 'words', '', el('h2', '', t.name), el('span', 'facts', facts(t))), acts));
      }
      page.replaceChildren(el('header', '', '', el('h1', '', 'No empty place'), el('p', '', `Which town should ${town.name} replace?`)), list, el('footer', '', '', button('Cancel', show)));
    }

    function show(): void {
      const list = el('div', 'list');
      for (let i = 0; i < SLOTS; i++) {
        const t = bySlot.get(i);
        list.append(t ? filled(t) : button('Found a new town', () => { page.remove(); done({ slot: i, open: null }); }, 'town empty'));
      }
      page.replaceChildren(el('header', '', '', el('h1', '', 'Your towns'), el('p', '', 'They are saved in this browser, at the start of each season and when you leave.'), note), list, el('footer', '', '', button('Back', () => { page.remove(); done(null); }), button('Open a town from a file', () => chooser.click())));
    }
    if (go) void open(go);
    else show();
  });
}
