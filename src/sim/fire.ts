// 7r: fire. Buildings catch, burn and set their neighbours alight; villagers pass buckets; small
// wildfires go through dry woods. Everything that starts a fire calls `setAlight`: raiders'
// torches and arrows (8), burning pitch (8a), lightning (9h). Numbers: FIRE in config.ts.
// Reckoned once a second; nothing here costs anything while nothing burns.

import { FOOD_KINDS } from './config.ts';
import { GOOD_WORD } from './larder.ts';
import { AREA, BUILDINGS, ENGINE, FIRE, GRID, TICK_HZ, TILE, TREE_REGROW, VILLAGER, WEATHER, WELL } from './config.ts';
import { dayIndex, seasonOf, tickAt, yearOf } from './clock.ts';
import { NAMES, nameOf } from './combat.ts';
import { landBlocked, nextAt, tileField, villagerField } from './field.ts';
import { buildingAt, buildingCentre, distToBuilding, findBuilding, inGrid, keepOf, tileCentre, tileIndex, tileOfMetres } from './grid.ts';
import { CREEK, FORD, WATER } from './landgen.ts';
import { depositAt, treesOn } from './nodes.ts';
import { addRuin } from './repairs.ts';
import { retarget } from './raiderTactics.ts';
import { chance, hash2, randInt } from './rng.ts';
import { roadMask } from './roads.ts';
import { seatLevel } from './seat.ts';
import { emit, removeBuilding } from './state.ts';
import { heldIn } from './stores.ts';
import { towerKindAt } from './towerKind.ts';
import type { BucketLine, Building, SimState, Unit, UnitInput, Wildfire } from './types.ts';
import { IDLE, towards } from './units.ts';
import { valleyFor } from './valley.ts';
import { offGround } from './walks.ts';
import { maxHp } from './walls.ts';
import { raining, soaked } from './weather.ts';
import { tollBuilding } from './story.ts';

// ---- What burns ----

/** How well a building burns, 0 to 1. At or under FIRE.damp a fire on it dies by itself. */
export function burns(s: SimState, b: Building): number {
  switch (b.kind) {
    case 'keep': return FIRE.seat[seatLevel(s)]!;
    case 'wall':
    case 'gate': return b.grade === 1 ? 0 : FIRE.logWall;
    case 'tower': return towerKindAt((x, y) => buildingAt(s, x, y), b.x, b.y).kind === 'stone' ? 0 : FIRE.logTower;
    default: return FIRE.burns[b.kind];
  }
}

/** How easily fire jumps onto it. */
const catches = (s: SimState, b: Building): number => burns(s, b) * (b.kind === 'wall' || b.kind === 'gate' ? FIRE.wallCatch : 1);

/**
 * Trees a wildfire burnt (node indices) whose black ground is still there: they stand as charred
 * trunks, not stumps. A stump felled before the fire, or on the burnt ground since, isn't one: its
 * regrowing doesn't match the time of the fire.
 */
export function charredTrees(s: SimState): Set<number> {
  const out = new Set<number>();
  for (const a of s.ash) for (const k of treesOn(s, a.t)) {
    const n = s.nodes[k]!;
    if (n.left <= 0 && n.grow > 0 && !n.sap && Math.abs(TREE_REGROW - (s.tick - a.tick) - n.grow) <= TICK_HZ * 2) out.add(k);
  }
  return out;
}

/** The tiles alight in wildfires. */
export function wildTiles(s: SimState): Set<number> {
  const out = new Set<number>();
  for (const w of s.wild) for (const c of w.burning) out.add(c.t);
  return out;
}

const NEAR: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];

const standing = (s: SimState, t: number): boolean => treesOn(s, t).some((k) => s.nodes[k]!.left > 0 || s.nodes[k]!.sap === true);
const stump = (s: SimState, t: number): boolean => treesOn(s, t).some((k) => s.nodes[k]!.left <= 0 && s.nodes[k]!.grow > 0 && !s.nodes[k]!.sap);

