// 7g: what a ridden horse wears: saddle cloth, war saddle, girth, breast strap, crupper, bridle and
// bit. Made in code round the horse at rest (mount.ts); the horse itself is never changed. Straps and
// cloth lie on the hide and take its weights, so they bend with it; the saddle's frame and stirrups
// ride the back bone, as the rider does; the bit and its fittings ride the head.

import { add, cross, dot, len, lerp, mad, mul, norm, plain, shade, slot, smooth, sub, type Col, type V3 } from '../mesh.ts';
import { BRASS, IRON, IRON_D, STEEL } from './figure.ts';
import { horse, type Rest } from './mount.ts';
import { minv, mp, mv, type M } from './rig.ts';
import { closest, Solid } from './rein.ts';
import { finishRig, RIDE, RigMesh, type Inf, type Rigged, type SkinFn } from './skin.ts';

export const STRAP = plain('#3a251b'), STRAP_D = plain('#241610'), SEAT_L = plain('#6f4c37'), SEAT_D = plain('#4e3427');
/** The bones the hard parts ride. */
export const SADDLE = 'Torso', HEAD = 'Head';

export interface Spot { p: V3; n: V3; on: Inf; d: number; /** The face it is on, and where in it. */ i: [number, number, number]; u: V3 }
/** The horse's hide at rest, to lay things on. */
export class Coat {
  readonly r: Rest;
  private tris: { a: V3; b: V3; c: V3; n: V3; i: [number, number, number]; lo: V3; hi: V3 }[];
  /** `skin`: without mane, forelock, tail and ears, for what lies under them. */
  constructor(r: Rest = horse().rest, skin = false) {
    this.r = r;
    const hair = (i: number): boolean => isHair(r.col[i]!);
    this.tris = r.tri.filter((t) => !skin || !(t.every(hair) || t.some((i) => /^Ear[234]/.test(r.on[i]![0])))).map((i) => {
      const [a, b, c] = i.map((k) => r.pos[k]!) as [V3, V3, V3];
      let n = norm(cross(sub(b, a), sub(c, a)));
      if (dot(n, r.nor[i[0]]!) < 0) n = mul(n, -1);
      return { a, b, c, n, i, lo: [0, 1, 2].map((k) => Math.min(a[k]!, b[k]!, c[k]!)) as V3, hi: [0, 1, 2].map((k) => Math.max(a[k]!, b[k]!, c[k]!)) as V3 };
    });
  }
  private hang(t: { i: [number, number, number] }, u: V3): Inf {
    const o = new Map<string, number>();
    t.i.forEach((v, k) => { const [a, b, w] = this.r.on[v]!; o.set(a, (o.get(a) ?? 0) + w * u[k]!); o.set(b, (o.get(b) ?? 0) + (1 - w) * u[k]!); });
    return [...o].sort((x, y) => y[1] - x[1]).slice(0, 2);
  }
  /** The nearest place on the hide. */
  near(p: V3): Spot {
    let best = 1e9, at: V3 = p, tri = this.tris[0]!, uv: V3 = [1, 0, 0];
    for (const t of this.tris) {
      let g = 0;
      for (let k = 0; k < 3; k++) { const v = p[k]! < t.lo[k]! ? t.lo[k]! - p[k]! : p[k]! > t.hi[k]! ? p[k]! - t.hi[k]! : 0; g += v * v; }
      if (g >= best) continue;
      const q = closest(p, t.a, t.b, t.c), w = add(add(mul(t.a, q[0]), mul(t.b, q[1])), mul(t.c, q[2])), v = sub(p, w), d = dot(v, v);
      if (d < best) (best = d), (at = w), (tri = t), (uv = q);
    }
    return { p: at, n: tri.n, on: this.hang(tri, uv), d: Math.sqrt(best) * (dot(sub(p, at), tri.n) < 0 ? -1 : 1), i: tri.i, u: uv };
  }
  /** The three corners a spot hangs between: place, share, bones. */
  full(s: Spot): { p: V3; w: number; on: Inf }[] {
    return s.i.map((v, k) => { const [a, b, w] = this.r.on[v]!; return { p: s.p, w: s.u[k]!, on: [[a, w], [b, 1 - w]] as Inf }; });
  }
  /** Outermost place of the hide along a ray from inside. */
  out(o: V3, d: V3, far = 9): Spot | null {
    let best = -1, hit: Spot | null = null;
    for (const t of this.tris) {
      const e1 = sub(t.b, t.a), e2 = sub(t.c, t.a), h = cross(d, e2), det = dot(e1, h);
      if (Math.abs(det) < 1e-14) continue;
      const s = sub(o, t.a), u = dot(s, h) / det, q = cross(s, e1), v = dot(d, q) / det, k = dot(e2, q) / det;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6 || k < 0 || k > far || k < best) continue;
      best = k;
      hit = { p: mad(o, d, k), n: t.n, on: this.hang(t, [1 - u - v, u, v]), d: k, i: t.i, u: [1 - u - v, u, v] };
    }
    return hit;
  }
}
/** Moments of every movement, to see how the hide really goes. */
let seen: Map<string, M>[] | undefined;
/** The first of them: standing, walk and gallop. */
export const RIDDEN = 2 + 35 + 37;
export const moments = (): Map<string, M>[] => (seen ??= ([['idle', 2], ['walk', 35], ['gallop', 37], ['fall', 20], ['rear', 16], ['trot', 8]] as [string, number][]).flatMap(([c, n]) => { const h = horse(), N = h.clip(c).count; return Array.from({ length: n }, (_, i) => h.mats(c, Math.floor((i * N) / n)) as Map<string, M>); }));
/** The skin alone (no mane, forelock or tail) at each of those moments. */
const skins: (Solid[] | undefined)[] = [];
export const isHair = (k: V3): boolean => Math.max(...k) < 0.04 && Math.max(...k) - Math.min(...k) < 0.004;
const bare = (hair = false): Solid[] => (skins[hair ? 1 : 0] ??= moments().map((m) => {
  const r = horse().rest, at = r.pos.map((p, i) => { const [a, b, w] = r.on[i]!; return add(mul(mp(m.get(a)!, p), w), mul(mp(m.get(b)!, p), 1 - w)); }), nn = r.nor.map((p, i) => mv(m.get(r.on[i]![0])!, p)), t = r.tri.filter((v) => (hair ? !/^(Tail|Ear[234])/.test(r.on[v[0]]![0]) : !v.every((i) => isHair(r.col[i]!))));
  return new Solid([{ pos: new Float32Array(t.flatMap((v) => v.flatMap((i) => at[i]!))), nor: new Float32Array(t.flatMap((v) => v.flatMap((i) => nn[i]!))), col: new Float32Array(0) }], () => true);
}));
/** Lift rows of points along their normals until, at every moment, they and what lies between them stand `want` clear of the moving hide. */
export function clear(rows: V3[][], n: (i: number, j: number) => V3, on: SkinFn, want: number, round = false, most = 0.02, hair = false, base?: Solid[]): void {
  const R = rows.length, C = rows[0]!.length, up = rows.map((r) => r.map(() => 0)), M = moments(), S = base ?? bare(hair);
  // Every spot to test: a point, or a place between it and the next ones, and the four points that carry it.
  const spots: { at: [number, number, number][]; need: number }[] = [];
  for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) for (const [a, b] of [[0, 0], [0.5, 0], [0.25, 0], [0.75, 0], [0, 0.5], [0.5, 0.5], [0, 0.25], [0, 0.75], [0.25, 0.25], [0.75, 0.75], [0.25, 0.75], [0.75, 0.25]] as const) {
    if ((a && i === R - 1 && !round) || (b && j === C - 1)) continue;
    const i2 = a ? (i + 1) % R : i, j2 = b ? j + 1 : j;
    spots.push({ at: ([[i, j, (1 - a) * (1 - b)], [i2, j, a * (1 - b)], [i, j2, (1 - a) * b], [i2, j2, a * b]] as [number, number, number][]).filter((q) => q[2] > 0), need: 0 });
  }
  // Where each point is at every moment; only those that moved are worked out again.
  const path = rows.map((r) => r.map(() => [] as V3[])), moved = rows.map((r) => r.map(() => true));
  // Lifting a point can change which bones it hangs on, so the best of the tries is kept.
  let least = 1e9, kept = rows.map((r) => [...r]);
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (moved[i]![j]) { const p = rows[i]![j]!, w = on(p); path[i]![j] = M.map((m) => { let q: V3 = [0, 0, 0]; for (const [b, s] of w) q = mad(q, mp(m.get(b)!, p), s); return q; }); }
    const need = rows.map((r) => r.map(() => 0));
    for (const s of spots) {
      if (s.at.some(([i, j]) => moved[i]![j])) {
        s.need = 0;
        for (let k = 0; k < M.length; k++) {
          let q: V3 = [0, 0, 0];
          for (const [i, j, w] of s.at) q = mad(q, path[i]![j]![k]!, w);
          const h = S[k]?.over(q);
          if (h && h.square >= 0.8 && h.d >= -0.04 && h.d < want) s.need = Math.max(s.need, want - h.d);
        }
      }
      for (const [i, j] of s.at) need[i]![j] = Math.max(need[i]![j]!, s.need);
    }
    const short = need.reduce((a, r) => a + r.reduce((b, v) => b + v * v, 0), 0);
    if (short < least) (least = short), (kept = rows.map((r) => [...r]));
    let any = 0;
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { const d = Math.min(need[i]![j]!, most - up[i]![j]!); if ((moved[i]![j] = d > 1e-5)) (any++), (up[i]![j]! += d), (rows[i]![j] = mad(rows[i]![j]!, n(i, j), d)); }
    if (!any) break;
  }
  kept.forEach((r, i) => r.forEach((p, j) => (rows[i]![j] = p)));
}
/** Two bones and a share for a point lying `p` on or over the hide. The hide's own corners each hang on two, so a place
 *  between them can hang on six: take the pair that keeps nearest to where the hide carries it, over every movement. */
