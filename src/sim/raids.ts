// Raider bands: the schedule, and spawning a band.
// M6, the frontier rule: with territory on, a band comes out of the wild beside a frontier
// region and marches on that region's outpost (the keep, for the keep's region). If it falls,
// the band walks back out to the wild. With territory off (the scripted test towns), bands
// come in at an edge of the old 64-tile valley, now in the middle of the bigger one, and march
// on the keep as before, so the M2 checks stay comparable.

import { speak } from './lordWord.ts';
import { truceHolds } from './parley.ts';
import { BAND, DAY_TICKS, EDGES, GRID, GREAT_SIEGE_YEAR, LORD, LORDS, MARCH, RAID_APPROACH, RAID_WARNING, RAIDERS, RAM, SIEGE, TICK_HZ, TILE, bandMix, lordMix, siegeForce, type LordId, type RaiderRole, type SiegeEngine } from './config.ts';
import { gotAway } from './capture.ts';
import { chiefOf, leads, rideOut, standGuard } from './chiefs.ts';
import { isNight, tickAt, yearOf } from './clock.ts';
import { walledIn } from './enclosed.ts';
import { buildingById, distAt, nextAt, raiderField, walkableNear } from './field.ts';
import { distToBuilding, keepOf } from './grid.ts';
import { holdsOf } from './holds.ts';
import { stepAlight } from './nightCamp.ts';
import { gotHome, haulWords } from './plunder.ts';
import { campTile, planBand, stepBand } from './raiderTactics.ts';
import { hash2, randInt, randRange } from './rng.ts';
import { raidSpoils } from './seat.ts';
import { twinOf } from './siege.ts';
import { addRaider, emit } from './state.ts';
import { addToStores } from './stores.ts';
import { claimedAt, frontierRegions, valleyOf } from './territory.ts';
import type { Coming, Raid, Side, SimState, Unit } from './types.ts';
import { isWildEdge } from './valley.ts';
import { lordEngines, nextPlan, siegeHosts, type Plan } from './warlords.ts';


/** A `nextRaid` this high never comes: raids are off (year runner, `botTown`). */
export const NO_RAIDS = 1e12;

/** The old valley (M1–M5): 64 tiles a side, now centred in the grid; test-town raids start at its edge. */
export const OLD_GRID = 64;
export const OLD_OFFSET = (GRID - OLD_GRID) / 2;

/**
 * Sounds the horn and spawns the scheduled raid when its time comes. 28: a band with far to walk sets out before its
 * hour, so that it's here at the same hour as ever, and the horn goes a day before it sets out. Its way is chosen once,
 * early enough for the longest march (`s.muster`).
 */
export function stepSchedule(s: SimState): void {
  const p = nextPlan(s);
  const at = tickAt(p.day, p.hour);
  if (!s.coming && s.tick < at && s.tick >= at - MARCH.most - RAID_WARNING) {
    let m = s.muster;
    if (m?.raid !== s.nextRaid || m.lord !== p.lord) m = s.muster = muster(s, p);
    if (s.tick >= at - m.early - RAID_WARNING) {
      if (!isTarget(s, m.region)) m = muster(s, p); // the land it was after has changed hands since
      s.muster = null;
      if (truceHolds(s, p)) return stepRaids(s); // 9s
      s.coming = m;
      warn(s, p, m, at);
    }
  }
  if (s.tick >= at - (s.coming?.early ?? 0)) {
    s.nextRaid++;
    s.muster = null;
    spawnRaid(s, p.size, { year: p.year, coming: s.coming, siege: p.siege ? p.year : 0, lord: p.lord || undefined });
    s.coming = null;
  }
  stepRaids(s);
}

/** Can a raid still go for region r: the main building's, or frontier? */
const isTarget = (s: SimState, r: number): boolean => r <= 0 || frontierRegions(s).includes(r);

/** 28: chooses where the next raid comes from, and works out how long before its hour it has to set out. */
function muster(s: SimState, p: Plan): Coming {
  const c = p.siege ? pickSides(s, p.year) : { ...pickSide(s, p.lord), second: null };
  const slowest = Math.min(RAIDERS.axe.speed, ...(p.lord ? lordEngines(s, p.lord, p.year) : []).map((e) => SIEGE.speed[e]));
  const early = (side: Side): number => Math.round(((setOut(s, side, !!p.siege, p.lord)?.more ?? 0) / slowest) * TICK_HZ);
  // Two camps set out together: the one with less far to go is there first, and waits.
  return { raid: s.nextRaid, lord: p.lord, ...c, early: Math.min(MARCH.most, Math.max(early(c), c.second ? early(c.second) : 0)) };
}

