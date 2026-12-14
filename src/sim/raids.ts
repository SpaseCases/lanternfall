// Raider bands: the schedule, and spawning a band at a map edge.

import { GRID, RAIDER, RAM, TILE, raidPlan } from './config.ts';
import { isNight, tickAt } from './clock.ts';
import { randInt, randRange } from './rng.ts';
import { addRaider, emit } from './state.ts';
import type { SimState } from './types.ts';

const EDGES = ['north', 'east', 'south', 'west'];

/** A `nextRaid` this high never comes: raids are off (year runner, `botTown`). */
export const NO_RAIDS = 1e12;

/** Spawns the scheduled raid when its time comes. */
export function stepSchedule(s: SimState): void {
  const p = raidPlan(s.nextRaid);
  if (s.tick >= tickAt(p.day, p.hour)) {
    s.nextRaid++;
    spawnRaid(s, p.size);
  }
}

/** Ticks until the next scheduled raid. */
export function ticksToNextRaid(s: SimState): number {
  const p = raidPlan(s.nextRaid);
  return Math.max(0, tickAt(p.day, p.hour) - s.tick);
}

/** A band of `size` raiders at an edge (random if not given), plus `rams` test rams behind it. */
export function spawnRaid(s: SimState, size: number, edge?: number, rams = 0): void {
  const e = edge ?? randInt(s, 4);
  const night = isNight(s.tick);
  const raid = { id: s.nextId++, size: size + rams, night, edge: e, tick: s.tick, alive: size + rams, done: false };
  s.raids.push(raid);
  const span = GRID * TILE;
  const centre = (6 + randInt(s, GRID - 12)) * TILE;
  for (let k = 0; k < size; k++) {
    const along = Math.min(span - 1, Math.max(1, centre + (k - size / 2) * 1.6 + randRange(s, -0.6, 0.6)));
    const depth = randRange(s, 0.5, 3.5);
    const x = e === 0 || e === 2 ? along : e === 1 ? span - depth : depth;
    const z = e === 1 || e === 3 ? along : e === 0 ? depth : span - depth;
    addRaider(s, x, z, RAIDER.hp, raid.id);
  }
  // Rams roll in behind the middle of the band, right at the edge.
  for (let k = 0; k < rams; k++) {
    const along = Math.min(span - 2, Math.max(2, centre + (k - (rams - 1) / 2) * 4));
    const depth = 1;
    const x = e === 0 || e === 2 ? along : e === 1 ? span - depth : depth;
    const z = e === 1 || e === 3 ? along : e === 0 ? depth : span - depth;
    addRaider(s, x, z, RAM.hp, raid.id, 'ram');
  }
  const ramsSay = rams > 0 ? ` with ${rams === 1 ? 'a battering ram' : `${rams} battering rams`}` : '';
  emit(s, 'raidSpotted', `${size} raiders${ramsSay} spotted to the ${EDGES[e]}${night ? ', carrying torches in the dark' : ' in broad daylight'}!`);
}
