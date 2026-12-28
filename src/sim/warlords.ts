// 8c: the warlords. Three of four named leaders hold the far valley from strongholds (holds.ts); the
// small camps are theirs. Every raid is one lord's turn: his own kind of band, from his stronghold.
// Clearing his small camps makes his bands smaller; taking his stronghold ends them (a small band out
// of the wild comes instead) and keeps him out of the Great Siege.
//
// raids.ts asks nextPlan and siegeHosts; territory.ts calls growCamps' men and holdFell; sim.ts asks
// holdBrain for a stronghold's men.

import { CAMP, CHIEF, DAY_TICKS, GRID, GREAT_SIEGE_YEAR, HOLD, LEVELS, LORD, LORDS, RAIDERS, RAIDER, SHOT, DAYS_PER_SEASON, START_HOUR, TILE, lordMix, raidPlan, siegeForce, type LordId, type RaiderRole, type SiegeEngine } from './config.ts';
import { tickAt } from './clock.ts';
import { chiefOf, leads } from './chiefs.ts';
import { clearLine, raiderVsSoldier, soldiersOut } from './army.ts';
import { tileIndex } from './grid.ts';
import { campHold, holdIn, holdsOf, type Hold } from './holds.ts';
import { isShooter, shooterBrain } from './raiderTactics.ts';
import { hash2 } from './rng.ts';
import { speak } from './lordWord.ts';
import { goTile } from './siege.ts';
import { addRaider, emit } from './state.ts';
import { addToStores } from './stores.ts';
import type { SimState, Unit, UnitInput, Warlord } from './types.ts';
import { IDLE, pushed, towards } from './units.ts';
import { valleyFor, type Valley } from './valley.ts';

/** The warlords of a new town, all standing. */
export const freshWarlords = (v: Valley): Warlord[] => holdsOf(v).map((h) => ({
  id: h.lord, region: h.region, beaten: false, at: 'home', unit: -1, guards: [], led: 0, struck: -1, since: 0, dungeon: false, signs: 0, until: 0, angry: false, blow: '', blows: 0, ax: 0, az: 0, open: -1,
}));

/** Does the stronghold in region r still stand? Its plan, or null. */
export function standing(s: SimState, r: number): Hold | null {
  return s.warlords.some((w) => w.region === r && !w.beaten) ? holdIn(valleyFor(s.seed), r) : null;
}

/** Whose held camp is in region r: the warlord while he stands, or null. */
export function campLord(s: SimState, r: number): Warlord | null {
  if (!s.warlords.length || s.regions[r]?.camp !== 'held') return null;
  const w = s.warlords[campHold(valleyFor(s.seed), r)];
  return w && !w.beaten ? w : null;
}

/** How strong a warlord's bands are, from LORD.alone to 1: by how many of his small camps still stand. */
export function lordStrength(s: SimState, id: LordId): number {
  const k = s.warlords.findIndex((w) => w.id === id);
  if (k < 0) return 1;
  const v = valleyFor(s.seed);
  let had = 0;
  let has = 0;
  for (const r of v.regions) {
    if (campHold(v, r.id) !== k || r.id === s.warlords[k]!.region) continue;
    had++;
    if (s.regions[r.id]!.camp === 'held') has++;
  }
  return had ? LORD.alone + (1 - LORD.alone) * (has / had) : 1;
}

/** Whose turn raid i is, standing or not: each of the three once in every three raids (sieges aside), in an order of the seed's. Null for the first raid of all (the wild's own: small and by day, 7f), with no warlords and with raids off. */
export function lordOfRaid(s: SimState, raid: number): Warlord | null {
  const n = s.warlords.length;
  if (!n || raid < 1 || raid >= 1e5) return null;
  const i = raid - raidPlan(raid, s.level).year; // a siege ends every year
  const turn = Math.floor(i / n);
  return s.warlords.map((w, k) => ({ w, h: hash2(s.seed + turn * 131, 990 + k) })).sort((a, b) => a.h - b.h)[i % n]!.w;
}

export interface Plan { day: number; hour: number; size: number; year: number; siege: boolean; lord: LordId | '' }

