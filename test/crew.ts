// Test help: people standing up in an archer tower, so that it shoots (9l: an empty one doesn't).
import { TOWER_CREW } from '../src/sim/config.ts';
import { buildingCentre } from '../src/sim/grid.ts';
import { addRaider } from '../src/sim/state.ts';
import type { Building, SimState, Unit } from '../src/sim/types.ts';

/** `n` villagers up in tower b, called up to it. They stay while a raid is on; without one, call stepTowers itself, not step. */
export function manned(s: SimState, b: Building, n: number = TOWER_CREW.men): Unit[] {
  const c = buildingCentre(b);
  return Array.from({ length: n }, () => Object.assign(addRaider(s, c.x, c.z, 20, -1), { kind: 'villager' as const, up: true, post: b.id, task: 'crew' as const }));
}
