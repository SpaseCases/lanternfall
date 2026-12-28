// The simulation state: plain JSON only (no Map, Set, typed arrays or
// classes), so a save is just JSON.stringify(state).

import type { Animal, BuildableKind, BuildingKind, Crop, EngineKind, FoodKind, Forged, GearItem, Grazer, Level, LordId, Ore, Perishable, RaiderRole, Resource, SiegeEngine, SquadType, Tradable, WeaponName } from './config.ts';
import type { Noble } from './noble.ts';

/** 9b: food by kind. */
export type Larder = Record<FoodKind, number>;

/** 9b: a field of a farmhouse (src/sim/fields.ts): a rectangle of tiles people walk over and nothing is built on. */
export interface Field {
  id: number;
  /** Its farmhouse. */
  farm: number;
  x: number;
  y: number;
  w: number;
  h: number;
  crop: Crop;
  /** The crop standing on it (the harvest takes it down), and the most that stood this year. */
  grown: number;
  peak: number;
}

/** 9p: a herd (src/sim/livestock.ts): how many, the part of a birth and of a death not yet come (0 to 1), and the eggs, milk or wool waiting to be fetched. */
export interface Flock {
  kind: Animal;
  n: number;
  grow: number;
  starve: number;
  ready: number;
}

/** 9p: a pasture of a byre (src/sim/pastures.ts): a fenced rectangle people walk over, its herd, and the hay standing on it. */
export interface Pasture {
  id: number;
  byre: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hay: number;
  flock: Flock;
}

/** 9m: a graveyard (src/sim/yards.ts): a rectangle of tiles people walk over, with a grave each for the town's dead and one pit for the raiders'. */
export interface Graveyard {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Graves dug so far, and raiders in the pit. */
  graves: number;
  pit: number;
  /** Which of the graves are soldiers' or scouts' (their number, from 0): these get a soldier's stone. */
  arms: number[];
}

/** 9m: one of the dead not yet buried (src/sim/burials.ts). */
export interface Dead {
  /** The unit he was, and what it takes to draw him again after a load: his kind, and a raider's role or a soldier's squad type. */
  id: number;
  kind: 'villager' | 'soldier' | 'scout' | 'raider';
  role: string;
  /** A raider (or a soldier of an enemy squad). */
  foe: boolean;
  x: number;
  z: number;
  /** The tick he died. */
  at: number;
  /** The villager whose cart he's on, or -1; the morgue he lies in, or -1. Both -1: on the ground. */
  cart: number;
  morgue: number;
}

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
  /** 25: the player picked `staff` himself: it is filled before the workplaces on automatic. */
  set: boolean;
  /** M5: a workshop's batches of inputs waiting. */
  held: number;
  /** 9e: what the batch at a smithy is made of (steel, or iron). */
  batch?: Resource;
  /** 9b: a house's pantry (null for everything else). */
  larder: Larder | null;
  /** M5: a house's firewood. */
  fuel: number;
  /** M5: why it's idle, if it is ('' when working): shown on hover, said once as an event. */
  note: string;
  /** 7c: quarter turns (0–3) the player gave it (Z on the ghost); footprints are square, so only the model turns. */
  turn: number;
  /** 7c: walls and gates: 0 = logs and timber, 1 = stone (STONE_GRADE). 9c: 1 = a grand church or tavern. 9g: the steps taken in UPGRADES. 0 for everything else. */
  grade: number;
  /** 9g: builder ticks still to go on an upgrade; it stands and works as it was meanwhile. 0 = none. */
  up: number;
  /** 7c: a gate stands open (anyone may pass, raiders too); false for everything else. */
  open: boolean;
  /** 7c: a gate held by the player: 0 = opens and shuts by itself, 1 = held open, 2 = held shut. */
  hold: number;
  /** 7i: a wall carries a torch (lights the ground round it at night); false for everything else. */
  torch: boolean;
  /** 7i (owner: "tower braziers that ... emit a lot of light"): a wall or tower carries a brazier, a big fire that lights far round it; false for everything else. */
  brazier: boolean;
  /** 7n: the engine on an engine tower, or null. */
  engine: Engine | null;
  /** 7p: the player wants this repaired before anything else. */
  first: boolean;
  /** 7r: how hard it burns, 0 (not at all) to 1. */
  fire: number;
  /** 9d: a hunting or fishing hut told to take the whole stock, not leave half. */
  takeAll: boolean;
  /** 9p: a coop's hens or a pigpen's pigs; null for everything else. */
  flock: Flock | null;
  /** 9n: what the general put down here for its worker: deer at a hunting hut, fish at a fishing hut. */
  rack: number;
}

/** 9d: a herd of deer: the tile its woods are round, the tile it grazes at, its full size, the part of a fawn grown (0 to 1), and the ticks it moves on and stops running at. */
export interface Herd {
  home: number;
  at: number;
  cap: number;
  grow: number;
  next: number;
  fled: number;
}
/** 9d: a deer at x, z (m), of herd `herd` (an index). `to`: the tile it walks to, -1 while it grazes. `down`: the tick it was shot, 0 alive. */
export interface Deer {
  id: number;
  herd: number;
  buck: boolean;
  x: number;
  z: number;
  to: number;
  down: number;
  /** 9n: on the general's shoulders; shot (or lifted) by him, so it's his to bring home. */
  held?: boolean;
  his?: boolean;
}
/** 9n: fish the general set down at x, z (m): how many, and the tick the oldest was caught. */
export interface Catch {
  id: number;
  x: number;
  z: number;
  n: number;
  at: number;
}
/** 20: logs on the ground at x, z (m): their wood, and the tick they can be lifted from (their tree is still falling before it). */
export interface Logs {
  id: number;
  x: number;
  z: number;
  n: number;
  from: number;
}
/** 29 (plunder.ts): a thief's sack on the ground at x, z (m). */
export interface Sack {
  id: number;
  x: number;
  z: number;
  res: Resource;
  n: number;
}
/** 29: a villager tied up, led away or held: out of `units` till they are free. by: the raider who has them, or -1; region: the camp that holds them, or -1; tied: 1: left tied where they were caught, above 1: he is on his way back and gives up at this tick, 0: led or held. */
export interface Captive {
  u: Unit;
  by: number;
  region: number;
  tied: number;
}
/** 29: what one band takes: grabbing till this tick (-1: not begun), what the stores held, what it took of each, people caught, the camp it makes for (-2: not settled, -1: none), what and who (villager ids) got there, and whether a dropped sack has been told of. */
export interface Haul {
  until: number;
  had: Partial<Record<Resource, number>>;
  took: Partial<Record<Resource, number>>;
  people: number;
  region: number;
  home: Partial<Record<Resource, number>>;
  gone: number[];
  fell: boolean;
}
/** 9d: the fish in a pond or a stretch of river, round tile t (watersOf in wildlife.ts says which tiles). */
export interface Water {
  t: number;
  pond: boolean;
  cap: number;
  fish: number;
  grow: number;
}

