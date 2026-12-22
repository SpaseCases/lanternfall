// Villager rig: a rigged villager as the arrays of a crowd file, and the file itself. The same
// format as tools/bake/crowdFile.ts (read by src/render/crowd.ts), written without dependencies.

import fs from 'node:fs';
import { clamp, Mesh, rng, smooth, type Corner, type V3 } from './mesh.ts';
import { basketAt, buildVillager, hatchetAt, staffAt, type Look } from './villager.ts';
import { THING_NAMES, THINGS } from './kit.ts';
import { boneNames, weigh, type ClipOut, type Rest, type Weight } from './rig.ts';
import { FPS } from './skeleton.ts';

/** A corner with the two bones it follows (by index). */
export interface Skinned extends Corner { a: number; b: number; w: number }

/** Parts that something else covers at rest but that show when they move. */
const KEEP = new Set(['torso', 'leg', 'shaft', 'wraps', 'shoe', 'sleeve', 'forearm', 'palm', 'finger', 'thumb', 'undersleeve', 'skirt', 'cape', 'neck', 'nape']);

/** The villager in the rig's rest, with the things they carry, every corner on its bones. */
export function skinned(look: Look, rest: Rest, dirs = 72): Skinned[] {
  const g = rest.g;
  const k: Look = { ...look, poses: ['rest', 'rest'], headTurn: 0, tilt: 0, prop: 'none', rig: g.rows, build: { ...look.build, stoop: 0, weight: 0, shoulders: 1 } };
  const v = buildVillager(k);
  const names = boneNames(g);
  const at = new Map(names.map((n, i) => [n, i]));
  const bone = (n: string): number => { const i = at.get(n); if (i === undefined) throw new Error(`no bone ${n} in ${g.name}`); return i; };
  const basket = look.prop === 'basket';
  const on = (c: Corner, w: Weight): Skinned => ({ ...c, a: bone(w.a), b: bone(w.b), w: w.w });
  const out = bare(v.mesh.corners({ dirs, keep: KEEP })).map(slim).map((c) => on(c, weigh(c, rest, v.body, basket)));
  const thing = (n: string, make: (m: Mesh) => void): void => {
    const m = new Mesh();
    make(m);
    for (const c of m.corners({ dirs: 60 })) out.push(on(c, { a: n, b: n, w: 0 }));
  };
  thing('tool', hatchetAt);
  if (basket) thing('basket', (m) => basketAt(m, [0, 0.05, 0], rng(look.seed)));
  if (g.name === 'elder') thing('staff', staffAt);
  for (const n of THING_NAMES) thing(n, THINGS[n]);
  return out;
}

/** Thighs thin out where cloth always covers them, so a raised knee can't push them through it. */
function slim(c: Corner): Corner {
  if (c.part !== 'leg') return c;
  const k = 1 - 0.45 * smooth(0.62, 0.78, c.pos[1]), x = c.pos[0] > 0 ? 0.08 : -0.08;
  return { ...c, pos: [x + (c.pos[0] - x) * k, c.pos[1], -0.027 + (c.pos[2] + 0.027) * k] };
}

/** Leaves out the skirt that an apron always covers, so it can't poke through when the cloth moves. */
function bare(cs: Corner[]): Corner[] {
  const angle = (p: V3): number => Math.abs(Math.atan2(p[0], p[2] + 0.022));
  let half = 0, low = 9;
  for (const c of cs) if (c.part === 'apron') (half = Math.max(half, angle(c.pos))), (low = Math.min(low, c.pos[1]));
  if (!half) return cs;
  const under = (c: Corner): boolean => c.part === 'skirt' && c.pos[2] > -0.022 && angle(c.pos) < half - 0.03 && c.pos[1] > low + 0.05;
  return cs.filter((_, i) => { const t = i - (i % 3); return !(under(cs[t]!) && under(cs[t + 1]!) && under(cs[t + 2]!)); });
}

export interface Packed {
  positions: Float32Array; normals: Float32Array; colors: Uint8Array; bones: Uint8Array; weights: Uint8Array; slots: Uint8Array; index: Uint16Array;
}
const srgb = (v: number): number => Math.round(clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255);

