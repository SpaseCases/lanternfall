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
import { buildGear, torchTip, type BodyFrame, type GearSpec } from './gear.ts';
import { buildGeneralBody } from './generalBody.ts';

const Q = 'reference/packs/quaternius';
const UAL = `${Q}/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb`;
export const BASE_MALE = `${Q}/base/Universal Base Characters[Standard]/Base Characters/Godot - UE/Superhero_Male_FullBody.gltf`;
export const outfit = (n: string): string => `${Q}/outfits/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits/${n}.gltf`;
export const hair = (n: string): string => `${Q}/base/Universal Base Characters[Standard]/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/${n}.gltf`;

/** UAL clips for the crowd's six slots: idle, walk, run, chop, death, interact. */
export const Q_CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sword_Attack', 'Death01', 'Interact'] as const;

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
  /** M4: a body built in code on the skeleton instead of downloaded parts (tools/bake/generalBody.ts). */
  body?: 'general';
  /** With body 'general': a quiver on the back (the bow variant). */
  quiver?: boolean;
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

function readPart(spec: PartSpec, skelBind: Map<string, THREE.Matrix4>): Part {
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
  const report: QuaterniusResult['parts'] = [];
  const append = (p: Part): void => {
    const base = pos.length / 3;
    pos.push(...p.pos);
    nor.push(...p.nor);
    col.push(...p.col);
    inf.push(...p.inf);
    for (const i of p.idx) idx.push(base + i);
  };
  for (const spec of b.parts) {
    const raw = readPart(spec, skelBind);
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
  if (b.body === 'general') {
    // No downloaded parts: size from the skeleton (the Head joint sits ~86% of the way up from the toes),
    // build the body on it, then measure the real extent for the scale to HEIGHT below.
    const toeU = Math.min(jp('ball_l').dot(up), jp('ball_r').dot(up));
    frame.height = (jp('Head').dot(up) - toeU) / 0.86;
    for (const p of buildGeneralBody(frame, { quiver: b.quiver })) {
      report.push({ node: `body:${p.joint}`, from: p.part.idx.length / 3, to: p.part.idx.length / 3 });
      append({ ...p.part, inf: p.part.pos.filter((_, i) => i % 3 === 0).map(() => [[p.joint, 1]] as [string, number][]) });
    }
    minU = Infinity;
    maxU = -Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      const u = pos[i]! * up.x + pos[i + 1]! * up.y + pos[i + 2]! * up.z;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
    }
  }

  // Torch arm (M3c): the left arm turned so the upper arm hangs down and a little forward and
  // the forearm rises in front, fist up. Worked out in the rest pose's world frame; the chest's
  // animated turn rides on top each frame, so the arm follows the body but not the clip's swing.
  const skinOf = new Map<string, number>((skel.json.skins[0].joints as number[]).map((j) => [skel.json.nodes[j].name, j]));
  const ibm = new Map<string, THREE.Matrix4>([...skelBind].map(([n, m]) => [n, m.clone().invert()]));
  const restWorld = worldMatrices(skelRest, skelParent);
  const rotOf = (m: THREE.Matrix4): THREE.Quaternion => {
    const t = new THREE.Vector3();
    const r = new THREE.Quaternion();
    m.decompose(t, r, new THREE.Vector3());
    return r;
  };
  const posOf = (m: THREE.Matrix4): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(m);
  let pin: { bone: string; q: THREE.Quaternion; rest: THREE.Quaternion }[] = [];
  let chestRestInv = new THREE.Quaternion();
  if (b.pinArm === 'torch') {
    const RW = (n: string): THREE.Matrix4 => restWorld[skinOf.get(n)!]!;
    // Bind space → rest world (the armature root may carry a turn or a scale).
    const bindToWorld = RW('spine_03').clone().multiply(ibm.get('spine_03')!);
    const side = jp('upperarm_l').sub(jp('upperarm_r')).normalize();
    const dirW = (d: THREE.Vector3): THREE.Vector3 => d.clone().normalize().transformDirection(bindToWorld);
    const upperT = dirW(up.clone().multiplyScalar(-0.75).addScaledVector(fwd, 0.45).addScaledVector(side, 0.3));
    const foreT = dirW(fwd.clone().multiplyScalar(0.55).addScaledVector(up, 0.75).addScaledVector(side, 0.15));
    const boneDir = (a: string, c: string): THREE.Vector3 => posOf(RW(c)).sub(posOf(RW(a))).normalize();
    const qUpper = new THREE.Quaternion().setFromUnitVectors(boneDir('upperarm_l', 'lowerarm_l'), upperT);
    const qFore = new THREE.Quaternion().setFromUnitVectors(boneDir('lowerarm_l', 'hand_l'), foreT);
    pin = [
      { bone: 'upperarm_l', q: qUpper, rest: rotOf(RW('upperarm_l')) },
      { bone: 'lowerarm_l', q: qFore, rest: rotOf(RW('lowerarm_l')) },
      { bone: 'hand_l', q: qFore, rest: rotOf(RW('hand_l')) },
    ];
    chestRestInv = rotOf(RW('spine_03')).invert();
    // The torch rides the hand, which turns by qFore from bind: built along inverse(qFore) · up,
    // it stands upright once posed. Back from the rest world into bind space.
    const upW = dirW(up);
    const torchW = upW.applyQuaternion(qFore.clone().invert());
    frame.torchDir = torchW.transformDirection(bindToWorld.clone().invert());
  }

  // Code-built gear: rigid, one joint each.
  for (const gear of b.gear) {
    const gp = buildGear(gear, frame);
    report.push({ node: `gear:${gear.kind}`, from: gp.idx.length / 3, to: gp.idx.length / 3 });
    append({ ...gp, inf: gp.pos.filter((_, i) => i % 3 === 0).map(() => [[gear.joint, 1]] as [string, number][]) });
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
  const ual = load(UAL);
  const ualPelvis = (ual.json.nodes as any[]).find((n) => n.name === 'pelvis');
  const pelvisRatio = skelRest.t[skelIndex.get('pelvis')!]!.length() / new THREE.Vector3().fromArray(ualPelvis.translation).length();
  const poseAt = (anim: any, time: number): Map<string, THREE.Matrix4> => {
    const pose = { t: skelRest.t.map((v) => v.clone()), r: skelRest.r.map((q) => q.clone()), s: skelRest.s.map((v) => v.clone()) };
    if (anim)
      for (const ch of anim.channels) {
        const name = ual.json.nodes[ch.target.node].name;
        const ni = skinOf.get(name);
        if (ni === undefined) continue;
        if (ch.target.path === 'rotation') pose.r[ni]!.copy(sampleChannel(ual, anim, ch, time) as THREE.Quaternion);
        else if (ch.target.path === 'translation' && name === 'pelvis') pose.t[ni]!.copy((sampleChannel(ual, anim, ch, time) as THREE.Vector3).multiplyScalar(pelvisRatio));
      }
    let world = worldMatrices(pose, skelParent);
    if (pin.length) {
      // Desired world rotation = chestDelta · Q · rest world rotation; local = parent⁻¹ · desired.
      const chestDelta = rotOf(world[skinOf.get('spine_03')!]!).multiply(chestRestInv);
      for (const p of pin) {
        const j = skinOf.get(p.bone)!;
        const want = chestDelta.clone().multiply(p.q).multiply(p.rest);
        pose.r[j]!.copy(rotOf(world[skelParent[j]!]!).invert().multiply(want));
        world = worldMatrices(pose, skelParent);
      }
    }
    const out = new Map<string, THREE.Matrix4>();
    for (const [n, j] of skinOf) out.set(n, world[j]!.clone().multiply(ibm.get(n)!));
    return out;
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
  for (const name of Q_CLIPS) {
    const anim = (ual.json.animations as any[]).find((x) => x.name === name);
    if (!anim) throw new Error(`UAL: no clip ${name}`);
    const seconds = clipSeconds(ual, anim);
    const count = Math.max(1, Math.round(seconds * FPS));
    for (let f = 0; f < count; f++) {
      const mats = poseAt(anim, f / FPS);
      for (const n of order) pushMatrix(frames, fix, mats.get(n)!);
      if (tipBind && (name === 'Jog_Fwd_Loop' || name === 'Sword_Attack')) {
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
      frames: new Float32Array(frames),
      boneCount: order.length,
      clips,
    },
    parts: report,
    torchTip: tipN ? (tipSum.divideScalar(tipN).toArray().map((x) => Math.round(x * 1000) / 1000) as [number, number, number]) : undefined,
    skinCheck: { maxCm: worst.err, medianCm: check[Math.floor(check.length / 2)]!.err, worstClip: worst.clip },
  };
}
