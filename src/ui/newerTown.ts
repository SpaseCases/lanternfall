// 26: another tab has played this town further, or deleted it. This tab has written nothing and asks what
// to do with what it holds; nothing is ever written over.

import { listTowns } from '../core/saveStore.ts';
import { SLOTS, type TownCard } from '../game/saves.ts';
import { mountSheet, type Entry } from './pauseMenu.ts';

export function mountNewerTown(root: HTMLElement, h: {
  /** The newer town, in this one's place. */
  openNewer(): void;
  /** This tab's town goes on in an empty place; false if it couldn't. */
  keepOwn(slot: number): Promise<boolean>;
  /** Returns the file's name. */
  toFile(): string;
  leave(): void;
}): (kept: TownCard | undefined) => void {
  const sheet = mountSheet(root);
  let open = false;
  const show = async (kept: TownCard | undefined): Promise<void> => {
    const taken = new Set((await listTowns().catch(() => [])).map((t) => t.slot));
    const free = Array.from({ length: SLOTS }, (_, i) => i).find((i) => !taken.has(i));
    const keep = async (slot: number): Promise<void> => {
      if (await h.keepOwn(slot)) {
        open = false;
        sheet.close();
      } else await show(kept);
    };
    const entries: Entry[] = [
      kept ? { label: 'Open the newer one', go: h.openNewer, main: true } : { label: 'Your towns', go: h.leave },
      ...(free === undefined ? [] : [{ label: kept ? 'Keep this one as its own town' : 'Keep this one', go: () => void keep(free), main: !kept }]),
      { label: 'Save this one to a file', go: () => sheet.say(`Saved as ${h.toFile()}.`) },
    ];
    const full = free === undefined ? ' All five places are full, so this one can only be kept as a file.' : '';
    sheet.list(kept ? 'Played further elsewhere' : 'Deleted elsewhere',
      `${kept ? `Another tab has saved ${kept.name} since this one did.` : 'This town was deleted in another tab.'} Nothing has been written over.${full}`, entries);
  };
  return (kept) => {
    if (open) return;
    open = true;
    void show(kept);
  };
}
