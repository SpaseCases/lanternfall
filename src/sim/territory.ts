// M6: regions and territory. The valley's regions (src/sim/valley.ts) as the town holds them:
// claimed or not, bandit camps, outposts, and the frontier rule (the owner's own rule: a claimed
// region that borders unclaimed land or the wild is frontier, and raids only target frontier).
//
// A region is claimed when an outpost finishes in it; it must border claimed land and its camp
// must be cleared first. Losing the outpost loses the region (state.ts removeBuilding). Other
// buildings go only on claimed land. Scripted test towns run with `territory` off: no rules,
// no camps, the old edge raids.

import { BUILDINGS, CAMP, CROWD, DT, GRID, RAIDER, TILE, type BuildableKind } from './config.ts';
import { tileIndex } from './grid.ts';
import { depositUnder } from './nodes.ts';
import { addRaider, emit } from './state.ts';
import type { Building, RegionState, SimState, Unit, UnitInput } from './types.ts';
import { valleyFor, type Valley } from './valley.ts';

export const valleyOf = (s: SimState): Valley => valleyFor(s.seed);

/** The region id at tile (x, y) (clamped into the valley). */
export function regionAt(s: SimState, x: number, y: number): number {
  const cx = Math.min(GRID - 1, Math.max(0, x));
  const cy = Math.min(GRID - 1, Math.max(0, y));
  return valleyOf(s).regionOf[cy * GRID + cx]!;
}

/** Fresh region records for a new town: the keep's region claimed, camps held. */
export function freshRegions(v: Valley): RegionState[] {
  return v.regions.map((r) => ({ claimed: r.ring === 0, outpost: -1, camp: r.camp ? 'held' : 'none' }));
}

/** Frontier: claimed, and next to unclaimed land or the wild. Ascending ids. */
export function frontierRegions(s: SimState): number[] {
  if (!s.territory) return [];
  const v = valleyOf(s);
  const out: number[] = [];
  for (const reg of v.regions) {
    if (!s.regions[reg.id]?.claimed) continue;
    if (reg.wild || reg.neighbours.some((n) => !s.regions[n]!.claimed)) out.push(reg.id);
  }
  return out;
}

export function isFrontier(s: SimState, r: number): boolean {
  return frontierRegions(s).includes(r);
}

/** Why region r can't be claimed now, or null if an outpost may go there. */
export function claimProblem(s: SimState, r: number): 'claimed' | 'pending' | 'camp' | 'far' | null {
  const st = s.regions[r]!;
  if (st.claimed) return 'claimed';
  if (st.outpost >= 0) return 'pending';
  if (st.camp === 'held') return 'camp';
  if (!valleyOf(s).regions[r]!.neighbours.some((n) => s.regions[n]!.claimed)) return 'far';
  return null;
}

export type LandProblem = 'unclaimed' | 'straddle' | 'claimed' | 'pending' | 'camp' | 'far' | 'nearCamp' | null;

/** Territory rules for placing `kind` with its corner at (x, y) (in the grid; other checks are build.ts's). */
export function landProblem(s: SimState, kind: BuildableKind, x: number, y: number): LandProblem {
  if (!s.territory) return null;
  const size = BUILDINGS[kind].size;
  const v = valleyOf(s);
  const r0 = v.regionOf[tileIndex(x, y)]!;
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const r = v.regionOf[tileIndex(x + dx, y + dy)]!;
      if (kind === 'outpost' ? r !== r0 : !s.regions[r]!.claimed) return kind === 'outpost' ? 'straddle' : 'unclaimed';
    }
  }
  if (kind === 'outpost') {
    const p = claimProblem(s, r0);
    if (p) return p;
  }
  // Nobody builds in a held camp's yard.
  for (const reg of v.regions) {
    if (s.regions[reg.id]!.camp !== 'held') continue;
    if (x + size - 1 >= reg.hx - CAMP.keepOut && x <= reg.hx + CAMP.keepOut && y + size - 1 >= reg.hy - CAMP.keepOut && y <= reg.hy + CAMP.keepOut) return 'nearCamp';
  }
  return null;
}

