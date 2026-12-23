// 9g: what building something up gives, and who lives in a house.

import { BETTER, HOUSE, STORE_ADD, TAXES, TOWER } from '../sim/config.ts';
import type { Building, SimState } from '../sim/types.ts';
import { roomIn, squadsAt } from '../sim/upgrades.ts';

/** What the next step gives. */
export function betterSays(b: Building): string {
  switch (b.kind) {
    case 'house': return `Room for ${roomIn({ kind: 'house', grade: b.grade + 1 })}, not ${roomIn(b)}; happier people, who pay more tax`;
    case 'storehouse': return `Holds ${STORE_ADD * BETTER.store} of everything, not ${STORE_ADD}`;
    case 'barracks': return `Trains ${squadsAt(b) + BETTER.squads} squads, not ${squadsAt(b)}`;
    case 'tower': return `Shoots ${BETTER.range} m, not ${TOWER.range}, and stands up to more`;
    default: return `Works ${Math.round((BETTER.pace - 1) * 100)}% faster with the same people`;
  }
}

/** Who lives in a house, and the tax a better one pays. */
export function homeSays(s: SimState, b: Building): string {
  const n = s.units.filter((u) => u.kind === 'villager' && u.home === b.id).length;
  const tax = HOUSE.tax[b.grade]! * TAXES[s.tax]!;
  return `${n} of ${roomIn(b)} live here.${tax ? ` Pays ${tax} gold a day more than a hut.` : ''}`;
}
