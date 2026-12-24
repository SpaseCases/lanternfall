// Villager look study: heads. A face is one sculpted skin (brow, sockets, nose, cheeks, lips,
// jaw as soft bumps on a skull), and hair, beards and cloth are shells that follow that same
// surface, so every hair style and hat fits every face. Head space: origin at the skull's
// middle, +Y up, +Z out of the face, metres. Eyes are plain dark ovals (no whites, no
// pupils): the owner found detailed faces uncanny in an earlier game.

import { add, aim, clamp, curve, len, lerp, mad, mix3, mul, norm, plain, shade, smooth, sub, type Col, type Mesh, type V3 } from './mesh.ts';

export interface Face {
  /** Jaw width, chin length, nose length, nose width, brow weight, cheekbones, hollow cheeks, face width: 1 is the plain face. */
  jaw: number;
  chin: number;
  nose: number;
  noseW: number;
  brow: number;
  cheek: number;
  gaunt: number;
  wide: number;
  /** Lips a little fuller. */
  lips: number;
  /** Bump on the bridge of the nose. */
  hook: number;
  /** Eye size. */
  eye: number;
  /** Softer flesh: rounder cheeks, no hard folds beside the mouth. */
  soft: number;
}
export const PLAIN_FACE: Face = { jaw: 1, chin: 1, nose: 1, noseW: 1, brow: 1, cheek: 1, gaunt: 0, wide: 1, lips: 1, hook: 0, eye: 1, soft: 0 };

const D = Math.PI / 180;
const g2 = (x: number, y: number, x0: number, y0: number, sx: number, sy: number): number => Math.exp(-(((x - x0) / sx) ** 2) - ((y - y0) / sy) ** 2);
const pw = (v: number, e: number): number => Math.sign(v) * Math.abs(v) ** e;

export class Head {
  readonly f: Face;
  /** Under a hat, hair lies flat above this height. */
  flat = 1;
  private W: (y: number) => number;
  private F: (y: number) => number;
  private B: (y: number) => number;
  constructor(f: Face) {
    this.f = f;
    const j = f.jaw, w = f.wide;
    this.W = curve([[-0.116, 0.02 * j], [-0.105, 0.034 * j], [-0.085, 0.049 * j], [-0.062, 0.058 * lerp(1, j, 0.8)], [-0.04, 0.0635 * w], [-0.015, 0.0685 * w], [0.004, 0.07 * w], [0.03, 0.0735 * w], [0.055, 0.0755 * w], [0.08, 0.07 * w], [0.1, 0.055 * w], [0.114, 0.034 * w], [0.123, 0.001]]);
    this.F = curve([[-0.116, 0.028], [-0.105, 0.07], [-0.085, 0.08], [-0.062, 0.081], [-0.04, 0.083], [-0.015, 0.085], [0.004, 0.084], [0.03, 0.088], [0.055, 0.0885], [0.08, 0.079], [0.1, 0.057], [0.114, 0.032], [0.123, 0.001]]);
    this.B = curve([[-0.116, 0.01], [-0.105, 0.005], [-0.085, 0.012], [-0.062, 0.03], [-0.04, 0.062], [-0.015, 0.084], [0.004, 0.093], [0.03, 0.1], [0.055, 0.1], [0.08, 0.088], [0.1, 0.066], [0.114, 0.038], [0.123, 0.001]]);
  }
  /** The plain skull at angle a (0 = front, +90° = the head's left) and height y. */
  skull(a: number, y: number): V3 {
    const W = this.W(y), F = this.F(y), B = this.B(y);
    return [W * pw(Math.sin(a), 0.88), y, (F - B) / 2 + ((F + B) / 2) * pw(Math.cos(a), 0.88)];
  }
  /** The face: the skull with its features. */
  at(a: number, y: number): V3 {
    const p = this.skull(a, y);
    if (Math.cos(a) < 0) return p;
    const f = this.f;
    const x = Math.abs(p[0]);
    let z = 0;
    // Nose: a ridge from the brow to the tip, then a quick turn under.
    const ny = y / f.nose;
    const ridge = ny > 0.024 || ny < -0.05 ? 0 : ny > -0.03 ? smooth(0.026, -0.03, ny) ** 0.9 * 0.0265 : lerp(0.0265, 0.0, (-0.03 - ny) / 0.02);
    const nw = lerp(0.014, 0.0205 * f.noseW, smooth(0.02, -0.03, ny));
    z += ridge * clamp(1 - x / nw) ** 0.85 * lerp(1, f.nose, 0.6);
    z += 0.005 * f.noseW * g2(x, y, 0.0105 * f.noseW, -0.034 * f.nose, 0.006, 0.008);
    z += f.hook * 0.005 * g2(x, y, 0, 0.0, 0.006, 0.01);
    // Eye sockets, brow, cheekbones, hollows.
    z -= 0.0075 * g2(x, y, 0.029, 0.006, 0.017, 0.0125);
    z += 0.0062 * f.brow * g2(x, y, 0.027, 0.029, 0.024, 0.009);
    z += 0.0055 * f.cheek * g2(x, y, 0.045, -0.018, 0.016, 0.013);
    z -= (0.002 + 0.0055 * f.gaunt) * g2(x, y, 0.046, -0.052, 0.014, 0.018);
    // Muzzle, lips, chin.
    z += 0.0045 * (1 - 0.6 * f.soft) * g2(x, y, 0, -0.056, 0.026, 0.018);
    z += 0.006 * f.soft * g2(x, y, 0.038, -0.046, 0.02, 0.026);
    z += 0.002 * f.lips * g2(x, y, 0, -0.0585, 0.021, 0.009);
    z -= 0.0012 * g2(x, y, 0, -0.077, 0.026, 0.008);
    z += 0.0075 * f.chin * (1 - 0.5 * f.soft) * g2(x, y, 0, -0.097, 0.024 + 0.012 * f.soft, 0.015);
    // Softer faces are shorter from nose to chin.
    const py = y > -0.034 ? y : -0.034 + (y + 0.034) * (1 - 0.13 * f.soft);
    return [p[0] * (1 + 0.05 * f.cheek * g2(x, y, 0.06, -0.012, 0.02, 0.014) - 0.05 * f.gaunt * g2(x, y, 0.055, -0.055, 0.02, 0.02)), py, p[2] + z];
  }
  /** Out from the surface at a, y. */
  out(a: number, y: number): V3 {
    const p = this.skull(a, clamp(y, -0.05, 0.123));
    return norm([p[0], (p[1] - 0.005) * 0.9, p[2] + 0.006]);
  }

