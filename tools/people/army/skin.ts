// Army look study: a mesh that knows its bones. Bodies are modelled round the skeleton in one
// bind pose (arms hanging 35° out), every point rides at most two bones, and `pose` bends the
// finished figure into any frame of the game's clips, so holds and clipping are looked at (and
// measured) in the poses the game really plays.

import { cross, len, lerp, Mesh, mul, norm, smooth, sub, type Soup, type V3 } from '../mesh.ts';
import { bones, minv, mm, mp, mv, org, qaxis, qmul, sample, turn, type Bones, type M, type Pose } from './rig.ts';

export type Inf = [string, number][];
export type SkinFn = (p: V3) => Inf;

const D = Math.PI / 180;
const bind: Pose = sample(null, 0);
turn(bind, 'spine_01', qaxis([1, 0, 0], 5.5 * D));
for (const [s, k] of [['l', 1], ['r', -1]] as const) turn(bind, `upperarm_${s}`, qmul(qaxis([1, 0, 0], 0), qaxis([0, 0, 1], -55 * k * D)));
export const BIND: Bones = bones(bind);
/** The cloak's own bone: a hinge between the shoulder blades. The game's skeleton has none yet; the
 *  rigging adds it and bakes the swing below into every frame. */
const HINGE: V3 = [0, 1.36, -0.1], LOW: V3 = [0, 0.92, -0.18];
BIND.set('cloak', [1, 0, 0, HINGE[0], 0, 1, 0, HINGE[1], 0, 0, 1, HINGE[2]]);
export const BINV: Bones = new Map([...BIND].map(([n, m]) => [n, minv(m)]));
export const joint = (n: string): V3 => org(BIND, n);

/** Bodies are modelled in the villagers' measures (shoulders 1.425, head 1.672); this lowers them onto the skeleton. */
export const DROP = 0.03;
export const settle = (p: V3): V3 => [p[0], p[1] - DROP * smooth(1.02, 1.4, p[1]), p[2] - 0.008];

export class RigMesh extends Mesh {
  skins: SkinFn[] = [];
  skin: SkinFn = () => [['pelvis', 1]];
  /** What a part is, for the checks: 'body', 'cloth', 'hand_r', 'hand_l', 'head', 'gear'. */
  kinds: string[] = [];
  kind = 'body';
  /** Under a cloak that swings, the back of the skirts and legs shows: keep every face of these kinds. */
  under: RegExp | null = null;
  override part(name: string, crease = 40, keep = false, ao = 1): this {
    super.part(name, crease, keep || !!this.under?.test(this.kind), ao);
    this.skins.push(this.skin);
    this.kinds.push(this.kind);
    return this;
  }
}

export interface Rigged {
  pos: Float32Array;
  nor: Float32Array;
  col: Float32Array;
  /** Per corner: two bones and the first one's weight. */
  b0: string[];
  b1: string[];
  w0: Float32Array;
  /** Per triangle. */
  part: string[];
  kind: string[];
  tris: number;
  /** Per corner: the dye slot, and the colour before its dye (what the game's files hold). */
  slot: Uint8Array;
  raw: Float32Array;
}

const two = (l: Inf): [string, string, number] => {
  const a = [...l].sort((x, y) => y[1] - x[1]);
  const [p, q] = [a[0]!, a[1]];
  const s = p[1] + (q?.[1] ?? 0) || 1;
  return [p[0], q?.[0] ?? p[0], p[1] / s];
};

