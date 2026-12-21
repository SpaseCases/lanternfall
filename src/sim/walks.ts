// 7j: on the walls. A second floor over some tiles: a finished stone wall's walk and every finished
// tower's floor. Archers and the general climb up by a tower's ladder or a stone wall's steps (from
// the keep's side only; a lone tower from any side), walk along it, and climb down again. Up top a
// raider's sword can't reach them and an archer shoots a third further. A man whose floor is torn
// down falls and is hurt. Pure: no DOM, no clock.

import { GRID, TILE, WALK } from './config.ts';
import { landBlocked } from './field.ts';
import { buildingAt, findBuilding, inGrid, keepOf, tileIndex, tileOfMetres } from './grid.ts';
import { towerKindAt, type TowerKind } from './towerKind.ts';
import type { Building, SimState, Squad, Unit } from './types.ts';

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Which tower stands at (x, y): a lone fire lookout, a log tower among palisades, a stone tower by stone. */
export function towerKind(s: SimState, x: number, y: number): TowerKind {
  return towerKindAt((a, b) => buildingAt(s, a, b), x, y).kind;
}

/** The floor's height up top on tile (x, y), or -1 if nobody can stand up there. */
export function deckAt(s: SimState, x: number, y: number): number {
  const b = buildingAt(s, x, y);
  if (!b || b.work > 0 || b.hp <= 0) return -1;
  if (b.kind === 'tower') return WALK.deck[towerKind(s, x, y)];
  if (b.kind === 'wall' && b.grade === 1) return WALK.deck.wall;
  return -1;
}

export const deckOf = (s: SimState, t: number): number => deckAt(s, t % GRID, Math.floor(t / GRID));
export const isHigh = (s: SimState, t: number): boolean => deckOf(s, t) >= 0;

/** Is (x, z) on a floor up top (within WALK.edge of a high tile)? The tile's floor height, or -1. */
export function deckUnder(s: SimState, x: number, z: number): number {
  const tx = tileOfMetres(x);
  const ty = tileOfMetres(z);
  const here = deckAt(s, tx, ty);
  if (here >= 0) return here;
  let best = -1;
  for (const [dx, dy] of N8) {
    const nx = tx + dx;
    const ny = ty + dy;
    if (!inGrid(nx, ny)) continue;
    const d = deckAt(s, nx, ny);
    if (d < 0) continue;
    const ex = x < nx * TILE ? nx * TILE - x : x > (nx + 1) * TILE ? x - (nx + 1) * TILE : 0;
    const ez = z < ny * TILE ? ny * TILE - z : z > (ny + 1) * TILE ? z - (ny + 1) * TILE : 0;
    if (ex * ex + ez * ez <= WALK.edge * WALK.edge) best = Math.max(best, d);
  }
  return best;
}

/** The high tile a man up top stands on: the tile under him, or the nearest high one within WALK.edge. */
export function deckTile(s: SimState, x: number, z: number): number {
  const tx = tileOfMetres(x);
  const ty = tileOfMetres(z);
  if (deckAt(s, tx, ty) >= 0) return tileIndex(tx, ty);
  let best = -1;
  let bd = WALK.edge * WALK.edge + 1e-9;
  for (const [dx, dy] of N8) {
    const nx = tx + dx;
    const ny = ty + dy;
    if (!inGrid(nx, ny) || deckAt(s, nx, ny) < 0) continue;
    const ex = x < nx * TILE ? nx * TILE - x : x > (nx + 1) * TILE ? x - (nx + 1) * TILE : 0;
    const ez = z < ny * TILE ? ny * TILE - z : z > (ny + 1) * TILE ? z - (ny + 1) * TILE : 0;
    if (ex * ex + ez * ez <= bd) {
      bd = ex * ex + ez * ez;
      best = tileIndex(nx, ny);
    }
  }
  return best;
}

/** How high a unit stands: its floor up top, eased up or down a ladder while it climbs. */
export function heightOf(s: SimState, u: Unit): number {
  if (u.climbTo < 0) return u.up ? Math.max(0, deckUnder(s, u.x, u.z)) : 0;
  const high = u.up ? deckTile(s, u.x, u.z) : u.climbTo;
  if (high < 0) return 0;
  const deck = Math.max(0, deckOf(s, high));
  const total = climbTicks(s, high);
  const left = Math.max(0, Math.min(1, u.climb / total));
  return u.up ? deck * left : deck * (1 - left);
}

/** Who may go up: the general and archers. Spearmen and swordsmen hold the ground. */
export function mayGoUp(u: Unit, squads?: Map<number, Squad> | Squad[]): boolean {
  if (u.kind === 'general') return true;
  if (u.kind !== 'soldier' || u.squad < 0 || !squads) return false;
  const q = squads instanceof Map ? squads.get(u.squad) : squads.find((v) => v.id === u.squad);
  return q?.type === 'archer';
}

function keepCentre(s: SimState): [number, number] {
  const k = keepOf(s);
  return k ? [k.x + 1.5, k.y + 1.5] : [GRID / 2, GRID / 2];
}

/** A walls-and-gates neighbour count: a tower with none is a lone lookout, climbed from any side. */
function alone(s: SimState, x: number, y: number): boolean {
  for (const [dx, dy] of N8) {
    const b = buildingAt(s, x + dx, y + dy);
    if (b && (b.kind === 'wall' || b.kind === 'gate')) return false;
  }
  return true;
}

/** Can a man stand on the ground at tile t (open, or only a lamp post; not river or mountain)? */
function openGround(s: SimState, t: number): boolean {
  if (landBlocked(s)[t]) return false;
  const id = s.grid[t]!;
  if (!id) return true;
  return findBuilding(s, id)?.kind === 'lamp';
}