/** The next raid: raidPlan's, as the warlord whose turn it is makes it. */
export function nextPlan(s: SimState): Plan {
  const p = raidPlan(s.nextRaid, s.level);
  if (p.siege) return { ...p, size: p.size + siegeHosts(s, p.year).reduce((a, h) => a + h.mix.length + (h.chief ? 1 : 0), 0), lord: '' };
  const w = lordOfRaid(s, s.nextRaid);
  if (!w) return { ...p, lord: '' };
  if (w.beaten || w.at === 'held') return { ...p, size: Math.max(3, Math.round(p.size * LORD.wild)), lord: '' };
  const L = LORDS[w.id];
  // The Grey Widow comes the night of the same day.
  const hour = L.night && p.hour > 5 && p.hour < 21 ? 23 : p.hour;
  return { ...p, hour, size: Math.max(3, Math.round(p.size * L.men * lordStrength(s, w.id) * (s.parley.mark?.raid === s.nextRaid ? s.parley.mark.size : 1) * (w.angry ? CHIEF.angry : 1))), lord: w.id };
}

/** The engines that roll with a warlord's ordinary band in a year; no ram for a town without a gate. */
export function lordEngines(s: SimState, id: LordId, year: number): SiegeEngine[] {
  const gate = s.buildings.some((b) => b.kind === 'gate');
  return LORDS[id].engines.filter((e) => year >= e.year && (e.engine !== 'ram' || gate)).map((e) => e.engine);
}

/** What each warlord still standing brings to the Great Siege (nobody to any other). 33: `chief`: he comes himself, in the place of some of his men; hurt or held, they come without him. */
export function siegeHosts(s: SimState, year: number): { lord: LordId; mix: RaiderRole[]; engines: readonly SiegeEngine[]; ladders: number; chief: boolean }[] {
  if (!siegeForce(year, s.level).great) return [];
  return s.warlords.filter((w) => !w.beaten).map((w) => {
    const chief = leads(s, w.id, year, true);
    return {
      lord: w.id, chief,
      mix: lordMix(Math.max(3, Math.round(LORD.siege * LEVELS[s.level].raid * lordStrength(s, w.id)) - (chief ? CHIEF.men : 0)), w.id),
      engines: LORDS[w.id].kit.engines, ladders: LORDS[w.id].kit.ladders,
    };
  });
}

// ---- The camps' men ----

/** The men of the stronghold in region r, `n` of them from the `from`-th on. */
export function addHoldMen(s: SimState, h: Hold, from: number, n: number): void {
  const mix = lordMix(HOLD.men[1], h.lord);
  // The kinds are dealt evenly, so a stronghold of 15 has the same mix as one of 25.
  const order = mix.map((role, i) => ({ role, k: hash2(i, 993) })).sort((a, b) => a.k - b.k);
  for (let k = from; k < from + n; k++) {
    const role = order[k % order.length]!.role;
    const t = h.spots[k % h.spots.length]!;
    const u = addRaider(s, ((t % GRID) + 0.5) * TILE, (Math.floor(t / GRID) + 0.5) * TILE, Math.round(RAIDERS[role].hp * HOLD.tough), -1, 'raider', role);
    u.camp = h.region;
    u.slot = k;
  }
}

