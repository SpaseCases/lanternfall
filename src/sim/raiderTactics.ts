// 8: how a raider band fights. It marches along its path field, gathers out of the towers' reach,
// then attacks: the axes split between the band's best way in, the gate and a weak stretch; slingers,
// archers and torch-bearers hang back from a closed wall; riders charge men in the open, or (some
// bands) ride for farms and workers. A band that has lost most of its men runs for the wild.
//
// raids.ts spawns a band and calls stepBand once a tick; bandBrain is a raider's input, or null when
// the plain march of units.ts (raiderBrain) will do.

import { BAND, CROWD, EDGES, FIRE, GRID, LORD, LORDS, RAIDER, RAIDERS, RIDER, SHOT, SIEGE, TILE, TOWER, DT, type RaiderRole } from './config.ts';
import { isNight } from './clock.ts';
import { chiefBrain, keepsBack } from './chiefs.ts';
import { soldiersOut, squadOf, typeOf } from './army.ts';
import { burns } from './fire.ts';
import { breakCost, buildingById, distAt, landBlocked, nextAt, raiderField, UNREACHABLE } from './field.ts';
import { NAMES } from './combat.ts';
import { buildingCentre, distToBuilding, keepOf, tileIndex, tileOfMetres } from './grid.ts';
import { isLit } from './lights.ts';
import { stepCamp } from './nightCamp.ts';
import { dealWith, sackWork, tieUp } from './plunder.ts';
import { randRange } from './rng.ts';
import { seatNow } from './seat.ts';
import { climberBrain, goTile, isDefence, planClimbs, startCamp, twinOf } from './siege.ts';
import { emit } from './state.ts';
import { riddenShare } from './tactics.ts';
import { regionAt } from './territory.ts';
import type { Building, Raid, SimState, Unit, UnitInput } from './types.ts';
import { IDLE, pushed, raiderBrain, towards } from './units.ts';
import { offGround, onTop } from './walks.ts';
import { isOpenGate } from './walls.ts';
import { rangeIn } from './weather.ts';

const ENTRY = new Set<Building['kind']>(['wall', 'gate']);
/** What riders burn and break when they pillage. */
const LOOT = new Set<Building['kind']>(['farm', 'woodcutter', 'forester', 'quarry', 'mine', 'storehouse', 'house', 'smelter', 'smithy', 'forge', 'coppersmith', 'mint', 'weaver', 'market', 'tradepost', 'builder', 'scoutpost', 'stable']);

export const isShooter = (r: RaiderRole | ''): boolean => r === 'sling' || r === 'bow' || r === 'firebow';
/** Raiders who can break a building down with what they carry. */
export const isMelee = (r: RaiderRole | ''): boolean => r === 'axe' || r === '';

const tileAt = (x: number, z: number): number => tileIndex(tileOfMetres(x), tileOfMetres(z));
const mid = (t: number): [number, number] => [((t % GRID) + 0.5) * TILE, (Math.floor(t / GRID) + 0.5) * TILE];

/** The tiles of a band's way from tile `from` to building `to`, that one's own left out. */
export function wayIn(s: SimState, from: number, to: number): number[] {
  const f = raiderField(s, to, from);
  const path = [from];
  if (!f) return path;
  for (let i = 0; i < GRID * 4 && distAt(f, path[path.length - 1]!) > 0; i++) {
    const n = nextAt(f, path[path.length - 1]!);
    if (n < 0) break;
    path.push(n);
  }
  return path;
}

/** Picks where a new band gathers: the last spot on its way in still BAND.clear from any wall or tower. No defences on the way: no gathering. 8a: a siege army always camps, out of every engine's range. */
export function planBand(s: SimState, raid: Raid, from: number): void {
  const t = campTile(s, from, raid.target, raid.siege > 0);
  if (t >= 0) [raid.gx, raid.gz] = mid(t);
}

