// KayKit Adventurers (CC0, Kay Lousberg) route: one GLB holds mesh, rig, clips and a small
// palette texture. M3's cast; kept working behind `node tools/bake-characters.ts --kaykit`.

import path from 'node:path';
import * as THREE from 'three';
import { FPS, HEIGHT, pushMatrix, skinPositions, type Baked } from './crowdFile.ts';
import { accessor, applyClip, materialImage, parents, readGlb, restPose, sample, worldMatrices, type Gltf } from './gltf.ts';

export const KAYKIT_PACK = 'reference/packs/kaykit-adventurers/addons/kaykit_character_pack_adventures/Characters/gltf';
export const KAYKIT_CLIPS = ['Idle', 'Walking_A', 'Running_A', '1H_Melee_Attack_Chop', 'Death_A', 'Interact'] as const;

export interface KaykitBake {
  name: string;
  file: string;
  parts: string[];
}

export const KAYKIT_BAKES: KaykitBake[] = [
  { name: 'knight', file: 'Knight.glb', parts: ['Knight_ArmLeft', 'Knight_ArmRight', 'Knight_Body', 'Knight_Head', 'Knight_LegLeft', 'Knight_LegRight', 'Knight_Helmet', 'Knight_Cape', '1H_Sword', 'Round_Shield'] },
  { name: 'raider', file: 'Barbarian.glb', parts: ['Barbarian_ArmLeft', 'Barbarian_ArmRight', 'Barbarian_Body', 'Barbarian_Head', 'Barbarian_LegLeft', 'Barbarian_LegRight', 'Barbarian_Hat', 'Barbarian_Cape', '1H_Axe', 'Barbarian_Round_Shield'] },
  { name: 'villager', file: 'Rogue_Hooded.glb', parts: ['Rogue_ArmLeft', 'Rogue_ArmRight', 'Rogue_Body', 'Rogue_Head_Hooded', 'Rogue_LegLeft', 'Rogue_LegRight', 'Rogue_Cape'] },
];

export function bakeKaykit(b: KaykitBake): Baked {
  const g = readGlb(path.join(KAYKIT_PACK, b.file));
  const J = g.json;
  const parent = parents(g);
  const restWorld = worldMatrices(restPose(g), parent);
  const skin = J.skins[0];
  const joints: number[] = skin.joints;
  const ibm: THREE.Matrix4[] = [];
  const ibmRaw = accessor(g, skin.inverseBindMatrices);
  for (let j = 0; j < joints.length; j++) ibm.push(new THREE.Matrix4().fromArray(ibmRaw.slice(j * 16, j * 16 + 16)));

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
      const img = materialImage(g, prim.material)!;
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

  const frameOf = (anim: any, time: number): THREE.Matrix4[] => {
    const pose = restPose(g);
    if (anim) applyClip(g, anim, time, pose);
    const world = worldMatrices(pose, parent);
    return order.map((j) => world[joints[j]!]!.clone().multiply(ibm[j]!));
  };

  // Scale and centre: feet on y = 0, HEIGHT tall, facing +Z (KayKit already faces +Z).
  const restPos = skinPositions(pos, bones, wgt, frameOf(null, 0));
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
  for (const name of KAYKIT_CLIPS) {
    const anim = J.animations.find((a: any) => a.name === name);
    if (!anim) throw new Error(`${b.file}: no clip ${name}`);
    let seconds = 0;
    for (const s of anim.samplers) seconds = Math.max(seconds, Math.max(...accessor(g, s.input)));
    const count = Math.max(1, Math.round(seconds * FPS));
    for (let f = 0; f < count; f++) for (const m of frameOf(anim, f / FPS)) pushMatrix(frames, fix, m);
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

export type { Gltf };
