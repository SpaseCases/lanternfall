// What villagers haul goods in: the crate they carry and the handcart they pull, with what's in
// them (parts as data, like src/render/city/). Pure: the game (haul.ts), the asset viewer and the
// pictures without a browser (tools/people/things.ts) all build from here. In the villager's own
// space: +z ahead of them, the cart behind. The hands' places are in src/data/villagerHold.ts;
// tools/people/rig.ts closes the hands there, so the crate's outside and the shafts stay put.
import { CRATE, SHAFT } from '../data/villagerHold.ts';
import { ORES, type Ore, type Resource } from '../sim/config.ts';
import type { Part } from './props.ts';

/** What a load looks like. */
/** 9m: bier: a morgue's empty handcart; dead: the covered dead on it (they only ever go by cart). */
/** 9d: meat, fish and smoked food look like what they are. */
export type Goods = 'food' | 'wood' | 'stone' | 'metal' | 'bier' | 'dead' | 'meat' | 'fish' | 'smoked' | 'eggs' | 'milk' | 'hay' | 'wool' | 'cloth';
export const GOODS: readonly Goods[] = ['food', 'wood', 'stone', 'metal', 'bier', 'dead', 'meat', 'fish', 'smoked', 'eggs', 'milk', 'hay', 'wool', 'cloth'];
export const goodsOf = (r: Resource | null): Goods => (r === 'flax' ? 'hay' : r === 'cloth' || r === 'wood' || r === 'stone' || r === 'meat' || r === 'fish' || r === 'smoked' || r === 'eggs' || r === 'milk' || r === 'hay' || r === 'wool' ? r : ORES.includes(r as Ore) || r === 'iron' || r === 'steel' || r === 'weapons' || r === 'steelarms' || r === 'wares' || r === 'gold' ? 'metal' : 'food');

const OAK = 0x8a6740, OAK_L = 0x9b7850, OAK_D = 0x6b4c2e, DARK = 0x33241a, IRON = 0x44454b, SACK = 0xc8b48a, SACK_D = 0xb29a6c, TIE = 0x7a5c38;

/** A box or cylinder by its middle, tilted or not (props.ts puts a tilted part's middle at y + w / 2). */
const mid = (s: 'box' | 'cyl', x: number, y: number, z: number, w: number, h: number, d: number, c: number, o: Partial<Part> = {}): Part => ({
  s, x, z, w, h, d, c, ...o, y: y - (Math.abs(o.rx ?? 0) > 0.1 || Math.abs(o.rz ?? 0) > 0.1 ? w / 2 : h / 2),
});
const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, o?: Partial<Part>): Part => mid('box', x, y, z, w, h, d, c, o);
/** A log along z, its ends paler than its bark. */
const logZ = (x: number, y: number, z: number, r: number, l: number, c: number, n = 7): Part[] => [
  mid('cyl', x, y, z, r * 2, l, r * 2, c, { n, rx: Math.PI / 2 }), mid('cyl', x, y, z, r * 1.6, l + 0.012, r * 1.6, 0xc9a26b, { n, rx: Math.PI / 2 }),
];
const lump = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, ry = 0): Part => ({ s: 'ico', x, y, z, w, h, d, c, ry });
/** A full sack standing at y: a round body, drawn in and tied, with an ear of cloth over the tie. */
const sack = (x: number, y: number, z: number, r: number, c: number, ry = 0): Part[] => [
  { s: 'cyl', x, y, z, w: r * 2, h: r * 1.7, d: r * 1.7, c, n: 8, t: 0.86, ry },
  { s: 'cyl', x, y: y + r * 1.7, z, w: r * 1.72, h: r * 0.5, d: r * 1.46, c, n: 8, t: 0.3, ry },
  { s: 'cyl', x, y: y + r * 2.16, z, w: r * 0.56, h: r * 0.12, d: r * 0.56, c: TIE, n: 6, ry },
  { s: 'cyl', x, y: y + r * 2.24, z, w: r * 0.4, h: r * 0.34, d: r * 0.34, c, n: 6, t: 1.7, ry },
];

