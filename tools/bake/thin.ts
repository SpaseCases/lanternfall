// 9p-b: the farm animals' light bodies for herds: `farther` (tools/people/farther.ts) run on a baked
// crowd file, so nothing is built or moved again: node tools/bake-animals.ts --only=thin. A light body
// keeps its animal's bones and frames file. An animal is many closed pieces (locks, feathers, claws):
// the smallest go first, or thousands of them would each keep their last few triangles.

import { pack, type Skinned } from '../people/crowdBin.ts';
import { farther } from '../people/farther.ts';
import { FOWL_BONES } from './farm.ts';
import type { V3 } from '../people/mesh.ts';
import { readUnit, writeUnit } from '../unitFile.ts';

/** Triangles of a light body. */
export const THIN: Record<string, number> = { chicken: 1000, pig: 900, sheep: 1300, cow: 800, bull: 800 };

type Head = { boneCount: number; fps: number; clips: unknown[]; vertices: number; triangles: number; layout: Record<string, [number, number, string]>; frames: { file: string; type: string } };
const TYPES = { Float32Array, Uint8Array, Uint16Array, Uint32Array } as const;

export function thin(from: string, to: string, want: number): string {
  const buf = readUnit(from), hl = buf.readUInt32LE(0);
  const head = JSON.parse(buf.subarray(4, 4 + hl).toString()) as Head;
  const get = (k: string): ArrayLike<number> => { const [off, n, t] = head.layout[k]!, b = buf.buffer.slice(buf.byteOffset + 4 + hl + off, buf.byteOffset + 4 + hl + off + n); return new TYPES[t as keyof typeof TYPES](b); };
  const [pos, nor, col, bon, wgt, idx] = ['positions', 'normals', 'colors', 'bones', 'weights', 'index'].map(get) as [ArrayLike<number>, ArrayLike<number>, ArrayLike<number>, ArrayLike<number>, ArrayLike<number>, ArrayLike<number>];
  // Pieces: corners at one place belong together.
  const at = new Map<string, number>(), up: number[] = [], own: number[] = [];
  const root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  for (let v = 0; v < pos.length / 3; v++) {
    const k = [0, 1, 2].map((a) => Math.round(pos[v * 3 + a]! * 3000)).join();
    let n = at.get(k);
    if (n === undefined) at.set(k, (n = up.length)), up.push(n);
    own.push(n);
  }
  for (let i = 0; i < idx.length; i += 3) for (const j of [1, 2]) up[root(own[idx[i + j]!]!)] = root(own[idx[i]!]!);
  const box = new Map<number, number[]>();
  for (let v = 0; v < own.length; v++) {
    const r = root(own[v]!), b = box.get(r) ?? [9, 9, 9, -9, -9, -9];
    for (let a = 0; a < 3; a++) (b[a] = Math.min(b[a]!, pos[v * 3 + a]!)), (b[a + 3] = Math.max(b[a + 3]!, pos[v * 3 + a]!));
    box.set(r, b);
  }
  const size = (r: number): number => { const b = box.get(r)!; return Math.hypot(b[3]! - b[0]!, b[4]! - b[1]!, b[5]! - b[2]!); };
  // A bird's outline is its head, tail and feet; the feathers lying on its body and wings hardly show.
  const bird = head.boneCount === FOWL_BONES.length, lies = (bone: number): boolean => /^(body|neck|wing)/.test(FOWL_BONES[bone]!);
  const worth = new Map([...box.keys()].map((r) => [r, size(r)]));
  if (bird) for (let v = 0, done = new Set<number>(); v < own.length; v++) { const r = root(own[v]!); if (!done.has(r)) done.add(r), lies(bon[v * 2]!) || worth.set(r, worth.get(r)! * 3); }
  const pieces = [...box.keys()].sort((a, b) => worth.get(b)! - worth.get(a)!), skin = [...box.keys()].reduce((a, b) => (size(b) > size(a) ? b : a));
  const keep = new Set(pieces.slice(0, Math.max(12, Math.round(want / 14))));
  const linear = (c: number): number => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const three = (a: ArrayLike<number>, v: number): V3 => [a[v * 3]!, a[v * 3 + 1]!, a[v * 3 + 2]!];
  const cs: Skinned[] = [];
  for (let i = 0; i < idx.length; i += 3) {
    if (!keep.has(root(own[idx[i]!]!))) continue;
    for (let j = 0; j < 3; j++) {
      const v = idx[i + j]!;
      cs.push({ part: root(own[v]!) === skin ? 'hide' : 'face', slot: 0, pos: three(pos, v), nor: three(nor, v), c: three(col, v).map(linear) as V3, a: bon[v * 2]!, b: bon[v * 2 + 1]!, w: wgt[v * 2 + 1]! / 255 });
    }
  }
  const p = pack(farther(cs, want));
  const layout: Head['layout'] = {}, list = (['positions', 'normals', 'index', 'colors', 'bones', 'weights'] as const).map((k) => [k, p[k]] as const);
  let off = 0;
  for (const [k, a] of list) (off = (off + 3) & ~3), (layout[k] = [off, a.byteLength, a.constructor.name]), (off += a.byteLength);
  const text = Buffer.from(JSON.stringify({ ...head, vertices: p.positions.length / 3, triangles: p.index.length / 3, layout })), tl = (text.length + 3) & ~3;
  const out = Buffer.alloc(4 + tl + off, 0x20);
  out.writeUInt32LE(tl, 0);
  text.copy(out, 4);
  for (const [k, a] of list) Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(out, 4 + tl + layout[k]![0]);
  writeUnit(to, out);
  return `${head.triangles} -> ${p.index.length / 3} triangles (${pieces.length} pieces, ${keep.size} kept), ${(out.length / 1024).toFixed(0)} KB`;
}
