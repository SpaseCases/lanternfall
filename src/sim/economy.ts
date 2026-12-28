// The town's economy (M5): villagers, jobs, builders and haulers, the daily upkeep, and new
// villagers moving in. One brain per villager, called once a tick from step(); like every brain
// it only returns a UnitInput (applyInput moves the villager).
//
// What a villager does, in order of need:
//   - carrying goods: take them to the nearest store (the keep or a storehouse);
//   - a job with work to do: fell a tree in reach, dig, tend or harvest a field, or fetch a
//     workshop's inputs and work them; 7p: a hut's builder repairs what's worn or damaged;
//   - otherwise (no job, or the job has nothing to do: a farm in winter, a smelter with no ore):
//     build a site that needs hands, or carry food (and firewood in winter) to a house pantry;
//   - nothing: stand and look again in a second.
// 9a (home.ts): at night they go home to bed, and a raid sends them to the nearest house with room.

import {
  BED, BUILDERS_PER_SITE, BUILDINGS, CROP, DAWN_UPKEEP_HOUR, DAY_TICKS, FIREWOOD_PER_DAY, FOOD_PER_DAY, HAUL_LOAD, JOBS, LEAVE_AFTER, PANTRY_DAYS,
  FIREWOOD_REACH, FORESTER, FORGE, HUNT, KEEPER, GRID, RECIPES, SETTLE_FOOD, START, TAXES, ALE, HOUSE, MOOD, TICK_HZ, TILE, VILLAGER_SPAWN_TICKS, WOOD_REACH, REPAIR, FOOD_KINDS, type BuildingKind, type FoodKind, type Deposit, type Perishable, type Resource,
} from './config.ts';
import { planBurial, stepDead, undertaker } from './burials.ts';
import { catchFish, dressDeer, killDeer, mayCatch, pickPrey, preyOf, stepWildlife, waterOf } from './wildlife.ts';
import { bushAt, pickBerries, pickBush, ripenBushes } from './berries.ts';
import { fieldAt, isField, pickFieldTile, restFields, tend } from './fields.ts';
import { doChore, herdings, pickHerd, restNote, stepHerds } from './livestock.ts';
import { isPasture, pastureAt, pastureTile } from './pastures.ts';
import { eat, enoughAle, enoughBread, foodDays, foodOf, GOOD_WORD, hiredSquads, isFood, makesOf, recipeOf, spoilFood } from './larder.ts';
import { planRepair, repairOnce, wearDown, workTicksAt } from './repairs.ts';
import { daysToWinter, hourOf, seasonOf } from './clock.ts';
import { moodSpeed, stepMood, taverns, workPace } from './happiness.ts';
import { buildPace, withBonus } from './noble.ts';
import { stepParley } from './parley.ts';
import { resting, stepTown } from './townEvents.ts';
import { atRound, bedOf, bedtime, camping, indoors, mayFinish, nextRound, onWatch, pickShelter, pickWatch, shelters } from './home.ts';
import { isDusk } from './lights.ts';
import { pickLogs, stepLogs, takeLogs } from './logs.ts';
import { roomFor } from './engines.ts';
import { bucketBrain, wildTiles } from './fire.ts';
import { armsHint } from './army.ts';
import { payCompanies } from './mercs.ts';
import { onRaised } from './seat.ts';
import { nextAt, tileField } from './field.ts';
import { findBuilding, inGrid, keepOf, tileCentre, tileIndex, tileOfMetres } from './grid.ts';
import { pickPlantTile, plantProblem } from './forester.ts';
import { depositsAt, dig, canDig, fell, plantSpot, plantTree, regrowTrees, treeDistance, treePos, treesOn } from './nodes.ts';
import { addVillager, emit } from './state.ts';
import { addToStores, capacity, full, isStore, nearestStore, takeRecipe } from './stores.ts';
import type { Building, SimState, Unit, UnitInput } from './types.ts';
import { onFinished } from './territory.ts';
import { marketDay } from './market.ts';
import { stepTrade } from './trade.ts';
import { IDLE, onFootprint, towards, walkTo } from './units.ts';
import { builtUp, inHand, roomIn, stepOf } from './upgrades.ts';
import { maxHp } from './walls.ts';

const NAME: Record<BuildingKind, string> = {
  keep: 'The keep', house: 'A house', woodcutter: 'A woodcutter', forester: 'A forester', builder: "A builder's hut", quarry: 'A quarry', wall: 'A wall', gate: 'A gate', tower: 'An archer tower', stairtower: 'A stair tower', enginetower: 'An engine tower',
  farm: 'A farmhouse', windmill: 'A windmill', bakery: 'A bakery', granary: 'A granary', gatherer: "A gatherer's hut", hunter: 'A hunting hut', fisher: 'A fishing hut', smokehouse: 'A smokehouse', coop: 'A chicken coop', pigpen: 'A pigpen', byre: 'A byre', storehouse: 'A storehouse', mine: 'A mine', smelter: 'A smelter', smithy: 'A smithy', outpost: 'An outpost', barracks: 'A barracks', stable: 'A stable', scoutpost: 'A scout post', lamp: 'A lamp post',
  well: 'A well', church: 'A church', brewery: 'A brewery', tavern: 'A tavern', morgue: 'A morgue', forge: 'A forge', coppersmith: 'A coppersmith', mint: 'The mint', weaver: "A weaver's", market: 'The market square', tradepost: 'The trading post',
};

/** Villagers the town can house: the keep's folk plus the room in each finished house. */
export function housingCap(s: SimState): number {
  let n = START.villagers;
  for (const b of s.buildings) if (b.kind === 'house' && b.work === 0) n += roomIn(b);
  return n;
}

export function villagerCount(s: SimState): number {
  let n = 0;
  for (const u of s.units) if (u.kind === 'villager') n++;
  return n;
}

/** 16: villagers there is no bed for, in the houses or the main building. */
export const homeless = (s: SimState): number => Math.max(0, villagerCount(s) - housingCap(s));

