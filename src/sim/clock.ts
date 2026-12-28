// Season and time of day, from the tick count alone.

import { DAWN_HOUR, DAY_TICKS, DAYS_PER_SEASON, DUSK_HOUR, SEASONS, START_HOUR, type Season } from './config.ts';

const START_TICKS = Math.round((START_HOUR / 24) * DAY_TICKS);

/** Days since the start (0 = the first day). */
export function dayIndex(tick: number): number {
  return Math.floor((tick + START_TICKS) / DAY_TICKS);
}

/** Hour of the day, 0..24. */
export function hourOf(tick: number): number {
  return (((tick + START_TICKS) % DAY_TICKS) / DAY_TICKS) * 24;
}

export function isNight(tick: number): boolean {
  const h = hourOf(tick);
  return h >= DUSK_HOUR || h < DAWN_HOUR;
}

export function seasonOf(tick: number): Season {
  return SEASONS[Math.floor(dayIndex(tick) / DAYS_PER_SEASON) % SEASONS.length]!;
}

export function yearOf(tick: number): number {
  return Math.floor(dayIndex(tick) / (DAYS_PER_SEASON * SEASONS.length)) + 1;
}

/** 24: the day of its season, from 1. */
export function dayOfSeason(tick: number): number {
  return (dayIndex(tick) % DAYS_PER_SEASON) + 1;
}

/** 24: days until the next winter's first day (0 in winter; 1 on autumn's last day). */
export function daysToWinter(tick: number): number {
  const first = SEASONS.indexOf('winter') * DAYS_PER_SEASON;
  return Math.max(0, first - (dayIndex(tick) % (DAYS_PER_SEASON * SEASONS.length)));
}

/** The tick at which `day` reaches `hour`. */
export function tickAt(day: number, hour: number): number {
  return day * DAY_TICKS + Math.round((hour / 24) * DAY_TICKS) - START_TICKS;
}