/**
 * What there is to burn on a tile, 0 to 1: a tree, the litter beside one, or grass. Nothing on
 * water, roads, stone, buildings and burnt ground, nor among stumps with no tree beside them, so a
 * felled strip three tiles wide stops a fire.
 */
export function fuelAt(s: SimState, t: number, ash?: ReadonlySet<number>): number {
  if (s.grid[t] || roadMask(s)[t] || depositAt(s, t)) return 0;
  if (ash ? ash.has(t) : s.ash.some((a) => a.t === t)) return 0;
  if (s.territory && (landBlocked(s)[t] || valleyFor(s.seed).flags[t]! & (WATER | FORD | CREEK))) return 0;
  if (standing(s, t)) return 1;
  const x = t % GRID;
  const y = (t - x) / GRID;
  let felled = stump(s, t);
  for (const [dx, dy] of NEAR) {
    if (!inGrid(x + dx, y + dy)) continue;
    const n = tileIndex(x + dx, y + dy);
    if (standing(s, n)) return FIRE.wild.litter;
    felled ||= stump(s, n);
  }
  return felled ? 0 : FIRE.wild.grass;
}

// ---- Setting alight ----

/**
 * The one way in: sets alight whatever is at (x, z) metres. `heat` 0 to 1: a full 1 starts a
 * building well alight, a small one may go out by itself on something that burns badly. Returns
 * whether anything caught.
 */
export function setAlight(s: SimState, x: number, z: number, heat: number): boolean {
  if (heat <= 0 || x < 0 || z < 0 || x >= GRID * TILE || z >= GRID * TILE) return false;
  const tx = tileOfMetres(x);
  const ty = tileOfMetres(z);
  const b = buildingAt(s, tx, ty);
  return b ? catchFire(s, b, heat * 0.5) : catchWild(s, tileIndex(tx, ty), heat);
}

function catchFire(s: SimState, b: Building, level: number): boolean {
  const k = burns(s, b);
  if (k <= 0 || b.hp <= 0) return false;
  const at = Math.min(1, Math.max(b.fire, level * k));
  if (at <= b.fire) return false;
  if (b.fire === 0) {
    // Said once a fire, not for each building it jumps to.
    if (!s.buildings.some((o) => o.fire > 0)) emit(s, 'fire', `Fire! ${nameOf(s, b)} is burning.`, b);
    s.fireRev++;
  }
  b.fire = at;
  return true;
}

/** How dry the woods are: the season, and (9h) the rain. */
const dryness = (s: SimState): number => FIRE.wild.dry[seasonOf(s.tick)] * (raining(s) ? WEATHER.wild : soaked(s) ? WEATHER.damp : 1);

function catchWild(s: SimState, t: number, heat: number): boolean {
  const dry = dryness(s);
  if (heat * dry * fuelAt(s, t) < 0.05 || wildTiles(s).has(t)) return false;
  const [lo, hi] = FIRE.wild.trees;
  const w: Wildfire = { id: s.nextId++, trees: 0, limit: lo + randInt(s, hi - lo + 1), tiles: 0, burning: [] };
  if (!light(s, w, t)) return false;
  s.wild.push(w);
  emit(s, 'fire', standing(s, t) ? 'A wildfire has started in the woods.' : 'The dry grass is burning.', { x: tileCentre(t % GRID), z: tileCentre(Math.floor(t / GRID)) });
  return true;
}

/** A tile of a wildfire catches, if the fire's size allows it. */
function light(s: SimState, w: Wildfire, t: number): boolean {
  let trees = 0;
  for (const k of treesOn(s, t)) if (s.nodes[k]!.left > 0 || s.nodes[k]!.sap) trees++;
  if (w.trees + trees > w.limit || w.tiles >= w.limit * FIRE.wild.perTree) return false;
  w.trees += trees;
  w.tiles++;
  w.burning.push({ t, left: FIRE.wild.tile });
  s.fireRev++;
  return true;
}

