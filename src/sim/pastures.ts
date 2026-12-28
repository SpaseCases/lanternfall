// Pastures (9p): rectangles of grass dragged round a byre, each with a herd of sheep or cows. Like fields they
// aren't in `grid`: people walk over them, nothing is built on them, and a fence with the same gaps runs round
// each (`fenceCuts` in fields.ts). What lives on them is livestock.ts.

import { BUILDINGS, GRID, LIVESTOCK, PASTURE, REFUND, type Grazer } from './config.ts';
import { tileTaken, type FieldProblem } from './fields.ts';
import { lampAt, tileIndex } from './grid.ts';
import { freshFlock, roomOn } from './livestock.ts';
import { clearTrees } from './nodes.ts';
import { emit, removeBuilding } from './state.ts';
import { addToStores } from './stores.ts';
import type { Building, Pasture, SimState } from './types.ts';

/** The pasture tile t belongs to, or null. */
export function pastureAt(s: SimState, t: number): Pasture | null {
  if (!s.pastures.length) return null;
  const x = t % GRID;
  const y = (t - x) / GRID;
  return s.pastures.find((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) ?? null;
}
export const isPasture = (s: SimState, t: number): boolean => pastureAt(s, t) !== null;
export const pasturesOf = (s: SimState, byre: number): Pasture[] => s.pastures.filter((p) => p.byre === byre);

/** What the fence round a pasture costs, in wood. */
export const pasturePrice = (p: Pick<Pasture, 'w' | 'h'>): number => Math.ceil((p.w + p.h) * 2 * PASTURE.fence);

export type PastureProblem = Exclude<FieldProblem, 'noFarm'> | 'noByre';

export const PASTURE_SAY: Record<'outside' | 'blocked' | 'road' | 'field' | 'yard' | 'pasture' | 'deposit' | 'small' | 'noByre' | 'full' | 'wood', string> = {
  outside: 'That is outside the valley.',
  blocked: 'Something stands there, or waits its turn to.',
  road: 'A road runs there: pastures go beside roads.',
  field: 'A field is there: take it up first.',
  yard: 'There is a graveyard there.',
  pasture: 'There is a pasture there already.',
  deposit: 'Stone or ore lies there: no grass will grow.',
  small: `A pasture is at least ${PASTURE.least} by ${PASTURE.least}.`,
  noByre: `A pasture has to lie within ${PASTURE.reach} tiles of a byre.`,
  full: `One byre keeps at most ${PASTURE.most} tiles of pasture: build another.`,
  wood: 'Not enough wood for the fence.',
};

export interface PasturePlan {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The byre whose keepers would tend it, or -1. */
  byre: number;
  wood: number;
  problem: PastureProblem;
}

function inReach(b: Building, p: Pick<Pasture, 'x' | 'y' | 'w' | 'h'>): boolean {
  const n = BUILDINGS.byre.size;
  return p.x >= b.x - PASTURE.reach && p.y >= b.y - PASTURE.reach && p.x + p.w <= b.x + n + PASTURE.reach && p.y + p.h <= b.y + n + PASTURE.reach;
}

/** What a drag between two tiles would lay, for the ghost and `dragPasture`. */
export function pasturePlan(s: SimState, x0: number, y0: number, x1: number, y1: number): PasturePlan {
  const p: PasturePlan = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0) + 1, h: Math.abs(y1 - y0) + 1, byre: -1, wood: 0, problem: null };
  p.wood = pasturePrice(p);
  let near = false;
  let best = Infinity;
  for (const b of s.buildings) {
    if (b.kind !== 'byre' || !inReach(b, p)) continue;
    near = true;
    if (pasturesOf(s, b.id).reduce((a, o) => a + o.w * o.h, 0) + p.w * p.h > PASTURE.most) continue;
    const d = (b.x + 1 - p.x - p.w / 2) ** 2 + (b.y + 1 - p.y - p.h / 2) ** 2;
    if (d >= best) continue;
    best = d;
    p.byre = b.id;
  }
  if (p.w < PASTURE.least || p.h < PASTURE.least) return { ...p, problem: 'small' };
  if (p.byre < 0) return { ...p, problem: near || p.w * p.h > PASTURE.most ? 'full' : 'noByre' };
  for (let y = p.y; y < p.y + p.h; y++) {
    for (let x = p.x; x < p.x + p.w; x++) {
      const why = tileTaken(s, x, y);
      if (why) return { ...p, problem: why as PastureProblem };
    }
  }
  if (s.wood < p.wood) p.problem = 'wood';
  return p;
}

/** The 'pasture' command: a fenced pasture with its first few animals. */
export function dragPasture(s: SimState, x0: number, y0: number, x1: number, y1: number, kind: Grazer, say: (p: Exclude<PastureProblem, null>) => string): Pasture | null {
  const p = pasturePlan(s, x0, y0, x1, y1);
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
  s.wood -= p.wood;
  addToStores(s, 'wood', clearTrees(s, p.x, p.y, p.w, p.h));
  s.ruins = s.ruins.filter((r) => !(r.x < p.x + p.w && p.x < r.x + BUILDINGS[r.kind].size && r.y < p.y + p.h && p.y < r.y + BUILDINGS[r.kind].size));
  const flock = freshFlock(kind);
  const o: Pasture = { id: s.nextId++, byre: p.byre, x: p.x, y: p.y, w: p.w, h: p.h, hay: 0, flock };
  flock.n = Math.min(LIVESTOCK[kind].found, roomOn(o));
  s.pastures.push(o);
  s.gridRev++;
  return o;
}

/** The wood that comes back for a pasture taken up. */
export const pastureRefund = (p: Pasture): number => Math.floor(pasturePrice(p) * REFUND);

/** Takes up a pasture; half its fence's wood comes back, and the herd is driven off. */
export function removePasture(s: SimState, p: Pasture): void {
  s.wood += pastureRefund(p);
  s.pastures = s.pastures.filter((o) => o !== p);
  s.gridRev++;
}

/** A byre is gone, and its pastures with it. */
export function dropPastures(s: SimState, byre: number): void {
  s.pastures = s.pastures.filter((p) => p.byre !== byre);
}

/** A tile of pasture p for its keeper to work on (another as the day goes on, so he gets about). */
export function pastureTile(s: SimState, p: Pasture, worker: number): number {
  const k = (Math.floor(s.tick / 97) + worker * 7) % (p.w * p.h);
  return tileIndex(p.x + (k % p.w), p.y + Math.floor(k / p.w));
}
