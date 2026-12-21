// 7g: baking animals into the crowd format (tools/bake/crowdFile.ts), two routes:
//   - code-built: the quadruped skeleton and its gaits (quadruped.ts) with a body (horseBody.ts);
//   - a CC0 glTF animal (the comparison horse), sampled from its own clips.
// Plus the foot-slide measure both are checked with.
//
// Every animal has the crowd's six clip slots (CLIP in src/render/crowd.ts): idle, walk,
// run = gallop, chop = graze, death = fall, interact = rear. Slots not made yet point at idle's
// frames (no copies). Animals bake at 60 frames a second (the header's fps; the crowd's shader reads
// it per file), so a 0.46 s gallop stride has 28 frames.

import * as THREE from 'three';
import { pushMatrix, skinPositions, type Baked } from './crowdFile.ts';
import { accessor, applyClip, clipSeconds, materialColour, parents, readGlb, restPose, worldMatrices, type Gltf, type Pose } from './gltf.ts';
import { buildHorse, type Coat, BAY } from './horseBody.ts';
import { BONES, GAITS, HORSE_BUILD, LEGS, poseAt, skeleton, skinMatrix, type Build, type Gait, type LegId } from './quadruped.ts';

export const ANIMAL_FPS = 60;
/** The six slots, in CLIP order, and the motion each one shows. */
export const SLOTS = ['idle', 'walk', 'gallop', 'graze', 'fall', 'rear'] as const;
export type Slot = (typeof SLOTS)[number];

export interface AnimalBake {
  baked: Baked;
  /** Vertex indices of each hoof's sole (for the foot-slide check). */
  hooves: Record<LegId, number[]>;
  /** Frames where a planted leg couldn't reach its hoof (IK out of reach), per clip. */
  stretched: Record<string, number>;
  /** GLB bakes with the foot lock: per locked clip, the worst miss (cm) of a leg's end from its goal. */
  reach?: Record<string, number>;
  /** GLB bakes: looping clips whose last key stops a step short of the first (played a step longer). */
  openLoops?: string[];
  withers: number;
  /** GLB bakes: each baked bone's node name (index = baked bone number). */
  boneNames?: string[];
}

const ID = new THREE.Matrix4();

/** Clip slots: made clips in SLOTS order, unmade ones pointing at idle. */
function slotClips(made: Map<Slot, { start: number; count: number; speed: number }>): Baked['clips'] {
  const idle = made.get('idle')!;
  return SLOTS.map((s) => {
    const c = made.get(s);
    return c
      ? { name: s, start: c.start, count: c.count, seconds: c.count / ANIMAL_FPS, speed: c.speed }
      : { name: `${s} (idle for now)`, start: idle.start, count: idle.count, seconds: idle.count / ANIMAL_FPS, speed: 0 };
  });
}

/** The code-built horse (or any build with the horse's body). */
export function bakeCodeHorse(build: Build = HORSE_BUILD, coat: Coat = BAY, gaits: Partial<Record<Slot, Gait>> = { idle: GAITS.idle!, walk: GAITS.walk!, gallop: GAITS.gallop! }): AnimalBake {
  const sk = skeleton(build);
  const mesh = buildHorse(sk, coat);
  const frames: number[] = [];
  const made = new Map<Slot, { start: number; count: number; speed: number }>();
  const stretched: Record<string, number> = {};
  let start = 0;
  for (const slot of SLOTS) {
    const g = gaits[slot];
    if (!g) continue;
    const count = Math.max(1, Math.round(g.seconds * ANIMAL_FPS));
    // Speed from the frame count actually baked, so the stride matches the clip's length exactly.
    const speed = g.speed === 0 ? 0 : (g.speed * g.seconds) / (count / ANIMAL_FPS);
    let bad = 0;
    for (let f = 0; f < count; f++) {
      const p = poseAt(sk, g, f / count);
      if (LEGS.some((l) => p.down[l] && p.stretched.includes(l))) bad++;
      BONES.forEach((b, i) => pushMatrix(frames, ID, skinMatrix(p.rot[i]!, p.pos[i]!, sk.head[b])));
    }
    stretched[slot] = bad;
    made.set(slot, { start, count, speed });
    start += count;
  }
  const hooves = Object.fromEntries(LEGS.map((l) => [l, mesh.named.get(`hoof_${l}`)!])) as Record<LegId, number[]>;
  return {
    baked: {
      positions: new Float32Array(mesh.pos),
      normals: mesh.normals(),
      colors: new Uint8Array(mesh.col),
      bones: new Uint8Array(mesh.bone),
      weights: new Uint8Array(mesh.wgt),
      index: new Uint32Array(mesh.idx),
      frames: new Float32Array(frames),
      boneCount: BONES.length,
      clips: slotClips(made),
      fps: ANIMAL_FPS,
    },
    hooves,
    stretched,
    withers: sk.withers,
  };
}

// ---------- a CC0 glTF animal ----------

export interface GlbAnimal {
  /** File name in public/units (and the catalog's ANIMALS). */
  name: string;
  file: string;
  /** Clip name in the file for each slot we use. */
  clips: Partial<Record<Slot, string>>;
  /** Bones whose vertices are the body's top line (withers height is measured on them). */
  topBones: string[];
  /** Hoof material name; its vertices split by bone give the four hooves. */
  hoofMaterial: string;
  withers: number;
  /** Moving clips whose planted hooves are locked to one ground speed (see `lockFeet`). */
  lockFeet?: Slot[];
  /** Unskinned mesh nodes parented to a joint (the stag's antlers on Head), baked rigid on that bone. */
  rigid?: string[];
}

const PACK = 'reference/packs/quaternius-animals';

/** 7g: riders, each baked with its animal into one crowd file (tools/bake/rider.ts): a cast
 *  member seated on the animal's saddle bone, looping a seated UAL clip. */
