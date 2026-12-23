// 9: a fallen general is captured. A raider lifts him and carries him off the field; they hold him at a camp: the one he fell beside, else the
// nearest of the warlord whose band took him, else the nearest of all; with no camp left standing, somewhere in
// the wild. He comes back for a ransom (at the keep, at once) or when that camp falls (there, hurt, on foot).
// While he's held, squads lose heart sooner (SQUAD.breakAlone). Pure: no DOM, no clock.

import { CAPTURE, DAY_TICKS, DAYS_PER_SEASON, GENERAL, TILE } from './config.ts';
import { clearLine } from './army.ts';
import { spawnGeneral } from './general.ts';
import { emit } from './state.ts';
import { stock, takeRecipe } from './stores.ts';
import type { CaptiveWay, SimState, Unit, UnitInput } from './types.ts';
import { pushed, raiderBrain, towards } from './units.ts';
import { valleyFor } from './valley.ts';
import { campLord } from './warlords.ts';

/** The region whose camp takes a general who fell at (x, z), or -1: no camp stands. */
export function captorsOf(s: SimState, x: number, z: number): number {
  const v = valleyFor(s.seed);
  const lord = s.raids.find((r) => !r.done && r.lord)?.lord;
  let best = -1;
  let bd = Infinity;
  for (let r = 0; r < s.regions.length; r++) {
    if (s.regions[r]!.camp !== 'held') continue;
    const reg = v.regions[r]!;
    const d = Math.sqrt(((reg.hx + 0.5) * TILE - x) ** 2 + ((reg.hy + 0.5) * TILE - z) ** 2);
    // Beside a camp, its own men have him; otherwise another's camp counts as far off.
    const far = d > CAPTURE.beside && lord && campLord(s, r)?.id !== lord ? d + 1e5 : d;
    if (far < bd) (bd = far), (best = r);
  }
  return best;
}

/** Called when he's killed in the field: he lies there till a raider carries him off (stepCaptive). */
export function capture(s: SimState, u: Unit): void {
  s.general.captive = { region: s.territory ? captorsOf(s, u.x, u.z) : -1, since: s.tick, way: { x: u.x, z: u.z, by: -1, up: false } };
  emit(s, 'generalFell', 'The general is down! The raiders are coming to carry him off.');
}

/** They have him at the camp (or, with none left, somewhere in the wild): from now on he can be bought back or freed. */
function deliver(s: SimState): void {
  const c = s.general.captive!;
  const { x, z } = c.way!;
  if (c.region >= 0 && s.regions[c.region]!.camp !== 'held') c.region = captorsOf(s, x, z); // it fell while he was on the way
  c.way = null;
  const st = s.regions[c.region];
  if (st && !st.revealed) {
    // They send word where they have him, or nobody could go and get him.
    st.revealed = true;
    s.territoryRev++;
  }
  const where = c.region >= 0 ? `They hold him at the camp in ${valleyFor(s.seed).regions[c.region]!.name}: storm it, or pay the ransom once the raid is over.` : 'They hold him somewhere in the wild, for a ransom.';
  emit(s, 'generalTaken', `The raiders have carried the general off! ${where}`);
}

/** The man coming for him or carrying him, while he can. */
const bearer = (s: SimState, way: CaptiveWay): Unit | undefined => (way.by < 0 ? undefined : s.units.find((u) => u.id === way.by && u.hp > 0));

/** Is this raider the one who has the fallen general, or is coming for him? */
export const bearsGeneral = (s: SimState, u: Unit): boolean => s.general.captive?.way?.by === u.id;

/**
 * Once a tick, after everyone moved: the nearest raider with a clear way comes for him, lifts him and makes off. Kill that
 * man and he's dropped where he was, for the next. When no raider is left to do it he's gone all the same (owner,
 * 2026-12-23): killing them all delays it, it doesn't save him.
 */