export function follow(c: Coat): SkinFn {
  const kept = new Map<string, Inf>();
  return (p) => {
    const k = p.map((v) => Math.round(v * 5000)).join(), v = kept.get(k);
    if (v) return v;
    const s = c.near(p), up = dot(sub(p, s.p), s.n), aside = sub(sub(p, s.p), mul(s.n, up)), full = c.full(s), bones = [...new Set(full.flatMap((f) => f.on.map((o) => o[0])))];
    const want = moments().map((m) => {
      let at: V3 = [0, 0, 0], n: V3 = [0, 0, 0];
      for (const f of full) for (const [b, w] of f.on) { const M = m.get(b)!; at = mad(at, mp(M, add(f.p, aside)), w * f.w); n = mad(n, mv(M, s.n), w * f.w); }
      return mad(at, norm(n), up);
    });
    let best = 1e9, o: Inf = [[bones[0]!, 1]];
    const carried = bones.map((b) => moments().map((m) => mp(m.get(b)!, p)));
    for (let i = 0; i < bones.length; i++) for (let j = i; j < bones.length; j++) {
      const A = carried[i]!, B = carried[j]!;
      let a = 0, b = 0, e = 0;
      for (let t = 0; t < want.length; t++) { const d = sub(A[t]!, B[t]!); a += dot(sub(want[t]!, B[t]!), d); b += dot(d, d); }
      const w = b > 1e-12 ? Math.max(0, Math.min(1, a / b)) : 1;
      for (let t = 0; t < want.length; t++) { const d = sub(want[t]!, add(mul(A[t]!, w), mul(B[t]!, 1 - w))); e += dot(d, d); }
      if (e < best - 1e-12) (best = e), (o = [[bones[i]!, w], [bones[j]!, 1 - w]]);
    }
    kept.set(k, o);
    return o;
  };
}
/** Points every `step` along a line of guides (`round`: back to the start). */
/** A whole sheet hung on two bones, its share between them smooth all over, so it drapes instead of creasing where
 *  the hide under it changes bones. The pair that keeps nearest to the hide over every movement. */
export function drape(c: Coat, g: V3[][], hold?: { bone: string; share: (p: V3) => number }): SkinFn {
  const M = moments(), P = g.flat(), near = P.map((p) => c.near(p)), full = near.map((s) => c.full(s)), names = [...new Set(full.flatMap((f) => f.flatMap((q) => q.on.map((o) => o[0]))))];
  const want = P.map((p, k) => M.map((m) => { let q: V3 = [0, 0, 0]; for (const f of full[k]!) for (const [b, w] of f.on) q = mad(q, mp(m.get(b)!, p), w * f.w); return q; }));
  const by = names.map((b) => P.map((p) => M.map((m) => mp(m.get(b)!, p))));
  let best = 1e9, pair: [string, string] = [names[0]!, names[0]!], share: number[] = P.map(() => 1);
  for (let a = 0; a < names.length; a++) for (let b = a + 1; b < names.length; b++) {
    if (hold && names[a] !== hold.bone && names[b] !== hold.bone) continue;
    let sum = 0;
    const w = P.map((_, k) => {
      let x = 0, y = 0, e = 0;
      const A = by[a]![k]!, B = by[b]![k]!, W = want[k]!;
      for (let t = 0; t < M.length; t++) { const d = sub(A[t]!, B[t]!); x += dot(sub(W[t]!, B[t]!), d); y += dot(d, d); }
      const s = y > 1e-12 ? Math.max(0, Math.min(1, x / y)) : 1;
      for (let t = 0; t < M.length; t++) { const d = sub(W[t]!, add(mul(A[t]!, s), mul(B[t]!, 1 - s))); e += dot(d, d); }
      sum += e;
      return s;
    });
    if (sum < best) (best = sum), (pair = [names[a]!, names[b]!]), (share = w);
  }
  const R = g.length, C = g[0]!.length;
  for (let k = 0; k < 6; k++) share = share.map((s, q) => { const i = Math.floor(q / C), j = q % C, at = (x: number, y: number): number => share[Math.max(0, Math.min(R - 1, x)) * C + Math.max(0, Math.min(C - 1, y))]!; return (s * 2 + at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) / 6; });
  if (hold) share = share.map((s, k) => { const h = hold.share(P[k]!), to = pair[0] === hold.bone ? 1 : 0; return s * (1 - h) + to * h; });
  return (p) => {
    let x = 0, y = 0;
    P.forEach((q, k) => { const d = sub(p, q), w = 1 / (dot(d, d) ** 2 + 1e-9); x += w * share[k]!; y += w; });
    return [[pair[0], x / y], [pair[1], 1 - x / y]];
  };
}
/** A sheet over many bones (the chest): each point's own movement, evened out over its neighbours, then the two bones
 *  that keep nearest to that. Anything laid on the sheet with the same skin rides on it. */
