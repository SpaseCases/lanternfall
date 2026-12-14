// Every tuning number the simulation uses. Pure data: no DOM, no clocks.

/** Bump with any change to the state's shape, and add a migration (M10). */
export const SIM_VERSION = 3;

/** Fixed simulation rate (M1 answer: 30 Hz; M3/M4 raise it if the Neo has headroom). */
export const TICK_HZ = 30;
export const DT = 1 / TICK_HZ;

/** Metres per grid tile. */
export const TILE = 2;
/** Tiles per side of the valley. */
export const GRID = 64;

// ---- Time: a short test year ----
/** One day at 1× speed: 150 s. */
export const DAY_TICKS = 150 * TICK_HZ;
export const DAYS_PER_SEASON = 2;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
/** The game starts at 06:00 on day 1. */
export const START_HOUR = 6;
/** Night runs from DUSK_HOUR to DAWN_HOUR. */
export const DUSK_HOUR = 20;
export const DAWN_HOUR = 5;

// ---- Buildings ----
export type BuildingKind = 'keep' | 'house' | 'woodcutter' | 'quarry' | 'wall' | 'gate' | 'tower';
export type Resource = 'wood' | 'stone';

export interface BuildingDef {
  /** Footprint in tiles (square). */
  size: number;
  hp: number;
  wood: number;
  stone: number;
  /** Villagers that can work here. */
  workers: number;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  keep: { size: 3, hp: 1000, wood: 0, stone: 0, workers: 0 },
  house: { size: 2, hp: 120, wood: 20, stone: 0, workers: 0 },
  woodcutter: { size: 2, hp: 120, wood: 15, stone: 0, workers: 2 },
  quarry: { size: 2, hp: 150, wood: 20, stone: 0, workers: 2 },
  wall: { size: 1, hp: 400, wood: 2, stone: 0, workers: 0 },
  gate: { size: 1, hp: 600, wood: 8, stone: 0, workers: 0 },
  tower: { size: 1, hp: 500, wood: 20, stone: 10, workers: 0 },
};

/** What the player can place (the keep is there from the start). */
export const BUILDABLE = ['house', 'woodcutter', 'quarry', 'wall', 'gate', 'tower'] as const;
export type BuildableKind = (typeof BUILDABLE)[number];

/**
 * Roads (M3c round 2, owner's ask): free, dragged like a wall, never block anyone. Villagers
 * walk faster on them and their paths prefer them; raiders and rams ignore them. A building
 * placed over a road replaces those road tiles.
 */
/** Roads: villagers walk faster on them, and a road step costs their pathing far less than open
 *  ground (3 vs STEP_COST 10), so they go out of their way to use one and leave it near the end. */
export const ROAD = { villagerSpeed: 1.4, stepCost: 3 };

/** Share of the cost given back on demolish. */
export const REFUND = 0.5;

export const START = { wood: 200, stone: 50, villagers: 4 };

// ---- Economy ----
export const VILLAGERS_PER_HOUSE = 2;
/** Ticks between new villagers while below the housing cap. */
export const VILLAGER_SPAWN_TICKS = 10 * TICK_HZ;
export const JOBS: Partial<Record<BuildingKind, { res: Resource; amount: number; workTicks: number }>> = {
  woodcutter: { res: 'wood', amount: 6, workTicks: 5 * TICK_HZ },
  quarry: { res: 'stone', amount: 4, workTicks: 7 * TICK_HZ },
};

// ---- Units ----
export const VILLAGER = { hp: 20, speed: 2.2 };
export const RAIDER = { hp: 30, speed: 1.7, damage: 4, attackTicks: TICK_HZ, reach: 0.9 };

// ---- Towers ----
export const TOWER = { range: 20, reloadTicks: Math.round(1.2 * TICK_HZ), damage: 12, arrowSpeed: 28, height: 6 };

// ---- Raids ----
/**
 * The raid schedule: raid i arrives on `day` (0 = the first day) at `hour`.
 * The first two are the playtest's day raid and night raid; after that one
 * comes every day, alternating day and night, a little bigger each time.
 */
export function raidPlan(i: number): { day: number; hour: number; size: number } {
  if (i === 0) return { day: 1, hour: 11, size: 8 };
  if (i === 1) return { day: 2, hour: 22, size: 10 };
  return { day: 1 + i, hour: i % 2 === 0 ? 13 : 23, size: 10 + 3 * (i - 1) };
}

/** The test ram (M2; M8 adds the real siege engines): slow, tough, and it only hits gates. */
export const RAM = { hp: 400, speed: 0.7, damage: 60, attackTicks: 2 * TICK_HZ, reach: 1.2 };

// ---- Pathing (M2: flow fields) ----
/** Cost of stepping onto an open tile, in tenths of a tile (diagonals cost 14). */
export const STEP_COST = 10;
/**
 * Path costs use a building's hp as of the last refresh, so a damaged
 * segment gets cheaper and draws the band. Refreshed at most this often
 * (0.5 s of sim time, owner's answer); a breach rebuilds at once.
 */
export const PATH_REFRESH_TICKS = Math.round(0.5 * TICK_HZ);
/**
 * A raider standing at a wall hits it if breaking through here costs at
 * most this much more than the band's best way in (in tenths of a tile:
 * 60 = six tiles of walking). That spreads a band along a wall instead of
 * queueing at one segment.
 */
export const BREACH_SPREAD = 60;
/** Crowding: attackers closer than this (metres) push apart; rams count as wider. */
export const CROWD = { radius: 0.9, ramRadius: 1.6, push: 0.9, pushWhileAttacking: 0.3 };
