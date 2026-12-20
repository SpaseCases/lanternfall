// 6b: checks on a generated land (src/sim/landgen.ts), for tools/map-render.ts --land and the
// tests. Each returns a problem string; an empty list means the land is good.

import { LAND, type RegionKind } from './config.ts';
import { CORE, CREEK, FORD, NO_REGION, STEEP, WATER, buildable, type Land } from './landgen.ts';
import { reachFrom } from './landRegions.ts';

export interface LandStats {
  regions: number;
  smallest: number;
  largest: number;
  fords: number[];
  /** Share of the wild edge the main river cuts off from the keep (fords blocked). */
  defended: number;
  wildTiles: number;
  coreShare: number;
  waterShare: number;
}

export function landStats(land: Land): LandStats {
  const { w } = land;
  const n = w * w;
  const mid = w / 2;
  const noFord = reachFrom(w, land.flags, mid * w + mid, false);
  let cut = 0;
  for (const t of land.wildEdge) if (!noFord[t]) cut++;
  let core = 0;
  let water = 0;
  for (let t = 0; t < n; t++) {
    if (land.flags[t]! & CORE) core++;
    if (land.flags[t]! & WATER) water++;
  }
  const sizes = land.regions.map((r) => r.tiles);
  return {
    regions: land.regions.length,
    smallest: Math.min(...sizes),
    largest: Math.max(...sizes),
    fords: land.rivers.map((r) => r.fords.length),
    defended: land.wildEdge.length ? cut / land.wildEdge.length : 0,
    wildTiles: land.wildEdge.length,
    coreShare: core / n,
    waterShare: water / n,
  };
}