/** 29: a thief's sack over his right shoulder, its neck in his fist before him; and one set down on the grass, half fallen over. */
export function lootParts(): Part[] {
  const neck = { n: 7, rx: 1.2 };
  return [
    lump(-0.16, 0.86, -0.3, 0.5, 0.56, 0.42, SACK, 0.4), lump(-0.16, 0.76, -0.31, 0.44, 0.4, 0.4, SACK_D, 1.1),
    mid('cyl', -0.18, 1.45, -0.12, 0.2, 0.34, 0.17, SACK, neck),
    mid('cyl', -0.19, 1.5, 0.05, 0.09, 0.05, 0.09, TIE, neck),
    mid('cyl', -0.19, 1.5, 0.12, 0.14, 0.12, 0.12, SACK, neck),
  ];
}
export const sackParts = (): Part[] => [...sack(0, 0, 0, 0.27, SACK, 0.4), lump(0.4, 0, 0.14, 0.58, 0.4, 0.42, SACK_D, 0.7), mid('cyl', 0.62, 0.24, 0.32, 0.12, 0.2, 0.12, TIE, { n: 6, rx: 1.3, ry: 0.9 })];

/** 29: the rope round somebody tied up and crouching (the clip 'cower'): three turns about the bent back, a knot on it. */
export const coilParts = (): Part[] => [
  ...[0.17, 0.24, 0.31].map((l, i): Part => mid('cyl', 0, 0.42 + l * 0.5, -0.12 + l * 0.86, 0.35, 0.034, 0.3, i % 2 ? 0x9a7d50 : 0x86693f, { n: 10, rx: 1.05 + (i - 1) * 0.07 })),
  lump(0.03, 0.66, 0.0, 0.08, 0.08, 0.07, 0x86693f),
];

/** The crate: corner posts, two slats a side with a gap between them, open at the top. */
export function crateParts(): Part[] {
  const [x, y, z] = CRATE.at, [w, h, d] = CRATE.size, T = 0.018, P = 0.036;
  const p: Part[] = [box(x, y - 0.02, z, w - 0.045, h - 0.05, d - 0.045, DARK)];
  for (const s of [-1, 1] as const) for (const t of [-1, 1] as const) p.push(box(x + s * (w / 2 - T - P / 2), y, z + t * (d / 2 - T - P / 2), P, h, P, OAK_D));
  for (const [i, v] of [-1, 1].entries()) for (const s of [-1, 1] as const) {
    const hy = y + v * (h / 4 + 0.002), hh = h / 2 - 0.016;
    p.push(box(x, hy, z + s * (d / 2 - T / 2), w, hh, T, (i + (s > 0 ? 1 : 0)) % 2 ? OAK : OAK_L));
    p.push(box(x + s * (w / 2 - T / 2), hy, z, T, hh, d - T * 2, (i + (s > 0 ? 0 : 1)) % 2 ? OAK : OAK_L));
  }
  return p;
}

