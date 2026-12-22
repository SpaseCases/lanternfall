// 7g: the farm's animals, sculpted in code (no downloads): pig, sheep and chicken. Each is a skin or
// two from `sculpt.ts` (soft volumes blended into one), with its harder parts (eyes, ears, trotters,
// horns, comb, feathers) as closed pieces rooted in it, and markings cut in with the coats' `lay`.
// Rest pose: standing square, +Z forward, feet on y = 0.
import * as THREE from 'three';
import { lay, type Mark, type Tri, type Vert } from './coats.ts';
import { pushMatrix, type Baked } from './crowdFile.ts';
import { BONES, BONE_INDEX as B, type BoneName, type LegId, type Skeleton } from './quadruped.ts';
import { ball, blend, both, limb, meshHalf, mirror, pull, slope, thin, type Blob, type Field, type Shell } from './sculpt.ts';
import { cross, dot, len, lerp, mix3, norm, rng, sub, type V3 } from '../people/mesh.ts';

const rgb = (c: string): V3 => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as V3;
const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const flip = (p: V3, s: number): V3 => [p[0] * s, p[1], p[2]];
type Weigh = number | ((p: V3) => Map<number, number>);
type Face = [V3, V3, V3, V3]; // three corners and a colour

/** An animal being put together. */
export class Figure {
  tris: Tri[] = [];
  /** Every closed piece: what it is called and what it must be rooted in. */
  pieces: { name: string; part: string; from: number; to: number; root: Field | null }[] = [];
  /** Each skin's own volume, and how far the figure was let down onto the ground after building. */
  skins: Field[] = [];
  drop = 0;
  readonly swap: (bone: number) => number;
  constructor(names: readonly string[]) {
    const to = names.map((n) => { const o = n.endsWith('_l') ? n.replace(/_l$/, '_r') : n.endsWith('_r') ? n.replace(/_r$/, '_l') : /_([fh])l$/.test(n) ? n.replace(/l$/, 'r') : /_([fh])r$/.test(n) ? n.replace(/r$/, 'l') : n; return Math.max(0, names.indexOf(o)); });
    this.swap = (b) => to[b]!;
  }
  /** A closed piece from its faces, turned to face outward. `soften` bends each corner's facing toward the volume's own, so facets read as planes and not as creases. */
  add(name: string, part: string, faces: Face[], w: Weigh, root: Field | null = null, soften?: (p: V3, n: V3) => V3): void {
    let vol = 0;
    for (const [a, b, c] of faces) vol += dot(a, cross(b, c));
    const from = this.tris.length;
    for (const [a, b0, c0, col] of faces) {
      const [b, c] = vol < 0 ? [c0, b0] : [b0, c0], n = cross(sub(b, a), sub(c, a));
      if (len(n) < 1e-11) continue;
      const u = norm(n), v = (p: V3): Vert => ({ p, n: soften ? soften(p, u) : u, w: typeof w === 'number' ? new Map([[w, 1]]) : w(p), f: 0 });
      this.tris.push({ v: [v(a), v(b), v(c)], part, c: col });
    }
    this.pieces.push({ name, part, from, to: this.tris.length, root });
  }
  /** A skin: both halves of a blended volume. `tone` colours a facet by its middle. */
  skin(name: string, part: string, s: Shell, blobs: Blob[], soft: number | ((p: V3) => number), tone: (p: V3, n: V3) => V3, root: Field | null = null, round = 0.5, lean: Blob[] = blobs, under?: Weights): void {
    const w = (p: V3): Map<number, number> => { const m = pull(lean, [Math.abs(p[0]), p[1], p[2]], typeof soft === 'number' ? soft : soft(p)), o = p[0] < 0 ? new Map([...m].map(([b, x]) => [this.swap(b), x])) : m; return under ? under(p, o) : o; };
    const f = blend(blobs);
    this.skins.push((p) => f([Math.abs(p[0]), p[1], p[2]]));
    const own = s.p.map((p) => { const n = norm(slope(f, [Math.abs(p[0]), p[1], p[2]], 0.004)); return [p[0] < 0 ? -n[0] : n[0], n[1], n[2]] as V3; }), held = s.p.map(w), at = new Map(s.p.map((p, i) => [p, i]));
    this.add(name, part, s.t.map(([a, b, c]) => { const [p, q, r] = [s.p[a]!, s.p[b]!, s.p[c]!], mid = [0, 1, 2].map((k) => (p[k]! + q[k]! + r[k]!) / 3) as V3; return [p, q, r, tone(mid, norm(cross(sub(q, p), sub(r, p))))]; }), (p) => held[at.get(p)!]!, root, (p, n) => norm(mix3(n, own[at.get(p)!]!, round)));
  }
  /** How a skin's own corners are weighted. */
  held(lean: Blob[], soft: number | ((p: V3) => number)): (p: V3) => Map<number, number> {
    return (p) => { const m = pull(lean, [Math.abs(p[0]), p[1], p[2]], typeof soft === 'number' ? soft : soft(p)); return p[0] < 0 ? new Map([...m].map(([b, x]) => [this.swap(b), x])) : m; };
  }
  /** A piece growing out of a skin: its root moves with the skin round it, and from `over` metres out it goes with `bone`. */
  grown(f: Field, held: (p: V3) => Map<number, number>, bone: number, over: number): (p: V3) => Map<number, number> {
    return (p) => mixed(held(p), new Map([[bone, 1]]), Math.max(0, Math.min(1, f([Math.abs(p[0]), p[1], p[2]]) / over)));
  }
  finish(names: readonly string[], marks: Mark[], hide: string[], mottle: Record<string, number> = {}): Baked {
    const loose = [...new Set(this.tris.map((t) => t.part))];
    const done = lay(this.tris, marks, hide, (v) => names[[...v.w].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0]]!, loose);
    const pos: number[] = [], nor: number[] = [], col: number[] = [], bon: number[] = [], wgt: number[] = [], idx: number[] = [], seen = new Map<string, number>();
    for (const q of done) {
      const n = norm(cross(sub(q.v[1].p, q.v[0].p), sub(q.v[2].p, q.v[0].p))), m = n[0] * 91.7 + n[1] * 47.3 + n[2] * 73.1, tone = 1 + (mottle[q.part] ?? 0) * (2 * (Math.sin(m * 437.5) * 43758.5 % 1 + 1) % 2 - 1), c = q.c.map((x) => Math.min(255, Math.max(0, Math.round(x * tone))));
      for (const v of q.v) {
        const w = [...v.w].filter((x) => x[1] > 0.001).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 2), w0 = w.length > 1 ? Math.round((w[0]![1] / (w[0]![1] + w[1]![1])) * 255) : 255, k = [...v.p.map((x) => x.toFixed(6)), ...v.n.map((x) => x.toFixed(3)), ...c, w[0]![0], w0].join();
        let i = seen.get(k);
        if (i === undefined) (seen.set(k, (i = pos.length / 3)), pos.push(...v.p), nor.push(...norm(v.n)), col.push(...c), bon.push(w[0]![0], w[1]?.[0] ?? w[0]![0]), wgt.push(w0, 255 - w0));
        idx.push(i);
      }
    }
    const frames: number[] = [], I = new THREE.Matrix4();
    for (let b = 0; b < names.length; b++) pushMatrix(frames, I, I);
    return { positions: new Float32Array(pos), normals: new Float32Array(nor), colors: new Uint8Array(col), bones: new Uint8Array(bon), weights: new Uint8Array(wgt), index: new Uint32Array(idx), frames: new Float32Array(frames), boneCount: names.length, clips: [{ name: 'rest', start: 0, count: 1, seconds: 1 / 60 }], fps: 60 };
  }
}

type Weights = (p: V3, own: Map<number, number>) => Map<number, number>;
function mixed(a: Map<number, number>, b: Map<number, number>, k: number): Map<number, number> { const o = new Map<number, number>(); for (const [x, w] of a) o.set(x, w * (1 - k)); for (const [x, w] of b) o.set(x, (o.get(x) ?? 0) + w * k); return o; }

// ---------- shapes ----------
/** Rings of points joined into a closed piece; `col(i, k)` colours the band after ring i. */
export function loft(rings: V3[][], col: (i: number, k: number) => V3): Face[] {
  const out: Face[] = [], n = rings[0]!.length, mid = (r: V3[]): V3 => [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k]!, 0) / n) as V3;
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) {
    const m = (k + 1) % n, [a, b, c, d] = [rings[i]![k]!, rings[i]![m]!, rings[i + 1]![m]!, rings[i + 1]![k]!], q = col(i, k);
    (i + k) % 2 ? out.push([a, b, d, q], [b, c, d, q]) : out.push([a, b, c, q], [a, c, d, q]);
  }
  const a = mid(rings[0]!), z = mid(rings.at(-1)!);
  for (let k = 0; k < n; k++) (out.push([a, rings[0]![(k + 1) % n]!, rings[0]![k]!, col(0, k)]), out.push([z, rings.at(-1)![k]!, rings.at(-1)![(k + 1) % n]!, col(rings.length - 2, k)]));
  return out;
}
/** A tube along points with a radius at each; `up` steadies its turning. */
export function tube(at: V3[], r: number[], sides: number, col: (i: number, k: number) => V3, up: V3 = [0.02, 1, 0.03], flat = 1): Face[] {
  let u = up;
  return loft(at.map((p, i) => {
    const d = norm(sub(at[Math.min(at.length - 1, i + 1)]!, at[Math.max(0, i - 1)]!)), s = norm(cross(u, d));
    u = cross(d, s);
    return Array.from({ length: sides }, (_, k) => { const a = (k / sides) * Math.PI * 2; return plus(plus(p, s, Math.cos(a) * r[i]!), u, Math.sin(a) * r[i]! * flat); });
  }), col);
}
/** A leaf with thickness (an ear, a feather): `at(t)` its middle line root to tip, `side` across it, `wide(t)` its half width;
 *  `cup` bows its edges toward `face` (share of the width). Its `face` side takes the first colour. */