export function soft(c: Coat, g: V3[][], passes = 6): SkinFn {
  const M = moments(), P = g.flat(), R = g.length, C = g[0]!.length, full = P.map((p) => c.full(c.near(p)));
  const names = [...new Set(full.flatMap((f) => f.flatMap((q) => q.on.map((o) => o[0]))))], back = M.map((m) => minv(m.get(SADDLE)!));
  // Movement as seen from the saddle, less where it lies at rest.
  let off = P.map((p, k) => M.map((m, t) => { let q: V3 = [0, 0, 0]; for (const f of full[k]!) for (const [b, w] of f.on) q = mad(q, mp(m.get(b)!, p), w * f.w); return sub(mp(back[t]!, q), p); }));
  const at = (x: number, y: number): number => Math.max(0, Math.min(R - 1, x)) * C + Math.max(0, Math.min(C - 1, y));
  for (let n = 0; n < passes; n++) off = off.map((o, k) => { const i = Math.floor(k / C), j = k % C, N = [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)]; return o.map((v, t) => mul(N.reduce((a, q) => add(a, off[q]![t]!), mul(v, 2)), 1 / 6)); });
  const fit = (p: V3, want: V3[]): Inf => {
    const by = names.map((b) => M.map((m) => mp(m.get(b)!, p)));
    let best = 1e9, o: Inf = [[names[0]!, 1]];
    for (let a = 0; a < names.length; a++) for (let b = a + 1; b < names.length; b++) {
      let x = 0, y = 0, e = 0;
      const A = by[a]!, B = by[b]!;
      for (let t = 0; t < M.length; t++) { const d = sub(A[t]!, B[t]!); x += dot(sub(want[t]!, B[t]!), d); y += dot(d, d); }
      const w = y > 1e-12 ? Math.max(0, Math.min(1, x / y)) : 1;
      for (let t = 0; t < M.length && e < best; t++) { const d = sub(want[t]!, add(mul(A[t]!, w), mul(B[t]!, 1 - w))); e += dot(d, d); }
      if (e < best) (best = e), (o = [[names[a]!, w], [names[b]!, 1 - w]]);
    }
    return o;
  };
  const kept = new Map<string, Inf>();
  return (p) => {
    const key = p.map((v) => v.toFixed(4)).join(), k = kept.get(key);
    if (k) return k;
    const near = P.map((q, i) => ({ i, d: len(sub(p, q)) })).sort((a, b) => a.d - b.d).slice(0, 6), w = near.map((q) => 1 / (q.d * q.d + 1e-6)), all = w.reduce((a, b) => a + b, 0);
    const o = fit(p, M.map((m, t) => mp(m.get(SADDLE)!, near.reduce((a, q, i) => mad(a, off[q.i]![t]!, w[i]! / all), p))));
    kept.set(key, o);
    return o;
  };
}
function along(pts: V3[], step: number, round = false): V3[] {
  const l = round ? [...pts, pts[0]!] : pts, o: V3[] = [];
  for (let i = 0; i + 1 < l.length; i++) {
    const n = Math.max(1, Math.round(len(sub(l[i + 1]!, l[i]!)) / step));
    for (let k = 0; k < n; k++) o.push(mad(l[i]!, sub(l[i + 1]!, l[i]!), k / n));
  }
  if (!round) o.push(l[l.length - 1]!);
  return o;
}
export interface Strap { mid: V3[]; n: V3[]; t: V3[] }
/** A flat strap laid on the hide along guide points. Its edges stop just clear of the hide. */
export function strap(m: RigMesh, c: Coat, guide: V3[], w: number, col: Col, o: { name?: string; lift?: number; th?: number; step?: number; round?: boolean; edge?: Col; kind?: string; most?: number; /** Moves a point out onto whatever else lies there. */ over?: (p: V3) => V3; /** Lifted this much more, once. */ raise?: (p: V3) => number; /** What carries it, if not the hide. */ skin?: SkinFn; /** What it lies on at every moment, if not the hide. */ base?: Solid[] } = {}): Strap {
  const lift = o.lift ?? 0.005, th = o.th ?? 0.005, g = along(guide, o.step ?? 0.03, o.round), N = g.length;
  const at = (i: number): number => (o.round ? (i + N) % N : Math.max(0, Math.min(N - 1, i)));
  let mid = g.map((p) => c.near(p).p);
  // Straighten the little steps the facets make, then lay it back on.
  for (let k = 0; k < 2; k++) mid = mid.map((p, i) => (!o.round && (i === 0 || i === N - 1) ? p : c.near(add(mul(p, 0.5), mul(add(mid[at(i - 1)]!, mid[at(i + 1)]!), 0.25))).p));
  const raw = mid.map((p) => c.near(p).n), n = raw.map((_, i) => norm(add(add(raw[at(i - 1)]!, mul(raw[i]!, 2)), raw[at(i + 1)]!)));
  const t = mid.map((_, i) => norm(sub(mid[at(i + 1)]!, mid[at(i - 1)]!))), s = mid.map((_, i) => norm(cross(n[i]!, t[i]!)));
  const U = [-1, 0, 1], q = mid.map((p, i) => U.map((u) => { const a = mad(p, s[i]!, (u * w) / 2), h = c.near(a); return mad(a, n[i]!, Math.max(-0.03, dot(sub(h.p, a), n[i]!)) + lift); }));
  // Between the rows and across them it must clear the hide too.
  for (let k = 0; k < 6; k++) for (let i = 0; i < (o.round ? N : N - 1); i++) for (let u = 0; u < 3; u++) for (const [f, v] of [[0.5, 0], [0.25, 0], [0.75, 0], [0.5, 1], [0, 1]] as [number, number][]) {
    if (v && u === 2) continue;
    const j = at(i + 1), A = q[i]!, B = q[j]!, a = v ? mul(add(A[u]!, A[u + 1]!), 0.5) : A[u]!, b = v ? mul(add(B[u]!, B[u + 1]!), 0.5) : B[u]!;
    const h = c.near(add(mul(a, 1 - f), mul(b, f))), short = lift * 0.75 - h.d;
    if (short <= 0 || h.d < -0.04) continue;
    for (const e of v ? [u, u + 1] : [u]) (A[e] = mad(A[e]!, n[i]!, short * 0.8)), (B[e] = mad(B[e]!, n[j]!, short * 0.8));
  }
  const hold = o.skin ?? follow(c);
  clear(q, (i) => n[i]!, hold, lift * 0.6, o.round, o.most);
  // Lifted whole and straight out, so the strap stays flat and in line.
  if (o.raise) q.forEach((r, i) => { const d = o.raise!(r[1]!); for (let u = 0; u < 3; u++) r[u] = mad(r[u]!, n[i]!, d); });
  if (o.over) q.forEach((r, i) => { for (let k = 0; k < 5; k++) { const most = Math.max(...r.map((p) => len(sub(o.over!(p), p)))); if (most < 1e-4) break; for (let u = 0; u < 3; u++) r[u] = mad(r[u]!, n[i]!, most); } });
  if (o.base) clear(q, (i) => (q[i]![1]![2] > 0.15 || q[i]![1]![2] < -0.6 ? n[i]! : [0, 0, 0]), hold, lift * 0.7 + 0.001, o.round, 0.03, false, o.base);
  m.kind = o.kind ?? 'tack';
  m.skin = hold;
  m.part(o.name ?? 'strap', 50, true);
  const rows = q.map((r, i) => [mad(r[0]!, n[i]!, -lift * 0.7), mad(r[0]!, n[i]!, th), mad(r[1]!, n[i]!, th * 1.25), mad(r[2]!, n[i]!, th), mad(r[2]!, n[i]!, -lift * 0.7)]);
  if (o.round) rows.push(rows[0]!);
  const edge = o.edge ?? shade(col, 0.7);
  m.loft(rows, (_, j) => (j === 0 || j === 4 ? edge : col), { closed: false, out: undefined });
  // Which way is out can't be told from a ring's middle for a flat strip: it is along the normals.
  fixOut(m, n[Math.floor(N / 2)]!, mid[Math.floor(N / 2)]!);
  if (!o.round) for (const r of [rows[0]!, rows[rows.length - 1]!]) { m.quad(r[0]!, r[1]!, r[3]!, r[4]!, edge); m.quad(r[4]!, r[3]!, r[1]!, r[0]!, edge); }
  return { mid: q.map((r, i) => mad(r[1]!, n[i]!, th * 1.25)), n, t };
}
/** Turn the last part's faces if the one nearest `at` looks away from `n`. */
function fixOut(m: RigMesh, n: V3, at: V3): void {
  const p = m.parts[m.parts.length - 1]!;
  let best = 1e9, s = 1;
  for (let i = 0; i < p.pos.length; i += 3) {
    const f = cross(sub(p.pos[i + 1]!, p.pos[i]!), sub(p.pos[i + 2]!, p.pos[i]!)), u = dot(norm(f), n);
    if (Math.abs(u) < 0.7) continue;
    const d = len(sub(mul(add(add(p.pos[i]!, p.pos[i + 1]!), p.pos[i + 2]!), 1 / 3), at));
    if (d < best) (best = d), (s = u);
  }
  if (s > 0) return;
  for (let i = 0; i < p.pos.length; i += 3) for (const l of [p.pos, p.col, p.slot] as unknown[][]) [l[i + 1], l[i + 2]] = [l[i + 2], l[i + 1]];
}
/** A round boss on a strap: a low stud or a bigger medal. */
export function boss(m: RigMesh, o: V3, n: V3, r: number, col: Col, on: SkinFn, h = 0.5, name = 'stud', sides = 7): void {
  // Metal doesn't bend: all of it hangs where its middle does.
  const hold = on(o);
  m.kind = 'tack'; m.skin = () => hold;
  m.part(name, 60, true);
  const u = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1])), v = cross(n, u);
  if (r < 0.012) sides = Math.min(sides, 5);
  const ring = (k: number, up: number): V3[] => Array.from({ length: sides }, (_, i) => { const a = (i / sides) * Math.PI * 2; return add(mad(o, n, up), add(mul(u, Math.cos(a) * k), mul(v, Math.sin(a) * k))); });
  if (r < 0.012) { const R = ring(r, 0), top = mad(o, n, r * h * 1.3); for (let i = 0; i < sides; i++) m.tri(R[i]!, R[(i + 1) % sides]!, top, shade(col, 0.95), shade(col, 0.95), shade(col, 1.2)); return; }
  m.loft([ring(r, -0.001), ring(r * 0.94, r * h * 0.4), ring(r * 0.55, r * h)], (i) => shade(col, [0.8, 1, 1.12][i]!), { cap1: shade(col, 1.18) });
}
/** A square buckle with its tongue. */
export function buckle(m: RigMesh, o: V3, n: V3, t: V3, w: number, on: SkinFn, col: Col = BRASS): void {
  const hold = on(o);
  m.kind = 'tack'; m.skin = () => hold;
  m.part('buckle', 40, true);
  const s = norm(cross(n, t)), k = w / 2 + 0.006, l = w * 0.42, P = (a: number, b: number, h: number): V3 => add(mad(o, n, h), add(mul(s, a), mul(t, b)));
  const at: [number, number][] = [[-k, -l], [k, -l], [k, l], [-k, l]], b = 0.0045;
  const ring = (g: number, h: number): V3[] => at.map(([x, y]) => P(x + Math.sign(x) * g, y + Math.sign(y) * g, h));
  const rows = [ring(-b, 0.001), ring(-b, 0.007), ring(b, 0.007), ring(b, 0.001)];
  m.loft(rows, (i) => shade(col, [0.8, 1.1, 1, 0.8][i]!), { out: n, inner: shade(col, 0.8) });
  m.tube([P(0, -l, 0.006), P(0, l + 0.003, 0.0095)], [0.003, 0.002], 4, () => shade(col, 0.9));
}