/** The economy's once-a-tick work, before the units move. */
export function stepEconomy(s: SimState): void {
  regrowTrees(s);
  ripenBushes(s); // 9b
  stepWildlife(s); // 9d
  stepLogs(s); // 20
  stepTrade(s); // 9f
  settle(s);
  stepDead(s); // 9m
  if (isDawn(s.tick)) {
    upkeep(s);
    if (stepMood(s)) fedUp(s); // 9c
    marketDay(s); // 9e, 9f
    stepHerds(s); // 9p
    spoilFood(s); // 9b
    restFields(s);
    wearDown(s); // 7p
    if (daysToWinter(s.tick) === 1) emit(s, 'winter', `Winter tomorrow: food for ${foodDays(s)} ${foodDays(s) === 1 ? 'day' : 'days'}, wood ${Math.floor(s.wood)}.`); // 24
  }
  stepTown(s); // 9t: after the dawn's upkeep
  stepParley(s); // 9s
  if (isDusk(s.tick)) {
    for (const u of s.units) if (u.kind === 'villager' && u.home < 0) u.home = homeFor(s, u); // 9a: whoever lost theirs
    pickWatch(s);
  }
  assignJobs(s);
}

// ---- New villagers ----

function settle(s: SimState): void {
  const villagers = villagerCount(s);
  if (villagers < housingCap(s) && foodOf(s) >= SETTLE_FOOD * villagers) {
    if (++s.spawnTimer >= VILLAGER_SPAWN_TICKS * (s.mood.score > MOOD.high ? MOOD.sooner : 1)) {
      s.spawnTimer = 0;
      const u = addVillager(s);
      u.home = homeFor(s, u);
      emit(s, 'villagerBorn', 'A new villager has moved in.');
    }
  } else s.spawnTimer = 0;
}

/**
 * A home for villager `u`: the keep for the first START.villagers, then a finished house with
 * room (in the order built), else the keep (-1).
 */
export function homeFor(s: SimState, u: Unit): number {
  const folk = new Map<number, number>();
  let inKeep = 0;
  for (const o of s.units) {
    if (o.kind !== 'villager' || o === u) continue;
    if (o.home >= 0) folk.set(o.home, (folk.get(o.home) ?? 0) + 1);
    else inKeep++;
  }
  if (inKeep < START.villagers) return -1;
  for (const b of s.buildings) if (b.kind === 'house' && b.work === 0 && (folk.get(b.id) ?? 0) < roomIn(b)) return b.id;
  return -1;
}

// ---- Upkeep at dawn ----

const DAWN = Math.round((((DAWN_UPKEEP_HOUR - 6 + 24) % 24) / 24) * DAY_TICKS);

/** Dawn on any day but the first: the moment the daily upkeep comes due. */
export function isDawn(tick: number): boolean {
  return tick > 0 && tick % DAY_TICKS === DAWN && Math.abs(hourOf(tick) - DAWN_UPKEEP_HOUR) < 0.01;
}

/**
 * Every villager eats, and in winter burns firewood. House folk use their pantry first and fetch
 * the rest from the stores; keep folk eat from the stores. A villager fed from a full pantry, or
 * living in the keep, pays the day's tax (one who had to queue at the stores doesn't). One who
 * goes without LEAVE_AFTER mornings running leaves the town.
 */
export function upkeep(s: SimState): void {
  const winter = seasonOf(s.tick) === 'winter';
  const fuelNeed = winter ? FIREWOOD_PER_DAY : 0;
  let hungry = 0;
  let tax = 0;
  let turn = 0; // 9b: everyone's plate starts with another kind, so the kinds go down evenly
  const leaving: Unit[] = [];
  const paid = new Set<Building>(); // 9g: better homes that have paid their own share
  for (const u of s.units) {
    if (u.kind !== 'villager') continue;
    const home = u.home >= 0 ? findBuilding(s, u.home) : null;
    let food = FOOD_PER_DAY;
    let fuel = fuelNeed;
    if (home && home.work === 0) {
      if (home.larder) food -= eat(home.larder, food, turn);
      const w = Math.min(fuel, home.fuel);
      home.fuel -= w;
      fuel -= w;
    }
    const fromStores = food > 0 || fuel > 0;
    turn++;
    const ok = foodOf(s) >= food && s.wood >= fuel;
    if (ok) {
      eat(s, food, turn);
      s.wood -= fuel;
      u.hunger = 0;
      if (!fromStores || !home) tax += TAXES[s.tax]!;
      if (!fromStores && home && !paid.has(home)) {
        paid.add(home);
        tax += HOUSE.tax[home.grade]! * TAXES[s.tax]!;
      }
    } else {
      u.hunger++;
      hungry++;
      if (u.hunger >= LEAVE_AFTER) leaving.push(u);
    }
  }
  s.gold += withBonus(s, 'gold', tax);
  s.stats.hungryMornings += hungry;
  if (hungry > leaving.length) emit(s, 'hunger', `${hungry} villager${hungry === 1 ? '' : 's'} went without ${winter ? 'food or firewood' : 'food'} this morning.`);
  for (const u of leaving) {
    removeVillager(s, u);
    s.stats.villagersLeft++;
  }
  if (leaving.length) emit(s, 'villagerLeft', `${leaving.length === 1 ? 'A villager has' : `${leaving.length} villagers have`} left the town after two hungry mornings.`);
  // M7: soldiers eat from the stores after the villagers (no tax); two hungry mornings and one deserts.
  const deserting: Unit[] = [];
  const hired = hiredSquads(s);
  for (const u of s.units) {
    if ((u.kind !== 'soldier' || hired.has(u.squad)) && u.kind !== 'scout') continue;
    if (foodOf(s) >= FOOD_PER_DAY) {
      eat(s, FOOD_PER_DAY, ++turn);
      u.hunger = 0;
    } else if (++u.hunger >= LEAVE_AFTER) deserting.push(u);
  }
  if (deserting.length) {
    s.units = s.units.filter((u) => !deserting.includes(u));
    emit(s, 'deserted', `${deserting.length === 1 ? 'A soldier has' : `${deserting.length} soldiers have`} deserted after two hungry mornings.`);
  }
  payCompanies(s); // 9l
  armsHint(s);
}

/** 9c: happiness has been very low for days: the newest villager leaves the town. */
function fedUp(s: SimState): void {
  const u = s.units.findLast((o) => o.kind === 'villager' && o.hp > 0);
  if (!u) return;
  removeVillager(s, u);
  s.stats.villagersLeft++;
  emit(s, 'villagerLeft', 'A villager has left: the town has been unhappy for days.');
}

export function removeVillager(s: SimState, u: Unit): void {
  if (u.job >= 0) {
    const b = findBuilding(s, u.job);
    if (b) b.workers = b.workers.filter((id) => id !== u.id);
  }
  s.units = s.units.filter((o) => o !== u);
}

// ---- Jobs ----

