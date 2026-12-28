// 9f: caravans. One comes out of the wild every couple of days and rolls down the road to the trading
// post, stays a while and goes back. While it's there the town buys and sells by the lot, by hand or by
// standing orders. A band of raiders near it robs it, unless a soldier or the general is by.

import { DAY_TICKS, GRID, TICK_HZ, TILE, TRADABLES, TRADE, PRICES, type Tradable } from './config.ts';
import { distAt, footprint, nextAt, tileField, UNREACHABLE, villagerField, walkableNear, type FlowField } from './field.ts';
import { GOOD_WORD } from './larder.ts';
import { withBonus } from './noble.ts';
import { buyPrice, lotOf, pushPrice, sellPrice } from './prices.ts';
import { hash2 } from './rng.ts';
import { emit } from './state.ts';
import { capacity } from './stores.ts';
import type { Building, Caravan, SimState, TradeOrder } from './types.ts';
import { valleyOf } from './territory.ts';

export const postOf = (s: SimState): Building | null => s.buildings.find((b) => b.kind === 'tradepost' && b.work === 0) ?? null;

const known = (g: unknown): g is Tradable => TRADABLES.includes(g as Tradable);

/** The caravan standing at the post, or null. */
export const caravanHere = (s: SimState): Caravan | null => (s.trade.caravan?.state === 'here' ? s.trade.caravan : null);

/** Why the town can't buy (way 1) or sell (-1) one lot now, or null. */
export function tradeProblem(s: SimState, g: Tradable, way: 1 | -1): string | null {
  const c = caravanHere(s);
  if (!c) return 'No caravan is here.';
  const lot = lotOf(g);
  if (way > 0) {
    if ((c.stock[g] ?? 0) < lot) return 'They have no more.';
    if (s.gold < buyPrice(s, g)) return 'Not enough gold.';
    if (s[g] + lot > capacity(s, g)) return 'No room in the stores.';
  } else {
    if (s[g] < lot) return `You need ${lot} to sell.`;
    if (sellPrice(s, g) < 1) return 'It is worth nothing now.';
    if (c.purse < sellPrice(s, g)) return 'Their purse is empty.';
  }
  return null;
}

/** One lot changes hands. */
function tradeOne(s: SimState, g: Tradable, way: 1 | -1): boolean {
  if (tradeProblem(s, g, way)) return false;
  const c = s.trade.caravan!;
  const lot = lotOf(g);
  const gold = way > 0 ? buyPrice(s, g) : sellPrice(s, g);
  s[g] += way * lot;
  c.stock[g] = (c.stock[g] ?? 0) - way * lot;
  // 9j: a merchant house gets more than the caravan pays.
  const got = way > 0 ? -gold : withBonus(s, 'gold', gold);
  s.gold += got;
  c.purse += way * gold;
  if (way > 0) s.stats.trade.spent += gold;
  else s.stats.trade.earned += got;
  pushPrice(s, g, way);
  return true;
}

/** The 'trade' command. Returns how many lots changed hands. */
export function tradeLots(s: SimState, g: Tradable, lots: number): number {
  if (!known(g)) return 0;
  const way = lots > 0 ? 1 : -1;
  let n = 0;
  while (n < Math.min(100, Math.abs(lots)) && tradeOne(s, g, way)) n++;
  if (n === 0 && lots !== 0) emit(s, 'denied', tradeProblem(s, g, way) ?? '');
  return n;
}

/** The 'tradeOrder' command. Selling starts at least a lot above where buying stops, so an order never feeds itself. */
export function setOrder(s: SimState, g: Tradable, above: number | null, below: number | null): void {
  if (!known(g)) return;
  const whole = (n: number | null): number | null => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(9999, Math.floor(n))) : null);
  const lo = whole(below) || null;
  let hi = whole(above);
  if (hi !== null && lo !== null) hi = Math.max(hi, lo + lotOf(g));
  const at = s.trade.orders.findIndex((o) => o.good === g);
  if (hi === null && lo === null) {
    if (at >= 0) s.trade.orders.splice(at, 1);
    return;
  }
  const order: TradeOrder = { good: g, above: hi, below: lo };
  if (at >= 0) s.trade.orders[at] = order;
  else s.trade.orders.push(order);
}

