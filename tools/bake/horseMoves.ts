// 7g: the movements Quaternius's animal pack doesn't have, made on its own rig: a trot and a rear.
// Hooves first: each hoof is put where it should be (planted ones exactly), the leg is solved onto
// it (legs.ts), and the body, neck and tail move over them. Lengths are in the rig's own units
// (`scale` metres each); angles in degrees about x: negative lifts the nose, positive the heel.
import * as THREE from 'three';
import { clonePose, worldMatrices, type Pose } from './gltf.ts';
import { aimLeg, posOf, putNode, turnBone } from './legs.ts';
import type { LegId } from './quadruped.ts';

export interface MoveRig {
  /** Standing: the movement is built on this pose, and the rear starts and ends in it. */
  idle: Pose;
  parent: number[];
  node(name: string): number;
  /** Each hoof's toe, standing. */
  toes: Record<LegId, THREE.Vector3>;
  scale: number;
  fps: number;
}
export type MoveName = 'trot' | 'rear';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const turn = (deg: number, axis = X): THREE.Quaternion => new THREE.Quaternion().setFromAxisAngle(axis, (deg * Math.PI) / 180);
const about = (p: THREE.Vector3, q: THREE.Quaternion): THREE.Matrix4 =>
  new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
const smooth = (a: number, b: number, t: number): number => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };

/** A curve through [time, value] keys that never overshoots them (flat stays flat); `period` makes it a loop. */
export function curve(keys: [number, number][], period = 0): (t: number) => number {
  const k = period ? [[keys.at(-1)![0] - period, keys.at(-1)![1]] as [number, number], ...keys, [keys[0]![0] + period, keys[0]![1]] as [number, number], [keys[1]![0] + period, keys[1]![1]] as [number, number]] : keys;
  const d = k.slice(1).map(([t, v], i) => (v - k[i]![1]) / (t - k[i]![0]));
  const m = k.map((_, i) => { const a = d[i - 1], b = d[i]; return a === undefined || b === undefined || a * b <= 0 ? 0 : (2 * a * b) / (a + b); });
  return (t) => {
    if (period) t = (((t - keys[0]![0]) % period) + period) % period + keys[0]![0];
    if (t <= k[0]![0]) return k[0]![1];
    if (t >= k.at(-1)![0]) return k.at(-1)![1];
    let i = 0;
    while (t > k[i + 1]![0]) i++;
    const h = k[i + 1]![0] - k[i]![0], u = (t - k[i]![0]) / h, a = 1 - u;
    return k[i]![1] * a * a * (1 + 2 * u) + k[i + 1]![1] * u * u * (3 - 2 * u) + h * (m[i]! * u * a * a - m[i + 1]! * u * u * a);
  };
}

interface Leg { id: LegId; fore: boolean; root: number; ctrl: number; upper: number; lower: number; hip: number; toe: THREE.Vector3; root0: THREE.Matrix4; ctrl0: THREE.Matrix4; end: THREE.Vector3; lower0: THREE.Matrix4 }

