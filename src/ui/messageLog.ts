// 26: the last messages, newest first, the same one again as one line with a count. Merged here, for
// showing, never in the state: the sounds and the slow-down read every event. Pure.

import { dayIndex } from '../sim/clock.ts';
import type { SimEvent } from '../sim/types.ts';
import { clockWords } from './warnWords.ts';

export const LOG_MAX = 30;

export interface LogLine {
  msg: string;
  type: string;
  /** When it was last said. */
  tick: number;
  at?: { x: number; y: number };
  count: number;
}

/** Puts an event at the top of the list. A refused click is an answer, not news, and is left out. */
export function logEvent(lines: LogLine[], e: SimEvent): void {
  if (e.type === 'denied') return;
  const i = lines.findIndex((l) => l.msg === e.msg && l.type === e.type);
  const count = i < 0 ? 1 : lines.splice(i, 1)[0]!.count + 1;
  lines.unshift({ msg: e.msg, type: e.type, tick: e.tick, at: e.at, count });
  if (lines.length > LOG_MAX) lines.pop();
}

export const counted = (msg: string, count: number): string => (count > 1 ? `${msg} ×${count}` : msg);

/** "Day 4 · ☀ 13:20" */
export const whenWords = (tick: number): string => `Day ${dayIndex(tick) + 1} · ${clockWords(tick).hour}`;
