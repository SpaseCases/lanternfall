// 8a: the besiegers' engines, ladders and camp as parts, and where each piece is at any moment
// (`siegePieces`, one pure function for the game and the pictures). In an engine's own space it stands
// on y = 0 at the sim's point and faces +z: that's the way it rolls, rams, docks and throws. Dark
// timber and hides, so they read as the enemy's from above. The camp's tents and gear are here too; siegeCamp.ts lays them out.

import * as THREE from 'three';
import { TICK_HZ, type SiegeEngine } from '../sim/config.ts';
import { ENGINE_PARTS, SCALE } from './engineModels.ts';
import { box, C, cone, cyl, rng, roof, shade } from './city/kit.ts';
import { centred } from './city/masonry.ts';
import { rod } from './city/timber.ts';
import { hideTent } from './city/worksites.ts';
import type { Part } from './props.ts';

const DARK = 0x3a2a1e;
const WOOD = 0x54402c;
const PALE = 0x7d6243;
const HIDES = [0x7d654a, 0x4a392b, 0x957b5b, 0x5f4632, 0xab9673] as const;
const BONE = 0xd8cfb4;
const BRONZE = 0x94713c;
const RED = 0x7a2f28;

type V = readonly [number, number, number];
const across = (x: number, y: number, z: number, r: number, len: number, c: number, n = 8): Part => rod([x - len / 2, y, z], [x + len / 2, y, z], r, c, n);
const tone = (c: number, r: () => number): number => shade(c, 0.86 + r() * 0.3);

/** Upright boards side by side across a face: along x at depth z, or along z at `x` (side = true); uneven tops. */
function boards(r: () => number, a0: number, a1: number, y0: number, y1: number, at: number, side: boolean, c = WOOD, jag = 0.06): Part[] {
  const n = Math.max(1, Math.round((a1 - a0) / 0.3));
  const w = (a1 - a0) / n;
  return Array.from({ length: n }, (_, i) => {
    const mid = a0 + (i + 0.5) * w;
    const [h, t] = [y1 - y0 + (r() - 0.5) * jag, 0.06 + r() * 0.025];
    return side ? box(at, y0, mid, t, h, w - 0.015, tone(c, r)) : box(mid, y0, at, w - 0.015, h, t, tone(c, r));
  });
}
/** A round shield on a face looking along x (`out` ±1) or +z (0): a painted board with a cross band, rim and boss. */
function shield(x: number, y: number, z: number, r: number, out: number, c: number, mark: number): Part[] {
  const disc = (t0: number, t1: number, R: number, col: number, n = 14): Part => (out ? rod([x + out * t0, y, z], [x + out * t1, y, z], R, col, n) : rod([x, y, z + t0], [x, y, z + t1], R, col, n));
  const bar = (w: number, h: number): Part => (out ? box(x + out * 0.075, y - h / 2, z, 0.02, h, w, mark) : box(x, y - h / 2, z + 0.075, w, h, 0.02, mark));
  return [disc(0, 0.05, r, C.IRON), disc(0.02, 0.07, r * 0.9, c), bar(r * 1.6, r * 0.3), bar(r * 0.3, r * 1.6), disc(0.05, 0.13, r * 0.24, C.IRON, 8)];
}
/** A beast's skull looking along +z, `k` metres wide. */
export const skull = (x: number, y: number, z: number, k: number): Part[] => [
  box(x, y, z, k, k * 0.72, 0.06, BONE), box(x, y - k * 0.5, z + 0.005, k * 0.52, k * 0.55, 0.06, shade(BONE, 0.9)),
  ...[-1, 1].map((s) => box(x + s * k * 0.24, y + k * 0.18, z + 0.03, k * 0.24, k * 0.24, 0.03, 0x1c1713)),
];
/** A long banner hung flat on a face looking along x: red, a pale band, its tail cut in two. */
const banner = (x: number, top: number, z: number, w: number, h: number, out: number): Part[] => [
  box(x, top - h * 0.8, z, 0.03, h * 0.8, w, RED), ...[-1, 1].map((s) => box(x, top - h, z + s * w * 0.32, 0.028, h * 0.22, w * 0.34, shade(RED, 0.88))),
  box(x + out * 0.012, top - h * 0.24, z, 0.028, h * 0.06, w, BONE), box(x + out * 0.012, top - h * 0.62, z, 0.028, w * 0.42, w * 0.42, BONE), box(x + out * 0.02, top - h * 0.62 + w * 0.12, z, 0.03, w * 0.18, w * 0.18, 0x1c1713),
];
/** A long pennant on a pole. */
const pennant = (x: number, y: number, z: number, h: number): Part[] => [rod([x, y, z], [x, y + h, z], 0.03, DARK, 5), box(x, y + h - 0.42, z - 0.36, 0.02, 0.34, 0.66, RED), box(x, y + h - 0.34, z - 0.84, 0.02, 0.18, 0.34, shade(RED, 0.85))];

/** Wheels stand this high on their axles. */
export const WHEEL = 0.5;

// ---- The ram: its log hangs under a hide roof; its front stays short of the gate, only the head goes in.
const RAM = { z0: -2.45, z1: 1.05, ridge: 2.55, eave: 1.42, log: 1.08 };
const RAM_WHEELS = [-1.75, 0.4];
// ---- The siege tower: its front is flat, so the bridge comes down on the parapet.
export const TOWER = { front: 1, back: -1.7, half: 1.2, foot: 1.42, floor: 3.45, hinge: 3.72, bridge: 1.32, deck: 5.25 };
const TOWER_WHEELS = [TOWER.back + 0.4, TOWER.front - 0.52];
// ---- The catapult: its axle, the beam its arm strikes, the arm's length, the windlass.
const CAT = { axle: { y: 1.02, z: -0.1 }, beam: 2.62, arm: 2.3, drum: { y: 0.95, z: -1.85 } };
const CAT_WHEELS = [-1.3, 1.1];
// ---- The trebuchet.
const TR = { y: 5, half: 0.95, long: 6, short: 2.2, sling: 2.6, low: -(46 * Math.PI) / 180, high: (100 * Math.PI) / 180, drum: { y: 0.75, z: -4.3 } };
/** Where each one's stone leaves it (m over the ground), for the start of its flight as drawn. */
export const LEAVES = { catapult: 3.4, trebuchet: TR.y + TR.long + TR.sling * 0.9 } as const;
/** How much bigger than 7n's their stones are drawn. */
export const STONE = { catapult: SCALE, trebuchet: SCALE * 1.7 } as const;
/** A ladder's length; its rails stand this far apart. */
export const LADDER_LONG = 4.1;

