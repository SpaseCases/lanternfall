// 29: plunder and captives. Raiders who meet villagers in the open kill the men and tie up the women (owner,
// 2026-12-28), at most PLUNDER.people a raid; past that they let a woman go. She sits where she was caught till the
// band leaves, and the man who tied her comes back and leads her off. A band that has what it came for, or gives up,
// also grabs what it can on its way out: a man who gets to a storehouse shoulders a sack. A band that breaks takes
// nothing (owner). Kill the man and it is yours again: a sack lies where he fell till a villager brings it in, a
// captive runs home; one still tied up is also freed by the general or a soldier who gets to her. What gets away
// waits at a named camp till that camp falls, and people can be bought back.
//
// Goods and people are counted once, wherever they are: in the stores, on a man's back, on the ground, in a
// camp. A captive is out of `s.units` (no food, no work, no part in the town's mood) and keeps their bed.
//
// sim.ts asks catchBrain for a man in the fight, grabBrain for one going home, and calls stepPlunder; raids.ts calls gotHome and endHaul,
// raiderTactics.ts sackWork, territory.ts freeHoard, economy.ts pickSack and takeSack. No DOM, no clock.

import { bodyOf, villagerName } from '../data/villagers.ts';
import { raiderVsSoldier } from './army.ts';
import { captorsOf, ransomPrice } from './capture.ts';
import { hourOf } from './clock.ts';
import { keepsBack } from './chiefs.ts';
import { DT, DUSK_HOUR, DAY_TICKS, JOBS, PLUNDER, PRICES, START, TILE, TRADABLES, VILLAGER, type JobKind, type Resource, type Tradable } from './config.ts';
import { homeFor, villagerCount } from './economy.ts';
import { buildingById, nextAt, tileField } from './field.ts';
import { distToBuilding, findBuilding, keepOf, tileIndex, tileOfMetres } from './grid.ts';
import { indoors } from './home.ts';
import { eat, foodOf, GOOD_WORD } from './larder.ts';
import { clearOf } from './logs.ts';
import { openLine, wayIn } from './raiderTactics.ts';
import { goTile, twinOf } from './siege.ts';
import { emit } from './state.ts';
import { addToStores, full, heldIn, stock, takeRecipe } from './stores.ts';
import { regionAt } from './territory.ts';
import type { Building, Captive, Haul, Raid, Sack, SimState, Unit, UnitInput } from './types.ts';
import { IDLE, moveBy, pushed, raiderBrain, towards } from './units.ts';
import { valleyFor } from './valley.ts';
import { offGround } from './walks.ts';
import { isOpenGate } from './walls.ts';
import { toll } from './story.ts';

const apart = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
const tileAt = (x: number, z: number): number => tileIndex(tileOfMetres(x), tileOfMetres(z));

