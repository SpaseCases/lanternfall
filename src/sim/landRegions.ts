// 6b: regions cut along the land (called by landgen.ts, in its canonical frame). Sites go on
// flat, dry ground by best-candidate sampling; a weighted flood from the sites then claims the
// land, where rivers, slopes and foothills cost a lot, so borders settle on rivers and ridges.
// Mountain cores belong to no region (NO_REGION). Kinds follow the land (ore and hills by the
// mountains, meadow by the water, fields on the flats, forest the rest), then fords go where the
// river is the border between two regions, and the start pair is picked for 6c.
//
// Pure and seeded; same arithmetic rules as landgen.ts.

import { LAND, TILE, type RegionKind } from './config.ts';
import { MinHeap } from './field.ts';
import { smooth, valueNoise } from './land.ts';
import { CORE, DIR16, FOOT, FORD, NO_REGION, STEEP, WATER, type LandRegion, type River } from './landgen.ts';
import { hash2 } from './rng.ts';

export interface CutInput {
  seed: number;
  w: number;
  mid: number;
  height: Float32Array;
  mountain: Float32Array;
  flags: Uint8Array;
  riverOf: Uint8Array;
  rivers: River[];
  riverDist: Float64Array;
}

export interface CutOutput {
  regionOf: Uint8Array;
  regions: LandRegion[];
  bias: Float32Array;
  woods: Float32Array;
  rocks: Float32Array;
  start: [number, number];
  next: number;
}

const NAME_A = ['Ash', 'Black', 'Grey', 'Elder', 'Oak', 'Thorn', 'Wolf', 'Raven', 'Still', 'Bram', 'Cold', 'Hollow', 'Red', 'Wren', 'Mist', 'Stag', 'Fen', 'Hart', 'Briar', 'Kestrel', 'Moss', 'Iron'];
const NAME_B: Record<RegionKind, readonly string[]> = {
  home: ['hold'],
  forest: ['wood', 'holt', 'shaw', 'hurst'],
  hills: ['crag', 'tor', 'fell', 'scar'],
  ore: ['delve', 'rake', 'pits'],
  meadow: ['mead', 'lea', 'ford'],
  fields: ['field', 'acre', 'ham'],
};
/** The land's lean per region kind: woods ×, woods shift, rocks ×, rocks shift (M6's table). */
const BIAS: Record<RegionKind, readonly [number, number, number, number]> = {
  home: [0.6, 0, 0.5, 0],
  forest: [1.5, 0.12, 0.4, 0],
  hills: [0.6, 0, 1.25, 0.04],
  ore: [0.5, 0, 1.15, 0.03],
  meadow: [0.55, 0, 0.6, 0],
  fields: [0.15, 0, 0.3, 0],
};

const UNSET = 254;
/** No ford this close to a spring (path tiles), nor two fords on the main river closer than FORD_GAP. */
const SPRING_CLEAR = 22;
const FORD_GAP = 30;

