// Army look study: the game's own skeleton and clips, read with no dependencies (no three.js), so
// the new soldiers and raiders can be posed and checked in the poses the game plays. The same
// steps as tools/bake/quaternius.ts: the Ranger's bones, the UAL clips by bone name, the pelvis
// scaled, a torch arm and a carried weapon's aim laid on top. Output space: metres, +Y up, +Z
// forward, his left at +X, soles at 0, the Head joint at the height the bake gives it.

import fs from 'node:fs';
import path from 'node:path';
import { add, cross, dot, len, mad, mul, norm, sub, type V3 } from '../mesh.ts';

export type Q = [number, number, number, number];
/** Rows of a 3 × 4 matrix. */
export type M = number[];

export const qmul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qinv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
export const qnorm = (q: Q): Q => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l) as Q; };
export const qrot = (q: Q, v: V3): V3 => {
  const u: V3 = [q[0], q[1], q[2]];
  const t = mul(cross(u, v), 2);
  return add(add(v, mul(t, q[3])), cross(u, t));
};
export const qaxis = (ax: V3, a: number): Q => { const s = Math.sin(a / 2), n = norm(ax); return [n[0] * s, n[1] * s, n[2] * s, Math.cos(a / 2)]; };
export const qfrom = (a: V3, b: V3): Q => {
  const x = norm(a), y = norm(b), d = dot(x, y);
  if (d < -0.99999) return qaxis(Math.abs(x[0]) < 0.9 ? cross(x, [1, 0, 0]) : cross(x, [0, 1, 0]), Math.PI);
  const c = cross(x, y);
  return qnorm([c[0], c[1], c[2], 1 + d]);
};
export const slerp = (a: Q, b: Q, t: number): Q => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1;
  d = Math.abs(d);
  if (d > 0.9995) return qnorm(a.map((v, i) => v + (s * b[i]! - v) * t) as Q);
  const w = Math.acos(d), k = Math.sin(w);
  const p = Math.sin((1 - t) * w) / k, q = (Math.sin(t * w) / k) * s;
  return a.map((v, i) => v * p + b[i]! * q) as Q;
};
export const trs = (t: V3, q: Q, s = 1): M => {
  const x = qrot(q, [s, 0, 0]), y = qrot(q, [0, s, 0]), z = qrot(q, [0, 0, s]);
  return [x[0], y[0], z[0], t[0], x[1], y[1], z[1], t[1], x[2], y[2], z[2], t[2]];
};
export const mm = (a: M, b: M): M => {
  const o: M = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o.push(a[r * 4]! * b[c]! + a[r * 4 + 1]! * b[4 + c]! + a[r * 4 + 2]! * b[8 + c]! + (c === 3 ? a[r * 4 + 3]! : 0));
  return o;
};
export const mp = (m: M, p: V3): V3 => [m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + m[3]!, m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2] + m[7]!, m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2] + m[11]!];
export const mv = (m: M, p: V3): V3 => [m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2], m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2], m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2]];
/** Inverse of a rotation, uniform scale and move. */
export const minv = (m: M): M => {
  const k = 1 / (m[0]! ** 2 + m[4]! ** 2 + m[8]! ** 2);
  const R = [m[0]! * k, m[4]! * k, m[8]! * k, m[1]! * k, m[5]! * k, m[9]! * k, m[2]! * k, m[6]! * k, m[10]! * k];
  const t: V3 = [m[3]!, m[7]!, m[11]!];
  const u = [0, 1, 2].map((i) => -(R[i * 3]! * t[0] + R[i * 3 + 1]! * t[1] + R[i * 3 + 2]! * t[2]));
  return [R[0]!, R[1]!, R[2]!, u[0]!, R[3]!, R[4]!, R[5]!, u[1]!, R[6]!, R[7]!, R[8]!, u[2]!];
};
const mq = (m: M): Q => {
  const s = Math.hypot(m[0]!, m[4]!, m[8]!);
  const [a, b, c, d, e, f, g, h, i] = [m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!, m[8]!, m[9]!, m[10]!].map((v) => v / s) as [number, number, number, number, number, number, number, number, number];
  const t = a + e + i;
  if (t > 0) { const r = Math.sqrt(1 + t) * 2; return qnorm([(h - f) / r, (c - g) / r, (d - b) / r, r / 4]); }
  if (a > e && a > i) { const r = Math.sqrt(1 + a - e - i) * 2; return qnorm([r / 4, (b + d) / r, (c + g) / r, (h - f) / r]); }
  if (e > i) { const r = Math.sqrt(1 + e - a - i) * 2; return qnorm([(b + d) / r, r / 4, (f + h) / r, (c - g) / r]); }
  const r = Math.sqrt(1 + i - a - e) * 2;
  return qnorm([(c + g) / r, (f + h) / r, r / 4, (d - b) / r]);
};

