// 8b: what the general owns. He starts with sword, shield, torch and bow (15); the rest he buys one at a time and keeps
// for good: weapons at a smithy, his war horse at a stable (GEAR in config.ts). Riding is in ride.ts.

import { GEAR, HORSEBACK, ON_FOOT, ONE_HANDED, SADDLE, type GearItem, type WeaponName } from './config.ts';
import { emit } from './state.ts';
import type { General, SimState } from './types.ts';

export const GEAR_NAMES: Record<GearItem, string> = { mace: 'mace', axe: 'axe', crossbow: 'crossbow', lance: 'lance', horse: 'war horse' };

export const owns = (g: General, item: GearItem): boolean => (item === 'horse' ? g.horse !== null : g.owned.includes(item));

/** Why this can't be bought now, or null. */
export function gearProblem(s: SimState, item: GearItem): string | null {
  const p = GEAR[item];
  if (owns(s.general, item)) return `He already has a ${GEAR_NAMES[item]}.`;
  if (!s.buildings.some((b) => b.kind === p.at && b.work === 0)) return `Sold at a ${p.at}: build one first.`;
  if (s.gold < p.gold || s.iron < p.iron) return `A ${GEAR_NAMES[item]} costs ${p.gold} gold${p.iron ? ` and ${p.iron} iron` : ''}.`;
  return null;
}

/** The 'gear' command. */
export function buyGear(s: SimState, item: GearItem): void {
  if (!Object.hasOwn(GEAR, item)) return;
  const why = gearProblem(s, item);
  if (why) {
    emit(s, 'denied', why);
    return;
  }
  s.gold -= GEAR[item].gold;
  s.iron -= GEAR[item].iron;
  giveGear(s, item);
  emit(s, 'gear', item === 'horse' ? 'The general has a war horse. It waits for him at the door.' : `The general has a new ${GEAR_NAMES[item]}.`);
}

/** It's his. A new horse stands in the stable until he next comes out. */
export function giveGear(s: SimState, item: GearItem): void {
  const g = s.general;
  if (!Object.hasOwn(GEAR, item) || owns(g, item)) return;
  if (item === 'horse') g.horse = { hp: HORSEBACK.hp, out: false, x: 0, z: 0, hx: 0, hz: 1, pace: 0 };
  else g.owned.push(item);
}

/** He has it, and can use it where he is (in the saddle or on foot). */
export const canHold = (g: General, w: WeaponName): boolean => g.owned.includes(w) && (g.mounted ? SADDLE : ON_FOOT).has(w);

/** 9n: a tool or a load is in his hands, and no weapon. */
export const handsFull = (g: General): boolean => !!g.tool || g.deer >= 0 || g.fish > 0 || g.logs > 0;

/** The torch is in his hand (a two-handed weapon, a tool or a load leaves none for it). */
export const torchLit = (g: General): boolean => g.torch && ONE_HANDED.has(g.weapon) && !handsFull(g);
