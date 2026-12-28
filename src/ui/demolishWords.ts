// 25: what the pointer says with the demolish tool in hand: what comes back, who loses his home, and how
// many clicks it takes. The amounts are the ones the sim pays (`refundOf` and the like). No DOM.

import { isSite, refundOf } from '../sim/build.ts';
import type { Resource } from '../sim/config.ts';
import { fieldAt, fieldRefund } from '../sim/fields.ts';
import { buildingAt, tileIndex } from '../sim/grid.ts';
import { workplacesIn } from '../sim/lostLand.ts';
import { pastureAt, pastureRefund } from '../sim/pastures.ts';
import { ruinAt } from '../sim/repairs.ts';
import { isRoad } from '../sim/roads.ts';
import { regionAt, valleyOf } from '../sim/territory.ts';
import type { SimState } from '../sim/types.ts';
import { waitingAt } from '../sim/waiting.ts';
import { yardAt } from '../sim/yards.ts';
import { nameOf } from './repairWords.ts';
import { GOOD_NAME } from './tipWords.ts';

/** "back: 10 wood, 5 stone", or that nothing does. */
export function backSays(back: Partial<Record<Resource, number>>): string {
  const some = (Object.entries(back) as [Resource, number][]).filter(([, n]) => n > 0).map(([r, n]) => `${n} ${GOOD_NAME[r].toLowerCase()}`);
  return some.length ? `back: ${some.join(', ')}` : 'nothing comes back';
}

/** What is under the pointer and what a click does to it, or null where there is nothing to take away. `armed`: it was clicked once. */
export function demolishSays(s: SimState, x: number, y: number, armed: boolean): string | null {
  if (waitingAt(s, x, y)) return 'It waits its turn and has cost nothing: click to call it off';
  const b = buildingAt(s, x, y);
  if (b) {
    if (b.kind === 'keep') return "Your main building can't be pulled down";
    const home = s.units.filter((u) => u.kind === 'villager' && u.home === b.id).length;
    // 28: his own outpost taken down loses the region like one that fell.
    const land = s.territory && b.kind === 'outpost' && !isSite(b) ? regionAt(s, b.x, b.y) : -1;
    const stops = land < 0 ? 0 : workplacesIn(s, land).length;
    const loses = land >= 0 && s.regions[land]?.outpost === b.id && `you lose ${valleyOf(s).regions[land]!.name}${stops ? `, and ${stops === 1 ? 'the workplace' : `the ${stops} workplaces`} there ${stops === 1 ? 'stops' : 'stop'}` : ''}`;
    const what = [`${nameOf(s, b)}: ${backSays(refundOf(s, b))}`, home && `${home} ${home === 1 ? 'person loses their' : 'people lose their'} home`, loses].filter(Boolean).join(' · ');
    return `${what}. ${isSite(b) ? 'Click to stop building it' : armed ? 'Click again to pull it down' : 'It takes two clicks'}`;
  }
  const t = tileIndex(x, y);
  const f = fieldAt(s, t);
  if (f) return `Field: ${backSays({ wood: fieldRefund(s, f) })}. Click to take it up`;
  const p = pastureAt(s, t);
  if (p) return `Pasture: ${backSays({ wood: pastureRefund(p) })}${p.flock.n > 0 ? ' · its herd is driven off' : ''}. Click to take it up`;
  const g = yardAt(s, t);
  if (g) return g.graves + g.pit > 0 ? 'The dead rest here: a graveyard with graves in it stays' : 'Graveyard: nobody lies here yet. Click to take it up';
  if (ruinAt(s, x, y)) return 'Rubble: click to clear it away';
  return isRoad(s, t) ? 'Road: click to take it up' : null;
}
