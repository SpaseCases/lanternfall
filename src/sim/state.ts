// A fresh town: the main building (7f: a camp) in the middle of an empty valley, a few villagers.

import { placeBushes } from './berries.ts';
import { placeFish, placeHerds } from './wildlife.ts';
import { dropFields } from './fields.ts';
import { flockFor } from './livestock.ts';
import { dropPastures } from './pastures.ts';
import { emptyLarder, noSpoil } from './larder.ts';
import { BUILDINGS, GENERAL, GRID, LEVELS, MOOD, RESERVE, SCOUT, SEAT, SIM_VERSION, START, TICK_HZ, TILE, type BuildingKind, type Level, type RaiderRole, type SiegeEngine } from './config.ts';
import { freshStory } from './story.ts';
import { buildingCentre, tileIndex, tileOfMetres } from './grid.ts';
import { clearUnder, placeNodes } from './nodes.ts';
import { clearRoads } from './roads.ts';
import { randRange } from './rng.ts';
import type { Building, EventType, General, SimEvent, SimState, Unit } from './types.ts';
import { useValley } from './land.ts';
import { freshRegions, onRemoved, spawnCamps } from './territory.ts';
import { valleyFor } from './valley.ts';
import { freshWarlords } from './warlords.ts';
import { freshParley } from './lordWord.ts';
import { freshTown } from './townEvents.ts';
import { freshNoble, type Crest, type NobleId } from './noble.ts';

export interface FoundOptions {
  /** Regions, claims, camps and frontier raids (default on; off for the scripted test towns). */
  territory?: boolean;
  /** 8: how hard the town is (default normal), for good. */
  level?: Level;
  /** 9t: town events (default: with territory). Opted out of when the town is made, for good. */
  townEvents?: boolean;
  /** 9j: the noble house (default none: no bonus) and the crest made for it, for good. */
  noble?: NobleId | null;
  crest?: Crest;
}

export const EVENT_KEEP = 30;

