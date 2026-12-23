// A scripted test town for tests and headless tools: the keep inside a
// closed wall ring with a south gate, two archer towers, a woodcutter, a
// quarry and two houses. Built through the same commands the player uses.

import { GRID } from './config.ts';
import { finishAll } from './economy.ts';
import { addDeposit, clearDeposits } from './nodes.ts';
import { step } from './sim.ts';
import { addVillager, createState } from './state.ts';
import { OLD_OFFSET } from './raids.ts';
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
  const s = createState(seed, { territory: false });
  s.wood += 1000;
  s.stone += 200;
  // M5: the layout is fixed, so no deposit may be in its way, and the quarry gets its stone.
  clearDeposits(s, RING.min - 1, RING.min - 1, RING.max + 1, RING.max + 1);
  addDeposit(s, 'stone', RING.max - 5, Math.floor(GRID / 2) - 4);
  step(s, testTownCommands());
  // Built at once (no builders), as the M2 to M4 checks expect.
  finishAll(s);
  return s;
}

// ---- M2 siege layouts (no towers, so the check sees pure pathing) ----

export type SiegeLayout = 'closed' | 'gap' | 'double';
export const SIEGE_LAYOUTS: readonly SiegeLayout[] = ['closed', 'gap', 'double'];

/** A square ring of wall from (a, a) to (b, b). */
function ring(a: number, b: number): Command[] {
  return [
    { t: 'wall', x0: a, y0: a, x1: b, y1: a },
    { t: 'wall', x0: b, y0: a, x1: b, y1: b },
    { t: 'wall', x0: b, y0: b, x1: a, y1: b },
    { t: 'wall', x0: a, y0: b, x1: a, y1: a },
  ];
}

/** Outer ring tiles of each layout (the inner ring is INNER_RING, double only). */
// M6: the layouts sit in the middle of the bigger valley, OLD_OFFSET tiles in from where they were.
const O = OLD_OFFSET;
export const OUTER_RING = { closed: { min: 23 + O, max: 39 + O }, gap: { min: 23 + O, max: 39 + O }, double: { min: 19 + O, max: 43 + O } } as const;
export const INNER_RING = { min: 26 + O, max: 38 + O };
/** The gap layout's opening: two tiles in the east wall. */
export const GAP_TILES: ReadonlyArray<readonly [number, number]> = [[39 + O, 31 + O], [39 + O, 32 + O]];

/**
 * closed: one ring with a south gate. gap: the same ring with a two-tile
 * opening in the east wall. double: an outer and an inner ring, each with a
 * south gate. The keep sits at tiles 31..33.
 */
export function siegeTownCommands(layout: SiegeLayout): Command[] {
  const mid = Math.floor(GRID / 2);
  const o = OUTER_RING[layout];
  const cmds: Command[] = [...ring(o.min, o.max), { t: 'build', kind: 'gate', x: mid, y: o.max }];
  if (layout === 'gap') for (const [x, y] of GAP_TILES) cmds.push({ t: 'demolish', x, y });
  if (layout === 'double') cmds.push(...ring(INNER_RING.min, INNER_RING.max), { t: 'build', kind: 'gate', x: mid, y: INNER_RING.max });
  return cmds;
}

export function siegeTown(layout: SiegeLayout, seed: number): SimState {
  const s = createState(seed, { territory: false });
  s.wood += 2000;
  s.stone += 200;
  const o = OUTER_RING[layout];
  clearDeposits(s, o.min - 1, o.min - 1, o.max + 1, o.max + 1);
  step(s, siegeTownCommands(layout));
  finishAll(s);
  // The checks run their own raids: the schedule's never start.
  s.nextRaid = 1e6;
  return s;
}

/** 8a: a stone ring round the keep for the siege's set pieces: a south gate, a stair tower north and south, no shooters. `ballistas` engine towers with one each, crewed. */
export function siegeFort(seed: number, ballistas = 0): SimState {
  const s = siegeTown('closed', seed);
  s.wood = s.stone = 5000;
  s.iron = 500;
  s.food = 5000;
  const { min, max } = OUTER_RING.closed;
  for (const b of s.buildings.filter((o) => o.kind === 'wall' || o.kind === 'gate')) step(s, [{ t: 'upgrade', x: b.x, y: b.y }]);
  finishAll(s);
  const at = Math.floor((min + max) / 2);
  const wide = [[at + 3, min], [at - 5, max - 1], [min, at + 2], [max - 1, at - 3]].slice(0, ballistas) as [number, number][];
  step(s, [
    { t: 'build', kind: 'stairtower', x: at - 3, y: min }, { t: 'build', kind: 'stairtower', x: at + 3, y: max - 1 },
    ...wide.map(([x, y]) => ({ t: 'build' as const, kind: 'enginetower' as const, x, y })),
  ]);
  finishAll(s);
  for (let i = 0; i < ballistas * 2; i++) addVillager(s);
  step(s, wide.map(([x, y]) => ({ t: 'engine' as const, kind: 'ballista' as const, x, y })));
  return s;
}
