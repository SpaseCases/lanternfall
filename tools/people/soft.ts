// Villager look study: a software renderer with the game's own light (src/render/scene.ts: the
// sun and sky by the hour, Lambert surfaces, sun shadows, the ACES curve at 0.9) and, with
// `pixel`, its pixel pass (src/render/look.ts 'pixel-fine': half resolution, 20 colour steps,
// dark depth outlines). Reads the baked crowd files too, so old and new draw the same way.

import path from 'node:path';
import { add, aim, clamp, cross, dot, hex, mul, norm, sub, toLin, type Soup, type V3 } from './mesh.ts';
import { readUnit } from '../unitFile.ts';

export interface Cam {
  eye: V3;
  at: V3;
  fov: number;
}
export interface Shot {
  w: number;
  h: number;
  cam: Cam;
  hour?: number;
  /** Samples per pixel side. */
  ss?: number;
  /** The game's default pixel look. */
  pixel?: boolean;
  /** Sun direction instead of the hour's (portraits). */
  sun?: V3;
}

export function place(s: Soup, at: V3, yaw = 0, k = 1): Soup {
  const c = Math.cos(yaw), n = Math.sin(yaw);
  const pos = new Float32Array(s.pos.length), nor = new Float32Array(s.pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [s.pos[i]!, s.pos[i + 1]!, s.pos[i + 2]!];
    pos[i] = (x * c + z * n) * k + at[0];
    pos[i + 1] = y * k + at[1];
    pos[i + 2] = (-x * n + z * c) * k + at[2];
    const [a, b, d] = [s.nor[i]!, s.nor[i + 1]!, s.nor[i + 2]!];
    nor[i] = a * c + d * n;
    nor[i + 1] = b;
    nor[i + 2] = -a * n + d * c;
  }
  return { pos, nor, col: s.col };
}
export function join(list: Soup[]): Soup {
  const n = list.reduce((a, s) => a + s.pos.length, 0);
  const out = { pos: new Float32Array(n), nor: new Float32Array(n), col: new Float32Array(n) };
  let o = 0;
  for (const s of list) {
    out.pos.set(s.pos, o);
    out.nor.set(s.nor, o);
    out.col.set(s.col, o);
    o += s.pos.length;
  }
  return out;
}

const halfToFloat = (h: number): number => {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
  return e === 0 ? s * m * 2 ** -24 : e === 31 ? NaN : s * (1 + m / 1024) * 2 ** (e - 15);
};
/** One of today's baked people, standing at frame `frame`, in the tints the game would give it. */
export function oldPerson(name: string, tints: V3[], frame = 0, dir = 'public/units'): Soup & { tris: number } {
  const b = readUnit(path.join(dir, `${name}.bin`));
  const hl = b.readUInt32LE(0);
  const H = JSON.parse(b.subarray(4, 4 + hl).toString());
  const get = (k: string): Buffer => b.subarray(4 + hl + H.layout[k][0], 4 + hl + H.layout[k][0] + H.layout[k][1]);
  const P = get('positions'), N = get('normals'), C = get('colors'), B = get('bones'), W = get('weights'), I = get('index'), S = H.layout.slots ? get('slots') : new Uint8Array(P.length / 12); // the animals have no dyes
  const F = readUnit(path.join(dir, H.frames.file));
  const m = (bone: number, k: number): number => halfToFloat(F.readUInt16LE(((frame * H.boneCount + bone) * 12 + k) * 2));
  const out: { pos: number[]; nor: number[]; col: number[] } = { pos: [], nor: [], col: [] };
  for (let t = 0; t < I.length / 2; t++) {
    const v = I.readUInt16LE(t * 2);
    const p: V3 = [0, 1, 2].map((k) => P.readFloatLE((v * 3 + k) * 4)) as V3;
    const n: V3 = [0, 1, 2].map((k) => N.readFloatLE((v * 3 + k) * 4)) as V3;
    let q: V3 = [0, 0, 0], r: V3 = [0, 0, 0];
    for (let c = 0; c < 2; c++) {
      const w = W[v * 2 + c]! / 255;
      if (!w) continue;
      const bone = B[v * 2 + c]!;
      for (let k = 0; k < 3; k++) {
        const M = [0, 1, 2, 3].map((j) => m(bone, k * 4 + j));
        q[k]! += w * (M[0]! * p[0] + M[1]! * p[1] + M[2]! * p[2] + M[3]!);
        r[k]! += w * (M[0]! * n[0] + M[1]! * n[1] + M[2]! * n[2]);
      }
    }
    const tint = S[v] ? tints[S[v]!]! : ([1, 1, 1] as V3);
    out.pos.push(...q);
    out.nor.push(...norm(r));
    for (let k = 0; k < 3; k++) out.col.push(toLin(C[v * 3 + k]! / 255) * tint[k]!);
  }
  return { pos: new Float32Array(out.pos), nor: new Float32Array(out.nor), col: new Float32Array(out.col), tris: I.length / 6 };
}

const SKY = hex('#b8c4d2');
const BOUNCE = hex('#968760');
const SUN = hex('#ffe3bd');

