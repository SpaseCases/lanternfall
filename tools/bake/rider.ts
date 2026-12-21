// 7g: a rider on an animal. One crowd file holds both meshes; the rider's bones follow the
// animal's saddle bone frame by frame, so the pair is one instance (one draw per kind, always in
// step) and plays the animal's clips. The rider keeps one loop (a seated idle) over every clip.

import * as THREE from 'three';
import { pushMatrix, skinPositions, type Baked } from './crowdFile.ts';
import { matsAt } from './animals.ts';

export interface MountSpec {
  /** The animal bone the saddle rides (a back bone). */
  saddleBone: number;
  /** The rider's clip to loop (by name) and its pelvis bone. */
  riderClip: string;
  pelvisBone: number;
  /** Fine placement after the seat is found (metres, animal space): +z forward, +y up. */
  nudge?: [number, number, number];
}

export interface Mounted {
  baked: Baked;
  /** Where the seat sits on the animal at rest (metres). */
  seat: THREE.Vector3;
}

export function mountRider(animal: Baked, rider: Baked, m: MountSpec): Mounted {
  const nA = animal.positions.length / 3;
  const nR = rider.positions.length / 3;
  const rc = rider.clips.find((c) => c.name === m.riderClip);
  if (!rc) throw new Error(`rider has no clip ${m.riderClip}`);
  const rFps = rider.fps ?? 30;
  const aFps = animal.fps ?? 30;

  // The saddle: along the back over the saddle bone (its vertices' mean z, plus the nudge), the
  // top of the whole mesh in a 24 cm by 20 cm patch round the spine, at rest. (7g: the saddle
  // bone's own vertices sit 15 cm under the hide there, which sank the rider into the horse.)
  const nudge = m.nudge ?? [0, 0, 0];
  let zs = 0;
  let zn = 0;
  for (let i = 0; i < nA; i++) {
    if (animal.bones[i * 2] !== m.saddleBone || animal.weights[i * 2]! < 200) continue;
    zs += animal.positions[i * 3 + 2]!;
    zn++;
  }
  const seatZ = zs / Math.max(1, zn) + nudge[2];
  let top = -Infinity;
  for (let i = 0; i < nA; i++) {
    if (Math.abs(animal.positions[i * 3]!) > 0.1 || Math.abs(animal.positions[i * 3 + 2]! - seatZ) > 0.12) continue;
    top = Math.max(top, animal.positions[i * 3 + 1]!);
  }
  if (!Number.isFinite(top)) throw new Error('mountRider: no back under the seat');
  const seat = new THREE.Vector3(0, top, seatZ);
  // The rider's seat: the lowest point of the pelvis in the clip's first frame, centred under it.
  const sp = skinPositions(rider.positions, rider.bones, rider.weights, matsAt(rider, rc.start));
  let low = Infinity;
  const pc = new THREE.Vector3();
  let pn = 0;
  for (let i = 0; i < nR; i++) {
    if (rider.bones[i * 2] !== m.pelvisBone) continue;
    low = Math.min(low, sp[i * 3 + 1]!);
    pc.add(new THREE.Vector3(sp[i * 3]!, 0, sp[i * 3 + 2]!));
    pn++;
  }
  pc.divideScalar(Math.max(1, pn));
  const place = new THREE.Matrix4().makeTranslation(seat.x - pc.x + nudge[0], seat.y - low + nudge[1], seat.z - pc.z);

  const frames: number[] = [];
  const I = new THREE.Matrix4();
  const total = animal.frames.length / 12 / animal.boneCount;
  // Each frame's time within its clip, so the rider's loop restarts with every clip.
  const timeOf = new Float32Array(total);
  for (const c of animal.clips) for (let f = 0; f < c.count; f++) timeOf[c.start + f] = f / aFps;
  for (let f = 0; f < total; f++) {
    const a = matsAt(animal, f);
    for (const x of a) pushMatrix(frames, I, x);
    const r = matsAt(rider, rc.start + (Math.floor(timeOf[f]! * rFps) % rc.count));
    const carry = a[m.saddleBone]!.clone().multiply(place);
    for (const x of r) pushMatrix(frames, I, carry.clone().multiply(x));
  }

  const cat = <T extends Float32Array | Uint8Array | Uint32Array>(A: T, B: T, make: (n: number) => T): T => {
    const out = make(A.length + B.length);
    out.set(A, 0);
    out.set(B, A.length);
    return out;
  };
  const rBones = rider.bones.map((b) => b + animal.boneCount);
  const rIndex = rider.index.map((i) => i + nA);
  if (animal.boneCount + rider.boneCount > 255) throw new Error('too many bones for a Uint8 bone index');
  return {
    seat,
    baked: {
      positions: cat(animal.positions, rider.positions, (n) => new Float32Array(n)),
      normals: cat(animal.normals, rider.normals, (n) => new Float32Array(n)),
      colors: cat(animal.colors, rider.colors, (n) => new Uint8Array(n)),
      bones: cat(animal.bones, new Uint8Array(rBones), (n) => new Uint8Array(n)),
      weights: cat(animal.weights, rider.weights, (n) => new Uint8Array(n)),
      index: cat(animal.index, new Uint32Array(rIndex), (n) => new Uint32Array(n)),
      slots: rider.slots ? cat(new Uint8Array(nA), rider.slots, (n) => new Uint8Array(n)) : undefined,
      frames: new Float32Array(frames),
      boneCount: animal.boneCount + rider.boneCount,
      clips: animal.clips.map((c) => ({ ...c })),
      fps: aFps,
    },
  };
}