  /** Skin, ears, eyes, brows. `beardShade`: a shaved or stubbled jaw. */
  build(m: Mesh, skin: Col, hair: Col, o: { stubble?: number; age?: number; ears?: boolean; browW?: number; eye?: Col; lash?: boolean } = {}): void {
    const A = [0, 6.5, 14, 25, 38, 55, 76, 100, 128, 155, 180];
    const phis = [...A, ...A.slice(1, -1).reverse().map((a) => -a)].map((a) => a * D);
    const ys = [0.123, 0.108, 0.082, 0.056, 0.034, 0.021, 0.006, -0.012, -0.03, -0.04, -0.0475, -0.0535, -0.0595, -0.0655, -0.077, -0.088, -0.099, -0.109, -0.116];
    const f = this.f;
    m.part('face', 62, false, 0.45);
    const rows = ys.map((y) => phis.map((a) => this.at(a, y)));
    m.loft(rows, (i, j) => {
      const p = rows[i]![j]!;
      const x = Math.abs(p[0]), y = p[1];
      const front = p[2] > 0.02 ? 1 : 0;
      const flush = front * (0.55 * g2(x, y, 0.04, -0.028, 0.02, 0.016) + 0.6 * g2(x, y, 0, -0.03, 0.012, 0.012));
      let c: V3 = [1, 1 - 0.14 * flush, 1 - 0.17 * flush];
      const st = o.stubble ?? 0;
      if (st) {
        const s = st * smooth(-0.03, -0.055, y) * (p[2] > -0.01 ? 1 : 0.3);
        c = [c[0] * (1 - 0.42 * s), c[1] * (1 - 0.4 * s), c[2] * (1 - 0.34 * s)];
      }
      return shade(skin, c);
    }, { cap1: shade(skin, 0.8) });
    if (o.ears !== false)
      for (const s of [1, -1]) {
        // A shell: rim out and back, lobe down.
        const c = this.at(s * 97 * D, -0.004);
        const E = (y: number, z: number, x: number): V3 => [c[0] + s * x, c[1] + y, c[2] + z];
        const rim = [E(-0.03, 0.006, 0.003), E(-0.006, 0.013, 0.002), E(0.016, 0.011, 0.002), E(0.028, -0.004, 0.009), E(0.018, -0.019, 0.015), E(-0.004, -0.017, 0.014), E(-0.024, -0.005, 0.008)];
        const root = [E(-0.026, 0.004, -0.006), E(-0.006, 0.01, -0.006), E(0.012, 0.008, -0.006), E(0.02, -0.004, -0.006), E(0.012, -0.012, -0.006), E(-0.004, -0.012, -0.006), E(-0.02, -0.004, -0.006)];
        m.part('ear', 50);
        m.loft([root, rim], () => shade(skin, [0.98, 0.84, 0.82]), { cap1: shade(skin, [0.8, 0.6, 0.57]) });
      }
    const eye = o.eye ?? plain('#33241e');
    for (const s of [1, -1]) {
      const P = (x: number, y: number, k = 0.002): V3 => {
        const p = this.on(s * x, y);
        return [p[0], p[1], p[2] + k];
      };
      // Eye: one small dark oval lying on the face, not sunk in a socket, so it never reads as a hole.
      const ex = 0.0285 * lerp(1, f.wide, 0.7), ey = 0.0045, rx = 0.0062 * f.eye, ry = 0.0074 * f.eye;
      const arc = [-1, -0.78, -0.3, 0.3, 0.78, 1];
      const flat = P(ex, ey, 0)[2];
      const E = (u: number, w: number, k: number): V3 => {
        const p = P(ex + u * rx, ey + w * ry, 0);
        return [p[0], p[1], lerp(p[2], flat, 0.3) + k];
      };
      m.part('eye', 20, true, 0);
      m.loft([arc.map((u) => E(u, Math.sqrt(1 - u * u), 0.0036)), arc.map((u) => E(u, -Math.sqrt(1 - u * u), 0.0036))], () => eye, { closed: false, out: [0, 0, 1] });
      if (o.lash) {
        // The upper lashes: one thin line, a little past the outer corner.
        const L = [-1.05, -0.5, 0.2, 0.9, 1.55];
        const ly = (u: number): number => (u > 1 ? 0.35 : Math.sqrt(1 - Math.min(1, u * u)) * 0.95 + 0.12);
        m.part('lash', 20, true, 0);
        m.loft([L.map((u) => E(u, ly(u) + 0.24 * (u > 1 ? 0.3 : 1), 0.0042)), L.map((u) => E(u, ly(u) - 0.12, 0.0042))], () => eye, { closed: false, out: [0, 0, 1] });
      }
      // Brow: a tapering strip of hair.
      const bw = (o.browW ?? 1) * 0.0048;
      const lady = o.browW !== undefined && o.browW < 0.8 ? 1 : 0;
      const by = 0.0225 + 0.001 * f.brow + 0.0018 * lady;
      m.part('brow', 30, true, 0.3);
      const line: [number, number, number][] = [[0.0135, by + 0.0026, 0.75], [0.0245, by + 0.0042, 0.95], [0.0365, by + 0.0045, 0.8], [0.0475, by - 0.001, 0.25]];
      const up = line.map(([x, y, t]) => P(x, y + bw * t, 0.0012));
      const mid = line.map(([x, y, t]) => P(x, y, 0.0045 * t + 0.001));
      const dn = line.map(([x, y, t]) => P(x, y - bw * t, 0.0008));
      m.loft([up, mid, dn], () => shade(hair, 0.8), { closed: false, out: [0, 0, 1] });
    }
    // Mouth: one soft shape a shade under the skin, darker along the top. No teeth, no line drawn round it.
    const mw = 0.0205 * lerp(1, f.jaw, 0.5) * (0.9 + 0.1 * f.lips), my = -0.0585;
    const full = f.lips > 1 ? 0.0034 * f.lips : 0.0046;
    const M = (x: number, y: number, k: number): V3 => {
      const p = this.on(x, y);
      return [p[0], p[1], p[2] + k];
    };
    const us = [-1, -0.62, -0.22, 0, 0.22, 0.62, 1];
    const bow = (u: number): number => (1 - u * u) ** 0.7 * (Math.abs(u) < 0.1 ? 0.8 : 1);
    const lift = (u: number): number => 0.0012 * u * u;
    const upper = shade(skin, f.lips > 1 ? [0.72, 0.4, 0.43] : [0.42, 0.24, 0.22]);
    const lower = shade(skin, f.lips > 1 ? [0.9, 0.55, 0.57] : [0.8, 0.6, 0.56]);
    m.part('mouth', 20, true, 0);
    m.loft([us.map((u) => M(u * mw, my + lift(u) + full * bow(u), 0.0014)), us.map((u) => M(u * mw, my + lift(u) - 0.0006, 0.0018))], () => upper, { closed: false, out: [0, 0, 1] });
    m.loft([us.map((u) => M(u * mw * 0.86, my + lift(u) - 0.0006, 0.0018)), us.map((u) => M(u * mw * 0.86, my + lift(u) - 0.0006 - full * (f.lips > 1 ? 1.25 : 0.95) * Math.sqrt(1 - u * u), 0.0016))], () => lower, { closed: false, out: [0, 0, 1] });
  }
  /** The face surface under a point (x, y) seen from the front. */
  on(x: number, y: number): V3 {
    let lo = 0, hi = Math.PI / 2;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (this.skull(mid, y)[0] < Math.abs(x)) lo = mid;
      else hi = mid;
    }
    return this.at(Math.sign(x || 1) * lo, y);
  }

  /**
   * A shell over the head from the crown (or `top`) down to `edge(angle)`: hair, coifs,
   * kerchiefs, veils. Below the ears it hangs free. `thick(angle, 0 crown … 1 edge)` in metres.
   */
  shell(m: Mesh, name: string, o: { cols: number; rows: number; edge: (a: number) => number; top?: (a: number) => number; thick: (a: number, v: number) => number; col: (j: number, v: number, a: number) => Col; strip?: boolean; crease?: number; hang?: (a: number, d: number) => V3; from?: number; to?: number; inner?: Col; turn?: number }): void {
    m.part(name, o.crease ?? 45);
    const whole = o.from === undefined;
    const n = o.cols;
    const phis = Array.from({ length: n }, (_, j) => (whole ? (j / n) * Math.PI * 2 - Math.PI + (o.turn ?? 0) : lerp(o.from!, o.to!, j / (n - 1))));
    const rows: V3[][] = [];
    const LOW = -0.035;
    const surf = (a: number, y: number): V3 => {
      if (y >= LOW) return this.skull(a, y);
      const p = this.skull(a, LOW);
      const d = LOW - y;
      const h = o.hang?.(a, d) ?? [0, 0, 0];
      return [p[0] + h[0], y + h[1], p[2] + h[2]];
    };
    // One height at the crown, or uneven hair leaves a pinhole there.
    const crown = phis.reduce((s, a) => s + o.thick(a, 0), 0) / n;
    for (let i = 0; i <= o.rows; i++) {
      const v = i / o.rows;
      rows.push(phis.map((a) => {
        const top = o.top?.(a) ?? 0.123;
        const e = o.edge(a);
        const y = lerp(top, e, o.top ? v : v ** 1.55);
        return mad(surf(a, y), this.out(a, y), (i === 0 && !o.top ? crown : o.thick(a, v)) * (name === 'hair' ? lerp(1, 0.18, smooth(this.flat - 0.02, this.flat + 0.006, y)) : 1));
      }));
    }
    // Turn the edge under, back to the head.
    const last = rows[o.rows]!;
    rows.push(phis.map((a, j) => {
      const e = o.edge(a);
      const q = mad(surf(a, e + 0.006), this.out(a, e), -0.004);
      return e < LOW - 0.03 ? mix3(last[j]!, q, 0.6) : q;
    }));
    if (o.top) rows.unshift(phis.map((a) => mad(surf(a, o.top!(a) - 0.004), this.out(a, o.top!(a)), -0.003)));
    const lead = o.top ? 1 : 0;
    const vv = (i: number): number => clamp((i - lead) / o.rows);
    const f = (i: number, j: number): Col => {
      const c = o.col(j % n, vv(i), phis[j % n]!);
      return i === rows.length - 1 ? shade(c, 0.45) : c;
    };
    m.loft(rows, f, { closed: whole, strip: o.strip ? (i, j) => shade(o.col(j, vv(i + 0.5), phis[j]!), i === rows.length - 2 ? 0.5 : 1) : undefined, out: undefined, inner: o.inner });
  }
}

