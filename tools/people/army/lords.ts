// 34: the four warlords' clothes and heads, after their paper portraits (src/ui/paperFaces.ts) and in their flags' colours
// (LORD_LOOK in src/render/lordBanners.ts). cast.ts buildFighter calls dressLord; what they carry is in weapons.ts.
// Nothing here takes a tint: each has one look.

import { add, mad, norm, plain, shade, type Col, type V3 } from '../mesh.ts';
import { buildBeard, buildHair, type Head } from '../head.ts';
import { BRASS, dome, cowl, Fig, GOLD, GOLD_D, IRON, IRON_D, MAIL, MAIL_D, nasal, onDome, ringmail, STEEL, STEEL_D, type Dome } from './figure.ts';
import type { HandLook } from './hand.ts';
import { HANG, HEAD, RIDE, TORSO, type RigMesh, type SkinFn } from './skin.ts';

export type LordName = 'torch' | 'widow' | 'hammer' | 'rider';
export interface Dress {
  fig: Fig; m: RigMesh; h: Head; r: () => number; skin: Col; hair: Col; mounted: boolean;
  inHead(go: () => void, skin?: SkinFn, kind?: string): void;
  hands(look: (s: number) => HandLook): void;
  glove(c: Col, plate?: Col): HandLook;
}

/** Pointed locks: from a place on the head, along a way out. */
const lock = (m: RigMesh, o: V3, d: V3, long: number, fat: number, c: Col, sag = 0): void => {
  const n = norm(d);
  m.tube([mad(o, n, -0.012), add(mad(o, n, long * 0.45), [0, -sag * 0.3, 0]), add(mad(o, n, long), [0, -sag, 0])], [fat, fat * 0.72, 0.0015], 5, (i) => shade(c, 0.85 + 0.12 * i));
};
/** A belt over whatever he wears, and a face with its brows. */
const face = (o: Dress, stubble: number, browW: number, eye?: Col): void => { o.h.build(o.m, o.skin, o.hair, { stubble, ears: true, lash: false, browW, age: 1, ...(eye && { eye }) }); };
/** A long skirt or coat: split over the thighs in the saddle. */
function coat(o: Dress, hem: number, col: Col, edge: Col, open = 0): void {
  if (o.mounted) o.fig.splitTail({ yoke: 0.87, hem: Math.max(hem, 0.56), off: 0, drop: 0.13, name: 'coat', col: (v) => shade(col, 1 - 0.12 * v), edge, inner: shade(col, 0.35) });
  else o.fig.tail(hem, 0, (v, j) => (v > 0.92 ? edge : shade(col, (1 - 0.14 * v) * (0.95 + 0.08 * (j % 2)))), { vs: [0, 0.2, 0.42, 0.66, 0.9, 1], strip: true, cut: (j) => (j < 2 || j > 22 ? open : 0) });
}

export function dressLord(id: LordName, o: Dress): void {
  ({ torch, widow, hammer, rider })[id](o);
}

