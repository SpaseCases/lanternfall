// 18: the words for building sites that wait their turn: on the ghost in hand, on the build bar, and
// for the one under the pointer. No DOM.

import { stepCost, wallTile } from '../sim/build.ts';
import { BUILDABLE, BUILDINGS, GRID, STONE_GRADE, WALK, type BuildableKind } from '../sim/config.ts';
import { costOf } from '../sim/seat.ts';
import { waitingAt } from '../sim/waiting.ts';
import type { SimState, Waiting } from '../sim/types.ts';
import { TOOL_NAMES, type Tool } from '../data/tools.ts';

interface Cost {
  wood: number;
  stone: number;
}
const costWords = (c: Cost): string => [c.wood && `${c.wood} wood`, c.stone && `${c.stone} stone`].filter(Boolean).join(', ');

/** Why a site placed now would wait: `why` from mustWait, `n` sites in line before it, `cost` what it takes. */
export function waitSays(why: 'line' | 'wood' | 'stone', n: number, cost: Cost): string {
  if (why === 'line') return `Will wait behind ${n === 1 ? 'the site' : `the ${n} sites`} already in line (${costWords(cost)})`;
  return `Will wait for ${why}: it takes ${costWords(cost)}`;
}

/** Why the building a tool places would have to wait now, or null: it's paid for at once, or it's a tool nothing waits for. */
export function toolWaits(s: SimState, t: Tool): 'line' | 'wood' | 'stone' | null {
  const wall = t === 'wall' || t === 'stonewall';
  if (!wall && !(BUILDABLE as readonly string[]).includes(t)) return null;
  if (s.waiting.length) return 'line';
  // A tower is the timber one until it's held beside stone.
  const c = t === 'tower' ? WALK.woodTower : t === 'stonewall' ? { wood: 0, stone: STONE_GRADE.wall.stone } : t === 'wall' ? { wood: BUILDINGS.wall.wood, stone: 0 } : costOf(s, t as BuildableKind);
  return s.wood < c.wood ? 'wood' : s.stone < c.stone ? 'stone' : null;
}

/** The line a grayed tool's tooltip ends with. */
export function toolWaitLine(s: SimState, t: Tool): string {
  const why = toolWaits(s, t);
  if (!why) return '';
  return why === 'line' ? `You can place it now: it waits behind the ${s.waiting.length} in line` : `You can place it now: it waits until there is enough ${why}`;
}

/** What a waiting site still has to be paid. */
function owed(s: SimState, w: Waiting): Cost {
  if (w.kind !== 'wall') return costOf(s, w.kind, w.x, w.y);
  const sum = { wood: 0, stone: 0 };
  for (const t of w.tiles) {
    const x = t % GRID;
    const y = (t - x) / GRID;
    const what = wallTile(s, w, x, y);
    if (!what) continue;
    const c = stepCost({ x, y, what }, w.grade);
    sum.wood += c.wood;
    sum.stone += c.stone;
  }
  return sum;
}

/** The site that waits under the pointer: "House: 2nd in line, takes 30 wood", or null. */
export function siteSays(s: SimState, hover: readonly [number, number] | null): string | null {
  const w = hover && s.waiting.length ? waitingAt(s, hover[0], hover[1]) : null;
  if (!w) return null;
  const n = s.waiting.indexOf(w);
  const name = TOOL_NAMES[w.kind === 'wall' && w.grade ? 'stonewall' : (w.kind as Tool)];
  const c = owed(s, w);
  const short = c.wood > s.wood ? 'wood' : 'stone';
  return `${name}: ${n ? `number ${n + 1} in line` : `next in line, waiting for ${short}`} (${costWords(c)})`;
}