const deg = (a: number): number => Math.abs(((a / D + 540) % 360) - 180);
/** A table by angle from the front (degrees), the same both sides. */
export const around = (t: [number, number][]): ((a: number) => number) => {
  const c = curve(t);
  return (a) => c(deg(a));
};

export type HairStyle = 'short' | 'crop' | 'bowl' | 'shoulder' | 'balding' | 'tied' | 'loose' | 'curls' | 'bald';
export type BeardStyle = 'none' | 'stubble' | 'short' | 'full' | 'long' | 'moustache';

export function buildHair(h: Head, m: Mesh, style: HairStyle, c: Col, r: () => number): void {
  if (style === 'bald') return;
  const cols = 22;
  const clump = Array.from({ length: cols }, () => r());
  const tone = Array.from({ length: cols }, (_, j) => 0.84 + 0.3 * r() + (j % 2 ? 0.06 : -0.06));
  const jag = Array.from({ length: cols }, () => (r() - 0.5) * 0.016);
  const J = (a: number): number => ((Math.round(((a + Math.PI) / (Math.PI * 2)) * cols) % cols) + cols) % cols;
  const tint = (j: number, v: number): Col => shade(c, tone[j]! * lerp(1.12, 0.84, v));
  // Hair lies down where it meets the forehead and temples: no helmet rim.
  const lie = (a: number, v: number, back = 118): number => lerp(1, 0.22, smooth(0.45, 1, v) * smooth(back, back - 34, deg(a)));
  const S = { cols, strip: true, crease: 28, col: tint };
  if (style === 'short' || style === 'crop') {
    const k = style === 'crop' ? 0.55 : 1;
    const e = around([[0, 0.07], [28, 0.066], [48, 0.052], [62, 0.03], [74, -0.006], [84, -0.014], [93, 0.02], [108, 0.012], [122, -0.045], [180, -0.062]]);
    h.shell(m, 'hair', { ...S, rows: 5, edge: (a) => e(a) + jag[J(a)]! * k, thick: (a, v) => k * (0.012 + 0.012 * Math.sin(Math.min(1, v * 1.25) * Math.PI) + 0.007 * clump[J(a)]! * (0.4 + v)) * lie(a, v) });
  } else if (style === 'bowl') {
    const e = around([[0, 0.034], [40, 0.03], [62, 0.012], [78, -0.03], [110, -0.042], [180, -0.055]]);
    h.shell(m, 'hair', { ...S, rows: 5, edge: (a) => e(a) + jag[J(a)]! * 0.6, thick: (a, v) => (0.011 + 0.012 * smooth(0.1, 0.8, v) + 0.006 * clump[J(a)]! * v) * lerp(1, 0.5, smooth(0.7, 1, v) * smooth(100, 60, deg(a))) });
  } else if (style === 'curls') {
    const e = around([[0, 0.062], [48, 0.05], [66, 0.016], [82, -0.012], [94, 0.012], [112, -0.01], [135, -0.05], [180, -0.055]]);
    h.shell(m, 'hair', { ...S, rows: 6, crease: 15, edge: (a) => e(a) + jag[J(a)]!, thick: (a, v) => (0.017 + 0.013 * Math.abs(Math.sin(v * 9 + J(a) * 2.1)) + 0.008 * clump[J(a)]!) * lerp(1, 0.45, smooth(0.6, 1, v) * smooth(112, 80, deg(a))) });
  } else if (style === 'shoulder' || style === 'loose') {
    const L = style === 'loose' ? 1 : 0;
    const e = around([[0, 0.076], [20, 0.066], [40, 0.036], [54, -0.02], [66, L ? -0.13 : -0.09], [84, L ? -0.2 : -0.12], [180, L ? -0.27 : -0.135]]);
    h.shell(m, 'hair', {
      ...S, rows: 8, edge: (a) => e(a) + jag[J(a)]! * 1.6,
      thick: (a, v) => 0.009 + 0.012 * Math.sin(Math.min(1, v * 1.3 + 0.1) * Math.PI * 0.6) * lerp(1, 0.3, smooth(0.5, 1, v) * smooth(50, 36, deg(a))) + 0.007 * clump[J(a)]! * smooth(0.1, 0.8, v) * lerp(1, 0.25, smooth(0.5, 1, v) * smooth(50, 36, deg(a))) - (deg(a) < 12 ? 0.004 : 0),
      inner: shade(c, 0.35),
      hang: (a, d) => [Math.sin(a) * (-0.03 * smooth(0, 0.08, d) + 0.05 * smooth(0.06, 0.24, d)), 0, (deg(a) > 80 ? -0.02 : 0.012) * smooth(0, 0.1, d) - (deg(a) > 80 ? 0.055 * smooth(0.07, 0.24, d) : 0)],
    });
  } else if (style === 'balding') {
    const e = around([[0, -0.03], [70, -0.018], [84, -0.02], [96, 0.0], [112, 0.0], [126, -0.045], [180, -0.06]]);
    const t = around([[0, 0.02], [70, 0.03], [90, 0.046], [180, 0.058]]);
    h.shell(m, 'hair', { ...S, cols: 14, rows: 3, from: 70 * D, to: 290 * D, top: (a) => t(a), edge: (a) => e(a) + jag[J(a)]! * 0.6, thick: (a, v) => (0.003 + 0.009 * Math.sin((0.12 + v * 0.8) * Math.PI) + 0.004 * clump[J(a)]! * v) * lerp(1, 0.4, smooth(100, 74, deg(a))) });
  } else if (style === 'tied') {
    const e = around([[0, 0.074], [24, 0.066], [44, 0.045], [60, 0.018], [74, -0.004], [92, 0.0], [112, -0.03], [180, -0.05]]);
    h.shell(m, 'hair', { ...S, rows: 5, edge: (a) => e(a), thick: (a, v) => (0.009 + 0.01 * Math.sin(Math.min(1, v * 1.2) * Math.PI) + 0.003 * clump[J(a)]! - (deg(a) < 9 || deg(a) > 171 ? 0.004 : 0)) * lie(a, v, 130) });
  }
}