/** 7p: the rubble of a wall, gate or tower raiders knocked down, or (7r) the burnt shell of any building (src/sim/repairs.ts). Its tiles are free ground. */
export interface Ruin {
  /** The id it had while it stood. */
  id: number;
  kind: Exclude<BuildingKind, 'keep' | 'lamp'>;
  x: number;
  y: number;
  grade: number;
  turn: number;
  hold: number;
  torch: boolean;
  brazier: boolean;
  /** 7r: burnt down, not knocked down: cheaper to put up again. */
  burnt: boolean;
  /** 28: a workplace on lost land that was left to fall down: a shell like a burnt one (`burnt` too), but cold. */
  left: boolean;
}

/** 7r: men passing buckets to one fire. */
export interface BucketLine {
  /** The burning building's id, or -1 for a wildfire near a building (then `wild` is its id). */
  b: number;
  wild: number;
  /** Tiles from the water (first) to the fire (last). */
  path: number[];
  /** Villager ids, in order from the water. */
  men: number[];
  /** Part of the next bucket on its way (0 to 1). */
  pail: number;
}

/** 7r: a wildfire. `burning`: its tiles alight now and the seconds each has left. */
export interface Wildfire {
  id: number;
  /** Trees caught so far, and the most it may take; tiles caught so far. */
  trees: number;
  limit: number;
  tiles: number;
  burning: { t: number; left: number }[];
}

/** 7n: a ballista or catapult on a tower (src/sim/engines.ts). Its crew are the tower's `workers`. */
export interface Engine {
  kind: EngineKind;
  /** Where it points (a level unit direction), and how steeply a ballista is tilted (rise per metre). */
  ax: number;
  az: number;
  slope: number;
  loaded: boolean;
  /** Ticks of loading left; 0 when loaded, or with nothing on it yet. */
  load: number;
  /** Ticks until the shot leaves the swinging arm or the string; 0: none on its way out. */
  release: number;
  /** The tick it was last loosed, or -1. */
  shot: number;
  /** The unit it follows, or -1; where that was last tick and how fast it goes (m/s, smoothed). */
  target: number;
  tx: number;
  tz: number;
  vx: number;
  vz: number;
  /** Where the last shot was aimed (m). */
  lx: number;
  lz: number;
  /** 7r: it throws burning bolts or pitch. */
  lit: boolean;
}

/** 7n: a bolt or stone in the air. y is above flat ground. */
export interface Shot {
  id: number;
  kind: EngineKind;
  /** The tower it came from. */
  from: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ttl: number;
  /** Units a bolt has gone through. */
  hit: number[];
  /** 7r: burning. */
  lit: boolean;
  /** 8a: the besiegers' stone: which engine threw it ('' for the town's own shots). */
  foe: 'catapult' | 'trebuchet' | '';
  /** 9: the general loosed it. */
  mine?: true;
}

/**
 * A resource node (M5). Trees: `i` is the placement index the land was sampled with (the
 * renderer draws the tree from it), `left` its wood (0 = a stump), `grow` ticks until a stump is
 * a tree again (-1 = cleared for good, under a building or road). Stone and ore deposits: one per
 * tile, `left` until it runs out, `i` and `grow` unused (0). Nodes never move or leave the list,
 * so a node's index is its id.
 */
export interface ResourceNode {
  kind: 'tree' | 'stone' | Ore;
  /** Tile index of the trunk or the deposit. */
  t: number;
  /** A land tree's placement index (its spot is `treeSpot(i)`); 6e: -1 for a planted tree (its spot is hashed from `t`, see `treePos`). */
  i: number;
  /** Wood, stone or ore left; 0 for a stump, a sapling or a cleared tree. */
  left: number;
  /** Ticks until a stump or sapling is a tree again; -1 once cleared for good (built or paved over). */
  grow: number;
  /** 6e: planted trees only: true while it's a sapling (drawn as one; it can't be felled until it's grown). */
  sap?: boolean;
}

export type UnitKind = 'villager' | 'raider' | 'ram' | 'general' | 'soldier' | 'scout';
/**
 * Villager tasks. toWork/work: at their job (or the tree they fell); toKeep: carrying goods to
 * the nearest store (the keep or a storehouse); fetch: walking to a store for a workshop's inputs
 * or a pantry load; deliver: carrying that load to `dest`; toSite/build: building `dest`; toRepair/repair (7p): a hut's builder mending `dest`; crew (7n):
 * up to their engine and working it, at night and while raiders are about; shelter/sheltered: running to hide in
 * `dest`, and in it; toBed/asleep (9a): on the way home to `dest`, and in bed; watch (9a): a night watchman on his round; bucket (7r): in a bucket line (`s.lines`);
 * 9m, a morgue's worker: toDead/lift: to the body `dest` and putting it on the cart; bier: with the cart to the morgue; toGrave/dig: to tile `plant` of a graveyard and burying.
 */
