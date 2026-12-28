// 9n: what the general does with his hands: brings home a deer or fish to its own hut, fishes, helps
// build and repair, and (20) fells a tree and carries its logs to a store. One key, E, does what lies in front of him (`reachOf`: the sim and the prompt
// on the screen both ask it); the mouse works the tool he has out.

import { BUILDINGS, CATCH_SPOT, GENERAL, HANDWORK, TICK_HZ, TILE } from './config.ts';
import { labour } from './economy.ts';
import { landBlocked } from './field.ts';
import { wildTiles } from './fire.ts';
import { distToBuilding, inGrid, tileIndex, tileOfMetres } from './grid.ts';
import { handsFull } from './gear.ts';
import { fetchesFrom, layLogs, logsBy, takeLogs } from './logs.ts';
import { isLost } from './lostLand.ts';
import { fell, treePos, treesOn } from './nodes.ts';
import { addToStores, full, isStore } from './stores.ts';
import { condition, mendable, mendShort, repairOnce } from './repairs.ts';
import { canMount } from './ride.ts';
import { hash2 } from './rng.ts';
import type { Building, General, GeneralInput, SimState, Unit } from './types.ts';
import { valleyFor } from './valley.ts';
import { offGround } from './walks.ts';
import { deerById, spook, watersOf } from './wildlife.ts';
import { inHand } from './upgrades.ts';

type Hut = 'hunter' | 'fisher';
/** What E would do. `no`: nothing, and why. `down`: set the load down; `lacks`: the hut the town doesn't have. */
export type Reach =
  | { do: 'lift'; id: number }
  | { do: 'take'; id: number }
  | { do: 'put'; b: Building }
  | { do: 'down'; what: 'deer' | 'fish'; lacks: boolean; full: boolean }
  | { do: 'stow'; tool: 'hammer' | 'rod' | 'hatchet' }
  | { do: 'chop'; tree: number }
  | { do: 'shoulder'; id: number }
  | { do: 'store'; b: Building }
  | { do: 'unload'; full: boolean; fetched: 'yes' | 'far' | 'none' }
  | { do: 'build' | 'mend'; b: Building }
  | { do: 'fish'; x: number; z: number; w: number }
  | { do: 'no'; why: 'fishedOut' };

/** Where a catch goes down at a hut, in the world (m). */
export function catchSpot(b: Pick<Building, 'kind' | 'x' | 'y' | 'turn'>): { x: number; z: number } {
  const [x, , z] = CATCH_SPOT[b.kind as Hut];
  const half = (BUILDINGS[b.kind].size * TILE) / 2;
  // A quarter turn takes the model's -z to -x (as `jettyDir`).
  const [rx, rz] = ([[x, z], [z, -x], [-x, -z], [-z, x]] as const)[b.turn & 3]!;
  return { x: b.x * TILE + half + rx, z: b.y * TILE + half + rz };
}

/** The finished hut of a kind whose spot he can reach: one with room before a full one. */
function hutBy(s: SimState, u: Unit, kind: Hut): Building | null {
  let best: Building | null = null;
  for (const b of s.buildings) {
    if (b.kind !== kind || b.work > 0 || isLost(s, b)) continue;
    const p = catchSpot(b);
    if ((p.x - u.x) ** 2 + (p.z - u.z) ** 2 > HANDWORK.spot ** 2) continue;
    if (!best || (best.rack >= HANDWORK.rack[kind] && b.rack < HANDWORK.rack[kind])) best = b;
  }
  return best;
}

/** The building in front of him he can work on: a site first, then the worst damaged. `any`: at the least damage (he's at it already). */
export function workBy(s: SimState, u: Unit, any = false): Building | null {
  const g = s.general;
  let best: Building | null = null;
  let bestK = Infinity;
  for (const b of s.buildings) {
    if (!inHand(b) && !(mendable(b) && (any || condition(b) < HANDWORK.mendBelow))) continue;
    const d = distToBuilding(b, u.x, u.z);
    if (d > HANDWORK.reach) continue;
    // Toward the nearest of its ground (its middle, if he stands on a site's own tiles).
    const size = BUILDINGS[b.kind].size * TILE;
    const mid = d < 0.05;
    const dx = (mid ? b.x * TILE + size / 2 : Math.max(b.x * TILE, Math.min(b.x * TILE + size, u.x))) - u.x;
    const dz = (mid ? b.y * TILE + size / 2 : Math.max(b.y * TILE, Math.min(b.y * TILE + size, u.z))) - u.z;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (len > 0.3 && dx * g.fx + dz * g.fz < HANDWORK.cos * len) continue;
    const k = (inHand(b) ? 0 : 10 + condition(b)) + d * 0.1;
    if (k < bestK) (bestK = k), (best = b);
  }
  return best;
}

