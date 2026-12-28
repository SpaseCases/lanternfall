// 24: the clock's words, the alarm at the main building, and when the game slows down by itself.
// Pure, for the HUD, main.ts and the tests.

import { dayOfSeason, daysToWinter, hourOf, isNight, seasonOf, yearOf } from '../sim/clock.ts';
import { DAYS_PER_SEASON, KEEP_ALARM } from '../sim/config.ts';
import { keepOf } from '../sim/grid.ts';
import { seatHp, seatNow } from '../sim/seat.ts';
import type { SimState } from '../sim/types.ts';

/** The hour, the date, and how far off winter is. */
export function clockWords(tick: number): { hour: string; date: string; winter: string } {
  const hour = hourOf(tick);
  const hh = String(Math.floor(hour)).padStart(2, '0');
  const mm = String(Math.floor(((hour % 1) * 60) / 10) * 10).padStart(2, '0');
  const season = seasonOf(tick);
  const left = daysToWinter(tick);
  return {
    hour: `${isNight(tick) ? '☾' : '☀'} ${hh}:${mm}`,
    date: `${season[0]!.toUpperCase()}${season.slice(1)}, day ${dayOfSeason(tick)} of ${DAYS_PER_SEASON} · year ${yearOf(tick)}`,
    winter: left === 0 ? 'It is winter' : left === 1 ? 'Winter starts tomorrow' : `Winter in ${left} days`,
  };
}

/** The main building under attack: the banner's words and how much of it still stands (0 to 1), or null. */
export function keepAlarm(s: SimState): { text: string; share: number } | null {
  const k = keepOf(s);
  if (!k || s.keepHit < 0 || s.tick - s.keepHit > KEEP_ALARM.shows) return null;
  return { text: `They are at the ${seatNow(s)}!`, share: Math.max(0, Math.min(1, k.hp / seatHp(k))) };
}

/** Says when the game should drop to 1×: once for each band as it is first seen, and once for each alarm. It only reads the state. */
export class SlowDown {
  private s: SimState | null = null;
  private seen = new Set<number>();
  private seq = 0;

  look(s: SimState): boolean {
    const fresh = this.s !== s;
    if (fresh) (this.s = s), this.seen.clear(), (this.seq = s.eventSeq);
    let slow = false;
    for (const r of s.raids) if (r.seen && !r.done && !this.seen.has(r.id)) this.seen.add(r.id), (slow = true);
    if (s.eventSeq !== this.seq) {
      for (const e of s.events) if (e.seq > this.seq && e.type === 'keepHit') slow = true;
      this.seq = s.eventSeq;
    }
    return slow && !fresh;
  }
}
