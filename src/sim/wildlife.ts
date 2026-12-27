// Deer and fish (9d). Deer live in herds in the woods: every deer has a place of its own, grazes
// round the herd's home and is one of the stock a hunting hut takes from. When one is shot the rest
// bolt, then come back (15: a herd stays in one place); hunted below half, what's left of it moves to
// other woods nearby. Fish are a number per water: each pond, and each
// stretch of a river. Both grow back by themselves: half a stock is full again in half a year, an
// emptied one takes about a year. Placed from the seed and moved by hashes, never by the sim's rng.

import { BUILDINGS, DAYS_PER_SEASON, FISHING, GRID, HANDWORK, HUNT, STOCK, TICK_HZ, TILE } from './config.ts';
import { isDawn } from './economy.ts';
import { emit } from './state.ts';
import { landBlocked, nextAt, tileField } from './field.ts';
import { isLaid } from './yards.ts';
import { inGrid, tileCentre, tileIndex, tileOfMetres } from './grid.ts';
import { CORE, CREEK, FORD, STEEP, WATER } from './landgen.ts';
import { onCampGround } from './nodes.ts';
import { hash2 } from './rng.ts';
import type { Building, Deer, Herd, ResourceNode, SimState, Unit, Water } from './types.ts';
import { valleyFor, type Valley } from './valley.ts';

const xOf = (t: number): number => t % GRID;
const yOf = (t: number): number => (t - (t % GRID)) / GRID;

/** Is (x, y) dry ground in thick woods, off the camps' land? `trees`: how many stand on a tile. */
function woodsAt(v: Valley, x: number, y: number, trees: (t: number) => number): boolean {
  if (!inGrid(x - HUNT.woods, y - HUNT.woods) || !inGrid(x + HUNT.woods, y + HUNT.woods)) return false;
  if (v.flags[tileIndex(x, y)]! & (WATER | CORE | STEEP | CREEK) || onCampGround(v, x, y)) return false;
  if (v.regions.some((r) => r.camp && (r.hx - x) ** 2 + (r.hy - y) ** 2 < HUNT.heart ** 2)) return false;
  let n = 0;
  for (let dy = -HUNT.woods; dy <= HUNT.woods; dy++) for (let dx = -HUNT.woods; dx <= HUNT.woods; dx++) n += trees(tileIndex(x + dx, y + dy));
  return n >= HUNT.trees;
}

// ---------- where they are when the town is founded ----------

/** The herds and their deer for a town founded on `seed` (pure). */
export function placeHerds(seed: number, v: Valley, nodes: readonly ResourceNode[]): { herds: Herd[]; deer: Deer[] } {
  const trees = new Uint16Array(GRID * GRID);
  for (const n of nodes) if (n.kind === 'tree') trees[n.t] = trees[n.t]! + 1;
  const wooded = (x: number, y: number): boolean => woodsAt(v, x, y, (t) => trees[t]!);
  const mid = GRID / 2;
  const homes: number[] = [];
  const far = (x: number, y: number): boolean => homes.every((t) => (xOf(t) - x) ** 2 + (yOf(t) - y) ** 2 >= HUNT.apart ** 2);
  // One in the woods nearest the keep, so there's game in reach on every seed.
  let best = Infinity;
  let first = -1;
  for (let i = 0; i < 1500; i++) {
    const x = Math.floor(mid + (hash2(seed, 60001 + i * 2) - 0.5) * 2 * HUNT.near[1]);
    const y = Math.floor(mid + (hash2(seed, 60002 + i * 2) - 0.5) * 2 * HUNT.near[1]);
    const d = (x - mid) ** 2 + (y - mid) ** 2;
    if (d < HUNT.near[0] ** 2 || d >= best || !wooded(x, y)) continue;
    best = d;
    first = tileIndex(x, y);
  }
  if (first >= 0) homes.push(first);
  const cells = Math.floor(GRID / HUNT.cell);
  for (let c = 0; c < cells * cells; c++) {
    if (hash2(seed, 64000 + c) >= HUNT.share) continue;
    for (let k = 0; k < 8; k++) {
      const x = Math.floor(((c % cells) + hash2(seed, 65000 + c * 16 + k * 2)) * HUNT.cell);
      const y = Math.floor((Math.floor(c / cells) + hash2(seed, 65001 + c * 16 + k * 2)) * HUNT.cell);
      if ((x - mid) ** 2 + (y - mid) ** 2 < HUNT.near[0] ** 2 || !far(x, y) || !wooded(x, y)) continue;
      homes.push(tileIndex(x, y));
      break;
    }
  }
  const herds: Herd[] = [];
  const deer: Deer[] = [];
  homes.forEach((t, i) => {
    const cap = HUNT.herd[0] + Math.floor(hash2(seed, 66000 + i) * (HUNT.herd[1] - HUNT.herd[0] + 1));
    herds.push({ home: t, at: t, cap, grow: 0, next: Math.floor(hash2(seed, 66500 + i) * HUNT.graze[1]), fled: 0 });
    for (let k = 0; k < cap; k++) {
      const id = deer.length + 1;
      const s = spotNear(v.flags, t, id, 0);
      deer.push({ id, herd: i, buck: k === 0 || k === 5, x: tileCentre(xOf(s)), z: tileCentre(yOf(s)), to: -1, down: 0 });
    }
  });
  return { herds, deer };
}