export function cutRegions(inp: CutInput): CutOutput {
  const { seed, w, mid, height, mountain, flags, riverDist } = inp;
  const n = w * w;
  const H = (k: number): number => hash2(seed, 95000 + k);
  const ns = (k: number): number => (Math.imul(seed, 6151) + k * 97) | 0;

  // Slope (m per m) per tile, the steepest step to a 4-neighbour.
  const slope = new Float32Array(n);
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const t = y * w + x;
      const h0 = height[t]!;
      let s = 0;
      if (x > 0) s = Math.max(s, Math.abs(h0 - height[t - 1]!));
      if (x < w - 1) s = Math.max(s, Math.abs(h0 - height[t + 1]!));
      if (y > 0) s = Math.max(s, Math.abs(h0 - height[t - w]!));
      if (y < w - 1) s = Math.max(s, Math.abs(h0 - height[t + w]!));
      slope[t] = s / TILE;
    }
  }

  // ---- sites (best candidate of 30, on flat dry ground) ----
  const count = Math.floor(LAND.regions[0] + H(1) * (LAND.regions[1] - LAND.regions[0] + 0.999));
  const sites: Array<{ x: number; y: number }> = [{ x: mid, y: mid }];
  const valeOut = (LAND.vale + 22) * (LAND.vale + 22);
  for (let k = 1; k < count; k++) {
    let best = -1;
    let bestD = -1;
    for (let c = 0; c < 30; c++) {
      const x = 10 + Math.floor(H(100 + k * 64 + c * 2) * (w - 20));
      const y = 10 + Math.floor(H(101 + k * 64 + c * 2) * (w - 20));
      const t = y * w + x;
      if (flags[t]! & (CORE | FOOT | STEEP | WATER) || riverDist[t]! < 8) continue;
      if ((x - mid) * (x - mid) + (y - mid) * (y - mid) < valeOut) continue;
      let dmin = Infinity;
      for (const s of sites) dmin = Math.min(dmin, (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y));
      if (dmin > bestD) (bestD = dmin), (best = t);
    }
    if (best >= 0) sites.push({ x: best % w, y: Math.floor(best / w) });
  }

  // ---- the weighted flood ----
  const regionOf = new Uint8Array(n).fill(UNSET);
  const cost = new Float64Array(n).fill(1e18);
  const heap = new MinHeap(n * 4 + 4096);
  const sn = ns(1);
  const lo = mid - 1 - LAND.yard;
  const hi = mid + LAND.yard;
  for (let y = lo; y <= hi; y++) for (let x = lo; x <= hi; x++) (cost[y * w + x] = 0), (regionOf[y * w + x] = 0), heap.push(y * w + x, 0);
  for (let r = 1; r < sites.length; r++) {
    const t = sites[r]!.y * w + sites[r]!.x;
    if (cost[t] === 0) continue;
    cost[t] = 0;
    regionOf[t] = r;
    heap.push(t, 0);
  }
  const step = (t: number): number => {
    const f = flags[t]!;
    const x = t % w;
    const y = (t - x) / w;
    return 1 + valueNoise(x / 6, y / 6, sn) * 0.8 + slope[t]! * 5 + (f & FOOT ? 1.5 : 0) + (f & WATER ? 30 : 0);
  };
  while (heap.size > 0) {
    const t = heap.popIndex();
    const d = heap.lastKey;
    if (d > cost[t]!) continue;
    const x = t % w;
    for (const o of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w]) {
      if (o < 0 || o >= n || flags[o]! & CORE) continue;
      const nd = d + step(o);
      if (nd < cost[o]!) {
        cost[o] = nd;
        regionOf[o] = regionOf[t]!;
        heap.push(o, nd);
      }
    }
  }
  for (let t = 0; t < n; t++) if (regionOf[t] === UNSET) regionOf[t] = NO_REGION;

  // ---- merge regions that came out too small, then renumber ----
  let total = sites.length;
  for (;;) {
    const tiles = new Int32Array(total);
    for (let t = 0; t < n; t++) if (regionOf[t] !== NO_REGION) tiles[regionOf[t]!]!++;
    let small = -1;
    for (let r = 1; r < total; r++) if (tiles[r]! > 0 && tiles[r]! < LAND.minRegion && (small < 0 || tiles[r]! < tiles[small]!)) small = r;
    if (small < 0) break;
    const border = new Int32Array(total);
    forEachEdge(w, regionOf, (a, b) => {
      if (a === small && b !== NO_REGION) border[b]!++;
      else if (b === small && a !== NO_REGION) border[a]!++;
    });
    let into = -1;
    for (let r = 1; r < total; r++) if (r !== small && border[r]! > 0 && (into < 0 || border[r]! > border[into]!)) into = r;
    if (into < 0) into = 0;
    for (let t = 0; t < n; t++) if (regionOf[t] === small) regionOf[t] = into;
  }
  {
    const used = new Int32Array(total).fill(-1);
    let next = 0;
    for (let r = 0; r < total; r++) if (regionOf.includes(r)) used[r] = next++;
    for (let t = 0; t < n; t++) if (regionOf[t] !== NO_REGION) regionOf[t] = used[regionOf[t]!]!;
    total = next;
  }

  // ---- what each region is like ----
  const nearCore = levels(w, (t) => (flags[t]! & CORE) !== 0, 14);
  const stats = Array.from({ length: total }, () => ({ tiles: 0, mtn: 0, slope: 0, wet: 0, woods: 0, far: 0 }));
  const sw = ns(2);
  for (let t = 0; t < n; t++) {
    const r = regionOf[t]!;
    if (r === NO_REGION) continue;
    const x = t % w;
    const y = (t - x) / w;
    const st = stats[r]!;
    st.tiles++;
    if (nearCore[t]! >= 0) st.mtn += 1 - nearCore[t]! / 15;
    st.slope += Math.min(1, slope[t]!);
    if (riverDist[t]! <= 10) st.wet++;
    st.woods += valueNoise(x / 60, y / 60, sw);
    st.far += ((x - mid) * (x - mid) + (y - mid) * (y - mid)) / (mid * mid);
  }
  for (const st of stats) {
    const k = 1 / Math.max(1, st.tiles);
    st.mtn *= k;
    st.slope *= k;
    st.wet *= k;
    st.woods *= k;
    st.far *= k;
  }
  // Kinds: ore and hills by the mountains, meadow by the water, fields on the flats near home,
  // forest the rest. Each kind takes its quota of the best remaining regions, in that order.
  const kinds: RegionKind[] = new Array<RegionKind>(total).fill('forest');
  kinds[0] = 'home';
  const m = total - 1;
  const quota: Array<[RegionKind, number, (r: number) => number]> = [
    ['ore', Math.max(2, Math.round(m * 0.13)), (r) => stats[r]!.mtn * 3 + stats[r]!.slope * 2],
    ['hills', Math.max(2, Math.round(m * 0.2)), (r) => stats[r]!.slope * 4 + stats[r]!.mtn],
    ['meadow', Math.max(2, Math.round(m * 0.17)), (r) => stats[r]!.wet * 3 - stats[r]!.slope * 3],
    ['fields', Math.max(2, Math.round(m * 0.17)), (r) => -stats[r]!.slope * 5 - stats[r]!.woods * 2 - stats[r]!.far * 2 - stats[r]!.mtn * 2],
  ];
  const free = new Set<number>();
  for (let r = 1; r < total; r++) free.add(r);
  for (const [kind, q, score] of quota) {
    for (let i = 0; i < q && free.size > 0; i++) {
      let best = -1;
      for (const r of free) if (best < 0 || score(r) > score(best)) best = r;
      kinds[best] = kind;
      free.delete(best);
    }
  }

  // Stone for the start: a hills region must border the keep's on its own bank. If none does,
  // the neighbour most like hills swaps kinds with the hills region least like it.
  {
    const near = new Set<number>();
    const reachDry = reachFrom(w, flags, mid * w + mid, false);
    forEachEdge(w, regionOf, (a, b) => {
      if (a === 0 && b !== NO_REGION) near.add(b);
      if (b === 0 && a !== NO_REGION) near.add(a);
    });
    const ownBank = [...near].filter((r) => {
      let dry = 0;
      let got = 0;
      for (let t = 0; t < n; t++) if (regionOf[t] === r && !(flags[t]! & (WATER | CORE))) (dry++, reachDry[t] && got++);
      return got * 2 >= dry;
    });
    if (ownBank.length && !ownBank.some((r) => kinds[r] === 'hills')) {
      const hillsScore = quota[1]![2];
      const take = ownBank.reduce((a, b) => (hillsScore(b) > hillsScore(a) ? b : a));
      let give = -1;
      for (let r = 1; r < total; r++) if (kinds[r] === 'hills' && (give < 0 || hillsScore(r) < hillsScore(give))) give = r;
      if (give >= 0) {
        kinds[give] = kinds[take]!;
        kinds[take] = 'hills';
      }
    }
  }

  // ---- hearts: the deepest dry, buildable tile ----
  const depth = interiorDepth(w, regionOf, (t) => (flags[t]! & (WATER | CORE | STEEP | FOOT)) !== 0);
  const heart = new Int32Array(total).fill(-1);
  const bestDepth = new Float64Array(total).fill(-1);
  for (let t = 0; t < n; t++) {
    const r = regionOf[t]!;
    if (r === NO_REGION) continue;
    const s = depth[t]! + hash2(t, seed + 801) * 0.5;
    if (s > bestDepth[r]!) (bestDepth[r] = s), (heart[r] = t);
  }
  heart[0] = mid * w + mid;

  // ---- the land's lean, blurred, with outcrops round hills and ore hearts ----
  const raw = new Float32Array(n * 4);
  for (let t = 0; t < n; t++) {
    const r = regionOf[t]!;
    const b = BIAS[r === NO_REGION ? 'hills' : kinds[r]!];
    for (let c = 0; c < 4; c++) raw[t * 4 + c] = b[c]!;
  }
  const bias = new Float32Array(n * 4);
  blur4(w, raw, bias, LAND.blur);
  blur4(w, bias, raw, LAND.blur);
  bias.set(raw);
  const oR2 = LAND.outcropR * LAND.outcropR;
  for (let r = 1; r < total; r++) {
    if (kinds[r] !== 'hills' && kinds[r] !== 'ore') continue;
    const hx = heart[r]! % w;
    const hy = Math.floor(heart[r]! / w);
    for (let y = Math.max(0, hy - LAND.outcropR); y <= Math.min(w - 1, hy + LAND.outcropR); y++) {
      for (let x = Math.max(0, hx - LAND.outcropR); x <= Math.min(w - 1, hx + LAND.outcropR); x++) {
        const dd = (x - hx) * (x - hx) + (y - hy) * (y - hy);
        if (dd >= oR2) continue;
        const k = 1 - dd / oR2;
        bias[(y * w + x) * 4 + 3] = bias[(y * w + x) * 4 + 3]! + 0.4 * k * k * (3 - 2 * k);
      }
    }
  }

  // ---- woods and rocks (previews; 6c places nodes from them) ----
  const woods = new Float32Array(n);
  const rocks = new Float32Array(n);
  const sf = ns(3);
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const t = y * w + x;
      const f = flags[t]!;
      if (f & (WATER | CORE)) continue;
      const X = (x + 0.5) * TILE;
      const Y = (y + 0.5) * TILE;
      const l0 = bias[t * 4]!;
      const l1 = bias[t * 4 + 1]!;
      const l2 = bias[t * 4 + 2]!;
      const l3 = bias[t * 4 + 3]!;
      const wx = X + (valueNoise(X / 40, Y / 40, sf) - 0.5) * 30;
      let rk = Math.min(1, smooth(0.6 - l3, 0.74 - l3, fbm3(wx - 200, Y + 150, 38, sf + 1)) * l2);
      rk = Math.max(rk, smooth(0.25, 0.55, mountain[t]!) * 0.9);
      const r2 = (x + 0.5 - mid) * (x + 0.5 - mid) + (y + 0.5 - mid) * (y + 0.5 - mid);
      const nearKeep = smooth((LAND.yard + 3) * (LAND.yard + 3), (LAND.vale + 4) * (LAND.vale + 4), r2);
      rocks[t] = rk * nearKeep;
      const wn = fbm3(X + (valueNoise(X / 60, Y / 60, sf + 2) - 0.5) * 50, Y + (valueNoise(X / 60, Y / 60, sf + 3) - 0.5) * 50, 95, sf + 4);
      const wd = Math.min(1, smooth(0.38 - l1, 0.56 - l1, wn) * l0);
      const clearing = smooth(LAND.vale * LAND.vale, (LAND.vale + 26) * (LAND.vale + 26), r2);
      woods[t] = wd * clearing * (1 - smooth(0.35, 0.75, mountain[t]!)) * (1 - 0.8 * rocks[t]!) * (riverDist[t]! < 3 ? 0.3 : 1);
    }
  }

  // ---- fords, then any land still cut off gets one ----
  for (const river of inp.rivers) placeFords(inp, river, regionOf);
  for (let round = 0; round < 6; round++) {
    const reach = reachFrom(w, flags, mid * w + mid, true);
    if (!bridgePocket(inp, regionOf, reach)) break;
  }
  {
    // Small walkable bits still cut off (a sliver of bank between the river and the rim) become crags.
    const reach = reachFrom(w, flags, mid * w + mid, true);
    for (let t = 0; t < n; t++) {
      if (reach[t] || flags[t]! & CORE || (flags[t]! & WATER && !(flags[t]! & FORD))) continue;
      if (componentSize(w, flags, reach, t) <= 60) markCrag(w, flags, regionOf, reach, t, woods, rocks);
    }
  }

  // ---- region records ----
  const across = reachFrom(w, flags, mid * w + mid, false);
  const regions: LandRegion[] = [];
  const prefixes = shuffle(NAME_A.slice(), seed, 500);
  const nb = Array.from({ length: total }, () => new Set<number>());
  forEachEdge(w, regionOf, (a, b) => {
    if (a === NO_REGION || b === NO_REGION) return;
    nb[a]!.add(b);
    nb[b]!.add(a);
  });
  const walk = new Int32Array(total);
  const reached = new Int32Array(total);
  const tiles = new Int32Array(total);
  const touchesCore = new Uint8Array(total);
  const touchesWater = new Uint8Array(total);
  for (let t = 0; t < n; t++) {
    const r = regionOf[t]!;
    if (r === NO_REGION) continue;
    tiles[r]!++;
    const f = flags[t]!;
    if (f & WATER) touchesWater[r] = 1;
    if (!(f & (WATER | CORE))) {
      walk[r]!++;
      if (across[t]) reached[r]!++;
    }
    const x = t % w;
    for (const o of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w]) if (o >= 0 && o < n && flags[o]! & CORE) touchesCore[r] = 1;
  }
  for (let r = 0; r < total; r++) {
    const kind = kinds[r]!;
    const sfx = NAME_B[kind];
    regions.push({
      id: r,
      kind,
      name: r === 0 ? 'Lanternhold' : prefixes[r % prefixes.length]! + sfx[Math.floor(H(700 + r) * sfx.length)]!,
      hx: heart[r]! % w,
      hy: Math.floor(heart[r]! / w),
      tiles: tiles[r]!,
      wild: false,
      mountain: touchesCore[r] === 1,
      river: touchesWater[r] === 1,
      across: reached[r]! * 2 < walk[r]!,
      neighbours: [...nb[r]!].sort((a, b) => a - b),
      camp: false,
      edge: [],
    });
  }

  // ---- the start pair, the next claim, camps ----
  const wood = new Float64Array(total);
  const stone = new Float64Array(total);
  for (let t = 0; t < n; t++) {
    const r = regionOf[t]!;
    if (r === NO_REGION) continue;
    wood[r] = wood[r]! + woods[t]!;
    if (rocks[t]! >= 0.8) stone[r] = stone[r]! + 1;
  }
  const home = regions[0]!.neighbours;
  let cands = home.filter((r) => !regions[r]!.across);
  if (cands.length < 2) cands = home.slice();
  let start: [number, number] = [cands[0] ?? 1, cands[1] ?? 2];
  let bestS = -Infinity;
  for (let i = 0; i < cands.length; i++) {
    for (let j = i + 1; j < cands.length; j++) {
      const a = cands[i]!;
      const b = cands[j]!;
      const adj = regions[a]!.neighbours.includes(b) ? 1.5 : 0;
      const s = adj + Math.min(1, (wood[0]! + wood[a]! + wood[b]!) / LAND.startWood) + 2 * Math.min(1, (stone[0]! + stone[a]! + stone[b]!) / LAND.startStone) + H(800 + a * 31 + b) * 0.1;
      if (s > bestS) (bestS = s), (start = [a, b]);
    }
  }
  const startSet = new Set([0, start[0], start[1]]);
  let next = -1;
  let bestN = -Infinity;
  for (const r of startSet) {
    for (const o of regions[r]!.neighbours) {
      if (startSet.has(o)) continue;
      const reg = regions[o]!;
      const s = (reg.across ? 0 : 2) + Math.min(1, wood[o]! / 500) + (reg.kind === 'ore' || reg.kind === 'hills' ? 1 : 0) + H(900 + o) * 0.1;
      if (s > bestN) (bestN = s), (next = o);
    }
  }
  const border = new Set<number>();
  for (const r of startSet) for (const o of regions[r]!.neighbours) if (!startSet.has(o) && o !== next) border.add(o);
  for (const reg of regions) {
    if (startSet.has(reg.id) || reg.id === next) continue;
    reg.camp = border.has(reg.id) ? H(950 + reg.id) < 0.5 : true;
  }
  const ring = [...border].sort((a, b) => a - b);
  if (ring.length && ring.every((r) => !regions[r]!.camp)) regions[ring[0]!]!.camp = true;

  return { regionOf, regions, bias, woods, rocks, start, next };
}