/** 20: the tree in front of him (a node index), or -1: any that stands, on anyone's land, but for one in a wildfire. `held`: the one he's at already goes first. */
export function treeBy(s: SimState, u: Unit, held = -1): number {
  const g = s.general;
  const hot = s.wild.length ? wildTiles(s) : null;
  const [tx, ty] = [tileOfMetres(u.x), tileOfMetres(u.z)];
  let best = -1;
  let bestK = Infinity;
  for (let y = ty - 1; y <= ty + 1; y++)
    for (let x = tx - 1; x <= tx + 1; x++) {
      if (!inGrid(x, y)) continue;
      const t = tileIndex(x, y);
      if (s.grid[t] || hot?.has(t)) continue;
      for (const k of treesOn(s, t)) {
        const n = s.nodes[k]!;
        if (n.left <= 0) continue;
        const p = treePos(n);
        const dx = p.x - u.x, dz = p.z - u.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > HANDWORK.reach || (d > 0.3 && dx * g.fx + dz * g.fz < HANDWORK.logs.cos * d)) continue;
        if (k === held) return k;
        if (d < bestK) (bestK = d), (best = k);
      }
    }
  return best;
}

/** 20: where he can put logs down: a woodcutter's hut, or anything that stores wood. */
function woodPlace(s: SimState, u: Unit): Building | null {
  for (const b of s.buildings) if ((b.kind === 'woodcutter' ? b.work === 0 : isStore(b, 'wood')) && distToBuilding(b, u.x, u.z) <= HANDWORK.spot) return b;
  return null;
}

/** Where his line would land: open water where he looks, or as near to it as there is; null with none ahead. */
function castSpot(s: SimState, u: Unit): { x: number; z: number; w: number } | null {
  const g = s.general;
  const { of } = watersOf(valleyFor(s.seed));
  const [near, far] = HANDWORK.fish.cast;
  const look = g.fy < -0.01 ? (GENERAL.eye * Math.sqrt(Math.max(0, 1 - g.fy * g.fy))) / -g.fy : far;
  const want = Math.max(near, Math.min(far, look));
  let best: { x: number; z: number; w: number } | null = null;
  let bestD = Infinity;
  for (let d = near; d <= far; d += 0.5) {
    const x = u.x + g.fx * d;
    const z = u.z + g.fz * d;
    const [tx, ty] = [Math.floor(x / TILE), Math.floor(z / TILE)];
    if (!inGrid(tx, ty)) break;
    const t = tileIndex(tx, ty);
    if (s.grid[t] && !landBlocked(s)[t]) break; // a wall or a house in the way
    if (of[t]! < 0 || Math.abs(d - want) >= bestD) continue;
    bestD = Math.abs(d - want);
    best = { x, z, w: of[t]! };
  }
  return best;
}