export type VillagerTask = 'idle' | 'toWork' | 'work' | 'toLogs' | 'toSack' | 'toKeep' | 'shelter' | 'sheltered' | 'fetch' | 'deliver' | 'toSite' | 'build' | 'toRepair' | 'repair' | 'crew' | 'bucket' | 'toBed' | 'asleep' | 'watch' | 'toDead' | 'lift' | 'bier' | 'toGrave' | 'dig';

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
  /** 6e: the tile a forester's worker is planting (a tile index), 9b: or a farmer works or a bush is picked on, or -1. */
  plant: number;
  /** 9d: the deer a hunter is after (its id), or -1. */
  prey: number;
  /** M5: the site being built, or the house or workshop a load goes to, or -1. */
  dest: number;
  /** M5: the house a villager lives in, or -1 for the keep. */
  home: number;
  /** M5: mornings in a row without food (or firewood in winter). */
  hunger: number;
  // Raider and ram
  /** 8: what kind of raider ('' for everyone else, rams too). */
  role: RaiderRole | '';
  /** 8a: what a unit of kind 'ram' is ('' for everyone else). */
  engine: SiegeEngine | '';
  raid: number;
  /** M6: the region whose bandit camp this raider guards, or -1. */
  camp: number;
  // (8a: a siege engine's `timer` is the ticks left in the building, `attackCd` its reload, `dest` the building it's
  // after, `plant` the tile it throws at or rolls to, `node` the stones it has thrown. An axe's `node` is his place in
  // Raid.climbs, or -1.)
  // (Raiders also use `timer` against the general, M4: > 0 winding up a hit, < 0 staggered. 8: `slot` is a man's way
  // in, `Raid.goals`; `dest` a shooter's or rider's mark, a unit id, or -2: a rider going home; a rider's `plant` is
  // his run-up in ticks and `node` the ticks he still rides off after a blow.)
  // (29: a raider's sack is `carryRes` and `carry`; on the way out `job` is the storehouse he makes for and `prey` the villager he's after.)
  // Soldier (M7)
  /** The squad this soldier serves in, or -1. */
  squad: number;
  /** His place in the squad's formation (0 = front rank, left), or -1. */
  slot: number;
  // (Soldiers use `attackCd` for melee and `timer` for an archer's reload or, 7h, a rider's run-up.)
  // (7h: a scout uses `job` for his post, `node` for the region he's sent to (-1: going home), `plant` for the tile
  // he watches it from and `timer` for the ticks he has looked.)
  // 7j: up top (the general and archers)
  /** On a wall walk or a small tower's floor (still true while climbing down). */
  up: boolean;
  /** Ticks left on a ladder; below 0, settling after one. In a stair tower: where a soldier's bound (stairs.ts). */
  climb: number;
  /** The tile a climb ends on (the high tile going up, the ground tile going down), or -1. */
  climbTo: number;
  /** 7m: the stair tower he's inside (its id), or -1; and his height over its ground floor (m). */
  tw: number;
  h: number;
  /** 9l: the archer tower a villager is called up to while raiders are about (its id), or -1. */
  post: number;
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
  /** 8b: pressed since the last tick: use what's in front of him (E: on or off the horse, 9: to and from a ballista, 9n: handwork.ts), and swap shield and torch (T). */
  use: boolean;
  torch: boolean;
  /** 31: E held down: his torch to a siege engine (nightCamp.ts). */
  held: boolean;
  /** 8b: in the saddle, metres this tick the horse is held off trunks and props as they're drawn (the sim only lets it shorten or bend the step). */
  nx: number;
  nz: number;
}

/** 8b: the general's own war horse. It has a place while it's `out`; else it stands in the stable. */
export interface WarHorse {
  hp: number;
  out: boolean;
  x: number;
  z: number;
  /** Which way it faces (normalized) and how fast it goes that way (m/s; below 0 stepping back). */
  hx: number;
  hz: number;
  pace: number;
}

/** 9: a fallen general who isn't at the camp yet: where he lies or is carried, the two raiders who have him or are coming for him (`by` goes in front, `mate` behind; -1: nobody), and whether he's off the ground: slung between them, or on the shoulders of `by` alone. */
export interface CaptiveWay {
  x: number;
  z: number;
  by: number;
  mate: number;
  up: boolean;
}

/** The general (M4). One per town; his body is a unit of kind 'general' while he's out of the keep. */
export interface General {
  /** Unit id while he's in the field, or -1 while he's in the keep. */
  unit: number;
  /** Driven by the player's commands (the 'general' command); otherwise he walks back into the keep. */
  driven: boolean;
  /** 9: held since a tick, at the camp in a region (-1: in the wild, no camp stands); null while he's free. */
  captive: { region: number; since: number; way: CaptiveWay | null } | null;
  /** 9: the ballista (its tower's id) he aims himself, or -1. */
  engine: number;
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
  /** 8b: the weapons he has (the sword and whatever he bought). */
  owned: WeaponName[];
  /** 8b: the torch is in his shield hand instead of the shield (shown and lit with one-handed weapons only). */
  torch: boolean;
  /** 8b: ticks until the crossbow is loaded (0: ready). */
  load: number;
  horse: WarHorse | null;
  mounted: boolean;
  /** 8b: ticks the lance has been lowered. */
  couch: number;
  /** 31: ticks he has held his torch to an engine; he has burnt one and hasn't been home since. */
  kindle: number;
  burnt: boolean;
  /** 9n: the tool he has out instead of his weapon. */
  tool: 'hammer' | 'rod' | 'hatchet' | null;
  /** 9n: the deer on his shoulders (its id) or -1; the fish on his line, and the tick the oldest was caught. */
  deer: number;
  fish: number;
  fishAt: number;
  /** 9n: ticks he has hammered (20: or chopped) on end, or -1. */
  blow: number;
  /** 20: the wood on his shoulder; the tree he is felling (a node index) or -1, and the blows it has taken. */
  logs: number;
  tree: number;
  cuts: number;
  /** 9n: his float at x, z on water `w` (an index): ticks since the cast, and when it dips; null while it's in. */
  line: { x: number; z: number; w: number; t: number; bite: number } | null;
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
  /** 8b: a crossbow's bolt. */
  heavy: boolean;
}