/** Jobs are filled in this order: food first, then the crews of engines on towers (7n), the first woodcutter, the bakery and mill (9b), the builders (7p), the morgue (9m: with nobody to bury they build and haul), the other woodcutters, then the rest (each kind in the order built). */
export const JOB_ORDER: readonly (BuildingKind | 'engine' | 'firstWood')[] = ['farm', 'engine', 'firstWood', 'bakery', 'windmill', 'builder', 'morgue', 'woodcutter', 'hunter', 'fisher', 'smokehouse', 'byre', 'coop', 'pigpen', 'gatherer', 'forester', 'quarry', 'mine', 'smelter', 'smithy', 'forge', 'coppersmith', 'mint', 'weaver', 'brewery', 'tavern', 'church'];

const JOB_PLACE = new Map(JOB_ORDER.map((k, i) => [k, i]));

/** The place in JOB_ORDER of a building's jobs. `first`: the id of the oldest woodcutter with work for hands (7p: a hut never takes a small town's only woodcutters). */
const jobAt = (b: Building, first: number): (typeof JOB_ORDER)[number] => (b.engine ? 'engine' : b.id === first ? 'firstWood' : b.kind);

/**
 * Keeps `reserve` villagers free for building and hauling and gives the rest jobs, by JOB_ORDER,
 * up to each workplace's staff. When a farm opens and every hand is taken, the newest worker
 * of the lowest kind moves over; lowering a staff or raising the reserve lets workers go.
 */
export function assignJobs(s: SimState): void {
  let villagers = 0;
  for (const u of s.units) if (u.kind === 'villager') villagers++;
  let left = Math.max(0, villagers - Math.min(s.reserve, villagers));
  const want = new Map<number, number>();
  const first = s.buildings.find((b) => b.kind === 'woodcutter' && slots(s, b) > 0)?.id ?? -1;
  // 13: the workplaces in the order their jobs are filled (by kind, then as built), sorted once a tick.
  const places: Building[][] = JOB_ORDER.map(() => []);
  for (const b of s.buildings) {
    const at = JOB_PLACE.get(jobAt(b, first));
    if (at !== undefined) places[at]!.push(b);
  }
  for (const list of places) {
    for (const b of list) {
      const n = Math.min(slots(s, b), left);
      want.set(b.id, n);
      left -= n;
    }
  }
  for (const b of s.buildings) {
    const w = want.get(b.id) ?? 0;
    while (b.workers.length > w) release(s, b, b.workers[b.workers.length - 1]!);
  }
  let i = 0;
  const units = s.units;
  for (const list of places) {
    for (const b of list) {
      const w = want.get(b.id)!;
      while (b.workers.length < w) {
        while (i < units.length && (units[i]!.kind !== 'villager' || units[i]!.job >= 0)) i++;
        if (i >= units.length) return;
        const u = units[i]!;
        b.workers.push(u.id);
        u.job = b.id;
      }
    }
  }
}

/** Workers a building takes now: none while it's a site or once its stone or ore is dug out. */
function slots(s: SimState, b: Building): number {
  const def = BUILDINGS[b.kind];
  const room = roomFor(b);
  if (room === 0) return 0;
  if (b.work > 0 || b.fire > 0) return 0; // 7r: nobody works in a burning building
  if (b.kind === 'quarry' && !canDig(s, 'stone', b.x, b.y, def.size)) return 0;
  if (b.kind === 'mine' && !canDig(s, 'seam', b.x, b.y, def.size)) return 0;
  return Math.min(b.staff, room);
}

function release(s: SimState, b: Building, id: number): void {
  b.workers = b.workers.filter((w) => w !== id);
  const u = s.units.find((o) => o.id === id);
  if (!u) return;
  u.job = -1;
  u.node = -1;
  u.plant = -1;
  u.prey = -1;
  if (u.task === 'toWork' || u.task === 'work' || u.task === 'toLogs' || u.task === 'crew' || u.task === 'toRepair' || u.task === 'repair') u.task = 'idle';
}

/** Sets why a building stands idle. Running out of trees, stone or ore is said once, as an event. */
function setNote(s: SimState, b: Building, note: string, say = false): void {
  if (b.note === note) return;
  b.note = note;
  if (say && note) emit(s, 'idle', `${NAME[b.kind]}: ${note}`);
}

// ---- The villager's brain ----

/** How many villagers are already on their way to, or working at, a site or a load for `dest`. */
function headedTo(s: SimState, dest: number, tasks: readonly Unit['task'][]): number {
  let n = 0;
  for (const u of s.units) if (u.kind === 'villager' && u.dest === dest && tasks.includes(u.task)) n++;
  return n;
}

const jobOf = (s: SimState, u: Unit): Building | null => (u.job >= 0 ? findBuilding(s, u.job) : null);