/** Where a band from tile `from` on its way to building `target` would gather (planBand), or -1. */
export function campTile(s: SimState, from: number, target: number, siege: boolean): number {
  const walls = s.buildings.filter((b) => isDefence(b) || (siege && b.kind === 'keep'));
  if (!walls.length) return -1;
  const clear = siege ? SIEGE.clear : BAND.clear;
  let last = siege ? from : -1;
  for (const t of wayIn(s, from, target)) {
    const [x, z] = mid(t);
    if (walls.some((b) => distToBuilding(b, x, z) < clear)) return last;
    last = t;
  }
  return -1;
}

/** Never worth marching on: there's always more of them than of anything else. */
const NOT_WORTH = new Set<Building['kind']>(['wall', 'gate', 'lamp', 'keep']);

/**
 * 24: building `b` is gone. A band that was marching on it goes home only if it brought it down itself
 * (stepRaids sees to that); if the player took it down, or something else did before the band was there,
 * the band makes for the nearest building in the same region instead, or else for the main building.
 */
export function retarget(s: SimState, b: Building, byPlayer = false): void {
  if (!byPlayer) sackWork(s, b); // 29
  for (const raid of s.raids) {
    if (raid.done || raid.leaving || raid.target !== b.id) continue;
    const band = s.units.filter((u) => u.raid === raid.id && u.hp > 0);
    const first = band.find((u) => u.kind === 'raider');
    if (!first || (!byPlayer && band.some((u) => u.engine === 'catapult' || distToBuilding(b, u.x, u.z) < BAND.brought))) continue;
    const from = tileAt(first.x, first.z);
    const near = s.buildings
      .filter((o) => !NOT_WORTH.has(o.kind) && o.work <= 0 && raid.region >= 0 && regionAt(s, o.x, o.y) === raid.region)
      .map((o) => ({ o, d: distToBuilding(o, first.x, first.z) }))
      .sort((p, q) => p.d - q.d || p.o.id - q.o.id)
      .slice(0, 4)
      .find(({ o }) => { const f = raiderField(s, o.id, from); return f !== null && distAt(f, from) < UNREACHABLE; });
    const to = near?.o ?? keepOf(s);
    if (!to) continue;
    raid.target = to.id;
    raid.phase = 'march';
    raid.since = s.tick;
    raid.gx = raid.gz = raid.pillage = -1;
    raid.goals = [-1];
    for (const u of band) u.slot = 0;
    if (raid.tactics) planBand(s, raid, from);
    if (raid.seen) emit(s, 'raidSpotted', `The raiders make for ${to.kind === 'keep' ? `the ${seatNow(s)}` : lower(NAMES[to.kind])} instead!`, to);
  }
}
const lower = (t: string): string => t[0]!.toLowerCase() + t.slice(1);

/** The axes' ways in: the band's own (-1), then the nearest gate, then the weakest stretch, each apart from the others. */
function planEntries(s: SimState, raid: Raid, axes: number): number[] {
  // 8c: the Grey Widow's whole band goes for the weakest stretch on its side of the town.
  if (raid.lord && LORDS[raid.lord].weak && raid.gx >= 0) {
    let weak = -1;
    let least = Infinity;
    for (const b of s.buildings) {
      if (!ENTRY.has(b.kind) || isOpenGate(b)) continue;
      const d = distToBuilding(b, raid.gx, raid.gz);
      const score = b.hp + d * 1.5;
      if (d <= LORD.weakWithin && score < least) (least = score), (weak = b.id);
    }
    return [weak];
  }
  if (axes < BAND.split[0] || raid.gx < 0) return [-1];
  let entry: Building | null = null;
  for (const t of wayIn(s, tileAt(raid.gx, raid.gz), raid.target)) {
    const b = s.grid[t] ? buildingById(s, s.grid[t]!) : null;
    if (b && ENTRY.has(b.kind)) {
      entry = b;
      break;
    }
  }
  if (!entry) return [-1];
  const goals = [-1];
  const used = [buildingCentre(entry)];
  const far = Math.sqrt((used[0]!.x - raid.gx) ** 2 + (used[0]!.z - raid.gz) ** 2) + BAND.entries / 2;
  const pick = (kind: 'gate' | 'wall'): void => {
    let best: Building | null = null;
    let least = Infinity;
    for (const b of s.buildings) {
      if (b.kind !== kind) continue;
      const c = buildingCentre(b);
      const d = Math.sqrt((c.x - used[0]!.x) ** 2 + (c.z - used[0]!.z) ** 2);
      if (d > BAND.entries || used.some((u) => (u.x - c.x) ** 2 + (u.z - c.z) ** 2 < BAND.apart ** 2)) continue;
      if ((c.x - raid.gx) ** 2 + (c.z - raid.gz) ** 2 > far * far) continue; // round the back
      const score = kind === 'gate' ? d : b.hp + d * 2;
      if (score < least) (least = score), (best = b);
    }
    if (best) goals.push((best as Building).id), used.push(buildingCentre(best));
  };
  if (entry.kind !== 'gate') pick('gate');
  if (goals.length === 1 || axes >= BAND.split[1]) pick('wall');
  return goals;
}

