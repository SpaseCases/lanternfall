// 9b: what the HUD says about food (all of it, by kind, how long it lasts, what spoiled this
// morning) and what a field's panel says. Pure, so the tests read it.

import { FIELD, FOOD_KINDS, FOOD_PER_DAY, PERISHABLE, type Crop } from '../sim/config.ts';
import { seasonOf } from '../sim/clock.ts';
import { cropMax, fieldGround, tilesOf, type Ground } from '../sim/fields.ts';
import { eaters, foodOf, GOOD_WORD } from '../sim/larder.ts';
import { capacity } from '../sim/stores.ts';
import type { Field, SimState } from '../sim/types.ts';

/** "Food 214 · 5 days: bread 60, vegetables 140, berries 14" (9d: the kinds there are). */
export function foodSays(s: SimState): string {
  const all = foodOf(s);
  const days = Math.floor(all / Math.max(1, eaters(s) * FOOD_PER_DAY));
  return `Food ${Math.floor(all)} · ${days} ${days === 1 ? 'day' : 'days'}: ${FOOD_KINDS.filter((k) => s[k] > 0 || k === 'veg').map((k) => `${GOOD_WORD[k]} ${Math.floor(s[k])}`).join(', ')}`;
}

export const foodTip = (s: SimState): string => `Food in store, by kind, and how many days it feeds the town. Room for ${FOOD_KINDS.map((k) => `${capacity(s, k)} ${GOOD_WORD[k]}`).join(', ')} (storehouses and granaries add more)`;

export const foodFull = (s: SimState): boolean => FOOD_KINDS.some((k) => s[k] >= capacity(s, k));

/** What went bad at the last dawn, stores and pantries together ('' if nothing). */
export function spoiledSays(s: SimState): string {
  const n = PERISHABLE.reduce((a, k) => a + s.spoil.today[k], 0);
  return n > 0 ? `Spoiled today ${n}` : '';
}

export const spoiledTip = (s: SimState): string => `${PERISHABLE.filter((k) => s.spoil.today[k] > 0).map((k) => `${s.spoil.today[k]} ${GOOD_WORD[k]}`).join(', ')} went bad this morning, in the stores and at home. A granary halves it, and so does winter`;

export const CROP_NAME: Record<Crop, string> = { veg: 'Vegetables', wheat: 'Wheat', barley: 'Barley', flax: 'Flax' };

/** 9c: what the ground makes of a crop ('' on open ground). */
export function groundSays(g: Ground): string {
  const share = `${Math.round(g.share * 100)}% of a full crop`;
  if (g.walled) return `Shut in by the walls: ${share}`;
  if (g.crowd) return `Crowded by the town: ${share}`;
  return g.meadow ? `River meadow: ${share}` : '';
}

/** A field's panel: its name, how its crop stands, and a note. */
export function fieldSays(s: SimState, f: Field): [string, string, string] {
  const season = seasonOf(s.tick);
  const share = Math.round((f.grown / cropMax(s, f)) * 100);
  const state = season === 'winter' ? 'Resting until spring'
    : season === 'autumn' ? (f.grown > 0 ? `Harvest: ${f.grown} still to bring in` : 'Harvested: only stubble until spring')
    : f.grown > 0 ? `Growing: ${share}% grown` : 'Waiting for the farmers';
  const note = f.crop === 'flax' ? 'Keeps for years. A weaver makes 2 cloth of 6, to sell.' : f.crop === 'barley' ? 'Keeps for years. A brewery makes 2 ale of each, for the tavern.' : f.crop === 'wheat' ? 'Keeps for years. A windmill and a bakery make 2 bread of each.' : 'Food as soon as it is harvested, but it spoils.';
  const ground = groundSays(fieldGround(s, f));
  return [`Field of ${GOOD_WORD[f.crop]}`, `${f.w} × ${f.h} · ${state}`, `${ground ? `${ground}. ` : ''}${note} Its farmhouse works ${tilesOf(s, f.farm)} of ${FIELD.most} tiles.`];
}

/** Can its crop be changed now? Not with a harvest standing on it. */
export const cropFixed = (s: SimState, f: Field): boolean => seasonOf(s.tick) === 'autumn' && f.grown > 0;
