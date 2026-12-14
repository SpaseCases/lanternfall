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
  clips: { name: string; start: number; count: number; seconds: number }[];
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
// ---------- voxelizing (bind pose; each voxel rides one bone) ----------

export function voxelize(b: Baked): Baked {
  // Skin the bind pose with frame 0 of Idle to get a standing figure, voxelize that, then
  // map each voxel back into bind space through its bone's inverse matrix for frame 0.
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
  const cells = new Map<string, { c: [number, number, number]; bone: number; slot: number }>();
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
        const bone = b.weights[vi * 2]! >= b.weights[vi * 2 + 1]! ? b.bones[vi * 2]! : b.bones[vi * 2 + 1]!;
        cells.set(key, { c: [b.colors[vi * 3]!, b.colors[vi * 3 + 1]!, b.colors[vi * 3 + 2]!], bone, slot: b.slots?.[vi] ?? 0 });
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
  const inv = mats.map((m) => m.clone().invert());
  for (const [key, cell] of cells) {
    const [x, y, z] = key.split(',').map(Number) as [number, number, number];
    for (const [n, quad] of FACES) {
      if (cells.has(`${x + n[0]!},${y + n[1]!},${z + n[2]!}`)) continue;
      const base = pos.length / 3;
      for (const q of quad) {
        v.set((x + q[0]!) * VOXEL, (y + q[1]!) * VOXEL, (z + q[2]!) * VOXEL).applyMatrix4(inv[cell.bone]!);
        pos.push(v.x, v.y, v.z);
        const nn = new THREE.Vector3(n[0], n[1], n[2]).transformDirection(inv[cell.bone]!);
        nor.push(nn.x, nn.y, nn.z);
        col.push(...cell.c);
        slt.push(cell.slot);
        bon.push(cell.bone, cell.bone);
        wgt.push(255, 0);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return { ...b, positions: new Float32Array(pos), normals: new Float32Array(nor), colors: new Uint8Array(col), bones: new Uint8Array(bon), weights: new Uint8Array(wgt), index: new Uint32Array(idx), slots: b.slots ? new Uint8Array(slt) : undefined };
}

/**
 * Layout: u32 header length, header JSON (padded to 4 bytes), then the arrays back to back
 * at the byte offsets the header lists. Read by src/render/crowd.ts (readCrowdFile).
 */
export function writeCrowdFile(file: string, b: Baked): number {
  const arrays: [string, ArrayBufferView][] = [
    ['positions', b.positions],
    ['normals', b.normals],
    ['frames', b.frames],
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
  const header = Buffer.from(JSON.stringify({ boneCount: b.boneCount, fps: FPS, clips: b.clips, vertices: b.positions.length / 3, triangles: b.index.length / 3, layout }));
  const hlen = (header.length + 3) & ~3;
  const out = Buffer.alloc(4 + hlen + off, 0x20);
  out.writeUInt32LE(hlen, 0);
  header.copy(out, 4);
  for (const [k, a] of arrays) Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(out, 4 + hlen + layout[k]![0]);
  fs.writeFileSync(file, out);
  return out.length;
}