/** The rig with its legs named, and the few things a movement does to a pose. */
function stage(r: MoveRig) {
  const w0 = worldMatrices(r.idle, r.parent);
  const legs: Leg[] = (['fl', 'fr', 'hl', 'hr'] as const).map((id) => {
    const fore = id[0] === 'f', s = id[1] === 'l' ? 'L' : 'R', n = (a: string, b: string): number => r.node(`${fore ? a : b}.${s}`);
    const root = n('IKFrontLeg', 'IKBackLeg'), lower = n('FrontLowerLeg', 'BackLowerLeg');
    const end = posOf(w0[r.parent.indexOf(lower)]!).applyMatrix4(w0[lower]!.clone().invert());
    return { id, fore, root, ctrl: n('FF', 'FFB'), upper: n('FrontUpperLeg', 'BackUpperLeg'), lower, hip: n('FrontShoulder', 'BackLeg'), toe: r.toes[id], root0: w0[root]!, ctrl0: w0[r.parent.indexOf(root)]!, end, lower0: w0[lower]! };
  });
  const world = (p: Pose): THREE.Matrix4[] => worldMatrices(p, r.parent);
  return {
    w0, legs, world,
    /** Turn a bone about its own joint, in the world. */
    turn(p: Pose, name: string | number, deg: number, axis = X): void { const n = typeof name === 'string' ? r.node(name) : name, w = world(p); turnBone(p, r.parent, w, n, posOf(w[n]!), turn(deg, axis)); },
    /** Move the whole body: turned about a point, then shifted. */
    body(p: Pose, at: THREE.Vector3, q: THREE.Quaternion, by: THREE.Vector3): void { const n = r.node('Body'), w = world(p); putNode(p, r.parent, w, n, new THREE.Matrix4().makeTranslation(by.x, by.y, by.z).multiply(about(at, q)).multiply(w[n]!)); },
    /** Stand a leg on its hoof: the toe at `toe`, the heel up by `heel`, the pastern sunk back by `sink`. */
    stand(p: Pose, l: Leg, toe: THREE.Vector3, heel: number, sink = 0): void {
      const hoof = new THREE.Matrix4().makeTranslation(toe.x - l.toe.x, toe.y - l.toe.y, toe.z - l.toe.z).multiply(about(l.toe, turn(heel)));
      const ctrl = hoof.clone().multiply(l.ctrl0), root = about(posOf(ctrl), turn(-sink)).multiply(hoof).multiply(l.root0);
      putNode(p, r.parent, world(p), l.root, root);
      putNode(p, r.parent, world(p), l.ctrl, ctrl);
      aimLeg(p, r.parent, l.upper, l.lower, l.end, posOf(root), l.fore ? Z : Z.clone().negate());
    },
    /** How far a leg falls short of standing with its toe there: the toe pulled in along the leg by that much, softly, so it lifts as the body leaves it. */
    within(p: Pose, l: Leg, toe: THREE.Vector3): THREE.Vector3 {
      const w = world(p), hip = posOf(w[l.upper]!), knee = posOf(w[l.lower]!), len = (hip.distanceTo(knee) + l.end.clone().applyMatrix4(w[l.lower]!).distanceTo(knee)) * 0.998;
      const to = posOf(l.root0).add(toe).sub(l.toe).sub(hip), over = to.length() - len, ease = 0.05;
      return over < -ease ? toe : toe.clone().addScaledVector(to.normalize(), -(over > ease ? over : (over + ease) ** 2 / (4 * ease)));
    },
    /** Hang a hoof off the end of its leg as it is, bent back by `flex` at the fetlock. */
    hang(p: Pose, l: Leg, flex: number): void {
      const w = world(p), m = w[l.lower]!.clone().multiply(l.lower0.clone().invert()), end = l.end.clone().applyMatrix4(w[l.lower]!);
      putNode(p, r.parent, w, l.root, about(end, new THREE.Quaternion().setFromAxisAngle(X, (flex * Math.PI) / 180)).multiply(m).multiply(l.root0));
    },
  };
}