/** Is ground tile g a foot of the high tile h: beside it, open, and on the keep's side (any side of a lone tower)? */
export function isFoot(s: SimState, h: number, g: number): boolean {
  const hx = h % GRID;
  const hy = Math.floor(h / GRID);
  const gx = g % GRID;
  const gy = Math.floor(g / GRID);
  if (Math.abs(hx - gx) + Math.abs(hy - gy) !== 1) return false;
  if (!openGround(s, g) || deckOf(s, h) < 0) return false;
  const b = buildingAt(s, hx, hy);
  if (b?.kind === 'tower' && alone(s, hx, hy)) return true;
  const [kx, ky] = keepCentre(s);
  return (gx + 0.5 - kx) ** 2 + (gy + 0.5 - ky) ** 2 < (hx + 0.5 - kx) ** 2 + (hy + 0.5 - ky) ** 2;
}

/** The feet of a high tile. */
function feetOf(s: SimState, h: number): number[] {
  const hx = h % GRID;
  const hy = Math.floor(h / GRID);
  const out: number[] = [];
  for (const [dx, dy] of N4) {
    if (!inGrid(hx + dx, hy + dy)) continue;
    const g = tileIndex(hx + dx, hy + dy);
    if (isFoot(s, h, g)) out.push(g);
  }
  return out;
}

export const climbTicks = (s: SimState, h: number): number => (h < 0 ? WALK.climbWall : buildingAt(s, h % GRID, Math.floor(h / GRID))?.kind === 'tower' ? WALK.climbTower : WALK.climbWall);

/** Start climbing up onto high tile h (from where the unit stands) or down onto ground tile g. */
export function startClimb(s: SimState, u: Unit, to: number): void {
  const from = u.up ? deckTile(s, u.x, u.z) : tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
  u.climbTo = to;
  u.climb = climbTicks(s, u.up ? from : to);
}

/** Breadth-first over joined high tiles (8 ways, as a diagonal walk joins at its corners) from `from`. */
function deckSearch(s: SimState, from: number, done: (t: number) => boolean, limit = 600): { at: number; first: number } | null {
  if (!isHigh(s, from)) return null;
  if (done(from)) return { at: from, first: from };
  const prev = new Map<number, number>([[from, -1]]);
  const queue = [from];
  for (let i = 0; i < queue.length && queue.length < limit; i++) {
    const t = queue[i]!;
    const x = t % GRID;
    const y = Math.floor(t / GRID);
    for (const [dx, dy] of N8) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inGrid(nx, ny)) continue;
      const n = tileIndex(nx, ny);
      if (prev.has(n) || deckAt(s, nx, ny) < 0) continue;
      // A diagonal step needs no corner tile: the walk runs straight through the corner.
      prev.set(n, t);
      if (done(n)) {
        let first = n;
        while (prev.get(first) !== from) first = prev.get(first)!;
        return { at: n, first };
      }
      queue.push(n);
    }
  }
  return null;
}

/** The way up to high tile h: a high tile joined to it with a foot, and that foot. */
export function wayUp(s: SimState, h: number, nearX: number, nearZ: number): { high: number; foot: number } | null {
  let best: { high: number; foot: number } | null = null;
  let bd = Infinity;
  deckSearch(s, h, (t) => {
    for (const g of feetOf(s, t)) {
      const d = ((g % GRID) + 0.5 - nearX / TILE) ** 2 + (Math.floor(g / GRID) + 0.5 - nearZ / TILE) ** 2;
      if (d < bd) {
        bd = d;
        best = { high: t, foot: g };
      }
    }
    return false;
  });
  return best;
}

/** Where to step next to cross the floor up top toward high tile `to` (the next tile's centre), or null if not joined. */
export function deckNext(s: SimState, from: number, to: number): number | null {
  const r = deckSearch(s, from, (t) => t === to);
  return r ? r.first : null;
}

/** The nearest way down from high tile `from`: the next tile to walk to, or the foot to climb down onto. */
export function wayDown(s: SimState, from: number): { next: number; foot: number } | null {
  const r = deckSearch(s, from, (t) => feetOf(s, t).length > 0);
  if (!r) return null;
  return { next: r.first, foot: r.at === from ? feetOf(s, from)[0]! : -1 };
}

/** Once a tick, before the brains: climbs run down and finish; a man whose floor is gone falls. */
export function stepWalks(s: SimState): void {
  for (const u of s.units) {
    if (u.hp <= 0) continue;
    if (u.climb < 0) u.climb++; // settling after a climb
    if (u.climbTo >= 0) {
      const goingUp = !u.up;
      // The building under the ladder is gone: the climb stops on the ground.
      const high = goingUp ? u.climbTo : deckTile(s, u.x, u.z);
      if (high < 0 || !isHigh(s, high)) {
        if (!goingUp) u.hp -= WALK.fall;
        u.up = false;
        u.climbTo = -1;
        u.climb = 0;
        continue;
      }
      if (--u.climb > 0) continue;
      if (u.climb < 0) u.climb = 0;
      const t = u.climbTo;
      u.x = ((t % GRID) + 0.5) * TILE;
      u.z = (Math.floor(t / GRID) + 0.5) * TILE;
      u.up = goingUp;
      u.climbTo = -1;
      u.climb = -WALK.settle;
      continue;
    }
    if (u.up && deckUnder(s, u.x, u.z) < 0) {
      u.up = false;
      u.hp -= WALK.fall;
    }
  }
}

/** Is a unit up top (or on a ladder): out of a raider's sword reach? */
export const offGround = (u: Unit): boolean => u.up || u.climbTo >= 0;

/** Building helper for tests and tools: a finished building's floor (or -1). */
export const deckOfBuilding = (s: SimState, b: Building): number => deckAt(s, b.x, b.y);
