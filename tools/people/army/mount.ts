// Army look study: a man on the game's own horse (milestone 7g's `horse.bin`). The horse is only
// read, never changed: he sits where 7g seats its knight and rides the same back bone in every frame.

import fs from 'node:fs';
import path from 'node:path';
import { len, norm, toLin, type Soup, type V3 } from '../mesh.ts';

const half = (h: number): number => {
  const e = (h >> 10) & 31, f = h & 1023, s = h & 0x8000 ? -1 : 1;
  return e ? s * 2 ** (e - 15) * (1 + f / 1024) : s * 2 ** -14 * (f / 1024);
};
type M12 = number[];
/** The bone under the saddle (tools/bake/animals.ts RIDER_BAKES), found by name in the source model. */
const SADDLE = 'Torso', BACK = 0.2;

/** The horse as it stands in its file: corners, faces, and what each corner hangs on. */
export interface Rest { pos: V3[]; nor: V3[]; col: V3[]; tri: [number, number, number][]; /** Per corner: two bones by name and the first one's share. */ on: [string, string, number][]; bones: string[] }
export interface Horse { clip(name: string): { seconds: number; speed: number; count: number }; at(name: string, t: number): { soup: Soup; saddle: M12 }; /** Each bone's skin matrix (rest to posed) in frame `i` of a clip. */ mats(name: string, i: number): Map<string, M12>; rest: Rest; seat: V3; tris: number; fps: number }
let kept: Horse | undefined;
export function horse(dir = 'public/units'): Horse {
  if (kept) return kept;
  const b = fs.readFileSync(path.join(dir, 'horse.bin')), n = b.readUInt32LE(0), H = JSON.parse(b.subarray(4, 4 + n).toString());
  const get = (k: string): Buffer => b.subarray(4 + n + H.layout[k][0], 4 + n + H.layout[k][0] + H.layout[k][1]);
  const P = get('positions'), N = get('normals'), C = get('colors'), B = get('bones'), W = get('weights'), I = get('index');
  const F = fs.readFileSync(path.join(dir, H.frames.file)), nv = H.vertices as number;
  const glb = fs.readFileSync('reference/packs/quaternius-animals/Horse.glb'), g = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  // The bake keeps only the bones some vertex leans on (its two strongest), in the source's order.
  const bin = glb.subarray(28 + glb.readUInt32LE(12)), used = new Set<number>();
  const read = (id: number): number[] => {
    const a = g.accessors[id], bv = g.bufferViews[a.bufferView], q = a.componentType === 5126 ? 4 : a.componentType === 5123 ? 2 : 1, at = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), step = bv.byteStride ?? q * 4;
    return Array.from({ length: a.count * 4 }, (_, i) => { const o = at + Math.floor(i / 4) * step + (i % 4) * q; return q === 4 ? bin.readFloatLE(o) : q === 2 ? bin.readUInt16LE(o) : bin[o]!; });
  };
  for (const mesh of g.meshes) for (const pr of mesh.primitives) {
    if (pr.attributes.JOINTS_0 === undefined) continue;
    const j = read(pr.attributes.JOINTS_0), w = read(pr.attributes.WEIGHTS_0);
    for (let i = 0; i < j.length; i += 4) { const s = [0, 1, 2, 3].sort((x, y) => w[i + y]! - w[i + x]!); used.add(j[i + s[0]!]!); if (w[i + s[1]!]! > 0) used.add(j[i + s[1]!]!); }
  }
  const order = [...used].sort((x, y) => x - y), saddle = order.findIndex((j) => g.nodes[g.skins[0].joints[j]].name === SADDLE);
  if (saddle < 0 || order.length !== H.boneCount) throw new Error('horse.bin and its source do not match');
  const v3 = (q: Buffer, i: number): V3 => [q.readFloatLE(i * 12), q.readFloatLE(i * 12 + 4), q.readFloatLE(i * 12 + 8)];
  const mat = (f: number, bone: number): M12 => Array.from({ length: 12 }, (_, k) => half(F.readUInt16LE(((f * H.boneCount + bone) * 12 + k) * 2)));
  // 7g's seat: a little ahead of the back bone's middle, on the measured top of the back.
  let z = 0, zn = 0, top = -9;
  for (let i = 0; i < nv; i++) if (B[i * 2] === saddle && W[i * 2]! >= 200) (z += v3(P, i)[2], zn++);
  z = z / zn + BACK;
  for (let i = 0; i < nv; i++) { const p = v3(P, i); if (Math.abs(p[0]) < 0.1 && Math.abs(p[2] - z) < 0.12) top = Math.max(top, p[1]); }
  const clip = (name: string): { start: number; count: number; seconds: number; speed: number } => H.clips.find((c: { name: string }) => c.name === name);
  const names = order.map((j) => g.nodes[g.skins[0].joints[j]].name as string);
  const rest: Rest = {
    pos: Array.from({ length: nv }, (_, i) => v3(P, i)), nor: Array.from({ length: nv }, (_, i) => v3(N, i)), col: Array.from({ length: nv }, (_, i) => [0, 1, 2].map((k) => toLin(C[i * 3 + k]! / 255)) as V3), bones: names,
    tri: Array.from({ length: I.length / 6 }, (_, t) => [0, 1, 2].map((k) => I.readUInt16LE((t * 3 + k) * 2)) as [number, number, number]),
    on: Array.from({ length: nv }, (_, i) => [names[B[i * 2]!]!, names[B[i * 2 + 1]!]!, W[i * 2]! / 255]),
  };
  kept = {
    seat: [0, top, z], tris: I.length / 6, clip, rest, fps: H.fps,
    mats(name, i) { const c = clip(name); return new Map(names.map((b, k) => [b, mat(c.start + (i % c.count), k)])); },
    at(name, t) {
      const c = clip(name), f = c.start + (Math.floor(t * H.fps) % c.count), ms = Array.from({ length: H.boneCount }, (_, i) => mat(f, i));
      const p = new Float32Array(nv * 3), q = new Float32Array(nv * 3);
      for (let i = 0; i < nv; i++) for (let k = 0; k < 2; k++) {
        const w = W[i * 2 + k]! / 255;
        if (!w) continue;
        const m = ms[B[i * 2 + k]!]!, a = v3(P, i), d = v3(N, i);
        for (let r = 0; r < 3; r++) { p[i * 3 + r]! += w * (m[r * 4]! * a[0] + m[r * 4 + 1]! * a[1] + m[r * 4 + 2]! * a[2] + m[r * 4 + 3]!); q[i * 3 + r]! += w * (m[r * 4]! * d[0] + m[r * 4 + 1]! * d[1] + m[r * 4 + 2]! * d[2]); }
      }
      const pos: number[] = [], nor: number[] = [], col: number[] = [];
      for (let k = 0; k < I.length / 2; k++) { const i = I.readUInt16LE(k * 2); for (let r = 0; r < 3; r++) (pos.push(p[i * 3 + r]!), col.push(toLin(C[i * 3 + r]! / 255))); nor.push(...norm([q[i * 3]!, q[i * 3 + 1]!, q[i * 3 + 2]!])); }
      return { soup: { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col) }, saddle: ms[saddle]! };
    },
  };
  return kept;
}
/** Carry something placed on the horse at rest along with its back. */
export function ride(s: Soup, m: M12, by: V3): Soup {
  const k = 1 / len([m[0]!, m[4]!, m[8]!]);
  const pos = new Float32Array(s.pos.length), nor = new Float32Array(s.nor.length);
  for (let i = 0; i < pos.length; i += 3) {
    const a: V3 = [s.pos[i]! + by[0], s.pos[i + 1]! + by[1], s.pos[i + 2]! + by[2]];
    for (let r = 0; r < 3; r++) { pos[i + r] = m[r * 4]! * a[0] + m[r * 4 + 1]! * a[1] + m[r * 4 + 2]! * a[2] + m[r * 4 + 3]!; nor[i + r] = (m[r * 4]! * s.nor[i]! + m[r * 4 + 1]! * s.nor[i + 1]! + m[r * 4 + 2]! * s.nor[i + 2]!) * k; }
  }
  return { pos, nor, col: s.col };
}
