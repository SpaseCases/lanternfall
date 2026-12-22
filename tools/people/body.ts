// Villager look study: bodies and clothes. The torso and skirt are one measured surface
// (`torso`, `skirt`), and everything worn over it (belt, apron, jerkin, cape, shawl) is laid
// on that same surface, so clothes always fit. Arms are posed with two-bone reach on the
// game's own joint lengths, so the shapes can go on today's skeleton later.

import { add, aim, clamp, cross, curve, dot, len, lerp, mad, mix3, mul, norm, plain, put, shade, smooth, sub, type Col, type Frame, type Mesh, type V3 } from './mesh.ts';

const D = Math.PI / 180;
const pw = (v: number, e: number): number => Math.sign(v) * Math.abs(v) ** e;
const deg = (a: number): number => Math.abs(((a / D + 540) % 360) - 180);

/** `rest`: how the bodies are built for the rig (tools/people/rig.ts), arms a little out from the sides. */
export type Arm = 'down' | 'hip' | 'belt' | 'clasp' | 'hold' | 'staff' | 'rest';
export interface Build {
  woman: boolean;
  /** Girth: 0.9 lean … 1.2 stout. */
  girth: number;
  /** Belly, 0 … 1. */
  belly: number;
  shoulders: number;
  /** Bend of the back, degrees. */
  stoop: number;
  /** Which leg carries him: 1 left, -1 right, 0 both, standing on the game's own joints (the rig's rest). */
  weight: number;
}
export interface Skirt {
  hem: number;
  /** Width at the hem against the plain cut. */
  flare: number;
  folds: number;
  /** Rig: the heights the cloth bends at. Skirt and apron both get their rows there, so one can't cut through the other. */
  rows?: number[];
}

export class Body {
  readonly b: Build;
  readonly s: Skirt;
  readonly m: Mesh;
  readonly r: () => number;
  readonly waist: number;
  private tw: (y: number) => number;
  private tf: (y: number) => number;
  private tb: (y: number) => number;
  private fold: number[];
  readonly cols = 24;
  /** Each finger's and thumb's rings of points, for the rig's weights: [side, joints from the knuckle out]. */
  readonly digits: { s: number; thumb: boolean; at: V3[] }[] = [];
  constructor(m: Mesh, b: Build, s: Skirt, r: () => number) {
    this.b = b;
    this.s = s;
    this.m = m;
    this.r = r;
    const g = b.girth, S = b.shoulders, B = b.belly;
    if (b.woman) {
      this.waist = 1.1;
      this.tw = curve([[1.06, 0.142 * g], [1.1, 0.128 * g], [1.16, 0.134 * g], [1.26, 0.151 * g], [1.33, 0.157 * g], [1.39, 0.16 * S], [1.43, 0.148 * S], [1.465, 0.108], [1.49, 0.07], [1.52, 0.055]]);
      this.tf = curve([[1.06, 0.11 * g + 0.05 * B], [1.1, 0.1 * g + 0.045 * B], [1.16, 0.106 * g + 0.035 * B], [1.24, 0.132 * g + 0.02 * B], [1.29, 0.139 * g], [1.35, 0.118 * g], [1.41, 0.088], [1.465, 0.062], [1.49, 0.05], [1.52, 0.046]]);
      this.tb = curve([[1.06, 0.1 * g], [1.1, 0.086 * g], [1.16, 0.088 * g], [1.26, 0.1 * g], [1.35, 0.104 * g], [1.42, 0.092], [1.465, 0.075], [1.49, 0.062], [1.52, 0.052]]);
    } else {
      this.waist = 1.06;
      this.tw = curve([[1.02, 0.164 * g], [1.06, 0.15 * g], [1.095, 0.168 * g], [1.16, 0.166 * g], [1.26, 0.174 * g], [1.34, 0.187 * lerp(g, S, 0.5)], [1.395, 0.19 * S], [1.435, 0.17 * S], [1.47, 0.122], [1.495, 0.08], [1.525, 0.063]]);
      this.tf = curve([[1.02, 0.115 * g + 0.075 * B], [1.06, 0.106 * g + 0.065 * B], [1.095, 0.123 * g + 0.075 * B], [1.16, 0.117 * g + 0.065 * B], [1.26, 0.124 * g + 0.025 * B], [1.34, 0.127 * g], [1.41, 0.103], [1.47, 0.072], [1.495, 0.058], [1.525, 0.053]]);
      this.tb = curve([[1.02, 0.108 * g], [1.06, 0.096 * g], [1.095, 0.11 * g], [1.16, 0.105 * g], [1.28, 0.115 * g], [1.37, 0.115 * g], [1.43, 0.1], [1.47, 0.084], [1.495, 0.07], [1.525, 0.058]]);
    }
    this.fold = Array.from({ length: this.cols }, (_, j) => (j % 2 ? 1 : -1) * (0.45 + 0.75 * r()) + (r() - 0.5) * 0.5);
  }
  ang(j: number, n = this.cols): number {
    return (j / n) * Math.PI * 2;
  }
  /** The torso's surface (shirt, tunic, bodice), pushed out by `o`. */
  torso(a: number, y: number, o = 0): V3 {
    const c = Math.cos(a), s = Math.sin(a);
    return [(this.tw(y) + o) * pw(s, 0.86), y, -0.022 + (c > 0 ? this.tf(y) + o : this.tb(y) + o) * pw(c, 0.86)];
  }
  /** The skirt below the belt; `j` adds that column's fold. */
  skirt(a: number, y: number, o = 0, j = -1): V3 {
    const { hem, flare } = this.s;
    const b = this.b;
    const drop = this.waist - y;
    const long = this.waist - hem;
    const v = clamp(drop / long);
    const c = Math.cos(a), s = Math.sin(a);
    const wl = 0.965;
    const hip = smooth(0, 0.16, drop);
    const w0 = this.tw(this.waist), f0 = this.tf(this.waist), b0 = this.tb(this.waist);
    const spread = (b.woman ? 0.165 : 0.15) * flare * (long / 0.95);
    let W = w0 * wl + hip * (b.woman ? 0.066 : 0.038) * b.girth + spread * v ** 1.1 * 0.85;
    let F = f0 * wl + hip * (b.woman ? 0.034 : 0.022) + spread * v ** 1.2 * 0.85;
    let B = b0 * wl + hip * (b.woman ? 0.062 : 0.034) + spread * v ** 1.1 * 0.8;
    const k = j < 0 ? 0 : this.fold[j % this.cols]! * this.s.folds * (0.005 + 0.023 * v ** 0.8) * smooth(0, 0.07, drop);
    W += k + o;
    F += k + o;
    B += k + o;
    const sway = b.weight * 0.012 * smooth(0.4, 1, y);
    return [W * pw(s, 0.92) + sway * v, y - (j < 0 ? 0 : Math.abs(this.fold[j % this.cols]!) * 0.006 * v), -0.022 + (c > 0 ? F : B) * pw(c, 0.92)];
  }
  surf(a: number, y: number, o = 0): V3 {
    return y >= this.waist ? this.torso(a, y, o) : this.skirt(a, y, o);
  }
  /** Bend the back and settle the weight on one hip. */
  bend = (p: V3): V3 => {
    const y0 = 1.02, z0 = -0.03;
    const t = this.b.stoop * D * smooth(0.95, 1.4, p[1]) * 0.85;
    const x = p[0] + this.b.weight * 0.014 * smooth(0.55, 0.98, p[1]) * (1 - 0.7 * smooth(1.1, 1.5, p[1]));
    if (p[1] < 0.95) return [x, p[1], p[2]];
    const dy = p[1] - y0, dz = p[2] - z0;
    // Shoulders tip a little against the hips.
    const roll = -this.b.weight * 0.022 * smooth(1.05, 1.4, p[1]);
    return [x + roll * 0.2, y0 + dy * Math.cos(t) - dz * Math.sin(t) + p[0] * roll, z0 + dy * Math.sin(t) + dz * Math.cos(t) - smooth(1.2, 1.5, p[1]) * this.b.stoop * 0.0004];
  };