/** What riders bent on plunder go for: the nearest work building or house they can ride up to, or -1. 8c: the Red Rider never breaks a wall for it. */
function pickLoot(s: SimState, raid: Raid, x: number, z: number): number {
  const walled = (id: number): boolean => wayIn(s, tileAt(x, z), id).some((t) => {
    const b = s.grid[t] ? buildingById(s, s.grid[t]!) : null;
    return b !== null && b.id !== id && ENTRY.has(b.kind) && !isOpenGate(b);
  });
  const near = s.buildings
    .filter((b) => LOOT.has(b.kind) && b.work <= 0)
    .map((b) => ({ b, d: distToBuilding(b, x, z) }))
    .sort((p, q) => p.d - q.d || p.b.id - q.b.id)
    .slice(0, 4);
  for (const { b, d } of near) {
    const f = raiderField(s, b.id, tileAt(x, z));
    // Tenths of a tile: a way through a wall costs far more than going round a little. (8c: less what
    // the building itself takes to break, which the field counts too: near ones were never picked.)
    if (f && distAt(f, tileAt(x, z)) - breakCost(b.pathHp, RAIDER) <= (d / TILE) * 16 + 80 && !(plunders(s, raid) && walled(b.id))) return b.id;
  }
  return -1;
}

/** Once a tick for a band out on the field: when it gathers, attacks, breaks or gives up. `men`: its living men (no rams). */
export function stepBand(s: SimState, raid: Raid, men: Unit[]): void {
  raid.melee = 0;
  for (const u of men) if (isMelee(u.role) && !keepsBack(s, u)) raid.melee++;
  if (!raid.tactics || raid.leaving || !men.length) return;
  if (raid.men >= 4 && men.length <= raid.men * (raid.great ? SIEGE.greatBreaks : raid.siege ? SIEGE.breaks : BAND.breaks)) {
    raid.leaving = raid.broke = true;
    const other = twinOf(s, raid); // 32
    emit(s, 'raidBroken', other && !other.done && !other.leaving ? `The camp to the ${EDGES[raid.edge]!} is broken, and its men run. The other fights on!` : raid.siege ? 'The siege is broken! The besiegers run.' : 'The raiders break and run!', men[0]);
    return;
  }
  if (raid.phase !== 'assault') {
    if (raid.gx < 0) return attack(s, raid, men);
    const r2 = gatherR(raid) ** 2 * 1.6;
    let there = 0;
    for (const u of men) if ((u.x - raid.gx) ** 2 + (u.z - raid.gz) ** 2 <= r2) there++;
    if (raid.phase === 'march') {
      if (there > 0) {
        raid.phase = 'gather';
        raid.since = s.tick;
        if (raid.siege) startCamp(s, raid);
      } else if (raid.siege && s.tick >= raid.until) attack(s, raid, men);
      return;
    }
    if (raid.siege) {
      if (s.tick >= raid.until) attack(s, raid, men);
      else stepCamp(s, raid, men); // 31
      return;
    }
    // 8c: the Hammer's engines go ahead; his men set off to arrive with them, unless they're being shot at.
    if (men.length === raid.men && s.tick - raid.since <= LORD.wait) {
      const engines = s.units.filter((u) => u.raid === raid.id && u.kind === 'ram' && u.hp > 0);
      const rams = engines.filter((u) => u.engine === 'ram');
      if (engines.length && !(rams.length ? rams.some((u) => atGate(s, u)) : engines.some((u) => u.node >= LORD.stones))) return;
    }
    // Shot at while they wait, they don't stand there.
    if (there >= men.length * BAND.ready || men.length < raid.men || s.tick - raid.since > BAND.wait) attack(s, raid, men);
    return;
  }
  if (s.tick % 15 !== 0) return;
  // A way in is open: everyone makes for it.
  if (raid.goals.length > 1 || raid.goals[0]! >= 0) {
    const t = buildingById(s, raid.target);
    if (raid.goals.some((g) => g >= 0 && !buildingById(s, g)) || (t && men.some((u) => distToBuilding(t, u.x, u.z) < 6))) raid.goals = [-1];
  }
  if (raid.pillage >= 0) {
    if (s.tick - raid.since > RIDER.loot) sendRidersHome(raid, men);
    else if (!buildingById(s, raid.pillage)) {
      const r = men.find((u) => u.role === 'rider');
      raid.pillage = r ? pickLoot(s, raid, r.x, r.z) : -1;
      if (raid.pillage < 0) sendRidersHome(raid, men);
      if (plunders(s, raid)) return plunder(s, raid);
    }
  }
  if (s.tick - raid.since > (raid.siege ? SIEGE.lasts : raid.lord ? LORDS[raid.lord].assault : BAND.assault)) {
    raid.leaving = true;
    if (twinOf(s, raid)?.leaving && !twinOf(s, raid)!.broke) return; // 32: said once for both camps
    emit(s, 'raidBroken', raid.siege ? 'The besiegers give up and break camp.' : 'The raiders give up and turn back for the wild.', men[0]);
  }
}

