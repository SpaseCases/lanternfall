// Quaternius route (all CC0): Modular Character Outfits - Fantasy parts on the Universal Base
// Characters skeleton, a head cut from the base body, clips from the Universal Animation
// Library retargeted by bone name, and code-built gear (tools/bake/gear.ts) on the hand,
// forearm and head bones. Every part is welded and simplified (meshoptimizer) to fit the
// ~5,000-triangle budget, and recoloured by material class (cloth, leather, metal).

import path from 'node:path';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { FPS, HEIGHT, pushMatrix, type Baked } from './crowdFile.ts';
import { accessor, clipSeconds, materialImage, parents, readGltf, restPose, sample, sampleChannel, worldMatrices, type Gltf } from './gltf.ts';
import { buildGear, HANDLE_R, moveGear, torchGrip, torchTip, type BodyFrame, type GearSpec } from './gear.ts';
import { crowdPlace } from '../../src/data/sockets.ts';
import { buildGeneralBody } from './generalBody.ts';
import { buildCastBody, type CastBody } from './castBodies.ts';

// The two source files today's bake reads are committed in reference/quaternius/ (CC0, licences
// beside them), so any checkout can bake. The full packs (reference/packs/, gitignored) are only
// needed for the older routes below (base body, hair, other outfits).
const UAL = 'reference/quaternius/UAL1_Standard.glb';
/** Male_Ranger: only its skeleton and bind pose are used now (every cast body is built in code). */
export const RANGER_SKELETON = 'reference/quaternius/Male_Ranger.gltf';
const Q = 'reference/packs/quaternius';
export const BASE_MALE = `${Q}/base/Universal Base Characters[Standard]/Base Characters/Godot - UE/Superhero_Male_FullBody.gltf`;
export const outfit = (n: string): string => `${Q}/outfits/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits/${n}.gltf`;
export const hair = (n: string): string => `${Q}/base/Universal Base Characters[Standard]/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/${n}.gltf`;

/** UAL clips for the crowd's six slots: idle, walk, run, chop, death, interact. */
export const Q_CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sword_Attack', 'Death01', 'Interact'] as const;
/** The six slots in order (src/render/crowd.ts CLIP). */
export const SLOTS = ['idle', 'walk', 'run', 'chop', 'death', 'interact'] as const;
export type Slot = (typeof SLOTS)[number];

type RGB = [number, number, number];
type Ramp = [RGB, RGB];
export type Cls = 'cloth' | 'leather' | 'metal' | 'other';
export type Paint =
  | { mode: 'keep'; scale?: number }
  | { mode: 'classes'; map: Partial<Record<Cls, Ramp>> }
  | { mode: 'all'; ramp: Ramp };

export interface PartSpec {
  file: string;
  node: string;
  /** Triangle target after simplifying. */
  tris: number;
  paint: Paint;
  /** Keep only triangles whose vertices all ride these (collapsed) bones, to cut a head or bare forearms out of a full body. */
  keepBones?: string[];
}

export interface QuaterniusBake {
  name: string;
  /** File whose skeleton and bind pose everything is expressed in. */
  skeleton: string;
  parts: PartSpec[];
  gear: GearSpec[];
  /** 'torch': the left arm is pinned in a raised torch-carrying pose over every clip (M3c). */
  pinArm?: 'torch';
  /** M4: a body built in code on the skeleton instead of downloaded parts (tools/bake/generalBody.ts);
   *  4b part 2: the crowd cast's code-built bodies (tools/bake/castBodies.ts). */
  body?: 'general' | CastBody;
  /** 4b part 2: in idle, walk and run the right wrist turns the held weapon to point this many degrees below level, forward (and a little out) from the chest's heading. */
  carryAim?: number;
  /** 4b part 2: degrees the back bends forward at spine_02 in every clip but death (the old man). */
  stoop?: number;
  /** With body 'general': a quiver on the back (the bow variant). */
  quiver?: boolean;
  /** 4b: the UAL clip whose finger pose each hand keeps (the fingers ride the hand bone, so one
   *  pose for every clip). Default: a closed fist (Sword_Idle's right hand) for a hand holding gear,
   *  Idle_Torch_Loop's left fist for a left hand holding something, Idle_Loop's relaxed hand otherwise. */
  hands?: { l?: string; r?: string };
  /** 7g: in idle, legs turned from a chair seat to astride a horse: thighs `hip`° down and `spread`°
   *  out, knees opened `knee`°, lower legs turned `hug`° back in (world-space turns about the hip and knee). */
  astride?: { hip: number; spread: number; knee: number; hug?: number };
  /** 4b: a UAL clip per slot where it differs from Q_CLIPS (e.g. idle → Sword_Idle for armed men). */
  clips?: Partial<Record<Slot, string>>;
}

// ---------- bones: fingers and leaf bones fold into their hand / foot ----------

function collapse(name: string): string {
  const m = /^(index|middle|pinky|ring|thumb)_\d+(_leaf)?_([lr])$/.exec(name);
  if (m) return `hand_${m[3]}`;
  if (name === 'ball_leaf_l' || name === 'ball_leaf_r') return name.replace('_leaf', '');
  return name;
}

// ---------- colour classes ----------

function hsl(c: RGB): [number, number, number] {
  const r = c[0] / 255;
  const g = c[1] / 255;
  const b = c[2] / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-6) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return [h, s, l];
}