/** A deer's own place round the herd's spot `at`: dry ground within HUNT.spread tiles. */
function spotNear(flags: Uint8Array, at: number, id: number, turn: number): number {
  for (let k = 0; k < 6; k++) {
    const x = xOf(at) + Math.round((hash2(id * 7 + k, turn + 11) - 0.5) * 2 * HUNT.spread);
    const y = yOf(at) + Math.round((hash2(id * 7 + k, turn + 12) - 0.5) * 2 * HUNT.spread);
    if (inGrid(x, y) && !(flags[tileIndex(x, y)]! & (WATER | CORE))) return tileIndex(x, y);
  }
  return at;
}

/** Which stock of fish each water tile belongs to (-1 none), and each stock's middle tile. */
interface Waters {
  of: Int16Array;
  list: { t: number; pond: boolean }[];
}
const watersFor = new WeakMap<Valley, Waters>();
export function watersOf(v: Valley): Waters {
  const had = watersFor.get(v);
  if (had) return had;
  const of = new Int16Array(GRID * GRID).fill(-1);
  const list: Waters['list'] = [];
  for (const p of v.ponds) {
    for (const t of p.tiles) of[t] = list.length;
    list.push({ t: tileIndex(Math.floor(p.x), Math.floor(p.y)), pond: true });
  }
  for (const r of v.rivers) {
    const base = list.length;
    const stretches = Math.max(1, Math.round(r.path.length / FISHING.stretch));
    for (let k = 0; k < stretches; k++) list.push({ t: r.path[Math.floor(((k + 0.5) / stretches) * r.path.length)]!, pond: false });
    // Each point of its course claims the water round it for its stretch, the nearest point first.
    const D = new Float64Array(GRID * GRID).fill(Infinity);
    r.path.forEach((t, i) => {
      const k = base + Math.min(stretches - 1, Math.floor((i / r.path.length) * stretches));
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
        const x = xOf(t) + dx;
        const y = yOf(t) + dy;
        if (!inGrid(x, y)) continue;
        const o = tileIndex(x, y);
        const d = dx * dx + dy * dy;
        if (v.riverOf[o] !== r.id || !(v.flags[o]! & WATER) || d >= D[o]!) continue;
        D[o] = d;
        of[o] = k;
      }
    });
  }
  const out = { of, list };
  watersFor.set(v, out);
  return out;
}

export const placeFish = (v: Valley): Water[] => watersOf(v).list.map(({ t, pond }) => {
  const cap = (pond ? FISHING.pond : FISHING.river).cap;
  return { t, pond, cap, fish: cap, grow: 0 };
});

// ---------- day by day ----------

/** What a stock of n out of cap grows in a day: slowest when it's nearly gone, fastest at half. */
export function growth(n: number, cap: number): number {
  const x = n / cap;
  return n >= cap ? 0 : (cap / (DAYS_PER_SEASON * 4)) * (STOCK.base + 4 * STOCK.hump * x * (1 - x));
}