/** A plait: lobes left and right along a path, tapering to a tied tuft. Head or body space. */
export function plait(m: Mesh, path: V3[], w: number, c: Col, tie?: Col): void {
  m.part('plait', 38);
  let L = 0;
  const seg = path.slice(1).map((p, i) => len(sub(p, path[i]!)));
  for (const s of seg) L += s;
  const at = (d: number): { p: V3; t: V3 } => {
    let i = 0;
    while (i < seg.length - 1 && d > seg[i]!) d -= seg[i++]!;
    return { p: mix3(path[i]!, path[i + 1]!, d / seg[i]!), t: norm(sub(path[i + 1]!, path[i]!)) };
  };
  const n = Math.round(L / (w * 0.95));
  for (let i = 0; i < n; i++) {
    const { p, t } = at(((i + 0.5) / n) * L);
    const k = w * lerp(1, 0.68, i / n);
    const f = aim(p, t, [0, 0, 1]);
    const s = i % 2 ? 1 : -1;
    const lean = aim(p, add(f.y, mul(f.x, -0.4 * s)), f.z);
    m.ball(mad(p, f.x, s * k * 0.3), [k * 0.52, k * 0.95, k * 0.5], shade(c, i % 2 ? 1.05 : 0.85), 3, 6, lean);
  }
  const end = at(L * 0.999);
  if (tie) m.ball(end.p, [w * 0.4, w * 0.3, w * 0.4], tie, 3, 6, aim(end.p, end.t, [0, 0, 1]));
  m.ball(mad(end.p, end.t, w * 0.75), [w * 0.34, w * 0.8, w * 0.3], shade(c, 0.9), 3, 5, aim(end.p, end.t, [0, 0, 1]));
}