export interface TackLook { cloth: Col; trim: Col }
/** The barrel under the saddle as smooth radii about a line along the middle of the trunk. */
const AXIS = 1.2, DEG = Math.PI / 180;
export function barrel(c: Coat): (deg: number, z: number) => number {
  const kept = new Map<string, number>(), one = (a: number, z: number): number => {
    const k = `${a},${z.toFixed(3)}`, v = kept.get(k);
    if (v !== undefined) return v;
    const h = c.out([0, AXIS, z], [Math.sin(a * DEG), Math.cos(a * DEG), 0])?.d ?? 0.25;
    kept.set(k, h);
    return h;
  };
  return (deg, z) => {
    // Both sides alike: the frame is built even, whatever the hide's facets do.
    const g = 4, a = Math.abs(deg), i = Math.floor(a / g) * g, f = (a - i) / g, r = (x: number): number => Math.max(...[-0.02, 0, 0.02].flatMap((d) => [one(x, z + d), one(-x, z + d)]));
    return lerp(r(i), r(i + g), f);
  };
}
const polar = (deg: number, r: number, z: number): V3 => [Math.sin(deg * DEG) * r, AXIS + Math.cos(deg * DEG) * r, z];
/** Front and back of the saddle's frame. */
export const FRAME = { front: -0.006, back: -0.515 };

