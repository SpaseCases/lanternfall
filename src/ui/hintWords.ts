// M10: what the first-time hints say and when (hints.ts draws them): one small note at a time, gone by itself once the player has done the thing,
// then one for each level of the main building with what it opens. Each is shown once in this browser.

import { TOOL_NAMES } from '../data/tools.ts';
import { key } from '../game/binds.ts';
import { SEAT, type BuildableKind } from '../sim/config.ts';
import { seatLevel, seatName } from '../sim/seat.ts';
import type { SimState } from '../sim/types.ts';

export interface Hint {
  id: string;
  title: string;
  text(trackpad: boolean): string;
  /** Shown only from here on. */
  when?(s: SimState): boolean;
  /** Done, so it goes (and never shows, if it was done already). */
  done?(s: SimState, looked: boolean): boolean;
}

const has = (...kinds: string[]) => (s: SimState): boolean => s.buildings.some((b) => kinds.includes(b.kind));
const price = (level: number): string => {
  const c = SEAT.raise[level]!;
  return [`${c.wood} wood`, `${c.stone} stone`, ...(c.gold ? [`${c.gold} gold`] : [])].join(', ').replace(/, ([^,]*)$/, ' and $1');
};
/** The buildings a level of the main building opens, by name. */
export const opens = (level: number): string[] => [
  ...(level === SEAT.stoneWall ? [TOOL_NAMES.stonewall] : []),
  ...(Object.keys(SEAT.unlock) as BuildableKind[]).filter((k) => SEAT.unlock[k] === level).map((k) => TOOL_NAMES[k]),
];

const levelHint = (level: number): Hint => ({
  id: `level${level}`,
  title: level === 0 ? 'Your camp can grow' : `You have a ${seatName(level)}`,
  text: () => {
    const land = SEAT.regions[level]!;
    const now = level === 0 ? 'A camp holds one region.' : `It holds ${land === Infinity ? 'every region you can take' : `${land} regions`}.`;
    const fresh = level > 0 && opens(level).length ? ` New to build: ${opens(level).join(', ').toLowerCase()}.` : '';
    const next = level < 3 ? ` Once ${SEAT.raise[level + 1]!.people} people live here, raise it to a ${seatName(level + 1)} for ${price(level + 1)}, with the button above.` : '';
    return now + fresh + next;
  },
  when: (s) => s.territory && seatLevel(s) === level && (level > 0 || has('tower', 'wall')(s)),
  done: (s) => s.territory && seatLevel(s) > level,
});

export const HINTS: readonly Hint[] = [
  {
    id: 'look', title: 'Look round your valley',
    text: (pad) => (pad ? `Slide two fingers to move, pinch to zoom, and press ${key('turnLeft')} or ${key('turnRight')} to turn.` : `${key('up')}, ${key('left')}, ${key('down')} and ${key('right')} move the view, the wheel zooms, and dragging with the right button turns it.`),
    done: (_s, looked) => looked,
  },
  { id: 'house', title: 'Homes for your people', text: () => 'Pick a house from Homes and put it near your main building: it lays its own short road there. For a longer one, click its two ends with a road from the Roads tab. Each house has room for two more villagers.', done: has('house') },
  { id: 'food', title: 'Something to eat', text: () => 'A gatherer’s hut near berry bushes, from the Food tab, feeds a few. A farmhouse, from Farming, brings in the harvest that lasts the winter.', done: has('gatherer', 'farm', 'hunter', 'fisher') },
  { id: 'wood', title: 'Wood for everything', text: () => 'Put a woodcutter from the Work tab beside trees. The storehouse, once you have one, gives it more room.', done: has('woodcutter') },
  { id: 'defend', title: 'Raiders will come', text: () => 'The horn blows a day before a raid. Villagers climb an archer tower and shoot, and a palisade slows raiders down. Both are under Walls.', done: has('tower', 'wall') },
  { id: 'general', title: 'Be the general', text: () => `Press ${key('general')} to see the town through your general’s eyes and fight beside your men. ${key('general')} again brings you back up.`, when: has('tower', 'wall'), done: (s) => s.general.driven },
  levelHint(0), levelHint(1), levelHint(2), levelHint(3),
  {
    id: 'squads', title: 'Your first squad',
    text: (pad) => (pad ? `Click a soldier to choose his squad. Press ${key('order')} and click to send them, or drag to lay their line. Click raiders to attack.` : 'Click a soldier to choose his squad. Right-click sends them, a right-drag lays their line, and a right-click on raiders attacks.'),
    when: (s) => s.squads.some((q) => !q.side),
  },
];

/** The hint to show now, or null; those already done are added to `seen` on the way. */
export function nextHint(s: SimState, looked: boolean, seen: Set<string>): Hint | null {
  if (s.outcome !== 'playing') return null;
  for (const h of HINTS) {
    if (seen.has(h.id)) continue;
    if (h.done?.(s, looked)) seen.add(h.id);
    else if (!h.when || h.when(s)) return h;
  }
  return null;
}