export function buildBeard(h: Head, m: Mesh, style: BeardStyle, c: Col, r: () => number): void {
  if (style === 'none' || style === 'stubble') return;
  if (style !== 'moustache') {
    const drop = style === 'long' ? 0.115 : style === 'full' ? 0.05 : 0.014;
    const vol = style === 'long' ? 1.35 : style === 'full' ? 1.15 : 0.6;
    const n = 13;
    const R = 5;
    const phis = Array.from({ length: n }, (_, j) => lerp(-88, 88, j / (n - 1)) * D);
    const jag = phis.map(() => (r() - 0.5) * 0.012 * vol);
    const tone = phis.map((_, j) => 0.86 + 0.26 * r() + (j % 2 ? 0.05 : -0.05));
    const top = around([[0, -0.07], [16, -0.069], [26, -0.052], [40, -0.044], [58, -0.034], [76, -0.012], [88, 0.0]]);
    const rows: V3[][] = [];
    const skin = (a: number, y: number): V3 => this_(h, a, y);
    rows.push(phis.map((a) => mad(skin(a, top(a)), h.out(a, top(a)), -0.002)));
    for (let i = 0; i <= R; i++) {
      const v = i / R;
      rows.push(phis.map((a, j) => {
        const c2 = Math.cos(a) ** 1.4;
        const end = lerp(-0.055, -0.118 - drop, clamp(c2 * 1.5) ** 0.75) + jag[j]! * v;
        const y = lerp(top(a) - 0.002, end, v);
        const p = skin(a, Math.max(y, -0.108));
        const t = vol * (0.005 + 0.014 * Math.sin(Math.min(1, v * 1.1 + 0.08) * Math.PI * 0.75)) * lerp(0.45, 1, smooth(0, 0.6, Math.cos(a)));
        const o = h.out(a, clamp(y, -0.05, 0));
        const q: V3 = [p[0] + o[0] * t, y, p[2] + o[2] * t - (y < -0.1 ? (-0.1 - y) * 0.42 : 0)];
        // Below the chin it draws in to a point.
        const pull = smooth(-0.1, -0.14 - drop, y) * (style === 'short' ? 0.2 : style === 'full' ? 0.32 : 0.42);
        return [q[0] * (1 - pull), q[1], q[2] - pull * 0.012];
      }));
    }
    // Underside, back to the throat.
    rows.push(phis.map((a) => {
      const p = skin(a, -0.1);
      return [p[0] * 0.55, -0.104 - drop * 0.35, p[2] * 0.6 - 0.005];
    }));
    m.part('beard', 28);
    m.loft(rows, () => c, { closed: false, out: [0, -0.2, 1], strip: (i, j) => shade(c, i === rows.length - 2 ? 0.5 : tone[j]! * lerp(1.06, 0.86, i / rows.length)) });
  }
  // Moustache: two wings from under the nose.
  m.part('moustache', 40);
  const big = style === 'moustache' ? 1.25 : 1;
  for (const s of [1, -1]) {
    const pts: [number, number, number][] = [[0.0005, -0.0455, 0.8], [0.01, -0.0478, 1], [0.021, -0.0535, 0.85], [0.0305, -0.064, 0.3]];
    const rows = pts.map(([x, y, w]) => {
      const p = h.on(s * x, y);
      const e = 0.0062 * w * big;
      return [[p[0], p[1] + e, p[2] - 0.001], [p[0], p[1] + e * 0.3, p[2] + 0.008 * w * big], [p[0], p[1] - e * 0.9, p[2] + 0.0055 * w * big], [p[0], p[1] - e, p[2] - 0.001]] as V3[];
    });
    m.loft(rows, () => shade(c, 0.95), { closed: false, out: [0, 0, 1] });
  }
}
const this_ = (h: Head, a: number, y: number): V3 => h.at(a, y);

