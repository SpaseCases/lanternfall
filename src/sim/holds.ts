// 8c: the warlords' strongholds, worked out from the land alone (never saved): which three far camps
// they are, who holds each, whose the small camps are, and the ground plan of each one: a ring of
// stakes with openings, a hall behind the fire and a watchtower, all ground nobody can walk on while
// it stands. What has fallen is in the state (`SimState.warlords`, src/sim/warlords.ts).

import { GRID, HOLD, LORD_IDS, type LordId } from './config.ts';
import { DIR16, NO_REGION, walkable, type Land } from './landgen.ts';
import { hash2 } from './rng.ts';

export interface Hold {
  lord: LordId;
  region: number;
  /** The fire's tile (the region's heart). */
  x: number;
  y: number;
  /** Which way its front looks: 0 north, 1 east, 2 south, 3 west (toward the main building). */
  front: number;
  /** The openings: the way out of each (a unit direction) and the tile just outside it. The first is the main one. */
  gates: { dx: number; dy: number; out: number }[];
  /** Tiles with stakes across them. */
  stakes: number[];
  /** The hall's and the watchtower's corner tile and size (tiles). */
  hall: { x: number; y: number; w: number; h: number };
  tower: { x: number; y: number; size: number };
  /** Every tile nobody can stand on: the stakes, the hall and the tower. */
  solid: number[];
  /** Where its men stand, one after the other. */
  spots: number[];
}

/** (x, y) steps to the right and forward of a front, as grid steps. */
const RIGHT = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const AHEAD = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

const kept = new WeakMap<Land, { holds: Hold[]; owner: Int8Array }>();

function laid(v: Land): { holds: Hold[]; owner: Int8Array } {
  let k = kept.get(v);
  if (!k) kept.set(v, (k = lay(v)));
  return k;
}

/** The valley's strongholds, one a warlord. */
export const holdsOf = (v: Land): readonly Hold[] => laid(v).holds;

/** The stronghold in region r, or null. */
export const holdIn = (v: Land, r: number): Hold | null => holdsOf(v).find((h) => h.region === r) ?? null;

/** Whose camp region r's is (an index into holdsOf: the nearest stronghold's, or its own), or -1. */
export const campHold = (v: Land, r: number): number => laid(v).owner[r] ?? -1;

function lay(v: Land): { holds: Hold[]; owner: Int8Array } {
  const home = v.regions[0]!;
  const away = (r: number): number => dist(v.regions[r]!.hx - home.hx, v.regions[r]!.hy - home.hy);
  let far = v.regions.filter((r) => r.camp && away(r.id) >= HOLD.far).map((r) => r.id);
  if (far.length < HOLD.count) far = v.regions.filter((r) => r.camp).map((r) => r.id).sort((a, b) => away(b) - away(a) || a - b).slice(0, HOLD.count);
  // The three furthest apart (past 300 m it makes no odds); not on an ore region's seams if it can be helped.
  let pick: number[] = far.slice(0, HOLD.count);
  let best = -Infinity;
  for (let i = 0; i < far.length; i++) for (let j = i + 1; j < far.length; j++) for (let k = j + 1; k < far.length; k++) {
    const three = [far[i]!, far[j]!, far[k]!];
    const [a, b, c] = three.map((r) => v.regions[r]!) as [Land['regions'][0], Land['regions'][0], Land['regions'][0]];
    const apart = Math.min(dist(a.hx - b.hx, a.hy - b.hy), dist(a.hx - c.hx, a.hy - c.hy), dist(b.hx - c.hx, b.hy - c.hy));
    const score = Math.min(150, apart) - 30 * three.filter((r) => v.regions[r]!.kind === 'ore').length + hash2(v.seed, 980 + i * 37 + j * 7 + k) * 5;
    if (score > best) (best = score), (pick = three);
  }
  // One of the four stays away; the rest are dealt out.
  const lords = [...LORD_IDS];
  for (let i = lords.length - 1; i > 0; i--) {
    const j = Math.floor(hash2(v.seed ^ 0x5bd1e995, 971 + i * 17) * (i + 1));
    [lords[i], lords[j]] = [lords[j]!, lords[i]!];
  }
  const holds = pick.map((r, i) => plan(v, r, lords[i]!));
  const owner = new Int8Array(v.regions.length).fill(-1);
  for (const r of v.regions) {
    if (!r.camp) continue;
    let bd = Infinity;
    holds.forEach((h, i) => {
      const d = (h.x - r.hx) ** 2 + (h.y - r.hy) ** 2;
      if (d < bd) (bd = d), (owner[r.id] = i);
    });
  }
  return { holds, owner };
}