/** Living deer of a herd. */
export const herdSize = (s: SimState, herd: number): number => s.deer.reduce((n, d) => n + (d.herd === herd && d.down === 0 ? 1 : 0), 0);

function growStocks(s: SimState): void {
  s.herds.forEach((h, i) => {
    const n = herdSize(s, i);
    h.grow = n >= h.cap ? 0 : h.grow + growth(n, h.cap);
    if (h.grow < 1) return;
    h.grow -= 1;
    const id = s.deer.reduce((m, d) => Math.max(m, d.id), 0) + 1;
    const t = spotNear(valleyFor(s.seed).flags, h.at, id, s.tick);
    s.deer.push({ id, herd: i, buck: !s.deer.some((d) => d.herd === i && d.buck && d.down === 0), x: tileCentre(xOf(t)), z: tileCentre(yOf(t)), to: -1, down: 0 });
  });
  for (const w of s.waters) {
    w.grow = w.fish >= w.cap ? 0 : w.grow + growth(w.fish, w.cap) * (w.pond ? FISHING.pond : FISHING.river).speed;
    const n = Math.min(w.cap - w.fish, Math.floor(w.grow));
    w.fish += n;
    w.grow -= n;
  }
}

const open = (s: SimState, t: number): boolean => !landBlocked(s)[t] && s.grid[t] === 0 && !isLaid(s, t);

/** Herd i grazes on at its home, its deer shifting about; or it runs from (x, z) metres, and is home again the next time. */
function moveHerd(s: SimState, i: number, from: { x: number; z: number } | null): void {
  const h = s.herds[i]!;
  // Home; once something is built there, its home is a spot beside it.
  let best = !from && open(s, h.home) ? h.home : -1;
  let far = -1;
  const reach = from ? HUNT.bolt : HUNT.roam;
  for (let k = 0; k < 10 && (from || best < 0); k++) {
    const x = xOf(h.home) + Math.round((hash2(s.tick + i * 977, 70 + k * 2) - 0.5) * 2 * reach);
    const y = yOf(h.home) + Math.round((hash2(s.tick + i * 977, 71 + k * 2) - 0.5) * 2 * reach);
    if (!inGrid(x, y) || !open(s, tileIndex(x, y))) continue;
    const d = from ? (tileCentre(x) - from.x) ** 2 + (tileCentre(y) - from.z) ** 2 : 0;
    if (d > far) (far = d), (best = tileIndex(x, y));
  }
  h.next = s.tick + HUNT.graze[0] + Math.floor(hash2(s.tick, 90 + i) * (HUNT.graze[1] - HUNT.graze[0]));
  h.fled = from ? s.tick + HUNT.run : 0;
  if (best < 0) return;
  if (!from) h.home = best;
  sendHerd(s, i, best);
}

/** Every living deer of herd i makes for a place of its own round tile t. */
function sendHerd(s: SimState, i: number, t: number): void {
  s.herds[i]!.at = t;
  const { flags } = valleyFor(s.seed);
  for (const d of s.deer) if (d.herd === i && d.down === 0) d.to = spotNear(flags, t, d.id, s.tick);
}

/** 15: over-hunted, a herd is below the share a hut leaves it. */
export const overHunted = (s: SimState, i: number): boolean => herdSize(s, i) < Math.floor(s.herds[i]!.cap * STOCK.keep);

/**
 * 15: other woods for what's left of herd i, HUNT.move tiles from its home: where it can walk to, away
 * from the other herds, and out of every hunting hut's reach if there is such a place. -1: none, it stays.
 */