export function classify(c: RGB): Cls {
  const [h, s, l] = hsl(c);
  if (s < 0.22 && l > 0.5) return 'metal';
  if (h >= 65 && h <= 170) return 'cloth';
  if (h < 55 || h > 330) return 'leather';
  return 'other';
}

const LUM_RANGE: Record<Cls, [number, number]> = { cloth: [0.03, 0.42], leather: [0.12, 0.5], metal: [0.5, 0.9], other: [0.1, 0.8] };

function luminance(c: RGB): number {
  return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
}

function rampAt(r: Ramp, t: number): RGB {
  const k = Math.min(1, Math.max(0, t));
  return [0, 1, 2].map((i) => Math.round(r[0][i]! + (r[1][i]! - r[0][i]!) * k)) as RGB;
}

export function paintColour(c: RGB, p: Paint): RGB {
  if (p.mode === 'keep') return p.scale ? (c.map((v) => Math.round(v * p.scale!)) as RGB) : c;
  const cls = classify(c);
  const [lo, hi] = LUM_RANGE[cls];
  const t = (luminance(c) - lo) / (hi - lo);
  if (p.mode === 'all') return rampAt(p.ramp, (luminance(c) - 0.05) / 0.6);
  const ramp = p.map[cls];
  return ramp ? rampAt(ramp, t) : c;
}

// ---------- bake ----------

interface Part {
  pos: number[];
  nor: number[];
  col: number[];
  /** Up to 4 influences, collapsed joint names, for the skin check. */
  inf: [string, number][][];
  idx: number[];
  /** 4b part 2: tint slot per vertex (code-built pieces); none = 0. */
  slot?: number[];
}

const files = new Map<string, Gltf>();
const load = (f: string): Gltf => {
  let g = files.get(f);
  if (!g) {
    g = readGltf(f);
    files.set(f, g);
  }
  return g;
};

/** Bind-space (mesh-space) matrix of every joint of a file, by joint name: inv(IBM). */
function bindByName(g: Gltf): Map<string, THREE.Matrix4> {
  const skin = g.json.skins[0];
  const raw = accessor(g, skin.inverseBindMatrices);
  const out = new Map<string, THREE.Matrix4>();
  skin.joints.forEach((j: number, k: number) => out.set(g.json.nodes[j].name, new THREE.Matrix4().fromArray(raw.slice(k * 16, k * 16 + 16)).invert()));
  return out;
}

/** 4b: bind-space matrices that curl each raw finger joint's vertices into the hand pose (hand bone fixed). */
type Curl = Map<string, THREE.Matrix4>;

