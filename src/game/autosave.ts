// M10: saves the town by itself: when it's founded, at the start of each season, when it's won or lost,
// and when the page is hidden or closed. One slot a town, always the newest.
// 26: a tab never writes over what it hasn't seen: it stops saving and says so (`newer`).

import { seasonOf, yearOf } from '../sim/clock.ts';
import type { SimState } from '../sim/types.ts';
import { cardOf, NewerTown, packTown, type Fits, type TownCard } from './saves.ts';

/** What has to change for the next save. */
export const saveMark = (s: SimState): string => `${yearOf(s.tick)} ${seasonOf(s.tick)} ${s.outcome}`;

export interface Autosave {
  /** Every frame, between ticks. */
  frame(): void;
  /** Saves now; false if nothing could be kept. `ifChanged`: not a town that is as it was. */
  save(ifChanged?: boolean): Promise<boolean>;
  /** The tab is looked at again: has another played this town meanwhile? */
  check(): Promise<void>;
  /** This tab's town goes on in a slot of its own; false if that one is taken after all. */
  moveTo(slot: number, name: string): Promise<boolean>;
}

/**
 * `town` is the town now, or null while a check has put another in its place. `opened`: it came from this
 * slot, saved at `saved`, so its first save waits for the next season. `failed` is told once each time
 * saving stops working; `newer` each time a save finds another tab has been at the slot.
 */
export function createAutosave(o: {
  slot: number;
  name: string;
  opened: boolean;
  saved?: number;
  town(): SimState | null;
  write(card: TownCard, text: string, fits: Fits): Promise<void>;
  read?(slot: number): Promise<TownCard | undefined>;
  failed(): void;
  newer?(kept: TownCard | undefined): void;
}): Autosave {
  const first = o.town();
  let mark = o.opened && first ? saveMark(first) : '';
  let working = true;
  let { slot, name } = o;
  /** When each write this tab made or opened was: the slot may hold any of these, and nothing else. */
  const mine = new Set<number>(o.saved === undefined ? [] : [o.saved]);
  /** Whether the slot should hold a town at all: one deleted elsewhere must not come back by itself. */
  let there = o.saved !== undefined;
  let stale = false;
  let written = o.opened && first ? packTown(first) : '';
  const fits: Fits = (kept) => (kept ? mine.has(kept.saved) : !there);
  const lost = (kept: TownCard | undefined): false => {
    stale = true;
    o.newer?.(kept);
    return false;
  };
  const check = async (): Promise<void> => {
    if (!o.read || !o.town()) return;
    try {
      const kept = await o.read(slot);
      if (!fits(kept)) lost(kept);
    } catch {
      // The next save says so.
    }
  };
  const save = async (ifChanged = false): Promise<boolean> => {
    const s = o.town();
    if (!s) return false;
    mark = saveMark(s);
    const text = packTown(s);
    if (stale || (ifChanged && text === written)) {
      await check();
      return !stale;
    }
    const card = cardOf(s, slot, name, Date.now());
    mine.add(card.saved); // before the write: a second save may be under way before this one is done
    try {
      await o.write(card, text, fits);
      there = true;
      written = text;
      return (working = true);
    } catch (e) {
      if (e instanceof NewerTown) return lost(e.kept);
      if (working) o.failed();
      return (working = false);
    }
  };
  return {
    frame() {
      const s = o.town();
      if (s && !stale && saveMark(s) !== mark) void save();
    },
    save,
    check,
    async moveTo(next, as) {
      const was = { slot, name, there, stale };
      [slot, name, there, stale] = [next, as, false, false];
      mine.clear();
      if (await save()) return true;
      ({ slot, name, there, stale } = was);
      return false;
    },
  };
}
