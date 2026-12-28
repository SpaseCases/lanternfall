// 33: the warlords in person. Each stands by the fire of his stronghold, leads one raid a year from the second on, and his
// own men in the Great Siege. In a fight he keeps behind his men with two guards until half of them are down, and shots
// hurt him less. Put down, part of his band runs. If the general had a hand in it he's yours: ransom him, free him for a
// truce, or keep him in the dungeon (from the manor on) till he breaks out. Else his men drag him home, and he's laid up a while.
// Only his stronghold's fall ends him (warlords.ts holdFell).
//
// `Warlord.at` says where he is; his body is an ordinary raider, `Warlord.unit`. raids.ts puts him in a band, sim.ts calls
// chiefDown when he falls and stepChiefs once a tick, raiderTactics.ts asks chiefBrain. Pure: no DOM, no clock.

import { CHIEF, DUEL, LORDS, PARLEY, TILE, type LordId, type RaiderRole } from './config.ts';
import { buildingById } from './field.ts';
import { buildingCentre, keepOf } from './grid.ts';
import { holdIn } from './holds.ts';
import { openLine } from './raiderTactics.ts';
import { hash2 } from './rng.ts';
import { addRaider, emit } from './state.ts';
import { addToStores } from './stores.ts';
import type { Raid, SimState, Unit, UnitInput, Warlord } from './types.ts';
import { IDLE, pushed, raiderBrain, towards } from './units.ts';
import { valleyFor } from './valley.ts';
import { callOff } from './warlords.ts';
import { offGround } from './walks.ts';
import { lordStory } from './story.ts';

const cap = (w: string): string => w[0]!.toUpperCase() + w.slice(1);
const him = (id: LordId): string => (LORDS[id].their === 'her' ? 'her' : 'him');
const he = (id: LordId): string => (LORDS[id].their === 'her' ? 'she' : 'he');
const living = (s: SimState, id: number): Unit | undefined => (id < 0 ? undefined : s.units.find((u) => u.id === id && u.hp > 0));

/** The warlord this unit is, or undefined. */
export const chiefOf = (s: SimState, u: Unit): Warlord | undefined => (u.kind === 'raider' ? s.warlords.find((w) => w.unit === u.id) : undefined);
/** Is he a warlord in a band, or one of his two guards? They take nothing, carry nobody and climb nothing. */
export const keepsBack = (s: SimState, u: Unit): boolean => s.warlords.some((w) => w.at === 'raid' && w.unit >= 0 && (w.unit === u.id || w.guards.includes(u.id)));
/** The general has struck this raider: if it's a warlord, he may be the general's when he goes down. */
export function struckBy(s: SimState, u: Unit): void {
  const w = chiefOf(s, u);
  if (w) w.struck = s.tick;
}
/** The part of a shot's damage he takes: less than other raiders if he's a warlord. */
export const shotTakes = (s: SimState, u: Unit): number => (chiefOf(s, u) ? CHIEF.shot : 1);
/** The warlords the town holds. */
export const prisoners = (s: SimState): Warlord[] => s.warlords.filter((w) => w.at === 'held' && !w.beaten);
/** Is there a dungeon to keep one in: the main building is a manor or a keep. */
export const hasDungeon = (s: SimState): boolean => (keepOf(s)?.grade ?? 0) >= CHIEF.grade;

// ---- Riding out ----

/** Does he lead his band himself: one raid a year, and his men in the Great Siege? Not as the last man of his stronghold: it would stand empty. */
export function leads(s: SimState, id: LordId, year: number, siege = false): boolean {
  const w = s.warlords.find((o) => o.id === id);
  if (!w || w.beaten || w.at !== 'home' || (!siege && (year < CHIEF.year || w.led >= year))) return false;
  return s.units.some((u) => u.camp === w.region && u.id !== w.unit && u.hp > 0);
}

/** He's in the band as unit u: no longer by his fire. */
export function rideOut(s: SimState, id: LordId, u: Unit): void {
  const w = s.warlords.find((o) => o.id === id)!;
  s.units = s.units.filter((o) => o.id !== w.unit);
  w.unit = u.id;
  w.guards = [];
  w.at = 'raid';
  w.struck = -1;
  u.hp = CHIEF.hp;
  if (id === 'rider') u.role = 'rider'; // 34
}

/** A man of his band joins him: the first axes are his guards. */
export function standGuard(s: SimState, id: LordId, u: Unit, role: RaiderRole): void {
  const w = s.warlords.find((o) => o.id === id);
  if (w?.at === 'raid' && role === 'axe' && w.unit >= 0 && w.guards.length < CHIEF.guards) w.guards.push(u.id);
}

