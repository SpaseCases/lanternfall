// M10: a saved town, as text: the versioned sim state, the paths worn into its ground (they live beside
// the state: render/paths.ts) and its name; and the card that stands for it in the list of towns, small
// enough to read without opening the town. Pure: core/saveStore.ts keeps both.

import { SIM_VERSION, type Level, type Season } from '../sim/config.ts';
import { dayIndex, seasonOf, yearOf } from '../sim/clock.ts';
import { villagerCount } from '../sim/economy.ts';
import { migrate, OLDEST } from '../sim/migrate.ts';
import type { Crest, NobleId } from '../sim/noble.ts';
import { seatLevel, seatName } from '../sim/seat.ts';
import type { SimState } from '../sim/types.ts';
import { packPaths, pathsOf } from '../render/paths.ts';

/** How many towns are kept (owner, 2026-12-24: five). */
export const SLOTS = 5;
export const NAME_MAX = 24;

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

/** Why a town saved by `version` can't be opened, or null if it can. */
export function refusal(version: number): string | null {
  if (version < OLDEST) return 'Saved by an older version of the game. The rules have changed too much since then to open it.';
  if (version > SIM_VERSION) return 'Saved by a newer version of the game. Reload the page to get that version.';
  return null;
}
