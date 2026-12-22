// 7g: sculpting an animal in code. The body is a set of soft volumes (balls, tapered limbs, plates)
// blended into one, so a leg grows out of the flank instead of being stuck on it. One half is meshed
// (surface nets), thinned to the game's flat facets with more kept where `fine` asks (the face), and
// mirrored; the seam down the middle is exact. Model space: +Z forward, +Y up, +X the animal's left.
import { cross, dot, len, norm, sub, type V3 } from '../people/mesh.ts';

export interface Blob {
  /** The bone it moves with. */
  bone: number;
  /** Signed distance (m), below 0 inside. */
  d(p: V3): number;
  /** How far (m) it melts into what came before it. */
  melt: number;
  /** Cut out of what came before it instead of added. */
  cut?: boolean;
}
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

/** A ball squashed to radii [x, y, z], turned by `pitch` about X (radians, + = nose down). */
export function ball(bone: number, c: V3, r: V3, melt = 0.03, pitch = 0): Blob {
  const cs = Math.cos(pitch), sn = Math.sin(pitch), m = Math.min(...r);
  return {
    bone, melt,
    d: (p) => {
      const x = p[0] - c[0], y0 = p[1] - c[1], z0 = p[2] - c[2], y = y0 * cs + z0 * sn, z = -y0 * sn + z0 * cs;
      const k0 = Math.hypot(x / r[0], y / r[1], z / r[2]), k1 = Math.hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2);
      return k1 < 1e-9 ? -m : (k0 * (k0 - 1)) / k1;
    },
  };
}
/** A limb from a to b, radius ra to rb; `flat` narrows it across X (1 = round). */
export function limb(bone: number, a: V3, b: V3, ra: number, rb: number, melt = 0.02, flat = 1): Blob {
  const ab = sub(b, a), L2 = dot(ab, ab);
  return {
    bone, melt,
    d: (p) => {
      const ap = sub(p, a), t = clamp01(dot(ap, ab) / L2), q: V3 = [ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t];
      return (Math.hypot(q[0] / flat, q[1], q[2]) - (ra + (rb - ra) * t)) * Math.min(1, flat);
    },
  };
}
/** The same volume on the other side as well (as one field, so the middle melts evenly). */
export const both = (b: Blob): Blob => ({ ...b, d: (p) => b.d([Math.abs(p[0]), p[1], p[2]]) });

const melt = (a: number, b: number, k: number): number => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export type Field = (p: V3) => number;
/** All the volumes as one field. */
export const blend = (blobs: Blob[]): Field => (p) => {
  let d = 1;
  for (const b of blobs) { const e = b.d(p); d = b.cut ? -melt(-d, e, b.melt) : melt(d, e, b.melt); }
  return d;
};
/** Which bones a point of the skin follows: each volume pulls by how close it is, within `soft` metres. */
export function pull(blobs: Blob[], p: V3, soft: number): Map<number, number> {
  const near = new Map<number, number>();
  for (const b of blobs) if (!b.cut) near.set(b.bone, Math.min(near.get(b.bone) ?? 9, b.d(p)));
  const least = Math.min(...near.values()), out = new Map<number, number>();
  let sum = 0;
  for (const [b, d] of near) { const w = Math.max(0, 1 - (d - least) / soft) ** 2; if (w > 0.02) (out.set(b, w), (sum += w)); }
  for (const [b, w] of out) out.set(b, w / sum);
  return out;
}