/** Shade, drop unseen faces, and keep which bones each corner rides. */
export function finishRig(m: RigMesh, tints: V3[], o: { dirs?: number; ao?: number; all?: boolean } = {}): Rigged {
  const cs = m.corners({ dirs: o.dirs ?? 72, ao: o.ao });
  const soup = { pos: Float32Array.from(cs.flatMap((c) => c.pos)), nor: Float32Array.from(cs.flatMap((c) => c.nor)), col: Float32Array.from(cs.flatMap((c) => (c.slot ? [0, 1, 2].map((k) => c.c[k]! * tints[c.slot]![k]!) : c.c))), tris: cs.length / 3 };
  // `finish` keeps the order and only leaves faces out: walk both lists together.
  const b0: string[] = [], b1: string[] = [], w0: number[] = [], part: string[] = [], kind: string[] = [];
  let t = 0;
  m.parts.forEach((p, pi) => {
    for (let i = 0; i < p.pos.length && t < soup.tris; i += 3) {
      let same = true;
      for (let k = 0; k < 3 && same; k++) for (let c = 0; c < 3; c++) if (Math.abs(soup.pos[t * 9 + k * 3 + c]! - p.pos[i + k]![c]!) > 1e-6) { same = false; break; }
      if (!same) continue;
      for (let k = 0; k < 3; k++) {
        const [a, b, w] = two(m.skins[pi]!(p.pos[i + k]!));
        b0.push(a);
        b1.push(b);
        w0.push(w);
      }
      part.push(p.name);
      kind.push(m.kinds[pi]!);
      t++;
    }
  });
  if (t !== soup.tris) throw new Error(`skin: matched ${t} of ${soup.tris} faces`);
  // A face keeps most of its light under a brim or hood, or it can't be read at the game's size.
  cs.forEach((c, i) => {
    if (kind[Math.floor(i / 3)] !== 'head' || c.slot !== 4) return;
    const v = Math.max(...c.c), up = v < 0.85 ? (0.85 * 0.75 + v * 0.25) / Math.max(v, 1e-3) : 1;
    if (up > 1) for (let k = 0; k < 3; k++) { c.c[k] = Math.min(1, c.c[k]! * up); soup.col[i * 3 + k] = c.c[k]! * tints[4]![k]!; }
  });
  return { pos: soup.pos, nor: soup.nor, col: soup.col, b0, b1, w0: new Float32Array(w0), part, kind, tris: soup.tris, slot: Uint8Array.from(cs.map((c) => c.slot)), raw: Float32Array.from(cs.flatMap((c) => c.c)) };
}

const CLOAKED = /^(leg|skirt|belt|body)$/;
/** How the cloak hangs in a pose: straight down from the shoulders, swung back until the heels, the
 *  back of the skirts and the seat are all in front of it. */