export function leaf(o: { at: (t: number) => V3; face: (t: number) => V3; wide: (t: number) => number; thick: number; cup?: number; rows: number; cols?: number; col: (front: boolean, i: number, k: number) => V3 }): Face[] {
  const out: Face[] = [], n = o.cols ?? 2, front: V3[][] = [], back: V3[][] = [];
  for (let i = 0; i <= o.rows; i++) {
    const t = i / o.rows, p = o.at(t), d = norm(sub(o.at(Math.min(1, t + 0.02)), o.at(Math.max(0, t - 0.02)))), s = norm(cross(o.face(t), d)), f = cross(d, s), w = Math.max(o.wide(t), 0.0006);
    const row = (side: number): V3[] => Array.from({ length: n + 1 }, (_, k) => { const x = (k / n) * 2 - 1, edge = 1 - 0.75 * Math.abs(x) ** 2; return plus(plus(p, s, x * w), f, (o.cup ?? 0) * w * x * x + side * o.thick * edge * (1 - 0.6 * t)); });
    front.push(row(0.5)); back.push(row(-0.5));
  }
  const quad = (a: V3, b: V3, c: V3, d: V3, q: V3, turn: boolean): void => void (turn ? out.push([a, b, d, q], [b, c, d, q]) : out.push([a, b, c, q], [a, c, d, q]));
  for (let i = 0; i < o.rows; i++) {
    for (let k = 0; k < n; k++) (quad(front[i]![k]!, front[i]![k + 1]!, front[i + 1]![k + 1]!, front[i + 1]![k]!, o.col(true, i, k), k * 2 < n), quad(back[i]![k + 1]!, back[i]![k]!, back[i + 1]![k]!, back[i + 1]![k + 1]!, o.col(false, i, k), k * 2 >= n));
    quad(back[i]![0]!, front[i]![0]!, front[i + 1]![0]!, back[i + 1]![0]!, o.col(false, i, 0), true);
    quad(front[i]![n]!, back[i]![n]!, back[i + 1]![n]!, front[i + 1]![n]!, o.col(false, i, n - 1), true);
  }
  for (let k = 0; k < n; k++) (quad(front[0]![k + 1]!, front[0]![k]!, back[0]![k]!, back[0]![k + 1]!, o.col(false, 0, k), true), quad(front[o.rows]![k]!, front[o.rows]![k + 1]!, back[o.rows]![k + 1]!, back[o.rows]![k]!, o.col(false, o.rows - 1, k), true));
  return out;
}
/** A path along a skin from `p` toward `to` for `long` metres; `high(t)` lifts it off, `t` 0 to 1; it climbs onto `later` as it goes. Gives the place and the skin's facing. */
function follow(on: Field, p: V3, to: V3 | ((p: V3) => V3), long: number, high: (t: number) => number, later: Field = on): { at: (t: number) => V3; face: (t: number) => V3 } {
  const n = 12, P: V3[] = [], N: V3[] = [];
  let q = p;
  for (let i = 0; i <= n; i++) {
    const m = Math.min(1, Math.max(0, (i / n - 0.1) / 0.4)), f: Field = later === on ? on : (q) => lerp(on(q), later(q), m);
    for (let k = 0; k < 4; k++) { const g = slope(f, q, 0.003); q = plus(q, norm(g), -f(q) / Math.max(0.4, len(g))); }
    const u = norm(slope(f, q, 0.008)), d0 = typeof to === 'function' ? to(q) : to, d = norm(plus(d0, u, -dot(d0, u)));
    P.push(plus(q, u, high(i / n))); N.push(u);
    q = plus(q, d, long / n);
  }
  const mid = (l: V3[], t: number): V3 => { const x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x); return mix3(l[i]!, l[i + 1]!, x - i); };
  return { at: (t) => mid(P, t), face: (t) => norm(mid(N, t)) };
}
/** Where a line from outside first meets a skin. */
export function touch(f: Field, from: V3, dir: V3): V3 { const d = norm(dir); let p = from; for (let i = 0; i < 400; i++) { const x = f(p); if (x < 0.0002) break; p = plus(p, d, Math.max(0.0004, x * 0.6)); } return p; }

/** An eye set in the skin: a lid ring standing up from it (heavier above), the eyeball inside, a glint. */
function eye(g: Figure, f: Field, at: V3, r: number, bone: number, o: { lid: string; ball: string; pupil?: string; tilt?: number; tall?: number; hood?: number }): void {
  const p0 = touch(f, [at[0] + 0.2, at[1], at[2]], [-1, 0, 0]), n0 = norm(slope(f, p0, 0.004));
  for (const s of [1, -1]) {
    const p = flip(p0, s), n = flip(n0, s), fwd = norm(sub([0, o.tilt ?? 0, 1], [n[0] * dot([0, o.tilt ?? 0, 1], n), n[1] * dot([0, o.tilt ?? 0, 1], n), n[2] * dot([0, o.tilt ?? 0, 1], n)])), up0 = cross(n, fwd), up = up0[1] < 0 ? (up0.map((x) => -x) as V3) : up0, tall = o.tall ?? 0.78;
    const ring = (rr: number, lift: (y: number) => number, k = 10, c: [number, number] = [0, 0]): V3[] => Array.from({ length: k }, (_, i) => { const a = (i / k) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), pt = Math.abs(x) ** 3 * 0.16; return plus(plus(plus(p, fwd, (x * (1 + pt) * rr + c[0]) * r), up, (y * tall * rr + c[1]) * r), n, lift(y) * r); });
    const lid = rgb(o.lid), hood = o.hood ?? 0.3, ball: Field = (q) => { const e = sub(q, p), h = dot(e, n); return (Math.hypot(Math.sqrt(Math.max(0, dot(e, e) - h * h)) / (0.97 * r), (h / r - 0.1) / 0.42) - 1) * 0.01; };
    g.add('lid', 'eye', loft([ring(1.1, () => -0.7), ring(1.5, (y) => -0.1 + 0.05 * y), ring(1.22, (y) => 0.36 + hood * Math.max(0, y)), ring(0.92, (y) => 0.3 + hood * Math.max(0, y)), ring(0.86, () => -0.45)], (i) => (i === 2 ? (lid.map((x) => x * 0.72) as V3) : lid)), bone, f);
    g.add('eyeball', 'eye', loft([ring(0.7, () => -0.6), ring(0.97, () => 0.1), ring(0.7, () => 0.34), ring(0.3, () => 0.46)], () => rgb(o.ball)), bone, f);
    if (o.pupil) g.add('pupil', 'eye', loft([ring(0.44, () => 0.2), ring(0.46, () => 0.5), ring(0.3, () => 0.56)], () => rgb(o.pupil!)), bone, ball);
    const lift = o.pupil ? 0.44 : 0.3, off: [number, number] = o.pupil ? [0.15, 0.17] : [0.22, 0.24];
    g.add('glint', 'eye', loft([ring(0.16, () => lift, 5, off), ring(0.13, () => lift + (o.pupil ? 0.22 : 0.16), 5, off)], () => [214, 212, 204]), bone, ball);
  }
}
/** A cloven foot: two claws and two dewclaws behind, under a pastern that ends at `c`. */
function cloven(g: Figure, f: Field, c: V3, toe: number, heel: number, w: number, bone: number, past: number, horn: V3, dew: { y: number; z: number; r: number }, held: (p: V3) => Map<number, number>): void {
  const root: Field = (p) => f([Math.abs(p[0]), p[1], p[2]]);
  for (const s of [1, -1]) {
    for (const k of [1, -1]) {
      // Outline of a claw from above, as [across from the cleft, along]; both claws curve in at the tip.
      const out: [number, number][] = [[0.05, 0], [0.62, 0.02], [0.98, 0.3], [0.9, 0.66], [0.42, 1], [0.1, 0.94], [0.05, 0.5]];
      const row = (y: number, grow: number, lean: number): V3[] => out.map(([a, b]) => [s * (c[0] + k * (0.0022 + a * w * grow)), y, lerp(heel, toe, 0.5 + (b - 0.5) * grow) - lean]);
      const top = c[1];
      g.add('claw', 'horn', loft([row(0, 0.95, 0), row(top * 0.22, 1, 0.001), row(top * 0.95, 0.8, (toe - heel) * 0.13), row(top * 1.35, 0.5, (toe - heel) * 0.16)], (i) => (horn.map((x) => x * [0.86, 1, 1.12][i]!) as V3)), g.grown(root, held, s > 0 ? bone : g.swap(bone), 0.004), root);
      const d: V3 = [s * (c[0] + k * w * 0.62), dew.y, dew.z];
      g.add('dewclaw', 'horn', tube([plus(d, [0, dew.r * 0.9, dew.r * 1.6]), d, plus(d, [0, -dew.r * 1.5, -dew.r * 0.75])], [dew.r * 0.7, dew.r, dew.r * 0.4], 5, () => horn), g.grown(root, held, s > 0 ? past : g.swap(past), 0.02), root);
    }
  }
}
/** Clumps over a skin (locks of wool, shingled feathers): flattened balls set on it, their long way along `grain`. */
function clumps(base: Blob[], pick: (p: V3, n: V3) => { gap: number; r: V3; off: number; lift: number } | null, grain: (p: V3, n: V3) => V3, box: [V3, V3], step: number, seed: number): { all: Blob; at: V3[] } {
  const f = blend(base), s = meshHalf(f, box[0], box[1], step), rand = rng(seed), order = s.p.map((p) => [rand(), p] as const).sort((a, b) => a[0] - b[0]), at: V3[] = [], gaps: number[] = [], near = new Map<number, Field[]>(), CELL = 0.03, FAR = 0.02, cell = (x: number, y: number, z: number): number => (Math.floor(x / CELL) + 50) * 40000 + (Math.floor(y / CELL) + 50) * 200 + Math.floor(z / CELL) + 100;
  for (const [, p] of order) {
    const n = norm(slope(f, p, 0.004)), q = pick(p, n);
    if (!q || at.some((o, i) => Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) < Math.min(q.gap, gaps[i]!) || Math.hypot(o[0] + p[0], o[1] - p[1], o[2] - p[2]) < q.gap * 0.6) || (p[0] > 0.0002 && p[0] < q.gap * 0.45)) continue;
    at.push(p); gaps.push(q.gap);
    const g0 = grain(p, n), t0 = norm(plus(g0, n, -dot(g0, n))), a = q.lift + (rand() - 0.5) * 0.15, t = norm(plus([t0[0] * Math.cos(a), t0[1] * Math.cos(a), t0[2] * Math.cos(a)], n, Math.sin(a))), sd = norm(cross(n, t)), o = cross(t, sd), k = 0.85 + rand() * 0.3, c = plus(p, n, q.off * k), r = q.r.map((x) => x * k) as V3, R = Math.max(...r), d: Field = (v) => {
      const e = sub(v, c), L = len(e);
      if (L > R + FAR) return FAR;
      const x = dot(e, t) / r[0], y = dot(e, sd) / r[1], z = dot(e, o) / r[2], k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2]);
      return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
    }, m = R + FAR + CELL;
    for (let x = c[0] - m; x < c[0] + m; x += CELL) for (let y = c[1] - m; y < c[1] + m; y += CELL) for (let z = c[2] - m; z < c[2] + m; z += CELL) { const i = cell(x, y, z), l = near.get(i); l ? l.push(d) : near.set(i, [d]); }
  }
  const M = 0.004;
  return { at, all: { bone: 0, melt: M, d: (p) => { const q: V3 = [Math.abs(p[0]), p[1], p[2]]; let v = FAR; for (const g of near.get(cell(...q)) ?? []) { const e = g(q), h = Math.max(M - Math.abs(v - e), 0) / M; v = Math.min(v, e) - h * h * M * 0.25; } return v; } } };
}
const nearest = (at: V3[], p: V3): number => { let b = 0, d = 9; const x = Math.abs(p[0]); at.forEach((q, i) => { const e = Math.hypot(q[0] - x, q[1] - p[1], q[2] - p[2]); if (e < d) (d = e), (b = i); }); return b; };
const speck = (i: number, seed = 0): number => { const h = Math.sin(i * 127.1 + seed * 311.7) * 43758.5; return h - Math.floor(h); };
const tint = (c: V3, k: number): V3 => c.map((x) => Math.min(255, Math.max(0, x * k))) as V3;