export function createState(seed: number, opts: FoundOptions = {}): SimState {
  const territory = opts.territory ?? true;
  const valley = valleyFor(seed);
  useValley(valley);
  const level = opts.level ?? 'normal';
  const start = LEVELS[level].start;
  const nodes = placeNodes(seed, valley);
  const s: SimState = {
    version: SIM_VERSION,
    seed,
    tick: 0,
    rng: (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0,
    nextId: 1,
    grid: new Array<number>(GRID * GRID).fill(0),
    gridRev: 0,
    pathRev: 0,
    roads: [],
    cobbles: [],
    roadRev: 0,
    lightRev: 0,
    walkRev: 0,
    lightsOut: false,
    wood: Math.round(START.wood * start),
    stone: Math.round(START.stone * Math.max(1, start)),
    bread: 0,
    veg: Math.round(START.food * start),
    berries: 0,
    meat: 0,
    fish: 0,
    smoked: 0,
    eggs: 0,
    milk: 0,
    hay: 0,
    wool: 0,
    flax: 0,
    cloth: 0,
    wheat: 0,
    flour: 0,
    barley: 0,
    ale: 0,
    ore: 0,
    coal: 0,
    copper: 0,
    goldore: 0,
    iron: 0,
    steel: 0,
    weapons: 0,
    steelarms: 0,
    wares: 0,
    gold: 0,
    nodes,
    nodeRev: 0,
    reserve: RESERVE,
    territory,
    regions: territory ? freshRegions(valley) : [],
    territoryRev: 0,
    warlords: territory ? freshWarlords(valley) : [],
    buildings: [],
    fields: [],
    dead: [],
    yards: [],
    pastures: [],
    bushes: placeBushes(seed, valley, nodes),
    bushRev: 0,
    ...placeHerds(seed, valley, nodes),
    waters: placeFish(valley),
    catches: [],
    logs: [],
    plunder: { captives: [], sacks: [], hoards: [] },
    spoil: { today: noSpoil(), part: noSpoil() },
    ruins: [],
    waiting: [],
    keepHit: -1,
    watch: [],
    owed: { wood: 0, stone: 0 },
    units: [],
    arrows: [],
    bolts: [],
    shots: [],
    bursts: [],
    wild: [],
    ash: [],
    lines: [],
    pools: [],
    fireRev: 0,
    general: freshGeneral(),
    raids: [],
    ladders: [],
    squads: [],
    horses: 0,
    foal: 0,
    scouting: [],
    nextRaid: 0,
    mercs: { pike: 0, knight: 0, archer: 0, cavalry: 0 },
    coming: null,
    muster: null,
    level,
    spawnTimer: 0,
    tax: 1,
    mood: { score: MOOD.small.score, low: 0, funeral: -1 },
    trade: { press: {}, orders: [], next: -1, visits: 0, caravan: null },
    town: freshTown(opts.townEvents ?? territory),
    parley: freshParley(),
    noble: freshNoble(opts.noble ?? null, opts.crest),
    weather: null,
    strikes: [],
    events: [],
    eventSeq: 0,
    outcome: 'playing',
    story: freshStory(),
    stats: { raidersKilled: 0, raidsSurvived: 0, buildingsLost: 0, villagersLeft: 0, hungryMornings: 0, repairWood: 0, repairStone: 0, rebuilt: 0, burnt: 0, treesBurnt: 0, made: { ...noSpoil(), hay: 0, wool: 0, flax: 0, cloth: 0 }, spoiled: noSpoil(), buried: 0, pitted: 0, slaughtered: 0, forged: { coal: 0, copper: 0, goldore: 0, steel: 0, steelarms: 0, wares: 0, gold: 0 }, sold: 0, trade: { spent: 0, earned: 0, rent: 0, came: 0, robbed: 0 }, town: {} },
  };
  const k = Math.floor(GRID / 2) - 1;
  const keep = addBuilding(s, 'keep', k, k, true);
  // 7f: a new town starts as a camp (level 0); the scripted test towns keep their full keep.
  keep.grade = territory ? 0 : 3;
  keep.hp = keep.pathHp = SEAT.hp[keep.grade]!;
  clearUnder(s, keep); // the keep's own clearing: its wood was used long ago
  for (let i = 0; i < START.villagers; i++) addVillager(s);
  if (territory) spawnCamps(s);
  return s;
}

/** The general as a new town has him: in the keep, sword in hand, nobody driving. */
export function freshGeneral(): General {
  return {
    unit: -1, driven: false, captive: null, engine: -1, weapon: 'sword', fx: 0, fy: 0, fz: 1,
    stamina: GENERAL.stamina, rest: 0, swing: -1, combo: 0, queued: false, blocking: false,
    stagger: 0, draw: 0, calm: 0, swingTick: -1, hitTick: -1, blockTick: -1, hurtTick: -1, kills: 0,
    owned: ['sword', 'bow'], torch: false, load: 0, horse: null, mounted: false, couch: 0, kindle: 0, burnt: false,
    tool: null, deer: -1, fish: 0, fishAt: 0, blow: -1, logs: 0, tree: -1, cuts: 0, line: null,
  };
}

/**
 * 7c: the turn a building gets when nobody chose one (scripted and bot towns, old callers): a hash
 * of its id, the quarter turn the renderer used to pick itself before 7c, so those towns look as before.
 */
export function defaultTurn(id: number): number {
  return ((id * 2654435761) >>> 0) % 4;
}

/**
 * Places a building with no checks (callers check). M5: it goes up as a site that builders

 * finish, unless `finished` (the keep, scripted towns).
 */
export function addBuilding(s: SimState, kind: BuildingKind, x: number, y: number, finished = false, turn?: number, id = s.nextId++): Building {
  const def = BUILDINGS[kind];
  const b: Building = {
    id, kind, x, y, hp: def.hp, workers: [], cooldown: 0, pathHp: def.hp,
    work: finished ? 0 : Math.max(1, Math.round(def.build * TICK_HZ)), staff: def.workers, set: false, held: 0, larder: kind === 'house' ? emptyLarder() : null, fuel: 0, note: '',
    turn: turn === undefined ? defaultTurn(id) : ((Math.round(turn) % 4) + 4) % 4,
    grade: 0, up: 0, open: false, hold: 0, torch: false, brazier: false, engine: null, first: false, fire: 0, takeAll: false, flock: flockFor(kind), rack: 0,
  };


  s.buildings.push(b);
  const size = BUILDINGS[kind].size;
  // 7p: whatever goes up clears the rubble under it.
  if (s.ruins.length) s.ruins = s.ruins.filter((r) => !(r.x < x + size && x < r.x + BUILDINGS[r.kind].size && r.y < y + size && y < r.y + BUILDINGS[r.kind].size));
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) s.grid[tileIndex(x + dx, y + dy)] = b.id;
  s.gridRev++;
  clearRoads(s, x, y, size);
  return b;
}