export function cloakAngle(r: Rigged, now: Bones, at: (corner: number) => V3 = corners(r, now)): number {
  // Under a quiver the upper half is held against the back, so it hinges below it.
  const H = r.kind.includes('quiver') ? LOW : HINGE;
  const c = mm(now.get('spine_03')!, BINV.get('spine_03')!), h = mp(c, H);
  // It faces half with the chest, half with the hips, so a lunge doesn't drag it round onto a knee.
  const f = mv(c, [0, 0, 1]), g = mv(mm(now.get('pelvis')!, BINV.get('pelvis')!), [0, 0, 1]);
  const F = norm([lerp(f[0], g[0], 0.5), 0, lerp(f[2], g[2], 0.5)]), L: V3 = [F[2], 0, -F[0]];
  // The cloak's inner face at rest and what it must clear, both as angles behind the plumb line, by distance
  // from the hinge and by how far out to the side (its edges curl forward round the hips).
  const n = 14, step = 0.09, cols = 5, wide = 0.08, rest = Array.from({ length: cols }, () => new Array<number>(n).fill(9)), edge = new Array<number>(n).fill(0);
  const bin = (d: number): number => Math.min(n - 1, Math.floor(d / step)), col = (x: number): number => Math.min(cols - 1, Math.floor(Math.abs(x) / wide));
  for (let i = 0; i < r.b0.length; i += 3) {
    if (r.kind[i / 3] !== 'cloak' || r.b0[i] !== 'cloak') continue;
    // Along the face's edges and middle, so no bin between two rows is missed.
    const P = [0, 1, 2].map((c): V3 => [r.pos[(i + c) * 3]!, r.pos[(i + c) * 3 + 1]!, r.pos[(i + c) * 3 + 2]!]);
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [0.5, 0.5], [0.33, 0.33]]) {
      const p: V3 = [0, 1, 2].map((k) => P[0]![k]! * (1 - u! - v!) + P[1]![k]! * u! + P[2]![k]! * v!) as V3;
      const y = H[1] - p[1], z = H[2] - p[2], b = bin(Math.hypot(y, z)), c = col(p[0]);
      rest[c]![b] = Math.min(rest[c]![b]!, Math.atan2(z, y));
      edge[b] = Math.max(edge[b]!, Math.abs(p[0]));
    }
  }
  let turnBy = 0;
  for (let i = 0; i < r.b0.length; i++) {
    if (!CLOAKED.test(r.kind[Math.floor(i / 3)]!)) continue;
    const p = sub(at(i), h), y = -p[1], z = -(p[0] * F[0] + p[2] * F[2]), x = p[0] * L[0] + p[2] * L[2], d = Math.hypot(y, z), b = bin(d);
    if (y < 0.12 || Math.abs(x) > edge[b]!) continue;
    const a = rest[col(x)]![b]!;
    if (a < 9) turnBy = Math.max(turnBy, Math.atan2(z + 0.02, y) - a);
  }
  return turnBy;
}
/** The corners' places in a pose, cloak aside. */
const corners = (r: Rigged, now: Bones): ((i: number) => V3) => {
  const mats = new Map<string, M>(), mat = (n: string): M => { let m = mats.get(n); if (!m) mats.set(n, (m = mm(now.get(n)!, BINV.get(n)!))); return m; };
  return (i) => {
    const p: V3 = [r.pos[i * 3]!, r.pos[i * 3 + 1]!, r.pos[i * 3 + 2]!], w = r.w0[i]!, q = mp(mat(r.b0[i]!), p), q2 = mp(mat(r.b1[i]!), p);
    return [lerp(q2[0], q[0], w), lerp(q2[1], q[1], w), lerp(q2[2], q[2], w)];
  };
};
/** The cloak's bone swung back by an angle. */
export function cloakAt(r: Rigged, now: Bones, turnBy: number): M {
  const H = r.kind.includes('quiver') ? LOW : HINGE;
  const c = mm(now.get('spine_03')!, BINV.get('spine_03')!), h = mp(c, H);
  const f = mv(c, [0, 0, 1]), g = mv(mm(now.get('pelvis')!, BINV.get('pelvis')!), [0, 0, 1]);
  const F = norm([lerp(f[0], g[0], 0.5), 0, lerp(f[2], g[2], 0.5)]), L: V3 = [F[2], 0, -F[0]];
  const s = Math.sin(turnBy), k = Math.cos(turnBy), up: V3 = [F[0] * s, k, F[2] * s], fwd: V3 = [F[0] * k, -s, F[2] * k];
  return mm([L[0], up[0], fwd[0], h[0], L[1], up[1], fwd[1], h[1], L[2], up[2], fwd[2], h[2]], [1, 0, 0, -H[0], 0, 1, 0, -H[1], 0, 0, 1, -H[2]]);
}

const cloakBone = (r: Rigged, now: Bones, at: (corner: number) => V3): M => cloakAt(r, now, cloakAngle(r, now, at));