// ---------- the four-legged skeleton ----------
type Joints = Record<'body' | 'hind' | 'chest' | 'neck1' | 'neck2' | 'neck3' | 'head' | 'tail1' | 'tail2' | 'tail3' | 'tail4' | 'scap' | 'shoulder' | 'elbow' | 'knee' | 'ffet' | 'fhoof' | 'hip' | 'stifle' | 'hock' | 'hfet' | 'hhoof', V3> & { ftoe: number; fheel: number; htoe: number; hheel: number; muzzle: V3; tailEnd: V3; withers: number };
/** The pig's and the sheep's bones: the four-legged ones and an ear each side. */
export const FARM_BONES: readonly string[] = [...BONES, 'ear_l', 'ear_r'];
const EAR = BONES.length;
/** An animal's own joints on `quadruped.ts`'s bones, so its gaits can move them. */
export function skeletonOf(j: Joints): Skeleton {
  const v = (p: V3, s = 1): THREE.Vector3 => new THREE.Vector3(p[0] * s, p[1], p[2]), head = {} as Record<BoneName, THREE.Vector3>, toe = {} as Record<LegId, THREE.Vector3>, heel = {} as typeof toe, ln = {} as Skeleton['len'];
  for (const k of ['body', 'hind', 'chest', 'neck1', 'neck2', 'neck3', 'head', 'tail1', 'tail2', 'tail3', 'tail4'] as const) head[k] = v(j[k]);
  for (const s of ['l', 'r'] as const) {
    const m = s === 'l' ? 1 : -1;
    for (const [k, n] of [['scap', `scap_${s}`], ['shoulder', `humerus_${s}`], ['elbow', `forearm_${s}`], ['knee', `cannon_f${s}`], ['ffet', `pastern_f${s}`], ['fhoof', `hoof_f${s}`], ['hip', `femur_${s}`], ['stifle', `tibia_${s}`], ['hock', `cannon_h${s}`], ['hfet', `pastern_h${s}`], ['hhoof', `hoof_h${s}`]] as const) head[n] = v(j[k], m);
    toe[`f${s}`] = v([j.fhoof[0], 0, j.ftoe], m); heel[`f${s}`] = v([j.fhoof[0], 0, j.fheel], m); toe[`h${s}`] = v([j.hhoof[0], 0, j.htoe], m); heel[`h${s}`] = v([j.hhoof[0], 0, j.hheel], m);
    const d = (a: BoneName, b: BoneName): number => head[a].distanceTo(head[b]);
    ln[`f${s}`] = [d(`humerus_${s}`, `forearm_${s}`), d(`forearm_${s}`, `cannon_f${s}`), d(`cannon_f${s}`, `pastern_f${s}`)];
    ln[`h${s}`] = [d(`femur_${s}`, `tibia_${s}`), d(`tibia_${s}`, `cannon_h${s}`), d(`cannon_h${s}`, `pastern_h${s}`)];
  }
  const size = j.withers / 1.55;
  return { build: { size, leg: 1, neck: 1, length: 1, girth: 1, head: 1, neckLean: 52 }, head, muzzle: v(j.muzzle), tailEnd: v(j.tailEnd), toe, heel, len: ln, withers: j.withers };
}
export interface Made { /** The chicken's joints, standing (the left side's). */ joints?: Record<string, V3>; baked: Baked; figure: Figure; bones: readonly string[]; skeleton?: Skeleton; /** Where each ear turns, left and right (pig and sheep). */ ears?: [V3, V3]; /** Ears that stand up (the pig's) tip forward; ears out to the side swing forward. */ upright?: boolean }