/** Same corners joined, ready for the GPU. */
export function pack(cs: Skinned[]): Packed {
  const seen = new Map<string, number>();
  const pos: number[] = [], nor: number[] = [], col: number[] = [], bon: number[] = [], wgt: number[] = [], slt: number[] = [], idx: number[] = [];
  for (let i = 0; i < cs.length; i += 3) {
    const tri = [0, 1, 2].map((j) => {
      const c = cs[i + j]!;
      const rgb = c.c.map((v) => srgb(v) & ~1);
      let { a, b } = c;
      let w = Math.round(c.w * 255);
      if (a === b || w === 0) (b = a), (w = 0);
      const key = [...c.pos.map((v) => Math.round(v * 4000)), ...c.nor.map((v) => Math.round(v * 24)), ...rgb, a, b, w >> 1, c.slot].join();
      let n = seen.get(key);
      if (n === undefined) {
        n = seen.size;
        seen.set(key, n);
        pos.push(...c.pos);
        nor.push(...c.nor);
        col.push(...rgb);
        bon.push(a, b);
        wgt.push(255 - w, w);
        slt.push(c.slot);
      }
      return n;
    });
    if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) idx.push(...tri);
  }
  if (seen.size > 65535) throw new Error('too many vertices');
  return { positions: new Float32Array(pos), normals: new Float32Array(nor), colors: new Uint8Array(col), bones: new Uint8Array(bon), weights: new Uint8Array(wgt), slots: new Uint8Array(slt), index: new Uint16Array(idx) };
}

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
/** Float to half float bits, rounded to nearest. */
export function half(v: number): number {
  f32[0] = v;
  const x = u32[0]!;
  const s = (x >>> 16) & 0x8000;
  const e = ((x >>> 23) & 255) - 112;
  const m = x & 0x7fffff;
  if (e <= 0) {
    if (e < -10) return s;
    const q = (m | 0x800000) >> (1 - e);
    return s | ((q + 0x1000) >> 13);
  }
  return s | Math.min(0x7bff, (e << 10) + ((m + 0x1000) >> 13));
}
/** The clips' frames one after another, 12 half floats a bone. */
export function framesFile(clips: ClipOut[]): Uint8Array {
  const all = clips.flatMap((c) => c.frames.flatMap((f) => f.flat()));
  const o = new Uint16Array(all.length);
  all.forEach((v, i) => { if (!Number.isFinite(v)) throw new Error('a frame is not a number'); o[i] = half(v); });
  return new Uint8Array(o.buffer);
}
export interface ClipHead { name: string; start: number; count: number; seconds: number; speed?: number }
export function clipHeads(clips: ClipOut[]): ClipHead[] {
  let start = 0;
  return clips.map((c) => {
    const h: ClipHead = { name: c.id, start, count: c.count, seconds: c.seconds };
    if (c.speed) h.speed = Math.round(c.speed * 1000) / 1000;
    start += c.count;
    return h;
  });
}

export function writeBin(file: string, p: Packed, boneCount: number, clips: ClipHead[], frames: string): number {
  const layout: Record<string, [number, number, string]> = {};
  const list = (['positions', 'normals', 'index', 'colors', 'bones', 'weights', 'slots'] as const).map((k) => [k, p[k]] as const);
  let off = 0;
  for (const [k, a] of list) {
    off = (off + 3) & ~3;
    layout[k] = [off, a.byteLength, a.constructor.name];
    off += a.byteLength;
  }
  const head = Buffer.from(JSON.stringify({ boneCount, fps: FPS, clips, vertices: p.positions.length / 3, triangles: p.index.length / 3, layout, frames: { file: frames, type: 'half' } }));
  const hl = (head.length + 3) & ~3;
  const out = Buffer.alloc(4 + hl + off, 0x20);
  out.writeUInt32LE(hl, 0);
  head.copy(out, 4);
  for (const [k, a] of list) Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(out, 4 + hl + layout[k]![0]);
  fs.writeFileSync(file, out);
  return out.length;
}
export type { V3 };
