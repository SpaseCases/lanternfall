// The villagers' own motions, posed in code: work with a real tool in the hands, leisure, fright.
// An act is a loop of keys: where the pelvis is, how the back bends and turns, where the tool is.
// Feet stay where they are put; the hands are solved onto the tool's handle every frame, each at
// its own place along it, so nothing floats and nothing slips. rig.ts bakes the result.

import { add, aim, clamp, cross, dot, len, lerp, mad, mix3, mul, norm, sub, type V3 } from './mesh.ts';
import { LOOSE_AT } from '../../src/data/villagerClips.ts';
import { AXE, BOW, BROOM, GRAIN, HAMMER, HOE, PADDLE, PEG, PICK, ROD, SCYTHE, SPADE, STOOL, TONGS, TROWEL, type Thing } from './kit.ts';
import { atM, basisM, dirM, FPS, IDENT, mulM, turnM, type M34 } from './skeleton.ts';
import { handFrame, reach, setArm, wristFor, type GroupName, type Pose, type Rest } from './rig.ts';

const D = Math.PI / 180;
/** How high the hands rest on the lap, sitting: over a tunic, a skirt, a gown. */
const SAT: Record<GroupName, number> = { men: 0.745, women: 0.7, elder: 0.7 };
type Side = 'l' | 'r';

/** How a key is come into: evenly, gathering speed into a blow, or running out. */
type Ease = 's' | 'in' | 'out' | 'line';
const EASE: Record<Ease, (t: number) => number> = { s: (t) => t * t * (3 - 2 * t), in: (t) => t * t * (0.35 + 0.65 * t), out: (t) => 1 - (1 - t) ** 2, line: (t) => t };

/** What a key says; anything left out is what the key before says. Degrees and metres. */
interface Key {
  /** When, 0 to 1 of the loop. */
  t: number;
  ease?: Ease;
  /** The pelvis. */
  p?: V3;
  /** Forward lean of the hips and of the chest, turn to the left of hips and chest, tip to the left. */
  tilt?: number; bend?: number; yaw?: number; twist?: number; side?: number;
  /** What the eyes are on. */
  look?: V3;
  /** The main tool: its head (`tip`), and the way from its butt to its head and its edge. */
  tip?: V3; up?: V3; edge?: V3;
  /** Instead of `up`: the point the handle runs through on its way to the head, where the act's `by` hand holds it. */
  at?: V3;
  /** How far up the handle each hand is. */
  l?: number; r?: number;
  /** Heels off the ground, degrees. */
  hl?: number; hr?: number;
}
type Full = Required<Omit<Key, 'at'>> & { at?: V3 };
interface Foot { x: number; z: number; yaw: number }
interface Free { W: V3; dir: V3; palm: V3; pole?: V3; close?: number }
export interface Act {
  seconds: number;
  /** Frames a second in the file (15: slow motions, played at half rate). */
  fps?: 15;
  keys: Key[];
  feet: { l: Foot; r: Foot };
  /** What someone in long skirts does otherwise: both knees down instead of one up under the cloth. */
  long?: { feet: { l: Foot; r: Foot }; hl: number; p: V3 };
  /** The main tool, how far up its handle its head is, and which hands are on it. */
  tool?: Thing; head?: number; hands?: Side[];
  /** The way each hand's palm likes to face on the handle (in the body's space), and its elbow's way out. */
  palm?: Partial<Record<Side, V3>>; pole?: Partial<Record<Side, V3>>;
  /** The spade's right hand is on the crossbar. */
  bar?: Side;
  /** Hands that aren't on the tool. */
  free?: (u: number, k: Full, g: GroupName) => Partial<Record<Side, Free>>;
  /** Other things in the clip. */
  things?: (u: number, tool: M34 | null, k: Full) => [Thing, M34][];
  /** A small tremble or sway on top. */
  shake?: (u: number) => { p?: V3; bend?: number; twist?: number; side?: number };
}
const TAU = Math.PI * 2;
const still = (p: V3, yaw = 0): M34 => atM(turnM([0, 1, 0], yaw), p);
const LEFT_AHEAD = { l: { x: 0.13, z: 0.17, yaw: 10 }, r: { x: -0.13, z: -0.17, yaw: -28 } };

// The peg a builder holds and drives: from where it is struck, forward and a little down into the timber.
const PEG_IN = norm([0.02, -0.36, 0.93]), PEG_TOP: V3 = [-0.03, 1.13, 0.5];
const pegAt = (): M34 => { const f = aim(PEG_TOP, PEG_IN, [0, 1, 0]); return basisM(f.x, f.y, f.z, f.o); };
const pegHand = (): Free => {
  const thumb = mul(PEG_IN, -1), d0: V3 = [-0.8, 0.45, 0.35], dir = norm(mad(d0, thumb, -dot(d0, thumb))), palm = cross(dir, thumb);
  return { W: wristFor(mad(PEG_TOP, PEG_IN, PEG.fist), dir, palm), dir, palm, pole: [0.8, -0.8, -0.4], close: 1 };
};

// 9d: the hunter's shot, side on to his mark: where the bow's grip is and how far back the string.
const SHOT = 2.6;
const bowAt = (u: number): { grip: V3; nock: V3; pull: number; on: boolean } => {
  const up = bump(u, 0.02, 0.24, 0.72, 0.97), gone = LOOSE_AT / SHOT, pull = u < gone ? EASE.s(clamp((u - 0.2) / 0.28)) : Math.max(0, 1 - (u - gone) * 40);
  const grip = mix3([-0.2, 1.06, 0.46], [-0.13, 1.43, 0.6], up);
  return { grip, nock: add(grip, [0, 0, -BOW.rest - 0.33 * pull]), pull, on: u < gone };
};
/** Half the string: from a limb's tip to the nock, stretched to fit. */
const cordTo = (a: V3, b: V3): M34 => {
  const v = sub(b, a), l = len(v), f = aim(a, v, [1, 0, 0]);
  return basisM(f.x, mul(f.y, l), f.z, a);
};

// 9i: the miller's sack: where its middle is, which way it faces, and how far it is tipped (radians).
/** How high the coppersmith's stump stands. */
const STUMP = 0.75;
const SACK_ON = 0.45;
const sackAt = (u: number): { c: V3; yaw: number; tip: number } => {
  const up = bump(u, 0.08, 0.36, 0.7, 0.94), pour = bump(u, 0.32, 0.46, 0.62, 0.74);
  const shaken = pour * Math.sin(u * TAU * 9) * 0.018;
  return { c: add(mix3([0.45, SACK_ON + GRAIN.half + 0.01, 0.34], [0, 1.0, 0.48], up), [0, 0.1 * Math.sin(Math.PI * up) + shaken, 0]), yaw: lerp(0.9, 0, up), tip: 1.75 * pour };
};
/** A hand flat on the sack's side. */
const onSack = (u: number, s: 1 | -1): Free => {
  const { c, yaw } = sackAt(u), x: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)], dir = norm([Math.sin(yaw), 0.12, Math.cos(yaw)]);
  return { W: mad(mad(c, x, s * (GRAIN.r + 0.035)), dir, -0.09), dir, palm: mul(x, -s), pole: [s * 0.8, -0.6, -0.5], close: 0.25 };
};
/** The left arm round a basket at the hip, and the basket. */
const PANNIER_AT: V3 = [0.17, 0.98, 0.33];
const underBasket = (): Free => ({ W: [0.24, 0.955, 0.24], dir: [-0.55, 0.05, 0.83], palm: [0, 1, 0], pole: [0.8, -0.4, -0.6], close: 0.2 });
const reachOut = (W: V3, close: number, dir: V3, palm: V3): Free => ({ W, dir, palm, pole: [-0.8, -0.6, -0.4], close });

