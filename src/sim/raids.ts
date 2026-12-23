// Raider bands: the schedule, and spawning a band.
// M6, the frontier rule: with territory on, a band comes out of the wild beside a frontier
// region and marches on that region's outpost (the keep, for the keep's region). If it falls,
// the band walks back out to the wild. With territory off (the scripted test towns), bands
// come in at an edge of the old 64-tile valley, now in the middle of the bigger one, and march
// on the keep as before, so the M2 checks stay comparable.

import { BAND, GRID, RAID_APPROACH, RAID_WARNING, RAIDERS, RAM, SIEGE, TILE, bandMix, raidPlan, siegeForce, type RaiderRole } from './config.ts';
import { isNight, tickAt, yearOf } from './clock.ts';
import { buildingById, distAt, nextAt, raiderField, walkableNear } from './field.ts';
import { distToBuilding, keepOf } from './grid.ts';
import { planBand, stepBand } from './raiderTactics.ts';
import { randInt, randRange } from './rng.ts';
import { raidSpoils } from './seat.ts';
import { addRaider, emit } from './state.ts';
import { addToStores } from './stores.ts';
import { frontierRegions, valleyOf } from './territory.ts';
import type { Coming, Raid, SimState, Unit } from './types.ts';
import { isWildEdge } from './valley.ts';

const EDGES = ['north', 'east', 'south', 'west'];

/** A `nextRaid` this high never comes: raids are off (year runner, `botTown`). */
export const NO_RAIDS = 1e12;

/** The old valley (M1–M5): 64 tiles a side, now centred in the grid; test-town raids start at its edge. */
export const OLD_GRID = 64;
export const OLD_OFFSET = (GRID - OLD_GRID) / 2;

/** Sounds the horn a day ahead, and spawns the scheduled raid when its time comes. */
export function stepSchedule(s: SimState): void {
  const p = raidPlan(s.nextRaid, s.level);
  const at = tickAt(p.day, p.hour);
  if (!s.coming && s.tick >= at - RAID_WARNING && s.tick < at) warn(s, p);
  if (s.tick >= at) {
    s.nextRaid++;
    spawnRaid(s, p.size, { year: p.year, coming: s.coming, siege: p.siege ? p.year : 0 });
    s.coming = null;
  }
  stepRaids(s);
}

/** Ticks until the next scheduled raid. */
export function ticksToNextRaid(s: SimState): number {
  const p = raidPlan(s.nextRaid, s.level);
  return Math.max(0, tickAt(p.day, p.hour) - s.tick);
}

/** 8: a finished scout post tells the town which side a raid comes from. */
export const scoutsKnow = (s: SimState): boolean => s.buildings.some((b) => b.kind === 'scoutpost' && b.work <= 0);

/** 8: the side of the raid the horn warned of, for the HUD, or null when nobody knows (or nothing is coming). */
export const comingFrom = (s: SimState): string | null => (s.coming && scoutsKnow(s) ? EDGES[s.coming.edge]! : null);

function warn(s: SimState, p: { hour: number; size: number; year: number; siege: boolean }): void {
  const c = pickSide(s);
  s.coming = { raid: s.nextRaid, ...c };
  if (p.siege) {
    const great = siegeForce(p.year, s.level).great;
    emit(s, 'raidWarning', `The horn! ${great ? 'The Great Siege is coming: every raider in the wild' : 'A siege army'}${scoutsKnow(s) ? `, about ${p.size} men,` : ''} will be here within a day${scoutsKnow(s) ? `, from the ${EDGES[c.edge]!}` : ''}.${great ? ' Hold, and the valley is yours.' : ''}`);
    return;
  }
  const when = p.hour >= 20 || p.hour < 5 ? 'tomorrow night' : 'this time tomorrow';
  const where = c.region >= 0 ? `, making for ${valleyOf(s).regions[c.region]!.name}` : '';
  emit(s, 'raidWarning', scoutsKnow(s)
    ? `The horn! Scouts report about ${p.size} raiders coming ${when} from the ${EDGES[c.edge]!}${where}.`
    : `The horn! Raiders are coming ${when}. Nobody knows from which side: a scout post would tell you.`);
}