export function villagerBrain(s: SimState, u: Unit, raidOn: boolean): UnitInput {
  const keep = keepOf(s);
  if (!keep) return IDLE;
  if (u.task === 'bucket') return bucketBrain(s, u) ?? idle(u); // 7r: also in a raid, out of the raiders' way
  if (raidOn) {
    if (u.task === 'asleep' && !camping(s, u)) u.task = 'sheltered'; // woken, and already safe
    else if (u.task !== 'shelter' && u.task !== 'sheltered') head(u, 'shelter', pickShelter(s, u));
  } else if (onWatch(s, u) && !resting(s, u)) {
    if (u.task !== 'watch') head(u, 'watch', null);
  } else if (bedtime(s, u)) {
    const bed = bedOf(s, u) ?? keep;
    if (indoors(u) && u.dest === bed.id) u.task = 'asleep';
    else if ((u.task !== 'toBed' || u.dest !== bed.id) && !mayFinish(s, u)) head(u, 'toBed', bed);
  } else if (indoors(u) || u.task === 'shelter' || u.task === 'toBed' || u.task === 'watch') idle(u);
  switch (u.task) {
    case 'shelter': {
      let to = u.dest >= 0 ? findBuilding(s, u.dest) : null;
      if (!to || !shelters(s, u, to)) to = pickShelter(s, u) ?? keep;
      u.dest = to.id;
      if (onFootprint(u, to)) {
        if (to === keep) storeLoad(s, u);
        u.dest = to.id;
        u.task = 'sheltered';
        return IDLE;
      }
      const way = walkTo(s, u, to);
      if (way !== IDLE || to === keep) return way;
      u.dest = keep.id; // no way to that house
      return walkTo(s, u, keep);
    }
    case 'sheltered': {
      // The house fell or caught fire: on to the next.
      const b = u.dest >= 0 ? findBuilding(s, u.dest) : null;
      if (!b || (b !== keep && b.fire > 0)) head(u, 'shelter', pickShelter(s, u));
      return IDLE;
    }
    case 'toBed': {
      const bed = findBuilding(s, u.dest) ?? keep;
      if (!onFootprint(u, bed)) return walkTo(s, u, bed);
      if (bed === keep) storeLoad(s, u);
      u.dest = bed.id;
      u.task = 'asleep';
      return IDLE;
    }
    case 'asleep':
      return IDLE;
    case 'watch': {
      if (u.timer > 0) {
        u.timer--;
        return IDLE;
      }
      const stop = u.dest >= 0 ? findBuilding(s, u.dest) : null;
      const way = stop && !atRound(u, stop) ? walkTo(s, u, stop) : IDLE;
      if (way !== IDLE) return way;
      u.dest = nextRound(s, u)?.id ?? -1;
      u.timer = BED.pause;
      return IDLE;
    }
    case 'idle':
      if (u.timer > 0) {
        u.timer--;
        return IDLE;
      }
      decide(s, u);
      if (u.task === 'idle') {
        u.timer = TICK_HZ;
        return IDLE;
      }
      return villagerBrain(s, u, raidOn);
    case 'toWork':
      return goToWork(s, u);
    case 'work':
      return doWork(s, u);
    case 'toLogs':
      return goToLogs(s, u); // 20
    case 'toKeep': {
      // 9l: picked once: between two stores the nearest changed at every step, and they paced there for good.
      const had = u.dest >= 0 ? findBuilding(s, u.dest) : null;
      const store = had && isStore(had, u.carryRes) ? had : (nearestStore(s, u.x, u.z, u.carryRes) ?? keep);
      u.dest = store.id;
      if (onFootprint(u, store)) {
        storeLoad(s, u);
        u.task = 'idle';
        return IDLE;
      }
      return walkTo(s, u, store);
    }
    case 'fetch':
      return doFetch(s, u);
    case 'deliver':
      return doDeliver(s, u);
    case 'toSite': {
      const site = u.dest >= 0 ? findBuilding(s, u.dest) : null;
      if (!site || !inHand(site) || (site.up > 0 && site.fire > 0)) return idle(u);
      if (onFootprint(u, site)) {
        u.task = 'build';
        return IDLE;
      }
      return walkTo(s, u, site);
    }
    case 'build': {
      const site = u.dest >= 0 ? findBuilding(s, u.dest) : null;
      if (!site || !inHand(site) || (site.up > 0 && site.fire > 0)) return idle(u);
      // 7p: a hut's builder works at twice the speed.
      labour(s, site, (jobOf(s, u)?.kind === 'builder' ? REPAIR.siteSpeed : 1) * moodSpeed(s));
      return IDLE;
    }
    case 'toDead':
    case 'lift':
    case 'bier':
    case 'toGrave':
    case 'dig':
      return undertaker(s, u); // 9m
    case 'toRepair': {
      const b = u.dest >= 0 ? findBuilding(s, u.dest) : null;
      if (!b || b.work > 0) return idle(u);
      if (!onFootprint(u, b)) {
        const way = walkTo(s, u, b);
        return way === IDLE ? idle(u) : way; // the way there was closed: look again
      }
      u.task = 'repair';
      u.timer = workTicksAt(jobOf(s, u), TICK_HZ);
      return IDLE;
    }
    case 'repair': {
      const b = u.dest >= 0 ? findBuilding(s, u.dest) : null;
      if (!b || b.work > 0) return idle(u);
      if (--u.timer > 0) return IDLE;
      if (!repairOnce(s, b)) return idle(u);
      u.timer = workTicksAt(jobOf(s, u), TICK_HZ);
      return IDLE;
    }
  }
  return IDLE;
}

/** 9a: drops what they were at (a load stays on their back) and sets out for `to`. */
function head(u: Unit, task: 'shelter' | 'toBed' | 'watch', to: Building | null): void {
  u.task = task;
  u.dest = to ? to.id : -1;
  u.node = -1;
  u.plant = -1;
  u.prey = -1;
  u.timer = 0;
}

function idle(u: Unit): UnitInput {
  u.task = 'idle';
  u.dest = -1;
  u.node = -1;
  u.plant = -1;
  u.prey = -1;
  u.timer = 0;
  return IDLE;
}

/** Puts what a villager carries into the stores (a pantry or workshop load goes back too). */
function storeLoad(s: SimState, u: Unit): void {
  if (u.carry > 0 && u.carryRes) addToStores(s, u.carryRes, u.carry);
  u.carry = 0;
  u.carryRes = null;
  u.dest = -1;
}

/** `n` ticks of building at a site, or (9g) at an upgrade (9n: the general's too). */
export function labour(s: SimState, b: Building, n: number): void {
  n *= buildPace(s);
  if (b.work > 0) {
    b.work = Math.max(0, b.work - n);
    if (b.work === 0) finish(s, b);
    return;
  }
  b.up = Math.max(0, b.up - n);
  if (b.up > 0) return;
  builtUp(s, b, maxHp);
  emit(s, 'built', `${NAME[b.kind]} is now a ${stepOf(b)!.name.toLowerCase()}.`);
}

/** A site's last tick of work is done. */
function finish(s: SimState, b: Building): void {
  b.work = 0;
  s.walkRev++;
  if (b.kind === 'keep') return onRaised(s, b); // 7f: a raise is done
  if (b.kind !== 'wall' && b.kind !== 'gate') emit(s, 'built', `${NAME[b.kind]} is finished.`);
  onFinished(s, b);
}

/** Picks the next thing to do for an idle villager (sets its task; stays idle if there's nothing). */
function decide(s: SimState, u: Unit): void {
  u.dest = -1;
  u.node = -1;
  u.plant = -1;
  u.prey = -1;
  if (u.carry > 0) {
    u.task = 'toKeep';
    return;
  }
  u.carryRes = null;
  const job = u.job >= 0 ? findBuilding(s, u.job) : null;
  if (job && planJob(s, u, job)) return;
  if (planBuild(s, u)) return;
  if (planHaul(s, u)) return;
  planFirewood(s, u);
}

/**
 * Anyone with nothing else to do from autumn on (farmers, mostly) cuts firewood while the
 * stores hold less than half their wood: the nearest free tree within FIREWOOD_REACH of a store.
 */
