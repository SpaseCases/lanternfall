// Army look study: what every fighter is made of. `Fig` is the villagers' Body stood on the
// game's skeleton (arms and legs run through its joints), plus the war clothes: mail, padded
// coats, fur, bracers, plate, helms. cast.ts puts the pieces together per role.

import { add, aim, clamp, cross, curve, lerp, mad, mix3, mul, norm, plain, put, shade, smooth, sub, type Col, type Frame, type V3 } from '../mesh.ts';
import { Body, type Build, type Skirt } from '../body.ts';
import { around, type Head } from '../head.ts';
import { ARM, CLOAK, CLOAK_LOW, FOOT, HANG, HEAD, joint, LEG, MANTLE, PELT, NECK, RIDE, settle, SKIRT, TORSO, type RigMesh, type SkinFn } from './skin.ts';

const D = Math.PI / 180;
const pw = (v: number, e: number): number => Math.sign(v) * Math.abs(v) ** e;
const id = (p: V3): V3 => p;
export const STEEL = plain('#8b929e'), STEEL_D = plain('#5d636e'), BRIGHT = plain('#a9b0bb'), IRON = plain('#62646b'), IRON_D = plain('#3f4147'), BRASS = plain('#a9853f'), GOLD = plain('#d0a244'), GOLD_D = plain('#8e6a28');
export const LEATHER = plain('#5b3a26'), LEATHER_D = plain('#38251a');
export const MAIL = plain('#757b85'), MAIL_D = plain('#4b5059');

/** Mail: rows of rings, light and dark, a little uneven. */
export const ringmail = (c: Col, i: number, j: number): Col => shade(c, (i % 2 ? 0.88 : 1.06) + 0.05 * (((i * 7 + j * 5) % 5) / 4 - 0.5));
/** How an arm is covered: rings along it, t 0 shoulder, 1 elbow, 2 wrist. */
const CLOTH = curve([[-0.36, 0.066], [-0.1, 0.0665], [0.1, 0.0655], [0.34, 0.062], [0.66, 0.0545], [0.92, 0.0575], [1.08, 0.0545], [1.24, 0.056], [1.55, 0.048], [1.86, 0.041], [2, 0.037]]);
const BARE = curve([[-0.36, 0.058], [-0.1, 0.0615], [0.12, 0.0615], [0.34, 0.0535], [0.55, 0.0525], [0.85, 0.043], [1.0, 0.0435], [1.2, 0.0465], [1.45, 0.041], [1.8, 0.0285], [2.02, 0.026]]);