/** A caravan has come in: the standing orders, sales first so there's gold to buy with. Returns what was done, for the message. */
function runOrders(s: SimState): string {
  const say = (word: string, way: 1 | -1, wants: (o: TradeOrder) => boolean): string => {
    const done: string[] = [];
    for (const o of s.trade.orders) {
      let n = 0;
      while (n < 200 && wants(o) && tradeOne(s, o.good, way)) n++;
      if (n) done.push(`${n * lotOf(o.good)} ${GOOD_WORD[o.good]}`);
    }
    return done.length ? ` Your orders ${word} ${done.join(', ')}.` : '';
  };
  return say('sold', -1, (o) => o.above !== null && s[o.good] - lotOf(o.good) >= o.above) + say('bought', 1, (o) => o.below !== null && s[o.good] < o.below);
}

/** What the next caravan carries: food always, what the town has orders to buy, and a few other goods. */
function load(s: SimState, visit: number): Caravan['stock'] {
  const dice = (g: Tradable, k: number): number => hash2(s.seed + visit * 131 + k, TRADABLES.indexOf(g) + 7919);
  const goods = new Set<Tradable>([...TRADE.always, ...s.trade.orders.filter((o) => o.below !== null).map((o) => o.good)]);
  const rest = TRADABLES.filter((g) => !goods.has(g)).sort((a, b) => dice(a, 1) - dice(b, 1) || (a < b ? -1 : 1));
  for (const g of rest.slice(0, TRADE.others)) goods.add(g);
  const size = townSize(s);
  const stock: Caravan['stock'] = {};
  for (const g of goods) {
    const [price, lot] = PRICES.goods[g];
    stock[g] = lot * Math.max(1, Math.round(((TRADE.worth * size) / (price * lot)) * (0.7 + 0.6 * dice(g, 2))));
  }
  return stock;
}

const folk = (s: SimState): number => s.units.reduce((n, u) => n + (u.kind === 'villager' ? 1 : 0), 0);
const townSize = (s: SimState): number => Math.min(TRADE.big, 1 + folk(s) / TRADE.folk);

/** The tiles from `from` down a field to its goal, or null if there's no way. */
function follow(f: FlowField, from: number): number[] | null {
  if (distAt(f, from) >= UNREACHABLE) return null;
  const path = [from];
  for (let i = 0; i < GRID * 6 && distAt(f, path[path.length - 1]!) > 0; i++) {
    const n = nextAt(f, path[path.length - 1]!);
    if (n < 0) return null;
    path.push(n);
  }
  return path;
}

/** The way from a tile to the post's side. */
function wayIn(s: SimState, post: Building, from: number): number[] | null {
  const path = follow(villagerField(s, post, from), from);
  if (!path) return null;
  const own = new Set(footprint(post));
  while (path.length > 1 && own.has(path[path.length - 1]!)) path.pop();
  return path;
}

/** The caravans' road: from the nearest edge of the wild with a way to the post, its last TRADE.out tiles. */
export function caravanRoad(s: SimState, post: Building): number[] | null {
  const edge = s.territory ? valleyOf(s).wildEdge : [post.x, (GRID - 1) * GRID + post.x, post.y * GRID, post.y * GRID + GRID - 1];
  const far = (t: number): number => (t % GRID - post.x) ** 2 + (Math.floor(t / GRID) - post.y) ** 2;
  const tried: number[] = [];
  for (const t of [...edge].sort((a, b) => far(a) - far(b) || a - b)) {
    // One try for each stretch of the edge.
    if (tried.some((o) => Math.abs((o % GRID) - (t % GRID)) + Math.abs(Math.floor(o / GRID) - Math.floor(t / GRID)) < 40)) continue;
    tried.push(t);
    const path = wayIn(s, post, walkableNear(s, t));
    if (path) return path.slice(Math.max(0, path.length - 1 - TRADE.out));
    if (tried.length >= 6) break;
  }
  return null;
}

/** Can the caravan roll onto tile t: 'go', 'wait' for a shut gate, or 'blocked'? */
function ahead(s: SimState, t: number): 'go' | 'wait' | 'blocked' {
  const id = s.grid[t]!;
  if (!id) return 'go';
  const b = s.buildings.find((o) => o.id === id);
  if (!b || b.kind === 'lamp') return 'go';
  return b.kind !== 'gate' ? 'blocked' : b.open ? 'go' : 'wait';
}