function planFirewood(s: SimState, u: Unit): boolean {
  const season = seasonOf(s.tick);
  if (season !== 'autumn' && season !== 'winter') return false;
  if (s.wood >= capacity(s, 'wood') / 2) return false;
  const store = nearestStore(s, u.x, u.z);
  if (!store) return false;
  const size = BUILDINGS[store.kind].size;
  const k = pickTree(s, u, store.x + size / 2, store.y + size / 2, FIREWOOD_REACH);
  if (k < 0) return false;
  u.node = k;
  u.task = 'toWork';
  return true;
}

function planJob(s: SimState, u: Unit, b: Building): boolean {
  switch (b.kind) {
    case 'woodcutter': {
      if (full(s, 'wood')) return setNote(s, b, 'The stores are full of wood.'), false;
      // 20: logs the general left lying come before another tree.
      const logs = pickLogs(s, b, u, JOBS.woodcutter.amount);
      if (logs) {
        setNote(s, b, '');
        u.dest = logs.id;
        u.task = 'toLogs';
        return true;
      }
      const size = BUILDINGS.woodcutter.size;
      const k = pickTree(s, u, b.x + size / 2, b.y + size / 2, WOOD_REACH);
      if (k < 0) return setNote(s, b, 'No trees left in reach.', true), false;
      setNote(s, b, '');
      u.node = k;
      u.task = 'toWork';
      return true;
    }
    case 'forester': {
      // 6e: plant a sapling on the nearest free tile of yours in reach (all year: the owner's default).
      const t = pickPlantTile(s, b, u);
      if (t === 'full') return setNote(s, b, 'The wood round it is full grown.'), false;
      if (t < 0) return setNote(s, b, 'No free ground left in reach.', true), false;
      setNote(s, b, '');
      u.plant = t;
      u.task = 'toWork';
      return true;
    }
    case 'builder': {
      // 7p: what needs it most; with nothing to mend they build and haul like anyone free.
      const plan = planRepair(s, u, b);
      setNote(s, b, plan.do ? '' : plan.note);
      if (!plan.do) return false;
      u.task = plan.do === 'repair' ? 'toRepair' : 'toSite';
      u.dest = plan.b.id;
      return true;
    }
    case 'quarry':
    case 'mine': {
      const there = depositsAt(s, b);
      if (!there.length) return setNote(s, b, b.kind === 'quarry' ? 'Its stone has run out.' : 'The seam is worked out.', true), false;
      if (there.every((r) => full(s, r))) return setNote(s, b, `The stores are full of ${GOOD_WORD[there[0]!]}.`), false;
      setNote(s, b, '');
      u.task = 'toWork';
      return true;
    }
    case 'farm': {
      const t = pickFieldTile(s, b, u.id, (c) => full(s, c));
      if (typeof t === 'string') return setNote(s, b, t), false;
      setNote(s, b, '');
      u.plant = t;
      u.task = 'toWork';
      return true;
    }
    case 'gatherer': {
      if (full(s, 'berries')) return setNote(s, b, 'The stores are full of berries.'), false;
      const t = pickBush(s, b, u);
      if (t < 0) return setNote(s, b, 'The bushes in reach are picked bare: they fruit again in spring.'), false;
      setNote(s, b, '');
      u.plant = t;
      u.task = 'toWork';
      return true;
    }
    case 'hunter': {
      // 9d: out to a deer, a shot, and home with the meat.
      if (full(s, 'meat')) return setNote(s, b, 'The stores are full of meat.'), false;
      if (b.rack > 0) return workRack(s, u, b);
      const prey = pickPrey(s, b, u);
      if (typeof prey === 'string') return setNote(s, b, prey), false;
      setNote(s, b, '');
      u.prey = prey;
      u.task = 'toWork';
      return true;
    }
    case 'fisher': {
      if (full(s, 'fish')) return setNote(s, b, 'The stores are full of fish.'), false;
      if (b.rack > 0) return workRack(s, u, b);
      const w = waterOf(s, b);
      if (!w || mayCatch(b, w) < 1) return setNote(s, b, w && w.fish > 0 ? 'The water is down to half its fish: he lets them grow.' : 'The water is fished out: they come back in about a year.'), false;
      setNote(s, b, '');
      u.task = 'toWork';
      return true;
    }
    case 'coop':
    case 'pigpen':
    case 'byre': {
      // 9p: to the herd that needs him; at a byre, out on its pasture.
      const h = pickHerd(s, b, u.id);
      if (!h) return setNote(s, b, restNote(s, b)), false;
      setNote(s, b, '');
      if (h.p) u.plant = pastureTile(s, h.p, u.id);
      u.task = 'toWork';
      return true;
    }
    case 'morgue': {
      const note = planBurial(s, u, b); // 9m
      setNote(s, b, note ?? '');
      return note === null;
    }
    case 'church':
      setNote(s, b, '');
      u.task = 'toWork';
      return true;
    case 'tavern': {
      // 9c: tomorrow's ale and a cask over; then behind the bar.
      const need = taverns(s).find((t) => t.b === b)?.need ?? 0;
      const has = b.held * ALE.cask;
      const dry = has < Math.max(1, need);
      if (has < need + ALE.cask && s.ale >= ALE.cask) {
        setNote(s, b, '');
        u.task = 'fetch';
        u.dest = b.id;
        return true;
      }
      if (dry) return setNote(s, b, 'Waiting for ale.'), false;
      setNote(s, b, '');
      u.task = 'toWork';
      return true;
    }
    case 'windmill':
    case 'bakery':
    case 'brewery':
    case 'smokehouse':
    case 'smelter':
    case 'smithy':
    case 'forge':
    case 'coppersmith':
    case 'mint':
    case 'weaver': {
      const recipe = recipeOf(s, b.kind)!;
      const out = makesOf(b.kind, b.held >= 1 ? b.batch : (Object.keys(recipe)[0] as Resource));
      if (full(s, out)) return setNote(s, b, `The stores are full of ${GOOD_WORD[out]}.`), false;
      if (b.kind === 'forge' && b.held < 1) {
        // 9e: steel isn't made at the smithy's cost.
        if (s.steel >= FORGE.enough) return setNote(s, b, 'Steel enough for now.'), false;
        if (s.iron >= recipe.iron! && s.iron < recipe.iron! + FORGE.iron) return setNote(s, b, 'Leaving the last iron for the smithy.'), false;
      }
      if (b.kind === 'brewery' && b.held < 1 && enoughAle(s)) return setNote(s, b, 'Ale enough for now: the barley keeps.'), false; // 9l
      if (b.kind === 'bakery' && b.held < 1 && enoughBread(s)) return setNote(s, b, 'Bread enough for now: the rest keeps better as flour.'), false;
      if (b.held >= 1 && headedTo(s, b.id, ['toWork', 'work']) === 0) {
        setNote(s, b, '');
        u.task = 'toWork';
        u.dest = b.id;
        return true;
      }
      if (b.held >= 1) return false;
      for (const [r, n] of Object.entries(recipe) as [Resource, number][]) {
        if (s[r] < n) return setNote(s, b, b.kind === 'smokehouse' && r !== 'wood' ? 'Waiting for meat or fish.' : b.kind === 'weaver' ? 'Waiting for wool or flax.' : `Waiting for ${GOOD_WORD[r]}.`), false;
      }
      setNote(s, b, '');
      u.task = 'fetch';
      u.dest = b.id;
      return true;
    }
  }
  return false;
}

