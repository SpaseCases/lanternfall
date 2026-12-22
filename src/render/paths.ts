// Worn paths (owner, 2026-12-21: "make paths that form in between the houses and farms and such").
// The ground remembers where villagers really walk: every step wears the metre of grass under it a
// little, and grass grows back over a few days, so a route in use turns from thin grass into a
// narrow dirt track, and one that falls out of use fades away. Nobody lays them and they are look
// only: the sim never reads them (no speed, no pathing, not in the state or its hash), unlike the
// gravel roads the player draws. No DOM or Three.js here, so tests and tools can run it.
//
// `pathsOf(state)` keeps one memory per town. A save has to carry it beside the state
// (`packPaths`, `unpackPaths`): saving itself is still to be built (M10).

import { DAY_TICKS, GRID, TILE } from '../sim/config.ts';
import { roadMask } from '../sim/roads.ts';
import type { SimState } from '../sim/types.ts';

/** Cells along one side: 1 m each, finer than a tile, so a path is narrow. */
export const PATH_N = GRID * TILE;
/** One passage takes this share of the grass still standing. */
const STEP_WEAR = 0.04;
/** And this share of that from the cells beside it: a busy path is a little wider. */
const SIDE = 0.3;
/** Days for an unused path to fade to about a third. */
const FADE_DAYS = 6;
/** The ground is looked over this often (ticks): grass grows, and what draws it may refresh. */
export const PATH_LOOK = Math.round(DAY_TICKS / 24);
const FADE = 1 - PATH_LOOK / (FADE_DAYS * DAY_TICKS);
/** Under this a cell is grass again. */
const GONE = 0.01;

export interface Paths {
  /** Wear per cell, 0 untouched .. 1 bare; row by row (z, then x). */
  wear: Float32Array;
  /** The cells with any wear. */
  used: Set<number>;
  /** Goes up when the ground was looked over and something had changed. */
  rev: number;
  /** The cell each villager last stood in, by unit id. */
  last: Map<number, number>;
}

const fresh = (): Paths => ({ wear: new Float32Array(PATH_N * PATH_N), used: new Set(), rev: 0, last: new Map() });
const all = new WeakMap<SimState, Paths>();

/** This town's worn ground (a new town starts with none). */
export function pathsOf(s: SimState): Paths {
  let p = all.get(s);
  if (!p) all.set(s, (p = fresh()));
  return p;
}

const wearCell = (s: SimState, p: Paths, cx: number, cz: number, by: number): void => {
  if (cx < 0 || cz < 0 || cx >= PATH_N || cz >= PATH_N) return;
  // Nothing wears under a building, and a road is worn as it is.
  const t = Math.floor(cz / TILE) * GRID + Math.floor(cx / TILE);
  if (s.grid[t] !== 0 || roadMask(s)[t]) return;
  const k = cz * PATH_N + cx;
  p.wear[k]! += (1 - p.wear[k]!) * by;
  p.used.add(k);
};

/** Call once after every sim tick: villagers who walked into a new cell wear it. */
export function treadPaths(s: SimState): void {
  const p = pathsOf(s);
  for (const u of s.units) {
    if (u.kind !== 'villager' || u.hp <= 0) continue;
    const cx = Math.floor(u.x);
    const cz = Math.floor(u.z);
    const k = cz * PATH_N + cx;
    const was = p.last.get(u.id);
    if (was === k) continue;
    p.last.set(u.id, k);
    // Someone just seen has walked nowhere yet.
    if (was === undefined) continue;
    // On a road they keep to it: no worn edges along it.
    if (roadMask(s)[Math.floor(cz / TILE) * GRID + Math.floor(cx / TILE)]) continue;
    wearCell(s, p, cx, cz, STEP_WEAR);
    wearCell(s, p, cx - 1, cz, STEP_WEAR * SIDE);
    wearCell(s, p, cx + 1, cz, STEP_WEAR * SIDE);
    wearCell(s, p, cx, cz - 1, STEP_WEAR * SIDE);
    wearCell(s, p, cx, cz + 1, STEP_WEAR * SIDE);
  }
  if (s.tick % PATH_LOOK !== 0) return;
  if (p.used.size) {
    const mask = roadMask(s);
    for (const k of p.used) {
      p.wear[k]! *= FADE;
      const t = Math.floor(Math.floor(k / PATH_N) / TILE) * GRID + Math.floor((k % PATH_N) / TILE);
      if (p.wear[k]! < GONE || s.grid[t] !== 0 || mask[t]) {
        p.wear[k] = 0;
        p.used.delete(k);
      }
    }
    p.rev++;
  }
  // The dead and the gone take no room.
  if (p.last.size > s.units.length * 2 + 16) {
    const ids = new Set(s.units.map((u) => u.id));
    for (const id of p.last.keys()) if (!ids.has(id)) p.last.delete(id);
  }
}

