// 28: what happens to the workplaces in a region the town has lost (its outpost fell or was taken down).
// They stop at once: `spent` in work.ts gives them no hands and says NOT_YOURS. Take the region back and
// they start again by themselves; leave it for LOST.ruin and they fall to ruin, which the builders put up
// again at the price of a burnt shell once the land is the town's again. Houses, storehouses, walls and
// towers stay the town's and go on as before (owner, 2026-12-27).

import { BUILDINGS, DAY_TICKS, LOST } from './config.ts';
import { retarget } from './raiderTactics.ts';
import { addRuin } from './repairs.ts';
import { emit, removeBuilding } from './state.ts';
import { claimedAt, regionAt, valleyOf } from './territory.ts';
import type { Building, Ruin, SimState } from './types.ts';

/** The tile a building counts by: its middle. */
const heart = (b: Pick<Building, 'kind' | 'x' | 'y'>): [number, number] => {
  const half = Math.floor(BUILDINGS[b.kind].size / 2);
  return [b.x + half, b.y + half];
};

/** Is this a workplace (or the site of one) on land the town doesn't hold? */
export const isLost = (s: SimState, b: Pick<Building, 'kind' | 'x' | 'y'>): boolean =>
  s.territory && BUILDINGS[b.kind].workers > 0 && !claimedAt(s, ...heart(b));

const inRegion = (s: SimState, b: Building | Ruin, r: number): boolean => regionAt(s, ...heart(b)) === r;

/** Was this ruin a place on land the town still doesn't hold? */
export const onLostLand = (s: SimState, u: Ruin): boolean => s.territory && !claimedAt(s, ...heart(u));

/** The workplaces in region r, and the sites of new ones. */
export const workplacesIn = (s: SimState, r: number): Building[] => s.buildings.filter((b) => BUILDINGS[b.kind].workers > 0 && inRegion(s, b, r));

/** The ones that stand still, because the town doesn't hold region r. */
export const stoppedIn = (s: SimState, r: number): Building[] => (s.regions[r]?.claimed === false ? workplacesIn(s, r) : []);

/** Days until what stands still in region r falls to ruin (0 if nothing will). */
export const daysLeft = (s: SimState, r: number): number => {
  const at = s.regions[r]?.lost ?? -1;
  return at < 0 ? 0 : Math.max(0, (at + LOST.ruin - s.tick) / DAY_TICKS);
};

/** Has the town workplaces, or the ruins of some, to win back in region r? */
export const worthBack = (s: SimState, r: number): boolean => stoppedIn(s, r).length > 0 || s.ruins.some((u) => u.left && inRegion(s, u, r));

const places = (n: number): string => (n === 1 ? 'the workplace' : `the ${n} workplaces`);

/** What the town is told when it loses region r. */
export function lossSays(s: SimState, r: number): string {
  const n = stoppedIn(s, r).length;
  const name = valleyOf(s).regions[r]!.name;
  if (!n) return `${name} is lost: its outpost is gone.`;
  return `${name} is lost: its outpost is gone, and ${places(n)} there ${n === 1 ? 'stands' : 'stand'} still. Take it back within ${LOST.ruin / DAY_TICKS} days or ${n === 1 ? 'it falls' : 'they fall'} to ruin.`;
}

/** Once a tick: a day's warning for land lost for a while, and the ruin at the end of it. */
export function stepLost(s: SimState): void {
  if (!s.territory) return;
  for (let r = 0; r < s.regions.length; r++) {
    const st = s.regions[r]!;
    if (st.claimed || st.lost < 0) continue;
    const age = s.tick - st.lost;
    if (age !== LOST.ruin - LOST.warn && age < LOST.ruin) continue;
    const gone = stoppedIn(s, r);
    const land = valleyOf(s).regions[r]!; // 26: a click on the message goes there
    const name = land.name;
    if (age < LOST.ruin) {
      if (gone.length) emit(s, 'regionLost', `${name} has been lost for ${age / DAY_TICKS} days: ${places(gone.length)} there will be ${gone.length === 1 ? 'a ruin' : 'ruins'} by this time tomorrow. An outpost there would save ${gone.length === 1 ? 'it' : 'them'}.`, land);
      continue;
    }
    st.lost = -1;
    if (!gone.length) continue;
    for (const b of gone) {
      s.stats.buildingsLost++;
      removeBuilding(s, b);
      retarget(s, b, true);
      addRuin(s, b, true, true);
    }
    emit(s, 'regionLost', `${name} was lost for too long: ${places(gone.length)} there ${gone.length === 1 ? 'has' : 'have'} fallen to ruin. Take it back, and builders put ${gone.length === 1 ? 'it' : 'them'} up again for half the price.`, land);
  }
}