/** 9n: what the general put down at the hut is seen to before anything else. */
function workRack(s: SimState, u: Unit, b: Building): boolean {
  setNote(s, b, '');
  u.prey = -1;
  u.task = 'toWork';
  return true;
}

/**
 * The live tree nearest (cx, cy) (tiles) within `reach` tiles of it that nobody else is felling,
 * or -1. A woodcutter looks round its hut; a firewood cutter round the nearest store.
 */
export function pickTree(s: SimState, u: Unit, cx: number, cy: number, R: number): number {
  const taken = new Set<number>();
  for (const o of s.units) if (o.kind === 'villager' && o !== u && o.node >= 0) taken.add(o.node);
  const hot = s.wild.length ? wildTiles(s) : null;
  let best = -1;
  let bestD = Infinity;
  for (let ty = Math.floor(cy - R); ty <= Math.ceil(cy + R); ty++) {
    for (let tx = Math.floor(cx - R); tx <= Math.ceil(cx + R); tx++) {
      if (!inGrid(tx, ty)) continue;
      const dx = tx + 0.5 - cx;
      const dy = ty + 0.5 - cy;
      if (dx * dx + dy * dy > R * R) continue;
      const t = tileIndex(tx, ty);
      if (s.grid[t] || (hot && hot.has(t))) continue;
      for (const k of treesOn(s, t)) {
        const n = s.nodes[k]!;
        if (n.left <= 0 || taken.has(k)) continue;
        const d = treeDistance(k, s, cx * TILE, cy * TILE);
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
    }
  }
  return best;
}

/** The oldest site that still needs hands (up to BUILDERS_PER_SITE each); 9g: upgrades after every new building. */
function planBuild(s: SimState, u: Unit): boolean {
  for (const upgrades of [false, true]) {
    for (const b of s.buildings) {
      if (upgrades ? b.up <= 0 || b.fire > 0 : b.work === 0) continue;
      // 9l: whoever camps at a site keeps their place there overnight, or people from town take it at dawn.
      if (headedTo(s, b.id, upgrades ? ['toSite', 'build'] : ['toSite', 'build', 'toBed', 'asleep']) >= BUILDERS_PER_SITE) continue;
      u.task = 'toSite';
      u.dest = b.id;
      return true;
    }
  }
  return false;
}

/** What a house's pantry still wants, counting loads already on their way. */
function pantryWant(s: SimState, h: Building, res: 'food' | 'wood', folk: number): number {
  const per = res === 'food' ? FOOD_PER_DAY : FIREWOOD_PER_DAY;
  let incoming = 0;
  for (const o of s.units) if (o.kind === 'villager' && o.dest === h.id && (res === 'food' ? isFood(o.carryRes) : o.carryRes === res) && (o.task === 'fetch' || o.task === 'deliver')) incoming += o.carry > 0 ? o.carry : HAUL_LOAD;
  return per * PANTRY_DAYS * folk - (res === 'food' ? foodOf(h.larder!) : h.fuel) - incoming;
}

/** 9b: the kind of food a pantry is shortest of, of those the stores have. */
function pantryKind(s: SimState, h: Building): FoodKind {
  let best: FoodKind = 'veg';
  let least = Infinity;
  for (const k of FOOD_KINDS) if (s[k] > 0 && h.larder![k] < least) (best = k), (least = h.larder![k]);
  return best;
}

/** Carries a load of food (or, from autumn, firewood) to the house that needs it most. */
function planHaul(s: SimState, u: Unit): boolean {
  const season = seasonOf(s.tick);
  const firewood = season === 'autumn' || season === 'winter';
  const folk = new Map<number, number>();
  for (const o of s.units) if (o.kind === 'villager' && o.home >= 0) folk.set(o.home, (folk.get(o.home) ?? 0) + 1);
  let best: Building | null = null;
  let bestRes: Resource = 'veg';
  let bestWant = 0;
  for (const b of s.buildings) {
    if (b.kind !== 'house' || b.work > 0) continue;
    const n = folk.get(b.id) ?? 0;
    if (!n) continue;
    const food = foodOf(s) > 0 ? pantryWant(s, b, 'food', n) : 0;
    // Food first: a hungry house outranks a cold one.
    if (food > bestWant) {
      best = b;
      bestRes = pantryKind(s, b);
      bestWant = food;
    }
    if (firewood && s.wood > 0) {
      const wood = pantryWant(s, b, 'wood', n) * 0.5;
      if (wood > bestWant) {
        best = b;
        bestRes = 'wood';
        bestWant = wood;
      }
    }
  }
  if (!best || bestWant < 1) return false;
  u.task = 'fetch';
  u.dest = best.id;
  u.carryRes = bestRes;
  return true;
}

// ---- Going and working ----

function goToWork(s: SimState, u: Unit): UnitInput {
  // u.node >= 0: off to fell that tree (a woodcutter, or anyone cutting firewood).
  if (u.node >= 0) {
    const n = s.nodes[u.node];
    if (!n || n.left <= 0) return idle(u);
    const p = treePos(n); // position only
    const dx = p.x - u.x;
    const dz = p.z - u.z;
    // Stand at arm's length from the trunk, on this side of it.
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < 1.0) {
      u.task = 'work';
      u.timer = workTicksAt(jobOf(s, u), JOBS.woodcutter.workTicks, moodSpeed(s)); // 7p: slower from a run-down yard
      return IDLE;
    }
    const here = tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
    if (here === n.t || d < TILE * 1.2) return towards(u, p.x - (dx / d) * 0.8, p.z - (dz / d) * 0.8);
    const next = nextAt(tileField(s, n.t, here), here);
    if (next < 0) return towards(u, p.x, p.z);
    const nx = next % GRID;
    const ny = (next - nx) / GRID;
    return towards(u, tileCentre(nx) + u.ox * 0.6, tileCentre(ny) + u.oz * 0.6);
  }
  // 6e: off to plant a sapling on tile u.plant (a forester's worker).
  if (u.plant >= 0) {
    const t = u.plant;
    // 9b: or to a farmer's place in a field, or a berry bush.
    const kind = jobOf(s, u)?.kind;
    const field = kind === 'farm' || kind === 'byre'; // 9p: or a keeper's place on a pasture
    if (field ? !(kind === 'farm' ? isField(s, t) : isPasture(s, t)) : kind === 'gatherer' ? (bushAt(s, t)?.left ?? 0) <= 0 : plantProblem(s, t, u)) return idle(u);
    const p = plantSpot(t);
    const dx = p.x - u.x;
    const dz = p.z - u.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.9) {
      u.task = 'work';
      u.timer = workTicksAt(jobOf(s, u), kind === 'byre' ? KEEPER.workTicks : field ? (seasonOf(s.tick) === 'autumn' ? JOBS.farm.workTicks : CROP.tendTicks) : kind === 'gatherer' ? JOBS.gatherer.workTicks : FORESTER.plantTicks, moodSpeed(s));
      return IDLE;
    }
    const here = tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
    if (here === t || (!field && d < TILE * 1.2)) return towards(u, p.x - (dx / d) * 0.7, p.z - (dz / d) * 0.7);
    const next = nextAt(tileField(s, t, here), here);
    if (next < 0) return towards(u, p.x, p.z);
    const nx = next % GRID;
    const ny = (next - nx) / GRID;
    return towards(u, tileCentre(nx) + u.ox * 0.6, tileCentre(ny) + u.oz * 0.6);
  }
  if (u.prey >= 0) return stalk(s, u);
  const job = u.job >= 0 ? findBuilding(s, u.job) : null;
  if (!job) return idle(u);
  if (onFootprint(u, job)) {
    u.task = 'work';
    u.timer = workTicksAt(job, JOBS[job.kind as keyof typeof JOBS]?.workTicks ?? (job.flock ? KEEPER.workTicks : 8 * TICK_HZ), workPace(s, job));
    return IDLE;
  }
  return walkTo(s, u, job);
}