export const LAND_SAY: Record<Exclude<LandProblem, null>, string> = {
  unclaimed: 'That land is not yours yet: build an outpost to claim the region first.',
  straddle: 'An outpost has to stand inside one region.',
  claimed: 'This region is already yours.',
  pending: 'An outpost is already going up in this region.',
  camp: 'Bandits hold this region: clear their camp first.',
  far: 'You can only claim a region next to your land.',
  nearCamp: 'Too close to the bandit camp.',
};

/** A building is placed: an outpost marks its region as being claimed. */
export function onPlaced(s: SimState, b: Building): void {
  if (!s.territory || b.kind !== 'outpost') return;
  s.regions[regionAt(s, b.x, b.y)]!.outpost = b.id;
}

/** A building is finished: an outpost claims its region. */
export function onFinished(s: SimState, b: Building): void {
  if (!s.territory || b.kind !== 'outpost') return;
  const r = regionAt(s, b.x, b.y);
  const st = s.regions[r]!;
  if (st.outpost !== b.id || st.claimed) return;
  st.claimed = true;
  s.territoryRev++;
  emit(s, 'claimed', `${valleyOf(s).regions[r]!.name} is yours.`);
}

/** An outpost is gone (destroyed or demolished): its region is lost (or its claim dropped). */
export function onRemoved(s: SimState, b: Building): void {
  if (!s.territory || b.kind !== 'outpost') return;
  const r = s.regions.findIndex((st) => st.outpost === b.id);
  if (r < 0) return;
  const st = s.regions[r]!;
  st.outpost = -1;
  if (st.claimed) {
    st.claimed = false;
    s.territoryRev++;
    emit(s, 'regionLost', `${valleyOf(s).regions[r]!.name} is lost: its outpost fell.`);
  }
}

// ---- Bandit camps ----

/** Puts each held camp's bandits round its heart (when a town is founded). */
export function spawnCamps(s: SimState): void {
  const v = valleyOf(s);
  for (const reg of v.regions) {
    if (s.regions[reg.id]!.camp !== 'held') continue;
    const n = CAMP.bandits[reg.ring === 1 ? 0 : 1];
    for (let k = 0; k < n; k++) {
      const u = addRaider(s, (reg.hx + 0.5) * TILE, (reg.hy + 0.5) * TILE, RAIDER.hp, -1);
      u.camp = reg.id;
      // Each bandit's spot round the fire, from its own offsets.
      u.x += u.ox * 6;
      u.z += u.oz * 6;
    }
  }
}

/** Clears a camp at once (the bot, tests, the dev hook; M7's squads later): its bandits fall. */
export function clearCamp(s: SimState, r: number): boolean {
  const st = s.regions[r];
  if (!s.territory || !st || st.camp !== 'held') return false;
  for (const u of s.units) if (u.camp === r && u.hp > 0) u.hp = 0;
  return true;
}

/** After deaths: a held camp with no bandits left is cleared. */
export function checkCamps(s: SimState): void {
  if (!s.territory) return;
  for (let r = 0; r < s.regions.length; r++) {
    const st = s.regions[r]!;
    if (st.camp !== 'held') continue;
    if (s.units.some((u) => u.camp === r && u.hp > 0)) continue;
    st.camp = 'cleared';
    s.territoryRev++;
    emit(s, 'campCleared', `The bandit camp in ${valleyOf(s).regions[r]!.name} is cleared: an outpost can claim it.`);
  }
}

/**
 * A bandit with no general near: back to its spot by the fire and stand there. (The general's
 * fight is raiderVsGeneral's; sim.ts calls it first while he is near the camp.)
 */
export function banditBrain(s: SimState, u: Unit): UnitInput {
  const reg = valleyOf(s).regions[u.camp]!;
  const hx = (reg.hx + 0.5 + u.ox * 3) * TILE;
  const hz = (reg.hy + 0.5 + u.oz * 3) * TILE;
  const dx = hx - u.x;
  const dz = hz - u.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.3) return { mx: 0, mz: 0, attack: -1 };
  // Walk, don't run, home; slow down on arrival.
  const k = Math.min(1, d / (RAIDER.speed * DT * 4)) * 0.6;
  return { mx: (dx / d) * k, mz: (dz / d) * k, attack: -1 };
}