export type HatStyle = 'none' | 'coif' | 'straw' | 'felt' | 'kerchief' | 'veil' | 'hood' | 'bycocket' | 'bun' | 'braid' | 'crownbraid' | 'brim' | 'cap' | 'puff';

/** Cloth and hats on the head. The hood's cape is on the body (clothes.ts). */
export function buildHat(h: Head, m: Mesh, style: HatStyle, c: Col, o: { band: Col; hair: Col; linen: Col; r: () => number }): void {
  const { r } = o;
  if (style === 'coif') {
    const e = around([[0, 0.056], [36, 0.05], [58, 0.018], [68, -0.04], [90, -0.052], [180, -0.066]]);
    h.shell(m, 'coif', { cols: 18, rows: 5, edge: e, crease: 50, thick: (_a, v) => 0.013 + 0.007 * Math.sin(v * Math.PI) + (v > 0.95 ? 0.002 : 0), col: (_j, v, a) => shade(c, (deg(a) < 6 || deg(a) > 174 ? 0.86 : 1) * lerp(1, 0.94, v)) });
    // Ties under the chin.
    m.part('ties', 40, true);
    const arc: V3[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = lerp(-1, 1, i / 8);
      const a = t * 72 * D;
      const y = lerp(-0.122, -0.03, Math.abs(t) ** 1.7);
      const p = h.at(a, Math.max(y, -0.1));
      arc.push([p[0] * 1.05, y, lerp(p[2] * 0.62, p[2], Math.abs(t)) + 0.004]);
    }
    const band = (dz: number): V3[] => arc.map((p) => [p[0] * 1.02, p[1] - 0.001, p[2] + dz]);
    m.loft([band(0.008), band(-0.008)], () => shade(c, 0.92), { closed: false, out: [0, -1, 0], inner: shade(c, 0.6) });
  } else if (style === 'kerchief' || style === 'veil') {
    const V = style === 'veil';
    const e = around(V ? [[0, 0.06], [30, 0.054], [52, 0.022], [66, -0.05], [82, -0.17], [120, -0.24], [180, -0.26]] : [[0, 0.07], [32, 0.062], [56, 0.026], [72, -0.018], [92, -0.05], [130, -0.085], [180, -0.15]]);
    const n = 22;
    const wave = Array.from({ length: n }, (_, j) => (j % 2 ? 1 : -1) * (0.6 + 0.6 * r()));
    h.shell(m, 'kerchief', {
      inner: shade(c, 0.5),
      cols: n, rows: V ? 8 : 6, edge: e, crease: V ? 48 : 26,
      thick: (a, v) => {
        const j = Math.round(((a + Math.PI) / (Math.PI * 2)) * n) % n;
        return 0.015 + 0.009 * Math.sin(Math.min(1, v * 1.1) * Math.PI * 0.8) + wave[j]! * (V ? 0.009 * smooth(0.35, 1, v) * smooth(50, 90, deg(a)) : 0.0055 * smooth(0.12, 0.5, v) * smooth(18, 70, deg(a)));
      },
      hang: (a, d) => (V ? [Math.sin(a) * (-0.008 + 0.055 * smooth(0.05, 0.22, d)), 0, deg(a) > 85 ? -0.02 * smooth(0, 0.08, d) - 0.05 * smooth(0.08, 0.24, d) : 0.0] : [Math.sin(a) * -0.045 * smooth(0, 0.09, d), 0, deg(a) > 80 ? 0.012 * smooth(0, 0.05, d) - 0.05 * smooth(0.05, 0.16, d) : -0.03 * smooth(0, 0.08, d)]),
      col: (_j, v, a) => shade(c, lerp(1.02, 0.94, v) * (deg(a) < 40 && v > 0.9 ? 1.06 : 1)),
    });
    if (!V) {
      // The knot at the nape and its two ends.
      const p = h.skull(Math.PI, -0.045);
      m.part('knot', 45);
      m.ball([0, p[1] - 0.012, p[2] - 0.03], [0.022, 0.015, 0.014], shade(c, 0.95), 3, 6);
      for (const s of [1, -1]) m.loft([[[s * 0.006, p[1] - 0.006, p[2] - 0.036], [s * 0.006, p[1] - 0.02, p[2] - 0.034]], [[s * 0.03, p[1] - 0.026, p[2] - 0.05], [s * 0.012, p[1] - 0.04, p[2] - 0.048]], [[s * 0.036, p[1] - 0.075, p[2] - 0.052], [s * 0.014, p[1] - 0.066, p[2] - 0.05]]], () => shade(c, 0.98), { closed: false, out: [0, 0, -1], inner: shade(c, 0.6) });
    }
  } else if (style === 'felt') {
    // A round felt cap: rolled brim, soft crown leaning to one side.
    const lean = r() > 0.5 ? 1 : -1;
    const N = 14;
    const row = (y: number, w: number, d: number, dx = 0, dz = 0, tilt = 0): V3[] => Array.from({ length: N }, (_, k) => {
      const a = (k / N) * Math.PI * 2;
      return [Math.sin(a) * w + dx, y - Math.cos(a) * tilt, Math.cos(a) * d - 0.006 + dz];
    });
    m.part('hat', 45);
    m.loft([row(0.046, 0.079, 0.096, 0, 0, -0.012), row(0.038, 0.092, 0.109, 0, 0, -0.013), row(0.052, 0.098, 0.114, 0, 0, -0.013), row(0.068, 0.094, 0.11, 0, 0, -0.013), row(0.072, 0.084, 0.1, 0, 0, -0.012)], () => c, { strip: (i) => shade(c, [0.5, 0.82, 0.92, 0.8][i]!) });
    m.loft([row(0.07, 0.086, 0.102, 0, 0, -0.012), row(0.105, 0.087, 0.101, 0.006 * lean, -0.004, -0.01), row(0.135, 0.069, 0.081, 0.018 * lean, -0.01, -0.006), row(0.152, 0.036, 0.044, 0.03 * lean, -0.016), row(0.155, 0.002, 0.002, 0.036 * lean, -0.018)], (i) => shade(c, [0.95, 1.05, 1.08, 1.1, 1.1][i]!));
  } else if (style === 'bycocket') {
    // The hunter's hat: a brim turned up behind and drawn to a beak in front, and a feather.
    const N = 16;
    const brim = (k: number, up: number): V3[] => Array.from({ length: N }, (_, j) => {
      const a = (j / N) * Math.PI * 2;
      const f = Math.max(0, Math.cos(a));
      const b = Math.max(0, -Math.cos(a));
      return [Math.sin(a) * (0.082 + 0.03 * k) * (1 - 0.25 * k * f), 0.056 + up * (0.035 * k * (1 - f * 1.2) + 0.03 * k * b) - 0.004 * k * f, Math.cos(a) * (0.1 + 0.028 * k + 0.05 * k * f ** 3) - 0.006];
    });
    m.part('hat', 45);
    m.loft([brim(0, 1), brim(0.5, 0.75), brim(1, 1)], () => c, { strip: (i) => shade(c, 0.9 + 0.08 * i), inner: shade(c, 0.6), out: [0, -1, 0] });
    const row = (y: number, w: number, d: number, dz = 0): V3[] => Array.from({ length: N }, (_, j) => [Math.sin((j / N) * Math.PI * 2) * w, y, Math.cos((j / N) * Math.PI * 2) * d - 0.006 + dz]);
    m.loft([row(0.05, 0.083, 0.1), row(0.072, 0.083, 0.099)], () => o.band);
    m.loft([row(0.071, 0.081, 0.097), row(0.115, 0.074, 0.088, -0.004), row(0.145, 0.05, 0.06, -0.012), row(0.158, 0.002, 0.03, -0.018)], (i) => shade(c, 0.95 + i * 0.04));
    const F0: V3 = [0.083, 0.062, -0.012];
    m.part('feather', 30, true);
    const sp: V3[] = [F0, [0.094, 0.105, -0.045], [0.095, 0.14, -0.095], [0.088, 0.155, -0.15]];
    m.loft([sp.map((p, i): V3 => [p[0], p[1] + [0.002, 0.012, 0.014, 0.002][i]!, p[2] + 0.004]), sp, sp.map((p, i): V3 => [p[0], p[1] - [0.002, 0.012, 0.013, 0.001][i]!, p[2] - 0.005])], () => plain('#cfc4a8'), { closed: false, out: [1, 0, 0], inner: plain('#a89c80') });
  } else if (style === 'cap') {
    // 9q: a close leather or felt cap, above the ears, with a seam over the crown and a turned edge.
    const e = around([[0, 0.066], [40, 0.058], [70, 0.034], [100, 0.022], [180, -0.012]]);
    h.shell(m, 'hat', { cols: 18, rows: 5, edge: e, crease: 50, thick: (_a, v) => 0.015 + 0.006 * Math.sin(v * Math.PI) + (v > 0.85 ? 0.006 : 0), col: (_j, v, a) => shade(c, (deg(a) < 8 || deg(a) > 172 ? 0.8 : 1) * (v > 0.85 ? 0.78 : 1)) });
  } else if (style === 'puff') {
    // 9q: the baker's cap: a band round the brow and a full, soft crown sagging to the back.
    const N = 18;
    const row = (y: number, w: number, d: number, dz = 0, wav = 0): V3[] => Array.from({ length: N }, (_, j) => {
      const a = (j / N) * Math.PI * 2, k = 1 + (j % 2 ? wav : -wav);
      return [Math.sin(a) * w * k, y + Math.cos(a) * 0.012, Math.cos(a) * d * k - 0.006 + dz];
    });
    m.part('hat', 45);
    m.loft([row(0.046, 0.082, 0.098), row(0.044, 0.09, 0.107), row(0.074, 0.091, 0.108), row(0.076, 0.086, 0.1)], () => c, { strip: (i) => shade(c, [0.55, 0.9, 0.8][i]!) });
    m.loft([row(0.074, 0.087, 0.102), row(0.092, 0.108, 0.122, -0.008, 0.03), row(0.122, 0.116, 0.128, -0.016, 0.035), row(0.15, 0.092, 0.102, -0.022, 0.03), row(0.163, 0.048, 0.054, -0.024), row(0.166, 0.002, 0.002, -0.024)], (i) => shade(c, [0.8, 0.96, 1.04, 1.07, 1.06, 1.05][i]!));
  } else if (style === 'straw' || style === 'brim') {
    const felt = style === 'brim'; // 9q: the fisher's wide felt hat, the straw hat's shape without its plait
    const N = 18;
    const w = Array.from({ length: N }, (_, j) => Math.sin(j * 0.7 + r()) * 0.5 + (r() - 0.5));
    const ring = (rad: number, y: number, wav: number): V3[] => Array.from({ length: N }, (_, j) => {
      const a = (j / N) * Math.PI * 2;
      return [Math.sin(a) * rad * 0.96, y + w[j]! * wav + (Math.cos(a) > 0 ? 0.016 : 0.006) * Math.cos(a) * (rad / 0.2) ** 2, Math.cos(a) * rad * 1.04 - 0.006];
    });
    m.part('hat', 40);
    const S = felt ? [0.9, 0.96, 1, 1.04] : [0.92, 1.06, 0.9, 1.04], P = felt ? [1, 1] : [1.03, 0.95];
    m.loft([ring(0.09, 0.062, 0), ring(0.125, 0.058, 0.002), ring(0.16, 0.05, 0.005), ring(0.2, 0.036, 0.012)], () => c, { strip: (i, j) => shade(c, S[i]! * P[j % 2 ? 0 : 1]!), out: [0, 1, 0] });
    m.loft([ring(0.2, 0.034, 0.012), ring(0.15, 0.047, 0.004), ring(0.085, 0.056, 0)], () => shade(c, 0.62), { out: [0, -1, 0] });
    m.loft([ring(0.096, 0.056, 0), ring(0.0945, 0.084, 0)], () => o.band);
    m.loft([ring(0.0905, 0.08, 0), ring(0.084, 0.115, 0.001), ring(0.066, 0.143, 0.003), ring(0.036, 0.156, 0.002), ring(0.002, 0.158, 0)], () => c, { strip: (i, j) => shade(c, felt ? 0.98 + 0.02 * i : [1.02, 0.92, 1.04, 0.96][i]! * (j % 2 ? 1.03 : 0.96)) });
  } else if (style === 'hood') {
    // Rings from the face opening back over the head, to a hanging tail.
    const N = 16;
    const R = (z: number, w: number, up: number, dn: number, tuck = 0): V3[] => Array.from({ length: N }, (_, j) => {
      const a = (j / N) * Math.PI * 2;
      const c1 = Math.cos(a), s1 = Math.sin(a);
      return [s1 * w * (c1 < 0 ? 1 - 0.18 * c1 * c1 : 1), c1 > 0 ? c1 * up : c1 * dn, z - (c1 < 0 ? c1 * tuck : 0) - Math.max(0, c1) * 0.01];
    });
    m.part('hood', 50);
    m.loft([R(0.058, 0.069, 0.092, 0.1, -0.01), R(0.084, 0.076, 0.108, 0.118, -0.02), R(0.08, 0.09, 0.124, 0.142, -0.02), R(0.03, 0.098, 0.139, 0.165, 0), R(-0.035, 0.1, 0.139, 0.17, 0), R(-0.085, 0.088, 0.118, 0.165, 0), R(-0.122, 0.055, 0.082, 0.15, 0.02), R(-0.14, 0.022, 0.045, 0.1, 0.02)], (i) => shade(c, [0.42, 0.9, 1.03, 1, 0.98, 0.95, 0.92, 0.9][i]!), { inner: shade(c, 0.4), cap1: shade(c, 0.9) });
    m.part('tail', 45);
    m.tube([[0, 0.05, -0.12], [0.004, 0.035, -0.155], [0.012, -0.02, -0.178], [0.016, -0.1, -0.182], [0.012, -0.17, -0.19]], [0.036, 0.028, 0.019, 0.015, 0.009], 6, (i) => shade(c, 0.98 - i * 0.03), { cap1: shade(c, 0.8) });
  }
  if (style === 'bun') {
    const p = h.skull(Math.PI, 0.0);
    m.part('bun', 32);
    for (let i = 0; i < 3; i++) m.ball([0, p[1] + 0.004, p[2] - 0.022 - i * 0.012], [0.042 - i * 0.008, 0.04 - i * 0.008, 0.02], shade(o.hair, [0.85, 1.02, 1.12][i]!), 4, 9);
  } else if (style === 'crownbraid') {
    const pts: V3[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = lerp(-172, 172, i / 14) * D;
      const y = lerp(0.082, 0.012, smooth(20, 165, deg(a)));
      pts.push(mad(h.skull(a, y), h.out(a, y), 0.017));
    }
    plait(m, pts, 0.03, o.hair);
  }
}
