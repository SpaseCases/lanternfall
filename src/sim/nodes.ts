// Resource nodes (M5, owner's ask): trees, stone and ore are things in the world that run out.
// Trees stand where the land's woods reach into the valley (the same placement the M3c renderer
// used for its valley trees, so the groves look as they did); stone lies in the rocky patches;
// ore in a couple of seams per town, picked from the seed. Placed once, when a town is founded,
// and kept in the state, so felled and cleared trees stay gone across a reload.

import { BUILDINGS, CAMP, DIG_RING, GRID, NODES, TILE, TREE_REGROW } from './config.ts';
import { inGrid, tileIndex, tileOfMetres } from './grid.ts';
import { forestDensity, rockiness } from './land.ts';
import { hash2 } from './rng.ts';
import type { Building, ResourceNode, SimState } from './types.ts';
import type { Valley } from './valley.ts';

const SPAN = GRID * TILE;

/** Where tree `i` of the valley's placement stands, and its size (the renderer draws it the same). */
export function treeSpot(i: number): { x: number; z: number; size: number } {
  const x = hash2(i, 701) * SPAN;
  const z = hash2(i, 702) * SPAN;
  const f = forestDensity(x, z);
  return { x, z, size: (0.6 + hash2(i, 704) * 0.5) * (0.8 + f * 0.5) };
}

/** M6: a camp's ground (CAMP.clearing tiles round a camp region's heart) has no trees or rocks; the renderer asks too. */
export function onCampGround(v: Valley | null, tx: number, ty: number): boolean {
  if (!v) return false;
  const r2 = CAMP.clearing * CAMP.clearing;
  for (const r of v.regions) if (r.camp && (r.hx - tx) ** 2 + (r.hy - ty) ** 2 <= r2) return true;
  return false;
}

/**
 * The valley's trees, stone and ore for a town founded on `seed` (pure; never draws the sim's
 * rng). M6: with a valley, its regions lean the woods and rocks (set with `useValley` first) and
 * the ore seams lie in its ore regions, near each one's heart; without one, two seams in a ring
 * round the keep as in M5.
 */
export function placeNodes(seed: number, valley: Valley | null = null): ResourceNode[] {
  const out: ResourceNode[] = [];
  let trees = 0;
  for (let i = 0; trees < NODES.trees && i < NODES.trees * 30; i++) {
    const { x, z, size } = treeSpot(i);
    const f = forestDensity(x, z);
    if (hash2(i, 703) > f * f * 0.75 + 0.004) continue;
    if (onCampGround(valley, tileOfMetres(x), tileOfMetres(z))) continue;
    out.push({ kind: 'tree', t: tileIndex(tileOfMetres(x), tileOfMetres(z)), i, left: Math.round(NODES.treeWood[0] + NODES.treeWood[1] * size), grow: 0 });
    trees++;
  }
  // Ore seams: centres picked from the seed, in a ring around the keep.
  const mid = GRID / 2;
  const seams: [number, number][] = [];
  if (valley) {
    for (const reg of valley.regions) {
      if (reg.kind !== 'ore') continue;
      for (let k = 0, tries = 0; k < NODES.oreSeams && tries < 200; tries++) {
        const cx = Math.round(reg.hx + (hash2(seed, 9101 + tries * 2 + reg.id * 997) - 0.5) * 14);
        const cy = Math.round(reg.hy + (hash2(seed, 9102 + tries * 2 + reg.id * 997) - 0.5) * 14);
        if (!inGrid(cx - 2, cy - 2) || !inGrid(cx + 2, cy + 2) || valley.regionOf[tileIndex(cx, cy)] !== reg.id) continue;
        if (seams.some(([sx, sy]) => (sx - cx) ** 2 + (sy - cy) ** 2 < 64)) continue;
        seams.push([cx, cy]);
        k++;
      }
    }
  }
  for (let k = 0, tries = 0; !valley && k < NODES.oreSeams && tries < 400; tries++) {
    const a = hash2(seed, 9001 + tries * 2);
    const r = NODES.oreDist[0] + hash2(seed, 9002 + tries * 2) * (NODES.oreDist[1] - NODES.oreDist[0]);
    // A point on the ring without trig: walk the square ring and push it out to the circle.
    const p = a * 8;
    const side = Math.floor(p);
    const u = p - side;
    let dx = side < 2 ? -1 + u * 2 : side < 4 ? 1 : side < 6 ? 1 - u * 2 : -1;
    let dy = side < 2 ? -1 : side < 4 ? -1 + u * 2 : side < 6 ? 1 : 1 - u * 2;
    const len = Math.sqrt(dx * dx + dy * dy);
    dx /= len;
    dy /= len;
    const cx = Math.round(mid + dx * r);
    const cy = Math.round(mid + dy * r);
    if (!inGrid(cx - 2, cy - 2) || !inGrid(cx + 2, cy + 2)) continue;
    if (seams.some(([sx, sy]) => (sx - cx) ** 2 + (sy - cy) ** 2 < 100)) continue;
    seams.push([cx, cy]);
    k++;
  }
  const ore = new Set<number>();
  const R = NODES.oreRadius;
  for (const [cx, cy] of seams) {
    for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
      for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
        if (inGrid(x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= R * R) ore.add(tileIndex(x, y));
      }
    }
  }
  for (let t = 0; t < GRID * GRID; t++) {
    const x = t % GRID;
    const y = (t - x) / GRID;
    if (onCampGround(valley, x, y)) continue;
    if (ore.has(t)) out.push({ kind: 'ore', t, i: 0, left: NODES.oreTile, grow: 0 });
    else if (rockiness((x + 0.5) * TILE, (y + 0.5) * TILE) >= NODES.stoneRock) out.push({ kind: 'stone', t, i: 0, left: NODES.stoneTile, grow: 0 });
  }
  return out;
}

