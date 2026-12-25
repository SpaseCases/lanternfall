// Resource nodes (M5, owner's ask): trees, stone and ore are things in the world that run out.
// 6c: placed from the land (src/sim/landgen.ts): trees where its woods are thick (about 10,000
// over the 768 m valley, the owner's number), stone on its rocky ground, ore in a couple of seams
// round each ore region's outcrop; never on water, fords or mountain cores. Placed once, when a
// town is founded, and kept in the state, so felled and cleared trees stay gone across a reload.

import { BUILDINGS, CAMP, DIG_RING, GRID, HOLD, LAND, NODES, ORES, TILE, TREE_REGROW, type Deposit, type Ore } from './config.ts';
import { inGrid, tileIndex, tileOfMetres } from './grid.ts';
import { CORE, CREEK, STEEP, WATER } from './landgen.ts';
import { holdsOf } from './holds.ts';
import { hash2 } from './rng.ts';
import type { Building, ResourceNode, SimState } from './types.ts';
import { ringsOf, valleyFor, type Valley } from './valley.ts';

const SPAN = GRID * TILE;

/** Where tree `i` of the placement stands (a pure hash of i), and its size from the land's woods there (the renderer draws it the same). */
export function treeSpot(i: number, v: Valley | null = null): { x: number; z: number; size: number } {
  const x = hash2(i, 701) * SPAN;
  const z = hash2(i, 702) * SPAN;
  const f = v ? v.woods[tileIndex(tileOfMetres(x), tileOfMetres(z))]! : 0.5;
  return { x, z, size: (0.6 + hash2(i, 704) * 0.5) * (0.8 + f * 0.5) };
}

/**
 * 6e: where a tree node stands and its size: a land tree at its placement spot (`treeSpot(i)`),
 * a planted one (i < 0) at a spot hashed from its tile (inside the tile, off its edges), sized as
 * a land tree in middling woods. The one position helper for the sim and the renderer.
 */
export function treePos(n: ResourceNode, v: Valley | null = null): { x: number; z: number; size: number } {
  return n.i >= 0 ? treeSpot(n.i, v) : plantSpot(n.t);
}

/** 6e: where a tree planted on tile t stands (hashed off the tile centre), and its size. */
export function plantSpot(t: number): { x: number; z: number; size: number } {
  const tx = t % GRID;
  const tz = (t - tx) / GRID;
  return { x: (tx + 0.25 + hash2(t, 711) * 0.5) * TILE, z: (tz + 0.25 + hash2(t, 712) * 0.5) * TILE, size: (0.6 + hash2(t, 714) * 0.5) * 1.05 };
}

/** Wood a grown tree holds, from its size. */
export function treeWood(size: number): number {
  return Math.round(NODES.treeWood[0] + NODES.treeWood[1] * size);
}

/** Hashed spots tried for trees (the renderer walks the same ones). */
export const TREE_TRIES = NODES.trees * 40;

/** 6c: tree spot i if the land keeps a tree there (thick woods, dry, off a camp's ground), else null. Shared by the sim and the renderer. */
export function keptTree(v: Valley, i: number): { x: number; z: number; size: number } | null {
  const p = treeSpot(i, v);
  const tx = tileOfMetres(p.x);
  const tz = tileOfMetres(p.z);
  const t = tileIndex(tx, tz);
  if (v.flags[t]! & (WATER | CORE | CREEK)) return null;
  const f = v.woods[t]!;
  if (hash2(i, 703) > f * f * NODES.treeKeep) return null;
  if (onCampGround(v, tx, tz)) return null;
  return p;
}

/** M6: a camp's ground (CAMP.clearing tiles round a camp region's heart) has no trees or rocks; the renderer asks too. */
export function onCampGround(v: Valley | null, tx: number, ty: number): boolean {
  if (!v) return false;
  const r2 = CAMP.clearing * CAMP.clearing;
  for (const r of v.regions) if (r.camp && (r.hx - tx) ** 2 + (r.hy - ty) ** 2 <= r2) return true;
  // 8c: a stronghold's is wider.
  for (const h of holdsOf(v)) if ((h.x - tx) ** 2 + (h.y - ty) ** 2 <= HOLD.clearing * HOLD.clearing) return true;
  return false;
}