/** Ticks until the next scheduled raid. */
export function ticksToNextRaid(s: SimState): number {
  const p = nextPlan(s);
  return Math.max(0, tickAt(p.day, p.hour) - s.tick);
}

/** 8: a finished scout post tells the town which side a raid comes from; 9t: so does a deserter, for the one he told of. */
export const scoutsKnow = (s: SimState): boolean => s.town.told === (s.coming?.raid ?? s.nextRaid) || s.buildings.some((b) => b.kind === 'scoutpost' && b.work <= 0);

/** 8c: whose raid the horn warned of, or null when nobody knows (or it's nobody's). */
export const comingLord = (s: SimState): LordId | null => (s.coming && scoutsKnow(s) ? s.coming.lord || null : null);

/** 8: the side of the raid the horn warned of, for the HUD, or null when nobody knows (or nothing is coming). */
export const comingFrom = (s: SimState): string | null => (s.coming && scoutsKnow(s) ? sidesOf(s.coming) : null);
/** 32: 'north', or 'north and the east' for a siege with two camps. */
const sidesOf = (c: Side & { second: Side | null }): string => EDGES[c.edge]! + (c.second ? ` and the ${EDGES[c.second.edge]!}` : '');

function warn(s: SimState, p: Plan, c: Coming, at: number): void {
  // 28: nights count from dawn to dawn, so one after midnight belongs to the day before.
  const dawn = (t: number): number => Math.floor((t - tickAt(0, 5)) / DAY_TICKS);
  const days = s.tick >= at - RAID_WARNING ? 1 : dawn(at) - dawn(s.tick);
  const yours = ` ${defenders(s)}`; // 9l
  if (p.siege) {
    const great = siegeForce(p.year, s.level).great;
    emit(s, 'raidWarning', `The horn! ${great ? 'The Great Siege is coming: every raider in the wild' : 'A siege army'}${scoutsKnow(s) ? `, about ${p.size} men,` : ''} will be here within ${days > 1 ? `${COUNT[days] ?? days} days` : 'a day'}${scoutsKnow(s) ? `, from the ${sidesOf(c)}${c.second ? ', in two camps' : ''}` : ''}.${yours}${great ? ' Hold, and the valley is yours.' : ''}`);
    return;
  }
  const night = p.hour >= 20 || p.hour < 5;
  const when = days > 1 ? (days > 2 ? `in ${COUNT[days] ?? days} ${night ? 'nights' : 'days'}` : `the ${night ? 'night' : 'day'} after tomorrow`) : days < 1 ? (night ? 'tonight' : 'today') : night ? 'tomorrow night' : s.tick >= at - RAID_WARNING ? 'this time tomorrow' : 'tomorrow';
  const where = c.region >= 0 ? `, making for ${valleyOf(s).regions[c.region]!.name}` : '';
  const L = p.lord ? LORDS[p.lord] : null;
  emit(s, 'raidWarning', (scoutsKnow(s)
    ? L ? `The horn! ${cap(L.name)} is coming ${when} from the ${EDGES[c.edge]!}${where}: about ${p.size} men, with ${L.brings}.${leads(s, p.lord as LordId, p.year) ? ` ${L.their === 'her' ? 'She' : 'He'} leads them in person.` : ''} ${L.against}`
    : `The horn! Scouts report about ${p.size} raiders coming ${when} from the ${EDGES[c.edge]!}${where}.`
    : `The horn! Raiders are coming ${when}. Nobody knows whose they are or from which side: a scout post would tell you.`) + yours);
}

const COUNT = ['no', 'one', 'two', 'three', 'four'];

/** 9l: how many fight for the town, for the horn to set beside how many are coming. */
function defenders(s: SimState): string {
  const own = new Set(s.squads.filter((q) => !q.side).map((q) => q.id));
  const n = s.units.filter((u) => u.kind === 'soldier' && u.hp > 0 && own.has(u.squad)).length;
  return n ? `You have ${n} soldier${n === 1 ? '' : 's'}.` : 'You have no soldiers.';
}

const cap = (w: string): string => w[0]!.toUpperCase() + w.slice(1);