function sendRidersHome(raid: Raid, men: Unit[]): void {
  raid.pillage = -1;
  for (const u of men) if (u.role === 'rider') u.dest = -2;
}

function attack(s: SimState, raid: Raid, men: Unit[]): void {
  raid.phase = 'assault';
  raid.since = s.tick;
  raid.camp = null; // 31
  const axes = men.filter((u) => u.role === 'axe' && !keepsBack(s, u));
  raid.goals = planEntries(s, raid, axes.length);
  axes.forEach((u, k) => (u.slot = k % raid.goals.length));
  if (raid.siege) {
    planClimbs(s, raid, axes, s.units.filter((u) => u.raid === raid.id && u.engine === 'tower' && u.hp > 0 && u.timer === 0));
    // 32: both camps set off together, and it is said once.
    const other = twinOf(s, raid);
    if (!other || other.phase !== 'assault' || other.since !== s.tick) emit(s, 'siege', other && !other.done && !other.leaving ? 'The assault begins, from two sides!' : 'The assault begins!', men[0]);
  }
  const rider = men.find((u) => u.role === 'rider');
  if (rider && (randRange(s, 0, 1) < RIDER.pillage || (raid.lord && LORDS[raid.lord].pillage))) raid.pillage = pickLoot(s, raid, rider.x, rider.z);
  if (plunders(s, raid)) plunder(s, raid);
}

/** 8c: is this the Red Rider's own band, come for the town and not for an outpost? */
function plunders(s: SimState, raid: Raid): boolean {
  return !!raid.lord && LORDS[raid.lord].pillage && !raid.siege && (raid.target < 0 || buildingById(s, raid.target)?.kind === 'keep');
}

