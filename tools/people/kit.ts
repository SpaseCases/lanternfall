// What villagers work with, built in code: each tool stands in its own space with the handle up +Y
// from its butt at 0 and the working edge towards +Z. The rig gives every one a bone of its own
// (rig.ts THINGS) and folds it away in the clips that don't use it.

import { plain, shade, type Mesh, type V3 } from './mesh.ts';

const WOOD = plain('#8f7048'), DARK = plain('#6d5233'), IRON = plain('#6f6d69'), EDGE = plain('#bdbbb4'), CLOTH = plain('#b9a67c');
const row = (z: number, w: number, y0: number, y1: number): V3[] => [[-w, y0, z], [w, y0, z], [w, y1, z], [-w, y1, z]];
function handle(m: Mesh, l: number, r = 0.0145, bend = 0): void {
  m.part('toolhaft', 45);
  m.tube([[0, 0, 0], [0, l * 0.5, bend], [0, l, 0]], [r * 1.12, r, r], 5, (i) => shade(WOOD, 1 - 0.08 * i), { cap0: shade(WOOD, 0.75), cap1: shade(WOOD, 1.15) });
}

/** A felling axe. */
export const AXE = { len: 0.78, head: 0.715 };
function axe(m: Mesh): void {
  handle(m, AXE.len, 0.0145, -0.012);
  m.part('toolhead', 25);
  m.loft([row(-0.045, 0.016, 0.685, 0.745), row(0.02, 0.02, 0.682, 0.748), row(0.075, 0.012, 0.668, 0.762)], () => IRON, { cap0: IRON });
  m.part('tooledge', 15);
  m.loft([row(0.075, 0.012, 0.668, 0.762), row(0.128, 0.002, 0.632, 0.785)], () => EDGE, { cap1: EDGE });
}
/** A pick: a point ahead and a point behind. */
export const PICK = { len: 0.84, head: 0.8 };
function pick(m: Mesh): void {
  handle(m, PICK.len);
  m.part('toolhead', 25);
  const at = (z: number, y: number, w: number, h: number): V3[] => [[-w, y - h, z], [w, y - h, z], [w, y + h, z], [-w, y + h, z]];
  m.loft([at(-0.3, 0.735, 0.003, 0.004), at(-0.16, 0.782, 0.012, 0.014), at(0, 0.8, 0.021, 0.024), at(0.16, 0.782, 0.012, 0.014), at(0.3, 0.735, 0.003, 0.004)], (i) => (i === 0 || i === 4 ? EDGE : IRON), { cap0: EDGE, cap1: EDGE });
}
/** A hammer; the fist closes 7 cm up from its end. */
export const HAMMER = { len: 0.36, head: 0.325 };
function hammer(m: Mesh): void {
  handle(m, HAMMER.len, 0.013);
  m.part('toolhead', 25);
  m.loft([row(-0.065, 0.025, 0.298, 0.352), row(0.07, 0.027, 0.296, 0.354)], () => IRON, { cap0: IRON, cap1: EDGE });
}
/** A hoe: the blade hangs from the end, its edge back towards the one who pulls it. */
export const HOE = { len: 1.42, head: 1.4 };
function hoe(m: Mesh): void {
  handle(m, HOE.len, 0.0135);
  m.part('toolhead', 25);
  const at = (z: number, w: number, y: number, h: number): V3[] => [[-w, y - h, z], [w, y - h, z], [w, y + h, z], [-w, y + h, z]];
  m.loft([at(-0.02, 0.022, 1.4, 0.02), at(0.05, 0.075, 1.385, 0.009), at(0.17, 0.1, 1.335, 0.003)], (i) => (i === 2 ? EDGE : IRON), { cap0: IRON, cap1: EDGE });
}
/** A spade: wooden blade with an iron shoe, a crossbar to hold at the butt. */
export const SPADE = { len: 1.12, head: 0.98 };
function spade(m: Mesh): void {
  handle(m, 0.86);
  m.tube([[-0.055, 0.005, 0], [0.055, 0.005, 0]], [0.014, 0.014], 5, () => DARK, { cap0: DARK, cap1: DARK });
  m.part('toolhead', 25);
  const at = (y: number, w: number, t: number): V3[] => [[-w, y, -t], [w, y, -t], [w, y, t], [-w, y, t]];
  m.loft([at(0.82, 0.03, 0.014), at(0.86, 0.088, 0.011), at(1.0, 0.088, 0.008)], () => shade(WOOD, 0.9), { cap0: WOOD });
  m.loft([at(1.0, 0.092, 0.01), at(1.12, 0.07, 0.002)], (i) => (i ? EDGE : IRON), { cap1: EDGE });
}
/** A lump of earth on the spade's blade (its own bone, so it can fly off). */
function clod(m: Mesh): void {
  m.part('toolload', 30);
  m.ball([0, 0, 0], [0.085, 0.05, 0.095], plain('#5b4530'), 3, 6);
}
/** A scythe: long bent snath with two grips; the blade lies out to +X, its edge back towards the reaper (+Z). */
export const SCYTHE = { len: 1.3, low: 0.1, high: 0.58 };
function scythe(m: Mesh): void {
  m.part('toolhaft', 45);
  m.tube([[0, 0, 0], [0, 0.4, -0.04], [0, 0.95, -0.025], [0, 1.3, 0.02]], [0.014, 0.0155, 0.0155, 0.013], 5, () => WOOD, { cap0: DARK, cap1: DARK });
  m.part('toolhead', 20);
  // The blade lies flat on the ground when the snath leans 30 degrees above it: `g` runs along the
  // ground back to the reaper (the edge's side), `n` straight up from it.
  const g: V3 = [0, -0.86, 0.51], n: V3 = [0, -0.51, -0.86];
  const at = (x: number, back: number, w: number, t = 0.006): V3[] => ([[-w, t], [w, 0.001], [w, -0.001], [-w, -t]] as const).map(([e, h]) => [x, 1.29 + g[1] * (back + e) + n[1] * h, g[2] * (back + e) + n[2] * h] as V3);
  m.loft([at(-0.03, 0, 0.02), at(0.12, -0.02, 0.036), at(0.34, 0, 0.034), at(0.54, 0.06, 0.024), at(0.69, 0.14, 0.005)], (_i, j) => (j === 1 || j === 2 ? EDGE : IRON), { cap0: IRON, cap1: EDGE });
}
/** Tongs with a glowing bar in them, along +Y. */
export const TONGS = { len: 0.52, bar: 0.5 };
function tongs(m: Mesh): void {
  m.part('toolhaft', 45);
  m.tube([[0.012, 0, 0], [0.004, 0.3, 0], [0.01, 0.42, 0]], [0.008, 0.008, 0.007], 4, () => IRON, { cap0: IRON, cap1: IRON });
  m.tube([[-0.012, 0, 0], [-0.004, 0.3, 0], [-0.01, 0.42, 0]], [0.008, 0.008, 0.007], 4, () => IRON, { cap0: IRON, cap1: IRON });
  m.part('toolhead', 25);
  const at = (y: number): V3[] => [[-0.013, y, -0.011], [0.013, y, -0.011], [0.013, y, 0.011], [-0.013, y, 0.011]];
  m.loft([at(0.39), at(0.48), at(0.66)], (i) => plain(i === 0 ? '#8a3a1e' : i === 1 ? '#ff8a34' : '#ffc46a'), { cap0: IRON, cap1: plain('#ffc46a') });
}
/** A young tree with its ball of earth, roots at 0. */
function sapling(m: Mesh): void {
  m.part('toolload', 40);
  m.tube([[0, -0.04, 0], [0.004, 0.22, 0], [0, 0.42, 0.004]], [0.009, 0.007, 0.004], 4, () => plain('#7a5a38'), { cap1: DARK });
  const leaf = plain('#6f8f3c');
  for (const [y, r, x, z] of [[0.24, 0.07, 0.03, 0.02], [0.33, 0.075, -0.025, -0.01], [0.42, 0.06, 0.01, 0.015]] as const) m.ball([x, y, z], [r, r * 0.8, r], shade(leaf, 0.85 + y * 0.5), 3, 6);
}
/** A trowel, handle up, its blade past the end. */
export const TROWEL = { len: 0.29 };
function trowel(m: Mesh): void {
  handle(m, 0.13, 0.013);
  m.part('toolhead', 25);
  const at = (y: number, w: number, t: number): V3[] => [[-w, y, -t], [w, y, -t], [w, y, t], [-w, y, t]];
  m.loft([at(0.12, 0.008, 0.007), at(0.16, 0.036, 0.004), at(0.23, 0.032, 0.003), at(0.29, 0.006, 0.0015)], (i) => (i > 2 ? EDGE : IRON), { cap0: IRON, cap1: EDGE });
}
/** A sack of seed or young trees, standing on the ground at 0. */
function sack(m: Mesh): void {
  m.part('toolload', 50);
  const ring = (y: number, a: number, b: number): V3[] => Array.from({ length: 8 }, (_, j) => { const t = (j / 8) * Math.PI * 2; return [Math.sin(t) * a, y, Math.cos(t) * b]; });
  m.loft([ring(0, 0.1, 0.085), ring(0.08, 0.125, 0.105), ring(0.2, 0.1, 0.085), ring(0.24, 0.115, 0.1), ring(0.215, 0.085, 0.07)], (i) => (i === 4 ? plain('#5b4530') : shade(CLOTH, 0.88 + 0.05 * i)), { cap0: CLOTH, cap1: plain('#5b4530') });
}
/** A sawn log stood on end, to sit on. */
export const STOOL = { h: 0.43, r: 0.19 };
function stool(m: Mesh): void {
  m.part('toolload', 40);
  m.tube([[0, 0, 0], [0, 0.2, 0], [0, STOOL.h, 0]], [STOOL.r * 1.05, STOOL.r, STOOL.r * 0.98], 9, (i) => shade(plain('#6b5138'), 0.9 + 0.08 * i), { cap0: DARK, cap1: plain('#b3915f') });
}
/** A wooden peg: its struck end at 0, its point up +Y. */
export const PEG = { len: 0.24, fist: 0.095 };
function peg(m: Mesh): void {
  m.part('toolload', 40);
  m.tube([[0, 0, 0], [0, 0.17, 0], [0, PEG.len, 0]], [0.021, 0.019, 0.008], 5, () => plain('#c19a63'), { cap0: plain('#d9b883'), cap1: DARK });
}

