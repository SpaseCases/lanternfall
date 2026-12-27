// The general's first-person pieces: his fists, sword, axe, bow, arrow, shield and plate arms, the
// same models his body carries, each laid out in the space src/render/general/viewModel.ts poses it
// in. tools/bake-general-gear.ts writes them to src/data/generalGear.ts.
//
// A hand's space (fists, sword, axe, bow): the handle runs up Y through the origin, the wrist is
// toward +Z, the knuckles toward -Z, a right hand's back toward +X (a left's toward -X). Arms: Z from
// the wrist (or elbow) back, the hand's back along X. The shield: its face toward -Z, y up. The
// arrow: from its nock along -Z.

import { add, dot, lerp, mul, norm, plain, shade, sub, type Col, type Frame, type V3 } from '../mesh.ts';
import { MAIL, MAIL_D, ringmail } from './figure.ts';
import { buildHand, gripFrame } from './hand.ts';
import { hammer, hatchet, legs, logRope, logs, rod, trout, withy } from './handTools.ts';
import { UPRIGHT } from './piece.ts';
import { finishRig, joint, RigMesh, RIDE, type Rigged } from './skin.ts';
import { ARROW_LEN, buildHeld, buildShield, DRAWN, FAR, type Held } from './weapons.ts';

export interface Piece { pos: Float32Array; nor: Float32Array; col: Float32Array }

const P = plain('#989eaa'), PD = plain('#6c717c'), GOLD = plain('#c99a3c'), GOLD_D = plain('#8e6a28');
const IRON = plain('#5d5f66'), LEATHER = plain('#5b3a26'), LEATHER_D = plain('#38251a'), RED = plain('#6e231e');
const FIELD = plain('#8a1a21');
const GLOVE = { skin: P, bare: false, k: 1.08, plate: shade(P, 1.06) };
const AO = { dirs: 90, ao: 0.6 };

/** How far each fist sits below its handle's middle (so the thumb clears a guard or an arrow), and what it closes on. */
export const FISTS = {
  sword: { s: -1, r: 0.018, down: 0.019 },
  axe: { s: -1, r: 0.0212, down: 0.008 },
  'axe-left': { s: 1, r: 0.0212, down: 0.008 },
  shield: { s: 1, r: 0.0149, down: 0.008 },
  bow: { s: 1, r: 0.0242, down: 0.014 },
  draw: { s: -1, r: DRAWN, down: 0 },
  // 8b
  mace: { s: -1, r: 0.0185, down: 0.004 },
  lance: { s: -1, r: 0.02, down: 0.004 },
  crossbow: { s: -1, r: 0.019, down: 0.004 },
  'crossbow-left': { s: 1, r: 0.012, down: 0 },
  torch: { s: 1, r: 0.019, down: 0.004 },
} as const;
export type FistName = keyof typeof FISTS;

const cut = (r: Rigged, keep: (t: number) => boolean, at: (p: V3) => V3, turn: (n: V3) => V3): Piece => {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (let t = 0; t < r.tris; t++) {
    if (!keep(t)) continue;
    for (let c = 0; c < 3; c++) {
      const i = (t * 3 + c) * 3;
      pos.push(...at([r.pos[i]!, r.pos[i + 1]!, r.pos[i + 2]!]));
      nor.push(...norm(turn([r.nor[i]!, r.nor[i + 1]!, r.nor[i + 2]!])));
      col.push(r.col[i]!, r.col[i + 1]!, r.col[i + 2]!);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col) };
};
/** From a handle's frame on the body to the hand's space of the view. */
const seen = (f: Frame): { at: (p: V3) => V3; turn: (n: V3) => V3 } => {
  const turn = (d: V3): V3 => [dot(d, f.z), dot(d, f.y), -dot(d, f.x)];
  return { at: (p) => turn(sub(p, f.o)), turn };
};
/** His own colours where a lance shows its rider's crest: crimson and gold. */
const tints: V3[] = Array.from({ length: 7 }, (_, i) => (i === 5 ? FIELD.c : i === 6 ? GOLD.c : [1, 1, 1]) as V3);

