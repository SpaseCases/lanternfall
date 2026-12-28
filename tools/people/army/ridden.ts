// 7g: the lance rider in motion. One rigged figure (the man, what the horse wears, the reins, the pennon), every
// corner on two bones at most, and those bones in every frame of the horse's movements. The pictures, the clipping
// check (tools/tack-check.ts) and the game's files (tools/bake-riders.ts) all read it from here, so what is checked
// is what is drawn. The horse is a body of its own: any coat carries him, playing the same movement from the same start.

import { add, cross, dot, len, mad, mul, norm, sub, type Soup, type V3 } from '../mesh.ts';
import { join } from '../soft.ts';
import type { Fighter } from './cast.ts';
import { gripFrame } from './hand.ts';
import { horse, type Horse } from './mount.ts';
import { carried } from './pose.ts';
import { REIN, rope, Solid } from './rein.ts';
import { cavalry, dressed, place, reinHand, seated, tackFor, type Carry } from './rider.ts';
import { bones, minv, mm, mp, mv, qaxis, qinv, qmul, qnorm, rotOf, slerp, trs, turn, type M, type Pose, type Q } from './rig.ts';
import { bend, merge, type Rigged } from './skin.ts';
import { BIT, HEAD, SADDLE, STRAP, STRAP_D } from './tack.ts';
import { ease, THROWN, thrown } from './thrown.ts';
import { HOLD } from './weapons.ts';

export type RideClip = 'idle' | 'walk' | 'trot' | 'gallop' | 'rear' | 'fall';
export const RIDE_CLIPS: RideClip[] = ['idle', 'walk', 'trot', 'gallop', 'rear', 'fall'];
const LOOPS = new Set<string>(['idle', 'walk', 'trot', 'gallop']);
const D = Math.PI / 180, ID: Q = [0, 0, 0, 1];
const move = (v: V3): M => [1, 0, 0, v[0], 0, 1, 0, v[1], 0, 0, 1, v[2]];
/** The horse's bones carry this before their name: both skeletons have a Head. */
const H = 'h.';

// ---- The figure ----------------------------------------------------------------------------------