/** The act's things and pose at each key. */
export const ACTS = {
  /** Felling: both hands on the axe, up over the right shoulder and down into the trunk at the side. */
  chop: {
    seconds: 1.7, tool: 'axe', head: AXE.head, feet: { l: { x: 0.17, z: 0.2, yaw: 8 }, r: { x: -0.17, z: -0.16, yaw: -35 } },
    palm: { l: [-0.4, -0.7, 0.2], r: [0.5, 0.6, 0] }, pole: { l: [1, -0.25, 0] },
    keys: [
      { t: 0, p: [0, 0.86, 0.02], tilt: 14, bend: 30, yaw: 6, twist: 14, side: 0, look: [-0.05, 0.6, 0.95], tip: [-0.06, 0.6, 0.93], up: [0.06, -0.3, 0.95], edge: [0.75, -0.62, 0.1], l: 0.06, r: 0.24, hl: 0, hr: 10 },
      { t: 0.1, ease: 'line', bend: 31 },
      { t: 0.2, p: [0, 0.87, 0], bend: 24, twist: 6, tip: [-0.22, 0.72, 0.9], up: [-0.2, -0.05, 0.95], edge: [0.7, -0.6, 0.3], r: 0.4 },
      { t: 0.34, p: [-0.01, 0.88, -0.05], tilt: 8, bend: 14, yaw: -4, twist: -14, tip: [-0.5, 1.34, 0.62], up: [-0.36, 0.5, 0.6], edge: [0.6, -0.2, 0.7], r: 0.42 },
      { t: 0.46, p: [-0.03, 0.895, -0.08], tilt: 2, bend: 3, yaw: -14, twist: -34, side: -3, tip: [-0.5, 1.72, -0.12], up: [-0.4, 0.75, -0.5], edge: [0.35, 0.6, 0.72], l: 0.06, r: 0.42, hr: 0 },
      { t: 0.56, p: [-0.03, 0.9, -0.09], bend: 0, twist: -38, tip: [-0.48, 1.76, -0.2], up: [-0.38, 0.7, -0.6] },
      { t: 0.645, ease: 'in', p: [-0.01, 0.875, -0.03], tilt: 7, bend: 14, yaw: -4, twist: -12, tip: [-0.4, 1.35, 0.72], up: [-0.3, 0.45, 0.72], edge: [0.6, -0.1, 0.7], r: 0.36 },
      { t: 0.7, ease: 'line', p: [0.01, 0.845, 0.03], tilt: 15, bend: 33, yaw: 7, twist: 16, side: 0, tip: [-0.05, 0.59, 0.94], up: [0.06, -0.3, 0.95], edge: [0.75, -0.62, 0.1], r: 0.22, hr: 12 },
      { t: 0.76, ease: 'line', p: [0.01, 0.855, 0.025], bend: 31 },
    ],
  },
  /** Setting a young tree, on one knee: scoop earth in with the trowel, pat it down. */
  interact: {
    seconds: 2.4, tool: 'trowel', head: TROWEL.len, hands: ['r'], feet: { l: { x: 0.13, z: 0.34, yaw: 8 }, r: { x: -0.13, z: -0.5, yaw: -4 } },
    long: { feet: { l: { x: 0.12, z: -0.47, yaw: 4 }, r: { x: -0.12, z: -0.5, yaw: -4 } }, hl: 62, p: [0, -0.01, -0.05] },
    palm: { r: [0.3, -0.5, -0.6] }, pole: { r: [-0.8, 0.1, -0.6] },
    keys: [
      { t: 0, p: [-0.02, 0.5, -0.03], tilt: 16, bend: 40, yaw: 4, twist: 6, side: 0, look: [0, 0.05, 0.6], tip: [-0.27, 0.05, 0.64], up: [0.1, -0.8, 0.45], edge: [0.2, 0.5, 0.7], hr: 62, hl: 0, l: 0, r: 0.055 },
      { t: 0.1, ease: 'in', tip: [-0.24, -0.06, 0.7], up: [0.3, -0.75, 0.5], bend: 46, twist: 10 },
      { t: 0.28, tip: [-0.24, 0.34, 0.62], up: [0.5, -0.3, 0.6], edge: [0, 0.8, 0.4], bend: 28, twist: -8 },
      { t: 0.4, tip: [-0.06, 0.16, 0.56], up: [0.75, -0.6, 0.2], edge: [0.3, 0.1, 0.9], bend: 38, twist: 4 },
      { t: 0.5, tip: [-0.14, 0.36, 0.6], up: [0.35, -0.7, 0.4], edge: [0.1, 0.6, 0.7], bend: 31, twist: -2 },
      { t: 0.58, ease: 'in', tip: [-0.1, 0.01, 0.6], up: [0.4, -0.55, 0.6], bend: 44, twist: 8 },
      { t: 0.68, tip: [-0.12, 0.3, 0.6], bend: 33, twist: 0 },
      { t: 0.76, ease: 'in', tip: [-0.09, 0.01, 0.57], bend: 44, twist: 8 },
      { t: 0.88, tip: [-0.24, 0.32, 0.62], up: [0.2, -0.75, 0.45], edge: [0.2, 0.5, 0.7], bend: 31, twist: -4 },
    ],
    free: (u) => ({ l: { W: [0.13, 0.27 + 0.01 * Math.sin(u * TAU), 0.5], dir: [-0.75, -0.5, 0.35], palm: [-0.4, -0.15, -0.75], pole: [0.8, 0.1, -0.5], close: 0.75 } }),
    things: (u) => [['sapling', still([0.02, 0.0, 0.66], 0.02 * Math.sin(u * TAU * 2))], ['sack', still([0.44, 0, 0.42], 0.4)]],
  },
  /** Digging: drive the spade in, lever it back, lift and throw the earth aside. */
  dig: {
    seconds: 2.2, tool: 'spade', head: SPADE.len, bar: 'r', feet: LEFT_AHEAD,
    palm: { l: [-0.3, 0.9, 0.1], r: [0, -0.6, 0.6] },
    keys: [
      { t: 0, p: [0, 0.87, -0.02], tilt: 10, bend: 20, yaw: 0, twist: 4, side: 0, look: [0, 0, 0.7], tip: [0, 0.05, 0.62], at: [-0.07, 1.08, 0.36], edge: [0, 0.3, 0.9], l: 0.46, r: 0.01, hl: 0, hr: 0 },
      { t: 0.13, ease: 'in', p: [0, 0.82, 0.03], tilt: 15, bend: 30, tip: [0, -0.13, 0.66], at: [-0.07, 0.93, 0.42] },
      { t: 0.19, ease: 'line' },
      { t: 0.35, p: [0, 0.77, -0.06], tilt: 22, bend: 42, tip: [0, -0.05, 0.84], at: [-0.12, 0.8, 0.4], edge: [0, 0.8, 0.5], l: 0.54 },
      { t: 0.53, p: [0, 0.86, -0.03], tilt: 9, bend: 20, twist: 2, tip: [0.02, 0.58, 1.08], at: [-0.17, 0.92, 0.24], edge: [0, 0.93, 0.32], look: [0.1, 0.4, 0.9] },
      { t: 0.65, ease: 'in', p: [0.03, 0.88, 0], yaw: 12, twist: 36, bend: 14, tip: [0.62, 0.8, 0.9], at: [-0.08, 1.02, 0.36], edge: [0.5, 0.8, 0], look: [0.9, 0.3, 0.9] },
      { t: 0.74, twist: 40, tip: [0.72, 0.74, 0.78], edge: [0.9, 0.3, 0] },
    ],
    things: (u, tool) => {
      // The earth: on the blade from the lift to the throw, then through the air to the heap.
      if (!tool || u < 0.24 || u > 0.93) return [];
      const on = (m: M34): V3 => add(posOf(m), dirM(m, [0, 0.97, 0.05]));
      if (u < 0.66) return [['clod', atM(tool, on(tool))]];
      const t = (u - 0.66) * 2.2, y = 0.86 + 0.9 * t - 4.9 * t * t;
      return [['clod', atM(turnM([0.3, 0.2, 1], t * 5), [0.62 + 0.75 * t, Math.max(0.03, y), 0.86 - 0.1 * t])]];
    },
  },
  /** Hoeing a row: up, down into the earth, drawn back to the feet. */
  hoe: {
    seconds: 1.7, tool: 'hoe', head: HOE.head, feet: { l: { x: 0.13, z: 0.2, yaw: 10 }, r: { x: -0.14, z: -0.18, yaw: -30 } },
    palm: { l: [0.1, -0.8, 0.3], r: [0.2, -0.8, 0.2] },
    keys: [
      { t: 0, p: [0, 0.85, 0.02], tilt: 13, bend: 34, yaw: -8, twist: -20, side: 0, look: [0, 0, 1], tip: [0.0, 0.05, 1.16], at: [-0.25, 0.87, 0.2], edge: [0, -0.7, -0.6], l: 0.66, r: 0.1, hl: 0, hr: 10 },
      { t: 0.34, ease: 's', p: [0, 0.87, -0.07], tilt: 9, bend: 24, twist: -30, tip: [-0.03, 0.05, 0.78], at: [-0.29, 1.0, -0.02], hr: 0 },
      { t: 0.5, p: [0, 0.89, -0.05], tilt: 5, bend: 14, twist: -28, tip: [-0.03, 0.62, 1.0], at: [-0.28, 1.0, 0.06] },
      { t: 0.72, p: [0, 0.9, -0.04], tilt: 1, bend: 2, twist: -30, tip: [-0.04, 1.62, 1.02], at: [-0.24, 1.08, 0.16], edge: [0, -0.95, -0.1] },
      { t: 0.92, ease: 'in', p: [0, 0.84, 0.03], tilt: 14, bend: 36, twist: -19, tip: [0.0, 0.03, 1.17], at: [-0.25, 0.86, 0.2], edge: [0, -0.7, -0.6], hr: 12 },
    ],
  },
  /** Reaping: the scythe swept low from the right round to the left, the whole body turning. */
  reap: {
    seconds: 2.2, tool: 'scythe', head: SCYTHE.len, feet: { l: { x: 0.2, z: 0.1, yaw: 18 }, r: { x: -0.2, z: -0.02, yaw: -18 } },
    palm: { l: [0.2, -0.8, 0.3], r: [0.1, -0.8, 0.4] },
    keys: [
      { t: 0, p: [-0.05, 0.87, -0.02], tilt: 9, bend: 20, yaw: -16, twist: -46, side: -2, look: [-0.4, 0, 1], tip: [-0.92, 0.08, 0.6], at: [0.0, 1.0, 0.36], edge: [0.1, -0.62, -0.75], l: SCYTHE.low, r: SCYTHE.high, hl: 0, hr: 0 },
      { t: 0.24, ease: 'in', p: [0, 0.85, 0.02], yaw: 0, twist: -4, bend: 25, side: 0, look: [0, 0, 1.1], tip: [-0.14, 0.05, 1.1], at: [0.22, 0.98, 0.32] },
      { t: 0.44, ease: 'out', p: [0.05, 0.87, 0], yaw: 16, twist: 40, bend: 20, side: 2, look: [0.4, 0, 0.9], tip: [0.66, 0.08, 0.92], at: [0.4, 1.02, 0.1] },
      { t: 0.7, p: [0, 0.88, 0], yaw: 0, twist: 0, bend: 16, side: 0, look: [-0.2, 0, 1], tip: [-0.12, 0.24, 1.05], at: [0.24, 1.05, 0.3] },
    ],
  },
  /** Building: a peg held against the timber and driven in, two blows and a look. */
  hammer: {
    seconds: 1.8, tool: 'hammer', head: HAMMER.head, hands: ['r'], feet: LEFT_AHEAD,
    palm: { r: [0.8, 0, 0.3] }, pole: { r: [-0.6, -0.5, -0.6] },
    keys: [
      { t: 0, p: [0, 0.895, -0.02], tilt: 2, bend: 9, yaw: 0, twist: -4, side: 0, look: [0.03, 1.12, 0.6], tip: [-0.03, 1.15, 0.44], up: [0.25, 0.9, 0.36], edge: [0, -0.36, 0.93], l: 0, r: 0.07, hl: 0, hr: 0 },
      { t: 0.18, tip: [-0.32, 1.66, 0.06], up: [-0.1, 0.9, -0.4], edge: [0.1, 0.4, 0.9], twist: -20, bend: 3 },
      { t: 0.3, ease: 'in', tip: [-0.03, 1.15, 0.44], up: [0.25, 0.9, 0.36], edge: [0, -0.36, 0.93], twist: -3, bend: 10 },
      { t: 0.48, tip: [-0.34, 1.72, 0.02], up: [-0.1, 0.85, -0.5], edge: [0.1, 0.5, 0.85], twist: -24, bend: 2 },
      { t: 0.6, ease: 'in', tip: [-0.03, 1.15, 0.44], up: [0.25, 0.9, 0.36], edge: [0, -0.36, 0.93], twist: -2, bend: 11 },
      { t: 0.72, tip: [-0.2, 1.14, 0.42], up: [0.1, 0.5, 0.8], bend: 15, twist: -6 },
      { t: 0.88, tip: [-0.18, 1.16, 0.42], bend: 14 },
    ],
    free: () => ({ l: pegHand() }),
    things: () => [['peg', pegAt()]],
  },
  /** Breaking stone or ore: the pick from overhead down to the rock. */
  pick: {
    seconds: 1.8, tool: 'pick', head: PICK.head, feet: { l: { x: 0.17, z: 0.18, yaw: 10 }, r: { x: -0.17, z: -0.16, yaw: -30 } },
    palm: { l: [-0.4, -0.7, 0.2], r: [0.5, 0.6, 0] }, pole: { l: [1, -0.25, 0] },
    keys: [
      { t: 0, p: [0, 0.81, 0], tilt: 22, bend: 48, yaw: 0, twist: 6, side: 0, look: [0, 0.2, 0.9], tip: [-0.02, 0.45, 1.0], up: [0.02, -0.38, 0.92], edge: [0.05, -0.97, -0.15], l: 0.07, r: 0.26, hl: 0, hr: 12 },
      { t: 0.1, ease: 'line', bend: 47 },
      { t: 0.24, p: [0, 0.85, -0.02], tilt: 12, bend: 32, twist: 0, tip: [-0.12, 0.74, 0.98], up: [-0.1, 0.05, 1], r: 0.46 },
      { t: 0.37, p: [0, 0.88, -0.06], tilt: 5, bend: 14, twist: -8, tip: [-0.34, 1.42, 0.76], up: [-0.28, 0.6, 0.65], edge: [0.08, -0.3, 0.9], r: 0.45 },
      { t: 0.5, p: [0, 0.9, -0.09], tilt: 0, bend: -4, yaw: -8, twist: -18, tip: [-0.46, 1.9, -0.04], up: [-0.36, 0.8, -0.4], edge: [0.1, 0.45, 0.9], r: 0.44, hr: 0 },
      { t: 0.58, bend: -6, tip: [-0.45, 1.93, -0.12], up: [-0.35, 0.76, -0.5] },
      { t: 0.68, ease: 'in', p: [0, 0.86, -0.04], tilt: 9, bend: 18, yaw: -3, twist: -5, tip: [-0.28, 1.4, 0.84], up: [-0.22, 0.5, 0.8], edge: [0.08, -0.4, 0.88], r: 0.36 },
      { t: 0.74, ease: 'line', p: [0, 0.8, 0.01], tilt: 23, bend: 50, yaw: 0, twist: 7, tip: [-0.02, 0.44, 1.0], up: [0.02, -0.38, 0.92], edge: [0.05, -0.97, -0.15], r: 0.24, hr: 12 },
      { t: 0.8, ease: 'line', bend: 48 },
    ],
    things: () => [['rock', still([-0.02, 0, 1.05])]],
  },
  /** The smith: tongs hold the bar on the anvil, the hammer comes down on it. */
  smith: {
    seconds: 1.5, tool: 'hammer', head: HAMMER.head, hands: ['r'], feet: LEFT_AHEAD,
    palm: { r: [0.8, 0, 0.3] }, pole: { r: [-0.6, -0.4, -0.7] },
    keys: [
      { t: 0, p: [0, 0.88, -0.05], tilt: 7, bend: 22, yaw: 0, twist: -2, side: 0, look: [0, 0.75, 0.55], tip: [-0.03, 0.82, 0.54], up: [0.2, -0.15, 0.95], edge: [0, -1, -0.15], l: 0, r: 0.07, hl: 0, hr: 0 },
      { t: 0.24, tip: [-0.28, 1.56, 0.18], up: [-0.05, 0.95, -0.15], edge: [0.1, 0.15, 0.95], twist: -18, bend: 12 },
      { t: 0.38, ease: 'in', tip: [-0.03, 0.82, 0.54], up: [0.2, -0.15, 0.95], edge: [0, -1, -0.15], twist: -1, bend: 23 },
      { t: 0.48, tip: [-0.05, 0.94, 0.52], up: [0.2, 0.2, 0.93], edge: [0, -0.95, 0.2] },
      { t: 0.56, ease: 'in', tip: [-0.03, 0.82, 0.54], up: [0.2, -0.15, 0.95], edge: [0, -1, -0.15] },
      { t: 0.78, tip: [-0.2, 1.1, 0.42], up: [0.05, 0.7, 0.6], edge: [0.1, -0.6, 0.7], twist: -8, bend: 19 },
    ],
    free: () => ({ l: { W: [0.27, 0.86, 0.2], dir: [-0.3, -0.35, 0.88], palm: [-0.85, 0.3, -0.25], pole: [0.7, -0.4, -0.8], close: 1.02 } }),
    things: (_u, _t, _k) => [['tongs', tongsAt([0.2, 0.84, 0.29], [-0.02, 0.755, 0.6])]],
  },
  /** Sitting on a sawn log: hands on the knees, a look round, a shrug. */
  sit: {
    seconds: 5, fps: 15, feet: { l: { x: 0.14, z: 0.42, yaw: 14 }, r: { x: -0.14, z: 0.33, yaw: -12 } },
    keys: [
      { t: 0, p: [0, STOOL.h + 0.105, -0.04], tilt: -4, bend: 14, yaw: 0, twist: 0, side: 0, look: [0.2, 1.1, 2], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 0 },
      { t: 0.22, bend: 12, look: [0.9, 1.15, 1.6], twist: 5 },
      { t: 0.42, bend: 12, look: [0.9, 1.1, 1.6], twist: 6 },
      { t: 0.6, bend: 20, look: [-0.2, 0.4, 1.2], twist: -2 },
      { t: 0.8, bend: 18, look: [-0.7, 1.1, 1.8], twist: -4 },
    ],
    free: (u, _k, g) => ({
      l: { W: [0.15, SAT[g], g === 'men' ? 0.22 : 0.27], dir: [-0.1, -0.22, 1], palm: [-0.1, -1, -0.1], pole: [1, 0.1, -0.5], close: 0.35 },
      r: mixFree({ W: [-0.15, SAT[g] - 0.005, g === 'men' ? 0.17 : 0.24], dir: [0.1, -0.22, 1], palm: [0.1, -1, -0.1], pole: [-1, 0.1, -0.5], close: 0.35 }, { W: [-0.17, 0.93, 0.27], dir: [0.15, 0.45, 0.9], palm: [0.6, 0.75, 0], pole: [-0.9, -0.5, -0.4], close: 0.1 }, bump(u, 0.12, 0.2, 0.42, 0.52)),
    }),
    things: () => [['stool', still([0, 0, -0.07])]],
  },
  /** Talking: weight on one leg, a hand that makes the point, a nod. */
  chat: {
    seconds: 4.4, fps: 15, feet: { l: { x: 0.12, z: 0.06, yaw: 16 }, r: { x: -0.11, z: -0.08, yaw: -16 } },
    keys: [
      { t: 0, p: [0.025, 0.905, -0.04], tilt: 0, bend: 2, yaw: 3, twist: 2, side: 2, look: [0, 1.5, 1.6], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 0 },
      { t: 0.16, bend: 5, twist: 7, look: [0.05, 1.3, 1.6] },
      { t: 0.3, bend: 3, twist: 5, look: [0, 1.52, 1.6] },
      { t: 0.44, bend: 6, twist: 8, look: [0, 1.32, 1.6] },
      { t: 0.62, p: [-0.02, 0.905, -0.04], bend: 1, twist: -3, side: -2, look: [0.1, 1.55, 1.6] },
      { t: 0.84, bend: 2, look: [-0.25, 1.5, 1.6] },
    ],
    free: (u, _k, g) => {
      const k = bump(u, 0.04, 0.16, 0.46, 0.6), beat = Math.sin(u * TAU * 5) * 0.03 * k, w = g === 'women' ? 0.06 : g === 'elder' ? 0.085 : 0.045;
      const j = bump(u, 0.62, 0.72, 0.84, 0.95);
      return {
        r: mixFree({ W: [-0.25 - w, 0.87, 0.0], dir: [-0.05, -1, 0.12], palm: [1, 0, 0.2], pole: [-0.6, 0, -1] }, { W: [-0.2, 1.12 + beat, 0.32], dir: [0.1, 0.35, 0.9], palm: [0.55, 0.8, -0.1], pole: [-0.7, -0.9, -0.3], close: 0.05 }, k),
        l: mixFree({ W: [0.25 + w, 0.87, -0.01], dir: [0.05, -1, 0.12], palm: [-1, 0, 0.2], pole: [0.6, 0, -1] }, { W: [0.22, 1.06, 0.28], dir: [-0.05, 0.2, 0.95], palm: [-0.6, 0.75, 0], pole: [0.7, -0.9, -0.3], close: 0.05 }, j * 0.9),
      };
    },
  },
  /** Warming the hands at a fire: palms out to it, then rubbed together. */
  warm: {
    seconds: 4.8, fps: 15, feet: { l: { x: 0.13, z: 0.05, yaw: 12 }, r: { x: -0.13, z: -0.07, yaw: -14 } },
    keys: [
      { t: 0, p: [0.01, 0.89, -0.06], tilt: 4, bend: 14, yaw: 0, twist: 0, side: 1, look: [0, 0.4, 1.1], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 0 },
      { t: 0.3, bend: 16, side: 0 },
      { t: 0.5, bend: 10, look: [0.1, 0.8, 1.2] },
      { t: 0.75, p: [-0.01, 0.89, -0.06], bend: 9, side: -1 },
    ],
    free: (u) => {
      const k = bump(u, 0.46, 0.56, 0.86, 0.97), rub = Math.sin(u * TAU * 9) * 0.03;
      const one = (s: number): Free => mixFree({ W: [s * 0.15, 1.08 + 0.008 * Math.sin(u * TAU * 2 + s), 0.33], dir: [-s * 0.12, 0.35, 0.8], palm: [-s * 0.1, -0.75, 0.5], pole: [s * 0.8, -0.9, -0.4], close: -0.05 }, { W: [s * 0.047, 1.12 + s * rub, 0.25 + s * rub * 0.6], dir: [-s * 0.08, 0.5, 0.85], palm: [-s, 0.02, 0.05], pole: [s * 1, -0.6, -0.3], close: -0.05 }, k);
      return { l: one(1), r: one(-1) };
    },
  },
  /** A stretch: both arms up and back, the chest opened, then down again. */
  stretch: {
    seconds: 4.4, fps: 15, feet: { l: { x: 0.13, z: 0.03, yaw: 14 }, r: { x: -0.13, z: -0.04, yaw: -14 } },
    keys: [
      { t: 0, p: [0, 0.905, -0.04], tilt: 0, bend: 2, yaw: 0, twist: 0, side: 0, look: [0, 1.4, 2], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 0 },
      { t: 0.3, p: [0, 0.925, 0.0], bend: -13, look: [0, 2.2, 1.6], hl: 14, hr: 14 },
      { t: 0.46, side: 7, bend: -13 },
      { t: 0.6, side: -6, bend: -11 },
      { t: 0.8, p: [0, 0.9, -0.04], bend: 6, side: 0, look: [0, 0.9, 1.5], hl: 0, hr: 0 },
    ],
    free: (u, k, g) => {
      const up = bump(u, 0.06, 0.3, 0.6, 0.82), w = g === 'women' ? 0.06 : g === 'elder' ? 0.085 : 0.045;
      const one = (s: number): Free => mixFree(mixFree({ W: [s * (0.25 + w), 0.87, 0], dir: [s * 0.05, -1, 0.12], palm: [-s, 0, 0.2], pole: [s * 0.6, 0, -1], close: 0.2 }, { W: [s * 0.42, 1.38, 0.2], dir: [s * 0.35, 0.7, 0.4], palm: [0, 0.4, 1], pole: [s, -0.6, -0.4], close: 0.6 }, clamp(up * 2)), { W: [s * 0.4 - k.side * 0.006, 1.9, 0.02], dir: [s * 0.05, 1, 0], palm: [0, 0.1, 1], pole: [s, 0.1, -0.5], close: 0.75 }, clamp(up * 2 - 1));
      return { l: one(1), r: one(-1) };
    },
  },
  /** Hiding: down low, arms over the head, shaking. */
  cower: {
    seconds: 3.2, fps: 15, feet: { l: { x: 0.11, z: 0.13, yaw: 10 }, r: { x: -0.11, z: -0.02, yaw: -8 } },
    keys: [
      { t: 0, p: [0, 0.4, -0.14], tilt: 24, bend: 50, yaw: 0, twist: 0, side: 0, look: [0, 0.1, 0.7], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 22, hr: 34 },
      { t: 0.4, bend: 53, p: [0, 0.39, -0.14] },
      { t: 0.55, bend: 44, twist: 8, look: [0.8, 0.8, 1.2] },
      { t: 0.7, bend: 45, twist: 8, look: [0.8, 0.8, 1.2] },
      { t: 0.82, bend: 54, twist: 0, look: [0, 0.1, 0.7], p: [0, 0.385, -0.14] },
    ],
    shake: (u) => ({ p: [0.004 * Math.sin(u * TAU * 23), 0, 0], twist: 0.9 * Math.sin(u * TAU * 19), bend: 0.6 * Math.sin(u * TAU * 27) }),
    free: (_u, k) => ({ l: overHead(1, k), r: overHead(-1, k) }),
  },
  /** 7n: winding an engine's windlass: both hands round on the crank, the back going with them. */
  wind: {
    seconds: 1.4, feet: { l: { x: 0.18, z: 0.12, yaw: 14 }, r: { x: -0.18, z: -0.12, yaw: -22 } },
    keys: [
      { t: 0, p: [0, 0.87, -0.05], tilt: 5, bend: 8, yaw: 0, twist: 0, side: 0, look: [0, 1.1, 0.7], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 6 },
      { t: 0.25, p: [0.03, 0.86, -0.04], bend: 14, twist: 7, side: 3 },
      { t: 0.5, p: [0, 0.84, -0.03], bend: 20, twist: 0, side: 0 },
      { t: 0.75, p: [-0.03, 0.86, -0.04], bend: 14, twist: -7, side: -3 },
    ],
    free: (u) => {
      const [x, y] = [0.15 * Math.sin(u * TAU), 1.12 + 0.15 * Math.cos(u * TAU)];
      const one = (s: number): Free => ({ W: [x + s * 0.075, y - 0.02, s > 0 ? 0.42 : 0.34], dir: [-s * 0.6, 0.15, 0.7], palm: [-s * 0.45, -0.85, -0.1], pole: [s * 0.9, -0.7, -0.4], close: 0.9 });
      return { l: one(1), r: one(-1) };
    },
  },
  /** 7n: up or down a ladder: hand over hand on the rungs, the weight going from foot to foot. */
  climb: {
    seconds: 1, feet: { l: { x: 0.12, z: 0.1, yaw: 4 }, r: { x: -0.12, z: 0.06, yaw: -4 } },
    keys: [
      { t: 0, p: [0.03, 0.86, -0.06], tilt: 4, bend: 6, yaw: 0, twist: -8, side: 5, look: [0, 1.9, 0.8], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 42 },
      { t: 0.5, p: [-0.03, 0.86, -0.06], twist: 8, side: -5, hl: 42, hr: 0 },
    ],
    free: (u) => {
      const one = (s: number): Free => {
        // Up fast to the next rung, a little off the ladder, then down with the body's rise.
        const k = (1 + s * Math.cos(u * TAU)) / 2, off = Math.max(0, -Math.sin(u * TAU) * s) * 0.05;
        return { W: [s * 0.17, 1.2 + 0.38 * k, 0.33 - off], dir: [-s * 0.1, 0.75, 0.55], palm: [0, -0.45, 0.85], pole: [s * 0.8, -0.9, -0.3], close: 0.8 };
      };
      return { l: one(1), r: one(-1) };
    },
  },
  /** 9d: a hunter's shot: the bow up, the string back to the cheek, held, loosed, and down again. */
  shoot: {
    seconds: SHOT, feet: { l: { x: 0.05, z: 0.22, yaw: -38 }, r: { x: -0.06, z: -0.22, yaw: -82 } },
    keys: [
      { t: 0, p: [0, 0.88, -0.02], tilt: 2, bend: 8, yaw: -40, twist: -42, side: 0, look: [0, 1.0, 3], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 0 },
      { t: 0.24, p: [0, 0.89, -0.03], bend: 2, yaw: -50, twist: -58, look: [0, 1.35, 3] },
      { t: 0.5, bend: -2, twist: -64, side: -2 },
      { t: 0.7, bend: -1, twist: -63 },
      { t: 0.8, bend: 2, twist: -56, side: 0 },
    ],
    free: (u) => {
      const { grip, nock, pull, on } = bowAt(u);
      // The string hand: at the nock till it's loosed, then thrown a little back and brought down.
      const t = clamp((u - LOOSE_AT / SHOT) / 0.3), hand: V3 = on ? nock : mix3(add(grip, [-0.02, -0.02, -0.6]), add(grip, [0, 0, -BOW.rest]), EASE.s(t));
      return {
        l: { W: wristFor(grip, [0, 0.05, 1], [-1, 0, 0]), dir: [0, 0.05, 1], palm: [-1, 0, 0], pole: [0.7, -0.7, 0], close: 1 },
        r: { W: wristFor(hand, [0.12, 0.05, 1], [1, 0, -0.12]), dir: [0.12, 0.05, 1], palm: [1, 0, -0.12], pole: [-0.8, 0.05 - 0.4 * (1 - pull), -0.6], close: 0.85 },
      };
    },
    things: (u) => {
      const { grip, nock, on } = bowAt(u), [, y, z] = BOW.tip;
      const own: [Thing, M34][] = [['bow', still(grip)], ['cord', cordTo(add(grip, [0, y, z]), nock)], ['cordb', cordTo(add(grip, [0, -y, z]), nock)]];
      if (on) { const f = aim(nock, [0, 0, 1], [0, 1, 0]); own.push(['arrow', basisM(f.x, f.y, f.z, f.o)]); }
      return own;
    },
  },
  /** 9d: dressing a deer (or trimming what goes in the smoke), on one knee: long cuts, and a pull at the hide. */
  dress: {
    seconds: 2.6, tool: 'trowel', head: TROWEL.len, hands: ['r'], feet: { l: { x: 0.13, z: 0.34, yaw: 8 }, r: { x: -0.13, z: -0.5, yaw: -4 } },
    long: { feet: { l: { x: 0.12, z: -0.47, yaw: 4 }, r: { x: -0.12, z: -0.5, yaw: -4 } }, hl: 62, p: [0, -0.01, -0.05] },
    palm: { r: [0.3, -0.5, -0.6] }, pole: { r: [-0.8, 0.1, -0.6] },
    keys: [
      { t: 0, p: [-0.02, 0.5, -0.03], tilt: 16, bend: 36, yaw: 4, twist: 4, side: 0, look: [0, 0.2, 0.7], tip: [-0.26, 0.24, 0.72], up: [0.1, -0.7, 0.6], edge: [0.2, 0.5, 0.7], hr: 62, hl: 0, l: 0, r: 0.055 },
      { t: 0.24, tip: [0.0, 0.2, 0.74], up: [0.35, -0.65, 0.55], bend: 41, twist: 12 },
      { t: 0.36, tip: [-0.06, 0.36, 0.66], bend: 33, twist: 4 },
      { t: 0.46, tip: [-0.24, 0.24, 0.74], up: [0.1, -0.7, 0.6], bend: 37, twist: 0 },
      { t: 0.7, tip: [-0.01, 0.2, 0.74], up: [0.35, -0.65, 0.55], bend: 42, twist: 12 },
      { t: 0.84, tip: [-0.16, 0.4, 0.62], bend: 31, twist: 0 },
    ],
    free: (u) => { const k = bump(u, 0.05, 0.25, 0.4, 0.55) + bump(u, 0.55, 0.72, 0.86, 0.98); return { l: { W: [0.17, 0.33 + 0.07 * k, 0.52 - 0.04 * k], dir: [-0.6, -0.5, 0.6], palm: [-0.4, -0.5, -0.6], pole: [0.8, 0.1, -0.5], close: 0.7 } }; },
  },
  /** 9d: fishing from the jetty: the rod out over the water, small lifts of its tip, now and then a strike. */
  angle: {
    seconds: 5.2, tool: 'rod', head: ROD.len, feet: { l: { x: 0.15, z: 0.16, yaw: 12 }, r: { x: -0.15, z: -0.12, yaw: -26 } },
    palm: { l: [-0.4, 0.8, 0.1], r: [0.5, -0.5, 0.2] },
    keys: [
      { t: 0, p: [0, 0.89, -0.05], tilt: 2, bend: 6, yaw: -4, twist: -8, side: 0, look: [0.05, -0.6, 2.4], tip: [0.05, 1.9, 2.5], at: [-0.06, 1.04, 0.34], edge: [0, 1, -0.3], l: 0.44, r: 0.1, hl: 0, hr: 0 },
      { t: 0.2, tip: [0.05, 2.02, 2.46], bend: 5 },
      { t: 0.34, tip: [0.05, 1.88, 2.5], bend: 7 },
      { t: 0.56, tip: [0.02, 1.96, 2.48], twist: -5 },
      { t: 0.66, tip: [0.02, 1.86, 2.5], bend: 8 },
      { t: 0.74, ease: 'out', p: [0, 0.885, -0.09], tip: [0.0, 2.6, 2.1], bend: -3, twist: -12, look: [0.05, -0.2, 2.4] },
      { t: 0.86, p: [0, 0.89, -0.06], tip: [0.04, 2.1, 2.42], bend: 4, twist: -9 },
    ],
    things: (_u, tool) => (tool ? [['line', still(add(posOf(tool), dirM(tool, [0, ROD.len, 0])))]] : []),
  },
  /** 9i, the baker: the heels of both hands into the dough, one after the other. */
  knead: {
    seconds: 2, fps: 15, feet: LEFT_AHEAD,
    keys: [
      { t: 0, p: [0, 0.875, -0.06], tilt: 8, bend: 25, yaw: 0, twist: -5, side: 0, look: [0, 0.8, 0.6], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 0 },
      { t: 0.25, p: [0, 0.865, -0.03], bend: 33, twist: 7 },
      { t: 0.5, p: [0, 0.875, -0.06], bend: 26, twist: 4 },
      { t: 0.75, p: [0, 0.865, -0.03], bend: 33, twist: -8 },
    ],
    free: (u) => {
      const one = (s: 1 | -1, k: number): Free => ({ W: [s * 0.085, 0.965 - 0.045 * k, 0.41 + 0.07 * k], dir: [-s * 0.18, -0.25, 0.95], palm: [0, -0.95, 0.25], pole: [s * 0.9, 0.1, -0.5], close: 0.3 });
      return { l: one(1, 0.5 - 0.5 * Math.cos(u * TAU)), r: one(-1, 0.5 + 0.5 * Math.cos(u * TAU)) };
    },
    things: () => [['trough', still([0, 0, 0.56])]],
  },
  /** 9i, the brewer: the mash stirred round with a long paddle. */
  stir: {
    seconds: 2.4, fps: 15, tool: 'paddle', head: PADDLE.len, feet: LEFT_AHEAD,
    palm: { l: [-0.4, 0.3, 0.8], r: [0.4, 0.3, 0.8] },
    keys: [
      { t: 0, ease: 'line', p: [0.01, 0.885, -0.05], tilt: 6, bend: 16, yaw: 0, twist: 0, side: 0, look: [0, 0.5, 0.7], tip: [0, 0.2, 0.84], at: [0.0, 1.14, 0.4], edge: [0, 0, 1], l: 0.52, r: 0.16, hl: 0, hr: 0 },
      { t: 0.125, ease: 'line', tip: [0.1, 0.2, 0.8], at: [0.05, 1.14, 0.39], twist: 4 },
      { t: 0.25, ease: 'line', p: [0.02, 0.885, -0.06], tip: [0.14, 0.2, 0.7], at: [0.08, 1.14, 0.36], twist: 7, bend: 13 },
      { t: 0.375, ease: 'line', tip: [0.1, 0.2, 0.6], at: [0.05, 1.14, 0.34], twist: 4 },
      { t: 0.5, ease: 'line', p: [0, 0.885, -0.07], tip: [0, 0.2, 0.56], at: [0, 1.14, 0.33], twist: 0, bend: 11 },
      { t: 0.625, ease: 'line', tip: [-0.1, 0.2, 0.6], at: [-0.05, 1.14, 0.34], twist: -4 },
      { t: 0.75, ease: 'line', p: [-0.01, 0.885, -0.06], tip: [-0.14, 0.2, 0.7], at: [-0.08, 1.14, 0.36], twist: -7, bend: 13 },
      { t: 0.875, ease: 'line', tip: [-0.1, 0.2, 0.8], at: [-0.05, 1.14, 0.39], twist: -4 },
    ],
    things: () => [['tub', still([0, 0, 0.7])]],
  },
  /** 9i, the coppersmith: a pan beaten out on a stump with quick light blows, turned a little between them. */
  beat: {
    seconds: 1.4, tool: 'hammer', head: HAMMER.head, hands: ['r'], feet: LEFT_AHEAD,
    palm: { r: [0.8, 0, 0.3] }, pole: { r: [-0.6, -0.4, -0.7] },
    keys: [
      { t: 0, p: [0, 0.88, -0.05], tilt: 7, bend: 23, yaw: 0, twist: -2, side: 0, look: [0, 0.75, 0.55], tip: [-0.03, 0.84, 0.54], up: [0.2, -0.15, 0.95], edge: [0, -1, -0.15], l: 0, r: 0.07, hl: 0, hr: 0 },
      { t: 0.16, tip: [-0.12, 1.12, 0.42], up: [0.1, 0.6, 0.7], edge: [0.1, -0.7, 0.6], twist: -7, bend: 21 },
      { t: 0.27, ease: 'in', tip: [-0.03, 0.84, 0.54], up: [0.2, -0.15, 0.95], edge: [0, -1, -0.15], twist: -2, bend: 23 },
      { t: 0.43, tip: [-0.12, 1.12, 0.42], up: [0.1, 0.6, 0.7], edge: [0.1, -0.7, 0.6], twist: -7, bend: 21 },
      { t: 0.54, ease: 'in', tip: [-0.03, 0.84, 0.54], up: [0.2, -0.15, 0.95], edge: [0, -1, -0.15], twist: -2, bend: 23 },
      { t: 0.8, tip: [-0.15, 1.22, 0.38], up: [0.05, 0.75, 0.6], edge: [0.1, -0.5, 0.8], twist: -10, bend: 18 },
    ],
    free: () => ({ l: { W: [0.25, 0.87, 0.4], dir: [-0.65, -0.25, 0.7], palm: [-0.35, -0.9, -0.1], pole: [0.8, -0.3, -0.7], close: 0.5 } }),
    things: (u) => [['stool', atM(basisM([0.9, 0, 0], [0, STUMP / STOOL.h, 0], [0, 0, 0.9], [0, 0, 0]), [0, 0, 0.56])], ['pan', still([0, STUMP, 0.56], 0.25 * bump(u, 0.6, 0.72, 0.9, 0.99))]],
  },
  /** 9i, the innkeeper: the doorstep swept, long strokes to the left. */
  sweep: {
    seconds: 1.8, fps: 15, tool: 'broom', head: BROOM.len, feet: LEFT_AHEAD,
    palm: { l: [-0.2, -0.8, 0.3], r: [0.3, -0.7, 0.3] },
    keys: [
      { t: 0, p: [-0.02, 0.875, -0.03], tilt: 7, bend: 19, yaw: -6, twist: -16, side: 0, look: [-0.2, 0, 1], tip: [-0.36, 0.02, 0.84], at: [-0.19, 1.08, 0.38], edge: [0, 0.3, 0.9], l: 0.62, r: 0.2, hl: 0, hr: 0 },
      { t: 0.45, p: [0.02, 0.87, 0], tilt: 9, bend: 23, yaw: 5, twist: 10, look: [0.3, 0, 1], tip: [0.42, 0.02, 0.92], at: [-0.03, 1.07, 0.38] },
      { t: 0.58, twist: 12, tip: [0.48, 0.16, 0.94], at: [-0.03, 1.1, 0.38], bend: 19 },
      { t: 0.82, p: [-0.01, 0.88, -0.03], yaw: -4, twist: -12, look: [-0.1, 0, 1], tip: [-0.24, 0.2, 0.9], at: [-0.17, 1.11, 0.38], bend: 17 },
    ],
  },
  /** 9i, the miller: a sack off the log, tipped out into the bin and shaken, and back for the next. */
  tip: {
    seconds: 3.2, fps: 15, feet: { l: { x: 0.15, z: 0.08, yaw: 22 }, r: { x: -0.14, z: -0.1, yaw: -14 } },
    keys: [
      { t: 0, p: [0.03, 0.85, -0.05], tilt: 10, bend: 27, yaw: 16, twist: 42, side: 0, look: [0.45, 0.7, 0.4], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 0 },
      { t: 0.1, bend: 28 },
      { t: 0.36, p: [0, 0.89, -0.08], tilt: 0, bend: 2, yaw: 2, twist: 2, look: [0, 0.7, 0.8] },
      { t: 0.48, bend: 8 },
      { t: 0.64, bend: 8 },
      { t: 0.74, bend: 3, look: [0.2, 0.8, 0.8] },
      { t: 0.95, p: [0.03, 0.85, -0.05], tilt: 10, bend: 27, yaw: 16, twist: 42, look: [0.45, 0.7, 0.4] },
    ],
    free: (u) => ({ l: onSack(u, 1), r: onSack(u, -1) }),
    things: (u) => {
      const { c, yaw, tip } = sackAt(u);
      return [['grain', atM(mulM(turnM([0, 1, 0], yaw), turnM([1, 0, 0], tip)), c)], ['stool', still([0.45, 0, 0.34])], ['tub', still([-0.02, 0, 0.84])]];
    },
  },
  /** 9i, the weaver at the loom: the shuttle through from hand to hand, then the batten pulled home with both. */
  weave: {
    seconds: 2.4, fps: 15, feet: { l: { x: 0.12, z: 0.06, yaw: 8 }, r: { x: -0.12, z: -0.04, yaw: -10 } },
    keys: [
      { t: 0, p: [0, 0.89, -0.05], tilt: 3, bend: 12, yaw: 0, twist: -8, side: 0, look: [-0.2, 0.9, 0.7], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 0 },
      { t: 0.2, twist: 8, look: [0.25, 0.9, 0.7] },
      { t: 0.45, p: [0, 0.89, -0.03], bend: 17, twist: 0, look: [0, 0.95, 0.7] },
      { t: 0.6, ease: 'in', p: [0, 0.89, -0.08], bend: 7 },
      { t: 0.7, bend: 9 },
    ],
    free: (u) => {
      const beat = bump(u, 0.26, 0.42, 0.68, 0.9), pull = bump(u, 0.46, 0.58, 0.64, 0.76), send = bump(u, 0.0, 0.1, 0.14, 0.24), take = bump(u, 0.08, 0.18, 0.2, 0.3);
      const one = (s: 1 | -1, k: number): Free => mixFree({ W: [s * (0.34 - 0.1 * k), 0.94, 0.38 + 0.05 * k], dir: [-s * 0.6, 0.1, 0.8], palm: [-s * 0.3, 0.9, 0.1], pole: [s * 0.9, -0.5, -0.4], close: 0.6 }, { W: [s * 0.24, 1.13, 0.46 - 0.1 * pull], dir: [-s * 0.05, 0.1, 1], palm: [0, -1, 0.1], pole: [s * 0.9, -0.4, -0.4], close: 0.8 }, beat);
      return { l: one(1, take), r: one(-1, send) };
    },
  },
  /** 9i, a keeper: seed from the basket, thrown out wide. */
  feed: {
    seconds: 2.2, fps: 15, feet: LEFT_AHEAD,
    keys: [
      { t: 0, p: [0, 0.895, -0.04], tilt: 2, bend: 8, yaw: 0, twist: 10, side: 0, look: [0.1, 0.9, 0.6], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 0 },
      { t: 0.2, bend: 10, twist: 12 },
      { t: 0.5, bend: 6, twist: -16, look: [-0.5, 0.1, 1.4] },
      { t: 0.68, twist: -20 },
    ],
    free: (u) => {
      const k = bump(u, 0.22, 0.5, 0.62, 0.95), arc = Math.sin(Math.PI * k) * 0.1;
      const r = mixFree(reachOut([0.02, 1.215, 0.32], 0.7, [0.6, -0.65, 0.3], [0.1, -0.5, 0.7]), reachOut([-0.46, 1.04, 0.42], 0.1, [-0.35, 0.15, 0.9], [0.2, 0.9, 0.2]), k);
      return { l: underBasket(), r: { ...r, W: add(r.W, [0, 0, arc]) } };
    },
    things: () => [['pannier', still(PANNIER_AT)]],
  },
  /** 9i, picking berries: bent to the bush, a pluck at a time into the basket. */
  gather: {
    seconds: 2.4, fps: 15, feet: LEFT_AHEAD,
    keys: [
      { t: 0, p: [0, 0.875, -0.06], tilt: 6, bend: 16, yaw: 0, twist: 10, side: 0, look: [0.05, 0.7, 0.8], tip: [0, 0, 0], up: [0, 1, 0], edge: [0, 0, 1], l: 0, r: 0, hl: 0, hr: 0 },
      { t: 0.28, p: [0, 0.86, -0.03], bend: 24, twist: 18, look: [-0.05, 0.6, 0.8] },
      { t: 0.5, bend: 16, twist: 10 },
      { t: 0.78, bend: 25, twist: 20, look: [-0.15, 0.55, 0.8] },
    ],
    free: (u) => {
      const a = bump(u, 0.04, 0.24, 0.31, 0.48), b = bump(u, 0.54, 0.74, 0.81, 0.98);
      const home = reachOut([0.02, 1.215, 0.33], 0.7, [0.6, -0.65, 0.3], [0.1, -0.5, 0.7]);
      const out = (W: V3): Free => reachOut(W, 0.55, [0.1, -0.35, 0.93], [0.7, -0.4, 0]);
      return { l: underBasket(), r: mixFree(mixFree(home, out([-0.1, 0.86, 0.6]), a), out([-0.2, 0.78, 0.56]), b) };
    },
    things: () => [['pannier', still(PANNIER_AT)]],
  },
} satisfies Record<string, Act>;
export type ActId = keyof typeof ACTS;
export const isAct = (id: string): id is ActId => id in ACTS;

