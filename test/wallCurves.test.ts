// 7m (owner: "the clipping in the slightly curved walls is an issue ... the staggering as it goes
// around the corner"): curved walls of several sizes, on flat, sloping and bumpy ground, in both
// materials. Neighbouring spans must meet (no step, gap or overlap at a joint), turn a little at a
// time, stay near their tiles, and only ends and real corners get a pier.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { TILE } from '../src/sim/config.ts';
import { lineTiles } from '../src/sim/grid.ts';
import { pieceMatrix, slid } from '../src/render/city/wallCut.ts';
import { type Ground, placePoint, type RunTile, type WallPiece, wallPieces } from '../src/render/wallRuns.ts';

const M = 100;
const SPAN = /^(wall|palisade)Span/;
const GROUNDS: Record<string, Ground> = {
  flat: () => 0,
  slope: (x, z) => 0.12 * x + 0.05 * z,
  bumps: (x, z) => 0.5 * Math.sin(x / 7) + 0.4 * Math.cos(z / 5),
};

type T = [number, number];
/** Tiles of a wall dragged from point to point, each once. */
function drags(pts: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i + 1 < pts.length; i++) for (const t of lineTiles(...pts[i]!, ...pts[i + 1]!)) if (!out.some((q) => q[0] === t[0] && q[1] === t[1])) out.push([t[0], t[1]]);
  return out;
}
const arc = (r: number, deg: number, n: number, from = 0): T[] => Array.from({ length: n + 1 }, (_, i) => [Math.round(M + r * Math.cos(((from + (deg * i) / n) * Math.PI) / 180)), Math.round(M + r * Math.sin(((from + (deg * i) / n) * Math.PI) / 180))]);
const run = (t: T[], grade: number): RunTile[] => t.map(([x, y]) => ({ x, y, kind: 'wall', grade }));