/** The pennon's columns along its length: each a bone, so it flies back from an upright lance, streams along a lowered one, and flutters. */
const FLAG = [0.2, 0.4, 0.6, 0.66, 0.8, 1];
const flagAt = (t: number, fly: number, z = 0): V3 => [-0.018 - t * 0.36 * Math.cos(fly), -0.05 * t * t * Math.cos(fly) - t * 0.36 * Math.sin(fly), z];
const side = (k: number): string => (k ? 'r' : 'l');
/** The two reins as straight leathers, a bone for every ring of corners. */
function reinMesh(): Rigged {
  const pos: number[] = [], nor: number[] = [], raw: number[] = [], b0: string[] = [], part: string[] = [], n = REIN.n, q = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const, step = 0.045;
  for (const k of [0, 1]) for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
    const [a, b] = [q[j]!, q[(j + 1) % 4]!], at = (c: readonly [number, number], r: number): [V3, string] => [[(c[0] * REIN.w) / 2, (c[1] * REIN.th) / 2, r * step], `rein_${side(k)}${r}`];
    const P = [at(a, i), at(b, i), at(b, i + 1), at(a, i + 1)] as const, N = norm([a[0] + b[0], a[1] + b[1], 0]), c = j % 2 ? STRAP_D.c : STRAP.c;
    let T = [P[0], P[1], P[2], P[0], P[2], P[3]];
    if (dot(cross(sub(P[1][0], P[0][0]), sub(P[2][0], P[0][0])), N) < 0) T = [P[2], P[1], P[0], P[3], P[2], P[0]];
    for (const [p, bone] of T) (pos.push(...p), nor.push(...N), raw.push(...c), b0.push(bone));
    part.push('reins', 'reins');
  }
  const m = b0.length;
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(raw), raw: new Float32Array(raw), b0, b1: [...b0], w0: new Float32Array(m).fill(1), part, kind: part.map(() => 'reins'), tris: part.length, slot: new Uint8Array(m) };
}
export interface Figure { r: Rigged; /** Triangles of the man, then of the tack; the rest are the reins. */ man: number; tack: number; bones: string[] }
const figures = new Map<string, Figure>();
/** Man, tack and reins as one rigged piece. */
export function figure(f: Fighter, war = false, dirs = 48): Figure {
  const key = JSON.stringify([f, war, dirs]), kept = figures.get(key);
  if (kept) return kept;
  const body = dressed(f, dirs), tack = tackFor(f, dirs, war), g = gripFrame(-1, HOLD.lance);
  const man: Rigged = { ...body, b0: [...body.b0], b1: [...body.b1], w0: Float32Array.from(body.w0) };
  man.part.forEach((p, t) => {
    // The lance is a bone of its own: he can let it go.
    if (man.kind[t] === 'gear_r') for (let c = 0; c < 3; c++) (man.b0[t * 3 + c] = man.b1[t * 3 + c] = 'lance'), (man.w0[t * 3 + c] = 1);
    if (p !== 'pennon') return;
    for (let c = 0; c < 3; c++) {
      const i = t * 3 + c, d = sub([man.pos[i * 3]!, man.pos[i * 3 + 1]!, man.pos[i * 3 + 2]!], g.o), u = (-0.018 - dot(d, g.x)) / 0.36, k = FLAG.reduce((a, v, q) => (Math.abs(v - u) < Math.abs(FLAG[a]! - u) ? q : a), 0);
      if (u > 0.1) (man.b0[i] = man.b1[i] = `flag${k}`), (man.w0[i] = 1);
    }
  });
  const name = (b: string[]): string[] => b.map((n, i) => (tack.kind[Math.floor(i / 3)] === 'stirrup' ? `stirrup_${side(tack.pos[i * 3]! < 0 ? 1 : 0)}` : H + n));
  const worn: Rigged = { ...tack, b0: name(tack.b0), b1: name(tack.b1) }, r = merge([man, worn, reinMesh()]);
  // 8: a raider's saddle cloth and pennon take his own cloth's colours (red and hide), not the town's crest.
  if (f.role === 'reaver') r.slot = r.slot.map((s) => (s === 5 ? 2 : s === 6 ? 1 : s));
  // 8b: the general's take his (crimson and gold, `GENERAL_TINTS` in src/render/castLooks.ts).
  // 34: the Red Rider's his flag's (`LORD_LOOK`, red and cream).
  if (f.role === 'general' || f.role === 'chief') r.slot = r.slot.map((s) => (s === 5 ? 1 : s === 6 ? 2 : s));
  // A bone nothing hangs on is left out, whatever weight of nought names it.
  const used = new Set<string>();
  r.b0.forEach((b, i) => { if (Math.round((1 - r.w0[i]!) * 255) === 0) r.b1[i] = b; used.add(b); used.add(r.b1[i]!); });
  const o = { r, man: man.tris, tack: worn.tris, bones: [...used].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1)) };
  figures.set(key, o);
  return o;
}
/** The riders in the game's files: three outfits. They share one set of frames, solved on the first. */
/** 8b: a figure with only some of its triangles (`seg`: the man's, the tack's or the reins'). */
export function part(f: Figure, keep: (seg: 'man' | 'tack' | 'reins', kind: string, bone: string) => boolean): Rigged {
  const { r, man, tack } = f, t = Array.from({ length: r.tris }, (_, i) => i).filter((i) => keep(i < man ? 'man' : i < man + tack ? 'tack' : 'reins', r.kind[i]!, r.b0[i * 3]!)), runs: Rigged[] = [];
  for (let i = 0, a = 0; i < t.length; i++) if (t[i + 1] !== t[i]! + 1) runs.push(some(r, t[a]!, t[i]! + 1)), (a = i + 1);
  return merge(runs);
}
export const lancer = (kit: number): Fighter => cavalry(2 + kit, kit, { girth: 1.06 });
const lists = new Map<boolean, string[]>();
/** Every bone any of the three needs. */
export function boneList(war = false): string[] {
  let l = lists.get(war);
  if (!l) lists.set(war, (l = [...new Set([0, 1, 2].flatMap((k) => figure(lancer(k), war).bones))].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1))));
  return l;
}
const rank = (b: string): number => (b.startsWith(H) ? 1 : b.startsWith('rein') ? 3 + Number(b.slice(6)) / 100 + (b[5] === 'r' ? 0.5 : 0) : b.startsWith('stirrup') ? 2 : 0);