/** What a full tile of a deposit holds. */
export const tileHolds = (kind: ResourceNode['kind']): number => (kind === 'stone' ? NODES.stoneTile : kind === 'goldore' ? NODES.goldTile : NODES.oreTile);

/**
 * 9e: adds the seams of coal (in each ore region), copper (in regions next to home, stone hills
 * first) and gold (in the regions farthest out that don't touch home) to the iron ones, clear of
 * camps, and returns what each is, by its place in `seams`.
 */
function moreSeams(seed: number, v: Valley, seams: [number, number][]): Ore[] {
  const kinds: Ore[] = seams.map(() => 'ore');
  const add = (reg: Valley['regions'][number], kind: Ore, salt: number, reach: number): boolean => {
    for (let k = 0; k < 300; k++) {
      const cx = Math.round(reg.hx + (hash2(seed, salt + k * 2 + reg.id * 997) - 0.5) * 2 * reach);
      const cy = Math.round(reg.hy + (hash2(seed, salt + 1 + k * 2 + reg.id * 997) - 0.5) * 2 * reach);
      if (!inGrid(cx - 2, cy - 2) || !inGrid(cx + 2, cy + 2)) continue;
      let ok = true;
      for (let y = -2; y <= 2 && ok; y++) for (let x = -2; x <= 2 && ok; x++) {
        const t = tileIndex(cx + x, cy + y);
        ok = v.regionOf[t] === reg.id && !(v.flags[t]! & (WATER | CORE | STEEP | CREEK)) && !onCampGround(v, cx + x, cy + y);
      }
      if (!ok || seams.some(([sx, sy]) => (sx - cx) ** 2 + (sy - cy) ** 2 < 64)) continue;
      seams.push([cx, cy]);
      kinds.push(kind);
      return true;
    }
    return false;
  };
  for (const reg of v.regions) if (reg.kind === 'ore') for (let k = 0; k < NODES.coalSeams; k++) add(reg, 'coal', 9501 + k * 40000, NODES.seamR);
  const ring = ringsOf(v);
  const mid = GRID / 2;
  const far = (r: Valley['regions'][number]): number => (r.hx - mid) ** 2 + (r.hy - mid) ** 2;
  const rocky = (r: Valley['regions'][number]): number => (r.kind === 'hills' ? 0 : r.kind === 'ore' ? 1 : 2);
  let left: number = NODES.copperRegions;
  for (const reg of v.regions.filter((r) => ring[r.id] === 1).sort((a, b) => rocky(a) - rocky(b) || far(a) - far(b))) if (left > 0 && add(reg, 'copper', 9601, NODES.seamR)) left--;
  left = NODES.goldRegions;
  for (const reg of v.regions.filter((r) => ring[r.id]! > 1).sort((a, b) => far(b) - far(a))) if (left > 0 && add(reg, 'goldore', 9701, NODES.seamR)) left--;
  return kinds;
}

/**
 * The valley's trees, stone and ore for a town founded on `seed` (pure; never draws the sim's
 * rng). Trees: hashed spots kept with a chance of woods² × NODES.treeKeep, up to NODES.trees.
 * Stone: small outcrops (NODES.stoneCluster) on the rockiest dry, gentle tiles (rockiness ≥ NODES.stoneRock), plus NODES.homeStone
 * outcrops in the keep's region. Ore: NODES.oreSeams
 * seams within LAND.outcropR of each ore region's heart, on buildable ground of that region; 9e: the other ores by `moreSeams`.
 */
