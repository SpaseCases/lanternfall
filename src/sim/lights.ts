// 7i: light and night sight. By day everyone sees as far as they shoot. At night a tower or an
// archer hits a raider only close by (LIGHT.darkRange) unless the raider stands on lit ground or
// carries a torch. Lit ground is a mask of tiles round the town's lights: the main building, houses,
// gates and towers (their own torches), lamp posts, torches on walls and braziers on walls and
// towers (a big fire: about a tower's reach). Lamp posts, wall torches and braziers are paid for
// in firewood at dusk; a night the town can't pay, they stay dark. Villagers
// put up lamp posts by houses and roads by themselves (`planLamps`), inside your land only.

import { torchLit } from './gear.ts';
import { ruinTiles } from './repairs.ts';
import { fireLights } from './fire.ts';
import { BUILDINGS, DAY_TICKS, DUSK_HOUR, GRID, LIGHT, SEAT, SIEGE_NIGHT, TILE } from './config.ts';
import { isNight, seasonOf, tickAt } from './clock.ts';
import { build, buildProblem } from './build.ts';
import { buildingAt, inGrid, keepOf, tileIndex } from './grid.ts';
import { seatLevel } from './seat.ts';
import { roadMask } from './roads.ts';
import { capacity } from './stores.ts';
import { emit } from './state.ts';
import type { Building, SimState, Unit } from './types.ts';
import { valleyFor } from './valley.ts';

// ---- Raiders' torches ----

/** The raiders' bodies and how often each is picked (the render draws them; the sim needs to know who has a torch). */
export const RAIDER_BODIES: [string, number][] = [
  ['raider', 5],
  ['raider-brute', 3],
  ['raider-scout', 4],
  ['raider-chief', 1],
];
/** Bodies baked with a torch version: only these carry one at night. */
const TORCH_BODIES = new Set(['raider', 'raider-scout']);

/** Small integer hash of a unit id, salted (the cast's looks use the same one). */
export function bodyHash(id: number, salt: number): number {
  return Math.imul(id ^ Math.imul(salt, 0x9e3779b1), 2654435761) >>> 0;
}

/** The raider body a unit id wears. 8: a torch-bearer always one with a torch. */
export function raiderBody(id: number, role: Unit['role'] = 'axe'): string {
  if (role === 'torch') return id % 2 ? 'raider' : 'raider-scout';
  let total = 0;
  for (const [, w] of RAIDER_BODIES) total += w;
  let r = bodyHash(id, 7) % total;
  for (const [b, w] of RAIDER_BODIES) {
    if (r < w) return b;
    r -= w;
  }
  return RAIDER_BODIES[0]![0];
}

/** 31: has this axe a body baked with a torch? */
export const hasTorch = (u: Unit): boolean => u.role === 'axe' && TORCH_BODIES.has(raiderBody(u.id));

/** A raider carrying a torch: at night every third axe, of the bodies that have one (about 23%); 8: a torch-bearer always. */
export function carriesTorch(s: SimState, u: Unit): boolean {
  // 31: in a sleeping siege camp only the guards'.
  const kip = u.kind === 'raider' && u.hp > 0 ? s.raids.find((r) => r.id === u.raid)?.camp : undefined;
  if (kip?.asleep) return kip.watch.includes(u.id) && hasTorch(u);
  if (u.role === 'torch') return u.hp > 0;
  // 8c: the Grey Widow's come in the dark.
  return u.role === 'axe' && u.hp > 0 && isNight(s.tick) && u.id % 3 === 0 && !s.raids.some((r) => r.id === u.raid && r.lord === 'widow') && TORCH_BODIES.has(raiderBody(u.id));
}

// ---- Lights and lit ground ----

export interface LightSource {
  /** Centre, in tiles (a 2×2 house's centre is on a tile corner). */
  x: number;
  y: number;
  /** Radius in tiles. */
  r: number;
  /** A building's own torch or lanterns (free), or a lamp post or wall torch (paid in firewood). */
  paid: boolean;
}

/** Radius a finished building lights round itself, or 0. */
function radiusOf(b: Building): { r: number; paid: boolean } {
  if (b.work > 0 && b.kind !== 'keep') return { r: 0, paid: false };
  switch (b.kind) {
    case 'keep': return { r: LIGHT.radius.seat, paid: false };
    case 'house': return { r: LIGHT.radius.house, paid: false };
    case 'gate': return { r: LIGHT.radius.torch, paid: false };
    case 'stairtower': return { r: LIGHT.radius.torch, paid: false }; // the lanterns inside
    case 'tower': return b.brazier ? { r: LIGHT.radius.brazier, paid: true } : { r: LIGHT.radius.torch, paid: false };
    case 'lamp': return { r: LIGHT.radius.lamp, paid: true };
    case 'wall': return b.brazier ? { r: LIGHT.radius.brazier, paid: true } : b.torch ? { r: LIGHT.radius.torch, paid: true } : { r: 0, paid: false };
    default: return { r: 0, paid: false };
  }
}