export interface Arrow {
  id: number;
  x: number;
  y: number;
  z: number;
  target: number;
  ttl: number;
  /** M7: damage when it hits (towers TOWER.damage, archers their arrow; 0: a raider's miss). */
  dmg: number;
  /** 8: a raider's shot: a stone, an arrow, or a fire arrow or thrown torch bound for (tx, tz) (then `target` is -1). */
  by?: 'stone' | 'arrow' | 'fire' | 'torch' | 'volley';
  /** 9v: a volley's arrow: how fast it climbs (m/s). It comes down at (tx, tz) when `ttl` runs out. */
  vy?: number;
  tx?: number;
  tz?: number;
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
  /** 8: it uses tactics (off for the scripted test towns); marching, gathering, or attacking. */
  tactics: boolean;
  phase: 'march' | 'gather' | 'assault';
  /** 8: where it gathers (m), or -1; the tick this phase began. */
  gx: number;
  gz: number;
  since: number;
  /** 8: men it came with (no rams), and how many can still break a wall down. */
  men: number;
  melee: number;
  /** 8: the axes' ways in: building ids, -1 for the band's own best way. */
  goals: number[];
  /** 8: the building its riders are after, or -1: they charge men in the open. */
  pillage: number;
  /** 8: it broke and ran; how many got home; the town has seen it. */
  broke: boolean;
  fled: number;
  seen: boolean;
  /** 8a: a winter siege (the year it comes in, 0 for a raid), and the Great Siege. */
  siege: number;
  great: boolean;
  /** 8a: the tick it leaves its camp and attacks, and what it will build there (emptied once begun). */
  until: number;
  engines: SiegeEngine[];
  ladders: number;
  /** 8a: where its ladders and siege towers go: a wall tile and the ground tile outside it (t -1: given up), and the siege tower's unit id or -1. */
  climbs: { t: number; g: number; tower: number }[];
  /** 8c: whose band it is ('' the wild's), and each warlord's own men in it (unit ids, first to last). */
  lord: LordId | '';
  hosts: { lord: LordId; from: number; to: number }[];
  /** 31: a siege camp's night (null until it camps, and once it attacks), and its engines burning: unit id and ticks left. */
  camp: NightCamp | null;
  alight: { id: number; left: number }[];
  /** 32: the raid id of the siege's other camp, or -1 when it has only the one. */
  twin: number;
  /** 28: the tick it was planned for: a band with far to walk is on its way before that; and whether it has come so near (or it is that hour) that the town takes shelter. */
  due: number;
  near: boolean;
  /** 29: what it has taken, or null: nothing yet. */
  haul: Haul | null;
}

/** 31 (nightCamp.ts): is it asleep, who stands guard (unit ids), the tick everyone is up after a guard's shout (-1: nobody has seen the general), the last tick there was trouble, the hp of all its men and engines, and where each man lies. */
export interface NightCamp {
  asleep: boolean;
  watch: number[];
  shout: number;
  calm: number;
  hp: number;
  beds: { id: number; x: number; z: number }[];
}

/** 8a: a ladder against a wall, or a siege tower that has let down its bridge. */
export interface Ladder {
  id: number;
  raid: number;
  /** The wall's tile and the ground tile it stands on. */
  t: number;
  g: number;
  /** The siege tower's unit id, or -1 for a ladder. */
  tower: number;
  /** Ticks until it's up, until the next man may climb, and until a fallen one is raised again. */
  raising: number;
  gap: number;
  down: number;
  /** How far it's pushed (ticks), and how often it has fallen. */
  shove: number;
  falls: number;
}

/** 8: the next raid, once the horn has gone: which one, its region (-1: the old edge raid), the wild tile it comes from and that side. */
export interface Coming {
  raid: number;
  /** 8c: whose band it is, or '' for one out of the wild. */
  lord: LordId | '';
  region: number;
  from: number;
  edge: number;
  /** 32: a siege's second camp comes from here too (null: only the one). */
  second: Side | null;
  /** 28: how many ticks before its hour it sets out, because it has further to walk than a band used to. */
  early: number;
}

/** 32: where a band comes from: the region it is after, the tile it sets out from, and the side of the town (0 north, 1 east, 2 south, 3 west). */
export interface Side {
  region: number;
  from: number;
  edge: number;
}

/** 8c: a warlord of the far valley: his stronghold's region, and whether it has fallen. In holdsOf's order. */
export interface Warlord {
  id: LordId;
  region: number;
  beaten: boolean;
  /** 33: by his fire, leading a band, laid up (hurt, not by the general), or the town's prisoner. */
  at: 'home' | 'raid' | 'hurt' | 'held';
  /** His body (a unit id, or -1), and in a band those of his guards. */
  unit: number;
  guards: number[];
  /** The last year he led a raid in, and the tick the general last struck him (-1: hasn't). */
  led: number;
  struck: number;
  /** Held: since when, whether in the dungeon (else tied up for a day), and how many signs of his escape were found. until: when he's out, or mended. */
  since: number;
  dungeon: boolean;
  signs: number;
  until: number;
  /** He broke out: his next raid is bigger. */
  angry: boolean;
  /** 34: his duel with the general: the blow he is winding up (his unit's `timer`) or struck last, quick ones since a heavy one, where a heavy one falls (a direction, 0 0 until it's fixed), and the tick until which he is open. */
  blow: '' | 'quick' | 'heavy';
  blows: number;
  ax: number;
  az: number;
  open: number;
}

/** M6: a region as the town holds it (the valley itself comes from the seed, src/sim/valley.ts). */
export interface RegionState {
  claimed: boolean;
  /** The outpost claiming it (a site until finished), or -1. */
  outpost: number;
  /** Its bandit camp: none, held, or cleared. */
  camp: 'none' | 'held' | 'cleared';
  /** 6c: fog of war: seen once (claimed, next to claimed land, or the general or a squad was there); never hidden again. */
  revealed: boolean;
  /** 28: the tick it was lost, while its workplaces stand still; -1 if it's held, was never held, or they have fallen to ruin. */
  lost: number;
}

/** M7: a squad's standing order. */
/** 'follow' (9): behind the general, only by his own call. */
/** 9v: 'attack' marches to a band and fights it (any squad; 'charge' until 9v); 'charge' is knights and cavalry running in. */
export type SquadOrder = 'hold' | 'move' | 'attack' | 'charge' | 'walls' | 'gate' | 'camp' | 'follow';
/** 9v: how a squad stands, on top of its order: a shield wall (holding or on the move), braced pikes, a volley at a spot. */
export type Stance = '' | 'shields' | 'brace' | 'volley';
/** 9v: what the player can tell a squad. */
export type SquadCall = SquadOrder | Exclude<Stance, ''>;