/** What E does for him here, or null (then it's the horse's key). */
export function reachOf(s: SimState, u: Unit): Reach | null {
  const g = s.general;
  if (g.mounted || g.engine >= 0) return null;
  const ground = !offGround(u) && u.climbTo < 0;
  if (g.deer >= 0 || g.fish > 0) {
    if (!ground) return null;
    const what = g.deer >= 0 ? 'deer' : 'fish';
    const kind: Hut = g.deer >= 0 ? 'hunter' : 'fisher';
    const hut = hutBy(s, u, kind);
    const full = !!hut && hut.rack >= HANDWORK.rack[kind];
    if (hut && !full) return { do: 'put', b: hut };
    if (g.tool) return { do: 'stow', tool: g.tool };
    if (what === 'fish' && g.fish < HANDWORK.fish.most) {
      const c = castSpot(s, u);
      if (c && s.waters[c.w]!.fish > 0) return { do: 'fish', ...c };
    }
    return { do: 'down', what, full, lacks: !s.buildings.some((b) => b.kind === kind && b.work === 0) };
  }
  if (g.logs > 0) {
    if (!ground) return null;
    const b = woodPlace(s, u);
    if (b && !full(s, 'wood')) return { do: 'store', b };
    const huts = s.buildings.filter((o) => o.kind === 'woodcutter' && o.work === 0);
    return { do: 'unload', full: !!b, fetched: !huts.length ? 'none' : huts.some((o) => fetchesFrom(s, o, u.x, u.z)) ? 'yes' : 'far' };
  }
  // 20: the tree he just felled, without putting the hatchet away first.
  const pile = ground && (!g.tool || g.tool === 'hatchet') ? logsBy(s, u) : null;
  if (pile && g.tool) return { do: 'shoulder', id: pile.id };
  if (g.tool) return { do: 'stow', tool: g.tool };
  if (!ground) return null;
  let near = HANDWORK.lift ** 2;
  let found: Reach | null = null;
  for (const d of s.deer) {
    const k = (d.x - u.x) ** 2 + (d.z - u.z) ** 2;
    if (d.down > 0 && !d.held && k < near) (near = k), (found = { do: 'lift', id: d.id });
  }
  for (const c of s.catches) {
    const k = (c.x - u.x) ** 2 + (c.z - u.z) ** 2;
    if (k < near) (near = k), (found = { do: 'take', id: c.id });
  }
  if (found) return found;
  if (pile) return { do: 'shoulder', id: pile.id };
  // His horse, when it's the horse he looks at.
  const h = g.horse;
  if (h && canMount(s, u) && (h.x - u.x) * g.fx + (h.z - u.z) * g.fz > 0.6 * Math.sqrt((h.x - u.x) ** 2 + (h.z - u.z) ** 2)) return null;
  const b = workBy(s, u);
  if (b) return { do: inHand(b) ? 'build' : 'mend', b };
  const tree = treeBy(s, u);
  if (tree >= 0) return { do: 'chop', tree };
  const c = castSpot(s, u);
  if (c) return s.waters[c.w]!.fish > 0 ? { do: 'fish', ...c } : canMount(s, u) ? null : { do: 'no', why: 'fishedOut' };
  return null;
}

/** E: does it. False: nothing here for his hands. */
export function useHands(s: SimState, u: Unit): boolean {
  const g = s.general;
  const r = reachOf(s, u);
  if (!r) return handsFull(g); // (up a tower with a load: not the horse's either)
  switch (r.do) {
    case 'lift': {
      const d = deerById(s, r.id)!;
      d.held = d.his = true;
      g.deer = d.id;
      break;
    }
    case 'take': {
      const c = s.catches.find((o) => o.id === r.id)!;
      s.catches = s.catches.filter((o) => o !== c);
      g.fish = c.n;
      g.fishAt = c.at;
      break;
    }
    case 'put':
      if (g.deer >= 0) {
        s.deer = s.deer.filter((d) => d.id !== g.deer);
        g.deer = -1;
        r.b.rack += 1;
      } else {
        const n = Math.min(g.fish, HANDWORK.rack.fisher - r.b.rack);
        g.fish -= n;
        r.b.rack += n;
      }
      stowTool(g);
      return true;
    case 'store':
      // What there's no room for stays on his shoulder.
      g.logs -= addToStores(s, 'wood', g.logs);
      return true;
    case 'shoulder':
      g.logs = takeLogs(s, s.logs.find((l) => l.id === r.id)!);
      stowTool(g);
      break;
    case 'chop':
      g.tool = 'hatchet';
      break;
    case 'unload':
    case 'down':
      dropLoad(s, u);
      return true;
    case 'stow':
      stowTool(g);
      return true;
    case 'build':
    case 'mend':
      g.tool = 'hammer';
      break;
    case 'fish':
      g.tool = 'rod';
      cast(s, r);
      break;
  }
  g.swing = -1;
  g.queued = false;
  g.blocking = false;
  g.draw = 0;
  return true;
}

export function stowTool(g: General): void {
  g.tool = null;
  g.blow = -1;
  g.line = null;
  g.tree = -1;
  g.cuts = 0;
}

/** Sets down what he carries, where he stands. */
export function dropLoad(s: SimState, u: Unit): void {
  const g = s.general;
  const d = g.deer >= 0 ? deerById(s, g.deer) : null;
  if (d) {
    d.x = u.x;
    d.z = u.z;
    delete d.held;
  }
  if (g.fish > 0) s.catches.push({ id: s.nextId++, x: u.x, z: u.z, n: g.fish, at: g.fishAt });
  if (g.logs > 0) layLogs(s, u.x, u.z, g.logs);
  g.deer = -1;
  g.fish = 0;
  g.logs = 0;
}

/** The load goes where he goes, until it spoils. */
export function carryLoad(s: SimState, u: Unit): void {
  const g = s.general;
  if (g.deer >= 0) {
    const d = deerById(s, g.deer);
    if (d) (d.x = u.x), (d.z = u.z);
    else g.deer = -1;
  }
  if (g.fish > 0 && s.tick - g.fishAt > HANDWORK.keeps) g.fish = 0;
}