// ---- Burning, once a second ----

export function stepFire(s: SimState): void {
  if (s.tick % TICK_HZ !== 0) return;
  accidents(s);
  stepPools(s);
  if (s.ash.length && s.tick % (TICK_HZ * 10) === 0 && s.tick - s.ash[0]!.tick > FIRE.wild.ash) s.ash = s.ash.filter((a) => s.tick - a.tick <= FIRE.wild.ash);
  const burning = s.buildings.filter((b) => b.fire > 0);
  if (!burning.length && !s.wild.length && !s.lines.length) return;
  for (const b of burning) burnBuilding(s, b);
  if (s.wild.length) burnWild(s);
  throwBuckets(s);
  planLines(s);
  if (burning.length && !s.buildings.some((b) => b.fire > 0)) emit(s, 'fireOut', 'The fire is out.');
}

const quarter = (f: number): number => Math.ceil(f * 4);

function burnBuilding(s: SimState, b: Building): void {
  const k = burns(s, b);
  const was = b.fire;
  b.fire = Math.min(1, b.fire + FIRE.grow * (k - FIRE.damp) * (k > FIRE.damp ? FIRE.ember + b.fire : 1));
  const rain = raining(s); // 9h
  if (rain) b.fire = Math.max(0, b.fire - WEATHER.douse);
  const max = maxHp(b);
  // Fire never ends the game: at worst it guts the main building.
  const floor = b.kind === 'keep' ? Math.min(b.hp, max * FIRE.seatFloor) : 0;
  b.hp = Math.max(floor, b.hp - max * FIRE.eats * k * was);
  if (floor > 0 && b.hp === floor) b.fire = 0;
  if (b.fire <= 0.02) b.fire = 0;
  if (quarter(b.fire) !== quarter(was)) s.fireRev++;
  if (b.hp <= 0) return burnDown(s, b);
  if (b.fire < FIRE.leaps) return;
  const size = BUILDINGS[b.kind].size;
  for (const o of s.buildings) {
    if (o === b || o.fire > 0) continue;
    const n = BUILDINGS[o.kind].size;
    // Free tiles between the two footprints.
    const gx = Math.max(0, o.x - b.x - size, b.x - o.x - n);
    const gy = Math.max(0, o.y - b.y - size, b.y - o.y - n);
    const gap = Math.sqrt(gx * gx + gy * gy);
    if (gap >= FIRE.reach) continue;
    const easy = catches(s, o);
    if (easy > 0 && chance(s, FIRE.spread * (rain ? WEATHER.spread : 1) * b.fire * easy * (1 - gap / FIRE.reach) ** 2)) catchFire(s, o, FIRE.start / burns(s, o));
  }
  // Sparks into the woods beside it.
  const side = randInt(s, 4);
  const along = randInt(s, size);
  const x = side === 0 ? b.x - 1 : side === 1 ? b.x + size : b.x + along;
  const y = side === 2 ? b.y - 1 : side === 3 ? b.y + size : b.y + along;
  if (inGrid(x, y) && !s.wild.length && chance(s, FIRE.wild.out * b.fire) && fuelAt(s, tileIndex(x, y)) >= FIRE.wild.litter) catchWild(s, tileIndex(x, y), 1);
}

/** Burnt to the ground: its goods are partly lost, and its charred shell stays. */
function burnDown(s: SimState, b: Building): void {
  b.hp = 0;
  b.fire = 0;
  s.stats.buildingsLost++;
  s.stats.burnt++;
  tollBuilding(s, b, true);
  s.fireRev++;
  let lost = '';
  if (b.kind === 'storehouse' && b.work === 0) {
    const gone = (['wood', ...FOOD_KINDS] as const).map((r) => {
      const n = Math.floor(heldIn(s, b, r) * FIRE.goods);
      s[r] -= n;
      return n > 0 ? `${n} ${GOOD_WORD[r]}` : '';
    }).filter(Boolean);
    if (gone.length) lost = ` ${gone.join(', ')} went with it.`;
  }
  removeBuilding(s, b);
  retarget(s, b);
  addRuin(s, b, true);
  emit(s, 'burnt', `${NAMES[b.kind]} has burnt down.${lost}`, b);
}