// ---- 9d: what the hunter and the fisher bring in
const RED = 0x9c4436, FAT = 0xd9b9a0, BONE = 0xe0d6bc, HIDE = 0xa9764a, SMOKED = 0x7a3a24;
/** A joint of meat lying along z: the flesh, a rim of fat, the bone's end. */
const joint = (x: number, y: number, z: number, k: number, c: number, ry = 0): Part[] => {
  const [s, o] = [Math.sin(ry), Math.cos(ry)];
  return [lump(x, y - 0.075 * k, z, 0.17 * k, 0.15 * k, 0.26 * k, c, ry), lump(x + s * 0.05 * k, y - 0.06 * k, z + o * 0.05 * k, 0.15 * k, 0.14 * k, 0.17 * k, c === SMOKED ? 0x935030 : FAT, ry), box(x - s * 0.16 * k, y, z - o * 0.16 * k, 0.035 * k, 0.035 * k, 0.1 * k, BONE, { ry })];
};
/** A fish lying along z, its tail out behind. */
const laid = (x: number, y: number, z: number, k: number, c: number, ry = 0): Part[] => {
  const [s, o] = [Math.sin(ry), Math.cos(ry)];
  return [lump(x, y - 0.04 * k, z, 0.09 * k, 0.085 * k, 0.32 * k, c, ry), lump(x, y - 0.045 * k, z, 0.08 * k, 0.05 * k, 0.3 * k, 0xd9d6c4, ry), box(x - s * 0.18 * k, y, z - o * 0.18 * k, 0.012 * k, 0.1 * k, 0.07 * k, 0x66756a, { ry })];
};
/** The hunter's own load, on his back: the deer's quarters rolled in its hide and roped, a hoof or two sticking out. */
export function packParts(): Part[] {
  const [y, z] = [1.2, -0.27], p: Part[] = [mid('cyl', 0, y, z, 0.32, 0.6, 0.29, HIDE, { n: 9, rz: Math.PI / 2 })];
  for (const s of [-1, 1]) p.push(mid('cyl', s * 0.302, y, z, 0.25, 0.03, 0.22, RED, { n: 9, rz: Math.PI / 2 }), mid('cyl', s * 0.17, y, z, 0.345, 0.03, 0.315, TIE, { n: 9, rz: Math.PI / 2 }), box(s * 0.36, y + 0.05, z - 0.03, 0.17, 0.035, 0.035, 0x8a6a48), box(s * 0.45, y + 0.05, z - 0.03, 0.045, 0.04, 0.04, 0x2c2622));
  for (const s of [-1, 1]) p.push(box(s * 0.13, y + 0.17, z + 0.14, 0.03, 0.03, 0.24, TIE));
  return p;
}
/** His bow and quiver, slung on his back. */
export function bowParts(): Part[] {
  const p: Part[] = [], z = -0.165;
  // The stave in five straight lengths, leaning over the back, and its string.
  const at = (v: number, o: number): [number, number] => [0.36 * v + o * 0.93, 1.18 + 0.68 * v - o * 0.36];
  const seg = (a: [number, number], b: [number, number], t: number, c: number): Part => mid('box', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, t, Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.01, t, c, { rz: Math.atan2(-(b[0] - a[0]), b[1] - a[1]) });
  const bend = [[-0.9, 0], [-0.5, 0.11], [-0.12, 0.15], [0.12, 0.15], [0.5, 0.11], [0.9, 0]].map(([v, o]) => at(v!, o!));
  for (let i = 0; i + 1 < bend.length; i++) p.push(seg(bend[i]!, bend[i + 1]!, i === 2 ? 0.034 : 0.026, i === 2 ? DARK : OAK));
  p.push(seg(bend[0]!, bend[5]!, 0.008, 0xd8cba6));
  p.push(mid('cyl', -0.1, 1.2, -0.2, 0.1, 0.44, 0.1, 0x6b4a2e, { n: 7, rz: -0.35 }));
  for (const o of [-0.025, 0.005, 0.03]) p.push(mid('box', -0.005 + o, 1.47 + o * 0.4, -0.2 + o * 0.6, 0.02, 0.14, 0.02, 0xd9d2c2, { rz: -0.35 }));
  return p;
}

// ---- 9p-b: what the keepers bring in
const EGG = 0xe9d2b0, STRAW = 0xd8bd6a, FLEECE = 0xe4dcc8, MILK = 0xf4f0e4;
/** A lidless wooden pail of milk standing at y. */
const pail = (x: number, y: number, z: number, r: number, h: number): Part[] => [
  { s: 'cyl', x, y, z, w: r * 1.7, h, d: r * 1.7, c: OAK_L, n: 9, t: 1.18 }, { s: 'cyl', x, y: y + h * 0.72, z, w: r * 2.06, h: h * 0.1, d: r * 2.06, c: IRON, n: 9 }, { s: 'cyl', x, y: y + h - 0.004, z, w: r * 1.7, h: 0.012, d: r * 1.7, c: MILK, n: 9 },
];

