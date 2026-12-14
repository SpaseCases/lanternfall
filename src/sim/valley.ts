// M6: the valley generator. One valley per town seed, "mountain back" layout (owner's pick,
// 2026-12-14): a ridge closes the north edge except for one pass; the keep's region sits in the
// middle with an inner ring and an outer ring of regions around it. The wild lies past the
// south, east and west edges and through the pass.
//
// Everything here is a pure function of the seed, so it is never saved: the state keeps only the
// regions' small records (claimed, outpost, camp) and the valley is rebuilt from `s.seed` and
// cached. Only +, -, *, / and floor are used (no trig, exp or hypot), so every browser builds the
// same borders.

import { GRID, VALLEY, type RegionKind } from './config.ts';
import { valueNoise } from './land.ts';
import { hash2 } from './rng.ts';

export interface ValleyRegion {
  id: number;
  kind: RegionKind;
  /** 0 the keep's region, 1 inner ring, 2 outer ring. */
  ring: 0 | 1 | 2;
  name: string;
  /** The region's heart: the tile deepest inside it (labels, the camp). */
  hx: number;
  hy: number;
  /** Tiles in the region. */
  tiles: number;
  /** Touches the wild: the south, east or west edge, or the pass. */
  wild: boolean;
  /** Touches the ridge (the north edge outside the pass). */
  ridge: boolean;
  /** Ids of the regions it shares a border with, ascending. */
  neighbours: number[];
  /** Starts with a bandit camp. */
  camp: boolean;
  /** Its wild-edge tiles (for raids), ascending. */
  edge: number[];
}

export interface Valley {
  seed: number;
  /** The pass through the ridge: north-edge tiles x0..x1 (inclusive). */
  passX0: number;
  passX1: number;
  /** Per tile: its region id. */
  regionOf: Uint8Array;
  regions: ValleyRegion[];
  /**
   * The land's lean per tile (4 floats a tile: woods ×, woods shift, rocks ×, rocks shift),
   * blurred so woods and rocks fade across a border instead of stopping at it (`land.ts`).
   */
  bias: Float32Array;
}

/** 16 compass directions × 1024 (x east, y south), so no trig is needed. */
const DIR16: ReadonlyArray<readonly [number, number]> = [
  [1024, 0], [946, 392], [724, 724], [392, 946], [0, 1024], [-392, 946], [-724, 724], [-946, 392],
  [-1024, 0], [-946, -392], [-724, -724], [-392, -946], [0, -1024], [392, -946], [724, -724], [946, -392],
];

const NAME_A = ['Ash', 'Black', 'Grey', 'Elder', 'Oak', 'Thorn', 'Wolf', 'Raven', 'Still', 'Bram', 'Cold', 'Hollow', 'Red', 'Wren', 'Mist', 'Stag', 'Fen', 'Hart'];
const NAME_B: Record<RegionKind, readonly string[]> = {
  home: ['hold'],
  forest: ['wood', 'holt', 'shaw', 'hurst'],
  hills: ['crag', 'tor', 'fell', 'scar'],
  ore: ['delve', 'rake', 'pits'],
  meadow: ['mead', 'lea', 'ford'],
  fields: ['field', 'acre', 'ham'],
};

/** The land's lean per region kind: woods ×, woods shift, rocks ×, rocks shift. */
const BIAS: Record<RegionKind, readonly [number, number, number, number]> = {
  home: [0.6, 0, 0.5, 0],
  forest: [1.5, 0.12, 0.4, 0],
  hills: [0.6, 0, 1.25, 0.04],
  ore: [0.5, 0, 1.15, 0.03],
  meadow: [0.55, 0, 0.6, 0],
  fields: [0.15, 0, 0.3, 0],
};

const h = (seed: number, k: number): number => hash2(seed, 40000 + k);

function shuffle<T>(list: T[], seed: number, salt: number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(h(seed, salt + i) * (i + 1));
    const tmp = list[i]!;
    list[i] = list[j]!;
    list[j] = tmp;
  }
  return list;
}

/**
 * Is tile (x, y) on a wild edge of the valley: the south edge, the east and west edges south of
 * where the ridge wraps round, or the pass? (The rest of the rim is the ridge.)
 */
export function isWildEdge(v: Valley, x: number, y: number): boolean {
  if (y === GRID - 1) return true;
  if ((x === 0 || x === GRID - 1) && y >= VALLEY.ridgeWrap) return true;
  return y === 0 && x >= v.passX0 && x <= v.passX1;
}

