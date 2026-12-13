// Bakes KayKit Adventurers characters (CC0, Kay Lousberg) into Lanternfall's crowd format:
// one merged geometry with vertex colours (sampled from the pack's palette texture),
// two bone influences per vertex, and a bone-matrix texture holding every frame of
// the chosen clips. The renderer skins it on the GPU per instance (src/render/crowd.ts).
//
//   node tools/bake-characters.ts            (needs reference/packs/kaykit-adventurers, gitignored)
//
// Output: public/units/<name>.bin (see writeCrowdFile for the layout), and with --voxel
// a second, voxelized copy <name>-voxel.bin that rides the same bones.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';

const PACK = 'reference/packs/kaykit-adventurers/addons/kaykit_character_pack_adventures/Characters/gltf';
const OUT = 'public/units';
const FPS = 30;
/** Clips every crowd character gets, in this order (the renderer indexes them). */
export const CLIPS = ['Idle', 'Walking_A', 'Running_A', '1H_Melee_Attack_Chop', 'Death_A', 'Interact'] as const;
/** Height the baked character is scaled to, metres. */
const HEIGHT = 1.8;
const VOXEL = 0.09;

interface Bake {
  name: string;
  file: string;
  parts: string[];
}

const BAKES: Bake[] = [
  { name: 'knight', file: 'Knight.glb', parts: ['Knight_ArmLeft', 'Knight_ArmRight', 'Knight_Body', 'Knight_Head', 'Knight_LegLeft', 'Knight_LegRight', 'Knight_Helmet', 'Knight_Cape', '1H_Sword', 'Round_Shield'] },
  { name: 'barbarian', file: 'Barbarian.glb', parts: ['Barbarian_ArmLeft', 'Barbarian_ArmRight', 'Barbarian_Body', 'Barbarian_Head', 'Barbarian_LegLeft', 'Barbarian_LegRight', 'Barbarian_Hat', 'Barbarian_Cape', '1H_Axe', 'Barbarian_Round_Shield'] },
  { name: 'villager', file: 'Rogue_Hooded.glb', parts: ['Rogue_ArmLeft', 'Rogue_ArmRight', 'Rogue_Body', 'Rogue_Head_Hooded', 'Rogue_LegLeft', 'Rogue_LegRight', 'Rogue_Cape'] },
];

// ---------- GLB reading ----------

interface Gltf {
  json: any;
  bin: Buffer;
}

function readGlb(file: string): Gltf {
  const buf = fs.readFileSync(file);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binStart);
  return { json, bin: buf.subarray(binStart + 8, binStart + 8 + binLen) };
}

const COMPS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function accessor(g: Gltf, i: number): number[] {
  const a = g.json.accessors[i];
  const bv = g.json.bufferViews[a.bufferView];
  const n = COMPS[a.type]!;
  const size = { 5126: 4, 5123: 2, 5121: 1, 5125: 4, 5122: 2, 5120: 1 }[a.componentType as number]!;
  const stride = bv.byteStride ?? n * size;
  const base = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out: number[] = [];
  for (let k = 0; k < a.count; k++) {
    for (let c = 0; c < n; c++) {
      const o = base + k * stride + c * size;
      let v: number;
      switch (a.componentType) {
        case 5126: v = g.bin.readFloatLE(o); break;
        case 5123: v = g.bin.readUInt16LE(o); if (a.normalized) v /= 65535; break;
        case 5121: v = g.bin.readUInt8(o); if (a.normalized) v /= 255; break;
        case 5125: v = g.bin.readUInt32LE(o); break;
        case 5122: v = g.bin.readInt16LE(o); if (a.normalized) v = Math.max(v / 32767, -1); break;
        default: v = g.bin.readInt8(o); if (a.normalized) v = Math.max(v / 127, -1);
      }
      out.push(v);
    }
  }
  return out;
}

// ---------- PNG decoding (8-bit RGB/RGBA, not interlaced: what the pack ships) ----------

interface Image {
  w: number;
  h: number;
  rgba: Uint8Array;
}