function otherWoods(s: SimState, i: number): number {
  const h = s.herds[i]!;
  const v = valleyFor(s.seed);
  const trees = new Uint16Array(GRID * GRID);
  for (const n of s.nodes) if (n.kind === 'tree' && n.left > 0) trees[n.t] = trees[n.t]! + 1;
  const huts = s.buildings.filter((b) => b.kind === 'hunter');
  let second = -1;
  for (let k = 0; k < 160; k++) {
    const x = xOf(h.home) + Math.round((hash2(s.tick + i * 977, 200 + k * 2) - 0.5) * 2 * HUNT.move[1]);
    const y = yOf(h.home) + Math.round((hash2(s.tick + i * 977, 201 + k * 2) - 0.5) * 2 * HUNT.move[1]);
    const off = (t: number): number => (xOf(t) - x) ** 2 + (yOf(t) - y) ** 2;
    const d = off(h.home);
    if (d < HUNT.move[0] ** 2 || d > HUNT.move[1] ** 2 || !woodsAt(v, x, y, (t) => trees[t]!)) continue;
    const t = tileIndex(x, y);
    if (!open(s, t) || s.herds.some((o, j) => j !== i && off(o.home) < (HUNT.apart / 2) ** 2)) continue;
    const hunted = huts.some((b) => inReach(b.x, b.y, t));
    if ((hunted && second >= 0) || nextAt(tileField(s, t, h.at), h.at) < 0) continue;
    if (!hunted) return t;
    second = t;
  }
  return second;
}

function stepDeer(s: SimState, d: Deer): void {
  const h = s.herds[d.herd]!;
  const tx = tileCentre(xOf(d.to));
  const tz = tileCentre(yOf(d.to));
  let gx = tx;
  let gz = tz;
  const here = tileIndex(tileOfMetres(d.x), tileOfMetres(d.z));
  if ((tx - d.x) ** 2 + (tz - d.z) ** 2 > (HUNT.straight * TILE) ** 2) {
    // A long way: along the herd's path to its new spot, round water, rock and buildings.
    const next = nextAt(tileField(s, h.at, here), here);
    if (next >= 0) (gx = tileCentre(xOf(next))), (gz = tileCentre(yOf(next)));
  }
  const dx = gx - d.x;
  const dz = gz - d.z;
  const len = Math.sqrt(dx * dx + dz * dz);
  const go = (s.tick < h.fled ? HUNT.runSpeed : HUNT.walkSpeed) / TICK_HZ;
  if (len <= go) {
    d.x = gx;
    d.z = gz;
    if (gx === tx && gz === tz) d.to = -1;
    return;
  }
  const x = d.x + (dx / len) * go;
  const z = d.z + (dz / len) * go;
  const t = tileIndex(tileOfMetres(x), tileOfMetres(z));
  if (t !== here && !open(s, t) && open(s, here)) {
    d.to = -1; // something stands in the way: it grazes where it is
    return;
  }
  d.x = x;
  d.z = z;
}

/** Once a tick: herds shift about at home, deer walk to their places, and at dawn the stocks grow. */
export function stepWildlife(s: SimState): void {
  if (isDawn(s.tick)) growStocks(s);
  for (let i = 0; i < s.herds.length; i++) if (s.tick >= s.herds[i]!.next) moveHerd(s, i, null);
  let gone = false;
  // 9n: what the general shot keeps a day.
  const rotten = (d: Deer): boolean => d.down > 0 && s.tick - d.down > (d.his ? HANDWORK.keeps : HUNT.rot);
  for (const d of s.deer) {
    if (d.down > 0) gone ||= rotten(d);
    else if (d.to >= 0) stepDeer(s, d);
  }
  if (gone) s.deer = s.deer.filter((d) => !rotten(d));
  if (s.catches.some((c) => s.tick - c.at > HANDWORK.keeps)) s.catches = s.catches.filter((c) => s.tick - c.at <= HANDWORK.keeps);
}

/** 9n: herds with a deer within r metres of (x, z) bolt from there, unless they're running already. */
export function spook(s: SimState, x: number, z: number, r: number): void {
  for (const d of s.deer) {
    if (d.down > 0 || s.tick < s.herds[d.herd]!.fled || (d.x - x) ** 2 + (d.z - z) ** 2 > r * r) continue;
    moveHerd(s, d.herd, { x, z });
  }
}

// ---------- the hunting hut ----------

const inReach = (x: number, y: number, t: number): boolean => {
  const half = BUILDINGS.hunter.size / 2;
  return (xOf(t) + 0.5 - x - half) ** 2 + (yOf(t) + 0.5 - y - half) ** 2 <= HUNT.reach ** 2;
};
/** The herds (indices) whose woods a hut at (x, y) reaches. */
export const herdsNear = (s: SimState, x: number, y: number): number[] => s.herds.flatMap((h, i) => (inReach(x, y, h.home) ? [i] : []));