/**
 * M7: a squad of soldiers. Its banner (ax, az) is where the formation stands; it walks toward the
 * goal (gx, gz) along the soldiers' path field, waiting for stragglers, and the men take their
 * slots round it, facing (fx, fz). Orders set the goal and what the squad fights.
 */
export interface Squad {
  id: number;
  type: SquadType;
  /** 7h: 0 the town's, 1 an enemy squad (mock battles so far). */
  side: 0 | 1;
  /** 7h: cavalry on armoured horses. */
  barded: boolean;
  /** 9e: armed with steel (STEEL). */
  steel: boolean;
  /** "1st Pikemen". */
  name: string;
  /** The barracks that trains and refills it, or -1 if it's gone. */
  barracks: number;
  /** Men wanted; the barracks refills up to this between fights. */
  want: number;
  order: SquadOrder;
  /** The banner and where it heads (metres). */
  ax: number;
  az: number;
  gx: number;
  gz: number;
  /** Facing (normalized), front of the formation. */
  fx: number;
  fz: number;
  /** The facing the order wants once the banner is at the goal (0, 0: keep the marching facing). */
  ofx: number;
  ofz: number;
  /** The gate it guards (order 'gate'), the region it clears (order 'camp'), or -1. */
  target: number;
  /** Man the walls: where its men stand, as metres [x0, z0, x1, z1, ...], nearest the click first.
   *  Charging round a flank: the waypoints left (past the friendly line's end, then the band's side). */
  posts: number[];
  /** ready; fighting; broken (running to the keep); rallying (back at the keep). */
  state: 'ready' | 'fighting' | 'broken' | 'rally';
  /** Ticks left rallying, or ticks since the last raider was near (while fighting). */
  timer: number;
  /** Men it had when the current fight began. */
  peak: number;
  /** A charge on a band another squad is fighting swings round to its side first: the point it
   *  aims for (the band's side). flankX -1: not decided yet; -2: decided, no flank. */
  flankX: number;
  flankZ: number;
  flanking: boolean;
  /** Men lost in all its fights. */
  lost: number;
  /** 7d: men abreast in its line, from a line the player drew (0: the type's usual six or more). */
  cols: number;
  /** 7d: squads sent off together share a group (the first one's id) and pace their march to arrive together; 0: none. */
  group: number;
  /** 7d: it was moved to where it stands, so archers stay put instead of stepping behind a friendly line. */
  placed: boolean;
  /** 9l: told to stand where it is (Hold, or a line the player drew): it doesn't go out to defend the town. */
  stay: boolean;
  /** 9l: out defending the town by itself; and the place it walks back to (metres). */
  out: boolean;
  hx: number;
  hz: number;
  /** 9l: a company of mercenaries (mercs.ts). */
  hired: boolean;
  /** 9v: its tactic, until the next order. */
  stance: Stance;
  /** 9v: pikemen who braced by themselves: they stop when the horsemen are gone. */
  own: boolean;
  /** 9v: the middle of the ring a volley falls in (metres). */
  aimX: number;
  aimZ: number;
  /** 9v: ticks to the next volley; for a charge, ticks left after its first blow (0: nobody has struck yet). */
  clock: number;
}

/** 9h: 'blizzard' is heavy snow. */
export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'blizzard';

export type EventType = 'raidWarning' | 'raidSpotted' | 'raidBroken' | 'raidSurvived' | 'villagerKilled' | 'destroyed' | 'keepFallen' | 'denied' | 'villagerBorn' | 'plundered' | 'villagerTaken' | 'villagerFreed' | 'generalFell' | 'generalTaken' | 'generalBack' | 'called' | 'built' | 'idle' | 'hunger' | 'villagerLeft' | 'claimed' | 'regionLost' | 'campCleared' | 'recruited' | 'squadBroken' | 'squadRallied' | 'deserted' | 'revealed' | 'raising' | 'raised' | 'spoils' | 'dark' | 'fire' | 'burnt' | 'fireOut' | 'scoutSent' | 'scouted' | 'scoutLost' | 'horses' | 'siege' | 'won' | 'gear' | 'horseLost' | 'strongholdTaken' | 'raidOff' | 'unburied' | 'buried' | 'starved' | 'caravan' | 'caravanLost' | 'town' | 'struck' | 'herd' | 'keepHit' | 'winter' | 'sortieSeen' | 'sortieFire' | 'lordDown' | 'lordThrown' | 'lordTaken' | 'lordSign' | 'lordEscaped' | 'lordFreed';

export interface SimEvent {
  /** Counts up from 1, so a reader can tell which events it has already shown. */
  seq: number;
  tick: number;
  type: EventType;
  msg: string;
  /** 26: the tile it happened on, for those that happened somewhere. */
  at?: { x: number; y: number };
}

