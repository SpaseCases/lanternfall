// 9n: what the general does with his hands: brings home a deer or fish to its own hut, fishes, and
// helps build and repair. One key, E, does what lies in front of him (`reachOf`: the sim and the prompt
// on the screen both ask it); the mouse works the tool he has out.

import { BUILDINGS, CATCH_SPOT, GENERAL, HANDWORK, TICK_HZ, TILE } from './config.ts';
import { finish } from './economy.ts';
import { landBlocked } from './field.ts';
import { distToBuilding, inGrid, tileIndex } from './grid.ts';
import { handsFull } from './gear.ts';
import { condition, mendable, mendShort, repairOnce } from './repairs.ts';
import { canMount } from './ride.ts';
import { hash2 } from './rng.ts';
import type { Building, General, GeneralInput, SimState, Unit } from './types.ts';
import { valleyFor } from './valley.ts';
import { offGround } from './walks.ts';
import { deerById, spook, watersOf } from './wildlife.ts';

type Hut = 'hunter' | 'fisher';
/** What E would do. `no`: nothing, and why. `down`: set the load down; `lacks`: the hut the town doesn't have. */
export type Reach =
  | { do: 'lift'; id: number }
  | { do: 'take'; id: number }
  | { do: 'put'; b: Building }
  | { do: 'down'; what: 'deer' | 'fish'; lacks: boolean; full: boolean }
  | { do: 'stow'; tool: 'hammer' | 'rod' }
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
    if (b.kind !== kind || b.work > 0) continue;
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
    if (b.work <= 0 && !(mendable(b) && (any || condition(b) < HANDWORK.mendBelow))) continue;
    const d = distToBuilding(b, u.x, u.z);
    if (d > HANDWORK.reach) continue;
    // Toward the nearest of its ground (its middle, if he stands on a site's own tiles).
    const size = BUILDINGS[b.kind].size * TILE;
    const mid = d < 0.05;
    const dx = (mid ? b.x * TILE + size / 2 : Math.max(b.x * TILE, Math.min(b.x * TILE + size, u.x))) - u.x;
    const dz = (mid ? b.y * TILE + size / 2 : Math.max(b.y * TILE, Math.min(b.y * TILE + size, u.z))) - u.z;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (len > 0.3 && dx * g.fx + dz * g.fz < HANDWORK.cos * len) continue;
    const k = (b.work > 0 ? 0 : 10 + condition(b)) + d * 0.1;
    if (k < bestK) (bestK = k), (best = b);
  }
  return best;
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
  // His horse, when it's the horse he looks at.
  const h = g.horse;
  if (h && canMount(s, u) && (h.x - u.x) * g.fx + (h.z - u.z) * g.fz > 0.6 * Math.sqrt((h.x - u.x) ** 2 + (h.z - u.z) ** 2)) return null;
  const b = workBy(s, u);
  if (b) return { do: b.work > 0 ? 'build' : 'mend', b };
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
  g.deer = -1;
  g.fish = 0;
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
}

function hammer(s: SimState, u: Unit, g: General, on: boolean): void {
  const b = on && !offGround(u) ? workBy(s, u, true) : null;
  if (!b || (b.work <= 0 && mendShort(s, b))) {
    g.blow = -1;
    return;
  }
  g.blow++;
  if (b.work > 0) {
    // Like that many builders, a tick of work each.
    b.work = Math.max(0, b.work - HANDWORK.hands);
    if (b.work === 0) finish(s, b);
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