/** 20: a woodcutter on his way to logs on the ground; there, he shoulders a load. */
function goToLogs(s: SimState, u: Unit): UnitInput {
  const l = s.logs.find((o) => o.id === u.dest);
  if (!l) return idle(u);
  const d = Math.sqrt((l.x - u.x) ** 2 + (l.z - u.z) ** 2);
  if (d < 1) return carry(u, 'wood', takeLogs(s, l, JOBS.woodcutter.amount));
  const to = tileIndex(tileOfMetres(l.x), tileOfMetres(l.z));
  const here = tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
  if (here === to || d < TILE * 1.2) return towards(u, l.x, l.z);
  const next = nextAt(tileField(s, to, here), here);
  if (next < 0) return idle(u); // the way there was closed
  const nx = next % GRID;
  const ny = (next - nx) / GRID;
  return towards(u, tileCentre(nx) + u.ox * 0.6, tileCentre(ny) + u.oz * 0.6);
}

/** 9d: a hunter on his way: to within a shot of his deer, or up to one that's down. */
function stalk(s: SimState, u: Unit): UnitInput {
  const d = preyOf(s, u.prey);
  const hut = jobOf(s, u);
  if (!d || !hut) return idle(u);
  const dx = d.x - u.x;
  const dz = d.z - u.z;
  const far = Math.sqrt(dx * dx + dz * dz);
  if (far <= (d.down > 0 ? 1 : HUNT.shot)) {
    u.task = 'work';
    u.timer = workTicksAt(hut, d.down > 0 ? HUNT.dress : HUNT.aim, moodSpeed(s));
    return IDLE;
  }
  const here = tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
  const there = tileIndex(tileOfMetres(d.x), tileOfMetres(d.z));
  if (here === there || far < TILE * 1.2) return towards(u, d.x, d.z);
  // A deer on the move changes tile every second or two: far off he makes for where its herd grazes.
  const goal = d.down === 0 && d.to >= 0 && far > HUNT.shot * 2 ? s.herds[d.herd]!.at : there;
  const next = nextAt(tileField(s, goal, here), here);
  if (next < 0) return towards(u, d.x, d.z);
  const nx = next % GRID;
  return towards(u, tileCentre(nx) + u.ox * 0.6, tileCentre((next - nx) / GRID) + u.oz * 0.6);
}