// ---- fords ----

/** The DIR16 direction nearest (dx, dy) (largest dot product; no normalising needed). */
function nearestDir(dx: number, dy: number): readonly [number, number] {
  let best = DIR16[0]!;
  let bd = -Infinity;
  for (const d of DIR16) {
    const v = d[0] * dx + d[1] * dy;
    if (v > bd) (bd = v), (best = d);
  }
  return best;
}

/** From path tile i, the first dry tile sideways (sign ±1), or -1 (off the grid, or mountain). */
function bankOf(inp: CutInput, path: number[], i: number, sign: number): { bank: number; line: number[] } {
  const { w, flags } = inp;
  const a = path[Math.max(0, i - 3)]!;
  const b = path[Math.min(path.length - 1, i + 3)]!;
  const dx = (b % w) - (a % w);
  const dy = Math.floor(b / w) - Math.floor(a / w);
  const d = nearestDir(-dy * sign, dx * sign);
  const cx = path[i]! % w;
  const cy = Math.floor(path[i]! / w);
  const line: number[] = [path[i]!];
  let lx = cx;
  let ly = cy;
  for (let k = 1; k <= 14; k++) {
    const x = Math.round(cx + (d[0] * k) / 1024);
    const y = Math.round(cy + (d[1] * k) / 1024);
    if (x < 0 || y < 0 || x >= w || y >= w) return { bank: -1, line };
    if (x !== lx && y !== ly) {
      // keep the line 4-connected
      const side = ly * w + x;
      if (!(flags[side]! & WATER)) return { bank: flags[side]! & CORE ? -1 : side, line };
      line.push(side);
    }
    if (x === lx && y === ly) continue;
    lx = x;
    ly = y;
    const t = y * w + x;
    if (!(flags[t]! & WATER)) return { bank: flags[t]! & CORE ? -1 : t, line };
    line.push(t);
  }
  return { bank: -1, line };
}