/** Rolls it one tick along its road. True once it's at the end. */
function roll(s: SimState, c: Caravan, goal: Building | null): boolean {
  let left = TRADE.speed / TICK_HZ;
  while (left > 0) {
    const i = Math.floor(c.at);
    if (i >= c.path.length - 1) return true;
    const a = c.path[i]!;
    const b = c.path[i + 1]!;
    if (c.at === i) {
      const way = ahead(s, b);
      if (way === 'wait') return false;
      if (way === 'blocked') {
        // Something was built across the road: another way, looked for twice a second.
        if (s.tick % (TICK_HZ / 2) !== 0) return false;
        const end = c.path[c.path.length - 1]!;
        const path = goal ? wayIn(s, goal, a) : follow(tileField(s, end, a), a);
        if (!path) return false;
        c.path = path;
        c.at = 0;
        if (path.length < 2) return true;
        if (ahead(s, path[1]!) !== 'go') return false;
        continue;
      }
    }
    const dx = (b % GRID) - (a % GRID);
    const dz = Math.floor(b / GRID) - Math.floor(a / GRID);
    const len = Math.hypot(dx, dz) * TILE;
    const go = Math.min(left, (i + 1 - c.at) * len);
    left -= go;
    c.at = go >= (i + 1 - c.at) * len - 1e-9 ? i + 1 : c.at + go / len;
    const f = c.at - i;
    c.x = ((a % GRID) + 0.5 + dx * f) * TILE;
    c.z = (Math.floor(a / GRID) + 0.5 + dz * f) * TILE;
    c.fx = (dx * TILE) / len;
    c.fz = (dz * TILE) / len;
    if (go <= 0) break;
  }
  return c.at >= c.path.length - 1;
}

/** Turns it round for home, the way it came. */
function turnBack(s: SimState, c: Caravan): void {
  c.path = c.path.slice(0, Math.ceil(c.at) + 1).reverse();
  c.at = Math.ceil(c.at) - c.at;
  c.state = 'leaving';
  c.until = s.tick + DAY_TICKS;
}

/** Is a man of a raiding band at the wagon, with nobody to stand by it? */
function robbers(s: SimState, c: Caravan): boolean {
  const near = (x: number, z: number, r: number): boolean => (x - c.x) ** 2 + (z - c.z) ** 2 < r * r;
  let foe = false;
  for (const u of s.units) {
    if (u.hp <= 0) continue;
    if ((u.kind === 'soldier' || u.kind === 'general') && near(u.x, u.z, TRADE.guard)) return false;
    if (u.kind === 'raider' && u.raid >= 0 && near(u.x, u.z, TRADE.reach)) foe = true;
  }
  return foe;
}

function setOut(s: SimState, post: Building): void {
  const t = s.trade;
  const path = caravanRoad(s, post);
  if (!path) {
    post.note = 'No caravan can get here: leave a way in from the wild.';
    t.next = s.tick + Math.round(DAY_TICKS / 4);
    return;
  }
  post.note = '';
  const [a, b] = [path[0]!, path[1] ?? path[0]!];
  const dx = (b % GRID) - (a % GRID);
  const dz = Math.floor(b / GRID) - Math.floor(a / GRID);
  const len = Math.hypot(dx, dz) || 1;
  t.visits++;
  t.next = s.tick + TRADE.every;
  t.caravan = {
    path, at: 0, x: ((a % GRID) + 0.5) * TILE, z: (Math.floor(a / GRID) + 0.5) * TILE, fx: dx / len, fz: dx || dz ? dz / len : 1,
    state: 'coming', until: s.tick + DAY_TICKS, stock: load(s, t.visits), purse: Math.round(TRADE.purse + TRADE.each * folk(s)),
  };
}

/** Once a tick: the next caravan sets out, and the one on the road comes, waits, goes or is robbed. */
export function stepTrade(s: SimState): void {
  const t = s.trade;
  const post = postOf(s);
  if (!post) t.next = -1;
  else if (t.next < 0) t.next = s.tick + TRADE.first;
  else if (!t.caravan && s.tick >= t.next) setOut(s, post);
  const c = t.caravan;
  if (!c) return;
  if (s.tick % TRADE.look === 0 && s.raids.some((r) => !r.done) && robbers(s, c)) {
    t.caravan = null;
    s.stats.trade.robbed++;
    if (post) t.next = s.tick + TRADE.every * TRADE.scared;
    emit(s, 'caravanLost', 'Raiders have robbed the caravan! The next one will be a long time coming.', c);
    return;
  }
  if (c.state === 'here') {
    if (post && s.tick < c.until) return;
    turnBack(s, c);
    return;
  }
  const there = roll(s, c, c.state === 'coming' ? post : null);
  if (c.state === 'coming') {
    if (there && post) {
      c.state = 'here';
      c.until = s.tick + TRADE.stays;
      s.stats.trade.came++;
      emit(s, 'caravan', `A caravan is at the trading post.${runOrders(s)}`, post);
    } else if (!post || s.tick >= c.until) turnBack(s, c); // the post is gone, or the gates stayed shut
  } else if (there || s.tick >= c.until) t.caravan = null;
}