/** The figure bent into a pose. */
export function pose(r: Rigged, now: Bones): Soup {
  const mats = new Map<string, M>();
  const mat = (n: string): M => {
    let m = mats.get(n);
    if (!m) mats.set(n, (m = mm(now.get(n)!, BINV.get(n)!)));
    return m;
  };
  if (r.b0.includes('cloak')) {
    const at = (i: number): V3 => {
      const p: V3 = [r.pos[i * 3]!, r.pos[i * 3 + 1]!, r.pos[i * 3 + 2]!], w = r.w0[i]!, q = mp(mat(r.b0[i]!), p), q2 = mp(mat(r.b1[i]!), p);
      return [lerp(q2[0], q[0], w), lerp(q2[1], q[1], w), lerp(q2[2], q[2], w)];
    };
    mats.set('cloak', cloakBone(r, now, at));
  }
  return bend(r, mat);
}
/** The figure bent by each bone's skin matrix (posed × inverse bind), as the game does it. */
export function bend(r: Rigged, mat: (bone: string) => M): Soup {
  const pos = new Float32Array(r.pos.length), nor = new Float32Array(r.pos.length);
  for (let i = 0; i < r.b0.length; i++) {
    const p: V3 = [r.pos[i * 3]!, r.pos[i * 3 + 1]!, r.pos[i * 3 + 2]!], n: V3 = [r.nor[i * 3]!, r.nor[i * 3 + 1]!, r.nor[i * 3 + 2]!];
    const w = r.w0[i]!, A = mat(r.b0[i]!);
    let q = mp(A, p), u = mv(A, n);
    if (w < 0.999) {
      const B = mat(r.b1[i]!), q2 = mp(B, p), u2 = mv(B, n);
      q = [lerp(q2[0], q[0], w), lerp(q2[1], q[1], w), lerp(q2[2], q[2], w)];
      u = norm([lerp(u2[0], u[0], w), lerp(u2[1], u[1], w), lerp(u2[2], u[2], w)]);
    }
    pos.set(q, i * 3);
    nor.set(u, i * 3);
  }
  return { pos, nor, col: r.col };
}

/** Several rigged pieces as one. */
export function merge(l: Rigged[]): Rigged {
  const cat = (f: (r: Rigged) => Float32Array): Float32Array => {
    const o = new Float32Array(l.reduce((n, r) => n + f(r).length, 0));
    let k = 0;
    for (const r of l) (o.set(f(r), k), (k += f(r).length));
    return o;
  };
  return { pos: cat((r) => r.pos), nor: cat((r) => r.nor), col: cat((r) => r.col), w0: cat((r) => r.w0), b0: l.flatMap((r) => r.b0), b1: l.flatMap((r) => r.b1), part: l.flatMap((r) => r.part), kind: l.flatMap((r) => r.kind), tris: l.reduce((n, r) => n + r.tris, 0), raw: cat((r) => r.raw), slot: Uint8Array.from(l.flatMap((r) => [...r.slot])) };
}

// ---- Weights ---------------------------------------------------------------------------------