function addFord(inp: CutInput, river: River, i: number): boolean {
  const tiles = new Set<number>();
  for (const j of [i - 1, i, i + 1]) {
    if (j < 0 || j >= river.path.length) continue;
    const l = bankOf(inp, river.path, j, 1);
    const r = bankOf(inp, river.path, j, -1);
    if (j === i && (l.bank < 0 || r.bank < 0)) return false;
    for (const t of l.line) if (inp.flags[t]! & WATER) tiles.add(t);
    for (const t of r.line) if (inp.flags[t]! & WATER) tiles.add(t);
  }
  const list = [...tiles].sort((a, b) => a - b);
  for (const t of list) inp.flags[t] = inp.flags[t]! | FORD;
  river.fords.push(list);
  return true;
}

function placeFords(inp: CutInput, river: River, regionOf: Uint8Array): void {
  const p = river.path;
  // Where the river is a border: the regions on its two banks, per path tile.
  const key = new Int32Array(p.length).fill(-1);
  for (let i = 0; i < p.length; i++) {
    const l = bankOf(inp, p, i, 1).bank;
    const r = bankOf(inp, p, i, -1).bank;
    if (l < 0 || r < 0) continue;
    const a = regionOf[l]!;
    const b = regionOf[r]!;
    if (a === NO_REGION || b === NO_REGION) continue;
    key[i] = Math.min(a, b) * 256 + Math.max(a, b);
  }
  // The longest run of each pair; a ford in its middle. Not by the source, the mouth or a confluence.
  const runs = new Map<number, { from: number; len: number }>();
  for (let i = 0; i < p.length; ) {
    let j = i;
    while (j < p.length && key[j] === key[i]) j++;
    const k = key[i]!;
    if (k >= 0) {
      const prev = runs.get(k);
      if (!prev || j - i > prev.len) runs.set(k, { from: i, len: j - i });
    }
    i = j;
  }
  const lo = SPRING_CLEAR;
  const hi = p.length - 4;
  const ok = (i: number): boolean => i >= lo && i < hi && !(inp.flags[p[i]!]! & FORD) && !nearOtherRiver(inp, river, p[i]!);
  const chosen: number[] = [];
  const every = LAND.fordEveryBorder as boolean;
  const most = every ? Infinity : river.id === 1 ? LAND.fords[1] : 2;
  const least = river.id === 1 ? LAND.fords[0] : 1;
  const gap = river.id === 1 ? FORD_GAP : 16;
  // One ford in the middle of each border the river makes, longest borders first, up to `most`
  // and never two close together (owner: 3–5 a river; a border past the fifth shares a ford
  // with its neighbours, since any shared border counts for claiming).
  const sorted = [...runs.entries()].sort((a, b) => b[1].len - a[1].len || a[0] - b[0]);
  for (const [k, run] of sorted) {
    const a = k >> 8;
    const b = k & 255;
    // A border is two regions facing each other for at least 8 tiles (not bank flicker).
    if (a === b || run.len < 8) continue;
    const pair = { a, b, ford: -1 };
    river.pairs.push(pair);
    if (chosen.length >= most) continue;
    // Middle outward; with a ford on every border, a second try lets fords sit closer.
    // The last try (a border that meets the river only by a spring, the mouth or a confluence)
    // allows fords nearer those.
    for (const g of every ? [gap / 3, 4, 0] : [gap]) {
      const fits = g > 0 ? ok : (i: number): boolean => i >= 14 && i < p.length - 2 && !(inp.flags[p[i]!]! & FORD) && !nearOtherRiver(inp, river, p[i]!, 5);
      for (let off = 0; off < run.len && pair.ford < 0; off++) {
        const i = run.from + Math.floor(run.len / 2) + (off % 2 ? -1 : 1) * Math.ceil(off / 2);
        if (i < run.from || i >= run.from + run.len || !fits(i) || chosen.some((c) => Math.abs(c - i) < Math.max(3, g))) continue;
        if (addFord(inp, river, i)) {
          chosen.push(i);
          pair.ford = river.fords.length - 1;
        }
      }
      if (pair.ford >= 0) break;
    }
  }
  // At least `least`, spread along the river.
  while (chosen.length < least) {
    let best = -1;
    let bestGap = -Infinity;
    for (let i = lo; i < hi; i++) {
      if (!ok(i)) continue;
      let g = Infinity;
      for (const c of chosen) g = Math.min(g, Math.abs(c - i));
      if (chosen.length === 0) g = -Math.abs(i - p.length / 2);
      if (g > bestGap) (bestGap = g), (best = i);
    }
    if (best < 0 || !addFord(inp, river, best)) break;
    chosen.push(best);
  }
}

