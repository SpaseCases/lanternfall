// Army look study: the general's own eyes. His new arms and gear laid into the places the game's
// first-person view uses today (src/render/general/viewModel.ts: SWORD_REST, AXE_REST, BOW_AT,
// SHIELD_KEYS), forearms stretched to that view's longer reach. Camera space: x right, y up,
// ahead −z.

import { add, cross, dot, mad, mul, norm, sub, type Frame, type Soup, type V3 } from '../mesh.ts';
import { buildFighter, type Fighter } from './cast.ts';
import { gripFrame } from './hand.ts';
import { mm, mp, type Bones, type M } from './rig.ts';
import { BIND, joint, pose, type Rigged } from './skin.ts';
import { CROSS, DRAWN, FAR, HOLD, shieldFrame } from './weapons.ts';

const FORE = 0.4, UPPER = 0.44;
const mat = (f: Frame, k = 1): M => [f.x[0], f.y[0] * k, f.z[0], f.o[0], f.x[1], f.y[1] * k, f.z[1], f.o[1], f.x[2], f.y[2] * k, f.z[2], f.o[2]];
const inv = (f: Frame): M => [f.x[0], f.x[1], f.x[2], -dot(f.x, f.o), f.y[0], f.y[1], f.y[2], -dot(f.y, f.o), f.z[0], f.z[1], f.z[2], -dot(f.z, f.o)];
/** A frame at `o` with Y along `y` and Z as near `z` as it can be. */
const along = (o: V3, y: V3, z: V3): Frame => { const Y = norm(y), Z = norm(mad(z, Y, -dot(z, Y))); return { o, x: cross(Y, Z), y: Y, z: Z }; };
function elbow(s: V3, h: V3, pole: V3): V3 {
  const l = sub(h, s), d = Math.min(UPPER + FORE - 1e-3, Math.hypot(...l)), n = norm(l), a = (UPPER ** 2 - FORE ** 2 + d * d) / (2 * d);
  return add(mad(s, n, a), mul(norm(mad(pole, n, -dot(pole, n))), Math.sqrt(Math.max(0, UPPER ** 2 - a * a))));
}
const rot = (q: number[], v: V3): V3 => { const u: V3 = [q[0]!, q[1]!, q[2]!], w = q[3]!, t = mul(cross(u, v), 2); return add(add(v, mul(t, w)), cross(u, t)); };