/** The Torchman: a scorched coat under a cloak like a fire, hair and beard in flames, soot across his eyes. */
function torch(o: Dress): void {
  const { fig, m, h, r } = o;
  const hide = plain('#54301f'), dark = plain('#341d14'), rust = plain('#8e2417'), orange = plain('#d86a1e'), sun = plain('#ecbc42');
  fig.dressLegs(shade(dark, 1.15), { from: 0.35, shoe: 'boot', leather: plain('#2a1a14') });
  fig.trunk((y, a) => shade(hide, 0.95 + 0.07 * Math.sin(a * 6 + y * 20)), { top: 1.44 });
  coat(o, 0.6, rust, plain('#5f1810'));
  // Tongues of flame round his hips.
  fig.tail(0.7, 0.017, (v, j) => (v > 0.75 ? sun : v > 0.4 ? orange : shade(orange, 0.8 + 0.1 * (j % 2))), { vs: [0, 0.25, 0.5, 0.75, 1], strip: true, name: 'sash', cut: (j) => [0, 0.09, 0.17, 0.09][j % 4]! });
  fig.throat(o.skin);
  for (const s of [1, -1]) { fig.clothArm(s, rust); fig.bracer(s, plain('#3b2720'), BRASS, { from: 1.3, bare: false, off: 0.007 }); }
  fig.strapOver(1, dark, { off: 0.02, buckle: BRASS });
  fig.drape(orange, 0.3, { lining: rust, wide: 1.04 });
  // A collar of flames on his shoulders: three rows, dark to bright.
  for (const [top, hem, c, off] of [[1.53, 1.3, rust, 0.012], [1.53, 1.36, orange, 0.025], [1.535, 1.42, sun, 0.041]] as const) fig.collar((v, j) => shade(c, 0.86 + 0.14 * v + 0.05 * (j % 2)), top, hem, { off, dag: 0.055, rows: 3 });
  fig.waistBelt(dark, { plate: BRASS });
  o.hands(() => o.glove(plain('#33231c')));
  const red = plain('#b8371a'), fire = plain('#dd5a1c');
  o.inHead(() => {
    face(o, 0.8, 1.5, plain('#f0d9a8'));
    buildHair(h, m, 'crop', red, r);
    buildBeard(h, m, 'full', red, r);
    // Rays of hair all round, two rows; the front ones stand up off his brow.
    m.part('hair', 40);
    for (let i = 0; i < 13; i++) {
      const a = ((i / 13) * 2 - 1) * Math.PI, c = Math.cos(a), s = Math.sin(a), p = h.skull(a || 0.001, 0.07);
      lock(m, [p[0], c > 0.5 ? 0.092 : 0.055, p[2] * 0.95], [s * 1.1, c > 0.5 ? 0.95 : 0.35, c * 0.55 - 0.05], 0.085 + 0.02 * (i % 2), 0.024, i % 2 ? fire : red);
      if (i % 2 === 0) lock(m, [p[0] * 0.55, 0.125, p[2] * 0.55], [s * 0.7, 1, c * 0.5 - 0.1], 0.095, 0.024, i % 4 ? red : fire);
    }
    // Moustaches swept out, and more down from his jaw.
    m.part('beard', 40);
    for (const s of [1, -1]) for (const [y, up, k] of [[-0.044, 0.25, 0.085], [-0.056, -0.25, 0.075]] as const) { const p = h.on(s * 0.03, y); lock(m, [p[0], y, p[2] + 0.004], [s, up, -0.12], k, 0.015, up > 0 ? red : fire); }
    m.part('beard', 40);
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.27, p = h.at(a || 0.001, -0.085);
      lock(m, [p[0], -0.095, p[2] * 0.93], [Math.sin(a) * 0.9, -1, Math.cos(a) * 0.55], 0.12 - 0.011 * Math.abs(i), 0.024, i % 2 ? fire : red);
    }
    band(o, 0.0, 0.021, plain('#241712'));
  }, HEAD, 'head');
}
/** A stripe of soot across the eyes: above and below them, round to the temples. */
function band({ h, m }: Dress, lo: number, hi: number, c: Col): void {
  const P = (x: number, y: number): V3 => { const p = h.on(x || 0.0001, y); return [p[0] * 1.004, p[1], p[2] + 0.0032]; };
  for (const s of [1, -1]) {
    for (const [y0, y1] of [[hi, hi + 0.013], [hi + 0.013, hi + 0.028], [lo - 0.016, lo - 0.004], [lo - 0.004, lo + 0.005]] as const) {
      m.part('paint', 50, true, 0.4);
      m.loft([y0, y1].map((y) => [0.004, 0.013, 0.026, 0.042, 0.056, 0.066].map((x) => P(s * x, y))), () => c, { closed: false, out: [0, 0, 1] });
    }
    // Soot round the eye itself, under it, so the eye shows light.
    m.part('paint', 50, true, 0.4);
    m.loft([lo + 0.003, lo + 0.013, hi + 0.002].map((y) => [0.004, 0.02, 0.036, 0.052].map((x) => { const p = P(s * x, y); return [p[0], p[1], p[2] - 0.0014] as V3; })), () => c, { closed: false, out: [0, 0, 1] });
    m.part('paint', 50, true, 0.4);
    m.loft([lo - 0.016, lo + 0.008, hi + 0.028].map((y) => [0.05, 0.058, 0.066].map((x) => P(s * x, y))), () => c, { closed: false, out: [0, 0, 1] });
  }
}

