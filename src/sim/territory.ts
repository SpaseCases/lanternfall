// M6: regions and territory. The valley's regions (src/sim/valley.ts) as the town holds them:
// claimed or not, bandit camps, outposts, and the frontier rule (the owner's own rule: a claimed
// region that borders unclaimed land or the wild is frontier, and raids only target frontier).
//
// A region is claimed when an outpost finishes in it; it must border claimed land and its camp
// must be cleared first. Losing the outpost loses the region (state.ts removeBuilding). Other
// buildings go only on claimed land. Scripted test towns run with `territory` off: no rules,
// no camps, the old edge raids, and (6c, owner's pick) no water or mountains either.
//
// 6c: the regions are the land's (src/sim/landgen.ts). A town starts with the keep's region and
// the land's start pair claimed (each with a finished outpost, state.ts). Fog of war: a region is
// revealed once it is claimed, borders claimed land, or the general or a squad banner stands in
// it, and stays revealed. Mountain cores belong to no region (NO_REGION).

import { freeFrom } from './capture.ts';
import { freeHoard } from './plunder.ts';
import type { LandProblem } from './landWords.ts';
import { BUILDINGS, CAMP, CROWD, DT, GRID, HOLD, LAND, RAIDER, SEAT, TILE, type BuildableKind } from './config.ts';
import { tileIndex, tileOfMetres } from './grid.ts';
import { lossSays } from './lostLand.ts';
import { CORE, CREEK, STEEP, WATER, walkable } from './landgen.ts';
import { addBuilding, addRaider, emit } from './state.ts';
import { clearUnder as clearUnderNodes } from './nodes.ts';
import { campSpoils, regionCap, regionsHeld } from './seat.ts';
import { addToStores } from './stores.ts';
import type { Building, RegionState, SimState, Unit, UnitInput } from './types.ts';
import { ringsOf, valleyFor, type Valley } from './valley.ts';
import { addHoldMen, holdFell, standing } from './warlords.ts';

export const valleyOf = (s: SimState): Valley => valleyFor(s.seed);

/** The region id at tile (x, y) (clamped into the valley); NO_REGION (255) on a mountain core. */
export function regionAt(s: SimState, x: number, y: number): number {
  const cx = Math.min(GRID - 1, Math.max(0, x));
  const cy = Math.min(GRID - 1, Math.max(0, y));
  return valleyOf(s).regionOf[cy * GRID + cx]!;
}

/** Is tile (x, y) on claimed land (false on a mountain core)? */
export function claimedAt(s: SimState, x: number, y: number): boolean {
  return s.regions[regionAt(s, x, y)]?.claimed === true;
}

/** The start land: the keep's region (0) and the land's start pair. */
export function startRegions(_v: Valley): number[] {
  // 7f: you start with the home region alone (the camp holds one); the land's start pair stays
  // camp-free, so it makes the first, easy claims.
  return [0];
}

/** Fresh region records for a new town: the start land claimed (its outposts come in state.ts), camps held, only the start land revealed. */
export function freshRegions(v: Valley): RegionState[] {
  const start = startRegions(v);
  const out: RegionState[] = v.regions.map((r) => ({ claimed: start.includes(r.id), outpost: -1, camp: r.camp && !start.includes(r.id) ? 'held' : 'none', revealed: false, lost: -1 }));
  for (const r of start) out[r]!.revealed = true; // 7h: the neighbours have to be scouted
  return out;
}

/** Reveals region r and its neighbours in `regs` (claimStartPair's towns); true if anything changed. */
function revealAround(v: Valley, regs: RegionState[], r: number): boolean {
  let changed = false;
  for (const id of [r, ...v.regions[r]!.neighbours]) {
    const st = regs[id]!;
    if (!st.revealed) (st.revealed = true), (changed = true);
  }
  return changed;
}

/**
 * Fog of war, once a tick: the region under the general and under each squad's banner is
 * revealed (7h: scouts reveal theirs in scouts.ts). Revealed regions stay revealed.
 */
