// 9j: what the player chose for a new town before it is founded: its noble house and its crest. The
// screen (src/ui/housePicker.ts) fills it in, then the game starts; the address can too
// (?house=river&crest=cross.fish.swallowtail.teal.cream), for checks and pictures.

import { HOUSE_CREST, isNoble, readCrest, type Crest, type NobleId } from '../sim/noble.ts';

export interface NewTown { house: NobleId; crest: Crest }

export const crestText = (c: Crest): string => [c.pattern, c.symbol, c.cut, c.field, c.charge].join('.');
/** A crest from its text; a house's name alone is that house's own. */
export function crestFromText(t: string, house: NobleId): Crest {
  if (isNoble(t)) return HOUSE_CREST[t];
  const [pattern, symbol, cut, field, charge] = t.split('.');
  return readCrest({ pattern, symbol, cut, field, charge }, house);
}

/** The address's choice, or null: then the player is asked. `clan` is the name 7m's checks used. */
export function chosenInAddress(q: URLSearchParams): NewTown | null {
  const house = q.get('house') ?? q.get('clan');
  return isNoble(house) ? { house, crest: crestFromText(q.get('crest') ?? house, house) } : null;
}

let chosen: NewTown = { house: 'frontier', crest: HOUSE_CREST.frontier };
export const newTown = (): NewTown => chosen;
export const choose = (t: NewTown): void => { chosen = t; };

const LAST = 'lanternfall.crest';
/** The last crest the player made is offered again for the same house. */
export function lastChoice(): NewTown | null {
  try {
    const r = JSON.parse(localStorage.getItem(LAST) ?? 'null') as { house?: unknown; crest?: unknown } | null;
    return r && isNoble(r.house) ? { house: r.house, crest: readCrest(r.crest, r.house) } : null;
  } catch { return null; }
}
export function keepChoice(t: NewTown): void {
  try { localStorage.setItem(LAST, JSON.stringify(t)); } catch { /* private window: nothing kept */ }
}