/** 18: a building site that waits for its turn to be paid for. Nothing stands there yet. */
export interface Waiting {
  id: number;
  kind: BuildableKind;
  x: number;
  y: number;
  /** Which way it will face, or null for what turns itself. */
  turn: number | null;
  /** A wall's grade: 1 stone. */
  grade: number;
  /** A wall's tiles still to be paid for, in the order they were dragged (empty for a building). */
  tiles: number[];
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
  /** The road tiles paved with cobblestone (the rest are gravel): some of `roads`, sorted the same way. */
  cobbles: number[];
  /** Bumped whenever a road tile appears, goes or is paved. */
  roadRev: number;
  /** 7i: bumped when a wall torch is lit or put out (buildings coming and going bump gridRev). */
  lightRev: number;
  /** 7m: bumped when a building is finished or a wall turned to stone, so the walks up top are worked out again. */
  walkRev: number;
  /** 7i: tonight's lamp posts and wall torches weren't paid for (no firewood at dusk): they stay dark. */
  lightsOut: boolean;
  wood: number;
  stone: number;
  /** M5: the other goods, in the stores (gold in the keep's treasury). 9b: food by kind (larder.ts adds it up). */
  bread: number;
  veg: number;
  berries: number;
  /** 9d: a hunter's meat, a fisher's catch, and either of them smoked. */
  meat: number;
  fish: number;
  smoked: number;
  /** 9p: from the hens and the cows; hay is winter fodder, wool and (9f) flax are for the weaver, who makes cloth to sell. */
  eggs: number;
  milk: number;
  hay: number;
  wool: number;
  flax: number;
  cloth: number;
  wheat: number;
  flour: number;
  barley: number;
  ale: number;
  ore: number;
  /** 9e */
  coal: number;
  copper: number;
  goldore: number;
  steel: number;
  steelarms: number;
  wares: number;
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
  /** 8c: the warlords (none with territory off). */
  warlords: Warlord[];
  buildings: Building[];
  /** 9b: the fields (a change bumps gridRev). */
  fields: Field[];
  /** 9m: the dead not yet buried, oldest first, and the graveyards (a change of these bumps gridRev). */
  dead: Dead[];
  yards: Graveyard[];
  /** 9p: the byres' pastures (a change bumps gridRev). */
  pastures: Pasture[];
  /** 9b: wild berry bushes: tile, and the berries on it now. bushRev: bumped when one changes. */
  bushes: { t: number; left: number }[];
  bushRev: number;
  /** 9d: herds of deer, every deer, and the fish in each water (src/sim/wildlife.ts). */
  herds: Herd[];
  deer: Deer[];
  waters: Water[];
  /** 9n: fish lying where the general set them down. */
  catches: Catch[];
  /** 20: logs lying about. */
  logs: Logs[];
  /** 29: people led away or held, thieves' sacks on the ground, and what the camps hold of the town's goods. */
  plunder: { captives: Captive[]; sacks: Sack[]; hoards: { region: number; goods: Partial<Record<Resource, number>> }[] };
  /** 9b: food lost at the last dawn, and the parts of one not yet taken off (0 to 1). */
  spoil: { today: Record<Perishable, number>; part: Record<Perishable, number> };
  /** 7p: rubble of fallen walls, gates and towers (a change bumps gridRev). */
  ruins: Ruin[];
  /** 18: sites waiting to be paid for, oldest first (waiting.ts). */
  waiting: Waiting[];
  /** 24: the tick of the last enemy blow on the main building, or -1. */
  keepHit: number;
  /** 7p: parts of a wood and a stone used in repairs and not yet taken from the stores (0 to 1). */
  owed: { wood: number; stone: number };
  units: Unit[];
  /** 9a: the villagers on watch tonight (picked at dusk; they sleep in the morning after). */
  watch: number[];
  arrows: Arrow[];
  /** The general's arrows (M4). */
  bolts: Bolt[];
  /** 7n: engines' bolts and stones in the air, and where stones came down in the last second (for the drawing). */
  shots: Shot[];
  bursts: { x: number; z: number; tick: number }[];
  /** 7r: wildfires, the ground they left bare (tile, the tick it burnt), bucket lines, and burning pitch on the ground. */
  wild: Wildfire[];
  ash: { t: number; tick: number }[];
  lines: BucketLine[];
  pools: { x: number; z: number; until: number; /** 8a: the besiegers' pitch: it burns the town's men. */ foe: boolean }[];
  /** 7r: bumped when a fire's light changes. */
  fireRev: number;
  general: General;
  raids: Raid[];
  /** 8a: ladders and docked siege towers against the walls. */
  ladders: Ladder[];
  /** M7: the army's squads. */
  squads: Squad[];
  /** 7h: horses in the stables, without a rider. */
  horses: number;
  /** 9p: the part of the next foal grown (0 to 1). */
  foal: number;
  /** 7h: hidden regions waiting for a scout, first asked first. */
  scouting: number[];
  /** Index of the next scheduled raid (config raidPlan). */
  nextRaid: number;
  /** 9l: the tick from which each kind's company of mercenaries is for hire (again). */
  mercs: Record<SquadType, number>;
  /** 8: the raid the horn has warned of, or null; and how hard this town is. */
  coming: Coming | null;
  /** 28: the same for the raid the horn hasn't told of yet, once its way is chosen: how far it has to come says when the horn goes. Never shown. */
  muster: Coming | null;
  level: Level;
  spawnTimer: number;
  /** 9c: the tax level (TAXES), and happiness at the last dawn: the score and the dawns running it has been very low. */
  tax: number;
  mood: { score: number; low: number; /** 9m: the tick of the last burial in reach of a church, or -1. */ funeral: number };
  /** 9f: how far the town's own trade has moved each price, its standing orders, when the next caravan sets out (-1: no post), how many have set out, and the one on the road. */
  trade: { press: Partial<Record<Tradable, number>>; orders: TradeOrder[]; next: number; visits: number; caravan: Caravan | null };
  /** 9t: town events. */
  town: TownState;
  /** 9s: the warlords' parleys and words. */
  parley: ParleyState;
  /** 9j: the noble house, its crest, and what its bonus still owes (noble.ts). */
  noble: Noble;
  /** 9h: weather held as it is by a test, a tool or the dev hook; null: worked out from the seed and the day (weather.ts). */
  weather: Weather | null;
  /** 9h: where lightning struck in the last moments (m), for the drawing. */
  strikes: { id: number; x: number; z: number; tick: number }[];
  /** The newest events (up to EVENT_KEEP). */
  events: SimEvent[];
  eventSeq: number;
  /** 8a: 'won': the Great Siege is over and the keep stands (`playOn` goes on from there). */
  outcome: 'playing' | 'lost' | 'won';
  /** 35: what the town's story is told from. */
  story: Story;
  stats: { raidersKilled: number; raidsSurvived: number; buildingsLost: number; villagersLeft: number; hungryMornings: number; /** 7p */ repairWood: number; repairStone: number; rebuilt: number; /** 7r */ burnt: number; treesBurnt: number; /** 9b: food and grain made and spoiled, by kind. */ made: Record<Perishable | 'hay' | 'wool' | 'flax' | 'cloth', number>; spoiled: Record<Perishable, number>; /** 9m: the town's dead in graves, raiders in pits. */ buried: number; pitted: number; /** 9p: animals slaughtered. */ slaughtered: number; /** 9e: ores dug and goods forged, by kind, and wares and (9f) cloth the pedlars bought. */ forged: Record<Forged, number>; sold: number; /** 9f: gold paid to and earned from caravans, rent from the market, caravans that came and were robbed. */ trade: { spent: number; earned: number; rent: number; came: number; robbed: number }; /** 9t: how often each choice of each event was taken ('thief 2'). */ town: Record<string, number> };
}