/** 8c: a warlord's raid: the region he marches on, the tile outside his stronghold's main opening, and the side of the town he lives on. */
function lordSide(s: SimState, id: LordId): { region: number; from: number; edge: number } | null {
  const v = valleyOf(s);
  const h = holdsOf(v).find((o) => o.lord === id);
  if (!h) return null;
  const away = (r: number): number => (v.regions[r]!.hx - h.x) ** 2 + (v.regions[r]!.hy - h.y) ** 2;
  const front = frontierRegions(s).sort((a, b) => away(a) - away(b) || a - b);
  const posts = front.filter((r) => r !== 0);
  const goes = LORDS[id].goes;
  const near = goes === 'keep' ? [] : goes === 'frontier' ? posts.slice(0, 2) : front.slice(0, 2);
  const dx = h.x - v.regions[0]!.hx;
  const dy = h.y - v.regions[0]!.hy;
  return { region: near.length ? near[randInt(s, near.length)]! : 0, from: h.gates[0]!.out, edge: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0 };
}

/** 8: where a raid comes from: a frontier region and the wild tile nearest it (territory off: a random edge). 8c: a warlord's comes from his stronghold. */
function pickSide(s: SimState, lord: LordId | '' = ''): { region: number; from: number; edge: number } {
  if (!s.territory) return { region: -1, from: -1, edge: randInt(s, 4) };
  const his = lord ? lordSide(s, lord) : null;
  if (his) return his;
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
  from = freeEdge(s, from); // 28
  const fx = from % GRID;
  const fy = (from - fx) / GRID;
  return { region, from, edge: fy === 0 ? 0 : fx === GRID - 1 ? 1 : fy === GRID - 1 ? 2 : 3 };
}

/** 28: could a band come out of the wild on tile t: nothing the town holds within `clear` tiles, no ring of walls round it, and out of sight of every building? With `clear` 0, only the first two. */
function outside(s: SimState, t: number, clear: number): boolean {
  const x = t % GRID;
  const y = (t - x) / GRID;
  const ring = walledIn(s);
  for (let ty = Math.max(0, y - clear); ty <= Math.min(GRID - 1, y + clear); ty++)
    for (let tx = Math.max(0, x - clear); tx <= Math.min(GRID - 1, x + clear); tx++) if (ring[ty * GRID + tx] || claimedAt(s, tx, ty)) return false;
  return clear === 0 || !s.buildings.some((b) => distToBuilding(b, (x + 0.5) * TILE, (y + 0.5) * TILE) < BAND.sight);
}

/** 28: the wild's edge where the town holds nothing (all of it, if the town holds land all round). */
function edgesOutside(s: SimState): readonly number[] {
  const all = valleyOf(s).wildEdge;
  for (const clear of [MARCH.clear, 0]) {
    const free = all.filter((t) => outside(s, t, clear));
    if (free.length) return free;
  }
  return all;
}

/** 28: the edge tile nearest `from` that is off the town's land. */
function freeEdge(s: SimState, from: number): number {
  if (outside(s, from, MARCH.clear)) return from;
  const d2 = (t: number): number => ((t % GRID) - (from % GRID)) ** 2 + (Math.floor(t / GRID) - Math.floor(from / GRID)) ** 2;
  return edgesOutside(s).reduce((a, t) => (d2(t) < d2(a) ? t : a));
}

/** 32: does the siege of this year camp on two sides? By the town's seed, so the same town always meets the same sieges. */
export const twoCamps = (seed: number, year: number): boolean => year >= SIEGE.two && (year === GREAT_SIEGE_YEAR || hash2(seed ^ 0x32c4, year) < SIEGE.often);

/**
 * 32: where a siege army comes from. With two camps, the second is one whose camp lies at least a quarter turn
 * round the keep from the first's; where the land has no two such ways in, there is only the one.
 */