/** The spans in the order they were laid, and what's wrong at each joint between two that should meet. */
export function joints(pieces: WallPiece[]): { gap: number; turn: number }[] {
  const spans = pieces.filter((p) => SPAN.test(p.model));
  const out: { gap: number; turn: number }[] = [];
  const end = (p: WallPiece, x: number, z: number): [number, number, number] => placePoint(p, x, 0, z);
  const d = (a: number[], b: number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  const pair = (a: WallPiece, b: WallPiece): void => {
    if (d(end(a, 0.5, 0), end(b, -0.5, 0)) > 0.4) return; // a pier, gate or tower between them
    out.push({ gap: Math.max(...[-0.65, 0, 0.65].map((z) => d(end(a, 0.5, z), end(b, -0.5, z)))), turn: Math.abs(Math.atan2(Math.sin(b.ry - a.ry), Math.cos(b.ry - a.ry))) });
  };
  for (let i = 0; i + 1 < spans.length; i++) pair(spans[i]!, spans[i + 1]!);
  if (spans.length > 2) pair(spans[spans.length - 1]!, spans[0]!);
  return out;
}

const deg = (r: number): number => (r * 180) / Math.PI;
function check(name: string, pieces: WallPiece[], tiles: T[], piers: number, most = 11): void {
  const js = joints(pieces);
  assert.ok(js.length > 2, `${name}: no joints`);
  const gap = Math.max(...js.map((j) => j.gap));
  assert.ok(gap < 0.01, `${name}: a joint is ${(gap * 100).toFixed(1)} cm off`);
  const turn = deg(Math.max(...js.map((j) => j.turn)));
  assert.ok(turn < most, `${name}: ${turn.toFixed(0)}° at one joint`);
  assert.equal(pieces.filter((p) => /Pier$/.test(p.model)).length, piers, `${name}: piers`);
  const spans = pieces.filter((p) => SPAN.test(p.model));
  for (const p of spans) assert.ok(p.sx > 0.66 && p.sx < 1.34, `${name}: a span ${p.sx.toFixed(2)} m long`);
  const far = Math.max(...tiles.map(([x, y]) => Math.min(...pieces.map((p) => Math.hypot(p.x - (x + 0.5) * TILE, p.z - (y + 0.5) * TILE)))));
  assert.ok(far < 1.75, `${name}: the wall is drawn ${far.toFixed(2)} m from a tile`);
}

for (const [ground, g] of Object.entries(GROUNDS)) {
  test(`curved walls run smoothly on ${ground} ground`, () => {
    for (const grade of [0, 1]) {
      for (const r of [5, 7, 10, 14, 20, 30]) {
        for (const from of [0, 30, 45]) {
          const t = drags(arc(r, 180, Math.max(6, r), from));
          check(`half circle of ${r} from ${from}°, grade ${grade}`, wallPieces(run(t, grade), g), t, 2, r < 7 ? 16 : 11);
        }
        const ring = drags(arc(r, 360, Math.max(12, r * 2)));
        check(`circle of ${r}, grade ${grade}`, wallPieces(run(ring, grade), g), ring, 0, r < 7 ? 16 : 11);
      }
      // Two long drags that turn a little: the "slightly curved wall".
      for (const d of [8, 15, 25, 35, 45]) {
        const a = (d * Math.PI) / 180;
        const t = drags([[M - 12, M], [M, M], [Math.round(M + 12 * Math.cos(a)), Math.round(M + 12 * Math.sin(a))]]);
        check(`a ${d}° turn, grade ${grade}`, wallPieces(run(t, grade), g), t, 2);
      }
    }
  });
}

test('a square corner still has its pier, a ring of two materials has one at each change, and ends meet a gate and a tower at their own height', () => {
  const g = GROUNDS.slope!;
  const corner = drags([[M, M], [M + 8, M], [M + 8, M + 8]]);
  assert.equal(wallPieces(run(corner, 1), g).filter((p) => p.model === 'wallPier').length, 3);
  const line = drags([[M, M], [M + 12, M]]);
  const half = line.map(([x, y], i): RunTile => ({ x, y, kind: 'wall', grade: i < 6 ? 1 : 0 }));
  const mixed = wallPieces(half, g);
  assert.ok(mixed.some((p) => /^wallSpan/.test(p.model)) && mixed.some((p) => /^palisadeSpan/.test(p.model)), 'each part keeps its own material');
  assert.equal(mixed.filter((p) => p.model === 'wallPier').length, 2, 'an end and the change');
  const tiles = run(line, 1);
  tiles[6] = { ...tiles[6]!, kind: 'gate' };
  tiles[12] = { ...tiles[12]!, kind: 'tower' };
  const pieces = wallPieces(tiles, g).filter((p) => SPAN.test(p.model));
  const top = (t: RunTile): number => Math.max(...[0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => g((t.x + i / 2) * TILE, (t.y + j / 2) * TILE))));
  for (const t of [tiles[6]!, tiles[12]!]) {
    const near = pieces.flatMap((p) => [placePoint(p, -0.5, 0, 0), placePoint(p, 0.5, 0, 0)]).sort((a, b) => Math.hypot(a[0] - (t.x + 0.5) * TILE, a[2] - (t.y + 0.5) * TILE) - Math.hypot(b[0] - (t.x + 0.5) * TILE, b[2] - (t.y + 0.5) * TILE))[0]!;
    assert.ok(Math.abs(near[1] - top(t)) < 0.01, `${t.kind}: the wall meets it ${(near[1] - top(t)).toFixed(2)} m off its foot`);
  }
});

test('the shader\'s cut, the tools\' cut and placePoint put a point in the same place', () => {
  const t = drags(arc(7, 180, 7));
  for (const w of wallPieces(run(t, 1), GROUNDS.bumps).filter((p) => SPAN.test(p.model))) {
    const m = pieceMatrix(w);
    for (const [x, y, z] of [[-0.5, 0, 0.65], [0.5, 2.7, -0.65], [0.2, 1, 0.4]] as const) {
      const q = new THREE.Vector3().fromBufferAttribute(slid(new THREE.BufferAttribute(new Float32Array([x, y, z]), 3), w.cut0, w.cut1, m), 0).applyMatrix4(m);
      const p = placePoint(w, x, y, z);
      assert.ok(Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) < 1e-4);
    }
  }
});
