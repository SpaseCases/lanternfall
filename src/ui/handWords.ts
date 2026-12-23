// 9n: what the prompt under the crosshair says of the general's hands (pure: no DOM).
import { HANDWORK } from '../sim/config.ts';
import { biting, reachOf, workBy } from '../sim/handwork.ts';
import { mendShort } from '../sim/repairs.ts';
import type { Building, SimState, Unit } from '../sim/types.ts';
import { nameOf } from './repairWords.ts';
import { inHand } from '../sim/upgrades.ts';

const fishes = (n: number): string => (n === 1 ? 'the fish' : `the ${n} fish`);

/** The prompt, or '' when there's nothing for his hands here. */
export function handSays(s: SimState, u: Unit): string {
  const g = s.general;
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
    case 'no': return 'Fished out: they come back in about a year';
    default: return '';
  }
}