/** A lesser path fades beside a busier one within this many cells. */
const NEAR = 4;

// Room to work in, kept so a look-over makes no garbage.
const smooth = new Float32Array(PATH_N * PATH_N);
const row = new Float32Array(PATH_N * PATH_N);

/**
 * The paths as they look, cell -> 0..1: wear smoothed over the cells beside it, so a line of steps
 * reads as one path, and drawn together, so many walks side by side show as the best-trodden few and
 * not as one wide bare field (people cross open ground on slightly different lines each time).
 */
export function pathShape(p: Paths): Map<number, number> {
  smooth.fill(0);
  row.fill(0);
  const cells = new Set<number>();
  for (const k of p.used) {
    const x = k % PATH_N;
    const z = (k - x) / PATH_N;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (x + dx < 0 || z + dz < 0 || x + dx >= PATH_N || z + dz >= PATH_N) continue;
        const c = k + dz * PATH_N + dx;
        // A line one cell wide loses about a third of its wear in the blur: brought back up.
        smooth[c]! += p.wear[k]! * (dx === 0 ? 0.5 : 0.25) * (dz === 0 ? 0.5 : 0.25) * 1.45;
        cells.add(c);
      }
    }
  }
  // The most worn cell near each one, along the rows and then along the columns.
  for (const c of cells) {
    const x = c % PATH_N;
    const v = smooth[c]!;
    for (let d = -Math.min(NEAR, x); d <= Math.min(NEAR, PATH_N - 1 - x); d++) if (v > row[c + d]!) row[c + d] = v;
  }
  const out = new Map<number, number>();
  for (const c of cells) {
    const z = Math.floor(c / PATH_N);
    let most = 0;
    for (let d = -Math.min(NEAR, z); d <= Math.min(NEAR, PATH_N - 1 - z); d++) most = Math.max(most, row[c + d * PATH_N]!);
    const v = Math.min(1, smooth[c]!);
    out.set(c, v * Math.min(1, v / Math.min(1, most)) ** 1.5);
  }
  return out;
}

/** The worn ground as a short list of numbers for a save: [gap to the next cell, wear 1..255, ...]. */
export function packPaths(p: Paths): number[] {
  const out: number[] = [];
  let at = 0;
  for (const k of [...p.used].sort((a, b) => a - b)) {
    const w = Math.round(p.wear[k]! * 255);
    if (w < 1) continue;
    out.push(k - at, w);
    at = k;
  }
  return out;
}

/** Puts saved paths back on a loaded town. A save without them (any older one) just starts with none. */
export function unpackPaths(s: SimState, saved: unknown): Paths {
  const p = fresh();
  if (Array.isArray(saved)) {
    let k = 0;
    for (let i = 0; i + 1 < saved.length; i += 2) {
      k += Number(saved[i]);
      const w = Number(saved[i + 1]) / 255;
      if (!Number.isInteger(k) || k < 0 || k >= p.wear.length || !(w > 0 && w <= 1)) break;
      p.wear[k] = w;
      p.used.add(k);
    }
  }
  p.rev = 1;
  all.set(s, p);
  return p;
}