/** Every light standing tonight (built and, for the paid ones, paid for). */
export function lightSources(s: SimState): LightSource[] {
  const out: LightSource[] = [];
  for (const b of s.buildings) {
    let { r, paid } = radiusOf(b);
    // Out of firewood, a brazier tower still has its own free torch.
    if (paid && s.lightsOut) ({ r, paid } = b.kind === 'tower' ? { r: LIGHT.radius.torch, paid: false } : { r: 0, paid: false });
    if (r <= 0) continue;
    const half = BUILDINGS[b.kind].size / 2;
    out.push({ x: b.x + half, y: b.y + half, r, paid });
  }
  for (const l of fireLights(s)) out.push({ ...l, paid: false }); // 7r
  return out;
}

/** Lamp posts, wall torches and braziers: the lights the town pays firewood for. */
export function paidLights(s: SimState): number {
  let n = 0;
  for (const b of s.buildings) if (b.work === 0 && (b.kind === 'lamp' || b.brazier || (b.kind === 'wall' && b.torch))) n++;
  return n;
}

/** What tonight's paid lights burn, counted in lamps (a brazier burns LIGHT.brazierBurn). */
function burnUnits(s: SimState): number {
  let n = 0;
  for (const b of s.buildings) {
    if (b.work > 0) continue;
    if (b.brazier) n += LIGHT.brazierBurn;
    else if (b.kind === 'lamp' || (b.kind === 'wall' && b.torch)) n++;
  }
  return n;
}

const cache = new WeakMap<SimState, { key: string; mask: Uint8Array }>();

function lightKey(s: SimState): string {
  let finished = 0;
  for (const b of s.buildings) if (b.work === 0) finished += b.id;
  return `${s.gridRev}:${s.fireRev}:${s.lightRev}:${s.lightsOut ? 1 : 0}:${finished}`;
}

/** Lit tiles (1) round tonight's lights, GRID×GRID row-major; cached until a light changes. */
export function litMask(s: SimState): Uint8Array {
  const key = lightKey(s);
  const c = cache.get(s);
  if (c && c.key === key) return c.mask;
  const mask = c?.mask ?? new Uint8Array(GRID * GRID);
  mask.fill(0);
  for (const l of lightSources(s)) {
    const r2 = l.r * l.r;
    const x0 = Math.floor(l.x - l.r), x1 = Math.ceil(l.x + l.r);
    const y0 = Math.floor(l.y - l.r), y1 = Math.ceil(l.y + l.r);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!inGrid(tx, ty)) continue;
        const dx = tx + 0.5 - l.x;
        const dy = ty + 0.5 - l.y;
        if (dx * dx + dy * dy <= r2) mask[tileIndex(tx, ty)] = 1;
      }
    }
  }
  cache.set(s, { key, mask });
  return mask;
}

const torchCache = new WeakMap<SimState, { tick: number; xzr: number[] }>();

/** Where the raiders' torches and (8b) the general's are this tick, with how far each lights (x, z, r²), worked out once a tick. */
function torches(s: SimState): number[] {
  const c = torchCache.get(s);
  if (c && c.tick === s.tick) return c.xzr;
  const xzr: number[] = [];
  if (isNight(s.tick)) for (const u of s.units) {
    if (carriesTorch(s, u)) xzr.push(u.x, u.z, LIGHT.raiderTorch * LIGHT.raiderTorch);
    else if (u.kind === 'general' && u.hp > 0 && torchLit(s.general)) xzr.push(u.x, u.z, LIGHT.generalTorch * LIGHT.generalTorch);
    else if (u.kind === 'ram' && u.hp > 0 && s.raids.some((r) => r.id === u.raid && r.alight.some((a) => a.id === u.id))) xzr.push(u.x, u.z, SIEGE_NIGHT.glow * SIEGE_NIGHT.glow); // 31
  }
  torchCache.set(s, { tick: s.tick, xzr });
  return xzr;
}

