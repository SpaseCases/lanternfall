// The file each outfit is baked to (public/units/<name>.bin). The first of each role keeps the
// name the game has always used for it; the other outfits add a letter.

import type { Kind } from './clips.ts';

const three = (n: string): string[] => [n, `${n}-b`, `${n}-c`];
export const ARMY_FILES: Record<Kind, string[]> = {
  raiders: [...three('raider'), ...three('raider-scout')],
  brute: three('raider-brute'),
  chief: three('raider-chief'),
  swords: [...three('knight'), ...three('knight-sergeant'), ...three('knight-captain')],
  spear: three('knight-spear'),
  archer: three('knight-archer'),
  general: ['general'],
  'general-axe': ['general-axe'],
  'general-bow': ['general-bow'],
};
