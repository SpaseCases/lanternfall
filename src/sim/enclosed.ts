// 9c: what stands inside a ring of walls: ground you could walk to from the valley's edge if no walls
// stood, and can't now (gates count as shut). Read by happiness (safety) and by the fields (GROUND).

import { GRID } from './config.ts';
import { footprint, landBlocked } from './field.ts';
import type { SimState } from './types.ts';

const RING = new Set(['wall', 'gate', 'tower', 'stairtower', 'enginetower']);
const NONE = new Uint8Array(GRID * GRID);
const cache = new WeakMap<SimState, { key: string; ring: string; land: Uint8Array; mask: Uint8Array }>();
/** The ground reached from the edge with no walls at all, per land mask. */
const bare = new WeakMap<Uint8Array, Uint8Array>();

/** Marks what can be reached from the edge of the grid over tiles where `shut` is 0. */
function flood(shut: Uint8Array): Uint8Array {
  const seen = new Uint8Array(GRID * GRID);
  const queue = new Int32Array(GRID * GRID);
  let n = 0;
  const add = (t: number): void => {
    if (seen[t] || shut[t]) return;
    seen[t] = 1;
    queue[n++] = t;
  };
  for (let i = 0; i < GRID; i++) add(i), add((GRID - 1) * GRID + i), add(i * GRID), add(i * GRID + GRID - 1);
  for (let i = 0; i < n; i++) {
    const t = queue[i]!;
    const x = t % GRID;
    if (x > 0) add(t - 1);
    if (x < GRID - 1) add(t + 1);
    if (t >= GRID) add(t - GRID);
    if (t < GRID * (GRID - 1)) add(t + GRID);
  }
  return seen;
}

/** 1 on every tile inside a ring of finished walls (cached until a building comes, goes or is finished). */
export function walledIn(s: SimState): Uint8Array {
  const land = landBlocked(s);
  const key = `${s.gridRev}|${s.walkRev}|${s.buildings.length}`;
  const had = cache.get(s);
  if (had?.key === key) return had.mask;
  const ring = s.buildings.filter((b) => b.work === 0 && RING.has(b.kind));
  // 13: a house going up changes no wall: the same ring holds the same ground.
  const same = ring.map((b) => `${b.kind},${b.x},${b.y}`).join('|');
  if (had && had.land === land && had.ring === same) {
    had.key = key;
    return had.mask;
  }
  let mask = NONE;
  if (ring.length >= 4) {
    let open = bare.get(land);
    if (!open) bare.set(land, (open = flood(land)));
    const shut = land.slice();
    for (const b of ring) for (const t of footprint(b)) shut[t] = 1;
    const now = flood(shut);
    mask = new Uint8Array(GRID * GRID);
    for (let t = 0; t < mask.length; t++) mask[t] = open[t] && !now[t] ? 1 : 0;
  }
  cache.set(s, { key, ring: same, land, mask });
  return mask;
}