export class Fig extends Body {
  readonly rm: RigMesh;
  constructor(m: RigMesh, b: Build, s: Skirt, r: () => number) {
    super(m, b, s, r);
    this.rm = m;
  }
  /** Set how the next parts are placed and which bones they ride. */
  on(kind: string, skin: SkinFn, body = true): RigMesh {
    this.rm.kind = kind;
    this.rm.skin = skin;
    this.rm.warp = body ? settle : id;
    return this.rm;
  }
  override leg(s: number): { hip: V3; knee: V3; foot: V3; turn: number } {
    const e = s > 0 ? 'l' : 'r';
    const h = joint(`thigh_${e}`), k = joint(`calf_${e}`), f = joint(`foot_${e}`);
    return { hip: [h[0], h[1], h[2] - 0.002], knee: [k[0], k[1], k[2] + 0.012], foot: [f[0], 0.075, f[2]], turn: s * 7 };
  }
  dressLegs(col: Col, o: { wraps?: Col; loose?: number; from?: number; shin?: Col; shoe: 'shoe' | 'boot'; leather: Col }): void {
    this.on('leg', LEG, false);
    this.legs(col, o);
    this.on('leg', FOOT, false);
    this.shoes(o.shoe, o.leather);
  }
  /** The trunk's cloth, any colouring. */
  trunk(col: (y: number, a: number, k: number) => Col, o: { low?: number; edge?: Col; off?: number; top?: number } = {}): void {
    const m = this.on('body', TORSO);
    const w = this.waist, off = o.off ?? 0;
    // Under a cape the coat starts lower: nothing to poke through the collar.
    const ys = [1.505, 1.48, 1.44, 1.385, 1.3, 1.2, 1.125, 1.092, w, w - 0.03].filter((y) => y <= (o.top ?? 9));
    const N = 18, low = o.low ?? 0.02;
    const rough = Array.from({ length: 40 }, () => this.r() - 0.5);
    const rows = ys.map((y, i) => Array.from({ length: N }, (_, j) => {
      const a = this.ang(j, N);
      return this.torso(a, y - (o.top ? 0 : i < 5 ? low * Math.max(0, Math.cos(a)) ** 3 * (1 - i / 5) : 0), off * (o.top ? 1 : smooth(0, 1.5, i) * smooth(1.15, 1.3, y)) + (y === 1.125 || y === 1.092 ? 0.007 : 0.002) * rough[(j * 7 + i * 3) % 40]!);
    }));
    m.part('torso', 50);
    m.loft(rows, (i, j) => col(ys[i]!, this.ang(j, N), rough[(j * 5 + i) % 40]!), { strip: (i, j) => col((ys[i]! + ys[i + 1]!) / 2, this.ang(j + 0.5, N), rough[(j * 5 + i) % 40]!) });
    if (o.top) { this.tuck = 0.3; return; }
    const e = o.edge ?? shade(col(1.5, 0, 0), 0.72);
    m.part('collar', 40, true);
    const r0 = rows[0]!;
    const n = (p: V3): V3 => norm([p[0], 0, p[2] + 0.022]);
    m.loft([r0.map((p) => mad(p, n(p), -0.007)), r0.map((p): V3 => [p[0], p[1] + 0.006, p[2]]), r0.map((p): V3 => { const q = mad(p, n(p), 0.005); return [q[0], q[1] - 0.012, q[2]]; })], () => e);
  }
  /** The skirt, any colouring; `cut` lifts the hem per angle (mail points, torn cloth). */
  tail(hem: number, off: number, col: (v: number, j: number) => Col, o: { cut?: (j: number) => number; inner?: Col; name?: string; rows?: number; strip?: boolean; vs?: number[] } = {}): void {
    const m = this.on('skirt', SKIRT);
    const vs = o.vs ?? Array.from({ length: (o.rows ?? 4) + 1 }, (_, i) => i / (o.rows ?? 4));
    const w = this.waist, N = this.cols;
    const rows = vs.map((v) => Array.from({ length: N }, (_, j) => { return this.skirt(this.ang(j), w + 0.005 - v * (w - hem - (o.cut?.(j) ?? 0)), off * smooth(0, 0.35, v) + 0.0005, j); }));
    m.part(o.name ?? 'skirt', 38);
    m.loft(rows, (i, j) => col(vs[i]!, j), { inner: o.inner ?? shade(col(1, 0), 0.3), strip: o.strip ? (i, j) => col((vs[i]! + vs[Math.min(i + 1, vs.length - 1)]!) / 2, j) : undefined });
  }
  /** Skirts split for riding: a short yoke round the hips, and a panel over each thigh, open on the horse's side.
   *  In the saddle the thigh lies forward, so what is behind it here hangs down past it there. */
  splitTail(o: { yoke: number; hem: number; off: number; drop: number; name: string; col: (v: number, u: number) => Col; edge: Col; inner: Col }): void {
    const w = this.waist, N = this.cols, m = this.on('skirt', (p) => { const t = smooth(0.93, 0.85, p[1]) * 0.75 * smooth(-0.06, 0.05, p[2]) * smooth(0.02, 0.08, Math.abs(p[0])); return p[1] > 1 ? SKIRT(p) : [['pelvis', 1 - t], [`thigh_${p[0] > 0 ? 'l' : 'r'}`, t]]; });
    const vs = [0, 0.35, 0.7, 1];
    m.part(`${o.name}-yoke`, 38);
    m.loft(vs.map((v) => Array.from({ length: N }, (_, j) => this.skirt(this.ang(j), w + 0.005 - v * (w - o.yoke), o.off * smooth(0, 0.35, v) + 0.0005, j))), (i, j) => o.col(vs[i]! * 0.3, j / N), { inner: o.inner, strip: (i, j) => o.col(vs[i]! * 0.3, j / N) });
    const g = lerp(1, this.b.girth, 0.6);
    for (const s of [1, -1]) {
      const { hip, knee } = this.leg(s), e = s > 0 ? 'l' : 'r';
      this.on('skirt', (p) => { const t = smooth(0.955, 0.86, p[1]); return [['pelvis', 1 - t], [`thigh_${e}`, t]]; }, false);
      m.part(o.name, 38, true);
      // Round from the inside of the lap, over the thigh, then straight down outside it.
      const arc = [112, 88, 62, 36, 10], fall = [0.28, 0.64, 1];
      const ys = [0.945, 0.88, 0.8, 0.71, o.hem + 0.018, o.hem];
      const rows = ys.map((y, i) => {
        const c = mix3(hip, knee, (hip[1] - y) / (hip[1] - knee[1])), r = lerp(0.104, 0.07, smooth(0.93, 0.56, y)) * g + o.off, d = o.drop * smooth(0.97, 0.8, y);
        const f = (k: number): number => 0.006 * Math.sin(k * 2.6 + i * 0.35 + s) * smooth(0.9, 0.7, y);
        return [...arc.map((a, k): V3 => [c[0] + s * Math.cos(a * D) * (r + f(k)), y, c[2] + Math.sin(a * D) * (r + f(k))]), ...fall.map((k, q): V3 => [c[0] + s * (r + 0.004 + f(q + 5)), y - 0.0 * k, c[2] - d * k - 0.012])];
      });
      const n = arc.length + fall.length - 1;
      m.loft(rows, (i, j) => (i >= ys.length - 2 || j >= n ? o.edge : o.col(0.3 + 0.7 * (i / (ys.length - 1)), j / n)), { closed: false, out: [s, 0, 0.6], inner: o.inner, strip: (i, j) => (i >= ys.length - 2 ? o.edge : o.col(0.3 + 0.7 * (i / (ys.length - 1)), j / n)) });
    }
  }
  /** Where an arm runs in the bind pose. */
  limb(s: number): { at: (t: number) => V3; dir: V3 } {
    const e = s > 0 ? 'l' : 'r';
    const S = joint(`upperarm_${e}`), E = joint(`lowerarm_${e}`), W = joint(`hand_${e}`);
    const k = this.b.shoulders;
    const root = settle([s * 0.085 * k, 1.402, -0.03]), up = settle([s * 0.146 * k, 1.41, -0.036]);
    return { at: (t) => (t < -0.1 ? mix3(root, up, clamp((t + 0.36) / 0.26)) : t < 0.1 ? mix3(up, mix3(S, E, 0.1), (t + 0.1) / 0.2) : t < 1 ? mix3(S, E, t) : mix3(E, W, t - 1)), dir: norm(sub(W, E)) };
  }
  /** A tube round an arm. `off` on top of the cloth's (or the bare arm's) own radius. */
  sleeve(s: number, name: string, ts: number[], off: (t: number, i: number) => number, col: (i: number, j: number) => Col, o: { bare?: boolean; sides?: number; crease?: number; strip?: boolean; wrinkle?: number; cap?: Col; kind?: string; keep?: boolean } = {}): void {
    const m = this.on(o.kind ?? `arm_${s > 0 ? 'l' : 'r'}`, ARM(s), false);
    const g = lerp(1, this.b.girth, 0.7);
    const base = o.bare ? BARE : CLOTH;
    const { at } = this.limb(s);
    const w = o.wrinkle ?? 0;
    m.part(name, o.crease ?? 52, o.keep);
    m.tube(ts.map(at), ts.map((t, i) => (base(t) * g + off(t, i)) * (1 - this.tuck * smooth(0.5, 0.12, t))), o.sides ?? 8, col, { face: [0, 0, 1], strip: o.strip ? col : undefined, cap1: o.cap, bump: (i, a) => (w && ts[i]! > 0.2 ? w * (0.05 * Math.sin(a * 2 + i * 2.6 + s) + (i % 2 ? 0.05 : -0.02)) : 0) });
  }
  /** Cloth to the wrist. */
  clothArm(s: number, col: Col, cuff?: Col, to = 1.86): void {
    const k = Array.from({ length: 24 }, () => 0.95 + 0.1 * this.r());
    const ts = [-0.36, -0.1, 0.1, 0.34, 0.66, 0.92, 1.08, 1.24, 1.55, 1.86].filter((t) => t <= to);
    this.sleeve(s, 'sleeve', ts, () => 0, (i, j) => shade(col, k[(i * 7 + j * 3) % 24]!), { wrinkle: 0.8 });
    if (cuff) this.sleeve(s, 'cuff', [1.82, 1.83, 1.965, 1.97], (_, i) => [-0.004, 0.003, 0.002, -0.014][i]!, (i) => shade(cuff, i === 3 ? 0.4 : 1));
  }
  /** Padded coat arm: quilted rings. */
  paddedArm(s: number, col: Col): void {
    const ts: number[] = [-0.36, -0.12];
    for (let i = 0; i <= 14; i++) ts.push(lerp(0.06, 1.87, i / 14));
    this.sleeve(s, 'sleeve', ts, (_, i) => (i < 2 ? 0.003 : i % 2 ? 0.007 : 0.0005), (i) => shade(col, i > 1 && i % 2 === 0 ? 0.74 : 1.03));
  }
  /** Mail to `to`, ragged light and dark bands like rows of rings. */
  mailArm(s: number, to: number, col = MAIL, over = 0): void {
    const ts = [-0.36, -0.12];
    const n = Math.round(to / 0.17);
    for (let i = 0; i <= n; i++) ts.push(lerp(0.04, to, i / n));
    this.sleeve(s, 'mail', [...ts, to - 0.01], (_, i) => (i === ts.length ? over - 0.012 : over + 0.004 + (i % 2 ? 0.0012 : 0) + 0.004 * smooth(0.4, 1, i / ts.length)), (i, j) => (i >= ts.length - 1 ? MAIL_D : ringmail(col, i, j)), { strip: true, crease: 60 });
  }
  bareArm(s: number, skin: Col): void {
    this.sleeve(s, 'arm', [-0.36, -0.1, 0.12, 0.34, 0.55, 0.85, 1.0, 1.2, 1.45, 1.8, 2.02], () => 0, () => skin, { bare: true, crease: 60 });
  }
  /** Leather (or plate) round the forearm, laced underneath. */
  bracer(s: number, col: Col, trim: Col, o: { from?: number; to?: number; off?: number; bare?: boolean } = {}): void {
    const a = o.from ?? 1.38, b = o.to ?? 1.93, f = o.off ?? 0.006;
    this.sleeve(s, 'bracer', [a, a, a + 0.05, a + 0.052, b - 0.05, b - 0.048, b, b], (_, i) => [-0.006, f + 0.003, f + 0.003, f, f, f + 0.003, f + 0.003, -0.004][i]!, (i) => (i === 0 || i === 7 ? shade(trim, 0.5) : i < 3 || i > 4 ? trim : col), { bare: o.bare ?? true, crease: 35, strip: true });
  }
  furCuff(s: number, t: number, col: Col): void {
    const r = Array.from({ length: 20 }, () => this.r());
    this.sleeve(s, 'fur', [t - 0.1, t - 0.09, t, t + 0.09, t + 0.1], (_, i) => [-0.012, 0.007, 0.014, 0.006, -0.012][i]!, (i, j) => shade(col, 0.7 + 0.6 * r[(i * 7 + j * 3) % 20]!), { crease: 20, sides: 10, wrinkle: 2.2, strip: true });
  }
  private mw = curve([[1.0, 0.262], [1.2, 0.262], [1.3, 0.258], [1.38, 0.24], [1.425, 0.207], [1.46, 0.152], [1.5, 0.1], [1.54, 0.082]]);
  private mf = curve([[1.0, 0.168], [1.2, 0.165], [1.32, 0.158], [1.38, 0.142], [1.425, 0.118], [1.46, 0.096], [1.5, 0.084], [1.54, 0.078]]);
  private mb = curve([[1.0, 0.17], [1.2, 0.165], [1.32, 0.158], [1.38, 0.148], [1.425, 0.133], [1.46, 0.112], [1.5, 0.092], [1.54, 0.08]]);
  /** How thick the clothes under a cape are. */
  under = 0;
  /** Capes cover the shoulder: draw the arm in there so it can't poke out. */
  tuck = 0;
  private ringAt = new Map<string, [number, number][]>();
  /** The surface a cape lies on: never inside the coat below it. */
  mantle(a: number, y: number, o = 0): V3 {
    const p = this.cape0(a, y, o);
    if (y > 1.49) return p;
    const key = y.toFixed(3);
    let ring = this.ringAt.get(key);
    if (!ring) this.ringAt.set(key, (ring = Array.from({ length: 72 }, (_, i) => { const q = this.torso((i / 72) * Math.PI * 2, y, this.under + 0.007); return [Math.atan2(q[0], q[2] + 0.028), Math.hypot(q[0], q[2] + 0.028)] as [number, number]; }).sort((u, v) => u[0] - v[0])));
    const t = Math.atan2(p[0], p[2] + 0.028);
    let i = ring.findIndex((e) => e[0] > t);
    if (i < 0) i = 0;
    const need = Math.max(ring[i]![1], ring[(i + 71) % 72]![1]) + Math.max(0, o);
    const have = Math.hypot(p[0], p[2] + 0.028);
    return have >= need ? p : [(p[0] * need) / have, y, -0.028 + ((p[2] + 0.028) * need) / have];
  }
  private cape0(a: number, y: number, o: number): V3 {
    const k = lerp(1, this.b.shoulders, smooth(1.5, 1.42, y)), c = Math.cos(a), gz = lerp(1, this.b.girth, 0.8);
    return [(this.mw(y) * k + o) * pw(Math.sin(a), 0.9), y, -0.028 + ((c > 0 ? this.mf(y) : this.mb(y)) * gz + o) * pw(c, 0.9)];
  }
  /** Shaggy fur over the shoulders: overlapping tiers of ragged tufts. `ys` each tier's top; the last is the hem. */
  pelt(ys: number[], col: Col, o: { dark?: Col; open?: number; back?: number } = {}): void {
    const m = this.on('mantle', PELT);
    const N = 26;
    const half = o.open ?? 0;
    const loop = !half;
    const an = (j: number): number => (loop ? (j / N) * Math.PI * 2 : lerp(half, 360 - half, j / (N - 1)) * D);
    for (let t = 0; t + 1 < ys.length; t++) {
      const y0 = ys[t]!, y1 = ys[t + 1]!;
      const down = (a: number): number => (o.back ?? 0) * Math.max(0, -Math.cos(a)) ** 2 * ((t + 1) / (ys.length - 1));
      const rr = Array.from({ length: N }, () => this.r());
      const top = Array.from({ length: N }, (_, j) => this.mantle(an(j), y0 - (o.back ?? 0) * Math.max(0, -Math.cos(an(j))) ** 2 * (t / (ys.length - 1)), 0.002));
      const mid = Array.from({ length: N }, (_, j) => this.mantle(an(j), lerp(y0, y1, 0.5) - down(an(j)) * 0.7, 0.014 + 0.012 * rr[j]!));
      const bot = Array.from({ length: N }, (_, j) => this.mantle(an(j), y1 - down(an(j)) - (j % 2 ? 0.034 : -0.004) - 0.012 * rr[(j * 3) % N]!, 0.01 + 0.006 * (j % 2)));
      m.part('fur', 18);
      const dark = o.dark ?? shade(col, 0.55);
      m.loft([top, mid, bot], () => shade(col, 1), { closed: loop, out: loop ? undefined : [0, 0, -1], strip: (i, j) => { const k = rr[(j * 5 + i) % N]!; return i ? shade(k > 0.6 ? dark : col, 0.8 + 0.4 * k) : shade(col, 0.95 + 0.35 * k); }, inner: shade(col, 0.25) });
    }
  }
  /** A cloth or mail cape (collar, cowl). */
  collar(col: (v: number, j: number) => Col, top: number, hem: number, o: { point?: number; dag?: number; off?: number; rows?: number; strip?: boolean } = {}): void {
    const m = this.on('mantle', MANTLE);
    const N = 24, R = o.rows ?? 4;
    const f = Array.from({ length: N }, (_, j) => (j % 2 ? 1 : -1) * (0.4 + 0.6 * this.r()));
    const rows = Array.from({ length: R + 1 }, (_, i) => Array.from({ length: N }, (_, j) => {
      const a = this.ang(j, N), v = i / R, c = Math.cos(a);
      const end = hem - (o.point ?? 0) * Math.abs(c) ** 2.5 - (o.dag && j % 2 ? o.dag : 0) + 0.03 * Math.sin(a) ** 2;
      return this.mantle(a, lerp(top, end, v ** 0.92), (o.off ?? 0) + f[j]! * 0.006 * smooth(0.3, 1, v));
    }));
    m.part('cape', 42);
    m.loft(rows, (i, j) => col(i / R, j), { inner: shade(col(1, 0), 0.3), strip: o.strip ? (i, j) => col((i + 0.5) / R, j) : undefined });
  }
  /** A cloak that falls behind the arms, not round them, so nothing swings through it. */
  drape(col: Col, hem: number, o: { fur?: boolean; lining?: Col; wide?: number; over?: number; low?: boolean; /** Its colour by row and column, for squares. */ paint?: (i: number, j: number) => Col } = {}): void {
    const m = this.on('cloak', o.low ? CLOAK_LOW : CLOAK);
    const N = 15, R = 8, k = o.wide ?? 1;
    const W = curve([[0.2, 0.28], [0.45, 0.26], [0.7, 0.24], [0.9, 0.22], [1.05, 0.2], [1.2, 0.178], [1.32, 0.172], [1.4, 0.2], [1.44, 0.185], [1.48, 0.12], [1.52, 0.09]]);
    const B = curve([[0.2, 0.3], [0.45, 0.27], [0.7, 0.24], [0.9, 0.22], [1.05, 0.2], [1.2, 0.185], [1.32, 0.178], [1.4, 0.16], [1.44, 0.142], [1.48, 0.112], [1.52, 0.088]]);
    const f = Array.from({ length: N }, (_, j) => (j % 2 ? 1 : -1) * (0.5 + 0.6 * this.r()));
    const g = lerp(1, this.b.girth, 0.8), sh = this.b.shoulders;
    const rows = Array.from({ length: R + 1 }, (_, i) => Array.from({ length: N }, (_, j) => {
      const v = i / R;
      const y = lerp(1.525, hem, v ** 1.3) - (o.fur ? 0.03 * (j % 2) * v : 0.008 * f[j]! * v);
      const open = lerp(48, 104, smooth(1.5, 1.3, y));
      const a = lerp(open, 360 - open, j / (N - 1)) * D;
      const c = Math.cos(a), w = f[j]! * 0.016 * smooth(1.4, 0.7, y);
      const p: V3 = [(W(y) * k * lerp(1, sh, smooth(1.5, 1.42, y)) + w * 0.5) * pw(Math.sin(a), 0.85), y, -0.03 + ((c > 0 ? 0.09 : B(y) * g) + w) * pw(c, 0.8)];
      return o.over ? mix3(p, this.mantle(a, y, o.over), smooth(1.26, 1.36, y)) : p;
    }));
    m.part('cloak', o.fur ? 20 : 45, true);
    const t = Array.from({ length: 31 }, () => this.r());
    const paint = o.paint ?? ((i: number, j: number): Col => shade(col, o.fur ? 0.65 + 0.7 * t[(i * 7 + j * 3) % 31]! : 1 + 0.06 * f[j]!));
    m.loft(rows, paint, { closed: false, out: [0, 0, -1], inner: o.lining ?? shade(col, 0.5), strip: o.fur || o.paint ? paint : undefined });
  }
  /** Straps, plates and bags on the trunk. `a` degrees from the front (his left +). */
  strapOver(s: number, col: Col, o: { w?: number; off?: number; buckle?: Col } = {}): void {
    // From the shoulder `s` to the other hip, front and back.
    const m = this.on('body', TORSO);
    const off = o.off ?? 0.012, w = o.w ?? 0.019;
    const P = (a: number, y: number): V3 => this.torso(s * a * D, y, off);
    const pts = [P(-62, 1.12), P(-38, 1.18), P(-14, 1.25), P(10, 1.32), P(30, 1.39), P(48, 1.445), P(88, 1.474), P(132, 1.445), P(152, 1.39), P(172, 1.32), P(196, 1.25), P(220, 1.18), P(244, 1.12)];
    m.part('strap', 40, true);
    const side = pts.map((p, i) => { const t = norm(sub(pts[Math.min(12, i + 1)]!, pts[Math.max(0, i - 1)]!)); const n = norm([p[0], i > 4 && i < 8 ? 0.35 : 0, p[2] + 0.022]); return norm(cross(t, n)); });
    m.loft([pts.map((p, i) => mad(p, side[i]!, w)), pts.map((p, i) => mad(p, side[i]!, -w))], () => col, { closed: false, out: [0, 0.2, 0], strip: () => col, inner: col });
    if (o.buckle) this.box(add(P(-2, 1.285), [0, 0, 0.004]), [0.04, 0.036, 0.008], o.buckle, 'buckle');
  }
  /** A plain band over armour. */
  girdle(col: Col, off: number, h = 0.018): void {
    const m = this.on('belt', SKIRT);
    const ring = (y: number, o: number): V3[] => Array.from({ length: 18 }, (_, j) => { const p = this.torso(this.ang(j, 18), this.waist, o); return [p[0], y, p[2]] as V3; });
    m.part('belt', 45);
    m.loft([ring(this.waist + h, off - 0.012), ring(this.waist + h, off), ring(this.waist - h, off), ring(this.waist - h, off - 0.012)], () => col);
    const q = this.torso(0, this.waist, off + 0.005);
    this.box(q, [0.05, 0.05, 0.01], GOLD, 'buckle');
  }
  waistBelt(col: Col, o: { buckle?: Col; tail?: boolean; knife?: boolean; pouch?: Col; plate?: Col } = {}): void {
    const m = this.on('belt', SKIRT);
    this.belt(col, { tail: o.tail, knife: false });
    const at = (a: number, dy: number, off: number): V3 => { const p = this.torso(a * D, this.waist, off); return [p[0], this.waist + dy, p[2]]; };
    if (o.buckle) this.box(at(0, 0, 0.012), [0.042, 0.044, 0.01], o.buckle, 'buckle');
    if (o.plate) {
      m.part('buckle', 30);
      const c = at(0, 0, 0.006);
      const ring = (r: number, z: number): V3[] => Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * 0.9, c[2] + z]; });
      m.loft([ring(0.05, 0), ring(0.048, 0.01), ring(0.034, 0.013), ring(0.028, 0.008)], (i) => shade(o.plate!, [0.7, 1, 1.05, 0.7][i]!), { cap1: shade(o.plate!, 1.2), out: [0, 0, 1] });
    }
    if (o.pouch) {
      // Behind the left hip, clear of both hands.
      const c = o.pouch, p = at(148, -0.07, 0.04);
      const f = aim(p, [0, 1, -0.08], norm([p[0], 0, p[2] + 0.02]));
      m.part('pouch', 42);
      const row = (y: number, w: number, d: number): V3[] => Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * Math.PI * 2; return put(f, [Math.sin(a) * w, y, Math.cos(a) * d]); });
      m.loft([row(0.05, 0.03, 0.012), row(0.03, 0.038, 0.022), row(-0.02, 0.045, 0.028), row(-0.05, 0.034, 0.02), row(-0.058, 0.01, 0.006)], (i) => shade(c, [0.6, 0.8, 1, 0.85, 0.7][i]!));
    }
  }
  /** A cap of leather, mail or plate over the shoulder, riding the arm. */
  spaulder(s: number, col: Col, o: { lames?: number; trim?: Col; size?: number; fur?: boolean } = {}): void {
    const e = s > 0 ? 'l' : 'r';
    const A = ARM(s);
    const m = this.on('spaulder', (p) => { const l = A(p); const u = l.reduce((n, [b, w]) => n + (b === `upperarm_${e}` ? w : 0), 0); return [['clavicle_' + e, 1 - 0.35 - 0.4 * u], ['upperarm_' + e, 0.35 + 0.4 * u]]; }, false);
    const S = joint(`upperarm_${e}`), E = joint(`lowerarm_${e}`);
    const d = norm(sub(E, S));
    const f = aim(S, d, [0, 0, 1]); // Y down the arm, Z forward, X outward (left) or inward (right)
    const out = f.x[1] > 0 ? 1 : -1; // which way of X is up and outward
    const k = (o.size ?? 1) * lerp(1, this.b.girth, 0.7), n = o.lames ?? 1;
    const N = 9;
    const arc = (y: number, r: number, spread: number): V3[] => Array.from({ length: N }, (_, j) => { const a = lerp(-spread, spread, j / (N - 1)) * D; return put(f, [Math.cos(a) * r * out, y, Math.sin(a) * r * 1.08]); });
    m.part('spaulder', 38);
    const c = (i: number): Col => shade(col, 0.9 + 0.12 * (i % 3));
    m.loft([arc(-0.092 * k, 0.03 * k, 80), arc(-0.07 * k, 0.062 * k, 92), arc(-0.03 * k, 0.081 * k, 98), arc(0.018 * k, 0.086 * k, 98), arc(0.05 * k, 0.083 * k, 94)], c, { closed: false, out: mul(f.x, out), inner: shade(col, 0.35) });
    for (let q = 1; q < n; q++) {
      const y = 0.036 + 0.044 * q;
      m.part('lame', 38);
      m.loft([arc((y - 0.012) * k, (0.079 - 0.004 * q) * k, 92), arc((y + 0.034) * k, (0.079 - 0.004 * q) * k, 88)], () => shade(col, 0.92 + 0.08 * q), { closed: false, out: mul(f.x, out), inner: shade(col, 0.35) });
    }
    if (o.trim) {
      const y = n > 1 ? 0.036 + 0.044 * (n - 1) + 0.03 : 0.046;
      m.part('spaulder-trim', 38);
      m.loft([arc((y - 0.004) * k, (n > 1 ? 0.0745 : 0.0865) * k, 92), arc((y + 0.009) * k, (n > 1 ? 0.0745 : 0.0855) * k, 90)], () => o.trim!, { closed: false, out: mul(f.x, out), inner: shade(o.trim, 0.4) });
    }
  }
  /** Neck skin between the collar and the head. */
  throat(skin: Col, chest = 0): void {
    this.on('neck', NECK);
    this.neck(skin, [0, 1.672, 0.004], chest ? { chest } : {});
  }
  /** Head space: put into the figure. `go` draws in the villagers' head space. */
  inHead(go: () => void, o: { kind?: string; skin?: SkinFn; k?: number } = {}): void {
    const m = this.rm;
    m.kind = o.kind ?? 'head';
    m.skin = o.skin ?? HEAD;
    const k = o.k ?? 1.15;
    m.warp = (p) => settle([p[0] * k, 1.672 + p[1] * k, 0.004 + p[2] * k]);
    go();
    m.warp = id;
  }
}