/** What shows over the crate's rim. */
export function crateGoods(g: Goods): Part[] {
  const [x, y, z] = CRATE.at, top = y + CRATE.size[1] / 2;
  if (g === 'wood') return [-0.115, 0, 0.115].flatMap((o, i) => logAcross(x, top - 0.02 + (i === 1 ? 0.03 : 0), z + o * 0.8, 0.052, 0.34, i % 2 ? 0x5d4530 : 0x6b5138));
  if (g === 'stone') return [
    box(x - 0.085, top - 0.02, z - 0.02, 0.17, 0.11, 0.2, 0x9a968c, { ry: 0.12 }), box(x + 0.095, top - 0.03, z + 0.03, 0.15, 0.1, 0.18, 0x88857e, { ry: -0.2 }),
  ];
  if (g === 'metal') return [
    lump(x - 0.1, top - 0.09, z - 0.03, 0.19, 0.15, 0.2, 0x5a4a44), lump(x + 0.09, top - 0.09, z + 0.04, 0.2, 0.17, 0.18, 0x6e4a38, 0.8), lump(x + 0.02, top - 0.07, z - 0.07, 0.15, 0.13, 0.14, 0x7d5a44, 2),
  ];
  if (g === 'meat' || g === 'smoked') { const c = g === 'meat' ? RED : SMOKED; return [...joint(x - 0.1, top + 0.01, z, 0.95, c, 0.2), ...joint(x + 0.09, top + 0.01, z + 0.01, 0.95, c, -0.3)]; }
  if (g === 'fish') return [-0.13, -0.045, 0.04, 0.125].flatMap((o, i) => laid(x + o, top + 0.01 + (i % 2) * 0.02, z + 0.02, 0.92, i % 2 ? 0x7f8f86 : 0x8c8450, (i - 1.5) * 0.12));
  if (g === 'eggs') return [lump(x, top - 0.085, z, 0.42, 0.13, 0.32, STRAW), ...[[-0.12, 0.05], [-0.05, -0.07], [0.03, 0.06], [0.11, -0.03], [-0.13, -0.05], [0.14, 0.08]].map(([a, b], i) => lump(x + a!, top - 0.01, z + b!, 0.068, 0.085, 0.068, i % 2 ? EGG : 0xf3e8d6, i))];
  if (g === 'milk') return [-0.105, 0.105].flatMap((o) => pail(x + o, top - 0.12, z, 0.085, 0.2));
  if (g === 'hay') return [lump(x, top - 0.07, z, 0.46, 0.3, 0.36, STRAW), lump(x - 0.08, top + 0.03, z + 0.03, 0.3, 0.2, 0.28, 0xc9ab57, 1), box(x + 0.02, top + 0.1, z, 0.03, 0.24, 0.34, TIE)];
  if (g === 'cloth') return [[-0.1, 0, 0xa63a2c], [0.1, 0, 0x3d5f8c], [0, 0.13, 0xcf9a35]].map(([a, b, c]) => box(x + a!, top - 0.06 + b!, z, 0.18, 0.14, 0.32, c!)); // 9f: bolts
  if (g === 'wool') return [[-0.1, -0.03, 0.24], [0.09, 0.03, 0.25], [0, -0.02, 0.22]].map(([a, b, w], i) => lump(x + a!, top - 0.06 + (i === 2 ? 0.09 : 0), z + b!, w!, w! * 0.8, w!, i === 1 ? 0xd2c8b0 : FLEECE, i));
  // Bread and roots.
  return [
    lump(x - 0.1, top - 0.075, z - 0.04, 0.2, 0.12, 0.17, 0xb87f42, 0.4), lump(x + 0.09, top - 0.07, z - 0.06, 0.18, 0.12, 0.15, 0xc48e4e, 1.3), lump(x - 0.03, top - 0.075, z + 0.075, 0.2, 0.12, 0.13, 0xa87038, 0.1),
    lump(x + 0.12, top - 0.07, z + 0.07, 0.1, 0.11, 0.1, 0x8d9a4a), lump(x + 0.01, top - 0.035, z - 0.01, 0.13, 0.1, 0.12, 0xc99a58, 0.9),
  ];
}
const logAcross = (x: number, y: number, z: number, r: number, l: number, c: number): Part[] => [
  mid('cyl', x, y, z, r * 2, l, r * 2, c, { n: 7, rz: Math.PI / 2 }), mid('cyl', x, y, z, r * 1.6, l + 0.01, r * 1.6, 0xc9a26b, { n: 7, rz: Math.PI / 2 }),
];

