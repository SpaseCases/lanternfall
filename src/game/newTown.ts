// 9j, M10: the town about to be played, settled before main.ts loads: its noble house and crest, name,
// difficulty and town events, and the slot it's saved in. The screens (src/ui/townList.ts, housePicker.ts)
// fill it in; the address can too (?house=river&crest=cross.fish.swallowtail.teal.cream&level=hard&events=off),
// for checks and pictures: such a town has no slot and is never saved.

import { LEVELS, type Level } from '../sim/config.ts';
import { HOUSE_CREST, isNoble, readCrest, type Crest, type NobleId } from '../sim/noble.ts';

import type { OpenTown } from './saves.ts';

export interface Arms { house: NobleId; crest: Crest }
export interface NewTown extends Arms { name: string; level: Level; townEvents: boolean }
/** `slot`: where it's saved, or null; `open`: the saved town to go on with, or null for a new one; `saved`: when that was saved. */
export interface Play { town: NewTown; slot: number | null; open: OpenTown | null; saved?: number }

export const crestText = (c: Crest): string => [c.pattern, c.symbol, c.cut, c.field, c.charge].join('.');
/** A crest from its text; a house's name alone is that house's own. */
export function crestFromText(t: string, house: NobleId): Crest {
  if (isNoble(t)) return HOUSE_CREST[t];
  const [pattern, symbol, cut, field, charge] = t.split('.');
  return readCrest({ pattern, symbol, cut, field, charge }, house);
}

/** The address's choice, or null: then the player is asked. `clan` is the name 7m's checks used. */
export function chosenInAddress(q: URLSearchParams): Arms | null {
  const house = q.get('house') ?? q.get('clan');
  return isNoble(house) ? { house, crest: crestFromText(q.get('crest') ?? house, house) } : null;
}

/** The address's difficulty (`?level=easy|normal|hard`) and town events (`?events=off`). */
export const rulesInAddress = (q: URLSearchParams): Pick<NewTown, 'level' | 'townEvents'> =>
  ({ level: (Object.keys(LEVELS) as Level[]).find((l) => l === q.get('level')) ?? 'normal', townEvents: q.get('events') !== 'off' });

let chosen: Play = { town: { house: 'frontier', crest: HOUSE_CREST.frontier, name: '', level: 'normal', townEvents: true }, slot: null, open: null };
export const newTown = (): NewTown => chosen.town;
export const play = (): Play => chosen;
export const choose = (p: Play): void => { chosen = p; };

const LAST = 'lanternfall.crest';
/** The last crest the player made is offered again for the same house. */
export function lastChoice(): Arms | null {
  try {
    const r = JSON.parse(localStorage.getItem(LAST) ?? 'null') as { house?: unknown; crest?: unknown } | null;
    return r && isNoble(r.house) ? { house: r.house, crest: readCrest(r.crest, r.house) } : null;
  } catch { return null; }
}
export function keepChoice({ house, crest }: Arms): void {
  try { localStorage.setItem(LAST, JSON.stringify({ house, crest })); } catch { /* private window: nothing kept */ }
}