function burnWild(s: SimState): void {
  const dry = dryness(s);
  const hot = wildTiles(s);
  const ash = new Set(s.ash.map((a) => a.t));
  let felled = false;
  for (const w of s.wild) {
    const now = w.burning;
    w.burning = [];
    for (const c of now) {
      const x = c.t % GRID;
      const y = (c.t - x) / GRID;
      for (const [dx, dy] of NEAR) {
        if (!inGrid(x + dx, y + dy)) continue;
        const n = tileIndex(x + dx, y + dy);
        if (hot.has(n)) continue;
        const b = s.grid[n] ? buildingAt(s, x + dx, y + dy) : null;
        if (b) {
          if (b.fire === 0 && catches(s, b) > 0 && chance(s, FIRE.wild.house * catches(s, b))) catchFire(s, b, FIRE.start / burns(s, b));
          continue;
        }
        const fuel = fuelAt(s, n, ash);
        if (fuel > 0 && chance(s, FIRE.wild.spread * fuel * dry * (dx && dy ? 0.7 : 1)) && light(s, w, n)) hot.add(n);
      }
      if (--c.left > 0) {
        w.burning.push(c);
        continue;
      }
      // Burnt out: the trees are stumps that grow back in their own time.
      ash.add(c.t);
      s.ash.push({ t: c.t, tick: s.tick });
      s.fireRev++;
      for (const k of treesOn(s, c.t)) {
        const n = s.nodes[k]!;
        if (n.left <= 0 && !n.sap) continue;
        n.left = 0;
        n.grow = TREE_REGROW;
        s.stats.treesBurnt++;
        felled = true;
      }
    }
  }
  if (felled) s.nodeRev++;
  const out = s.wild.filter((w) => !w.burning.length);
  if (!out.length) return;
  s.wild = s.wild.filter((w) => w.burning.length);
  for (const w of out) if (w.trees > 0) emit(s, 'fireOut', `The wildfire has burnt out: ${w.trees} tree${w.trees === 1 ? '' : 's'} gone.`);
}

/** 7r: burning pitch on the ground. */
function stepPools(s: SimState): void {
  if (!s.pools.length) return;
  const r2 = ENGINE.catapult.radius ** 2;
  for (const p of s.pools) {
    for (const u of s.units) {
      if (!(p.foe ? u.kind === 'soldier' || u.kind === 'general' : u.kind === 'raider' || u.kind === 'ram') || u.hp <= 0 || (u.x - p.x) ** 2 + (u.z - p.z) ** 2 > r2) continue; // 8a: the besiegers' pitch burns the town's men
      u.hp -= u.kind === 'ram' ? ENGINE.fire.rams : ENGINE.fire.men;
    }
  }
  const left = s.pools.filter((p) => p.until > s.tick);
  if (left.length !== s.pools.length) s.fireRev++;
  s.pools = left;
}

/** 9e: workshops with an open fire. */
const HEARTHS = new Set<Building['kind']>(['smithy', 'forge', 'coppersmith']);
/** Once a day, at an hour that changes: a hearth in winter, or a smithy. Its dice are the day's own, so the town's other luck doesn't move. */
function accidents(s: SimState): void {
  if (!s.territory || yearOf(s.tick) < 2) return;
  const day = dayIndex(s.tick);
  const at = tickAt(day, 7 + Math.floor(hash2(s.seed + 31, day) * 16));
  if (s.tick < at || s.tick >= at + TICK_HZ || s.raids.some((r) => !r.done)) return;
  const homes = new Set<number>();
  if (seasonOf(s.tick) === 'winter') for (const u of s.units) if (u.kind === 'villager' && u.home >= 0) homes.add(u.home);
  const list = s.buildings.filter((b) => b.work === 0 && b.fire === 0 && (homes.has(b.id) || (HEARTHS.has(b.kind) && b.workers.length > 0)));
  let p = 0;
  for (const b of list) p += HEARTHS.has(b.kind) ? FIRE.accident.smithy : FIRE.accident.house;
  if (!list.length || hash2(s.seed + 57, day) >= Math.min(FIRE.accident.most, p)) return;
  catchFire(s, list[Math.floor(hash2(s.seed + 83, day) * list.length)]!, FIRE.start);
}