/** 8c: the Red Rider's whole band goes where his horsemen do; with all of it safe behind walls, he doesn't storm them. */
function plunder(s: SimState, raid: Raid): void {
  raid.goals = [raid.pillage];
  if (raid.pillage >= 0) return;
  raid.leaving = true;
  emit(s, 'raidBroken', `${raid.lord ? cap(LORDS[raid.lord].name) : 'The band'} finds nothing left to plunder outside your walls and rides off.`);
}
const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);

/** 8c: is this ram so near the walls that men setting off now arrive with it? */
const atGate = (s: SimState, u: Unit): boolean => s.buildings.some((b) => ENTRY.has(b.kind) && distToBuilding(b, u.x, u.z) < LORD.ramNear);

/** How wide a band stands where it gathers (m). */
const gatherR = (raid: Raid): number => 3 + Math.sqrt(raid.men) * 0.8;

/** Is the way still shut by a building within `tiles` steps on the band's way? */
function shut(s: SimState, u: Unit, raid: Raid, tiles: number): boolean {
  let t = tileAt(u.x, u.z);
  const f = raiderField(s, raid.target, t);
  if (!f) return false;
  for (let k = 0; k < tiles; k++) {
    t = nextAt(f, t);
    if (t < 0) return false;
    const b = s.grid[t] ? buildingById(s, s.grid[t]!) : null;
    if (b && !isOpenGate(b)) return true;
  }
  return false;
}