  /** Torso cloth from the neck to the belt. `low`: how far the neckline is cut down in front. */
  buildTorso(col: Col, o: { low?: number; wide?: number; edge?: Col } = {}): void {
    const { m, waist } = this;
    const ys = this.b.woman ? [1.49, 1.465, 1.425, 1.375, 1.31, 1.255, 1.19, 1.135, waist, waist - 0.03] : [1.505, 1.48, 1.44, 1.385, 1.3, 1.2, 1.125, 1.092, waist, waist - 0.03];
    const N = 16;
    const low = o.low ?? 0.02;
    const rows = ys.map((y, i) =>
      Array.from({ length: N }, (_, j) => {
        const a = this.ang(j, N);
        const d = Math.max(0, Math.cos(a));
        const cut = i < 5 ? low * d ** 3 * (1 - i / 5) + (o.wide ?? 0) * Math.abs(Math.sin(a)) * (1 - i / 5) : 0;
        // Cloth over a belt sags in soft, uneven puckers.
        const pucker = (i === 6 || i === 7) && !this.b.woman ? 0.006 * this.fold[(j * 5) % 24]! : i > 2 ? 0.0018 * this.fold[(j * 7 + i) % 24]! : 0;
        return this.torso(a, y - cut, pucker);
      }),
    );
    m.part('torso', 50);
    m.loft(rows, (i, j) => shade(col, 1 + 0.03 * this.fold[(j + i * 5) % 24]!));
    // A finished neckline.
    const e = o.edge ?? shade(col, 0.72);
    m.part('collar', 40, true);
    const r0 = rows[0]!;
    m.loft([r0.map((p): V3 => mad(p, norm([p[0], 0, p[2] + 0.022]), -0.007)), r0.map((p): V3 => [p[0], p[1] + 0.006, p[2]]), r0.map((p): V3 => { const q = mad(p, norm([p[0], 0, p[2] + 0.022]), 0.005); return [q[0], q[1] - 0.012, q[2]]; })], () => e);
  }
  buildSkirt(col: Col, o: { trim?: Col; dirt?: number; hemCut?: (j: number) => number } = {}): void {
    const { m, waist } = this;
    const { hem } = this.s;
    const long = waist - hem;
    const R = long > 0.7 ? 6 : 4;
    const ts = Array.from({ length: R }, (_, i) => (i / (R - 1)) ** 0.85 * (o.trim ? 1 - 0.045 / long : 1));
    if (this.s.rows) ts.splice(0, 9, ...this.bends(hem + (o.trim ? 0.045 : 0)).map((y) => (waist + 0.005 - y) / long));
    if (o.trim) ts.push(1);
    const rows = ts.map((v) => Array.from({ length: this.cols }, (_, j) => this.skirt(this.ang(j), waist + 0.005 - v * long, 0, j)));
    m.part('skirt', 38);
    const dirt = o.dirt ?? 0;
    m.loft(rows, (i, j) => {
      const v = ts[i]!;
      const k = 1 + 0.045 * this.fold[j % this.cols]!;
      const d = dirt * smooth(0.72, 1, v) * (0.7 + 0.3 * this.fold[(j * 3) % 24]!);
      return shade(col, [k * (1 - 0.32 * d), k * (1 - 0.38 * d), k * (1 - 0.42 * d)]);
    }, { inner: shade(col, 0.42), ...(o.trim ? {} : {}) });
    if (o.trim) {
      m.part('trim', 38);
      const last = rows[rows.length - 1]!, prev = rows[rows.length - 2]!;
      const out = (p: V3): V3 => mad(p, norm([p[0], 0, p[2] + 0.022]), 0.003);
      m.loft([prev.map(out), last.map(out)], () => o.trim!);
    }
  }
  /** Rows from the belt down to `hem`: the bends, and one between where the cloth is long. */
  bends(hem: number): number[] {
    const out = [this.waist + 0.005];
    for (const y of [...this.s.rows!, 0]) {
      const to = Math.max(y, hem);
      const from = out[out.length - 1]!;
      if (from - to > 0.24) out.push((from + to) / 2);
      if (from - to > 0.012) out.push(to);
      if (y <= hem) break;
    }
    return out;
  }
  /** A shell over the clothes between two angles (all the way round when from = to). */
  panel(name: string, a0: number, a1: number, ys: number[], n: number, off: number | ((v: number, a: number) => number), col: (v: number, u: number) => Col, o: { inner?: Col; crease?: number; top?: (u: number) => number; bottom?: (u: number) => number } = {}): V3[][] {
    const loop = a0 === a1;
    const rows = ys.map((y, i) =>
      Array.from({ length: n }, (_, j) => {
        const u = loop ? j / n : j / (n - 1);
        const a = loop ? u * Math.PI * 2 : lerp(a0, a1, u) * D;
        const v = i / (ys.length - 1);
        const yy = y + (o.top ? o.top(u) * (1 - v) : 0) + (o.bottom ? o.bottom(u) * v : 0);
        return this.surf(a, yy, typeof off === 'number' ? off : off(v, a));
      }),
    );
    this.m.part(name, o.crease ?? 40);
    this.m.loft(rows, (i, j) => col(i / (ys.length - 1), loop ? j / n : j / (n - 1)), { closed: loop, out: loop ? undefined : norm([Math.sin(((a0 + a1) / 2) * D), 0, Math.cos(((a0 + a1) / 2) * D)]), inner: o.inner });
    return rows;
  }