// ---- Bucket lines ----

const banks = new Map<number, number[]>();
/** Tiles to fill a bucket at: walkable, in a creek or ford or beside a river (from the land alone). */
function bankTiles(s: SimState): readonly number[] {
  if (!s.territory) return [];
  let list = banks.get(s.seed);
  if (list) return list;
  list = [];
  const { flags } = valleyFor(s.seed);
  const shut = landBlocked(s);
  for (let t = 0; t < flags.length; t++) {
    if (shut[t]) continue;
    const x = t % GRID;
    const y = (t - x) / GRID;
    if (flags[t]! & (FORD | CREEK) || NEAR.slice(0, 4).some(([dx, dy]) => inGrid(x + dx, y + dy) && flags[tileIndex(x + dx, y + dy)]! & WATER)) list.push(t);
  }
  if (banks.size >= 3) banks.delete(banks.keys().next().value!);
  banks.set(s.seed, list);
  return list;
}

/** Where water may come from for a fire at (x, y) tiles: the nearest bank, the main building's barrels, and (9c) the nearest well whose area holds the fire. */
function waterNear(s: SimState, x: number, y: number): number[] {
  const nearest = (tiles: Iterable<number>): number => {
    let best = -1;
    let d = FIRE.water * FIRE.water;
    for (const t of tiles) {
      if (s.grid[t]) continue;
      const tx = t % GRID;
      const n = (tx - x) ** 2 + ((t - tx) / GRID - y) ** 2;
      if (n < d) (d = n), (best = t);
    }
    return best;
  };
  const keep = keepOf(s);
  const round: number[] = [];
  if (keep) {
    const n = BUILDINGS.keep.size;
    const shut = landBlocked(s);
    for (let i = -1; i <= n; i++) for (const [tx, ty] of [[keep.x + i, keep.y - 1], [keep.x + i, keep.y + n], [keep.x - 1, keep.y + i], [keep.x + n, keep.y + i]] as const) {
      if (inGrid(tx, ty) && !shut[tileIndex(tx, ty)]) round.push(tileIndex(tx, ty));
    }
  }
  const byWell: number[] = [];
  const shut = landBlocked(s);
  for (const b of s.buildings) {
    if (!wellFor(b, x, y)) continue;
    for (const [tx, ty] of [[b.x, b.y - 1], [b.x + 1, b.y], [b.x, b.y + 1], [b.x - 1, b.y]] as const) if (inGrid(tx, ty) && !shut[tileIndex(tx, ty)]) byWell.push(tileIndex(tx, ty));
  }
  return [nearest(byWell), nearest(bankTiles(s)), nearest(round)].filter((t) => t >= 0);
}

/** 9c: a finished well whose area holds the point (x, y) in tiles. */
const wellFor = (b: Building, x: number, y: number): boolean => b.kind === 'well' && b.work === 0 && (b.x + 0.5 - x) ** 2 + (b.y + 0.5 - y) ** 2 <= AREA.well ** 2;

/** 9c: how much more a bucket filled at tile `from` puts out: a well's buckets come up full and fast. */
function pailOf(s: SimState, from: number, x: number, y: number): number {
  const fx = from % GRID;
  const fy = (from - fx) / GRID;
  return s.buildings.some((b) => wellFor(b, x, y) && Math.abs(b.x - fx) + Math.abs(b.y - fy) === 1) ? WELL.bucket : 1;
}

