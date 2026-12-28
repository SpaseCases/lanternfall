// 25: who works where: how many hands each workplace takes and gets, what a woodcutter has left to
// fell, and which workplaces are stuck on something the player can put right. Pure: it only reads the
// state, but for `setStaff`. The economy moves the villagers by it (assignJobs), the panels and the list of what is stuck say it.

import { BUILDINGS, WOOD_REACH, type BuildingKind } from './config.ts';
import { seasonOf } from './clock.ts';
import { roomFor } from './engines.ts';
import { findBuilding, inGrid, tileIndex } from './grid.ts';
import { fetchesFrom } from './logs.ts';
import { NOT_YOURS } from './landWords.ts';
import { isLost } from './lostLand.ts';
import { canDig, treesOn } from './nodes.ts';
import { cutOff } from './roadWay.ts';
import { emit } from './state.ts';
import type { Building, SimState } from './types.ts';

/** Jobs are filled in this order: food first, then the crews of engines on towers (7n), the first woodcutter, the bakery and mill (9b), the builders (7p), the morgue (9m: with nobody to bury they build and haul), the other woodcutters, then the rest (each kind in the order built). 25: workplaces whose number the player set come before all of these, in this same order. */
export const JOB_ORDER: readonly (BuildingKind | 'engine' | 'firstWood')[] = ['farm', 'engine', 'firstWood', 'bakery', 'windmill', 'builder', 'morgue', 'woodcutter', 'hunter', 'fisher', 'smokehouse', 'byre', 'coop', 'pigpen', 'gatherer', 'forester', 'quarry', 'mine', 'smelter', 'smithy', 'forge', 'coppersmith', 'mint', 'weaver', 'brewery', 'tavern', 'church'];

const JOB_PLACE = new Map(JOB_ORDER.map((k, i) => [k, i]));

/** The place in JOB_ORDER of a building's jobs. `first`: the id of the oldest woodcutter with work for hands (7p: a hut never takes a small town's only woodcutters). */
const jobAt = (b: Building, first: number): (typeof JOB_ORDER)[number] => (b.engine ? 'engine' : b.id === first ? 'firstWood' : b.kind);

// ---- What there is to work on ----

/** Calls `f` with every tile a woodcutter's hut with its corner at (x, y) fells from: the ones `pickTree` looks at. `f` returns true to stop. */
function eachWoodTile(s: SimState, x: number, y: number, f: (t: number) => boolean): boolean {
  const cx = x + BUILDINGS.woodcutter.size / 2;
  const cy = y + BUILDINGS.woodcutter.size / 2;
  for (let ty = Math.floor(cy - WOOD_REACH); ty <= Math.ceil(cy + WOOD_REACH); ty++) {
    for (let tx = Math.floor(cx - WOOD_REACH); tx <= Math.ceil(cx + WOOD_REACH); tx++) {
      if (!inGrid(tx, ty) || (tx + 0.5 - cx) ** 2 + (ty + 0.5 - cy) ** 2 > WOOD_REACH * WOOD_REACH) continue;
      const t = tileIndex(tx, ty);
      if (!s.grid[t] && f(t)) return true;
    }
  }
  return false;
}

/** Every grown tree (its place in `s.nodes`) a woodcutter's hut with its corner at (x, y) could fell. */
export function treesInReach(s: SimState, x: number, y: number): number[] {
  const out: number[] = [];
  eachWoodTile(s, x, y, (t) => {
    for (const k of treesOn(s, t)) if (s.nodes[k]!.left > 0) out.push(k);
    return false;
  });
  return out;
}

/** Whether each hut has a tree, as last looked up. What can change it bumps one of the two counts, so a loaded town finds the same. */
const wooded = new WeakMap<SimState, { trees: number; grid: number; huts: Map<number, boolean> }>();

/** Is there a grown tree in this woodcutter's reach (even one that another man is felling)? */
export function hasTrees(s: SimState, b: Building): boolean {
  let c = wooded.get(s);
  if (!c || c.trees !== s.nodeRev || c.grid !== s.gridRev) wooded.set(s, (c = { trees: s.nodeRev, grid: s.gridRev, huts: new Map() }));
  let has = c.huts.get(b.id);
  if (has === undefined) c.huts.set(b.id, (has = eachWoodTile(s, b.x, b.y, (t) => treesOn(s, t).some((k) => s.nodes[k]!.left > 0))));
  return has;
}

export const NO_TREES = 'No trees left in reach.';
export const NO_STONE = 'Its stone has run out.';
export const NO_SEAM = 'The seam is worked out.';

