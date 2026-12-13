// glTF / GLB reading for the character bake: accessors, PNG textures, node poses and clips.
// Reads files only; never runs anything from a download.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';

export interface Gltf {
  json: any;
  /** One buffer per glTF buffer (GLB: the single binary chunk). */
  buffers: Buffer[];
  dir: string;
}

export function readGlb(file: string): Gltf {
  const buf = fs.readFileSync(file);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binStart);
  return { json, buffers: [buf.subarray(binStart + 8, binStart + 8 + binLen)], dir: path.dirname(file) };
}

export function readGltf(file: string): Gltf {
  if (file.endsWith('.glb')) return readGlb(file);
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  const dir = path.dirname(file);
  const buffers = (json.buffers as any[]).map((b) => fs.readFileSync(path.join(dir, decodeURIComponent(b.uri))));
  return { json, buffers, dir };
}

const COMPS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function accessor(g: Gltf, i: number): number[] {
  const a = g.json.accessors[i];
  const bv = g.json.bufferViews[a.bufferView];
  const bin = g.buffers[bv.buffer ?? 0]!;
  const n = COMPS[a.type]!;
  const size = { 5126: 4, 5123: 2, 5121: 1, 5125: 4, 5122: 2, 5120: 1 }[a.componentType as number]!;
  const stride = bv.byteStride ?? n * size;
  const base = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out: number[] = new Array(a.count * n);
  for (let k = 0; k < a.count; k++) {
    for (let c = 0; c < n; c++) {
      const o = base + k * stride + c * size;
      let v: number;
      switch (a.componentType) {
        case 5126: v = bin.readFloatLE(o); break;
        case 5123: v = bin.readUInt16LE(o); if (a.normalized) v /= 65535; break;
        case 5121: v = bin.readUInt8(o); if (a.normalized) v /= 255; break;
        case 5125: v = bin.readUInt32LE(o); break;
        case 5122: v = bin.readInt16LE(o); if (a.normalized) v = Math.max(v / 32767, -1); break;
        default: v = bin.readInt8(o); if (a.normalized) v = Math.max(v / 127, -1);
      }
      out[k * n + c] = v;
    }
  }
  return out;
}

// ---------- PNG decoding (8-bit, not interlaced) ----------

export interface Image {
  w: number;
  h: number;
  rgba: Uint8Array;
}

export function decodePng(buf: Buffer): Image {
  let o = 8;
  let w = 0;
  let h = 0;
  let ctype = 0;
  const idat: Buffer[] = [];
  let palette: Buffer | null = null;
  while (o < buf.length) {
    const len = buf.readUInt32BE(o);
    const type = buf.toString('ascii', o + 4, o + 8);
    const data = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0) throw new Error('PNG: only 8-bit, non-interlaced');
      ctype = data[9]!;
    } else if (type === 'PLTE') palette = Buffer.from(data);
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  const bpp = { 2: 3, 6: 4, 3: 1, 0: 1, 4: 2 }[ctype];
  if (!bpp) throw new Error(`PNG colour type ${ctype}`);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const line = w * bpp;
  const px = new Uint8Array(line * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (line + 1)]!;
    for (let x = 0; x < line; x++) {
      const r = raw[y * (line + 1) + 1 + x]!;
      const a = x >= bpp ? px[y * line + x - bpp]! : 0;
      const b = y > 0 ? px[(y - 1) * line + x]! : 0;
      const c = x >= bpp && y > 0 ? px[(y - 1) * line + x - bpp]! : 0;
      let v = r;
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * line + x] = v & 255;
    }
  }
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    if (ctype === 3) {
      const k = px[i]! * 3;
      rgba.set([palette![k]!, palette![k + 1]!, palette![k + 2]!, 255], i * 4);
    } else if (ctype === 0) rgba.set([px[i]!, px[i]!, px[i]!, 255], i * 4);
    else if (ctype === 4) rgba.set([px[i * 2]!, px[i * 2]!, px[i * 2]!, px[i * 2 + 1]!], i * 4);
    else for (let c = 0; c < 4; c++) rgba[i * 4 + c] = c < bpp ? px[i * bpp + c]! : 255;
  }
  return { w, h, rgba };
}

export function sample(img: Image, u: number, v: number): [number, number, number] {
  const x = Math.min(img.w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * img.w)));
  const y = Math.min(img.h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * img.h)));
  const k = (y * img.w + x) * 4;
  return [img.rgba[k]!, img.rgba[k + 1]!, img.rgba[k + 2]!];
}

const imageCache = new Map<string, Image>();

/** The base-colour image of a material, decoded (cached per file), or null if it has none. */
export function materialImage(g: Gltf, material: number | undefined): Image | null {
  if (material === undefined) return null;
  const tex = g.json.materials[material]?.pbrMetallicRoughness?.baseColorTexture;
  if (!tex) return null;
  const img = g.json.images[g.json.textures[tex.index].source];
  const key = img.uri ? path.join(g.dir, decodeURIComponent(img.uri)) : `${g.dir}#${tex.index}`;
  let out = imageCache.get(key);
  if (!out) {
    let buf: Buffer;
    if (img.uri) buf = fs.readFileSync(key);
    else {
      const bv = g.json.bufferViews[img.bufferView];
      buf = Buffer.from(g.buffers[bv.buffer ?? 0]!.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength));
    }
    out = decodePng(buf);
    imageCache.set(key, out);
  }
  return out;
}