function aces(c: V3): V3 {
  const e = 0.9 / 0.6;
  const [r, g, b] = [c[0] * e, c[1] * e, c[2] * e];
  const i: V3 = [0.59719 * r + 0.35458 * g + 0.04823 * b, 0.076 * r + 0.90834 * g + 0.01566 * b, 0.0284 * r + 0.13383 * g + 0.83777 * b];
  const f = (v: number): number => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const [x, y, z] = [f(i[0]), f(i[1]), f(i[2])];
  return [clamp(1.60475 * x - 0.53108 * y - 0.07367 * z), clamp(-0.10208 * x + 1.10813 * y - 0.00605 * z), clamp(-0.00327 * x - 0.07276 * y + 1.07602 * z)];
}
const enc = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Draws the scene; returns 8-bit RGB. */
export function render(scene: Soup, shot: Shot, casters: Soup = scene): { w: number; h: number; px: Uint8Array } {
  const hour = shot.hour ?? 10;
  const ang = ((hour - 6) / 12) * Math.PI;
  const sun = norm(shot.sun ?? [Math.cos(ang) * 120, 20 + Math.max(0, Math.sin(ang)) * 100, 85]);
  const ss = shot.pixel ? 1 : (shot.ss ?? 3);
  const W = Math.round(shot.pixel ? shot.w / 2 : shot.w * ss), H = Math.round(shot.pixel ? shot.h / 2 : shot.h * ss);

  // Shadow map, fitted round what casts.
  const SR = 4096;
  const sf = aim([0, 0, 0], sun, [0, 0, 1]);
  const bb = [1e9, -1e9, 1e9, -1e9];
  const cp = casters.pos;
  const SX = new Float32Array(cp.length / 3), SY = new Float32Array(cp.length / 3), SZ = new Float32Array(cp.length / 3);
  for (let i = 0; i < SX.length; i++) {
    const p: V3 = [cp[i * 3]!, cp[i * 3 + 1]!, cp[i * 3 + 2]!];
    const x = (SX[i] = dot(p, sf.x)), y = (SY[i] = dot(p, sf.z));
    SZ[i] = dot(p, sun);
    bb[0] = Math.min(bb[0]!, x); bb[1] = Math.max(bb[1]!, x); bb[2] = Math.min(bb[2]!, y); bb[3] = Math.max(bb[3]!, y);
  }
  const span = Math.max(bb[1]! - bb[0]!, bb[3]! - bb[2]!) * 1.02;
  const sm = new Float32Array(SR * SR).fill(-1e9);
  const toS = SR / span;
  for (let i = 0; i < SX.length; i++) (SX[i] = (SX[i]! - bb[0]!) * toS), (SY[i] = (SY[i]! - bb[2]!) * toS);
  raster(SX, SY, SZ, SR, SR, false, (at, a, b, c, t) => {
    const z = a * SZ[t]! + b * SZ[t + 1]! + c * SZ[t + 2]!;
    if (z > sm[at]!) sm[at] = z;
  });
  const texel = span / SR;
  const lit = (p: V3, n: V3): number => {
    const q = add(p, mul(n, 0.006 + texel));
    const x = (dot(q, sf.x) - bb[0]!) * toS, y = (dot(q, sf.z) - bb[2]!) * toS, z = dot(q, sun) + 0.004;
    const step = Math.max(1, 0.006 * toS);
    let s = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = Math.floor(x + i * step), b = Math.floor(y + j * step);
      s += a < 0 || b < 0 || a >= SR || b >= SR || sm[b * SR + a]! < z ? 1 : 0;
    }
    return s / 9;
  };

  // Main view.
  const { cam } = shot;
  const f = norm(sub(cam.at, cam.eye));
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const k = 1 / Math.tan((cam.fov * Math.PI) / 360);
  const n = scene.pos.length / 3;
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = sub([scene.pos[i * 3]!, scene.pos[i * 3 + 1]!, scene.pos[i * 3 + 2]!], cam.eye);
    const d = dot(v, f);
    Z[i] = d > 0.05 ? 1 / d : -1;
    X[i] = (((dot(v, r) * k * H) / W / d) * 0.5 + 0.5) * W;
    Y[i] = (0.5 - ((dot(v, u) * k) / d) * 0.5) * H;
  }
  const depth = new Float32Array(W * H);
  const id = new Int32Array(W * H).fill(-1);
  const wa = new Float32Array(W * H), wb = new Float32Array(W * H);
  raster(X, Y, Z, W, H, true, (at, a, b, c, t) => {
    if (Z[t]! < 0 || Z[t + 1]! < 0 || Z[t + 2]! < 0) return;
    const z = a * Z[t]! + b * Z[t + 1]! + c * Z[t + 2]!;
    if (z <= depth[at]!) return;
    depth[at] = z;
    id[at] = t;
    wa[at] = (a * Z[t]!) / z;
    wb[at] = (b * Z[t + 1]!) / z;
  });
  const out = new Float32Array(W * H * 3);
  const top = hex('#8fa6b8'), hor = hex('#b9c4c8');
  const I = 1 / Math.PI;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const at = y * W + x;
      let c: V3;
      const t = id[at]!;
      if (t < 0) c = [0, 1, 2].map((q) => hor[q]! + (top[q]! - hor[q]!) * clamp(1 - (y / H) * 1.4)) as V3;
      else {
        const a = wa[at]!, b = wb[at]!, d = 1 - a - b;
        const g = (s: Float32Array): V3 => [0, 1, 2].map((q) => a * s[t * 3 + q]! + b * s[t * 3 + 3 + q]! + d * s[t * 3 + 6 + q]!) as V3;
        const p = g(scene.pos), nn = norm(g(scene.nor)), al = g(scene.col);
        const nl = Math.max(0, dot(nn, sun));
        const s = nl > 0 ? nl * 2.65 * lit(p, nn) : 0;
        const hm = 0.5 + 0.5 * nn[1];
        c = [0, 1, 2].map((q) => al[q]! * I * (SUN[q]! * s + (BOUNCE[q]! + (SKY[q]! - BOUNCE[q]!) * hm) * 1.3)) as V3;
      }
      const o = aces(c);
      out[at * 3] = o[0];
      out[at * 3 + 1] = o[1];
      out[at * 3 + 2] = o[2];
    }
  const px = new Uint8Array(shot.w * shot.h * 3);
  if (shot.pixel) {
    const lin = (x: number, y: number): number => {
      const z = depth[clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)]!;
      return z > 0 ? 1 / z : 1300;
    };
    for (let y = 0; y < shot.h; y++)
      for (let x = 0; x < shot.w; x++) {
        const a = Math.min(W - 1, x >> 1), b = Math.min(H - 1, y >> 1);
        const d = lin(a, b);
        const avg = 0.25 * (lin(a + 1, b) + lin(a - 1, b) + lin(a, b + 1) + lin(a, b - 1));
        const e = avg - d >= 0.03 * d + 0.15 ? 0.62 : 1;
        for (let q = 0; q < 3; q++) {
          const s = (Math.floor(Math.max(0, out[(b * W + a) * 3 + q]!) ** (1 / 2.2) * 20 + 0.5) / 20) * e;
          px[(y * shot.w + x) * 3 + q] = Math.round(clamp(enc(s ** 2.2)) * 255);
        }
      }
  } else {
    for (let y = 0; y < shot.h; y++)
      for (let x = 0; x < shot.w; x++)
        for (let q = 0; q < 3; q++) {
          let s = 0;
          for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) s += out[((y * ss + j) * W + x * ss + i) * 3 + q]!;
          px[(y * shot.w + x) * 3 + q] = Math.round(clamp(enc(s / ss / ss)) * 255);
        }
  }
  return { w: shot.w, h: shot.h, px };
}

