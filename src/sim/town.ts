// A scripted test town for tests and headless tools: the keep inside a
// closed wall ring with a south gate, two archer towers, a woodcutter, a
// quarry and two houses. Built through the same commands the player uses.

import { GRID } from './config.ts';
import { step } from './sim.ts';
import { createState } from './state.ts';
import type { Command, SimState } from './types.ts';

export const RING = { min: Math.floor(GRID / 2) - 9, max: Math.floor(GRID / 2) + 7 };

export function testTownCommands(): Command[] {
  const { min, max } = RING;
  const mid = Math.floor(GRID / 2);
  return [
    { t: 'wall', x0: min, y0: min, x1: max, y1: min },
    { t: 'wall', x0: max, y0: min, x1: max, y1: max },
    { t: 'wall', x0: max, y0: max, x1: min, y1: max },
    { t: 'wall', x0: min, y0: max, x1: min, y1: min },
    { t: 'build', kind: 'gate', x: mid, y: max },
    { t: 'build', kind: 'tower', x: min + 2, y: min + 2 },
    { t: 'build', kind: 'tower', x: max - 2, y: max - 2 },
    { t: 'build', kind: 'woodcutter', x: min + 3, y: mid + 2 },
    { t: 'build', kind: 'quarry', x: max - 4, y: mid - 4 },
    { t: 'build', kind: 'house', x: mid - 5, y: mid - 5 },
    { t: 'build', kind: 'house', x: mid + 3, y: mid + 3 },
  ];
}

/** A fresh state with the test town built (resources topped up first so every piece fits). */
export function testTown(seed: number): SimState {
  const s = createState(seed);
  s.wood += 1000;
  s.stone += 200;
  step(s, testTownCommands());
  return s;
}
