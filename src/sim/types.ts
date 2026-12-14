// The simulation state: plain JSON only (no Map, Set, typed arrays or
// classes), so a save is just JSON.stringify(state).

import type { BuildableKind, BuildingKind, Resource } from './config.ts';

export interface Building {
  id: number;
  kind: BuildingKind;
  /** Footprint's lowest tile corner. */
  x: number;
  y: number;
  hp: number;
  /** Villager ids working here. */
  workers: number[];
  /** Ticks until a tower can shoot again. */
  cooldown: number;
  /** hp as the path fields last saw it (refreshed every PATH_REFRESH_TICKS). */
  pathHp: number;
}

export type UnitKind = 'villager' | 'raider' | 'ram';
export type VillagerTask = 'idle' | 'toWork' | 'work' | 'toKeep' | 'shelter' | 'sheltered';

export interface Unit {
  id: number;
  kind: UnitKind;
  /** Who drives it: the unit's own brain, or the player's input commands (the general, M4). */
  ctrl: 'ai' | 'player';
  /** Position in metres (x east, z south). */
  x: number;
  z: number;
  hp: number;
  /** Small fixed offset inside a tile so a crowd doesn't walk in one file. */
  ox: number;
  oz: number;
  /** Ticks until the next attack. */
  attackCd: number;
  // Villager only
  job: number;
  task: VillagerTask;
  timer: number;
  carryRes: Resource | null;
  carry: number;
  // Raider and ram
  raid: number;
}

/** One tick's intent for a unit. Brains and the player produce the same shape. */
export interface UnitInput {
  /** Wanted direction, length 0..1 (scaled by the unit's speed). */
  mx: number;
  mz: number;
  /** Building id to hit this tick, or -1. */
  attack: number;
}

export interface Arrow {
  id: number;
  x: number;
  y: number;
  z: number;
  target: number;
  ttl: number;
}

export interface Raid {
  id: number;
  size: number;
  night: boolean;
  /** 0 north, 1 east, 2 south, 3 west. */
  edge: number;
  tick: number;
  alive: number;
  done: boolean;
}

export type EventType = 'raidSpotted' | 'raidSurvived' | 'destroyed' | 'keepFallen' | 'denied' | 'villagerBorn';

export interface SimEvent {
  /** Counts up from 1, so a reader can tell which events it has already shown. */
  seq: number;
  tick: number;
  type: EventType;
  msg: string;
}

export interface SimState {
  version: number;
  seed: number;
  tick: number;
  rng: number;
  nextId: number;
  /** GRID*GRID tiles, row-major (index = y*GRID + x): a building id, or 0. */
  grid: number[];
  /** Bumped whenever a building appears or goes, so path fields know to rebuild. */
  gridRev: number;
  /** Bumped when building hp is re-read into `pathHp`, so path fields re-cost. */
  pathRev: number;
  /** Road tiles (M3c round 2): tile indices, sorted ascending, no repeats. */
  roads: number[];
  /** Bumped whenever a road tile appears or goes. */
  roadRev: number;
  wood: number;
  stone: number;
  buildings: Building[];
  units: Unit[];
  arrows: Arrow[];
  raids: Raid[];
  /** Index of the next scheduled raid (config raidPlan). */
  nextRaid: number;
  spawnTimer: number;
  /** The newest events (up to EVENT_KEEP). */
  events: SimEvent[];
  eventSeq: number;
  outcome: 'playing' | 'lost';
  stats: { raidersKilled: number; raidsSurvived: number; buildingsLost: number };
}

export type Command =
  | { t: 'build'; kind: BuildableKind; x: number; y: number }
  | { t: 'wall'; x0: number; y0: number; x1: number; y1: number }
  | { t: 'road'; x0: number; y0: number; x1: number; y1: number }
  | { t: 'demolish'; x: number; y: number }
  | { t: 'raid'; size: number; edge?: number; rams?: number }
  | { t: 'unit'; id: number; input: UnitInput };