function pickSides(s: SimState, year: number): Side & { second: Side | null } {
  const first = pickSide(s);
  const keep = keepOf(s);
  if (!s.territory || !keep || !twoCamps(s.seed, year)) return { ...first, second: null };
  /** From the keep to the camp of an army from edge tile `from`. */
  const camp = (from: number): [number, number] | null => {
    const t = campTile(s, from, keep.id, true);
    return t < 0 ? null : [(t % GRID) - keep.x - 1, Math.floor(t / GRID) - keep.y - 1];
  };
  const side = ([dx, dz]: [number, number]): number => (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 2 : 0);
  type Way = Side & { at: [number, number] };
  const apart = (a: Way, b: Way): boolean => a.at[0] * b.at[0] + a.at[1] * b.at[1] <= 0 && a.edge !== b.edge;
  // The sides are told as the camps lie, not as the edges they set out from.
  const way = (region: number, from: number): Way[] => {
    const at = camp(from);
    return at ? [{ region, from, edge: side(at), at }] : [];
  };
  const free = edgesOutside(s); // 28
  const ways = Array.from({ length: WAYS }, (_, k) => way(0, free[Math.floor((k * free.length) / WAYS)]!)).flat();
  const other = (a: Way): Way[] => ways.filter((b) => apart(a, b));
  // The side it would have come from; if nothing lies across from that, any side that has one.
  let firsts = way(first.region, first.from).filter((a) => other(a).length);
  if (!firsts.length) firsts = ways.filter((a) => other(a).length);
  if (!firsts.length) return { ...first, second: null };
  const { at: _a, ...one } = firsts[randInt(s, firsts.length)]!;
  const across = other(firsts.find((a) => a.from === one.from)!);
  const { at: _b, ...two } = across[randInt(s, across.length)]!;
  return { ...one, second: two };
}
/** How many places round the wild's edge a second camp's way in is tried from. */
const WAYS = 24;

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
  /** 8c: a warlord's band: his mix of men, his engines, his way of fighting. */
  lord?: LordId;
  /** 32: one camp of a siege: where it comes from, and its share of the engines. */
  side?: Side;
  kit?: { engines: SiegeEngine[]; ladders: number };
}

/** One man of a band: who he is and whose. */
interface Man { role: RaiderRole; lord: LordId | ''; /** 33: the warlord himself. */ chief?: boolean }

/** A band of `size` raiders (plus test rams behind it): at an edge with territory off, or at a frontier region. */
export function spawnRaid(s: SimState, size: number, o: RaidOptions = {}): void {
  const year = o.year ?? yearOf(s.tick);
  const lord = (!o.siege && o.lord) || '';
  if (o.siege) {
    const f = siegeForce(o.siege, s.level);
    size = f.men;
    o = { ...o, rams: 0, tactics: true, mix: o.mix ?? bandMix(size, o.siege) };
  }
  const roles = o.mix ?? (lord ? lordMix(size, lord) : s.territory ? bandMix(size, year) : []);
  const men = Array.from({ length: size }, (_, k): Man => ({ role: roles[k] ?? 'axe', lord }));
  // 33: once a year he comes himself, one more than the band would have.
  const w = lord ? s.warlords.find((o) => o.id === lord) : undefined;
  if (w && leads(s, w.id, year)) {
    men.unshift({ role: 'axe', lord, chief: true });
    w.led = year;
  }
  if (w) w.angry = false;
  // 8c: the warlords left join the Great Siege, each at the head of his own men.
  if (o.siege) for (const h of siegeHosts(s, o.siege)) {
    if (h.chief) men.push({ role: 'axe', lord: h.lord, chief: true });
    for (const role of h.mix) men.push({ role, lord: h.lord });
  }
  const engines: SiegeEngine[] = [...new Array<SiegeEngine>(o.rams ?? 0).fill('ram'), ...(lord ? lordEngines(s, lord, year) : [])];
  o = { ...o, tactics: o.tactics ?? (lord ? true : undefined) };
  if (o.siege && s.territory) return spawnSiege(s, men, { ...o, siege: o.siege });
  const raid = s.territory ? spawnFrontierRaid(s, men, engines, o) : spawnEdgeRaid(s, men, engines, o);
  raid.lord = lord;
}

/** 8a: a siege army out of the wild; 32: some come as two, one to each side of the town. */
function spawnSiege(s: SimState, men: Man[], o: RaidOptions & { siege: number }): void {
  const told = o.coming && isTarget(s, o.coming.region) ? o.coming : null;
  const c = told ?? pickSides(s, o.siege);
  if (!c.second) {
    const raid = spawnFrontierRaid(s, men, [], { ...o, side: c });
    return spotted(s, raid);
  }
  const kit = siegeKit(s, o.siege);
  const [big, small] = shareMen(men);
  const [bigE, smallE] = shareEngines(kit.engines);
  const ladders = Math.round(kit.ladders * SIEGE.small);
  const a = spawnFrontierRaid(s, big, [], { ...o, side: c, kit: { engines: bigE, ladders: kit.ladders - ladders } });
  const b = spawnFrontierRaid(s, small, [], { ...o, side: c.second, kit: { engines: smallE, ladders } });
  [a.twin, b.twin] = [b.id, a.id];
  spotted(s, a);
}

