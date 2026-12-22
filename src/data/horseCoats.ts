// 7g: the horse's coats, all twelve in the game (owner, 2026-12-21: "Keep all"). Each is a body of its own
// (public/units/<body>.bin, painted by tools/bake/coats.ts) that shares the horse's movements.
export const HORSE_COATS = ['bay', 'dark-bay', 'chestnut', 'palomino', 'dun', 'black', 'grey', 'white', 'blue-roan', 'bay-pinto', 'black-pinto', 'spotted'] as const;
export type HorseCoat = (typeof HORSE_COATS)[number];
/** The body file of a coat; the bay is the horse as it came. */
export const horseBody = (coat: HorseCoat): string => (coat === 'bay' ? 'horse' : `horse-${coat}`);
/** How often each coat turns up: plain ones common, patched and spotted ones a treat. */
const SHARE: Record<HorseCoat, number> = { bay: 20, 'dark-bay': 14, chestnut: 15, palomino: 6, dun: 9, black: 9, grey: 9, white: 4, 'blue-roan': 5, 'bay-pinto': 4, 'black-pinto': 3, spotted: 2 };
const ALL = HORSE_COATS.reduce((s, c) => s + SHARE[c], 0);
/** A horse's coat from a steady random number of its own, 0 up to 1. */
export function coatFor(r: number): HorseCoat {
  let x = r * ALL;
  for (const c of HORSE_COATS) if ((x -= SHARE[c]) < 0) return c;
  return 'bay';
}