export function revealWalkers(s: SimState): void {
  if (!s.territory) return;
  const v = valleyOf(s);
  const at = (x: number, z: number): void => {
    const r = v.regionOf[tileIndex(Math.min(GRID - 1, Math.max(0, tileOfMetres(x))), Math.min(GRID - 1, Math.max(0, tileOfMetres(z))))]!;
    const st = s.regions[r];
    if (st && !st.revealed) {
      st.revealed = true;
      s.territoryRev++;
      emit(s, 'revealed', `${v.regions[r]!.name} comes into view.`, v.regions[r]);
    }
  };
  if (s.general.unit >= 0) {
    const g = s.units.find((u) => u.id === s.general.unit);
    if (g && g.hp > 0) at(g.x, g.z);
  }
  for (const q of s.squads) if (q.side === 0) at(q.ax, q.az);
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
export function claimProblem(s: SimState, r: number): 'claimed' | 'pending' | 'camp' | 'far' | 'hidden' | null {
  const st = s.regions[r]!;
  if (st.claimed) return 'claimed';
  if (st.outpost >= 0) return 'pending';
  if (st.camp === 'held' && st.revealed) return 'camp';
  // 8c: a beaten warlord's land can be claimed at once, however far from yours.
  if (!valleyOf(s).regions[r]!.neighbours.some((n) => s.regions[n]!.claimed) && !s.warlords.some((w) => w.region === r && w.beaten)) return 'far';
  if (!st.revealed) return 'hidden'; // 7h
  return null;
}


/**
 * 6c: what the ground at tile t forbids building on it (water and fords, a mountain core, a steep
 * slope), or null. 7e: a creek takes walls only (owner: "you can build walls over them but nothing else").
 */
export function groundProblem(v: Valley, t: number, kind?: BuildableKind): 'water' | 'mountain' | 'steep' | 'creek' | null {
  const f = v.flags[t]!;
  return f & CORE ? 'mountain' : f & WATER ? 'water' : f & STEEP ? 'steep' : f & CREEK && kind !== 'wall' ? 'creek' : null;
}

/** 7e: may a road turn the wall at (x, y) into a gate (not on a creek)? */
export function gateGround(s: SimState, x: number, y: number): boolean {
  return !s.territory || groundProblem(valleyOf(s), tileIndex(x, y), 'gate') === null;
}

/** Territory rules for placing `kind` with its corner at (x, y) (in the grid; other checks are build.ts's). */
export function landProblem(s: SimState, kind: BuildableKind, x: number, y: number): LandProblem {
  if (!s.territory) return null;
  const size = BUILDINGS[kind].size;
  const v = valleyOf(s);
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const g = groundProblem(v, tileIndex(x + dx, y + dy), kind);
      if (g) return g;
    }
  }
  const r0 = v.regionOf[tileIndex(x, y)]!;
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const r = v.regionOf[tileIndex(x + dx, y + dy)]!;
      if (kind === 'outpost' ? r !== r0 : !s.regions[r]?.claimed) return kind === 'outpost' ? 'straddle' : 'unclaimed';
    }
  }
  if (kind === 'outpost') {
    const p = claimProblem(s, r0);
    if (p) return p;
    // 7f: the main building's level caps the regions you hold.
    if (regionsHeld(s) >= regionCap(s)) return 'cap';
  }
  // Nobody builds in a held camp's yard.
  for (const reg of v.regions) {
    if (s.regions[reg.id]!.camp !== 'held') continue;
    const out = standing(s, reg.id) ? HOLD.keepOut : CAMP.keepOut;
    if (x + size - 1 >= reg.hx - out && x <= reg.hx + out && y + size - 1 >= reg.hy - out && y <= reg.hy + out) return 'nearCamp';
  }
  return null;
}

/** A building is placed: an outpost marks its region as being claimed. */
export function onPlaced(s: SimState, b: Building): void {
  if (!s.territory || b.kind !== 'outpost') return;
  const st = s.regions[regionAt(s, b.x, b.y)];
  if (st) st.outpost = b.id;
}

