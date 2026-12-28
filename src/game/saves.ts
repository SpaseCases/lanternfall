// M10: a saved town, as text: the versioned sim state, the paths worn into its ground (they live beside
// the state: render/paths.ts) and its name; and the card that stands for it in the list of towns, small
// enough to read without opening the town. Pure: core/saveStore.ts keeps both.

import { LEVELS, SIM_VERSION, type Level, type Season } from '../sim/config.ts';
import { dayIndex, seasonOf, yearOf } from '../sim/clock.ts';
import { villagerCount } from '../sim/economy.ts';
import { migrate, OLDEST } from '../sim/migrate.ts';
import { isNoble, readCrest, type Crest, type NobleId } from '../sim/noble.ts';
import { seatLevel, seatName } from '../sim/seat.ts';
import type { SimState } from '../sim/types.ts';
import { packPaths, pathsOf } from '../render/paths.ts';

/** How many towns are kept (owner, 2026-12-24: five). */
export const SLOTS = 5;
export const NAME_MAX = 24;
/** 26: in sessionStorage: the slot to open when the page has loaded again. */
export const REOPEN = 'lanternfall.reopen';

export interface TownCard {
  slot: number;
  name: string;
  /** SIM_VERSION when it was saved. */
  version: number;
  /** When, in ms since 1970. */
  saved: number;
  house: NobleId;
  crest: Crest;
  level: Level;
  day: number;
  season: Season;
  year: number;
  /** The main building: camp, hall, manor or keep. */
  seat: string;
  people: number;
  outcome: SimState['outcome'];
}

export interface OpenTown { state: SimState; paths: unknown }

/** A name without stray spaces, never empty and never too long. */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim() || 'Unnamed town';
}

export function cardOf(s: SimState, slot: number, name: string, saved: number): TownCard {
  return {
    slot, name: cleanName(name), version: s.version, saved,
    house: s.noble.id ?? 'frontier', crest: s.noble.crest, level: s.level,
    day: dayIndex(s.tick) + 1, season: seasonOf(s.tick), year: yearOf(s.tick),
    seat: seatName(seatLevel(s)), people: villagerCount(s), outcome: s.outcome,
  };
}

export const packTown = (s: SimState): string => JSON.stringify({ state: s, paths: packPaths(pathsOf(s)) });

/** The town in a saved text. Throws with words for the player if it can't be opened. */
export function openTown(text: string): OpenTown {
  let raw: { state?: unknown; paths?: unknown } | null;
  try {
    raw = JSON.parse(text) as typeof raw;
  } catch {
    throw new Error('This town’s save is damaged and can’t be opened.');
  }
  return { state: migrate(raw?.state), paths: raw?.paths };
}

/** 26: whether what a slot keeps now may be written over or deleted. */
export type Fits = (kept: TownCard | undefined) => boolean;

/** 26: it may not: another tab has played this town further (`kept`), or deleted it (undefined). Nothing was written. */
export class NewerTown extends Error {
  kept: TownCard | undefined;
  constructor(kept: TownCard | undefined) {
    super(kept ? 'This town was played further in another tab.' : 'This town was deleted in another tab.');
    this.kept = kept;
  }
}

/** 26: the largest town file that is read (a grown town is about 1 MB). */
export const FILE_MAX = 8_000_000;

export const fileName = (name: string): string => `${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-') || 'town'}.json`;

/** 26: a town as a file: `packTown`'s text with the game's mark and the town's name. */
export const townFile = (name: string, text: string): string => `{"game":"lanternfall","name":${JSON.stringify(name)},${text.slice(1)}`;

/** What `createState` makes, by kind (`any`: null in a new town). A test holds it to the state. */
export const TOWN_SHAPE: Record<string, readonly string[]> = {
  number: ['version', 'seed', 'tick', 'rng', 'nextId', 'gridRev', 'pathRev', 'roadRev', 'lightRev', 'walkRev', 'wood', 'stone', 'bread', 'veg', 'berries', 'meat', 'fish', 'smoked', 'eggs', 'milk', 'hay', 'wool', 'flax', 'cloth', 'wheat', 'flour', 'barley', 'ale', 'ore', 'coal', 'copper', 'goldore', 'iron', 'steel', 'weapons', 'steelarms', 'wares', 'gold', 'nodeRev', 'reserve', 'territoryRev', 'bushRev', 'keepHit', 'fireRev', 'horses', 'foal', 'nextRaid', 'spawnTimer', 'tax', 'eventSeq'],
  boolean: ['lightsOut', 'territory'],
  string: ['level', 'outcome'],
  array: ['grid', 'roads', 'cobbles', 'nodes', 'regions', 'warlords', 'buildings', 'fields', 'dead', 'yards', 'pastures', 'bushes', 'herds', 'deer', 'waters', 'catches', 'logs', 'ruins', 'waiting', 'watch', 'units', 'arrows', 'bolts', 'shots', 'bursts', 'wild', 'ash', 'lines', 'pools', 'raids', 'ladders', 'squads', 'scouting', 'strikes', 'events'],
  object: ['spoil', 'owed', 'plunder', 'story', 'general', 'mercs', 'mood', 'trade', 'town', 'parley', 'noble', 'stats'],
  any: ['coming', 'muster', 'weather'],
};

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whether a migrated state has the shape of a town, far enough to be listed and opened. */
function isTown(s: SimState): boolean {
  const o = s as unknown as Record<string, unknown>;
  const kinds = Object.entries(TOWN_SHAPE).every(([kind, keys]) => keys.every((k) =>
    kind === 'any' ? k in o : kind === 'array' ? Array.isArray(o[k]) : kind === 'object' ? plain(o[k]) : typeof o[k] === kind));
  if (!kinds || !(s.level in LEVELS) || !['playing', 'won', 'lost'].includes(s.outcome)) return false;
  if (![s.units, s.buildings, s.events].every((list) => (list as unknown[]).every(plain))) return false;
  const { id, crest } = s.noble;
  return (id === null || isNoble(id)) && JSON.stringify(readCrest(crest, id ?? 'royal')) === JSON.stringify(crest);
}

/** 26: the town in a file from anywhere: read as data only. Throws with words for the player. */
export function readTownFile(raw: string): { name: string; state: SimState; text: string } {
  const not = 'That file is no Lanternfall town.';
  const damaged = 'That file is damaged and can’t be opened.';
  if (raw.length > FILE_MAX) throw new Error('That file is far too big to be a town.');
  let file: unknown;
  try {
    file = JSON.parse(raw);
  } catch {
    throw new Error(raw.startsWith('{"game":"lanternfall"') ? damaged : not);
  }
  if (!plain(file) || file.game !== 'lanternfall' || !plain(file.state) || typeof file.state.version !== 'number') throw new Error(not);
  const why = refusal(file.state.version);
  if (why) throw new Error(why);
  const paths = Array.isArray(file.paths) ? file.paths : [];
  try {
    const state = migrate(file.state);
    if (!isTown(state)) throw new Error(damaged);
    cardOf(state, 0, '', 0);
    return { name: cleanName(typeof file.name === 'string' ? file.name : ''), state, text: JSON.stringify({ state, paths }) };
  } catch {
    throw new Error(damaged);
  }
}

/** Why a town saved by `version` can't be opened, or null if it can. */
export function refusal(version: number): string | null {
  if (version < OLDEST) return 'Saved by an older version of the game. The rules have changed too much since then to open it.';
  if (version > SIM_VERSION) return 'Saved by a newer version of the game. Reload the page to get that version.';
  return null;
}
