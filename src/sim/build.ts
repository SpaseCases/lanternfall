// The player's building commands: place, drag a wall line, demolish.

import { BUILDINGS, REFUND, type BuildableKind } from './config.ts';
import { buildingAt, inGrid, lineTiles, tileIndex } from './grid.ts';
import { removeRoad } from './roads.ts';
import { addBuilding, emit, removeBuilding } from './state.ts';
import type { SimState } from './types.ts';

export type BuildProblem = 'outside' | 'blocked' | 'wood' | 'stone' | null;

/** Why a building can't go at (x, y), or null if it can. Gates may replace a wall segment. */
export function buildProblem(s: SimState, kind: BuildableKind, x: number, y: number): BuildProblem {
  const def = BUILDINGS[kind];
  for (let dy = 0; dy < def.size; dy++) {
    for (let dx = 0; dx < def.size; dx++) {
      if (!inGrid(x + dx, y + dy)) return 'outside';
      const id = s.grid[tileIndex(x + dx, y + dy)]!;
      if (id && !(kind === 'gate' && buildingAt(s, x, y)?.kind === 'wall')) return 'blocked';
    }
  }
  if (s.wood < def.wood) return 'wood';
  if (s.stone < def.stone) return 'stone';
  return null;
}

const SAY: Record<Exclude<BuildProblem, null>, string> = {
  outside: 'That is outside the valley.',
  blocked: 'Something is already there.',
  wood: 'Not enough wood.',
  stone: 'Not enough stone.',
};

export function build(s: SimState, kind: BuildableKind, x: number, y: number): boolean {
  const problem = buildProblem(s, kind, x, y);
  if (problem) {
    emit(s, 'denied', SAY[problem]);
    return false;
  }
  if (kind === 'gate') {
    const old = buildingAt(s, x, y);
    if (old) removeBuilding(s, old);
  }
  s.wood -= BUILDINGS[kind].wood;
  s.stone -= BUILDINGS[kind].stone;
  addBuilding(s, kind, x, y);
  return true;
}

/** The tiles a wall drag would fill: the line, minus tiles already taken. */
export function wallPlan(s: SimState, x0: number, y0: number, x1: number, y1: number): Array<[number, number]> {
  return lineTiles(x0, y0, x1, y1).filter(([x, y]) => inGrid(x, y) && s.grid[tileIndex(x, y)] === 0);
}

/** Fills a dragged line with wall segments, as far as the wood goes. Returns how many were placed. */
export function buildWall(s: SimState, x0: number, y0: number, x1: number, y1: number): number {
  const plan = wallPlan(s, x0, y0, x1, y1);
  const cost = BUILDINGS.wall.wood;
  let placed = 0;
  for (const [x, y] of plan) {
    if (s.wood < cost) {
      emit(s, 'denied', `Wood ran out: ${placed} of ${plan.length} wall segments built.`);
      break;
    }
    s.wood -= cost;
    addBuilding(s, 'wall', x, y);
    placed++;
  }
  return placed;
}

export function demolish(s: SimState, x: number, y: number): boolean {
  const b = buildingAt(s, x, y);
  // No building here: take up a road tile, if there is one.
  if (!b) return inGrid(x, y) && removeRoad(s, tileIndex(x, y));
  if (b.kind === 'keep') return false;
  const def = BUILDINGS[b.kind];
  s.wood += Math.floor(def.wood * REFUND);
  s.stone += Math.floor(def.stone * REFUND);
  removeBuilding(s, b);
  return true;
}