/** A building is finished: an outpost claims its region. */
export function onFinished(s: SimState, b: Building): void {
  if (!s.territory || b.kind !== 'outpost') return;
  const r = regionAt(s, b.x, b.y);
  const st = s.regions[r]!;
  if (st.outpost !== b.id || st.claimed) return;
  st.claimed = true;
  st.lost = -1; // 28: taken back in time
  st.revealed = true;
  s.territoryRev++;
  emit(s, 'claimed', `${valleyOf(s).regions[r]!.name} is yours.`, valleyOf(s).regions[r]!);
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
    st.lost = s.tick; // 28
    s.territoryRev++;
    emit(s, 'regionLost', lossSays(s, r), valleyOf(s).regions[r]!);
  }
}

// ---- Bandit camps ----

/**
 * 6c: where a start neighbour's free outpost stands: the buildable spot inside region r nearest
 * its heart (pure: the land only; the town is empty but for the keep then).
 */
export function startOutpostSpot(v: Valley, r: number): [number, number] {
  const size = BUILDINGS.outpost.size;
  const reg = v.regions[r]!;
  let best: [number, number] = [reg.hx, reg.hy];
  let bd = Infinity;
  for (let y = 0; y + size <= GRID; y++) {
    for (let x = 0; x + size <= GRID; x++) {
      const d = (x - reg.hx) ** 2 + (y - reg.hy) ** 2;
      if (d >= bd) continue;
      let ok = true;
      for (let dy = 0; ok && dy < size; dy++) for (let dx = 0; ok && dx < size; dx++) {
        const t = tileIndex(x + dx, y + dy);
        ok = v.regionOf[t] === r && groundProblem(v, t) === null;
      }
      if (ok) (bd = d), (best = [x, y]);
    }
  }
  return best;
}

/**
 * 7f: for tests and tools that want 6c's start (the home region plus the land's start pair, each
 * with a finished outpost) and a main building raised to `level` (default the keep).
 */
export function claimStartPair(s: SimState, level = 3): void {
  const v = valleyOf(s);
  const k = s.buildings.find((b) => b.kind === 'keep');
  if (k) {
    k.grade = level;
    k.work = 0;
    k.hp = k.pathHp = SEAT.hp[level]!;
  }
  revealAround(v, s.regions, 0); // 7h: a new town's neighbours are hidden; these towns see theirs
  for (const r of v.start) {
    const st = s.regions[r]!;
    if (st.claimed) continue;
    const [x, y] = startOutpostSpot(v, r);
    const b = addBuilding(s, 'outpost', x, y, true);
    clearUnderNodes(s, b);
    st.outpost = b.id;
    st.claimed = true;
    revealAround(v, s.regions, r);
  }
  s.territoryRev++;
}

/** Bandits in a camp: the smaller band next to the land's start pair (or home), the bigger one further out. */
export function campBandits(v: Valley, r: number): number {
  const start = [0, v.start[0], v.start[1]];
  return CAMP.bandits[v.regions[r]!.neighbours.some((n) => start.includes(n)) ? 0 : 1];
}

