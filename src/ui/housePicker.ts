// 9j, M10: the screen before a new town: its name, difficulty and town events over the noble house (its
// walls and its bonus are for good), then its crest.

import './housePicker.css';
import './townList.css';
import { HOUSES } from '../data/houses.ts';
import { lastChoice, type NewTown } from '../game/newTown.ts';
import { NAME_MAX, cleanName } from '../game/saves.ts';
import { LEVELS, type Level } from '../sim/config.ts';
import { DYES, FLAG_CUTS, HOUSE_CREST, NOBLE_IDS, PATTERNS, SYMBOLS, type Crest, type Dye, type NobleId } from '../sim/noble.ts';
import { flagPicture, shieldPicture } from './crestPicture.ts';
import { foundingScene } from './foundingScene.ts';
import { playOpening } from './opening.ts';
import { faceUrl } from './paperFaces.ts';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', ...inside: Node[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  e.append(...inside);
  return e;
}
const CUT_NAME: Record<Crest['cut'], string> = { square: 'Square', swallowtail: 'Swallowtail', pointed: 'Pointed', tongues: 'Three tongues' };
const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

/** Offered as a new town's name, one at random. */
const NAMES = ['Ashford', 'Bramblewick', 'Coldwater', 'Dunmere', 'Eastmarch', 'Fernhollow', 'Greywatch', 'Harrowgate', 'Kestrel Hill', 'Larkmoor', 'Millbrook', 'Northwold', 'Oakhaven', 'Ravensford', 'Stonebridge', 'Thornbury', 'Wolfden'];

/**
 * Shows the screen and answers with the player's choice, or null if they went back to their towns (`back`
 * offers that). After a choice the screen stays up (saying so) until the caller takes it down. `saves`: the
 * browser will keep this town. `story`: the opening plays before the town is made (27).
 */
