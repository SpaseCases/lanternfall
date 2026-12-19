// The player's building commands: place, drag a wall line, demolish.
// M5: a placed building is a site until builders finish it (src/sim/economy.ts). Its cost is
// paid when it's placed; the trees under it are cleared and their wood goes to the stores.
// Quarries must touch stone and mines ore; nothing else but walls and gates goes on a deposit.

import { BUILDINGS, REFUND, type BuildableKind } from './config.ts';
import { addToStores } from './stores.ts';
import { buildingAt, inGrid, lineTiles, tileIndex } from './grid.ts';
import { forestInReach } from './forester.ts';
import { clearUnder, depositUnder, digTiles } from './nodes.ts';
import { removeRoad } from './roads.ts';
import { addBuilding, emit, removeBuilding } from './state.ts';
import type { SimState } from './types.ts';
import { LAND_SAY, landProblem, onPlaced, type LandProblem } from './territory.ts';

export type BuildProblem = 'outside' | 'blocked' | 'wood' | 'stone' | 'deposit' | 'noStone' | 'noOre' | 'noForest' | Exclude<LandProblem, null> | null;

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
  const land = landProblem(s, kind, x, y);
  if (land) return land;
  if (kind === 'quarry' && digTiles(s, 'stone', x, y, def.size).length === 0) return 'noStone';
  if (kind === 'mine' && digTiles(s, 'ore', x, y, def.size).length === 0) return 'noOre';
  if (kind === 'forester' && !forestInReach(s, x, y)) return 'noForest';
  if (kind !== 'quarry' && kind !== 'mine' && kind !== 'wall' && kind !== 'gate' && depositUnder(s, x, y, def.size)) return 'deposit';
  if (s.wood < def.wood) return 'wood';
  if (s.stone < def.stone) return 'stone';
  return null;
}

export const PROBLEM_SAY: Record<Exclude<BuildProblem, null>, string> = {
  outside: 'That is outside the valley.',
  blocked: 'Something is already there.',
  wood: 'Not enough wood.',
  stone: 'Not enough stone.',
  deposit: 'A stone or ore deposit is there: only a quarry or a mine can go on it.',
  noStone: 'A quarry has to be on or beside a stone deposit.',
  noOre: 'A mine has to be on or beside an ore seam.',
  noForest: 'A forester plants only in forest regions of yours: no forest ground of yours is in its reach.',
  ...LAND_SAY,
};

export function build(s: SimState, kind: BuildableKind, x: number, y: number): boolean {
  const problem = buildProblem(s, kind, x, y);
  if (problem) {
    emit(s, 'denied', PROBLEM_SAY[problem]);
    return false;
  }
  if (kind === 'gate') {
    const old = buildingAt(s, x, y);
    if (old) removeBuilding(s, old);
  }
  s.wood -= BUILDINGS[kind].wood;
  s.stone -= BUILDINGS[kind].stone;
  const b = addBuilding(s, kind, x, y);
  addToStores(s, 'wood', clearUnder(s, b));
  onPlaced(s, b);
  return true;
}

/** The tiles a wall drag would fill: the line, minus tiles already taken (walls may cross deposits). */
export function wallPlan(s: SimState, x0: number, y0: number, x1: number, y1: number): Array<[number, number]> {
  return lineTiles(x0, y0, x1, y1).filter(([x, y]) => inGrid(x, y) && s.grid[tileIndex(x, y)] === 0 && !landProblem(s, 'wall', x, y));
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
    const b = addBuilding(s, 'wall', x, y);
    addToStores(s, 'wood', clearUnder(s, b));
    placed++;
  }
  return placed;
}

/** Demolish: a finished building gives half its cost back; a site that isn't finished gives it all. */
export function demolish(s: SimState, x: number, y: number): boolean {
  const b = buildingAt(s, x, y);
  // No building here: take up a road tile, if there is one.
  if (!b) return inGrid(x, y) && removeRoad(s, tileIndex(x, y));
  if (b.kind === 'keep') return false;
  const def = BUILDINGS[b.kind];
  const back = b.work > 0 ? 1 : REFUND;
  s.wood += Math.floor(def.wood * back);
  s.stone += Math.floor(def.stone * back);
  removeBuilding(s, b);
  return true;
}