/** The cart's wheels: their middle and size. */
export const WHEEL = { x: 0.535, y: 0.41, z: -1.25, r: 0.41 } as const;
/** A cart on the move: where its axle's middle was last, and how far its wheels have turned (radians). */
export interface Rolling { x: number; z: number; roll: number }
/** Turns a cart's wheels by the ground its axle covered the way it points, so they never slip: the one pulling it (`size` tall) now stands at x, z facing `yaw`. */
export function rollOn(r: Rolling | undefined, x: number, z: number, yaw: number, size: number): Rolling {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), ax = x + fx * WHEEL.z * size, az = z + fz * WHEEL.z * size;
  if (!r) return { x: ax, z: az, roll: 0 };
  r.roll += ((ax - r.x) * fx + (az - r.z) * fz) / (WHEEL.r * size);
  r.x = ax;
  r.z = az;
  return r;
}
const BED = { top: 0.6, x: 0.43, back: -1.8, front: -0.72 } as const;

/** One wheel standing round the origin, its axle along x: twelve felloes, six spokes, a hub: it looks the same every sixth of a turn. `roll` turns it. */
export function wheelParts(roll = 0): Part[] {
  const p: Part[] = [], N = 12, R = WHEEL.r, F = 0.075;
  for (let i = 0; i < N; i++) {
    const a = roll + (i / N) * Math.PI * 2, r = R - F / 2;
    p.push(turned(0, Math.cos(a) * r, Math.sin(a) * r, 0.055, F, 2 * R * Math.tan(Math.PI / N) * 1.02, i % 2 ? 0x5d4229 : 0x664a30, a));
  }
  for (let i = 0; i < 3; i++) p.push(turned(0, 0, 0, 0.036, 2 * (R - F * 0.7), 0.05, 0x7a5a3a, roll + (i / 3) * Math.PI + 0.16));
  p.push(mid('cyl', 0, 0, 0, 0.15, 0.13, 0.15, OAK_D, { n: 8, rz: Math.PI / 2 }), mid('cyl', 0, 0, 0, 0.075, 0.155, 0.075, IRON, { n: 6, rz: Math.PI / 2 }));
  return p;
}
/** A box turned about x by any angle, kept off the untilted case (props.ts treats that apart). */
const turned = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, a: number): Part => {
  let r = a % Math.PI;
  if (Math.abs(r) <= 0.1) r += Math.PI;
  return box(x, y, z, w, h, d, c, { rx: r });
};