export const SIEGE_PARTS = {
  /** A spoked wheel with an iron tyre on an axle along x, its middle at the origin. */
  wheel: (): Part[] => {
    const p: Part[] = [across(0, 0, 0, 0.13, 0.34, C.IRON, 8), across(0, 0, 0, 0.17, 0.2, PALE, 8)];
    const n = 12;
    const turned = (a: number, r: number, w: number, h: number, d: number, c: number): Part => centred({ s: 'box', x: 0, z: Math.sin(a) * r, w, h, d, c, rx: a }, Math.cos(a) * r);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      p.push(turned(a, WHEEL - 0.075, 0.13, 0.11, 0.27, i % 2 ? WOOD : PALE), turned(a, WHEEL - 0.012, 0.1, 0.026, 0.27, C.IRON));
    }
    for (let i = 0; i < 4; i++) p.push(turned((i / 4) * Math.PI, 0, 0.07, WHEEL * 1.75, 0.085, PALE));
    return p;
  },
  ramFrame: (): Part[] => {
    const p: Part[] = [];
    const mid = (RAM.z0 + RAM.z1) / 2;
    const long = RAM.z1 - RAM.z0;
    for (const s of [-1, 1]) {
      p.push(box(s * 0.8, 0.42, mid, 0.2, 0.22, long + 0.3, WOOD), box(s * 0.98, RAM.eave - 0.06, mid, 0.13, 0.13, long + 0.15, DARK));
      for (const z of [RAM.z0 + 0.12, -0.7, RAM.z1 - 0.12]) p.push(rod([s * 0.8, 0.55, z], [s * 0.98, RAM.eave, z], 0.075, DARK, 6), rod([s * 1.02, RAM.eave - 0.05, z], [-s * 0.16, RAM.ridge + 0.28, z], 0.065, DARK, 6));
      // The bars its crew push on, out behind.
      p.push(rod([s * 0.62, 0.92, RAM.z0 + 0.5], [s * 0.7, 1.0, RAM.z0 - 0.75], 0.05, PALE, 6));
      // The sledge runners' noses, sharpened.
      p.push(rod([s * 0.8, 0.53, RAM.z1 + 0.1], [s * 0.8, 0.8, RAM.z1 + 0.5], 0.085, WOOD, 6));
    }
    p.push(across(0, 0.98, RAM.z0 - 0.62, 0.05, 1.7, PALE, 6));
    for (const z of RAM_WHEELS) p.push(across(0, WHEEL, z, 0.08, 2.1, DARK, 6));
    for (const z of [RAM.z0 + 0.12, RAM.z1 - 0.12]) p.push(box(0, 0.44, z, 1.6, 0.15, 0.15, DARK));
    p.push(rod([0, RAM.ridge, RAM.z0 - 0.15], [0, RAM.ridge, RAM.z1 + 0.15], 0.08, WOOD, 6));
    for (const z of [-1.7, 0.1]) for (const s of [-1, 1]) p.push(rod([s * 0.22, RAM.log, z], [s * 0.12, RAM.ridge - 0.1, z], 0.032, C.ROPE, 5));
    return p;
  },
  ramRoof: (): Part[] => {
    const r = rng(811);
    const p: Part[] = [];
    const long = RAM.z1 - RAM.z0;
    const [rise, run] = [RAM.ridge - RAM.eave, 1.18];
    const a = Math.atan2(rise, run);
    const slope = Math.hypot(rise, run);
    /** Something laid on a slope: `u` down it from the ridge (0 to 1), `len` along the slope, `o` proud of it. */
    const on = (s: number, u: number, z: number, len: number, d: number, t: number, o: number, c: number): Part =>
      centred({ s: 'box', x: s * (run * u + Math.sin(a) * o), z, w: len, h: t, d, c, rz: -s * a }, RAM.ridge - rise * u + Math.cos(a) * o);
    for (const s of [-1, 1]) {
      p.push(on(s, 0.5, (RAM.z0 + RAM.z1) / 2, slope + 0.1, long + 0.1, 0.06, 0.06, DARK));
      // Three rows of raw hides, each over the one below, ragged at their ends.
      for (let row = 0; row < 3; row++) {
        const n = 5 + (row % 2);
        for (let i = 0; i < n; i++) {
          const w = (long + 0.24) / n;
          const z = RAM.z0 - 0.12 + (i + 0.5) * w + (r() - 0.5) * 0.08;
          const c = (row * 2 + i * 3 + (s > 0 ? 1 : 0)) % 9 === 4 ? RED : tone(HIDES[(row + i * 2 + (s > 0 ? 1 : 0)) % HIDES.length]!, r);
          p.push(on(s, 0.9 - row * 0.32 + (r() - 0.5) * 0.05, z, slope * (0.36 + r() * 0.1), w * (0.96 + r() * 0.14), 0.045, 0.1 + row * 0.045, c));
        }
      }
      // A fringe of skins under the eaves, and the crew's shields hung along it.
      for (let i = 0; i < 9; i++) p.push(box(s * (1.16 + (i % 2) * 0.03), RAM.eave - 0.42 - r() * 0.2, RAM.z0 + ((i + 0.5) * long) / 9, 0.04, 0.55, (long / 9) * 0.92, tone(HIDES[(i * 2 + 1) % HIDES.length]!, r)));
      for (const [i, z] of [-1.02, -0.33].entries()) p.push(...shield(s * 1.27, RAM.eave - 0.47, z, 0.33, s, [RED, 0x2e2a28, BONE][(i + (s > 0 ? 1 : 0)) % 3]!, [BONE, RED, 0x2e2a28][(i + (s > 0 ? 1 : 0)) % 3]!));
    }
    // Along the ridge: a pole of stakes like a boar's back.
    p.push(box(0, RAM.ridge + 0.12, (RAM.z0 + RAM.z1) / 2, 0.26, 0.09, long + 0.3, DARK));
    for (let i = 0; i < 8; i++) p.push({ ...cone(0, RAM.ridge + 0.18, RAM.z0 + 0.15 + (i * (long - 0.3)) / 7, 0.06, 0.38 + (i % 2) * 0.14, BONE, 5) });
    // Skins either side of the mouth, a skull over it.
    for (const s of [-1, 1]) p.push(box(s * 0.78, 0.98, RAM.z1 + 0.13, 0.42, 0.72, 0.04, tone(HIDES[s > 0 ? 2 : 4]!, r)));
    p.push(...skull(0, RAM.ridge - 0.42, RAM.z1 + 0.16, 0.34));
    return p;
  },
  /** The log, as it hangs at rest: a bronze ram's head out in front. */
  ramLog: (): Part[] => {
    const y = RAM.log;
    const p: Part[] = [
      rod([0, y, -2.5], [0, y, 1.5], 0.23, PALE, 10),
      ...[-2.3, -1.7, -0.8, 0.1, 0.9].map((z) => rod([0, y, z - 0.07], [0, y, z + 0.07], 0.255, C.IRON, 10)),
      // Neck, brow, muzzle.
      rod([0, y, 1.15], [0, y + 0.02, 1.62], 0.31, shade(BRONZE, 0.8), 9),
      rod([0, y + 0.06, 1.55], [0, y - 0.06, 2.02], 0.24, BRONZE, 8), rod([0, y - 0.05, 1.98], [0, y - 0.1, 2.16], 0.17, shade(BRONZE, 1.25), 8),
      box(0, y + 0.2, 1.66, 0.34, 0.12, 0.3, shade(BRONZE, 1.15)),
    ];
    for (const s of [-1, 1]) {
      p.push(box(s * 0.2, y + 0.07, 1.84, 0.06, 0.07, 0.1, 0x1c1713));
      // A horn: back over the brow, down behind the cheek and round to the front.
      let last: V = [s * 0.17, y + 0.26, 1.62];
      for (let i = 1; i <= 8; i++) {
        const a = 1.25 + i * 0.62;
        const R = 0.3 - i * 0.018;
        const next: V = [s * (0.2 + i * 0.032), y + 0.02 + Math.sin(a) * R, 1.52 + Math.cos(a) * R];
        p.push(rod(last, next, 0.1 - i * 0.008, i % 2 ? BONE : shade(BONE, 0.78), 6));
        last = next;
      }
    }
    return p;
  },
  /** The skeleton: sloped corner posts, cross braces, floors, ladders at the open back, a wheel axle at each end. */
  twFrame: (): Part[] => {
    const p: Part[] = [];
    const T = TOWER;
    const mid = (T.front + T.back) / 2;
    for (const s of [-1, 1]) {
      p.push(box(s * T.foot, 0.4, mid - 0.05, 0.26, 0.28, T.front - T.back + 0.15, WOOD));
      // The posts lean in to the bridge's floor, then go straight up.
      for (const z of [T.front - 0.1, T.back + 0.1]) p.push(rod([s * T.foot, 0.6, z], [s * 1.1, T.floor, z], 0.1, DARK, 6), box(s * 1.1, T.floor - 0.05, z, 0.17, T.deck - T.floor, 0.17, DARK));
    }
    for (const z of [T.front - 0.1, T.back + 0.1]) for (const y of [0.46, T.floor - 0.16, T.deck - 0.16]) p.push(box(0, y, z, y < 1 ? T.foot * 2 : 2.2, 0.16, 0.15, WOOD));
    p.push(box(0, T.floor - 0.06, mid + 0.25, 2.1, 0.08, 2.0, PALE), box(0, 1.9, mid + 0.25, 2.3, 0.07, 2.0, PALE));
    for (const s of [-1, 1]) p.push(rod([s * 0.26 - 0.3, 0.5, T.back - 0.12], [s * 0.26 - 0.3, T.floor + 0.7, T.back + 0.3], 0.045, PALE, 5));
    for (let y = 0.8; y < T.floor + 0.4; y += 0.34) p.push(across(-0.3, y, T.back - 0.1 + (y - 0.5) * 0.115, 0.03, 0.52, C.LOG_END, 5));
    for (const z of TOWER_WHEELS) p.push(across(0, WHEEL, z, 0.09, 3.2, DARK, 6));
    return p;
  },
  /** The two lower storeys: planks, then hides over the lowest, with the bracing nailed over it all. */
  twLow: (): Part[] => {
    const r = rng(812);
    const T = TOWER;
    const p: Part[] = [];
    const lean = Math.atan2(T.foot - 1.1, T.floor - 0.6);
    /** How far out the sloped side is at a height. */
    const side = (y: number): number => T.foot + 0.12 - Math.tan(lean) * (y - 0.6);
    // The front is flat; its planks narrow with the sides.
    for (const [y0, y1] of [[0.55, 1.95], [1.95, T.floor]] as const) p.push(...boards(r, -side((y0 + y1) / 2), side((y0 + y1) / 2), y0, y1, T.front - 0.03, false, y0 > 1 ? PALE : WOOD, 0.1));
    for (let i = 0; i < 4; i++) p.push(box(-0.99 + i * 0.66 + (r() - 0.5) * 0.06, 0.62 + r() * 0.18, T.front + 0.02 + (i % 2) * 0.012, 0.68, 1.15 + r() * 0.2, 0.035, tone(HIDES[(i * 3 + 1) % HIDES.length]!, r)));
    for (const s of [-1, 1]) {
      const n = 9;
      for (let i = 0; i < n; i++) {
        const z = T.back + 0.05 + ((i + 0.5) * (T.front - T.back - 0.1)) / n;
        const y = (0.55 + T.floor) / 2;
        p.push(centred({ s: 'box', x: s * side(y), z, w: 0.06 + r() * 0.03, h: T.floor - 0.5 + r() * 0.08, d: 0.285, c: tone(i % 3 ? WOOD : PALE, r), rz: s * lean }, y));
      }
      // Skins on the lower half, ragged along the bottom.
      for (let i = 0; i < 4; i++) p.push(centred({ s: 'box', x: s * (side(1.15) + 0.07), z: T.back + 0.36 + i * 0.65, w: 0.035, h: 1.2 + r() * 0.35, d: 0.67, c: tone(HIDES[(i * 2 + (s > 0 ? 1 : 0)) % HIDES.length]!, r), rz: s * lean }, 1.2 + r() * 0.12));
      // A great cross of timbers over the upper storey, iron at its heart.
      const [x0, x1] = [side(1.85) + 0.09, side(T.floor - 0.1) + 0.09];
      p.push(rod([s * x0, 1.85, T.back + 0.2], [s * x1, T.floor - 0.1, T.front - 0.2], 0.075, DARK, 6), rod([s * x0, 1.85, T.front - 0.2], [s * x1, T.floor - 0.1, T.back + 0.2], 0.075, DARK, 6));
      p.push(box(s * (side(2.6) + 0.13), 2.5, (T.front + T.back) / 2, 0.07, 0.26, 0.26, C.IRON), box(s * (side(1.85) + 0.05), 1.76, (T.front + T.back) / 2, 0.12, 0.15, T.front - T.back + 0.1, DARK));
    }
    // Arrow slits in the front.
    for (const x of [-0.62, 0.62]) p.push(box(x, 2.45, T.front + 0.012, 0.13, 0.56, 0.03, 0x1c1713), box(x, 2.36, T.front + 0.03, 0.3, 0.08, 0.06, DARK));
    return p;
  },
  /** The top storey, open where the bridge is; over it the fighting deck, jettied out, hung with shields and banners. */
  twHigh: (): Part[] => {
    const r = rng(813);
    const T = TOWER;
    const mid = (T.front + T.back) / 2;
    const H = 1.52;
    const [z0, z1] = [T.back - 0.32, T.front + 0.05];
    const p: Part[] = [];
    for (const s of [-1, 1]) {
      p.push(...boards(r, Math.min(s * 0.78, s * T.half), Math.max(s * 0.78, s * T.half), T.floor, T.deck, T.front - 0.03, false, WOOD), ...boards(r, T.back + 0.05, T.front - 0.03, T.floor, T.deck, s * T.half, true, PALE));
      // Struts under the jetty, a long banner over each side.
      for (const z of [T.back + 0.2, mid, T.front - 0.25]) p.push(rod([s * T.half, T.deck - 0.75, z], [s * (H - 0.06), T.deck, z], 0.06, DARK, 5));
      p.push(...banner(s * (H + 0.075), T.deck + 0.5, mid, 1.0, 2.25, s));
      // Its corner posts stand up as sharpened stakes.
      for (const z of [z0 + 0.08, z1 - 0.08]) p.push(cyl(s * (H - 0.04), T.deck - 0.1, z, 0.09, 1.35, DARK, 6), cone(s * (H - 0.04), T.deck + 1.25, z, 0.09, 0.32, BONE, 6));
      // Two iron-bound posts for the bridge's ropes.
      p.push(box(s * 0.74, T.floor, T.front + 0.005, 0.13, T.deck - T.floor, 0.08, DARK));
    }
    p.push(box(0, T.deck - 0.24, T.front, 1.6, 0.24, 0.1, DARK), box(0, T.deck, (z0 + z1) / 2, H * 2, 0.1, z1 - z0, PALE), box(0, T.deck - 0.07, (z0 + z1) / 2, H * 2 + 0.08, 0.08, z1 - z0 + 0.03, DARK));
    // The parapet: planks to the waist, then a merlon of planks every other place.
    for (const z of [z0, z1 - 0.02]) for (let i = 0; i < 9; i++) p.push(box(-H + 0.17 + i * ((H * 2) / 9), T.deck + 0.08, z, 0.32, i % 2 ? 0.55 : 1.02 + r() * 0.08, 0.075, tone(i % 2 ? PALE : WOOD, r)));
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) p.push(box(s * H, T.deck + 0.08, z0 + 0.17 + (i * (z1 - z0)) / 9, 0.075, i % 2 ? 0.55 : 1.02 + r() * 0.08, 0.32, tone(i % 2 ? PALE : WOOD, r)));
    // Shields along the back and sides, a horned skull on red over the bridge.
    for (const s of [-1, 1]) for (const [i, z] of [z0 + 0.45, z1 - 0.45].entries()) p.push(...shield(s * (H + 0.05), T.deck + 0.42, z, 0.36, s, i ? 0x2e2a28 : BONE, i ? BONE : RED));
    p.push(box(0, T.deck + 0.02, T.front + 0.1, 1.15, 0.82, 0.03, RED), box(0, T.deck - 0.1, T.front + 0.1, 0.62, 0.14, 0.03, RED), ...skull(0, T.deck + 0.42, T.front + 0.15, 0.42));
    for (const s of [-1, 1]) p.push(rod([s * 0.16, T.deck + 0.58, T.front + 0.14], [s * 0.46, T.deck + 0.72, T.front + 0.16], 0.045, BONE, 5), rod([s * 0.46, T.deck + 0.72, T.front + 0.16], [s * 0.52, T.deck + 0.98, T.front + 0.16], 0.03, BONE, 5));
    p.push(...pennant(-1.2, T.deck, T.back - 0.1, 2.9), ...pennant(1.2, T.deck, T.back - 0.1, 2.4));
    return p;
  },
  /** The bridge from its hinge, along +z, its walking side up. */
  twBridge: (): Part[] => {
    const r = rng(814);
    const L = TOWER.bridge;
    return [
      ...Array.from({ length: 5 }, (_, i) => box(-0.58 + i * 0.29, -0.05, L / 2, 0.275, 0.07, L, tone(PALE, r))),
      ...[0.2, 0.68, L - 0.16].map((z) => box(0, 0.02, z, 1.46, 0.05, 0.08, C.IRON)),
      ...[-0.58, -0.2, 0.2, 0.58].map((x) => rod([x, 0, L - 0.08], [x, -0.14, L + 0.16], 0.04, C.IRON, 5)),
      // Its underside is its face while it's up: a red sun on the boards.
      box(0, -0.075, L * 0.5, 0.62, 0.03, 0.62, RED), box(0, -0.077, L * 0.5, 0.62, 0.03, 0.62, RED, Math.PI / 4), box(0, -0.09, L * 0.5, 0.26, 0.03, 0.26, BONE, Math.PI / 4),
    ];
  },
  /** The catapult's cart: two long beams on wheels, a spiked screen of hides before it, a crate of stones. */
  catCart: (): Part[] => {
    const r = rng(815);
    const p: Part[] = [];
    for (const s of [-1, 1]) {
      p.push(box(s * 0.76, 0.52, -0.2, 0.24, 0.26, 3.9, WOOD), rod([s * 0.76, 0.66, 1.7], [s * 0.76, 0.98, 2.1], 0.11, WOOD, 6));
      for (const z of [-1.9, -0.9, 0.4, 1.4]) p.push(box(s * 0.76, 0.5, z, 0.27, 0.3, 0.09, C.IRON));
    }
    for (const z of CAT_WHEELS) p.push(across(0, WHEEL, z, 0.09, 2.4, DARK, 6));
    for (const z of [-2.0, -0.85, 0.75, 1.55]) p.push(box(0, 0.55, z, 1.4, 0.18, 0.18, DARK));
    for (let i = 0; i < 5; i++) p.push(box(-0.54 + i * 0.27, 0.76, 1.12, 0.25, 0.05, 0.95, tone(PALE, r)));
    // Its stones.
    for (const s of [-1, 1]) p.push(box(s * 0.5, 0.8, 1.02, 0.06, 0.26, 0.72, WOOD), box(0, 0.8, 1.02 + s * 0.36, 1.0, 0.26, 0.06, WOOD));
    for (const [x, y, z] of [[-0.26, 0.8, 0.86], [0.22, 0.8, 0.84], [-0.02, 0.8, 1.2], [0.3, 0.82, 1.2], [0.0, 1.06, 1.0]] as const) p.push({ s: 'ico', x, y, z, w: 0.42, h: 0.38, d: 0.4, c: tone(C.ROCK, r), n: 1 });
    // The screen, leaning back, stakes through its top.
    for (let i = 0; i < 5; i++) p.push(centred({ s: 'box', x: -0.84 + i * 0.42, z: 1.72 + (i % 2) * 0.03, w: 0.45, h: 1.2 + r() * 0.15, d: 0.04, c: i === 2 ? RED : tone(HIDES[(i * 2) % HIDES.length]!, r), rx: -0.2 }, 1.18));
    for (let i = 0; i < 6; i++) p.push(rod([-0.95 + i * 0.38, 0.7, 1.75], [-0.95 + i * 0.38, 1.95 + (i % 2) * 0.16, 1.5], 0.045, DARK, 5), { ...cone(-0.95 + i * 0.38, 1.93 + (i % 2) * 0.16, 1.5, 0.05, 0.2, BONE, 5) });
    p.push(across(0, 1.68, 1.59, 0.05, 2.1, DARK, 5), ...skull(0, 1.32, 1.8, 0.32));
    return p;
  },
  /** What holds the arm: the twisted ropes it's sprung by, and the frame it strikes. */
  catBase: (): Part[] => {
    const p: Part[] = [];
    const A = CAT.axle;
    for (const s of [-1, 1]) {
      p.push(box(s * 0.76, 0.76, A.z, 0.25, 0.52, 0.8, DARK));
      // Iron washers, and the levers the ropes are tightened with.
      p.push(across(s * 0.92, A.y, A.z, 0.27, 0.07, C.IRON, 12), across(s * 0.98, A.y, A.z, 0.12, 0.08, BRONZE, 8));
      p.push(centred({ s: 'box', x: s * 0.99, z: A.z, w: 0.06, h: 0.82, d: 0.08, c: PALE, rx: 0.6 }, A.y));
      // The uprights and their stays, fore and aft.
      p.push(rod([s * 0.76, 0.74, 0.3], [s * 0.66, CAT.beam + 0.28, 0.36], 0.12, WOOD, 7), rod([s * 0.76, 0.74, 1.42], [s * 0.68, CAT.beam - 0.12, 0.42], 0.08, DARK, 6), rod([s * 0.76, 1.2, -0.45], [s * 0.7, CAT.beam - 0.5, 0.3], 0.07, DARK, 6));
      for (const y of [1.3, CAT.beam - 0.28]) p.push(rod([s * 0.72, y - 0.06, 0.33], [s * 0.72, y + 0.06, 0.335], 0.145, C.ROPE, 8));
      p.push(cone(s * 0.655, CAT.beam + 0.26, 0.36, 0.12, 0.3, BONE, 6));
    }
    // The ropes: a fat bundle, ridged where they twist.
    p.push(across(0, A.y, A.z, 0.2, 1.3, shade(C.ROPE, 0.75), 10));
    for (let i = 0; i < 8; i++) if (i !== 3 && i !== 4) p.push(across(-0.56 + i * 0.16, A.y, A.z, 0.235, 0.1, i % 2 ? C.ROPE : shade(C.ROPE, 0.88), 10));
    // The beam, with a fat roll of straw in leather for the arm to strike.
    p.push(across(0, CAT.beam, 0.42, 0.12, 1.75, WOOD, 7), across(0, CAT.beam, 0.27, 0.17, 0.72, 0x6d4a30, 10));
    for (const x of [-0.3, 0, 0.3]) p.push(across(x, CAT.beam, 0.27, 0.185, 0.06, C.ROPE, 10));
    return p;
  },
  /** The arm from its axle, along +z, its bowl up (+y): two spars bound together, a wooden bowl with an iron rim. */
  catArm: (): Part[] => {
    const L = CAT.arm;
    const p: Part[] = [rod([-0.05, 0, -0.3], [-0.03, 0, L - 0.2], 0.075, PALE, 6), rod([0.05, 0, -0.3], [0.03, 0, L - 0.2], 0.075, shade(PALE, 0.88), 6)];
    for (const z of [0.3, 0.75, 1.2, 1.62]) p.push(rod([0, 0, z - 0.07], [0, 0, z + 0.07], 0.125, z === 1.2 ? C.IRON : C.ROPE, 8));
    p.push(cyl(0, -0.04, L - 0.12, 0.17, 0.16, WOOD, 10, 1.55), cyl(0, 0.1, L - 0.12, 0.29, 0.05, C.IRON, 10));
    return p;
  },
  catDrum: (): Part[] => [across(0, 0, 0, 0.1, 1.7, PALE, 8), ...[-1, 1].flatMap((s) => [box(s * 0.98, -0.46, 0, 0.07, 0.92, 0.075, PALE), box(s * 0.99, -0.037, 0, 0.065, 0.075, 0.92, WOOD), across(s * 0.86, 0, 0, 0.13, 0.08, C.IRON, 8)])],
  trFrame: (): Part[] => {
    const p: Part[] = [];
    for (const s of [-1, 1]) p.push(box(s * 1.2, 0, -0.9, 0.3, 0.32, 7.6, WOOD), rod([s * 1.2, 0.3, -4.35], [s * 1.2, 1.15, -4.3], 0.11, DARK, 6));
    for (const z of [-4.5, -2.5, 0, 2.7]) p.push(box(0, 0.05, z, 2.9, 0.24, 0.26, DARK));
    // The trough the stone slides along.
    p.push(box(0, 0.3, -1.9, 0.7, 0.08, 4.2, PALE), ...[-1, 1].map((s) => box(s * 0.36, 0.34, -1.9, 0.07, 0.16, 4.2, WOOD)));
    // Pegs into the ground, spare stones beside it.
    for (const s of [-1, 1]) for (const z of [-3.4, 1.9]) p.push(rod([s * 1.48, -0.2, z], [s * 1.4, 0.55, z], 0.05, DARK, 5));
    for (const [x, z, k] of [[1.95, -2.6, 1], [2.3, -2.0, 0.9], [1.9, -1.7, 0.8], [2.08, -2.2, 0.85]] as const) p.push({ s: 'ico', x, y: k === 0.85 ? 0.38 : -0.04, z, w: 0.62 * k, h: 0.56 * k, d: 0.6 * k, c: shade(C.ROCK, 0.8 + k * 0.15), n: 1 });
    return p;
  },
  trTower: (): Part[] => {
    const p: Part[] = [];
    for (const s of [-1, 1]) {
      const top: V = [s * TR.half, TR.y + 0.12, 0];
      for (const z of [-2.4, 2.4]) p.push(rod([s * 1.2, 0.25, z], top, 0.13, WOOD, 7));
      p.push(rod([s * 1.2, 0.25, 0], top, 0.11, DARK, 6));
      // Two cross ties and a stay out to the side.
      for (const u of [0.32, 0.62]) p.push(rod([s * (1.2 - 0.25 * u), 0.25 + u * 4.87, -2.4 * (1 - u)], [s * (1.2 - 0.25 * u), 0.25 + u * 4.87, 2.4 * (1 - u)], 0.075, DARK, 6));
      p.push(rod([s * 2.2, 0.05, 0], [s * 1.06, 3.1, 0], 0.08, DARK, 6), box(s * 1.7, 0.02, 0, 1.2, 0.2, 0.22, DARK));
      p.push(box(s * TR.half, TR.y - 0.2, 0, 0.2, 0.42, 0.42, C.IRON));
    }
    p.push(across(0, TR.y, 0, 0.12, 2.3, C.IRON, 8));
    // 11c: dressed like their other engines: ropes round the joints, hides hung from the lower tie, shields on them, a pennant on each peak.
    const r = rng(821);
    for (const s of [-1, 1]) {
      for (const u of [0.32, 0.62]) for (const e of [-1, 1]) {
        const [x, y, z] = [s * (1.2 - 0.25 * u), 0.25 + u * 4.87, e * 2.4 * (1 - u)];
        p.push(rod([x, y - 0.12, z + e * 0.06], [x - s * 0.012, y + 0.12, z - e * 0.06], 0.175, C.ROPE, 7));
      }
      for (const [i, z] of [-1.22, -0.44, 0.42, 1.2].entries()) {
        const h = 0.8 + r() * 0.4;
        p.push(box(s * (1.2 + (i % 2) * 0.03), 1.9 - h, z, 0.045, h, 0.82, i === (s > 0 ? 2 : 1) ? RED : tone(HIDES[(i + (s > 0 ? 0 : 2)) % 5]!, r)));
      }
      p.push(...shield(s * 1.25, 1.45, -1.2 * s, 0.36, s, s > 0 ? BONE : 0x2a2522, s > 0 ? 0x2a2522 : RED));
      p.push(...pennant(s * TR.half, TR.y + 0.15, 0, 1.25));
    }
    p.push(...skull(0, 0.62, 2.86, 0.46));
    return p;
  },
  /** The arm on its axle, its long end along -z. */
  trArm: (): Part[] => [
    rod([0, 0, TR.short], [0, 0, -1.6], 0.2, PALE, 8), rod([0, 0, -1.5], [0, 0, -TR.long], 0.13, PALE, 7),
    ...[-3.4, -1.6, -0.5, 0.6, 1.5].map((z) => rod([0, 0, z - 0.09], [0, 0, z + 0.09], z < -1.7 ? 0.165 : 0.235, z === -0.5 || z === 0.6 ? C.IRON : C.ROPE, 8)),
    rod([0, 0, -TR.long], [0, 0.1, -TR.long - 0.18], 0.04, C.IRON, 5), across(0, 0, TR.short - 0.1, 0.07, 0.9, C.IRON, 6),
  ],
  /** The weight box hanging from the arm's short end (the origin). */
  trWeight: (): Part[] => {
    const r = rng(816);
    const p: Part[] = [box(0, -1.75, 0, 1.12, 1.25, 1.1, DARK)];
    for (const s of [-1, 1]) p.push(...boards(r, -0.56, 0.56, -1.75, -0.48, s * 0.57, false, WOOD, 0.03), ...boards(r, -0.55, 0.55, -1.75, -0.48, s * 0.58, true, WOOD, 0.03), rod([s * 0.42, -0.5, 0], [s * 0.36, 0, 0], 0.06, C.IRON, 6));
    for (const y of [-1.55, -0.8]) p.push(box(0, y, 0, 1.26, 0.1, 1.26, C.IRON));
    for (let i = 0; i < 6; i++) p.push({ s: 'ico', x: (r() - 0.5) * 0.7, y: -0.62, z: (r() - 0.5) * 0.7, w: 0.4, h: 0.32, d: 0.4, c: tone(C.ROCK, r), n: 1 });
    return p;
  },
  trDrum: (): Part[] => [across(0, 0, 0, 0.13, 2.5, PALE, 9), ...[-1, 1].flatMap((s) => [box(s * 1.42, -0.55, 0, 0.08, 1.1, 0.08, WOOD), box(s * 1.43, -0.04, 0, 0.075, 0.08, 1.1, WOOD)])],
  rope: (): Part[] => ENGINE_PARTS.rope().map((p) => ({ ...p, w: 0.06, d: 0.06 })),
  stone: (): Part[] => ENGINE_PARTS.stone().map((p) => ({ ...p })),
  /** A ladder from its foot straight up. */
  ladder: (): Part[] => {
    const p: Part[] = [];
    for (const s of [-1, 1]) p.push(rod([s * 0.27, -0.12, 0], [s * 0.23, LADDER_LONG, 0], 0.048, PALE, 6));
    for (let y = 0.22; y < LADDER_LONG - 0.1; y += 0.34) p.push(across(0, y, 0, 0.032, 0.58, C.LOG_END, 5));
    for (const s of [-1, 1]) p.push(rod([s * 0.23, LADDER_LONG - 0.05, 0], [s * 0.23, LADDER_LONG - 0.02, -0.24], 0.03, C.IRON, 5));
    return p;
  },
  /** Timber laid ready beside an engine that's being built. */
  pile: (): Part[] => {
    const r = rng(817);
    const p: Part[] = [];
    for (const [i, x] of [-0.48, -0.16, 0.16, 0.48, -0.32, 0, 0.32, -0.15, 0.16].entries()) p.push(rod([x, 0.15 + (i > 3 ? 0.26 : 0) + (i > 6 ? 0.26 : 0), -1.25 + r() * 0.2], [x, 0.15 + (i > 3 ? 0.26 : 0) + (i > 6 ? 0.26 : 0), 1.1 + r() * 0.3], 0.145, tone(C.LOG, r), 7));
    // A beam on trestles, half squared, with the chips under it.
    for (const z of [-0.8, 0.8]) for (const s of [-1, 1]) p.push(rod([1.25 + s * 0.3, 0, z], [1.25 - s * 0.08, 0.74, z], 0.045, DARK, 5));
    p.push(box(1.25, 0.66, 0, 0.22, 0.22, 2.4, PALE));
    for (let i = 0; i < 9; i++) p.push(box(0.9 + r() * 0.8, 0.005, (r() - 0.5) * 1.8, 0.16, 0.03, 0.09, C.LOG_END, r() * 3));
    return p;
  },
  /** What's left of an engine. */
  wreck: (): Part[] => {
    const r = rng(818);
    const p: Part[] = [];
    for (let i = 0; i < 13; i++) {
      const a = r() * Math.PI * 2;
      const [x, z] = [(r() - 0.5) * 1.6, (r() - 0.5) * 1.8];
      const l = 0.7 + r() * 0.8;
      p.push(rod([x - Math.cos(a) * l, 0.05 + r() * 0.15, z - Math.sin(a) * l], [x + Math.cos(a) * l, 0.15 + r() * 0.75, z + Math.sin(a) * l], 0.07 + r() * 0.05, tone(i % 3 ? WOOD : DARK, r), 6));
    }
    for (let i = 0; i < 4; i++) p.push(box((r() - 0.5) * 2.2, 0.03 + r() * 0.2, (r() - 0.5) * 2.2, 0.9, 0.05, 0.8, tone(HIDES[i]!, r), r() * 3));
    p.push(cyl(1.3, 0.02, 0.7, WHEEL, 0.13, WOOD, 14), rod([-1.15, 0.36, -0.9], [-1.02, 0.42, -0.9], WHEEL, WOOD, 14));
    return p;
  },
  tentA: (): Part[] => hideTent(2.3, 1.25, 0x7a6449, rng(819)),
  tentB: (): Part[] => hideTent(1.95, 1.05, 0x64503c, rng(820)),
  /** The chief's: striped hides over a ridge, its mouth toward +z, his flag beside it. */
  tentC: (): Part[] => {
    const p: Part[] = [];
    for (let i = 0; i < 6; i++) p.push(roof(0, 0, -1.15 + i * 0.46, 0.46, 2.15, 2.7, i % 2 ? HIDES[1] : RED, Math.PI / 2));
    p.push(roof(0, 0, 1.4, 0.04, 1.7, 1.7, 0x1c1713, Math.PI / 2));
    for (const s of [-1, 1]) for (const z of [-1.5, 1.5]) p.push(rod([s * 1.42, 0, z], [-s * 0.22, 2.6, z], 0.05, DARK, 5));
    p.push(rod([0, 2.17, -1.6], [0, 2.17, 1.6], 0.05, DARK, 5), ...pennant(1.75, 0, 1.2, 3.6));
    return p;
  },
  /** A lean-to of poles and skins, open to +z, furs on the ground under it. */
  tentD: (): Part[] => {
    const r = rng(821);
    const p: Part[] = [];
    for (const x of [-1.1, 0, 1.1]) p.push(rod([x, 0, 0.75], [x, 1.72, 0.7], 0.055, DARK, 5), rod([x, 1.72, 0.85], [x, 0.02, -1.15], 0.045, DARK, 5));
    p.push(across(0, 1.7, 0.7, 0.05, 2.6, DARK, 5));
    const a = Math.atan2(1.68, 1.9);
    for (let i = 0; i < 4; i++) p.push(centred({ s: 'box', x: -0.96 + i * 0.64, z: -0.16, w: 0.68, h: 0.045, d: 2.45 + r() * 0.25, c: tone(HIDES[(i * 2 + 1) % HIDES.length]!, r), rx: -a }, 0.93 + (i % 2) * 0.03));
    for (const [x, c] of [[-0.6, 0x6b4a34], [0.5, 0x8a7355]] as const) p.push(box(x, 0.01, 0.05, 0.75, 0.09, 1.3, c, x * 0.15), { s: 'ico', x, y: 0.05, z: -0.5, w: 0.5, h: 0.2, d: 0.3, c: BONE, n: 1 });
    return p;
  },
  /** A long war tent for a dozen men: pale canvas over a ridge, patched, its mouth toward +z. */
  tentE: (): Part[] => {
    const r = rng(822);
    const p: Part[] = [];
    for (let i = 0; i < 5; i++) p.push(roof(0, 0, -1.6 + i * 0.8, 0.79, 1.75 + (i % 2) * 0.03, 2.3, tone(i === 2 ? 0x8f7c5e : 0xa3906f, r), Math.PI / 2));
    p.push(roof(0, 0, 2.02, 0.04, 1.35, 1.35, 0x1c1713, Math.PI / 2));
    p.push(rod([0, 1.77, -2.25], [0, 1.77, 2.3], 0.045, DARK, 5));
    for (const z of [-2.1, 2.1]) p.push(rod([0, 0, z], [0, 2.05, z], 0.05, DARK, 5));
    // Guy ropes to pegs.
    for (const s of [-1, 1]) for (const z of [-1.4, 0, 1.4]) p.push(rod([s * 0.72, 0.68, z], [s * 1.62, 0.03, z], 0.014, C.ROPE, 4), cone(s * 1.62, 0, z, 0.04, 0.2, DARK, 4));
    return p;
  },
  /** A round felt tent: a low wall under a wide roof, a smoke hole, a red door to +z. */
  tentF: (): Part[] => {
    const p: Part[] = [cyl(0, 0, 0, 1.45, 1.15, 0x9a8766, 12, 0.97), cone(0, 1.1, 0, 1.6, 0.95, 0x6d5a42, 12), cyl(0, 1.86, 0, 0.24, 0.16, DARK, 8)];
    for (const y of [0.25, 0.8]) p.push(cyl(0, y, 0, 1.47, 0.07, y > 0.5 ? RED : C.ROPE, 12, 0.995));
    p.push(box(0, 0, 1.39, 0.78, 1.12, 0.1, DARK), box(0, 0, 1.43, 0.6, 1.0, 0.06, RED), box(0, 0.35, 1.465, 0.2, 0.2, 0.02, BONE, 0));
    for (let i = 0; i < 6; i++) p.push(rod([Math.cos(i * 1.05) * 1.56, 1.16, Math.sin(i * 1.05) * 1.56], [Math.cos(i * 1.05) * 0.22, 2.0, Math.sin(i * 1.05) * 0.22], 0.018, C.ROPE, 4));
    return p;
  },
  /** Spears and axes stood in a rack, shields leant on it. */
  rack: (): Part[] => {
    const p: Part[] = [];
    for (const s of [-1, 1]) p.push(rod([s * 0.95, 0, -0.28], [s * 0.95, 1.2, 0], 0.045, DARK, 5), rod([s * 0.95, 0, 0.28], [s * 0.95, 1.2, 0], 0.045, DARK, 5));
    p.push(across(0, 1.1, 0, 0.045, 2.15, PALE, 5));
    for (let i = 0; i < 6; i++) {
      const x = -0.75 + i * 0.3;
      p.push(rod([x, 0, -0.35], [x, 1.75 + (i % 3) * 0.12, 0.12], 0.024, PALE, 4));
      if (i % 2) p.push(box(x + 0.08, 1.52 + (i % 3) * 0.12, 0.09, 0.2, 0.24, 0.035, 0x8b9098));
      else p.push(cone(x, 1.72 + (i % 3) * 0.12, 0.12, 0.045, 0.28, 0x8b9098, 4));
    }
    for (const [x, c, d] of [[-0.55, RED, BONE], [0.5, 0x2e2a28, RED]] as const) p.push(...shield(x, 0.4, 0.36, 0.38, 0, c, d));
    return p;
  },
  /** Barrels, sacks and a crate under a skin. */
  stores: (): Part[] => {
    const p: Part[] = [];
    for (const [x, z] of [[-0.6, -0.3], [-0.05, -0.45], [-0.45, 0.28]] as const) p.push(cyl(x, 0, z, 0.27, 0.72, C.LOG, 10), cyl(x, 0.12, z, 0.285, 0.06, C.IRON, 10), cyl(x, 0.52, z, 0.285, 0.06, C.IRON, 10));
    p.push(box(0.68, 0, -0.35, 0.72, 0.55, 0.6, PALE, 0.2), box(0.68, 0.55, -0.35, 0.78, 0.05, 0.66, DARK, 0.2));
    for (const [x, y, z] of [[0.3, 0, 0.4], [0.82, 0, 0.42], [0.56, 0.26, 0.42]] as const) p.push({ s: 'ico', x, y, z, w: 0.56, h: 0.4, d: 0.44, c: 0xa08a62, n: 1 });
    return p;
  },
  /** A whole beast on a spit. */
  spit: (): Part[] => {
    const p: Part[] = [];
    for (let i = 0; i < 8; i++) p.push({ s: 'ico', x: Math.cos(i * 0.785) * 0.62, y: -0.05, z: Math.sin(i * 0.785) * 0.42, w: 0.28, h: 0.22, d: 0.26, c: shade(C.ROCK_D, 0.8 + (i % 3) * 0.12), n: 0 });
    p.push(cyl(0, 0, 0, 0.48, 0.05, 0x2a2420, 8), rod([-0.4, 0.08, 0.1], [0.4, 0.1, -0.1], 0.07, C.LOG, 5), rod([-0.35, 0.1, -0.14], [0.36, 0.08, 0.14], 0.07, 0x3a2a20, 5));
    for (let i = 0; i < 4; i++) p.push(cone(-0.24 + i * 0.16, 0.1, (i % 2) * 0.12 - 0.06, 0.11, 0.34 + (i % 2) * 0.12, i % 2 ? 0xffb040 : 0xe8641c, 5));
    for (const s of [-1, 1]) p.push(rod([s * 1.0, 0, -0.26], [s * 1.0, 1.2, 0.08], 0.04, DARK, 5), rod([s * 1.0, 0, 0.26], [s * 1.0, 1.2, -0.08], 0.04, DARK, 5));
    p.push(across(0, 1.02, 0, 0.028, 2.5, C.IRON, 5), { s: 'ico', x: 0, y: 0.78, z: 0, w: 1.0, h: 0.46, d: 0.44, c: 0x8a4a2c, n: 1 }, { s: 'ico', x: 0.55, y: 0.88, z: 0, w: 0.32, h: 0.26, d: 0.25, c: 0x7a3e24, n: 1 });
    for (const x of [-0.32, 0.32]) for (const z of [-0.1, 0.1]) p.push(rod([x, 0.9, z], [x * 1.25, 0.58, z * 1.4], 0.045, 0x7a3e24, 5));
    return p;
  },
  /** Skulls and feathers on a crossed pole. */
  totem: (): Part[] => {
    const p: Part[] = [cyl(0, 0, 0, 0.11, 3.0, DARK, 7), across(0, 2.3, 0, 0.055, 1.5, DARK, 5)];
    for (const y of [0.9, 1.5]) p.push(cyl(0, y, 0, 0.13, 0.12, RED, 7));
    p.push(...skull(0, 2.75, 0.12, 0.5));
    for (const s of [-1, 1]) p.push(rod([s * 0.18, 3.0, 0.08], [s * 0.52, 3.2, 0.05], 0.05, BONE, 5), rod([s * 0.52, 3.2, 0.05], [s * 0.58, 3.55, 0.05], 0.032, BONE, 5), ...skull(s * 0.62, 1.95, 0.05, 0.26), box(s * 0.36, 1.72, 0, 0.12, 0.52, 0.02, RED), box(s * 0.62, 1.5, 0, 0.05, 0.4, 0.02, BONE));
    for (let i = 0; i < 6; i++) p.push({ s: 'ico', x: Math.cos(i * 1.05) * 0.34, y: -0.05, z: Math.sin(i * 1.05) * 0.34, w: 0.34, h: 0.26, d: 0.3, c: shade(C.ROCK_D, 0.85 + (i % 3) * 0.1), n: 0 });
    return p;
  },
  /** Three metres of sharpened stakes, leaning out toward +z. */
  stakes: (): Part[] => {
    const r = rng(823);
    const p: Part[] = [across(0, 0.55, -0.05, 0.05, 3.0, DARK, 5)];
    for (let i = 0; i < 8; i++) {
      const x = -1.4 + i * 0.4 + (r() - 0.5) * 0.08;
      const h = 1.05 + r() * 0.35;
      p.push(rod([x, -0.1, -0.35], [x, h, 0.42], 0.07, tone(C.LOG, r), 6), rod([x, h - 0.02, 0.41], [x, h + 0.2, 0.55], 0.04, C.LOG_END, 5));
    }
    return p;
  },
  /** Two logs to sit on. */
  seats: (): Part[] => [rod([-0.8, 0.17, -0.45], [0.75, 0.17, -0.6], 0.18, C.LOG, 8), rod([-0.65, 0.17, 0.5], [0.8, 0.17, 0.42], 0.17, 0x6b482d, 8), { s: 'ico', x: 0.05, y: 0, z: -0.02, w: 0.34, h: 0.3, d: 0.34, c: 0x3a3b40, n: 1 }],
  /** The cart that brought it all, tipped on its shafts. */
  cart: (): Part[] => {
    const p: Part[] = [];
    const lean = 0.24;
    p.push(centred({ s: 'box', x: 0, z: 0, w: 1.3, h: 0.1, d: 2.1, c: PALE, rx: lean }, 0.72));
    for (const s of [-1, 1]) {
      p.push(centred({ s: 'box', x: s * 0.65, z: 0, w: 0.07, h: 0.42, d: 2.1, c: WOOD, rx: lean }, 0.95), rod([s * 0.5, 0.48, 1.0], [s * 0.42, 0.08, 2.5], 0.05, DARK, 5));
      p.push(across(s * 0.86, 0.55, 0, 0.55, 0.1, WOOD, 14), across(s * 0.92, 0.55, 0, 0.13, 0.12, C.IRON, 8), across(s * 0.86, 0.55, 0, 0.42, 0.115, 0x2f2218, 14));
      for (const a of [0, 1.05, 2.1]) p.push(centred({ s: 'box', x: s * 0.86, z: 0, w: 0.13, h: 1.0, d: 0.07, c: PALE, rx: a }, 0.55));
    }
    for (const [x, z] of [[-0.25, -0.5], [0.28, -0.2], [-0.1, 0.3]] as const) p.push({ s: 'ico', x, y: 0.78 - z * 0.24, z, w: 0.62, h: 0.42, d: 0.6, c: 0x9a8460, n: 1 });
    return p;
  },
  /** War banners on a tall pole. */
  standard: (): Part[] => [cyl(0, 0, 0, 0.055, 4.1, DARK, 6), across(0, 3.8, 0, 0.035, 1.05, DARK, 5), ...banner(0.03, 3.78, 0, 0.92, 1.7, 1).map((q) => ({ ...q, x: q.z, z: q.x, w: q.d, d: q.w })), ...skull(0, 4.05, 0.03, 0.26)],
} as const satisfies Record<string, () => Part[]>;
export type SiegePiece = keyof typeof SIEGE_PARTS;