/** 35: one time raiders were here (src/sim/story.ts), from the first band's coming to the last one's end. */
export interface StoryNight {
  /** When the first loss fell (`hit`), else when they came; and whether it was dark then. */
  tick: number;
  night: boolean;
  hit: boolean;
  /** Its biggest band: whose, from which side, how many; and everyone who came. */
  lord: LordId | '';
  edge: number;
  band: number;
  size: number;
  /** The year of the siege it was (0: a raid), and whether the Great Siege. */
  siege: number;
  great: boolean;
  /** The town's losses: dead, carried off, soldiers, buildings (burnt ones among them), walls and towers, and the side of a broken gate (EDGES, -1: none). */
  people: number;
  taken: number;
  soldiers: number;
  buildings: number;
  burnt: number;
  walls: number;
  gate: number;
  /** Raiders the general killed (once it's over), and whether they brought him down. */
  kills: number;
  fell: boolean;
}
/** 35: bands of his that came, how often the general took him, how he left each time, and when he was last taken (-1: never). */
export interface StoryLord { id: LordId; came: number; taken: number; ransomed: number; freed: number; escaped: number; at: number }
/** `last`: the newest raid counted. `won`: the tick the Great Siege was beaten (-1). `fights`: raids he killed in. */
export interface Story { now: StoryNight | null; worst: StoryNight | null; last: number; won: number; lords: StoryLord[]; general: { fights: number; fell: number } }

/** 9t: the town events (src/sim/townEvents.ts). */
export type TownEventId = 'refugees' | 'festival' | 'merchant' | 'sickness' | 'wedding' | 'thief' | 'deserter' | 'frost' | 'child';

/** 9t: an event waiting for an answer: until when, how many (people, goods), the gold it's about, a good, a warlord, and a tile. */
export interface TownCard {
  id: TownEventId;
  /** Counts up from 1, so an answer can't land on the next card. */
  no: number;
  until: number;
  n: number;
  gold: number;
  good: Resource | null;
  lord: LordId | '';
  t: number;
}

/** 9s: a warlord's parley (src/sim/parley.ts), and the moments he speaks up at (src/sim/lordWord.ts). */
export type ParleyKind = 'demand' | 'threat' | 'truce';
export type LordMoment = 'met' | 'seen' | 'broke' | 'kept' | 'won' | 'lost' | 'fell';
/** A parley waiting for an answer: until when, what he asks (gold for a demand, else what he wants), and whether it's the first the town hears of him. */
export interface ParleyCard { kind: ParleyKind; lord: LordId; /** Counts up from 1. */ no: number; until: number; price: number; first: boolean }
export interface ParleyState {
  /** The tick from which the next may come, how many have come, and the latest kind. */
  next: number;
  count: number;
  last: ParleyKind | '';
  card: ParleyCard | null;
  met: LordId[];
  /** The raid (nextRaid) a parley made bigger or smaller, and by how much. */
  mark: { raid: number; size: number } | null;
  /** Raids each truce still covers, and the chance each time that he breaks it. */
  truces: { lord: LordId; raids: number; risk: number }[];
  /** Whose band is on its way against his word. */
  broke: LordId | '';
  /** The latest thing a warlord had to say, and how many there have been. */
  word: { no: number; tick: number; lord: LordId; moment: LordMoment; first: boolean } | null;
  words: number;
}

export interface TownState {
  /** Chosen when the town is made, for good. */
  on: boolean;
  /** The tick from which the next event may come, how many have come, and the latest few. */
  next: number;
  count: number;
  last: TownEventId[];
  card: TownCard | null;
  /** The sick: until when, and whether he dies of it. */
  sick: { id: number; until: number; dies: boolean }[];
  /** Nobody works until this tick. */
  rest: number;
  /** What events still add to (or take from) happiness, and why. */
  lifts: { n: number; until: number; why: string }[];
  /** Dawns of hard frost still to come. */
  frost: number;
  /** The raid (nextRaid) a deserter told of, or -1. */
  told: number;
  /** The lost child the general is looking for: the tile, and when it finds its own way. */
  child: { t: number; until: number } | null;
}

/** 9f: a standing order: every caravan is sold what's over `above`, and asked for enough to reach `below` (null: not asked). */
export interface TradeOrder { good: Tradable; above: number | null; below: number | null }

/** 9f: a caravan (src/sim/trade.ts): the tiles of its road, how many of them it has passed, where it is and faces. */
export interface Caravan {
  path: number[];
  at: number;
  x: number;
  z: number;
  fx: number;
  fz: number;
  state: 'coming' | 'here' | 'leaving';
  /** The tick it leaves, once it's here. */
  until: number;
  /** What it still has to sell, and the gold it can still pay out. */
  stock: Partial<Record<Tradable, number>>;
  purse: number;
}

