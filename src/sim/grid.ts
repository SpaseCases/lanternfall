// Tile helpers. Tile (x, y) covers metres [x*TILE, (x+1)*TILE) east and
// [y*TILE, (y+1)*TILE) south; world z is the tile's y.

import { BUILDINGS, GRID, TILE } from './config.ts';
import type { Building, SimState } from './types.ts';

export const inGrid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < GRID && y < GRID;
export const tileIndex = (x: number, y: number): number => y * GRID + x;
export const tileOfMetres = (m: number): number => Math.min(GRID - 1, Math.max(0, Math.floor(m / TILE)));
export const tileCentre = (t: number): number => (t + 0.5) * TILE;

export function buildingAt(state: SimState, x: number, y: number): Building | null {
  if (!inGrid(x, y)) return null;
  const id = state.grid[tileIndex(x, y)]!;
  return id ? findBuilding(state, id) : null;
}

/** 7i: the lamp post on tile (x, y), if one stands there: it gives way to a building, wall or road put over it. */
export function lampAt(state: SimState, x: number, y: number): Building | null {
  const b = buildingAt(state, x, y);
  return b && b.kind === 'lamp' ? b : null;
}

export function findBuilding(state: SimState, id: number): Building | null {
  for (const b of state.buildings) if (b.id === id) return b;
  return null;
}

/** Centre of a building's footprint, in metres. */
export function buildingCentre(b: Pick<Building, 'kind' | 'x' | 'y'>): { x: number; z: number } {
  const half = (BUILDINGS[b.kind].size * TILE) / 2;
  return { x: b.x * TILE + half, z: b.y * TILE + half };
}

/** Distance in metres from a point to the nearest edge of a building's footprint (0 inside). */
export function distToBuilding(b: Building, x: number, z: number): number {
  const s = BUILDINGS[b.kind].size * TILE;
  const x0 = b.x * TILE;
  const z0 = b.y * TILE;
  const dx = x < x0 ? x0 - x : x > x0 + s ? x - (x0 + s) : 0;
  const dz = z < z0 ? z0 - z : z > z0 + s ? z - (z0 + s) : 0;
  return Math.sqrt(dx * dx + dz * dz);
}

export function keepOf(state: SimState): Building | null {
  for (const b of state.buildings) if (b.kind === 'keep') return b;
  return null;
}

/** Tiles on a line between two tiles (Bresenham; diagonal steps are sealed because nothing cuts corners). */
export function lineTiles(x0: number, y0: number, x1: number, y1: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (let guard = 0; guard < GRID * 4; guard++) {
    out.push([x, y]);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}