/**
 * His input, or a guard's, once the band attacks; null: he fights like any other man (sim.ts has already seen to
 * whoever is in arm's reach). He stays `behind` his men till `joins` of the band is left, his guards beside him.
 */
export function chiefBrain(s: SimState, u: Unit, raid: Raid, px: number, pz: number): UnitInput | null {
  const w = s.warlords.find((o) => o.unit >= 0 && (o.unit === u.id || o.guards.includes(u.id)));
  if (!w || w.at !== 'raid') return null;
  const t = buildingById(s, raid.target) ?? keepOf(s);
  if (!t) return null;
  const c = buildingCentre(t);
  const off = (o: Unit): number => Math.sqrt((o.x - c.x) ** 2 + (o.z - c.z) ** 2);
  let n = 0;
  let sum = 0;
  for (const o of s.units) if (o.raid === raid.id && o.kind === 'raider' && o.hp > 0 && o.dest !== -2 && !keepsBack(s, o)) n++, (sum += off(o));
  if (n <= raid.men * CHIEF.joins) return null;
  if (w.unit !== u.id) {
    const lord = living(s, w.unit);
    if (!lord) return null;
    if ((lord.x - u.x) ** 2 + (lord.z - u.z) ** 2 <= CHIEF.near ** 2) return pushed(IDLE, px, pz);
    return openLine(s, u.x, u.z, lord.x, lord.z) ? pushed(towards(u, lord.x, lord.z), px, pz) : raiderBrain(s, u, px, pz);
  }
  return off(u) < sum / n + CHIEF.behind ? pushed(IDLE, px, pz) : raiderBrain(s, u, px, pz);
}

// ---- Put down ----

/** Part of the band he led has seen enough and goes home. */
function someRun(s: SimState, raid: Raid): number {
  const men = s.units.filter((u) => u.raid === raid.id && u.kind === 'raider' && u.hp > 0 && u.dest !== -2 && !offGround(u));
  const run = men.sort((a, b) => hash2(a.id, 3301) - hash2(b.id, 3301) || a.id - b.id).slice(0, Math.floor(men.length * CHIEF.runs));
  for (const u of run) (u.dest = -2), (u.prey = u.job = -1);
  return run.length;
}

/** A raider is down (sim.ts). True if it was a warlord who lives on: no body is left, and he isn't counted as slain. */
export function chiefDown(s: SimState, u: Unit): boolean {
  const w = chiefOf(s, u);
  if (!w) return false;
  const raid = s.raids.find((r) => r.id === u.raid && !r.done);
  w.unit = -1;
  w.guards = [];
  const n = raid && !raid.leaving ? someRun(s, raid) : 0;
  const ran = n ? ` ${n} of ${LORDS[w.id].their} men run${n === 1 ? 's' : ''}.` : '';
  if (w.beaten) {
    emit(s, 'lordDown', `${cap(LORDS[w.id].name)} is dead.${ran}`, u);
    return false;
  }
  // The last man of his stronghold: it falls with him, and that is the end of him (holdFell).
  if (u.camp >= 0 && !s.units.some((o) => o.camp === u.camp && o.hp > 0)) {
    w.at = 'home';
    return false;
  }
  if (w.struck >= 0 && s.tick - w.struck <= CHIEF.claim) {
    seize(s, w);
    emit(s, 'lordTaken', `The general has put ${LORDS[w.id].name} down, and ${he(w.id)} is yours!${ran} ${w.dungeon ? `${cap(he(w.id))} goes down to the dungeon: hold ${him(w.id)} there, take a ransom, or free ${him(w.id)} for a truce.` : `Without a manor you have no dungeon: take a ransom or free ${him(w.id)} for a truce within a day, or ${he(w.id)} slips away.`}`, u);
    return true;
  }
  w.at = 'hurt';
  w.until = s.tick + CHIEF.hurt;
  emit(s, 'lordDown', `${cap(LORDS[w.id].name)} is down! ${cap(LORDS[w.id].their)} men drag ${him(w.id)} away, alive.${ran}`, u);
  return true;
}

/** He is the town's: nothing of his is on its way, and no truce or parley of his stands. */
function seize(s: SimState, w: Warlord): void {
  w.at = 'held';
  w.struck = -1;
  w.dungeon = hasDungeon(s);
  w.since = s.tick;
  const told = lordStory(s, w.id); // 35
  told.taken++;
  told.at = s.tick;
  w.signs = 0;
  w.until = s.tick + (w.dungeon ? CHIEF.held[0] + Math.round(CHIEF.held[1] * hash2(s.seed + s.tick, 3300)) : CHIEF.tied);
  s.parley.truces = s.parley.truces.filter((t) => t.lord !== w.id);
  if (s.parley.card?.lord === w.id) s.parley.card = null;
  callOff(s, w.id);
}

