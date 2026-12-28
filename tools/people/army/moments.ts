// Army look study: the moments each fighter is looked at (and measured) in. Legs, hips and back
// come from the game's own clips; the arms are placed by two-bone IK so that each fist lies on
// its handle, the wrist and forearm stay inside what a real arm does, and nothing runs through
// the body. These are rules on the skeleton, so the rigging can bake them into the game's clips.

import { add, clamp, cross, dot, mad, mul, norm, sub, type V3 } from '../mesh.ts';
import { buildFighter, type Fighter } from './cast.ts';
import { handFrame } from './hand.ts';
import { base, carried, fwdOf, grab, gripNow, reach, wristBend } from './pose.ts';
import { bones, mm, mp, mv, org, qaxis, qrot, sample, setRot, rotOf, turn, type Bones, type M, type Pose } from './rig.ts';
import { BIND } from './skin.ts';
import { CROSS, DRAWN, FAR, HOLD, shieldFrame, STRING_X } from './weapons.ts';

const D = Math.PI / 180;
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export interface Moment { name: string; pose: Pose; nock?: V3; arrow?: boolean; one?: boolean; /** Which hands should be on a handle: hand → the hand whose weapon it holds. */ on: [number, number][] }

/** A point given on the chest in the bind pose (metres from the ground between the feet; his left +x). */
export const chest = (b: Bones, p: V3): V3 => mp(carried(b, 'spine_03'), p);
/** Directions by where the chest faces, kept level: x his left, y up, z ahead. */
export const dirs = (b: Bones) => { const f = fwdOf(b); const l = cross([0, 1, 0], f); return (v: V3): V3 => norm(add(add(mul(l, v[0]), [0, v[1], 0]), mul(f, v[2]))); };

/** How far the forearm is rolled from neutral (thumb up, elbow bent): + palm down, − palm up. */
export function forearmRoll(b: Bones, s: number): number {
  const e = s > 0 ? 'l' : 'r';
  const S = org(b, `upperarm_${e}`), E = org(b, `lowerarm_${e}`), W = org(b, `hand_${e}`);
  const f = norm(sub(W, E)), h = norm(cross(norm(sub(E, S)), f)); // the elbow's hinge
  const m = carried(b, `hand_${e}`), k = handFrame(s);
  const flat = (v: V3): V3 => norm(mad(v, f, -dot(v, f)));
  // Neutral: the palm faces his middle: with the elbow bent ahead that is minus the hinge on the right arm, plus on the left.
  const want = flat(mul(h, s < 0 ? -1 : 1)), have = flat(mv(m, k.z));
  const a = Math.atan2(dot(cross(want, have), f), dot(want, have)) / D;
  // Turning in (palm down) is counter-clockwise about the right forearm, clockwise about the left.
  return a * (s < 0 ? -1 : 1);
}
export interface Fit { miss: number; wrist: number; roll: number; also: number }
/** What a pose of one arm costs: off the handle, wrist bent past 30°, forearm rolled past comfortable. */
const strain = (f: Fit): number => f.miss * 900 + f.also + Math.max(0, f.wrist - 15) + Math.max(0, f.wrist - 36) * 5 + Math.max(0, Math.abs(f.roll) - 35) * 0.5 + Math.max(0, Math.abs(f.roll) - 70) * 6;
/** Put a fist on a handle, choosing how the hand turns round it and where the elbow swings by what
 *  suits the arm best. `x` (where the edge should look) keeps the turn within 35° of it, `slack` lets
 *  the handle lean that many degrees off `y`, `swing` is the elbow's. */