/** Saddle cloth: on the back, then hanging straight from the widest part of the barrel. */
function cloth(m: RigMesh, c: Coat, look: TackLook, z1 = -0.57): (p: V3) => V3 {
  const sides = new Map<number, V3[][]>();
  const z0 = 0.055, nz = 14, na = 11, zs = Array.from({ length: nz }, (_, i) => lerp(z0, z1, i / (nz - 1)));
  const low = (z: number): number => 1.045 + 0.1 * smooth(-0.38, z1, z) + 0.03 * smooth(-0.02, 0.055, z);
  const col = (z: number, s: number): V3[] => {
    const o: V3[] = [];
    let wide = 0;
    for (let j = 0; j < na; j++) {
      const f = j / (na - 1);
      // The first rows go over the top by angle, the rest down the side by height.
      let p: V3;
      if (f <= 0.5) { const a = f * 2 * 62, h = c.out([0, AXIS, z], [Math.sin(a * DEG) * s, Math.cos(a * DEG), 0])!; p = mad(h.p, [Math.sin(a * DEG) * s, Math.cos(a * DEG), 0], 0.009); wide = Math.abs(p[0]); }
      else {
        const top = AXIS + 0.13, y = lerp(top, low(z), (f - 0.5) * 2), h = c.out([0, y, z], [s, 0, 0], 0.4), x = h ? Math.abs(h.p[0]) + 0.009 : wide;
        wide = Math.max(wide, x);
        p = [s * wide, y, z];
      }
      o.push(p);
    }
    return o;
  };
  const T = 0.006;
  for (const s of [1, -1]) {
    const rows = zs.map((z) => col(z, s)), soft = drape(c, rows, { bone: SADDLE, share: (p) => smooth(-0.6, -0.52, p[2]) }), tight = follow(c), lie: SkinFn = (p) => (p[2] > -0.35 ? tight(p) : soft(p));
    // Clear the hide between the points as well.
    const nrm = (i: number, j: number): V3 => { const a = rows[Math.min(nz - 1, i + 1)]![j]!, b = rows[Math.max(0, i - 1)]![j]!, d = rows[i]![Math.min(na - 1, j + 1)]!, e = rows[i]![Math.max(0, j - 1)]!; const n = norm(cross(sub(a, b), sub(d, e))); return n[0] * s + n[1] * 0.8 < 0 ? mul(n, -1) : n; };
    for (let k = 0; k < 5; k++) for (let i = 0; i + 1 < nz; i++) for (let j = 0; j + 1 < na; j++) for (const [u, v] of [[0.5, 0.5], [0.5, 0], [0, 0.5], [0.25, 0.25], [0.75, 0.75], [0.25, 0.75], [0.75, 0.25]] as const) {
      const q = [[i, j, (1 - u) * (1 - v)], [i + 1, j, u * (1 - v)], [i, j + 1, (1 - u) * v], [i + 1, j + 1, u * v]] as [number, number, number][];
      const p = q.reduce((a, [x, y, w]) => mad(a, rows[x]![y]!, w), [0, 0, 0] as V3), h = c.near(p), short = 0.006 - h.d;
      if (short > 0 && h.d > -0.04) for (const [x, y, w] of q) if (w > 0.1 && !(y === 0)) rows[x]![y] = mad(rows[x]![y]!, nrm(x, y), short * 0.7); else if (w > 0.1) rows[x]![y] = add(rows[x]![y]!, [0, short * 0.7, 0]);
    }
    // Down the side it is pushed out, not down: else the hem's corners drop.
    const n = rows.map((r, i) => r.map((_, j) => { const v = nrm(i, j); return j > na / 2 ? norm([v[0], v[1] * 0.15, v[2] * 0.2]) : v; }));
    clear(rows, (i, j) => n[i]![j]!, lie, 0.0067, false, 0.075);
    sides.set(s, rows.map((r, i) => r.map((p, j) => mad(p, n[i]![j]!, T + 0.004))));
    m.kind = 'cloth'; m.skin = lie;
    // Field and border: the border is the last row down the side and the end rows.
    const edge = (i: number, j: number): boolean => i === 0 || i === nz - 2 || j === na - 2;
    const quilt = (i: number, j: number): number => ((i + j) % 2 ? 0.93 : 1.05);
    m.part('cloth', 35, true);
    m.loft(rows.map((r, i) => r.map((p, j) => mad(p, n[i]![j]!, T))), () => look.cloth, { closed: false, out: [s, 0.6, 0], strip: (i, j) => (edge(i, j) ? look.trim : shade(look.cloth, quilt(i, j))) });
    m.part('hem', 35, true);
    // The hem: its thickness, all the way round but along the spine.
    const rim: [number, number][] = [...Array.from({ length: na }, (_, j) => [0, j] as [number, number]), ...Array.from({ length: nz - 1 }, (_, i) => [i + 1, na - 1] as [number, number]), ...Array.from({ length: na - 1 }, (_, j) => [nz - 1, na - 2 - j] as [number, number])];
    for (let k = 0; k + 1 < rim.length; k++) {
      const [a, b] = rim[k]!, [d, e] = rim[k + 1]!, P = rows[a]![b]!, Q = rows[d]![e]!, dark = shade(look.trim, 0.72);
      const A = mad(P, n[a]![b]!, T), B = mad(Q, n[d]![e]!, T);
      m.quad(P, A, B, Q, dark); m.quad(Q, B, A, P, dark);
    }
    // The lining shows where it hangs clear of the belly.
    m.part('lining', 35, true);
    m.loft(rows.map((r) => r.slice(5)), () => shade(look.cloth, 0.45), { closed: false, out: [-s, 0, 0] });
    // Three lozenges along the hanging part.
    for (const z of [-0.1385, -0.29, -0.415]) {
      // Laid on the cloth as it hangs: every corner and edge on its face, then lifted by the most a crease comes through.
      const X = (y: number, zz: number): number => {
        const i = Math.max(1, zs.findIndex((v) => v < zz)), f = (zs[i - 1]! - zz) / (zs[i - 1]! - zs[i]!), l = rows[i]!.map((b, j) => add(mad(mul(mad(rows[i - 1]![j]!, n[i - 1]![j]!, T), 1 - f), b, f), mul(n[i]![j]!, T * f))) as V3[];
        for (let j = 4; j + 1 < na; j++) if (y <= l[j]![1] && y >= l[j + 1]![1]) return Math.abs(lerp(l[j]![0], l[j + 1]![0], (l[j]![1] - y) / (l[j]![1] - l[j + 1]![1])));
        return Math.abs(l[na - 1]![0]);
      };
      const i = zs.findIndex((v) => v < z), y0 = (rows[i]![7]![1] + rows[i]![8]![1]) / 2, k4 = [[0.05, 0], [0, 0.031], [-0.05, 0], [0, -0.031]] as const;
      const rim: V3[] = k4.flatMap(([y, zz], k) => { const [y2, z2] = k4[(k + 1) % 4]!; return [[y, zz], [(y + y2) / 2, (zz + z2) / 2]].map(([p, q]): V3 => [X(y0 + p!, z + q!), y0 + p!, z + q!]); }), mid: V3 = [X(y0, z) + 0.0035, y0, z];
      let up = 0;
      for (let k = 0; k < 8; k++) for (const [u, v] of [[0.25, 0.25], [0.5, 0.25], [0.25, 0.5], [0.5, 0], [0.5, 0.5], [0.75, 0]] as const) { const q = add(mul(mid, 1 - u - v), add(mul(rim[k]!, u), mul(rim[(k + 1) % 8]!, v))); up = Math.max(up, X(q[1], q[2]) - q[0]); }
      const put = (p: V3): V3 => [(p[0] + up + 0.0025) * s, p[1], p[2]];
      m.part('charge', 30, true);
      for (let k = 0; k < 8; k++) { const a = put(rim[k]!), b = put(rim[(k + 1) % 8]!), top = put(mid), c0 = shade(look.trim, 0.95 + 0.1 * ((k >> 1) % 2)); if (cross(sub(b, a), sub(top, a))[0] * s > 0) m.tri(a, b, top, c0); else m.tri(b, a, top, c0); }
    }
  }
  // A point beside the hanging part, moved out to lie on it.
  return (p) => {
    const g = sides.get(p[0] < 0 ? -1 : 1)!, i = zs.findIndex((v) => v < p[2]);
    if (i < 1) return p;
    const f = (zs[i - 1]! - p[2]) / (zs[i - 1]! - zs[i]!), l = g[i]!.map((b, j) => mad(mul(g[i - 1]![j]!, 1 - f), b, f));
    if (p[1] > l[4]![1]) return p;
    for (let j = 4; j + 1 < na; j++) if (p[1] <= l[j]![1] && p[1] >= l[j + 1]![1] - (j === na - 2 ? 0.02 : 0)) {
      const u = Math.min(1, (l[j]![1] - p[1]) / (l[j]![1] - l[j + 1]![1])), x = lerp(l[j]![0], l[j + 1]![0], u);
      return Math.abs(x) > Math.abs(p[0]) ? [x, p[1], p[2]] : p;
    }
    return p;
  };
}