/** Builds the valley for a town seed (pure). Prefer `valleyFor`, which caches. */
export function makeValley(seed: number): Valley {
  const mid = GRID / 2; // the keep's centre tile (the keep covers mid-1..mid+1)
  // ---- sites ----
  const sites: Array<{ x: number; y: number; ring: 0 | 1 | 2 }> = [{ x: mid, y: mid, ring: 0 }];
  const inner = VALLEY.inner[0] + Math.floor(h(seed, 1) * (VALLEY.inner[1] - VALLEY.inner[0] + 1));
  const outer = VALLEY.outer[0] + Math.floor(h(seed, 2) * (VALLEY.outer[1] - VALLEY.outer[0] + 1));
  const ring = (n: number, r0: number, r1: number, ringNo: 1 | 2, salt: number, start: number): void => {
    for (let i = 0; i < n; i++) {
      const d = DIR16[Math.round(start + (i * 16) / n) % 16]!;
      const r = r0 + h(seed, salt + 1 + i * 3) * (r1 - r0);
      const jx = (h(seed, salt + 2 + i * 3) - 0.5) * 2 * VALLEY.jitter;
      const jy = (h(seed, salt + 3 + i * 3) - 0.5) * 2 * VALLEY.jitter;
      const x = Math.min(GRID - 6, Math.max(5, Math.round(mid + (d[0] * r) / 1024 + jx)));
      const y = Math.min(GRID - 6, Math.max(5, Math.round(mid + (d[1] * r) / 1024 + jy)));
      sites.push({ x, y, ring: ringNo });
    }
  };
  ring(inner, VALLEY.innerR[0], VALLEY.innerR[1], 1, 100, h(seed, 100) * 16);
  // The outer ring keeps one site north-north-west, under the ridge and away from the pass, so
  // every valley has a back region the wild can't reach (the mountain back).
  ring(outer, VALLEY.outerR[0], VALLEY.outerR[1], 2, 200, 11.2 + h(seed, 200) * 0.6);

  // ---- warped Voronoi ----
  const n = GRID * GRID;
  const regionOf = new Uint8Array(n);
  const yard = VALLEY.yard;
  const warp = VALLEY.warp;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const t = y * GRID + x;
      if (Math.abs(x - mid) <= yard && Math.abs(y - mid) <= yard) {
        regionOf[t] = 0;
        continue;
      }
      const wx = x + (valueNoise(x / 11, y / 11, seed * 7 + 11) - 0.5) * warp + (valueNoise(x / 4, y / 4, seed * 7 + 13) - 0.5) * warp * 0.3;
      const wy = y + (valueNoise(x / 11, y / 11, seed * 7 + 17) - 0.5) * warp + (valueNoise(x / 4, y / 4, seed * 7 + 19) - 0.5) * warp * 0.3;
      let best = 0;
      let bestD = Infinity;
      for (let r = 0; r < sites.length; r++) {
        const dx = wx - sites[r]!.x;
        const dy = wy - sites[r]!.y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = r;
        }
      }
      regionOf[t] = best;
    }
  }
  joinFragments(regionOf, sites.length, sites);

  // ---- the pass ----
  const passX0 = VALLEY.passX[0] + Math.floor(h(seed, 3) * (VALLEY.passX[1] - VALLEY.passX[0] + 1));
  const v: Valley = { seed, passX0, passX1: passX0 + VALLEY.passWidth - 1, regionOf, regions: [], bias: new Float32Array(n * 4) };

  // ---- kinds, names, camps ----
  const innerKinds = shuffle<RegionKind>(['forest', 'hills', 'ore', 'meadow', 'fields'].slice(0, Math.max(3, inner)) as RegionKind[], seed, 300);
  while (innerKinds.length < inner) innerKinds.push('meadow');
  const outerKinds = shuffle<RegionKind>(['forest', 'forest', 'hills', 'ore', 'meadow', 'fields', 'forest', 'hills', 'meadow'].slice(0, outer) as RegionKind[], seed, 400);
  const prefixes = shuffle(NAME_A.slice(), seed, 500);
  const depth = interiorDepth(regionOf);
  // Inner camps: about half, at least one region free of bandits to claim first, and at least one held.
  const innerCamp = sites.map((_, i) => h(seed, 600 + i) < VALLEY.innerCampShare);
  const innerIds = sites.map((s, i) => (s.ring === 1 ? i : -1)).filter((i) => i >= 0);
  if (innerIds.every((i) => innerCamp[i])) innerCamp[innerIds[0]!] = false;
  if (innerIds.every((i) => !innerCamp[i])) innerCamp[innerIds[innerIds.length - 1]!] = true;
  let ki = 0;
  let ko = 0;
  for (let r = 0; r < sites.length; r++) {
    const site = sites[r]!;
    const kind: RegionKind = site.ring === 0 ? 'home' : site.ring === 1 ? innerKinds[ki++]! : outerKinds[ko++]!;
    const suffixes = NAME_B[kind];
    const name = site.ring === 0 ? 'Lanternhold' : prefixes[r % prefixes.length]! + suffixes[Math.floor(h(seed, 700 + r) * suffixes.length)]!;
    v.regions.push({
      id: r, kind, ring: site.ring, name, hx: site.x, hy: site.y, tiles: 0, wild: false, ridge: false, neighbours: [],
      camp: site.ring === 2 || (site.ring === 1 && innerCamp[r]!), edge: [],
    });
  }
  const best = new Float64Array(sites.length).fill(-1);
  const nb = sites.map(() => new Set<number>());
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const t = y * GRID + x;
      const r = regionOf[t]!;
      const reg = v.regions[r]!;
      reg.tiles++;
      // The heart: deepest tile, ties broken by a hash so hearts don't line up.
      const score = depth[t]! + hash2(t, seed + 801) * 0.5;
      if (score > best[r]!) {
        best[r] = score;
        reg.hx = x;
        reg.hy = y;
      }
      if (isWildEdge(v, x, y)) {
        reg.wild = true;
        reg.edge.push(t);
      } else if (y === 0 || x === 0 || x === GRID - 1) reg.ridge = true;
      if (x + 1 < GRID && regionOf[t + 1] !== r) {
        nb[r]!.add(regionOf[t + 1]!);
        nb[regionOf[t + 1]!]!.add(r);
      }
      if (y + 1 < GRID && regionOf[t + GRID] !== r) {
        nb[r]!.add(regionOf[t + GRID]!);
        nb[regionOf[t + GRID]!]!.add(r);
      }
    }
  }
  for (const reg of v.regions) reg.neighbours = [...nb[reg.id]!].sort((a, b) => a - b);
  // The keep's heart is the keep.
  v.regions[0]!.hx = mid;
  v.regions[0]!.hy = mid;

  // ---- the land's lean, blurred ----
  const raw = new Float32Array(n * 4);
  for (let t = 0; t < n; t++) {
    const b = BIAS[v.regions[regionOf[t]!]!.kind];
    raw[t * 4] = b[0];
    raw[t * 4 + 1] = b[1];
    raw[t * 4 + 2] = b[2];
    raw[t * 4 + 3] = b[3];
  }
  blur4(raw, v.bias, VALLEY.blur);
  blur4(v.bias, raw, VALLEY.blur);
  v.bias.set(raw);
  // Hills and ore regions always have an outcrop round their heart, whatever the noise does.
  for (let t = 0; t < n; t++) {
    const reg = v.regions[regionOf[t]!]!;
    if (reg.kind !== 'hills' && reg.kind !== 'ore') continue;
    const x = t % GRID;
    const dd = (x - reg.hx) ** 2 + ((t - x) / GRID - reg.hy) ** 2;
    const r2 = VALLEY.outcropR * VALLEY.outcropR;
    if (dd < r2) {
      const k = 1 - dd / r2;
      v.bias[t * 4 + 3] = v.bias[t * 4 + 3]! + VALLEY.outcrop * k * k * (3 - 2 * k);
    }
  }
  return v;
}

