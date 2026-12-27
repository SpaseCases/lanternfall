// 18: building sites that wait for their turn (`s.waiting`, oldest first). One that can't be paid for when it's
// placed, or that comes behind another, takes a place in line; the front one is paid in full once the stores have
// enough (`payLine` in build.ts). Until then nothing stands there: people walk through it, raiders pass it by, and it
// has cost nothing. Its ground is kept free for it, though. A dragged wall is one place in line, paid piece by piece.

import { BUILDINGS, GRID, type BuildableKind } from './config.ts';
import { inGrid, tileIndex } from './grid.ts';
import type { SimState, Waiting } from './types.ts';

/** What waits on a tile: nothing, a building, a wall, or a gate (roads run on through a gate, and gates and towers go on a wall). */
export const FREE = 0;
export const SITE = 1;
export const WALL = 2;
export const GATE = 3;

/** The tiles a waiting site keeps. */
export function waitingTiles(w: Waiting): number[] {
  if (w.kind === 'wall') return w.tiles;
  const n = BUILDINGS[w.kind].size;
  return Array.from({ length: n * n }, (_, i) => tileIndex(w.x + (i % n), w.y + Math.floor(i / n)));
}

const NONE = new Uint8Array(GRID * GRID);
const masks = new WeakMap<SimState, { rev: number; mask: Uint8Array }>();

/** What waits on every tile (cached per gridRev: the line's changes raise it too). */
export function waitingMask(s: SimState): Uint8Array {
  if (!s.waiting.length) return NONE;
  let m = masks.get(s);
  if (!m || m.rev !== s.gridRev) {
    const mask = new Uint8Array(GRID * GRID);
    // A tower waiting on a waiting wall's tile hides the wall there.
    for (const w of s.waiting) for (const t of waitingTiles(w)) if (w.kind !== 'wall' || !mask[t]) mask[t] = w.kind === 'wall' ? WALL : w.kind === 'gate' ? GATE : SITE;
    masks.set(s, (m = { rev: s.gridRev, mask }));
  }
  return m.mask;
}

/** Is tile t kept for a site that waits? */
export const isKept = (s: SimState, t: number): boolean => waitingMask(s)[t] !== FREE;

/** Does a site that waits keep `kind` off tile t? Gates and towers may go on a wall that waits, as they do on one that stands. */
export function keptFrom(s: SimState, kind: BuildableKind, t: number): boolean {
  const w = waitingMask(s)[t]!;
  return w !== FREE && !(w === WALL && (kind === 'gate' || kind === 'tower'));
}

/** Does a site that waits keep a road off tile t? One may cross a wall that waits: it becomes a gate there. */
export const keptFromRoad = (s: SimState, t: number): boolean => waitingMask(s)[t] === SITE;

/** The site that waits on tile (x, y), or null (a tower on a waiting wall before the wall). */
export function waitingAt(s: SimState, x: number, y: number): Waiting | null {
  if (!inGrid(x, y) || !isKept(s, tileIndex(x, y))) return null;
  const t = tileIndex(x, y);
  return s.waiting.find((w) => w.kind !== 'wall' && waitingTiles(w).includes(t)) ?? s.waiting.find((w) => waitingTiles(w).includes(t)) ?? null;
}

/** Adds a site at the back of the line. */
export function joinLine(s: SimState, w: Omit<Waiting, 'id'>): void {
  s.waiting.push({ id: s.nextId++, ...w });
  s.gridRev++;
}

/** Takes a site out of the line; it has cost nothing, so it gives nothing back. */
export function leaveLine(s: SimState, w: Waiting): void {
  s.waiting = s.waiting.filter((o) => o !== w);
  s.gridRev++;
}
