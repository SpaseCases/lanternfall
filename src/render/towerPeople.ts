// 9l: a villager up in an archer tower, as drawn: turned to the raider the tower shoots at next, his bow drawn so
// that the string goes as the sim's arrow leaves. Reads the sim, never writes it.

import { LOOSE_AT } from '../data/villagerClips.ts';
import { BUILDINGS, TICK_HZ, TOWER, TOWER_CREW } from '../sim/config.ts';
import { buildingCentre } from '../sim/grid.ts';
import { towerPace } from '../sim/towerCrew.ts';
import type { SimState, Unit } from '../sim/types.ts';

/** How long the clip goes on after the string is loosed (s). */
const AFTER = 0.7;

export interface TowerPose {
  face: number;
  /** How far into the shot he is (s), or -1: he stands and watches. */
  shot: number;
}

/** One of an archer tower's villagers at their place, or null (on the way, or not one). */
export function towerPose(s: SimState, u: Unit, foes: readonly Unit[]): TowerPose | null {
  if (u.post < 0 || !u.up || u.climbTo >= 0) return null;
  const b = s.buildings.find((o) => o.id === u.post);
  if (!b || b.kind !== 'tower' || Math.abs(u.x - buildingCentre(b).x) > BUILDINGS.tower.size * 2) return null;
  const c = buildingCentre(b);
  let foe: Unit | null = null;
  let bd = Infinity;
  for (const f of foes) {
    const d = (f.x - c.x) ** 2 + (f.z - c.z) ** 2;
    if (f.hp > 0 && d < bd) (bd = d), (foe = f);
  }
  const face = foe ? Math.atan2(foe.x - u.x, foe.z - u.z) : Math.atan2(u.x - c.x, u.z - c.z);
  // The reload it was set to at the last shot, with the two of them up.
  const all = TOWER.reloadTicks / towerPace({ villagers: TOWER_CREW.men, archers: 0 });
  const left = b.cooldown / TICK_HZ, since = (all - b.cooldown) / TICK_HZ;
  if (b.cooldown > 0 && since >= 0 && since < AFTER) return { face, shot: LOOSE_AT + since };
  return { face, shot: foe && b.cooldown > 0 && left < LOOSE_AT && bd < (TOWER.range * 1.3) ** 2 ? LOOSE_AT - left : -1 };
}
