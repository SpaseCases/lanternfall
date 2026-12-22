// Army look study: the cavalry. A knight dressed for the saddle on the game's own horse (mount.ts),
// the lance upright at his side or lowered under his arm, the shield on the rein arm. Only the rider is made
// here; the horse is read from the game's file and never changed.

import { add, norm, sub, type Soup, type V3 } from '../mesh.ts';
import { join } from '../soft.ts';
import { buildFighter, rollFighter, type Fighter } from './cast.ts';
import { chest, dirs, hold, lean, shieldTo } from './moments.ts';
import { horse, ride } from './mount.ts';
import { bones, org, qfrom, sample, turn, type Pose } from './rig.ts';
import { pose, type Rigged } from './skin.ts';
import { HOLD } from './weapons.ts';

export type Carry = 'up' | 'low';
/** How he sits: the hips above the horse's back and ahead of 7g's seat, and where thigh, calf and foot point (his left). */
export const SEAT = { up: 0.115, ahead: -0.036, thigh: [0.66, -0.37, 0.8] as V3, calf: [-0.138, -1, -0.294] as V3, foot: [0.2, -0.12, 1] as V3 };
/** The lance: the grip (from the right shoulder), where it points, the elbow; the rein hand on the chest, the shield's face. */
export const LANCED: Record<Carry, { at: V3; f: V3; elbow: V3; rein: V3; pole: V3; face: V3; lean: number }> = {
  up: { at: [-0.289, -0.349, 0.254], f: [-0.049, 1, 0.08], elbow: [-0.662, -0.591, -0.512], rein: [0.271, 1.295, 0.256], pole: [0.803, -0.507, -0.735], face: [1.649, 0.002, 0.296], lean: 2 },
  low: { at: [-0.063, -0.31, 0.049], f: [0.02, -0.007, 1], elbow: [-0.882, -0.581, 0.143], rein: [0.276, 1.325, 0.252], pole: [0.694, -0.421, -0.659], face: [0.849, 0, 0.296], lean: 9 },
};
const flip = (v: V3, s: number): V3 => [v[0] * s, v[1], v[2]];

/** One of the cavalry: a knight's three helms, a lance for the sword. */
export const cavalry = (seed: number, kit: number, more: Partial<Fighter> = {}): Fighter => rollFighter('knight', seed, { kit, right: 'lance', shield: 'cross', height: 1, mounted: true, ...more });

/** Seated, in his own space (feet where a standing man's would be), then moved so that his hips are at the origin. */
export function seated(carry: Carry): { pose: Pose; hips: V3 } {
  const p = sample('Idle_Loop', 0.35), K = LANCED[carry];
  // The hips square and level, the legs astride.
  for (const s of [1, -1]) {
    const e = s > 0 ? 'l' : 'r';
    for (const [bone, next, want] of [[`thigh_${e}`, `calf_${e}`, SEAT.thigh], [`calf_${e}`, `foot_${e}`, SEAT.calf], [`foot_${e}`, `ball_${e}`, SEAT.foot]] as [string, string, V3][]) {
      const b = bones(p);
      turn(p, bone, qfrom(norm(sub(org(b, next), org(b, bone))), norm(flip(want, s))));
    }
  }
  if (K.lean) lean(p, K.lean);
  const b = bones(p), d = dirs(b);
  hold(p, -1, add(org(b, 'upperarm_r'), K.at), norm(K.f), HOLD.lance, K.elbow, undefined, 0, 40);
  shieldTo(p, chest(b, K.rein), d(K.pole), d(K.face));
  return { pose: p, hips: org(bones(p), 'pelvis') };
}

export interface Mounted { soup: Soup; man: Soup; r: Rigged; beast: Soup }
/** The pair at a moment of one of the horse's clips. */
export function mounted(f: Fighter, carry: Carry, gait = 'idle', t = 0, dirs_ = 48): Mounted {
  const h = horse(), { pose: p, hips } = seated(carry), r = buildFighter(carry === 'low' ? { ...f, fly: 1.0 } : f, { dirs: dirs_ });
  const at = h.at(gait, t), man = ride(pose(r, bones(p)), at.saddle, add(sub(h.seat, hips), [0, SEAT.up, SEAT.ahead]));
  return { soup: join([man, at.soup]), man, r, beast: at.soup };
}

const CELL = 0.02;
type Hide = { side: Map<string, number>; top: Map<string, number> };
const hides = new Map<Soup, Hide>();
/** The horse's hide at one moment: how far out it stands on each side, and how high. */
function hide(beast: Soup): Hide {
  const kept = hides.get(beast);
  if (kept) return kept;
  const side = new Map<string, number>(), top = new Map<string, number>(), H = beast.pos;
  const put = (o: Map<string, number>, k: string, v: number): void => { if (v > (o.get(k) ?? -9)) o.set(k, v); };
  for (let t = 0; t < H.length; t += 9) {
    const P = [0, 3, 6].map((k): V3 => [H[t + k]!, H[t + k + 1]!, H[t + k + 2]!]);
    // Only the trunk, neck and head: he is nowhere near the legs.
    if (Math.max(...P.map((p) => p[1])) < 0.85) continue;
    const n = Math.max(1, Math.ceil(Math.max(...[[0, 1], [1, 2], [2, 0]].map(([a, b]) => Math.hypot(...sub(P[a!]!, P[b!]!)))) / (CELL * 0.7)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const a = i / n, b = j / n, p = [0, 1, 2].map((k) => P[0]![k]! * (1 - a - b) + P[1]![k]! * a + P[2]![k]! * b) as V3;
      put(side, `${p[0] > 0 ? 1 : 0},${Math.round(p[1] / CELL)},${Math.round(p[2] / CELL)}`, Math.abs(p[0]));
      put(top, `${Math.round(p[0] / CELL)},${Math.round(p[2] / CELL)}`, p[1]);
    }
  }
  const h = { side, top };
  hides.set(beast, h);
  return h;
}
/** How deep the rider and his gear go into the horse, metres, by part: under its hide from the side and from above. */
export function sunk(m: Pick<Mounted, 'man' | 'r' | 'beast'>): Map<string, number> {
  const { side, top } = hide(m.beast), o = new Map<string, number>(), M = m.man.pos;
  for (let t = 0; t < M.length / 9; t++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0.5, 0.5], [0.5, 0], [0, 0.5], [0.33, 0.33]] as const) {
    const p = [0, 1, 2].map((k) => M[t * 9 + k]! * (1 - a - b) + M[t * 9 + 3 + k]! * a + M[t * 9 + 6 + k]! * b) as V3;
    const w = side.get(`${p[0] > 0 ? 1 : 0},${Math.round(p[1] / CELL)},${Math.round(p[2] / CELL)}`), h = top.get(`${Math.round(p[0] / CELL)},${Math.round(p[2] / CELL)}`);
    if (w === undefined || h === undefined) continue;
    const d = Math.min(w - Math.abs(p[0]), h - p[1]), k = `${m.r.kind[t]}/${m.r.part[t]}`;
    if (d > (o.get(k) ?? 0)) o.set(k, d);
  }
  return o;
}