/** The trot: diagonal pairs, each down for DUTY of the stride with all four off the ground between, the body rising twice a stride. */
export const TROT = { seconds: 0.65, speed: 2.2, duty: 0.36, mid: -0.09, land: 20, landAt: 0.517, tuck: 56, low: -0.072, lift: 0.37, free: 0.97, trail: 0.9 };
function trot(r: MoveRig): Pose[] {
  const S = stage(r), n = Math.round(TROT.seconds * r.fps), T = n / r.fps, span = (TROT.speed * T * TROT.duty) / r.scale, swing = 1 - TROT.duty;
  // The heel: flat while it carries, rolling over the toe as it leaves, folded under in the swing, reaching out again to land flat.
  const D = TROT.duty;
  const foreHeel = curve([[0, 0], [D * 0.68, 0], [D, 22], [D + 0.17, 100], [D + 0.33, TROT.tuck], [D + TROT.landAt, TROT.land], [0.96, -3], [0.99, 0]], 1);
  const hindHeel = curve([[0, 0], [D * 0.66, 0], [D, 32], [D + 0.16, 74], [D + 0.34, 44], [D + 0.5, 4], [0.95, -4], [0.985, 0]], 1);
  const poses: Pose[] = [];
  for (let f = 0; f < n; f++) {
    const p = clonePose(r.idle), t = f / n, C = (k: number, at: number): number => Math.cos(2 * Math.PI * k * (t - at));
    // Two bobs a stride: lowest as a pair carries, highest in the air between pairs.
    const up = -C(2, D / 2), side = C(1, D / 2);
    S.body(p, new THREE.Vector3(0, 2.9, 0), turn(0.8 * C(2, 0.08)).multiply(turn(1.6 * side, Y)).multiply(turn(1.1 * side, Z)), new THREE.Vector3(0.018 * side, TROT.low + 0.055 * up, 0.02 * C(2, 0.32)));
    S.turn(p, 'Torso3', -1.2 * side, Y);
    // Head and neck: carried up and round, nearly still, nodding a little against the body.
    S.turn(p, 'Neck1', -9 + 1.4 * C(2, D / 2 + 0.06));
    S.turn(p, 'Neck2', -3 + 0.8 * C(2, D / 2 + 0.1));
    S.turn(p, 'Head', 13 - 2 * C(2, D / 2 + 0.12));
    for (const e of ['L', 'R']) S.turn(p, `Ear1.${e}`, 5 + 5 * C(2, D / 2 + 0.2));
    // The tail streams: held out, bouncing with the body and swinging side to side, later down its length.
    ['Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6'].forEach((b, i) => {
      S.turn(p, b, [10, 15, 9, 3, -2][i]! + (2.2 + i) * C(2, D / 2 + 0.12 + i * 0.07));
      S.turn(p, b, (1.2 + i * 0.9) * C(1, 0.1 + i * 0.09), Z);
    });
    for (const l of S.legs) {
      const u = (t + (l.id === 'fl' || l.id === 'hr' ? 0 : 0.5)) % 1, mid = l.toe.z + (l.fore ? TROT.mid : 0.12);
      const toe = l.toe.clone();
      if (u < D) toe.z = mid + span * (0.5 - u / D);
      else {
        // Swing: leaves and lands at the ground's own speed, so nothing snaps.
        const s = (u - D) / swing, v = (-span / D) * swing, a = 1 - s;
        toe.z = mid + span * (-0.5 * a * a * (1 + 2 * s) + 0.5 * s * s * (3 - 2 * s)) + TROT.trail * v * (s * a * a - s * s * a) + (1 - TROT.trail) * v * (s * a ** 5 - s ** 5 * a);
        toe.y += (l.fore ? TROT.lift : 0.3) * Math.sin(Math.PI * s ** 0.85) ** 2;
      }
      const heel = (l.fore ? foreHeel : hindHeel)(u);
      if (heel < 0) toe.y += Math.sin((-heel * Math.PI) / 180) * 0.45;
      // Thigh and shoulder blade go with the leg.
      const reach = toe.z - mid;
      S.turn(p, l.hip, l.fore ? -9 * reach : -19 * reach - (u > D ? 10 * Math.sin(Math.PI * ((u - D) / swing)) ** 2 : 0));
      // Reaching ahead before it lands, a fore leg goes no further than it is long.
      const free = u > D ? smooth(D, D + 0.2, u) * (1 - smooth(TROT.free, 1, u)) : 0;
      if (l.fore && free) toe.lerp(S.within(p, l, toe), free);
      S.stand(p, l, toe, heel, u < D ? 26 * Math.sin(Math.PI * (u / D)) ** 2 : 0);
    }
    poses.push(p);
  }
  return poses;
}