export function stepCaptive(s: SimState): void {
  const c = s.general.captive;
  const way = c?.way;
  if (!c || !way) return;
  const man = bearer(s, way);
  if (man && way.up) {
    way.x = man.x;
    way.z = man.z;
    if (man.camp >= 0) {
      const reg = valleyFor(s.seed).regions[man.camp]!;
      if (Math.abs(man.x - (reg.hx + 0.5) * TILE) + Math.abs(man.z - (reg.hy + 0.5) * TILE - CAPTURE.spot) < 2) deliver(s);
    }
    return;
  }
  if (man) {
    if ((man.x - way.x) ** 2 + (man.z - way.z) ** 2 <= CAPTURE.reach ** 2) {
      way.up = true;
      if (man.camp >= 0) c.region = man.camp;
      else man.dest = -2; // home with him: raids.ts takes him off the field at the wild
      return;
    }
    if (clearLine(s, man.x, man.z, way.x, way.z)) return;
  } else if (way.up) {
    way.up = false;
    emit(s, 'called', 'The raider carrying the general is down!');
  }
  way.by = -1;
  if (s.tick - c.since < CAPTURE.lie) return;
  let best = CAPTURE.fetch ** 2;
  let left = false;
  for (const u of s.units) {
    if (u.kind !== 'raider' || u.hp <= 0) continue;
    const d = (u.x - way.x) ** 2 + (u.z - way.z) ** 2;
    if (u.camp >= 0 && d > CAPTURE.beside ** 2) continue; // another camp's men stay by their fire
    left = true;
    if (d >= best || u.role === 'rider' || u.up || u.climb > 0 || !clearLine(s, u.x, u.z, way.x, way.z)) continue;
    best = d;
    way.by = u.id;
  }
  if (!left) deliver(s);
}

/** He went off the field into the wild (raids.ts): with the general on his shoulder, that's him at the camp. */
export function gotAway(s: SimState, u: Unit): void {
  if (!bearsGeneral(s, u)) return;
  if (s.general.captive!.way!.up) deliver(s);
  else s.general.captive!.way!.by = -1;
}

/** What that raider does: straight to him, then back to his camp or off the way he came. He doesn't stop to fight. */
export function bearerBrain(s: SimState, u: Unit, px: number, pz: number): UnitInput {
  const way = s.general.captive!.way!;
  if (!way.up) return pushed(towards(u, way.x, way.z), px, pz);
  if (u.camp < 0) return raiderBrain(s, u, px, pz, -2);
  const reg = valleyFor(s.seed).regions[u.camp]!;
  return pushed(towards(u, (reg.hx + 0.5) * TILE, (reg.hy + 0.5) * TILE + CAPTURE.spot), px, pz);
}

/** What they ask for him now: the same all through the first year, a little more each season after it. */
export function ransomPrice(s: SimState): { gold: number; food: number } {
  const n = Math.max(0, Math.floor(s.tick / DAY_TICKS / DAYS_PER_SEASON) - 3);
  return { gold: CAPTURE.gold + CAPTURE.goldMore * n, food: CAPTURE.food + CAPTURE.foodMore * n };
}

/** Why the ransom can't be paid now, or null. */
export function ransomProblem(s: SimState): string | null {
  if (!s.general.captive) return 'Nobody holds the general.';
  if (s.general.captive.way) return "They haven't got him to their camp yet.";
  if (s.raids.some((r) => !r.done)) return "They won't talk of a ransom until the raid is over.";
  const p = ransomPrice(s);
  const short = [stock(s, 'gold') < p.gold ? `${p.gold} gold` : '', stock(s, 'food') < p.food ? `${p.food} food` : ''].filter(Boolean);
  return short.length ? `The ransom takes ${short.join(' and ')}.` : null;
}

/** The 'ransom' command: paid, he's back in the keep. */
export function payRansom(s: SimState): void {
  const why = ransomProblem(s);
  if (why) {
    emit(s, 'denied', why);
    return;
  }
  const p = ransomPrice(s);
  if (!takeRecipe(s, p)) return;
  s.general.captive = null;
  emit(s, 'generalBack', `The ransom is paid: ${p.gold} gold and ${p.food} food. The general is back at the keep.`);
}

/** The camp in region r has fallen: if he was held there he's free, by its fire, and walks home (or the player takes him). */
export function freeFrom(s: SimState, r: number): void {
  if (s.general.captive?.region !== r || s.general.captive.way) return;
  const reg = valleyFor(s.seed).regions[r]!;
  s.general.captive = null;
  spawnGeneral(s, (reg.hx + 0.5) * TILE, (reg.hy + 0.5) * TILE + CAPTURE.spot, 'ai', Math.round(GENERAL.hp * CAPTURE.hurt));
  emit(s, 'generalBack', `The general is free! He's at the camp in ${reg.name}, hurt but on his feet.`);
}
