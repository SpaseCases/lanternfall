// Villager look study: a small modeller with no dependencies (no three.js, no browser).
// Everything is built as triangle corners that carry a colour and a tint slot (the game's slots:
// 1 cloth A, 2 cloth B, 3 hair, 4 skin; 0 = the colour as it is), then welded into smooth or
// creased normals, and shaded with ambient occlusion baked into the corner colours, which costs
// the game nothing. Metres, +Y up, the figure faces +Z, its left side is +X.

export type V3 = [number, number, number];
export interface Col {
  /** 0 = plain colour, 1 cloth A, 2 cloth B, 3 hair, 4 skin (src/render/crowd.ts). */
  slot: number;
  /** Linear colour, or the shade the slot's tint is multiplied by. */
  c: V3;
}

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const mad = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
export const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const toLin = (c: number): number => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const hex = (h: string): V3 => {
  const n = parseInt(h.replace('#', ''), 16);
  return [toLin(((n >> 16) & 255) / 255), toLin(((n >> 8) & 255) / 255), toLin((n & 255) / 255)];
};
export const plain = (h: string, k = 1): Col => ({ slot: 0, c: mul(hex(h), k) });
export const slot = (s: number, k = 1): Col => ({ slot: s, c: [k, k, k] });
export const shade = (c: Col, k: number | V3): Col => ({ slot: c.slot, c: typeof k === 'number' ? mul(c.c, k) : [c.c[0] * k[0], c.c[1] * k[1], c.c[2] * k[2]] });

/** Seeded random (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth interpolation through a table of [x, value] rows (monotone-ish cubic). */
export function curve(table: [number, number][]): (x: number) => number {
  const t = [...table].sort((a, b) => a[0] - b[0]);
  const n = t.length;
  const d = t.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const s0 = (t[i]![1] - t[i - 1]![1]) / (t[i]![0] - t[i - 1]![0]);
    const s1 = (t[i + 1]![1] - t[i]![1]) / (t[i + 1]![0] - t[i]![0]);
    return s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1);
  });
  if (n > 1) {
    d[0] = (t[1]![1] - t[0]![1]) / (t[1]![0] - t[0]![0]);
    d[n - 1] = (t[n - 1]![1] - t[n - 2]![1]) / (t[n - 1]![0] - t[n - 2]![0]);
  }
  return (x) => {
    if (x <= t[0]![0]) return t[0]![1];
    if (x >= t[n - 1]![0]) return t[n - 1]![1];
    let i = 0;
    while (x > t[i + 1]![0]) i++;
    const h = t[i + 1]![0] - t[i]![0];
    const u = (x - t[i]![0]) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * t[i]![1] + (u3 - 2 * u2 + u) * h * d[i]! + (-2 * u3 + 3 * u2) * t[i + 1]![1] + (u3 - u2) * h * d[i + 1]!;
  };
}

export interface Frame {
  o: V3;
  x: V3;
  y: V3;
  z: V3;
}
export const put = (f: Frame, p: V3): V3 => [
  f.o[0] + f.x[0] * p[0] + f.y[0] * p[1] + f.z[0] * p[2],
  f.o[1] + f.x[1] * p[0] + f.y[1] * p[1] + f.z[1] * p[2],
  f.o[2] + f.x[2] * p[0] + f.y[2] * p[1] + f.z[2] * p[2],
];
/** A frame with Y along `y` and Z as near `face` as it can be. */
export function aim(o: V3, y: V3, face: V3): Frame {
  const Y = norm(y);
  let z = mad(face, Y, -dot(face, Y));
  if (len(z) < 1e-4) z = mad([0, 1, 0], Y, -Y[1]);
  z = norm(z);
  return { o, x: cross(Y, z), y: Y, z };
}

type ColFn = (i: number, j: number) => Col;

interface Part {
  name: string;
  /** Edges sharper than this stay hard (degrees). */
  crease: number;
  pos: V3[];
  col: V3[];
  slot: number[];
  /** Keep every face, seen or not (thin open cloth). */
  keep: boolean;
  /** How much of the corner shade it takes, 0 to 1. */
  ao: number;
}

export interface Soup {
  pos: Float32Array;
  nor: Float32Array;
  /** Linear colours, tints applied. */
  col: Float32Array;
}

/** One corner of a face: its part, place, normal, tint slot and colour (before the tint, corner shade in it). */
export interface Corner {
  part: string;
  pos: V3;
  nor: V3;
  slot: number;
  c: V3;
}

export class Mesh {
  parts: Part[] = [];
  private cur!: Part;
  /** Applied to every point as it is added (spine lean, head turn). */
  warp: (p: V3) => V3 = (p) => p;