/** Fells a deer: it lies where it stood, and the rest of its herd bolts from (x, z); over-hunted, it leaves for other woods. (9n: the general's arrow too.) */
export function killDeer(s: SimState, d: Deer, x: number, z: number): void {
  if (d.down > 0) return;
  d.down = Math.max(1, s.tick);
  d.to = -1;
  moveHerd(s, d.herd, { x, z });
  if (!overHunted(s, d.herd) || herdSize(s, d.herd) === 0) return;
  const t = otherWoods(s, d.herd);
  if (t < 0) return;
  s.herds[d.herd]!.home = t;
  sendHerd(s, d.herd, t);
  const v = valleyFor(s.seed);
  if (!s.territory || s.regions[v.regionOf[tileIndex(tileOfMetres(d.x), tileOfMetres(d.z))]!]?.revealed !== false) emit(s, 'herd', 'A herd of deer was hunted too hard: what is left of it moves to other woods.');
}

/** Takes a deer that was shot away; returns its meat (0 if somebody was quicker). */
export function dressDeer(s: SimState, id: number): number {
  const n = s.deer.length;
  s.deer = s.deer.filter((d) => d.id !== id || d.down === 0);
  return s.deer.length < n ? HUNT.meat : 0;
}

export const deerById = (s: SimState, id: number): Deer | null => s.deer.find((d) => d.id === id) ?? null;

/** 9n: on the general's shoulders, or shot by him while he's out to bring it in: no hunter's business. */
const notTheirs = (s: SimState, d: Deer): boolean => d.held === true || (d.his === true && s.general.driven);
/** The deer a hunter is after, or null once it's gone or the general has it. */
export function preyOf(s: SimState, id: number): Deer | null {
  const d = deerById(s, id);
  return d && !notTheirs(s, d) ? d : null;
}

/** What hunter `u` of hut `b` goes after: one already down, else the nearest of a herd he may take from. Or why nothing. */
export function pickPrey(s: SimState, b: Building, u: Unit): number | string {
  const herds = herdsNear(s, b.x, b.y);
  let best = -1;
  let bestD = Infinity;
  let left = 0;
  const may = new Set<number>();
  for (const i of herds) {
    const n = herdSize(s, i);
    left += n;
    if (n > (b.takeAll ? 0 : s.herds[i]!.cap * STOCK.keep)) may.add(i);
  }
  for (const d of s.deer) {
    // One already down is fetched though its herd has left the hut's woods.
    if (d.down === 0 ? !may.has(d.herd) : !herds.includes(d.herd) && !inReach(b.x, b.y, tileIndex(tileOfMetres(d.x), tileOfMetres(d.z)))) continue;
    if (notTheirs(s, d)) continue;
    if (s.units.some((v) => v !== u && v.prey === d.id)) continue;
    const dist = (d.x - u.x) ** 2 + (d.z - u.z) ** 2 - (d.down > 0 ? 1e9 : 0);
    if (dist < bestD) (bestD = dist), (best = d.id);
  }
  if (best >= 0) return best;
  if (!herds.length) return 'No deer live in reach: hunted too hard, a herd moves to other woods.';
  return left === 0 ? 'No deer are left in reach: they come back in about a year.' : may.size ? 'Others are after the last of the deer.' : 'The herd is down to half: he lets it grow.';
}

// ---------- the fishing hut ----------

/** The way a fishing hut's jetty runs, in tiles, for its quarter turn: out of the back of the model (-z at turn 0). */
export const jettyDir = (turn: number): [number, number] => ([[0, -1], [-1, 0], [0, 1], [1, 0]] as const)[turn & 3]! as [number, number];

/** The two tiles `k` rows (1 the first) out from the side of a 2×2 hut at (x, y) that the jetty leaves by. */
function row(x: number, y: number, turn: number, k: number): [number, number][] {
  const [dx, dy] = jettyDir(turn);
  if (dx) return [0, 1].map((j) => [dx > 0 ? x + 1 + k : x - k, y + j]);
  return [0, 1].map((j) => [x + j, dy > 0 ? y + 1 + k : y - k]);
}

