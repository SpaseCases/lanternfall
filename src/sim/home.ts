// 9a: going home. At night villagers walk home and sleep, a watchman or two walks the streets, and
// in a raid everyone runs to the nearest house with room (or the main building). The brain in
// economy.ts asks this file where to go; whoever is in, or on the way in, has the building in `dest`.
import { BED, BUILDINGS, TILE, type BuildingKind } from './config.ts';
import { dayIndex, hourOf, isNight } from './clock.ts';
import { distToBuilding, findBuilding, keepOf } from './grid.ts';
import { resting } from './townEvents.ts';
import type { Building, SimState, Unit } from './types.ts';
import { roomIn } from './upgrades.ts';

/** 0..1, the same for the same two numbers. */
function mix(a: number, b: number): number {
  let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Whether they're inside with the door shut: asleep, or hiding from a raid. */
export const indoors = (u: Unit): boolean => u.task === 'sheltered' || u.task === 'asleep';

const sound = (b: Building | null): b is Building => !!b && b.work === 0 && b.fire === 0;

/**
 * Where they sleep: their house, or the main building with no house or while it burns. With a job more
 * than `far` metres from there they sleep at their work, or they'd be walking all day.
 */
export function bedOf(s: SimState, u: Unit): Building | null {
  const h = u.home >= 0 ? findBuilding(s, u.home) : null;
  const bed = sound(h) ? h : keepOf(s);
  const job = u.job >= 0 ? findBuilding(s, u.job) : null;
  if (!bed || !sound(job)) return bed;
  const half = BUILDINGS[job.kind].size / 2;
  return distToBuilding(bed, (job.x + half) * TILE, (job.y + half) * TILE) > BED.far ? job : bed;
}

/** Whether they should be in bed or on the way there: each leaves in time to be home at their own moment. */
export function bedtime(s: SimState, u: Unit): boolean {
  if (resting(s, u)) return true; // 9t: sick, or everyone stays at home
  const h = hourOf(s.tick);
  if (s.watch.includes(u.id)) return h >= BED.up[0] && h < BED.watchUp;
  const day = dayIndex(s.tick);
  if (h < 12) return h < BED.up[0] + (BED.up[1] - BED.up[0]) * mix(u.id, day);
  if (h < BED.earliest) return false;
  const bed = bedOf(s, u);
  const far = bed ? distToBuilding(bed, u.x, u.z) : 0;
  return h >= BED.home[0] + (BED.home[1] - BED.home[0]) * mix(u.id, day + 1000) - far * BED.hoursPerMetre;
}

/** Before `finishBy` they may finish what they carry or are working at; after it they go as they are. Far out, the stores are too far: the load waits till morning. */
export function mayFinish(s: SimState, u: Unit): boolean {
  const h = hourOf(s.tick);
  if (h < 12 || h >= BED.finishBy) return false;
  return u.task === 'work' || u.task === 'bier' || u.task === 'dig' || ((u.task === 'toKeep' || u.task === 'deliver') && bedOf(s, u)?.id !== u.job);
}

/** At dusk: people without a house move into one with room, and the night's watchmen are picked (those without a job first). */
export function pickWatch(s: SimState): void {
  const day = dayIndex(s.tick);
  const folk = s.units.filter((u) => u.kind === 'villager' && u.hp > 0);
  const n = folk.length >= BED.watch[1] ? 2 : folk.length >= BED.watch[0] ? 1 : 0;
  const rank = (u: Unit): number => (u.job >= 0 ? 1 : 0) + mix(u.id, day);
  s.watch = folk
    .filter((u) => !(u.job >= 0 && findBuilding(s, u.job)?.engine))
    .sort((a, b) => rank(a) - rank(b) || a.id - b.id)
    .slice(0, n)
    .map((u) => u.id);
}

export const onWatch = (s: SimState, u: Unit): boolean => isNight(s.tick) && s.watch.includes(u.id);

const NO_ROUND: readonly BuildingKind[] = ['wall', 'gate', 'tower', 'stairtower', 'enginetower', 'outpost'];

/** The next place on a watchman's round: somewhere standing near the main building. */
export function nextRound(s: SimState, u: Unit): Building | null {
  const keep = keepOf(s);
  if (!keep) return null;
  const stops = s.buildings.filter((b) => b.work === 0 && b.id !== u.dest && !NO_ROUND.includes(b.kind)
    && Math.max(Math.abs(b.x - keep.x), Math.abs(b.y - keep.y)) <= BED.round);
  return stops.length ? stops[Math.floor(mix(u.id, s.tick) * stops.length)]! : keep;
}

/** Whether `u` can hide in `b`: the main building always; a finished house that isn't burning, if there's room. */
export function shelters(s: SimState, u: Unit, b: Building): boolean {
  if (b.kind === 'keep') return true;
  if (b.kind !== 'house' || b.work > 0 || b.fire > 0) return false;
  let n = 0;
  for (const o of s.units) if (o !== u && o.kind === 'villager' && o.dest === b.id && (o.task === 'shelter' || indoors(o))) n++;
  return n < roomIn(b) * BED.crowd;
}

/** The nearest place to hide. */
export function pickShelter(s: SimState, u: Unit): Building | null {
  let best = keepOf(s) ?? null;
  let d = best ? distToBuilding(best, u.x, u.z) : Infinity;
  for (const b of s.buildings) {
    if (b.kind !== 'house') continue;
    const e = distToBuilding(b, u.x, u.z);
    if (e < d && shelters(s, u, b)) (best = b), (d = e);
  }
  return best;
}

/** How close a watchman comes to a building on his round (m). */
export const atRound = (u: Unit, b: Building): boolean => distToBuilding(b, u.x, u.z) < TILE * 0.9 + BUILDINGS[b.kind].size * 0.1;