const posOf = (m: M34): V3 => [m[3]!, m[7]!, m[11]!];
/** The tongs from the fist to the bar's place on the anvil. */
function tongsAt(hand: V3, bar: V3): M34 {
  const f = aim(hand, sub(bar, hand), [0, 1, 0]);
  return atM(basisM(f.x, f.y, f.z), mad(hand, f.y, -(TONGS.len - 0.42)));
}
/** Hands over the face, under the brim of any hat: found from the head itself (`head` space, filled in by the solver). */
const overHead = (s: number, _k: Full): Free => ({ W: [s * 0.085, -0.075, 0.155], dir: [-s * 0.3, 0.95, -0.1], palm: [-s * 0.45, 0.05, -0.9], pole: [s * 1, 0, 0.45], close: 0.15, ...HEAD_SPACE });
const HEAD_SPACE = { head: true } as object;
/** Up between a and b, held, down between c and d. */
function bump(u: number, a: number, b: number, c: number, d: number): number {
  return EASE.s(clamp((u - a) / (b - a))) * (1 - EASE.s(clamp((u - c) / (d - c))));
}
function mixFree(a: Free, b: Free, k: number): Free {
  return { W: mix3(a.W, b.W, k), dir: norm(mix3(norm(a.dir), norm(b.dir), k)), palm: norm(mix3(norm(a.palm), norm(b.palm), k)), pole: mix3(a.pole ?? [0, 0, -1], b.pole ?? [0, 0, -1], k), close: lerp(a.close ?? 0, b.close ?? 0, k) };
}

