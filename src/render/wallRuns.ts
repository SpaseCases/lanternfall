// 7c round 2 (owner: "make it so either they are straight or they merge well ... Straight diagonal
// walls"): walls are drawn as straight runs, not tile by tile. The wall tiles are joined into
// chains (straight neighbours, and a diagonal one when neither tile between is taken, as
// `wallLinks`), each chain is straightened into as few lines as keep within `BEND` tiles of every
// tile it passes (so a shallow drag or a staircase reads as one straight wall), and each line is
// laid with one-metre spans stretched a little to fit it exactly. A pier stands where a line ends,
// meets others or turns sharply.
// 7m (owner: "the staggering as it goes around the corner"): gentle turns are rounded (`roundPath`),
// neighbours share their joint's height and are cut to meet there (`placePoint`).
// Render-only and pure (no THREE, no DOM): townView, the build tool's ghost and the preview tool
// all draw from it.

import { towerKindAt } from '../sim/towerKind.ts';
import { outOf, SLOTS } from '../sim/stairTower.ts';
import { TILE } from '../sim/config.ts';
import type { ModelName } from './city/buildings.ts';
import type { LineEnd, WalkLine } from './wallWalk.ts';

export interface RunTile {
  x: number;
  y: number;
  /** 'stair': the place on a stair tower's face where one wall meets it (`stairEnd`), not a tile. */
  kind: 'wall' | 'gate' | 'tower' | 'stair';
  /** Walls: 0 palisade, 1 stone. */
  grade: number;
  /** For 'stair': the wall's tile, the way out of the face, and the tower's first tile. */
  stair?: { to: [number, number]; out: [number, number]; tower: [number, number] };
}

/** 7m: where a wall joined at world slot `slot` of the stair tower at (x, y) meets its face, for the wall on tile `to`. */
export function stairEnd(x: number, y: number, slot: number, to: [number, number]): RunTile {
  const [sx, sz] = SLOTS[slot]!;
  const [ox, oz] = outOf(slot);
  return { x: x + 0.5 + (sx - ox * 0.01) / TILE, y: y + 0.5 + (sz - oz * 0.01) / TILE, kind: 'stair', grade: 1, stair: { to, out: [ox, oz], tower: [x, y] } };
}

/** One model to place: at (x, z) metres, turned `ry` (radians), stretched `sx` along its own x; `tile` is the index of the input tile it belongs to. */
export interface WallPiece {
  model: ModelName;
  x: number;
  z: number;
  ry: number;
  sx: number;
  tile: number;
  /** 7m: its height (metres, at its middle), how much it climbs from end to end, and the slant of its two end cuts (sideways shift per metre across the wall). */
  y: number;
  rise: number;
  cut0: number;
  cut1: number;
}

/** How far (tiles) a straightened line may pass from the centre of a tile it stands for. */
export const BEND = 0.75;
/** 7m: a sharper turn than this (radians) is a corner with a pier; anything gentler is rounded. */
const CORNER = (60 * Math.PI) / 180;
/** 7m: the most (metres) a rounded turn may cut inside its corner. */
const ROUND = 0.9;
/** 7m: how far a wall piece's foot reaches down below its line, so sloping ground never shows under it. */
export const SKIRT = 0.6;

type XZ = [number, number];
/** The ground's height at (x, z) metres. */
export type Ground = (x: number, z: number) => number;

/** Highest ground under a square, at its corners, edges and middle (as `footingSpan`). */
function highest(ground: Ground, x0: number, z0: number, size: number): number {
  let hi = -Infinity;
  for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) hi = Math.max(hi, ground(x0 + (size * i) / 2, z0 + (size * j) / 2));
  return hi;
}

/** The turn (radians, 0 straight on) at b on the way a, b, c. */
function turnAt(a: XZ, b: XZ, c: XZ): number {
  const [ux, uz, vx, vz] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
  return Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
}

/** A wall's middle line, read by the distance (metres) along it. */
export interface Path {
  length: number;
  closed: boolean;
  at(s: number): XZ;
  dir(s: number): XZ;
  /** The distance along it nearest to a point. */
  nearest(x: number, z: number): number;
}