/** A moment of an engine. */
export interface SiegeLook {
  engine: SiegeEngine;
  /** 1 once it's finished; below that how far it's built. */
  built: number;
  /** How far its wheels have turned (radians). */
  roll: number;
  /** The ram's log: metres back from where it hangs. */
  swing: number;
  /** The siege tower's bridge: 0 up, 1 down. */
  bridge: number;
  arm: ThrowLook;
}
/** draw: 1 pulled down, 0 thrown; after: seconds since it threw (Infinity: not lately, or being wound). */
export interface ThrowLook { draw: number; armed: boolean; winding: boolean; drum: number; swinging: boolean; after: number }
export const COCKED: ThrowLook = { draw: 1, armed: true, winding: false, drum: 0, swinging: false, after: Infinity };
export const siegeLook = (engine: SiegeEngine, o: Partial<SiegeLook> = {}): SiegeLook => ({ engine, built: 1, roll: 0, swing: 0, bridge: 0, arm: COCKED, ...o });

const smooth = (k: number): number => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
/** Ticks the arm takes to come up. */
const UP = { catapult: 6, trebuchet: 15 } as const;

/** A throwing arm by the sim's reload: it leaves its rest just before the stone does (`cd` 0), is wound back, and loaded. `thrown`: stones so far. */
export function throwLook(kind: 'catapult' | 'trebuchet', cd: number, reload: number, thrown: number, aiming: boolean): ThrowLook {
  if (!aiming) return COCKED;
  if (cd <= UP[kind]) {
    const k = 1 - Math.max(0, cd) / UP[kind];
    return { ...COCKED, draw: 1 - k ** 1.8, swinging: true };
  }
  if (thrown <= 0) return COCKED;
  const since = (reload - cd) / TICK_HZ;
  const k = (reload - cd) / reload;
  const w = smooth((k - 0.2) / 0.55);
  return { draw: w, armed: k > 0.86, winding: k > 0.2 && k <= 0.86, drum: -w * (kind === 'trebuchet' ? 30 : 14), swinging: false, after: since };
}

