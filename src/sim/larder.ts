// Food (9b): counted by kind, eaten evenly, and lost a little every dawn. The stores hold bread,
// vegetables and berries beside the grain; each house keeps a pantry of the same kinds. Wheat and
// flour can't be eaten: they're the food that keeps, until the bakery makes bread of them.

import { ALE, FOOD_KINDS, FOOD_PER_DAY, FORGE, JOBS, LEVELS, PERISHABLE, RECIPES, SPOIL, WEAVER, type BuildingKind, type JobKind, type Perishable, type Resource } from './config.ts';
import { seasonOf } from './clock.ts';
import { full } from './stores.ts';
import type { Larder, SimState } from './types.ts';

/** The goods as messages name them. */
export const GOOD_WORD: Record<Resource, string> = {
  wood: 'wood', stone: 'stone', bread: 'bread', veg: 'vegetables', berries: 'berries', meat: 'meat', fish: 'fish', smoked: 'smoked food', eggs: 'eggs', milk: 'milk', hay: 'hay', wool: 'wool', flax: 'flax', cloth: 'cloth', wheat: 'wheat', flour: 'flour', barley: 'barley', ale: 'ale', ore: 'iron ore', coal: 'coal', copper: 'copper ore', goldore: 'gold ore', iron: 'iron', steel: 'steel', weapons: 'weapons', steelarms: 'steel weapons', wares: 'copper wares', gold: 'gold',
};

export const isFood = (r: Resource | null): r is keyof Larder => FOOD_KINDS.includes(r as keyof Larder);

/** All the food in the stores or in a pantry. */
export const foodOf = (l: Larder): number => FOOD_KINDS.reduce((n, k) => n + l[k], 0);

export const emptyLarder = (): Larder => ({ bread: 0, veg: 0, berries: 0, meat: 0, fish: 0, smoked: 0, eggs: 0, milk: 0 });

/**
 * What a workshop's next batch takes. 9d: a smokehouse takes meat or fish, whichever there's more of.
 * 9e: the smelter burns coal rather than wood when there's enough for the forge too; the smithy makes
 * steel weapons when it has steel, unless there are more of those than plain ones already.
 * 9f: the weaver takes wool or flax, whichever makes more cloth.
 */
export function recipeOf(s: SimState, kind: BuildingKind): Partial<Record<Resource, number>> | undefined {
  const plain = RECIPES[kind];
  if (kind === 'smokehouse' && s.fish > s.meat) return { fish: plain!.meat, wood: plain!.wood };
  if (kind === 'weaver' && s.flax / WEAVER.flax > s.wool / plain!.wool!) return { flax: WEAVER.flax };
  if (kind === 'smelter' && s.coal >= FORGE.coal + (s.buildings.some((b) => b.kind === 'forge') ? FORGE.spare : 0)) return { ore: plain!.ore, coal: FORGE.coal };
  if (kind === 'smithy' && s.steel >= FORGE.arms.steel && !full(s, 'steelarms') && (s.steelarms <= s.weapons || s.iron < plain!.iron! || full(s, 'weapons'))) return FORGE.arms;
  return plain;
}

/** What a workshop's batch makes. 9e: at the smithy, weapons of what it's made of. */
export const makesOf = (kind: JobKind, of: Resource | undefined): Resource => (kind === 'smithy' && of === 'steel' ? 'steelarms' : JOBS[kind].res);

export const noSpoil = (): Record<Perishable, number> => ({ fish: 0, meat: 0, smoked: 0, eggs: 0, milk: 0, berries: 0, bread: 0, veg: 0, wheat: 0, flour: 0, barley: 0, ale: 0 });

/** Eats up to `n` food, a piece of each kind in turn (`turn` picks the first, so a town's plates differ). Returns how much there was. */
export function eat(l: Larder, n: number, turn = 0): number {
  let got = 0;
  for (let k = turn, none = 0; got < n && none < FOOD_KINDS.length; k++) {
    const kind = FOOD_KINDS[k % FOOD_KINDS.length]!;
    const bite = Math.min(1, n - got, l[kind]);
    if (bite <= 0) {
      none++;
      continue;
    }
    none = 0;
    l[kind] -= bite;
    got += bite;
  }
  return got;
}

/** 9l: the squads of mercenaries, who feed themselves. */
export const hiredSquads = (s: SimState): Set<number> => new Set(s.squads.filter((q) => q.hired).map((q) => q.id));

/** Everyone who eats from the town's stores and pantries each dawn. */
export function eaters(s: SimState): number {
  let n = 0;
  const hired = hiredSquads(s);
  for (const u of s.units) if (u.kind === 'villager' || (u.kind === 'soldier' && !hired.has(u.squad)) || u.kind === 'scout') n++;
  return n;
}

/** Whole days the food in store will last. */
export const foodDays = (s: SimState): number => Math.floor(foodOf(s) / Math.max(1, eaters(s) * FOOD_PER_DAY));

/** Bread for the next few days is in hand: the bakery leaves the rest as flour, which keeps. */
export const enoughBread = (s: SimState): boolean => s.bread >= eaters(s) * FOOD_PER_DAY * SPOIL.breadDays;

/** 9l: ale enough in hand: the brewery leaves the rest as barley (one brewer makes 50 times what a town drinks). */
export function enoughAle(s: SimState): boolean {
  const sold = s.trade.orders.find((o) => o.good === 'ale' && o.above !== null);
  if (sold) return s.ale >= sold.above! + ALE.load;
  let homes = 0;
  for (const b of s.buildings) if (b.kind === 'house' && b.work <= 0) homes++;
  return s.ale >= ALE.enough + ALE.days * Math.ceil(homes / ALE.homes);
}

/** The share of a kind lost at a dawn outside a granary, for this town's difficulty and season. */
export const spoilRate = (s: SimState, k: Perishable): number => SPOIL.perDay[k] * LEVELS[s.level].spoil * (seasonOf(s.tick) === 'winter' ? SPOIL.winter : 1);

/** What the finished granaries hold of each kind: what spoils fastest goes in first. */
export function inGranary(s: SimState): Record<Perishable, number> {
  let room = 0;
  for (const b of s.buildings) if (b.kind === 'granary' && b.work === 0) room += SPOIL.holds;
  const out = noSpoil();
  for (const k of PERISHABLE) {
    out[k] = Math.min(room, s[k]);
    room -= out[k];
  }
  return out;
}

/** Each dawn, after breakfast: every kind loses its share in the stores and the pantries. Whole pieces only; the rest is carried to the next dawn. */
export function spoilFood(s: SimState): void {
  const kept = inGranary(s);
  for (const k of PERISHABLE) {
    const rate = spoilRate(s, k);
    let part = s.spoil.part[k];
    let lost = 0;
    const take = (have: number, share: number): number => {
      part += share;
      const n = Math.min(have, Math.floor(part));
      part -= n;
      lost += n;
      return have - n;
    };
    s[k] = take(s[k], (s[k] - kept[k] * (1 - SPOIL.granary)) * rate);
    if (isFood(k)) for (const b of s.buildings) if (b.larder) b.larder[k] = take(b.larder[k], b.larder[k] * rate);
    s.spoil.part[k] = Math.min(1, part);
    s.spoil.today[k] = lost;
    s.stats.spoiled[k] += lost;
  }
}