/** Why a finished workplace has nothing to work on until the land changes, or ''. It keeps no hands meanwhile. */
export function spent(s: SimState, b: Building): string {
  if (isLost(s, b)) return NOT_YOURS; // 28
  if (b.kind === 'quarry') return canDig(s, 'stone', b.x, b.y, BUILDINGS.quarry.size) ? '' : NO_STONE;
  if (b.kind === 'mine') return canDig(s, 'seam', b.x, b.y, BUILDINGS.mine.size) ? '' : NO_SEAM;
  if (b.kind === 'woodcutter') return hasTrees(s, b) || s.logs.some((l) => s.tick >= l.from && fetchesFrom(s, b, l.x, l.z)) ? '' : NO_TREES;
  return '';
}

// ---- Who gets the hands ----

/** Workers a building takes now: none while it's a site, on fire (7r) or has nothing left to work on. */
export function slots(s: SimState, b: Building): number {
  const room = roomFor(b);
  if (room === 0 || b.work > 0 || b.fire > 0 || spent(s, b)) return 0;
  return Math.min(b.staff, room);
}

/** Every workplace in the order its jobs are filled (as JOB_ORDER has it, then as built), with the hands it takes and gets. */
export interface Share {
  b: Building;
  takes: number;
  gets: number;
}

/**
 * Shares out the hands the town has beyond its free ones (`s.reserve`). 25: the workplaces the player
 * set a number for are filled first, then the ones on automatic; with nothing set it is JOB_ORDER alone.
 */
export function shareOut(s: SimState): Share[] {
  let villagers = 0;
  for (const u of s.units) if (u.kind === 'villager') villagers++;
  let left = Math.max(0, villagers - Math.min(s.reserve, villagers));
  const takes = new Map<number, number>();
  let first = -1;
  for (const b of s.buildings) {
    if (!JOB_PLACE.has(b.engine ? 'engine' : b.kind)) continue;
    const n = slots(s, b);
    takes.set(b.id, n);
    if (first < 0 && n > 0 && b.kind === 'woodcutter') first = b.id;
  }
  // 13: sorted by kind once a tick.
  const places: Share[][] = JOB_ORDER.map(() => []);
  for (const b of s.buildings) if (takes.has(b.id)) places[JOB_PLACE.get(jobAt(b, first))!]!.push({ b, takes: takes.get(b.id)!, gets: 0 });
  const all = places.flat();
  for (const set of [true, false]) {
    for (const p of all) {
      if (p.b.set !== set) continue;
      p.gets = Math.min(p.takes, left);
      left -= p.gets;
    }
  }
  return all;
}

/** 25: hands the farms on automatic go without because the player's numbers elsewhere come first (0 in winter, when the fields lie fallow). */
export function farmsShort(s: SimState): number {
  if (seasonOf(s.tick) === 'winter' || !s.buildings.some((b) => b.set)) return 0;
  let short = 0;
  let held = 0;
  for (const { b, takes, gets } of shareOut(s)) {
    if (b.set) held += b.kind === 'farm' ? 0 : gets;
    else if (b.kind === 'farm') short += takes - gets;
  }
  return Math.min(short, held);
}

export const farmsSay = (short: number): string => `Your farms are ${short} ${short === 1 ? 'hand' : 'hands'} short: the numbers you set come first.`;

/** The 'staff' command: how many work there. `set` (25): the player picked the number, so it is filled before the workplaces on automatic. */
export function setStaff(s: SimState, id: number, n: number, set: boolean): void {
  const b = findBuilding(s, id);
  if (!b) return;
  const before = farmsShort(s);
  b.staff = Math.max(0, Math.min(roomFor(b), Math.floor(n) || 0));
  b.set = set && !b.engine && roomFor(b) > 0;
  const short = farmsShort(s);
  if (short > 0 && before === 0) emit(s, 'idle', farmsSay(short));
}

// ---- What is stuck ----

export interface Stuck {
  id: number;
  why: string;
}

/** Notes that only the player can do something about, besides "The stores are full of …". */
const ASKS = new Set([NO_TREES, NO_STONE, NO_SEAM, 'No free ground left in reach.', 'It has no field: drag one near it.', 'It has no pasture: drag one near it.']);

/**
 * 25: the workplaces that stand idle for a reason the player can put right, oldest first: nothing left to
 * fell, dig, plant or tend, full stores, nobody there though he set a number, or a road that was cut
 * (17). Short waits (for flour, for spring) are left out, and so is a place he wants nobody at.
 */
export function stuckPlaces(s: SimState): Stuck[] {
  const out: Stuck[] = [];
  for (const b of s.buildings) {
    if (roomFor(b) === 0 || b.work > 0 || b.fire > 0 || b.staff === 0) continue;
    const gone = spent(s, b);
    const there = b.workers.length > 0;
    if (gone) out.push({ id: b.id, why: gone });
    // Its workers write the note, so it only counts while there are some.
    else if (there && (ASKS.has(b.note) || b.note.startsWith('The stores are full'))) out.push({ id: b.id, why: b.note });
    else if (b.set && !there) out.push({ id: b.id, why: `Nobody works here, though you set ${b.staff}.` });
    else if (cutOff(s, b)) out.push({ id: b.id, why: 'Its road does not reach the main building.' });
  }
  return out;
}
