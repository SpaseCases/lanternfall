// Army look study: does anything a fighter carries pass through him, his clothes or his other gear?
// Every edge of one group of triangles against every triangle of another, in the posed figure.

import { add, cross, dot, mul, sub, type V3 } from '../mesh.ts';
import type { Rigged } from './skin.ts';

export interface Hit { a: string; b: string; n: number; /** Longest reach of the crossing places, metres. */ span: number; at: V3 }
const CELL = 0.05;
const key = (x: number, y: number, z: number): number => (x + 200) * 160000 + (y + 200) * 400 + (z + 200);

/** Crossings between two groups of triangles, joined by the names of the parts that meet. */
export function crossings(r: Rigged, pos: Float32Array, A: (i: number) => boolean, B: (i: number) => boolean): Hit[] {
  const v = (i: number): V3 => [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!];
  const grid = new Map<number, number[]>();
  const box = (p: V3[]): [V3, V3] => [[0, 1, 2].map((k) => Math.floor(Math.min(...p.map((q) => q[k]!)) / CELL)) as V3, [0, 1, 2].map((k) => Math.floor(Math.max(...p.map((q) => q[k]!)) / CELL)) as V3];
  const n = r.part.length;
  for (let t = 0; t < n; t++) {
    if (!B(t)) continue;
    const [lo, hi] = box([v(t * 3), v(t * 3 + 1), v(t * 3 + 2)]);
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); const l = grid.get(k); if (l) l.push(t); else grid.set(k, [t]); }
  }
  const found = new Map<string, { a: string; b: string; p: V3[] }>();
  const test = (ea: V3, eb: V3, ta: number, seen: Set<number>): void => {
    const [lo, hi] = box([ea, eb]);
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const t of grid.get(key(x, y, z)) ?? []) {
      if (seen.has(t)) continue;
      seen.add(t);
      const p = edgeTri(ea, eb, v(t * 3), v(t * 3 + 1), v(t * 3 + 2));
      if (!p) continue;
      const a = `${r.kind[ta]}/${r.part[ta]}`, b = `${r.kind[t]}/${r.part[t]}`, k = `${a}|${b}`;
      const f = found.get(k) ?? { a, b, p: [] };
      f.p.push(p);
      found.set(k, f);
    }
  };
  for (let t = 0; t < n; t++) if (A(t)) for (const [i, j] of [[0, 1], [1, 2], [2, 0]] as const) test(v(t * 3 + i), v(t * 3 + j), t, new Set());
  return [...found.values()].map(({ a, b, p }) => {
    const lo = [0, 1, 2].map((k) => Math.min(...p.map((q) => q[k]!))) as V3, hi = [0, 1, 2].map((k) => Math.max(...p.map((q) => q[k]!))) as V3;
    return { a, b, n: p.length, span: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), at: mul(add(lo, hi), 0.5) };
  }).sort((p, q) => q.span - p.span);
}
function edgeTri(p: V3, q: V3, a: V3, b: V3, c: V3): V3 | null {
  const d = sub(q, p), e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h);
  if (Math.abs(det) < 1e-14) return null;
  const s = sub(p, a), u = dot(s, h) / det;
  if (u < 0 || u > 1) return null;
  const k = cross(s, e1), w = dot(d, k) / det;
  if (w < 0 || u + w > 1) return null;
  const t = dot(e2, k) / det;
  return t < 0 || t > 1 ? null : add(p, mul(d, t));
}
