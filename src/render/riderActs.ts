// 7h: what a horseman is seen doing: which of the horse's movements, how fast, and whether the lance is
// lowered (src/data/riders.ts). Render-only; the sim says how fast he goes and whom he strikes.

import { HORSE_SLOTS, type HorseSlot } from '../data/riders.ts';

export const SLOT = Object.fromEntries(HORSE_SLOTS.map((s, i) => [s, i])) as Record<HorseSlot, number>;
/** A rear is one movement of this long (s). */
export const REAR_SECONDS = 2.6;

/** The horse's gait at `speed` (game m/s) and its pace, hooves matched to the ground. `now`: the slot he's in (slack, so nobody flickers); `pace`: the speed a slot's hooves were planted at. */
export function rideGait(speed: number, now: number, pace: (slot: number) => number): { slot: number; rate: number } {
  const moving = now === SLOT.walk || now === SLOT.trot || now === SLOT.gallop;
  if (speed < (moving ? 0.2 : 0.35)) return { slot: SLOT.idle, rate: 1 };
  // The trot in formation is 3.4 m/s, the gallop 5.5 (config.ts).
  const slot = speed > (now === SLOT.gallop ? 4.0 : 4.4) ? SLOT.gallop : speed > (now === SLOT.trot ? 1.4 : 1.7) ? SLOT.trot : SLOT.walk;
  return { slot, rate: Math.min(1.7, Math.max(0.6, speed / pace(slot))) };
}