export function placeNodes(seed: number, valley: Valley = valleyFor(seed)): ResourceNode[] {
  const out: ResourceNode[] = [];
  const v = valley;
  let trees = 0;
  for (let i = 0; trees < NODES.trees && i < TREE_TRIES; i++) {
    const p = keptTree(v, i);
    if (!p) continue;
    out.push({ kind: 'tree', t: tileIndex(tileOfMetres(p.x), tileOfMetres(p.z)), i, left: treeWood(p.size), grow: 0 });
    trees++;
  }
  // Ore seams: centres picked from the seed round each ore region's heart.
  const seams: [number, number][] = [];
  const reach = LAND.outcropR;
  for (const reg of v.regions) {
    if (reg.kind !== 'ore') continue;
    for (let k = 0, tries = 0; k < NODES.oreSeams && tries < 200; tries++) {
      const cx = Math.round(reg.hx + (hash2(seed, 9101 + tries * 2 + reg.id * 997) - 0.5) * 2 * reach);
      const cy = Math.round(reg.hy + (hash2(seed, 9102 + tries * 2 + reg.id * 997) - 0.5) * 2 * reach);
      if (!inGrid(cx - 2, cy - 2) || !inGrid(cx + 2, cy + 2) || v.regionOf[tileIndex(cx, cy)] !== reg.id) continue;
      if (v.flags[tileIndex(cx, cy)]! & (WATER | CORE | STEEP | CREEK)) continue;
      if (seams.some(([sx, sy]) => (sx - cx) ** 2 + (sy - cy) ** 2 < 64)) continue;
      seams.push([cx, cy]);
      k++;
    }
  }
  const later = moreSeams(seed, v, seams);
  // 6c: stone outcrops in the keep's region, a short walk out (the land's own rocks lie far out
  // on the hills and mountain feet), on dry, gentle ground.
  const home = new Set<number>();
  const outcrops: [number, number][] = [];
  const mid = GRID / 2;
  for (let k = 0, tries = 0; k < NODES.homeStone.count && tries < 400; tries++) {
    const a = hash2(seed, 9301 + tries * 3);
    const r = NODES.homeStone.dist[0] + hash2(seed, 9302 + tries * 3) * (NODES.homeStone.dist[1] - NODES.homeStone.dist[0]);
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
    if (v.regionOf[tileIndex(cx, cy)] !== 0 || v.flags[tileIndex(cx, cy)]! & (WATER | CORE | STEEP | CREEK)) continue;
    if ([...seams, ...outcrops].some(([sx, sy]) => (sx - cx) ** 2 + (sy - cy) ** 2 < 100)) continue;
    outcrops.push([cx, cy]);
    const HR = NODES.homeStone.radius;
    for (let y = Math.floor(cy - HR); y <= Math.ceil(cy + HR); y++) {
      for (let x = Math.floor(cx - HR); x <= Math.ceil(cx + HR); x++) {
        if (inGrid(x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= HR * HR && !(v.flags[tileIndex(x, y)]! & (WATER | CORE | CREEK))) home.add(tileIndex(x, y));
      }
    }
    k++;
  }
  const ore = new Map<number, Ore>();
  const R = NODES.oreRadius;
  for (const [i, [cx, cy]] of seams.entries()) {
    const kind = later[i] ?? 'ore';
    for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
      for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
        if (inGrid(x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= R * R && !(v.flags[tileIndex(x, y)]! & (WATER | CORE | CREEK))) ore.set(tileIndex(x, y), kind);
      }
    }
  }
  // 6d fix: the land's stone as small outcrops, not every rocky tile (that covered whole hillsides).
  // Centres go to the rockiest dry, gentle tiles first, NODES.stoneCluster.spacing apart and clear
  // of the ore seams and home outcrops; each is a disc of NODES.stoneCluster.radius.
  const dryRock = (t: number): boolean => !(v.flags[t]! & (WATER | CORE | STEEP | CREEK)) && v.rocks[t]! >= NODES.stoneRock;
  const cands: number[] = [];
  for (let t = 0; t < GRID * GRID; t++) if (dryRock(t)) cands.push(t);
  cands.sort((a, b) => v.rocks[b]! - v.rocks[a]! || a - b);
  const SC = NODES.stoneCluster;
  const centres: [number, number][] = [];
  const keepOff: [number, number, number][] = [...seams.map(([x, y]): [number, number, number] => [x, y, SC.clearOre]), ...outcrops.map(([x, y]): [number, number, number] => [x, y, SC.spacing])];
  const rocky = new Set<number>();
  for (const t of cands) {
    const cx = t % GRID;
    const cy = (t - cx) / GRID;
    if (onCampGround(v, cx, cy)) continue;
    if (centres.some(([x, y]) => (x - cx) ** 2 + (y - cy) ** 2 < SC.spacing * SC.spacing)) continue;
    if (keepOff.some(([x, y, r]) => (x - cx) ** 2 + (y - cy) ** 2 < r * r)) continue;
    centres.push([cx, cy]);
    const R = SC.radius;
    for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
      for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
        if (!inGrid(x, y) || (x - cx) ** 2 + (y - cy) ** 2 > R * R) continue;
        const o = tileIndex(x, y);
        if (!(v.flags[o]! & (WATER | CORE | STEEP | CREEK)) && v.regionOf[o] === v.regionOf[t]) rocky.add(o);
      }
    }
  }
  for (let t = 0; t < GRID * GRID; t++) {
    const x = t % GRID;
    const y = (t - x) / GRID;
    if (onCampGround(v, x, y)) continue;
    const seam = ore.get(t);
    if (seam) out.push({ kind: seam, t, i: 0, left: tileHolds(seam), grow: 0 });
    else if (home.has(t) || rocky.has(t)) out.push({ kind: 'stone', t, i: 0, left: NODES.stoneTile, grow: 0 });
  }
  return out;
}

