// Raider bands: the schedule, and spawning a band.
// M6, the frontier rule: with territory on, a band comes out of the wild beside a frontier
// region and marches on that region's outpost (the keep, for the keep's region). If it falls,
// the band walks back out to the wild. With territory off (the scripted test towns), bands
// come in at an edge of the old 64-tile valley, now in the middle of the bigger one, and march
// on the keep as before, so the M2 checks stay comparable.

import { GRID, RAID_APPROACH, RAIDER, RAM, TILE, raidPlan } from './config.ts';
import { isNight, tickAt } from './clock.ts';
import { buildingById, distAt, nextAt, raiderField, walkableNear } from './field.ts';
import { keepOf } from './grid.ts';
import { randInt, randRange } from './rng.ts';
import { addRaider, emit } from './state.ts';
import { frontierRegions, valleyOf } from './territory.ts';
import type { Raid, SimState } from './types.ts';
import { isWildEdge } from './valley.ts';

const EDGES = ['north', 'east', 'south', 'west'];

/** A `nextRaid` this high never comes: raids are off (year runner, `botTown`). */
export const NO_RAIDS = 1e12;

/** The old valley (M1–M5): 64 tiles a side, now centred in the grid; test-town raids start at its edge. */
export const OLD_GRID = 64;
export const OLD_OFFSET = (GRID - OLD_GRID) / 2;

/** Spawns the scheduled raid when its time comes. */
export function stepSchedule(s: SimState): void {
  const p = raidPlan(s.nextRaid);
  if (s.tick >= tickAt(p.day, p.hour)) {
    s.nextRaid++;
    spawnRaid(s, p.size);
  }
  stepRaids(s);
}

/** Ticks until the next scheduled raid. */
export function ticksToNextRaid(s: SimState): number {
  const p = raidPlan(s.nextRaid);
  return Math.max(0, tickAt(p.day, p.hour) - s.tick);
}

/** A band of `size` raiders (plus `rams` test rams behind it): at an edge (random if not given) with territory off, or at a frontier region. */
export function spawnRaid(s: SimState, size: number, edge?: number, rams = 0): void {
  if (s.territory) {
    spawnFrontierRaid(s, size, rams);
    return;
  }
  const e = edge ?? randInt(s, 4);
  const night = isNight(s.tick);
  const raid: Raid = { id: s.nextId++, size: size + rams, night, edge: e, tick: s.tick, alive: size + rams, done: false, region: -1, target: -1, leaving: false };
  s.raids.push(raid);
  const span = OLD_GRID * TILE;
  const base = OLD_OFFSET * TILE;
  const centre = (6 + randInt(s, OLD_GRID - 12)) * TILE;
  for (let k = 0; k < size; k++) {
    const along = Math.min(span - 1, Math.max(1, centre + (k - size / 2) * 1.6 + randRange(s, -0.6, 0.6)));
    const depth = randRange(s, 0.5, 3.5);
    const x = e === 0 || e === 2 ? along : e === 1 ? span - depth : depth;
    const z = e === 1 || e === 3 ? along : e === 0 ? depth : span - depth;
    addRaider(s, base + x, base + z, RAIDER.hp, raid.id);
  }
  // Rams roll in behind the middle of the band, right at the edge.
  for (let k = 0; k < rams; k++) {
    const along = Math.min(span - 2, Math.max(2, centre + (k - (rams - 1) / 2) * 4));
    const depth = 1;
    const x = e === 0 || e === 2 ? along : e === 1 ? span - depth : depth;
    const z = e === 1 || e === 3 ? along : e === 0 ? depth : span - depth;
    addRaider(s, base + x, base + z, RAM.hp, raid.id, 'ram');
  }
  say(s, size, rams, EDGES[e]!, night, '');
}

function say(s: SimState, size: number, rams: number, where: string, night: boolean, at: string): void {
  const ramsSay = rams > 0 ? ` with ${rams === 1 ? 'a battering ram' : `${rams} battering rams`}` : '';
  emit(s, 'raidSpotted', `${size} raiders${ramsSay} spotted to the ${where}${at}${night ? ', carrying torches in the dark' : ' in broad daylight'}!`);
}

