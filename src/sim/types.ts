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
  /** M5: builder ticks still to go before it stands; 0 = finished. A site does nothing yet. */
  work: number;
  /** M5: workers wanted here (0 up to its slots), set by the player or the bot. */
  staff: number;
  /** M5: a farm's growing crop; a house's pantry food; a workshop's batches of inputs waiting. */
  held: number;
  /** M5: a house's firewood. */
  fuel: number;
  /** M5: why it's idle, if it is ('' when working): shown on hover, said once as an event. */
  note: string;
}

/**
 * A resource node (M5). Trees: `i` is the placement index the land was sampled with (the
 * renderer draws the tree from it), `left` its wood (0 = a stump), `grow` ticks until a stump is
 * a tree again (-1 = cleared for good, under a building or road). Stone and ore deposits: one per
 * tile, `left` until it runs out, `i` and `grow` unused (0). Nodes never move or leave the list,
 * so a node's index is its id.
 */
export interface ResourceNode {
  kind: 'tree' | 'stone' | 'ore';
  /** Tile index of the trunk or the deposit. */
  t: number;
  i: number;
  left: number;
  grow: number;
}

export type UnitKind = 'villager' | 'raider' | 'ram' | 'general';
/**
 * Villager tasks. toWork/work: at their job (or the tree they fell); toKeep: carrying goods to
 * the nearest store (the keep or a storehouse); fetch: walking to a store for a workshop's inputs
 * or a pantry load; deliver: carrying that load to `dest`; toSite/build: building `dest`.
 */
export type VillagerTask = 'idle' | 'toWork' | 'work' | 'toKeep' | 'shelter' | 'sheltered' | 'fetch' | 'deliver' | 'toSite' | 'build';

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
  /** M5: the tree a woodcutter is felling (a node index), or -1. */
  node: number;
  /** M5: the site being built, or the house or workshop a load goes to, or -1. */
  dest: number;
  /** M5: the house a villager lives in, or -1 for the keep. */
  home: number;
  /** M5: mornings in a row without food (or firewood in winter). */
  hunger: number;
  // Raider and ram
  raid: number;
  /** M6: the region whose bandit camp this raider guards, or -1. */
  camp: number;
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
  /** M6: the frontier region it attacks (-1: the old edge raid on the keep). */
  region: number;
  /** M6: the building it marches on (the region's outpost, or the keep); -1 the keep. */
  target: number;
  /** M6: its target fell: the band walks back out to the wild. */
  leaving: boolean;
}

/** M6: a region as the town holds it (the valley itself comes from the seed, src/sim/valley.ts). */
export interface RegionState {
  claimed: boolean;
  /** The outpost claiming it (a site until finished), or -1. */
  outpost: number;
  /** Its bandit camp: none, held, or cleared. */
  camp: 'none' | 'held' | 'cleared';
}

export type EventType = 'raidSpotted' | 'raidSurvived' | 'destroyed' | 'keepFallen' | 'denied' | 'villagerBorn' | 'generalFell' | 'built' | 'idle' | 'hunger' | 'villagerLeft' | 'claimed' | 'regionLost' | 'campCleared';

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
  /** M5: the other goods, in the stores (gold in the keep's treasury). */
  food: number;
  ore: number;
  iron: number;
  weapons: number;
  gold: number;
  /** M5: resource nodes (trees, stone and ore deposits), placed when the town is founded. */
  nodes: ResourceNode[];
  /** Bumped whenever a node changes (felled, regrown, cleared, dug out), so drawings know. */
  nodeRev: number;
  /** M5: villagers kept free of jobs for building and hauling. */
  reserve: number;
  /** M6: regions, claims and the frontier rule apply (off for scripted test towns). */
  territory: boolean;
  /** M6: per valley region (src/sim/valley.ts), by region id; empty when territory is off. */
  regions: RegionState[];
  /** M6: bumped when a region is claimed or lost or a camp cleared, so drawings know. */
  territoryRev: number;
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
  stats: { raidersKilled: number; raidsSurvived: number; buildingsLost: number; villagersLeft: number; hungryMornings: number };
}

export type Command =
  | { t: 'build'; kind: BuildableKind; x: number; y: number }
  | { t: 'wall'; x0: number; y0: number; x1: number; y1: number }
  | { t: 'road'; x0: number; y0: number; x1: number; y1: number }
  | { t: 'demolish'; x: number; y: number }
  /** M5: villagers to keep free for building and hauling. */
  | { t: 'reserve'; n: number }
  /** M5: workers wanted at a building. */
  | { t: 'staff'; id: number; n: number }
  | { t: 'raid'; size: number; edge?: number; rams?: number }
  | { t: 'unit'; id: number; input: UnitInput }
  /** Take (on) or let go of (off) the general. Let go, he walks back into the keep. */
  | { t: 'general'; on: boolean }
  /** M6: clear a region's bandit camp at once (bot, tests, dev hook; M7's squads later). */
  | { t: 'clearCamp'; region: number }
  /** The general's input for this tick (only while driven). */
  | { t: 'gen'; input: GeneralInput };