/** 32: the wild's men in every role by SIEGE.small; a warlord's men stay together, in whichever camp is shorter of its share. */
function shareMen(men: Man[]): [Man[], Man[]] {
  const out: [Man[], Man[]] = [[], []];
  men.filter((m) => !m.lord).forEach((m, k) => out[Math.floor((k + 1) * SIEGE.small) > Math.floor(k * SIEGE.small) ? 1 : 0].push(m));
  for (const lord of new Set(men.map((m) => m.lord))) {
    if (!lord) continue;
    const his = men.filter((m) => m.lord === lord);
    const n = out[0].length + out[1].length + his.length;
    out[out[1].length + his.length / 2 <= n * SIEGE.small ? 1 : 0].push(...his);
  }
  return out;
}

/** 32: siege towers and trebuchets go with the bigger camp; rams and catapults are shared, an odd ram to the smaller camp, so that it has a way in. */
function shareEngines(all: readonly SiegeEngine[]): [SiegeEngine[], SiegeEngine[]] {
  const small: SiegeEngine[] = [];
  const n = (e: SiegeEngine): number => all.filter((o) => o === e).length;
  for (let k = Math.ceil(n('ram') / 2); k > 0; k--) small.push('ram');
  for (let k = Math.floor(n('catapult') / 2); k > 0; k--) small.push('catapult');
  const big = [...all];
  for (const e of small) big.splice(big.indexOf(e), 1);
  return [big, small];
}

/** Adds a band's next man, on his lord's list. */
function enlist(s: SimState, raid: Raid, m: Man, x: number, z: number): void {
  const u = addRaider(s, x, z, RAIDERS[m.role].hp, raid.id, 'raider', m.role);
  if (!m.lord) return;
  if (m.chief) rideOut(s, m.lord, u);
  else standGuard(s, m.lord, u, m.role);
  const h = raid.hosts.find((o) => o.lord === m.lord);
  if (h) h.to = u.id;
  else raid.hosts.push({ lord: m.lord, from: u.id, to: u.id });
}

/** Rolls an engine out with a band, already built. */
const roll = (s: SimState, raid: Raid, e: SiegeEngine, x: number, z: number): void => {
  addRaider(s, x, z, e === 'ram' ? RAM.hp : SIEGE.hp[e], raid.id, 'ram', 'axe', e);
};

/** 8a: makes a band the winter siege of a year. */
function layRaid(s: SimState, raid: Raid, year: number, kit = siegeKit(s, year)): void {
  Object.assign(raid, { siege: year, great: siegeForce(year, s.level).great, until: Math.max(s.tick, raid.due) + SIEGE.camp, ...kit });
}

/** What a siege army builds, the warlords' share with it. */
function siegeKit(s: SimState, year: number): { engines: SiegeEngine[]; ladders: number } {
  const f = siegeForce(year, s.level);
  const hosts = siegeHosts(s, year);
  return { engines: [...f.engines, ...hosts.flatMap((h) => h.engines)], ladders: f.ladders + hosts.reduce((a, h) => a + h.ladders, 0) };
}

/** A band's record, before its men (the checks make their own bands with it). */
export function newRaid(s: SimState, size: number, rams = 0, edge = 0, region = -1, target = -1, tactics = false): Raid {
  const raid: Raid = {
    id: s.nextId++, size: size + rams, night: isNight(s.tick), edge, tick: s.tick, alive: size + rams, done: false, region, target, leaving: false,
    tactics, phase: 'march', gx: -1, gz: -1, since: s.tick, men: size, melee: size, goals: [-1], pillage: -1, broke: false, fled: 0, seen: false,
    siege: 0, great: false, until: 0, engines: [], ladders: 0, climbs: [], lord: '', hosts: [], camp: null, alight: [], twin: -1, due: s.tick, near: true, haul: null,
  };
  s.raids.push(raid);
  return raid;
}

function spawnEdgeRaid(s: SimState, men: Man[], engines: SiegeEngine[], o: RaidOptions): Raid {
  const [size, rams] = [men.length, engines.length];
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
    enlist(s, raid, men[k]!, base + x, base + z);
  }
  // Rams roll in behind the middle of the band, right at the edge.
  for (let k = 0; k < rams; k++) {
    const along = Math.min(span - 2, Math.max(2, centre + (k - (rams - 1) / 2) * 4));
    const depth = 1;
    const x = e === 0 || e === 2 ? along : e === 1 ? span - depth : depth;
    const z = e === 1 || e === 3 ? along : e === 0 ? depth : span - depth;
    roll(s, raid, engines[k]!, base + x, base + z);
  }
  if (tactics) planFrom(s, raid);
  raid.lord = o.siege ? '' : (o.lord ?? '');
  raid.seen = true;
  spotted(s, raid);
  return raid;
}

