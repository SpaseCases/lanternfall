// 9u: the colour and the words of each kind of reach (pure): the drawing on the ground and the line that
// explains it use the same ones.

import type { Reach, ReachWhat } from '../sim/reach.ts';

export const REACH_LOOK: Record<ReachWhat, { colour: number; says: string }> = {
  water: { colour: 0x4fb4ff, says: 'Homes and workshops with water' },
  church: { colour: 0xffcf5a, says: 'Homes the church serves' },
  tavern: { colour: 0xff9d42, says: 'Homes the tavern serves' },
  shots: { colour: 0xff5a48, says: 'Shoots' },
  safe: { colour: 0xb59cff, says: 'Homes that feel safe' },
  light: { colour: 0xfff0a0, says: 'Lit at night' },
  wood: { colour: 0x9be070, says: 'Trees cut from here' },
  plants: { colour: 0x4fe08a, says: 'Trees planted, in a forest' },
  berries: { colour: 0xff6fa8, says: 'Bushes picked' },
  deer: { colour: 0xe0a870, says: 'Herds hunted: those whose home woods lie inside' },
  fields: { colour: 0xf0dc58, says: 'Fields must lie inside' },
  pasture: { colour: 0xa8e860, says: 'Pastures must lie inside' },
  repair: { colour: 0x62dcd2, says: 'Buildings kept in repair' },
  volley: { colour: 0xff5a48, says: 'The volley lands here' },
  dead: { colour: 0xc4d0e4, says: 'Dead fetched, graveyards used' },
};

/** What a reach means, in a few words; for shots also how far. */
export function reachSays(r: Reach): string {
  const { says } = REACH_LOOK[r.what];
  if (r.what !== 'shots') return says;
  return r.min ? `${says} from ${Math.round(r.min)} to ${Math.round(r.r)} m` : `${says} ${Math.round(r.r)} m`;
}
