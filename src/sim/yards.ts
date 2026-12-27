// Graveyards (9m): rectangles of tiles dragged out on free ground, like a field without a farmhouse. They aren't in
// `grid`: people walk over them, but nothing is built on them, and one with graves in it stays for good. A low wall
// runs round each with the same gaps as a field's fence (`gapAt`). Its first tiles are the raiders' pit, then one
// for a yew and a bench; each tile after them takes two graves, in the order they are dug, but for the way in (`porchTile`).

import { BUILDINGS, GRID, SEAT, TILE, YARD } from './config.ts';
import { isField } from './fields.ts';
import { inGrid, lampAt, tileIndex } from './grid.ts';
import type { LandProblem } from './landWords.ts';
import { clearTrees, depositUnder } from './nodes.ts';
import { isRoad } from './roads.ts';
import { seatLevel } from './seat.ts';
import { isPasture } from './pastures.ts';
import { emit, removeBuilding } from './state.ts';
import { addToStores } from './stores.ts';
import { landProblem } from './territory.ts';
import { isKept } from './waiting.ts';
import type { Graveyard, SimState } from './types.ts';

/** The graveyard tile t belongs to, or null. */
export function yardAt(s: SimState, t: number): Graveyard | null {
  if (!s.yards.length) return null;
  const x = t % GRID;
  const y = (t - x) / GRID;
  return s.yards.find((g) => x >= g.x && x < g.x + g.w && y >= g.y && y < g.y + g.h) ?? null;
}
export const isYard = (s: SimState, t: number): boolean => yardAt(s, t) !== null;
/** Is tile t field, graveyard or (9p) pasture: open ground, but taken? */
export const isLaid = (s: SimState, t: number): boolean => isField(s, t) || isYard(s, t) || isPasture(s, t);

type Size = Pick<Graveyard, 'w' | 'h'>;
export const gravesIn = (g: Size): number => Math.max(0, g.w * g.h - YARD.pit - YARD.kept) * YARD.graves;
export const gravesLeft = (g: Graveyard): number => gravesIn(g) - g.graves;

/** The tile kept free inside the front gap (+z), where the porch stands: its number, row by row. */
export const porchTile = (g: Size): number => (g.h - 1) * g.w + 1;

/** The tile grave i is dug on. */
export function graveTile(g: Graveyard, i: number): number {
  let k = YARD.pit + 1 + Math.floor(i / YARD.graves);
  if (k >= porchTile(g)) k++;
  return tileIndex(g.x + (k % g.w), g.y + Math.floor(k / g.w));
}
/** The middle of grave i, in metres. It lies along z, its head to the north. */
export function graveSpot(g: Graveyard, i: number): { x: number; z: number } {
  const t = graveTile(g, i);
  const x = t % GRID;
  return { x: (x + ((i % YARD.graves) + 0.5) / YARD.graves) * TILE, z: ((t - x) / GRID + 0.5) * TILE };
}
/** The middle of the raiders' pit, in metres. */
export const pitSpot = (g: Graveyard): { x: number; z: number } => ({ x: (g.x + YARD.pit / 2) * TILE, z: (g.y + 0.5) * TILE });

export type YardProblem = 'locked' | 'outside' | 'blocked' | 'road' | 'field' | 'yard' | 'pasture' | 'deposit' | 'small' | 'full' | Exclude<LandProblem, null> | null;

export const YARD_SAY: Record<'locked' | 'outside' | 'blocked' | 'road' | 'field' | 'yard' | 'pasture' | 'deposit' | 'small' | 'full', string> = {
  locked: `A graveyard needs a ${SEAT.names[SEAT.unlock.morgue]}: raise your main building first.`,
  outside: 'That is outside the valley.',
  blocked: 'Something stands there, or waits its turn to.',
  road: 'A road runs there: graveyards go beside roads.',
  field: 'A field is there: take it up first.',
  yard: 'There is a graveyard there already.',
  pasture: 'A pasture is there: take it up first.',
  deposit: 'Stone or ore lies there: no grave can be dug.',
  small: `A graveyard is at least ${YARD.least} by ${YARD.least}.`,
  full: `A graveyard is at most ${YARD.most} tiles.`,
};

export interface YardPlan {
  x: number;
  y: number;
  w: number;
  h: number;
  problem: YardProblem;
}

function groundOf(s: SimState, x: number, y: number): YardProblem {
  if (!inGrid(x, y)) return 'outside';
  const t = tileIndex(x, y);
  if ((s.grid[t] && !lampAt(s, x, y)) || isKept(s, t)) return 'blocked';
  if (isRoad(s, t)) return 'road';
  if (isField(s, t)) return 'field';
  if (isYard(s, t)) return 'yard';
  if (isPasture(s, t)) return 'pasture';
  if (depositUnder(s, x, y, 1)) return 'deposit';
  return landProblem(s, 'lamp', x, y);
}

/** What a drag between two tiles would lay, for the ghost and `dragYard`. */
export function yardPlan(s: SimState, x0: number, y0: number, x1: number, y1: number): YardPlan {
  const p: YardPlan = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0) + 1, h: Math.abs(y1 - y0) + 1, problem: null };
  if (seatLevel(s) < SEAT.unlock.morgue) return { ...p, problem: 'locked' };
  if (p.w < YARD.least || p.h < YARD.least) return { ...p, problem: 'small' };
  if (p.w * p.h > YARD.most) return { ...p, problem: 'full' };
  for (let y = p.y; y < p.y + p.h; y++) {
    for (let x = p.x; x < p.x + p.w; x++) {
      const why = groundOf(s, x, y);
      if (why) return { ...p, problem: why };
    }
  }
  return p;
}

/** The 'yard' command. */
export function dragYard(s: SimState, x0: number, y0: number, x1: number, y1: number, say: (p: Exclude<YardProblem, null>) => string): Graveyard | null {
  const p = yardPlan(s, x0, y0, x1, y1);
  if (p.problem) {
    emit(s, 'denied', say(p.problem));
    return null;
  }
  for (let y = p.y; y < p.y + p.h; y++) {
    for (let x = p.x; x < p.x + p.w; x++) {
      const l = lampAt(s, x, y);
      if (l) removeBuilding(s, l);
    }
  }
  addToStores(s, 'wood', clearTrees(s, p.x, p.y, p.w, p.h));
  s.ruins = s.ruins.filter((r) => !(r.x < p.x + p.w && p.x < r.x + BUILDINGS[r.kind].size && r.y < p.y + p.h && p.y < r.y + BUILDINGS[r.kind].size));
  const g: Graveyard = { id: s.nextId++, x: p.x, y: p.y, w: p.w, h: p.h, graves: 0, pit: 0, arms: [] };
  s.yards.push(g);
  s.gridRev++;
  return g;
}

/** Takes up a graveyard nobody lies in yet; one with graves stays. */
export function removeYard(s: SimState, g: Graveyard): boolean {
  if (g.graves + g.pit > 0) {
    emit(s, 'denied', 'The dead rest here: a graveyard with graves in it stays.');
    return false;
  }
  s.yards = s.yards.filter((o) => o !== g);
  s.gridRev++;
  return true;
}