/** A point (metres) stands in light: on lit ground or within a torch someone carries. */
export function isLit(s: SimState, x: number, z: number): boolean {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(z / TILE);
  if (inGrid(tx, ty) && litMask(s)[tileIndex(tx, ty)] === 1) return true;
  const xzr = torches(s);
  for (let i = 0; i < xzr.length; i += 3) {
    const dx = xzr[i]! - x;
    const dz = xzr[i + 1]! - z;
    if (dx * dx + dz * dz <= xzr[i + 2]!) return true;
  }
  return false;
}

/**
 * Can a shooter at (x, z) see unit `u` well enough to shoot at it? By day, always (range is the
 * shooter's own business). At night only within LIGHT.darkRange, or when `u` stands in light.
 * `night` lets a caller looping over many targets work it out once.
 */
export function canSee(s: SimState, x: number, z: number, u: Unit, night = isNight(s.tick)): boolean {
  if (!night) return true;
  const dx = u.x - x;
  const dz = u.z - z;
  if (dx * dx + dz * dz <= LIGHT.darkRange * LIGHT.darkRange) return true;
  return isLit(s, u.x, u.z);
}

// ---- Paying for the night ----

const DUSK = ((tickAt(0, DUSK_HOUR) % DAY_TICKS) + DAY_TICKS) % DAY_TICKS;

/** Dusk: the paid lights are lit (or not) for the night. */
export function isDusk(tick: number): boolean {
  return tick % DAY_TICKS === DUSK;
}

/** At dusk the town burns a firewood for every LIGHT.burnPer lamp posts and wall torches (a brazier counts LIGHT.brazierBurn), rounded up; short of it, they stay dark tonight. */
export function lightUp(s: SimState): void {
  const n = paidLights(s);
  const need = Math.ceil(burnUnits(s) / LIGHT.burnPer);
  const was = s.lightsOut;
  if (s.wood >= need) {
    s.wood -= need;
    s.lightsOut = false;
  } else {
    s.lightsOut = true;
    if (!was) emit(s, 'dark', `No firewood for the lights tonight: ${n} lamp post${n === 1 ? '' : 's'}, torches and braziers stay dark.`);
  }
}


// ---- Wall torches ----

/** 7i: put a torch on the wall at tile (x, y) (paying LIGHT.wallTorch wood) or take it off. */
export function setTorch(s: SimState, x: number, y: number, on: boolean): boolean {
  const b = buildingAt(s, x, y);
  if (!b || b.kind !== 'wall') {
    emit(s, 'denied', 'A torch goes on a wall.');
    return false;
  }
  if (b.torch === on) return false;
  if (on) {
    if (s.wood < LIGHT.wallTorch) {
      emit(s, 'denied', 'Not enough wood.');
      return false;
    }
    s.wood -= LIGHT.wallTorch;
  }
  b.torch = on;
  if (on) b.brazier = false; // a torch takes the brazier's place
  s.lightRev++;
  return true;
}

// ---- Braziers ----

/** 7i: put a brazier on the wall or tower at tile (x, y) (paying LIGHT.brazier) or take it off; on a wall it takes the torch's place. */
export function setBrazier(s: SimState, x: number, y: number, on: boolean): boolean {
  const b = buildingAt(s, x, y);
  if (!b || (b.kind !== 'wall' && b.kind !== 'tower')) {
    emit(s, 'denied', 'A brazier goes on a wall or a tower.');
    return false;
  }
  if (b.brazier === on) return false;
  if (on) {
    if (s.wood < LIGHT.brazier.wood || s.stone < LIGHT.brazier.stone) {
      emit(s, 'denied', `A brazier needs ${LIGHT.brazier.wood} wood and ${LIGHT.brazier.stone} stone.`);
      return false;
    }
    s.wood -= LIGHT.brazier.wood;
    s.stone -= LIGHT.brazier.stone;
    b.torch = false;
  }
  b.brazier = on;
  s.lightRev++;
  return true;
}

// ---- Villagers' lamp posts ----

/** How many lamp posts the villagers want: one for every LIGHT.perHouses houses and every LIGHT.perRoad road tiles in your land. */
export function lampsWanted(s: SimState): number {
  if (!s.territory) return 0;
  let houses = 0;
  for (const b of s.buildings) if (b.kind === 'house' && b.work === 0) houses++;
  const v = valleyFor(s.seed);
  let road = 0;
  for (const t of s.roads) if (s.regions[v.regionOf[t]!]?.claimed) road++;
  return Math.floor(houses / LIGHT.perHouses) + Math.floor(road / LIGHT.perRoad);
}

