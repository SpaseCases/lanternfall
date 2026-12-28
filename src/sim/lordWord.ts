// 9s: a warlord speaks up: when he's first met, when his band is seen, after a raid, when a truce is kept
// or broken and when he falls. The sim only notes who and when; his words are in src/ui/lordWords.ts.

import type { LordId } from './config.ts';
import type { LordMoment, ParleyState, SimState } from './types.ts';

export const freshParley = (): ParleyState => ({ next: 0, count: 0, last: '', card: null, met: [], mark: null, truces: [], broke: '', word: null, words: 0 });

/** Notes that he has been met. True the first time. */
export function meet(s: SimState, lord: LordId): boolean {
  if (s.parley.met.includes(lord)) return false;
  s.parley.met.push(lord);
  return true;
}
export function speak(s: SimState, lord: LordId, moment: LordMoment): void {
  if (s.warlords.some((w) => w.id === lord && w.at === 'held')) return; // 33: not from your dungeon
  s.parley.word = { no: ++s.parley.words, tick: s.tick, lord, moment, first: meet(s, lord) };
}
