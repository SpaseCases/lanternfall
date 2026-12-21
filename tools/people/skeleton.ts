// Villager rig: the game's skeleton (Male_Ranger's, CC0) and its clips (Universal Animation
// Library, CC0) read with no dependencies, so the villagers bake on any checkout without an
// install. The same steps as tools/bake/quaternius.ts: clips by bone name, pelvis travel scaled
// to this skeleton, feet on y = 0, +Y up, +Z forward, the figure's left at +X.

import fs from 'node:fs';
import path from 'node:path';
import { cross, dot, mad, norm, sub, type V3 } from './mesh.ts';

/** An affine matrix: three rows of four. */
export type M34 = number[];
export type Q = [number, number, number, number];

export const IDENT: M34 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
/** Everything folded away to a point (a thing that isn't in this clip). */
export const mulM = (a: M34, b: M34): M34 => {
  const o: M34 = new Array(12);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4]! * b[c]! + a[r * 4 + 1]! * b[4 + c]! + a[r * 4 + 2]! * b[8 + c]! + (c === 3 ? a[r * 4 + 3]! : 0);
  return o;
};
export const invM = (m: M34): M34 => {
  const [a, b, c, tx, d, e, f, ty, g, h, i, tz] = m as [number, number, number, number, number, number, number, number, number, number, number, number];
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const k = 1 / (a * A + b * B + c * C);
  const r = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, (c * d - a * f) * k, C * k, (b * g - a * h) * k, (a * e - b * d) * k];
  return [r[0]!, r[1]!, r[2]!, -(r[0]! * tx + r[1]! * ty + r[2]! * tz), r[3]!, r[4]!, r[5]!, -(r[3]! * tx + r[4]! * ty + r[5]! * tz), r[6]!, r[7]!, r[8]!, -(r[6]! * tx + r[7]! * ty + r[8]! * tz)];
};
export const ptM = (m: M34, p: V3): V3 => [0, 1, 2].map((r) => m[r * 4]! * p[0] + m[r * 4 + 1]! * p[1] + m[r * 4 + 2]! * p[2] + m[r * 4 + 3]!) as V3;
export const dirM = (m: M34, p: V3): V3 => [0, 1, 2].map((r) => m[r * 4]! * p[0] + m[r * 4 + 1]! * p[1] + m[r * 4 + 2]! * p[2]) as V3;
export const posM = (m: M34): V3 => [m[3]!, m[7]!, m[11]!];
/** Columns x, y, z and an origin. */
export const basisM = (x: V3, y: V3, z: V3, o: V3 = [0, 0, 0]): M34 => [x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2]];
export const moveM = (t: V3): M34 => [1, 0, 0, t[0], 0, 1, 0, t[1], 0, 0, 1, t[2]];
export const turnM = (axis: V3, a: number, about: V3 = [0, 0, 0]): M34 => {
  const [x, y, z] = norm(axis), c = Math.cos(a), s = Math.sin(a), k = 1 - c;
  const m: M34 = [k * x * x + c, k * x * y - s * z, k * x * z + s * y, 0, k * x * y + s * z, k * y * y + c, k * y * z - s * x, 0, k * x * z - s * y, k * y * z + s * x, k * z * z + c, 0];
  const p = dirM(m, about);
  m[3] = about[0] - p[0]; m[7] = about[1] - p[1]; m[11] = about[2] - p[2];
  return m;
};
/** The smallest turn that takes direction a to direction b. */
export const swingM = (a: V3, b: V3): M34 => {
  const u = norm(a), v = norm(b), ax = cross(u, v), s = Math.hypot(...ax), c = dot(u, v);
  if (s < 1e-7) return c > 0 ? [...IDENT] : turnM(Math.abs(u[0]) < 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 1, 0]), Math.PI);
  return turnM(ax, Math.atan2(s, c));
};
/** Turn only, put at a point. */
export const atM = (m: M34, o: V3): M34 => { const r = [...m]; r[3] = o[0]; r[7] = o[1]; r[11] = o[2]; return r; };
export const lerpM = (a: M34, b: M34, t: number): M34 => a.map((v, i) => v + (b[i]! - v) * t);