/** The war saddle: a deep leather seat between a high pommel and a wrapping cantle, painted faces, brass rims. */
function saddle(m: RigMesh, c: Coat, look: TackLook): void {
  const R = barrel(c), under = 0.0275, { front, back } = FRAME;
  m.kind = 'saddle'; m.skin = RIDE(SADDLE);
  // Side skirts of leather over the cloth, a tooled edge.
  for (const s of [1, -1]) {
    const as = [24, 34, 44, 54, 64, 73, 81], nz = 7;
    const span = (k: number): [number, number] => [lerp(-0.012, -0.05, smooth(0.45, 1, k)), lerp(-0.45, -0.27, smooth(0.15, 1, k))];
    const row = (a: number, up: number): V3[] => { const k = (a - 24) / 57, [f, b] = span(k); return Array.from({ length: nz }, (_, i) => { const z = lerp(f, b, i / (nz - 1)); return polar(a * s, Math.max(R(a, z), R(a + 5, z) * 0.985) + up + 0.011 * smooth(-0.12, -0.03, z), z); }); };
    m.part('skirt', 40, true);
    m.loft(as.map((a) => row(a, under + 0.007)), () => SEAT_D, { closed: false, out: [s, 0.7, 0], strip: (i, j) => (i === as.length - 2 || j === 0 || j === nz - 2 ? shade(SEAT_D, 0.72) : shade(SEAT_D, 1 + 0.04 * ((i + j) % 2))) });
    m.part('skirt-edge', 40, true);
    const top = as.map((a) => row(a, under + 0.007)), bot = as.map((a) => row(a, under - 0.002)), rim: [number, number][] = [...as.map((_, i) => [i, 0] as [number, number]), ...Array.from({ length: nz - 1 }, (_, j) => [as.length - 1, j + 1] as [number, number]), ...as.slice(1).map((_, i) => [as.length - 2 - i, nz - 1] as [number, number])];
    for (let k = 0; k + 1 < rim.length; k++) { const [a, b] = rim[k]!, [d, e] = rim[k + 1]!; m.quad(bot[a]![b]!, top[a]![b]!, top[d]![e]!, bot[d]![e]!, STRAP_D); m.quad(bot[d]![e]!, top[d]![e]!, top[a]![b]!, bot[a]![b]!, STRAP_D); }
  }
  // The seat: padded leather, deepest under him, rolled down to the skirts.
  const POM = { end: 52, lean: 0.3, wrap: -0.015, deep: 0.034 }, CAN = { end: 55, lean: -0.32, wrap: 0.085, deep: 0.032 };
  const ks = [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1], angs = [-50, -42, -32, -20, -9, 0, 9, 20, 32, 42, 50];
  const thick = (z: number, a: number): number => { const mid = 0.023 + 0.036 * smooth(-0.12, 0, z) + 0.045 * smooth(-0.37, -0.51, z), k = Math.abs(a) / 50; return lerp(mid, 0.012, k ** 2.2); };
  // It runs from the back of the pommel to the front of the cantle, wherever they stand at that angle.
  const face = (z: number, B: typeof POM, a: number, s: number): number => z + B.wrap * (Math.abs(a) / B.end) ** 1.7 + B.lean * (thick(z, a) + 0.004) + s * (B.deep / 2 - 0.004);
  m.part('seat', 50, true);
  m.loft(ks.map((k) => angs.map((a) => { const z = lerp(face(front, POM, a, -1), face(back, CAN, a, 1), k); return polar(a, R(a, z) + under + thick(z, a), z); })), () => SEAT_L, { closed: false, out: [0, 1, 0], strip: (i, j) => shade(SEAT_L, (j === 4 || j === 5 ? 1.06 : 1) * (i % 2 ? 1 : 0.94)) });
  /** A board across the saddle: `h` its height over the barrel by angle, leaning by `lean` a metre up, its sides brought forward by `wrap`. */
  const board = (name: string, z: number, h: (a: number) => number, o: { end: number; lean: number; wrap: number; deep: number; face: number; gullet?: number }): void => {
    const n = 17, as = Array.from({ length: n }, (_, i) => lerp(-o.end, o.end, i / (n - 1)));
    const at = (a: number, up: number, dz: number): V3 => { const k = Math.abs(a) / o.end, w = o.wrap * k ** 1.7; return polar(a, R(a, z) + under - 0.004 + 0.009 * k ** 1.5 + up, z + dz + w + o.lean * up); };
    m.part(name, 42, true);
    const ring = (a: number): V3[] => { const H = h(a), d = o.deep / 2, g = (o.gullet ?? 0) * (1 - smooth(20, 48, Math.abs(a))); return [at(a, g, -d), at(a, H - 0.012, -d), at(a, H - 0.001, -d * 0.45), at(a, H - 0.001, d * 0.45), at(a, H - 0.012, d), at(a, g, d)]; };
    // The outer face is painted, the rider's side is leather, the rim brass.
    m.loft(as.map(ring), () => SEAT_L, { strip: (_, j) => (j === 1 || j === 2 || j === 3 ? BRASS : j === 5 ? STRAP_D : (j === 4) === o.face > 0 ? look.cloth : SEAT_D), cap0: BRASS, cap1: BRASS });
    // Studs along the painted face, under the rim.
    for (const a of as.filter((_, i) => i % 2 === 0 && i > 1 && i < n - 2)) { const H = h(a); if (H > 0.055) boss(m, at(a, H - 0.028, (o.deep / 2) * o.face), norm([0, -o.lean * o.face, o.face]), 0.0075, look.trim, RIDE(SADDLE), 0.5, 'stud', 5); m.kind = 'saddle'; }
  };
  board('pommel', front, (a) => 0.036 + 0.122 * Math.exp(-((a / 15) ** 2)) + 0.01 * Math.exp(-((a / 40) ** 2)), { ...POM, face: 1, gullet: 0.02 });
  board('cantle', back, (a) => 0.036 + 0.135 * (1 - smooth(22, 58, Math.abs(a))), { ...CAN, face: -1 });
}