// ---- glTF ------------------------------------------------------------------------------------

interface Gltf { j: any; bin: Buffer }
function read(file: string): Gltf {
  const b = fs.readFileSync(file);
  if (file.endsWith('.glb')) {
    const n = b.readUInt32LE(12);
    return { j: JSON.parse(b.subarray(20, 20 + n).toString()), bin: b.subarray(28 + n) };
  }
  const j = JSON.parse(b.toString());
  return { j, bin: fs.readFileSync(path.join(path.dirname(file), j.buffers[0].uri)) };
}
function access(g: Gltf, i: number): Float32Array {
  const a = g.j.accessors[i], v = g.j.bufferViews[a.bufferView];
  const n = ({ SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 } as Record<string, number>)[a.type as string]! * a.count;
  const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return Float32Array.from({ length: n }, (_, k) => g.bin.readFloatLE(o + k * 4));
}

export interface Clip { name: string; seconds: number; ch: { bone: string; path: string; t: Float32Array; v: Float32Array; step: boolean }[] }
export interface Pose { t: V3[]; r: Q[] }

const SK = read('reference/quaternius/Male_Ranger.gltf');
const UAL = read('reference/quaternius/UAL1_Standard.glb');
const nodes: any[] = SK.j.nodes;
const parent = nodes.map(() => -1);
nodes.forEach((n, i) => (n.children ?? []).forEach((c: number) => (parent[c] = i)));
export const BONES: string[] = SK.j.skins[0].joints.map((k: number) => nodes[k].name);
const idx = new Map<string, number>(SK.j.skins[0].joints.map((k: number) => [nodes[k].name, k]));
const at = (n: string): number => { const i = idx.get(n); if (i === undefined) throw new Error(`no bone ${n}`); return i; };
const rest: Pose = { t: nodes.map((n) => (n.translation ?? [0, 0, 0]) as V3), r: nodes.map((n) => (n.rotation ?? [0, 0, 0, 1]) as Q) };
const order: number[] = [];
const walk = (i: number): void => { order.push(i); for (const c of nodes[i].children ?? []) walk(c); };
nodes.forEach((_, i) => { if (parent[i]! < 0) walk(i); });
const world = (p: Pose): M[] => {
  const w: M[] = [];
  for (const i of order) { const l = trs(p.t[i]!, p.r[i]!, nodes[i].scale?.[0] ?? 1); w[i] = parent[i]! < 0 ? l : mm(w[parent[i]!]!, l); }
  return w;
};
const pel = UAL.j.nodes.find((n: any) => n.name === 'pelvis');
const ratio = len(rest.t[at('pelvis')]!) / len(pel.translation);
export const CLIPS: string[] = UAL.j.animations.map((a: any) => a.name);
const clips = new Map<string, Clip>();
export function clip(name: string): Clip {
  let c = clips.get(name);
  if (c) return c;
  const a = UAL.j.animations.find((x: any) => x.name === name);
  if (!a) throw new Error(`no clip ${name}: ${CLIPS.join(' ')}`);
  let s = 0;
  const ch: Clip['ch'] = [];
  for (const k of a.channels) {
    const sm = a.samplers[k.sampler], bone = UAL.j.nodes[k.target.node].name;
    if (!idx.has(bone) || !(k.target.path === 'rotation' || (k.target.path === 'translation' && bone === 'pelvis'))) continue;
    const t = access(UAL, sm.input);
    s = Math.max(s, t[t.length - 1]!);
    ch.push({ bone, path: k.target.path, t, v: access(UAL, sm.output), step: sm.interpolation === 'STEP' });
  }
  clips.set(name, (c = { name, seconds: s, ch }));
  return c;
}
export function sample(name: string | null, time: number): Pose {
  const p: Pose = { t: rest.t.map((v) => [...v] as V3), r: rest.r.map((v) => [...v] as Q) };
  if (!name) return p;
  for (const c of clip(name).ch) {
    let i = 0;
    while (i < c.t.length - 2 && time >= c.t[i + 1]!) i++;
    const b = Math.min(i + 1, c.t.length - 1);
    const u = c.step || b === i ? 0 : Math.min(1, Math.max(0, (time - c.t[i]!) / (c.t[b]! - c.t[i]!)));
    if (c.path === 'rotation') p.r[at(c.bone)] = slerp([...c.v.subarray(i * 4, i * 4 + 4)] as Q, [...c.v.subarray(b * 4, b * 4 + 4)] as Q, u);
    else p.t[at(c.bone)] = [0, 1, 2].map((k) => (c.v[i * 3 + k]! + (c.v[b * 3 + k]! - c.v[i * 3 + k]!) * u) * ratio) as V3;
  }
  return p;
}