/** A key's values at a moment of the loop. */
function at(keys: Full[], u: number): Full {
  let i = keys.length - 1;
  while (i > 0 && keys[i]!.t > u) i--;
  const a = keys[i]!, b = keys[(i + 1) % keys.length]!;
  const span = (b.t - a.t + 1) % 1 || 1, k = EASE[b.ease](clamp(((u - a.t + 1) % 1) / span));
  const o = { t: u, ease: 's' } as Full;
  for (const n of ['tilt', 'bend', 'yaw', 'twist', 'side', 'l', 'r', 'hl', 'hr'] as const) o[n] = lerp(a[n], b[n], k);
  for (const n of ['p', 'look', 'tip'] as const) o[n] = mix3(a[n], b[n], k);
  for (const n of ['up', 'edge'] as const) o[n] = turnMix(norm(a[n]), norm(b[n]), k);
  if (a.at && b.at) (o.at = mix3(a.at, b.at, k)), (o.up = norm(sub(o.tip, o.at)));
  return o;
}
const turnMix = (a: V3, b: V3, k: number): V3 => {
  const c = clamp(dot(a, b), -1, 1), th = Math.acos(c);
  return th < 1e-3 ? b : norm(add(mul(a, Math.sin((1 - k) * th) / Math.sin(th)), mul(b, Math.sin(k * th) / Math.sin(th))));
};