/** The handcart without its wheels: axle, rails, plank bed, slatted sides on stakes, shafts to the hands. */
export function cartParts(): Part[] {
  const p: Part[] = [], len = BED.front - BED.back, zm = (BED.front + BED.back) / 2;
  p.push(box(0, WHEEL.y, WHEEL.z, 0.98, 0.07, 0.08, IRON));
  for (const s of [-1, 1] as const) {
    p.push(box(s * 0.33, WHEEL.y + 0.065, WHEEL.z, 0.09, 0.07, 0.2, OAK_D), box(s * 0.33, 0.52, zm, 0.07, 0.08, len, OAK_D));
    // Stakes, and two boards a side let in behind them.
    for (const z of [BED.back + 0.06, zm, BED.front - 0.06]) p.push(box(s * (BED.x + 0.018), 0.725, z, 0.036, 0.4, 0.06, OAK_D));
    for (const [i, y] of [0.69, 0.83].entries()) p.push(box(s * (BED.x - 0.015), y, zm, 0.03, 0.115, len, i ? OAK_L : OAK));
    p.push(box(s * SHAFT.x, SHAFT.y - 0.35 * SHAFT.slope, SHAFT.z - 0.35, 0.05, 0.05, 1.04, 0x7f5c38, { rx: -Math.atan(SHAFT.slope) }));
    p.push(box(s * SHAFT.x, 0.625, BED.front + 0.015, 0.075, 0.1, 0.05, IRON));
  }
  for (let i = 0; i < 5; i++) p.push(box(-0.336 + i * 0.168, BED.top - 0.02, zm, 0.158, 0.04, len + (i % 2 ? 0.03 : 0), [OAK, OAK_L, 0x7e5c39][i % 3]!));
  for (const [i, y] of [0.69, 0.83].entries()) p.push(box(0, y, BED.back - 0.012, 0.8, 0.115, 0.03, i ? OAK : OAK_L));
  p.push(box(0, 0.76, BED.front + 0.012, 0.8, 0.13, 0.03, OAK));
  p.push(box(0, SHAFT.y - 0.52 * SHAFT.slope, SHAFT.z - 0.52, 0.7, 0.045, 0.045, OAK_D)); // ties the shafts, ahead of the bed
  return p;
}