/** A fist on its handle (built together, so each shades the other) and the handle, cut apart; and where the wrist is. */
function held(name: FistName, gear: ((m: RigMesh, f: Frame) => void) | null): { fist: Piece; fingers: Piece[]; wrist: V3 } {
  const { s, r, down } = FISTS[name];
  // The crossbow's left hand lies open under the fore-end, across it.
  const cup = name === 'crossbow-left' ? { aslant: FAR['general-crossbow']!.aslant, half: 0.0195 } : null;
  const g = cup ? gripFrame(s, r, cup.aslant) : gripFrame(s, r);
  const f: Frame = { ...g, o: add(g.o, mul(g.y, down)) };
  const m = new RigMesh();
  const draw = name === 'draw';
  // The string bends away between the fingers, so a drawing thumb lies folded across the palm.
  buildHand(m, s, draw ? { ...GLOVE, tuck: true } : cup ? { ...GLOVE, cup } : GLOVE, r);
  m.parts.filter((p) => p.name === 'finger').forEach((p, i) => { p.name = `finger-${i}`; });
  gear?.(m, f);
  const rig = finishRig(m, tints, AO), v = seen(f), e = s > 0 ? 'l' : 'r';
  const hand = (t: number): boolean => rig.kind[t]!.startsWith('hand');
  return {
    fist: cut(rig, (t) => hand(t) && !(draw && rig.part[t]!.startsWith('finger')), v.at, v.turn),
    fingers: draw ? [0, 1, 2, 3].map((i) => cut(rig, (t) => rig.part[t] === `finger-${i}`, v.at, v.turn)) : [],
    wrist: v.at(joint(`hand_${e}`)),
  };
}
/** A held thing alone, in the hand's space. */
function alone(go: (m: RigMesh) => void, keep: (part: string) => boolean = () => true, view = seen(UPRIGHT)): Piece {
  const m = new RigMesh();
  m.skin = RIDE('pelvis');
  go(m);
  const r = finishRig(m, tints, AO);
  return cut(r, (t) => keep(r.part[t]!), view.at, view.turn);
}
const gear = (k: Held) => (m: RigMesh, f: Frame): void => { m.skin = RIDE('pelvis'); buildHeld(m, k, f, { long: true, rigged: true }); };

// ---- The shield ------------------------------------------------------------------------------