/** "40 wheat, 10 iron and Anna", or ''. */
export function listed(goods: Partial<Record<Resource, number>>, people: readonly Captive[] = []): string {
  const words = [...Object.entries(goods).filter(([, n]) => n! > 0).map(([r, n]) => `${n} ${GOOD_WORD[r as Resource]}`), ...people.map((c) => villagerName(c.u.id))];
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]!}` : (words[0] ?? '');
}

// ---- What a band has taken ----

/** A band's tally, begun the first time it takes something: what the town had then. A siege's two camps share one count. */
function haulOf(s: SimState, raid: Raid): Haul {
  if (raid.haul) return raid.haul;
  const other = twinOf(s, raid)?.haul;
  const had: Haul['had'] = {};
  for (const r of TRADABLES) if (s[r] > 0) had[r] = s[r];
  return (raid.haul = { until: -1, had: other ? { ...other.had } : had, took: {}, people: 0, region: -2, home: {}, gone: [], fell: false });
}
const both = (s: SimState, raid: Raid, of: (h: Haul) => number): number => {
  const other = twinOf(s, raid);
  return (raid.haul ? of(raid.haul) : 0) + (other?.haul ? of(other.haul) : 0);
};

/** How much of a good the band may still take: never more than PLUNDER.share of what there was. */
const left = (s: SimState, raid: Raid, r: Tradable): number => Math.min(s[r], Math.floor((raid.haul!.had[r] ?? 0) * PLUNDER.share) - both(s, raid, (h) => h.took[r] ?? 0));

/** Fills a man's sack with one good, out of the stores. */
function shoulder(s: SimState, raid: Raid, u: Unit, r: Tradable, n: number): void {
  const h = haulOf(s, raid);
  if (!both(s, raid, (o) => Object.keys(o.took).length)) emit(s, 'plundered', 'The raiders are carrying off your stores! Bring down a man with a sack and it is yours again.', u);
  s[r] -= n;
  h.took[r] = (h.took[r] ?? 0) + n;
  u.carryRes = r;
  u.carry = n;
}

/** What he takes from storehouse b: a good few have taken yet, and of those the one worth most in all. null: nothing worth it. */
function pickGood(s: SimState, raid: Raid, b: Building): { r: Tradable; n: number } | null {
  let best: { r: Tradable; n: number } | null = null;
  let bt = Infinity;
  let bw = 0;
  for (const r of TRADABLES) {
    const n = Math.min(PLUNDER.sack, heldIn(s, b, r), left(s, raid, r));
    if (n < PLUNDER.least) continue;
    const t = both(s, raid, (h) => h.took[r] ?? 0);
    const w = heldIn(s, b, r) * PRICES.goods[r][0];
    if (t < bt || (t === bt && w > bw)) (best = { r, n }), (bt = t), (bw = w);
  }
  return best;
}

/**
 * A workplace that a band's riders (or the Red Rider's men) were after has come down, `b`: the men beside it take what it
 * makes. A storehouse is a storehouse. They fight on with it, and drop it if they break.
 */
export function sackWork(s: SimState, b: Building): void {
  for (const raid of s.raids) {
    if (raid.done || raid.broke || raid.pillage !== b.id || b.work > 0) continue;
    haulOf(s, raid);
    let men = 0;
    for (const u of s.units) {
      if (men >= PLUNDER.work) break;
      if (u.kind !== 'raider' || u.raid !== raid.id || u.hp <= 0 || laden(s, u) || distToBuilding(b, u.x, u.z) > PLUNDER.beside) continue;
      const made: readonly Resource[] = b.kind === 'farm' ? ['wheat', 'veg', 'barley', 'flax'] : b.kind in JOBS ? [JOBS[b.kind as JobKind].res] : [];
      const r = TRADABLES.filter((o) => made.includes(o)).sort((p, q) => s[q] - s[p])[0];
      const n = r ? Math.min(PLUNDER.sack, left(s, raid, r)) : 0;
      if (!r || n < PLUNDER.least) break;
      shoulder(s, raid, u, r, n);
      men++;
    }
  }
}

// ---- On the way out ----

/** Whom this raider has tied up or leads. */
const captiveOf = (s: SimState, u: Unit): Captive | undefined => s.plunder.captives.find((c) => c.by === u.id);
/** Has this raider his hands full? */
export const laden = (s: SimState, u: Unit): boolean => u.carry > 0 || captiveOf(s, u) !== undefined;
/** Has he somebody on the rope, going at their pace? */
export const leads = (s: SimState, u: Unit): boolean => captiveOf(s, u)?.tied === 0;
/** Is this raider after a villager (he runs then)? */
export const chasing = (u: Unit): boolean => u.kind === 'raider' && u.prey >= 0;

/** The nearest storehouse worth it that he can walk into, or -1. */
function pickStore(s: SimState, raid: Raid, u: Unit): number {
  const near = s.buildings
    .filter((b) => (b.kind === 'storehouse' || b.kind === 'granary') && b.work <= 0 && distToBuilding(b, u.x, u.z) <= PLUNDER.reach)
    .sort((p, q) => distToBuilding(p, u.x, u.z) - distToBuilding(q, u.x, u.z) || p.id - q.id);
  for (const b of near) {
    if (!pickGood(s, raid, b)) continue;
    const shut = wayIn(s, tileAt(u.x, u.z), b.id).some((t) => {
      const o = s.grid[t] ? buildingById(s, s.grid[t]!) : null;
      return o !== null && o.id !== b.id && !isOpenGate(o);
    });
    if (!shut) return b.id;
  }
  return -1;
}

/** What this raider does with villager v if he gets to them: a man he cuts down, a woman he ties up while the raid may take one more; null: he leaves them be. */
export function dealWith(s: SimState, raid: Raid, u: Unit, v: Unit): 'kill' | 'tie' | null {
  if (v.kind !== 'villager' || v.hp <= 0 || indoors(v) || offGround(v)) return null;
  // Never on foot after a town's first folk; riders did cut them down before 29.
  const few = villagerCount(s) <= START.villagers;
  if (!bodyOf(v.id).woman) return few && u.role !== 'rider' ? null : 'kill';
  return few || laden(s, u) || both(s, raid, (h) => h.people) >= PLUNDER.people ? null : 'tie';
}

/** The nearest villager in the open he goes after, or -1: a man within PLUNDER.meet, a woman within `far`. */
function pickPerson(s: SimState, raid: Raid, u: Unit, far: number): number {
  let best = -1;
  let bd: number = Math.max(far, PLUNDER.meet);
  for (const v of s.units) {
    if (v.kind !== 'villager') continue;
    const d = apart(u, v);
    if (d >= bd) continue;
    const how = dealWith(s, raid, u, v);
    if (how && d < (how === 'tie' ? far : PLUNDER.meet) && openLine(s, u.x, u.z, v.x, v.z)) (bd = d), (best = v.id);
  }
  return best;
}

/** After his man or woman; null when they got away or he has done with them. */
function goFor(s: SimState, u: Unit, raid: Raid, px: number, pz: number): UnitInput | null {
  const v = s.units.find((o) => o.id === u.prey);
  const how = v ? dealWith(s, raid, u, v) : null;
  if (!v || !how) {
    u.prey = -1;
    return null;
  }
  if (how === 'tie') {
    if (apart(u, v) > PLUNDER.arm) return pushed(towards(u, v.x, v.z), px, pz);
    tieUp(s, raid, u, v);
    return pushed(IDLE, px, pz);
  }
  const input = raiderVsSoldier(u, v, px, pz);
  if (v.hp > 0) return input;
  u.prey = -1;
  emit(s, 'villagerKilled', `The raiders have cut down ${villagerName(v.id)}.`, v);
  return input;
}

/** Villager v is his. In the fight she is left tied up where she is, on the way out he leads her straight off. */
export function tieUp(s: SimState, raid: Raid, u: Unit, v: Unit): void {
  haulOf(s, raid).people++;
  if (v.carry > 0 && v.carryRes) layDown(s, v.carryRes, v.carry, v.x, v.z);
  const b = v.job >= 0 ? findBuilding(s, v.job) : null;
  if (b) b.workers = b.workers.filter((id) => id !== v.id);
  Object.assign(v, { job: -1, task: 'idle', timer: 0, carry: 0, carryRes: null, node: -1, plant: -1, prey: -1, dest: -1, post: -1, hunger: 0 });
  s.units = s.units.filter((o) => o !== v);
  s.plunder.captives.push({ u: v, by: u.id, region: -1, tied: raid.leaving ? 0 : 1 });
  u.prey = -1;
  const name = villagerName(v.id);
  emit(s, 'villagerTaken', raid.leaving ? `The raiders have caught ${name} and are leading her away! Bring the man down and she runs home.` : `The raiders have tied up ${name}! Get to her, or bring down the man who did it, before they leave.`, v);
}

/** A man on foot in the fight: after a villager he meets in the open, or null: on with the raid. */
export function catchBrain(s: SimState, u: Unit, raid: Raid, px: number, pz: number): UnitInput | null {
  if (raid.phase !== 'assault' || raid.leaving || !raid.tactics || (u.role !== 'axe' && u.role !== 'torch') || (raid.siege > 0 && u.node >= 0) || keepsBack(s, u)) return null;
  if ((s.tick + u.id) % PLUNDER.look === 0) u.prey = pickPerson(s, raid, u, PLUNDER.meet);
  return u.prey >= 0 ? goFor(s, u, raid, px, pz) : null;
}

/** Back to the woman he tied up, to lead her off. If he can't get to her in time he leaves her, and she is free. */
function fetchTied(s: SimState, u: Unit, c: Captive, px: number, pz: number): UnitInput | null {
  if (c.tied === 1) c.tied = s.tick + PLUNDER.time;
  if (s.tick > c.tied) {
    release(s, c);
    return null;
  }
  if (apart(u, c.u) > PLUNDER.arm) return pushed(openLine(s, u.x, u.z, c.u.x, c.u.z) ? towards(u, c.u.x, c.u.z) : goTile(s, u, tileAt(c.u.x, c.u.z)), px, pz);
  c.tied = 0;
  emit(s, 'villagerTaken', `The raiders are leading ${villagerName(c.u.id)} away! Bring the man down and she runs home.`, c.u);
  return null;
}

/**
 * What a man on his way home does before he turns for it, or null: back to whom he tied up; then, in a leaving band,
 * after a villager he could catch, else to a storehouse he can get into. With his hands full he is on his way
 * (`dest` -2: he runs, and doesn't stop to fight).
 */
export function grabBrain(s: SimState, u: Unit, raid: Raid, px: number, pz: number): UnitInput | null {
  if (raid.broke || !raid.tactics || keepsBack(s, u)) return null; // 33: a warlord carries nothing
  const mine = captiveOf(s, u);
  if (mine) {
    u.dest = -2;
    u.prey = u.job = -1;
    return mine.tied ? fetchTied(s, u, mine, px, pz) : null;
  }
  if (!raid.leaving) return null;
  if (u.carry > 0) u.dest = -2;
  const h = haulOf(s, raid);
  if (h.until < 0) h.until = s.tick + PLUNDER.time;
  if (u.dest === -2 || s.tick > h.until) {
    u.prey = u.job = -1;
    return null;
  }
  if ((s.tick + u.id) % PLUNDER.look === 0) {
    u.prey = u.role === 'rider' ? -1 : pickPerson(s, raid, u, PLUNDER.chase);
    u.job = u.prey >= 0 ? -1 : pickStore(s, raid, u);
  }
  if (u.prey >= 0) {
    const i = goFor(s, u, raid, px, pz);
    if (i) return i;
  }
  const b = u.job >= 0 ? findBuilding(s, u.job) : null;
  if (!b) return null;
  if (distToBuilding(b, u.x, u.z) > PLUNDER.door) return raiderBrain(s, u, px, pz, b.id);
  const g = pickGood(s, raid, b);
  u.job = -1;
  if (g) shoulder(s, raid, u, g.r, g.n);
  return null;
}

/** Lays goods on the ground, off anything that stands there. */
function layDown(s: SimState, res: Resource, n: number, x: number, z: number): void {
  const k: Sack = { id: s.nextId++, x, z, res, n };
  s.plunder.sacks.push(k);
  clearOf(s, k);
}

/** A man with a sack is down, or lets go of it: it lies where he was. */
export function dropSack(s: SimState, u: Unit): void {
  if (u.carry <= 0 || !u.carryRes) return;
  layDown(s, u.carryRes, u.carry, u.x, u.z);
  u.carry = 0;
  u.carryRes = null;
  const h = s.raids.find((r) => r.id === u.raid)?.haul;
  if (!h || h.fell) return;
  h.fell = true;
  emit(s, 'plundered', 'A thief has lost his sack. It lies where he dropped it until your people bring it in.', u);
}

/** Back among the townsfolk, where they stand, and off to the nearest store. */
function release(s: SimState, c: Captive): void {
  s.plunder.captives = s.plunder.captives.filter((o) => o !== c);
  s.units.push(c.u);
  c.u.task = 'toKeep';
  if (c.u.home >= 0 && !findBuilding(s, c.u.home)) c.u.home = homeFor(s, c.u);
}

/** Once a tick, after everyone moved: captives are led along, untied or slip free, a broken band lets go of everything, sacks lie clear of buildings. */
export function stepPlunder(s: SimState): void {
  for (const k of s.plunder.sacks) if (s.grid[tileAt(k.x, k.z)]) clearOf(s, k);
  for (const raid of s.raids) {
    if (raid.done || !raid.broke || !raid.haul) continue;
    for (const u of s.units) if (u.raid === raid.id && u.kind === 'raider' && u.hp > 0) dropSack(s, u);
  }
  for (const c of [...s.plunder.captives]) {
    if (c.by < 0) continue;
    const man = s.units.find((u) => u.id === c.by && u.hp > 0);
    const d = man ? apart(man, c.u) : 0;
    if (!man || (d > PLUNDER.lost && !c.tied) || s.raids.some((r) => r.id === man.raid && r.broke)) {
      release(s, c);
      emit(s, 'villagerFreed', `${villagerName(c.u.id)} is free and runs for home.`, c.u);
      continue;
    }
    if (c.tied) {
      clearOf(s, c.u);
      if (!s.units.some((u) => (u.kind === 'general' || u.kind === 'soldier') && u.hp > 0 && apart(u, c.u) < PLUNDER.untie)) continue;
      release(s, c);
      emit(s, 'villagerFreed', `${villagerName(c.u.id)} is untied and runs for home.`, c.u);
      continue;
    }
    const go = Math.min(d - PLUNDER.rope, VILLAGER.speed * DT);
    if (go > 0) moveBy(s, c.u, ((man.x - c.u.x) / d) * go, ((man.z - c.u.z) / d) * go);
  }
}

// ---- Away ----

/** Where a band takes what it has: its warlord's stronghold, else the camp nearest to where they left; -1: no camp stands. Settled once a raid. */
function lairOf(s: SimState, raid: Raid, u: Unit): number {
  const h = haulOf(s, raid);
  if (h.region === -2 || (h.region >= 0 && s.regions[h.region]?.camp !== 'held')) {
    const w = s.warlords.find((o) => o.id === raid.lord && !o.beaten && s.regions[o.region]?.camp === 'held');
    h.region = !s.territory ? -1 : w ? w.region : captorsOf(s, u.x, u.z);
  }
  return h.region;
}

/** A raider is off into the wild (raids.ts goHome): what he has goes to the camp, or with none left stays at the valley's edge. */
export function gotHome(s: SimState, raid: Raid, u: Unit): void {
  const c = captiveOf(s, u);
  if (u.carry <= 0 && !c) return;
  const r = raid.broke || c?.tied ? -1 : lairOf(s, raid, u);
  if (r < 0) {
    dropSack(s, u);
    if (c) release(s, c);
    return;
  }
  const h = raid.haul!;
  if (u.carry > 0 && u.carryRes) {
    let hoard = s.plunder.hoards.find((o) => o.region === r);
    if (!hoard) s.plunder.hoards.push((hoard = { region: r, goods: {} }));
    hoard.goods[u.carryRes] = (hoard.goods[u.carryRes] ?? 0) + u.carry;
    h.home[u.carryRes] = (h.home[u.carryRes] ?? 0) + u.carry;
    u.carry = 0;
    u.carryRes = null;
  }
  if (c) {
    h.gone.push(c.u.id);
    toll(s, 'taken'); // 35
    const reg = valleyFor(s.seed).regions[r]!;
    // By the fire, each a little further round it.
    const k = s.plunder.captives.filter((o) => o.region === r).length;
    c.by = -1;
    c.region = r;
    c.u.x = (reg.hx + 0.5) * TILE + PLUNDER.fire * (k % 2 ? 1 : -1) * (1 + (k >> 1) * 0.35);
    c.u.z = (reg.hy + 0.5) * TILE + PLUNDER.fire * (0.3 + (k >> 1) * 0.3);
    clearOf(s, c.u);
  }
  const st = s.regions[r]!;
  if (!st.revealed) {
    st.revealed = true; // they send word where it is, or nobody could go and get it
    s.territoryRev++;
  }
}

/** What the band got away with, for the message that ends the raid; '' when nothing. */
export function haulWords(s: SimState, raid: Raid): string {
  const h = raid.haul;
  const what = h ? listed(h.home, s.plunder.captives.filter((c) => h.gone.includes(c.u.id))) : '';
  return what ? ` They got away with ${what}, held at the camp in ${valleyFor(s.seed).regions[h!.region]!.name} until you take it.` : '';
}

/** What waits at the camp in region r, or null. */
export function heldAt(s: SimState, r: number): { goods: Partial<Record<Resource, number>>; people: Captive[] } | null {
  const goods = s.plunder.hoards.find((o) => o.region === r)?.goods ?? {};
  const people = s.plunder.captives.filter((c) => c.region === r);
  return people.length || Object.keys(goods).length ? { goods, people } : null;
}

/** The camp in region r has fallen: its captives walk home, its goods go to the stores (what there is no room for lies by its fire). */
export function freeHoard(s: SimState, r: number): void {
  const held = heldAt(s, r);
  if (!held) return;
  const reg = valleyFor(s.seed).regions[r]!;
  s.plunder.hoards = s.plunder.hoards.filter((o) => o.region !== r);
  for (const [res, n] of Object.entries(held.goods) as [Resource, number][]) {
    let over = n - addToStores(s, res, n);
    for (; over > 0; over -= PLUNDER.sack) layDown(s, res, Math.min(over, PLUNDER.sack), (reg.hx + 0.5) * TILE, (reg.hy + 2.5) * TILE);
  }
  for (const c of held.people) release(s, c);
  const goods = listed(held.goods);
  const who = listed({}, held.people);
  const n = held.people.length;
  emit(s, 'villagerFreed', `The camp in ${reg.name} gives up what it held:${goods ? ` ${goods} for your stores${n ? '; ' : '.'}` : ' '}${n ? `${who} ${n > 1 ? 'are' : 'is'} free and walking home.` : ''}`, reg);
}

// ---- Buying people back ----

/** What they ask for one villager: a share of what the general would cost now. */
export function freedomPrice(s: SimState): { gold: number; food: number } {
  const p = ransomPrice(s);
  return { gold: Math.round(p.gold * PLUNDER.price), food: Math.round(p.food * PLUNDER.price) };
}

/** Why nobody can be bought back from the camp in region r now, or null. */
export function buyBackProblem(s: SimState, r: number): string | null {
  if (!s.plunder.captives.some((c) => c.region === r)) return 'They hold none of your people there.';
  if (s.raids.some((o) => !o.done)) return "They won't talk of a price until the raid is over.";
  const p = freedomPrice(s);
  const short = [stock(s, 'gold') < p.gold ? `${p.gold} gold` : '', foodOf(s) < p.food ? `${p.food} food` : ''].filter(Boolean);
  return short.length ? `It takes ${short.join(' and ')}.` : null;
}

/** The 'buyBack' command: the one held there longest comes home, to the main building's door. */
export function buyBack(s: SimState, r: number): void {
  const why = buyBackProblem(s, r);
  if (why) return emit(s, 'denied', why);
  const p = freedomPrice(s);
  if (!takeRecipe(s, { gold: p.gold })) return;
  eat(s, p.food);
  const c = s.plunder.captives.find((o) => o.region === r)!;
  const keep = keepOf(s)!;
  c.u.x = (keep.x + 1.5) * TILE + c.u.ox;
  c.u.z = (keep.y + 3.7) * TILE + c.u.oz * 0.5;
  release(s, c);
  emit(s, 'villagerFreed', `${villagerName(c.u.id)} is bought back for ${p.gold} gold and ${p.food} food, and is home again.`, c.u);
}

// ---- Fetching sacks ----

/**
 * The sack nearest him that nobody fetches yet and that he can walk to before dark, or null: from anywhere for one with
 * no job, only when it lies near him for the rest. Not out of a held camp's land, and not while the stores are full of it.
 */
export function pickSack(s: SimState, u: Unit): Sack | null {
  if (!s.plunder.sacks.length) return null;
  const hours = DUSK_HOUR - hourOf(s.tick);
  const far = Math.min(u.job >= 0 ? PLUNDER.near : Infinity, ((hours / 24) * DAY_TICKS * DT * VILLAGER.speed) / PLUNDER.bend);
  const here = tileAt(u.x, u.z);
  let best: Sack | null = null;
  let bd = far;
  for (const k of s.plunder.sacks) {
    const d = apart(u, k);
    if (d >= bd || full(s, k.res)) continue;
    if (s.territory && s.regions[regionAt(s, tileOfMetres(k.x), tileOfMetres(k.z))]?.camp === 'held') continue;
    if (s.units.some((o) => o !== u && o.kind === 'villager' && o.task === 'toSack' && o.dest === k.id)) continue;
    const t = tileAt(k.x, k.z);
    if (t !== here && nextAt(tileField(s, t, here), here) < 0) continue;
    (best = k), (bd = d);
  }
  return best;
}

/** He has reached it: the whole sack is his to carry. */
export function takeSack(s: SimState, k: Sack): { res: Resource; n: number } {
  s.plunder.sacks = s.plunder.sacks.filter((o) => o !== k);
  return { res: k.res, n: k.n };
}