export interface Shell { p: V3[]; t: [number, number, number][] }
/** The x >= 0 half of a field's surface, every point pulled onto it; points on the middle plane stay at x = 0. */
export function meshHalf(f: Field, lo: V3, hi: V3, step: number): Shell {
  // The grid's first layer is centred on x = 0, so its cells' points can be put exactly on the plane.
  const o: V3 = [-step / 2, lo[1], lo[2]], n = [Math.ceil((hi[0] + step / 2) / step) + 1, Math.ceil((hi[1] - lo[1]) / step) + 1, Math.ceil((hi[2] - lo[2]) / step) + 1] as const;
  const at = (i: number, j: number, k: number): number => (k * n[1] + j) * n[0] + i, v = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[at(i, j, k)] = f([Math.abs(o[0] + i * step), o[1] + j * step, o[2] + k * step]);
  const id = new Int32Array(v.length).fill(-1), P: V3[] = [], T: Shell['t'] = [];
  for (let k = 0; k + 1 < n[2]; k++) for (let j = 0; j + 1 < n[1]; j++) for (let i = 0; i + 1 < n[0]; i++) {
    let x = 0, y = 0, z = 0, c = 0;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, u = e & 1, w = (e >> 1) & 1, a = [0, 0, 0], b = [0, 0, 0];
      a[(ax + 1) % 3] = b[(ax + 1) % 3] = u; a[(ax + 2) % 3] = b[(ax + 2) % 3] = w; b[ax] = 1;
      const va = v[at(i + a[0]!, j + a[1]!, k + a[2]!)]!, vb = v[at(i + b[0]!, j + b[1]!, k + b[2]!)]!;
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      x += a[0]! + (b[0]! - a[0]!) * t; y += a[1]! + (b[1]! - a[1]!) * t; z += a[2]! + (b[2]! - a[2]!) * t; c++;
    }
    if (!c) continue;
    id[at(i, j, k)] = P.length;
    P.push([i === 0 ? 0 : o[0] + (i + x / c) * step, o[1] + (j + y / c) * step, o[2] + (k + z / c) * step]);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    flip ? T.push([a, c, b], [a, d, c]) : T.push([a, b, c], [a, c, d]);
  };
  for (let k = 0; k + 1 < n[2]; k++) for (let j = 0; j + 1 < n[1]; j++) for (let i = 0; i + 1 < n[0]; i++) {
    const s = v[at(i, j, k)]! < 0;
    if (j && k && i && s !== v[at(i + 1, j, k)]! < 0) quad(id[at(i, j - 1, k - 1)]!, id[at(i, j, k - 1)]!, id[at(i, j, k)]!, id[at(i, j - 1, k)]!, !s);
    if (i && k && s !== v[at(i, j + 1, k)]! < 0) quad(id[at(i - 1, j, k - 1)]!, id[at(i - 1, j, k)]!, id[at(i, j, k)]!, id[at(i, j, k - 1)]!, !s);
    if (i && j && s !== v[at(i, j, k + 1)]! < 0) quad(id[at(i - 1, j - 1, k)]!, id[at(i, j - 1, k)]!, id[at(i, j, k)]!, id[at(i - 1, j, k)]!, !s);
  }
  // Onto the surface itself.
  for (const p of P) for (let r = 0; r < 4; r++) {
    const g = slope(f, p, step * 0.2), d = f(p) / Math.max(0.3, len(g)), u = norm(g);
    const m = Math.max(-step * 0.5, Math.min(step * 0.5, d));
    if (p[0] !== 0) p[0] = Math.max(1e-4, p[0] - u[0] * m);
    p[1] -= u[1] * m; p[2] -= u[2] * m;
  }
  return { p: P, t: T };
}
/** The field's uphill direction at a point. */
export const slope = (f: Field, p: V3, e = 0.002): V3 => [f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])].map((x) => x / (2 * e)) as V3;

/** Thin a half shell by joining edges, cheapest first, until every edge left would move the surface by more than its share.
 *  `fine(p)` is how much detail a place keeps (1 = plain, 4 = a face); `longest(p)` the longest edge allowed there (m). */