function decodePng(buf: Buffer): Image {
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

function sample(img: Image, u: number, v: number): [number, number, number] {
  const x = Math.min(img.w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * img.w)));
  const y = Math.min(img.h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * img.h)));
  const k = (y * img.w + x) * 4;
  return [img.rgba[k]!, img.rgba[k + 1]!, img.rgba[k + 2]!];
}

// ---------- node transforms and animation ----------

interface Pose {
  t: THREE.Vector3[];
  r: THREE.Quaternion[];
  s: THREE.Vector3[];
}

function restPose(g: Gltf): Pose {
  const nodes = g.json.nodes as any[];
  const pose: Pose = { t: [], r: [], s: [] };
  for (const n of nodes) {
    if (n.matrix) {
      const m = new THREE.Matrix4().fromArray(n.matrix);
      const t = new THREE.Vector3();
      const r = new THREE.Quaternion();
      const s = new THREE.Vector3();
      m.decompose(t, r, s);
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

function parents(g: Gltf): number[] {
  const p = new Array<number>(g.json.nodes.length).fill(-1);
  g.json.nodes.forEach((n: any, i: number) => (n.children ?? []).forEach((c: number) => (p[c] = i)));
  return p;
}

function worldMatrices(pose: Pose, parent: number[]): THREE.Matrix4[] {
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

function applyClip(g: Gltf, anim: any, time: number, pose: Pose): void {
  for (const ch of anim.channels) {
    const s = anim.samplers[ch.sampler];
    const times = accessor(g, s.input);
    const vals = accessor(g, s.output);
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
    const node = ch.target.node;
    if (ch.target.path === 'rotation') {
      const a = new THREE.Quaternion().fromArray(at(k));
      const b = new THREE.Quaternion().fromArray(at(k1));
      pose.r[node]!.copy(a.slerp(b, f));
    } else if (ch.target.path === 'translation' || ch.target.path === 'scale') {
      const a = new THREE.Vector3().fromArray(at(k));
      const b = new THREE.Vector3().fromArray(at(k1));
      (ch.target.path === 'translation' ? pose.t : pose.s)[node]!.copy(a.lerp(b, f));
    }
  }
}

// ---------- baking ----------

export interface Baked {
  positions: Float32Array;
  normals: Float32Array;
  colors: Uint8Array;
  bones: Uint8Array;
  weights: Uint8Array;
  index: Uint32Array;
  /** Bone matrices, 12 floats (3 rows of a 3×4) per bone per frame, frames of all clips in order. */
  frames: Float32Array;
  boneCount: number;
  clips: { name: string; start: number; count: number; seconds: number }[];
}

function bake(b: Bake): Baked {
  const g = readGlb(path.join(PACK, b.file));
  const J = g.json;
  const parent = parents(g);
  const rest = restPose(g);
  const restWorld = worldMatrices(rest, parent);
  const skin = J.skins[0];
  const joints: number[] = skin.joints;
  const ibm: THREE.Matrix4[] = [];
  const ibmRaw = accessor(g, skin.inverseBindMatrices);
  for (let j = 0; j < joints.length; j++) ibm.push(new THREE.Matrix4().fromArray(ibmRaw.slice(j * 16, j * 16 + 16)));

  const img = decodePng(Buffer.from(g.bin.subarray(J.bufferViews[J.images[0].bufferView].byteOffset ?? 0, (J.bufferViews[J.images[0].bufferView].byteOffset ?? 0) + J.bufferViews[J.images[0].bufferView].byteLength)));

  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const bon: number[] = [];
  const wgt: number[] = [];
  const idx: number[] = [];
  const usedJoints = new Set<number>();

  for (const partName of b.parts) {
    const ni = J.nodes.findIndex((n: any) => n.name === partName);
    if (ni < 0) throw new Error(`${b.file}: no node ${partName}`);
    const node = J.nodes[ni];
    const mesh = J.meshes[node.mesh];
    // A rigid part rides the nearest ancestor that is a joint.
    let rigidJoint = -1;
    let toBind = new THREE.Matrix4();
    if (node.skin === undefined) {
      let a = parent[ni]!;
      while (a >= 0 && !joints.includes(a)) a = parent[a]!;
      if (a < 0) throw new Error(`${partName}: rigid part with no joint ancestor`);
      rigidJoint = joints.indexOf(a);
      // Bind-space position: inv(IBM) · inv(jointRestWorld) · nodeRestWorld · v.
      toBind = ibm[rigidJoint]!.clone().invert().multiply(restWorld[a]!.clone().invert()).multiply(restWorld[ni]!);
    }
    const nMat = new THREE.Matrix3().getNormalMatrix(toBind);
    for (const prim of mesh.primitives) {
      const base = pos.length / 3;
      const P = accessor(g, prim.attributes.POSITION);
      const N = accessor(g, prim.attributes.NORMAL);
      const UV = accessor(g, prim.attributes.TEXCOORD_0);
      const JN = node.skin === undefined ? null : accessor(g, prim.attributes.JOINTS_0);
      const WT = node.skin === undefined ? null : accessor(g, prim.attributes.WEIGHTS_0);
      const v = new THREE.Vector3();
      const nv = new THREE.Vector3();
      for (let k = 0; k < P.length / 3; k++) {
        v.set(P[k * 3]!, P[k * 3 + 1]!, P[k * 3 + 2]!).applyMatrix4(toBind);
        nv.set(N[k * 3]!, N[k * 3 + 1]!, N[k * 3 + 2]!).applyMatrix3(nMat).normalize();
        pos.push(v.x, v.y, v.z);
        nor.push(nv.x, nv.y, nv.z);
        col.push(...sample(img, UV[k * 2]!, UV[k * 2 + 1]!));
        if (!JN) {
          bon.push(rigidJoint, rigidJoint);
          wgt.push(255, 0);
          usedJoints.add(rigidJoint);
        } else {
          // Top two influences, renormalized.
          const inf = [0, 1, 2, 3].map((c) => [JN[k * 4 + c]!, WT![k * 4 + c]!] as [number, number]).sort((x, y) => y[1] - x[1]);
          const sum = inf[0]![1] + inf[1]![1] || 1;
          const w0 = Math.round((inf[0]![1] / sum) * 255);
          bon.push(inf[0]![0], inf[1]![1] > 0 ? inf[1]![0] : inf[0]![0]);
          wgt.push(w0, 255 - w0);
          usedJoints.add(inf[0]![0]);
          if (inf[1]![1] > 0) usedJoints.add(inf[1]![0]);
        }
      }
      const I = prim.indices != null ? accessor(g, prim.indices) : [...Array(P.length / 3).keys()];
      for (const i of I) idx.push(base + i);
    }
  }

  // Compact the bone list to joints actually used.
  const order = [...usedJoints].sort((a, b) => a - b);
  const remap = new Map(order.map((j, i) => [j, i]));
  const bones = new Uint8Array(bon.map((j) => remap.get(j)!));

  // Scale and centre: feet on y = 0, HEIGHT tall, facing +Z (KayKit already faces +Z).
  const restFrame = boneFrame(g, null, 0, parent, joints, ibm, order);
  const restPos = skinPositions(pos, bon, wgt, restFrame, remap);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 1; i < restPos.length; i += 3) {
    minY = Math.min(minY, restPos[i]!);
    maxY = Math.max(maxY, restPos[i]!);
  }
  const scale = HEIGHT / (maxY - minY);
  const fix = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(new THREE.Matrix4().makeTranslation(0, -minY, 0));

  const clips: Baked['clips'] = [];
  const frames: number[] = [];
  let start = 0;
  for (const name of CLIPS) {
    const anim = J.animations.find((a: any) => a.name === name);
    if (!anim) throw new Error(`${b.file}: no clip ${name}`);
    let seconds = 0;
    for (const s of anim.samplers) seconds = Math.max(seconds, Math.max(...accessor(g, s.input)));
    const count = Math.max(1, Math.round(seconds * FPS));
    for (let f = 0; f < count; f++) {
      const mats = boneFrame(g, anim, f / FPS, parent, joints, ibm, order);
      for (const m of mats) {
        const e = fix.clone().multiply(m).elements; // column-major
        frames.push(e[0]!, e[4]!, e[8]!, e[12]!, e[1]!, e[5]!, e[9]!, e[13]!, e[2]!, e[6]!, e[10]!, e[14]!);
      }
    }
    clips.push({ name, start, count, seconds });
    start += count;
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(nor),
    colors: new Uint8Array(col),
    bones,
    weights: new Uint8Array(wgt),
    index: new Uint32Array(idx),
    frames: new Float32Array(frames),
    boneCount: order.length,
    clips,
  };
}

function boneFrame(g: Gltf, anim: any, time: number, parent: number[], joints: number[], ibm: THREE.Matrix4[], order: number[]): THREE.Matrix4[] {
  const pose = restPose(g);
  if (anim) applyClip(g, anim, time, pose);
  const world = worldMatrices(pose, parent);
  return order.map((j) => world[joints[j]!]!.clone().multiply(ibm[j]!));
}

function skinPositions(pos: number[], bon: number[], wgt: number[], mats: THREE.Matrix4[], remap: Map<number, number>): number[] {
  const out: number[] = [];
  const v = new THREE.Vector3();
  const a = new THREE.Vector3();
  for (let i = 0; i < pos.length / 3; i++) {
    a.set(0, 0, 0);
    for (let c = 0; c < 2; c++) {
      const w = wgt[i * 2 + c]! / 255;
      if (w === 0) continue;
      v.set(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!).applyMatrix4(mats[remap.get(bon[i * 2 + c]!)!]!);
      a.addScaledVector(v, w);
    }
    out.push(a.x, a.y, a.z);
  }
  return out;
}

// ---------- voxelizing (bind pose; each voxel rides one bone) ----------

function voxelize(b: Baked): Baked {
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
  const cells = new Map<string, { c: [number, number, number]; bone: number }>();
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
        cells.set(key, { c: [b.colors[vi * 3]!, b.colors[vi * 3 + 1]!, b.colors[vi * 3 + 2]!], bone });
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
        bon.push(cell.bone, cell.bone);
        wgt.push(255, 0);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return { ...b, positions: new Float32Array(pos), normals: new Float32Array(nor), colors: new Uint8Array(col), bones: new Uint8Array(bon), weights: new Uint8Array(wgt), index: new Uint32Array(idx) };
}

// ---------- output ----------

/**
 * Layout: u32 header length, header JSON (padded to 4 bytes), then the arrays back to back
 * at the byte offsets the header lists. Read by src/render/crowd.ts (readCrowdFile).
 */
function writeCrowdFile(file: string, b: Baked): number {
  const arrays: [string, ArrayBufferView][] = [
    ['positions', b.positions],
    ['normals', b.normals],
    ['frames', b.frames],
    ['index', b.positions.length / 3 < 65536 ? new Uint16Array(b.index) : b.index],
    ['colors', b.colors],
    ['bones', b.bones],
    ['weights', b.weights],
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

const voxelToo = true;
fs.mkdirSync(OUT, { recursive: true });
for (const b of BAKES) {
  const baked = bake(b);
  const size = writeCrowdFile(path.join(OUT, `${b.name}.bin`), baked);
  let line = `${b.name.padEnd(10)} ${baked.positions.length / 3} verts, ${baked.index.length / 3} tris, ${baked.boneCount} bones, ${baked.frames.length / 12 / baked.boneCount} frames, ${(size / 1024).toFixed(0)} KB`;
  if (voxelToo) {
    const vox = voxelize(baked);
    const vs = writeCrowdFile(path.join(OUT, `${b.name}-voxel.bin`), vox);
    line += ` | voxel ${vox.index.length / 3} tris, ${(vs / 1024).toFixed(0)} KB`;
  }
  console.log(line);
}