/** 8: where a raid comes from: a frontier region and the wild tile nearest it (territory off: a random edge). */
function pickSide(s: SimState): { region: number; from: number; edge: number } {
  if (!s.territory) return { region: -1, from: -1, edge: randInt(s, 4) };
  const v = valleyOf(s);
  const front = frontierRegions(s);
  const region = front.length > 0 ? front[randInt(s, front.length)]! : 0;
  const reg = v.regions[region]!;
  // The region's own wild edge, or the wild edge tile nearest its heart.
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
  return { region, from, edge: fy === 0 ? 0 : fx === GRID - 1 ? 1 : fy === GRID - 1 ? 2 : 3 };
}

export interface RaidOptions {
  /** 0 north, 1 east, 2 south, 3 west (territory off; random if not given). */
  edge?: number;
  /** Test rams behind the band. */
  rams?: number;
  /** 8: who's in it; else bandMix for `year` (this year), or axes only with territory off. */
  mix?: readonly RaiderRole[];
  year?: number;
  /** 8: fights with tactics (default: with territory on). */
  tactics?: boolean;
  /** 8: where the horn said it comes from. */
  coming?: Coming | null;
  /** 8a: the winter siege of this year (its size, men and engines are siegeForce's). */
  siege?: number;
}

/** A band of `size` raiders (plus test rams behind it): at an edge with territory off, or at a frontier region. */
export function spawnRaid(s: SimState, size: number, o: RaidOptions = {}): void {
  if (o.siege) {
    const f = siegeForce(o.siege, s.level);
    size = f.men;
    o = { ...o, rams: 0, tactics: true, mix: o.mix ?? bandMix(size, o.siege) };
  }
  const rams = o.rams ?? 0;
  const roles = o.mix ?? (s.territory ? bandMix(size, o.year ?? yearOf(s.tick)) : []);
  const role = (k: number): RaiderRole => roles[k] ?? 'axe';
  if (s.territory) spawnFrontierRaid(s, size, rams, role, o);
  else spawnEdgeRaid(s, size, rams, role, o);
}

/** 8a: makes a band the winter siege of a year. */
function layRaid(s: SimState, raid: Raid, year: number): void {
  const f = siegeForce(year, s.level);
  Object.assign(raid, { siege: year, great: f.great, until: s.tick + SIEGE.camp, engines: f.engines, ladders: f.ladders });
}

/** A band's record, before its men (the checks make their own bands with it). */
export function newRaid(s: SimState, size: number, rams = 0, edge = 0, region = -1, target = -1, tactics = false): Raid {
  const raid: Raid = {
    id: s.nextId++, size: size + rams, night: isNight(s.tick), edge, tick: s.tick, alive: size + rams, done: false, region, target, leaving: false,
    tactics, phase: 'march', gx: -1, gz: -1, since: s.tick, men: size, melee: size, goals: [-1], pillage: -1, broke: false, fled: 0, seen: false,
    siege: 0, great: false, until: 0, engines: [], ladders: 0, climbs: [],
  };
  s.raids.push(raid);
  return raid;
}

function spawnEdgeRaid(s: SimState, size: number, rams: number, role: (k: number) => RaiderRole, o: RaidOptions): void {
  const e = o.edge ?? o.coming?.edge ?? randInt(s, 4);
  const tactics = o.tactics ?? false;
  const raid = newRaid(s, size, rams, e, -1, tactics ? (keepOf(s)?.id ?? -1) : -1, tactics);
  if (o.siege) layRaid(s, raid, o.siege);
  const back = o.siege ? 50 : 0; // 8a: a siege army starts further out than the old valley's edge
  const span = OLD_GRID * TILE;
  const base = OLD_OFFSET * TILE;
  const centre = (6 + randInt(s, OLD_GRID - 12)) * TILE;
  for (let k = 0; k < size; k++) {
    const along = Math.min(span - 1, Math.max(1, centre + (k - size / 2) * 1.6 + randRange(s, -0.6, 0.6)));
    const depth = randRange(s, 0.5, 3.5) - back;
    const x = e === 0 || e === 2 ? along : e === 1 ? span - depth : depth;
    const z = e === 1 || e === 3 ? along : e === 0 ? depth : span - depth;
    addRaider(s, base + x, base + z, RAIDERS[role(k)].hp, raid.id, 'raider', role(k));
  }
  // Rams roll in behind the middle of the band, right at the edge.
  for (let k = 0; k < rams; k++) {
    const along = Math.min(span - 2, Math.max(2, centre + (k - (rams - 1) / 2) * 4));
    const depth = 1;
    const x = e === 0 || e === 2 ? along : e === 1 ? span - depth : depth;
    const z = e === 1 || e === 3 ? along : e === 0 ? depth : span - depth;
    addRaider(s, base + x, base + z, RAM.hp, raid.id, 'ram');
  }
  if (tactics) planFrom(s, raid);
  raid.seen = true;
  spotted(s, raid);
}