/** Straight legs through `v` with an arc at every turn, as wide as the legs allow within ROUND. `closed`: the last point is the first again. */
export function roundPath(v: XZ[], closed = false): Path {
  const m = v.length - 1;
  const leg = (j: number): number => Math.hypot(v[j + 1]![0] - v[j]![0], v[j + 1]![1] - v[j]![1]);
  const way = (j: number): XZ => [(v[j + 1]![0] - v[j]![0]) / leg(j), (v[j + 1]![1] - v[j]![1]) / leg(j)];
  /** How far back from each point its arc starts. */
  const back: number[] = v.map((_, j) => {
    if (!closed && (j === 0 || j === m)) return 0;
    const [p, q] = [(j + m - 1) % m, j % m];
    const th = turnAt(v[p]!, v[q]!, v[q + 1]!);
    // A leg that ends at a pier, gate or tower stays straight for its last metre and a bit.
    const room = (l: number, end: boolean): number => (end ? Math.max(l * 0.5, l - 1.3) : l * 0.5);
    const most = Math.min(room(leg(p), !closed && p === 0), room(leg(q), !closed && q === m - 1));
    return th < 1e-6 ? 0 : Math.min(most, ROUND / Math.tan(th / 4));
  });
  interface Bit { s: number; len: number; at(d: number): XZ; dir(d: number): XZ }
  const bits: Bit[] = [];
  let s = 0;
  const add = (len: number, at: (d: number) => XZ, dir: (d: number) => XZ): void => {
    if (len < 1e-9) return;
    bits.push({ s, len, at, dir });
    s += len;
  };
  for (let j = 0; j < m; j++) {
    const [ux, uz] = way(j);
    const x0 = v[j]![0] + ux * back[j]!;
    const z0 = v[j]![1] + uz * back[j]!;
    add(leg(j) - back[j]! - back[j + 1]!, (d) => [x0 + ux * d, z0 + uz * d], () => [ux, uz]);
    const T = back[j + 1]!;
    if (T <= 0) continue;
    const [wx, wz] = way((j + 1) % m);
    const th = Math.atan2(ux * wz - uz * wx, ux * wx + uz * wz);
    const R = T / Math.tan(Math.abs(th) / 2);
    const g = Math.sign(th);
    const ax = v[j + 1]![0] - ux * T;
    const az = v[j + 1]![1] - uz * T;
    add(
      R * Math.abs(th),
      (d) => [ax + R * (Math.sin(d / R) * ux - g * (1 - Math.cos(d / R)) * uz), az + R * (Math.sin(d / R) * uz + g * (1 - Math.cos(d / R)) * ux)],
      (d) => [Math.cos(d / R) * ux - g * Math.sin(d / R) * uz, Math.cos(d / R) * uz + g * Math.sin(d / R) * ux],
    );
  }
  const length = s;
  const bitAt = (d: number): [Bit, number] => {
    const q = closed ? ((d % length) + length) % length : Math.max(0, Math.min(length, d));
    let b = bits[0]!;
    for (const c of bits) if (c.s <= q + 1e-9) b = c;
    return [b, q - b.s];
  };
  const at = (d: number): XZ => {
    const [b, e] = bitAt(d);
    return b.at(e);
  };
  return {
    length,
    closed,
    at,
    dir: (d) => {
      const [b, e] = bitAt(d);
      return b.dir(e);
    },
    nearest: (x, z) => {
      let best = 0;
      let bd = Infinity;
      for (let d = 0; d <= length + 0.125; d += 0.25) {
        const [px, pz] = at(Math.min(d, length));
        const e = (px - x) ** 2 + (pz - z) ** 2;
        if (e < bd - 1e-9) (bd = e), (best = Math.min(d, length));
      }
      return best;
    },
  };
}