// ---------- pig ----------
export interface PigCoat { hide: string; snout: string; horn: string; bristle: string; ear: string; lid: string; marks: (skin: string[]) => Mark[] }
const PIG: Joints = {
  body: [0, 0.5, -0.05], hind: [0, 0.54, -0.26], chest: [0, 0.52, 0.14], neck1: [0, 0.56, 0.3], neck2: [0, 0.57, 0.38], neck3: [0, 0.58, 0.44], head: [0, 0.585, 0.5],
  tail1: [0, 0.605, -0.59], tail2: [0, 0.6, -0.6], tail3: [0, 0.6, -0.63], tail4: [0, 0.58, -0.65], tailEnd: [0, 0.55, -0.66], muzzle: [0, 0.44, 0.86],
  scap: [0.1, 0.64, 0.2], shoulder: [0.115, 0.48, 0.32], elbow: [0.112, 0.34, 0.22], knee: [0.108, 0.195, 0.25], ffet: [0.106, 0.08, 0.245], fhoof: [0.106, 0.045, 0.262], ftoe: 0.312, fheel: 0.222,
  hip: [0.1, 0.56, -0.36], stifle: [0.125, 0.4, -0.25], hock: [0.106, 0.235, -0.475], hfet: [0.104, 0.08, -0.45], hhoof: [0.104, 0.045, -0.433], htoe: -0.383, hheel: -0.473, withers: 0.74,
};
export function buildPig(c: PigCoat): Made {
  const g = new Figure(FARM_BONES), j = PIG, ears: V3[] = [];
  const skin: Blob[] = [
    ball(B.body, [0, 0.515, -0.08], [0.178, 0.2, 0.36], 0.03),
    ball(B.body, [0, 0.425, -0.09], [0.165, 0.16, 0.3], 0.08),
    ball(B.chest, [0, 0.53, 0.2], [0.158, 0.215, 0.23], 0.09),
    ball(B.hind, [0, 0.52, -0.38], [0.165, 0.185, 0.21], 0.09),
    limb(B.neck1, [0, 0.555, 0.28], [0, 0.565, 0.44], 0.172, 0.135, 0.08, 0.9),
    // The head: skull, a long wedge to the snout, brows, jowls.
    ball(B.head, [0, 0.585, 0.54], [0.092, 0.108, 0.115], 0.06),
    limb(B.head, [0, 0.545, 0.57], [0, 0.46, 0.8], 0.086, 0.044, 0.06, 0.96),
    limb(B.head, [0, 0.49, 0.56], [0, 0.435, 0.765], 0.062, 0.031, 0.03),
    both(ball(B.head, [0.052, 0.5, 0.54], [0.05, 0.068, 0.085], 0.04)),
    both(ball(B.head, [0.056, 0.605, 0.602], [0.026, 0.022, 0.034], 0.025)),
    // Shoulders and hams lie nearly flush in the flank, and the legs run on from them.
    both(ball(B.humerus_l, [0.098, 0.46, 0.245], [0.08, 0.16, 0.115], 0.04, -0.15)),
    both(limb(B.forearm_l, j.elbow, j.knee, 0.063, 0.037, 0.045)),
    both(limb(B.cannon_fl, j.knee, j.ffet, 0.0375, 0.0285, 0.015)),
    both(limb(B.pastern_fl, j.ffet, [0.106, 0.048, 0.258], 0.0295, 0.0335, 0.015)),
    both(ball(B.femur_l, [0.092, 0.465, -0.385], [0.09, 0.172, 0.148], 0.042, 0.25)),
    both(limb(B.tibia_l, [0.112, 0.4, -0.365], j.hock, 0.088, 0.039, 0.05, 0.85)),
    both(limb(B.cannon_hl, j.hock, j.hfet, 0.037, 0.029, 0.014)),
    both(limb(B.pastern_hl, j.hfet, [0.104, 0.048, -0.436], 0.03, 0.034, 0.015)),
  ];
  const f = blend(skin), hide = rgb(c.hide), headward = (p: V3): number => p[2] - 0.45, nape = (p: V3): boolean => p[0] < 0.05 && p[1] > 0.62 && p[2] > 0.12 && p[2] < 0.56;
  const s = mirror(thin(meshHalf(f, [0, -0.02, -0.66], [0.24, 0.8, 0.92], 0.0125), 1330, (p) => (nape(p) ? 4 : headward(p) > 0.05 ? 2.6 : p[1] < 0.3 ? 1.9 : 1), (p) => (nape(p) ? 0.032 : headward(p) > 0.05 ? 0.07 : p[1] < 0.3 ? 0.08 : 0.15)));
  // Stiffer round the head and the feet, which carry ears and claws.
  const soft = (p: V3): number => (p[1] < 0.13 ? 0.012 : lerp(0.055, 0.016, Math.max(0, Math.min(1, (p[2] - 0.4) / 0.08))));
  // Each foot's own bone carries the skin inside its claws.
  const lean = [...skin, both(ball(B.hoof_fl, [0.106, 0.024, 0.262], [0.05, 0.036, 0.06])), both(ball(B.hoof_hl, [0.104, 0.024, -0.433], [0.05, 0.036, 0.06]))], held = g.held(lean, soft);
  g.skin('skin', 'hide', s, skin, soft, () => hide, null, 0.5, lean);
  // The snout: a disc with its own rim and two nostrils sunk into it.
  const ax = norm([0, -0.2, 1]), sc: V3 = [0, 0.4515, 0.838], up = cross(ax, [1, 0, 0]).map((x) => -x) as V3;
  const disc: Blob = { bone: B.head, melt: 0, d: (p) => { const q = sub(p, sc), h = dot(q, ax), v = dot(q, up), r = Math.hypot(q[0] / 1.08, v) - 0.0485 + 0.005 * Math.cos(Math.atan2(v, Math.abs(q[0])) * 2), z = Math.abs(h) - 0.02; return Math.min(Math.max(r + 0.008, z + 0.008), 0) + Math.hypot(Math.max(r + 0.008, 0), Math.max(z + 0.008, 0)) - 0.008; } };
  const nose = [disc, { ...both(ball(B.head, plus(plus(sc, ax, 0.02), [0.0215, 0.003, 0]), [0.0095, 0.013, 0.013], 0.003)), cut: true }];
  const inNose: Field = (p) => Math.hypot((Math.abs(p[0]) - 0.0215) / 0.0098, dot(sub(p, plus(sc, [0, 0.003, 0])), up) / 0.0145) - 1;
  g.skin('snout', 'snout', mirror(thin(meshHalf(blend(nose), [0, 0.37, 0.79], [0.08, 0.53, 0.89], 0.0042), 170, () => 5, () => 0.05)), nose, 0.05, () => rgb(c.snout), f, 0.35);
  eye(g, f, [0, 0.578, 0.628], 0.0125, B.head, { lid: c.lid, ball: '#1c1613', tilt: -0.3, tall: 0.8, hood: 0.35 });
  // Ears: broad at the root, standing up and leaning forward, the tip nodding over.
  const ear = rgb(c.ear), outer = tint(hide, 0.94);
  for (const m of [1, -1]) {
    const r0 = touch(f, [0.075, 0.8, 0.525], [0, -1, 0]), root = flip(plus(r0, [0, -0.02, 0]), m);
    ears.push(root);
    g.add('ear', 'ear', leaf({ at: (t) => plus(root, [m * (0.06 * t - 0.02 * t * t), 0.142 * t - 0.055 * t ** 3, 0.012 * t + 0.092 * t ** 2.2]), face: (t) => norm([m * 0.62, -0.05 - 0.6 * t, 1]), wide: (t) => 0.062 * Math.sin(Math.PI * Math.min(1, 0.27 + 0.72 * t)) ** 0.8 * (1 - 0.05 * t), thick: 0.015, cup: 0.42, rows: 5, cols: 4, col: (front, i, k) => (front && k > 0 && k < 3 && i > 0 ? ear : outer) }), g.grown(f, held, EAR + (m > 0 ? 0 : 1), 0.03), f);
  }
  cloven(g, f, [0.106, 0.045, 0], 0.312, 0.222, 0.0345, B.hoof_fl, B.pastern_fl, rgb(c.horn), { y: 0.064, z: 0.222, r: 0.0095 }, held);
  cloven(g, f, [0.104, 0.045, 0], -0.383, -0.473, 0.033, B.hoof_hl, B.pastern_hl, rgb(c.horn), { y: 0.066, z: -0.474, r: 0.0095 }, held);
  // Bristles: tufts leaning back in a row from the poll to the loins, tallest over the shoulder.
  const br = rgb(c.bristle), rand = rng(11);
  for (let i = 0; i < 42; i++) {
    const z = lerp(0.52, -0.3, i / 41), top = touch(f, [0, 0.95, z], [0, -1, 0]), h = 0.018 + 0.026 * Math.exp(-(((z - 0.2) / 0.2) ** 2)) * (0.8 + 0.4 * rand()), x = (rand() - 0.5) * 0.012;
    g.add('bristle', 'hair', leaf({ at: (t) => [x + (i % 2 ? 0.004 : -0.004) * (1 + t), top[1] - 0.022 + (h + 0.02) * t * (1.25 - 0.45 * t), z - (0.02 + h * 1.15) * t], face: () => [1, 0, 0], wide: (t) => 0.019 * (1 - t) ** 0.6, thick: 0.012, rows: 2, cols: 2, col: () => tint(br, 0.9 + 0.25 * speck(i)) }), (p) => { const on = touch(f, [0, 0.95, p[2]], [0, -1, 0]); return held(on); }, f);
  }
  // The tail: one turn of a corkscrew and a tuft.
  const tr = touch(f, [0, 0.6, -0.9], [0, 0, 1]), tail = Array.from({ length: 17 }, (_, i): V3 => { const t = i / 16, a = t * Math.PI * 2.7, r = 0.03 * Math.min(1, t * 3); return [Math.sin(a) * r, tr[1] + 0.012 - 0.045 * t + (1 - Math.cos(a)) * r * 0.9, tr[2] + 0.025 - 0.095 * t]; });
  g.add('tail', 'hide2', tube(tail, tail.map((_, i) => lerp(0.0135, 0.0062, i / 16)), 6, () => tint(hide, 0.96)), g.grown(f, held, B.tail1, 0.02), f);
  const end = tail.at(-1)!, go = norm(sub(end, tail.at(-2)!));
  g.add('tail tuft', 'hair', leaf({ at: (t) => plus(plus(end, go, -0.012 + 0.05 * t), [0, -0.018 * t * t, 0]), face: () => [1, 0, 0], wide: (t) => 0.011 * Math.sin(Math.PI * (0.22 + 0.76 * t)), thick: 0.008, rows: 3, cols: 2, col: () => br }), B.tail1, null);
  // The mouth: a dark line from under the snout back to the cheek, turned up at its corner.
  const mouth: Mark = { colour: '#4a2c26', on: ['hide'], fine: 0.0055, true: true, at: (p) => { const y = 0.4365 + (0.8 - p[2]) * 0.24 + 1.6 * Math.max(0, 0.68 - p[2]) ** 1.5; return p[2] < 0.625 || p[2] > 0.84 || p[1] > 0.52 ? -1 : 0.003 * Math.min(1, (p[2] - 0.625) / 0.03) - Math.abs(p[1] - y); } };
  const nostrils: Mark = { colour: '#3a201c', on: ['snout'], fine: 0.006, at: (p) => (dot(sub(p, sc), ax) < 0.002 ? -1 : -inNose(p) * 0.01) };
  const marks = [...c.marks(['hide', 'hide2', 'ear']), mouth, nostrils];
  return { baked: g.finish(FARM_BONES, marks, ['hide'], { hide: 0.018, snout: 0.02 }), figure: g, bones: FARM_BONES, skeleton: skeletonOf(j), ears: ears as [V3, V3], upright: true };
}
const lumps = (p: V3, k: number, a = 0): number => Math.sin(p[0] * k + a) * 0.5 + Math.sin(p[2] * k * 1.13 + a * 2.1 + p[1] * k * 0.6) * 0.5;
const patch = (colour: string, on: string[], balls: [number, number, number, number][]): Mark => ({ colour, on, fine: 0.035, at: (p) => Math.max(...balls.map(([x, y, z, r]) => r - Math.hypot((p[0] - x) * 0.8, p[1] - y, p[2] - z))) + 0.018 * lumps(p, 34, 1) });
const under = (colour: string, y: number): Mark => ({ colour, on: ['hide'], fine: 0.05, at: (p) => (p[2] > 0.42 ? -1 : y - p[1] + 0.03 * Math.sin(p[2] * 9) - (Math.abs(p[0]) > 0.14 ? 0.05 : 0)) });
export const PIGS: Record<string, PigCoat> = {
  pink: { hide: '#bd9686', snout: '#b27d72', horn: '#6d5a4c', bristle: '#c2a48c', ear: '#b57f72', lid: '#9c7262', marks: () => [] },
  rusty: { hide: '#785140', snout: '#5f4339', horn: '#3b322c', bristle: '#483025', ear: '#8a6151', lid: '#583b2e', marks: (on) => [under('#87604a', 0.36), { colour: '#553b2f', on, fine: 0.05, at: (p) => (p[2] > 0.5 ? -1 : 0.13 - p[1] + 0.02 * lumps(p, 30)) }] },
  saddleback: { hide: '#3a3532', snout: '#5a4642', horn: '#4c443d', bristle: '#2a2523', ear: '#6d4d45', lid: '#2c2725', marks: () => [{ colour: '#c0a493', on: ['hide'], fine: 0.045, at: (p) => 0.115 - Math.abs(p[2] - 0.235 - 0.05 * (0.5 - p[1])) + 0.014 * lumps(p, 26, 2) }] },
  spotted: { hide: '#b79c86', snout: '#a5746a', horn: '#5d5046', bristle: '#6b5444', ear: '#b07c6c', lid: '#7e6453', marks: (on) => [patch('#453730', on, [[0.15, 0.62, -0.12, 0.13], [-0.16, 0.55, 0.08, 0.12], [0.12, 0.5, -0.45, 0.12], [-0.1, 0.62, -0.38, 0.11], [0.12, 0.6, 0.24, 0.085], [0.07, 0.62, 0.56, 0.075], [-0.16, 0.4, -0.2, 0.08], [0.17, 0.42, 0.05, 0.06], [-0.06, 0.52, 0.62, 0.05]])] },
};