/** Is tile t within a few tiles of another river's water (a confluence)? */
function nearOtherRiver(inp: CutInput, river: River, t: number, r = 10): boolean {
  const { w, riverOf } = inp;
  const x = t % w;
  const y = Math.floor(t / w);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= w) continue;
      const o = riverOf[ny * w + nx]!;
      if (o && o !== river.id) return true;
    }
  }
  return false;
}

/** Walkable land cut off from the keep: put a ford where one bank is reached and the other is in the pocket. */
function bridgePocket(inp: CutInput, regionOf: Uint8Array, reach: Uint8Array): boolean {
  const { w, flags } = inp;
  for (const river of inp.rivers) {
    const p = river.path;
    for (let i = SPRING_CLEAR; i < p.length - 4; i++) {
      if (flags[p[i]!]! & FORD) continue;
      const l = bankOf(inp, p, i, 1).bank;
      const r = bankOf(inp, p, i, -1).bank;
      if (l < 0 || r < 0 || reach[l] === reach[r]) continue;
      const pocket = reach[l] ? r : l;
      if (componentSize(w, flags, reach, pocket) <= 60) continue;
      if (nearOtherRiver(inp, river, p[i]!)) continue;
      if (addFord(inp, river, i)) {
        const a = regionOf[l]!;
        const b = regionOf[r]!;
        if (a !== b && a !== NO_REGION && b !== NO_REGION) {
          const lo2 = Math.min(a, b);
          const hi2 = Math.max(a, b);
          const pair = river.pairs.find((q) => q.a === lo2 && q.b === hi2);
          if (pair && pair.ford < 0) pair.ford = river.fords.length - 1;
        }
        return true;
      }
    }
  }
  return false;
}