/** Every loose thing by the bone it hangs on. */
/** A boulder being broken up, half in the ground, its struck place at the middle of the top. */
export const ROCK = { h: 0.4 };
function rock(m: Mesh): void {
  m.part('toolload', 35);
  const ring = (y: number, a: number, b: number, k: number): V3[] => Array.from({ length: 7 }, (_, j) => { const t = (j / 7) * Math.PI * 2, w = 0.86 + 0.2 * Math.abs(Math.sin(j * 2.3 + k)); return [Math.sin(t) * a * w, y - 0.03 * Math.abs(Math.sin(j * 1.7 + k)), Math.cos(t) * b * w]; });
  const c = plain('#837e74');
  m.loft([ring(-0.03, 0.44, 0.33, 0), ring(0.2, 0.42, 0.32, 1), ring(0.35, 0.3, 0.23, 2), ring(ROCK.h, 0.13, 0.1, 3)], (i, j) => shade(c, 0.78 + 0.09 * i + 0.1 * ((j * 3) % 4) * 0.4), { cap0: c, cap1: plain('#a29c90') });
  m.ball([-0.42, 0.03, 0.06], [0.1, 0.07, 0.09], shade(c, 0.9), 2, 5);
  m.ball([0.36, 0.02, -0.2], [0.08, 0.055, 0.07], c, 2, 5);
}
/** 9d: a hunter's bow, strung and bent a little: its grip at 0, its limbs up and down, the string on the -Z side. */
export const BOW = { tip: [0, 0.6, -0.2] as V3, rest: 0.2 };
function bow(m: Mesh): void {
  m.part('toolhaft', 45);
  const [, y, z] = BOW.tip;
  m.tube([[0, -y - 0.03, z - 0.02], [0, -y * 0.72, z * 0.5], [0, -0.1, 0], [0, 0.1, 0], [0, y * 0.72, z * 0.5], [0, y + 0.03, z - 0.02]], [0.007, 0.012, 0.0155, 0.0155, 0.012, 0.007], 5, (i) => (i === 2 ? DARK : shade(WOOD, 0.9)), { cap0: DARK, cap1: DARK });
}
/** Half the string, one metre long up +Y: the clip lays it from a limb's tip to the fingers. */
function cord(m: Mesh): void {
  m.part('toolhaft', 45);
  m.tube([[0, 0, 0], [0, 1, 0]], [0.004, 0.004], 3, () => plain('#d8cba6'));
}
const cordb = (m: Mesh): void => cord(m);
/** An arrow along +Y, its nock at 0. */
export const ARROW = { len: 0.74 };
function arrow(m: Mesh): void {
  m.part('toolhaft', 45);
  m.tube([[0, 0, 0], [0, ARROW.len, 0]], [0.006, 0.006], 4, () => plain('#a98c5e'), { cap0: DARK });
  m.part('toolhead', 25);
  m.tube([[0, ARROW.len - 0.02, 0], [0, ARROW.len + 0.05, 0]], [0.013, 0.001], 4, () => IRON, { cap0: IRON });
  const f = plain('#d9d2c2');
  m.loft([[[-0.026, 0.03, -0.002], [0.026, 0.03, -0.002], [0.026, 0.03, 0.002], [-0.026, 0.03, 0.002]], [[-0.022, 0.15, -0.002], [0.022, 0.15, -0.002], [0.022, 0.15, 0.002], [-0.022, 0.15, 0.002]]], () => f, { cap0: f, cap1: f });
}
/** A fisher's rod, butt at 0; its line hangs from the tip, straight down, on a bone of its own. */
export const ROD = { len: 2.5 };
function rod(m: Mesh): void {
  m.part('toolhaft', 45);
  m.tube([[0, 0, 0], [0, 0.6, 0], [0, 1.6, 0], [0, ROD.len, 0]], [0.0165, 0.0145, 0.01, 0.005], 5, (i) => shade(WOOD, 1.05 - 0.08 * i), { cap0: DARK, cap1: DARK });
}
function line(m: Mesh): void {
  m.part('toolhaft', 45);
  m.tube([[0, 0, 0], [0, -3.4, 0]], [0.004, 0.004], 3, () => plain('#e6e0cc'));
}
// ---- 9i: the crafts' things. Each stands on the ground at 0 unless it says otherwise.
/** Four corners at a height. */
const slab = (y: number, a: number, b: number, z = 0): V3[] => [[-a, y, z - b], [a, y, z - b], [a, y, z + b], [-a, y, z + b]];
/** The baker's trough on two trestles, a lump of dough in it. */
export const TROUGH = { top: 0.82 };
function trough(m: Mesh): void {
  m.part('toolload', 30);
  const t = TROUGH.top;
  m.loft([slab(t - 0.16, 0.28, 0.12), slab(t, 0.36, 0.18)], (_, j) => shade(plain('#9a7449'), 0.9 + 0.06 * j), { cap0: DARK, cap1: plain('#d8c7a0') });
  for (const x of [-0.24, 0.24]) for (const z of [-0.1, 0.1]) m.tube([[x * 1.15, 0, z * 1.6], [x, t - 0.15, z]], [0.022, 0.022], 4, () => DARK, { cap0: DARK });
  m.ball([0, t + 0.01, 0], [0.17, 0.055, 0.11], plain('#eee0bd'), 3, 8);
}
/** A staved tub, full. */
export const TUB = { h: 0.52, r: 0.3 };
function tub(m: Mesh): void {
  m.part('toolload', 40);
  m.tube([[0, 0, 0], [0, 0.12, 0], [0, 0.17, 0], [0, 0.38, 0], [0, 0.43, 0], [0, TUB.h, 0]], [0.255, 0.268, 0.273, 0.288, 0.291, TUB.r], 10, (i) => (i === 1 || i === 3 ? IRON : plain('#8a653e')), { cap0: DARK, cap1: plain('#c9a35c') });
}
/** The brewer's mash paddle: its blade at the end. */
export const PADDLE = { len: 1.3 };
function paddle(m: Mesh): void {
  handle(m, PADDLE.len - 0.2, 0.0145);
  m.part('toolhead', 25);
  m.loft([[1.08, 0.02], [1.14, 0.065], [PADDLE.len, 0.055]].map(([y, w]): V3[] => [[-w!, y!, -0.01], [w!, y!, -0.01], [w!, y!, 0.01], [-w!, y!, 0.01]]), () => plain('#a98659'), { cap0: WOOD, cap1: WOOD });
}
/** A copper pan being beaten out, upside down on the stump. */
export const PAN = { r: 0.17, h: 0.06 };
function pan(m: Mesh): void {
  m.part('toolload', 40);
  m.tube([[0, 0, 0], [0, 0.04, 0], [0, PAN.h, 0]], [PAN.r, PAN.r * 0.93, PAN.r * 0.7], 10, (i) => (i ? plain('#d98a52') : plain('#b8683a')), { cap0: DARK, cap1: plain('#e39a5e') });
}
/** A besom: birch twigs bound on a stick. */
export const BROOM = { len: 1.42 };
function broom(m: Mesh): void {
  handle(m, 1.08, 0.0135);
  m.part('toolhead', 40);
  m.tube([[0, 1.0, 0], [0, 1.1, 0], [0, 1.3, 0], [0, BROOM.len, 0]], [0.024, 0.036, 0.07, 0.085], 7, (i) => shade(plain('#8d6f3e'), 1.1 - 0.1 * i), { cap0: DARK, cap1: plain('#6f5630') });
}
/** A full sack of grain, its middle at 0, its neck up +Y. */
export const GRAIN = { half: 0.27, r: 0.15 };
function grain(m: Mesh): void {
  m.part('toolload', 45);
  const ring = (y: number, a: number, b: number): V3[] => Array.from({ length: 8 }, (_, j) => { const t = (j / 8) * Math.PI * 2; return [Math.sin(t) * a, y, Math.cos(t) * b]; });
  m.loft([ring(-0.27, 0.11, 0.08), ring(-0.2, 0.152, 0.115), ring(0.05, 0.142, 0.11), ring(0.17, 0.085, 0.07), ring(GRAIN.half, 0.1, 0.085)], (i) => shade(plain('#cdb98c'), 0.88 + 0.05 * i), { cap0: CLOTH, cap1: plain('#d9b45a') });
}
/** A round basket on the arm, for seed or berries. */
export const PANNIER = { r: 0.15, h: 0.15 };
function pannier(m: Mesh): void {
  m.part('toolload', 40);
  m.tube([[0, 0, 0], [0, 0.07, 0], [0, PANNIER.h, 0]], [0.1, 0.135, PANNIER.r], 9, (i) => (i ? plain('#b08a55') : plain('#94703f')), { cap0: DARK, cap1: plain('#c8a24e') });
}