// ---- Lookups (cached per state and nodeRev, never stored) ----

interface NodeCache {
  rev: number;
  /** Per tile: the index of a live stone or ore deposit there, or -1. */
  deposit: Int32Array;
  /** Per tile: indices of the trees whose trunk stands there (live, stumps and cleared). */
  trees: Map<number, number[]>;
}
const caches = new WeakMap<SimState, NodeCache>();

function cacheOf(s: SimState): NodeCache {
  let c = caches.get(s);
  if (c && c.rev === s.nodeRev && c.deposit.length === GRID * GRID) return c;
  const deposit = new Int32Array(GRID * GRID).fill(-1);
  const trees = c?.trees ?? new Map<number, number[]>();
  if (!c) {
    s.nodes.forEach((n, k) => {
      if (n.kind !== 'tree') return;
      const list = trees.get(n.t);
      if (list) list.push(k);
      else trees.set(n.t, [k]);
    });
  }
  s.nodes.forEach((n, k) => {
    if (n.kind !== 'tree' && n.left > 0) deposit[n.t] = k;
  });
  c = { rev: s.nodeRev, deposit, trees };
  caches.set(s, c);
  return c;
}

/** The live deposit (stone or ore) on a tile, or null. */
export function depositAt(s: SimState, t: number): ResourceNode | null {
  const k = cacheOf(s).deposit[t]!;
  return k >= 0 ? s.nodes[k]! : null;
}

/** Node indices of the live deposits of `kind` a quarry or mine at (x, y) can dig. */
export function digTiles(s: SimState, kind: 'stone' | 'ore', x: number, y: number, size: number): number[] {
  const c = cacheOf(s);
  const out: number[] = [];
  for (let ty = y - DIG_RING; ty < y + size + DIG_RING; ty++) {
    for (let tx = x - DIG_RING; tx < x + size + DIG_RING; tx++) {
      if (!inGrid(tx, ty)) continue;
      const k = c.deposit[tileIndex(tx, ty)]!;
      if (k >= 0 && s.nodes[k]!.kind === kind) out.push(k);
    }
  }
  return out;
}

