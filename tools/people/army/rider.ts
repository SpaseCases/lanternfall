// Army look study: the cavalry. A knight dressed for the saddle on the game's own horse (mount.ts),
// the lance upright at his side or lowered under his arm, the shield on the rein arm. He sits in a war
// saddle, feet in the stirrups, reins from the bit to his fist (tack.ts, rein.ts). Only the rider and what the
// horse wears are made here; the horse is read from the game's file and never changed. How the two move: ridden.ts.

import { add, mad, norm, sub, type Soup, type V3 } from '../mesh.ts';
import { barding } from './barding.ts';
import { buildFighter, rollFighter, tintsOf, type Fighter } from './cast.ts';
import { fighterOf, KINDS } from './clips.ts';
import { chest, dirs, hold, lean, shieldTo } from './moments.ts';
import { horse } from './mount.ts';
import { carried, gripNow } from './pose.ts';
import { bones, mv, org, qfrom, sample, turn, type Pose } from './rig.ts';
import { pose, type Rigged } from './skin.ts';
import { buildTack, finishTack, type Foot } from './tack.ts';
import { HOLD, shieldFrame } from './weapons.ts';

export type Carry = 'up' | 'low';
/** How he sits: the hips above the horse's back and ahead of 7g's seat, and where thigh, calf and foot point (his left). */
export const SEAT = { up: 0.161, ahead: -0.012, thigh: [0.75, -0.37, 0.8] as V3, calf: [-0.105, -1, -0.294] as V3, foot: [0.2, -0.12, 1] as V3 };
/** The lance: the grip (from the right shoulder), where it points, the elbow; the rein hand on the chest, the shield's face. */
export const LANCED: Record<Carry, { at: V3; f: V3; elbow: V3; rein: V3; pole: V3; face: V3; lean: number }> = {
  up: { at: [-0.325, -0.349, 0.254], f: [-0.049, 1, 0.08], elbow: [-0.662, -0.591, -0.512], rein: [0.285, 1.36, 0.27], pole: [0.803, -0.507, -0.735], face: [1.649, 0.002, 0.296], lean: 2 },
  low: { at: [-0.1, -0.26, 0.05], f: [0.02, -0.007, 1], elbow: [-0.882, -0.581, 0.143], rein: [0.3, 1.375, 0.27], pole: [0.694, -0.421, -0.659], face: [0.849, 0, 0.296], lean: 9 },
};
const flip = (v: V3, s: number): V3 => [v[0] * s, v[1], v[2]];

/** One of the cavalry: a knight's three helms, a lance for the sword. */
export const cavalry = (seed: number, kit: number, more: Partial<Fighter> = {}): Fighter => rollFighter('knight', seed, { kit, right: 'lance', shield: 'cross', height: 1, mounted: true, ...more });

/** 8b: the general in the saddle. */
export const generalRider = (right: 'general-sword' | 'lance'): Fighter => rollFighter('general', 1, { right, shield: 'general', mounted: true, height: 1, girth: 1.06, quiver: false });
/** 8: a raider horseman: a reaver with a lance and a round board shield. */
export const raiderRider = (kit: number): Fighter => rollFighter('reaver', 2 + kit, { kit, right: 'lance', left: null, shield: kit ? 'round-half' : 'round-rays', height: 1, girth: 1.0, mounted: true });

/** 34: the Red Rider on his horse: the same man as on foot (clips.ts), his sabre where the lance was. */
export const lordRider = (): Fighter => ({ ...fighterOf(KINDS['lord-rider'][0]!), mounted: true });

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

/** Where he goes on the horse at rest. */
export const place = (hips: V3): V3 => add(sub(horse().seat, hips), [0, SEAT.up, SEAT.ahead]);
/** His boots on the horse at rest, the right one laid over the left: what the stirrups are fitted to. */
export function boot(): Foot {
  const { pose: p, hips } = seated('up'), b = bones(p), by = place(hips), r = buildFighter(cavalry(1, 0), { dirs: 24, whole: true }), s = pose(r, b), shoe: V3[] = [];
  r.kind.forEach((k, t) => { if (k === 'leg' && r.part[t] === 'shoe') for (let c = 0; c < 9; c += 3) shoe.push(add([Math.abs(s.pos[t * 9 + c]!), s.pos[t * 9 + c + 1]!, s.pos[t * 9 + c + 2]!], by)); });
  const ball = add(org(b, 'ball_l'), by), foot = add(org(b, 'foot_l'), by), calf = add(org(b, 'calf_l'), by);
  return { shoe, ball: mad(ball, norm(sub(ball, foot)), -0.012), f: SEAT.foot, up: sub(calf, foot) };
}
const worn = new Map<string, Rigged>();
/** The horse's tack in his crest's colours. */
export function tackFor(f: Fighter, dirs_ = 48, war = false): Rigged {
  const t = tintsOf(f), k = `${t[5]},${t[6]},${dirs_},${war}`, v = worn.get(k) ?? finishTack(buildTack(boot(), undefined, war ? barding : undefined), t, dirs_);
  worn.set(k, v);
  return v;
}
/** Where the reins leave his fist, on the horse at rest: out under the little finger. */
export function reinHand(p: Pose, hips: V3): V3 {
  const b = bones(p), g = gripNow(b, 1, HOLD.sword), out = mv(carried(b, 'lowerarm_l'), shieldFrame().z);
  // Beside the shield's grip, on his side of it.
  return add(mad(mad(g.o, g.y, -0.05), out, -0.042), place(hips));
}
const men = new Map<string, Rigged>();
export const dressed = (f: Fighter, dirs_: number): Rigged => { const k = JSON.stringify([f, dirs_]), v = men.get(k) ?? buildFighter(f, { dirs: dirs_ }); men.set(k, v); return v; };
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
export function sunk(m: { man: Soup; r: Pick<Rigged, 'kind' | 'part'>; beast: Soup }): Map<string, number> {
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
