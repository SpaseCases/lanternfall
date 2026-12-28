// 9m: what the panels say about the morgue, a graveyard and the unburied. Pure, so the tests read it.

import { MORGUE, TILE } from '../sim/config.ts';
import { inside, lying } from '../sim/burials.ts';
import { buildingCentre } from '../sim/grid.ts';
import type { Building, Graveyard, SimState } from '../sim/types.ts';
import { gravesIn, gravesLeft, pitSpot, type YardPlan } from '../sim/yards.ts';

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The dead inside a morgue and those still lying out there ('' for other buildings). */
export function morgueSays(s: SimState, b: Building): string {
  if (b.kind !== 'morgue' || b.work > 0) return '';
  const out = s.dead.filter(lying).length;
  return `Holds ${inside(s, b).length} of ${MORGUE.holds}.${out ? ` ${count(out, 'body still lies', 'bodies still lie')} on your land.` : ''}`;
}

/** A graveyard's panel: its name, how full it is, and who lies in the pit. */
export function yardSays(s: SimState, g: Graveyard): [string, string, string] {
  const left = gravesLeft(g);
  return ['Graveyard', `${g.graves} of ${count(gravesIn(g), 'grave', 'graves')} dug`, `${g.pit ? `${count(g.pit, 'raider lies', 'raiders lie')} in the pit.` : 'The raiders\u2019 pit is empty.'}${left ? '' : ' It is full: drag out another.'}${morgueNear(s, g) ? '' : ' No morgue is near enough to use it.'}`];
}

/** Does a morgue's bier reach it? */
export const morgueNear = (s: SimState, g: Pick<Graveyard, 'x' | 'y'>): boolean => {
  const p = pitSpot({ ...g, id: 0, w: 0, h: 0, graves: 0, pit: 0, arms: [] });
  return s.buildings.some((b) => {
    const c = buildingCentre(b);
    return b.kind === 'morgue' && (c.x - p.x) ** 2 + (c.z - p.z) ** 2 <= (MORGUE.reach * TILE) ** 2;
  });
};

/** Beside the build bar while a graveyard is dragged. */
export const yardGhostSays = (s: SimState, p: YardPlan): string => `${p.w} × ${p.h} graveyard: free, ${gravesIn(p)} graves and a pit.${morgueNear(s, p) ? '' : ` It needs a morgue within ${MORGUE.reach} tiles`}`;
