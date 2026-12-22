// 7g: the reins. Two leathers from the bit's rings to the rein hand, solved as ropes at every moment:
// they hang by their own length, and lie on the neck, mane or saddle instead of passing through.

import { add, cross, dot, len, mad, mul, norm, sub, type Soup, type V3 } from '../mesh.ts';

/** Barycentric place of the point of a triangle nearest `p`. */
export function closest(p: V3, a: V3, b: V3, c: V3): V3 {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return [0, 1 - w, w]; }
  const k = 1 / (va + vb + vc);
  return [1 - (vb + vc) * k, vb * k, vc * k];
}

/** Triangles a rope may not enter, in cells. */
export class Solid {
  private cells = new Map<number, number[]>();
  private p: Float32Array;
  private n: V3[] = [];
  private static C = 0.06;
  private static key = (x: number, y: number, z: number): number => (x + 100) * 40000 + (y + 100) * 200 + (z + 100);
  constructor(soups: Soup[], keep: (lo: V3, hi: V3) => boolean) {
    const o: number[] = [];
    for (const s of soups) for (let t = 0; t < s.pos.length; t += 9) {
      const v = [0, 3, 6].map((k): V3 => [s.pos[t + k]!, s.pos[t + k + 1]!, s.pos[t + k + 2]!]) as [V3, V3, V3];
      const lo = [0, 1, 2].map((k) => Math.min(v[0][k]!, v[1][k]!, v[2][k]!)) as V3, hi = [0, 1, 2].map((k) => Math.max(v[0][k]!, v[1][k]!, v[2][k]!)) as V3;
      if (!keep(lo, hi)) continue;
      let n = cross(sub(v[1], v[0]), sub(v[2], v[0]));
      if (len(n) < 1e-12) continue;
      n = norm(n);
      if (dot(n, [s.nor[t]!, s.nor[t + 1]!, s.nor[t + 2]!]) < 0) n = mul(n, -1);
      const id = this.n.length, C = Solid.C;
      this.n.push(n);
      o.push(...v[0], ...v[1], ...v[2]);
      for (let x = Math.floor(lo[0] / C) - 1; x <= Math.floor(hi[0] / C) + 1; x++) for (let y = Math.floor(lo[1] / C) - 1; y <= Math.floor(hi[1] / C) + 1; y++) for (let z = Math.floor(lo[2] / C) - 1; z <= Math.floor(hi[2] / C) + 1; z++) { const k = Solid.key(x, y, z), l = this.cells.get(k); if (l) l.push(id); else this.cells.set(k, [id]); }
    }
    this.p = Float32Array.from(o);
  }
  /** Height over the nearest face within a cell's reach, and that face's side. */
  over(q: V3): { d: number; n: V3; /** 1: square over the face; near 0: out past an open edge. */ square: number } | null {
    const C = Solid.C, l = this.cells.get(Solid.key(Math.floor(q[0] / C), Math.floor(q[1] / C), Math.floor(q[2] / C)));
    if (!l) return null;
    let best = 1e9, d = 0, n: V3 = [0, 1, 0];
    for (const t of l) {
      const v = [0, 3, 6].map((k): V3 => [this.p[t * 9 + k]!, this.p[t * 9 + k + 1]!, this.p[t * 9 + k + 2]!]) as [V3, V3, V3], u = closest(q, ...v);
      const at = add(add(mul(v[0], u[0]), mul(v[1], u[1])), mul(v[2], u[2])), g = sub(q, at), e = dot(g, g);
      // On an edge two faces are as near: the one it stands more squarely over decides the side.
      const s = dot(g, this.n[t]!);
      if (e < best - 1e-9 || (e < best + 1e-9 && Math.abs(s) > Math.abs(d))) (best = Math.min(best, e)), (d = s), (n = this.n[t]!);
    }
    const far = Math.sqrt(best);
    return { d: far * (d < 0 ? -1 : 1), n, square: far < 5e-4 ? 1 : Math.abs(d) / far };
  }
}

export const REIN = { n: 24, w: 0.015, th: 0.0032, clear: 0.011 };
/** One rein from `a` (the ring) to `b` (the fist), `L` long. `from`: where it lay a moment ago; `floor`: the lowest it may lie;
 *  `turns`: from where it lay a moment ago it has little left to do. */