// ---- Yours ----

/** Why he can't be ransomed or freed now, or null. */
export function prisonerProblem(s: SimState, id: LordId): string | null {
  if (!prisoners(s).some((w) => w.id === id)) return `You don't hold ${LORDS[id].name}.`;
  return s.raids.some((r) => !r.done) ? 'Nobody can come for a prisoner until the raid is over.' : null;
}

/** The 'lordRansom' command: gold for him, and he's back by his fire. */
export function ransomLord(s: SimState, id: LordId): void {
  const why = prisonerProblem(s, id);
  if (why) return emit(s, 'denied', why);
  letGo(s, id);
  lordStory(s, id).ransomed++;
  emit(s, 'lordFreed', `${cap(LORDS[id].name)} is ransomed for ${addToStores(s, 'gold', CHIEF.gold)} gold, and goes home.`);
}

/** The chance, each time, that he breaks the truce he was freed for. */
export const freedRisk = (id: LordId): number => PARLEY.breaks[id] * CHIEF.risk;

/** The 'lordFree' command: he goes home on his word to keep his next raids there. */
export function freeLord(s: SimState, id: LordId): void {
  const why = prisonerProblem(s, id);
  if (why) return emit(s, 'denied', why);
  letGo(s, id);
  lordStory(s, id).freed++;
  s.parley.truces.push({ lord: id, raids: PARLEY.raids, risk: freedRisk(id) });
  emit(s, 'lordFreed', `${cap(LORDS[id].name)} goes free, and gives ${LORDS[id].their} word: a truce for ${LORDS[id].their} next ${PARLEY.raids} raids.`);
}

function letGo(s: SimState, id: LordId): Warlord {
  const w = s.warlords.find((o) => o.id === id)!;
  w.at = 'home';
  w.signs = 0;
  return w;
}

/** Once a tick: whoever left the field alive is home again, the hurt mend, a prisoner works his way out. */
export function stepChiefs(s: SimState): void {
  for (const w of s.warlords) {
    if (w.id === 'rider' && w.at === 'raid') unhorse(s, w);
    if (w.at === 'held' && !w.beaten) stepHeld(s, w);
    if (w.at === 'hurt' && s.tick >= w.until) w.at = 'home';
    if (s.tick % CHIEF.look !== 0 || (w.at !== 'home' && w.at !== 'raid') || living(s, w.unit)) continue;
    w.at = 'home';
    w.unit = -1;
    w.guards = [];
    const h = w.beaten || s.regions[w.region]?.camp !== 'held' ? null : holdIn(valleyFor(s.seed), w.region);
    if (!h) continue;
    const u = addRaider(s, (h.x + 0.5) * TILE + CHIEF.fire, (h.y + 0.5) * TILE, CHIEF.hp, -1, 'raider', 'axe');
    u.camp = w.region;
    w.unit = u.id;
    w.struck = -1;
  }
}

/** 34: hurt enough, the Red Rider is thrown, and fights on foot from then on. */
function unhorse(s: SimState, w: Warlord): void {
  const u = living(s, w.unit);
  if (u?.role !== 'rider' || u.hp > CHIEF.hp * DUEL.thrown) return;
  u.role = 'axe';
  u.dest = u.dest === -2 ? -2 : -1;
  u.node = u.plant = -1;
  u.timer = -DUEL.down;
  w.blow = '';
  emit(s, 'lordThrown', `${cap(LORDS[w.id].name)} is thrown from ${LORDS[w.id].their} horse!`, u);
}

function stepHeld(s: SimState, w: Warlord): void {
  const name = LORDS[w.id].name;
  if (w.dungeon && w.signs === 0 && s.tick >= w.since + CHIEF.sign) {
    w.signs = 1;
    emit(s, 'lordSign', `A guard found fresh scratches round a bar in the dungeon. ${cap(name)} is working on a way out.`);
  } else if (w.dungeon && w.signs === 1 && s.tick >= w.until - CHIEF.last) {
    w.signs = 2;
    emit(s, 'lordSign', `The bars in ${name}'s cell are loose. Ransom or free ${him(w.id)} within a day, or ${he(w.id)} is gone.`);
  }
  if (s.tick < w.until || s.raids.some((r) => !r.done)) return;
  letGo(s, w.id);
  lordStory(s, w.id).escaped++;
  if (w.dungeon) w.angry = true;
  emit(s, 'lordEscaped', w.dungeon ? `${cap(name)} has broken out of the dungeon! ${cap(LORDS[w.id].their)} next raid will be a bigger one.` : `${cap(name)} has slipped ${LORDS[w.id].their} ropes and is gone.`);
}