export function thin(s: Shell, target: number, fine: (p: V3) => number, longest: (p: V3) => number): Shell {
  const P = s.p.map((p) => [...p] as V3), T = s.t.map((t) => [...t] as [number, number, number]), dead = new Uint8Array(T.length), gone = new Uint8Array(P.length);
  const Q = P.map(() => new Float64Array(10)), on: Set<number>[] = P.map(() => new Set());
  const plane = (q: Float64Array, n: V3, d: number, w: number): void => { const v = [n[0], n[1], n[2], d]; let k = 0; for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) q[k++]! += w * v[i]! * v[j]!; };
  const cost = (q: Float64Array, p: V3): number => { const v = [p[0], p[1], p[2], 1]; let k = 0, e = 0; for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) e += (i === j ? 1 : 2) * q[k++]! * v[i]! * v[j]!; return e; };
  const face = (a: V3, b: V3, c: V3): V3 => cross(sub(b, a), sub(c, a));
  T.forEach((t, i) => {
    const n = face(P[t[0]]!, P[t[1]]!, P[t[2]]!), A = len(n) / 2, u = norm(n);
    for (const v of t) { on[v]!.add(i); plane(Q[v]!, u, -dot(u, P[v]!), A * fine(P[v]!) ** 2); }
  });
  // Points on the middle plane only slide along it.
  P.forEach((p, i) => { if (p[0] === 0) plane(Q[i]!, [1, 0, 0], 0, 1); });
  const stamp = new Uint32Array(P.length);
  type Join = { a: number; b: number; e: number; p: V3; sa: number; sb: number };
  const heap: Join[] = [];
  const push = (x: Join): void => { let i = heap.push(x) - 1; while (i) { const u = (i - 1) >> 1; if (heap[u]!.e <= x.e) break; heap[i] = heap[u]!; i = u; } heap[i] = x; };
  const pop = (): Join => { const top = heap[0]!, x = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1]!.e < heap[c]!.e) c++; if (heap[c]!.e >= x.e) break; heap[i] = heap[c]!; i = c; } heap[i] = x; } return top; };
  const offer = (a: number, b: number): void => {
    const A = P[a]!, B = P[b]!, ma = A[0] === 0, mb = B[0] === 0, q = Q[a]!.map((x, i) => x + Q[b]![i]!), L = len(sub(A, B));
    let best = Infinity, at: V3 = A;
    for (const k of ma && !mb ? [0] : mb && !ma ? [1] : [0, 0.25, 0.5, 0.75, 1]) { const p: V3 = [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k], e = cost(q, p); if (e < best) (best = e), (at = p); }
    // A little for length keeps the facets even.
    const f = fine(at);
    push({ a, b, e: Math.max(0, best) + 2.5e-7 * (L * f / 0.05) ** 4, p: at, sa: stamp[a]!, sb: stamp[b]! });
  };
  T.forEach((t) => { for (const [i, j] of [[0, 1], [1, 2], [2, 0]] as const) if (t[i] < t[j] || (P[t[i]]![0] === 0 && P[t[j]]![0] === 0)) offer(t[i], t[j]); });
  let left = T.length;
  while (left > target && heap.length) {
    const { a, b, p, sa, sb } = pop();
    if (gone[a] || gone[b] || stamp[a] !== sa || stamp[b] !== sb) continue;
    const near = (v: number): Set<number> => { const o = new Set<number>(); for (const t of on[v]!) for (const x of T[t]!) if (x !== v) o.add(x); return o; };
    const na = near(a), nb = near(b), shared = [...na].filter((x) => nb.has(x)), edge = [...on[a]!].filter((t) => on[b]!.has(t));
    if (shared.length !== edge.length) continue; // would pinch the surface
    const lim = longest(p);
    let ok = true;
    for (const v of [a, b]) for (const t of on[v]!) {
      if (!ok || edge.includes(t)) continue;
      const q = T[t]!.map((x) => (x === v ? p : P[x]!)) as [V3, V3, V3], was = norm(face(...(T[t]!.map((x) => P[x]!) as [V3, V3, V3]))), m = face(...q), A2 = len(m), e = Math.max(len(sub(q[0], q[1])), len(sub(q[1], q[2])), len(sub(q[2], q[0])));
      if (dot(norm(m), was) < 0.55 || A2 < 0.16 * e * e || e > lim) ok = false;
    }
    if (!ok) continue;
    for (const t of edge) { dead[t] = 1; left--; for (const x of T[t]!) on[x]!.delete(t); }
    for (const t of on[b]!) { T[t] = T[t]!.map((x) => (x === b ? a : x)) as [number, number, number]; on[a]!.add(t); }
    on[b]!.clear();
    gone[b] = 1;
    P[a] = p;
    Q[a] = Q[a]!.map((x, i) => x + Q[b]![i]!);
    stamp[a]!++;
    for (const x of near(a)) { stamp[x]!++; }
    const again = new Set<string>();
    for (const x of [a, ...near(a)]) for (const y of near(x)) { const k = x < y ? `${x},${y}` : `${y},${x}`; if (!again.has(k)) (again.add(k), offer(Math.min(x, y), Math.max(x, y))); }
  }
  const to = new Map<number, number>(), out: Shell = { p: [], t: [] };
  T.forEach((t, i) => { if (!dead[i]) out.t.push(t.map((v) => { let k = to.get(v); if (k === undefined) (to.set(v, (k = out.p.length)), out.p.push(P[v]!)); return k; }) as [number, number, number]); });
  return out;
}
/** Both halves, joined along the middle. */
export function mirror(s: Shell): Shell {
  const p = [...s.p], other = s.p.map((q, i) => (q[0] === 0 ? i : p.push([-q[0], q[1], q[2]]) - 1));
  return { p, t: [...s.t, ...s.t.map((t) => [other[t[0]]!, other[t[2]]!, other[t[1]]!] as [number, number, number])] };
}