/** A turn and a turn back closer together than JOG metres become one point half way between them: a one-tile step where two drags meet isn't a bend. */
const JOG = 6;
function unjog(v: XZ[], closed: boolean): XZ[] {
  const out = v.map((p): XZ => [p[0], p[1]]);
  const side = (a: XZ, b: XZ, c: XZ): number => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  for (;;) {
    const m = out.length - 1;
    // The shortest leg between two such turns (a ring keeps at least four).
    let k = -1;
    let short = JOG;
    for (let j = closed ? 0 : 1; j + 1 < out.length - (closed ? 0 : 1); j++) {
      const l = Math.hypot(out[j + 1]![0] - out[j]![0], out[j + 1]![1] - out[j]![1]);
      const before = out[j > 0 ? j - 1 : m - 1]!;
      const after = out[j + 2 <= m ? j + 2 : 1]!;
      if (l < short && side(before, out[j]!, out[j + 1]!) * side(out[j]!, out[j + 1]!, after) < 0) (short = l), (k = j);
    }
    if (k < 0 || (closed && out.length <= 5)) return out;
    const p: XZ = [(out[k]![0] + out[k + 1]![0]) / 2, (out[k]![1] + out[k + 1]![1]) / 2];
    out.splice(k, 2, p);
    // A ring's first point is also its last.
    if (closed && k === 0) out[out.length - 1] = [p[0], p[1]];
    else if (closed && k === out.length - 1) out[0] = [p[0], p[1]];
  }
}

/** Whether the town lies on a line's +z side (above 0), as its spans are turned, or behind them. */
function townSide(v: XZ[], town: XZ): number {
  let sum = 0;
  for (let j = 0; j + 1 < v.length; j++) {
    const [dx, dz] = [v[j + 1]![0] - v[j]![0], v[j + 1]![1] - v[j]![1]];
    const [tx, tz] = [town[0] - (v[j]![0] + v[j + 1]![0]) / 2, town[1] - (v[j]![1] + v[j + 1]![1]) / 2];
    sum += (dx * tz - dz * tx) / (Math.hypot(tx, tz) || 1);
  }
  return sum;
}

/** 7m: where a point of a piece's model lands (metres). The town's shader does the same sum (city/townMaterial.ts, CUT_GLSL): each end is cut to meet its neighbour, and the height runs in a straight line from end to end. */
export function placePoint(w: WallPiece, x: number, y: number, z: number): [number, number, number] {
  const lx = x * w.sx + z * (w.cut0 * (0.5 - x) + w.cut1 * (0.5 + x));
  const [c, s] = [Math.cos(w.ry), Math.sin(w.ry)];
  return [w.x + lx * c + z * s, w.y + w.rise * x + y, w.z - lx * s + z * c];
}

const STRAIGHT: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAG: [number, number][] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * Every piece that draws these wall, gate and tower tiles' walls (gates and towers draw themselves;
 * only the walls up to them come from here). `town`: where the keep stands (metres), so every span
 * turns its inside (+z) to it. `lines` takes the walls' middle lines (wallWalk.ts).
 */