export interface RiderBake {
  name: string;
  animal: string;
  /** A CAST name (tools/bake/cast.ts). */
  rider: string;
  saddleBone: string;
  clip: string;
  /** Legs from the chair seat to astride (QuaterniusBake.astride). */
  astride: { hip: number; spread: number; knee: number; hug?: number };
  nudge?: [number, number, number];
}
export const RIDER_BAKES: RiderBake[] = [
  { name: 'horse-knight', animal: 'horse', rider: 'knight', saddleBone: 'Torso', clip: 'Sitting_Idle_Loop', astride: { hip: 70, spread: 32, knee: 30, hug: 25 }, nudge: [0, 0.06, 0.2] },
];

/** The pack's leg rigs: each hoof is skinned to an IK control bone (FF front, FFB hind) and its
 *  parent, the leg's IK root (IKFrontLeg, IKBackLeg; the deer's hooves lean on it up to a fifth);
 *  then the leg's last two bones, and Blender's IK pole target (its knee bends in that plane). */
type LegChain = [root: string, ctrl: string, upper: string, lower: string, pole: string];
const QUATERNIUS_LEGS: LegChain[] = ['L', 'R'].flatMap((s) => [
  [`IKFrontLeg.${s}`, `FF.${s}`, `FrontUpperLeg.${s}`, `FrontLowerLeg.${s}`, `PoleTarget.${s}`] as LegChain,
  [`IKBackLeg.${s}`, `FFB.${s}`, `BackUpperLeg.${s}`, `BackLowerLeg.${s}`, `PoleTargetBack.${s}`] as LegChain,
]);

/** The game's animals: Quaternius's Ultimate Animated Animal Pack (CC0; CREDITS.md). */
export const ANIMAL_BAKES: GlbAnimal[] = [
  // The pack has no rear: the rear slot plays the hind kick for now.
  { name: 'horse', file: `${PACK}/Horse.glb`, clips: { idle: 'Idle', walk: 'Walk', gallop: 'Gallop', graze: 'Eating', fall: 'Death', rear: 'Attack_Kick' }, topBones: ['Torso', 'Torso2', 'Torso3', 'Back', 'Body'], hoofMaterial: 'Hooves', withers: 1.55, lockFeet: ['walk', 'gallop'] },
  // The deer: same rig as the horse. No rear or trot either: rear plays the headbutt.
  { name: 'stag', file: `${PACK}/Stag.glb`, clips: { idle: 'Idle', walk: 'Walk', gallop: 'Gallop', graze: 'Eating', fall: 'Death', rear: 'Attack_Headbutt' }, topBones: ['Torso', 'Torso2', 'Torso3', 'Back', 'Body'], hoofMaterial: 'Material.001', withers: 1.2, lockFeet: ['walk', 'gallop'], rigid: ['Stag_Horns'] },
  { name: 'doe', file: `${PACK}/Deer.glb`, clips: { idle: 'Idle', walk: 'Walk', gallop: 'Gallop', graze: 'Eating', fall: 'Death', rear: 'Attack_Headbutt' }, topBones: ['Torso', 'Torso2', 'Torso3', 'Back', 'Body'], hoofMaterial: 'Hooves', withers: 1.0, lockFeet: ['walk', 'gallop'] },
  // Cattle: same rig again; their horns are part of the skinned body.
  { name: 'cow', file: `${PACK}/Cow.glb`, clips: { idle: 'Idle', walk: 'Walk', gallop: 'Gallop', graze: 'Eating', fall: 'Death', rear: 'Attack_Headbutt' }, topBones: ['Torso', 'Torso2', 'Torso3', 'Back', 'Body'], hoofMaterial: 'Hooves', withers: 1.2, lockFeet: ['walk', 'gallop'] },
  { name: 'bull', file: `${PACK}/Bull.glb`, clips: { idle: 'Idle', walk: 'Walk', gallop: 'Gallop', graze: 'Eating', fall: 'Death', rear: 'Attack_Headbutt' }, topBones: ['Torso', 'Torso2', 'Torso3', 'Back', 'Body'], hoofMaterial: 'Hooves', withers: 1.4, lockFeet: ['walk', 'gallop'] },
];