/** How deep a handle is still in the body, per act (for tuning). */
export const through: Partial<Record<ActId, number>> = {};
/** The way out for a handle that runs through the trunk: worst place first, 0 when it is clear. */
function clearOf(rest: Rest, q: Pose, o: V3, y: V3, head: number, fists: number[]): V3 {
  let worst = 0, out: V3 = [0, 0, 0];
  const hips = q.R.get('pelvis')!, hung = turnM([0, 1, 0], Math.atan2(hips[2]!, hips[10]!));
  for (const [b, lo, hi, down] of [['pelvis', 0.8, 1.0, 0], ['pelvis', 0.55, 0.95, 1], ['spine_02', 1.0, 1.2, 0], ['spine_03', 1.2, 1.5, 0]] as const) {
    // Below the belt the cloth hangs straight down however far the back is bent.
    const R = down ? hung : q.R.get(b)!, P = q.P.get(b)!, inv = (v: V3): V3 => [R[0]! * v[0] + R[4]! * v[1] + R[8]! * v[2], R[1]! * v[0] + R[5]! * v[1] + R[9]! * v[2], R[2]! * v[0] + R[6]! * v[1] + R[10]! * v[2]];
    for (let d = 0; d <= head; d += 0.03) {
      const p = add(inv(sub(mad(o, y, d), P)), rest.joint[b]!);
      if (p[1] < lo || p[1] > hi) continue;
      const a = Math.atan2(p[0], p[2] + 0.03), t = p[1] > 0.99 ? rest.body.torso(a, p[1], 0.045) : rest.body.skirt(a, p[1]);
      const fist = fists.some((f) => Math.abs(f - d) < 0.055) ? 0.08 : 0; // room for the hand round it
      const gap = Math.hypot(t[0], t[2] + 0.03) + (p[1] > 0.99 ? 0 : 0.03) + fist - Math.hypot(p[0], p[2] + 0.03);
      if (gap > worst) (worst = gap), (out = dirM(R, [Math.sin(a) * gap, 0, Math.cos(a) * gap]));
    }
  }
  return out;
}