/** The ram's log for its `cd` ticks to the next blow of `every`: back slowly, then in; 0 as it strikes. */
export function ramSwing(cd: number, every: number): number {
  if (cd <= 0) return 0;
  const k = 1 - cd / every;
  return 0.95 * (k < 0.7 ? smooth(k / 0.7) : 1 - ((k - 0.7) / 0.3) ** 2);
}

const move = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z);
const rotX = (a: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationX(a);
const Z = new THREE.Vector3(0, 0, 1);
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** The metre of rope from a to b. */
function rope(a: THREE.Vector3, b: THREE.Vector3): THREE.Matrix4 {
  const d = b.clone().sub(a);
  const l = d.length();
  return new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(Z, d.divideScalar(l || 1)), v(1, 1, l));
}

/** Every piece of an engine and its place in the engine's own space. */
export function siegePieces(l: SiegeLook): { piece: SiegePiece; m: THREE.Matrix4 }[] {
  const out: { piece: SiegePiece; m: THREE.Matrix4 }[] = [];
  const put = (piece: SiegePiece, m = new THREE.Matrix4()): void => void out.push({ piece, m });
  const wheels = (x: number, zs: readonly number[]): void => { for (const z of zs) for (const s of [-1, 1]) put('wheel', move(s * x, WHEEL, z).multiply(rotX(l.roll))); };
  const b = l.built;
  const done = b >= 1;
  if (!done) put('pile', move(l.engine === 'trebuchet' ? 3.4 : 2.7, 0, -0.4));
  if (l.engine === 'ram') {
    put('ramFrame');
    if (b > 0.35) wheels(1.08, RAM_WHEELS);
    if (b > 0.6) put('ramLog', move(0, 0, -l.swing));
    if (done) put('ramRoof');
  } else if (l.engine === 'tower') {
    put('twFrame');
    wheels(1.72, TOWER_WHEELS);
    if (b > 0.4) put('twLow');
    if (b > 0.8) put('twHigh');
    // Up it closes its doorway; down it lies on the parapet, a touch below level.
    if (done) put('twBridge', move(0, TOWER.hinge, TOWER.front + 0.09).multiply(rotX(-Math.PI / 2 + l.bridge * (Math.PI / 2 + 0.07))));
  } else if (l.engine === 'catapult') {
    put('catCart');
    wheels(1.12, CAT_WHEELS);
    if (b > 0.3) put('catBase');
    if (b > 0.7) {
      const a = ((86 - 74 * l.arm.draw) * Math.PI) / 180 + bounce(l.arm.after);
      const arm = move(0, CAT.axle.y, CAT.axle.z).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(rotX(-a));
      put('catArm', arm);
      put('catDrum', move(0, CAT.drum.y, CAT.drum.z).multiply(rotX(l.arm.drum)));
      if (done && (l.arm.winding || l.arm.draw > 0.99)) put('rope', rope(v(0, CAT.drum.y + 0.08, CAT.drum.z), v(0, -0.1, 1.2).applyMatrix4(arm)));
      if (done && l.arm.armed) put('stone', arm.clone().multiply(move(0, 0.24, CAT.arm - 0.12)).multiply(new THREE.Matrix4().makeScale(STONE.catapult, STONE.catapult, STONE.catapult)));
    }
  } else {
    put('trFrame');
    if (b > 0.4) put('trTower');
    if (b > 0.75) {
      const t = l.arm.after;
      const rock = t < 8 && !l.arm.winding ? 0.2 * Math.exp(-t * 0.9) * Math.sin(t * 4.2) : 0;
      const a = TR.high + (TR.low - TR.high) * l.arm.draw + rock;
      const hub = move(0, TR.y, 0);
      put('trArm', hub.clone().multiply(rotX(a)));
      put('trDrum', move(0, TR.drum.y + 0.35, TR.drum.z).multiply(rotX(l.arm.drum)));
      // The box hangs plumb, a little behind its swing.
      if (done) put('trWeight', move(0, TR.y - Math.sin(a) * TR.short, Math.cos(a) * TR.short).multiply(rotX(l.arm.swinging ? 0.25 * (1 - l.arm.draw) : rock * 1.4)));
      const tip = v(0, TR.y + Math.sin(a) * TR.long, -Math.cos(a) * TR.long);
      if (done) {
        // The sling: lying forward in the trough, whipped round over the arm's end, then hanging from it.
        const f = l.arm.swinging ? -Math.PI + 1.5 * Math.PI * (1 - l.arm.draw) ** 1.25 : l.arm.armed ? -Math.PI : l.arm.winding || !Number.isFinite(t) ? -Math.PI / 2 : Math.PI / 2 + Math.PI * (1 - Math.exp(-t * 2.2));
        const reach = l.arm.winding ? Math.min(TR.sling, Math.max(0.6, tip.y - 0.5)) : TR.sling;
        const end = v(0, Math.max(0.55, tip.y + Math.sin(f) * reach), tip.z - Math.cos(f) * reach);
        for (const s of [-1, 1]) put('rope', rope(tip, v(s * 0.2, end.y, end.z)));
        if (l.arm.armed) put('stone', move(end.x, end.y + 0.1, end.z).multiply(new THREE.Matrix4().makeScale(STONE.trebuchet, STONE.trebuchet, STONE.trebuchet)));
        if (l.arm.winding || (l.arm.draw > 0.99 && !l.arm.swinging)) put('rope', rope(v(0, TR.drum.y + 0.42, TR.drum.z), tip));
      }
    }
  }
  return out;
}
/** The catapult's arm springs off its beam and settles. */
const bounce = (t: number): number => (t < 1.2 ? -0.2 * Math.abs(Math.sin(t * 8)) * (1 - t / 1.2) : 0);

/** How big an engine is on the ground (m round its middle), so men keep off it. */
export const ENGINE_ROOM: Record<SiegeEngine, number> = { ram: 1.5, tower: 1.75, catapult: 1.6, trebuchet: 2.4 };