export function bakeGlbAnimal(a: GlbAnimal): AnimalBake {
  const g = readGlb(a.file);
  const J = g.json;
  const parent = parents(g);
  const skin = J.skins[0];
  const joints: number[] = skin.joints;
  const ibmRaw = accessor(g, skin.inverseBindMatrices);
  const ibm = joints.map((_, j) => new THREE.Matrix4().fromArray(ibmRaw.slice(j * 16, j * 16 + 16)));
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const bon: number[] = [];
  const wgt: number[] = [];
  const idx: number[] = [];
  const hoofVerts: number[] = [];
  const used = new Set<number>();
  const meshNode = J.nodes.findIndex((n: any) => n.mesh !== undefined && n.skin !== undefined);
  for (const prim of J.meshes[J.nodes[meshNode].mesh].primitives) {
    const base = pos.length / 3;
    const P = accessor(g, prim.attributes.POSITION);
    const N = accessor(g, prim.attributes.NORMAL);
    const JN = accessor(g, prim.attributes.JOINTS_0);
    const WT = accessor(g, prim.attributes.WEIGHTS_0);
    const c = materialColour(g, prim.material);
    const isHoof = J.materials[prim.material]?.name === a.hoofMaterial;
    for (let k = 0; k < P.length / 3; k++) {
      pos.push(P[k * 3]!, P[k * 3 + 1]!, P[k * 3 + 2]!);
      nor.push(N[k * 3]!, N[k * 3 + 1]!, N[k * 3 + 2]!);
      col.push(...c);
      const inf = [0, 1, 2, 3].map((q) => [JN[k * 4 + q]!, WT[k * 4 + q]!] as [number, number]).sort((x, y) => y[1] - x[1]);
      const sum = inf[0]![1] + inf[1]![1] || 1;
      const w0 = Math.round((inf[0]![1] / sum) * 255);
      bon.push(inf[0]![0], inf[1]![1] > 0 ? inf[1]![0] : inf[0]![0]);
      wgt.push(w0, 255 - w0);
      used.add(inf[0]![0]);
      if (inf[1]![1] > 0) used.add(inf[1]![0]);
      if (isHoof) hoofVerts.push(base + k);
    }
    for (const i of accessor(g, prim.indices)) idx.push(base + i);
  }
  // Rigid parts (the stag's antlers): their vertices go into bind space on their parent joint,
  // p = IBM⁻¹ · local · v, fully weighted to it. They come after the body, which alone sets the
  // facing, the centre, the withers and the hooves.
  const bodyN = pos.length / 3;
  for (const name of a.rigid ?? []) {
    const node = J.nodes.findIndex((n: any) => n.name === name);
    if (node < 0 || J.nodes[node].mesh === undefined) throw new Error(`${a.file}: no mesh node ${name}`);
    const j = joints.indexOf(parent[node]!);
    if (j < 0) throw new Error(`${a.file}: ${name}'s parent isn't a skin joint`);
    const n = J.nodes[node];
    const local = n.matrix
      ? new THREE.Matrix4().fromArray(n.matrix)
      : new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1])));
    const m = ibm[j]!.clone().invert().multiply(local);
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const v = new THREE.Vector3();
    used.add(j);
    for (const prim of J.meshes[n.mesh].primitives) {
      const base = pos.length / 3;
      const P = accessor(g, prim.attributes.POSITION);
      const N = accessor(g, prim.attributes.NORMAL);
      const c = materialColour(g, prim.material);
      for (let k = 0; k < P.length / 3; k++) {
        v.set(P[k * 3]!, P[k * 3 + 1]!, P[k * 3 + 2]!).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        v.set(N[k * 3]!, N[k * 3 + 1]!, N[k * 3 + 2]!).applyMatrix3(nm).normalize();
        nor.push(v.x, v.y, v.z);
        col.push(...c);
        bon.push(j, j);
        wgt.push(255, 0);
      }
      for (const i of accessor(g, prim.indices)) idx.push(base + i);
    }
  }
  const order = [...used].sort((x, y) => x - y);
  const remap = new Map(order.map((j, i) => [j, i]));
  const bones = new Uint8Array(bon.map((j) => remap.get(j)!));
  const poseOf = (anim: any, time: number): Pose => {
    const pose = restPose(g);
    if (anim) applyClip(g, anim, time, pose);
    return pose;
  };
  const matsOf = (pose: Pose): THREE.Matrix4[] => {
    const world = worldMatrices(pose, parent);
    return order.map((j) => world[joints[j]!]!.clone().multiply(ibm[j]!));
  };
  const frameOf = (anim: any, time: number): THREE.Matrix4[] => matsOf(poseOf(anim, time));

  // Facing, size and ground: turn the head to +Z, scale the withers (top of the back bones) to
  // `withers`, and stand the idle's lowest hoof on y = 0.
  const rest = skinPositions(pos, bones, wgt, frameOf(null, 0));
  const at = (i: number): THREE.Vector3 => new THREE.Vector3(rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!);
  const headJ = joints.indexOf(J.nodes.findIndex((n: any) => n.name === 'Head'));
  const headBone = remap.get(headJ)!;
  const hc = new THREE.Vector3();
  let hn = 0;
  const cc = new THREE.Vector3();
  for (let i = 0; i < bodyN; i++) {
    cc.add(at(i));
    if (bones[i * 2] === headBone) (hc.add(at(i)), hn++);
  }
  cc.divideScalar(bodyN);
  hc.divideScalar(Math.max(1, hn)).sub(cc);
  const yaw = Math.atan2(hc.x, hc.z); // turn by -yaw to face +Z
  const turn = new THREE.Matrix4().makeRotationY(-yaw);
  const topIdx = new Set(a.topBones.map((n) => remap.get(joints.indexOf(J.nodes.findIndex((x: any) => x.name === n)))).filter((x) => x !== undefined));
  let minY = Infinity;
  let top = -Infinity;
  for (let i = 0; i < bodyN; i++) {
    const y = rest[i * 3 + 1]!;
    minY = Math.min(minY, y);
    if (topIdx.has(bones[i * 2]!) && weightsOf(wgt, i) > 200) top = Math.max(top, y);
  }
  const scale = a.withers / (top - minY);
  const fixFor = (lift: number): THREE.Matrix4 =>
    new THREE.Matrix4().makeTranslation(0, -lift, 0).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)).multiply(turn).multiply(new THREE.Matrix4().makeTranslation(-cc.x, -minY, -cc.z));

  // Hooves: split the hoof material's vertices by side (x) and end (z), after the turn. The deer's
  // nose shares the hoof material: only vertices in the bottom quarter count.
  const hooves = { fl: [], fr: [], hl: [], hr: [] } as Record<LegId, number[]>;
  const p = new THREE.Vector3();
  const lowHoof = hoofVerts.filter((i) => rest[i * 3 + 1]! < minY + 0.25 * (top - minY));
  hoofVerts.length = 0;
  hoofVerts.push(...lowHoof);
  for (const i of hoofVerts) {
    p.copy(at(i)).sub(cc).applyMatrix4(turn);
    hooves[`${p.z > 0 ? 'f' : 'h'}${p.x > 0 ? 'l' : 'r'}` as LegId].push(i);
  }
  const counts = Object.values(hooves).map((h) => h.length);
  if (Math.min(...counts) < 0.5 * Math.max(...counts)) throw new Error(`${a.file}: hooves split unevenly (${counts.join(', ')})`);

  // Sample each clip; ground the whole bake on idle's lowest hoof.
  const sampled = new Map<Slot, THREE.Matrix4[][]>();
  const poses = new Map<Slot, Pose[]>();
  const openLoops: Slot[] = [];
  for (const slot of SLOTS) {
    const name = a.clips[slot];
    if (!name) continue;
    const anim = J.animations.find((x: any) => x.name === name);
    if (!anim) throw new Error(`${a.file}: no clip ${name}`);
    const T = clipSeconds(g, anim);
    const loop = slot !== 'fall';
    // An open loop's last key is one step short of its first pose: the cycle is a step longer, the
    // last key easing into the first over it (else the wrap skips a whole key in one frame).
    const step = loop ? openStep(g, anim, (t) => poseOf(anim, t), parent) : 0;
    if (step) openLoops.push(slot);
    const period = T + step;
    const count = Math.max(1, Math.round(period * ANIMAL_FPS));
    const ps: Pose[] = [];
    for (let f = 0; f < count; f++) {
      const t = loop ? (f / count) * period : (f / (count - 1)) * T;
      ps.push(t <= T ? poseOf(anim, t) : blendPose(poseOf(anim, T), poseOf(anim, 0), (t - T) / step));
    }
    poses.set(slot, ps);
    sampled.set(slot, ps.map(matsOf));
  }
  let ground = Infinity;
  for (const mats of sampled.get('idle')!) {
    const sp = skinPositions(pos, bones, wgt, mats.map((m) => fixFor(0).clone().multiply(m)));
    for (const i of hoofVerts) ground = Math.min(ground, sp[i * 3 + 1]!);
  }
  // Level: the pack's cattle stand with their fore hooves about 1 cm above their hind ones, idle
  // and walking, too high for the foot lock (and the slide check) to call them planted. Tip the whole
  // animal about the hind hooves until both pairs stand on the ground (half a degree).
  let fix = fixFor(ground);
  const level = (): { y: number; z: number }[] =>
    (['f', 'h'] as const).map((end) => {
      const ids = [...hooves[`${end}l`], ...hooves[`${end}r`]];
      let best = { y: Infinity, z: 0 };
      for (const mats of sampled.get('idle')!) {
        const sp = skinPositions(pos, bones, wgt, mats.map((m) => fix.clone().multiply(m)));
        for (const i of ids) if (sp[i * 3 + 1]! < best.y) best = { y: sp[i * 3 + 1]!, z: sp[i * 3 + 2]! };
      }
      return best;
    });
  const [fore, hind] = level() as [{ y: number; z: number }, { y: number; z: number }];
  if (Math.abs(fore.y - hind.y) > LEVEL) {
    fix = new THREE.Matrix4().makeRotationX(Math.atan2(fore.y - hind.y, fore.z - hind.z)).multiply(fix);
    fix = new THREE.Matrix4().makeTranslation(0, -Math.min(...level().map((q) => q.y)), 0).multiply(fix);
  }
  const stretched: Record<string, number> = {};
  const reach: Record<string, number> = {};
  for (const slot of a.lockFeet ?? []) {
    const ps = poses.get(slot);
    if (!ps) continue;
    const r = lockFeet(ps, parent, fix, hooves, pos, bones, order, joints, ibm, sampled.get('idle')![0]!, (name) => J.nodes.findIndex((x: any) => x.name === name), QUATERNIUS_LEGS, slot === 'walk'); // the gallops don't pop: no drift spent there
    if (r.short) stretched[slot] = r.short;
    reach[slot] = r.worstCm;
    sampled.set(slot, ps.map(matsOf));
  }
  // Move the geometry into the game's frame (metres, +Z forward, on the ground), so its bounding
  // box is real: in the rest pose every joint's skin matrix is the same G (the mesh's own place),
  // so positions become R·p with R = fix·G, and each frame's matrix fix·S·R⁻¹.
  const G = frameOf(null, 0)[0]!;
  const R = fix.clone().multiply(G);
  const Ri = R.clone().invert();
  const nm = new THREE.Matrix3().getNormalMatrix(R);
  const p2 = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) {
    p2.set(pos[i]!, pos[i + 1]!, pos[i + 2]!).applyMatrix4(R);
    [pos[i], pos[i + 1], pos[i + 2]] = [p2.x, p2.y, p2.z];
    p2.set(nor[i]!, nor[i + 1]!, nor[i + 2]!).applyMatrix3(nm).normalize();
    [nor[i], nor[i + 1], nor[i + 2]] = [p2.x, p2.y, p2.z];
  }
  const frames: number[] = [];
  const made = new Map<Slot, { start: number; count: number; speed: number }>();
  let start = 0;
  for (const [slot, list] of sampled) {
    for (const mats of list) for (const m of mats) pushMatrix(frames, fix, m.clone().multiply(Ri));
    made.set(slot, { start, count: list.length, speed: 0 });
    start += list.length;
  }
  const baked: Baked = {
    positions: new Float32Array(pos),
    normals: new Float32Array(nor),
    colors: new Uint8Array(col),
    bones,
    weights: new Uint8Array(wgt),
    index: new Uint32Array(idx),
    frames: new Float32Array(frames),
    boneCount: order.length,
    clips: slotClips(made),
    fps: ANIMAL_FPS,
  };
  // Its clips' ground speed isn't given anywhere: measure it from the hooves.
  for (const c of baked.clips) if (!c.name.includes('(') && c.name !== 'idle' && c.name !== 'fall' && c.name !== 'graze') c.speed = slide(baked, hooves, c.name).speed;
  return { baked, hooves, stretched, reach, openLoops, withers: a.withers, boneNames: order.map((j) => J.nodes[joints[j]!].name as string) };
}

