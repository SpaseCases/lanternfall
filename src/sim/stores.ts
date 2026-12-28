// Storage (M5): the keep and every finished storehouse are stores. The town's goods are one
// shared stock (a villager can drop goods at, or take them from, whichever store is nearest);
// each store adds room for each good. Gold is the keep's treasury and has no cap.

import { BUILDINGS, PERISHABLE, SPOIL, STORE_KEEP, TILE, type Perishable, type Resource } from './config.ts';
import type { Building, SimState } from './types.ts';
import { storeRoom } from './upgrades.ts';

/** 9b: food and grain: what a granary takes. */
const isPerishable = (res: Resource): boolean => PERISHABLE.includes(res as Perishable);

/** Room for one good across all stores. */
export function capacity(s: SimState, res: Resource): number {
  if (res === 'gold') return Infinity;
  let n = 0;
  for (const b of s.buildings) {
    if (b.kind === 'keep') n += STORE_KEEP;
    else if (b.kind === 'storehouse' && b.work === 0) n += storeRoom(b);
    else if (b.kind === 'granary' && b.work === 0 && isPerishable(res)) n += SPOIL.holds;
  }
  return n;
}

export function stock(s: SimState, res: Resource): number {
  return s[res];
}

/** Whether the stores are full of a good (work that makes it waits). */
export function full(s: SimState, res: Resource): boolean {
  return s[res] >= capacity(s, res);
}

/** How much of a good lies in storehouse (or granary) b: its share of the room there is for it. */
export function heldIn(s: SimState, b: Building, res: Resource): number {
  if (b.work > 0 || !isStore(b, res) || b.kind === 'keep') return 0;
  return Math.floor((s[res] * (b.kind === 'granary' ? SPOIL.holds : storeRoom(b))) / capacity(s, res));
}

/** Puts goods in the stores, up to their room. Returns how many went in (the rest is lost). */
export function addToStores(s: SimState, res: Resource, n: number): number {
  if (n <= 0) return 0;
  const room = Math.max(0, capacity(s, res) - s[res]);
  const put = Math.min(room, n);
  s[res] += put;
  return put;
}

/** Takes a whole recipe from the stores if it's all there. */
export function takeRecipe(s: SimState, recipe: Partial<Record<Resource, number>>): boolean {
  for (const [r, n] of Object.entries(recipe) as [Resource, number][]) if (s[r] < n) return false;
  for (const [r, n] of Object.entries(recipe) as [Resource, number][]) s[r] -= n;
  return true;
}

/** Can `res` be dropped at or taken from b? (9b: a granary takes food, grain and ale only.) */
export function isStore(b: Building, res: Resource | null = null): boolean {
  return b.kind === 'keep' || (b.work === 0 && (b.kind === 'storehouse' || (b.kind === 'granary' && res !== null && isPerishable(res))));
}

/** The store nearest a point for `res` (by straight line to its middle). */
export function nearestStore(s: SimState, x: number, z: number, res: Resource | null = null): Building | null {
  let best: Building | null = null;
  let bestD = Infinity;
  for (const b of s.buildings) {
    if (!isStore(b, res)) continue;
    const half = (BUILDINGS[b.kind].size * TILE) / 2;
    const dx = b.x * TILE + half - x;
    const dz = b.y * TILE + half - z;
    const d = dx * dx + dz * dz;
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}