const dist = (dx: number, dy: number): number => Math.sqrt(dx * dx + dy * dy);

function plan(v: Land, r: number, lord: LordId): Hold {
  const { hx, hy } = v.regions[r]!;
  const home = v.regions[0]!;
  const tile = (x: number, y: number): number => (x < 0 || y < 0 || x >= GRID || y >= GRID ? -1 : y * GRID + x);
  const open = (x: number, y: number): boolean => {
    const t = tile(x, y);
    return t >= 0 && walkable(v, t) && v.regionOf[t] !== NO_REGION;
  };
  const dx = home.hx - hx;
  const dy = home.hy - hy;
  const front = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;

  // Three openings, the first toward the town, the others well round from it; only where a man can walk out.
  const d = dist(dx, dy) || 1;
  const clear = (g: readonly [number, number]): boolean => {
    for (let k = HOLD.ring - 1; k <= HOLD.ring + 4; k++) if (!open(Math.round(hx + g[0] * k), Math.round(hy + g[1] * k))) return false;
    return true;
  };
  const ways = DIR16.map((g) => { const n = dist(g[0], g[1]); return [g[0] / n, g[1] / n] as const; })
    .filter(clear)
    .sort((a, b) => b[0] * dx + b[1] * dy - (a[0] * dx + a[1] * dy));
  const gates: Hold['gates'] = [];
  for (const g of ways) {
    if (gates.length === 3) break;
    if (gates.some((o) => o.dx * g[0] + o.dy * g[1] > -0.2)) continue; // at least about 100 degrees apart
    gates.push({ dx: g[0], dy: g[1], out: tile(Math.round(hx + g[0] * (HOLD.ring + 3)), Math.round(hy + g[1] * (HOLD.ring + 3))) });
  }
  if (!gates.length) gates.push({ dx: dx / d, dy: dy / d, out: tile(Math.round(hx + (dx / d) * (HOLD.ring + 3)), Math.round(hy + (dy / d) * (HOLD.ring + 3))) });

  const stakes: number[] = [];
  const inside: number[] = [];
  const R = HOLD.ring;
  for (let y = -R - 1; y <= R + 1; y++) for (let x = -R - 1; x <= R + 1; x++) {
    const far = dist(x, y);
    if (far >= R + 0.5 || !open(hx + x, hy + y)) continue;
    const t = tile(hx + x, hy + y);
    if (far < R - 0.5) inside.push(t);
    else if (!gates.some((g) => g.dx * x + g.dy * y > 0 && Math.abs(g.dx * y - g.dy * x) <= HOLD.gate)) stakes.push(t);
  }
  // The hall stands across the back, the watchtower by the front corner; both square to the grid.
  const [rx, ry] = RIGHT[front]!;
  const [ax, ay] = AHEAD[front]!;
  const box = (r0: number, r1: number, a0: number, a1: number): { x: number; y: number; w: number; h: number } => {
    const xs = [r0 * rx + a0 * ax, r1 * rx + a1 * ax];
    const ys = [r0 * ry + a0 * ay, r1 * ry + a1 * ay];
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return { x: hx + x, y: hy + y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
  };
  const hall = box(-2, 2, -6, -4);
  const t2 = box(4, 5, 3, 4);
  const tower = { x: t2.x, y: t2.y, size: 2 };
  const built = new Set<number>();
  for (const b of [hall, t2]) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (tile(b.x + x, b.y + y) >= 0) built.add(tile(b.x + x, b.y + y));
  // Men stand about the yard, not on the fire, spread by a hash of the tile.
  const spots = inside.filter((t) => !built.has(t) && dist((t % GRID) - hx, Math.floor(t / GRID) - hy) >= 1.5 && dist((t % GRID) - hx, Math.floor(t / GRID) - hy) < R - 1.5)
    .sort((a, b) => hash2(a, 991) - hash2(b, 991) || a - b);
  return { lord, region: r, x: hx, y: hy, front, gates, stakes, hall, tower, solid: [...new Set([...stakes, ...built])], spots };
}