// ---- output space ----------------------------------------------------------------------------

/** The crowd's height setting (tools/bake/crowdFile.ts HEIGHT). */
const HEIGHT = Number(/export const HEIGHT = ([\d.]+)/.exec(fs.readFileSync('tools/bake/crowdFile.ts', 'utf8'))![1]);
const restW = world(rest);
const J0 = (n: string): V3 => { const m = restW[at(n)]!; return [m[3]!, m[7]!, m[11]!]; };
const feet = mul(add(J0('foot_l'), J0('foot_r')), 0.5);
export const UP = norm(sub(J0('Head'), feet));
const toe = sub(mul(add(J0('ball_l'), J0('ball_r')), 0.5), feet);
const FWD = norm(mad(toe, UP, -dot(toe, UP)));
const LEFT = norm(cross(UP, FWD));
/** Metres per unit, from tools/bake/castBodies.ts's frame: the Head joint sits 0.86 × height above the toes. */
const low = Math.min(dot(J0('ball_l'), UP), dot(J0('ball_r'), UP));
const S = (0.86 * HEIGHT) / (dot(J0('Head'), UP) - low);
const FIX: M = [LEFT[0] * S, LEFT[1] * S, LEFT[2] * S, 0, UP[0] * S, UP[1] * S, UP[2] * S, -low * S + 0.012, FWD[0] * S, FWD[1] * S, FWD[2] * S, 0];

export type Bones = Map<string, M>;
/** Every bone's matrix in output space (its scale kept out: axes are unit length). */
export function bones(p: Pose): Bones {
  const w = world(p), o: Bones = new Map();
  for (const n of BONES) {
    const m = mm(FIX, w[at(n)]!);
    const k = 1 / Math.hypot(m[0]!, m[4]!, m[8]!);
    o.set(n, m.map((v, i) => (i % 4 === 3 ? v : v * k)));
  }
  return o;
}
export const org = (b: Bones, n: string): V3 => { const m = b.get(n)!; return [m[3]!, m[7]!, m[11]!]; };

/** Turn a bone by `q` given in output space, in place. */
export function turn(p: Pose, bone: string, q: Q): void {
  const i = at(bone);
  const w = bones(p);
  const P = nodes[parent[i]!].name as string;
  const now = mq(w.get(bone)!);
  const par = w.get(P) ? mq(w.get(P)!) : mq(mm(FIX, world(p)[parent[i]!]!));
  p.r[i] = qnorm(qmul(qinv(par), qmul(q, now)));
}
/** Give a bone an output-space rotation. */
export function setRot(p: Pose, bone: string, q: Q): void {
  const now = mq(bones(p).get(bone)!);
  turn(p, bone, qmul(q, qinv(now)));
}
/** Move the hips by `v` metres in output space, in place (everything rides along). */
export function shift(p: Pose, v: V3): void {
  const i = at('pelvis'), par = mm(FIX, world(p)[parent[i]!]!), d = mv(minv(par), v);
  p.t[i] = add(p.t[i]!, d);
}
export const rotOf = mq;
export { at as nodeOf };