// ---- small helpers on a w×w grid ----

/** Walkable from `start` (4-way): not a core; water only at fords when `fords`, else not at all. */
export function reachFrom(w: number, flags: Uint8Array, start: number, fords: boolean): Uint8Array {
  const n = w * w;
  const seen = new Uint8Array(n);
  const q = new Int32Array(n);
  let tail = 0;
  seen[start] = 1;
  q[tail++] = start;
  for (let head = 0; head < tail; head++) {
    const t = q[head]!;
    const x = t % w;
    for (const o of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w]) {
      if (o < 0 || o >= n || seen[o]) continue;
      const f = flags[o]!;
      if (f & CORE || (f & WATER && !(fords && f & FORD))) continue;
      seen[o] = 1;
      q[tail++] = o;
    }
  }
  return seen;
}

/** Size of the unreached walkable piece holding t (stops counting past 61). */
function componentSize(w: number, flags: Uint8Array, reach: Uint8Array, t: number): number {
  const seen = new Set<number>([t]);
  const q = [t];
  while (q.length && seen.size <= 61) {
    const u = q.pop()!;
    const x = u % w;
    for (const o of [x > 0 ? u - 1 : -1, x < w - 1 ? u + 1 : -1, u - w, u + w]) {
      if (o < 0 || o >= w * w || seen.has(o) || reach[o]) continue;
      const f = flags[o]!;
      if (f & CORE || (f & WATER && !(f & FORD))) continue;
      seen.add(o);
      q.push(o);
    }
  }
  return seen.size;
}