/** The shortest way from water to a fire, water first; empty when there's none in reach. */
function pathTo(s: SimState, b: Building | null, tile: number): number[] {
  const x = b ? b.x + BUILDINGS[b.kind].size / 2 : tile % GRID;
  const y = b ? b.y + BUILDINGS[b.kind].size / 2 : Math.floor(tile / GRID);
  let best: number[] = [];
  let least = Infinity;
  for (const from of waterNear(s, x, y)) {
    const f = b ? villagerField(s, b, from) : tileField(s, tile, from);
    const way: number[] = [];
    let t = from;
    while (t >= 0 && way.length <= FIRE.water && (b ? s.grid[t] !== b.id : t !== tile)) {
      way.push(t);
      t = nextAt(f, t);
    }
    if (t < 0 || way.length > FIRE.water || !way.length) continue;
    const worth = way.length / pailOf(s, from, x, y);
    if (worth < least) (best = way), (least = worth);
  }
  return best;
}

/** The burning tile of a wildfire closest to a building, if one is within FIRE.wild.near tiles; else -1. */
function threat(s: SimState, w: Wildfire): number {
  let best = -1;
  let d = FIRE.wild.near * TILE;
  for (const c of w.burning) {
    const x = c.t % GRID;
    for (const b of s.buildings) {
      if (b.kind === 'lamp') continue;
      const n = distToBuilding(b, tileCentre(x), tileCentre((c.t - x) / GRID));
      if (n < d) (d = n), (best = c.t);
    }
  }
  return best;
}

const foeNear = (foes: readonly Unit[], x: number, z: number): boolean => foes.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < FIRE.foes ** 2);

/** Who fights what: a line for each fire worth fighting, its men the nearest, free ones first. */
function planLines(s: SimState): void {
  const foes = s.raids.some((r) => !r.done) ? s.units.filter((u) => (u.kind === 'raider' || u.kind === 'ram') && u.hp > 0 && u.camp < 0) : [];
  const old = s.lines;
  s.lines = [];
  const fires: { b: Building | null; w: Wildfire | null; tile: number; x: number; z: number }[] = [];
  for (const b of s.buildings) if (b.fire > 0) fires.push({ b, w: null, tile: -1, ...buildingCentre(b) });
  for (const w of s.wild) {
    const tile = threat(s, w);
    if (tile >= 0) fires.push({ b: null, w, tile, x: tileCentre(tile % GRID), z: tileCentre(Math.floor(tile / GRID)) });
  }
  for (const f of fires) {
    if (foeNear(foes, f.x, f.z)) continue;
    const had = old.find((l) => (f.b ? l.b === f.b.id : l.wild === f.w!.id));
    // A building's line stays put unless something was built across it.
    const path = had && f.b && had.path.every((t) => !s.grid[t] || passable(s, t)) ? had.path : pathTo(s, f.b, f.tile);
    if (path.length) s.lines.push({ b: f.b ? f.b.id : -1, wild: f.w ? f.w.id : -1, path, men: had ? had.men : [], pail: had ? had.pail : 0 });
  }
  const byId = new Map<number, Unit>();
  for (const u of s.units) if (u.kind === 'villager' && u.hp > 0) byId.set(u.id, u);
  let hands = Math.max(1, Math.floor(byId.size * FIRE.share));
  const busy = new Set<number>();
  for (const l of s.lines) {
    l.men = l.men.filter((id) => {
      const u = byId.get(id);
      return u !== undefined && u.task === 'bucket' && !foeNear(foes, u.x, u.z) && hands-- > 0 && busy.add(id) !== null;
    });
  }
  const raid = s.raids.some((r) => !r.done);
  const free: Unit[] = [];
  if (hands > 0 && s.lines.some((l) => l.men.length < FIRE.men)) {
    for (const u of byId.values()) {
      if (busy.has(u.id) || u.ctrl !== 'ai' || offGround(u) || foeNear(foes, u.x, u.z)) continue;
      if (raid && u.job >= 0 && findBuilding(s, u.job)?.engine) continue; // the crews stay at their engines
      free.push(u);
    }
  }
  // Round and round, so the second fire isn't left till the first has all its men.
  for (let more = true; more && hands > 0; ) {
    more = false;
    for (const l of s.lines) {
      if (l.men.length >= FIRE.men || hands <= 0) continue;
      const to = l.path[l.path.length - 1]!;
      const x = tileCentre(to % GRID);
      const z = tileCentre(Math.floor(to / GRID));
      let pick = -1;
      let best = (FIRE.call * TILE) ** 2;
      let rank = 2;
      free.forEach((u, i) => {
        const d = (u.x - x) ** 2 + (u.z - z) ** 2;
        const k = u.job < 0 ? 0 : 1;
        if (d >= (FIRE.call * TILE) ** 2 || k > rank || (k === rank && d >= best)) return;
        (pick = i), (best = d), (rank = k);
      });
      if (pick < 0) continue;
      const u = free.splice(pick, 1)[0]!;
      Object.assign(u, { task: 'bucket', timer: 0, node: -1, plant: -1, dest: -1 });
      l.men.push(u.id);
      busy.add(u.id);
      hands--;
      more = true;
    }
  }
  for (const u of byId.values()) if (u.task === 'bucket' && !busy.has(u.id)) (u.task = 'idle'), (u.timer = 0);
}

