// 9: a fallen general is captured. The raiders hold him at a camp: the one he fell beside, else the
// nearest of the warlord whose band took him, else the nearest of all; with no camp left standing, somewhere in
// the wild. He comes back for a ransom (at the keep, at once) or when that camp falls (there, hurt, on foot).
// While he's held, squads lose heart sooner (SQUAD.breakAlone). Pure: no DOM, no clock.

import { CAPTURE, DAY_TICKS, DAYS_PER_SEASON, GENERAL, TILE } from './config.ts';
import { spawnGeneral } from './general.ts';
import { emit } from './state.ts';
import { stock, takeRecipe } from './stores.ts';
import type { SimState, Unit } from './types.ts';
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

/** Called when he's killed in the field: carried off. */
export function capture(s: SimState, u: Unit): void {
  const region = s.territory ? captorsOf(s, u.x, u.z) : -1;
  s.general.captive = { region, since: s.tick };
  const st = s.regions[region];
  if (st && !st.revealed) {
    // They send word where they have him, or nobody could go and get him.
    st.revealed = true;
    s.territoryRev++;
  }
  const where = region >= 0 ? `They hold him at the camp in ${valleyFor(s.seed).regions[region]!.name}: pay the ransom, or storm it.` : 'They hold him somewhere in the wild, for a ransom.';
  emit(s, 'generalFell', `The general is down and the raiders have carried him off! ${where}`);
}

/** What they ask for him now: the same all through the first year, a little more each season after it. */
export function ransomPrice(s: SimState): { gold: number; food: number } {
  const n = Math.max(0, Math.floor(s.tick / DAY_TICKS / DAYS_PER_SEASON) - 3);
  return { gold: CAPTURE.gold + CAPTURE.goldMore * n, food: CAPTURE.food + CAPTURE.foodMore * n };
}

/** Why the ransom can't be paid now, or null. */
export function ransomProblem(s: SimState): string | null {
  if (!s.general.captive) return 'Nobody holds the general.';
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
  if (s.general.captive?.region !== r) return;
  const reg = valleyFor(s.seed).regions[r]!;
  s.general.captive = null;
  spawnGeneral(s, (reg.hx + 0.5) * TILE, (reg.hy + 0.5) * TILE + CAPTURE.spot, 'ai', Math.round(GENERAL.hp * CAPTURE.hurt));
  emit(s, 'generalBack', `The general is free! He's at the camp in ${reg.name}, hurt but on his feet.`);
}