/** His heater a little smaller than on his body (0.465 by 0.6 m, as the view has had it), its back's edges at z = 0.006. */
const SHIELD_K = 0.93;
export interface Hold { bar: V3; strap: V3; half: number; r: number; back: number; /** The forearm's axis: above the board, and across the strap line. */ armZ: number; armU: number }
function shield(h: Hold): Piece {
  const lift = 0.0095;
  // Shield space of the body (Z out of the arm) → the view's (its face toward -Z).
  const f: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const out = (p: V3): V3 => [-p[0] * SHIELD_K, p[1] * SHIELD_K, -p[2] + lift];
  const back = (p: V3): V3 => [-p[0] / SHIELD_K, p[1] / SHIELD_K, lift - p[2]];
  const board = (x: number): number => out([0, 0, 0.034 - 0.72 * (x / SHIELD_K) ** 2])[2];
  const across: V3 = [h.strap[1], -h.strap[0], 0];
  const on = (t: number, u: number, z: number): V3 => add(add([h.bar[0], h.bar[1], z], mul(h.strap, t)), mul(across, u));
  const arm = (t: number, u: number, z: number): V3 => on(t, u + h.armU, z);
  const m = new RigMesh();
  m.skin = RIDE('pelvis');
  buildShield(m, 'general', { field: FIELD, charge: GOLD }, f);
  m.parts = m.parts.filter((p) => p.name !== 'strap' && p.name !== 'grip');
  m.kinds.length = m.parts.length;
  m.skins.length = m.parts.length;
  m.warp = back;
  // The bar, wound in leather, on two forged legs that splay onto the board.
  m.part('grip', 50);
  const n = 12;
  m.tube(Array.from({ length: n + 1 }, (_, i) => on(0, lerp(-h.half, h.half, i / n), h.bar[2])), Array.from({ length: n + 1 }, (_, i) => h.r * (i % 2 ? 1 : 0.94)), 8, (i) => (i % 2 ? RED : shade(RED, 0.65)), { face: [0, 0, 1], cap0: RED, cap1: RED });
  for (const u of [-1, 1]) {
    const a = u * (h.half + 0.004), foot = on(0, u * (h.half + 0.022), 0), z = board(foot[0]);
    m.part('grip', 50).tube([on(0, a - u * 0.008, h.bar[2]), on(0, a + u * 0.004, h.bar[2] - 0.002), on(0, a + u * 0.012, h.bar[2] - 0.02), [foot[0], foot[1], z + 0.012], [foot[0], foot[1], z]], [0.0098, 0.0105, 0.0095, 0.009, 0.0105], 6, () => IRON, { face: [h.strap[0], h.strap[1], 0], cap0: IRON });
    m.part('band', 35).tube([[foot[0], foot[1], z - 0.002], [foot[0], foot[1], z + 0.005]], [0.021, 0.018], 8, () => GOLD_D, { face: [1, 0, 0], cap1: GOLD_D });
  }
  // A quilted pad under the forearm, following the board's curve, and the strap over it with a buckle.
  const pad = h.armZ - 0.062;
  m.part('pad', 45);
  const T = [0.09, 0.105, 0.17, 0.235, 0.3, 0.315];
  m.loft(T.map((t, i) => [-0.046, -0.034, 0, 0.034, 0.046].map((u, j) => { const q = arm(t, u, 0), z = board(q[0]); return [q[0], q[1], i === 0 || i === 5 || j === 0 || j === 4 ? z : Math.max(z + 0.006, pad + 0.004 * (Math.abs(u) / 0.034) - (j === 2 ? 0 : 0.001))] as V3; })), (i, j) => shade(LEATHER, j % 2 ? 0.85 : 1.05 - 0.05 * (i % 2)), { closed: false, out: [0, 0, 1] });
  const loop = 0.28, w = 0.0635, top = h.armZ + 0.06;
  m.part('strap', 50, true);
  const row = (d: number): V3[] => [[-w - 0.004, null], [-w, h.armZ], [-w * 0.72, h.armZ + 0.043], [0, top], [w * 0.72, h.armZ + 0.043], [w, h.armZ], [w + 0.004, null]].map(([u, z]) => { const q = arm(loop + d, u!, 0); return [q[0], q[1], z ?? board(q[0])]; });
  m.loft([row(-0.0165), row(0.0165)], () => LEATHER_D, { closed: false, out: [0, 0, 1], inner: shade(LEATHER_D, 0.8) });
  m.part('band', 35);
  for (const d of [-0.021, 0.021]) m.tube([arm(loop + d, -0.012, top + 0.001), arm(loop + d, 0.012, top + 0.001)], [0.0032, 0.0032], 5, () => GOLD, { face: [0, 0, 1], cap0: GOLD, cap1: GOLD });
  const r = finishRig(m, tints, AO);
  const turn = (v: V3): V3 => [-v[0] / SHIELD_K, v[1] / SHIELD_K, -v[2]];
  // Mirroring two axes keeps the faces the right way out.
  return cut(r, () => true, out, turn);
}

// ---- Arms ------------------------------------------------------------------------------------