/** The Grey Widow: a deep dark hood and cloak, a pale gown and white hair, the moon at her breast. */
function widow(o: Dress): void {
  const { fig, m, h } = o;
  const night = plain('#30313d'), slate = plain('#7f8490'), pale = plain('#e6e0d0'), white = plain('#f0ecdd');
  fig.dressLegs(shade(night, 0.8), { from: 0.35, shoe: 'boot', leather: plain('#22222a') });
  fig.trunk((y, a) => shade(Math.abs(Math.sin(a / 2)) < 0.42 ? pale : slate, 0.96 + 0.04 * Math.sin(a * 5 + y * 14)), { top: 1.44 });
  // Slate, open down the front on the pale gown.
  coat(o, 0.4, pale, shade(slate, 0.8));
  fig.tail(0.44, 0.016, (v, j) => (v > 0.94 ? night : shade(slate, (1 - 0.15 * v) * (0.94 + 0.1 * (j % 2)))), { vs: [0, 0.2, 0.45, 0.7, 0.93, 1], strip: true, name: 'coat-tail', cut: (j) => (j < 3 || j > 21 ? 0.5 : 0) });
  fig.throat(o.skin);
  for (const s of [1, -1]) { fig.clothArm(s, slate); fig.bracer(s, night, plain('#c9ccd4'), { from: 1.35, bare: false, off: 0.006 }); }
  fig.drape(night, 0.16, { lining: slate, wide: 1.06 });
  fig.collar((v, j) => (v > 0.88 ? pale : shade(night, (0.9 + 0.2 * v) * (0.96 + 0.06 * (j % 2)))), 1.53, 1.33, { off: 0.014, rows: 4, strip: true, point: 0.05 });
  // The moon on her breast.
  fig.on('body', TORSO);
  const at = (x: number, y: number, e: number): V3 => fig.torso(x / 0.17, 1.2 + y, e);
  const disc = (R: number, e: number, c: Col, cx = 0, cy = 0): void => { m.part('emblem', 40, true, 0.4); m.loft([Array.from({ length: 12 }, (_, i) => at(cx + Math.cos((i / 12) * 6.2832) * R, cy + Math.sin((i / 12) * 6.2832) * R, e)), Array.from({ length: 12 }, () => at(cx, cy, e + 0.002))], () => c, { out: [0, 0, 1] }); };
  disc(0.048, 0.017, plain('#23242d'));
  disc(0.036, 0.021, white);
  disc(0.029, 0.0245, plain('#23242d'), 0.014, 0.006);
  fig.waistBelt(night, { plate: plain('#c9ccd4') });
  o.hands(() => o.glove(plain('#2a2a34')));
  o.inHead(() => {
    h.build(m, o.skin, o.hair, { stubble: 0, ears: false, lash: true, browW: 0.8, age: 1 });
    // Straight white hair from a parting, down both sides of her face onto her breast.
    m.part('hair', 45, true);
    for (const s of [1, -1]) m.tube([[s * 0.016, 0.106, 0.08], [s * 0.05, 0.075, 0.093], [s * 0.071, 0.0, 0.085], [s * 0.074, -0.08, 0.088], [s * 0.068, -0.17, 0.116], [s * 0.06, -0.26, 0.138], [s * 0.052, -0.31, 0.142]], [[0.012, 0.01], [0.02, 0.012], [0.019, 0.014], [0.022, 0.015], [0.025, 0.014], [0.021, 0.011], [0.003, 0.003]], 7, (i, j) => shade(white, 0.86 + 0.12 * ((i + j) % 2)));
  }, (p) => (p[1] < 1.5 ? HANG(p) : HEAD(p)), 'head');
  o.inHead(() => {
    cowl(m, (i, j) => shade(night, (0.9 + 0.05 * i) * (0.96 + 0.06 * (j % 2))), { peak: 1, k: 1.08, inner: shade(slate, 0.55) });
    // Its slate edge, and the point over her brow.
    m.part('cowl', 40, true);
    const N = 13, e = (k: number, z: number): V3[] => Array.from({ length: N }, (_, j) => { const a = ((j / (N - 1)) * 2 - 1) * 2.35, c = Math.cos(a); return [Math.sin(a) * 0.087 * k, (c > 0 ? 0.092 + 0.022 * c ** 6 : 0.12) * c * k, z] as V3; });
    m.loft([e(0.93, 0.086), e(1, 0.096), e(1.1, 0.088)], () => slate, { closed: false, out: [0, 0, 1], inner: shade(slate, 0.5) });
  }, HANG, 'cowl');
}

