// 7h: horses for the cavalry. Stables sell them for gold and hold HORSE.perStable each; the barracks
// puts a man on one (army.ts, train). One count for the town: a horse isn't tied to a stable.

import { HORSE } from './config.ts';
import { emit } from './state.ts';
import type { SimState } from './types.ts';

/** Horses the town's finished stables hold. */
export function horseRoom(s: SimState): number {
  let n = 0;
  for (const b of s.buildings) if (b.kind === 'stable' && b.work === 0) n += HORSE.perStable;
  return n;
}

/** Why no horse can be bought now, or null. */
export function horseProblem(s: SimState): string | null {
  const room = horseRoom(s);
  if (room === 0) return 'Horses are sold at a stable: build one first.';
  if (s.horses >= room) return 'The stables are full.';
  return s.gold < HORSE.gold ? `A horse costs ${HORSE.gold} gold.` : null;
}

/** The 'horses' command: buys up to n, as many as there's gold and room for. */
export function buyHorses(s: SimState, n: number): void {
  const why = horseProblem(s);
  if (why) {
    emit(s, 'denied', why);
    return;
  }
  const got = Math.min(Math.max(1, Math.floor(n)), horseRoom(s) - s.horses, Math.floor(s.gold / HORSE.gold));
  s.gold -= got * HORSE.gold;
  s.horses += got;
  emit(s, 'horses', got === 1 ? 'A horse has been bought.' : `${got} horses have been bought.`);
}