const Z = (z: number): V3 => [0, 0, z];
const X: V3 = [1, 0, 0];
/** A plate's low ridge along the back of the arm (and its underside). */
const ridge = (k: number) => (_: number, a: number): number => k * Math.abs(Math.sin(a)) ** 10;
/** Wrist at the origin, elbow at z = 0.4: the gauntlet's flared cuff over the vambrace, mail at the elbow. */
const forearm = (m: RigMesh): void => {
  const N = 14, tube = (name: string, crease: number, rows: [number, number, Col][], o: { ridge?: number } = {}): void => {
    m.part(name, crease).tube(rows.map((r) => Z(r[0])), rows.map((r) => r[1]), N, (i) => rows[i]![2], { face: X, strip: (i) => rows[i]![2], bump: ridge(o.ridge ?? 0) });
  };
  tube('mail', 60, Array.from({ length: 11 }, (_, i) => [0.3 + i * 0.013, 0.0475 + (i % 2) * 0.0012, ringmail(MAIL, i, 0)]));
  tube('vambrace', 32, [[0.05, 0.036, shade(P, 0.6)], [0.06, 0.0395, P], [0.15, 0.0455, shade(P, 1.03)], [0.25, 0.0525, shade(P, 1.0)], [0.312, 0.055, GOLD], [0.318, 0.0572, GOLD], [0.33, 0.0572, GOLD_D], [0.334, 0.05, GOLD_D], [0.334, 0.046, GOLD_D]], { ridge: 0.05 });
  tube('band', 30, [[0.182, 0.0475, GOLD_D], [0.183, 0.0498, GOLD], [0.193, 0.0506, GOLD_D], [0.194, 0.0482, GOLD_D]], { ridge: 0.05 });
  // The cuff: closed round the wrist, wider toward the elbow.
  tube('cuff', 32, [[-0.02, 0.029, shade(P, 0.35)], [-0.021, 0.0385, shade(P, 0.95)], [-0.012, 0.04, P], [0.02, 0.0415, shade(P, 1.04)], [0.074, 0.0505, GOLD], [0.078, 0.0528, GOLD], [0.088, 0.0532, GOLD_D], [0.091, 0.049, shade(P, 0.3)], [0.07, 0.044, shade(P, 0.3)]], { ridge: 0.04 });
  m.part('rivet', 40);
  for (const z of [0.066, 0.3]) for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2, r = z < 0.1 ? 0.0494 : 0.0545; m.ball([Math.cos(a) * r, Math.sin(a) * r, z], [0.0042, 0.0042, 0.0042], GOLD, 3, 5); }
};
/** The elbow cop: a round plate, a gold-edged fan, a boss. Inside 72 mm. */
const elbow = (m: RigMesh): void => {
  const N = 14;
  const ring = (z: number, r: number): V3[] => Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2, k = 1 + 0.05 * Math.abs(Math.cos(a)) ** 10; return [Math.cos(a) * r * k, Math.sin(a) * r * k, z]; });
  m.part('couter', 34);
  const R: [number, number, Col][] = [[-0.055, 0.05, PD], [-0.05, 0.0555, GOLD], [-0.042, 0.0575, P], [-0.02, 0.0625, shade(P, 1.05)], [0.0, 0.0655, shade(P, 1.08)], [0.02, 0.0625, P], [0.042, 0.053, P], [0.056, 0.036, shade(P, 0.95)], [0.064, 0.016, shade(P, 0.95)]];
  m.loft(R.map((r) => ring(r[0], r[1])), (i) => R[i]![2], { strip: (i) => R[i]![2], cap0: shade(PD, 0.5), cap1: P });
  m.part('band', 30);
  for (const s of [1, -1]) m.tube([[s * 0.0625, 0, 0], [s * 0.0705, 0, 0]], [0.0165, 0.012], 8, () => GOLD, { face: [0, 0, 1], cap1: GOLD_D });
};
/** The upper arm at unit length (the view stretches it, elbow to shoulder): mail, and a plate round its middle. */
const upper = (m: RigMesh): void => {
  const N = 14, n = 22;
  m.part('mail', 60).tube(Array.from({ length: n + 1 }, (_, i) => Z(i / n)), Array.from({ length: n + 1 }, (_, i) => lerp(0.0535, 0.0625, i / n) + (i % 2) * 0.0012), N, (i, j) => (i === n ? MAIL_D : ringmail(MAIL, i, j)), { face: X, strip: (i, j) => ringmail(MAIL, i, j) });
  const R: [number, number, Col][] = [[0.17, 0.054, PD], [0.171, 0.0592, GOLD], [0.2, 0.0597, GOLD_D], [0.205, 0.0592, P], [0.45, 0.0625, shade(P, 1.04)], [0.7, 0.0658, P], [0.72, 0.0675, GOLD], [0.75, 0.0678, GOLD_D], [0.752, 0.061, PD]];
  m.part('rerebrace', 32).tube(R.map((r) => Z(r[0])), R.map((r) => r[1]), N, (i) => R[i]![2], { face: X, strip: (i) => R[i]![2], bump: ridge(0.04) });
};
const asIs = { at: (p: V3): V3 => p, turn: (p: V3): V3 => p };