export function removeBuilding(s: SimState, b: Building): void {
  const size = BUILDINGS[b.kind].size;
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) s.grid[tileIndex(b.x + dx, b.y + dy)] = 0;
  s.buildings = s.buildings.filter((o) => o.id !== b.id);
  onRemoved(s, b);
  if (b.kind === 'farm') dropFields(s, b.id); // 9b
  if (b.kind === 'byre') dropPastures(s, b.id); // 9p
  for (const u of s.units) {
    if (u.job === b.id) {
      u.job = -1;
      u.node = -1;
      u.plant = -1;
      u.prey = -1;
      if (u.task === 'toWork' || u.task === 'work' || u.task === 'toLogs' || u.task === 'crew' || u.task === 'toRepair' || u.task === 'repair') u.task = 'idle';
    }
    if (u.dest === b.id) {
      u.dest = -1;
      if (u.task === 'toSite' || u.task === 'build' || u.task === 'toRepair' || u.task === 'repair' || u.task === 'deliver' || u.task === 'fetch') u.task = 'idle';
    }
    if (u.home === b.id) u.home = -1;
  }
  for (const q of s.squads) if (q.barracks === b.id) q.barracks = -1; // M7: no more refills
  s.gridRev++;
}

function blankUnit(s: SimState, kind: Unit['kind'], x: number, z: number, hp: number): Unit {
  return {
    id: s.nextId++, kind, ctrl: 'ai', x, z, hp,
    ox: randRange(s, -0.5, 0.5), oz: randRange(s, -0.5, 0.5),
    attackCd: 0, job: -1, task: 'idle', timer: 0, carryRes: null, carry: 0, node: -1, plant: -1, prey: -1, dest: -1, home: -1, hunger: 0, role: '', engine: '', raid: -1, camp: -1, squad: -1, slot: -1, up: false, climb: 0, climbTo: -1, tw: -1, h: 0, post: -1,
  };
}

export function addVillager(s: SimState): Unit {
  const keep = s.buildings.find((b) => b.kind === 'keep')!;
  // Step out of the keep's south door.
  const x = (keep.x + 1.5) * TILE + randRange(s, -1.5, 1.5);
  const z = (keep.y + 3.4) * TILE + randRange(s, 0, 1);
  const u = blankUnit(s, 'villager', x, z, 20);
  s.units.push(u);
  return u;
}

export function addRaider(s: SimState, x: number, z: number, hp: number, raid: number, kind: 'raider' | 'ram' = 'raider', role: RaiderRole = 'axe', engine: SiegeEngine = 'ram'): Unit {
  const u = blankUnit(s, kind, x, z, hp);
  if (kind === 'raider') u.role = role;
  else u.engine = engine;
  u.raid = raid;
  s.units.push(u);
  return u;
}

/** M7: a soldier of squad `squad` at (x, z). */
export function addSoldier(s: SimState, x: number, z: number, hp: number, squad: number): Unit {
  const u = blankUnit(s, 'soldier', x, z, hp);
  u.squad = squad;
  s.units.push(u);
  return u;
}

/** 7h: a scout from post `job`, bound for region `node`, which he watches from tile `spot`. */
export function addScout(s: SimState, x: number, z: number, job: number, node: number, spot: number): Unit {
  const u = blankUnit(s, 'scout', x, z, SCOUT.hp);
  u.job = job;
  u.node = node;
  u.plant = spot;
  s.units.push(u);
  return u;
}

/** Where a message happened: a unit or point (metres), a region (its hold, in tiles) or a building. */
export type Where = { x: number; z: number } | { hx: number; hy: number } | Pick<Building, 'kind' | 'x' | 'y'>;

/** 26: `at` is kept as a tile, not an id: the thing may be gone when its line in the list is clicked. */
export function emit(s: SimState, type: EventType, msg: string, at?: Where): void {
  const e: SimEvent = { seq: ++s.eventSeq, tick: s.tick, type, msg };
  if (at) e.at = tileAt(at);
  s.events.push(e);
  if (s.events.length > EVENT_KEEP) s.events.shift();
}

function tileAt(at: Where): { x: number; y: number } {
  if ('hx' in at) return { x: at.hx, y: at.hy };
  const m = 'z' in at ? at : buildingCentre(at);
  return { x: tileOfMetres(m.x), y: tileOfMetres(m.z) };
}