/** The band's gathering place, from where its first man stands. */
function planFrom(s: SimState, raid: Raid): void {
  const u = s.units.find((o) => o.raid === raid.id);
  if (u) planBand(s, raid, Math.floor(u.z / TILE) * GRID + Math.floor(u.x / TILE));
}

/** Says a band is here, and from where once it has been seen (or a scout post stands). */
function spotted(s: SimState, raid: Raid): void {
  const rams = s.units.filter((u) => u.raid === raid.id && u.kind === 'ram').length;
  const ramsSay = rams > 0 ? ` with ${rams === 1 ? 'a battering ram' : `${rams} battering rams`}` : '';
  if (raid.siege) {
    emit(s, 'raidSpotted', `${raid.great ? 'The Great Siege is here' : 'A siege army is here'}: ${raid.seen ? `${raid.men} men from the ${EDGES[raid.edge]!}` : 'nobody has seen from where'}.`);
    return;
  }
  const at = raid.region >= 0 ? `, making for ${valleyOf(s).regions[raid.region]!.name}` : '';
  emit(s, 'raidSpotted', raid.seen
    ? `${raid.men} raiders${ramsSay} spotted to the ${EDGES[raid.edge]!}${at}${raid.night ? ', carrying torches in the dark' : ' in broad daylight'}!`
    : 'Raiders are in the valley! Nobody has seen them yet.');
}

/** M6: a band out of the wild beside a frontier region, marching on its outpost (or the keep). */
function spawnFrontierRaid(s: SimState, size: number, rams: number, role: (k: number) => RaiderRole, o: RaidOptions): void {
  const v = valleyOf(s);
  // 8: from where the horn said, unless that region isn't frontier any more.
  const c = o.coming && (o.coming.region === 0 || frontierRegions(s).includes(o.coming.region)) ? o.coming : pickSide(s);
  const { region: r, from, edge: e } = c;
  const fx = from % GRID;
  const fy = (from - fx) / GRID;
  const out = o.siege ? -1 : s.regions[r]!.outpost; // 8a: a siege is for the keep
  const target = out >= 0 && buildingById(s, out) ? out : (keepOf(s)?.id ?? -1);
  const raid = newRaid(s, size, rams, e, r, target, o.tactics ?? true);
  if (o.siege) layRaid(s, raid, o.siege);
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
  const near = out < 0 && target >= 0 ? approach(s, from, target, o.siege ? SIEGE.approach : RAID_APPROACH) : -1;
  for (let k = 0; k < size; k++) {
    const [x, z] = near >= 0 ? scatter(s, near, 2.5) : place(k, size, 1.6, randRange(s, 0.5, 3.5));
    addRaider(s, x, z, RAIDERS[role(k)].hp, raid.id, 'raider', role(k));
  }
  for (let k = 0; k < rams; k++) {
    const [x, z] = near >= 0 ? scatter(s, near, 1) : place(k, rams - 1, 4, 1);
    addRaider(s, x, z, RAM.hp, raid.id, 'ram');
  }
  if (raid.tactics) planFrom(s, raid);
  raid.seen = scoutsKnow(s);
  spotted(s, raid);
}