function readPart(spec: PartSpec, skelBind: Map<string, THREE.Matrix4>, curl?: Curl): Part {
  const g = load(spec.file);
  const J = g.json;
  const ni = J.nodes.findIndex((n: any) => n.name === spec.node);
  if (ni < 0) throw new Error(`${path.basename(spec.file)}: no node ${spec.node} (has ${J.nodes.filter((n: any) => n.mesh !== undefined).map((n: any) => n.name).join(', ')})`);
  const node = J.nodes[ni];
  const fileBind = bindByName(g);
  const parent = parents(g);
  let rigid: string | null = null;
  let rigidToBind = new THREE.Matrix4();
  if (node.skin === undefined) {
    // A rigid mesh rides its nearest joint ancestor (hair parented under Head).
    const joints: number[] = J.skins?.[0]?.joints ?? [];
    let a = parent[ni]!;
    while (a >= 0 && !joints.includes(a) && !skelBind.has(J.nodes[a].name)) a = parent[a]!;
    if (a < 0) throw new Error(`${spec.node}: rigid part with no joint ancestor`);
    rigid = collapse(J.nodes[a].name);
    const world = worldMatrices(restPose(g), parent);
    rigidToBind = skelBind.get(J.nodes[a].name)!.clone().multiply(world[a]!.clone().invert()).multiply(world[ni]!);
  }
  const jointNames: string[] = node.skin === undefined ? [] : J.skins[node.skin].joints.map((j: number) => J.nodes[j].name);
  // A vertex rides its dominant joint from the file's bind space into the skeleton's.
  const conv = new Map<string, THREE.Matrix4>();
  const convFor = (name: string): THREE.Matrix4 => {
    let m = conv.get(name);
    if (!m) {
      const s = skelBind.get(name);
      const f = fileBind.get(name);
      m = s && f ? s.clone().multiply(f.clone().invert()) : new THREE.Matrix4();
      conv.set(name, m);
    }
    return m;
  };

  const out: Part = { pos: [], nor: [], col: [], inf: [], idx: [] };
  const v = new THREE.Vector3();
  const nv = new THREE.Vector3();
  for (const prim of J.meshes[node.mesh].primitives) {
    const img = materialImage(g, prim.material);
    const P = accessor(g, prim.attributes.POSITION);
    const N = accessor(g, prim.attributes.NORMAL);
    const UV = prim.attributes.TEXCOORD_0 != null ? accessor(g, prim.attributes.TEXCOORD_0) : null;
    const JN = rigid ? null : accessor(g, prim.attributes.JOINTS_0);
    const WT = rigid ? null : accessor(g, prim.attributes.WEIGHTS_0);
    const I = prim.indices != null ? accessor(g, prim.indices) : [...Array(P.length / 3).keys()];
    const nv0 = P.length / 3;
    // Colour: the vertex's own texel averaged with the centres of its triangles (steadier
    // than one texel on a realistic texture).
    const acc = new Float64Array(nv0 * 4);
    const add = (k: number, c: RGB, w: number): void => {
      acc[k * 4]! += c[0] * w;
      acc[k * 4 + 1]! += c[1] * w;
      acc[k * 4 + 2]! += c[2] * w;
      acc[k * 4 + 3]! += w;
    };
    if (img && UV) {
      for (let k = 0; k < nv0; k++) add(k, sample(img, UV[k * 2]!, UV[k * 2 + 1]!), 1);
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t]!;
        const b = I[t + 1]!;
        const c = I[t + 2]!;
        const u = (UV[a * 2]! + UV[b * 2]! + UV[c * 2]!) / 3;
        const w = (UV[a * 2 + 1]! + UV[b * 2 + 1]! + UV[c * 2 + 1]!) / 3;
        const s = sample(img, u, w);
        add(a, s, 1);
        add(b, s, 1);
        add(c, s, 1);
      }
    }
    const base = out.pos.length / 3;
    const keepVert: boolean[] = [];
    for (let k = 0; k < nv0; k++) {
      let infl: [string, number][];
      if (rigid) infl = [[rigid, 1]];
      else {
        const m = new Map<string, number>();
        for (let c = 0; c < 4; c++) {
          const w = WT![k * 4 + c]!;
          if (w <= 0) continue;
          const nm = collapse(jointNames[JN![k * 4 + c]!]!);
          m.set(nm, (m.get(nm) ?? 0) + w);
        }
        infl = [...m].sort((x, y) => y[1] - x[1]);
      }
      const dom = infl[0]![0];
      keepVert.push(!spec.keepBones || spec.keepBones.includes(dom));
      v.set(P[k * 3]!, P[k * 3 + 1]!, P[k * 3 + 2]!);
      nv.set(N[k * 3]!, N[k * 3 + 1]!, N[k * 3 + 2]!);
      if (rigid) {
        v.applyMatrix4(rigidToBind);
        nv.transformDirection(rigidToBind);
      } else {
        // Joint names in the file are the raw ones; the conversion uses the raw dominant joint.
        let rawDom = jointNames[JN![k * 4]!]!;
        let best = -1;
        for (let c = 0; c < 4; c++) if (WT![k * 4 + c]! > best) { best = WT![k * 4 + c]!; rawDom = jointNames[JN![k * 4 + c]!]!; }
        const m = convFor(rawDom);
        v.applyMatrix4(m);
        nv.transformDirection(m);
        // 4b: fingers curl into the hand's pose (blended by the vertex's own finger weights).
        if (curl) {
          let any = false;
          for (let c = 0; c < 4; c++) if (WT![k * 4 + c]! > 0 && curl.has(jointNames[JN![k * 4 + c]!]!)) any = true;
          if (any) {
            const acc3 = new THREE.Vector3();
            let ws = 0;
            for (let c = 0; c < 4; c++) {
              const w = WT![k * 4 + c]!;
              if (w <= 0) continue;
              const r = curl.get(jointNames[JN![k * 4 + c]!]!);
              acc3.addScaledVector(r ? v.clone().applyMatrix4(r) : v, w);
              ws += w;
            }
            const r = curl.get(rawDom);
            if (r) nv.transformDirection(r);
            v.copy(acc3.divideScalar(ws));
          }
        }
      }
      out.pos.push(v.x, v.y, v.z);
      out.nor.push(nv.x, nv.y, nv.z);
      const wsum = acc[k * 4 + 3]!;
      const raw: RGB = wsum > 0 ? [acc[k * 4]! / wsum, acc[k * 4 + 1]! / wsum, acc[k * 4 + 2]! / wsum].map(Math.round) as RGB : [200, 200, 200];
      out.col.push(...paintColour(raw, spec.paint));
      out.inf.push(infl);
    }
    for (let t = 0; t < I.length; t += 3) {
      if (spec.keepBones && !(keepVert[I[t]!] && keepVert[I[t + 1]!] && keepVert[I[t + 2]!])) continue;
      out.idx.push(base + I[t]!, base + I[t + 1]!, base + I[t + 2]!);
    }
  }
  return out;
}