// ---- The frames ----------------------------------------------------------------------------------

/** Every bone (the man's by name, the horse's behind `h.`): from where it is modelled to where it is. */
export type Frame = Map<string, M>;
export interface Take { frames: Frame[]; /** Which of the horse's frames goes with each (it holds its last). */ beast: number[] }
const quat = (m: M): Q => rotOf(m);
/** Rotation part of `m`, as something the man's own space can be turned by. */
const mean = (l: Q[]): Q => { const a = l[0]!; return qnorm(l.reduce((s, q) => { const k = q[0] * a[0] + q[1] * a[1] + q[2] * a[2] + q[3] * a[3] < 0 ? -1 : 1; return s.map((v, i) => v + k * q[i]!) as Q; }, [0, 0, 0, 0] as Q)); };
const clone = (p: Pose): Pose => ({ t: p.t.map((v) => [...v] as V3), r: p.r.map((q) => [...q] as Q) });

/** What the reins may not enter, picked at rest: neck, head, chest and withers, and what the horse wears there. */
function around(h: Horse, f: Figure, floor = 1.0): (m: Map<string, M>, frame: Frame) => Solid {
  const r = h.rest, near = r.tri.filter((t) => t.every((i) => r.pos[i]![2] > -0.25 && r.pos[i]![1] > floor));
  const tack: number[] = [];
  for (let t = f.man; t < f.man + f.tack; t++) if (!/lining/.test(f.r.part[t]!) && [0, 1, 2].every((c) => f.r.pos[(t * 3 + c) * 3 + 2]! > -0.25 && f.r.pos[(t * 3 + c) * 3 + 1]! > floor) && f.r.kind[t] !== 'stirrup' && f.r.kind[t] !== 'bit') tack.push(t);
  return (m, frame) => {
    const at = r.pos.map((p, i): V3 => { const [a, b, w] = r.on[i]!; return p[2] < -0.3 ? p : add(mul(mp(m.get(a)!, p), w), mul(mp(m.get(b)!, p), 1 - w)); }), nn = r.nor.map((p, i) => mv(m.get(r.on[i]![0])!, p));
    const pos = near.flatMap((t) => t.flatMap((i) => at[i]!)), nor = near.flatMap((t) => t.flatMap((i) => nn[i]!)), R = f.r;
    for (const t of tack) for (let c = 0; c < 3; c++) {
      const i = t * 3 + c, p: V3 = [R.pos[i * 3]!, R.pos[i * 3 + 1]!, R.pos[i * 3 + 2]!], w = R.w0[i]!, A = frame.get(R.b0[i]!)!, B = frame.get(R.b1[i]!)!;
      pos.push(...add(mul(mp(A, p), w), mul(mp(B, p), 1 - w))); nor.push(...mv(A, [R.nor[i * 3]!, R.nor[i * 3 + 1]!, R.nor[i * 3 + 2]!]));
    }
    return new Solid([{ pos: Float32Array.from(pos), nor: Float32Array.from(nor), col: new Float32Array(0) }], () => true);
  };
}
const ringAt = (m: Map<string, M>, s: number): V3 => mp(m.get(HEAD)!, [BIT.ring[0] * s, BIT.ring[1] - 0.012, BIT.ring[2]]);