// ---------- sheep ----------
export interface SheepCoat { wool: string; /** The shade between the locks. */ deep: string; face: string; horn: string; ear: string; eye: string; lid: string; ram?: boolean; marks?: Mark[] }
const SHEEP_AT: Joints = {
  body: [0, 0.47, -0.04], hind: [0, 0.5, -0.22], chest: [0, 0.48, 0.13], neck1: [0, 0.585, 0.24], neck2: [0, 0.625, 0.325], neck3: [0, 0.67, 0.385], head: [0, 0.735, 0.43],
  tail1: [0, 0.56, -0.41], tail2: [0, 0.52, -0.45], tail3: [0, 0.46, -0.465], tail4: [0, 0.4, -0.47], tailEnd: [0, 0.33, -0.465], muzzle: [0, 0.6, 0.68],
  scap: [0.08, 0.58, 0.18], shoulder: [0.092, 0.44, 0.29], elbow: [0.09, 0.325, 0.2], knee: [0.086, 0.195, 0.225], ffet: [0.085, 0.075, 0.22], fhoof: [0.085, 0.042, 0.234], ftoe: 0.276, fheel: 0.2,
  hip: [0.085, 0.51, -0.3], stifle: [0.102, 0.38, -0.2], hock: [0.085, 0.23, -0.385], hfet: [0.084, 0.075, -0.365], hhoof: [0.084, 0.042, -0.35], htoe: -0.308, hheel: -0.384, withers: 0.66,
};
export function buildSheep(c: SheepCoat): Made {
  const g = new Figure(FARM_BONES), j = SHEEP_AT, ears: V3[] = [], face = rgb(c.face);
  // Bare skin: the head and neck, and each leg, running up inside the fleece.
  const headSkin: Blob[] = [
    limb(B.neck2, [0, 0.58, 0.3], [0, 0.665, 0.4], 0.06, 0.052, 0.01),
    ball(B.head, [0, 0.728, 0.468], [0.055, 0.062, 0.075], 0.04, 0.3),
    limb(B.head, [0, 0.72, 0.495], [0, 0.614, 0.63], 0.05, 0.0325, 0.04, 0.84), ball(B.head, [0, 0.694, 0.565], [0.026, 0.024, 0.05], 0.03, 0.62),
    limb(B.head, [0, 0.672, 0.48], [0, 0.592, 0.625], 0.04, 0.021, 0.02),
    ball(B.head, [0, 0.612, 0.645], [0.0315, 0.029, 0.03], 0.02),
    both(ball(B.head, [0.028, 0.688, 0.49], [0.026, 0.042, 0.048], 0.025)),
    both(ball(B.head, [0.037, 0.738, 0.519], [0.018, 0.016, 0.027], 0.018, 0.5)),
  ];
  const hf = blend(headSkin);
  const legSkin: Blob[][] = [
    [limb(B.humerus_l, [0.088, 0.365, 0.215], j.elbow, 0.046, 0.05), limb(B.forearm_l, j.elbow, j.knee, 0.045, 0.0245, 0.02), ball(B.cannon_fl, [0.086, 0.198, 0.229], [0.0255, 0.03, 0.0275], 0.015), limb(B.cannon_fl, j.knee, j.ffet, 0.0225, 0.019, 0.01), limb(B.pastern_fl, j.ffet, [0.085, 0.046, 0.23], 0.0215, 0.0245, 0.01)],
    [limb(B.femur_l, [0.09, 0.405, -0.27], [0.094, 0.37, -0.28], 0.046, 0.05), limb(B.tibia_l, [0.094, 0.365, -0.285], j.hock, 0.05, 0.0265, 0.03, 0.85), ball(B.cannon_hl, [0.085, 0.238, -0.39], [0.0225, 0.032, 0.026], 0.015), limb(B.cannon_hl, j.hock, j.hfet, 0.0245, 0.0195, 0.01), limb(B.pastern_hl, j.hfet, [0.084, 0.046, -0.353], 0.0215, 0.0245, 0.01)],
  ];
  // The fleece: a rounded body, wool down to elbow and stifle, up the neck to the poll, a hanging tail; then locks all over it.
  const base: Blob[] = [
    ball(B.body, [0, 0.485, -0.06], [0.165, 0.158, 0.3], 0.03), ball(B.body, [0, 0.42, -0.05], [0.142, 0.125, 0.27], 0.06),
    ball(B.chest, [0, 0.49, 0.17], [0.14, 0.17, 0.17], 0.07), ball(B.hind, [0, 0.49, -0.27], [0.155, 0.158, 0.16], 0.07),
    limb(B.neck1, [0, 0.52, 0.22], [0, 0.6, 0.32], 0.135, 0.1, 0.06), limb(B.neck3, [0, 0.6, 0.32], [0, 0.685, 0.392], 0.1, 0.073, 0.04),
    ball(B.head, [0, 0.765, 0.43], [0.054, 0.036, 0.055], 0.03), ball(B.head, [0, 0.782, 0.478], [0.036, 0.022, 0.034], 0.02),
    both(ball(B.humerus_l, [0.088, 0.41, 0.23], [0.058, 0.1, 0.078], 0.05)), both(ball(B.femur_l, [0.092, 0.42, -0.28], [0.066, 0.118, 0.1], 0.05)),
    limb(B.tail1, [0, 0.57, -0.38], [0, 0.5, -0.45], 0.05, 0.045, 0.03), limb(B.tail3, [0, 0.5, -0.45], [0, 0.375, -0.46], 0.042, 0.03, 0.015),
  ];
  const locks = clumps(base, (p) => {
    const poll = p[1] > 0.7 && p[2] > 0.37, neck = p[2] > 0.27, k = poll ? 0.55 : neck ? 0.78 : p[2] < -0.42 ? 0.66 : 1;
    return { gap: 0.052 * k, r: [0.048 * k, 0.033 * k, 0.025 * k], off: 0.004 * k, lift: -0.34 };
  }, (p) => (p[1] > 0.7 && p[2] > 0.37 ? [p[0] * 6, -0.2, 1] : [p[0] * 1.2, -1, -0.35]), [[0, 0.24, -0.56], [0.24, 0.86, 0.56]], 0.012, 5);
  const wool = [...base, locks.all], ff = blend(wool), w = rgb(c.wool), deep = rgb(c.deep), bf = blend(base);
  // Wool gives over the body and holds firm on the poll. Skin inside it goes with the wool, so it can't work its way out.
  const give = (p: V3): number => lerp(0.1, 0.03, Math.max(0, Math.min(1, (p[2] - 0.36) / 0.06))), woolly = g.held(base, give), inside: Weights = (p, own) => mixed(own, woolly(p), Math.max(0, Math.min(1, -ff([Math.abs(p[0]), p[1], p[2]]) / 0.014)));
  g.skin('head', 'face', mirror(thin(meshHalf(hf, [0, 0.5, 0.22], [0.1, 0.83, 0.71], 0.0075), 560, () => 2.4, () => 0.05)), headSkin, 0.03, () => face, null, 0.5, headSkin, inside);
  g.skin('fleece', 'wool', mirror(thin(meshHalf(ff, [0, 0.22, -0.58], [0.26, 0.88, 0.58], 0.0085), 3800, (p) => (p[2] > 0.3 ? 1.5 : 1), () => 0.075)), wool, give, (p) => {
    const d = bf([Math.abs(p[0]), p[1], p[2]]), k = Math.max(0, Math.min(1, (d - 0.002) / 0.016));
    return tint(mix3(deep, w, k), 0.95 + 0.09 * speck(nearest(locks.at, p)));
  }, hf, 0.62, base);
  for (const s of legSkin) {
    const lf = blend(s), box: [V3, V3] = s === legSkin[0] ? [[0, 0.02, 0.1], [0.2, 0.5, 0.34]] : [[0, 0.02, -0.48], [0.2, 0.56, -0.14]];
    // Not on the middle plane: the half is a whole leg, mirrored as its own piece.
    const half = thin(meshHalf(lf, box[0], box[1], 0.0065), 260, (p) => (p[1] < 0.32 ? 2.2 : 0.6), (p) => (p[1] < 0.1 ? 0.03 : 0.065));
    const fore = s === legSkin[0], lean = [...s, fore ? ball(B.hoof_fl, [0.085, 0.022, 0.234], [0.04, 0.034, 0.055]) : ball(B.hoof_hl, [0.084, 0.022, -0.35], [0.04, 0.034, 0.055])], soft = (p: V3): number => (p[1] < 0.12 ? 0.01 : 0.03);
    g.skin('legs', 'face', mirror(half), s, soft, () => face, ff, 0.5, lean, inside);
    cloven(g, lf, fore ? [0.085, 0.042, 0] : [0.084, 0.042, 0], fore ? 0.276 : -0.308, fore ? 0.2 : -0.384, 0.0265, fore ? B.hoof_fl : B.hoof_hl, fore ? B.pastern_fl : B.pastern_hl, rgb(c.horn), { y: 0.06, z: fore ? 0.206 : -0.38, r: 0.007 }, g.held(lean, soft));
  }
  eye(g, hf, [0, 0.7245, 0.531], 0.0125, B.head, { lid: c.lid, ball: c.eye, tilt: -0.55, tall: 0.74, hood: 0.35 });
  const inner = rgb(c.ear), outer = tint(face, 0.96);
  for (const m of [1, -1]) {
    const root = flip(plus(touch(hf, [0.3, c.ram ? 0.737 : 0.742, 0.455], [-1, 0, 0]), [-0.016, 0, 0]), m), ram = !!c.ram;
    ears.push(root);
    g.add('ear', 'ear', leaf({ at: (t) => plus(root, ram ? [m * 0.135 * t, -0.006 * t - 0.012 * t * t, 0.004 * t] : [m * (0.128 * t - 0.01 * t * t), 0.018 * t - 0.05 * t * t, 0.02 * t - 0.028 * t * t]), face: (t) => norm([m * -0.1, 0.35 - 0.2 * t, 1]), wide: (t) => (ram ? 0.024 : 0.029) * Math.sin(Math.PI * Math.min(1, 0.2 + 0.77 * t)) ** 0.75, thick: 0.009, cup: 0.5, rows: 5, cols: 4, col: (front, i, k) => (front && k > 0 && k < 3 && i > 0 ? inner : outer) }), g.grown(hf, g.held(headSkin, 0.03), EAR + (m > 0 ? 0 : 1), 0.03), hf);
    if (c.ram) {
      // One turn of horn: up off the crown, back, down, forward and up again round the ear, opening outward; ridged, to a point.
      const n = 38, pts = [flip([0.018, 0.752, 0.476], m), ...Array.from({ length: n + 1 }, (_, i): V3 => { const t = i / n, a = 1.3 + t * 6.0, r = lerp(0.072, 0.062, t); return [m * (0.036 + 0.108 * t ** 0.62), 0.735 + Math.sin(a) * r, 0.452 + Math.cos(a) * r * 1.05]; })];
      g.add('horn', 'horn', tube(pts, pts.map((_, i) => (i ? lerp(0.0305, 0.0045, ((i - 1) / n) ** 1.15) * (i % 2 ? 0.95 : 1.05) : 0.026)), 8, (i) => tint(rgb(c.horn), (i % 2 ? 1.75 : 1.45) + 0.2 * (i / n)), [m, 0.01, 0.02]), B.head, hf);
    }
  }
  const nose: Mark = { colour: '#3b2f2b', on: ['face'], fine: 0.0035, true: true, at: (p) => { if (p[2] < 0.61) return -1; const u = Math.abs(p[0]), slit = 0.0042 - Math.abs((p[1] - 0.6185) - (u - 0.0125) * 0.95), l = 0.009 - Math.abs(u - 0.0145), cleft = Math.min(0.0017 - u, 0.0085 - Math.abs(p[1] - 0.602)); return p[2] < 0.645 ? Math.min(slit, l) : Math.max(Math.min(slit, l), cleft); } };
  const mouth: Mark = { colour: '#3b2f2b', on: ['face'], fine: 0.0035, true: true, at: (p) => (p[2] < 0.575 || p[1] > 0.66 || p[2] > 0.69 ? -1 : 0.0021 * Math.min(1, (p[2] - 0.575) / 0.02) - Math.abs(p[1] - (0.592 + (0.66 - p[2]) * 0.42))) };
  return { baked: g.finish(FARM_BONES, [...(c.marks ?? []), nose, mouth], ['face'], { face: 0.018, wool: 0.02 }), figure: g, bones: FARM_BONES, skeleton: skeletonOf(j), ears: ears as [V3, V3] };
}
export const SHEEP: Record<string, SheepCoat> = {
  white: { wool: '#cdc3af', deep: '#ada18a', face: '#b3a48f', horn: '#57493c', ear: '#a9826f', eye: '#241c14', lid: '#85745f' },
  'black-face': { wool: '#c6bca8', deep: '#a59a85', face: '#39332f', horn: '#2f2925', ear: '#5b463d', eye: '#15110e', lid: '#4a423c' },
  brown: { wool: '#68503f', deep: '#503d30', face: '#4a392e', horn: '#30261f', ear: '#7b5644', eye: '#17110c', lid: '#36251b' },
  ram: { wool: '#bdb09a', deep: '#998b75', face: '#8d7a66', horn: '#5d5040', ear: '#9b7462', eye: '#1f1811', lid: '#675645', ram: true },
};