/** 9l: at the start of the Great Siege's year the town is told what is coming, and that every warlord it beats first brings nobody. */
export function siegeNews(s: SimState): void {
  if (s.nextRaid >= 1e5 || s.tick !== tickAt((GREAT_SIEGE_YEAR - 1) * DAYS_PER_SEASON * 4, START_HOUR)) return;
  const hosts = siegeHosts(s, GREAT_SIEGE_YEAR);
  const names = hosts.map((h) => LORDS[h.lord].name);
  const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}` : names[0];
  const own = siegeForce(GREAT_SIEGE_YEAR, s.level).men;
  emit(s, 'town', `This winter the Great Siege comes, with about ${own} men${who ? `, and ${hosts.reduce((a, h) => a + h.mix.length + (h.chief ? 1 : 0), 0)} more from ${who}. Take a warlord’s stronghold before then and their men stay away` : ''}.`);
}

/** At the start of each season every held camp gains a man, up to its limit; not while anyone of yours is near it. */
export function growCamps(s: SimState): void {
  if (!s.territory || s.tick === 0 || (s.tick + Math.round((START_HOUR / 24) * DAY_TICKS)) % (DAY_TICKS * DAYS_PER_SEASON) !== 0) return;
  const v = valleyFor(s.seed);
  const men = new Map<number, Unit[]>();
  for (const u of s.units) if (u.camp >= 0 && u.hp > 0 && !chiefOf(s, u)) men.set(u.camp, [...(men.get(u.camp) ?? []), u]);
  for (const reg of v.regions) {
    if (s.regions[reg.id]!.camp !== 'held') continue;
    const band = men.get(reg.id) ?? [];
    const h = standing(s, reg.id);
    if (!band.length || band.length >= (h ? HOLD.men[1] : CAMP.most)) continue;
    const x = (reg.hx + 0.5) * TILE;
    const z = (reg.hy + 0.5) * TILE;
    if (s.units.some((u) => (u.kind === 'soldier' || u.kind === 'general') && (u.x - x) ** 2 + (u.z - z) ** 2 < 70 ** 2)) continue;
    if (h) {
      // The first place nobody has.
      let k = 0;
      while (band.some((u) => u.slot === k)) k++;
      addHoldMen(s, h, k, 1);
    } else addRaider(s, x, z, RAIDER.hp, -1).camp = reg.id;
  }
}

/** The raid of his that the horn has sounded for doesn't come. */
export function callOff(s: SimState, id: LordId): void {
  if (s.coming?.lord !== id) return;
  s.coming = null;
  s.nextRaid++;
  emit(s, 'raidOff', `The raid is off: ${LORDS[id].name}'s band has scattered.`);
}

/** A stronghold's last man is down: its lord is beaten. Returns what the town is told. */
export function holdFell(s: SimState, r: number): string | null {
  const w = s.warlords.find((o) => o.region === r && !o.beaten);
  if (!w) return null;
  const held = w.at === 'held';
  w.beaten = true;
  if (w.at !== 'raid') w.at = 'home';
  speak(s, w.id, 'fell');
  s.gridRev++; // the stakes are gone: paths change
  const L = LORDS[w.id];
  const gold = addToStores(s, 'gold', HOLD.gold);
  const weapons = addToStores(s, 'weapons', HOLD.weapons);
  callOff(s, w.id);
  return `${L.name[0]!.toUpperCase()}${L.name.slice(1)} is beaten! ${L.their === 'her' ? 'Her' : 'His'} raids are over, ${L.their} banner is yours, and ${valleyFor(s.seed).regions[r]!.name} can be claimed at once. Spoils: ${gold} gold, ${weapons} weapons.${held ? ` With nothing left to go home to, ${L.their === 'her' ? 'she' : 'he'} is let out of your cells and leaves the valley.` : ''}`;
}

// ---- A stronghold's men ----

const mid = (n: number): number => (n + 0.5) * TILE;

/** Do a stronghold's men stand to for somebody at (x, z), and is this one still near enough his fire? */
export function holdAware(h: Hold, u: Unit, x: number, z: number): boolean {
  const [cx, cz] = [mid(h.x), mid(h.y)];
  return (x - cx) ** 2 + (z - cz) ** 2 <= (HOLD.aggro * TILE) ** 2 && (u.x - cx) ** 2 + (u.z - cz) ** 2 <= (HOLD.leash * TILE) ** 2;
}

/** The nearest soldier (or the general) a man of a stronghold stands to for, or null. */
function holdFoe(h: Hold, u: Unit, gen: Unit | null): Unit | null {
  let best: Unit | null = null;
  let bd = Infinity;
  const look = (m: Unit): void => {
    const d = (m.x - u.x) ** 2 + (m.z - u.z) ** 2;
    if (m.hp > 0 && d < bd && holdAware(h, u, m.x, m.z)) (bd = d), (best = m);
  };
  for (const m of soldiersOut()) look(m);
  if (gen) look(gen);
  return best;
}

/** Has any of them been hurt (shot at from outside, they don't stand and take it)? */
const stung = (s: SimState, h: Hold): boolean => s.units.some((o) => o.camp === h.region && o.hp < Math.round(RAIDERS[o.role || 'axe'].hp * HOLD.tough));

