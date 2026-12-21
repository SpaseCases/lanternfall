// The crowd file format and the voxelizer, shared by every character source.
// Layout of a crowd file: see writeCrowdFile. Read by src/render/crowd.ts (readCrowdFile).

import fs from 'node:fs';
import * as THREE from 'three';

export const FPS = 30;
/** Height the baked character is scaled to, metres. */
export const HEIGHT = 1.8;
export const VOXEL = 0.09;

export interface Baked {
  positions: Float32Array;
  normals: Float32Array;
  colors: Uint8Array;
  bones: Uint8Array;
  weights: Uint8Array;
  index: Uint32Array;
  /** 4b part 2: tint slot per vertex (0 = keep the vertex colour), when any piece is tinted. */
  slots?: Uint8Array;
  /** Bone matrices, 12 floats (3 rows of a 3×4) per bone per frame, frames of all clips in order. */
  frames: Float32Array;
  boneCount: number;
  /** 7g: clip speed (m/s at rate 1) for animals; people's speeds live in motion.ts. */
  clips: { name: string; start: number; count: number; seconds: number; speed?: number }[];
  /** 7g: frames per second (default FPS); animals bake at 60 so a gallop stride has enough frames. */
  fps?: number;
}

/** Push one bone matrix (after `fix`) as three rows of a 3×4. */
export function pushMatrix(frames: number[], fix: THREE.Matrix4, m: THREE.Matrix4): void {
  const e = fix.clone().multiply(m).elements; // column-major
  frames.push(e[0]!, e[4]!, e[8]!, e[12]!, e[1]!, e[5]!, e[9]!, e[13]!, e[2]!, e[6]!, e[10]!, e[14]!);
}

export function skinPositions(pos: ArrayLike<number>, bon: ArrayLike<number>, wgt: ArrayLike<number>, mats: THREE.Matrix4[]): number[] {
  const out: number[] = [];
  const v = new THREE.Vector3();
  const a = new THREE.Vector3();
  for (let i = 0; i < pos.length / 3; i++) {
    a.set(0, 0, 0);
    for (let c = 0; c < 2; c++) {
      const w = wgt[i * 2 + c]! / 255;
      if (w === 0) continue;
      v.set(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!).applyMatrix4(mats[bon[i * 2 + c]!]!);
      a.addScaledVector(v, w);
    }
    out.push(a.x, a.y, a.z);
  }
  return out;
}
// ---------- voxelizing (bind pose; each cube corner blends the influences round it) ----------
// 4c (owner: "too voxeled"): the character bake no longer calls this; the voxel look draws the
// low-poly people. Kept for later use.