export const THINGS = { axe, pick, hammer, hoe, spade, clod, scythe, tongs, sapling, trowel, sack, stool, peg, rock, bow, cord, cordb, arrow, rod, line, trough, tub, paddle, pan, broom, grain, pannier } as const;
export type Thing = keyof typeof THINGS;
export const THING_NAMES = Object.keys(THINGS) as Thing[];
/** Where hands may close on each tool: lines through its handle (and a crossbar), with their radius. */
export const HOLDS: Partial<Record<Thing, { line: V3[]; r: number }[]>> = {
  axe: [{ line: [[0, 0, 0], [0, AXE.len / 2, -0.012], [0, AXE.len, 0]], r: 0.0145 }],
  pick: [{ line: [[0, 0, 0], [0, PICK.len, 0]], r: 0.0145 }],
  hammer: [{ line: [[0, 0, 0], [0, HAMMER.len, 0]], r: 0.013 }],
  hoe: [{ line: [[0, 0, 0], [0, HOE.len, 0]], r: 0.0135 }],
  spade: [{ line: [[0, 0, 0], [0, 0.86, 0]], r: 0.0145 }, { line: [[-0.055, 0.005, 0], [0.055, 0.005, 0]], r: 0.014 }],
  scythe: [{ line: [[0, 0, 0], [0, 0.4, -0.04], [0, 0.95, -0.025], [0, 1.3, 0.02]], r: 0.0155 }],
  tongs: [{ line: [[0, 0, 0], [0, 0.42, 0]], r: 0.018 }],
  trowel: [{ line: [[0, 0, 0], [0, 0.13, 0]], r: 0.013 }],
  peg: [{ line: [[0, 0, 0], [0, 0.2, 0]], r: 0.02 }],
  bow: [{ line: [[0, -0.1, 0], [0, 0.1, 0]], r: 0.0155 }],
  rod: [{ line: [[0, 0, 0], [0, 0.8, 0]], r: 0.015 }],
  paddle: [{ line: [[0, 0, 0], [0, 1.0, 0]], r: 0.0145 }],
  broom: [{ line: [[0, 0, 0], [0, 1.0, 0]], r: 0.0135 }],
};
