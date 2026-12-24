// 9j: the noble house a town belongs to, chosen before it is founded and never changed: one bonus each
// (owner: no drawbacks, no special units), and the crest made for it, which the rules never read.

import type { SimState } from './types.ts';

/** One house to each of 7m's six wall styles (render/city/clanWalls.ts has the same ids). */
export const NOBLE_IDS = ['frontier', 'bastion', 'merchant', 'royal', 'highland', 'river'] as const;
export type NobleId = (typeof NOBLE_IDS)[number];
export const isNoble = (v: unknown): v is NobleId => NOBLE_IDS.includes(v as NobleId);

/** What each house's bonus is worth: percent more, except the royal one's points of happiness. */
export const NOBLE = { build: 15, men: 10, gold: 15, mood: 5, dug: 15, grown: 15 } as const;

export const PATTERNS = ['plain', 'halves', 'quarters', 'stripes', 'chevron', 'cross'] as const;
export const SYMBOLS = ['oak', 'tower', 'key', 'crown', 'paw', 'fish', 'lantern', 'sword', 'star', 'wheel', 'wheat', 'raven'] as const;
/** How the flag's outer end is cut. */
export const FLAG_CUTS = ['square', 'swallowtail', 'pointed', 'tongues'] as const;
/** The dyes a crest may use. */
export const DYES = {
  red: '#9c2024', orange: '#c4641c', gold: '#dec460', green: '#2f6b35', teal: '#1f6f78', blue: '#22408c',
  purple: '#5a2a78', brown: '#6a4426', black: '#24242a', grey: '#7f8691', cream: '#ece4cc', sky: '#7fb0d8',
} as const;
export type Pattern = (typeof PATTERNS)[number];
export type CrestSymbol = (typeof SYMBOLS)[number];
export type FlagCut = (typeof FLAG_CUTS)[number];
export type Dye = keyof typeof DYES;

export interface Crest {
  pattern: Pattern;
  symbol: CrestSymbol;
  cut: FlagCut;
  /** The cloth, and what is drawn on it. Never the same. */
  field: Dye;
  charge: Dye;
}

/** The crest each house is offered to start from. */
export const HOUSE_CREST: Record<NobleId, Crest> = {
  frontier: { pattern: 'halves', symbol: 'oak', cut: 'square', field: 'green', charge: 'cream' },
  bastion: { pattern: 'quarters', symbol: 'tower', cut: 'square', field: 'black', charge: 'grey' },
  merchant: { pattern: 'stripes', symbol: 'key', cut: 'tongues', field: 'purple', charge: 'gold' },
  royal: { pattern: 'plain', symbol: 'crown', cut: 'swallowtail', field: 'blue', charge: 'gold' },
  highland: { pattern: 'chevron', symbol: 'paw', cut: 'pointed', field: 'orange', charge: 'black' },
  river: { pattern: 'cross', symbol: 'fish', cut: 'swallowtail', field: 'teal', charge: 'cream' },
};

/** A crest from anywhere (an address, a stored choice): what isn't known, or two dyes alike, falls back to the house's own. */
export function readCrest(raw: unknown, house: NobleId): Crest {
  const own = HOUSE_CREST[house];
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = <T extends string>(all: readonly T[], v: unknown, or: T): T => (all.includes(v as T) ? (v as T) : or);
  const dyes = Object.keys(DYES) as Dye[];
  const c: Crest = {
    pattern: pick(PATTERNS, r.pattern, own.pattern), symbol: pick(SYMBOLS, r.symbol, own.symbol), cut: pick(FLAG_CUTS, r.cut, own.cut),
    field: pick(dyes, r.field, own.field), charge: pick(dyes, r.charge, own.charge),
  };
  return c.field === c.charge ? { ...c, field: own.field, charge: own.charge } : c;
}

export interface Noble {
  id: NobleId | null;
  crest: Crest;
  /** Hundredths of a piece the bonus still owes, so 15% of small loads adds up in whole pieces. */
  due: { gold: number; dug: number; grown: number };
}

export const freshNoble = (id: NobleId | null, crest?: Crest): Noble => ({ id, crest: readCrest(crest, id ?? 'royal'), due: { gold: 0, dug: 0, grown: 0 } });

const EARNS = { gold: 'merchant', dug: 'highland', grown: 'river' } as const satisfies Record<keyof Noble['due'], NobleId>;
/** `n` pieces just taken in, with the house's share on top once it comes to a whole piece. */
export function withBonus(s: SimState, what: keyof Noble['due'], n: number): number {
  if (s.noble.id !== EARNS[what] || n <= 0) return n;
  const due = s.noble.due[what] + n * NOBLE[what];
  const more = Math.floor(due / 100);
  s.noble.due[what] = due - more * 100;
  return n + more;
}
/** How fast sites and upgrades go up. */
export const buildPace = (s: SimState): number => (s.noble.id === 'frontier' ? 1 + NOBLE.build / 100 : 1);
/** The town's soldiers' health, as a share of the ordinary. */
export const menHp = (s: SimState): number => (s.noble.id === 'bastion' ? 1 + NOBLE.men / 100 : 1);
export const nobleLift = (s: SimState): number => (s.noble.id === 'royal' ? NOBLE.mood : 0);