export function voxelize(b: Baked): Baked {
  // Skin the bind pose with frame 0 of Idle to get a standing figure, voxelize that, then
  // map each cube corner back into bind space through its blended inverse matrix for frame 0.
  const mats: THREE.Matrix4[] = [];
  for (let k = 0; k < b.boneCount; k++) {
    const f = b.frames.subarray(k * 12, k * 12 + 12);
    mats.push(new THREE.Matrix4().set(f[0]!, f[1]!, f[2]!, f[3]!, f[4]!, f[5]!, f[6]!, f[7]!, f[8]!, f[9]!, f[10]!, f[11]!, 0, 0, 0, 1));
  }
  const nv = b.positions.length / 3;
  const world = new Float32Array(nv * 3);
  const v = new THREE.Vector3();
  const acc = new THREE.Vector3();
  for (let i = 0; i < nv; i++) {
    acc.set(0, 0, 0);
    for (let c = 0; c < 2; c++) {
      const w = b.weights[i * 2 + c]! / 255;
      if (!w) continue;
      v.fromArray(b.positions, i * 3).applyMatrix4(mats[b.bones[i * 2 + c]!]!);
      acc.addScaledVector(v, w);
    }
    acc.toArray(world, i * 3);
  }
  // Surface-sample every triangle densely; each voxel keeps the colour and bone of its first sample.
  // 4b: a voxel sampled from blended cloth (a dress, a skirt) keeps its two bone influences, and
  // each of its corners blends the influences of the cloth voxels round it, so those cubes share
  // their corners and the cloth bends as one surface instead of splitting apart. Every other voxel
  // rides its sample's main bone rigidly, as before (no shear on helms, armour or weapons).
  const cells = new Map<string, { c: [number, number, number]; b0: number; b1: number; w0: number; slot: number }>();
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const C = new THREE.Vector3();
  const P = new THREE.Vector3();
  for (let t = 0; t < b.index.length; t += 3) {
    const [i0, i1, i2] = [b.index[t]!, b.index[t + 1]!, b.index[t + 2]!];
    A.fromArray(world, i0 * 3);
    B.fromArray(world, i1 * 3);
    C.fromArray(world, i2 * 3);
    const len = Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A));
    const steps = Math.max(1, Math.ceil(len / (VOXEL * 0.35)));
    for (let u = 0; u <= steps; u++) {
      for (let w = 0; w <= steps - u; w++) {
        const a = u / steps;
        const bb = w / steps;
        P.copy(A).multiplyScalar(1 - a - bb).addScaledVector(B, a).addScaledVector(C, bb);
        const key = `${Math.floor(P.x / VOXEL)},${Math.floor(P.y / VOXEL)},${Math.floor(P.z / VOXEL)}`;
        if (cells.has(key)) continue;
        const vi = a > 0.5 ? i1 : bb > 0.5 ? i2 : i0;
        cells.set(key, { c: [b.colors[vi * 3]!, b.colors[vi * 3 + 1]!, b.colors[vi * 3 + 2]!], b0: b.bones[vi * 2]!, b1: b.bones[vi * 2 + 1]!, w0: b.weights[vi * 2]! / 255, slot: b.slots?.[vi] ?? 0 });
      }
    }
  }
  // Emit exposed faces (a cube face is skipped when its neighbour is filled).
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const bon: number[] = [];
  const wgt: number[] = [];
  const idx: number[] = [];
  const slt: number[] = [];
  const FACES: [number[], number[][]][] = [
    [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
    [[-1, 0, 0], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
    [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
    [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
    [[0, 0, 1], [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]],
    [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
  ];
  // Corner influences of cloth voxels: the sum over the cloth voxels touching the corner, top two kept.
  const sums = new Map<string, Map<number, number>>();
  for (const [key, cell] of cells) {
    const [x, y, z] = key.split(',').map(Number) as [number, number, number];
    for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) {
      const ck = `${x + dx},${y + dy},${z + dz}`;
      let m = sums.get(ck);
      if (!m) sums.set(ck, (m = new Map()));
      if (cell.w0 >= 0.98 || cell.w0 <= 0.02) continue;
      m.set(cell.b0, (m.get(cell.b0) ?? 0) + cell.w0);
      m.set(cell.b1, (m.get(cell.b1) ?? 0) + 1 - cell.w0);
    }
  }
  const corners = new Map<string, { b: [number, number]; w: [number, number]; inv: THREE.Matrix4 }>();
  const inv = mats.map((m) => m.clone().invert());
  const rigid = (bone: number) => ({ b: [bone, bone] as [number, number], w: [255, 0] as [number, number], inv: inv[bone]! });
  const corner = (ck: string) => {
    const hit = corners.get(ck);
    if (hit) return hit;
    const top = [...sums.get(ck)!].sort((p, q) => q[1] - p[1] || p[0] - q[0]);
    const [a, wa0] = top[0]!;
    const [bb, wb0] = top[1] ?? [a, 0];
    const wa = Math.round((255 * wa0) / (wa0 + wb0));
    const blend = new THREE.Matrix4();
    const ea = mats[a]!.elements;
    const eb = mats[bb]!.elements;
    for (let k = 0; k < 16; k++) blend.elements[k] = (ea[k]! * wa + eb[k]! * (255 - wa)) / 255;
    const c = { b: [a, bb] as [number, number], w: [wa, 255 - wa] as [number, number], inv: blend.invert() };
    corners.set(ck, c);
    return c;
  };
  for (const [key, cell] of cells) {
    const [x, y, z] = key.split(',').map(Number) as [number, number, number];
    const soft = cell.w0 > 0.02 && cell.w0 < 0.98;
    const own = rigid(cell.w0 >= 0.5 ? cell.b0 : cell.b1);
    for (const [n, quad] of FACES) {
      if (cells.has(`${x + n[0]!},${y + n[1]!},${z + n[2]!}`)) continue;
      const base = pos.length / 3;
      for (const q of quad) {
        const cn = soft ? corner(`${x + q[0]!},${y + q[1]!},${z + q[2]!}`) : own;
        v.set((x + q[0]!) * VOXEL, (y + q[1]!) * VOXEL, (z + q[2]!) * VOXEL).applyMatrix4(cn.inv);
        pos.push(v.x, v.y, v.z);
        const nn = new THREE.Vector3(n[0], n[1], n[2]).transformDirection(cn.inv);
        nor.push(nn.x, nn.y, nn.z);
        col.push(...cell.c);
        slt.push(cell.slot);
        bon.push(cn.b[0], cn.b[1]);
        wgt.push(cn.w[0], cn.w[1]);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return { ...b, positions: new Float32Array(pos), normals: new Float32Array(nor), colors: new Uint8Array(col), bones: new Uint8Array(bon), weights: new Uint8Array(wgt), index: new Uint32Array(idx), slots: b.slots ? new Uint8Array(slt) : undefined };
}

/**
 * 4c: the bone frames go in a file of their own, shared by every character whose frames are the
 * same bytes (raw RGBA texels, no header): Float16 bits (`half`) or Float32. Each character's crowd
 * file names its frames file in the header. Returns the bytes to write.
 */
export function framesBytes(frames: Float32Array, half: boolean): Uint8Array {
  if (!half) return new Uint8Array(frames.buffer, frames.byteOffset, frames.byteLength);
  const out = new Uint16Array(frames.length);
  for (let i = 0; i < frames.length; i++) out[i] = THREE.DataUtils.toHalfFloat(frames[i]!);
  return new Uint8Array(out.buffer);
}

/** The Float16 frames read back as numbers (for the bake's half check). */
export function halfRoundTrip(frames: Float32Array): Float32Array {
  const out = new Float32Array(frames.length);
  for (let i = 0; i < frames.length; i++) out[i] = THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(frames[i]!));
  return out;
}

/** Where a crowd file's bone frames live when they aren't inside it (4c). */
export interface FramesRef {
  /** File name next to the crowd file, e.g. frames-0123456789.bin. */
  file: string;
  /** 'half': Float16 bits; 'float': Float32. */
  type: 'half' | 'float';
}

/**
 * Layout: u32 header length, header JSON (padded to 4 bytes), then the arrays back to back
 * at the byte offsets the header lists. Read by src/render/crowd.ts (readCrowdFile).
 * With `frames` (4c), the bone frames aren't stored here: the header's `frames` names the shared
 * frames file (see framesBytes) and the layout has no 'frames' entry.
 */
export function writeCrowdFile(file: string, b: Baked, frames?: FramesRef): number {
  const arrays: [string, ArrayBufferView][] = [
    ['positions', b.positions],
    ['normals', b.normals],
    ...(frames ? [] : ([['frames', b.frames]] as [string, ArrayBufferView][])),
    ['index', b.positions.length / 3 < 65536 ? new Uint16Array(b.index) : b.index],
    ['colors', b.colors],
    ['bones', b.bones],
    ['weights', b.weights],
    ...(b.slots ? ([['slots', b.slots]] as [string, ArrayBufferView][]) : []),
  ];
  const layout: Record<string, [number, number, string]> = {};
  let off = 0;
  for (const [k, a] of arrays) {
    off = (off + 3) & ~3;
    layout[k] = [off, a.byteLength, a.constructor.name];
    off += a.byteLength;
  }
  const header = Buffer.from(JSON.stringify({ boneCount: b.boneCount, fps: b.fps ?? FPS, clips: b.clips, vertices: b.positions.length / 3, triangles: b.index.length / 3, layout, ...(frames ? { frames } : {}) }));
  const hlen = (header.length + 3) & ~3;
  const out = Buffer.alloc(4 + hlen + off, 0x20);
  out.writeUInt32LE(hlen, 0);
  header.copy(out, 4);
  for (const [k, a] of arrays) Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(out, 4 + hlen + layout[k]![0]);
  fs.writeFileSync(file, out);
  return out.length;
}