export function hold(p: Pose, s: number, o: V3, y: V3, r: number, pole: V3, x?: V3, slack = 0, swing = 30, also?: (b: Bones) => number, aslant = 0): Fit {
  const keep = p.r.map((q) => [...q]) as Pose['r'];
  y = norm(y);
  const S = org(bones(p), `upperarm_${s > 0 ? 'l' : 'r'}`), line = norm(sub(o, S));
  const go = (yy: V3, xx: V3, pp: V3): Fit => {
    p.r = keep.map((q) => [...q]) as Pose['r'];
    const miss = grab(p, s, o, yy, xx, r, pp, aslant);
    const b = bones(p);
    return { miss, wrist: wristBend(b, s), roll: forearmRoll(b, s), also: also?.(b) ?? 0 };
  };
  const about = (yy: V3, t: number): V3 => { const a: V3 = Math.abs(yy[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]; const u = norm(cross(yy, a)), v = cross(u, yy); return add(mul(u, Math.cos(t)), mul(v, Math.sin(t))); };
  let best = { c: 1e9, t: 0, w: 0, a: 0, e: 0 };
  const lean = (a: number, e: number): V3 => { const u = about(y, 0), v = about(y, Math.PI / 2); return norm(add(add(y, mul(u, Math.tan(a * D))), mul(v, Math.tan(e * D)))); };
  const pol = (w: number): V3 => qrot(qaxis(line, w * D), pole);
  const t0 = x ? Math.atan2(dot(x, about(y, Math.PI / 2)), dot(x, about(y, 0))) : 0;
  const attempt = (t: number, w: number, a: number, e: number): void => {
    if (x && Math.cos(t - t0) < 0.82) return;
    if (Math.abs(w) > swing || Math.hypot(a, e) > slack + 1e-6) return;
    const yy = lean(a, e), c = strain(go(yy, about(yy, t), pol(w))) + Math.abs(w) * 0.12 + Math.hypot(a, e) * 0.5;
    if (c < best.c) best = { c, t, w, a, e };
  };
  for (let k = 0; k < 24; k++) for (const w of [-swing, 0, swing]) attempt((k / 24) * Math.PI * 2, w, 0, 0);
  // Walk downhill from the best of those.
  for (let st = 1; st > 0.12; st *= 0.55) for (let n = 0; n < 2; n++) {
    const b = { ...best };
    for (const [dt, dw, da, de] of [[1, 0, 0, 0], [-1, 0, 0, 0], [0, 1, 0, 0], [0, -1, 0, 0], [0, 0, 1, 0], [0, 0, -1, 0], [0, 0, 0, 1], [0, 0, 0, -1]] as const)
      attempt(b.t + dt * st * 0.15, b.w + dw * st * 14, b.a + da * st * slack * 0.7, b.e + de * st * slack * 0.7);
  }
  const yy = lean(best.a, best.e);
  return go(yy, about(yy, best.t), pol(best.w));
}
/** Roll the left forearm so the shield's face looks along `d`. */
function face(p: Pose, d: V3): void {
  const b = bones(p), z = mv(carried(b, 'lowerarm_l'), shieldFrame().z);
  const ax = norm(sub(org(b, 'hand_l'), org(b, 'lowerarm_l')));
  const flat = (v: V3): V3 => norm(mad(v, ax, -dot(v, ax)));
  const A = flat(z), B = flat(d);
  turn(p, 'lowerarm_l', qaxis(ax, Math.atan2(dot(cross(A, B), ax), dot(A, B))));
}
/** Bring the shield arm to a wrist place, face looking along `d`; the hand stays straight on the forearm. */
export function shieldTo(p: Pose, w: V3, pole: V3, d: V3): void {
  reach(p, 1, w, pole);
  straight(p, 1);
  face(p, d);
}
/** Hand in line with the forearm, as in the bind pose. */
export function straight(p: Pose, s: number): void {
  const e = s > 0 ? 'l' : 'r';
  const b = bones(p);
  const m = carried(b, `lowerarm_${e}`);
  setRot(p, `hand_${e}`, rotOf(mulBind(m, `hand_${e}`)));
}
const mulBind = (m: M, bone: string): M => mm(m, BIND.get(bone)!);

const blank = (p: Pose): Pose => ({ t: p.t, r: p.r.map((q) => [...q]) as Pose['r'] });
/** Turn the whole back by `deg` to his left (+) and the head back again. */
export function twist(p: Pose, deg: number, head = 1): void {
  for (const n of ['spine_01', 'spine_02', 'spine_03']) turn(p, n, qaxis([0, 1, 0], (deg / 3) * D));
  if (head) { turn(p, 'neck_01', qaxis([0, 1, 0], -deg * 0.4 * head * D)); turn(p, 'Head', qaxis([0, 1, 0], -deg * 0.6 * head * D)); }
}
export const lean = (p: Pose, deg: number): void => { const f = fwdOf(bones(p)); turn(p, 'spine_01', qaxis(cross([0, 1, 0], f), deg * D)); turn(p, 'neck_01', qaxis(cross([0, 1, 0], f), -deg * 0.8 * D)); };

export type Kit = 'sword' | 'spear' | 'greataxe' | 'bow' | 'crossbow' | 'onehand';
export const kitOf = (f: Fighter): Kit => (f.right === 'general-crossbow' ? 'crossbow' : f.left && f.left.includes('bow') ? 'bow' : f.right === 'spear' ? 'spear' : f.right === 'greataxe' || f.right === 'general-axe' || f.right === 'glaive' || f.right === 'warhammer' ? 'greataxe' : f.shield ? 'sword' : 'onehand');

/** How far his body and clothes stand out from the spine's line at hand height (bind pose, metres). */
const sizes = new WeakMap<Fighter, { front: number; side: number; hip: number }>();
export function bulk(f: Fighter): { front: number; side: number; hip: number } {
  let b = sizes.get(f);
  if (b) return b;
  const r = buildFighter(f, { dirs: 1 });
  b = { front: 0, side: 0, hip: 0 };
  r.kind.forEach((k, t) => {
    if (!/^(body|belt|skirt|leg)$/.test(k)) return;
    for (let c = t * 3; c < t * 3 + 3; c++) {
      const x = Math.abs(r.pos[c * 3]!), y = r.pos[c * 3 + 1]!, z = r.pos[c * 3 + 2]!;
      if (y > 0.93 && y < 1.2 && x < 0.16) b!.front = Math.max(b!.front, z);
      if (y > 0.95 && y < 1.2) b!.side = Math.max(b!.side, x);
      if (y > 0.66 && y < 0.95) b!.hip = Math.max(b!.hip, x);
    }
  });
  sizes.set(f, b);
  return b;
}
/** Pose `f` as if he were as broad as the stoutest of `l`: one set of frames serves them all. */
export function asBroadAs(f: Fighter, l: Fighter[]): Fighter {
  const b = l.map(bulk);
  sizes.set(f, { front: Math.max(...b.map((x) => x.front)), side: Math.max(...b.map((x) => x.side)), hip: Math.max(...b.map((x) => x.hip)) });
  return f;
}
/** An empty arm hangs clear of the skirts: swing it out from the shoulder until the hand is. */
export function clearArm(p: Pose, s: number, hip: number): void {
  const e = s > 0 ? 'l' : 'r';
  const b = bones(p), f = fwdOf(b), l = cross([0, 1, 0], f), at = sub(org(b, `hand_${e}`), org(b, 'pelvis'));
  const near = Math.max(dot(at, l) * s, 0.01), want = hip + 0.13;
  // Fading in as the hand comes down past his hips, so that nothing jumps.
  const k = clamp((0.2 - at[1]) / 0.12);
  if (k > 0 && near < want) turn(p, `upperarm_${e}`, qaxis(f, Math.asin(clamp((want - near) / 0.5, 0, 0.6)) * s * k * k * (3 - 2 * k)));
}

/** The crossbow's holds: where the grip is, where it points, the elbows, and how far ahead the left palm lies. */
const BOWHOLD: Record<'aim' | 'run' | 'rest', { twist: number; at: V3; f: V3; right: V3; left: V3; fore: number }> = {
  aim: { twist: -35, at: [-0.209, -0.094, 0.526], f: [0, 0, 1], right: [-2.356, -0.937, -0.525], left: [0.7, -0.665, -0.285], fore: 0.234 },
  run: { twist: 0, at: [-0.232, 1.396, 0.217], f: [0.302, -0.1, 1], right: [-2.019, -0.913, -0.259], left: [0.645, -1.143, -0.239], fore: 0.334 },
  rest: { twist: 0, at: [-0.163, 1.094, 0.186], f: [0.3, -0.399, 1], right: [-1.399, -0.367, -1.146], left: [0.983, -0.585, -0.335], fore: 0.331 },
};
/** Every moment of a fighter by name. */
export function moment(f: Fighter, name: string, t = 0.35): Moment {
  const kit = kitOf(f), R = f.right ? HOLD[f.right] : 0.017;
  const torch = f.left === 'torch';
  const carry = kit === 'sword' || kit === 'onehand' ? 32 : undefined;
  const move = name === 'walk' || name === 'run' ? name : 'idle';
  const p = blank(base(move, t, { carry, torch }));
  const on: [number, number][] = f.right ? [[-1, -1]] : [];
  if (f.left) on.push([1, 1]);
  const bend = (): { C: (v: V3) => V3; d: (v: V3) => V3 } => { const b = bones(p); return { C: (v) => chest(b, v), d: dirs(b) }; };
  const from = (clip: string, time: number): void => { const q = sample(clip, time); p.t = q.t; p.r = q.r; };
  const big = bulk(f), wide = Math.max(0, big.side - 0.17); // stout men hold things further out
  if (!f.right) clearArm(p, -1, big.hip);
  if (!f.left && !f.shield && kit !== 'greataxe') clearArm(p, 1, big.hip);
  if (kit === 'crossbow') {
    // The right fist on the dropped grip, the stock lying across the open left palm.
    const aim = name === 'draw' || name === 'strike', run = name === 'run', K = BOWHOLD[aim ? 'aim' : run ? 'run' : 'rest'];
    if (aim) { from('Sword_Idle', 0.2); lean(p, 5); twist(p, K.twist, 1); }
    const { C, d } = bend();
    // Aimed, the place is measured from his right shoulder (his chest is turned side on), else from his chest.
    const F = norm(aim ? K.f : d(K.f)), at: V3 = aim ? add(org(bones(p), 'upperarm_r'), K.at) : C([K.at[0] - wide, K.at[1], big.front + K.at[2]]);
    const U = norm(sub([0, 1, 0], mul(F, F[1]))), c = CROSS.f[0], n = CROSS.f[1];
    hold(p, -1, at, add(mul(F, n), mul(U, c)), R, aim ? K.right : d(K.right), sub(mul(F, c), mul(U, n)), aim ? 0 : 4, 40);
    const g = gripNow(bones(p), -1, R), far = FAR['general-crossbow']!, W = (v: V3): V3 => add(mul(g.x, v[0]), add(mul(g.y, v[1]), mul(g.z, v[2])));
    hold(p, 1, add(g.o, W(CROSS.at(K.fore, 0.052))), W(CROSS.f), far.r, aim ? K.left : d(K.left), g.z, 0, 40, undefined, far.aslant);
    on.push([1, -1]);
    return { name, pose: p, on, ...(aim ? { nock: [0, 0, 0] as V3 } : {}) };
  }
  // ---- Two hands on a long axe
  if (kit === 'greataxe') {
    let o: V3, y: V3, l = 0.31, pr: V3 = [-0.8, -0.6, -0.3], pl: V3 = [0.8, -0.7, -0.1], x: V3 | undefined;
    if (name === 'raise') { from('Sword_Attack', 0.2); const { C, d } = bend(); o = C([-0.13, 1.66, 0.13]); y = d([-0.12, 0.62, -0.78]); l = -0.135; pr = d([-1, 0.1, 0.5]); pl = d([0.9, 0.0, 0.7]); x = d([0, 0.78, 0.62]); }
    else if (name === 'strike') { from('Sword_Attack', 0.5); const { C, d } = bend(); o = C([0.2, 1.36, big.front + 0.35]); y = d([0.06, 0.35, 1]); l = -0.135; pr = d([-1, -0.3, -0.2]); pl = d([1, 0.3, 0.1]); x = d([0, -1, -0.12]); }
    else if (f.role === 'brute') {
      // Over the right shoulder in one hand, the haft lying on the fur; the left arm swings free.
      const { C } = bend();
      o = C([-0.31, 1.24, 0.27]);
      const rest = C([-0.245, 1.6, -0.05]);
      hold(p, -1, o, sub(rest, o), R, dirs(bones(p))([-1, -0.45, -0.1]), undefined, name === 'run' ? 20 : 8);
      clearArm(p, 1, big.hip);
      return { name, pose: p, on, one: true };
    }
    else if (name === 'run') {
      // On the run it goes in one hand at his side, head first; the left arm swings free.
      const { C, d } = bend();
      hold(p, -1, C([-0.45 - wide, 1.05, 0.16]), d([-0.12, 0.25, 1]), R, d([-1.1, 0, -1]), undefined, 12);
      clearArm(p, 1, big.hip);
      return { name, pose: p, on, one: true };
    }
    else {
      const { C, d } = bend();
      o = C([-0.2, 1.06, big.front + 0.23]); y = d([0.56, 0.8, 0.14]); l = 0.27;
      pr = d([-1, -0.2, -0.3]); pl = d([1, -0.25, 0.2]);
    }
    hold(p, -1, o, y, R, pr, x, 15);
    const g = gripNow(bones(p), -1, R);
    hold(p, 1, mad(g.o, g.y, l), g.y, R, pl);
    on.push([1, -1]);
    return { name, pose: p, on };
  }
  if (kit === 'spear') {
    if (name === 'strike') {
      // A thrust from the guard: the right shoulder driven in behind the shaft.
      from('Sword_Idle', 0.3);
      lean(p, 7);
      twist(p, 22, 1);
      const { C, d } = bend();
      hold(p, -1, C([-big.side - 0.12, 1.17, 0.4]), d([0.12, 0.02, 1]), R, d([-0.6, 0.1, -0.8]), undefined, 6);
      shieldTo(p, C([0.17, 1.3, big.front + 0.24]), d([0.9, -0.5, 0]), d([0.5, 0.16, 1]));
    } else if (name === 'block') { brace(p, R, wide, [0.06, 0.24, 1], [-0.33, 1.2, 0.2]); }
    else if (name === 'run') { const { C, d } = bend(); hold(p, -1, C([-0.36 - wide, 0.98, 0.12]), d([0.03, 0.14, 1]), R, d([-0.5, 0, -1])); guardArm(p, wide); }
    else { const { C, d } = bend(), o = C([-0.33 - wide, 1.12, 0.25]); o[1] = (name === 'walk' ? 1.17 : 1.105); hold(p, -1, o, name === 'walk' ? d([0.03, 1, -0.06]) : d([-0.02, 1, 0.01]), R, d([-0.6, -0.4, -0.8]), undefined, 3); guardArm(p, wide); }
    return { name, pose: p, on };
  }
  if (kit === 'bow') {
    if (name === 'draw' || name === 'strike') {
      from('Sword_Idle', 0.2);
      // Side on, the bow arm straight at the mark, the string at the cheek.
      twist(p, -50, 1);
      const b = bones(p), up: V3 = [0, 1, 0];
      const aimAt: V3 = norm([0.02, 0.04, 1]);
      const S = org(b, 'upperarm_l');
      const o = add(add(S, mul(aimAt, 0.545)), [0, 0.0, 0]);
      const rL = HOLD[f.left!];
      hold(p, 1, o, norm([f.role === 'general' ? -0.3 : -0.12, 1, 0]), rL, [0.7, -0.8, -0.1], aimAt, 6);
      const g = gripNow(bones(p), 1, rL);
      // The great helm keeps the general's hand off his cheek: he draws to the chin.
      const helm = f.role === 'general', ch = mp(carried(bones(p), 'Head'), helm ? [-0.14, 1.44, 0.24] : [-0.09, 1.52, 0.165]);
      // The arrow lies on the top of the fist, beside the bow.
      const rest = add(mad(g.o, g.y, 0.062), mul(g.x, -0.01));
      const ad = norm(sub(rest, ch));
      hold(p, -1, ch, norm(mad(up, ad, -dot(up, ad))), DRAWN, [-0.75, helm ? 0.1 : 0, -0.5], ad, 0, 16);
      const h = gripNow(bones(p), -1, DRAWN);
      const v = sub(h.o, g.o);
      const nock: V3 = [dot(v, g.x), dot(v, g.y), dot(v, g.z)];
      return { name, pose: p, on: [[1, 1]], nock, arrow: true };
    }
    // The bow low at his left side; the string runs past the forearm, not through it.
    const rb = HOLD[f.left!];
    const beside = (b: Bones): number => {
      const g = gripNow(b, 1, rb), E = org(b, 'lowerarm_l'), W = org(b, 'hand_l');
      let worst = 1;
      for (let k = 0; k <= 6; k++) { const q = sub(lerp3(W, E, k / 6), g.o); worst = Math.min(worst, Math.hypot(dot(q, g.x) - STRING_X, dot(q, g.z))); }
      return Math.max(0, 0.06 - worst) * 1500;
    };
    const { C, d } = bend();
    if (name === 'run') hold(p, 1, f.role === 'general' ? C([0.5 + wide, 1.08, 0.37]) : C([0.34 + wide, 1.02, 0.16]), d([0.02, f.role === 'general' ? 0.45 : 0.1, 1]), HOLD[f.left!], d([0.6, 0, -1]), undefined, 10, 30, beside);
    else hold(p, 1, C([0.33 + wide + (f.role === 'general' ? 0.04 : 0), 0.95, 0.12]), d([0.06, 0.5, 0.85]), HOLD[f.left!], d([0.6, 0, -1]), undefined, 10, 30, beside);
    return { name, pose: p, on };
  }
  if (name === 'raise') {
    from('Sword_Attack', 0.24);
    const { C, d } = bend();
    hold(p, -1, C([-0.3, 1.63, 0.15]), d([0.05, 0.7, -0.7]), R, d([-0.9, 0.0, 0.5]), d([0, 0.7, 0.7]), 10);
    if (f.shield) shieldTo(p, C([0.05, 1.18, big.front + 0.18]), d([0.8, -0.6, 0]), d([0.2, 0.0, 1]));
  } else if (name === 'strike') {
    // The mace lands from a standing blow, the sword from a lunge.
    const club = f.right === 'general-mace';
    if (club) { from('Sword_Idle', 0.3); lean(p, 8); } else from('Sword_Attack', 0.5);
    const { C, d } = bend();
    hold(p, -1, C([-0.12, club ? 1.38 : 1.26, big.front + (club ? 0.4 : 0.26)]), d(club ? [0.2, 0.12, 1] : [0.15, 0.42, 1]), R, d([-0.8, -0.3, -0.5]), d([0, -1, 0.42]), 10);
    if (f.shield) shieldTo(p, C([0.24, 1.15, big.front + 0.1]), d([0.8, -0.6, 0]), d([0.8, 0.0, 0.8]));
  } else if (name === 'block' && f.shield) brace(p, R, wide, [0.25, 0.8, 0.5], [-0.3, 1.13, 0.2]);
  else {
    // At rest and on the move: the weapon low at his side, point ahead and down.
    const { C, d } = bend(), run = name === 'run';
    const b = bones(p), g = gripNow(b, -1, R);
    const off = dot(sub(g.o, org(b, 'pelvis')), d([-1, 0, 0]));
    const cloaked = f.role === 'chief' || f.role === 'captain' || f.role === 'general';
    const at = run ? C([(cloaked ? -0.45 : -0.33) - wide, cloaked ? 1.05 : 1.0, cloaked ? 0.16 : 0.13]) : add(g.o, mul(d([-1, 0, 0]), Math.max(0.02, big.hip + 0.075 - off)));
    hold(p, -1, at, d(run ? [-0.12, 0.25, 1] : [-0.16, -0.42, 1]), R, d([run && cloaked ? -1.1 : -0.5, 0, -1]), undefined, 12);
    if (f.shield) guardArm(p, wide);
  }
  if (torch && name !== 'idle') {
    const { C } = bend();
    hold(p, 1, C([0.3 + wide, 1.27, 0.33]), [0.06, 1, 0.12], HOLD.torch, dirs(bones(p))([0.9, -1, -0.1]), undefined, 10);
  }
  return { name, pose: p, on };

  function brace(p: Pose, r: number, _w: number, blade: V3, at: V3): void {
    from('Sword_Idle', 0.3);
    lean(p, 5);
    const { C, d } = bend();
    shieldTo(p, C([0.03, 1.26, big.front + 0.24]), d([0.85, -0.7, 0]), d([0.12, 0.14, 1]));
    hold(p, -1, C(at), d(blade), r, d([-0.8, -0.5, -0.5]), undefined, 12);
  }
  function guardArm(p: Pose, w: number): void {
    // The shield at his side, off the thigh.
    const { C, d } = bend();
    const run = name === 'run';
    shieldTo(p, C([(run ? 0.31 : 0.25) + w, run ? 1.2 : 1.13, run ? 0.34 : 0.3]), d([0.8, -1, -0.1]), d([1, run ? 0 : -0.04, run ? 0.22 : 0.4]));
  }
}
export const MOMENTS = (f: Fighter): string[] => { const k = kitOf(f); return k === 'bow' || k === 'crossbow' ? ['idle', 'walk', 'run', 'draw'] : k === 'greataxe' ? ['idle', 'walk', 'run', 'raise', 'strike'] : k === 'spear' ? ['idle', 'walk', 'run', 'strike', 'block'] : f.shield ? ['idle', 'walk', 'run', 'raise', 'strike', 'block'] : ['idle', 'walk', 'run', 'raise', 'strike']; };