/** A medal: a dished brass round with the crest's colour in it. */
export function medal(m: RigMesh, o: V3, n: V3, r: number, look: TackLook, on: SkinFn): void {
  boss(m, o, n, r, BRASS, on, 0.22, 'medal', 10);
  boss(m, mad(o, n, r * 0.2), n, r * 0.68, look.cloth, on, 0.2, 'medal', 10);
  boss(m, mad(o, n, r * 0.32), n, r * 0.24, look.trim, on, 0.4, 'medal', 6);
}
/** The crupper's end: a padded round leather from the strap down both sides of the dock and under it. */
function dock(m: RigMesh, c: Coat): void {
  const tail = new Coat({ ...c.r, tri: c.r.tri.filter((t) => t.every((i) => /^Tail/.test(c.r.on[i]![0]) && isHair(c.r.col[i]!))) } as Rest), on = follow(c), hang = follow(tail), O: V3 = [-0.007, 1.395, -1.03], r = 0.0085;
  const round: V3[] = [];
  // From one side, under, to the other: 0 is straight down.
  for (let a = 105; a >= -105; a -= 21) { const d: V3 = [Math.sin(a * DEG), -Math.cos(a * DEG), 0], h = tail.out(O, d, 0.2); if (h) round.push(mad(h.p, d, r + 0.012)); }
  const top = c.near([-0.007, 1.478, -0.92]), at = (s: number, p: V3): V3 => { const q = c.near(p); return add(mad(q.p, q.n, r + 0.004), [s * 0.004, 0, 0]); };
  const way: V3[] = [mad(top.p, top.n, 0.009), at(1, [0.032, 1.462, -0.95]), ...round, at(-1, [-0.046, 1.462, -0.95]), mad(top.p, top.n, 0.009)];
  m.kind = 'tack'; m.skin = (p) => (p[2] > -0.985 ? on(p) : hang(p));
  m.part('dock', 60, true);
  m.tube(way, way.map((_, i) => (i === 0 || i === way.length - 1 ? 0.006 : r)), 6, () => STRAP, { face: [0, 0, -1] });
}
/** Girth, breast strap with its medals, crupper. */
function straps(m: RigMesh, c: Coat, look: TackLook, over: (p: V3) => V3, armour?: Armour): void {
  const war = armour?.over, base = armour?.base;
  const on = follow(c);
  // Two girths from under the skirts, round the belly.
  for (const z of [-0.075, -0.2]) {
    const side = (s: number): V3[] => [[s * 0.26, 1.24, z], [s * 0.25, 1.15, z], [s * 0.24, 1.06, z], [s * 0.2, 0.97, z + 0.004], [s * 0.12, 0.9, z + 0.008]];
    const g = strap(m, c, [...side(1), [0, 0.86, z + 0.01], ...side(-1).reverse()], 0.042, STRAP, { name: 'girth', over });
    for (const i of [3, g.mid.length - 4]) buckle(m, g.mid[i]!, g.n[i]!, g.t[i]!, 0.042, on);
  }
  // The breast strap: from the pommel's feet round the front of the chest.
  const half = (s: number): V3[] => [[s * 0.23, 1.38, 0.0], [s * 0.24, 1.35, 0.1], [s * 0.25, 1.3, 0.24], [s * 0.2, 1.25, 0.4], [s * 0.1, 1.215, 0.52]];
  const b = strap(m, c, [...half(1), [0, 1.2, 0.58], ...half(-1).reverse()], 0.04, STRAP, { name: 'breast', lift: 0.008, over: war, base, skin: armour?.chest }), N = b.mid.length, mid = (N - 1) / 2;
  b.mid.forEach((p, i) => {
    const d = Math.abs(i - mid);
    if (d < 0.6) medal(m, mad(p, b.n[i]!, 0.001), b.n[i]!, 0.044, look, armour?.chest ?? on);
    else if (d > 1.6 && i > 2 && i < N - 3) boss(m, p, b.n[i]!, 0.0085, BRASS, armour?.chest ?? on);
  });
  // The crupper: along the spine to the tail, and a hanging strap over each hip.
  const cr = strap(m, c, [[0, 1.56, -0.555], [0, 1.57, -0.68], [0, 1.52, -0.85], [0, 1.47, -0.93]], 0.034, STRAP, { name: 'crupper', raise: (p) => 0.022 * smooth(-0.68, -0.61, p[2]), over: war, base });
  cr.mid.forEach((p, i) => { if (i > 2 && i % 2) boss(m, p, cr.n[i]!, 0.0075, BRASS, on); });
  dock(m, c);
  if (!war) for (const s of [1, -1]) {
    const h = strap(m, c, [[s * 0.012, 1.56, -0.7], [s * 0.12, 1.53, -0.69], [s * 0.21, 1.44, -0.68], [s * 0.27, 1.34, -0.675], [s * 0.295, 1.25, -0.675]], 0.03, STRAP, { name: 'hip', lift: 0.009, most: 0.03, step: 0.024 }), e = h.mid.length - 1;
    h.mid.forEach((p, i) => { if (i > 1 && i < e - 2 && i % 3 === 0) boss(m, p, h.n[i]!, 0.0075, BRASS, on); });
    medal(m, h.mid[e]!, h.n[e]!, 0.034, look, on);
  }
  const j = cr.mid.reduce((a, p, i) => (Math.abs(p[2] + 0.7) < Math.abs(cr.mid[a]![2] + 0.7) ? i : a), 0);
  medal(m, mad(cr.mid[j]!, cr.n[j]!, 0.003), cr.n[j]!, 0.03, look, on);
}