/** The Hammer: an iron cap and a bar over his nose, a beard like a block, shoulders of plate, the blue and white chequer. */
function hammer(o: Dress): void {
  const { fig, m, h, r } = o;
  const navy = plain('#2b3a5c'), blue = plain('#2a5596'), cream = plain('#e8dfc6'), steel = plain('#87919f');
  const check = (i: number, j: number): Col => ((i + j) % 2 ? blue : cream);
  fig.dressLegs(shade(MAIL, 0.7), { from: 0.35, shoe: 'boot', leather: plain('#33281f') });
  fig.trunk((_y, _a, k) => shade(navy, 0.95 + 0.12 * k), { top: 1.44, off: 0.004 });
  fig.tail(0.52, 0, (v, j) => (v > 0.88 ? MAIL_D : ringmail(MAIL, Math.round(v * 12) >> 1, j)), { cut: (j) => (j % 2 ? 0 : 0.03), rows: 6, strip: true });
  // The chequer, front and back, over the mail.
  fig.tail(0.62, 0.017, (v, j) => check(Math.floor(v * 4.99), j >> 1), { vs: [0, 0.2, 0.4, 0.6, 0.8, 1], strip: true, name: 'tabard', cut: (j) => { const a = Math.abs(((j / 24) * 360 + 180) % 360 - 180); return a > 50 && a < 130 ? 0.24 : 0; } });
  // An iron plate on his chest.
  fig.on('body', TORSO);
  fig.panel('plate', -46, 46, [1.41, 1.36, 1.28, 1.2, 1.14], 9, (v) => 0.02 + 0.006 * Math.sin(v * 3), (v) => shade(steel, 0.92 + 0.12 * v), { inner: shade(steel, 0.35) });
  for (const x of [-0.7, 0.7]) for (const y of [1.385, 1.165]) { m.part('rivet', 60); m.ball(fig.torso(x * 0.95, y, 0.024), [0.009, 0.009, 0.006], cream, 2, 5); }
  fig.throat(o.skin);
  for (const s of [1, -1]) {
    fig.mailArm(s, 1.86);
    fig.spaulder(s, steel, { lames: 3, trim: cream, size: 1.38 });
    fig.bracer(s, STEEL_D, cream, { from: 1.25, bare: false, off: 0.012 });
  }
  drapeChequered(fig, m, check, navy);
  fig.collar((v, j) => (v > 0.85 ? MAIL_D : ringmail(MAIL, Math.round(v * 8) >> 1, j)), 1.53, 1.4, { off: 0.012, strip: true });
  fig.waistBelt(plain('#4a3322'), { plate: steel });
  o.hands(() => o.glove(plain('#3c3a40'), steel));
  const grey = plain('#77736e');
  o.inHead(() => {
    face(o, 0.9, 1.4);
    buildBeard(h, m, 'full', grey, r);
    // Cut square, a hand below his chin.
    m.part('beard', 30);
    const row = (y: number, w: number, z0: number, z1: number): V3[] => [[-w, y, z0], [-w * 0.72, y, z1], [0, y, z1 + 0.006], [w * 0.72, y, z1], [w, y, z0], [w * 0.7, y, z0 - 0.022], [-w * 0.7, y, z0 - 0.022]];
    m.loft([row(-0.05, 0.066, 0.052, 0.106), row(-0.09, 0.066, 0.055, 0.116), row(-0.145, 0.062, 0.06, 0.118), row(-0.182, 0.057, 0.064, 0.114)], (i, j) => shade(grey, 0.98 - 0.05 * i + 0.07 * (j % 2)), { cap1: shade(grey, 0.7) });
  }, (p) => (p[1] < 1.5 ? HANG(p) : HEAD(p)), 'head');
  o.inHead(() => {
    const d: Dome = { rim: (a) => 0.044 - 0.05 * Math.max(0, -Math.cos(a)), off: 0.019, top: 0.178, cone: 0.25 };
    dome(h, m, d, shade(STEEL, 0.92), { band: IRON_D, ribs: IRON, rivets: cream });
    nasal(h, m, d, STEEL);
    m.part('knob', 40).ball([0, 0.182, -0.006], [0.014, 0.012, 0.014], IRON, 3, 7);
  });
}
/** A cloak in squares: the figure's own cloak shape, painted by row and column. */
function drapeChequered(fig: Fig, _m: RigMesh, check: (i: number, j: number) => Col, lining: Col): void {
  fig.drape(plain('#2a5596'), 0.3, { lining: shade(lining, 0.7), wide: 1.12, over: 0.03, paint: (i, j) => shade(check(i >> 1, j >> 1), 0.93 + 0.05 * (j % 2)) });
}