// ---- On the head (head space) ----------------------------------------------------------------

export interface Dome { rim: (a: number) => number; off: number; top: number; cone?: number; zc?: number }
/** A point on a helm: v 0 the rim, 1 the crown. */
export const onDome = (h: Head, d: Dome, a: number, v: number, o = 0): V3 => {
  const k = d.cone ?? 0;
  const R = curve([[0, 1], [0.22, lerp(1, 0.965, k)], [0.45, lerp(0.945, 0.86, k)], [0.67, lerp(0.8, 0.68, k)], [0.85, lerp(0.55, 0.43, k)], [0.95, lerp(0.31, 0.2, k)], [1, 0.02]]);
  const p = h.skull(a, 0.05);
  const n = norm([p[0], 0, p[2] + 0.006]);
  const e = d.rim(a);
  const r = R(v);
  const q = mad(p, n, d.off);
  const lift = smooth(0.4, 1, v);
  return [q[0] * r + n[0] * o * (1 - lift), lerp(e, d.top, v) + o * lift, -0.006 + (q[2] + 0.006) * r + n[2] * o * (1 - lift)];
};
export function dome(h: Head, m: RigMesh, d: Dome, col: Col, o: { N?: number; band?: Col; ribs?: Col; rivets?: Col; mark?: (a: number) => Col } = {}): void {
  const N = o.N ?? 16;
  const an = Array.from({ length: N }, (_, j) => (j / N) * Math.PI * 2);
  const vs = [0, 0.2, 0.45, 0.67, 0.85, 0.95, 1];
  m.part('helm', 50);
  const rows = vs.map((v) => an.map((a) => onDome(h, d, a, v)));
  rows.unshift(an.map((a) => { const p = onDome(h, d, a, 0, -0.012); return [p[0], p[1] + 0.012, p[2]] as V3; }));
  m.loft(rows, (i, j) => shade(o.mark ? o.mark(an[j]!) : col, i === 0 ? 0.35 : 0.94 + 0.03 * i), {});
  if (o.band) {
    m.part('helm-band', 40);
    m.loft([an.map((a) => { const p = onDome(h, d, a, 0, -0.004); return [p[0], p[1] - 0.004, p[2]] as V3; }), an.map((a) => { const p = onDome(h, d, a, 0, 0.0055); return [p[0], p[1] - 0.004, p[2]] as V3; }), an.map((a) => { const p = onDome(h, d, a, 0, 0.0055); return [p[0], p[1] + 0.016, p[2]] as V3; }), an.map((a) => { const p = onDome(h, d, a, 0, -0.002); return [p[0], p[1] + 0.019, p[2]] as V3; })], (i) => shade(o.band!, [0.5, 0.9, 1.08, 0.9][i]!));
  }
  if (o.ribs)
    for (const a0 of [0, 90]) {
      // A riveted strip over the crown.
      m.part('helm-rib', 40);
      const side = (s: number): V3[] => [...[0.08, 0.25, 0.45, 0.67, 0.85, 0.97].map((v) => ({ a: a0, v })), ...[0.97, 0.85, 0.67, 0.45, 0.25, 0.08].map((v) => ({ a: a0 + 180, v }))].map(({ a, v }) => { const p = onDome(h, d, a * D, v, 0.004); const t: V3 = [Math.cos(a0 * D), 0, -Math.sin(a0 * D)]; return mad(p, t, s * 0.0095); });
      m.loft([side(-1), side(0).map((p) => add(p, [0, 0.0012, 0])), side(1)], () => o.ribs!, { closed: false, out: [0, 1, 0] });
    }
  if (o.rivets) for (let j = 0; j < 8; j++) { const p = onDome(h, d, ((j + 0.5) / 8) * Math.PI * 2, 0, 0.0065); m.part('rivet', 60); m.ball([p[0], p[1] + 0.007, p[2]], [0.0045, 0.0045, 0.0045], o.rivets, 2, 4); }
}
/** The bar over the nose. */
export function nasal(h: Head, m: RigMesh, d: Dome, col: Col): void {
  const top = onDome(h, d, 0, 0.12, 0.004), rim = onDome(h, d, 0, 0, 0.006);
  m.part('nasal', 30);
  const z = Math.max(rim[2], 0.108);
  const rows: [number, number, number][] = [[top[1], 0.011, top[2]], [rim[1], 0.0115, z], [-0.01, 0.0105, 0.1235], [-0.038, 0.0155, 0.129], [-0.044, 0.012, 0.128]];
  m.loft(rows.map(([y, w, zz]) => [[-w, y, zz - 0.005], [0, y, zz + 0.0025], [w, y, zz - 0.005], [0, y, zz - 0.007]] as V3[]), (i) => shade(col, i === 0 ? 0.9 : 1.04), { cap1: col });
}
/** A kettle hat's brim. */
export function brim(h: Head, m: RigMesh, d: Dome, wide: number, drop: number, col: Col, under: Col): void {
  const N = 18;
  const an = Array.from({ length: N }, (_, j) => (j / N) * Math.PI * 2);
  const at = (k: number, dy: number): V3[] => an.map((a) => { const p = onDome(h, d, a, 0, wide * k); return [p[0], p[1] + dy - drop * k, p[2]]; });
  m.part('brim', 45);
  m.loft([at(-0.03, 0.012), at(0.5, 0.004), at(1, 0)], (i) => shade(col, [0.86, 1, 1.1][i]!), { out: [0, 1, 0] });
  m.loft([at(1, 0), at(1, -0.006)], () => shade(col, 1.1));
  m.loft([at(1, -0.006), at(-0.1, -0.003)], () => under, { out: [0, -1, 0] });
}
/** A close hood of cloth or mail round the face, down to the shoulders. `k` how roomy. */
export function cowl(m: RigMesh, col: (i: number, j: number) => Col, o: { k?: number; strip?: boolean; peak?: number; face?: number; inner?: Col; helm?: boolean } = {}): void {
  const N = 18, k = o.k ?? 1, fw = o.face ?? 1;
  const R = (z: number, w: number, up: number, dn: number, tuck = 0): V3[] => Array.from({ length: N }, (_, j) => {
    const a = (j / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const p: V3 = [s * w * k * (c < 0 ? 1 - 0.16 * c * c : 1), c > 0 ? c * up * lerp(1, k, 0.6) : c * dn, z - (c < 0 ? c * tuck : 0) - Math.max(0, c) * 0.008 * (1 - (o.peak ?? 0))];
    // Under a helm the top lies flat to the head, so it can't show through the steel.
    if (!o.helm || p[2] > 0.06) return p;
    const q = smooth(-0.02, 0.05, p[1]);
    return [p[0] * (1 - 0.06 * q), Math.min(p[1], 0.1), p[2] < 0 ? p[2] * (1 - 0.09 * q) : p[2]];
  });
  m.part('cowl', 52, true);
  const rows = [R(0.052, 0.07 * fw, 0.07, 0.1, -0.012), R(0.082, 0.078 * fw, 0.084, 0.116, -0.02), R(0.072, 0.09, 0.112, 0.135, -0.014), R(0.03, 0.097, 0.135, 0.155), R(-0.03, 0.098, 0.139, 0.162), R(-0.08, 0.086, 0.12, 0.16), R(-0.112, 0.056, 0.086, 0.15, 0.016), R(-0.122, 0.018, 0.04, 0.09, 0.016)];
  m.loft(rows, (i, j) => shade(col(i, j), i === 0 ? 0.45 : 1), { inner: o.inner ?? shade(col(3, 0), 0.4), cap1: col(7, 0), strip: o.strip ? (i, j) => shade(col(i, j), i === 0 ? 0.6 : 1) : undefined });
}
/** A scarf over the nose and mouth. */
export function mask(h: Head, m: RigMesh, col: Col, r: () => number): void {
  const N = 18;
  const top = around([[0, -0.014], [22, -0.022], [50, -0.026], [90, -0.036], [180, -0.05]]);
  const f = Array.from({ length: N }, (_, j) => (j % 2 ? 1 : -1) * (0.5 + 0.5 * r()));
  const at = (j: number, y: number, o: number): V3 => {
    const a = (j / N) * Math.PI * 2;
    const p = h.at(a, Math.max(y, -0.095)), q = h.skull(a, -0.03);
    const base: V3 = Math.cos(a) > 0 ? [lerp(p[0], q[0], 0.5), y, Math.max(p[2], y < -0.03 ? lerp(0.106, 0.075, smooth(-0.03, -0.13, y)) * Math.cos(a) ** 1.5 : 0)] : [q[0], y, q[2] * lerp(1, 0.8, smooth(-0.05, -0.12, y))];
    return mad(base, norm([Math.sin(a), 0, Math.cos(a)]), o);
  };
  m.part('mask', 42);
  m.loft([0, 1, 2, 3, 4].map((i) => Array.from({ length: N }, (_, j) => { const a = (j / N) * Math.PI * 2; const y = lerp(top(a), -0.15, [0, 0.04, 0.4, 0.75, 1][i]!); return at(j, y, [-0.002, 0.007, 0.009 + 0.003 * f[j]!, 0.012 + 0.004 * f[j]!, 0.02][i]!); })), (i, j) => shade(col, [0.6, 1.05, 0.96 + 0.06 * f[j]!, 0.9 + 0.08 * f[j]!, 0.8][i]!), {});
}
/** War paint: two rough stripes down each cheek, and one through the brow. */
export function warpaint(h: Head, m: RigMesh, col: Col): void {
  const P = (x: number, y: number): V3 => { const p = h.on(x || 0.0001, y); return [p[0] * 1.004, p[1], p[2] + 0.0016]; };
  const line = (x: number, x2: number, y0: number, y1: number, w: number): void => {
    m.part('paint', 50, true, 0.4);
    m.loft([0, 0.33, 0.66, 1].map((t) => { const y = lerp(y0, y1, t), c = lerp(x, x2, t), k = w * [0.75, 1, 0.9, 0.35][Math.round(t * 3)]!; return [P(c - k, y), P(c + k, y)]; }), () => col, { closed: false, out: [0, 0, 1] });
  };
  for (const s of [1, -1]) (line(s * 0.029, s * 0.031, -0.004, -0.045, 0.0052), line(s * 0.044, s * 0.044, -0.008, -0.034, 0.0045));
}
/** A wolf's mask over a pelt hood: brow, snout and ears lying on the head. */
export function wolf(m: RigMesh, col: Col): void {
  m.part('wolf', 30);
  const row = (z: number, y: number, w: number, t: number): V3[] => [[-w, y - t * 0.3, z], [-w * 0.6, y + t * 0.75, z], [0, y + t, z], [w * 0.6, y + t * 0.75, z], [w, y - t * 0.3, z], [0, y - t * 0.6, z]];
  m.loft([row(-0.02, 0.145, 0.07, 0.02), row(0.04, 0.142, 0.066, 0.028), row(0.085, 0.118, 0.043, 0.026), row(0.125, 0.099, 0.027, 0.02), row(0.15, 0.088, 0.02, 0.015)], (i) => shade(col, [0.9, 1.05, 1.1, 0.9, 0.5][i]!), { cap0: col, cap1: plain('#17120f') });
  for (const s of [1, -1]) {
    m.tri([s * 0.03, 0.155, 0.005], [s * 0.078, 0.132, -0.002], [s * 0.066, 0.212, -0.024], col, shade(col, 0.8), shade(col, 0.6));
    m.tri([s * 0.03, 0.155, 0.005], [s * 0.066, 0.212, -0.024], [s * 0.052, 0.14, -0.045], col, shade(col, 0.6), shade(col, 0.8));
    m.tri([s * 0.078, 0.132, -0.002], [s * 0.052, 0.14, -0.045], [s * 0.066, 0.212, -0.024], shade(col, 0.8), shade(col, 0.8), shade(col, 0.6));
    m.part('wolf-eye', 60, true, 0).ball([s * 0.03, 0.128, 0.083], [0.006, 0.004, 0.005], plain('#17120f'), 2, 5);
    m.part('wolf', 30);
  }
}
export { cross, HANG, RIDE, type Frame };