export type Command =
  /** 18: what can't be paid for waits its turn; `now`: build it at once or not at all (the bot). */
  | { t: 'build'; kind: BuildableKind; x: number; y: number; turn?: number; now?: boolean }
  /** 7c: a wall or gate to stone (a palisade to a stone wall, a gate to a gatehouse); 9c: a church or tavern to the grand one (sim/grand.ts). */
  | { t: 'upgrade'; x: number; y: number }
  /** 7f: raise the main building a level (camp → hall → manor → keep). */
  | { t: 'raise' }
  /** 7c: hold a gate open (1), shut (2), or let it open and shut by itself (0). */
  | { t: 'gate'; id: number; hold: number }
  /** 7p: have the builders repair this building first (on), or in its turn (off). */
  | { t: 'repairFirst'; id: number; on: boolean }
  | { t: 'wall'; x0: number; y0: number; x1: number; y1: number; grade?: number; now?: boolean }
  | { t: 'road'; x0: number; y0: number; x1: number; y1: number; /** Cobblestone: paves new ground and the gravel it passes over. */ cobble?: boolean }
  /** 9b: drag a field; the farmhouse in reach with room takes it. */
  | { t: 'field'; x0: number; y0: number; x1: number; y1: number; crop: Crop }
  /** 9p: drag a pasture; the byre in reach with room takes it, with its first few animals. */
  | { t: 'pasture'; x0: number; y0: number; x1: number; y1: number; animal: Grazer }
  /** 9m: drag out a graveyard. */
  | { t: 'yard'; x0: number; y0: number; x1: number; y1: number }
  /** 9b: what a field grows. */
  | { t: 'crop'; id: number; crop: Crop }
  /** 9d: a hunting or fishing hut takes all it can (on) or leaves half the stock. */
  | { t: 'takeAll'; id: number; on: boolean }
  /** 9c: the tax level: 0 low, 1 normal, 2 high. */
  | { t: 'tax'; level: number }
  /** 9f: buy (lots > 0) from the caravan at the post, or sell to it (lots < 0). */
  | { t: 'trade'; good: Tradable; lots: number }
  /** 9f: a standing order for a good; both null takes it off. */
  | { t: 'tradeOrder'; good: Tradable; above: number | null; below: number | null }
  /** 9t: an answer to the event card `no`. */
  | { t: 'town'; no: number; choice: number }
  | { t: 'parley'; no: number; choice: number }
  | { t: 'demolish'; x: number; y: number }
  /** 7i: put a torch on a wall tile (on) or take it off. */
  | { t: 'torch'; x: number; y: number; on: boolean }
  /** 7i: put a brazier on a wall or tower tile (on) or take it off. */
  | { t: 'brazier'; x: number; y: number; on: boolean }
  /** 7n: put an engine on the engine tower on tile (x, y), or (null) take it off. */
  | { t: 'engine'; kind: EngineKind | null; x: number; y: number }
  /** 7r: give the engine on tile (x, y) burning shots (on), or take them off. */
  | { t: 'engineFire'; x: number; y: number; on: boolean }
  /** 7r dev and tests: set alight what's at (x, z) metres; heat 0 to 1. */
  | { t: 'alight'; x: number; z: number; heat?: number }
  /** M5: villagers to keep free for building and hauling. */
  | { t: 'reserve'; n: number }
  /** M5: workers wanted at a building. 25: `set`: the player's own number, filled before the rest; without it the place is on automatic, with `n` its limit. */
  | { t: 'staff'; id: number; n: number; set?: boolean }
  /** 25: builds up these houses a step each: as many as the stores pay for, nearest the main building first (upgrades.ts, `streetPlan`). */
  | { t: 'upgradeHouses'; ids: number[] }
  /** 8: `mix`: who's in it (else by year; axes only in a test town); `tactics`: false for the plain march, true in a test town. */
  | { t: 'raid'; size: number; edge?: number; rams?: number; mix?: RaiderRole[]; tactics?: boolean; /** 8a: the winter siege of this year instead (size and the rest don't count). */ siege?: number; /** 8c: a warlord's band. */ lord?: LordId }
  /** 8a: play on after winning. */
  | { t: 'playOn' }
  | { t: 'unit'; id: number; input: UnitInput }
  /** Take (on) or let go of (off) the general. Let go, he walks back into the keep. */
  | { t: 'general'; on: boolean; /** 30: the squad or the gate he steps out at (stepOut.ts); else the keep's door. */ squad?: number; gate?: number }
  /** M6: clear a region's bandit camp at once (bot, tests, dev hook; M7's squads later). */
  | { t: 'clearCamp'; region: number }
  /** The general's input for this tick (only while driven). */
  | { t: 'gen'; input: GeneralInput }
  /** 9: the general calls the squads round him. */
  | { t: 'call'; order: 'follow' | 'charge' | 'hold' }
  /** 9: pay for the captured general. */
  | { t: 'ransom' }
  /** 29: buy one captive villager back from the camp in this region. */
  | { t: 'buyBack'; region: number }
  /** 33: a warlord you hold: gold for him, or a truce. */
  | { t: 'lordRansom'; lord: LordId }
  | { t: 'lordFree'; lord: LordId }
  /** M7: raise a new squad at a barracks (the first with room when `barracks` is -1). */
  | { t: 'recruit'; barracks: number; type: SquadType; size: number }
  /** M7: a squad's order. x, z: the point clicked (metres); fx, fz: a facing (optional). target: a gate or region id. */
  | { t: 'order'; squad: number; /** 9v: or a stance (TACTICS says who can); 'volley' wants its spot in x, z. */ order: SquadCall; x?: number; z?: number; fx?: number; fz?: number; target?: number; /** 7d: men abreast (move). */ cols?: number; /** 7d: a squad id; squads ordered with the same group march to arrive together. */ group?: number }
  /** 9l: hire this kind's company of mercenaries. */
  | { t: 'hire'; type: SquadType }
  /** M7: a squad's wanted size. */
  | { t: 'resize'; squad: number; size: number }
  /** M7: send a squad home: its men become villagers again and their kit goes back to the stores. */
  | { t: 'disband'; squad: number }
  /** M7 dev and tests: a full squad standing at (x, z) at once, no barracks or kit. */
  | { t: 'squad'; type: SquadType; size: number; x: number; z: number; fx?: number; fz?: number; /** 7h: 1 for an enemy squad (a mock battle). */ side?: 0 | 1 }
  /** 7h: armour a cavalry squad's horses. */
  | { t: 'bard'; squad: number }
  /** 9e: steel weapons for a squad. */
  | { t: 'steel'; squad: number }
  /** 7h: buy horses for the stables. */
  | { t: 'horses'; n: number }
  /** 8b: buy the general a weapon at the smithy, or his war horse at the stable. */
  | { t: 'gear'; item: GearItem }
  /** 8b dev and tests: give him these at once, for nothing. */
  | { t: 'giveGear'; items: GearItem[] }
  /** 7h: send a scout to a hidden region (on), or call it off. */
  | { t: 'scout'; region: number; on: boolean };