const trs = (t: V3, q: Q, s: V3): M34 => {
  const [x, y, z, w] = q;
  return [
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y - z * w) * s[1], 2 * (x * z + y * w) * s[2], t[0],
    2 * (x * y + z * w) * s[0], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z - x * w) * s[2], t[1],
    2 * (x * z - y * w) * s[0], 2 * (y * z + x * w) * s[1], (1 - 2 * (x * x + y * y)) * s[2], t[2],
  ];
};
const slerp = (a: Q, b: Q, t: number): Q => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1;
  d *= s;
  let u = 1 - t, v = t;
  if (d < 0.9995) {
    const th = Math.acos(d), n = Math.sin(th);
    u = Math.sin((1 - t) * th) / n;
    v = Math.sin(t * th) / n;
  }
  const q = [0, 1, 2, 3].map((k) => a[k]! * u + b[k]! * v * s) as Q;
  const l = Math.hypot(...q);
  return q.map((x) => x / l) as Q;
};

interface Gltf { json: any; bufs: Buffer[] }
function read(file: string): Gltf {
  const b = fs.readFileSync(file);
  if (file.endsWith('.glb')) {
    const n = b.readUInt32LE(12);
    const at = 20 + n;
    return { json: JSON.parse(b.subarray(20, 20 + n).toString('utf8')), bufs: [b.subarray(at + 8, at + 8 + b.readUInt32LE(at))] };
  }
  const json = JSON.parse(b.toString('utf8'));
  return { json, bufs: json.buffers.map((x: any) => fs.readFileSync(path.join(path.dirname(file), decodeURIComponent(x.uri)))) };
}
function floats(g: Gltf, i: number): Float32Array {
  const a = g.json.accessors[i], v = g.json.bufferViews[a.bufferView];
  if (a.componentType !== 5126) throw new Error('clip data that is not float');
  const n = ({ SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 } as Record<string, number>)[a.type]!;
  const stride = v.byteStride ?? n * 4, base = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out = new Float32Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = g.bufs[v.buffer ?? 0]!.readFloatLE(base + k * stride + c * 4);
  return out;
}

export const FPS = 30;
const HEIGHT = 1.8;
export const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;

export interface Skeleton {
  names: string[];
  /** Every joint standing in the bind pose, in the game's space (metres). */
  bind: Map<string, M34>;
  joint(n: string): V3;
  seconds(clip: string): number;
  /** Every joint in a clip at a time, in the game's space. */
  pose(clip: string, time: number): Map<string, M34>;
}