/** What's on the cart. */
export function cartGoods(g: Goods): Part[] {
  const y = BED.top, z = WHEEL.z;
  const LINEN = 0xcfc6b0, FOLD = 0xb3a990;
  // A folded cloth and a spade on the bare boards.
  if (g === 'bier') return [box(-0.2, y + 0.05, -1.55, 0.36, 0.1, 0.4, LINEN), box(-0.19, y + 0.12, -1.56, 0.32, 0.05, 0.35, FOLD), box(0.22, y + 0.03, -1.3, 0.045, 0.045, 0.95, OAK_L), box(0.22, y + 0.03, -1.72, 0.18, 0.03, 0.24, IRON)];
  if (g === 'dead') {
    // Two and two under linen, tied at the ankles and the chest, their feet out past the tailboard.
    const p: Part[] = [];
    for (const [i, [x, up]] of ([[-0.2, 0], [0.2, 0], [-0.17, 0.27], [0.19, 0.27]] as const).entries()) {
      const zz = z - 0.12 - (i % 2) * 0.07, c = i % 2 ? 0xc5bba4 : LINEN;
      p.push(lump(x, y + 0.24 + up, zz + 0.62, 0.25, 0.23, 0.29, c), lump(x, y + 0.22 + up, zz + 0.22, 0.4, 0.29, 0.86, c, i * 0.1), lump(x, y + 0.23 + up, zz - 0.38, 0.32, 0.25, 0.9, c), lump(x, y + 0.23 + up, zz - 0.82, 0.24, 0.27, 0.26, c));
      for (const o of [0.32, -0.62]) p.push(box(x, y + 0.36 + up, zz + o, o > 0 ? 0.385 : 0.25, o > 0 ? 0.265 : 0.215, 0.035, TIE));
    }
    return p;
  }
  if (g === 'wood') {
    const p: Part[] = [], bark = [0x5d4530, 0x6b5138, 0x4f3b2a];
    for (const [i, x] of [-0.27, 0, 0.27].entries()) p.push(...logZ(x, y + 0.13, z + (i - 1) * 0.03, 0.13, 1.0, bark[i]!));
    for (const [i, x] of [-0.135, 0.14].entries()) p.push(...logZ(x, y + 0.35, z + 0.03 - i * 0.06, 0.125, 0.98, bark[2 - i]!));
    p.push(...logZ(0, y + 0.555, z, 0.11, 0.94, bark[1]!));
    return p;
  }
  if (g === 'stone') return [
    box(-0.2, y + 0.14, -1.55, 0.36, 0.28, 0.38, 0x9a968c), box(0.2, y + 0.12, -1.53, 0.34, 0.24, 0.42, 0x88857e, { ry: 0.05 }), box(-0.19, y + 0.12, -1.07, 0.38, 0.24, 0.44, 0x8f8b83, { ry: -0.04 }),
    box(0.21, y + 0.15, -1.06, 0.32, 0.3, 0.4, 0xa6a298), box(-0.02, y + 0.41, -1.4, 0.42, 0.24, 0.34, 0x9f9b91, { ry: 0.3 }), lump(0.12, y + 0.27, -1.0, 0.26, 0.2, 0.24, 0x7c7972, 0.5),
  ];
  if (g === 'metal') return [
    box(0, y + 0.1, z, 0.74, 0.2, 0.94, 0x4a3d38),
    ...([[-0.2, -1.52, 0.38, 0x5a4a44], [0.18, -1.5, 0.4, 0x6e4a38], [-0.17, -1.12, 0.42, 0x7d5a44], [0.19, -1.04, 0.38, 0x554640], [0, -1.3, 0.42, 0x6a5148], [0.02, -0.98, 0.3, 0x86624a]] as const).map(([x, zz, r, c], i) => lump(x, y + 0.1 + (i === 4 ? 0.12 : 0), zz, r, r * 0.75, r, c, i * 1.1)),
  ];
  if (g === 'meat' || g === 'smoked') {
    const c = g === 'meat' ? RED : SMOKED;
    return [box(0, y + 0.05, z, 0.74, 0.1, 0.94, 0xc9bd9c), ...([[-0.2, -1.52, 0.3], [0.17, -1.5, -0.4], [-0.18, -1.08, 0.2], [0.2, -1.06, -0.1]] as const).flatMap(([x, zz, ry]) => joint(x, y + 0.2, zz, 1.45, c, ry)), ...joint(0, y + 0.36, -1.28, 1.4, c, 1.2)];
  }
  if (g === 'fish') return [box(0, y + 0.06, z, 0.74, 0.12, 0.94, OAK_D), ...[0, 1].flatMap((r) => [-0.28, -0.14, 0, 0.14, 0.28].flatMap((x, i) => laid(x, y + 0.16, -1.52 + r * 0.46, 1.3, (i + r) % 2 ? 0x7f8f86 : 0x8c8450, (i - 2) * 0.06))), ...[-0.18, 0, 0.18].flatMap((x, i) => laid(x, y + 0.25, -1.28, 1.3, i % 2 ? 0x8c8450 : 0x7f8f86, 0.2 - i * 0.2))];
  if (g === 'eggs') return [[-0.2, -1.52], [0.2, -1.5], [0, -1.08]].flatMap(([x, zz], i): Part[] => [
    { s: 'cyl', x: x!, y, z: zz!, w: 0.32, h: 0.2, d: 0.32, c: 0x9b7a48, n: 9, t: 1.16 }, lump(x!, y + 0.12, zz!, 0.33, 0.14, 0.33, STRAW),
    ...[[-0.07, 0.03], [0.05, 0.07], [0.02, -0.07], [0.09, -0.01]].map(([a, b], k) => lump(x! + a!, y + 0.21, zz! + b!, 0.07, 0.09, 0.07, (i + k) % 2 ? EGG : 0xf3e8d6, k)),
  ]);
  if (g === 'milk') return [[-0.2, -1.54], [0.2, -1.52], [-0.19, -1.1], [0.21, -1.08]].flatMap(([x, zz]) => pail(x!, y, zz!, 0.155, 0.36));
  if (g === 'hay') return [lump(0, y - 0.04, z, 0.82, 0.62, 1.06, STRAW), lump(-0.1, y + 0.2, -1.42, 0.62, 0.5, 0.66, 0xc9ab57, 0.6), lump(0.1, y + 0.22, -1.08, 0.6, 0.46, 0.6, 0xe0c878, 1.4), box(0, y + 0.42, -1.27, 0.05, 0.5, 0.9, TIE)];
  if (g === 'cloth') return [[-0.2, 0, 0xa63a2c], [0.2, 0, 0x3d5f8c], [0, 0.22, 0xcf9a35]].map(([x, up, c]) => box(x!, y - 0.02 + up!, -1.3, 0.36, 0.24, 0.8, c!)); // 9f
  if (g === 'wool') return [[-0.2, -1.52, 0], [0.2, -1.5, 0], [-0.19, -1.08, 0], [0.2, -1.07, 0], [0, -1.3, 0.24]].map(([x, zz, up], i) => lump(x!, y - 0.02 + up!, zz!, 0.44, 0.36, 0.48, i % 2 ? 0xd2c8b0 : FLEECE, i * 1.3));
  return [
    ...sack(-0.2, y, -1.56, 0.19, SACK, 0.2), ...sack(0.2, y, -1.54, 0.19, SACK_D, -0.3), ...sack(-0.2, y, -1.15, 0.185, SACK_D, 0.5), ...sack(0.01, y + 0.36, -1.36, 0.16, SACK, 0.9),
    // A basket of roots and greens at the front.
    { s: 'cyl', x: 0.2, y, z: -1.08, w: 0.34, h: 0.24, d: 0.34, c: 0x9b7a48, n: 9, t: 1.12 }, { s: 'cyl', x: 0.2, y: y + 0.225, z: -1.08, w: 0.4, h: 0.035, d: 0.4, c: 0x7f6238, n: 9 },
    lump(0.13, y + 0.2, -1.12, 0.16, 0.14, 0.16, 0xc0603a), lump(0.27, y + 0.2, -1.13, 0.15, 0.13, 0.15, 0x7d9a42, 1), lump(0.2, y + 0.21, -1.0, 0.17, 0.14, 0.15, 0xc97b3c, 2),
  ];
}