/** Weld equal positions, simplify to `tris`, drop unused vertices. */
function weldAndSimplify(p: Part, tris: number): Part {
  const key = (i: number): string => `${Math.round(p.pos[i * 3]! * 1e4)},${Math.round(p.pos[i * 3 + 1]! * 1e4)},${Math.round(p.pos[i * 3 + 2]! * 1e4)}`;
  const map = new Map<string, number>();
  const first: number[] = [];
  const rep = new Int32Array(p.pos.length / 3);
  const used = new Set(p.idx);
  for (let i = 0; i < p.pos.length / 3; i++) {
    if (!used.has(i)) continue;
    const k = key(i);
    let r = map.get(k);
    if (r === undefined) {
      r = first.length;
      map.set(k, r);
      first.push(i);
    }
    rep[i] = r;
  }
  const nW = first.length;
  const wpos = new Float32Array(nW * 3);
  const wnor = new Float32Array(nW * 3);
  const wcol = new Float32Array(nW * 3);
  const cnt = new Float32Array(nW);
  for (const i of used) {
    const r = rep[i]!;
    for (let c = 0; c < 3; c++) {
      wpos[r * 3 + c] = p.pos[i * 3 + c]!;
      wnor[r * 3 + c]! += p.nor[i * 3 + c]!;
      wcol[r * 3 + c]! += p.col[i * 3 + c]! / 255;
    }
    cnt[r]! += 1;
  }
  for (let r = 0; r < nW; r++) {
    const l = Math.hypot(wnor[r * 3]!, wnor[r * 3 + 1]!, wnor[r * 3 + 2]!) || 1;
    for (let c = 0; c < 3; c++) {
      wnor[r * 3 + c]! /= l;
      wcol[r * 3 + c]! /= cnt[r]!;
    }
  }
  const widx = new Uint32Array(p.idx.map((i) => rep[i]!));
  let out: Uint32Array = widx;
  if (widx.length / 3 > tris) {
    let [res] = MeshoptSimplifier.simplifyWithAttributes(widx, wpos, 3, wcol, 3, [0.5, 0.5, 0.5], null, tris * 3, 1, []);
    if (res.length / 3 > tris * 1.15) [res] = MeshoptSimplifier.simplifyWithAttributes(widx, wpos, 3, wcol, 3, [0.5, 0.5, 0.5], null, tris * 3, 1, ['Permissive']);
    out = res;
  }
  const keep = new Map<number, number>();
  const res: Part = { pos: [], nor: [], col: [], inf: [], idx: [] };
  for (const r of out) {
    let n = keep.get(r);
    if (n === undefined) {
      n = keep.size;
      keep.set(r, n);
      const i = first[r]!;
      res.pos.push(wpos[r * 3]!, wpos[r * 3 + 1]!, wpos[r * 3 + 2]!);
      res.nor.push(wnor[r * 3]!, wnor[r * 3 + 1]!, wnor[r * 3 + 2]!);
      res.col.push(Math.round(wcol[r * 3]! * 255), Math.round(wcol[r * 3 + 1]! * 255), Math.round(wcol[r * 3 + 2]! * 255));
      res.inf.push(p.inf[i]!);
    }
    res.idx.push(n);
  }
  return res;
}

export interface QuaterniusResult {
  baked: Baked;
  /** pinArm 'torch': the torch tip in output model space (metres, +Y up, +Z forward), averaged over the run and chop clips. */
  torchTip?: [number, number, number];
  parts: { node: string; from: number; to: number }[];
  /** Vertex and triangle ranges of every appended piece, in order (for tools/cast-check.ts). */
  ranges: { node: string; joint?: string; v0: number; v1: number; t0: number; t1: number }[];
  /** Bind → output model space (the bake's `fix`), and the bind-space torch grip and tip when pinned. */
  fix: THREE.Matrix4;
  torchBind?: { grip: THREE.Vector3; tip: THREE.Vector3 };
  /** 4b: each hand's fist (bind space). */
  fists: NonNullable<BodyFrame['fist']>;
  /** Bone names in baked order (index = the baked bone number), and the body frame (bind space). */
  boneNames: string[];
  frame: BodyFrame;
  skinCheck: { maxCm: number; medianCm: number; worstClip: string };
}