/** M6: a band out of the wild beside a frontier region, marching on its outpost (or the keep). */
function spawnFrontierRaid(s: SimState, size: number, rams: number): void {
  const v = valleyOf(s);
  const front = frontierRegions(s);
  const r = front.length > 0 ? front[randInt(s, front.length)]! : 0;
  const reg = v.regions[r]!;
  const out = s.regions[r]!.outpost;
  const keep = keepOf(s);
  const target = out >= 0 && buildingById(s, out) ? out : (keep?.id ?? -1);
  // Where it comes from: the region's own wild edge, or the wild edge tile nearest its heart.
  let from = -1;
  if (reg.edge.length > 0) from = reg.edge[randInt(s, reg.edge.length)]!;
  else {
    let best = Infinity;
    for (const t of v.wildEdge) {
      const x = t % GRID;
      const d = (x - reg.hx) ** 2 + ((t - x) / GRID - reg.hy) ** 2;
      if (d < best) (best = d), (from = t);
    }
  }
  const fx = from % GRID;
  const fy = (from - fx) / GRID;
  // 0 north, 1 east, 2 south, 3 west.
  const e = fy === 0 ? 0 : fx === GRID - 1 ? 1 : fy === GRID - 1 ? 2 : 3;
  const night = isNight(s.tick);
  const raid: Raid = { id: s.nextId++, size: size + rams, night, edge: e, tick: s.tick, alive: size + rams, done: false, region: r, target, leaving: false };
  s.raids.push(raid);
  const span = GRID * TILE;
  const centre = (e === 0 || e === 2 ? fx + 0.5 : fy + 0.5) * TILE;
  // 6c: spread along the edge, but only on wild tiles (not into the mountains or the river);
  // a spot off them falls back to the edge tile the band comes from.
  const place = (k: number, n: number, gap: number, depth: number): [number, number] => {
    const along = Math.min(span - 1, Math.max(1, centre + (k - n / 2) * gap + randRange(s, -0.6, 0.6)));
    const x = e === 0 || e === 2 ? along : e === 1 ? span - depth : depth;
    const z = e === 1 || e === 3 ? along : e === 0 ? depth : span - depth;
    const ex = e === 0 || e === 2 ? Math.floor(x / TILE) : fx;
    const ez = e === 1 || e === 3 ? Math.floor(z / TILE) : fy;
    if (isWildEdge(v, Math.min(GRID - 1, ex), Math.min(GRID - 1, ez))) return [x, z];
    const dx = e === 1 ? -depth : e === 3 ? depth : 0;
    const dz = e === 0 ? depth : e === 2 ? -depth : 0;
    return [(e === 3 ? 0 : e === 1 ? span : (fx + 0.5) * TILE) + dx, (e === 0 ? 0 : e === 2 ? span : (fy + 0.5) * TILE) + dz];
  };
  // 7f: a band making for the main building itself (no outpost on the way) would walk half the
  // valley to reach it; it comes out of the wild nearer, along its own path in, RAID_APPROACH out.
  const near = out < 0 && target >= 0 ? approach(s, from, target) : -1;
  for (let k = 0; k < size; k++) {
    const [x, z] = near >= 0 ? scatter(s, near, 2.5) : place(k, size, 1.6, randRange(s, 0.5, 3.5));
    addRaider(s, x, z, RAIDER.hp, raid.id);
  }
  for (let k = 0; k < rams; k++) {
    const [x, z] = near >= 0 ? scatter(s, near, 1) : place(k, rams - 1, 4, 1);
    addRaider(s, x, z, RAM.hp, raid.id, 'ram');
  }
  say(s, size, rams, EDGES[e]!, night, `, making for ${reg.name}`);
}

/** 7f: the tile on the band's path from edge tile `from` to building `target` that is RAID_APPROACH tiles from its end (or `from` if the path is shorter, -1 if there's none). */
function approach(s: SimState, from: number, target: number): number {
  const f = raiderField(s, target, from);
  if (!f) return -1;
  const path = [from];
  for (let i = 0; i < GRID * 4 && distAt(f, path[path.length - 1]!) > 0; i++) {
    const n = nextAt(f, path[path.length - 1]!);
    if (n < 0) break;
    path.push(n);
  }
  return path[Math.max(0, path.length - 1 - RAID_APPROACH)]!;
}

/** A raider's spot round tile t: within `r` m, on open ground. */
function scatter(s: SimState, t: number, r: number): [number, number] {
  const tx = t % GRID;
  const ty = (t - tx) / GRID;
  const x = (tx + 0.5) * TILE + randRange(s, -r, r);
  const z = (ty + 0.5) * TILE + randRange(s, -r, r);
  const o = walkableNear(s, Math.floor(z / TILE) * GRID + Math.floor(x / TILE));
  return o === Math.floor(z / TILE) * GRID + Math.floor(x / TILE) ? [x, z] : [((o % GRID) + 0.5) * TILE, (Math.floor(o / GRID) + 0.5) * TILE];
}

/** M6: a band whose target fell turns for home; raiders who reach the wild leave the map. */
export function stepRaids(s: SimState): void {
  for (const raid of s.raids) {
    if (raid.done || raid.target < 0) continue;
    if (!raid.leaving && !buildingById(s, raid.target)) {
      raid.leaving = true;
      emit(s, 'raidSpotted', 'The raiders turn back for the wild with their plunder.');
    }
    if (!raid.leaving) continue;
    for (const u of s.units) {
      if (u.raid !== raid.id || u.hp <= 0) continue;
      const tx = Math.floor(u.x / TILE);
      const ty = Math.floor(u.z / TILE);
      if (tx <= 0 || ty <= 0 || tx >= GRID - 1 || ty >= GRID - 1) {
        u.hp = 0;
        u.raid = -2; // gone home, not killed (the step's death count skips it)
        if (--raid.alive <= 0) {
          raid.done = true;
          s.stats.raidsSurvived++;
          emit(s, 'raidSurvived', 'The raiders are gone back into the wild.');
        }
      }
    }
  }
}