function markCrag(w: number, flags: Uint8Array, regionOf: Uint8Array, reach: Uint8Array, t: number, woods: Float32Array, rocks: Float32Array): void {
  const q = [t];
  const seen = new Set<number>([t]);
  while (q.length) {
    const u = q.pop()!;
    flags[u] = (flags[u]! & ~(FOOT | STEEP)) | CORE;
    regionOf[u] = NO_REGION;
    woods[u] = 0;
    rocks[u] = 0;
    const x = u % w;
    for (const o of [x > 0 ? u - 1 : -1, x < w - 1 ? u + 1 : -1, u - w, u + w]) {
      if (o < 0 || o >= w * w || seen.has(o) || reach[o]) continue;
      const f = flags[o]!;
      if (f & CORE || (f & WATER && !(f & FORD))) continue;
      seen.add(o);
      q.push(o);
    }
  }
}

/** BFS steps (4-way) from the tiles where `from` holds, up to `max`; -1 beyond. */
function levels(w: number, from: (t: number) => boolean, max: number): Int16Array {
  const n = w * w;
  const d = new Int16Array(n).fill(-1);
  const q = new Int32Array(n);
  let tail = 0;
  for (let t = 0; t < n; t++) if (from(t)) (d[t] = 0), (q[tail++] = t);
  for (let head = 0; head < tail; head++) {
    const t = q[head]!;
    if (d[t]! >= max) continue;
    const x = t % w;
    for (const o of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w]) {
      if (o >= 0 && o < n && d[o] === -1) (d[o] = d[t]! + 1), (q[tail++] = o);
    }
  }
  return d;
}