/** Can a man or horse go straight from a to b? */
export function openLine(s: SimState, ax: number, az: number, bx: number, bz: number): boolean {
  const land = landBlocked(s);
  const n = Math.ceil(Math.sqrt((bx - ax) ** 2 + (bz - az) ** 2));
  for (let i = 1; i < n; i++) {
    const t = tileAt(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
    if (land[t]) return false;
    if (s.grid[t] && !isOpenGate(buildingById(s, s.grid[t]!))) return false;
  }
  return true;
}

/** A band raider's input while his band is on the field; null: march on as raiderBrain does. */
export function bandBrain(s: SimState, u: Unit, raid: Raid, gen: Unit | null, px: number, pz: number): UnitInput | null {
  if (!raid.tactics || raid.leaving) return null;
  const rider = u.role === 'rider';
  if (raid.siege && raid.phase === 'gather') {
    // 8a: whoever rides out at the camp is shot at and ridden down.
    if (isShooter(u.role) && (u.dest >= 0 || (u.attackCd === 0 && (s.tick + u.id) % 10 === 0 && markOf(s, u, gen)))) return shooterBrain(s, u, raid, gen, px, pz);
    const m = rider ? prey(s, u) : null;
    if (m && (m.x - raid.gx) ** 2 + (m.z - raid.gz) ** 2 < 35 ** 2) return riderBrain(s, u, raid, px, pz);
  }
  if (raid.phase !== 'assault') {
    if (raid.gx >= 0 && (u.x - raid.gx) ** 2 + (u.z - raid.gz) ** 2 <= gatherR(raid) ** 2) return pushed(IDLE, px, pz);
    // The last stretch straight to it: a man at the band's edge has his own way in, past the gathering place.
    const near = raid.gx >= 0 && (u.x - raid.gx) ** 2 + (u.z - raid.gz) ** 2 < BAND.muster ** 2 && openLine(s, u.x, u.z, raid.gx, raid.gz);
    if (near) return slower(pushed(towards(u, raid.gx, raid.gz), px, pz), rider ? RAIDERS.axe.speed / RAIDERS.rider.speed : 1);
    // 8a: a siege army is hours in its camp: whoever's own way in goes past it walks to it, not on to the town.
    if (raid.siege && raid.gx >= 0) {
      const i = goTile(s, u, tileAt(raid.gx, raid.gz));
      return slower(pushed(i, px, pz), rider ? RAIDERS.axe.speed / RAIDERS.rider.speed : 1);
    }
    // Riders keep the band's pace.
    if (rider) return slower(raiderBrain(s, u, px, pz), RAIDERS.axe.speed / RAIDERS.rider.speed);
    // 28: on a long way in, the Hammer's men keep the pace of his engines, or they'd be here long before their hour.
    const pace = s.tick < raid.due ? Math.min(1, ...s.units.filter((e) => e.raid === raid.id && e.kind === 'ram' && e.hp > 0).map((e) => SIEGE.speed[e.engine || 'ram'] / RAIDER.speed)) : 1;
    return pace < 1 ? slower(raiderBrain(s, u, px, pz), pace) : null;
  }
  const back = chiefBrain(s, u, raid, px, pz); // 33 (34: before the riders: the Red Rider keeps back too)
  if (back) return back;
  if (rider) return riderBrain(s, u, raid, px, pz);
  if (isShooter(u.role)) return shooterBrain(s, u, raid, gen, px, pz);
  if (u.role === 'torch') return torchBrain(s, u, raid, px, pz);
  if (raid.siege && u.node >= 0) {
    const i = climberBrain(s, u, raid, px, pz);
    if (i) return i;
  }
  const goal = raid.goals[u.slot] ?? -1;
  const b = goal >= 0 ? buildingById(s, goal) : null;
  return b && !isOpenGate(b) ? raiderBrain(s, u, px, pz, goal) : null;
}

const slower = (i: UnitInput, k: number): UnitInput => ({ mx: i.mx * k, mz: i.mz * k, attack: i.attack });

/** Hold short of a closed wall; with no axes left to open it he goes in himself. */
function hangBack(s: SimState, u: Unit, raid: Raid, px: number, pz: number): UnitInput {
  const tiles = RAIDERS[u.role as RaiderRole].hold;
  return raid.melee > 0 && shut(s, u, raid, tiles) ? pushed(IDLE, px, pz) : raiderBrain(s, u, px, pz);
}

// ---- Slingers and archers ----

/** The man a shooter picks: the nearest in range he can see. Men up top show over the parapet; on the ground a building in between hides them. */
function markOf(s: SimState, u: Unit, gen: Unit | null): Unit | null {
  const night = isNight(s.tick);
  const range = RAIDERS[u.role as RaiderRole].range * rangeIn(s); // 9h: a storm
  let best: Unit | null = null;
  let bd = range * range;
  const look = (m: Unit): void => {
    if (m.hp <= 0 || (offGround(m) && !onTop(m))) return;
    const d = (m.x - u.x) ** 2 + (m.z - u.z) ** 2;
    if (d >= bd || (night && d > (range * SHOT.dark) ** 2 && !isLit(s, m.x, m.z))) return;
    if (!offGround(m) && !clearShot(s, u, m)) return;
    bd = d;
    best = m;
  };
  for (const m of soldiersOut()) look(m);
  if (gen) look(gen);
  for (const m of s.units) if (m.kind === 'villager' && onTop(m)) look(m); // engine crews
  return best;
}

function clearShot(s: SimState, a: Unit, b: Unit): boolean {
  const n = Math.ceil(Math.sqrt((b.x - a.x) ** 2 + (b.z - a.z) ** 2));
  for (let i = 1; i < n; i++) if (s.grid[tileAt(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)]) return false;
  return true;
}

/** The nearest building within r m that burns and isn't alight, or null. */
function tinder(s: SimState, x: number, z: number, r: number): Building | null {
  let best: Building | null = null;
  let bd = r;
  for (const b of s.buildings) {
    if (b.fire > 0 || b.work > 0) continue;
    const d = distToBuilding(b, x, z);
    if (d < bd && burns(s, b) > FIRE.damp) (bd = d), (best = b);
  }
  return best;
}

/** Looses a fire arrow or throws a torch at a building. */
function throwAt(s: SimState, u: Unit, b: Building, by: 'fire' | 'torch'): void {
  const c = buildingCentre(b);
  s.arrows.push({ id: s.nextId++, x: u.x, y: 1.7, z: u.z, target: -1, ttl: 300, dmg: 0, by, tx: c.x, tz: c.z });
}

/** 8c: with no raid he guards a stronghold: he shoots whoever he can reach, and null leaves him to its brain. */
export function shooterBrain(s: SimState, u: Unit, raid: Raid, gen: Unit | null, px: number, pz: number): UnitInput;
export function shooterBrain(s: SimState, u: Unit, raid: null, gen: Unit | null, px: number, pz: number): UnitInput | null;
export function shooterBrain(s: SimState, u: Unit, raid: Raid | null, gen: Unit | null, px: number, pz: number): UnitInput | null {
  const def = RAIDERS[u.role as RaiderRole];
  // Give ground to a soldier on foot who comes close.
  let near: Unit | null = null;
  let nd = SHOT.back ** 2;
  for (const m of soldiersOut()) {
    if (m.hp <= 0 || offGround(m)) continue;
    const d = (m.x - u.x) ** 2 + (m.z - u.z) ** 2;
    if (d < nd) (nd = d), (near = m);
  }
  if (near && clearShot(s, u, near)) {
    const d = Math.sqrt(nd) || 1;
    return pushed({ mx: (u.x - near.x) / d, mz: (u.z - near.z) / d, attack: -1 }, px, pz);
  }
  if (u.attackCd === 0) {
    const roof = u.role === 'firebow' ? tinder(s, u.x, u.z, def.range * rangeIn(s)) : null;
    if (roof) {
      throwAt(s, u, roof, 'fire');
      u.attackCd = def.reload;
      u.dest = 0;
      return pushed(IDLE, px, pz);
    }
    const m = markOf(s, u, gen);
    u.dest = m ? m.id : -1;
    if (m) {
      const hit = randRange(s, 0, 1) < (onTop(m) ? SHOT.hit.cover : SHOT.hit.open);
      s.arrows.push({ id: s.nextId++, x: u.x, y: 1.6, z: u.z, target: m.id, ttl: Math.ceil((def.range * 2) / SHOT.speed / DT), dmg: hit ? def.shot : 0, by: u.role === 'sling' ? 'stone' : 'arrow' });
      u.attackCd = def.reload;
    }
  }
  if (u.dest >= 0) return pushed(IDLE, px, pz); // reloading, his mark still there
  if (!raid) return null;
  return hangBack(s, u, raid, px, pz);
}

// ---- Torch-bearers ----

function torchBrain(s: SimState, u: Unit, raid: Raid, px: number, pz: number): UnitInput {
  if (u.attackCd === 0 && (s.tick + u.id) % 10 === 0) {
    const b = tinder(s, u.x, u.z, SHOT.throwR);
    if (b) {
      throwAt(s, u, b, 'torch');
      u.attackCd = RAIDERS.torch.reload;
    }
  }
  return hangBack(s, u, raid, px, pz);
}

// ---- Riders ----

/** A man out in the open a rider can ride straight at: archers first, pikemen last. */
function prey(s: SimState, u: Unit): Unit | null {
  const taken = new Set<number>();
  for (const o of s.units) if (o.role === 'rider' && o.id !== u.id && o.hp > 0) taken.add(o.dest);
  let best: Unit | null = null;
  let least = Infinity;
  for (const m of soldiersOut()) {
    if (m.hp <= 0 || offGround(m)) continue;
    const d = Math.sqrt((m.x - u.x) ** 2 + (m.z - u.z) ** 2);
    if (d > RIDER.see) continue;
    const type = typeOf(m);
    const score = d * (type === 'archer' ? 0.6 : type === 'pike' ? 2 : 1) + (taken.has(m.id) ? 12 : 0);
    if (score < least && openLine(s, u.x, u.z, m.x, m.z)) (least = score), (best = m);
  }
  return best;
}

function riderBrain(s: SimState, u: Unit, raid: Raid, px: number, pz: number): UnitInput {
  if (u.dest === -2) return raiderBrain(s, u, px, pz, -2);
  if (u.node > 0) {
    // Off again after a blow, back toward his band's gathering place (or just away), for another run-up.
    u.node--;
    if (raid.gx >= 0 && (u.x - raid.gx) ** 2 + (u.z - raid.gz) ** 2 > 16) return pushed(towards(u, raid.gx, raid.gz), px, pz);
    const from = raid.gx < 0 ? soldiersOut().find((o) => o.id === u.dest) : undefined;
    if (from) return pushed(towards(u, u.x * 2 - from.x, u.z * 2 - from.z), px, pz);
    u.node = 0;
  }
  if (raid.pillage >= 0) return pillage(s, u, raid, px, pz);
  let m = u.dest > 0 ? (soldiersOut().find((o) => o.id === u.dest && o.hp > 0 && !offGround(o)) ?? null) : null;
  if ((s.tick + u.id) % 10 === 0) {
    if (m && !openLine(s, u.x, u.z, m.x, m.z)) m = null;
    m ??= prey(s, u);
  }
  u.dest = m ? m.id : -1;
  if (m) return ride(u, m, typeOf(m) !== 'pike', px, pz);
  u.plant = 0;
  return hangBack(s, u, raid, px, pz);
}

/** At the gallop toward a man, and a blow when he's in reach. */
function ride(u: Unit, m: Unit, charge: boolean, px: number, pz: number): UnitInput {
  const d = Math.sqrt((m.x - u.x) ** 2 + (m.z - u.z) ** 2);
  if (d > RIDER.reach) {
    u.plant = Math.max(0, u.plant) + 1;
    return pushed(towards(u, m.x, m.z), px * 0.3, pz * 0.3);
  }
  if (u.attackCd === 0) {
    // 9v: braced pikemen keep him off.
    m.hp -= (charge && u.plant >= RIDER.runUp ? RIDER.charge : RAIDERS.rider.damage) * riddenShare(squadOf(m));
    u.attackCd = RIDER.cooldown;
    u.node = RIDER.wheel;
    u.plant = 0;
  }
  return pushed(IDLE, px * CROWD.pushWhileAttacking, pz * CROWD.pushWhileAttacking);
}

/** Plunder: the workers caught outside (29: he cuts down the men and ties up the women), then a torch on the roof and blows till it falls. */
function pillage(s: SimState, u: Unit, raid: Raid, px: number, pz: number): UnitInput {
  let v: Unit | null = null;
  let bd = RIDER.chase ** 2;
  for (const m of s.units) {
    if (m.kind !== 'villager') continue;
    const d = (m.x - u.x) ** 2 + (m.z - u.z) ** 2;
    if (d < bd && dealWith(s, raid, u, m) && openLine(s, u.x, u.z, m.x, m.z)) (bd = d), (v = m);
  }
  if (v) {
    if (dealWith(s, raid, u, v) === 'tie' && bd <= RIDER.reach ** 2) {
      tieUp(s, raid, u, v);
      return pushed(IDLE, px, pz);
    }
    const was = v.hp;
    const input = ride(u, v, true, px, pz);
    if (was > 0 && v.hp <= 0) emit(s, 'villagerKilled', 'Raiders on horseback cut down a villager.', v);
    return input;
  }
  u.plant = 0;
  const b = buildingById(s, raid.pillage);
  if (b && b.fire === 0 && u.attackCd === 0 && distToBuilding(b, u.x, u.z) < SHOT.throwR && burns(s, b) > FIRE.damp) {
    throwAt(s, u, b, 'torch');
    u.attackCd = RIDER.cooldown;
  }
  return raiderBrain(s, u, px, pz, raid.pillage);
}

/** How fast raiders' shots fly (m/s). */
export const shotSpeed = (by: 'stone' | 'arrow' | 'fire' | 'torch' | undefined): number => (!by ? TOWER.arrowSpeed : by === 'torch' ? SHOT.torchSpeed : SHOT.speed);