export function bakeQuaternius(b: QuaterniusBake): QuaterniusResult {
  const skel = load(b.skeleton);
  const skelBind = bindByName(skel);
  const skelParent = parents(skel);
  const skelRest = restPose(skel);
  const skelIndex = new Map<string, number>((skel.json.nodes as any[]).map((n, i) => [n.name, i]));

  // Body parts.
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const inf: [string, number][][] = [];
  const idx: number[] = [];
  const slots: number[] = [];
  const report: QuaterniusResult['parts'] = [];
  const ranges: QuaterniusResult['ranges'] = [];
  const append = (p: Part, node = report[report.length - 1]?.node ?? '?', joint?: string): void => {
    const base = pos.length / 3;
    ranges.push({ node, joint, v0: base, v1: base + p.pos.length / 3, t0: idx.length / 3, t1: (idx.length + p.idx.length) / 3 });
    pos.push(...p.pos);
    nor.push(...p.nor);
    col.push(...p.col);
    inf.push(...p.inf);
    for (let i = 0; i < p.pos.length / 3; i++) slots.push(p.slot?.[i] ?? 0);
    for (const i of p.idx) idx.push(base + i);
  };
  // Skeleton and clip helpers (also used for the hands below and the clips at the end).
  const skinOf = new Map<string, number>((skel.json.skins[0].joints as number[]).map((j) => [skel.json.nodes[j].name, j]));
  const ibm = new Map<string, THREE.Matrix4>([...skelBind].map(([n, m]) => [n, m.clone().invert()]));
  const rotOf = (m: THREE.Matrix4): THREE.Quaternion => {
    const t = new THREE.Vector3();
    const r = new THREE.Quaternion();
    m.decompose(t, r, new THREE.Vector3());
    return r;
  };
  const ual = load(UAL);
  const ualPelvis = (ual.json.nodes as any[]).find((n) => n.name === 'pelvis');
  const pelvisRatio = skelRest.t[skelIndex.get('pelvis')!]!.length() / new THREE.Vector3().fromArray(ualPelvis.translation).length();
  const animOf = (name: string): any => {
    const a = (ual.json.animations as any[]).find((x) => x.name === name);
    if (!a) throw new Error(`UAL: no clip ${name}`);
    return a;
  };
  /** The clip's local pose at `time` (rest where the clip has no channel). */
  const localPose = (anim: any, time: number): { t: THREE.Vector3[]; r: THREE.Quaternion[]; s: THREE.Vector3[] } => {
    const pose = { t: skelRest.t.map((v) => v.clone()), r: skelRest.r.map((q) => q.clone()), s: skelRest.s.map((v) => v.clone()) };
    if (anim)
      for (const ch of anim.channels) {
        const name = ual.json.nodes[ch.target.node].name;
        const ni = skinOf.get(name);
        if (ni === undefined) continue;
        if (ch.target.path === 'rotation') pose.r[ni]!.copy(sampleChannel(ual, anim, ch, time) as THREE.Quaternion);
        else if (ch.target.path === 'translation' && name === 'pelvis') pose.t[ni]!.copy((sampleChannel(ual, anim, ch, time) as THREE.Vector3).multiplyScalar(pelvisRatio));
      }
    return pose;
  };
  const skinMats = (world: THREE.Matrix4[]): Map<string, THREE.Matrix4> => {
    const out = new Map<string, THREE.Matrix4>();
    for (const [n, j] of skinOf) out.set(n, world[j]!.clone().multiply(ibm.get(n)!));
    return out;
  };

  // 4b: hands. The fingers fold into the hand bone, so each hand keeps one finger pose from a clip:
  // a closed fist round anything it holds. Curl matrices: hand⁻¹ · finger in that pose (bind → bind).
  const holds = (side: 'l' | 'r'): boolean => b.gear.some((g) => g.joint === `hand_${side}`);
  const handClip = {
    r: b.hands?.r ?? (holds('r') ? 'Sword_Idle' : 'Idle_Loop'),
    l: b.hands?.l ?? (holds('l') || b.gear.some((g) => g.joint === 'lowerarm_l') ? 'Idle_Torch_Loop' : 'Idle_Loop'),
  };
  const curl: Curl = new Map();
  for (const side of ['l', 'r'] as const) {
    const mats = skinMats(worldMatrices(localPose(animOf(handClip[side]), 0), skelParent));
    const handInv = mats.get(`hand_${side}`)!.clone().invert();
    for (const n of skinOf.keys()) if (collapse(n) === `hand_${side}` && n !== `hand_${side}`) curl.set(n, handInv.clone().multiply(mats.get(n)!));
  }

  for (const spec of b.parts) {
    const raw = readPart(spec, skelBind, curl);
    const s = weldAndSimplify(raw, spec.tris);
    report.push({ node: spec.node, from: raw.idx.length / 3, to: s.idx.length / 3 });
    append(s);
  }

  // Body frame (bind space): up from feet to head, forward from heel to toe.
  const jp = (n: string): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(skelBind.get(n)!);
  const feet = jp('foot_l').add(jp('foot_r')).multiplyScalar(0.5);
  const up = jp('Head').sub(feet).normalize();
  const fwd = jp('ball_l').sub(jp('foot_l'));
  fwd.addScaledVector(up, -fwd.dot(up)).normalize();
  let minU = Infinity;
  let maxU = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const u = pos[i]! * up.x + pos[i + 1]! * up.y + pos[i + 2]! * up.z;
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
  }
  // Head vertices (for fitting the helmet): those riding Head.
  const headPts: THREE.Vector3[] = [];
  for (let i = 0; i < inf.length; i++) if (inf[i]![0]![0] === 'Head') headPts.push(new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]));
  const frame: BodyFrame = { up, fwd, right: new THREE.Vector3().crossVectors(up, fwd).normalize(), joint: jp, headPts, height: maxU - minU };
  // Code-built bodies have no vertices yet: size from the skeleton (the Head joint sits ~86% of
  // the way up from the toes). 4b part 2: before this, the fists below came out NaN for them.
  if (b.body) frame.height = (jp('Head').dot(up) - Math.min(jp('ball_l').dot(up), jp('ball_r').dot(up))) / 0.86;
  // 4b: each hand's fist, from the curled finger joints (bind space, hand fixed): the handle runs
  // through the ring the middle finger makes, across the palm from the little finger to the index.
  const curled = (n: string): THREE.Vector3 => jp(n).applyMatrix4(curl.get(n) ?? new THREE.Matrix4());
  frame.fist = {};
  frame.curled = curled;
  for (const side of ['l', 'r'] as const) {
    const a = curled(`middle_01_${side}`);
    const c = curled(`middle_02_${side}`);
    const d = curled(`middle_03_${side}`);
    // Circumcentre of the three finger joints: the middle of the handle.
    const ab = c.clone().sub(a);
    const ac = d.clone().sub(a);
    const n = new THREE.Vector3().crossVectors(ab, ac);
    const cc = a.clone().add(new THREE.Vector3().crossVectors(n, ab).multiplyScalar(ac.lengthSq()).add(new THREE.Vector3().crossVectors(ac, n).multiplyScalar(ab.lengthSq())).divideScalar(2 * n.lengthSq()));
    let axis = curled(`index_01_${side}`).sub(curled(`pinky_01_${side}`)).normalize();
    // The ring's own normal, turned to point the same way as the knuckle line.
    const ring = n.clone().normalize();
    if (ring.dot(axis) < 0) ring.negate();
    axis = ring.lengthSq() > 0.5 && ring.dot(axis) > 0.5 ? ring.add(axis).normalize() : axis;
    // Centre the handle in the widest empty spot of the fist: the point near the circumcentre
    // farthest from every hand vertex in a slab 4 cm either side (downloaded hands only).
    const s1 = frame.height / 1.8;
    const e1 = new THREE.Vector3().crossVectors(axis, a.clone().sub(cc)).normalize();
    const e2 = new THREE.Vector3().crossVectors(axis, e1);
    const flat: [number, number][] = [];
    for (let i = 0; i < inf.length; i++) {
      if (inf[i]![0]![0] !== `hand_${side}`) continue;
      const d = new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(cc);
      if (Math.abs(d.dot(axis)) > 0.04 * s1) continue;
      flat.push([d.dot(e1), d.dot(e2)]);
    }
    let best = { u: 0, v: 0, clear: 0 };
    if (flat.length) {
      best.clear = -1;
      for (let u = -0.03; u <= 0.0301; u += 0.002)
        for (let v = -0.03; v <= 0.0301; v += 0.002) {
          let m = Infinity;
          for (const [x, y] of flat) m = Math.min(m, Math.hypot(x - u * s1, y - v * s1));
          // Prefer staying near the ring's centre: a small pull toward it.
          const score = m - Math.hypot(u, v) * s1 * 0.15;
          if (score > best.clear) best = { u, v, clear: score };
        }
    }
    const centre = cc.clone().addScaledVector(e1, best.u * s1).addScaledVector(e2, best.v * s1);
    frame.fist[side] = { centre, axis, knuckles: a.clone().sub(jp(`hand_${side}`)), ringRadius: centre.distanceTo(a), clip: handClip[side] };
  }

  frame.grip = {};
  for (const g of b.gear) if (g.joint === 'hand_l' || g.joint === 'hand_r') frame.grip[g.joint === 'hand_l' ? 'l' : 'r'] = HANDLE_R[g.kind] ?? 0.018;
  if (b.body === 'general') {
    // No downloaded parts: size from the skeleton (the Head joint sits ~86% of the way up from the toes),
    // build the body on it, then measure the real extent for the scale to HEIGHT below.
    for (const p of buildGeneralBody(frame, { quiver: b.quiver })) {
      report.push({ node: `body:${p.joint}`, from: p.part.idx.length / 3, to: p.part.idx.length / 3 });
      append({ ...p.part, inf: p.part.pos.filter((_, i) => i % 3 === 0).map(() => [[p.joint, 1]] as [string, number][]) }, `body:${p.joint}`, p.joint);
    }
    minU = Infinity;
    maxU = -Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      const u = pos[i]! * up.x + pos[i + 1]! * up.y + pos[i + 2]! * up.z;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
    }
  } else if (b.body) {
    // 4b part 2: scaled from the skeleton, not the outline, so hats, horns and plumes don't
    // shrink the figure: soles at y = 0, the Head joint at 0.86 × HEIGHT above the toes.
    for (const p of buildCastBody(b.body, frame)) {
      report.push({ node: `body:${p.name}`, from: p.part.idx.length / 3, to: p.part.idx.length / 3 });
      append({ ...p.part, inf: p.inf ?? p.part.pos.filter((_, i) => i % 3 === 0).map(() => [[p.joint, 1]] as [string, number][]) }, `${p.name}@${p.joint}`, p.joint);
    }
    minU = Infinity;
    for (let i = 0; i < pos.length; i += 3) minU = Math.min(minU, pos[i]! * up.x + pos[i + 1]! * up.y + pos[i + 2]! * up.z);
    maxU = minU + frame.height;
  }

  // Torch arm (M3c, redone in 4b): the left arm takes Idle_Torch_Loop's pose (the animator's torch
  // carry) relative to the chest in every clip, and the wrist turns the fist so the torch stands
  // upright, turned with the body's heading. In the death clip the hand stays as the arm has it.
  let pinTorch: ((pose: ReturnType<typeof localPose>, dying: boolean) => THREE.Matrix4[]) | null = null;
  if (b.pinArm === 'torch') {
    const src = localPose(animOf('Idle_Torch_Loop'), 0);
    const srcWorld = worldMatrices(src, skelParent);
    const J = (n: string): number => skinOf.get(n)!;
    const heading = (world: THREE.Matrix4[]): THREE.Quaternion => {
      // Twist of the chest about `up` (rest world = bind space for these files).
      const q = rotOf(world[J('spine_03')]!);
      const v = new THREE.Vector3(q.x, q.y, q.z);
      const p = up.clone().multiplyScalar(v.dot(up));
      return new THREE.Quaternion(p.x, p.y, p.z, q.w).normalize();
    };
    const fist = frame.fist.l!;
    // In the source pose: the hand's world rotation, turned so the fist's axis points straight up.
    const handSrc = rotOf(srcWorld[J('hand_l')]!);
    // A bind-space direction rides the hand's skin matrix (world · inverse bind).
    const axisSrc = fist.axis.clone().applyQuaternion(rotOf(srcWorld[J('hand_l')]!.clone().multiply(ibm.get('hand_l')!)));
    const handUp = new THREE.Quaternion().setFromUnitVectors(axisSrc, up).multiply(handSrc);
    const headSrcInv = heading(srcWorld).invert();
    const ARM = ['clavicle_l', 'upperarm_l', 'lowerarm_l'];
    pinTorch = (pose, dying) => {
      for (const n of ARM) pose.r[J(n)]!.copy(src.r[J(n)]!);
      if (dying) {
        pose.r[J('hand_l')]!.copy(src.r[J('hand_l')]!);
        return worldMatrices(pose, skelParent);
      }
      let w = worldMatrices(pose, skelParent);
      const want = heading(w).multiply(headSrcInv).multiply(handUp);
      pose.r[J('hand_l')]!.copy(rotOf(w[skelParent[J('hand_l')]!]!).invert().multiply(want));
      w = worldMatrices(pose, skelParent);
      return w;
    };
    frame.torchDir = fist.axis.clone();
  }

  // Code-built gear: rigid, one joint each.
  // 7b: a socket entry (src/data/sockets.json) moves it in its bone's frame and onto that bone.
  for (const gear of b.gear) {
    const sock = crowdPlace(b.name, gear.kind);
    let gp = buildGear(gear, frame);
    if (sock) {
      const bind = skelBind.get(sock.bone);
      if (!bind) throw new Error(`sockets.json crowd.${b.name}.${gear.kind}: no bone "${sock.bone}" (bones: ${[...skelBind.keys()].join(', ')})`);
      gp = moveGear(gp, bind, (maxU - minU) / HEIGHT, sock); // the bake's own metres (see `scale` below)
    }
    const joint = sock?.bone ?? gear.joint;
    report.push({ node: `gear:${gear.kind}`, from: gp.idx.length / 3, to: gp.idx.length / 3 });
    append({ ...gp, inf: gp.pos.filter((_, i) => i % 3 === 0).map(() => [[joint, 1]] as [string, number][]) }, `gear:${gear.kind}`, joint);
  }

  // Bones actually used, in skeleton order.
  const usedNames = new Set<string>();
  for (const vi of inf) for (const [n] of vi.slice(0, 2)) usedNames.add(n);
  const order = [...usedNames].sort((x, y) => skelIndex.get(x)! - skelIndex.get(y)!);
  const remap = new Map(order.map((n, i) => [n, i]));
  const bones: number[] = [];
  const wgt: number[] = [];
  for (const vi of inf) {
    const a = vi[0]!;
    const c = vi[1];
    const sum = a[1] + (c?.[1] ?? 0) || 1;
    const w0 = Math.round((a[1] / sum) * 255);
    bones.push(remap.get(a[0])!, remap.get(c?.[0] ?? a[0])!);
    wgt.push(w0, 255 - w0);
  }

  // fix: scale to HEIGHT, feet to y = 0, up → +Y, forward → +Z.
  const scale = HEIGHT / (maxU - minU);
  const basis = new THREE.Matrix4().makeBasis(frame.right, up, fwd).transpose(); // rows = right, up, fwd
  const fix = new THREE.Matrix4().makeTranslation(0, -minU * scale, 0).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)).multiply(basis);

  // Clips: UAL rotations by bone name; pelvis translation scaled to this body; rest elsewhere.
  // 4b part 2: fixed bends on top of the clips. A bind-space rotation about axis `ax` for a bone
  // becomes a post-multiplied local rotation about the axis in the bone's own bind frame.
  const localTurn = (bone: string, ax: THREE.Vector3, deg: number): THREE.Quaternion => {
    const inv = rotOf(skelBind.get(bone)!).invert();
    return new THREE.Quaternion().setFromAxisAngle(ax.clone().applyQuaternion(inv).normalize(), (deg * Math.PI) / 180);
  };
  // The carry aim: the smallest wrist turn that points the fist's axis at the target direction,
  // which turns with the chest (twist about up only).
  const chestHeading = (world: THREE.Matrix4[]): THREE.Quaternion => {
    const q = rotOf(world[skinOf.get('spine_03')!]!);
    const v = new THREE.Vector3(q.x, q.y, q.z);
    const p = up.clone().multiplyScalar(v.dot(up));
    return new THREE.Quaternion(p.x, p.y, p.z, q.w).normalize();
  };
  let aim: ((pose: ReturnType<typeof localPose>, world: THREE.Matrix4[]) => THREE.Matrix4[]) | null = null;
  if (b.carryAim && frame.fist.r) {
    const a = (b.carryAim * Math.PI) / 180;
    const outR = jp('upperarm_r').sub(jp('upperarm_l')).normalize();
    const target0 = fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, -Math.sin(a)).addScaledVector(outR, 0.18).normalize();
    const H = skinOf.get('hand_r')!;
    const ibmH = rotOf(ibm.get('hand_r')!);
    const rest0 = chestHeading(worldMatrices(localPose(null, 0), skelParent)).invert();
    aim = (pose, world) => {
      const handW = rotOf(world[H]!);
      const axisW = frame.fist!.r!.axis.clone().applyQuaternion(handW.clone().multiply(ibmH));
      const target = target0.clone().applyQuaternion(chestHeading(world).multiply(rest0));
      const want = new THREE.Quaternion().setFromUnitVectors(axisW, target).multiply(handW);
      pose.r[H]!.copy(rotOf(world[skelParent[H]!]!).invert().multiply(want));
      return worldMatrices(pose, skelParent);
    };
  }
  const armOut = aim ? localTurn('upperarm_r', frame.right, -4) : null;
  const stoop = b.stoop ? localTurn('spine_02', frame.right, (up.clone().applyAxisAngle(frame.right, 0.1).dot(fwd) > 0 ? 1 : -1) * b.stoop) : null;
  // 7g astride: turn a bone by a world rotation about its own joint.
  const right = frame.right;
  const sDown = fwd.clone().applyAxisAngle(right, 0.1).dot(up) < 0 ? 1 : -1;
  const sOut = up.clone().negate().applyAxisAngle(fwd, 0.1).dot(right) > 0 ? 1 : -1;
  const rSide = jp('thigh_r').sub(jp('thigh_l')).dot(right) > 0 ? 1 : -1;
  const astride = (pose: ReturnType<typeof localPose>): void => {
    const a = b.astride!;
    const turn = (bone: string, axis: THREE.Vector3, deg: number): void => {
      const w = worldMatrices(pose, skelParent);
      const i = skinOf.get(bone)!;
      const q = new THREE.Quaternion().setFromAxisAngle(axis.clone().normalize(), (deg * Math.PI) / 180);
      pose.r[i]!.copy(rotOf(w[skelParent[i]!]!).invert().multiply(q).multiply(rotOf(w[i]!)));
    };
    for (const [side, out] of [['r', rSide], ['l', -rSide]] as const) {
      turn(`thigh_${side}`, right, sDown * a.hip);
      turn(`thigh_${side}`, fwd, sOut * out * a.spread);
      turn(`calf_${side}`, right, -sDown * a.knee);
      if (a.hug) turn(`calf_${side}`, fwd, -sOut * out * a.hug); // lower leg back in against the barrel
    }
  };
  const poseAt = (anim: any, time: number, dying = false, slot: Slot = 'idle'): Map<string, THREE.Matrix4> => {
    const pose = localPose(anim, time);
    if (b.astride && slot === 'idle') astride(pose);
    if (stoop && !dying) pose.r[skinOf.get('spine_02')!]!.multiply(stoop);
    // 4c: with the weapon raised to 30°/40°, the turned fist's knuckles dipped ~1.2 cm into the
    // thigh in idle (cast-check clearance); the upper arm turns 4° so the fist hangs ~1.3 cm further out.
    if (armOut && slot === 'idle' && !dying) pose.r[skinOf.get('upperarm_r')!]!.multiply(armOut);
    let world = pinTorch ? pinTorch(pose, dying) : worldMatrices(pose, skelParent);
    if (aim && (slot === 'idle' || slot === 'walk' || slot === 'run')) world = aim(pose, world);
    return skinMats(world);
  };

  const clips: Baked['clips'] = [];
  const frames: number[] = [];
  let start = 0;
  const check: { clip: string; err: number }[] = [];
  const v = new THREE.Vector3();
  const a2 = new THREE.Vector3();
  const a4 = new THREE.Vector3();
  const tipBind = b.pinArm === 'torch' ? torchTip(frame) : null;
  const tipSum = new THREE.Vector3();
  let tipN = 0;
  for (const [si, slot] of SLOTS.entries()) {
    const name = b.clips?.[slot] ?? Q_CLIPS[si]!;
    const anim = animOf(name);
    const seconds = clipSeconds(ual, anim);
    const count = Math.max(1, Math.round(seconds * FPS));
    for (let f = 0; f < count; f++) {
      const mats = poseAt(anim, f / FPS, slot === 'death', slot);
      for (const n of order) pushMatrix(frames, fix, mats.get(n)!);
      if (tipBind && (slot === 'run' || slot === 'chop')) {
        tipSum.add(tipBind.clone().applyMatrix4(mats.get('hand_l')!).applyMatrix4(fix));
        tipN++;
      }
      // Skin check on three frames per clip: 2 baked influences vs up to 4 collapsed ones.
      if (f === 0 || f === Math.floor(count / 2) || f === count - 1) {
        for (let i = 0; i < inf.length; i += 3) {
          a2.set(0, 0, 0);
          a4.set(0, 0, 0);
          let wsum = 0;
          for (const [, w] of inf[i]!) wsum += w;
          for (const [n, w] of inf[i]!) a4.addScaledVector(v.fromArray(pos, i * 3).applyMatrix4(mats.get(n)!), w / wsum);
          for (let c = 0; c < 2; c++) {
            const w = wgt[i * 2 + c]! / 255;
            if (w) a2.addScaledVector(v.fromArray(pos, i * 3).applyMatrix4(mats.get(order[bones[i * 2 + c]!]!)!), w);
          }
          check.push({ clip: name, err: a2.distanceTo(a4) * scale * 100 });
        }
      }
    }
    clips.push({ name, start, count, seconds });
    start += count;
  }
  check.sort((x, y) => x.err - y.err);
  const worst = check[check.length - 1]!;

  return {
    baked: {
      positions: new Float32Array(pos),
      normals: new Float32Array(nor),
      colors: new Uint8Array(col),
      bones: new Uint8Array(bones),
      weights: new Uint8Array(wgt),
      index: new Uint32Array(idx),
      slots: slots.some((x) => x) ? new Uint8Array(slots) : undefined,
      frames: new Float32Array(frames),
      boneCount: order.length,
      clips,
    },
    parts: report,
    ranges,
    fix,
    torchBind: tipBind ? { grip: torchGrip(frame), tip: tipBind } : undefined,
    fists: frame.fist!,
    boneNames: order,
    frame,
    torchTip: tipN ? (tipSum.divideScalar(tipN).toArray().map((x) => Math.round(x * 1000) / 1000) as [number, number, number]) : undefined,
    skinCheck: { maxCm: worst.err, medianCm: check[Math.floor(check.length / 2)]!.err, worstClip: worst.clip },
  };
}
