// 7c round 2 (owner: "make it so either they are straight or they merge well ... Straight diagonal
// walls"): walls are drawn as straight runs, not tile by tile. The wall tiles are joined into
// chains (straight neighbours, and a diagonal one when neither tile between is taken, as
// `wallLinks`), each chain is straightened into as few lines as keep within `BEND` tiles of every
// tile it passes (so a shallow drag or a staircase reads as one straight wall), and each line is
// laid with one-metre spans stretched a little to fit it exactly. A post or pier stands where a
// line ends, meets others or turns sharply; a gentle turn is a plain mitred join.
// Render-only and pure (no THREE, no DOM): townView, the build tool's ghost and the preview tool
// all draw from it.

import { TILE } from '../sim/config.ts';
import type { ModelName } from './city/buildings.ts';

export interface RunTile {
  x: number;
  y: number;
  kind: 'wall' | 'gate' | 'tower';
  /** Walls: 0 palisade, 1 stone. */
  grade: number;
}

/** One model to place: at (x, z) metres, turned `ry` (radians), stretched `sx` along its own x; `tile` is the index of the input tile it belongs to. */
export interface WallPiece {
  model: ModelName;
  x: number;
  z: number;
  ry: number;
  sx: number;
  tile: number;
}

/** How far (tiles) a straightened line may pass from the centre of a tile it stands for. */
export const BEND = 0.75;
/** A turn up to this (radians) is a plain mitred join; past it, a post or pier. */
const SMOOTH = (35 * Math.PI) / 180;
const WALL_T = 1.3;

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