export function rope(a: V3, b: V3, L: number, solid: Solid, from?: V3[], floor = -9, turns = from ? 50 : 160): V3[] {
  const n = REIN.n, seg = Math.max(L, len(sub(b, a)) * 1.003) / n;
  let p: V3[] = from && from.length === n + 1 ? from.map((v) => [...v] as V3) : Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return add(mad(mul(a, 1 - t), b, t), [0, 0.1 * Math.sin(t * Math.PI), 0]); });
  // Let go, the end is only drawn that way: it goes as far as the leather lets it.
  const loose = floor > -9;
  p[0] = a; p[n] = loose && from ? add(mul(p[n]!, 0.6), mul(b, 0.4)) : b;
  const push = (v: V3, i: number): V3 => {
    // Free by the ring and by the fist, which it leaves from (let go, only by the ring).
    const c = REIN.clear * Math.min(1, i / 2, loose ? 1 : (n - i) / 2), h = solid.over(v);
    const o = h && h.d < c && h.d > -0.09 ? mad(v, h.n, c - h.d) : v;
    return o[1] < floor ? [o[0], floor, o[2]] : o;
  };
  for (let it = 0; it < turns; it++) {
    const g = 0.0022 * (1 - it / turns) + 0.0002;
    for (let i = 1; i < n; i++) p[i] = add(p[i]!, [0, -g, 0]);
    for (let k = 0; k < 6; k++) {
      for (let j = 0; j < n; j++) {
        const i = k % 2 ? n - 1 - j : j, d = sub(p[i + 1]!, p[i]!), l = len(d) || 1e-6, e = (l - seg) / l;
        if (e < 0 && it > 20) continue; // a leather can fold up, not push
        const x = i === 0 ? 0 : i === n - 1 && !loose ? 1 : 0.5;
        p[i] = mad(p[i]!, d, e * x);
        p[i + 1] = mad(p[i + 1]!, d, -e * (1 - x));
      }
      for (let i = 1; i < n + (loose ? 1 : 0); i++) p[i] = push(p[i]!, i);
      // Halfway between points too, so no straight piece cuts a ridge.
      if (k > 3) for (let i = 1; i + 1 < n; i++) { const q = mul(add(p[i]!, p[i + 1]!), 0.5), d = sub(push(q, i), q); if (len(d) > 1e-5) (p[i] = add(p[i]!, d)), (p[i + 1] = add(p[i + 1]!, d)); }
    }
    // Smooth: leather is stiff.
    if (it < turns - 10) p = p.map((v, i) => (i === 0 || i === n ? v : add(mul(v, 0.8), mul(add(p[i - 1]!, p[i + 1]!), 0.1))));
  }
  return p;
}
/** A rein as a flat leather along its line; `out`: which way its face looks at each point. */
export function leather(p: V3[], solid: Solid, col: V3, dark: V3): Soup {
  const n = p.length, pos: number[] = [], nor: number[] = [], c: number[] = [];
  const t = p.map((_, i) => norm(sub(p[Math.min(n - 1, i + 1)]!, p[Math.max(0, i - 1)]!)));
  const side: V3 = norm(cross(sub(p[n - 1]!, p[0]!), [0, 1, 0]));
  // Flat to whatever it lies on, else on edge as a hanging rein is.
  let f = p.map((v): V3 => { const h = solid.over(v); return h && h.d < REIN.clear * 2.2 ? (dot(h.n, side) < -0.2 ? h.n : h.n) : ([0, 0, 0] as V3); });
  for (let k = 0; k < 8; k++) f = f.map((v, i) => mul(add(add(f[Math.max(0, i - 1)]!, v), f[Math.min(n - 1, i + 1)]!), 1 / 3));
  const rows = p.map((v, i) => {
    let o = f[i]!;
    if (len(o) < 0.05) o = side;
    const z = norm(mad(o, t[i]!, -dot(o, t[i]!))), x = cross(t[i]!, z);
    return ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([a, b]) => add(v, add(mul(x, (a * REIN.w) / 2), mul(z, (b * REIN.th) / 2))));
  });
  const quad = (a: V3, b: V3, q: V3, d: V3, k: V3): void => { const m = norm(cross(sub(b, a), sub(q, a))); for (const v of [a, b, q, a, q, d]) (pos.push(...v), nor.push(...m), c.push(...k)); };
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j < 4; j++) { const k = (j + 1) % 4, a = rows[i]![j]!, b = rows[i]![k]!, q = rows[i + 1]![k]!, d = rows[i + 1]![j]!, mid = mul(add(a, q), 0.5), m = cross(sub(b, a), sub(q, a)); if (dot(m, sub(mid, mul(add(p[i]!, p[i + 1]!), 0.5))) > 0) quad(a, b, q, d, j % 2 ? dark : col); else quad(d, q, b, a, j % 2 ? dark : col); }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(c) };
}