export function wallPieces(tiles: RunTile[], ground: Ground = () => 0, town?: XZ, lines: WalkLine[] = []): WallPiece[] {
  const key = (x: number, y: number): number => y * 100003 + x;
  const index = new Map<number, number>();
  /** The stair towers' own tiles: no wall reaches over them. */
  const towers = new Set<number>();
  tiles.forEach((t, i) => {
    if (!t.stair) return void index.set(key(t.x, t.y), i);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) towers.add(key(t.stair.tower[0] + dx, t.stair.tower[1] + dy));
  });
  const free = (x: number, y: number): boolean => at(x, y) < 0 && !towers.has(key(x, y));
  const at = (x: number, y: number): number => index.get(key(x, y)) ?? -1;

  // Links, as wallLinks: straight neighbours, and diagonals with both tiles between them free.
  // A gate or tower links only to walls (two gates side by side are no wall between them).
  const links: number[][] = tiles.map(() => []);
  tiles.forEach((t, i) => {
    if (t.stair) {
      const j = at(...t.stair.to);
      if (j >= 0 && tiles[j]!.kind === 'wall') links[i]!.push(j), links[j]!.push(i);
      return;
    }
    const add = (j: number): void => {
      if (j < 0 || j === i) return;
      if (t.kind !== 'wall' && tiles[j]!.kind !== 'wall') return;
      links[i]!.push(j);
    };
    for (const [dx, dy] of STRAIGHT) add(at(t.x + dx, t.y + dy));
    for (const [dx, dy] of DIAG) if (free(t.x + dx, t.y) && free(t.x, t.y + dy)) add(at(t.x + dx, t.y + dy));
  });
  const fixed = (i: number): boolean => tiles[i]!.kind !== 'wall' || links[i]!.length !== 2;

  // Chains of tiles between fixed tiles; then loops with no fixed tile at all.
  const used = new Set<string>();
  const edge = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);
  const chains: { tiles: number[]; loop: boolean }[] = [];
  const walk = (from: number, next: number): number[] => {
    const out = [from];
    let prev = from;
    let cur = next;
    used.add(edge(from, next));
    while (true) {
      out.push(cur);
      if (fixed(cur) || cur === from) break;
      const nx = links[cur]!.find((j) => j !== prev && !used.has(edge(cur, j)));
      if (nx === undefined) break;
      used.add(edge(cur, nx));
      prev = cur;
      cur = nx;
    }
    return out;
  };
  tiles.forEach((_, i) => {
    if (!fixed(i)) return;
    for (const j of links[i]!) if (!used.has(edge(i, j))) chains.push({ tiles: walk(i, j), loop: false });
  });
  // Loops: start each at its corner-most tile (least x + y), so a square ring starts on a corner.
  const loopTiles = tiles.map((_, i) => i).filter((i) => !fixed(i) && links[i]!.some((j) => !used.has(edge(i, j))));
  loopTiles.sort((a, b) => tiles[a]!.x + tiles[a]!.y - (tiles[b]!.x + tiles[b]!.y) || tiles[a]!.x - tiles[b]!.x);
  for (const i of loopTiles) {
    const j = links[i]!.find((k) => !used.has(edge(i, k)));
    if (j !== undefined) chains.push({ tiles: walk(i, j), loop: true });
  }

  // Straighten each chain into lines (Douglas-Peucker, within BEND tiles).
  const pos = (i: number): [number, number] => [tiles[i]!.x, tiles[i]!.y];
  const straighten = (c: number[]): number[] => {
    if (c.length <= 2) return [0, c.length - 1];
    const [ax, ay] = pos(c[0]!);
    const [bx, by] = pos(c[c.length - 1]!);
    const len = Math.hypot(bx - ax, by - ay);
    let worst = -1;
    let far = 0;
    for (let k = 1; k < c.length - 1; k++) {
      const [px, py] = pos(c[k]!);
      const d = len > 1e-9 ? Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len : Math.hypot(px - ax, py - ay);
      if (d > far) {
        far = d;
        worst = k;
      }
    }
    if (far <= BEND) return [0, c.length - 1];
    const left = straighten(c.slice(0, worst + 1));
    const right = straighten(c.slice(worst)).map((k) => k + worst);
    return [...left, ...right.slice(1)];
  };

  // 7m: every chain as one path: straight legs with a round bend at each gentle turn, broken only
  // at a corner (which gets a pier). Spans are laid by length along the whole path, so merlons and
  // logs keep one spacing from end to end.
  const out: WallPiece[] = [];
  const mid = (i: number): [number, number] => [(tiles[i]!.x + 0.5) * TILE, (tiles[i]!.y + 0.5) * TILE];
  const turnOf = (ux: number, uz: number): number => Math.atan2(-uz, ux);
  /** Per hard point: the way its first line leaves it (a pier stands square to that). */
  const meet = new Map<number, [number, number]>();
  /** Per hard point: the ways stone walls leave it, which its pier is open to. */
  const ways = new Map<number, XZ[]>();
  const paths: { path: Path; a: number; b: number; tiles: number[] }[] = [];
  for (const ch of chains) {
    const c = ch.tiles;
    let ks: number[];
    if (ch.loop) {
      // Split a loop at the tile farthest from its start, then straighten both halves.
      let far = 1;
      const from = (k: number): number => Math.hypot(tiles[c[k]!]!.x - tiles[c[0]!]!.x, tiles[c[k]!]!.y - tiles[c[0]!]!.y);
      for (let k = 1; k < c.length - 1; k++) if (from(k) > from(far)) far = k;
      ks = [...straighten(c.slice(0, far + 1)), ...straighten(c.slice(far)).map((k) => k + far).slice(1)];
    } else ks = straighten(c);
    // Which vertices are corners: sharp as straightened, and sharp over the few tiles round them (a tight curve isn't).
    const n = c.length - 1;
    const tileAt = (k: number): [number, number] => pos(c[ch.loop ? ((k % n) + n) % n : k]!);
    const corner = (j: number): boolean => {
      const last = ks.length - 1;
      if (!ch.loop && (j === 0 || j === last)) return true;
      const k = ks[j]!;
      const prev = j === 0 ? ks[last - 1]! - n : ks[j - 1]!;
      const next = j === last ? ks[1]! + n : ks[j + 1]!;
      if (turnAt(tileAt(prev), tileAt(k), tileAt(next)) <= CORNER) return false;
      return turnAt(tileAt(Math.max(prev, k - 3)), tileAt(k), tileAt(Math.min(next, k + 3))) > CORNER;
    };
    let hard = ks.map((_, j) => corner(j));
    if (ch.loop && hard.some((h) => h) && !hard[0]) {
      // Start a loop at a corner, so its artificial start isn't one.
      const j0 = hard.findIndex((h) => h);
      const at0 = ks[j0]!;
      ks = [...ks.slice(j0, -1).map((k) => k - at0), ...ks.slice(0, j0 + 1).map((k) => k - at0 + n)];
      hard = [...hard.slice(j0, -1), ...hard.slice(0, j0 + 1)];
      c.splice(0, c.length, ...c.slice(at0, -1), ...c.slice(0, at0 + 1));
    }
    const closed = ch.loop && !hard[0];
    let from = 0;
    for (let j = 1; j < ks.length; j++) {
      if (!hard[j] && j < ks.length - 1) continue;
      const pts = unjog(ks.slice(from, j + 1).map((k) => mid(c[k]!)), closed);
      const part = c.slice(ks[from]!, ks[j]! + 1);
      if (town && townSide(pts, town) < 0) pts.reverse(), part.reverse();
      const path = roundPath(pts, closed);
      const [ta, tb] = [part[0]!, part[part.length - 1]!];
      if (path.length > 1e-6) {
        paths.push({ path, a: ta, b: tb, tiles: part });
        if (!closed) {
          const p0 = path.dir(0);
          const p1 = path.dir(path.length);
          if (!meet.has(ta)) meet.set(ta, p0);
          if (!meet.has(tb)) meet.set(tb, [-p1[0], -p1[1]]);
          const leaves = (i: number, d: XZ, next: number): void => {
            if (tiles[next]!.kind !== 'wall' || tiles[next]!.grade === 1) (ways.get(i) ?? ways.set(i, []).get(i)!).push(d);
          };
          leaves(ta, p0, part[1]!);
          leaves(tb, [-p1[0], -p1[1]], part[part.length - 2]!);
        }
      }
      from = j;
    }
  }

  // What stands at each hard point: a gate or tower (itself) or a pier.
  const pierAt = (i: number): boolean => tiles[i]!.kind === 'wall';
  const pier = (i: number, x: number, z: number, ry: number, grade: number, open: XZ[] = []): void => {
    const one: WallPiece = { model: grade === 1 ? 'wallPier' : 'palisadePier', x, z, ry, sx: 1, tile: i, y: highest(ground, x - 0.7, z - 0.7, 1.4), rise: 0, cut0: 0, cut1: 0 };
    out.push(one);
    // 7m: a stone pier's top is part of the walk: posts and parapet only where no wall comes in.
    if (grade === 1) for (const d of pierDress(ry, open)) out.push({ ...one, ...d });
  };
  for (const [i, d] of meet) if (pierAt(i)) pier(i, ...mid(i), turnOf(d[0], d[1]), tiles[i]!.grade, ways.get(i));
  // A lone wall with no neighbours: a pier.
  tiles.forEach((t, i) => {
    if (t.kind === 'wall' && !links[i]!.length) pier(i, ...mid(i), 0, t.grade);
  });

  /** How far from hard point `i` a line leaving along (ux, uz) starts its spans, and the height it starts at. */
  const endOf = (i: number, ux: number, uz: number, grade: number): { off: number; y: number; top: boolean } => {
    const t = tiles[i]!;
    const [x, z] = mid(i);
    // 7m: a stone wall stops short of its pier's middle, so its parapet leaves the corner open to walk round.
    if (t.stair) return { off: 0, y: highest(ground, t.stair.tower[0] * TILE, t.stair.tower[1] * TILE, 2 * TILE), top: true };
    if (t.kind === 'wall') return { off: grade === 1 ? PIER_OFF : 0.25, y: highest(ground, x - 0.7, z - 0.7, 1.4), top: true };
    const y = highest(ground, t.x * TILE, t.y * TILE, TILE);
    return t.kind === 'gate' ? { off: 1 / Math.max(Math.abs(ux), Math.abs(uz)), y, top: false } : { off: 0.5, y, top: true };
  };

  let serial = 0;
  for (const { path, a, b, tiles: run } of paths) {
    const walls = run.filter((i) => tiles[i]!.kind === 'wall');
    if (!walls.length) continue;
    const closed = path.closed;
    // Where along the path each wall tile stands, and stretches of one material (a stone pier where stone meets logs).
    const along = walls.map((i, k) => ({ i, s: closed && k === walls.length - 1 && i === walls[0] ? path.length : path.nearest(...mid(i)) }));
    // A ring's first tile may lie nearest its far end: that is just before its start.
    if (closed && along[0]!.s > path.length / 2) along[0]!.s -= path.length;
    const stretches: { s0: number; s1: number; grade: number; ends: [boolean, boolean] }[] = [];
    let s0 = 0;
    for (let k = 1; k <= along.length; k++) {
      const g = tiles[along[k - 1]!.i]!.grade;
      if (k < along.length && tiles[along[k]!.i]!.grade === g) continue;
      const s1 = k < along.length ? (along[k - 1]!.s + along[k]!.s) / 2 : path.length;
      stretches.push({ s0, s1, grade: g, ends: [s0 > 0, k < along.length] });
      if (k < along.length) {
        const stone = g === 1 ? along[k - 1]!.i : along[k]!.i;
        const [px, pz] = path.at(s1);
        const [ux, uz] = path.dir(s1);
        pier(stone, px, pz, turnOf(ux, uz), 1, [g === 1 ? [-ux, -uz] : [ux, uz]]);
      }
      s0 = s1;
    }
    // A closed ring of one material has no end at all; a mixed one has a pier at its start.
    const whole = closed && stretches.length === 1;
    if (closed && !whole) {
      const [px, pz] = path.at(0);
      const [ux, uz] = path.dir(0);
      const last = stretches[stretches.length - 1]!.grade === 1;
      pier(walls[0]!, px, pz, turnOf(ux, uz), 1, [...(stretches[0]!.grade === 1 ? [[ux, uz] as XZ] : []), ...(last ? [[-ux, -uz] as XZ] : [])]);
    }
    for (const st of stretches) {
      const inner = (s: number): { off: number; y: number; top: boolean } => {
        const [x, z] = path.at(s);
        return { off: PIER_OFF, y: highest(ground, x - 0.7, z - 0.7, 1.4), top: true };
      };
      const d0 = path.dir(st.s0);
      const d1 = path.dir(st.s1);
      const e0 = st.ends[0] || closed ? inner(st.s0) : endOf(a, d0[0], d0[1], st.grade);
      const e1 = st.ends[1] || closed ? inner(st.s1) : endOf(b, -d1[0], -d1[1], st.grade);
      const from = st.s0 + (whole ? 0 : e0.off);
      const use = st.s1 - st.s0 - (whole ? 0 : e0.off + e1.off);
      if (use < 0.05) continue;
      const n = Math.max(1, Math.round(use));
      const step = use / n;
      const joints: [number, number][] = [];
      const ys: number[] = [];
      for (let k = 0; k <= n; k++) {
        const s = from + k * step;
        joints.push(path.at(s));
        // The highest ground across the wall here and half way to the joints either side.
        let y = -Infinity;
        for (const q of [-0.5, 0, 0.5]) {
          const [x, z] = path.at(s + q * step);
          const [ux, uz] = path.dir(s + q * step);
          for (const w of [-0.65, 0, 0.65]) y = Math.max(y, ground(x - uz * w, z + ux * w));
        }
        ys.push(y);
      }
      if (whole) ys[n] = ys[0] = Math.max(ys[0]!, ys[n]!);
      else (ys[0] = e0.y), (ys[n] = e1.y);
      const ry = joints.slice(1).map((q, k) => turnOf(q[0] - joints[k]![0], q[1] - joints[k]![1]));
      {
        const pts = joints.map(([x, z], k): [number, number, number] => [x, ys[k]!, z]);
        const kind = (inside: boolean, i: number): LineEnd => (inside || closed || tiles[i]!.kind === 'wall' ? 'pier' : (tiles[i]!.kind as 'gate' | 'tower' | 'stair'));
        const ends: [LineEnd, LineEnd] = whole ? ['loop', 'loop'] : [kind(st.ends[0], a), kind(st.ends[1], b)];
        // On to a pier's or a small tower's middle; a body's width short of a gate.
        const reach = (e: LineEnd, s: number, y: number): [number, number, number][] => (e === 'pier' || e === 'tower' ? [[path.at(s)[0], y, path.at(s)[1]]] : []);
        const short = (e: LineEnd, i: number, j: number): void => {
          const l = Math.hypot(pts[j]![0] - pts[i]![0], pts[j]![2] - pts[i]![2]);
          if (e === 'gate' && l > 0.3) pts[i] = pts[i]!.map((v, k) => v + ((pts[j]![k]! - v) * 0.25) / l) as [number, number, number];
        };
        short(ends[0], 0, 1);
        short(ends[1], pts.length - 1, pts.length - 2);
        lines.push({ pts: [...reach(ends[0], st.s0, ys[0]!), ...pts, ...reach(ends[1], st.s1, ys[n]!)], ends, log: st.grade !== 1 });
      }
      /** The cut that lies flat against a stair tower's face. */
      const faced = (i: number, turn: number): number => {
        const o = tiles[i]!.stair?.out;
        if (!o) return 0;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        return Math.max(-1.2, Math.min(1.2, -(s * o[0] + c * o[1]) / (c * o[0] - s * o[1])));
      };
      const half = (p: number, q: number): number => Math.tan(Math.atan2(Math.sin(q - p), Math.cos(q - p)) / 2);
      for (let k = 0; k < n; k++) {
        const [x0, z0] = joints[k]!;
        const [x1, z1] = joints[k + 1]!;
        const x = (x0 + x1) / 2;
        const z = (z0 + z1) / 2;
        // The wall tile nearest this span (for its colour: unbuilt, damaged).
        let best = walls[0]!;
        let bd = Infinity;
        for (const i of walls) {
          if (tiles[i]!.grade !== st.grade) continue;
          const [tx, tz] = mid(i);
          const dd = (tx - x) ** 2 + (tz - z) ** 2;
          if (dd < bd) (bd = dd), (best = i);
        }
        // Merlons stay off the spans beside piers and towers (they carry their own).
        const d = (k + 0.5) * step;
        const nearTop = !whole && ((e0.top && d + e0.off < 1.1) || (e1.top && use - d + e1.off < 1.1));
        const vary = serial++;
        const model: ModelName = st.grade === 1 ? (nearTop ? 'wallSpanPlain' : (['wallSpanA', 'wallSpanB', 'wallSpanC'] as const)[vary % 3]!) : vary % 2 ? 'palisadeSpanB' : 'palisadeSpanA';
        out.push({
          model, x, z, ry: ry[k]!, sx: Math.hypot(x1 - x0, z1 - z0), tile: best,
          y: (ys[k]! + ys[k + 1]!) / 2,
          rise: ys[k + 1]! - ys[k]!,
          cut0: k > 0 || whole ? -half(ry[(k + n - 1) % n]!, ry[k]!) : st.ends[0] || closed ? 0 : faced(a, ry[k]!),
          cut1: k < n - 1 || whole ? half(ry[k]!, ry[(k + 1) % n]!) : st.ends[1] || closed ? 0 : faced(b, ry[k]!),
        });
      }
    }
  }
  return out;
}