export function loadSkeleton(dir = 'reference/quaternius', lift = 0): Skeleton {
  const S = read(path.join(dir, 'Male_Ranger.gltf')), U = read(path.join(dir, 'UAL1_Standard.glb'));
  const nodes = S.json.nodes as any[];
  const parent = nodes.map(() => -1);
  nodes.forEach((n, i) => (n.children ?? []).forEach((c: number) => (parent[c] = i)));
  const joints = S.json.skins[0].joints as number[];
  const at = new Map<string, number>(joints.map((j) => [nodes[j].name as string, j]));
  const ibm = floats(S, S.json.skins[0].inverseBindMatrices);
  const raw = new Map<string, M34>();
  joints.forEach((j, k) => {
    const m = ibm.subarray(k * 16, k * 16 + 16);
    raw.set(nodes[j].name, invM([0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => m[c * 4 + r]!))));
  });
  const p = (n: string): V3 => posM(raw.get(n)!);
  const feet = mad(p('foot_l'), sub(p('foot_r'), p('foot_l')), 0.5);
  const up = norm(sub(p('Head'), feet));
  let fwd = sub(p('ball_l'), p('foot_l'));
  fwd = norm(mad(fwd, up, -dot(fwd, up)));
  const right = norm(cross(up, fwd));
  const low = Math.min(dot(p('ball_l'), up), dot(p('ball_r'), up));
  const k = HEIGHT / ((dot(p('Head'), up) - low) / 0.86);
  const fix: M34 = [...right.map((v) => v * k), 0, ...up.map((v) => v * k), -low * k + lift, ...fwd.map((v) => v * k), 0];
  const rest = nodes.map((n) => ({ t: (n.translation ?? [0, 0, 0]) as V3, r: (n.rotation ?? [0, 0, 0, 1]) as Q, s: (n.scale ?? [1, 1, 1]) as V3 }));
  const len3 = (v: V3): number => Math.hypot(...v);
  const ratio = len3(rest[at.get('pelvis')!]!.t) / len3((U.json.nodes as any[]).find((n) => n.name === 'pelvis').translation);
  // Joint matrices keep no size of their own: directions and places only.
  const clean = (m: M34): M34 => {
    const s = Math.hypot(m[0]!, m[4]!, m[8]!);
    return m.map((v, i) => (i % 4 === 3 ? v : v / s));
  };
  const bind = new Map([...raw].map(([n, m]) => [n, clean(mulM(fix, m))]));
  const clips = new Map<string, { sec: number; ch: { node: number; path: string; t: Float32Array; v: Float32Array }[] }>();
  const clip = (name: string): { sec: number; ch: { node: number; path: string; t: Float32Array; v: Float32Array }[] } => {
    let c = clips.get(name);
    if (c) return c;
    const a = (U.json.animations as any[]).find((x) => x.name === name);
    if (!a) throw new Error(`no clip ${name}`);
    c = { sec: 0, ch: [] };
    for (const ch of a.channels) {
      const s = a.samplers[ch.sampler];
      const t = floats(U, s.input);
      c.sec = Math.max(c.sec, t[t.length - 1]!);
      const n = U.json.nodes[ch.target.node].name as string;
      const node = at.get(n);
      if (node === undefined || !(ch.target.path === 'rotation' || (ch.target.path === 'translation' && n === 'pelvis'))) continue;
      c.ch.push({ node, path: ch.target.path, t, v: floats(U, s.output) });
    }
    clips.set(name, c);
    return c;
  };
  return {
    names: [...at.keys()],
    bind,
    joint: (n) => posM(bind.get(n)!),
    seconds: (n) => clip(n).sec,
    pose(name, time) {
      const loc = rest.map((r) => ({ ...r }));
      for (const c of clip(name).ch) {
        let i = 0;
        while (i < c.t.length - 2 && c.t[i + 1]! <= time) i++;
        const t0 = c.t[i]!, t1 = c.t[Math.min(i + 1, c.t.length - 1)]!;
        const u = t1 > t0 ? Math.min(1, Math.max(0, (time - t0) / (t1 - t0))) : 0;
        const j = Math.min(i + 1, c.t.length - 1);
        if (c.path === 'rotation') loc[c.node]!.r = slerp([...c.v.subarray(i * 4, i * 4 + 4)] as Q, [...c.v.subarray(j * 4, j * 4 + 4)] as Q, u);
        else loc[c.node]!.t = [0, 1, 2].map((q) => (c.v[i * 3 + q]! + (c.v[j * 3 + q]! - c.v[i * 3 + q]!) * u) * ratio) as V3;
      }
      const world: (M34 | undefined)[] = [];
      const get = (i: number): M34 => (world[i] ??= parent[i]! < 0 ? trs(loc[i]!.t, loc[i]!.r, loc[i]!.s) : mulM(get(parent[i]!), trs(loc[i]!.t, loc[i]!.r, loc[i]!.s)));
      return new Map([...at].map(([n, i]) => [n, clean(mulM(fix, get(i)))]));
    },
  };
}