/**
 * Foot lock. The pack's clips don't move all four hooves back at one speed (in the horse's walk the
 * hind hooves travel back 94 cm a cycle, the front ones 49 cm), so whatever speed the game moves it
 * at, a planted hoof slides. For each leg: its toe (the front-most of its lowest hoof vertices,
 * standing) is held, while down, on a line moving back at the clip's one speed (the mean of the
 * legs' own stance speeds), centred on where it was and lifted out of the ground; the correction
 * blends from one stance to the next over the swing; the leg's last two bones are re-aimed onto it
 * (two-bone IK, bend kept in its own plane). Changes the poses in place.
 */
function lockFeet(
  ps: Pose[],
  parent: number[],
  fix: THREE.Matrix4,
  hooves: Record<LegId, number[]>,
  pos: number[],
  bones: Uint8Array,
  order: number[],
  joints: number[],
  ibm: THREE.Matrix4[],
  idle0: THREE.Matrix4[],
  nodeByName: (name: string) => number,
  legChains: LegChain[],
  round: boolean,
): { short: number; worstCm: number } {
  const DOWN = 0.01;
  const n = ps.length;
  const dt = 1 / ANIMAL_FPS;
  const fixInv = fix.clone().invert();
  const vert = (i: number): THREE.Vector3 => new THREE.Vector3(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
  const nodeOf = (b: number): number => joints[order[b]!]!;
  // Each leg: its lower bone (what the hoof hangs on), the one above, and the toe in the lower bone.
  const stand = idle0.map((m) => fix.clone().multiply(m));
  const legs = {} as Record<LegId, { root: number; ctrl: number; upper: number; lower: number; end: number; pole: number; side: number; toe: THREE.Vector3; verts: number[] }>;
  const children = (node: number): number[] => parent.flatMap((p, i) => (p === node ? [i] : []));
  for (const l of LEGS) {
    const vs = hooves[l];
    const at = vs.map((i) => {
      const p = vert(i).applyMatrix4(stand[bones[i * 2]!]!);
      return [i, p] as const;
    });
    const low = Math.min(...at.map(([, p]) => p.y));
    let best = at[0]!;
    for (const q of at) if (q[1].y < low + 0.015 && (best[1].y >= low + 0.015 || q[1].z > best[1].z)) best = q;
    const b = bones[best[0] * 2]!;
    const ctrl = nodeOf(b);
    const chain = legChains.find((c) => nodeByName(c[0]) === ctrl || nodeByName(c[1]) === ctrl);
    if (!chain) throw new Error(`foot lock: the ${l} hoof hangs on node ${ctrl}, which no leg chain names`);
    const lower = nodeByName(chain[3]);
    const end = children(lower)[0];
    if (end === undefined) throw new Error(`foot lock: ${chain[3]} has no end node`);
    legs[l] = { root: nodeByName(chain[0]), ctrl, upper: nodeByName(chain[2]), lower, end, pole: nodeByName(chain[4]), side: 1, toe: vert(best[0]).applyMatrix4(ibm[order[b]!]!), verts: vs };
  }
  const posOf = (m: THREE.Matrix4): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(m);
  const toeGame = (w: THREE.Matrix4[], l: LegId): THREE.Vector3 => legs[l].toe.clone().applyMatrix4(w[legs[l].ctrl]!).applyMatrix4(fix);
  const lowGame = (w: THREE.Matrix4[], l: LegId): number => {
    let y = Infinity;
    for (const i of legs[l].verts) {
      const b = bones[i * 2]!;
      const m = w[nodeOf(b)]!.clone().multiply(ibm[order[b]!]!);
      y = Math.min(y, vert(i).applyMatrix4(m).applyMatrix4(fix).y);
    }
    return y;
  };
  const worlds = ps.map((p) => worldMatrices(p, parent));
  // Which side of its pole target each knee bends (fore legs toward it, hind legs away), from the
  // clip itself; the IK keeps it there. A near-straight leg's own knee offset is too small to say,
  // and once flipped the knee for a frame (the gallop's landing).
  const poleDir = (w: THREE.Matrix4[], L: (typeof legs)[LegId]): THREE.Vector3 => {
    const A = posOf(w[L.upper]!);
    const u = posOf(w[L.end]!).sub(A).normalize();
    const p = posOf(w[L.pole]!).sub(A);
    return p.sub(u.multiplyScalar(p.dot(u)));
  };
  for (const l of LEGS) {
    const L = legs[l];
    let sum = 0;
    for (const w of worlds) {
      const A = posOf(w[L.upper]!);
      const u = posOf(w[L.end]!).sub(A).normalize();
      const k = posOf(w[L.lower]!).sub(A);
      sum += k.sub(u.multiplyScalar(k.dot(u))).dot(poleDir(w, L));
    }
    L.side = sum < 0 ? -1 : 1;
  }
  const track = {} as Record<LegId, THREE.Vector3[]>;
  const lift = {} as Record<LegId, number[]>;
  const stances = {} as Record<LegId, number[][]>;
  const speeds: number[] = [];
  for (const l of LEGS) {
    track[l] = worlds.map((w) => toeGame(w, l));
    // The lift out of the ground, in the walk eased in over a few frames: the walks' toes dip 1-2 cm in one
    // frame as they push off, and lifting them back as suddenly snapped the knee.
    const raw = worlds.map((w) => Math.max(0, -lowGame(w, l)));
    const ease = round ? LIFT_EASE : 0;
    lift[l] = raw.map((_, f) => {
      let m = 0;
      for (let k = -ease; k <= ease; k++) m = Math.max(m, raw[(f + k + n) % n]! * 0.5 * (1 + Math.cos((Math.PI * k) / (ease + 1))));
      return m;
    });
    const d = track[l].map((p) => p.y < DOWN);
    stances[l] = [];
    if (d.every(Boolean) || !d.some(Boolean)) continue;
    const first = d.findIndex((x) => !x);
    let run: number[] = [];
    for (let k = 1; k <= n; k++) {
      const f = (first + k) % n;
      if (d[f]) run.push(f);
      else if (run.length) (stances[l].push(run), (run = []));
    }
    if (run.length) stances[l].push(run);
    for (const s of stances[l]) if (s.length > 2) speeds.push((track[l][s[0]!]!.z - track[l][s[s.length - 1]!]!.z) / ((s.length - 1) * dt));
  }
  if (!speeds.length) return { short: 0, worstCm: 0 };
  const v = speeds.reduce((x, y) => x + y, 0) / speeds.length;
  const short = new Set<number>();
  let worst = 0;
  for (const l of LEGS) {
    if (!stances[l].length) continue;
    const off: (THREE.Vector3 | null)[] = new Array(n).fill(null);
    for (const s of stances[l]) {
      const zc = s.reduce((x, f) => x + track[l][f]!.z, 0) / s.length;
      const xc = s.reduce((x, f) => x + track[l][f]!.x, 0) / s.length;
      const mid = (s.length - 1) / 2;
      s.forEach((f, k) => {
        const o = track[l][f]!;
        off[f] = new THREE.Vector3(xc - o.x, lift[l][f]!, zc - v * (k - mid) * dt - o.z);
      });
    }
    // Swing: ease from the last stance's end correction to the next one's start.
    const fixed = off.slice();
    for (let f = 0; f < n; f++) {
      if (fixed[f]) continue;
      let a = f;
      let back = 0;
      while (!fixed[a]) ((a = (a - 1 + n) % n), back++);
      let b = f;
      let fwd = 0;
      while (!fixed[b]) ((b = (b + 1) % n), fwd++);
      const t = back / (back + fwd);
      off[f] = fixed[a]!.clone().lerp(fixed[b]!, t * t * (3 - 2 * t)).setY(lift[l][f]!);
    }
    // Round the correction's corners at touchdown and lift-off (each frame averaged with its
    // neighbours): about 1 cm of drift there instead of a pop.
    if (round) {
      const o = off.map((q) => q!.clone());
      off.forEach((q, f) => q!.multiplyScalar(0.5).addScaledVector(o[(f + n - 1) % n]!, 0.25).addScaledVector(o[(f + 1) % n]!, 0.25));
    }
    // The hoof hangs on its IK control bone and that bone's parent, the IK root: move the root
    // (the control rides it); then re-aim the leg's last two bones so the leg's end (its lower
    // bone's end node) moves by the same amount.
    for (let f = 0; f < n; f++) {
      const L = legs[l];
      const shift = track[l][f]!.clone().add(off[f]!).applyMatrix4(fixInv).sub(track[l][f]!.clone().applyMatrix4(fixInv));
      const w = worldMatrices(ps[f]!, parent);
      const moved = new THREE.Matrix4().makeTranslation(shift.x, shift.y, shift.z).multiply(w[L.root]!);
      const local = parent[L.root]! < 0 ? moved : w[parent[L.root]!]!.clone().invert().multiply(moved);
      local.decompose(ps[f]!.t[L.root]!, ps[f]!.r[L.root]!, ps[f]!.s[L.root]!);
      const endLocal = posOf(w[L.end]!).applyMatrix4(w[L.lower]!.clone().invert());
      const goal = posOf(w[L.end]!).add(shift);
      aimLeg(ps[f]!, parent, L.upper, L.lower, endLocal, goal, posOf, poleDir(w, L).multiplyScalar(L.side));
      // The hoof follows its control exactly, so the slide measure can't see a leg that fell short
      // of it: measure the leg's end against its goal here.
      const miss = posOf(worldMatrices(ps[f]!, parent)[L.end]!).distanceTo(goal) * fix.getMaxScaleOnAxis();
      if (miss > 0.005) short.add(f);
      worst = Math.max(worst, miss);
    }
  }
  return { short: short.size, worstCm: worst * 100 };
}

/**
 * Does a looping clip close on itself (last key = first pose) or stop one key short of it (the
 * pack's gallops: the last key is the pose before the first)? Measured, not assumed: the seam's
 * bend (second difference of every node's world position) read both ways; open only when that is
 * clearly smoother. Returns the extra step in seconds, or 0 when the clip closes.
 */
function openStep(g: Gltf, anim: any, poseAt: (t: number) => Pose, parent: number[]): number {
  const keys = Math.max(...anim.samplers.map((sm: any) => g.json.accessors[sm.input].count as number));
  const T = clipSeconds(g, anim);
  if (keys < 3 || T <= 0) return 0;
  const step = T / (keys - 1);
  const at = (t: number): THREE.Vector3[] => worldMatrices(poseAt(t), parent).map((m) => new THREE.Vector3().setFromMatrixPosition(m));
  const [a, b, c, d] = [at(T - step), at(T), at(0), at(step)];
  const bend = (x: THREE.Vector3[], y: THREE.Vector3[], z: THREE.Vector3[]): number => Math.max(...x.map((p, i) => p.clone().sub(y[i]!.clone().multiplyScalar(2)).add(z[i]!).length()));
  const closed = bend(a, c, d);
  const open = Math.max(bend(a, b, c), bend(b, c, d));
  return open < 0.5 * closed ? step : 0;
}

function blendPose(a: Pose, b: Pose, k: number): Pose {
  return {
    t: a.t.map((v, i) => v.clone().lerp(b.t[i]!, k)),
    r: a.r.map((q, i) => q.clone().slerp(b.r[i]!, k)),
    s: a.s.map((v, i) => v.clone().lerp(b.s[i]!, k)),
  };
}

/** Two-bone IK on a pose: re-aim `upper` and `lower` (its child) so `toe` (in lower's space) reaches T. */
function aimLeg(pose: Pose, parent: number[], upper: number, lower: number, toe: THREE.Vector3, T: THREE.Vector3, posOf: (m: THREE.Matrix4) => THREE.Vector3, bend?: THREE.Vector3): void {
  let w = worldMatrices(pose, parent);
  const A = posOf(w[upper]!);
  const B = posOf(w[lower]!);
  const C = toe.clone().applyMatrix4(w[lower]!);
  const l1 = B.distanceTo(A);
  const l2 = C.distanceTo(B);
  const toT = T.clone().sub(A);
  // Soft reach: over the last SOFT of its length the leg straightens ever more slowly instead of
  // hitting a stop (the knee snapped coming off it); the stretch below makes up the rest.
  const soft = SOFT * (l1 + l2);
  const over = toT.length() - (l1 + l2 - soft);
  const d = Math.max(over > 0 ? l1 + l2 - soft * Math.exp(-over / soft) : toT.length(), Math.abs(l1 - l2) * 1.01);
  const u = toT.normalize();
  const ab = B.clone().sub(A);
  // The knee goes toward `bend` (the leg's pole side), or else where it already is.
  const pole = (bend ?? ab).clone().sub(u.clone().multiplyScalar((bend ?? ab).dot(u)));
  if (pole.lengthSq() < 1e-12) return;
  pole.normalize();
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const B2 = A.clone().add(u.clone().multiplyScalar(cos * l1)).add(pole.multiplyScalar(sin * l1));
  turnBone(pose, parent, w, upper, A, new THREE.Quaternion().setFromUnitVectors(ab.normalize(), B2.clone().sub(A).normalize()));
  w = worldMatrices(pose, parent);
  const B3 = posOf(w[lower]!);
  const C3 = toe.clone().applyMatrix4(w[lower]!);
  const far = T.distanceTo(A) > d + 1e-6;
  // Out of reach (a planted hoof a little past the leg's length): aim the lower bone at T itself and
  // stretch it to reach, by at most STRETCH (a few percent on a shin doesn't show; a gap does).
  const goal = far ? T : A.clone().add(u.clone().multiplyScalar(d));
  turnBone(pose, parent, w, lower, B3, new THREE.Quaternion().setFromUnitVectors(C3.clone().sub(B3).normalize(), goal.clone().sub(B3).normalize()));
  if (far) pose.s[lower]!.multiplyScalar(Math.min(STRETCH, T.distanceTo(B3) / C3.distanceTo(B3)));
}
/** Fore and hind hooves standing further apart in height than this (m) are levelled. */
const LEVEL = 0.005;
/** Frames either side over which a sinking hoof's lift eases in. */
const LIFT_EASE = 2;
/** The end share of a leg's length over which it straightens softly. */
const SOFT = 0.015;
/** The most a lower leg may stretch to reach its planted hoof. */
const STRETCH = 1.1;

/** Turn a node by world rotation q about world point p, written back into its local pose. */
function turnBone(pose: Pose, parent: number[], w: THREE.Matrix4[], node: number, p: THREE.Vector3, q: THREE.Quaternion): void {
  const m = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)).multiply(w[node]!);
  const local = parent[node]! < 0 ? m : w[parent[node]!]!.clone().invert().multiply(m);
  local.decompose(pose.t[node]!, pose.r[node]!, pose.s[node]!);
}