const passable = (s: SimState, t: number): boolean => {
  const b = buildingAt(s, t % GRID, Math.floor(t / GRID));
  return !b || b.kind === 'gate' || b.kind === 'lamp';
};

/** Metres from a line's water to its fire. */
const lineLength = (l: BucketLine): number => Math.max(0, l.path.length - 1) * TILE;

/** The point a share `k` (0 the water, 1 the fire) along a line. */
function along(l: BucketLine, k: number): [number, number] {
  const f = Math.max(0, Math.min(1, k)) * (l.path.length - 1);
  const i = Math.min(l.path.length - 1, Math.floor(f));
  const a = l.path[i]!;
  const b = l.path[Math.min(l.path.length - 1, i + 1)]!;
  const mix = (p: number, q: number): number => tileCentre(p) + (tileCentre(q) - tileCentre(p)) * (f - i);
  return [mix(a % GRID, b % GRID), mix(Math.floor(a / GRID), Math.floor(b / GRID))];
}

/** Seconds from one bucket to the next with `n` men on a line: each walks his stretch there and back. */
export const bucketSeconds = (l: BucketLine, n: number): number => (2 * lineLength(l)) / n / VILLAGER.speed + FIRE.pass;

/** Is he at his place in the line (not still running to it)? */
function inLine(l: BucketLine, u: Unit): boolean {
  const near = l.path.reduce((d, t) => Math.min(d, (tileCentre(t % GRID) - u.x) ** 2 + (tileCentre(Math.floor(t / GRID)) - u.z) ** 2), Infinity);
  return near < (1.5 * TILE) ** 2;
}

/**
 * Where the i-th of a line's men should be now, as a share of its length: he goes back and forth over
 * his own stretch, against his neighbours, so two of them meet at each handover. `full`: he is
 * carrying water toward the fire.
 */
export function pailAt(s: SimState, l: BucketLine, i: number): { k: number; full: boolean } {
  const n = l.men.length;
  const half = Math.max(TICK_HZ, Math.round((bucketSeconds(l, n) * TICK_HZ) / 2));
  const t = s.tick % (2 * half);
  const p = t < half ? t / half : 2 - t / half;
  const odd = i % 2 === 1;
  // Standing shoulder to shoulder there's nothing to walk: they pass it on.
  const step = lineLength(l) / n < 1.6 ? 0.5 : odd ? 1 - p : p;
  return { k: (i + step) / n, full: t < half !== odd };
}