export function pickHouse(root: HTMLElement, { back, saves, story }: { back: boolean; saves: boolean; story: boolean }): Promise<NewTown | null> {
  const before = lastChoice();
  let house: NobleId = before?.house ?? 'frontier';
  /** Each house keeps the crest being made for it while the player looks at the others. */
  const crests: Record<NobleId, Crest> = { ...HOUSE_CREST, ...(before ? { [before.house]: before.crest } : {}) };
  let name = NAMES[Math.floor(Math.random() * NAMES.length)]!;
  let level: Level = 'normal';
  let townEvents = true;
  const page = el('main', 'newtown');
  root.append(page);

  return new Promise((done) => {
    const show = (title: string, sub: string, body: HTMLElement, ...buttons: HTMLElement[]): void => {
      const h = el('h1', '', title);
      h.tabIndex = -1;
      page.replaceChildren(el('header', '', '', h, el('p', '', sub)), body, el('footer', '', '', ...buttons));
      page.scrollTop = 0;
      h.focus({ preventScroll: true });
    };
    const button = (text: string, go: () => void, cls = ''): HTMLButtonElement => {
      const b = el('button', cls, text);
      b.type = 'button';
      b.addEventListener('click', go);
      return b;
    };

    /** 9s: the ruler's face, cut from paper. */
    const ruler = (id: NobleId): HTMLImageElement => { const i = el('img'); i.src = faceUrl(id); i.alt = ''; i.draggable = false; return i; };

    /** M10: the town's name, how hard it is, and whether town events come. */
    function rules(): HTMLElement {
      const called = el('input');
      called.type = 'text';
      called.maxLength = NAME_MAX;
      called.value = name;
      called.addEventListener('input', () => { name = called.value; });
      const hard = el('div', 'levels');
      hard.setAttribute('role', 'group');
      hard.setAttribute('aria-label', 'Difficulty');
      const bs = (Object.keys(LEVELS) as Level[]).map((l) => {
        const b = button(cap(l), () => { level = l; mark(); });
        hard.append(b);
        return [l, b] as const;
      });
      const mark = (): void => bs.forEach(([l, b]) => b.setAttribute('aria-pressed', String(l === level)));
      mark();
      const events = el('input');
      events.type = 'checkbox';
      events.checked = townEvents;
      events.addEventListener('change', () => { townEvents = events.checked; });
      return el('div', 'rules', '',
        el('label', '', '', el('span', '', 'Name'), called),
        el('div', 'level', '', el('span', '', 'Difficulty'), hard),
        el('label', 'events', '', events, el('span', '', 'Town events: a few choices a year')));
    }

    function houses(): void {
      const grid = el('div', 'houses');
      const next = button('', crest, 'main');
      const cards = NOBLE_IDS.map((id) => {
        const w = HOUSES[id];
        const card = button('', () => { house = id; mark(); }, 'house');
        card.append(
          el('span', 'who', '', ruler(id), shieldPicture(crests[id], 62)),
          el('span', 'words', '', el('strong', '', w.name), el('em', '', w.ruler), el('span', 'story', w.story), el('span', 'bonus', w.bonus), el('span', 'walls', '', el('b', '', 'Walls'), new Text(w.walls))),
        );
        grid.append(card);
        return card;
      });
      const mark = (): void => {
        cards.forEach((c, i) => c.setAttribute('aria-pressed', String(NOBLE_IDS[i] === house)));
        next.textContent = `Choose ${HOUSES[house].name}`;
      };
      mark();
      const leave = back ? [button('Back', () => { page.remove(); done(null); })] : [];
      show('Found a new town', `${saves ? '' : 'This browser won’t keep saves, so this town is lost when you close the page. '}Your house’s bonus and walls stay with the town for good.`, el('div', 'found', '', rules(), grid), ...leave, next);
    }

    function crest(): void {
      const view = el('div', 'view');
      const tools = el('div', 'tools');
      const paints: (() => void)[] = [];
      const set = (c: Partial<Crest>): void => {
        crests[house] = { ...crests[house], ...c };
        for (const p of paints) p();
      };
      const row = <T extends string>(name: string, cls: string, all: readonly T[], label: (v: T) => string, now: () => T, pick: (v: T) => void, look: (b: HTMLButtonElement, v: T) => void): void => {
        const box = el('div', `choices ${cls}`);
        const id = `pick-${cls}`;
        const head = el('h2', '', name);
        head.id = id;
        box.setAttribute('role', 'group');
        box.setAttribute('aria-labelledby', id);
        const bs = all.map((v) => {
          const b = button('', () => pick(v));
          b.title = label(v);
          b.setAttribute('aria-label', label(v));
          box.append(b);
          return b;
        });
        paints.push(() => bs.forEach((b, i) => { b.setAttribute('aria-pressed', String(all[i] === now())); look(b, all[i]!); }));
        tools.append(el('section', '', '', head, box));
      };
      const mine = (): Crest => crests[house];
      row('Pattern', 'pattern', PATTERNS, cap, () => mine().pattern, (pattern) => set({ pattern }), (b, pattern) => b.replaceChildren(shieldPicture({ ...mine(), pattern }, 46)));
      row('Symbol', 'symbol', SYMBOLS, cap, () => mine().symbol, (symbol) => set({ symbol }), (b, symbol) => b.replaceChildren(shieldPicture({ ...mine(), pattern: 'plain', symbol }, 46)));
      row('Flag', 'cut', FLAG_CUTS, (c) => CUT_NAME[c], () => mine().cut, (cut) => set({ cut }), (b, cut) => b.replaceChildren(flagPicture({ ...mine(), cut }, 38)));
      const dyes = Object.keys(DYES) as Dye[];
      const dip = (b: HTMLButtonElement, d: Dye): void => void (b.style.background = DYES[d]);
      // The dye the other one has: they change places, so the two are never alike.
      row('Cloth', 'field', dyes, cap, () => mine().field, (field) => set(field === mine().charge ? { field, charge: mine().field } : { field }), dip);
      row('Drawing', 'charge', dyes, cap, () => mine().charge, (charge) => set(charge === mine().field ? { charge, field: mine().charge } : { charge }), dip);
      paints.push(() => view.replaceChildren(el('div', 'pole', '', flagPicture(mine(), 190)), shieldPicture(mine(), 210)));
      for (const p of paints) p();
      show(`The crest of ${HOUSES[house].name}`, 'It flies on your buildings and rides on your soldiers’ shields.', el('div', 'maker', '', view, tools),
        button('Back', houses), button('Use the house’s own', () => set(HOUSE_CREST[house])), button('Found the town', async () => {
          if (story) await playOpening(mine());
          // 12b: the opening is still fading off; the game must not hold the page up before it has gone.
          const gone = new Promise((r) => setTimeout(r, story ? 900 : 0));
          const called = cleanName(name);
          const scene = foundingScene(mine());
          show(`Founding ${called}…`, HOUSES[house].bonus, scene.view);
          // The scene is on the screen, and moving, before the game's own building holds the page up.
          void Promise.all([scene.up, gone]).then(() => done({ house, crest: mine(), name: called, level, townEvents }));
        }, 'main'));
    }
    houses();
  });
}