/** The band's gathering place, from where its first man stands. */
function planFrom(s: SimState, raid: Raid): void {
  const u = s.units.find((o) => o.raid === raid.id);
  if (u) planBand(s, raid, Math.floor(u.z / TILE) * GRID + Math.floor(u.x / TILE));
}

/** Says a band is here, and from where once it has been seen (or a scout post stands). */
function spotted(s: SimState, raid: Raid): void {
  const rams = s.units.filter((u) => u.raid === raid.id && u.kind === 'ram').length;
  const throwers = s.units.filter((u) => u.raid === raid.id && u.engine === 'catapult').length;
  const list = [rams - throwers > 0 ? (rams - throwers === 1 ? 'a battering ram' : `${rams - throwers} battering rams`) : '', throwers > 0 ? (throwers === 1 ? 'a catapult' : `${throwers} catapults`) : ''].filter(Boolean).join(' and ');
  const ramsSay = list && ` with ${list}`;
  if (raid.siege) {
    // 32: of two camps, each is told of as it's seen (both at once, with scouts).
    const other = twinOf(s, raid);
    const late = !!other?.seen && s.tick > raid.tick;
    const from = (r: Raid): string => `${r.men} men from the ${EDGES[r.edge]!}`;
    emit(s, 'raidSpotted', `${late ? 'The other besiegers are found' : raid.great ? 'The Great Siege is here' : 'A siege army is here'}: ${!raid.seen ? 'nobody has seen from where' : other?.seen && !late ? `${from(raid)} and ${from(other)}` : from(raid)}.`, raid.seen ? s.units.find((u) => u.raid === raid.id) : undefined);
    return;
  }
  if (raid.seen && raid.lord) {
    speak(s, raid.lord, s.parley.broke === raid.lord ? 'broke' : 'seen'); // 9s
    s.parley.broke = '';
  }
  const at = raid.region >= 0 ? `, making for ${valleyOf(s).regions[raid.region]!.name}` : '';
  emit(s, 'raidSpotted', raid.seen
    ? `${raid.lord ? `${cap(LORDS[raid.lord].name)}'s band, ${raid.men} men` : `${raid.men} raiders`}${ramsSay}${raid.lord ? ',' : ''} spotted to the ${EDGES[raid.edge]!}${at}${raid.night ? (raid.lord === 'widow' ? ', without a light among them' : ', carrying torches in the dark') : ' in broad daylight'}!${s.units.some((u) => u.raid === raid.id && chiefOf(s, u)) ? ` ${cap(LORDS[raid.lord as LordId].name)} is with them.` : ''}`
    : 'Raiders are in the valley! Nobody has seen them yet.', raid.seen ? s.units.find((u) => u.raid === raid.id) : undefined);
}