/** The Red Rider: red coat, cream collar and sash, a red cap edged with fleece, and a gold horsetail flying from it. */
function rider(o: Dress): void {
  const { fig, m, h, r } = o;
  const red = plain('#ab2129'), deep = plain('#6d151b'), cream = plain('#e6d9b8'), gold = plain('#dba536');
  fig.dressLegs(shade(cream, 0.72), { from: o.mounted ? 0.12 : 0.35, shoe: 'boot', leather: plain('#3a221a') });
  fig.trunk((y, a) => shade(red, 0.96 + 0.05 * Math.sin(a * 5 + y * 16)), { top: 1.44 });
  coat(o, 0.54, red, cream, 0.12);
  if (!o.mounted) fig.tail(0.8, 0.017, (v, j) => (v > 0.8 ? gold : shade(cream, 0.92 + 0.08 * (j % 2))), { vs: [0, 0.4, 0.8, 1], strip: true, name: 'sash', cut: (j) => (j > 5 && j < 19 ? 0.12 : 0) });
  // Gold frogs down his chest.
  fig.on('body', TORSO);
  for (let i = 0; i < 4; i++) { const y = 1.36 - i * 0.065, w = 0.42 - i * 0.05; m.part('frog', 40, true); m.loft([0.006, -0.006].map((e) => [-w, -w / 2, 0, w / 2, w].map((x) => fig.torso(x, y + e - Math.abs(x) * 0.02, 0.012))), () => gold, { closed: false, out: [0, 0, 1] }); }
  fig.throat(o.skin);
  for (const s of [1, -1]) { fig.clothArm(s, red); fig.bracer(s, plain('#4a2a1e'), gold, { from: 1.35, bare: false, off: 0.007 }); }
  if (!o.mounted) fig.drape(red, 0.42, { lining: cream, wide: 1.0 });
  fig.collar((v, j) => shade(cream, 0.86 + 0.14 * v + 0.05 * (j % 2)), 1.53, 1.385, { off: 0.026, point: 0.03, rows: 3 });
  fig.on('mantle', RIDE('spine_03'));
  m.part('clasp', 40).ball(fig.mantle(0.05, 1.42, 0.034), [0.02, 0.02, 0.01], GOLD, 3, 8);
  fig.waistBelt(plain('#4a2a1e'), { buckle: GOLD, tail: true });
  o.hands(() => o.glove(plain('#5a3324')));
  const black = plain('#221813');
  o.inHead(() => {
    face(o, 0.35, 1.35);
    buildHair(h, m, 'crop', black, r);
    // Moustaches to below his jaw, a tuft on his chin.
    m.part('beard', 45);
    for (const s of [1, -1]) { const p = h.on(0.012, -0.044); m.tube([[s * 0.004, -0.041, p[2] + 0.004], [s * 0.028, -0.043, p[2] + 0.001], [s * 0.054, -0.06, 0.092], [s * 0.066, -0.095, 0.092], [s * 0.071, -0.132, 0.095]], [0.006, 0.0095, 0.009, 0.007, 0.0015], 6, () => black); }
    const c = h.on(0.0001, -0.083);
    lock(m, [0, -0.083, c[2]], [0, -1, 0.35], 0.045, 0.011, black);
    // The scar.
    m.part('paint', 50, true, 0.4);
    m.loft([0.012, -0.012, -0.034].map((y, i) => [-0.0022, 0.0022].map((w) => { const p = h.on(-0.047 + i * 0.003 + w, y); return [p[0], p[1], p[2] + 0.0014] as V3; })), () => plain('#e0a98c'), { closed: false, out: [0, 0, 1] });
  }, HEAD, 'head');
  o.inHead(() => {
    const d: Dome = { rim: (a) => 0.05 - 0.04 * Math.max(0, -Math.cos(a)), off: 0.017, top: 0.185, cone: 0.85 };
    dome(h, m, d, red, { ribs: deep });
    // Fleece round the edge.
    m.part('fur', 25);
    const N = 18, an = Array.from({ length: N }, (_, j) => (j / N) * Math.PI * 2);
    m.loft([[-0.004, -0.002], [-0.006, 0.014], [0.012, 0.02], [0.03, 0.013], [0.032, -0.001]].map(([y, e]) => an.map((a, j) => { const p = onDome(h, d, a, 0, e! + 0.003 * (j % 2)); return [p[0], p[1] + y!, p[2]] as V3; })), (i, j) => shade(cream, 0.88 + 0.08 * ((i + j) % 2)));
    m.part('socket', 40).tube([[0, 0.176, -0.006], [0, 0.212, -0.012]], [0.015, 0.011], 7, () => GOLD, { cap1: GOLD_D });
    m.part('tail', 40);
    m.tube([[0, 0.206, -0.01], [0.004, 0.262, -0.05], [0.01, 0.262, -0.12], [0.014, 0.2, -0.185], [0.012, 0.1, -0.215], [0.004, -0.02, -0.225], [0, -0.09, -0.215]], [0.011, 0.024, 0.032, 0.034, 0.03, 0.02, 0.003], 8, (i, j) => shade(gold, 0.84 + 0.2 * ((i + j) % 2)), { bump: (i, a) => (i ? 0.14 * Math.sin(a * 3 + i) : 0) });
  });
}
