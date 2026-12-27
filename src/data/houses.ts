// 9j: the six noble houses as the player reads them: original names, rulers and stories. The rules
// (each one's bonus, its crest to start from) are in src/sim/noble.ts.

import { NOBLE, type NobleId } from '../sim/noble.ts';

export interface HouseWords {
  name: string;
  ruler: string;
  /** One sentence (16). */
  story: string;
  bonus: string;
  /** How its walls look (7m). */
  walls: string;
}

export const HOUSES: Record<NobleId, HouseWords> = {
  frontier: {
    name: 'House Thornfield', ruler: 'Lady Maren Thornfield',
    story: 'Her family has started over in four valleys, and left a standing town in each.',
    bonus: `Buildings and upgrades go up ${NOBLE.build}% faster.`, walls: 'Fieldstone and peeled logs',
  },
  bastion: {
    name: 'House Garrick', ruler: 'Lord Osric Garrick',
    story: 'For three generations the Garricks held a border fort that nobody paid them to hold.',
    bonus: `Your soldiers have ${NOBLE.men}% more health.`, walls: 'Dressed stone and sharpened stakes',
  },
  merchant: {
    name: 'House Vellacourt', ruler: 'Dame Isaura Vellacourt',
    story: 'She bought her title with salt and kept it with good bookkeeping.',
    bonus: `${NOBLE.gold}% more gold from taxes, sales and market stalls.`, walls: 'Brick, limewash and painted logs',
  },
  royal: {
    name: 'House Aldermere', ruler: 'Prince Edric Aldermere',
    story: 'Ninth in line to a far throne, he asked for a valley instead of a pension.',
    bonus: `Your town is ${NOBLE.mood} points happier.`, walls: 'Dressed stone hung with painted shields',
  },
  highland: {
    name: 'House Craigmoor', ruler: 'Chief Una Craigmoor',
    story: 'Una found her first copper seam at eleven, by falling into it.',
    bonus: `${NOBLE.dug}% more stone, ore and coal from quarries and mines.`, walls: 'Fieldstone and heavy laid logs',
  },
  river: {
    name: 'House Fenwater', ruler: 'Lord Tobin Fenwater',
    story: 'The river took the Fenwaters’ house six times, and they always kept the seed dry.',
    bonus: `${NOBLE.grown}% more from fields and fishing.`, walls: 'Limewashed stone and peeled logs',
  },
};
