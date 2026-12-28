// 25: the words of the tool that builds up a street of houses: how many, for how much, and what's left. No DOM.

import { seatName } from '../sim/seat.ts';
import type { StreetPlan } from '../sim/upgrades.ts';

const houses = (n: number): string => `${n} ${n === 1 ? 'house' : 'houses'}`;

/** What letting go would do. `boxed`: how many houses the box holds; `dragging`: is it being dragged? */
export function streetSays(p: StreetPlan, boxed: number, dragging: boolean): string {
  if (!boxed) return dragging ? 'No houses in the box' : 'Drag a box over the houses to build up';
  const more: string[] = [];
  if (p.left) more.push(`${p.now.length ? `${houses(p.left)} more` : houses(p.left)} can't be paid for yet`);
  if (p.locked) more.push(`${houses(p.locked)} ${p.locked === 1 ? 'waits' : 'wait'} for a ${seatName(p.level)}`);
  if (!p.now.length) return more.length ? more.join('. ') : `${boxed === 1 ? "This house can't" : "These houses can't"} be built up now`;
  const cost = [p.wood && `${p.wood} wood`, p.stone && `${p.stone} stone`].filter(Boolean).join(', ');
  return [`${houses(p.now.length)}: ${cost}`, ...more, dragging ? 'Let go to order' : 'Click, or drag a box over more'].join('. ');
}
