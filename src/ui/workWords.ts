// 25: what a workplace's panel says of its workers, and the words of the list of stuck workplaces. No DOM.

import { roomFor } from '../sim/engines.ts';
import type { Building, SimState } from '../sim/types.ts';
import { farmsSay, farmsShort, spent, type Stuck } from '../sim/work.ts';
import { nameOf } from './repairWords.ts';

/** Does the panel have the workers' row? Not for a site, a building nobody works in, or an engine's crew (it has its own panel). */
export const hasWork = (b: Building): boolean => !b.engine && b.work === 0 && roomFor(b) > 0;

/** "Workers 1 of 2". */
export const workersSay = (b: Building): string => `Workers ${b.workers.length} of ${roomFor(b)}`;

/** The number a press on − (-1) or + (1) sets: from the player's own number, or from who is there now. */
export const pressed = (b: Building, by: number): number => Math.max(0, Math.min(roomFor(b), (b.set ? b.staff : b.workers.length) + by));

/** Why fewer work there than it takes, or ''. What it has run out of says its own note. */
export function shortSays(s: SimState, b: Building): string {
  if (!hasWork(b) || b.fire > 0 || b.workers.length >= Math.min(b.staff, roomFor(b)) || spent(s, b)) return '';
  const none = b.set ? `You set ${b.staff}, but no hands are left` : 'No hands are left';
  if (s.reserve > 0) return `${none}: ${s.reserve} ${s.reserve === 1 ? 'is' : 'are'} kept free to build and haul (Free hands, in the Stores sheet).`;
  const others = s.buildings.some((o) => o !== b && o.set && o.workers.length);
  if (b.set) return `${none}: ${others ? 'the other numbers you set come first' : 'the town has too few people'}.`;
  return `${none}: ${others ? 'the numbers you set come first' : 'other work comes first'}.`;
}

/** The warning on the farms' panels and on the ones that hold the hands they lack, or ''. */
export function farmWarning(s: SimState, b: Building): string {
  if (b.kind !== 'farm' && !(b.set && b.workers.length)) return '';
  const n = farmsShort(s);
  return n ? farmsSay(n) : '';
}

export const stuckTitle = (n: number): string => `${n} ${n === 1 ? 'workplace is' : 'workplaces are'} stuck`;

/** A line of the list: the workplace's name and why it is stuck. */
export function stuckLine(s: SimState, p: Stuck): { name: string; why: string } {
  const b = s.buildings.find((o) => o.id === p.id);
  return { name: b ? nameOf(s, b) : '', why: p.why };
}
