// 9u: the food out on the land, spot by spot, for the marks over it: a patch of berry bushes, a herd,
// a pond or stretch of river, each with what's left of it now. A mark stands on the thing itself: a
// bush of the patch, a living deer, the deepest water. Pure; reads the sim, never writes it.

import { berrySeason, bushesNear } from '../sim/berries.ts';
import { BERRY, GRID, TILE } from '../sim/config.ts';
import type { Reacher } from '../sim/reach.ts';
import type { SimState } from '../sim/types.ts';
import { valleyFor, type Valley } from '../sim/valley.ts';
import { herdsNear, waterAt, watersOf } from '../sim/wildlife.ts';

export type FoodKind = 'berries' | 'deer' | 'fish';
/** key: which one it is, the same from frame to frame. (x, z): metres. left: berries, deer or fish, of `full` when nobody has touched it. ripe: false for bushes out of season. */
export interface FoodSpot {
  key: string;
  kind: FoodKind;
  x: number;
  z: number;
  left: number;
  full: number;
  ripe: boolean;
}

const xOf = (t: number): number => ((t % GRID) + 0.5) * TILE;
const zOf = (t: number): number => (Math.floor(t / GRID) + 0.5) * TILE;

/** Bushes no further than this (tiles) from a patch's own middle bush belong to it; strays go to one within `STRAY`. */
const PATCH = 6;
const STRAY = 9;

/** Bushes standing together make a patch: indices into `s.bushes`, its middle bush first. They never move, so it's worked out once a town. */
const patchCache = new WeakMap<SimState['bushes'], number[][]>();
export function patchesOf(s: SimState): number[][] {
  const had = patchCache.get(s.bushes);
  if (had) return had;
  const X = s.bushes.map((b) => b.t % GRID);
  const Y = s.bushes.map((b) => Math.floor(b.t / GRID));
  const cells = new Map<number, number[]>();
  const cell = (x: number, y: number): number => Math.floor(y / STRAY) * GRID + Math.floor(x / STRAY);
  X.forEach((x, i) => {
    const k = cell(x, Y[i]!);
    cells.set(k, [...(cells.get(k) ?? []), i]);
  });
  const near = (i: number, r: number): number[] => {
    const out: number[] = [];
    for (const dy of [-STRAY, 0, STRAY]) for (const dx of [-STRAY, 0, STRAY]) for (const k of cells.get(cell(X[i]! + dx, Y[i]! + dy)) ?? []) if ((X[k]! - X[i]!) ** 2 + (Y[k]! - Y[i]!) ** 2 <= r * r) out.push(k);
    return out;
  };
  // The bush with the most round it takes them, then the next.
  const crowd = X.map((_, i) => near(i, PATCH).length);
  const order = X.map((_, i) => i).sort((a, b) => crowd[b]! - crowd[a]! || a - b);
  const patch = new Map<number, number[]>();
  const taken = new Set<number>();
  for (const i of order) {
    if (taken.has(i)) continue;
    const own = near(i, PATCH).filter((k) => k !== i && !taken.has(k));
    const by = own.length ? undefined : near(i, STRAY).find((k) => patch.has(k));
    if (by !== undefined) patch.get(by)!.push(i);
    else patch.set(i, [i, ...own]);
    for (const k of [i, ...own]) taken.add(k);
  }
  const out = [...patch.values()];
  patchCache.set(s.bushes, out);
  return out;
}

/** The tile each water's mark floats on: well out from the shore, near its middle. The water never changes. */
const deepCache = new WeakMap<Valley, number[]>();
function deepOf(v: Valley): number[] {
  const had = deepCache.get(v);
  if (had) return had;
  const { of, list } = watersOf(v);
  const depth = new Int16Array(of.length).fill(-1);
  const queue: number[] = [];
  const round = (t: number): number[] => [t % GRID > 0 ? t - 1 : -1, t % GRID < GRID - 1 ? t + 1 : -1, t - GRID, t + GRID].filter((n) => n >= 0 && n < of.length);
  for (let t = 0; t < of.length; t++) if (of[t]! >= 0 && round(t).some((n) => of[n]! < 0)) (depth[t] = 1), queue.push(t);
  for (const t of queue) for (const n of round(t)) if (of[n]! >= 0 && depth[n]! < 0) (depth[n] = depth[t]! + 1), queue.push(n);
  const best = list.map((w) => ({ t: w.t, score: -Infinity }));
  for (let t = 0; t < of.length; t++) {
    const k = of[t]!;
    if (k < 0) continue;
    const m = list[k]!.t;
    const score = depth[t]! - Math.hypot((t % GRID) - (m % GRID), Math.floor(t / GRID) - Math.floor(m / GRID)) / 8;
    if (score > best[k]!.score) best[k] = { t, score };
  }
  const out = best.map((b) => b.t);
  deepCache.set(v, out);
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
    const t = s.bushes[seen[0]!]!.t;
    out.push({ key: `b${i}`, kind: 'berries', x: xOf(t), z: zOf(t), left: seen.reduce((a, k) => a + s.bushes[k]!.left, 0), full: seen.length * BERRY.berries, ripe });
  });
  // The mark goes with one deer of the herd until it's shot, then with the next; with none left it stays where they grazed.
  const herds = s.herds.map(() => ({ n: 0, x: 0, z: 0 }));
  for (const d of s.deer) {
    const h = herds[d.herd];
    if (!h || d.down !== 0) continue;
    if (!h.n++) (h.x = d.x), (h.z = d.z);
  }
  herds.forEach((h, i) => {
    const herd = s.herds[i]!;
    const [x, z] = h.n ? [h.x, h.z] : [xOf(herd.at), zOf(herd.at)];
    if (known(Math.floor(z / TILE) * GRID + Math.floor(x / TILE))) out.push({ key: `d${i}`, kind: 'deer', x, z, left: h.n, full: herd.cap, ripe: true });
  });
  const deep = deepOf(valleyFor(s.seed));
  s.waters.forEach((w, i) => {
    const t = deep[i] ?? w.t;
    if (known(t)) out.push({ key: `f${i}`, kind: 'fish', x: xOf(t), z: zOf(t), left: w.fish, full: w.cap, ripe: true });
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