/** One rein over a movement: `a` the ring, `b` the fist, `L` its length in each frame. */
interface Line { p: V3[]; /** Which way each point's flat side looks. */ z: V3[] }
function flat(p: V3[], solid: Solid, from?: V3[]): V3[] {
  const n = p.length, t = p.map((_, i) => norm(sub(p[Math.min(n - 1, i + 1)]!, p[Math.max(0, i - 1)]!))), edge = norm(cross(sub(p[n - 1]!, p[0]!), [0, 1, 0]));
  let f = p.map((v): V3 => { const h = solid.over(v); return h && h.d < REIN.clear * 2.2 ? h.n : [0, 0, 0]; });
  for (let k = 0; k < 8; k++) f = f.map((v, i) => mul(add(add(f[Math.max(0, i - 1)]!, v), f[Math.min(n - 1, i + 1)]!), 1 / 3));
  return f.map((o, i) => {
    // Flat to what it lies on, on edge where it hangs; both its sides are alike, and it turns over slowly.
    let v = add(o, mul(dot(o, edge) < 0 ? mul(edge, -1) : edge, Math.max(0, 0.35 - len(o))));
    if (from) { if (dot(v, from[i]!) < 0) v = mul(v, -1); v = add(mul(norm(v), 0.25), mul(from[i]!, 0.75)); }
    return norm(mad(v, t[i]!, -dot(v, t[i]!)));
  });
}
const lineBones = (o: Frame, k: number, l: Line): void => l.p.forEach((p, i) => {
  const n = l.p.length, t0 = norm(sub(l.p[Math.min(n - 1, i + 1)]!, l.p[Math.max(0, i - 1)]!)), z = norm(mad(l.z[i]!, t0, -dot(l.z[i]!, t0))), x = cross(z, t0);
  o.set(`rein_${side(k)}${i}`, mm([x[0], z[0], t0[0], p[0], x[1], z[1], t0[1], p[1], x[2], z[2], t0[2], p[2]], move([0, 0, -0.045 * i])));
});