// ---- Lookups (cached per state and nodeRev, never stored) ----

interface NodeCache {
  rev: number;
  /** Nodes when the tree map was built (6e: planting adds nodes, so a longer list rebuilds it). */
  count: number;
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
  const rebuild = !c || c.count !== s.nodes.length;
  const trees = rebuild ? new Map<number, number[]>() : c!.trees;
  if (rebuild) {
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
  c = { rev: s.nodeRev, count: s.nodes.length, deposit, trees };
  caches.set(s, c);
  return c;
}

/** The live deposit (stone or ore) on a tile, or null. */
export function depositAt(s: SimState, t: number): ResourceNode | null {
  const k = cacheOf(s).deposit[t]!;
  return k >= 0 ? s.nodes[k]! : null;
}

/** Node indices of the live deposits of `kind` (9e: 'seam' is any ore) a quarry or mine at (x, y) can dig. */
export function digTiles(s: SimState, kind: Deposit | 'seam', x: number, y: number, size: number): number[] {
  const c = cacheOf(s);
  const out: number[] = [];
  for (let ty = y - DIG_RING; ty < y + size + DIG_RING; ty++) {
    for (let tx = x - DIG_RING; tx < x + size + DIG_RING; tx++) {
      if (!inGrid(tx, ty)) continue;
      const k = c.deposit[tileIndex(tx, ty)]!;
      if (k >= 0 && (s.nodes[k]!.kind === kind || (kind === 'seam' && s.nodes[k]!.kind !== 'stone'))) out.push(k);
    }
  }
  return out;
}

/** 13: whether a quarry or mine there has anything to dig (asked of each one every tick). */
export function canDig(s: SimState, kind: Deposit | 'seam', x: number, y: number, size: number): boolean {
  const c = cacheOf(s);
  for (let ty = y - DIG_RING; ty < y + size + DIG_RING; ty++) {
    for (let tx = x - DIG_RING; tx < x + size + DIG_RING; tx++) {
      if (!inGrid(tx, ty)) continue;
      const k = c.deposit[tileIndex(tx, ty)]!;
      if (k >= 0 && (s.nodes[k]!.kind === kind || (kind === 'seam' && s.nodes[k]!.kind !== 'stone'))) return true;
    }
  }
  return false;
}

/** 9e: the kinds a quarry or mine has left to dig, in order of ORES. */
export function depositsAt(s: SimState, b: Pick<Building, 'kind' | 'x' | 'y'>): Deposit[] {
  const there = new Set(digTiles(s, b.kind === 'quarry' ? 'stone' : 'seam', b.x, b.y, BUILDINGS[b.kind].size).map((k) => s.nodes[k]!.kind));
  return (['stone', ...ORES] as const).filter((r) => there.has(r));
}

/** Whether any live deposit (stone or ore) lies under a footprint. */
export function depositUnder(s: SimState, x: number, y: number, size: number): Deposit | null {
  const c = cacheOf(s);
  for (let ty = y; ty < y + size; ty++) {
    for (let tx = x; tx < x + size; tx++) {
      if (!inGrid(tx, ty)) continue;
      const k = c.deposit[tileIndex(tx, ty)]!;
      if (k >= 0) return s.nodes[k]!.kind as Deposit;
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
        if (n.sap) n.sap = false;
        hit = true;
      }
    }
  }
  if (hit) s.nodeRev++;
  // 9b: berry bushes go too.
  const kept = s.bushes.filter((b) => !(b.t % GRID >= x && b.t % GRID < x + w && b.t >= y * GRID && b.t < (y + h) * GRID));
  if (kept.length < s.bushes.length) {
    s.bushes = kept;
    s.bushRev++;
  }
  return wood;
}

