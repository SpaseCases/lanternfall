// 9n: what the prompt under the crosshair says of the general's hands (pure: no DOM).
import { HANDWORK, WEAPON_ORDER, type WeaponName } from '../sim/config.ts';
import { canHold, handsFull } from '../sim/gear.ts';
import { kindleAt } from '../sim/nightCamp.ts';
import { biting, reachOf, treeBy, workBy } from '../sim/handwork.ts';
import { mendShort } from '../sim/repairs.ts';
import type { Building, General, SimState, Unit } from '../sim/types.ts';
import { nameOf } from './repairWords.ts';
import { inHand } from '../sim/upgrades.ts';

/** 16: a weapon's slot on the general's HUD: none when it isn't his; `off` (gray) when it is, but not usable where he is, like the axe in the saddle. */
export const slotOf = (g: General, w: WeaponName): 'none' | 'off' | 'ready' => (!g.owned.includes(w) ? 'none' : canHold(g, w) ? 'ready' : 'off');
/** 16: the number keys of the weapons he has. Each keeps its own number, so the bow is always 4. */
export const slotKeys = (g: General): string => WEAPON_ORDER.flatMap((w, i) => (g.owned.includes(w) ? [String(i + 1)] : [])).join(', ');

const fishes = (n: number): string => (n === 1 ? 'the fish' : `the ${n} fish`);

/** The prompt, or '' when there's nothing for his hands here. */
export function handSays(s: SimState, u: Unit): string {
  const g = s.general;
  // 31: a siege engine in the sleeping camp.
  const mark = kindleAt(s, u);
  if (mark) {
    const what = mark.engine === 'tower' ? 'siege tower' : mark.engine || 'ram';
    if (g.burnt) return 'One engine a trip: get home first';
    if (g.mounted) return `E · Get off, to set the ${what} alight`;
    if (!handsFull(g)) return g.kindle > 0 ? 'Keep holding' : `Hold E · Set the ${what} alight with your torch`;
  }
  const r = reachOf(s, u);
  const name = (b: Building): string => nameOf(s, b).toLowerCase();
  if (g.tool === 'rod' && r?.do !== 'put') {
    if (biting(g)) return 'Click!';
    if (g.line) return 'Wait for the float to go under · E put the rod away';
    return g.fish >= HANDWORK.fish.most ? 'The line is full: take them to a fishing hut · E put the rod away' : 'Click to cast · E put the rod away';
  }
  if (g.tool === 'hammer') {
    const b = workBy(s, u, true);
    if (!b) return 'E · Put the hammer away';
    if (!inHand(b) && mendShort(s, b)) return 'Not enough wood or stone to mend it · E put the hammer away';
    return `Hold left to ${inHand(b) ? 'build' : 'mend'} the ${name(b)} · E put the hammer away`;
  }
  if (g.tool === 'hatchet' && r?.do !== 'shoulder') return treeBy(s, u, g.tree) >= 0 ? 'Hold left to fell the tree · E put the hatchet away' : 'E · Put the hatchet away';
  if (!r) return '';
  switch (r.do) {
    case 'lift': return 'E · Pick up the deer';
    case 'take': return `E · Pick up ${fishes(s.catches.find((c) => c.id === r.id)?.n ?? 1)}`;
    case 'put': return g.deer >= 0 ? 'E · Put the deer on the bench' : `E · Put ${fishes(g.fish)} down for the fisher`;
    case 'down': {
      const hut = r.what === 'deer' ? 'hunting' : 'fishing';
      const why = r.full ? ` (the ${hut} hut has no room yet)` : r.lacks ? ` (no ${hut} hut to take ${r.what === 'deer' ? 'it' : 'them'} to: it spoils in a day)` : '';
      return `E · Set down ${r.what === 'deer' ? 'the deer' : fishes(g.fish)}${why}`;
    }
    case 'build': return `E · Help build the ${name(r.b)}`;
    case 'mend': return `E · Mend the ${name(r.b)}`;
    case 'fish': return 'E · Fish';
    case 'chop': return 'E · Take out the hatchet';
    case 'shoulder': return 'E · Shoulder the logs';
    case 'store': return `E · Put down ${g.logs} wood`;
    case 'unload': return `E · Set down the logs (${r.full ? 'the stores are full of wood' : { yes: 'a woodcutter will fetch them', far: 'too far out for a woodcutter to fetch', none: 'no woodcutter to fetch them' }[r.fetched]})`;
    case 'no': return 'Fished out: they come back in about a year';
    default: return '';
  }
}