/** A woken bandit still out of fighting reach runs at the general (raiderVsGeneral takes over within RAIDER_MELEE.aggro). */
export function banditChase(u: Unit, gu: Unit, px: number, pz: number): UnitInput {
  const dx = gu.x - u.x;
  const dz = gu.z - u.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 1e-6) return { mx: 0, mz: 0, attack: -1 };
  return { mx: dx / d + px * CROWD.push, mz: dz / d + pz * CROWD.push, attack: -1 };
}

/** Is the general close enough to the camp that its bandits come for him? */
export function banditsWake(s: SimState, u: Unit, gu: Unit): boolean {
  const reg = valleyOf(s).regions[u.camp]!;
  const cx = (reg.hx + 0.5) * TILE;
  const cz = (reg.hy + 0.5) * TILE;
  const leash = CAMP.leash * TILE;
  const aggro = CAMP.aggro * TILE;
  const gd = (gu.x - cx) ** 2 + (gu.z - cz) ** 2;
  const ud = (u.x - cx) ** 2 + (u.z - cz) ** 2;
  return gd <= aggro * aggro && ud <= leash * leash * 1.5;
}

// ---- Checks (tests and tools/map-render.ts) ----

/** Problems with a town's valley: one piece per region, all linked, the keep's yard, camps inside their region. */
export function valleyChecks(s: SimState): string[] {
  const v = valleyOf(s);
  const out: string[] = [];
  const n = v.regions.length;
  if (n < 10 || n > 14) out.push(`${n} regions (want 10–14)`);
  // Each region one connected piece.
  const seen = new Uint8Array(GRID * GRID);
  for (const reg of v.regions) {
    const start = v.regionOf.indexOf(reg.id);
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
      const x = t % GRID;
      for (const o of [x > 0 ? t - 1 : -1, x < GRID - 1 ? t + 1 : -1, t - GRID, t + GRID]) {
        if (o >= 0 && o < GRID * GRID && !seen[o] && v.regionOf[o] === reg.id) {
          seen[o] = 1;
          q.push(o);
        }
      }
    }
    if (count !== reg.tiles) out.push(`region ${reg.id} is in pieces (${count} of ${reg.tiles} tiles joined)`);
    if (reg.tiles < 400) out.push(`region ${reg.id} is small (${reg.tiles} tiles)`);
    if (reg.camp && v.regionOf[tileIndex(reg.hx, reg.hy)] !== reg.id) out.push(`region ${reg.id}'s camp is outside it`);
  }
  // Every region reachable from the keep's over shared borders.
  const reach = new Set([0]);
  const q = [0];
  while (q.length) for (const nb of v.regions[q.pop()!]!.neighbours) if (!reach.has(nb)) (reach.add(nb), q.push(nb));
  if (reach.size !== n) out.push(`${n - reach.size} regions can't be reached from the keep's`);
  // The keep's yard (the scripted test ring) is all keep region.
  const mid = GRID / 2;
  for (let y = mid - 10; y <= mid + 10; y++) for (let x = mid - 10; x <= mid + 10; x++) if (v.regionOf[tileIndex(x, y)] !== 0) {
    out.push(`keep yard tile ${x},${y} is not the keep's region`);
    return out;
  }
  // The mountain back: some regions lie under the ridge, out of the wild.
  if (!v.regions.some((r) => r.ring === 2 && !r.wild)) out.push('no outer region lies safe under the ridge');
  if (!v.regions.some((r) => r.kind === 'ore' && r.ring === 1)) out.push('no ore region in the inner ring');
  // The first claim needs no fight: a camp-free region beside the keep's, with room for an outpost.
  if (s.territory) {
    const spot = (r: number): boolean => {
      for (let y = 0; y < GRID - 1; y++) {
        for (let x = 0; x < GRID - 1; x++) {
          if (v.regionOf[tileIndex(x, y)] !== r || s.grid[tileIndex(x, y)] || s.grid[tileIndex(x + 1, y)] || s.grid[tileIndex(x, y + 1)] || s.grid[tileIndex(x + 1, y + 1)]) continue;
          if (landProblem(s, 'outpost', x, y) === null && !depositUnder(s, x, y, 2)) return true;
        }
      }
      return false;
    };
    if (!v.regions.some((r) => !r.camp && r.neighbours.includes(0) && spot(r.id))) out.push('no camp-free region beside the keep\'s with room for an outpost');
  }
  return out;
}