export function landChecks(land: Land): string[] {
  const { w, flags, regionOf } = land;
  const n = w * w;
  const mid = w / 2;
  const out: string[] = [];
  const st = landStats(land);
  if (st.regions < 13 || st.regions > 18) out.push(`${st.regions} regions (want 13–18)`);

  // Every region one piece (4-way), none too small.
  const seen = new Uint8Array(n);
  for (const reg of land.regions) {
    const start = regionOf.indexOf(reg.id);
    if (start < 0) {
      out.push(`region ${reg.id} has no tiles`);
      continue;
    }
    let count = 0;
    const q = [start];
    seen[start] = 1;
    while (q.length) {
      const t = q.pop()!;
      count++;
      const x = t % w;
      for (const o of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w]) {
        if (o >= 0 && o < n && !seen[o] && regionOf[o] === reg.id) (seen[o] = 1), q.push(o);
      }
    }
    if (count !== reg.tiles) out.push(`region ${reg.id} is in pieces (${count} of ${reg.tiles} tiles joined)`);
    if (reg.tiles < LAND.minRegion) out.push(`region ${reg.id} is small (${reg.tiles} tiles)`);
    if (reg.id > 0 && !buildable(land, reg.hy * w + reg.hx)) out.push(`region ${reg.id}'s heart is not buildable`);
  }
  // The adjacency graph is connected.
  const graph = new Set([0]);
  const gq = [0];
  while (gq.length) for (const o of land.regions[gq.pop()!]!.neighbours) if (!graph.has(o)) (graph.add(o), gq.push(o));
  if (graph.size !== land.regions.length) out.push(`${land.regions.length - graph.size} regions not joined to the keep's by borders`);

  // Every walkable tile reachable from the keep (water only at fords).
  const reach = reachFrom(w, flags, mid * w + mid, true);
  let lost = 0;
  const lostIn = new Set<number>();
  for (let t = 0; t < n; t++) {
    const f = flags[t]!;
    if (f & CORE || (f & WATER && !(f & FORD))) continue;
    if (!reach[t]) {
      lost++;
      if (regionOf[t] !== NO_REGION) lostIn.add(regionOf[t]!);
    }
  }
  if (lost) out.push(`${lost} walkable tiles can't be reached from the keep (regions ${[...lostIn].join(',')})`);

  // Rivers: unbroken (4-way through its water) from source to a wild edge; fords join two banks.
  const banks = reachLabels(land);
  for (const river of land.rivers) {
    const p = river.path;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1]!;
      const b = p[i]!;
      const adj = Math.abs(a - b) === w || (Math.abs(a - b) === 1 && Math.floor(a / w) === Math.floor(b / w));
      if (!adj) {
        out.push(`river ${river.id} path breaks at step ${i}`);
        break;
      }
    }
    const broken = p.filter((t) => !(flags[t]! & WATER)).length;
    if (broken) out.push(`river ${river.id}: ${broken} path tiles are not water`);
    if (river.id === 1) {
      const end = p[p.length - 1]!;
      const ex = end % w;
      const ey = Math.floor(end / w);
      if (ex !== 0 && ey !== 0 && ex !== w - 1 && ey !== w - 1) out.push('the main river does not reach the edge');
      else {
        // The edge beside its mouth is wild (raiders can come up both banks).
        let wild = false;
        for (let d = -8; d <= 8; d++) {
          const x = ex === 0 || ex === w - 1 ? ex : ex + d;
          const y = ey === 0 || ey === w - 1 ? ey : ey + d;
          if (x >= 0 && y >= 0 && x < w && y < w && land.flags[y * w + x]! & 32) wild = true;
        }
        if (!wild) out.push('the main river\'s mouth is not on a wild edge');
      }
      const src = p[0]!;
      let mtn = false;
      for (let dy = -8; dy <= 8 && !mtn; dy++) {
        for (let dx = -8; dx <= 8; dx++) {
          const x = (src % w) + dx;
          const y = Math.floor(src / w) + dy;
          if (x >= 0 && y >= 0 && x < w && y < w && land.mountain[y * w + x]! >= LAND.foot) (mtn = true);
        }
      }
      if (!mtn) out.push('the main river does not rise by a mountain');
      if (river.fords.length < LAND.fords[0] || (!LAND.fordEveryBorder && river.fords.length > LAND.fords[1])) out.push(`main river has ${river.fords.length} fords (want ${LAND.fords[0]}–${LAND.fords[1]})`);
    }
    if (LAND.fordEveryBorder) for (const pair of river.pairs) if (pair.ford < 0) out.push(`river ${river.id}: no ford between regions ${pair.a} and ${pair.b}`);
    river.fords.forEach((f, i) => {
      const sides = new Set<number>();
      for (const t of f) {
        const x = t % w;
        for (const o of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w]) if (o >= 0 && o < n && banks[o]! > 0) sides.add(banks[o]!);
      }
      // A tributary from an inland mountain can be walked round: there a ford is a shortcut, and
      // only has to span the water (dry tiles at least 3 apart on its two ends).
      let spans = false;
      if (sides.size < 2 && river.id === 2) {
        const dry: number[] = [];
        for (const t of f) {
          const x = t % w;
          for (const o of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w]) if (o >= 0 && o < n && banks[o]! > 0) dry.push(o);
        }
        for (const a2 of dry) for (const b2 of dry) if (Math.max(Math.abs((a2 % w) - (b2 % w)), Math.abs(Math.floor(a2 / w) - Math.floor(b2 / w))) >= 3) spans = true;
      }
      if (sides.size < 2 && !spans) out.push(`river ${river.id} ford ${i} doesn't join two banks`);
    });
  }

  // The keep's vale: flat, dry, no mountain within the yard plus a margin.
  const v2 = (LAND.yard + 8) * (LAND.yard + 8);
  let hMin = Infinity;
  let hMax = -Infinity;
  for (let y = mid - LAND.yard - 8; y <= mid + LAND.yard + 8; y++) {
    for (let x = mid - LAND.yard - 8; x <= mid + LAND.yard + 8; x++) {
      if ((x - mid) * (x - mid) + (y - mid) * (y - mid) > v2) continue;
      const t = y * w + x;
      if (flags[t]! & (WATER | CORE | STEEP)) {
        out.push(`the keep's vale has water, mountain or steep ground at ${x},${y}`);
        y = w;
        break;
      }
      if (Math.abs(x - mid) <= LAND.yard && Math.abs(y - mid) <= LAND.yard) {
        hMin = Math.min(hMin, land.height[t]!);
        hMax = Math.max(hMax, land.height[t]!);
        if (regionOf[t] !== 0) {
          out.push(`keep yard tile ${x},${y} is not the keep's region`);
          y = w;
          break;
        }
      }
    }
  }
  if (hMax - hMin > 1) out.push(`the keep's yard rises ${(hMax - hMin).toFixed(2)} m (want ≤ 1)`);

  // A safe back: a region (not the keep's) with no wild edge, against a mountain.
  if (!land.regions.some((r) => r.id > 0 && !r.wild && r.mountain)) out.push('no safe back region (off the wild, against a mountain)');

  // The start pair: camp-free neighbours of the keep's, wood and stone in reach, and a camp-free next claim.
  const [a, b] = land.start;
  const ra = land.regions[a];
  const rb = land.regions[b];
  if (!ra || !rb || a === b || !land.regions[0]!.neighbours.includes(a) || !land.regions[0]!.neighbours.includes(b)) out.push(`start pair ${a},${b} are not both neighbours of the keep's`);
  else {
    if (ra.camp || rb.camp) out.push('a start region has a camp');
    let wood = 0;
    let stone = 0;
    for (let t = 0; t < n; t++) {
      const r = regionOf[t];
      if (r !== 0 && r !== a && r !== b) continue;
      wood += land.woods[t]!;
      if (land.rocks[t]! >= 0.8) stone++;
    }
    if (wood < LAND.startWood) out.push(`start land has wood ${Math.round(wood)} (want ≥ ${LAND.startWood})`);
    if (stone < LAND.startStone) out.push(`start land has ${stone} stone tiles (want ≥ ${LAND.startStone})`);
    const nx = land.regions[land.next];
    const startSet = new Set([0, a, b]);
    if (!nx || nx.camp || startSet.has(land.next) || ![...startSet].some((r) => land.regions[r]!.neighbours.includes(land.next))) out.push(`no camp-free region to claim next (${land.next})`);
    // Ore within reach: an ore region bordering the start land or one of its neighbours.
    const near = new Set<number>(startSet);
    for (const r of startSet) for (const o of land.regions[r]!.neighbours) near.add(o);
    const near2 = new Set<number>(near);
    for (const r of near) for (const o of land.regions[r]!.neighbours) near2.add(o);
    if (![...near2].some((r) => land.regions[r]!.kind === 'ore')) out.push('no ore region within two borders of the start land');
    if (![...near].some((r) => land.regions[r]!.kind === 'hills' || land.regions[r]!.kind === 'ore')) out.push('no hills or ore region beside the start land');
    // The river guards the start: it touches the start land or a region bordering it.
    if (![...near].some((r) => land.regions[r]!.river)) out.push('the river is nowhere near the start land');
  }
  const kinds = new Set<RegionKind>(land.regions.map((r) => r.kind));
  for (const k of ['home', 'forest', 'hills', 'ore', 'meadow', 'fields'] as const) if (!kinds.has(k)) out.push(`no ${k} region`);

  // A river you can defend: with fords blocked, it cuts this much of the wild edge off from the keep.
  if (st.defended < LAND.defend) out.push(`the river cuts off ${(st.defended * 100).toFixed(0)}% of the wild edge (want ≥ ${LAND.defend * 100}%)`);
  out.push(...creekChecks(land));
  return out;
}