/** The rear: sinks onto its haunches, comes up, strikes out with the fore hooves in turn, drops and takes the landing. */
function rear(r: MoveRig): Pose[] {
  const S = stage(r), hip0 = posOf(S.w0[r.node('BackLeg.L')]!).setX(0), n = Math.round(2.6 * r.fps), poses: Pose[] = [];
  const pitch = curve([[0, 0], [0.32, -3.6], [0.5, -10], [0.95, -45], [1.2, -49], [1.55, -45], [1.8, -27], [1.98, -4], [2.1, 1], [2.35, 0.3], [2.6, 0]]);
  const back = curve([[0, 0], [0.34, -0.22], [0.95, -0.78], [1.25, -0.84], [1.55, -0.76], [1.98, -0.1], [2.1, 0.05], [2.6, 0]]);
  const down = curve([[0, 0], [0.34, -0.22], [0.95, -0.5], [1.25, -0.42], [1.55, -0.5], [1.98, -0.13], [2.12, -0.1], [2.6, 0]]);
  const neck = curve([[0, 0], [0.28, 9], [0.6, -12], [0.95, 6], [1.3, 12], [1.6, 8], [1.95, -7], [2.14, 7], [2.6, 0]]);
  const poll = curve([[0, 0], [0.3, 6], [0.6, 4], [0.95, 20], [1.3, 26], [1.6, 20], [2.0, 4], [2.15, 6], [2.6, 0]]);
  for (let f = 0; f < n; f++) {
    // The last frame runs into the first: both stand in the idle pose.
    const t = (f / n) * 2.6, p = clonePose(r.idle), a = pitch(t), high = smooth(0.5, 0.95, t) * (1 - smooth(1.6, 1.98, t));
    S.body(p, hip0, turn(a), new THREE.Vector3(0, down(t), back(t)));
    for (const b of ['Torso2', 'Torso3']) S.turn(p, b, -2 * high);
    for (const b of ['Neck1', 'Neck2', 'Neck3']) S.turn(p, b, neck(t));
    S.turn(p, 'Head', poll(t));
    for (const e of ['L', 'R']) S.turn(p, `Ear1.${e}`, -32 * high);
    // The tail hangs from the raised croup, clear of the hocks, and swishes.
    ['Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6'].forEach((b, i) => {
      S.turn(p, b, (-a * [0.55, 0.35, 0.2, 0.1, 0.05][i]!) + 3 * high * Math.sin(5 * t - i * 0.7));
      S.turn(p, b, 5 * high * Math.sin(4.2 * t - i * 0.6), Z);
    });
    for (const l of S.legs) {
      if (!l.fore) {
        S.turn(p, l.hip, 12 * high);
        S.stand(p, l, l.toe, 0);
        continue;
      }
      // Planted until it lifts, then folded under the chest, one striking out while the other tucks.
      const late = l.id === 'fl' ? 0 : 0.05, w = smooth(0.42 + late, 0.84 + late, t) * (1 - smooth(1.6 + late, 1.9 + late, t)), beat = 0.5 - 0.5 * Math.cos(2 * Math.PI * ((t - 0.9) / 0.62 + (l.id === 'fl' ? 0 : 0.5)));
      const planted = clonePose(p);
      S.stand(planted, l, S.within(planted, l, l.toe), 0);
      if (w === 0) { Object.assign(p, planted); continue; }
      const free = clonePose(p);
      S.turn(free, l.upper, -38 - 16 * beat);
      S.turn(free, l.lower, 112 - 58 * beat);
      const q = p, rel = new THREE.Quaternion();
      for (const b of [l.upper, l.lower]) { q.r[b]!.copy(planted.r[b]!).slerp(free.r[b]!, w); q.s[b]!.copy(planted.s[b]!).lerp(free.s[b]!, w); q.t[b]!.copy(planted.t[b]!).lerp(free.t[b]!, w); }
      // The hoof: how it stood against the cannon bone, going over to hanging folded from it.
      S.hang(q, l, 0);
      const hung = S.world(q)[l.root]!, flat = S.world(planted), cannon = flat[l.lower]!.clone().multiply(l.lower0.clone().invert()).multiply(l.root0);
      rel.setFromRotationMatrix(flat[l.root]!).multiply(new THREE.Quaternion().setFromRotationMatrix(cannon).invert());
      rel.slerp(turn(52 - 26 * beat), w);
      putNode(q, r.parent, S.world(q), l.root, about(l.end.clone().applyMatrix4(S.world(q)[l.lower]!), rel).multiply(hung));
    }
    poses.push(p);
  }
  return poses;
}

export const MOVES: Record<MoveName, (r: MoveRig) => Pose[]> = { trot, rear };