/** Bridle and bit: crown behind the ears, brow and nose bands, cheek straps, throat strap; a curb bit with long arms. */
export const BIT = { at: [0.083, 1.505, 1.105] as V3, ring: [0.09, 1.385, 1.085] as V3 };
function bridle(m: RigMesh, c: Coat, look: TackLook): void {
  c = new Coat(c.r, true);
  const on = follow(c), W = 0.022, L = { lift: 0.004, th: 0.004, step: 0.022 };
  // The head as modelled sits a little to the left of the horse's middle.
  const X = 0.013, mid = (g: V3[]): V3[] => g.map((p) => [p[0] + X, p[1], p[2]]);
  const cheek = (s: number): V3[] => [[s * 0.055, 1.915, 0.765], [s * 0.1, 1.85, 0.79], [s * 0.125, 1.77, 0.875], [s * 0.12, 1.66, 0.985], [s * 0.1, 1.57, 1.06], [s * 0.088, 1.52, 1.1]];
  const cr = strap(m, c, mid([...cheek(1).reverse(), [0, 1.95, 0.755], ...cheek(-1)]), W, STRAP, { name: 'cheek', ...L });
  const nose: V3[] = [[0, 1.74, 1.1], [0.07, 1.7, 1.1], [0.1, 1.62, 1.05], [0.08, 1.54, 1.02], [0, 1.51, 1.0], [-0.08, 1.54, 1.02], [-0.1, 1.62, 1.05], [-0.07, 1.7, 1.1]];
  strap(m, c, mid(nose), W, STRAP, { name: 'nose', round: true, ...L, lift: 0.006 });
  const brow = strap(m, c, mid([[0.125, 1.805, 0.855], [0.12, 1.835, 0.945], [0.07, 1.845, 1.04], [0, 1.85, 1.07], [-0.07, 1.845, 1.04], [-0.12, 1.835, 0.945], [-0.125, 1.805, 0.855]]), W, look.cloth, { name: 'brow', ...L, edge: look.trim });
  strap(m, c, mid([[0.12, 1.81, 0.835], [0.11, 1.7, 0.835], [0.06, 1.6, 0.835], [0, 1.57, 0.83], [-0.06, 1.6, 0.835], [-0.11, 1.7, 0.835], [-0.12, 1.81, 0.835]]), 0.017, STRAP, { name: 'throat', ...L, lift: 0.007 });
  for (const i of [0, brow.mid.length - 1]) medal(m, mad(brow.mid[i]!, brow.n[i]!, 0.002), brow.n[i]!, 0.024, look, on);
  for (const i of [8, cr.mid.length - 9]) buckle(m, cr.mid[i]!, cr.n[i]!, cr.t[i]!, W, on);
  // The bit: a boss at the corner of the mouth, an arm down to the rein's ring.
  m.kind = 'bit'; m.skin = RIDE(HEAD);
  for (const s of [1, -1]) {
    const f = (p: V3): V3 => [p[0] * s, p[1], p[2]], a = f(BIT.at), h = c.near(a), o = mad(h.p, h.n, 0.012), r = f(BIT.ring), up = add(o, [0, 0.05, -0.012] as V3);
    m.part('arm', 50, true);
    const e = add(r, [0, 0.014, 0] as V3), bow = (t: number, z: number): V3 => add(add(mul(o, 1 - t), mul(e, t)), [0, 0, z]);
    m.tube([up, o, bow(0.3, 0.013), bow(0.6, 0.013), bow(0.85, 0.006), e], [0.0045, 0.0065, 0.006, 0.0055, 0.005, 0.0045], 5, () => STEEL, { face: [s, 0, 0], cap0: IRON, cap1: IRON });
    m.part('ring', 60, true);
    const R = 0.014, n = 8, rows = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * Math.PI * 2, q: V3 = [r[0], r[1] + Math.cos(t) * R, r[2] + Math.sin(t) * R], w: V3 = [0, Math.cos(t), Math.sin(t)]; return Array.from({ length: 4 }, (_, k) => { const e = (k / 4) * Math.PI * 2; return add(q, add(mul(w, Math.cos(e) * 0.0035), [Math.sin(e) * 0.0035, 0, 0])); }); });
    m.loft(rows, () => IRON);
    boss(m, mad(o, [s, 0, 0], 0.004), norm([s, 0.05, 0.1]), 0.019, BRASS, RIDE(HEAD), 0.45, 'boss', 9);
    m.kind = 'bit';
  }
}

/** Stirrups hung on his boots. `sole`: points of his left boot in the horse's rest space; `f`: where the toes point. */
export interface Foot { shoe: V3[]; ball: V3; f: V3; up: V3 }
function stirrups(m: RigMesh, c: Coat, foot: Foot): void {
  const R = barrel(c), f = norm(foot.f), side = norm(cross(foot.up, f)), up = cross(f, side);
  const near = foot.shoe.map((p) => sub(p, foot.ball)).filter((p) => Math.abs(dot(p, f)) < 0.028), us = near.map((p) => dot(p, up)), ss = near.map((p) => dot(p, side));
  const lo = Math.min(...us), hi = Math.max(...us), s0 = Math.min(...ss) - 0.013, s1 = Math.max(...ss) + 0.013, mid = (s0 + s1) / 2, wide = (s1 - s0) / 2;
  for (const s of [1, -1]) {
    const P = (a: number, b: number, z: number): V3 => { const q = add(foot.ball, add(add(mul(side, a), mul(up, b)), mul(f, z))); return [q[0] * s, q[1], q[2]]; };
    m.kind = 'stirrup'; m.skin = RIDE(SADDLE);
    // The tread, flat under the sole; the bow over the instep.
    m.part('tread', 40, true);
    const t = lo - 0.001, plate = (z: number, d: number): V3[] => [P(s0 - 0.002, t, z), P(s1 + 0.002, t, z), P(s1 - 0.004, t - d, z), P(s0 + 0.004, t - d, z)];
    m.loft([plate(-0.024, 0.005), plate(-0.018, 0.009), plate(0.018, 0.009), plate(0.024, 0.005)], () => STEEL, { cap0: IRON, cap1: IRON });
    const top = hi + 0.05, arch = Array.from({ length: 11 }, (_, i) => { const v = (i / 10) * Math.PI, k = Math.cos(v), h = Math.sin(v); return P(mid - Math.sign(k) * wide * Math.abs(k) ** 0.75, lerp(t - 0.004, top, h ** 0.8), 0); });
    m.part('bow', 50, true);
    m.tube(arch, arch.map((_, i): [number, number] => (i < 2 || i > 8 ? [0.0045, 0.013] : [0.0045, 0.0085])), 6, () => STEEL, { face: mul([f[0] * s, f[1], f[2]], 1), cap0: IRON, cap1: IRON });
    m.part('eye', 40, true);
    const e = P(mid, top + 0.008, 0);
    m.tube([P(mid - 0.015, top + 0.01, 0), P(mid + 0.015, top + 0.01, 0)], [0.0075, 0.0075], 6, () => IRON, { cap0: IRON_D, cap1: IRON_D });
    // The leather: out from under the skirt, down the inside of his shin.
    const at = polar(74 * s, R(74, -0.09) + 0.03, -0.085), way = [at, [s * 0.268, 1.225, 0.02], [s * 0.284, lerp(1.225, e[1], 0.6), Math.min(0.1, e[2] - 0.02)], e] as V3[];
    m.part('leather', 50, true);
    const rows = way.map((p, i) => { const a = way[Math.max(0, i - 1)]!, b = way[Math.min(3, i + 1)]!, d = norm(sub(b, a)), n0: V3 = i < 2 ? [s, 0.1, 0] : i === 2 ? norm([s, 0, 0.55]) : [f[0] * s, f[1], f[2]], w = norm(cross(n0, d)), n = cross(d, w); return [add(mad(p, w, 0.014), mul(n, 0.0025)), add(mad(p, w, -0.014), mul(n, 0.0025)), add(mad(p, w, -0.014), mul(n, -0.0025)), add(mad(p, w, 0.014), mul(n, -0.0025))]; });
    m.loft(rows, () => STRAP, { cap0: STRAP_D, cap1: STRAP_D });
  }
}

/** Everything the horse wears for riding. `foot`: his left boot, for the stirrups. */
/** What lays a strap over the horse's armour, and that armour at every moment. */
export interface Armour { over: (p: V3) => V3; base: Solid[]; chest: SkinFn }
export function buildTack(foot?: Foot, look: TackLook = { cloth: slot(5), trim: slot(6) }, war?: (m: RigMesh, c: Coat, look: TackLook) => Armour): RigMesh {
  const m = new RigMesh(), c = new Coat();
  const over = cloth(m, c, look);
  straps(m, c, look, over, war?.(m, c, look));
  saddle(m, c, look);
  bridle(m, c, look);
  if (foot) stirrups(m, c, foot);
  return m;
}
export const finishTack = (m: RigMesh, tints: V3[], dirs = 48): Rigged => finishRig(m, tints, { dirs });