/** How he moves with the horse: his back gives, so chest, shield and lance swing less than the saddle does. */
export const GIVE: Record<string, number> = { idle: 0, walk: 0.4, trot: 0.4, gallop: 0.35, rear: 0.5 };
/** How far the horse is up on its hind legs, 0 to 1. */
const rise = (saddle: M): number => { const f = norm(mv(saddle, [0, 0, 1])), a = Math.asin(f[1]) / (45 * D); return a <= 0 ? 0 : a >= 1 ? 1 : a * a * (3 - 2 * a); };
export const ARM = { out: 10, up: 30 };
/** How he sits in every frame of a movement, in his own space. */
export function sitting(clip: RideClip, carry: Carry, P0 = seated(carry).pose): Pose[] {
  const h = horse(), N = h.clip(clip).count, rest = quat(h.mats('idle', 0).get(SADDLE)!), sad = Array.from({ length: N }, (_, i) => h.mats(clip, i).get(SADDLE)!);
  const turns = sad.map((m) => qmul(quat(m), qinv(rest))), mid = LOOPS.has(clip) ? mean(turns) : ID;
  return sad.map((m, i) => {
    const p = clone(P0);
    // The saddle's turn away from its middle, taken back in the small of his back and between his shoulders.
    const off = qmul(qinv(turns[i]!), mid), part = slerp(ID, off, GIVE[clip]! / 2);
    turn(p, 'spine_01', part);
    turn(p, 'spine_03', part);
    if (clip === 'idle') { const a = Math.sin((i / N) * Math.PI * 4); turn(p, 'spine_02', qaxis([1, 0, 0], -0.7 * D * a)); turn(p, 'neck_01', qaxis([0, 1, 0], 9 * D * Math.sin((i / N) * Math.PI * 2))); }
    if (clip === 'rear') {
      // Leaning up along the neck, he lifts shield and rein hand clear of it and of his thigh.
      const k = rise(m);
      turn(p, 'upperarm_l', qaxis([0, 1, 0], ARM.out * D * k));
      turn(p, 'upperarm_l', qaxis([1, 0, 0], -ARM.up * D * k));
      if (carry === 'low') turn(p, 'upperarm_r', qaxis([0, 0, 1], -ARM.up * 0.5 * D * k));
    }
    // A lowered lance keeps clear of a head that looks about.
    if (clip === 'idle' && carry === 'low') turn(p, 'hand_r', qaxis([0, 1, 0], -1.6 * D));
    return p;
  });
}
const takes = new Map<string, Take>();
export function take(_: Fighter, clip: RideClip, carry: Carry = 'up', war = false): Take {
  const f = lancer(0);
  const key = JSON.stringify([clip, carry, war]), kept = takes.get(key);
  if (kept) return kept;
  if (clip === 'fall') { const t = off(f, carry, war); takes.set(key, t); return t; }
  const h = horse(), fig = figure(f, war), N = h.clip(clip).count, loop = LOOPS.has(clip), { pose: P0, hips } = seated(carry), by = place(hips), solidAt = around(h, fig);
  const mats = Array.from({ length: N }, (_, i) => h.mats(clip, i)), sad = mats.map((m) => m.get(SADDLE)!), P = sitting(clip, carry, P0);
  const frames: Frame[] = [], hands: V3[] = [];
  for (let i = 0; i < N; i++) {
    const p = P[i]!, o: Frame = new Map();
    const b = bones(p), seat = mm(sad[i]!, move(by));
    for (const n of boneList(war)) if (!/^(h\.|rein|stirrup|flag|lance)/.test(n)) o.set(n, mm(seat, carried(b, n)));
    for (const [n, m] of mats[i]!) o.set(H + n, m);
    o.set('stirrup_l', sad[i]!); o.set('stirrup_r', sad[i]!);
    o.set('lance', o.get('hand_r')!);
    // The pennon: back from an upright lance, along a lowered one, a wave running down it.
    const fast = { idle: 3, walk: 1, trot: 2, gallop: 2, rear: 3 }[clip];
    pennon(o, carry === 'low' ? 1.0 : 0, loop ? (i / N) * Math.PI * 2 * fast : (i / 60) * Math.PI * 2 * 1.2);
    hands.push(reinHand(p, hips));
    frames.push(o);
  }
  // The reins, solved one frame after another from where they lay: twice round for a movement that repeats.
  const lines: Line[][] = [], ends = frames.map((_, i) => [1, -1].map((s) => [ringAt(mats[i]!, s), mp(sad[i]!, add(hands[i]!, [0.006 * s, 0, 0]))] as const));
  const need = ends.map((e) => Math.max(...e.map(([a, b]) => len(sub(a, b)))));
  const L = loop ? need.map(() => Math.max(...need) * 1.025) : given(need.map((v, i) => Math.max(v, i === 0 ? need[0]! : 0)));
  let was: Line[] | undefined;
  for (let k = 0; k < (loop ? 2 * N : N); k++) {
    const i = k % N, j = (i + N - 1) % N, solid = solidAt(mats[i]!, frames[i]!), n = REIN.n;
    const head = mm(mats[i]!.get(HEAD)!, minv(mats[j]!.get(HEAD)!)), seat = mm(sad[i]!, minv(sad[j]!));
    was = [0, 1].map((q) => {
      const from = was?.[q]!.p.map((p, x) => add(mul(mp(head, p), 1 - x / n), mul(mp(seat, p), x / n))), p = rope(ends[i]![q]![0], ends[i]![q]![1], L[i]!, solid, from);
      return { p, z: flat(p, solid, was?.[q]!.z) };
    });
    lines[i] = was;
  }
  frames.forEach((o, i) => lines[i]!.forEach((l, k) => lineBones(o, k, l)));
  const t = { frames, beast: frames.map((_, i) => Math.min(i, N - 1)) };
  takes.set(key, t);
  return t;
}
/** The pennon's columns, hung on the lance: `fly` how far it trails back along it, a wave of `size` running down it. */
function pennon(o: Frame, fly: number, beat: number, size = 0.024): void {
  const g = gripFrame(-1, HOLD.lance), axes: M = [g.x[0], g.y[0], g.z[0], 0, g.x[1], g.y[1], g.z[1], 0, g.x[2], g.y[2], g.z[2], 0];
  FLAG.forEach((t, k) => o.set(`flag${k}`, mm(o.get('lance')!, move(mv(axes, sub(flagAt(t, fly, size * t * Math.sin(t * 7 - beat)), flagAt(t, 0, 0.024 * Math.sin(t * 7) * t)))))));
}
/** The fall: he comes off (thrown.ts), the lance goes to the other side, reins and stirrups are left to themselves. */
function off(f: Fighter, carry: Carry, war: boolean): Take {
  const h = horse(), fig = figure(f, war), last = h.clip('fall').count - 1, N = THROWN.frames, { pose: P0, hips } = seated(carry), by = place(hips), solidAt = around(h, fig, 0.3);
  const mats = Array.from({ length: N }, (_, i) => h.mats('fall', Math.min(last, i))), sad = mats.map((m) => m.get(SADDLE)!), way = thrown(P0, sad.map((m) => mm(m, move(by))), lowest(f));
  // The stirrup irons and leathers: the left one swings out as it hangs, then lies out behind the saddle on the grass.
  const iron = [0, 1].map((k) => points(fig.r, (i) => fig.r.b0[i] === `stirrup_${side(k)}`)), root = iron.map((l) => l.reduce((a, p) => (p[1] > a[1] ? p : a), [0, -9, 0] as V3));
  const hung = (i: number, k: number, a: number, tw: number): M => mm(sad[i]!, mm(move(root[k]!), mm(trs([0, 0, 0], qmul(qaxis([0, 0, 1], a), qaxis([0, 1, 0], tw))), move(mul(root[k]!, -1)))));
  const swing = way.map((_, i) => {
    const up = mv(sad[i]!, [0, 1, 0]), roll = Math.atan2(up[0], up[1]) * ease(8, 14, i), tw = -90 * D * ease(12, 28, i);
    let a = roll + 88 * D * ease(10, 27, i);
    for (let k = 0; k < 60 && Math.min(...iron[0]!.map((p) => mp(hung(i, 0, a, tw), p)[1])) < 0.004; k++) a += D;
    return { a, tw };
  });
  const frames = way.map((w, i) => {
    const o: Frame = new Map(), b = bones(w.pose);
    for (const n of boneList(war)) if (!/^(h\.|rein|stirrup|flag|lance)/.test(n)) o.set(n, mm(w.at, carried(b, n)));
    for (const [n, m] of mats[i]!) o.set(H + n, m);
    const s = swing[i]!, soft = [-1, 0, 1].map((k) => swing[Math.max(0, Math.min(N - 1, i + k))]!.a);
    o.set('stirrup_l', hung(i, 0, Math.max(s.a, (soft[0]! + soft[1]! + soft[2]!) / 3), s.tw));
    o.set('stirrup_r', sad[i]!);
    o.set('lance', w.lance);
    pennon(o, (carry === 'low' ? 1 : 0) + (0.7 - (carry === 'low' ? 1 : 0)) * ease(10, 50, i), (i / 60) * Math.PI * 2.4, 0.024 * (1 - ease(30, 62, i)));
    return o;
  });
  // The reins: from his hand, each down its own side of the neck, then along the grass past the muzzle.
  const ends = frames.map((_, i) => [1, -1].map((s) => ringAt(mats[i]!, s))), rest = ends[last]!;
  const held = (i: number, s: number): V3 => mp(mm(way[i]!.at, move(mul(by, -1))), add(reinHand(way[i]!.pose, hips), [0.006 * s, 0, 0]));
  const L = Math.max(...[0, 1, 2, 3, 4, 5, 6].map((i) => Math.max(...[1, -1].map((s, k) => len(sub(held(i, s), ends[i]![k]!)))))) * 1.03, go = 6;
  const lines: Line[][] = [];
  let was: Line[] | undefined;
  const half = (a: Map<string, M>, b: Map<string, M>, u: number): Map<string, M> => (u === 1 ? b : new Map([...b].map(([k, m]) => [k, m.map((v, q) => a.get(k)![q]! * (1 - u) + v * u)])));
  for (let i = 0; i < N; i++) {
    // The neck whips over so fast that a frame is taken in steps, or the leather would be left behind in it.
    const j = Math.max(0, i - 1), steps = i > 6 && i < 30 ? [0.25, 0.5, 0.75, 1] : [1];
    let before = mats[j]!;
    for (const w of steps) {
      const M = half(mats[j]!, mats[i]!, w), solid = solidAt(M, half(frames[j]!, frames[i]!, w)), n = REIN.n, head = mm(M.get(HEAD)!, minv(before.get(HEAD)!)), seat = mm(M.get(SADDLE)!, minv(before.get(SADDLE)!)), at = j + (i - j) * w;
      before = M;
      was = [1, -1].map((s, q) => {
        const a = ringAt(M, s), by1 = mp(M.get(SADDLE)!, [0.42 * s, 1.35, 0.62]), down: V3 = add(rest[q]!, s > 0 ? DROP.l : DROP.r), u = ease(go, go + 26, at);
        let b = i <= go ? held(i, s) : add(add(mul(held(go, s), (1 - u) ** 2), mul(by1, 2 * u * (1 - u))), mul([down[0], 0.012, down[2]], u * u));
        const d = sub(b, a);
        if (len(d) > L * 0.985) b = mad(a, d, (L * 0.985) / len(d));
        if (i > go) for (let k = 0; k < 3; k++) { const h = solid.over(b); if (h && h.d < REIN.clear * 1.3 && h.d > -0.1) b = mad(b, h.n, REIN.clear * 1.3 - h.d); }
        // Let go, it still goes with the neck it lies on, less and less.
        const free = ease(go, go + 16, at), from = was?.[q]!.p.map((p, x) => add(mul(add(mul(mp(head, p), 1 - x / n), mul(mp(seat, p), x / n)), 1 - free), mul(p, free)));
        let p = rope(a, b, L, solid, from, i > go ? 0.006 : undefined, from ? (w === 1 ? 70 : 40) : 160);
        // Once the horse lies, the leather settles too: a rope solved anew every frame never quite rests.
        const lie = ease(last - 12, last + 1, i);
        if (lie > 0) p = p.map((v, x) => (x === 0 ? v : add(mul(v, 1 - lie), mul(was![q]!.p[x]!, lie))));
        return { p, z: flat(p, solid, was?.[q]!.z) };
      });
    }
    lines.push(was!);
  }
  frames.forEach((o, i) => lines[i]!.forEach((l, k) => lineBones(o, k, l)));
  return { frames, beast: frames.map((_, i) => Math.min(i, last)) };
}
/** Where each rein's end comes to lie, from its ring. */
const DROP = { l: [-0.55, 0, 0.5] as V3, r: [-0.8, 0, 0.2] as V3 };
const points = (r: Rigged, use: (i: number) => boolean): V3[] => { const o: V3[] = [], had = new Set<string>(); for (let i = 0; i < r.tris * 3; i++) if (use(i)) { const p: V3 = [r.pos[i * 3]!, r.pos[i * 3 + 1]!, r.pos[i * 3 + 2]!], k = p.map((v) => v.toFixed(4)).join(); if (!had.has(k)) (had.add(k), o.push(p)); } return o; };
/** His lowest point, without the lance. */
function lowest(f: Fighter): (p: Pose, at: M) => number {
  const r = dressed(f, 24), had = new Set<string>(), l: { p: V3; a: string; b: string; w: number }[] = [];
  for (let i = 0; i < r.tris * 3; i++) {
    if (r.kind[Math.floor(i / 3)] === 'gear_r') continue;
    const p: V3 = [r.pos[i * 3]!, r.pos[i * 3 + 1]!, r.pos[i * 3 + 2]!], k = `${p.map((v) => v.toFixed(3)).join()}${r.b0[i]}${r.b1[i]}`;
    if (!had.has(k)) (had.add(k), l.push({ p, a: r.b0[i]!, b: r.b1[i]!, w: r.w0[i]! }));
  }
  return (p, at) => {
    const b = bones(p), m = new Map<string, M>(), of = (n: string): M => { let v = m.get(n); if (!v) m.set(n, (v = mm(at, carried(b, n)))); return v; };
    let y = 9;
    for (const q of l) y = Math.min(y, mp(of(q.a), q.p)[1] * q.w + (q.w < 0.999 ? mp(of(q.b), q.p)[1] * (1 - q.w) : 0));
    return y - 0.002;
  };
}
/** The rein he gives: enough in every frame, changing slowly, as it slips through his fingers. */
function given(need: number[]): number[] {
  const w = 10, top = need.map((_, i) => Math.max(...need.slice(Math.max(0, i - w), i + w + 1))), o = top.map((_, i) => { let a = 0, b = 0; for (let k = -w; k <= w; k++) { const x = Math.cos((k / (w + 1)) * (Math.PI / 2)) ** 2; a += x * top[Math.max(0, Math.min(top.length - 1, i + k))]!; b += x; } return a / b; });
  return o.map((v) => v * 1.03);
}