const J = Object.fromEntries(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'].map((n) => [n, joint(n)])) as Record<string, V3>;
/** Up the spine: each bone's middle, blended to the next. */
const SPINE: [string, number][] = [['pelvis', 0.98], ['spine_01', 1.09], ['spine_02', 1.2], ['spine_03', 1.33], ['neck_01', 1.505]];
export const onSpine = (y: number): Inf => {
  if (y <= SPINE[0]![1]) return [['pelvis', 1]];
  for (let i = 0; i + 1 < SPINE.length; i++) {
    const [a, y0] = SPINE[i]!, [b, y1] = SPINE[i + 1]!;
    if (y < y1) { const t = smooth(0, 1, (y - y0) / (y1 - y0)); return [[a, 1 - t], [b, t]]; }
  }
  return [['neck_01', 1]];
};
const sd = (x: number): 'l' | 'r' => (x > 0 ? 'l' : 'r');
/** The trunk's clothes: the spine, and a little of the collar bone out by the shoulder. */
export const TORSO: SkinFn = (p) => {
  const k = 0.75 * smooth(0.075, 0.17, Math.abs(p[0])) * smooth(1.24, 1.37, p[1]);
  const l = onSpine(p[1]);
  if (k < 0.02 || l[0]![0] !== 'spine_03') return p[1] > 1.24 && k > 0.02 ? [['spine_03', 1 - k], [`clavicle_${sd(p[0])}`, k]] : l;
  return [['spine_03', 1 - k], [`clavicle_${sd(p[0])}`, k]];
};
/** Capes and collars over the shoulders: chest, giving to the raised arm at the shoulder's edge. */
export const MANTLE: SkinFn = (p) => {
  if (p[1] > 1.44) { const t = smooth(1.44, 1.52, p[1]); return [['spine_03', 1 - t], ['neck_01', t]]; }
  const k = 0.5 * smooth(0.12, 0.25, Math.abs(p[0]));
  return [['spine_03', 1 - k], [`upperarm_${sd(p[0])}`, k]];
};
/** Fur over bare arms: the shoulder's edge goes with the arm, so a big swing carries it instead of tearing it. */
export const PELT: SkinFn = (p) => {
  if (p[1] > 1.44) return MANTLE(p);
  const k = 0.88 * smooth(0.12, 0.25, Math.abs(p[0]));
  return [['spine_03', 1 - k], [`upperarm_${sd(p[0])}`, k]];
};
/** Skirts: the hips at the belt, the thighs below, a shared middle. */
export const SKIRT: SkinFn = (p) => {
  if (p[1] > 1.0) return onSpine(p[1]);
  const d = smooth(0.0, 0.22, 1.0 - p[1]);
  const k = 0.96 * d * (0.42 + 0.58 * smooth(0.0, 0.07, Math.abs(p[0])));
  return [['pelvis', 1 - k], [`thigh_${sd(p[0])}`, k]];
};
export const LEG: SkinFn = (p) => {
  const s = sd(p[0]);
  if (p[1] < 0.2) { const t = smooth(0.13, 0.055, p[1]); return [[`calf_${s}`, 1 - t], [`foot_${s}`, t]]; }
  const t = smooth(J['calf_l']![1] + 0.055, J['calf_l']![1] - 0.055, p[1]);
  return [[`thigh_${s}`, 1 - t], [`calf_${s}`, t]];
};
export const FOOT: SkinFn = (p) => {
  const s = sd(p[0]);
  if (p[1] > 0.1) { const t = smooth(0.2, 0.09, p[1]); return [[`calf_${s}`, 1 - t], [`foot_${s}`, t]]; }
  const t = smooth(0.045, 0.085, p[2]);
  return [[`foot_${s}`, 1 - t], [`ball_${s}`, t]];
};
/** An arm: shoulder, upper arm and forearm. `s` 1 = left. */
export const ARM = (s: number): SkinFn => {
  const e = s > 0 ? 'l' : 'r';
  const S = J[`upperarm_${e}`]!, E = J[`lowerarm_${e}`]!, W = J[`hand_${e}`]!;
  const cut = norm(sub(W, S));
  const U = norm(sub(E, S));
  return (p) => {
    const d = (p[0] - E[0]) * cut[0] + (p[1] - E[1]) * cut[1] + (p[2] - E[2]) * cut[2];
    if (d > -0.06) { const t = smooth(-0.05, 0.05, d); return [[`upperarm_${e}`, 1 - t], [`lowerarm_${e}`, t]]; }
    const u = (p[0] - S[0]) * U[0] + (p[1] - S[1]) * U[1] + (p[2] - S[2]) * U[2];
    const t = smooth(-0.075, 0.035, u);
    return [[`clavicle_${e}`, 1 - t], [`upperarm_${e}`, t]];
  };
};
export const RIDE = (bone: string): SkinFn => () => [[bone, 1]];
export const HEAD = RIDE('Head');
export const NECK: SkinFn = (p) => { const t = smooth(1.46, 1.5, p[1]), h = smooth(1.52, 1.575, p[1]); return h > 0 ? [['neck_01', 1 - h], ['Head', h]] : [['spine_03', 1 - t], ['neck_01', t]]; };
/** A hood's skirt and long hair: head above, shoulders below. */
export const HANG: SkinFn = (p) => { const t = smooth(1.42, 1.54, p[1]); return [['spine_03', 1 - t], ['Head', t]]; };
/** A cloak: the shoulders, then its own hinge. */
export const CLOAK: SkinFn = (p) => {
  if (p[1] > 1.32) return MANTLE(p);
  const t = smooth(1.32, 1.14, p[1]);
  return [['spine_03', 1 - t], ['cloak', t]];
};
/** The same under a quiver: held to the back down to the waist. */
export const CLOAK_LOW: SkinFn = (p) => {
  if (p[1] > 1.32) return p[2] < -0.1 ? [['spine_03', 1]] : MANTLE(p);
  const t = smooth(0.95, 0.8, p[1]);
  return [['spine_03', 1 - t], ['cloak', t]];
};
void cross; void len; void mul;