/** Calls f(a, b) for every pair of 4-neighbours in different regions. */
function forEachEdge(w: number, regionOf: Uint8Array, f: (a: number, b: number) => void): void {
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const t = y * w + x;
      const r = regionOf[t]!;
      if (x + 1 < w && regionOf[t + 1] !== r) f(r, regionOf[t + 1]!);
      if (y + 1 < w && regionOf[t + w] !== r) f(r, regionOf[t + w]!);
    }
  }
}

/** Steps from each tile to the nearest border, the grid's edge or a `wall` tile. */
function interiorDepth(w: number, regionOf: Uint8Array, wall: (t: number) => boolean): Int32Array {
  const n = w * w;
  const depth = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let tail = 0;
  for (let t = 0; t < n; t++) {
    const x = t % w;
    const y = (t - x) / w;
    const r = regionOf[t];
    if (wall(t) || x === 0 || y === 0 || x === w - 1 || y === w - 1 || regionOf[t - 1] !== r || regionOf[t + 1] !== r || regionOf[t - w] !== r || regionOf[t + w] !== r) {
      depth[t] = 0;
      queue[tail++] = t;
    }
  }
  for (let head = 0; head < tail; head++) {
    const t = queue[head]!;
    const x = t % w;
    const y = (t - x) / w;
    for (const o of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, y > 0 ? t - w : -1, y < w - 1 ? t + w : -1]) {
      if (o >= 0 && depth[o] === -1) (depth[o] = depth[t]! + 1), (queue[tail++] = o);
    }
  }
  return depth;
}

/** Box blur of a 4-channel tile field, `r` tiles each way, separable, edges clamped. */
function blur4(w: number, src: Float32Array, dst: Float32Array, r: number): void {
  const tmp = new Float32Array(src.length);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let d = -r; d <= r; d++) sum += src[(y * w + Math.min(w - 1, Math.max(0, x + d))) * 4 + c]!;
        tmp[(y * w + x) * 4 + c] = sum * k;
      }
    }
  }
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let d = -r; d <= r; d++) sum += tmp[(Math.min(w - 1, Math.max(0, y + d)) * w + x) * 4 + c]!;
        dst[(y * w + x) * 4 + c] = sum * k;
      }
    }
  }
}

/** Fractal value noise, 3 octaves, each turned by the fixed (0.8, -0.6; 0.6, 0.8) (no trig). */
export function fbm3(x: number, y: number, scale: number, seed: number): number {
  let px = x / scale;
  let py = y / scale;
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < 3; o++) {
    sum += amp * valueNoise(px, py, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    const nx = 1.6 * px - 1.2 * py;
    py = 1.2 * px + 1.6 * py;
    px = nx;
  }
  return sum / norm;
}

function shuffle<T>(list: T[], seed: number, salt: number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(hash2(seed, 95000 + salt + i) * (i + 1));
    const tmp = list[i]!;
    list[i] = list[j]!;
    list[j] = tmp;
  }
  return list;
}