/** Each region keeps only its piece holding its site; stray pieces join the neighbour they touch most. */
function joinFragments(regionOf: Uint8Array, count: number, sites: ReadonlyArray<{ x: number; y: number }>): void {
  const n = GRID * GRID;
  const comp = new Int32Array(n);
  const queue = new Int32Array(n);
  for (let pass = 0; pass < 6; pass++) {
    comp.fill(-1);
    let moved = false;
    // Mark each region's main piece: the one flooded from its site.
    for (let r = 0; r < count; r++) {
      let start = sites[r]!.y * GRID + sites[r]!.x;
      if (regionOf[start] !== r) {
        // The site fell to a neighbour (warp): start from the region's first tile instead.
        start = regionOf.indexOf(r);
        if (start < 0) continue;
      }
      flood(regionOf, comp, queue, start, r);
    }
    // Every unmarked tile is a stray piece: give it to the most common marked neighbour.
    for (let t = 0; t < n; t++) {
      if (comp[t] !== -1) continue;
      const x = t % GRID;
      const y = (t - x) / GRID;
      const votes = new Array<number>(count).fill(0);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const o = ny * GRID + nx;
        if (comp[o] !== -1) votes[regionOf[o]!]!++;
      }
      let pick = -1;
      for (let r = 0; r < count; r++) if (votes[r]! > 0 && (pick < 0 || votes[r]! > votes[pick]!)) pick = r;
      if (pick >= 0 && pick !== regionOf[t]) {
        regionOf[t] = pick;
        moved = true;
      }
    }
    if (!moved) break;
  }
}

