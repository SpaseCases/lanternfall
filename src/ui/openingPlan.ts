// 27: when the opening plays, for how long, and how the first morning is lit. Pure: no DOM.

import { hourOf } from '../sim/clock.ts';
import { DAY_TICKS } from '../sim/config.ts';

/** Under this name the browser remembers that the opening has played (core/storage.ts). */
export const SEEN = 'opening';
/** Seconds each picture stays, and how long one takes to give way to the next. */
export const STAYS = 5;
export const FADES = 0.8;

/**
 * Does it play before this town? Only before the first, and once. `towns`: how many are saved, or null where the
 * browser keeps nothing: there it would come every time, so it waits on the title screen instead.
 */
export const opensWithStory = (towns: number | null, seen: string | null): boolean => towns === 0 && seen === null;

/** The first morning is drawn as if it began at BRIGHT, and is back with the clock by TRUE_BY. */
export const BRIGHT = 9;
export const TRUE_BY = 11;
/** The hour the light is drawn at. The sim's clock is untouched. */
export function lightHour(tick: number): number {
  const h = hourOf(tick), start = hourOf(0);
  if (tick >= DAY_TICKS || h < start || h >= TRUE_BY) return h;
  return BRIGHT + ((h - start) / (TRUE_BY - start)) * (TRUE_BY - BRIGHT);
}