export interface ActFrame { q: Pose; legs: { A: V3; F: M34; T: M34; pole: V3; hip: V3 }[] }
/** Every frame of an act: the body, the feet, the arms on the tool, and the tools' own places. */
export function actFrames(rest: Rest, id: ActId): { frames: ActFrame[]; count: number } {
  const act: Act = ACTS[id];
  const { g, joint: J } = rest;
  const count = Math.round(act.seconds * (act.fps ?? FPS));
  const keys: Full[] = [];
  for (const k of act.keys) keys.push({ ease: 's', ...(keys[keys.length - 1] ? { ...keys[keys.length - 1]!, ease: 's' } : {}), ...k } as Full);
  const long = g.name === 'men' ? undefined : act.long;
  if (g.name === 'elder' && (act.hands ?? [0, 0]).length === 2 && act.tool) for (const k of keys) k.tip = add(k.tip, [0, k.tip[1] < 0.8 && k.tip[1] > 0.2 ? 0.12 : 0, 0]); // room for the gown
  if (long) for (const k of keys) (k.hl = long.hl), (k.p = add(k.p, long.p));
  for (const k of keys) if (k.at) k.up = norm(sub(k.tip, k.at));
  const lastTheta: Partial<Record<Side, number>> = {};
  const elder = g.name === 'elder' ? 1 : 0;

  const one = (f: number): ActFrame => {
    const u = f / count, k = at(keys, u), sh = act.shake?.(u) ?? {};
    const R = new Map<string, M34>(), P = new Map<string, V3>();
    const bend = k.bend + (sh.bend ?? 0) + elder * Math.max(0, 9 - 0.12 * k.bend), twist = k.twist + (sh.twist ?? 0), side = k.side + (sh.side ?? 0);
    const turn = (yaw: number, pitch: number, roll: number): M34 => mulM(turnM([0, 1, 0], yaw * D), mulM(turnM([1, 0, 0], pitch * D), turnM([0, 0, 1], -roll * D)));
    R.set('pelvis', turn(k.yaw, k.tilt, side * 0.3));
    for (const [b, w] of [['spine_01', 0.34], ['spine_02', 0.68], ['spine_03', 1]] as const) R.set(b, turn(lerp(k.yaw, twist, w), lerp(k.tilt, bend, w), lerp(side * 0.3, side, w)));
    P.set('pelvis', add(k.p, sh.p ?? [0, 0, 0]));
    const kid = (c: string, p: string): void => { P.set(c, add(P.get(p)!, dirM(R.get(p)!, sub(J[c]!, J[p]!)))); };
    kid('spine_01', 'pelvis'); kid('spine_02', 'spine_01'); kid('spine_03', 'spine_02'); kid('neck', 'spine_03');
    // The head turns to what the eyes are on, as far as a neck goes.
    const v = sub(k.look, add(P.get('neck')!, [0, 0.12, 0.05]));
    const yaw = clamp((Math.atan2(v[0], v[2]) / D) * 0.85, twist - 52, twist + 52), pitch = clamp((Math.atan2(-v[1], Math.hypot(v[0], v[2])) / D) * 0.8, bend - 52, bend + 22);
    R.set('neck', turn(lerp(twist, yaw, 0.45), lerp(bend, pitch, 0.5), side * 0.6));
    R.set('head', turn(yaw, pitch, side * 0.3));
    kid('head', 'neck');

    // ---- The tool, and the hands on it.
    const things = new Map<string, M34>();
    const close: { l: number; r: number } = { l: 0, r: 0 };
    let tool: M34 | null = null;
    const clav = (s: Side, to: V3 | null): void => {
      // The shoulder goes a little way after the hand.
      const chest = R.get('spine_03')!, sx = s === 'l' ? 1 : -1;
      let m = chest;
      if (to) {
        const c = add(P.get('spine_03')!, dirM(chest, sub(J[`clav_${s}`]!, J.spine_03!)));
        const a = norm(dirM(chest, sub(J[`ua_${s}`]!, J[`clav_${s}`]!))), b = norm(sub(to, c)), ax = cross(a, b), sn = len(ax);
        if (sn > 1e-4) m = mulM(turnM(ax, Math.min(16 * D, Math.asin(Math.min(1, sn)) * 0.22)), chest);
      } else m = mulM(chest, turnM([0, 0, 1], 0 * sx));
      R.set(`clav_${s}`, m);
      kid(`clav_${s}`, 'spine_03');
      kid(`ua_${s}`, `clav_${s}`);
    };
    const armLen = (s: Side): number => len(sub(rest.arm[s].E, rest.arm[s].S)) + len(sub(rest.arm[s].W, rest.arm[s].E));
    const q: Pose = { R, P };
    if (act.tool) {
      const hands = act.hands ?? (['l', 'r'] as Side[]), head = act.head!;
      const fr = aim([0, 0, 0], k.up, k.edge);
      let o = mad(k.tip, fr.y, -head);
      const M = (): M34 => basisM(fr.x, fr.y, fr.z, o);
      const body = turn(twist * 0.7, 0, 0);
      const place = (s: Side): { G: V3; axis: V3; best: { th: number; dir: V3; palm: V3; W: V3 } } => {
        const sx = s === 'l' ? 1 : -1;
        const bar = act.bar === s;
        const G = add(o, bar ? mul(fr.y, 0.005) : mul(fr.y, k[s]));
        // On the crossbar the hand lies across; along the handle its thumb is towards the head.
        const axis = bar ? mul(fr.x, sx) : fr.y;
        const S = P.get(`ua_${s}`)!, pole = dirM(body, act.pole?.[s] ?? [sx * 0.75, -0.55, -0.55]);
        const want = norm(dirM(body, act.palm?.[s] ?? [-sx, 0, 0]));
        const base = aim([0, 0, 0], axis, want);
        const [L1, L2] = [len(sub(rest.arm[s].E, rest.arm[s].S)), len(sub(rest.arm[s].W, rest.arm[s].E))];
        const try1 = (th: number): { th: number; dir: V3; palm: V3; W: V3; cost: number } => {
          const palm = add(mul(base.z, Math.cos(th)), mul(base.x, Math.sin(th)));
          const dir = s === 'r' ? cross(palm, axis) : cross(axis, palm);
          const W = wristFor(G, dir, palm);
          const r = reach(S, W, L1, L2, pole);
          const fore = norm(sub(r.W, r.E));
          const wrist = Math.acos(clamp(dot(fore, norm(dir)), -1, 1));
          const prev = lastTheta[s];
          const jump = prev === undefined ? 0 : Math.abs(Math.atan2(Math.sin(th - prev), Math.cos(th - prev)));
          return { th, dir, palm, W, cost: wrist * wrist + 0.12 * (1 - Math.cos(th)) + (jump > 0.22 ? 50 * (jump - 0.22) : 0) + 0.5 * jump * jump };
        };
        let best = try1(0);
        for (let i = -36; i < 36; i++) { const c = try1((i / 36) * Math.PI); if (c.cost < best.cost) best = c; }
        for (let st = 0.04; st > 0.004; st /= 2) for (const d of [-st, st]) { const c = try1(best.th + d); if (c.cost < best.cost) best = c; }
        return { G, axis, best };
      };
      // A hand that can't get there brings the tool to it.
      for (let it = 0; it < 6; it++) {
        let by: V3 = [0, 0, 0];
        for (const s of hands) {
          clav(s, add(o, mul(fr.y, k[s])));
          const { best } = place(s);
          const v2 = sub(P.get(`ua_${s}`)!, best.W), over = len(v2) - armLen(s) * 0.985;
          if (over > 0) by = add(by, mul(norm(v2), over / hands.length * 1.15));
        }
        // Neither may the handle run through the body.
        const off = clearOf(rest, q, o, fr.y, head, hands.map((h) => k[h]));
        by = add(by, off);
        if (len(by) < 1e-4) break;
        o = add(o, by);
      }
      const left = len(clearOf(rest, q, o, fr.y, head, hands.map((h) => k[h])));
      if (left > 0.004) through[id] = Math.max(through[id] ?? 0, left);
      tool = M();
      for (const s of hands) {
        const { best } = place(s);
        lastTheta[s] = best.th;
        setArm(rest, q, s, best.W, best.dir, best.palm, dirM(body, act.pole?.[s] ?? [(s === 'l' ? 1 : -1) * 0.75, -0.55, -0.55]));
        close[s] = 1.02;
      }
      things.set(act.tool, tool);
    }
    const free = act.free?.(u, k, g.name) ?? {};
    for (const s of ['l', 'r'] as const) {
      let h = free[s];
      if (!h) continue;
      if ((h as { head?: boolean }).head) {
        const H = R.get('head')!, o = P.get('head')!;
        h = { ...h, W: add(o, dirM(H, h.W)), dir: dirM(H, h.dir), palm: dirM(H, h.palm), pole: dirM(R.get('spine_03')!, h.pole!) };
      }
      clav(s, h.W);
      setArm(rest, q, s, h.W, h.dir, h.palm, h.pole ?? [0, 0, -1]);
      close[s] = h.close ?? 0;
    }
    for (const [n, m] of act.things?.(u, tool, k) ?? []) things.set(n, m);
    q.things = things;
    q.close = close;

    // ---- Feet: flat, or up on the ball with the toes where they are.
    const legs = (['l', 'r'] as const).map((s) => {
      const ft = (long ?? act).feet[s], heel = s === 'l' ? k.hl : k.hr;
      const T = turnM([0, 1, 0], ft.yaw * D), F = mulM(T, turnM([1, 0, 0], heel * D));
      const flat: V3 = [ft.x, 0.075, ft.z - 0.03], ball: V3 = [0, 0.02 - 0.075, 0.114];
      const A = sub(add(flat, dirM(T, ball)), dirM(F, ball));
      return { A, F, T, pole: norm(add(dirM(T, [0, 0, 1]), [0, heel > 40 ? -0.6 : 0, 0])), hip: [0, 0, 0] as V3 };
    });
    void handFrame; void IDENT;
    return { q, legs };
  };
  // Twice round, so the hands' turn on the handle joins up at the end of the loop.
  for (let f = 0; f < count; f += 2) one(f);
  return { frames: Array.from({ length: count }, (_, f) => one(f)), count };
}