// ---------- chicken ----------
export const FOWL_BONES = ['body', 'neck1', 'neck2', 'head', 'beak', 'tail', 'wing_l', 'wing_r', 'thigh_l', 'shank_l', 'foot_l', 'thigh_r', 'shank_r', 'foot_r'] as const;
const W = Object.fromEntries(FOWL_BONES.map((b, i) => [b, i])) as Record<(typeof FOWL_BONES)[number], number>;
/** Joints of the hen (the cock is the same bird, taller by `COCK`). */
export const FOWL: Record<string, V3> = { body: [0, 0.225, 0], neck1: [0, 0.265, 0.075], neck2: [0, 0.325, 0.108], head: [0, 0.378, 0.122], beak: [0, 0.378, 0.148], tail: [0, 0.265, -0.105], wing_l: [0.062, 0.26, 0.055], thigh_l: [0.04, 0.205, 0.012], shank_l: [0.043, 0.112, -0.012], foot_l: [0.044, 0.016, 0.008] };
export interface FowlCoat { cock?: boolean; body: string; edge: string; breast: string; hackle: string; hackleEdge: string; wing: string; bar: string; flight: string; tail: string; comb: string; leg: string; beak: string; eye: string; lobe: string; /** Dark bars or flecks through the feathers. */ fleck?: number }
export function buildChicken(c: FowlCoat): Made {
  const g = new Figure(FOWL_BONES), up = c.cock ? 0.028 : 0, J = Object.fromEntries(Object.entries(FOWL).map(([k, v]) => [k, [v[0], v[1] + (/shank|foot/.test(k) ? 0 : k === 'head' || k === 'beak' ? up * 2 : k === 'neck2' ? up * 1.6 : up), v[2] + (up && (k === 'head' || k === 'beak') ? 0.008 : 0)] as V3])) as typeof FOWL;
  const y = (v: number): number => v + up, hd = J.head!, n2 = J.neck2!;
  const base: Blob[] = [
    ball(W.body, [0, y(0.226), -0.012], [0.068, 0.07, 0.112], 0.02, -0.18), ball(W.body, [0, y(0.208), 0.055], [0.062, 0.068, 0.066], 0.04),
    ball(W.body, [0, y(0.196), -0.055], [0.058, 0.056, 0.068], 0.04),
    limb(W.neck1, [0, y(0.248), 0.062], n2, 0.052, 0.031, 0.035), limb(W.neck2, n2, plus(hd, [0, -0.012, -0.004]), 0.031, 0.021, 0.02),
    limb(W.tail, [0, y(0.25), -0.082], [0, y(0.297), -0.142], 0.046, 0.02, 0.03),
    both(ball(W.thigh_l, [0.04, y(0.172), 0.006], [0.031, 0.052, 0.043], 0.02, 0.2)), both(limb(W.thigh_l, [0.042, y(0.15), 0.002], [0.0432, 0.118 + up * 0.5, -0.01], 0.026, c.cock ? 0.0142 : 0.0115, 0.02)),
  ];
  const skull: Blob[] = [limb(W.neck2, plus(hd, [0, -0.03, -0.008]), plus(hd, [0, -0.012, -0.002]), 0.0205, 0.02), ball(W.head, plus(hd, [0, 0.002, 0.004]), [0.0205, 0.0215, 0.0265], 0.012), both(ball(W.head, plus(hd, [0.0095, -0.006, 0.012]), [0.0105, 0.0125, 0.014], 0.008))];
  // One field of weights for body, neck, hackles and skull, so they bend as one: loose along the neck, firm at the head and thighs.
  const part = (a: number, b: number, v: number): number => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
  const lean = [...base, ...skull], soft = (p: V3): number => 0.018 + 0.018 * part(y(0.2), y(0.25), p[1]) - 0.027 * part(hd[1] - 0.034, hd[1] - 0.012, p[1]), own = g.held(lean, soft);
  // The folded wing, and how far a point is from lying on it.
  const wingBall = ball(0, [0.0585, y(0.234), -0.018], [0.0165, 0.045, 0.064], 0, -0.32), offWing = (p: V3): number => wingBall.d([Math.abs(p[0]), p[1], p[2]]);
  // What lies under the wing stays with the body: the top of the thigh, the skin at the tail's root, the neck's at the shoulder. The skull is all head.
  const firm: Weights = (p, m) => {
    const o = new Map(m), move = (from: number, to: number, k: number): void => { const w = (o.get(from) ?? 0) * k; if (w > 0) o.set(from, o.get(from)! - w), o.set(to, (o.get(to) ?? 0) + w); }, by = part(0.046, 0.01, offWing(p));
    for (const b of [W.thigh_l, W.thigh_r]) move(b, W.body, part(y(0.14), y(0.176), p[1]));
    move(W.tail, W.body, 1 - part(0.098, 0.128, -p[2])); move(W.neck1, W.body, by); move(W.neck2, W.body, by);
    move(W.neck2, W.head, part(hd[1] - 0.026, hd[1] - 0.008, p[1]));
    // A corner can only follow two bones. Where three pull, the outer two give to the one between them, so none is dropped with a jolt.
    for (const [a, mid, b] of [[W.body, W.neck1, W.neck2], [W.thigh_l, W.body, W.neck1], [W.thigh_r, W.body, W.neck1], [W.thigh_l, W.body, W.thigh_r], [W.tail, W.body, W.thigh_l], [W.tail, W.body, W.thigh_r]] as const) { const k = Math.min(o.get(a) ?? 0, o.get(b) ?? 0); if (k > 0) o.set(a, o.get(a)! - k), o.set(b, o.get(b)! - k), o.set(mid, (o.get(mid) ?? 0) + 2 * k); }
    return o;
  }, held = (p: V3): Map<number, number> => firm(p, own(p));
  // Body feathers as shingles, each one's hind edge standing clear of the next.
  const shade = ball(0, [0.0585, y(0.232), -0.036], [0.08, 0.043, 0.084], 0, -0.32);
  const scal = clumps(base, (p) => (p[1] > hd[1] - 0.04 || (p[2] > 0.03 && p[1] > y(c.cock ? 0.2 : 0.214)) || (p[0] > 0.028 && shade.d(p) < 0) ? null : { gap: 0.0185, r: [0.0175, 0.0125, 0.0048], off: 0.0006, lift: 0.2 }), (p) => (p[2] > 0.05 ? [0, -1, -0.25] : [0, -0.42, -1]), [[0, 0.09, -0.17], [0.09, y(0.36), 0.14]], 0.005, 9);
  const body = [...base, scal.all], bf = blend(base), f = blend(body);
  const col = { body: rgb(c.body), edge: rgb(c.edge), breast: rgb(c.breast) };
  g.skin('body', 'plume', mirror(thin(meshHalf(f, [0, 0.085, -0.19], [0.1, y(0.42), 0.17], 0.0036), 2100, () => 3.2, () => 0.03)), body, soft, (p) => {
    const i = nearest(scal.at, p), q = scal.at[i]!, along = (p[2] > 0.05 ? q[1] - p[1] : q[2] - p[2]) / 0.0175, front = Math.max(0, Math.min(1, (p[2] - 0.01) / 0.05 + (y(0.2) - p[1]) * 6)), k = speck(i);
    if (p[1] > y(0.22) + Math.max(0, 0.07 - p[2]) * 0.6 && p[2] > 0.012) return tint(rgb(c.hackle), 0.78);
    const b = mix3(col.body, col.breast, front);
    return tint(mix3(b, col.edge, (along > 0.35 ? 0.75 : 0) * (c.fleck ? (k < c.fleck ? 1 : 0.15) : 0.7)), 0.92 + 0.16 * speck(i, 3));
  }, null, 0.45, lean, firm);
  // Feathers that stand on their own: a leaf from a root in the body to its tip.
  const plume = (name: string, bone: number, root: V3, tip: V3, face: V3, wide: number, thick: number, bend: V3, tone: (front: boolean, i: number, k: number) => V3, o: { rows?: number; cup?: number; sharp?: number; into?: Field } = {}): void =>
    g.add(name, 'feather', leaf({ at: (t) => plus(mix3(root, tip, t), bend, 4 * t * (1 - t)), face: () => face, wide: (t) => wide * Math.min(1, 0.45 + 2.2 * t) * (1 - Math.max(0, (t - 0.45) / 0.55) ** (o.sharp ?? 3)) , thick, cup: o.cup ?? -0.12, rows: o.rows ?? 4, cols: 2, col: tone }), g.grown(f, held, bone, 0.012), o.into ?? f);
  const wing = rgb(c.wing), bar = rgb(c.bar), fly = rgb(c.flight);
  for (const m of [1, -1]) {
    const wb = m > 0 ? W.wing_l : W.wing_r;
    // The folded wing: a shield lying on the flank, then flights, then two rows of coverts, each row over the last.
    const wingBlob: Blob[] = [ball(wb, [0.0585, y(0.234), -0.018], [0.0165, 0.045, 0.064], 0, -0.32)];
    const wf: Field = (p) => wingBlob[0]!.d([p[0] * m, p[1], p[2]]);
    const half = thin(meshHalf(wingBlob[0]!.d, [0, y(0.16), -0.11], [0.09, y(0.31), 0.08], 0.005), 170, () => 4, () => 0.04);
    g.skins.push(wf);
    g.add('wing', 'feather', half.t.map(([a, b, q]) => [flip(half.p[a]!, m), flip(half.p[b]!, m), flip(half.p[q]!, m), tint(wing, 0.94)] as Face), wb, bf);
    // Each row's feathers follow the flank, overlapping sideways like tiles: a slight twist puts one edge over its neighbour.
    const over: Field = (p) => Math.min(bf([Math.abs(p[0]), p[1], p[2]]) - 0.0035, wf(p));
    const row = (n: number, z0: number, z1: number, y0: number, y1: number, long: number, wide: number, high: number, tone: V3, fall: number, short: number): void => {
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), from = touch(over, [m * 0.2, y(lerp(y0, y1, t)), lerp(z0, z1, t)], [-m, 0, 0]), way = follow(over, from, [0, -fall * (1 - 0.3 * t), -1], long * (1 - short * t), (u) => -0.003 + (high + 0.005) * Math.min(1, u * 5));
        g.add('wing feather', 'feather', leaf({ at: way.at, face: (u) => { const f0 = way.face(u); return norm(plus(f0, [0, 1, 0], -0.24)); }, wide: (u) => wide * Math.min(1, 0.55 + 2 * u) * (1 - Math.max(0, (u - 0.5) / 0.5) ** 3.2), thick: 0.0022, cup: -0.06, rows: 6, cols: 2, col: (_, q, k) => tint(tone, (k ? 0.92 : 1.05) * (q > 4 ? 0.86 : 1) * (0.95 + 0.1 * speck(i, n))) }), wb, over);
      }
    };
    row(7, -0.034, -0.026, 0.266, 0.204, 0.094, 0.0068, 0.002, fly, 0.2, 0.42);
    row(7, -0.006, -0.002, 0.268, 0.2, 0.056, 0.0072, 0.0046, bar, 0.16, 0.2);
    row(6, 0.024, 0.022, 0.265, 0.206, 0.046, 0.0078, 0.008, wing, 0.12, 0.1);
  }
  // Hackles: collars of narrow feathers down the neck like shingles, root in the skin and tip over the next collar; the last goes over the wing's shoulder.
  const hk = rgb(c.hackle), he = rgb(c.hackleEdge), nLen = c.cock ? 1.22 : 1, wide0: Blob = { bone: 0, melt: 0.022, d: (p) => offWing(p) - 0.015 };
  // Hackles go with the skin right under them.
  const under = (p: V3): V3 => { const s: V3 = [Math.abs(p[0]), p[1], p[2]], d = bf(s); return d > 0 ? flip(plus(s, norm(slope(bf, s, 0.004)), -d), p[0] < 0 ? -1 : 1) : p; };
  const cape = blend([...base, wide0]), collars = [[0.02, 20, 0.046, 0.0092], [0.2, 20, 0.044, 0.0085], [0.4, 19, 0.042, 0.0076], [0.62, 17, 0.038, 0.0066], [0.84, 15, 0.031, 0.0056]] as const;
  for (const [r, [t0, count, long, wide]] of collars.entries()) for (let i = 0; i < count; i++) {
    const a = ((i + (r % 2) * 0.5) / count) * Math.PI * 2, front = Math.max(0, Math.cos(a)), t = t0 - (r > 2 ? 0.07 * front ** 2 : 0), low: V3 = [0, y(0.26), 0.066], mid = t < 0.5 ? mix3(low, n2, t * 2) : mix3(n2, plus(hd, [0, -0.008, -0.003]), (t - 0.5) * 2), ax = norm(t < 0.5 ? sub(n2, low) : sub(hd, n2)), fw = norm(cross([1, 0, 0], ax));
    if (r === 0 && Math.cos(a) < -0.6) continue; // the back's own feathers take over there
    const dir: V3 = [Math.sin(a), fw[1] * Math.cos(a), fw[2] * Math.cos(a)], from = touch(bf, plus(mid, dir, 0.12), [-dir[0], -dir[1], -dir[2]]), L = long * nLen * (0.93 + 0.14 * speck(i, r)) * (1 - 0.12 * front);
    const way = follow(bf, from, [0, -ax[1], -ax[2]], L, (u) => -0.0026 + (r ? 0.0072 : 0.0078) * u + (r < 2 ? 0.0034 * Math.sin(Math.PI * u) : 0), cape), turn = cross(ax, dir);
    g.add('hackle', 'feather', leaf({ at: way.at, face: (u) => norm(plus(way.face(u), turn, 0.26)), wide: (u) => wide * Math.min(1, 0.6 + 1.6 * u) * (1 - u ** 2.8), thick: 0.0018, cup: -0.1, rows: 5, cols: 2, col: (fr, q) => tint(q > 3 ? he : q > 2 ? mix3(hk, he, 0.45) : hk, (fr ? 1 : 0.8) * (0.94 + 0.12 * speck(i, r + 5))) }), (p) => held(under(p)), f);
  }
  // The tail: a tent of broad feathers, two rows; the cock's sickles arch over it.
  const tl = rgb(c.tail), tr: V3 = [0, y(0.286), -0.124];
  for (const m of [1, -1]) {
    for (let i = 0; i < 6; i++) {
      const t = i / 5, a = lerp(1.12, 0.32, t), L = lerp(0.115, 0.082, t) * (c.cock ? 1.15 : 1), sp = lerp(0.1, 0.42, t), root: V3 = [m * (0.004 + 0.012 * t), tr[1] - 0.016 * t, tr[2] + 0.012 - 0.004 * t];
      if (c.cock) { const x = 0.0028 + 0.0031 * i, r0: V3 = [m * x, root[1], tr[2] + 0.022]; plume('tail feather', W.tail, r0, plus(r0, [m * 0.1 * L, Math.sin(a) * L * 1.1, -Math.cos(a) * L * 1.1]), [m, 0, 0], 0.0155, 0.002, [0, 0.004, 0], (_, r, k) => tint(tl, (k ? 0.92 : 1.05) * (r > 2 ? 0.88 : 1) * (0.92 + 0.14 * speck(i))), { rows: 4, sharp: 4, cup: 0 }); continue; }
      plume('tail feather', W.tail, root, plus(root, [m * Math.sin(sp) * L * 0.75 + m * 0.0035 * (i + 1), Math.sin(a) * L, -Math.cos(a) * L]), norm([m, 0.12, 0.05]), 0.0155, 0.0032, [m * 0.003, 0.004, 0], (_, r, k) => tint(tl, (k ? 0.92 : 1.05) * (r > 2 ? 0.88 : 1) * (0.92 + 0.14 * speck(i))), { rows: 4, sharp: 4 });
    }
    if (c.cock) for (let i = 0; i < 5; i++) {
      const L = [0.215, 0.185, 0.155, 0.125, 0.1][i]!, a0 = [1.32, 1.12, 0.95, 0.78, 0.6][i]!, root: V3 = [m * (0.022 + 0.0031 * i), tr[1] - 0.002 - 0.006 * i, tr[2] + 0.022], out = 0.13 + 0.02 * i, at = (t: number): V3 => { const n = 8; let p = root; for (let q = 0; q < n; q++) { const s = (q + 0.5) / n; if (s > t) break; const a = a0 - 2.5 * s ** 1.35; p = plus(p, [m * out, Math.sin(a), -Math.cos(a)], L / n); } return plus(p, [m * out, Math.sin(a0 - 2.5 * t ** 1.35), -Math.cos(a0 - 2.5 * t ** 1.35)], (L * ((t * n) % 1 - 0.5)) / n * (t > 0 && t < 1 ? 1 : 0)); };
      g.add('sickle', 'feather', leaf({ at, face: () => [m, 0, 0], wide: (t) => 0.0125 * Math.min(1, 0.4 + 3 * t) * (1 - t ** 3.5), thick: 0.0022, cup: 0, rows: 9, cols: 2, col: (_, r, k) => tint(mix3(tl, rgb('#2f5a4a'), 0.45), (k ? 0.88 : 1.12) * (0.95 + 0.012 * r)) }), g.grown(f, held, W.tail, 0.012), f);
    }
  }
  // Head: skull and cheeks are the neck's own skin; then beak, comb, wattles, ear lobes.
  const sf = blend(skull), fuzz = clumps(skull, (p) => (p[2] > hd[2] + 0.021 || (p[0] > 0.007 && Math.hypot(p[1] - hd[1] - 0.0035, p[2] - hd[2] - 0.0115) < 0.0155) || Math.hypot(p[1] - hd[1] + 0.0095, p[2] - hd[2] + 0.006) < 0.0105 ? null : { gap: 0.0088, r: [0.0085, 0.0054, 0.0024], off: 0.0002, lift: 0.16 }), () => [0, -0.45, -1], [[0, hd[1] - 0.05, 0.07], [0.035, hd[1] + 0.03, 0.18]], 0.0035, 4), plumed = [...skull, fuzz.all];
  g.skin('skull', 'head', mirror(thin(meshHalf(blend(plumed), [0, hd[1] - 0.06, 0.07], [0.035, hd[1] + 0.032, 0.18], 0.0019), 460, () => 5, () => 0.012)), plumed, soft, (p) => tint(rgb(c.hackle), 0.9 + 0.2 * speck(nearest(fuzz.at, p))), f, 0.5, lean, firm);
  const bk = rgb(c.beak), beak = (top: boolean): Face[] => { const z0 = hd[2] + 0.02, k = top ? 1 : -1; return loft([0, 0.35, 0.7, 1].map((t) => Array.from({ length: 6 }, (_, i) => { const a = (i / 5) * Math.PI, w = (top ? 0.0088 : 0.0074) * (1 - t) ** 0.8 + 0.0008, h = (top ? 0.0092 : 0.0052) * (1 - t) ** 0.75 + 0.0008, len0 = top ? 0.031 : 0.023; return [Math.cos(a) * w, hd[1] - 0.0055 + k * (0.0004 + Math.sin(a) * h) - (top ? 0.0065 * t ** 2.2 : 0.002 * t), z0 + len0 * t] as V3; })), (i) => tint(bk, top ? 1.06 - 0.08 * i : 0.85)); };
  g.add('beak', 'beak', beak(true), W.head, sf); g.add('lower beak', 'beak', beak(false), W.beak, sf);
  const red = rgb(c.comb), K = c.cock ? 1.55 : 0.85, comb: V3[] = [];
  // The comb's outline from the front of the beak over the skull, five points; a thin wedge.
  { const pts: [number, number][] = [[0.028, -0.003], [0.03, 0.006], [0.0225, 0.014], [0.0185, 0.0085], [0.0125, 0.021], [0.0075, 0.0115], [0.0005, 0.0255], [-0.0045, 0.013], [-0.012, 0.024], [-0.0145, 0.011], [-0.0235, 0.0165], [-0.0215, 0.003], [-0.014, -0.007], [0.008, -0.008]]; for (const [z, h] of pts) comb.push([0, h > 0 ? h * K : h, z * (c.cock ? 1.12 : 0.95)]); }
  const cAt: V3 = plus(hd, [0, 0.0185, 0.004]), cm = mix3(comb[12]!, comb[6]!, 0.35), comb2: Face[] = [];
  comb.forEach((p, i) => { const q = comb[(i + 1) % comb.length]!, th = (v: V3): number => (v[1] > 0.012 * K ? 0.001 : v[2] > 0.02 || v[2] < -0.017 ? 0.0009 : 0.0034); for (const s of [1, -1]) { const A = plus(cAt, [s * th(p), p[1], p[2]]), Bq = plus(cAt, [s * th(q), q[1], q[2]]), M = plus(cAt, [s * 0.0044, cm[1], cm[2]]); s > 0 ? comb2.push([M, Bq, A, red]) : comb2.push([M, A, Bq, red]); } const [a, b, d, e] = [plus(cAt, [th(p), p[1], p[2]]), plus(cAt, [th(q), q[1], q[2]]), plus(cAt, [-th(q), q[1], q[2]]), plus(cAt, [-th(p), p[1], p[2]])]; comb2.push([a, b, d, tint(red, 1.1)], [a, d, e, tint(red, 1.1)]); });
  g.add('comb', 'red', comb2, W.head, sf);
  for (const m of [1, -1]) {
    const L = c.cock ? 0.034 : 0.017, wr: V3 = [m * 0.0092, hd[1] - 0.0095, hd[2] + 0.021];
    g.add('wattle', 'red', leaf({ at: (t) => plus(wr, [m * 0.003 * t, -L * t, (c.cock ? 0.011 : 0.006) * t]), face: () => norm([m * 0.7, 0, 0.7]), wide: (t) => (c.cock ? 0.0102 : 0.0068) * Math.sin(Math.PI * Math.min(1, 0.2 + 0.72 * t)) ** 0.7, thick: 0.005, rows: 4, cols: 2, col: () => red }), W.head, sf);
    const lb = touch(sf, [m * 0.08, hd[1] - 0.0075, hd[2] - 0.006], [-m, 0, 0]);
    g.add('ear lobe', 'red', leaf({ at: (t) => plus(lb, [m * (0.0002 + 0.001 * t), 0.0045 - 0.0145 * t, 0]), face: () => [m, 0, 0], wide: (t) => 0.0052 * Math.sin(Math.PI * (0.2 + 0.7 * t)), thick: 0.0042, rows: 3, cols: 2, col: () => rgb(c.lobe) }), held, sf);
  }
  eye(g, sf, [0, hd[1] + 0.0045, hd[2] + 0.0135], 0.0039, W.head, { lid: tint2(c.comb, 0.86), ball: c.eye, pupil: '#120e0b', tall: 0.95, hood: 0.12 });
  // Legs: scaled shanks (rings a shade apart), a knuckled hock, three toes ahead and one behind, a spur on the cock.
  const lg = rgb(c.leg), claw = tint(lg, 0.5);
  for (const m of [1, -1]) {
    const hock: V3 = [m * J.shank_l![0], J.shank_l![1] + up * 0.5, J.shank_l![2]], ft: V3 = [m * J.foot_l![0], 0.0165, J.foot_l![2]], sb = m > 0 ? W.shank_l : W.shank_r, fb = m > 0 ? W.foot_l : W.foot_r, k = c.cock ? 1.18 : 1, n = 11;
    const pts = [plus(hock, [0, 0.016, 0.004]), plus(hock, [0, 0.006, 0.001]), ...Array.from({ length: n }, (_, i) => mix3(hock, ft, (i + 0.4) / n)), plus(ft, [0, -0.003, 0.001])];
    g.add('shank', 'leg', tube(pts, pts.map((_, i) => k * (i < 2 ? [0.0068, 0.0088][i]! : i === 2 ? 0.0074 : (i % 2 ? 0.0056 : 0.0063))), 7, (i) => tint(lg, i % 2 ? 0.9 : 1.05), [0, 0, 1]), (p) => mixed(new Map([[sb, 1]]), new Map([[m > 0 ? W.thigh_l : W.thigh_r, 1]]), part(hock[1] - 0.003, hock[1] + 0.007, p[1])), f);
    for (const [ang, L, back] of [[0, 0.047, 0], [0.62 * m, 0.039, 0], [-0.62 * m, 0.038, 0], [Math.PI - 0.25 * m, 0.022, 1]] as const) {
      const d: V3 = [Math.sin(ang), 0, Math.cos(ang)], q = [-0.002, 0.18, 0.4, 0.6, 0.8, 1].map((t, i) => plus(plus(ft, d, L * k * t), [0, [-0.004, -0.0065, -0.0092, -0.0092, -0.0108, -0.0118][i]! + (back ? 0.0006 : 0), 0])), r = [0.0055, 0.0053, 0.0047, 0.0052, 0.0042, 0.0038].map((x) => x * k);
      g.add('toe', 'leg', tube(q.map((p, i) => [p[0], Math.max(p[1], r[i]! * 0.86), p[2]] as V3), r, 6, (i) => tint(lg, i % 2 ? 0.92 : 1.05), [0, 1, 0], 0.86), fb, (p) => Math.min(9, len(sub(p, ft)) - 0.0075));
      const e = plus(ft, d, L * k * 0.97);
      g.add('claw', 'leg', tube([[e[0], 0.0036 * k, e[2]], plus([e[0], 0.004 * k, e[2]], d, 0.005), plus([e[0], 0.0012, e[2]], d, 0.0125)], [0.0027 * k, 0.0025 * k, 0.0006], 5, () => claw, [0, 1, 0], 0.9), fb, (p) => len(sub(p, [e[0], 0.0045 * k, e[2]])) - 0.0045);
    }
    if (c.cock) { const s0 = plus(mix3(hock, ft, 0.62), [-m * 0.003, 0, -0.003]); g.add('spur', 'leg', tube([s0, plus(s0, [-m * 0.004, 0.001, -0.009]), plus(s0, [-m * 0.006, 0.005, -0.0185])], [0.0036, 0.0028, 0.0006], 5, () => tint(lg, 0.72)), sb, null); }
  }
  const low = g.drop = Math.min(...g.tris.flatMap((t) => t.v.map((v) => v.p[1])));
  for (const t of g.tris) for (const v of t.v) if (!(v as { set?: boolean }).set) (v.p = [v.p[0], v.p[1] - low, v.p[2]]), ((v as { set?: boolean }).set = true);
  const bare: Mark = { colour: tint2(c.comb, 0.88), on: ['head'], fine: 0.004, at: (p) => 0.0118 - Math.hypot((p[2] - hd[2] - 0.0125) * 0.8, (p[1] + low - hd[1] - 0.001) * 1.02) + 0.001 * Math.sin(p[2] * 900) };
  return { baked: g.finish(FOWL_BONES, [bare], ['plume'], { plume: 0.02 }), figure: g, bones: FOWL_BONES, joints: Object.fromEntries(Object.entries(J).map(([k, v]) => [k, [v[0], v[1] - low + (k === 'shank_l' ? up * 0.5 : 0), v[2]] as V3])) };
}
const tint2 = (h: string, k: number): string => '#' + rgb(h).map((x) => Math.round(Math.min(255, x * k)).toString(16).padStart(2, '0')).join('');
export const CHICKENS: Record<string, FowlCoat> = {
  brown: { body: '#795942', edge: '#563d2d', breast: '#927255', hackle: '#926d4a', hackleEdge: '#654531', wing: '#6e4e3a', bar: '#7d5b44', flight: '#4e382b', tail: '#3c2b21', comb: '#983d35', leg: '#ab8c54', beak: '#a38b60', eye: '#b4783c', lobe: '#a64f45' },
  white: { body: '#cec8bb', edge: '#a69f8f', breast: '#d5d0c4', hackle: '#d6d0c1', hackleEdge: '#beb6a4', wing: '#c8c1b4', bar: '#d2cbbe', flight: '#b5ae9f', tail: '#c2bbac', comb: '#9c3e36', leg: '#b2965c', beak: '#ad966a', eye: '#ac733b', lobe: '#cdc3b4' },
  speckled: { body: '#494645', edge: '#b8b2a7', breast: '#55514f', hackle: '#a29c92', hackleEdge: '#4a4745', wing: '#4e4b49', bar: '#8c877d', flight: '#393635', tail: '#363330', comb: '#943b33', leg: '#8d846c', beak: '#7b7466', eye: '#a56c39', lobe: '#9a4c42', fleck: 0.5 },
  cock: { cock: true, body: '#5e382c', edge: '#3e261e', breast: '#2a2825', hackle: '#a67748', hackleEdge: '#c39d60', wing: '#67382b', bar: '#334d46', flight: '#664b32', tail: '#272f2b', comb: '#a23a33', leg: '#a48f59', beak: '#97825a', eye: '#bc7d3b', lobe: '#af5147' },
};