export function firstPerson(what: 'sword' | 'block' | 'axe' | 'bow' | 'mace' | 'crossbow', f: Fighter): Soup {
  const now: Bones = new Map();
  const arm = (s: number, C: M, wrist: V3, E: V3): void => {
    const e = s > 0 ? 'l' : 'r', be = joint(`lowerarm_${e}`), bw = joint(`hand_${e}`), bs = joint(`upperarm_${e}`);
    now.set(`hand_${e}`, mm(C, BIND.get(`hand_${e}`)!));
    const side = gripFrame(s, 0.017).y, turned = sub(mp(C, side), mp(C, [0, 0, 0]));
    const lay = (a: V3, b: V3, A: V3, B: V3): M => mm(mat(along(A, sub(B, A), turned), Math.hypot(...sub(B, A)) / Math.hypot(...sub(b, a))), inv(along(a, sub(b, a), side)));
    now.set(`lowerarm_${e}`, mm(lay(be, bw, E, wrist), BIND.get(`lowerarm_${e}`)!));
    now.set(`upperarm_${e}`, mm(lay(bs, be, [s > 0 ? -0.22 : 0.22, -0.36, 0.1], E), BIND.get(`upperarm_${e}`)!));
  };
  /** A fist at `o` round a handle along `y`; its back faces the elbow unless `ahead` says where the knuckles look. */
  const fist = (s: number, o: V3, y: V3, r: number, pole: V3, ahead?: V3, aslant = 0): Frame => {
    const S: V3 = [s > 0 ? -0.22 : 0.22, -0.36, 0.1], E = elbow(S, o, pole), Y = norm(y), k = ahead ?? sub(o, E), x = norm(mad(k, Y, -dot(k, Y)));
    const F: Frame = { o, x, y: Y, z: cross(x, Y) }, C = mm(mat(F), inv(gripFrame(s, r, aslant)));
    arm(s, C, mp(C, joint(s > 0 ? 'hand_l' : 'hand_r')), E);
    return F;
  };
  let nock: V3 | undefined;
  if (what === 'sword' || what === 'block') {
    fist(-1, what === 'sword' ? [0.3, -0.32, -0.6] : [0.33, -0.33, -0.55], [-0.03, 1, 0.03], HOLD['general-sword'], [0.6, -0.75, -0.27]);
    const K = what === 'sword' ? { p: [-0.436, -0.519, -0.45], q: [-0.1088, 0.5632, -0.1554, 0.8043] } : { p: [-0.170939, -0.30305, -0.424151], q: [0.030925, 0.237919, 0.026001, 0.970444] };
    // The game's shield space: the bar in the fist, the forearm down the strap line, the face along −z.
    const bar: V3 = [0.07, 0, 0.094], strap: V3 = [-0.8, -0.6, 0];
    const B: Frame = along(add(rot(K.q, bar), K.p as V3), rot(K.q, strap), rot(K.q, [0, 0, -1]));
    const w = joint('hand_l'), el = joint('lowerarm_l'), G = gripFrame(1, HOLD.sword).o;
    const C = mm(mat(B), inv(along(G, sub(el, w), shieldFrame().z)));
    const W = mp(C, w);
    arm(1, C, W, mad(W, norm(sub(mp(C, el), W)), FORE));
  } else if (what === 'axe') {
    const y = norm([0.05, 1, 0.45] as V3), o: V3 = [0.2, -0.24, -0.6];
    const a = fist(-1, o, y, HOLD['general-axe'], [0.55, -1, 0.25], [0, 0.1, -1]);
    fist(1, mad(a.o, y, -0.17), y, HOLD['general-axe'], [-0.55, -1, 0.25]);
  } else if (what === 'mace') {
    fist(-1, [0.27, -0.27, -0.6], [-0.1, 1, -0.12], HOLD['general-mace'], [0.6, -0.75, -0.27]);
  } else if (what === 'crossbow') {
    // Low to the right of the middle, the bolt at the crosshair; the left palm under the fore-end.
    const F = norm([-0.075, 0.09, -1] as V3), U = norm(mad([0, 1, 0], F, -F[1])), [c, n] = CROSS.f;
    const g = fist(-1, [0.1, -0.27, -0.42], add(mul(F, n), mul(U, c)), HOLD['general-crossbow'], [0.8, -0.9, 0.2], sub(mul(F, c), mul(U, n)));
    const far = FAR['general-crossbow']!, at = CROSS.at(0.3, 0.052);
    fist(1, add(g.o, add(mul(g.x, at[0]), mul(g.y, at[1]))), F, far.r, [-0.7, -1, 0.1], g.z, far.aslant);
    nock = [0, 0, 0];
  } else {
    const o: V3 = [0.08, -0.27, -0.72];
    const g = fist(1, o, [-0.06, 1, 0], HOLD['general-bow'], [-1, -0.4, 0], [-0.02, 0.05, -1]);
    const h: V3 = [0.1, -0.225, -0.37];
    const d = norm(sub(mad(g.o, g.y, 0.062), h));
    fist(-1, h, norm(mad([0, 1, 0], d, -d[1])), DRAWN, [0.8, -0.8, 0.3], d);
    const v = sub(h, g.o);
    nock = [dot(v, g.x), dot(v, g.y), dot(v, g.z)];
  }
  const r = buildFighter(f, { dirs: 40, nock, arrow: !!nock && what === 'bow' });
  const keep: number[] = [];
  const shown = (i: number): boolean => what !== 'mace' || ![0, 1, 2].some((c) => r.b0[i * 3 + c]!.endsWith('_l')); // one-handed: the left arm hangs out of sight
  r.kind.forEach((k, i) => { if (!shown(i)) return; if (/^(hand|gear|shield|arrow)/.test(k) || (/^arm/.test(k) && [0, 1, 2].some((c) => /lowerarm|hand/.test(r.b0[i * 3 + c]!)))) keep.push(i); });
  const cut = (v: Float32Array, n: number): Float32Array => new Float32Array(keep.flatMap((t) => [...v.subarray(t * n, t * n + n)]));
  const three = (l: string[]): string[] => keep.flatMap((t) => l.slice(t * 3, t * 3 + 3));
  const part: Rigged = { ...r, pos: cut(r.pos, 9), nor: cut(r.nor, 9), col: cut(r.col, 9), w0: cut(r.w0, 3), b0: three(r.b0), b1: three(r.b1), part: keep.map((t) => r.part[t]!), kind: keep.map((t) => r.kind[t]!), tris: keep.length };
  return pose(part, now);
}