/** The turn that puts a hut's jetty over deep water (the player's own first), or -1 if there's none at (x, y). */
export function jettyTurn(s: SimState, x: number, y: number, want = 0): number {
  const { flags } = valleyFor(s.seed);
  const wet = ([tx, ty]: [number, number]): boolean => inGrid(tx, ty) && (flags[tileIndex(tx, ty)]! & (WATER | FORD)) === WATER;
  for (let k = 0; k < 4; k++) {
    const turn = (want + k) & 3;
    if (row(x, y, turn, 1).every(wet) && row(x, y, turn, 2).every(wet)) return turn;
  }
  return -1;
}

/** The middle of a hut's jetty end, in metres: where the fisher stands (and 9n's general puts a catch in reach of him). */
export function jettyEnd(b: Pick<Building, 'x' | 'y' | 'turn'>): { x: number; z: number } {
  const [dx, dy] = jettyDir(b.turn);
  return { x: (b.x + 1 + dx * (1 + FISHING.jetty)) * TILE, z: (b.y + 1 + dy * (1 + FISHING.jetty)) * TILE };
}

const bankCache = new WeakMap<Valley, number[]>();
/** 18: every tile of dry bank a fishing hut's jetty can leave from, over deep water. The land never changes, so it's worked out once a town. */
export function bankTiles(v: Valley): number[] {
  const had = bankCache.get(v);
  if (had) return had;
  const wet = ([x, y]: [number, number]): boolean => inGrid(x, y) && (v.flags[tileIndex(x, y)]! & (WATER | FORD)) === WATER;
  const dry = ([x, y]: [number, number]): boolean => inGrid(x, y) && !(v.flags[tileIndex(x, y)]! & (WATER | FORD | CORE | STEEP | CREEK));
  const out = new Set<number>();
  for (let y = 0; y < GRID - 1; y++) for (let x = 0; x < GRID - 1; x++) {
    if (![0, 1, 2, 3].every((k) => dry([x + (k & 1), y + (k >> 1)]))) continue;
    for (let turn = 0; turn < 4; turn++) if (row(x, y, turn, 1).every(wet) && row(x, y, turn, 2).every(wet)) for (const [tx, ty] of row(x, y, turn, 0)) out.add(tileIndex(tx, ty));
  }
  const list = [...out].sort((a, b) => a - b);
  bankCache.set(v, list);
  return list;
}

/** The stock a fishing hut takes from: the water under its jetty. */
export function waterAt(s: SimState, x: number, y: number, turn: number): Water | null {
  const { of } = watersOf(valleyFor(s.seed));
  for (const k of [2, 1]) for (const [tx, ty] of row(x, y, turn, k)) if (inGrid(tx, ty) && of[tileIndex(tx, ty)]! >= 0) return s.waters[of[tileIndex(tx, ty)]!] ?? null;
  return null;
}
export const waterOf = (s: SimState, b: Building): Water | null => waterAt(s, b.x, b.y, b.turn);

/** How many fish a hut may take from its water now. */
export const mayCatch = (b: Building, w: Water): number => Math.max(0, w.fish - Math.floor(b.takeAll ? 0 : w.cap * STOCK.keep));

/** One catch: takes the fish out of the water and returns how many. */
export function catchFish(s: SimState, b: Building): number {
  const w = waterOf(s, b);
  if (!w) return 0;
  const n = Math.min((w.pond ? FISHING.pond : FISHING.river).catch, mayCatch(b, w));
  w.fish -= n;
  return n;
}

/** What the panel's bar shows: the stock a hut lives off, and what it was when nobody had touched it (null for other buildings). */
export function stockOf(s: SimState, b: Building): { now: number; cap: number } | null {
  if (b.kind === 'hunter') {
    const herds = herdsNear(s, b.x, b.y);
    return { now: herds.reduce((n, i) => n + herdSize(s, i), 0), cap: herds.reduce((n, i) => n + s.herds[i]!.cap, 0) };
  }
  if (b.kind !== 'fisher') return null;
  const w = waterOf(s, b);
  return { now: w?.fish ?? 0, cap: w?.cap ?? 0 };
}

export function setTakeAll(s: SimState, id: number, on: boolean): void {
  const b = s.buildings.find((o) => o.id === id);
  if (b && (b.kind === 'hunter' || b.kind === 'fisher')) b.takeAll = on;
}