/** 7f: the tile on the band's path from edge tile `from` to building `target` that is `out` tiles from its end (or `from` if the path is shorter, -1 if there's none). */
function approach(s: SimState, from: number, target: number, out: number): number {
  const f = raiderField(s, target, from);
  if (!f) return -1;
  const path = [from];
  for (let i = 0; i < GRID * 4 && distAt(f, path[path.length - 1]!) > 0; i++) {
    const n = nextAt(f, path[path.length - 1]!);
    if (n < 0) break;
    path.push(n);
  }
  return path[Math.max(0, path.length - 1 - out)]!;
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

/**
 * M6: a band whose target fell turns for home; raiders who reach the wild leave the map. 8: so does a
 * band that broke, and men going home are gone once they're out of the town's sight. A band's rams are
 * left behind when its last man falls (M2: a ram out of the towers' reach kept a raid going for ever).
 */
function stepRaids(s: SimState): void {
  if (!s.raids.some((r) => !r.done)) return;
  const men = new Map<number, Unit[]>();
  const rams = new Map<number, Unit[]>();
  for (const u of s.units) {
    if (u.raid < 0 || u.hp <= 0) continue;
    const m = u.kind === 'ram' ? rams : men;
    const list = m.get(u.raid);
    if (list) list.push(u);
    else m.set(u.raid, [u]);
  }
  for (const raid of s.raids) {
    if (raid.done) continue;
    const band = men.get(raid.id) ?? [];
    if (!band.length && raid.men > 0) for (const u of rams.get(raid.id) ?? []) goHome(raid, u);
    if (raid.target >= 0 && !raid.leaving && !buildingById(s, raid.target)) {
      raid.leaving = true;
      emit(s, 'raidSpotted', 'The raiders turn back for the wild with their plunder.');
    }
    stepBand(s, raid, band);
    if (!raid.seen && s.tick % 15 === 0 && band.some((u) => inSight(s, u))) {
      raid.seen = true;
      spotted(s, raid);
    }
    const look = s.tick % 15 === 0;
    for (const u of band) {
      if (!raid.leaving && u.dest !== -2) continue;
      const tx = Math.floor(u.x / TILE);
      const ty = Math.floor(u.z / TILE);
      const edge = tx <= 0 || ty <= 0 || tx >= GRID - 1 || ty >= GRID - 1;
      if (edge || (raid.tactics && look && !s.buildings.some((b) => distToBuilding(b, u.x, u.z) < BAND.gone))) goHome(raid, u);
    }
    if (raid.leaving) for (const u of rams.get(raid.id) ?? []) if (raid.tactics) goHome(raid, u);
    if (raid.alive <= 0) endRaid(s, raid);
  }
}

/** Off the map without being killed (sim.ts skips raid -2 in its count of the fallen). */
function goHome(raid: Raid, u: Unit): void {
  if (u.hp <= 0) return;
  u.hp = 0;
  u.raid = -2;
  raid.alive--;
  if (u.kind !== 'ram') raid.fled++;
}

/** A band is seen within BAND.sight of a building or a soldier. */
function inSight(s: SimState, u: Unit): boolean {
  if (s.buildings.some((b) => distToBuilding(b, u.x, u.z) < BAND.sight)) return true;
  return s.units.some((o) => (o.kind === 'soldier' || o.kind === 'general') && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 < BAND.sight ** 2);
}

/** The last of a band has fallen or gone home. 7f: spoils of a beaten raid; 8: for the men killed, and none when it got its plunder. */
export function endRaid(s: SimState, raid: Raid): void {
  if (raid.done) return;
  raid.done = true;
  s.stats.raidsSurvived++;
  s.ladders = s.ladders.filter((l) => l.raid !== raid.id);
  if (raid.great && s.outcome === 'playing') {
    s.outcome = 'won';
    emit(s, 'won', 'The Great Siege is over and the keep still stands. You have won!');
  }
  const killed = raid.size - raid.fled;
  if (killed <= 0 || (raid.fled > 0 && raid.leaving && !raid.broke)) {
    emit(s, 'raidSurvived', 'The raiders are gone back into the wild.');
    return;
  }
  const sp = raidSpoils(killed);
  const gold = addToStores(s, 'gold', sp.gold);
  const weapons = addToStores(s, 'weapons', sp.weapons);
  const how = raid.siege ? `The siege is beaten: ${killed} down${raid.fled ? `, ${raid.fled} ran` : ''}.` : raid.fled ? `Raid beaten off: ${killed} down, ${raid.fled} ran.` : `Raid survived: all ${raid.size} raiders are down.`;
  emit(s, 'raidSurvived', `${how} Spoils: ${gold} gold${weapons ? `, ${weapons} weapon${weapons > 1 ? 's' : ''}` : ''}.`);
}