/** M6: a band out of the wild beside a frontier region, marching on its outpost (or the keep). */
function spawnFrontierRaid(s: SimState, men: Man[], engines: SiegeEngine[], o: RaidOptions): Raid {
  const [size, rams] = [men.length, engines.length];
  const lord = o.siege ? '' : (o.lord ?? '');
  const v = valleyOf(s);
  // 8: from where the horn said, unless that region isn't frontier any more.
  const c = o.side ?? (o.coming && isTarget(s, o.coming.region) ? o.coming : pickSide(s, lord));
  const { region: r, from, edge: e } = c;
  const fx = from % GRID;
  const fy = (from - fx) / GRID;
  const { target, near } = aimOf(s, r, !!o.siege, lord);
  const raid = newRaid(s, size, rams, e, r, target, o.tactics ?? true);
  // 28: it's on its way before its hour, and the town goes on with its day until then (or until it comes near).
  raid.due = s.tick + (o.coming?.early ?? 0);
  raid.near = raid.due === s.tick;
  raid.night = isNight(raid.due);
  if (o.siege) layRaid(s, raid, o.siege, o.kit);
  const span = GRID * TILE;
  const centre = (e === 0 || e === 2 ? fx + 0.5 : fy + 0.5) * TILE;
  const home = !outside(s, from, 0); // 28
  // 6c: spread along the edge, but only on wild tiles (not into the mountains or the river);
  // a spot off them falls back to the edge tile the band comes from.
  const place = (k: number, n: number, gap: number, depth: number): [number, number] => {
    const along = Math.min(span - 1, Math.max(1, centre + (k - n / 2) * gap + randRange(s, -0.6, 0.6)));
    const x = e === 0 || e === 2 ? along : e === 1 ? span - depth : depth;
    const z = e === 1 || e === 3 ? along : e === 0 ? depth : span - depth;
    const ex = e === 0 || e === 2 ? Math.floor(x / TILE) : fx;
    const ez = e === 1 || e === 3 ? Math.floor(z / TILE) : fy;
    const [tx, tz] = [Math.min(GRID - 1, ex), Math.min(GRID - 1, ez)];
    if (isWildEdge(v, tx, tz) && (home || outside(s, tz * GRID + tx, 1))) return [x, z]; // 28: nor on the town's land, unless it holds the whole edge
    const dx = e === 1 ? -depth : e === 3 ? depth : 0;
    const dz = e === 0 ? depth : e === 2 ? -depth : 0;
    return [(e === 3 ? 0 : e === 1 ? span : (fx + 0.5) * TILE) + dx, (e === 0 ? 0 : e === 2 ? span : (fy + 0.5) * TILE) + dz];
  };
  const start = near ? (setOut(s, c, !!o.siege, lord)?.t ?? (lord ? from : -1)) : -1;
  for (let k = 0; k < size; k++) {
    const [x, z] = start >= 0 ? scatter(s, start, 2.5) : place(k, size, 1.6, randRange(s, 0.5, 3.5));
    enlist(s, raid, men[k]!, x, z);
  }
  for (let k = 0; k < rams; k++) {
    const [x, z] = start >= 0 ? scatter(s, start, 1) : place(k, rams - 1, 4, 1);
    roll(s, raid, engines[k]!, x, z);
  }
  if (raid.tactics) planFrom(s, raid);
  raid.lord = lord;
  raid.seen = scoutsKnow(s);
  if (!o.siege) spotted(s, raid); // a siege: spawnSiege says it
  return raid;
}

/**
 * What a band after region r marches on: its outpost, or the main building. `near`: it comes out of the wild along its
 * path in. 7f: a band making for the main building itself (no outpost on the way) would walk half the valley to reach
 * it, so it does; 8c: a warlord's band always does, on its way from his stronghold; the wild's band for an outpost
 * comes in at the edge of the map. 8a: a siege is for the main building.
 */
function aimOf(s: SimState, r: number, siege: boolean, lord: LordId | ''): { target: number; near: boolean } {
  const out = siege || r < 0 ? -1 : s.regions[r]!.outpost;
  const target = out >= 0 && buildingById(s, out) ? out : (keepOf(s)?.id ?? -1);
  return { target, near: (out < 0 || !!lord) && target >= 0 };
}

/**
 * 28: where a band from side `c` comes out of the wild, and how many metres `more` it has to walk than one that starts
 * RAID_APPROACH tiles (SIEGE.approach for a siege) from the end of its path. It goes back along its path from there until
 * it's outside the town's land and walls and out of sight. If no such tile is on the path, it starts at the far end:
 * the map's edge or the stronghold's gate. Null if it has no way in.
 */