function weightsOf(w: ArrayLike<number>, i: number): number {
  return w[i * 2]!;
}

// ---------- foot slide ----------

export interface SlideReport {
  clip: string;
  /** Ground speed the hooves move at while down (m/s, at rate 1). */
  speed: number;
  /** Worst drift of a planted hoof over its stance, against the speed (cm). */
  worstCm: number;
  /** Worst hoof height while it counts as down (cm), and the lowest any hoof goes (cm, < 0 = sinks). */
  liftCm: number;
  lowCm: number;
  stances: number;
}

/**
 * Tracks each hoof's toe (its sole vertex furthest forward in bind) through a clip played in place.
 * A hoof is down while its toe is within 1.5 cm of the ground. `speed` is the median backward
 * speed of down hooves (or the given one); drift is how far a toe strays, over a stance, from a
 * point moving back at that speed.
 */
export function slide(b: Baked, hooves: Record<LegId, number[]>, clipName: string, speed?: number): SlideReport {
  const c = b.clips.find((x) => x.name === clipName)!;
  const fps = b.fps ?? 30;
  const mats = (f: number): THREE.Matrix4[] => matsAt(b, c.start + f);
  // Each hoof's toe: of its vertices within 1.5 cm of its lowest in idle's first frame (standing),
  // the one furthest forward.
  const skinAt = (i: number, m: THREE.Matrix4[]): THREE.Vector3 => {
    const p = new THREE.Vector3(b.positions[i * 3]!, b.positions[i * 3 + 1]!, b.positions[i * 3 + 2]!);
    const w = b.weights[i * 2]! / 255;
    const a = p.clone().applyMatrix4(m[b.bones[i * 2]!]!).multiplyScalar(w);
    if (w < 1) a.add(p.applyMatrix4(m[b.bones[i * 2 + 1]!]!).multiplyScalar(1 - w));
    return a;
  };
  const stand = matsAt(b, b.clips[0]!.start);
  const toeIdx = Object.fromEntries(
    LEGS.map((l) => {
      const ps = hooves[l].map((i) => [i, skinAt(i, stand)] as const);
      const low = Math.min(...ps.map(([, p]) => p.y));
      let best = ps[0]!;
      for (const q of ps) if (q[1].y < low + 0.015 && (best[1].y >= low + 0.015 || q[1].z > best[1].z)) best = q;
      return [l, best[0]];
    }),
  ) as Record<LegId, number>;
  const track = {} as Record<LegId, THREE.Vector3[]>;
  for (const l of LEGS) track[l] = [];
  let low = Infinity;
  for (let f = 0; f < c.count; f++) {
    const m = mats(f);
    for (const l of LEGS) {
      track[l].push(skinAt(toeIdx[l], m));
      for (const v of hooves[l]) low = Math.min(low, skinAt(v, m).y);
    }
  }
  // Stances: runs of down frames (wrapping round the loop).
  const DOWN = 0.008;
  const stances: { leg: LegId; frames: number[] }[] = [];
  for (const l of LEGS) {
    const d = track[l].map((p) => p.y < DOWN);
    if (d.every(Boolean)) {
      stances.push({ leg: l, frames: [...Array(c.count).keys()] });
      continue;
    }
    const first = d.findIndex((x) => !x);
    let run: number[] = [];
    for (let k = 1; k <= c.count; k++) {
      const f = (first + k) % c.count;
      if (d[f]) run.push(f);
      else if (run.length) (stances.push({ leg: l, frames: run }), (run = []));
    }
    if (run.length) stances.push({ leg: l, frames: run });
  }
  const dt = 1 / fps;
  let v = speed;
  if (v === undefined) {
    const vs: number[] = [];
    for (const s of stances) for (let k = 1; k < s.frames.length; k++) vs.push(-(track[s.leg][s.frames[k]!]!.z - track[s.leg][s.frames[k - 1]!]!.z) / dt);
    vs.sort((x, y) => x - y);
    v = vs.length ? vs[vs.length >> 1]! : 0;
  }
  let worst = 0;
  let lift = 0;
  for (const s of stances) {
    const p0 = track[s.leg][s.frames[0]!]!;
    s.frames.forEach((f, k) => {
      const p = track[s.leg][f]!;
      const exp = p0.z - v! * k * dt;
      worst = Math.max(worst, Math.hypot(p.z - exp, p.x - p0.x));
      lift = Math.max(lift, p.y);
    });
  }
  return { clip: clipName, speed: v, worstCm: worst * 100, liftCm: lift * 100, lowCm: low * 100, stances: stances.length };
}