/** Whether any live deposit (stone or ore) lies under a footprint. */
export function depositUnder(s: SimState, x: number, y: number, size: number): 'stone' | 'ore' | null {
  const c = cacheOf(s);
  for (let ty = y; ty < y + size; ty++) {
    for (let tx = x; tx < x + size; tx++) {
      if (!inGrid(tx, ty)) continue;
      const k = c.deposit[tileIndex(tx, ty)]!;
      if (k >= 0) return s.nodes[k]!.kind as 'stone' | 'ore';
    }
  }
  return null;
}

/** Tree indices with their trunk on a tile. */
export function treesOn(s: SimState, t: number): readonly number[] {
  return cacheOf(s).trees.get(t) ?? [];
}

/**
 * Clears the trees standing on tiles x..x+w-1, y..y+h-1 for good (a building or a road goes
 * there). Returns the wood they held, which the caller puts in the stores.
 */
export function clearTrees(s: SimState, x: number, y: number, w: number, h: number): number {
  let wood = 0;
  let hit = false;
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      if (!inGrid(tx, ty)) continue;
      for (const k of treesOn(s, tileIndex(tx, ty))) {
        const n = s.nodes[k]!;
        if (n.grow < 0) continue;
        wood += n.left;
        n.left = 0;
        n.grow = -1;
        hit = true;
      }
    }
  }
  if (hit) s.nodeRev++;
  return wood;
}

/** Clears the trees under a building's footprint; returns their wood. */
export function clearUnder(s: SimState, b: Building): number {
  const size = BUILDINGS[b.kind].size;
  return clearTrees(s, b.x, b.y, size, size);
}

/** Stumps grow back into trees. Called once a tick; cheap (one pass a second). */
export function regrowTrees(s: SimState): void {
  if (s.tick % 30 !== 0) return;
  let changed = false;
  for (const n of s.nodes) {
    if (n.kind !== 'tree' || n.left > 0 || n.grow <= 0) continue;
    n.grow = Math.max(0, n.grow - 30);
    if (n.grow === 0) {
      const { size } = treeSpot(n.i);
      n.left = Math.round(NODES.treeWood[0] + NODES.treeWood[1] * size);
      changed = true;
    }
  }
  if (changed) s.nodeRev++;
}

/** Fells part of a tree: takes up to `amount` wood; a tree with none left becomes a stump. */
export function fell(s: SimState, k: number, amount: number): number {
  const n = s.nodes[k]!;
  if (n.kind !== 'tree' || n.left <= 0) return 0;
  const got = Math.min(amount, n.left);
  n.left -= got;
  if (n.left === 0) {
    n.grow = TREE_REGROW;
    s.nodeRev++;
  }
  return got;
}

/** Digs up to `amount` from the deposits a quarry or mine reaches; returns what it got. */
export function dig(s: SimState, b: Building, kind: 'stone' | 'ore', amount: number): number {
  let got = 0;
  for (const k of digTiles(s, kind, b.x, b.y, BUILDINGS[b.kind].size)) {
    const n = s.nodes[k]!;
    const take = Math.min(amount - got, n.left);
    n.left -= take;
    got += take;
    if (n.left === 0) s.nodeRev++;
    if (got >= amount) break;
  }
  return got;
}

/** Metres from a point to tree `k`'s trunk. */
export function treeDistance(k: number, s: SimState, x: number, z: number): number {
  const p = treeSpot(s.nodes[k]!.i);
  return Math.sqrt((p.x - x) ** 2 + (p.z - z) ** 2);
}

/** Scripted towns (tests, tools): no stone or ore inside a rectangle of tiles, so a fixed layout fits every seed. */
export function clearDeposits(s: SimState, x0: number, y0: number, x1: number, y1: number): void {
  for (const n of s.nodes) {
    if (n.kind === 'tree') continue;
    const x = n.t % GRID;
    const y = (n.t - x) / GRID;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) n.left = 0;
  }
  s.nodeRev++;
}

/** Scripted towns: puts a stone or ore deposit on a tile (a test quarry or mine needs one). */
export function addDeposit(s: SimState, kind: 'stone' | 'ore', x: number, y: number): void {
  s.nodes.push({ kind, t: tileIndex(x, y), i: 0, left: kind === 'stone' ? NODES.stoneTile : NODES.oreTile, grow: 0 });
  s.nodeRev++;
}