/** Clears the trees under a building's footprint; returns their wood. */
export function clearUnder(s: SimState, b: Building): number {
  const size = BUILDINGS[b.kind].size;
  return clearTrees(s, b.x, b.y, size, size);
}

/** Stumps grow back into trees, and saplings (6e) grow up. Called once a tick; cheap (one pass a second). */
export function regrowTrees(s: SimState): void {
  if (s.tick % 30 !== 0) return;
  let changed = false;
  for (const n of s.nodes) {
    if (n.kind !== 'tree' || n.left > 0 || n.grow <= 0) continue;
    n.grow = Math.max(0, n.grow - 30);
    if (n.grow === 0) {
      n.left = treeWood(treePos(n).size);
      if (n.sap) n.sap = false;
      changed = true;
    }
  }
  if (changed) s.nodeRev++;
}

/** 6e: is a tree node on its tile now: standing, a stump growing back or a sapling (not cleared)? */
export function treeStands(n: ResourceNode): boolean {
  return n.kind === 'tree' && (n.left > 0 || n.grow > 0);
}

/** 6e: any tree (standing, stump or sapling) within `r` tiles (a square) of tile (x, y)? */
export function treeNear(s: SimState, x: number, y: number, r: number): boolean {
  for (let ty = y - r; ty <= y + r; ty++) {
    for (let tx = x - r; tx <= x + r; tx++) {
      if (!inGrid(tx, ty)) continue;
      for (const k of treesOn(s, tileIndex(tx, ty))) if (treeStands(s.nodes[k]!)) return true;
    }
  }
  return false;
}

/**
 * 6e: plants a sapling on tile t (the caller checked the ground): it grows into a tree in
 * FORESTER.growTicks. A planted tree cleared from this tile before is used again, so building
 * and planting over and over doesn't grow the node list.
 */
export function plantTree(s: SimState, t: number, growTicks: number): number {
  const old = treesOn(s, t).find((k) => s.nodes[k]!.i < 0 && s.nodes[k]!.grow < 0);
  const n: ResourceNode = { kind: 'tree', t, i: -1, left: 0, grow: growTicks, sap: true };
  let k: number;
  if (old !== undefined) {
    s.nodes[old] = n;
    k = old;
  } else {
    k = s.nodes.length;
    s.nodes.push(n);
  }
  s.nodeRev++;
  return k;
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
export function dig(s: SimState, b: Building, kind: Deposit, amount: number): number {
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
  const p = treePos(s.nodes[k]!);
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
export function addDeposit(s: SimState, kind: Deposit, x: number, y: number): void {
  s.nodes.push({ kind, t: tileIndex(x, y), i: 0, left: kind === 'stone' ? NODES.stoneTile : NODES.oreTile, grow: 0 });
  s.nodeRev++;
}