/** Deer run from a man running or riding, and from one who walks right up to them. */
export function scareDeer(s: SimState, u: Unit, inp: GeneralInput): void {
  if (inp.mx * inp.mx + inp.mz * inp.mz < 0.01 && !(s.general.mounted && s.general.horse!.pace > 1)) return;
  spook(s, u.x, u.z, inp.sprint || s.general.mounted ? HANDWORK.spook.run : HANDWORK.spook.walk);
}

/** Ticks till a fish bites: sooner where there are many. By hash, never the sim's own random numbers. */
function wait(s: SimState, w: number): number {
  const [a, b] = HANDWORK.fish.wait;
  const { fish, cap } = s.waters[w]!;
  return Math.round((a + hash2(s.seed + w, s.tick) * (b - a)) / (0.4 + (0.6 * fish) / cap));
}

function cast(s: SimState, c: { x: number; z: number; w: number }): void {
  s.general.line = { x: c.x, z: c.z, w: c.w, t: 0, bite: wait(s, c.w) };
}

/** One tick with a tool or a load in his hands instead of a weapon. */
export function handsAct(s: SimState, u: Unit, inp: GeneralInput): void {
  const g = s.general;
  if (g.tool === 'hammer') hammer(s, u, g, inp.hold || inp.click);
  else if (g.tool === 'rod') fish(s, u, g, inp);
  else if (g.tool === 'hatchet') chop(s, u, g, inp.hold || inp.click);
}

/** 20: blow after blow while the button is held. The cuts stay in the tree while he's at it; the last one fells it, whatever a woodcutter left of it. */
function chop(s: SimState, u: Unit, g: General, on: boolean): void {
  const k = offGround(u) ? -1 : treeBy(s, u, g.tree);
  // A blow under way is finished, so a click is one blow.
  const swinging = g.blow >= 0 && (g.blow + 1) % HANDWORK.blow !== 0;
  if (k < 0 || (!on && !swinging)) {
    g.blow = -1;
    return;
  }
  if (k !== g.tree) (g.tree = k), (g.cuts = 0);
  g.blow++;
  if (g.blow % HANDWORK.blow !== Math.round(HANDWORK.blow * HANDWORK.logs.lands)) return;
  if (++g.cuts < HANDWORK.logs.blows) return;
  const n = s.nodes[k]!;
  const p = treePos(n);
  // Beside the stump, on his side: the tree goes over the other way.
  const [dx, dz] = [u.x - p.x, u.z - p.z];
  const d = Math.max(0.01, Math.sqrt(dx * dx + dz * dz));
  layLogs(s, p.x + (dx / d) * 0.8, p.z + (dz / d) * 0.8, fell(s, k, n.left), s.tick + HANDWORK.logs.falls);
  g.tree = -1;
  g.cuts = 0;
}

function hammer(s: SimState, u: Unit, g: General, on: boolean): void {
  const b = on && !offGround(u) ? workBy(s, u, true) : null;
  if (!b || (!inHand(b) && mendShort(s, b))) {
    g.blow = -1;
    return;
  }
  g.blow++;
  if (inHand(b)) {
    // Like that many builders, a tick of work each.
    labour(s, b, HANDWORK.hands);
  } else if (g.blow % TICK_HZ === TICK_HZ - 1) {
    for (let k = 0; k < HANDWORK.hands; k++) if (!repairOnce(s, b)) break;
  }
}

function fish(s: SimState, u: Unit, g: General, inp: GeneralInput): void {
  const l = g.line;
  if (!l) {
    const c = inp.click && g.fish < HANDWORK.fish.most && !offGround(u) ? castSpot(s, u) : null;
    if (c && s.waters[c.w]!.fish > 0) cast(s, c);
    return;
  }
  // Walking off draws the line in.
  if (inp.mx * inp.mx + inp.mz * inp.mz > 0.01) {
    g.line = null;
    return;
  }
  l.t++;
  const water = s.waters[l.w]!;
  const under = l.t >= l.bite && l.t < l.bite + HANDWORK.fish.bite && water.fish > 0;
  if (inp.click) {
    if (under) {
      water.fish -= 1;
      if (g.fish === 0) g.fishAt = s.tick;
      g.fish += 1;
    }
    g.line = null;
  } else if (l.t >= l.bite + HANDWORK.fish.bite) l.bite = l.t + wait(s, l.w);
}

/** The float is under: click now. */
export const biting = (g: General): boolean => !!g.line && g.line.t >= g.line.bite && g.line.t < g.line.bite + HANDWORK.fish.bite;