/** A villager in a bucket line: to the line by the way everyone walks, then along it. null: he isn't in one. */
export function bucketBrain(s: SimState, u: Unit): UnitInput | null {
  const l = s.lines.find((o) => o.men.includes(u.id));
  if (!l) return null;
  const { k } = pailAt(s, l, l.men.indexOf(u.id));
  if (!inLine(l, u)) {
    const here = tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
    const n = nextAt(tileField(s, l.path[Math.round(k * (l.path.length - 1))]!, here), here);
    return n < 0 ? IDLE : towards(u, tileCentre(n % GRID) + u.ox * 0.6, tileCentre(Math.floor(n / GRID)) + u.oz * 0.6);
  }
  // Follow the line round its corners: a tile at a time toward his place.
  let at = 0;
  let d = Infinity;
  l.path.forEach((t, i) => {
    const e = (tileCentre(t % GRID) - u.x) ** 2 + (tileCentre(Math.floor(t / GRID)) - u.z) ** 2;
    if (e < d) (d = e), (at = i);
  });
  const goal = k * (l.path.length - 1);
  const [x, z] = Math.abs(goal - at) <= 1.2 ? along(l, k) : along(l, (at + Math.sign(goal - at)) / (l.path.length - 1));
  return towards(u, x, z);
}

/** Buckets that reach their fires this second. */
function throwBuckets(s: SimState): void {
  for (const l of s.lines) {
    let n = 0;
    for (const id of l.men) {
      const u = s.units.find((o) => o.id === id);
      if (u && u.task === 'bucket' && inLine(l, u)) n++;
    }
    if (!n) continue;
    l.pail += 1 / bucketSeconds(l, n);
    while (l.pail >= 1) {
      l.pail--;
      if (l.b >= 0) {
        const b = findBuilding(s, l.b);
        if (!b || b.fire <= 0) break;
        const was = b.fire;
        const half = BUILDINGS[b.kind].size / 2;
        const out = FIRE.bucket * pailOf(s, l.path[0]!, b.x + half, b.y + half);
        b.fire = b.fire <= out + 0.02 ? 0 : b.fire - out;
        if (quarter(was) !== quarter(b.fire)) s.fireRev++;
        continue;
      }
      // A wildfire: the ground nearest the line's end is put out and left soaked.
      const w = s.wild.find((o) => o.id === l.wild);
      const end = l.path[l.path.length - 1]!;
      if (!w?.burning.length) break;
      const far = (t: number): number => (t % GRID - (end % GRID)) ** 2 + (Math.floor(t / GRID) - Math.floor(end / GRID)) ** 2;
      const c = w.burning.reduce((a, b) => (far(b.t) < far(a.t) ? b : a));
      w.burning = w.burning.filter((o) => o !== c);
      s.ash.push({ t: c.t, tick: s.tick });
      s.fireRev++;
    }
  }
  s.wild = s.wild.filter((w) => w.burning.length);
}

// ---- For the lights and the drawing ----

/** The light fires throw, as 7i's sources (tiles): burning buildings, wildfires (one per four tiles square) and pitch. */
export function fireLights(s: SimState): { x: number; y: number; r: number }[] {
  const out: { x: number; y: number; r: number }[] = [];
  const [lo, hi] = FIRE.light;
  for (const b of s.buildings) {
    if (b.fire <= 0) continue;
    const half = BUILDINGS[b.kind].size / 2;
    out.push({ x: b.x + half, y: b.y + half, r: lo + ((hi - lo) * quarter(b.fire)) / 4 });
  }
  const cells = new Set<number>();
  for (const w of s.wild) {
    for (const c of w.burning) {
      const x = c.t % GRID;
      const y = Math.floor(c.t / GRID);
      const cell = Math.floor(y / 4) * GRID + Math.floor(x / 4);
      if (cells.has(cell)) continue;
      cells.add(cell);
      out.push({ x: x + 0.5, y: y + 0.5, r: 5 });
    }
  }
  for (const p of s.pools) out.push({ x: p.x / TILE, y: p.z / TILE, r: 4 });
  return out;
}