/** The hearth's still part: a ring of stones on scorched ground, burning logs, a pot on a tripod. */
export function hearthParts(): Part[] {
  const p: Part[] = [mid('cyl', 0, 0.012, 0, 1.5, 0.024, 1.5, 0x4a3f34, { n: 12 }), mid('cyl', 0, 0.03, 0, 0.72, 0.03, 0.72, 0x241d19, { n: 10 })];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, k = 0.85 + 0.3 * ((i * 7) % 5) / 4;
    p.push(lump(Math.sin(a) * 0.45, -0.03, Math.cos(a) * 0.45, 0.26 * k, 0.24 * k, 0.21, [0x8a857b, 0x77736b, 0x9a958a][i % 3]!, a));
  }
  for (const [a, y] of [[0.3, 0.09], [1.35, 0.13], [2.4, 0.17]] as const) p.push(mid('cyl', 0, y, 0, 0.1, 0.62, 0.1, 0x3b271a, { n: 6, rz: Math.PI / 2, ry: a }));
  // Three poles meet over the fire; the pot hangs from them on a chain.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.55, r = 0.62, h = 1.34, tilt = Math.atan2(r, h);
    p.push(mid('cyl', (Math.sin(a) * r) / 2, h / 2, (Math.cos(a) * r) / 2, 0.045, Math.hypot(r, h) + 0.16, 0.045, OAK_D, { n: 5, rx: -tilt, ry: a }));
  }
  p.push(mid('cyl', 0, 1.02, 0, 0.018, 0.5, 0.018, IRON, { n: 4 }), mid('cyl', 0, 0.66, 0, 0.36, 0.24, 0.36, 0x2b2b30, { n: 9, t: 0.86 }), mid('cyl', 0, 0.79, 0, 0.35, 0.035, 0.35, 0x3a3b40, { n: 9 }), mid('cyl', 0, 0.805, 0, 0.28, 0.02, 0.28, 0x8f6a3a, { n: 9 }));
  return p;
}
/** Its flame, from the ground up. */
export function hearthFlame(): Part[] {
  const f = (x: number, z: number, w: number, h: number, c: number, n = 5): Part => ({ s: 'cone', x, y: 0, z, w, h, d: w, c, n });
  return [f(0, 0, 0.4, 0.4, 0xff6a1a, 6), f(0.1, -0.07, 0.24, 0.46, 0xff8f2a), f(-0.09, 0.08, 0.22, 0.34, 0xffb040), f(0.02, 0.05, 0.16, 0.3, 0xffd860)];
}