/** 7m: how far from a stone pier's middle its walls start. */
const PIER_OFF = 0.8;

/** 7m: what stands on a stone pier's top (turned `ry`) that's open to the walls leaving it by `open`: a post at each corner and a parapet on each side with no wall. */
export function pierDress(ry: number, open: readonly XZ[]): { model: ModelName; ry: number }[] {
  const out: { model: ModelName; ry: number }[] = [];
  const toward = (turn: number, most: number): boolean => open.some(([x, z]) => x * Math.sin(turn) + z * Math.cos(turn) > most);
  for (let q = 0; q < 4; q++) {
    const turn = ry + (q * Math.PI) / 2;
    if (!toward(turn, 0.6)) out.push({ model: 'wallPierSide', ry: turn });
    if (!toward(turn + Math.PI / 4, 0.92)) out.push({ model: 'wallPierPost', ry: turn });
  }
  return out;
}

/** 7m: a torch or a brazier on a stone wall stands on its parapet, out of the walk: metres out from the wall's middle, and up. */
export const FIRE_OUT = { wallTorch: 0.72, brazierWall: 0.95 } as const;
export const FIRE_UP = { wallTorch: 0.45, brazierWall: 0 } as const;

/** 7m: where the drawn wall passes a wall tile: the point nearest the tile's middle, its height there, the run's turn and its climb per metre. */
export interface WallSpot { x: number; z: number; y: number; ry: number; climb: number }