  belt(col: Col, o: { buckle?: Col; tail?: boolean; pouch?: Col; knife?: boolean; rope?: boolean } = {}): void {
    const { m, waist } = this;
    const h = o.rope ? 0.009 : 0.017;
    const N = 18;
    const ring = (y: number, off: number): V3[] => Array.from({ length: N }, (_, j) => this.torso(this.ang(j, N), waist, off).map((v, k) => (k === 1 ? y : v)) as V3);
    m.part('belt', 45);
    m.loft([ring(waist + h, -0.004), ring(waist + h, 0.007), ring(waist - h, 0.007), ring(waist - h, -0.004)], () => col);
    const at = (a: number, dy: number, off: number): V3 => { const p = this.torso(a * D, waist, off); return [p[0], waist + dy, p[2]]; };
    if (o.buckle) this.box(at(-6, 0, 0.012), [0.036, 0.042, 0.008], o.buckle, 'buckle');
    if (o.tail) {
      m.part('strap', 30, true);
      const w = o.rope ? 0.006 : 0.012;
      // Rigged cloth moves under a long tail: it stops above the first bend.
      const x = this.s.rows ? [at(-15, 0.004, 0.012), at(-17, -0.05, 0.022), at(-18, -0.115, 0.036)] : [at(-15, 0.004, 0.012), at(-17, -0.06, 0.02), at(-19, -0.17, 0.05), at(-20, -0.24, 0.058)];
      m.loft([x.map((p): V3 => [p[0] - w, p[1], p[2]]), x.map((p): V3 => [p[0] + w, p[1], p[2] + 0.002])], () => shade(col, 1.05), { closed: false, out: [0, 0, 1], inner: shade(col, 0.5) });
    }
    if (o.pouch) {
      const c = o.pouch;
      const p = at(-58, -0.075, 0.045);
      const f = aim(p, [0, 1, 0.1], norm([p[0], 0, p[2] + 0.02]));
      m.part('pouch', 42);
      const row = (y: number, w: number, d: number): V3[] => Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * Math.PI * 2; return put(f, [Math.sin(a) * w, y, Math.cos(a) * d]); });
      m.loft([row(0.055, 0.03, 0.012), row(0.03, 0.038, 0.022), row(-0.02, 0.047, 0.031), row(-0.05, 0.036, 0.022), row(-0.058, 0.01, 0.006)], (i) => shade(c, [0.7, 1, 1, 0.8, 0.7][i]!));
      this.box(put(f, [0, 0.012, 0.026]), [0.056, 0.05, 0.01], shade(c, 0.78), 'flap', f);
    }
    if (o.knife) {
      const p = at(62, -0.04, 0.026);
      m.part('sheath', 40);
      m.tube([[p[0], p[1] + 0.02, p[2]], [p[0] + 0.012, p[1] - 0.09, p[2] + 0.006], [p[0] + 0.02, p[1] - 0.16, p[2] + 0.008]], [[0.008, 0.017], [0.008, 0.016], [0.004, 0.005]], 5, () => plain('#3a261a'));
      m.tube([[p[0], p[1] + 0.02, p[2]], [p[0] - 0.008, p[1] + 0.095, p[2] - 0.004]], [0.01, 0.012], 5, () => plain('#8a6a42'), { cap1: plain('#a08258') });
    }
  }
  box(o: V3, s: V3, col: Col, name = 'box', f?: Frame): void {
    const fr: Frame = f ? { ...f, o } : { o, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    const P = (x: number, y: number, z: number): V3 => put(fr, [(x * s[0]) / 2, (y * s[1]) / 2, (z * s[2]) / 2]);
    this.m.part(name, 20);
    this.m.loft([[P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)], [P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)]], () => col, { cap0: shade(col, 0.8), cap1: col });
  }

  /** Where a leg stands. */
  leg(s: number): { hip: V3; knee: V3; foot: V3; turn: number } {
    if (!this.b.weight) return { hip: [s * 0.08, 0.934, -0.027], knee: [s * 0.08, 0.473, -0.03], foot: [s * 0.08, 0.075, -0.052], turn: 0 };
    const on = this.b.weight === s;
    const hip: V3 = [s * 0.088, 0.95, -0.02];
    const foot: V3 = on ? [s * 0.09, 0.075, -0.05] : [s * 0.135, 0.075, 0.03];
    const knee = mad(mix3(hip, foot, 0.51), [s * 0.12, 0, 1], on ? 0.012 : 0.035);
    return { hip, knee, foot, turn: s * (on ? 9 : 22) };
  }
  legs(col: Col, o: { wraps?: Col; loose?: number; from?: number; shin?: Col } = {}): void {
    const { m } = this;
    const g = lerp(1, this.b.girth, 0.6), L = o.loose ?? 0;
    for (const s of [1, -1]) {
      const { hip, knee, foot } = this.leg(s);
      const up = (t: number): V3 => mix3(hip, knee, t);
      const dn = (t: number): V3 => { const p = mix3(knee, foot, t); return [p[0], p[1], p[2] - 0.022 * Math.sin(Math.min(1, t * 1.25) * Math.PI)]; };
      m.part('leg', 50);
      const lean = (y: V3): V3 => (y[1] > 0.55 ? [y[0] + this.b.weight * 0.012 * smooth(0.5, 0.95, y[1]), y[1], y[2]] : y);
      const top = o.from ?? 0.3;
      const pts = [up(top), up(0.62), up(0.9), dn(0.03), dn(0.14), dn(0.32), dn(0.55), dn(0.8), dn(0.99)].map(lean);
      const rad = [0.083 * g, 0.071 * g, 0.057, 0.0535, 0.052, 0.0585 * g, 0.052, 0.039, 0.036].map((r, i) => r + L * (i < 3 ? 0.01 : 0.012) + (L && i === 7 ? 0.008 : 0));
      if (top < 0.3) { rad[0] = rad[0]! * 0.55; rad[1] = rad[1]! * 0.88; } // slim under the cloth, so a raised thigh stays behind the hem
      m.tube(pts, rad, 8, (i, k) => shade(o.shin && i > 3 ? o.shin : col, (1 + 0.035 * this.fold[(k * 5 + i) % 24]!) * (i > 6 ? 0.9 : 1)), { bump: (i, a) => (L ? 0.04 : 0.018) * Math.sin(a * 3 + i * 2.2) });
      if (o.wraps) {
        // Winding bands from the ankle to under the knee, each lapping the last, a little askew.
        m.part('wraps', 25);
        const n = 6;
        for (let i = 0; i < n; i++) {
          const t0 = lerp(0.9, 0.1, i / n), t1 = lerp(0.9, 0.1, (i + 1.12) / n);
          const R = curve([[0.1, 0.058], [0.32, 0.0655 * g], [0.55, 0.059], [0.8, 0.0465], [0.95, 0.043]]);
          const ring = (t: number, k: number): V3[] => {
            const f = aim(dn(t), sub(dn(t - 0.05), dn(t + 0.05)), [0, 0, 1]);
            return Array.from({ length: 8 }, (_, j) => { const a = (j / 8) * Math.PI * 2; return put(f, [Math.sin(a) * (R(t) + L * 0.026 * t) * k, s * 0.012 * Math.sin(a + i * 0.9), Math.cos(a) * (R(t) + L * 0.026 * t) * k]); });
          };
          m.loft([ring(t0, 1.05), ring(t1, 0.97)], () => shade(o.wraps!, i % 2 ? 1.03 : 0.9));
        }
      }
    }
  }
  /** Plain stockings from the thigh to the shoe, for a skirt that lifts as she walks. */
  stockings(col: Col): void {
    for (const s of [1, -1]) {
      const { hip, knee, foot } = this.leg(s);
      this.m.part('leg', 55);
      const pts = [mix3(hip, knee, 0.55), mix3(hip, knee, 0.93), mix3(knee, foot, 0.1), mix3(knee, foot, 0.34), mix3(knee, foot, 0.7), mix3(knee, foot, 0.98)];
      this.m.tube(pts.map((p, i): V3 => [p[0], p[1], p[2] - (i === 3 ? 0.018 : i === 4 ? 0.008 : 0)]), [0.068, 0.052, 0.048, 0.053, 0.038, 0.034], 6, () => col);
    }
  }
  shoes(kind: 'shoe' | 'boot' | 'clog', col: Col): void {
    const { m } = this;
    for (const s of [1, -1]) {
      const { foot, turn, knee } = this.leg(s);
      const t = turn * D;
      const f: Frame = { o: [foot[0], 0, foot[2]], x: [Math.cos(t), 0, -Math.sin(t)], y: [0, 1, 0], z: [Math.sin(t), 0, Math.cos(t)] };
      // [z, half width, height of the top, squareness] from heel to toe; the big toe side longer.
      const k = kind === 'clog' ? 1.08 : 1; // wider, not longer: the walk plants every shoe alike
      const prof: [number, number, number][] = [[-0.074, 0.022, 0.056], [-0.055, 0.037, 0.085], [0.02, 0.041, 0.09], [0.078, 0.048, 0.063], [0.13, 0.048, 0.047], [0.168, 0.034, 0.037], [0.186, 0.014, 0.026]];
      const rows = prof.map(([z, w, h]) => {
        const W = w * k;
        const lift = kind === 'clog' ? 0.012 : 0;
        const in_ = -s * 0.012 * smooth(0.03, 0.18, z);
        const pt = (x: number, y: number): V3 => put(f, [x * W + in_, y, z]);
        return [pt(-0.98, 0.001), pt(-1.05, 0.015), pt(-0.9, 0.55 * h + 0.006 + lift), pt(-0.32, 0.98 * h + lift), pt(0.32, 0.98 * h + lift), pt(0.9, 0.55 * h + 0.006 + lift), pt(1.05, 0.015), pt(0.98, 0.001)];
      });
      m.part('shoe', 48);
      m.loft(rows, (_i, j) => shade(col, j === 0 || j === 7 ? 0.45 : j === 1 || j === 6 ? 0.66 : 1), { cap0: col, cap1: shade(col, 0.9) });
      if (kind === 'clog') continue;
      const up = norm(sub(knee, foot));
      const at = (h: number): V3 => { const p = mad([foot[0], 0.075, foot[2]], up, h - 0.075); return [p[0], h, p[2] - 0.016 * smooth(0.1, 0.32, h)]; };
      m.part('shaft', 48);
      if (kind === 'shoe') m.tube([at(0.055), at(0.1), at(0.128), at(0.132), at(0.12)], [0.048, 0.047, 0.056, 0.053, 0.036], 8, (i) => shade(col, [1, 1, 1.05, 0.8, 0.5][i]!), { bump: (i, a) => (i === 2 ? 0.05 * Math.sin(a * 3 + s) : 0) });
      else {
        const T = 0.37;
        m.tube([at(0.055), at(0.1), at(0.14), at(0.2), at(0.29), at(T - 0.045), at(T - 0.048), at(T), at(T - 0.01)], [0.048, 0.046, 0.053, 0.054, 0.066, 0.065, 0.073, 0.071, 0.05], 8, (i) => shade(col, [1, 0.95, 1.05, 0.96, 1, 1, 0.82, 0.86, 0.4][i]!), { bump: (i, a) => (i > 0 && i < 5 ? 0.035 * Math.sin(a * 2 + i * 2.4) : 0) });
      }
    }
  }

  /** Neck and the skin a neckline shows. */
  neck(skin: Col, head: V3, o: { chest?: number } = {}): void {
    const { m } = this;
    const w = this.b.woman ? 0.86 : 1;
    m.part('neck', 55);
    const g = lerp(1, this.b.girth, 0.4) * w;
    const base: V3 = [0, 1.47, -0.03];
    const top: V3 = add(head, [0, -0.045, -0.022]);
    const rows = [0, 0.3, 0.65, 1].map((t, i) => {
      const c = mix3(base, top, t);
      const R: [number, number] = ([[0.082, 0.062], [0.06, 0.055], [0.053, 0.053], [0.054, 0.056]] as [number, number][])[i]!;
      return Array.from({ length: 10 }, (_, j) => { const a = this.ang(j, 10); return [c[0] + Math.sin(a) * R[0] * g, c[1] - (i < 2 ? 0.03 * Math.max(0, Math.cos(a)) * (1 - t * 2) : 0), c[2] + Math.cos(a) * R[1] * g] as V3; });
    });
    m.loft(rows, () => shade(skin, 0.96));
    // Close the gap between neck and cloth at the sides and back.
    const ring = Array.from({ length: 11 }, (_, j) => lerp(55, 305, j / 10) * D);
    m.part('nape', 60);
    m.loft([ring.map((a): V3 => [Math.sin(a) * 0.045 * g, 1.515, -0.034 + Math.cos(a) * 0.045 * g]), ring.map((a) => this.torso(a, this.b.woman ? 1.46 : 1.485, -0.004))], () => shade(skin, 0.9), { closed: false, out: [0, 1, 0] });
    if (o.chest) {
      // Skin inside an open neck: the torso itself, a hair in from the cloth.
      const n = 9;
      m.part('chest', 60);
      m.loft([1.5, 1.47, 1.43, 1.47 - o.chest].map((y) => Array.from({ length: n }, (_, j) => this.torso(lerp(-72, 72, j / (n - 1)) * D, y, -0.007))), () => shade(skin, 0.98), { closed: false, out: [0, 0.4, 1] });
    }
  }

  /** Reach: shoulder, elbow, wrist for a pose. `s` 1 = left. */
  arm(s: number, pose: Arm): { S: V3; E: V3; W: V3; dir: V3; palm: V3 } {
    const w = this.b.woman;
    const S = this.bend([s * (w ? 0.148 : 0.172) * this.b.shoulders, w ? 1.415 : 1.425, -0.028]);
    const L1 = w ? 0.272 : 0.285, L2 = w ? 0.248 : 0.262;
    const g = (this.b.girth - 1) * 0.17;
    const bel = this.b.belly * 0.055;
    const wy = this.waist;
    const pos: Record<Arm, { T: V3; pole: V3; dir: V3; palm: V3 }> = {
      down: { T: [s * (0.262 + g + (w ? 0.03 : 0)), S[1] - (L1 + L2) * 0.975, 0.03 + this.b.stoop * 0.004], pole: [s * 0.55, 0, -1], dir: [s * 0.0, -1, 0.16], palm: [-s, 0, -0.22] },
      hip: { T: [s * (this.tw(wy) + 0.052), wy + 0.012, 0.015], pole: [s, -0.1, -0.9], dir: [-s * 0.52, -0.5, 0.62], palm: [-s, 0.1, -0.7] },
      belt: { T: [s * 0.15, wy + 0.055, this.tf(wy) + 0.018], pole: [s, -0.5, -0.9], dir: [-s * 0.72, -0.62, 0.06], palm: [0, -0.1, -1] },
      clasp: { T: [s * 0.092, wy - 0.045, this.tf(wy) + 0.052 + bel], pole: [s, -0.6, -0.9], dir: [-s * 0.86, -0.42, 0.16], palm: [-s * 0.1, 0.1, -1] },
      hold: { T: [s * 0.2, wy + 0.03, 0.2 + bel], pole: [s * 0.7, -0.6, -0.6], dir: [-s * 0.15, 0.05, 1], palm: [-s, 0, 0] },
      rest: { T: [S[0] + s * 0.4 * (L1 + L2), S[1] - 0.9 * (L1 + L2), S[2] + 0.035], pole: [s * 0.2, 0, -1], dir: [s * 0.34, -1, 0.07], palm: [-1 * s, -0.3, -0.05] },
      staff: { T: [s * 0.3, 1.13, 0.2], pole: [s * 0.8, -1, -0.5], dir: [-s * 0.05, 0.12, 1], palm: [-s, 0, 0.1] },
    };
    const p = pos[pose];
    let v = sub(p.T, S);
    const d = Math.min(len(v), (L1 + L2) * 0.997);
    v = norm(v);
    const W = mad(S, v, d);
    const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
    const po = norm(mad(p.pole, v, -dot(p.pole, v)));
    return { S, E: add(mad(S, v, x), mul(po, h)), W, dir: norm(p.dir), palm: p.palm };
  }
  /** Arms with sleeves and hands. */
  arms(kind: 'long' | 'rolled' | 'wide' | 'bare', cloth: Col, skin: Col, poses: [Arm, Arm], o: { cuff?: Col; under?: Col } = {}): { W: V3; f: Frame }[] {
    const { m } = this;
    const out: { W: V3; f: Frame }[] = [];
    const g = lerp(1, this.b.girth, 0.7) * (this.b.woman ? 0.86 : 1);
    [1, -1].forEach((s, q) => {
      const { S, E, W, dir, palm } = this.arm(s, poses[q]!);
      const U = (t: number): V3 => mix3(S, E, t), F = (t: number): V3 => mix3(E, W, t);
      const w = this.b.woman;
      const root = this.bend([s * 0.085 * this.b.shoulders, w ? 1.392 : 1.4, -0.026]);
      const up = this.bend([s * (w ? 0.128 : 0.147) * this.b.shoulders, w ? 1.4 : 1.409, -0.028]);
      const sh = add(S, mul(norm(sub(E, S)), 0.026));
      const wr = (i: number, a: number): number => 0.045 * Math.sin(a * 2 + i * 2.6 + q) + (i % 2 ? 0.05 : -0.02);
      const sk = (i: number, k: number): Col => shade(cloth, 1 + 0.045 * this.fold[(i * 7 + k * 3) % 24]!);
      const face: V3 = [0, 0, 1];
      m.part('sleeve', 52);
      if (kind === 'rolled') {
        m.tube([root, up, sh, U(0.32), U(0.62), U(0.95), F(0.12)], [0.066, 0.0665, 0.0655, 0.063, 0.057, 0.06, 0.062].map((r) => r * g), 8, sk, { face, bump: (i, a) => (i > 2 ? wr(i, a) : 0) });
        m.part('roll', 50);
        m.tube([F(0.08), F(0.1), F(0.19), F(0.21), F(0.17)], [0.05, 0.069, 0.066, 0.056, 0.036].map((r) => r * g), 8, (i) => shade(cloth, [0.8, 1.06, 1, 0.8, 0.4][i]!), { face });
        m.part('forearm', 55);
        m.tube([F(0.1), F(0.3), F(0.6), F(0.98), mad(W, dir, 0.012)], [0.044, 0.0445, 0.036, 0.0265, 0.026].map((r) => r * g), 8, () => skin, { face });
      } else if (kind === 'wide') {
        m.tube([root, up, sh, U(0.36), U(0.88), F(0.2), F(0.5), F(0.74), F(0.72)], [0.066, 0.0665, 0.0655, 0.062, 0.066, 0.074, 0.086, 0.099, 0.06].map((r) => r * g), 8, (i, k) => (i === 8 ? shade(cloth, 0.35) : sk(i, k)), { face, bump: (i, a) => (i > 2 && i < 8 ? wr(i, a) * 0.7 : 0) });
        m.part('undersleeve', 50);
        m.tube([F(0.55), F(0.85), F(0.99)], [0.04, 0.035, 0.032].map((r) => r * g), 8, () => o.under ?? cloth, { face });
      } else {
        m.tube([root, up, sh, U(0.34), U(0.66), U(0.92), F(0.08), F(0.24), F(0.55), F(0.86)], [0.066, 0.0665, 0.0655, 0.062, 0.054, 0.058, 0.0545, 0.057, 0.048, 0.041].map((r) => r * g), 8, sk, { face, bump: (i, a) => (i > 2 ? wr(i, a) * 0.8 : 0) });
        m.part('cuff', 45);
        m.tube([F(0.83), F(0.84), F(0.985), F(0.99)], [0.036, 0.045, 0.041, 0.024].map((r) => r * g), 8, (i) => shade(o.cuff ?? cloth, i === 3 ? 0.4 : o.cuff ? 1 : 0.9), { face });
      }
      const f = aim(W, dir, palm);
      this.hand(f, s, skin, poses[q]!, g);
      out.push({ W, f });
    });
    return out;
  }
  /** A hand: a flat palm, four fingers bent at two joints, a thumb. Y along it, Z out of the palm. */
  private hand(f: Frame, s: number, skin: Col, pose: Arm, g0: number): void {
    const { m } = this;
    const k = lerp(1, g0, 0.6);
    const side = -s;
    const P = (x: number, y: number, z: number): V3 => put(f, [x * side * k, y * k, z * k]);
    m.part('palm', 60);
    const row = (y: number, w: number, t: number, z = 0): V3[] => Array.from({ length: 6 }, (_, j) => { const a = (j / 6) * Math.PI * 2 + Math.PI / 6; return P(Math.sin(a) * w * 1.05, y, z + Math.cos(a) * t); });
    m.loft([row(-0.012, 0.024, 0.02), row(0.02, 0.031, 0.0185, -0.001), row(0.058, 0.041, 0.0165, -0.003), row(0.088, 0.04, 0.013, -0.003)], () => skin, { cap1: skin });
    const curl: Record<Arm, number> = { down: 24, hip: 12, belt: 40, clasp: 34, hold: 78, staff: 80, rest: 24 };
    const c = curl[pose] * D;
    for (let i = 0; i < 4; i++) {
      const x = 0.03 - i * 0.0195;
      const L = [0.066, 0.074, 0.07, 0.055][i]!;
      const c1 = c * (0.75 + 0.12 * i), c2 = c * 1.55 + 0.1;
      const a: V3 = [x, 0.08, -0.002];
      const b: V3 = [x * 1.02, a[1] + Math.cos(c1) * L * 0.52, a[2] + Math.sin(c1) * L * 0.52];
      const e: V3 = [x * 0.98, b[1] + Math.cos(c1 + c2) * L * 0.6, b[2] + Math.sin(c1 + c2) * L * 0.6];
      m.part('finger', 60);
      this.digits.push({ s, thumb: false, at: [P(...a), P(...b), P(...e)] });
      m.tube([P(...a), P(...b), P(...e)], [0.0118 * k, 0.0108 * k, 0.0068 * k], 4, (n) => shade(skin, n === 2 ? [1, 0.9, 0.88] : 1), { face: f.z, cap1: shade(skin, [1, 0.9, 0.88]) });
    }
    m.part('thumb', 60);
    const t = pose === 'hold' || pose === 'staff' ? 1 : 0;
    this.digits.push({ s, thumb: true, at: [P(0.02, 0.012, 0.004), P(0.046, 0.045, 0.014), P(0.05, 0.078, 0.02), P(0.044, 0.1, 0.026)] });
    m.tube([P(0.02, 0.012, 0.004), P(0.046 - t * 0.01, 0.045, 0.014 + t * 0.012), P(0.05 - t * 0.02, 0.078, 0.02 + t * 0.024), P(0.044 - t * 0.03, 0.1, 0.026 + t * 0.026)], [0.017 * k, 0.0145 * k, 0.0115 * k, 0.0075 * k], 4, () => skin, { face: f.z, cap1: skin });
  }

  // ---- Worn over the top ---------------------------------------------------------------------

  /** A cape or shawl over the shoulders. `drop` below the shoulder line, `edge` per column. */
  cape(col: Col, o: { drop: number; dag?: boolean; point?: number; trim?: Col; open?: boolean; neck?: number }): void {
    const { m } = this;
    const N = o.dag ? 24 : 20;
    const w = this.b.woman ? 0.87 : 1;
    const S = this.b.shoulders;
    const W = curve([[1.0, 0.262], [1.2, 0.258], [1.32, 0.25 * S], [1.38, 0.238 * S], [1.425, 0.205 * S], [1.46, 0.15], [1.5, 0.095], [1.535, 0.079]]);
    const F = curve([[1.0, 0.17], [1.2, 0.165], [1.32, 0.158], [1.38, 0.142], [1.425, 0.118], [1.46, 0.093], [1.5, 0.078], [1.535, 0.074]]);
    const B = curve([[1.0, 0.17], [1.2, 0.165], [1.32, 0.155], [1.38, 0.145], [1.425, 0.13], [1.46, 0.108], [1.5, 0.085], [1.535, 0.074]]);
    const R = 4;
    const end = (j: number): number => {
      const a = this.ang(j, N);
      const c = Math.cos(a);
      return 1.44 - o.drop - (o.point ?? 0) * Math.max(0, c < 0 ? -c : c * 0.55) ** 2.5 - (o.dag ? (j % 2 ? 0.032 : 0) : 0.004 * this.fold[j % 24]!) + 0.03 * Math.abs(Math.sin(a)) ** 2;
    };
    const rows: V3[][] = [];
    const top = o.neck ?? 1.535;
    for (let i = 0; i <= R; i++)
      rows.push(Array.from({ length: N }, (_, j) => {
        const a = this.ang(j, N);
        const v = i / R;
        const y = lerp(top, end(j), v ** 0.92);
        const fo = this.fold[j % 24]! * 0.009 * smooth(0.25, 1, v);
        const c = Math.cos(a);
        return [(W(y) * w + fo) * pw(Math.sin(a), 0.9), y, -0.026 + ((c > 0 ? F(y) + this.b.belly * 0.02 : B(y)) + fo) * pw(c, 0.9)] as V3;
      }));
    m.part('cape', 42);
    m.loft(rows, (i, j) => shade(col, 1 + 0.045 * this.fold[(j + i) % 24]!), { inner: shade(col, 0.3) });
    if (o.trim) {
      m.part('capetrim', 40);
      const a = rows[R]!, b = rows[R - 1]!;
      const out = (p: V3): V3 => mad(p, norm([p[0], 0.2, p[2]]), 0.004);
      m.loft([a.map((p, j) => out(mix3(p, b[j]!, 0.35))), a.map(out)], () => o.trim!);
    }
  }
  /** A shawl: wrapped round, crossed and tucked in front, a point down the back. */
  shawl(col: Col, trim: Col): void {
    this.cape(col, { drop: 0.17, point: 0.2, trim, neck: 1.52 });
    const { m } = this;
    // The crossing fold in front.
    m.part('cross', 40, true);
    const A: V3[] = [[0.062, 1.485, 0.058], [0.045, 1.42, 0.098], [0.01, 1.32, 0.142], [-0.03, 1.22, 0.15]];
    const w = [0.012, 0.038, 0.052, 0.036];
    m.loft([A.map((p, i): V3 => [p[0] + w[i]!, p[1] + 0.02, p[2] - 0.012]), A.map((p): V3 => [p[0], p[1], p[2] + 0.012]), A.map((p, i): V3 => [p[0] - w[i]!, p[1] - 0.02, p[2] - 0.01])], (i) => shade(col, [0.9, 1.08, 0.92][i]!), { closed: false, out: [0, 0, 1], inner: shade(col, 0.4) });
  }
  /** A cloak down the back, open in front, pinned at the throat. */
  cloak(col: Col, hem: number, pin: Col, wide = 74): void {
    const { m } = this;
    const N = 17, R = 7;
    const rows: V3[][] = [];
    const W = curve([[0.3, 0.33], [0.7, 0.3], [1.0, 0.275], [1.25, 0.262], [1.37, 0.25], [1.43, 0.212], [1.47, 0.15], [1.51, 0.095], [1.54, 0.082]]);
    const B = curve([[0.3, 0.27], [0.7, 0.24], [1.0, 0.205], [1.25, 0.18], [1.37, 0.165], [1.43, 0.142], [1.47, 0.115], [1.51, 0.088], [1.54, 0.075]]);
    for (let i = 0; i <= R; i++) {
      const v = i / R;
      rows.push(Array.from({ length: N }, (_, j) => {
        const open = lerp(16, wide, smooth(0, 0.35, v));
        const a = lerp(open, 360 - open, j / (N - 1)) * D;
        const y = lerp(1.54, hem, v ** 1.35) - 0.01 * this.fold[j]! * v;
        const f = this.fold[(j * 5) % 24]! * 0.022 * smooth(0.15, 1, v);
        const c = Math.cos(a);
        return [(W(y) + f) * pw(Math.sin(a), 0.9), y, -0.03 + (c > 0 ? 0.125 * smooth(1.54, 1.38, y) + 0.075 : B(y) + f) * pw(c, 0.9)] as V3;
      }));
    }
    m.part('cloak', 42, true);
    m.loft(rows, (i, j) => shade(col, 1 + 0.05 * this.fold[(j * 5 + i) % 24]!), { closed: false, out: [0, 0, -1], inner: shade(col, 0.55) });
    m.part('pin', 30);
    m.ball([0.0, 1.488, 0.066], [0.018, 0.018, 0.008], pin, 3, 7);
  }
}
void cross;