// ---- The pair ------------------------------------------------------------------------------------

export interface Pair { /** Everything but the horse, bent into the frame. */ all: Soup; man: Soup; worn: Soup; reins: Soup; beast: Soup; soup: Soup; fig: Figure }
const cut = (s: Soup, a: number, b: number): Soup => ({ pos: s.pos.subarray(a * 9, b * 9), nor: s.nor.subarray(a * 9, b * 9), col: s.col.subarray(a * 9, b * 9) });
/** Rider, tack and horse in one frame of a movement. */
export function pair(f: Fighter, clip: RideClip, i: number, carry: Carry = 'up', war = false): Pair {
  const fig = figure(f, war), t = take(f, clip, carry, war), o = t.frames[i]!, h = horse(), all = bend(fig.r, (b) => o.get(b)!), beast = h.at(clip, (t.beast[i]! + 0.5) / h.fps).soup, n = fig.man + fig.tack;
  return { all, man: cut(all, 0, fig.man), worn: cut(all, fig.man, n), reins: cut(all, n, fig.r.tris), beast, soup: join([all, beast]), fig };
}
/** Triangles `a` to `b` of a rigged piece. */
export const some = (r: Rigged, a: number, b: number): Rigged => ({ pos: r.pos.subarray(a * 9, b * 9), nor: r.nor.subarray(a * 9, b * 9), col: r.col.subarray(a * 9, b * 9), raw: r.raw.subarray(a * 9, b * 9), b0: r.b0.slice(a * 3, b * 3), b1: r.b1.slice(a * 3, b * 3), w0: r.w0.subarray(a * 3, b * 3), slot: r.slot.subarray(a * 3, b * 3), part: r.part.slice(a, b), kind: r.kind.slice(a, b), tris: b - a });
/** The same by the clock, for pictures: seconds into the movement. */
export function mounted(f: Fighter, carry: Carry, clip: RideClip, t: number, war = false): Pair & { r: Rigged } {
  const n = take(f, clip, carry, war).frames.length, i = Math.floor(t * horse().fps + 1e-6), m = pair(f, clip, LOOPS.has(clip) ? i % n : Math.min(n - 1, i), carry, war);
  return { ...m, r: some(m.fig.r, 0, m.fig.man) };
}