function raster(X: Float32Array, Y: Float32Array, Z: Float32Array, W: number, H: number, cull: boolean, put: (at: number, a: number, b: number, c: number, t: number) => void): void {
  for (let t = 0; t < X.length; t += 3) {
    if (cull && (Z[t]! < 0 || Z[t + 1]! < 0 || Z[t + 2]! < 0)) continue;
    const ax = X[t]!, ay = Y[t]!, bx = X[t + 1]!, by = Y[t + 1]!, cx = X[t + 2]!, cy = Y[t + 2]!;
    const ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (cull ? ar >= -1e-7 : Math.abs(ar) < 1e-7) continue; // screen Y runs down: front faces are negative
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const a = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / ar;
        const b = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / ar;
        const c = 1 - a - b;
        if (a < 0 || b < 0 || c < 0) continue;
        put(y * W + x, a, b, c, t);
      }
  }
}

/** Trodden grass under the figures: a grid of small, uneven squares. */
export function ground(x0: number, x1: number, z0: number, z1: number, step = 0.5): Soup {
  const g = hex('#7a8647'), d = hex('#9e9356'), e = hex('#7d6a4c');
  const h = (x: number, z: number): number => {
    const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const vn = (x: number, z: number): number => {
    const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
    const a = h(i, j) + (h(i + 1, j) - h(i, j)) * u, b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * u;
    return a + (b - a) * v;
  };
  const col = (x: number, z: number): V3 => {
    const t = vn(x * 0.7, z * 0.7), q = clamp(vn(x * 0.35 + 9, z * 0.35) * 1.8 - 1.0) * 0.6, s = 0.93 + 0.1 * h(x * 3, z * 3);
    return [0, 1, 2].map((k) => ((g[k]! + (d[k]! - g[k]!) * t) * (1 - q) + e[k]! * q) * s) as V3;
  };
  const pos: number[] = [], nor: number[] = [], c: number[] = [];
  for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) {
    const q: [number, number][] = [[x, z], [x, z + step], [x + step, z + step], [x, z], [x + step, z + step], [x + step, z]];
    for (const [a, b] of q) {
      pos.push(a, 0, b);
      nor.push(0, 1, 0);
      c.push(...col(a, b));
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(c) };
}