/** 7e: creeks run down to the river (or into another creek), one tile wide, shallow, and stay out of the vale. */
export function creekChecks(land: Land): string[] {
  const { w, flags } = land;
  const n = w * w;
  const mid = w / 2;
  const out: string[] = [];
  if (land.creeks.length < LAND.creeks[0] || land.creeks.length > LAND.creeks[1]) out.push(`${land.creeks.length} creeks (want ${LAND.creeks[0]}–${LAND.creeks[1]})`);
  let tiles = 0;
  for (let t = 0; t < n; t++) if (flags[t]! & CREEK) tiles++;
  const all = new Set<number>();
  land.creeks.forEach((p, i) => {
    if (p.length < LAND.creekMin) out.push(`creek ${i} is short (${p.length} tiles)`);
    for (let j = 0; j < p.length; j++) {
      const t = p[j]!;
      all.add(t);
      if (!(flags[t]! & CREEK) || flags[t]! & (WATER | CORE | STEEP)) out.push(`creek ${i} tile ${j} has the wrong flags (${flags[t]})`);
      const x = t % w;
      const y = (t - x) / w;
      const dx = x + 0.5 - mid;
      const dy = y + 0.5 - mid;
      if (dx * dx + dy * dy < (LAND.vale + 14) * (LAND.vale + 14)) out.push(`creek ${i} comes into the vale`);
      if (j > 0) {
        const q = p[j - 1]!;
        if (Math.abs((q % w) - x) + Math.abs(Math.floor(q / w) - y) !== 1) out.push(`creek ${i} breaks at tile ${j}`);
        if (land.height[t]! > land.height[q]! + 0.01) out.push(`creek ${i} runs uphill at tile ${j}`);
      }
    }
    // Its mouth: the last tile touches the river or another creek.
    const e = p[p.length - 1]!;
    const ex = e % w;
    const mouth = [ex > 0 ? e - 1 : -1, ex < w - 1 ? e + 1 : -1, e - w, e + w].some((o) => o >= 0 && o < n && (flags[o]! & WATER || (flags[o]! & CREEK && !p.includes(o))));
    if (!mouth) out.push(`creek ${i} doesn't reach the river`);
  });
  if (all.size !== tiles) out.push(`${tiles} creek tiles flagged, ${all.size} on the creeks`);
  return out;
}

/** Labels of walkable land pieces with every ford and all water blocked (banks), 0 for water and cores. */
function reachLabels(land: Land): Int32Array {
  const { w, flags } = land;
  const n = w * w;
  const lab = new Int32Array(n);
  const q = new Int32Array(n);
  let next = 1;
  for (let s = 0; s < n; s++) {
    if (lab[s] || flags[s]! & (CORE | WATER)) continue;
    let tail = 0;
    lab[s] = next;
    q[tail++] = s;
    for (let head = 0; head < tail; head++) {
      const t = q[head]!;
      const x = t % w;
      for (const o of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w]) {
        if (o < 0 || o >= n || lab[o] || flags[o]! & (CORE | WATER)) continue;
        lab[o] = next;
        q[tail++] = o;
      }
    }
    next++;
  }
  return lab;
}
