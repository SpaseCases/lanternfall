// 9u: the food out on the land, spot by spot, for the tags over it: a patch of berry bushes, a herd,
// a pond or stretch of river, each with what's left of it now. Pure; reads the sim, never writes it.

import { berrySeason, bushesNear } from '../sim/berries.ts';
import { BERRY, GRID, TILE } from '../sim/config.ts';
import type { Reacher } from '../sim/reach.ts';
import type { SimState } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { herdsNear, waterAt } from '../sim/wildlife.ts';

export type FoodKind = 'berries' | 'deer' | 'fish';
/** key: which one it is, the same from frame to frame. (x, z): metres. left: berries, deer or fish. ripe: false for bushes out of season. */
export interface FoodSpot {
  key: string;
  kind: FoodKind;
  x: number;
  z: number;
  left: number;
  ripe: boolean;
}

const xOf = (t: number): number => ((t % GRID) + 0.5) * TILE;
const zOf = (t: number): number => (Math.floor(t / GRID) + 0.5) * TILE;

/** Bushes standing together make a patch: indices into `s.bushes`. They never move, so it's worked out once a town. */
const patchCache = new WeakMap<SimState['bushes'], number[][]>();
export function patchesOf(s: SimState): number[][] {
  const had = patchCache.get(s.bushes);
  if (had) return had;
  const near = (BERRY.spread * TILE) ** 2;
  const cell = BERRY.spread * TILE;
  const at = new Map<string, number[]>();
  const key = (i: number, dx = 0, dz = 0): string => `${Math.floor(xOf(s.bushes[i]!.t) / cell) + dx},${Math.floor(zOf(s.bushes[i]!.t) / cell) + dz}`;
  s.bushes.forEach((_, i) => at.set(key(i), [...(at.get(key(i)) ?? []), i]));
  const done = new Set<number>();
  const out: number[][] = [];
  for (let i = 0; i < s.bushes.length; i++) {
    if (done.has(i)) continue;
    done.add(i);
    const patch = [i];
    for (const a of patch) {
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const b of at.get(key(a, dx, dz)) ?? []) {
        if (done.has(b) || (xOf(s.bushes[a]!.t) - xOf(s.bushes[b]!.t)) ** 2 + (zOf(s.bushes[a]!.t) - zOf(s.bushes[b]!.t)) ** 2 > near) continue;
        done.add(b);
        patch.push(b);
      }
    }
    out.push(patch);
  }
  patchCache.set(s.bushes, out);
  return out;
}

/** Every food spot in explored land. */
export function foodSpots(s: SimState): FoodSpot[] {
  const v = s.territory ? valleyFor(s.seed) : null;
  const known = (t: number): boolean => !v || s.regions[v.regionOf[t]!]?.revealed !== false;
  const out: FoodSpot[] = [];
  const ripe = berrySeason(s.tick);
  patchesOf(s).forEach((patch, i) => {
    const seen = patch.filter((k) => known(s.bushes[k]!.t));
    if (!seen.length) return;
    const mean = (of: (t: number) => number): number => seen.reduce((a, k) => a + of(s.bushes[k]!.t), 0) / seen.length;
    out.push({ key: `b${i}`, kind: 'berries', x: mean(xOf), z: mean(zOf), left: seen.reduce((a, k) => a + s.bushes[k]!.left, 0), ripe });
  });
  // The tag goes with the herd: over the middle of the deer still alive, or where it grazed.
  const herds = s.herds.map(() => ({ n: 0, x: 0, z: 0 }));
  for (const d of s.deer) {
    const h = herds[d.herd];
    if (!h || d.down !== 0) continue;
    h.n++;
    h.x += d.x;
    h.z += d.z;
  }
  herds.forEach((h, i) => {
    const herd = s.herds[i]!;
    const [x, z] = h.n ? [h.x / h.n, h.z / h.n] : [xOf(herd.at), zOf(herd.at)];
    if (known(Math.floor(z / TILE) * GRID + Math.floor(x / TILE))) out.push({ key: `d${i}`, kind: 'deer', x, z, left: h.n, ripe: true });
  });
  s.waters.forEach((w, i) => {
    if (known(w.t)) out.push({ key: `f${i}`, kind: 'fish', x: xOf(w.t), z: zOf(w.t), left: w.fish, ripe: true });
  });
  return out;
}

export const isFoodHut = (kind: Reacher['kind']): boolean => kind === 'gatherer' || kind === 'hunter' || kind === 'fisher';

/** The spots (by key) a gatherer's, hunting or fishing hut lives off, standing or as a ghost. */
export function spotsOf(s: SimState, b: Reacher): Set<string> {
  if (b.kind === 'hunter') return new Set(herdsNear(s, b.x, b.y).map((i) => `d${i}`));
  if (b.kind === 'fisher') {
    const w = waterAt(s, b.x, b.y, b.turn ?? 0);
    return new Set(w ? [`f${s.waters.indexOf(w)}`] : []);
  }
  if (b.kind !== 'gatherer') return new Set();
  const near = new Set(bushesNear(s, b.x, b.y));
  return new Set(patchesOf(s).flatMap((p, i) => (p.some((k) => near.has(s.bushes[k]!)) ? [`b${i}`] : [])));
}