  part(name: string, crease = 40, keep = false, ao = 1): this {
    this.cur = { name, crease, pos: [], col: [], slot: [], keep, ao };
    this.parts.push(this.cur);
    return this;
  }
  tri(a: V3, b: V3, c: V3, ca: Col, cb: Col = ca, cc: Col = ca): void {
    if (len(cross(sub(b, a), sub(c, a))) < 1e-9) return;
    const p = this.cur;
    p.pos.push(this.warp(a), this.warp(b), this.warp(c));
    p.col.push(ca.c, cb.c, cc.c);
    p.slot.push(ca.slot, cb.slot, cc.slot);
  }
  quad(a: V3, b: V3, c: V3, d: V3, ca: Col, cb: Col = ca, cc: Col = ca, cd: Col = ca): void {
    // Split along the shorter diagonal: rounder folds, fewer slivers.
    if (len(sub(a, c)) <= len(sub(b, d))) {
      this.tri(a, b, c, ca, cb, cc);
      this.tri(a, c, d, ca, cc, cd);
    } else {
      this.tri(a, b, d, ca, cb, cd);
      this.tri(b, c, d, cb, cc, cd);
    }
  }

  /**
   * A skin over rows of points. `closed`: each row is a loop. `strip`: one colour per band
   * between rows (hard colour edges) instead of a colour per point. Faces point away from the
   * rows' centres (or along `out`); `both` adds the inside, in `inner`.
   */
  loft(rows: V3[][], col: ColFn, o: { closed?: boolean; strip?: ColFn; cap0?: Col; cap1?: Col; out?: V3; inner?: Col; flip?: boolean } = {}): void {
    const closed = o.closed ?? true;
    const n = rows[0]!.length;
    const m = closed ? n : n - 1;
    // Which way is out?
    let s = 0;
    const centre = (r: V3[]): V3 => mul(r.reduce((a, b) => add(a, b), [0, 0, 0] as V3), 1 / r.length);
    for (let i = 0; i + 1 < rows.length; i++) {
      const mid = mul(add(centre(rows[i]!), centre(rows[i + 1]!)), 0.5);
      for (let j = 0; j < m; j++) {
        const k = (j + 1) % n;
        const a = rows[i]![j]!, b = rows[i + 1]![j]!, c = rows[i + 1]![k]!, d = rows[i]![k]!;
        const nn = cross(sub(c, a), sub(d, b));
        s += dot(nn, o.out ?? sub(mul(add(add(a, b), add(c, d)), 0.25), mid));
      }
    }
    let flip = s < 0;
    if (o.flip) flip = !flip;
    const face = (inside: boolean): void => {
      for (let i = 0; i + 1 < rows.length; i++)
        for (let j = 0; j < m; j++) {
          const k = (j + 1) % n;
          const a = rows[i]![j]!, b = rows[i + 1]![j]!, c = rows[i + 1]![k]!, d = rows[i]![k]!;
          let ca: Col, cb: Col, cc: Col, cd: Col;
          if (inside) ca = cb = cc = cd = o.inner!;
          else if (o.strip) ca = cb = cc = cd = o.strip(i, j);
          else {
            ca = col(i, j);
            cb = col(i + 1, j);
            cc = col(i + 1, k);
            cd = col(i, k);
          }
          if (flip !== inside) this.quad(a, d, c, b, ca, cd, cc, cb);
          else this.quad(a, b, c, d, ca, cb, cc, cd);
        }
    };
    face(false);
    if (o.inner) face(true);
    const cap = (r: V3[], c: Col, rev: boolean): void => {
      const mid = centre(r);
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        if (rev) this.tri(mid, r[k]!, r[j]!, c);
        else this.tri(mid, r[j]!, r[k]!, c);
      }
    };
    if (o.cap0) cap(rows[0]!, o.cap0, flip);
    if (o.cap1) cap(rows[rows.length - 1]!, o.cap1, !flip);
  }

  /** A tube along points, each with its own radius (or two), `sides` round. */
  tube(pts: V3[], r: (number | [number, number])[], sides: number, col: ColFn, o: { face?: V3; strip?: ColFn; cap0?: Col; cap1?: Col; bump?: (i: number, a: number) => number; turn?: number } = {}): V3[][] {
    const rows: V3[][] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)]!;
      const b = pts[Math.min(pts.length - 1, i + 1)]!;
      const f = aim(pts[i]!, sub(b, a), o.face ?? [0, 0, 1]);
      const [rx, rz] = typeof r[i] === 'number' ? [r[i] as number, r[i] as number] : (r[i] as [number, number]);
      const row: V3[] = [];
      for (let k = 0; k < sides; k++) {
        const an = (k / sides) * Math.PI * 2 + (o.turn ?? 0);
        const g = 1 + (o.bump?.(i, an) ?? 0);
        row.push(put(f, [Math.sin(an) * rx * g, 0, Math.cos(an) * rz * g]));
      }
      rows.push(row);
    }
    this.loft(rows, col, { strip: o.strip, cap0: o.cap0, cap1: o.cap1 });
    return rows;
  }

  /** A low ball, squashed by `s`. */
  ball(o: V3, s: V3, col: Col, rows = 4, sides = 7, f?: Frame): void {
    const at = (p: V3): V3 => (f ? put({ ...f, o }, p) : add(o, p));
    const rr: V3[][] = [];
    for (let i = 0; i <= rows; i++) {
      const v = (i / rows) * Math.PI;
      const row: V3[] = [];
      for (let k = 0; k < sides; k++) {
        const a = ((k + (i % 2) * 0.5) / sides) * Math.PI * 2;
        row.push(at([Math.sin(v) * Math.sin(a) * s[0], Math.cos(v) * s[1], Math.sin(v) * Math.cos(a) * s[2]]));
      }
      rr.push(row);
    }
    this.loft(rr, () => col);
  }

  tris(): number {
    return this.parts.reduce((n, p) => n + p.pos.length / 3, 0);
  }

  finish(tints: V3[], o: { ao?: number; dirs?: number; scale?: number } = {}): Soup & { tris: number } {
    const c = this.corners(o);
    const pos: number[] = [], nor: number[] = [], col: number[] = [];
    for (const v of c) {
      const tint = v.slot ? tints[v.slot]! : ([1, 1, 1] as V3);
      pos.push(...mul(v.pos, o.scale ?? 1));
      nor.push(...v.nor);
      col.push(v.c[0] * tint[0], v.c[1] * tint[1], v.c[2] * tint[2]);
    }
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), tris: c.length / 3 };
  }

  /**
   * Finish: ambient occlusion from `dirs` directions baked into the corner colours, faces that
   * no direction ever sees dropped (unless `keep` names their part: things that move into view),
   * normals welded with creases. Three corners a face, colours before their tints.
   */
  corners(o: { ao?: number; dirs?: number; keep?: Set<string> } = {}): Corner[] {
    const all: { a: number; part: Part; i: number }[] = [];
    for (const part of this.parts) for (let i = 0; i < part.pos.length; i += 3) all.push({ a: 0, part, i });
    // Normals per part.
    const nors = new Map<Part, V3[]>();
    for (const part of this.parts) {
      const key = (p: V3): string => `${Math.round(p[0] * 5e3)},${Math.round(p[1] * 5e3)},${Math.round(p[2] * 5e3)}`;
      const fn: V3[] = [];
      const at = new Map<string, number[]>();
      for (let i = 0; i < part.pos.length; i += 3) {
        const [a, b, c] = [part.pos[i]!, part.pos[i + 1]!, part.pos[i + 2]!];
        fn.push(cross(sub(b, a), sub(c, a)));
        for (const p of [a, b, c]) {
          const k = key(p);
          const l = at.get(k);
          if (l) l.push(i / 3);
          else at.set(k, [i / 3]);
        }
      }
      const lim = Math.cos((part.crease * Math.PI) / 180);
      const out: V3[] = [];
      for (let i = 0; i < part.pos.length; i++) {
        const me = norm(fn[Math.floor(i / 3)]!);
        let s: V3 = [0, 0, 0];
        for (const f of at.get(key(part.pos[i]!))!) if (dot(norm(fn[f]!), me) >= lim) s = add(s, fn[f]!);
        out.push(norm(s));
      }
      nors.set(part, out);
    }
    // Occlusion: depth pictures of the whole figure from many sides.
    const N = o.dirs ?? 120;
    const R = 384;
    const pts: V3[] = [];
    for (const { part, i } of all) pts.push(part.pos[i]!, part.pos[i + 1]!, part.pos[i + 2]!);
    let lo: V3 = [9, 9, 9], hi: V3 = [-9, -9, -9];
    for (const p of pts) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k]!, p[k]!)), (hi[k] = Math.max(hi[k]!, p[k]!));
    const ctr = mul(add(lo, hi), 0.5);
    const rad = len(sub(hi, lo)) / 2;
    const sum = new Float32Array(pts.length);
    const vis = new Float32Array(pts.length);
    const seen = new Uint8Array(all.length);
    const depth = new Float32Array(R * R);
    const X = new Float32Array(pts.length), Y = new Float32Array(pts.length), Z = new Float32Array(pts.length);
    for (let d = 0; d < N; d++) {
      const y = 1 - (2 * (d + 0.5)) / N;
      const ph = d * 2.399963;
      const q = Math.sqrt(1 - y * y);
      const dir: V3 = [Math.cos(ph) * q, y, Math.sin(ph) * q];
      const f = aim(ctr, dir, [0.3, 0.2, 1]);
      depth.fill(-1e9);
      for (let i = 0; i < pts.length; i++) {
        const v = sub(pts[i]!, ctr);
        X[i] = (dot(v, f.x) / rad + 1) * 0.5 * R;
        Y[i] = (dot(v, f.z) / rad + 1) * 0.5 * R;
        Z[i] = dot(v, dir);
      }
      const cover = (t: number, cb: (at: number, z: number) => void): void => {
        const i = t * 3;
        const ar = (X[i + 1]! - X[i]!) * (Y[i + 2]! - Y[i]!) - (X[i + 2]! - X[i]!) * (Y[i + 1]! - Y[i]!);
        if (Math.abs(ar) < 1e-6) return;
        const x0 = Math.max(0, Math.floor(Math.min(X[i]!, X[i + 1]!, X[i + 2]!)));
        const x1 = Math.min(R - 1, Math.ceil(Math.max(X[i]!, X[i + 1]!, X[i + 2]!)));
        const y0 = Math.max(0, Math.floor(Math.min(Y[i]!, Y[i + 1]!, Y[i + 2]!)));
        const y1 = Math.min(R - 1, Math.ceil(Math.max(Y[i]!, Y[i + 1]!, Y[i + 2]!)));
        for (let yy = y0; yy <= y1; yy++)
          for (let xx = x0; xx <= x1; xx++) {
            const px = xx + 0.5, py = yy + 0.5;
            const w0 = ((X[i + 1]! - px) * (Y[i + 2]! - py) - (X[i + 2]! - px) * (Y[i + 1]! - py)) / ar;
            const w1 = ((X[i + 2]! - px) * (Y[i]! - py) - (X[i]! - px) * (Y[i + 2]! - py)) / ar;
            const w2 = 1 - w0 - w1;
            if (w0 < 0 || w1 < 0 || w2 < 0) continue;
            cb(yy * R + xx, w0 * Z[i]! + w1 * Z[i + 1]! + w2 * Z[i + 2]!);
          }
      };
      for (let t = 0; t < all.length; t++) cover(t, (at, z) => { if (z > depth[at]!) depth[at] = z; });
      // A face counts as seen when any of its own pixels is the front one from a side it faces.
      for (let t = 0; t < all.length; t++) {
        if (seen[t]) continue;
        const { part, i } = all[t]!;
        if (dot(cross(sub(part.pos[i + 1]!, part.pos[i]!), sub(part.pos[i + 2]!, part.pos[i]!)), dir) <= 0) continue;
        cover(t, (at, z) => { if (z > depth[at]! - 0.004) seen[t] = 1; });
      }
      // Ground below and sky above: light from under counts for less.
      const w = dir[1] > 0 ? 1 : 0.35;
      for (let i = 0; i < pts.length; i++) {
        const { part, i: b } = all[Math.floor(i / 3)]!;
        const nd = dot(nors.get(part)![b + (i % 3)]!, dir);
        if (nd <= 0.05) continue;
        sum[i] = sum[i]! + nd * w;
        // Look from a point pulled a little toward the face's middle and out along the normal.
        const at = Math.min(R - 1, Math.max(0, Math.floor(Y[i]!))) * R + Math.min(R - 1, Math.max(0, Math.floor(X[i]!)));
        if (Z[i]! > depth[at]! - 0.022) vis[i] = vis[i]! + nd * w;
      }
    }
    const strength = o.ao ?? 0.75;
    const out: Corner[] = [];
    for (let t = 0; t < all.length; t++) {
      const { part, i } = all[t]!;
      if (!seen[t] && !part.keep && !o.keep?.has(part.name)) continue;
      for (let k = 0; k < 3; k++) {
        const v = t * 3 + k;
        const ao = sum[v]! > 0 ? vis[v]! / sum[v]! : 1;
        const s = 1 - strength * part.ao * (1 - clamp(ao * 1.15) ** 0.9);
        out.push({ part: part.name, pos: part.pos[i + k]!, nor: nors.get(part)![i + k]!, slot: part.slot[i + k]!, c: mul(part.col[i + k]!, s) });
      }
    }
    return out;
  }
}