/** Lamp posts no closer than this (tiles) to another, so they spread over the town. */
const LAMP_GAP = LIGHT.radius.lamp + 2;
/**
 * Villagers keep this much wood for other things before they put up a lamp. 7i check: with 20
 * the lamps took the first days' wood (a new town already has roads in its land) and bot towns
 * grew half as big; so lamps wait for wood to spare (this plus the next level's wood), a hall and
 * LIGHT.perHouses houses (see `planLamps`).
 */
const LAMP_SPARE = 100;

/** The tile for the villagers' next lamp post: beside a house first, then beside a road, never near another lamp, never on ground a lamp can't stand on. */
export function lampSpot(s: SimState): [number, number] | null {
  const lamps: Building[] = s.buildings.filter((b) => b.kind === 'lamp');
  const spaced = (x: number, y: number): boolean => {
    for (const l of lamps) if ((l.x - x) ** 2 + (l.y - y) ** 2 < LAMP_GAP * LAMP_GAP) return false;
    return true;
  };
  const roads = roadMask(s);
  const rubble = ruinTiles(s); // 7p: left for the builders
  const ok = (x: number, y: number): boolean =>
    inGrid(x, y) && s.grid[tileIndex(x, y)] === 0 && roads[tileIndex(x, y)] === 0 && !rubble.has(tileIndex(x, y)) && spaced(x, y) && buildProblem(s, 'lamp', x, y) === null;
  const houses = s.buildings.filter((b) => b.kind === 'house' && b.work === 0).sort((a, b) => a.id - b.id);
  for (const h of houses) {
    // The ring of tiles round the 2×2 house, front first.
    for (const [dx, dy] of [[0, 2], [1, 2], [-1, 1], [2, 1], [-1, 0], [2, 0], [0, -1], [1, -1], [-1, 2], [2, 2], [-1, -1], [2, -1]] as const) {
      if (ok(h.x + dx, h.y + dy)) return [h.x + dx, h.y + dy];
    }
  }
  // Then the roads, nearest the main building first, so the streets are lit before the country roads.
  const v = s.territory ? valleyFor(s.seed) : null;
  const k = keepOf(s);
  const kx = k ? k.x + 1 : GRID / 2, ky = k ? k.y + 1 : GRID / 2;
  const byNear = s.roads
    .filter((t) => !v || s.regions[v.regionOf[t]!]?.claimed)
    .map((t) => ({ t, d: ((t % GRID) - kx) ** 2 + (Math.floor(t / GRID) - ky) ** 2 }))
    .sort((a, b) => a.d - b.d || a.t - b.t);
  for (const { t } of byNear) {
    const tx = t % GRID;
    const ty = Math.floor(t / GRID);
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) if (ok(tx + dx, ty + dy)) return [tx + dx, ty + dy];
  }
  return null;
}

/** Every LIGHT.planEvery ticks: once the town is a hall with a few houses, if it wants another lamp post and has wood to spare, the villagers put one up (a build site, like any other). */
export function planLamps(s: SimState): void {
  if (!s.territory || s.tick % LIGHT.planEvery !== 0) return;
  if (s.waiting.length) return; // 18: no new site jumps the line
  // Not in the camp, and not while the main building is being raised: wood goes there first.
  const k = keepOf(s);
  if (!k || k.work > 0 || seatLevel(s) < 1) return;
  let houses = 0;
  for (const b of s.buildings) if (b.kind === 'house' && b.work === 0) houses++;
  if (houses < LIGHT.perHouses) return;
  let lamps = 0;
  for (const b of s.buildings) {
    if (b.kind !== 'lamp') continue;
    if (b.work > 0) return; // one at a time
    lamps++;
  }
  if (lamps >= lampsWanted(s)) return;
  // 7i check: they also keep back the wood for the main building's next level, so lamps never slow a raise.
  const level = seatLevel(s);
  const raise = level < 3 ? SEAT.raise[level + 1]!.wood : 0;
  if (s.wood < BUILDINGS.lamp.wood + LAMP_SPARE + raise) return;
  // ...and only once the wood stores are at least half full, so a town short of wood never pays for lamps.
  if (s.wood < capacity(s, 'wood') / 2) return;
  // ...and they put lamps up in spring and summer: autumn's wood is the winter's firewood.
  const season = seasonOf(s.tick);
  if (season !== 'spring' && season !== 'summer') return;
  const at = lampSpot(s);
  if (at) build(s, 'lamp', at[0], at[1]);
}

/** 7i, once a tick: light the lamps at dusk, and the villagers' lamp posts. */
export function stepLights(s: SimState): void {
  if (isDusk(s.tick)) lightUp(s);
  planLamps(s);
}