/**
 * A locked clip's planted hooves over their whole stances, taken from the unlocked bake (toe under
 * 1 cm): `slide` drops the frames a hoof hovers over 0.8 cm, so it can't see a hover or a drift that
 * comes with one. Worst drift against the clip's speed, and worst height above the source's (cm).
 */
export function wholeStance(locked: AnimalBake, source: AnimalBake, clipName: string): { driftCm: number; hoverCm: number } {
  const c = locked.baked.clips.find((x) => x.name === clipName)!;
  const skin = (a: AnimalBake, frame: number): Float32Array | number[] => skinPositions(a.baked.positions, a.baked.bones, a.baked.weights, matsAt(a.baked, frame));
  const stand = skin(source, source.baked.clips[0]!.start);
  const S = Array.from({ length: c.count }, (_, f) => skin(source, source.baked.clips.find((x) => x.name === clipName)!.start + f));
  const K = Array.from({ length: c.count }, (_, f) => skin(locked, c.start + f));
  let drift = 0;
  let hover = 0;
  for (const l of LEGS) {
    const vs = source.hooves[l];
    const low = (p: ArrayLike<number>): number => Math.min(...vs.map((i) => p[i * 3 + 1]!));
    const sole = vs.filter((i) => stand[i * 3 + 1]! < low(stand) + 0.015);
    const toe = sole.reduce((x, i) => (stand[i * 3 + 2]! > stand[x * 3 + 2]! ? i : x));
    const down = S.map((p) => p[toe * 3 + 1]! < 0.01);
    const first = down.indexOf(false);
    let ref = NaN;
    let [lo, hi, k] = [0, 0, 0];
    for (let q = 1; q <= c.count; q++) {
      const f = (first + q) % c.count;
      if (!down[f]) {
        ref = NaN;
        continue;
      }
      if (Number.isNaN(ref)) [ref, lo, hi, k] = [K[f]![toe * 3 + 2]!, 0, 0, 0];
      const e = K[f]![toe * 3 + 2]! + (c.speed! * k++) / ANIMAL_FPS - ref;
      [lo, hi] = [Math.min(lo, e), Math.max(hi, e)];
      drift = Math.max(drift, hi - lo);
      hover = Math.max(hover, low(K[f]!) - Math.max(0, low(S[f]!)));
    }
  }
  return { driftCm: drift * 100, hoverCm: hover * 100 };
}

