// The simulation state: plain JSON only (no Map, Set, typed arrays or
// classes), so a save is just JSON.stringify(state).

import type { BuildableKind, BuildingKind, Resource, WeaponName } from './config.ts';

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

export type UnitKind = 'villager' | 'raider' | 'ram' | 'general';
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
  // (Raiders also use `timer` against the general, M4: > 0 winding up a hit, < 0 staggered.)
}

/** One tick's intent for a unit. Brains and the player produce the same shape. */
export interface UnitInput {
  /** Wanted direction, length 0..1 (scaled by the unit's speed). */
  mx: number;
  mz: number;
  /** Building id to hit this tick, or -1. */
  attack: number;
}

/** The general's input for one tick (M4), sent by the player's first-person controls. */
export interface GeneralInput {
  /** Wanted direction in the world, length 0..1. */
  mx: number;
  mz: number;
  /** Facing: where he looks, as a direction (x, y up, z); normalized in the sim. */
  fx: number;
  fy: number;
  fz: number;
  /** Left button pressed since the last tick (swing), and held (swing on / draw the bow). */
  click: boolean;
  hold: boolean;
  /** Right button held. */
  block: boolean;
  sprint: boolean;
  /** Weapon wanted, or null to keep the one in hand. */
  weapon: WeaponName | null;
}

/** The general (M4). One per town; his body is a unit of kind 'general' while he's out of the keep. */
export interface General {
  /** Unit id while he's in the field, or -1 while he's in the keep. */
  unit: number;
  /** Driven by the player's commands (the 'general' command); otherwise he walks back into the keep. */
  driven: boolean;
  /** Ticks until he can come out again after falling. */
  respawn: number;
  weapon: WeaponName;
  /** Facing, normalized: horizontal (fx, fz) and the up part fy. */
  fx: number;
  fy: number;
  fz: number;
  stamina: number;
  /** Ticks since stamina was last spent. */
  rest: number;
  /** Ticks into the current swing, or -1. */
  swing: number;
  /** Which swing of the combo (0 or 1). */
  combo: number;
  /** A click during the swing's recovery: the next swing starts when this one ends. */
  queued: boolean;
  blocking: boolean;
  /** Ticks of stagger left (guard broken). */
  stagger: number;
  /** Ticks the bow has been drawn (0 = not drawing). */
  draw: number;
  /** Ticks since he was last hurt. */
  calm: number;
  /** Render feedback: the tick his last swing started, his last hit landed, he last blocked, he was last hurt. */
  swingTick: number;
  hitTick: number;
  blockTick: number;
  hurtTick: number;
  kills: number;
}

/** An arrow loosed by the general: flies free under gravity and can miss. y is above flat ground. */
export interface Bolt {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  ttl: number;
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

export type EventType = 'raidSpotted' | 'raidSurvived' | 'destroyed' | 'keepFallen' | 'denied' | 'villagerBorn' | 'generalFell';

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
  /** The general's arrows (M4). */
  bolts: Bolt[];
  general: General;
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
  | { t: 'unit'; id: number; input: UnitInput }
  /** Take (on) or let go of (off) the general. Let go, he walks back into the keep. */
  | { t: 'general'; on: boolean }
  /** The general's input for this tick (only while driven). */
  | { t: 'gen'; input: GeneralInput };