/** Material base colour factor as sRGB bytes. */
export function materialColour(g: Gltf, material: number | undefined): [number, number, number] {
  const f = material === undefined ? null : g.json.materials[material]?.pbrMetallicRoughness?.baseColorFactor;
  if (!f) return [200, 200, 200];
  return [toSrgbByte(f[0]), toSrgbByte(f[1]), toSrgbByte(f[2])];
}

function toSrgbByte(lin: number): number {
  const s = lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(lin, 1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, s)) * 255);
}

// ---------- node transforms and animation ----------

export interface Pose {
  t: THREE.Vector3[];
  r: THREE.Quaternion[];
  s: THREE.Vector3[];
}

export function restPose(g: Gltf): Pose {
  const pose: Pose = { t: [], r: [], s: [] };
  for (const n of g.json.nodes as any[]) {
    if (n.matrix) {
      const t = new THREE.Vector3();
      const r = new THREE.Quaternion();
      const s = new THREE.Vector3();
      new THREE.Matrix4().fromArray(n.matrix).decompose(t, r, s);
      pose.t.push(t);
      pose.r.push(r);
      pose.s.push(s);
    } else {
      pose.t.push(new THREE.Vector3().fromArray(n.translation ?? [0, 0, 0]));
      pose.r.push(new THREE.Quaternion().fromArray(n.rotation ?? [0, 0, 0, 1]));
      pose.s.push(new THREE.Vector3().fromArray(n.scale ?? [1, 1, 1]));
    }
  }
  return pose;
}

export function clonePose(p: Pose): Pose {
  return { t: p.t.map((v) => v.clone()), r: p.r.map((q) => q.clone()), s: p.s.map((v) => v.clone()) };
}

export function parents(g: Gltf): number[] {
  const p = new Array<number>(g.json.nodes.length).fill(-1);
  g.json.nodes.forEach((n: any, i: number) => (n.children ?? []).forEach((c: number) => (p[c] = i)));
  return p;
}

export function worldMatrices(pose: Pose, parent: number[]): THREE.Matrix4[] {
  const local = pose.t.map((t, i) => new THREE.Matrix4().compose(t, pose.r[i]!, pose.s[i]!));
  const world: (THREE.Matrix4 | null)[] = new Array(local.length).fill(null);
  const get = (i: number): THREE.Matrix4 => {
    if (world[i]) return world[i]!;
    const w = parent[i]! < 0 ? local[i]!.clone() : get(parent[i]!).clone().multiply(local[i]!);
    world[i] = w;
    return w;
  };
  return local.map((_, i) => get(i));
}

/** Clip length in seconds (the longest sampler). */
export function clipSeconds(g: Gltf, anim: any): number {
  let s = 0;
  for (const sm of anim.samplers) s = Math.max(s, g.json.accessors[sm.input].max?.[0] ?? Math.max(...accessor(g, sm.input)));
  return s;
}

/**
 * Sample one channel of `anim` (from file `g`) at `time`: rotation as a quaternion, translation
 * or scale as a vector. Accessors are cached per sampler.
 */
const samplerCache = new WeakMap<object, { times: number[]; vals: number[] }>();
export function sampleChannel(g: Gltf, anim: any, ch: any, time: number): THREE.Quaternion | THREE.Vector3 {
  const s = anim.samplers[ch.sampler];
  let c = samplerCache.get(s);
  if (!c) {
    c = { times: accessor(g, s.input), vals: accessor(g, s.output) };
    samplerCache.set(s, c);
  }
  const { times, vals } = c;
  const n = ch.target.path === 'rotation' ? 4 : 3;
  const cubic = s.interpolation === 'CUBICSPLINE';
  const at = (k: number): number[] => {
    const o = cubic ? (k * 3 + 1) * n : k * n;
    return vals.slice(o, o + n);
  };
  let k = 0;
  while (k < times.length - 1 && times[k + 1]! <= time) k++;
  const k1 = Math.min(k + 1, times.length - 1);
  const span = times[k1]! - times[k]!;
  const f = s.interpolation === 'STEP' || span <= 0 ? 0 : Math.min(1, Math.max(0, (time - times[k]!) / span));
  if (n === 4) return new THREE.Quaternion().fromArray(at(k)).slerp(new THREE.Quaternion().fromArray(at(k1)), f);
  return new THREE.Vector3().fromArray(at(k)).lerp(new THREE.Vector3().fromArray(at(k1)), f);
}

/** Apply every channel of a clip from the same file to a pose. */
export function applyClip(g: Gltf, anim: any, time: number, pose: Pose): void {
  for (const ch of anim.channels) {
    const v = sampleChannel(g, anim, ch, time);
    const node = ch.target.node;
    if (ch.target.path === 'rotation') pose.r[node]!.copy(v as THREE.Quaternion);
    else if (ch.target.path === 'translation') pose.t[node]!.copy(v as THREE.Vector3);
    else if (ch.target.path === 'scale') pose.s[node]!.copy(v as THREE.Vector3);
  }
}