export function setOut(s: SimState, c: Side, siege: boolean, lord: LordId | ''): { t: number; more: number } | null {
  if (c.from < 0) return null;
  const { target, near } = aimOf(s, c.region, siege, lord);
  const f = target >= 0 ? raiderField(s, target, c.from) : null;
  if (!f) return null;
  const path = [c.from];
  for (let i = 0; i < GRID * 4 && distAt(f, path[path.length - 1]!) > 0; i++) {
    const n = nextAt(f, path[path.length - 1]!);
    if (n < 0) break;
    path.push(n);
  }
  const usual = Math.max(0, path.length - 1 - (siege ? SIEGE.approach : RAID_APPROACH));
  let k = near ? usual : 0;
  if (near) {
    for (const clear of [MARCH.clear, 0]) {
      for (k = usual; k > 0 && !outside(s, path[k]!, clear); k--);
      if (k > 0 || outside(s, path[0]!, clear)) break;
    }
  }
  let more = 0;
  for (let i = k; i < usual; i++) {
    const [a, b] = [path[i]!, path[i + 1]!];
    more += a % GRID !== b % GRID && Math.floor(a / GRID) !== Math.floor(b / GRID) ? TILE * Math.SQRT2 : TILE;
  }
  return { t: path[k]!, more };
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
    stepAlight(s, raid); // 31
    const band = men.get(raid.id) ?? [];
    if (!band.length && raid.men > 0) for (const u of rams.get(raid.id) ?? []) goHome(s, raid, u);
    if (raid.target >= 0 && !raid.leaving && !buildingById(s, raid.target)) {
      raid.leaving = true;
      emit(s, 'raidSpotted', 'The raiders have what they came for and turn back for the wild.');
    }
    stepBand(s, raid, band);
    if (!raid.seen && s.tick % 15 === 0 && band.some((u) => inSight(s, u, raid.lord === 'widow' ? BAND.sight * LORD.sight : BAND.sight))) {
      raid.seen = true;
      spotted(s, raid);
    }
    const look = s.tick % 15 === 0;
    if (!raid.near && (s.tick >= raid.due || (look && band.some((u) => s.buildings.some((b) => distToBuilding(b, u.x, u.z) < BAND.sight))))) raid.near = true; // 28
    for (const u of band) {
      if (!raid.leaving && u.dest !== -2) continue;
      const tx = Math.floor(u.x / TILE);
      const ty = Math.floor(u.z / TILE);
      const edge = tx <= 0 || ty <= 0 || tx >= GRID - 1 || ty >= GRID - 1;
      if (edge || (raid.tactics && look && !s.buildings.some((b) => distToBuilding(b, u.x, u.z) < BAND.gone))) goHome(s, raid, u);
    }
    if (raid.leaving) for (const u of rams.get(raid.id) ?? []) if (raid.tactics) goHome(s, raid, u);
    if (raid.alive <= 0) endRaid(s, raid);
  }
}

/** Off the map without being killed (sim.ts skips raid -2 in its count of the fallen). */
function goHome(s: SimState, raid: Raid, u: Unit): void {
  if (u.hp <= 0) return;
  gotAway(s, u); // 9
  gotHome(s, raid, u); // 29
  u.hp = 0;
  u.raid = -2;
  raid.alive--;
  if (u.kind !== 'ram') raid.fled++;
}

/** A band is seen within BAND.sight of a building or a soldier. */
function inSight(s: SimState, u: Unit, far: number): boolean {
  if (s.buildings.some((b) => distToBuilding(b, u.x, u.z) < far)) return true;
  return s.units.some((o) => (o.kind === 'soldier' || o.kind === 'general') && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 < far ** 2);
}

/** The last of a band has fallen or gone home. 7f: spoils of a beaten raid; 8: for the men killed, and none when it got its plunder. */
export function endRaid(s: SimState, raid: Raid): void {
  if (raid.done) return;
  raid.done = true;
  if (raid.lord && s.parley.broke === raid.lord) s.parley.broke = ''; // 9s: nobody saw him break it
  // 32: a siege with two camps is over when both are.
  const other = twinOf(s, raid);
  const half = !!other && !other.done;
  if (!half) s.stats.raidsSurvived++;
  s.ladders = s.ladders.filter((l) => l.raid !== raid.id);
  if (raid.great && !half && s.outcome === 'playing') {
    s.outcome = 'won';
    emit(s, 'won', 'The Great Siege is over and the keep still stands. You have won!');
  }
  const killed = raid.size - raid.fled;
  const got = killed <= 0 || (raid.fled > 0 && raid.leaving && !raid.broke);
  if (raid.lord && s.warlords.some((w) => w.id === raid.lord && !w.beaten)) speak(s, raid.lord, got ? 'won' : 'lost'); // 9s
  if (got) {
    emit(s, 'raidSurvived', half ? `The besiegers from the ${EDGES[raid.edge]!} are gone back into the wild. The others are still here.${haulWords(s, raid)}` : `The raiders are gone back into the wild.${haulWords(s, raid)}`);
    return;
  }
  const sp = raidSpoils(killed);
  const gold = addToStores(s, 'gold', sp.gold);
  const stone = addToStores(s, 'stone', sp.stone);
  const weapons = addToStores(s, 'weapons', sp.weapons);
  const how = raid.siege ? `${half ? `The camp to the ${EDGES[raid.edge]!} is beaten, the other still stands` : 'The siege is beaten'}: ${killed} down${raid.fled ? `, ${raid.fled} ran` : ''}.` : raid.fled ? `Raid beaten off: ${killed} down, ${raid.fled} ran.` : `Raid survived: all ${raid.size} raiders are down.`;
  emit(s, 'raidSurvived', `${how} Spoils: ${gold} gold${stone ? `, ${stone} stone` : ''}${weapons ? `, ${weapons} weapon${weapons > 1 ? 's' : ''}` : ''}.${haulWords(s, raid)}`);
}