/** The worst one-frame jump in a looping clip (cm): the second difference of every vertex, wrapping round. */
export function worstJump(b: Baked, clipName: string): number {
  const c = b.clips.find((x) => x.name === clipName)!;
  const P = Array.from({ length: c.count }, (_, f) => skinPositions(b.positions, b.bones, b.weights, matsAt(b, c.start + f)));
  let worst = 0;
  for (let f = 0; f < c.count; f++) {
    const [p, q, r] = [P[(f + c.count - 1) % c.count]!, P[f]!, P[(f + 1) % c.count]!];
    for (let i = 0; i < q.length; i += 3) worst = Math.max(worst, Math.hypot(p[i]! - 2 * q[i]! + r[i]!, p[i + 1]! - 2 * q[i + 1]! + r[i + 1]!, p[i + 2]! - 2 * q[i + 2]! + r[i + 2]!));
  }
  return worst * 100;
}

/** Every bone's matrix at one absolute frame of a bake. */
export function matsAt(b: Baked, frame: number): THREE.Matrix4[] {
  const out: THREE.Matrix4[] = [];
  const e = b.frames;
  for (let j = 0; j < b.boneCount; j++) {
    const o = (frame * b.boneCount + j) * 12;
    out.push(new THREE.Matrix4().set(e[o]!, e[o + 1]!, e[o + 2]!, e[o + 3]!, e[o + 4]!, e[o + 5]!, e[o + 6]!, e[o + 7]!, e[o + 8]!, e[o + 9]!, e[o + 10]!, e[o + 11]!, 0, 0, 0, 1));
  }
  return out;
}