function doWork(s: SimState, u: Unit): UnitInput {
  if (u.node >= 0) {
    if (--u.timer > 0) return IDLE;
    const got = fell(s, u.node, JOBS.woodcutter.amount);
    u.node = -1;
    return carry(u, 'wood', got);
  }
  if (u.plant >= 0) {
    if (--u.timer > 0) return IDLE;
    const at = jobOf(s, u)?.kind;
    if (at === 'farm') return workField(s, u);
    if (at === 'byre') return keep(s, u, pastureAt(s, u.plant)?.id ?? -1);
    if (at === 'gatherer') return made(s, u, 'berries', pickBerries(s, u.plant, JOBS.gatherer.amount));
    // The ground may have changed while they knelt (a building, a road, someone else's sapling).
    if (!plantProblem(s, u.plant, u)) plantTree(s, u.plant, FORESTER.growTicks);
    return idle(u);
  }
  if (u.prey >= 0) {
    // 9d: the shot, then (once he has walked up to it) the dressing.
    const d = preyOf(s, u.prey);
    if (!d) return idle(u);
    if (--u.timer > 0) return IDLE;
    if (d.down > 0) return made(s, u, 'meat', dressDeer(s, d.id));
    if ((d.x - u.x) ** 2 + (d.z - u.z) ** 2 <= (HUNT.shot * 1.3) ** 2) killDeer(s, d, u.x, u.z);
    u.task = 'toWork';
    return IDLE;
  }
  const job = u.job >= 0 ? findBuilding(s, u.job) : null;
  if (!job) return idle(u);
  if (--u.timer > 0) return IDLE;
  switch (job.kind) {
    case 'quarry':
    case 'mine': {
      // 9e: a mine between two seams digs what the stores have less of.
      const res = depositsAt(s, job).filter((r) => !full(s, r)).reduce<Deposit | null>((a, r) => (a !== null && s[a] <= s[r] ? a : r), null);
      if (!res) return idle(u);
      const n = withBonus(s, 'dug', dig(s, job, res, JOBS[job.kind].amount));
      if (res !== 'stone' && res !== 'ore') s.stats.forged[res] += n;
      return carry(u, res, n);
    }
    case 'coop':
    case 'pigpen':
      return keep(s, u, -1); // 9p
    case 'hunter':
      // 9n: a deer the general left on the bench.
      if (job.rack < 1) return idle(u);
      job.rack -= 1;
      return made(s, u, 'meat', HUNT.meat);
    case 'fisher': {
      if (job.rack < 1) return made(s, u, 'fish', withBonus(s, 'grown', catchFish(s, job))); // 9d
      const n = Math.min(job.rack, JOBS.fisher.amount); // 9n: the general's catch first
      job.rack -= n;
      return made(s, u, 'fish', withBonus(s, 'grown', n));
    }
    case 'windmill':
    case 'bakery':
    case 'brewery':
    case 'smokehouse':
    case 'weaver':
      if (job.held < 1) return idle(u);
      job.held -= 1;
      return made(s, u, JOBS[job.kind].res, JOBS[job.kind].amount);
    case 'smelter':
    case 'smithy':
    case 'forge':
    case 'coppersmith':
    case 'mint': {
      if (job.held < 1) return idle(u);
      job.held -= 1;
      const res = makesOf(job.kind, job.batch);
      const n = JOBS[job.kind].amount;
      if (res === 'steel' || res === 'steelarms' || res === 'wares' || res === 'gold') s.stats.forged[res] += n;
      return carry(u, res, n);
    }
  }
  return idle(u);
}

/** 9b: a farmer's cycle is up on tile u.plant: the crop grows, or in autumn a load of it is cut. */
function workField(s: SimState, u: Unit): UnitInput {
  const f = fieldAt(s, u.plant);
  const season = seasonOf(s.tick);
  if (!f || season === 'winter') return idle(u);
  if (season !== 'autumn') {
    tend(s, f);
    return idle(u);
  }
  const got = Math.min(JOBS.farm.amount, f.grown);
  f.grown -= got;
  return made(s, u, f.crop, withBonus(s, 'grown', got));
}

/** 9p: a keeper's chore is done, on pasture `id` or (-1) in his coop or pigpen: he carries off what it brought. */
function keep(s: SimState, u: Unit, id: number): UnitInput {
  const h = herdings(s).find((o) => (id < 0 ? !o.p && o.b.id === u.job : o.p?.id === id));
  const got = h ? doChore(s, h) : null;
  if (!got) return idle(u);
  if (got.res === 'meat') s.stats.slaughtered++;
  return made(s, u, got.res, got.n);
}

/** 9b: food or grain just made, picked up to carry (counted for the year runner). */
function made(s: SimState, u: Unit, res: Perishable | 'hay' | 'wool' | 'flax' | 'cloth', n: number): UnitInput {
  s.stats.made[res] += n;
  u.plant = -1;
  u.prey = -1;
  return carry(u, res, n);
}

function carry(u: Unit, res: Resource, n: number): UnitInput {
  u.dest = -1;
  if (n <= 0) return idle(u);
  u.carryRes = res;
  u.carry = n;
  u.task = 'toKeep';
  return IDLE;
}

/** A workshop's main input: the first of its recipe. */
const loadOf = (kind: BuildingKind): Resource | null => (Object.keys(RECIPES[kind] ?? {})[0] as Resource | undefined) ?? null;

/** Walks to the nearest store and takes a workshop's batch or a pantry load. */
function doFetch(s: SimState, u: Unit): UnitInput {
  const dest = u.dest >= 0 ? findBuilding(s, u.dest) : null;
  if (!dest) return idle(u);
  const need = dest.kind === 'house' ? u.carryRes : loadOf(dest.kind);
  const half = BUILDINGS[dest.kind].size / 2;
  const store = nearestStore(s, (dest.x + half) * TILE, (dest.y + half) * TILE, need); // 9l: nearest to where it goes, so it stays the same one on the way
  if (!store) return idle(u);
  if (!onFootprint(u, store)) return walkTo(s, u, store);
  if (dest.kind === 'house') {
    const res = u.carryRes === 'wood' ? 'wood' : pantryKind(s, dest);
    const n = Math.min(HAUL_LOAD, s[res]);
    if (n <= 0) return idle(u);
    s[res] -= n;
    u.carryRes = res;
    u.carry = n;
  } else {
    const recipe = recipeOf(s, dest.kind);
    if (!recipe || !takeRecipe(s, recipe)) return idle(u);
    // The load shows as its main input (ore for the smelter, iron for the smithy, 9b: wheat, flour).
    u.carryRes = Object.keys(recipe)[0] as Resource;
    u.carry = recipe[u.carryRes] ?? 1;
  }
  u.task = 'deliver';
  return IDLE;
}

function doDeliver(s: SimState, u: Unit): UnitInput {
  const dest = u.dest >= 0 ? findBuilding(s, u.dest) : null;
  if (!dest) {
    // Its house or workshop is gone: the load goes back to the stores.
    u.task = u.carry > 0 ? 'toKeep' : 'idle';
    u.dest = -1;
    return IDLE;
  }
  if (!onFootprint(u, dest)) return walkTo(s, u, dest);
  if (dest.kind === 'house') {
    if (u.carryRes === 'wood') dest.fuel += u.carry;
    else if (dest.larder && isFood(u.carryRes)) dest.larder[u.carryRes] += u.carry;
  } else {
    dest.held += 1;
    if (dest.kind === 'smithy' && u.carryRes) dest.batch = u.carryRes;
  }
  u.carry = 0;
  u.carryRes = null;
  return idle(u);
}

/** Scripted towns (tests, tools) and old saves: every site finished at once. */
export function finishAll(s: SimState): void {
  for (const b of s.buildings) {
    const raising = b.kind === 'keep' && b.work > 0;
    b.work = 0;
    s.walkRev++;
    if (raising) onRaised(s, b); // 7f: a raise in progress is done
    else onFinished(s, b);
    if (b.up > 0) builtUp(s, b, maxHp); // 9g
  }
}