function flood(regionOf: Uint8Array, comp: Int32Array, queue: Int32Array, start: number, r: number): void {
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  comp[start] = r;
  while (head < tail) {
    const t = queue[head++]!;
    const x = t % GRID;
    const y = (t - x) / GRID;
    if (x > 0 && comp[t - 1] === -1 && regionOf[t - 1] === r) (comp[t - 1] = r), (queue[tail++] = t - 1);
    if (x < GRID - 1 && comp[t + 1] === -1 && regionOf[t + 1] === r) (comp[t + 1] = r), (queue[tail++] = t + 1);
    if (y > 0 && comp[t - GRID] === -1 && regionOf[t - GRID] === r) (comp[t - GRID] = r), (queue[tail++] = t - GRID);
    if (y < GRID - 1 && comp[t + GRID] === -1 && regionOf[t + GRID] === r) (comp[t + GRID] = r), (queue[tail++] = t + GRID);
  }
}

/** Steps from each tile to the nearest border with another region or the valley's edge. */
function interiorDepth(regionOf: Uint8Array): Int32Array {
  const n = GRID * GRID;
  const depth = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let tail = 0;
  for (let t = 0; t < n; t++) {
    const x = t % GRID;
    const y = (t - x) / GRID;
    const r = regionOf[t];
    if (x === 0 || y === 0 || x === GRID - 1 || y === GRID - 1 || regionOf[t - 1] !== r || regionOf[t + 1] !== r || regionOf[t - GRID] !== r || regionOf[t + GRID] !== r) {
      depth[t] = 0;
      queue[tail++] = t;
    }
  }
  for (let head = 0; head < tail; head++) {
    const t = queue[head]!;
    const x = t % GRID;
    const y = (t - x) / GRID;
    for (const o of [x > 0 ? t - 1 : -1, x < GRID - 1 ? t + 1 : -1, y > 0 ? t - GRID : -1, y < GRID - 1 ? t + GRID : -1]) {
      if (o >= 0 && depth[o] === -1) {
        depth[o] = depth[t]! + 1;
        queue[tail++] = o;
      }
    }
  }
  return depth;
}

/** Box blur of a 4-channel tile field, `r` tiles each way, separable, edges clamped. */
function blur4(src: Float32Array, dst: Float32Array, r: number): void {
  const tmp = new Float32Array(src.length);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let d = -r; d <= r; d++) sum += src[(y * GRID + Math.min(GRID - 1, Math.max(0, x + d))) * 4 + c]!;
        tmp[(y * GRID + x) * 4 + c] = sum * k;
      }
    }
  }
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let d = -r; d <= r; d++) sum += tmp[(Math.min(GRID - 1, Math.max(0, y + d)) * GRID + x) * 4 + c]!;
        dst[(y * GRID + x) * 4 + c] = sum * k;
      }
    }
  }
}

// ---- cache ----

const cache = new Map<number, Valley>();

/** The valley for a town seed, built once and kept (a few at most). */
export function valleyFor(seed: number): Valley {
  let v = cache.get(seed);
  if (!v) {
    v = makeValley(seed);
    if (cache.size >= 4) cache.delete(cache.keys().next().value!);
    cache.set(seed, v);
  }
  return v;
}

/** The region id at tile (x, y), clamped into the valley. */
export function regionAtTile(v: Valley, x: number, y: number): number {
  const cx = Math.min(GRID - 1, Math.max(0, x));
  const cy = Math.min(GRID - 1, Math.max(0, y));
  return v.regionOf[cy * GRID + cx]!;
}