/** Every piece by its name in the view, and each fist's wrist. */
export function ownEyes(hold: (shieldWrist: V3) => Hold): { pieces: Record<string, Piece>; wrists: Record<string, V3>; fingers: number[] } {
  const pieces: Record<string, Piece> = {}, wrists: Record<string, V3> = {}, fingers: number[] = [];
  const fist = (name: FistName, mesh: string, g: Held | null): void => {
    const h = held(name, g && gear(g));
    pieces[mesh] = h.fist;
    h.fingers.forEach((p, i) => {
      // Each about its own middle: the view sets them on the string one by one.
      let lo = Infinity, hi = -Infinity;
      for (let k = 1; k < p.pos.length; k += 3) { lo = Math.min(lo, p.pos[k]!); hi = Math.max(hi, p.pos[k]!); }
      fingers.push((lo + hi) / 2);
      for (let k = 1; k < p.pos.length; k += 3) p.pos[k]! -= (lo + hi) / 2;
      pieces[`draw-finger-${i}`] = p;
    });
    // The strapped arm sits 4 mm further into its fist, so the elbow is where the shield's places were tuned for.
    wrists[name] = name === 'shield' ? add(h.wrist, [0, 0, -0.0038]) : h.wrist;
  };
  fist('sword', 'fist-sword', 'general-sword');
  fist('axe', 'fist-axe', 'general-axe');
  fist('axe-left', 'fist-axe-left', 'general-axe');
  fist('bow', 'fist-bow', 'general-bow');
  fist('shield', 'fist-shield', null);
  fist('draw', 'fist-draw', null);
  pieces.sword = alone((m) => gear('general-sword')(m, UPRIGHT));
  pieces.axe = alone((m) => gear('general-axe')(m, UPRIGHT));
  const bow = (m: RigMesh): void => gear('general-bow')(m, UPRIGHT);
  pieces.bow = alone(bow, (p) => p === 'limb' || p === 'nock');
  pieces['bow-grip'] = alone(bow, (p) => p === 'wrap' || p === 'band');
  pieces.arrow = alone((m) => gear('arrow')(m, UPRIGHT), undefined, { at: (p) => [p[0], p[2], -p[1]], turn: (p) => [p[0], p[2], -p[1]] });
  pieces.shield = shield(hold(wrists.shield!));
  // 8b: the mace, the lance, the torch (its live flame is drawn by the view); the crossbow with its bow slack and spanned, its string and bolt apart.
  fist('mace', 'fist-mace', 'general-mace');
  fist('lance', 'fist-lance', 'lance');
  fist('crossbow', 'fist-crossbow', 'general-crossbow');
  fist('crossbow-left', 'fist-crossbow-left', null);
  fist('torch', 'fist-torch', 'torch');
  pieces.mace = alone((m) => gear('general-mace')(m, UPRIGHT));
  pieces.lance = alone((m) => { m.skin = RIDE('pelvis'); buildHeld(m, 'lance', UPRIGHT, { fly: 0.5 }); });
  pieces.torch = alone((m) => gear('torch')(m, UPRIGHT), (p) => p !== 'flame');
  const cross = (span: boolean) => (m: RigMesh): void => { m.skin = RIDE('pelvis'); buildHeld(m, 'general-crossbow', UPRIGHT, span ? { nock: [0, 0, 0] } : {}); };
  const BENT = /^(prod|nock)$/, LOOSE = /^(string|bolt|bolthead|vane)$/;
  pieces.crossbow = alone(cross(false), (p) => !BENT.test(p) && !LOOSE.test(p));
  pieces['prod-slack'] = alone(cross(false), (p) => BENT.test(p));
  pieces['prod-spanned'] = alone(cross(true), (p) => BENT.test(p));
  pieces.bolt = alone(cross(true), (p) => /^(bolt|bolthead|vane)$/.test(p));
  // 9n: his tools, fish and a deer over his shoulders, held in the mace's fist (right) and the torch's (left).
  const thing = (go: (m: RigMesh) => void): Piece => alone((m) => { m.kind = 'gear'; go(m); });
  pieces.hammer = thing(hammer);
  pieces.rod = thing(rod);
  pieces.withy = thing(withy);
  pieces.trout = thing(trout);
  pieces['deer-fore'] = thing((m) => legs(m, false));
  pieces['deer-hind'] = thing((m) => legs(m, true));
  // 20
  pieces.hatchet = thing(hatchet);
  pieces['log-rope'] = thing(logRope);
  pieces.logs = alone((m) => { m.kind = 'gear'; logs(m); }, undefined, asIs);
  pieces.forearm = alone(forearm, undefined, asIs);
  pieces.elbow = alone(elbow, undefined, asIs);
  pieces.upper = alone(upper, undefined, asIs);
  return { pieces, wrists, fingers };
}
export { ARROW_LEN };