/** Puts each held camp's bandits round its heart (when a town is founded). */
export function spawnCamps(s: SimState): void {
  const v = valleyOf(s);
  for (const reg of v.regions) {
    if (s.regions[reg.id]!.camp !== 'held') continue;
    const hold = standing(s, reg.id);
    if (hold) {
      addHoldMen(s, hold, 0, HOLD.men[0]);
      continue;
    }
    const n = campBandits(v, reg.id);
    for (let k = 0; k < n; k++) {
      const u = addRaider(s, (reg.hx + 0.5) * TILE, (reg.hy + 0.5) * TILE, RAIDER.hp, -1);
      u.camp = reg.id;
      // Each bandit's spot round the fire, from its own offsets (not in the river).
      const x = u.x + u.ox * 6;
      const z = u.z + u.oz * 6;
      if (walkable(v, tileIndex(tileOfMetres(x), tileOfMetres(z)))) (u.x = x), (u.z = z);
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
    const won = holdFell(s, r);
    freeFrom(s, r); // 9
    freeHoard(s, r); // 29
    if (won) {
      emit(s, 'strongholdTaken', won, valleyOf(s).regions[r]!);
      continue;
    }
    // 7f: the camp's spoils.
    const sp = campSpoils(s, r);
    const gold = addToStores(s, 'gold', sp.gold);
    const food = addToStores(s, 'veg', sp.food);
    emit(s, 'campCleared', `The bandit camp in ${valleyOf(s).regions[r]!.name} is cleared: an outpost can claim it. Spoils: ${gold} gold, ${food} food.`, valleyOf(s).regions[r]!);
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

/**
 * 6c: problems with a new town on its land (the land's own checks are landChecks'): the start
 * land claimed, each start neighbour holding a finished outpost and no camp, the start land
 * revealed and nothing else (7h), and the next claim free of camps with room for an
 * outpost.
 */
export function townChecks(s: SimState): string[] {
  const v = valleyOf(s);
  const out: string[] = [];
  if (!s.territory) return out;
  const start = startRegions(v);
  for (const r of start) {
    const st = s.regions[r]!;
    if (!st.claimed) out.push(`start region ${r} is not claimed`);
    if (st.camp !== 'none') out.push(`start region ${r} has a camp`);
    if (r !== 0) {
      const b = s.buildings.find((x) => x.id === st.outpost);
      if (!b || b.kind !== 'outpost' || b.work > 0) out.push(`start region ${r} has no finished outpost`);
      else if (regionAt(s, b.x, b.y) !== r) out.push(`start region ${r}'s outpost stands outside it`);
    }
  }
  // 7f: the home region's own stone (its outcrops) is enough to raise the main building to the keep.
  let homeStone = 0;
  for (const nd of s.nodes) if (nd.kind === 'stone' && v.regionOf[nd.t] === 0) homeStone += nd.left;
  if (homeStone < LAND.homeStone) out.push(`home region has ${homeStone} stone (want ≥ ${LAND.homeStone})`);
  // 9e: iron, coal and copper within two borders of home (copper next to it), gold only past the first.
  const ring = ringsOf(v);
  for (const [kind, from, to] of [['ore', 0, 3], ['coal', 0, 3], ['copper', 1, 1], ['goldore', 2, Infinity]] as const) {
    const rings = s.nodes.filter((n) => n.kind === kind && n.left > 0).map((n) => ring[v.regionOf[n.t]!]!);
    const near = Math.min(...rings);
    if (!(near >= from && near <= to)) out.push(`the nearest ${kind} is ${near} borders from home (want ${from} to ${to})`);
  }
  const near = new Set(start);
  for (let r = 0; r < s.regions.length; r++) if (s.regions[r]!.revealed !== near.has(r)) out.push(`region ${r} revealed ${s.regions[r]!.revealed}, want ${near.has(r)}`);
  // The first claim needs no fight: some camp-free unclaimed region beside the start land with room for an outpost.
  const spot = (r: number): boolean => {
    for (let y = 0; y < GRID - 1; y++) {
      for (let x = 0; x < GRID - 1; x++) {
        if (v.regionOf[tileIndex(x, y)] !== r || s.grid[tileIndex(x, y)] || s.grid[tileIndex(x + 1, y)] || s.grid[tileIndex(x, y + 1)] || s.grid[tileIndex(x + 1, y + 1)]) continue;
        const lp = landProblem(s, 'outpost', x, y);
        if (lp === null || lp === 'cap' || lp === 'hidden') return true; // 7f: room for it once the main building is raised
      }
    }
    return false;
  };
  if (!v.regions.some((r) => !s.regions[r.id]!.claimed && s.regions[r.id]!.camp === 'none' && [null, 'hidden'].includes(claimProblem(s, r.id)) && spot(r.id))) out.push('no camp-free region beside the home region with room for an outpost');
  return out;
}