/** Every piece that draws these wall, gate and tower tiles' walls (gates and towers draw themselves; only the walls up to them come from here). */
export function wallPieces(tiles: RunTile[]): WallPiece[] {
  const key = (x: number, y: number): number => y * 100003 + x;
  const index = new Map<number, number>();
  tiles.forEach((t, i) => index.set(key(t.x, t.y), i));
  const at = (x: number, y: number): number => index.get(key(x, y)) ?? -1;

  // Links, as wallLinks: straight neighbours, and diagonals with both tiles between them free.
  // A gate or tower links only to walls (two gates side by side are no wall between them).
  const links: number[][] = tiles.map(() => []);
  tiles.forEach((t, i) => {
    const add = (j: number): void => {
      if (j < 0 || j === i) return;
      if (t.kind !== 'wall' && tiles[j]!.kind !== 'wall') return;
      links[i]!.push(j);
    };
    for (const [dx, dy] of STRAIGHT) add(at(t.x + dx, t.y + dy));
    for (const [dx, dy] of DIAG) if (at(t.x + dx, t.y) < 0 && at(t.x, t.y + dy) < 0) add(at(t.x + dx, t.y + dy));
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

  interface Line {
    a: number;
    b: number;
    tiles: number[];
  }
  const lines: Line[] = [];
  /** Per vertex tile: the directions of the lines that meet there. */
  const meet = new Map<number, [number, number][]>();
  const note = (v: number, ux: number, uz: number): void => {
    const l = meet.get(v) ?? [];
    l.push([ux, uz]);
    meet.set(v, l);
  };
  for (const ch of chains) {
    let ks: number[];
    if (ch.loop) {
      // Split a loop at the tile farthest from its start, then straighten both halves.
      const c = ch.tiles;
      let far = 1;
      for (let k = 1; k < c.length - 1; k++) {
        const d = Math.hypot(tiles[c[k]!]!.x - tiles[c[0]!]!.x, tiles[c[k]!]!.y - tiles[c[0]!]!.y);
        if (d > Math.hypot(tiles[c[far]!]!.x - tiles[c[0]!]!.x, tiles[c[far]!]!.y - tiles[c[0]!]!.y)) far = k;
      }
      const left = straighten(c.slice(0, far + 1));
      const right = straighten(c.slice(far)).map((k) => k + far);
      ks = [...left, ...right.slice(1)];
    } else ks = straighten(ch.tiles);
    for (let n = 0; n + 1 < ks.length; n++) {
      const seg = ch.tiles.slice(ks[n]!, ks[n + 1]! + 1);
      lines.push({ a: seg[0]!, b: seg[seg.length - 1]!, tiles: seg });
    }
  }
  for (const l of lines) {
    const [ax, ay] = pos(l.a);
    const [bx, by] = pos(l.b);
    const len = Math.hypot(bx - ax, by - ay) || 1;
    note(l.a, (bx - ax) / len, (by - ay) / len);
    note(l.b, (ax - bx) / len, (ay - by) / len);
  }

  // What stands at each vertex: a gate or tower (itself), a pier, a post, or a plain join.
  const out: WallPiece[] = [];
  const mid = (i: number): [number, number] => [(tiles[i]!.x + 0.5) * TILE, (tiles[i]!.y + 0.5) * TILE];
  const turnOf = (ux: number, uz: number): number => Math.atan2(-uz, ux);
  /** The turn between the two lines at a plain vertex (0 straight on), or Infinity where it isn't a plain two-line vertex. */
  const bendAt = (v: number): number => {
    const d = meet.get(v)!;
    if (tiles[v]!.kind !== 'wall' || d.length !== 2) return Infinity;
    const dot = -(d[0]![0] * d[1]![0] + d[0]![1] * d[1]![1]);
    return Math.acos(Math.max(-1, Math.min(1, dot)));
  };
  const pierAt = new Set<number>();
  for (const [v, d] of meet) {
    const t = tiles[v]!;
    if (t.kind !== 'wall') continue;
    const bend = bendAt(v);
    const [cx, cz] = mid(v);
    const stone = t.grade === 1;
    if (bend > SMOOTH) {
      pierAt.add(v);
      // Square to the first line, so a pier on a 45° run sits square to it.
      out.push({ model: stone ? 'wallPier' : 'palisadePier', x: cx, z: cz, ry: turnOf(d[0]![0], d[0]![1]), sx: 1, tile: v });
    } else if (!stone) out.push({ model: 'palisadeCore', x: cx, z: cz, ry: 0, sx: 1, tile: v });
  }
  // A lone wall with no neighbours: a pier.
  tiles.forEach((t, i) => {
    if (t.kind === 'wall' && !links[i]!.length) {
      const [cx, cz] = mid(i);
      out.push({ model: t.grade === 1 ? 'wallPier' : 'palisadePier', x: cx, z: cz, ry: 0, sx: 1, tile: i });
    }
  });

  /** How far from vertex `v` a line along (ux, uz) starts its spans (negative: past the vertex, to close a mitre). */
  const startOff = (v: number, ux: number, uz: number, stone: boolean): number => {
    const t = tiles[v]!;
    if (t.kind === 'gate') return 1 / Math.max(Math.abs(ux), Math.abs(uz)); // the gate fills its tile
    if (t.kind === 'tower') return 0.5;
    if (pierAt.has(v)) return stone ? 0.3 : 0.25;
    const bend = bendAt(v);
    if (!Number.isFinite(bend)) return 0;
    return stone ? -(WALL_T / 2 + 0.08) * Math.tan(bend / 2) : 0.15;
  };

  let serial = 0;
  for (const l of lines) {
    // A line takes its material from its walls (a stone line only when they all are).
    const walls = l.tiles.filter((i) => tiles[i]!.kind === 'wall');
    if (!walls.length) continue;
    const stone = walls.every((i) => tiles[i]!.grade === 1);
    const [ax, az] = mid(l.a);
    const [bx, bz] = mid(l.b);
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    const ux = (bx - ax) / L;
    const uz = (bz - az) / L;
    const s0 = startOff(l.a, ux, uz, stone);
    const s1 = startOff(l.b, -ux, -uz, stone);
    const use = L - s0 - s1;
    if (use < 0.05) continue;
    const n = Math.max(1, Math.round(use));
    const step = use / n;
    const ry = turnOf(ux, uz);
    // Merlons stay off the spans beside piers and towers (they carry their own).
    const nearTop = (d: number): boolean => (d < 0.95 && (pierAt.has(l.a) || tiles[l.a]!.kind === 'tower')) || (L - d < 0.95 && (pierAt.has(l.b) || tiles[l.b]!.kind === 'tower'));
    for (let k = 0; k < n; k++) {
      const d = s0 + (k + 0.5) * step;
      const x = ax + ux * d;
      const z = az + uz * d;
      // The wall tile nearest this span (for its colour: unbuilt, damaged).
      let best = walls[0]!;
      let bd = Infinity;
      for (const i of walls) {
        const [tx, tz] = mid(i);
        const dd = (tx - x) ** 2 + (tz - z) ** 2;
        if (dd < bd) {
          bd = dd;
          best = i;
        }
      }
      const vary = serial++;
      const model: ModelName = stone ? (nearTop(d) ? 'wallSpanPlain' : (['wallSpanA', 'wallSpanB', 'wallSpanC'] as const)[vary % 3]!) : vary % 2 ? 'palisadeSpanB' : 'palisadeSpanA';
      out.push({ model, x, z, ry, sx: step, tile: best });
    }
  }
  return out;
}

/**
 * 7c round 3: how a tower at (x, y) is drawn, from the walls and gates round it (`at` gives the
 * defence piece on a tile, if any): alone, a wooden archer tower built like a fire lookout; among
 * palisades only, a log watchtower; with any stone beside it, the square stone wall tower
 * (round 4). `ry`: a quarter turn when its walls meet it only on the diagonals, so it faces the run.
 */
export function towerLook(at: (x: number, y: number) => { kind: string; grade: number } | undefined, x: number, y: number): { model: 'towerWall' | 'towerTimber' | 'towerLookout'; ry: number } {
  let logs = 0;
  let stones = 0;
  let straight = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const n = at(x + dx, y + dy);
      if (!n || (n.kind !== 'wall' && n.kind !== 'gate')) continue;
      n.grade === 1 ? stones++ : logs++;
      if (!dx || !dy) straight++;
    }
  }
  const ry = logs + stones > 0 && straight === 0 ? Math.PI / 4 : 0;
  return { model: logs + stones === 0 ? 'towerLookout' : stones === 0 ? 'towerTimber' : 'towerWall', ry };
}