/**
 * A man of a stronghold: shooters shoot over the stakes from where they stand. The rest gather inside the
 * opening nearest whoever comes, and go at him together when he is at the stakes, on top of them, or
 * shooting at them. With nobody about, back to his place.
 */
export function holdBrain(s: SimState, u: Unit, h: Hold, gen: Unit | null, px: number, pz: number): UnitInput {
  // 33: the warlord keeps by his fire till somebody is in the yard or on top of him.
  if (chiefOf(s, u)) {
    const foe = holdFoe(h, u, gen);
    const near2 = foe ? (foe.x - u.x) ** 2 + (foe.z - u.z) ** 2 : Infinity;
    if (foe && near2 < Math.max(HOLD.close, (HOLD.ring - 1) * TILE) ** 2 && clearLine(s, u.x, u.z, foe.x, foe.z)) return foe.kind === 'soldier' ? raiderVsSoldier(u, foe, px, pz, CHIEF.hard) : pushed(towards(u, foe.x, foe.z), px, pz);
    return walkIn(s, u, h, mid(h.x) + CHIEF.fire, mid(h.y), 0.6, px, pz);
  }
  if (isShooter(u.role)) {
    // Behind stakes there's nowhere to give ground to: he fights with a knife.
    const foe = holdFoe(h, u, null);
    if (foe && (foe.x - u.x) ** 2 + (foe.z - u.z) ** 2 < SHOT.back ** 2 && clearLine(s, u.x, u.z, foe.x, foe.z)) return raiderVsSoldier(u, foe, px, pz, HOLD.hard);
    const i = shooterBrain(s, u, null, gen, px, pz);
    if (i) return i;
  } else {
    const foe = holdFoe(h, u, gen);
    if (foe) {
      const [x, y] = [foe.x / TILE - 0.5, foe.z / TILE - 0.5];
      const out = Math.sqrt((x - h.x) ** 2 + (y - h.y) ** 2);
      let g = h.gates[0]!;
      for (const o of h.gates) if (near(o.out, x, y) < near(g.out, x, y)) g = o;
      const line = clearLine(s, u.x, u.z, foe.x, foe.z);
      const close = (foe.x - u.x) ** 2 + (foe.z - u.z) ** 2 < HOLD.close ** 2;
      if (out < HOLD.ring + 1 || (close && line) || stung(s, h)) {
        if (line) return foe.kind === 'soldier' ? raiderVsSoldier(u, foe, px, pz, HOLD.hard) : pushed(towards(u, foe.x, foe.z), px, pz);
        // Round by that opening; to the fire if he's got as far as that.
        return pushed(goTile(s, u, out < HOLD.ring - 4 ? tileIndex(h.x, h.y) : g.out), px, pz);
      }
      // In ranks of six, a little inside.
      const k = Math.max(0, u.slot);
      const side = ((k % 6) - 2.5) * 1.2;
      const back = (HOLD.ring - 2) * TILE - Math.floor(k / 6) * 1.3;
      return walkIn(s, u, h, mid(h.x) + g.dx * back - g.dy * side, mid(h.y) + g.dy * back + g.dx * side, 1, px, pz);
    }
  }
  const t = h.spots[Math.max(0, u.slot) % h.spots.length]!;
  return walkIn(s, u, h, mid(t % GRID), mid(Math.floor(t / GRID)), 0.6, px, pz);
}

/** To a place in the yard: straight if nothing is in the way, else by the fire. */
function walkIn(s: SimState, u: Unit, h: Hold, x: number, z: number, pace: number, px: number, pz: number): UnitInput {
  const d = Math.sqrt((x - u.x) ** 2 + (z - u.z) ** 2);
  if (d < 0.4) return IDLE;
  if (!clearLine(s, u.x, u.z, x, z)) return pushed(goTile(s, u, tileIndex(h.x, h.y)), px, pz);
  const i = towards(u, x, z);
  const k = Math.min(1, d) * pace;
  return { mx: i.mx * k, mz: i.mz * k, attack: -1 };
}

const near = (t: number, x: number, y: number): number => ((t % GRID) - x) ** 2 + (Math.floor(t / GRID) - y) ** 2;