/** Each tile's spot on the drawn walls (by its index in `tiles`; piers count where no span passes nearer). */
export function wallSpots(pieces: WallPiece[], tiles: RunTile[]): Map<number, WallSpot> {
  const out = new Map<number, WallSpot>();
  const near = new Map<number, number>();
  const cells = new Map<number, WallPiece[]>();
  const cell = (x: number, z: number): number => Math.floor(z / 4) * 100003 + Math.floor(x / 4);
  for (const w of pieces) {
    const k = cell(w.x, w.z);
    (cells.get(k) ?? cells.set(k, []).get(k)!).push(w);
  }
  tiles.forEach((t, i) => {
    if (t.kind !== 'wall') return;
    const [cx, cz] = [(t.x + 0.5) * TILE, (t.y + 0.5) * TILE];
    for (let dz = -4; dz <= 4; dz += 4) {
      for (let dx = -4; dx <= 4; dx += 4) {
        for (const w of cells.get(cell(cx + dx, cz + dz)) ?? []) {
          if (tiles[w.tile]!.grade !== t.grade) continue;
          const [ux, uz] = [Math.cos(w.ry), -Math.sin(w.ry)];
          const half = /Pier$/.test(w.model) ? 0 : w.sx / 2;
          const e = Math.max(-half, Math.min(half, (cx - w.x) * ux + (cz - w.z) * uz));
          const d = Math.hypot(w.x + ux * e - cx, w.z + uz * e - cz);
          if (d >= (near.get(i) ?? Infinity) - 1e-6) continue;
          near.set(i, d);
          const climb = w.rise / w.sx;
          out.set(i, { x: w.x + ux * e, z: w.z + uz * e, y: w.y + climb * e, ry: w.ry, climb });
        }
      }
    }
  });
  return out;
}

/**
 * 7c round 3: how a tower at (x, y) is drawn, from the walls and gates round it (`at` gives the
 * defence piece on a tile, if any): alone, a wooden archer tower built like a fire lookout; among
 * palisades only, a log watchtower; with any stone beside it, the square stone wall tower
 * (round 4). `ry`: a quarter turn when its walls meet it only on the diagonals, so it faces the run.
 */
export function towerLook(at: (x: number, y: number) => { kind: string; grade: number; engine?: unknown } | undefined, x: number, y: number): { model: 'towerWall' | 'towerTimber' | 'towerLookout'; ry: number } {
  const t = towerKindAt(at, x, y);
  return { model: t.kind === 'lookout' ? 'towerLookout' : t.kind === 'log' ? 'towerTimber' : 'towerWall', ry: t.diagonal ? Math.PI / 4 : 0 };
}
