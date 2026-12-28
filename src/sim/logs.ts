// 20: logs lying on the ground: a tree the general felled, or what he set down away from a store. Their
// wood left the tree when it fell and joins the stores only when it is put down there, so it is counted
// once. They never spoil. Woodcutters fetch the ones near their hut (`pickLogs`); he can lift any himself.

import { BUILDINGS, GRID, HANDWORK, TILE } from './config.ts';
import { landBlocked, nextAt, tileField } from './field.ts';
import { inGrid, tileIndex, tileOfMetres } from './grid.ts';
import { regionAt } from './territory.ts';
import type { Building, Logs, SimState, Unit } from './types.ts';

const tileOf = (l: { x: number; z: number }): number => tileIndex(tileOfMetres(l.x), tileOfMetres(l.z));

/** Lays `n` wood on the ground at x, z. `from`: the tick it can be lifted (a tree is still falling before then). */
export function layLogs(s: SimState, x: number, z: number, n: number, from = s.tick): void {
  if (n <= 0) return;
  const l: Logs = { id: s.nextId++, x, z, n, from };
  s.logs.push(l);
  clearOf(s, l);
}

/** Moves logs (29: or a sack) off a tile something stands on, to the nearest open one. */
export function clearOf(s: SimState, l: { x: number; z: number }): void {
  const t = tileOf(l);
  const land = landBlocked(s);
  if (!s.grid[t] && !land[t]) return;
  const tx = t % GRID, ty = (t - tx) / GRID;
  for (let r = 1; r < GRID; r++) {
    let best = -1, bestD = Infinity;
    for (let y = ty - r; y <= ty + r; y++)
      for (let x = tx - r; x <= tx + r; x++) {
        if (!inGrid(x, y) || Math.max(Math.abs(x - tx), Math.abs(y - ty)) !== r) continue;
        const o = tileIndex(x, y);
        const d = ((x + 0.5) * TILE - l.x) ** 2 + ((y + 0.5) * TILE - l.z) ** 2;
        if (!s.grid[o] && !land[o] && d < bestD) (bestD = d), (best = o);
      }
    if (best < 0) continue;
    l.x = ((best % GRID) + 0.5) * TILE;
    l.z = (Math.floor(best / GRID) + 0.5) * TILE;
    return;
  }
}

/** Once a tick: logs a new building was put on lie beside it. */
export function stepLogs(s: SimState): void {
  for (const l of s.logs) if (s.grid[tileOf(l)]) clearOf(s, l);
}

/** The logs nearest him he can lift, or null. */
export function logsBy(s: SimState, u: Unit): Logs | null {
  let near = HANDWORK.lift ** 2;
  let found: Logs | null = null;
  for (const l of s.logs) {
    const k = (l.x - u.x) ** 2 + (l.z - u.z) ** 2;
    if (s.tick >= l.from && k < near) (near = k), (found = l);
  }
  return found;
}

/** Takes up to `most` wood from a pile; an empty pile is gone. */
export function takeLogs(s: SimState, l: Logs, most = l.n): number {
  const n = Math.min(most, l.n);
  l.n -= n;
  if (l.n <= 0) s.logs = s.logs.filter((o) => o !== l);
  return n;
}

/** Would this woodcutter's men fetch logs from x, z? Near enough to be home by dark, and not out of a bandit camp's land. */
export function fetchesFrom(s: SimState, b: Building, x: number, z: number): boolean {
  if (b.kind !== 'woodcutter' || b.work > 0) return false;
  const half = (BUILDINGS.woodcutter.size * TILE) / 2;
  if ((b.x * TILE + half - x) ** 2 + (b.y * TILE + half - z) ** 2 > (HANDWORK.logs.fetch * TILE) ** 2) return false;
  return !s.territory || s.regions[regionAt(s, tileOfMetres(x), tileOfMetres(z))]?.camp !== 'held';
}

/** The logs nearest a woodcutter's hut that need another man and that he can walk to, or null. */
export function pickLogs(s: SimState, b: Building, u: Unit, load: number): Logs | null {
  if (!s.logs.length) return null;
  const here = tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
  let best: Logs | null = null;
  let bestD = Infinity;
  for (const l of s.logs) {
    if (s.tick < l.from || !fetchesFrom(s, b, l.x, l.z)) continue;
    const d = (b.x * TILE - l.x) ** 2 + (b.y * TILE - l.z) ** 2;
    if (d >= bestD) continue;
    let coming = 0;
    for (const o of s.units) if (o !== u && o.kind === 'villager' && o.task === 'toLogs' && o.dest === l.id) coming++;
    if (coming * load >= l.n) continue;
    const t = tileOf(l);
    if (t !== here && nextAt(tileField(s, t, here), here) < 0) continue;
    (best = l), (bestD = d);
  }
  return best;
}
