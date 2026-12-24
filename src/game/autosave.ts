// M10: saves the town by itself: when it's founded, at the start of each season, when it's won or lost,
// and when the page is hidden or closed. One slot a town, always the newest.

import { seasonOf, yearOf } from '../sim/clock.ts';
import type { SimState } from '../sim/types.ts';
import { cardOf, packTown, type TownCard } from './saves.ts';

/** What has to change for the next save. */
export const saveMark = (s: SimState): string => `${yearOf(s.tick)} ${seasonOf(s.tick)} ${s.outcome}`;

export interface Autosave {
  /** Every frame, between ticks. */
  frame(): void;
  /** Saves now; false if the browser wouldn't keep it. */
  save(): Promise<boolean>;
}

/**
 * `town` is the town now, or null while a check has put another in its place. `opened`: it came from this
 * slot, so its first save waits for the next season. `failed` is told once each time saving stops working.
 */
export function createAutosave(o: { slot: number; name: string; opened: boolean; town(): SimState | null; write(card: TownCard, text: string): Promise<void>; failed(): void }): Autosave {
  const first = o.town();
  let mark = o.opened && first ? saveMark(first) : '';
  let working = true;
  const save = async (): Promise<boolean> => {
    const s = o.town();
    if (!s) return false;
    mark = saveMark(s);
    try {
      await o.write(cardOf(s, o.slot, o.name, Date.now()), packTown(s));
      return (working = true);
    } catch {
      if (working) o.failed();
      return (working = false);
    }
  };
  return {
    frame() {
      const s = o.town();
      if (s && saveMark(s) !== mark) void save();
    },
    save,
  };
}
