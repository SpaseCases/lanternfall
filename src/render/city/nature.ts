// Trees and the wild (M3b): fuller pines from tiered cones, oaks from blob crowns on a
// branching trunk, and stumps. Crowns are near-white vertex colours so the material's colour
// tints them by season; trunks keep their own colours. All parts-as-data (src/render/props.ts).

import type { Part } from '../props.ts';
import { barkMarks, blossoms, clump, fronds, grassBlades, LEAF, limb, needles, pebbleBed, reedBed, skirt, skirtSnow, sprays, type Clump, type Shade, type Tier } from './foliage.ts';
import { blob, box, C, cone, cyl, log, rng, shade } from './kit.ts';

// Nature look (Dec 2026; owner: "make the trees more detailed", "not clipping is a primary
// priority"). A tree is drawn in layers that share one shape, so nothing jumps as the camera nears:
// crown and trunk (near), a fine layer of leaf sprays and bark marks on top (close, `*Fine`),
// bare twigs where a broadleaf has no leaves (`*Twigs`), and one light mesh far away.

/** Pine tiers, low and wide to the top, each a little off-centre, and the seed its boughs come from. */
const PINE: [Tier, number][] = (
  [
    [1.12, 1.26, 1.25, 11, 0.2],
    [1.6, 1.12, 1.25, 10, 0.2],
    [2.1, 0.96, 1.2, 9, 0.18],
    [2.6, 0.79, 1.1, 7, 0.16],
    [3.1, 0.58, 1.0, 5, 0.12],
    [3.55, 0.35, 0.95, 5, 0.06],
  ] as const
).map(([y, r, h, n, droop], i) => [{ y, r, h, n, droop, turn: i * 1.9, x: [0.05, -0.05, 0.04, -0.04, 0.02, 0][i]!, z: [-0.03, 0.04, 0.05, -0.04, 0.02, 0][i]! }, 40 + i]);

/** Spruce tiers: taller, slimmer, closer, down to the ground, with hanging boughs. */
const SPRUCE: [Tier, number][] = Array.from({ length: 8 }, (_, i) => {
  const t = i / 7;
  return [{ y: 0.5 + t * 3.85, r: 1.06 - t * 0.8, h: 1.15 - t * 0.3, n: i < 3 ? 10 : i < 5 ? 8 : i < 7 ? 6 : 5, droop: 0.3 - t * 0.22, turn: i * 2.3 }, 60 + i];
});

const skirts = (tiers: [Tier, number][]): Part[] => tiers.map(([t, seed], i) => skirt(t, seed, 0.82 + (i / tiers.length) * 0.1, 0.98 + (i / tiers.length) * 0.1));

export function pineCrown(): Part[] {
  return skirts(PINE);
}

/** Close up: needle sprays at the bough ends, and cones. */
export function pineFine(): Part[] {
  return [needles(PINE, 1)];
}

export function pineTrunk(): Part[] {
  const bark = 0x6a4c36;
  const col = (ring: number, side: number): number => shade(bark, (ring === 0 ? 0.74 : 0.92) + ((ring * 3 + side * 5) % 4) * 0.07);
  const out = [limb([[0, -0.1, 0, 0.27], [0, 0.18, 0, 0.18], [0.02, 0.8, 0.01, 0.155], [0, 1.7, 0, 0.12], [0, 2.3, 0, 0.05]], 7, col)];
  // Dead stubs under the lowest boughs.
  out.push(limb([[0, 0.62, 0, 0.035], [0.3, 0.7, 0.12, 0.008]], 3, () => 0x5a4738), limb([[0, 0.78, 0, 0.035], [-0.22, 0.86, 0.24, 0.008]], 3, () => 0x5a4738));
  return out;
}

const OAK_SHADE: Shade = { lo: 1.6, hi: 4.4, dark: 0.6, light: 1.02 };

/** Oak limbs: from the trunk's fork out to where a clump of leaves sits on their end. */
const OAK_LIMBS: [number, number, number][][] = [
  [[0, 1.45, 0], [0.55, 1.95, 0.2], [1.02, 2.3, 0.36]],
  [[0, 1.6, 0], [-0.42, 2.1, 0.36], [-0.78, 2.45, 0.74]],
  [[0, 1.5, 0], [-0.5, 1.95, -0.3], [-0.98, 2.25, -0.5]],
  [[0, 1.65, 0], [0.24, 2.2, -0.45], [0.5, 2.6, -0.92]],
  [[0, 1.9, 0], [0.25, 2.6, 0.32], [0.36, 3.3, 0.5]],
  [[0, 1.9, 0], [-0.28, 2.7, -0.08], [-0.42, 3.4, -0.16]],
];

const OAK_CLUMPS: Clump[] = [
  { x: 0, y: 2.75, z: 0, w: 2.0, h: 1.7, n: 1 },
  { x: 1.02, y: 2.42, z: 0.36, w: 1.35, h: 1.05 },
  { x: -0.78, y: 2.55, z: 0.76, w: 1.4, h: 1.1 },
  { x: -1.0, y: 2.36, z: -0.5, w: 1.3, h: 1.0 },
  { x: 0.5, y: 2.7, z: -0.95, w: 1.4, h: 1.15 },
  { x: 0.36, y: 3.45, z: 0.5, w: 1.5, h: 1.15, n: 1 },
  { x: -0.42, y: 3.55, z: -0.16, w: 1.55, h: 1.25, n: 1 },
  { x: 0.42, y: 2.4, z: 0.86, w: 1.1, h: 0.9 },
  { x: 0.62, y: 3.3, z: -0.42, w: 1.2, h: 1.0 },
  { x: -1.0, y: 3.05, z: 0.16, w: 1.15, h: 0.95 },
  { x: -0.36, y: 2.38, z: -0.86, w: 1.1, h: 0.9 },
  { x: 0.05, y: 4.05, z: 0.12, w: 1.05, h: 0.8 },
];

/** `lite` (the Low quality setting): the same clumps, none of them fine. */
export function oakCrown(lite = false): Part[] {
  return OAK_CLUMPS.map((c, i) => clump(lite ? { ...c, n: 0 } : c, OAK_SHADE, 100 + i, 0.15));
}

/** Close up: leaf sprays all over the crown. */
export function oakFine(): Part[] {
  return [sprays(OAK_CLUMPS, OAK_SHADE, 131, 20, 0.24, 0.2)];
}

const OAK_BARK = 0x74604c;
const oakBark = (ring: number, side: number): number => shade(OAK_BARK, (ring === 0 ? 0.76 : 0.9) + ((ring * 5 + side * 3) % 4) * 0.07);

export function oakTrunk(): Part[] {
  const out = [limb([[0, -0.12, 0, 0.4], [0, 0.16, 0, 0.29], [0.03, 0.8, 0.02, 0.23], [0, 1.5, 0, 0.22], [0, 2.1, 0, 0.15], [0.02, 3.0, 0, 0.04]], 8, oakBark)];
  OAK_LIMBS.forEach((l, i) => out.push(limb(l.map(([x, y, z], k) => [x, y, z, [0.12, 0.08, 0.035][k]! * (i > 3 ? 0.8 : 1)] as const), 5, oakBark)));
  // Roots, running out and down into the ground.
  for (const [a, l] of [[0.4, 0.62], [1.9, 0.5], [3.1, 0.6], [4.5, 0.52]] as const) out.push(limb([[Math.cos(a) * 0.16, 0.2, Math.sin(a) * 0.16, 0.12], [Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4, 0.07], [Math.cos(a) * l, -0.12, Math.sin(a) * l, 0.02]], 4, oakBark));
  return out;
}

/** An oak's bare branches (winter, and autumn's early droppers): two forks and a twig on every limb. */
export function oakTwigs(): Part[] {
  return forks(OAK_LIMBS, 0.7, 171, 0x6a5746, 0.5, 0.034);
}

export function stump(): Part[] {
  const bark = (ring: number, side: number): number => shade(0x5e4733, (ring === 0 ? 0.74 : 0.9) + ((ring * 3 + side * 5) % 4) * 0.08);
  const out = [limb([[0, -0.1, 0, 0.42], [0, 0.12, 0, 0.32], [0, 0.42, 0, 0.27]], 8, bark), cyl(0, 0.415, 0, 0.235, 0.02, C.LOG_END, 8), cyl(0, 0.43, 0, 0.12, 0.012, shade(C.LOG_END, 0.82), 7)];
  for (const [a, l] of [[0.2, 0.6], [2.2, 0.52], [4.1, 0.58]] as const) out.push(limb([[Math.cos(a) * 0.2, 0.14, Math.sin(a) * 0.2, 0.1], [Math.cos(a) * l, -0.1, Math.sin(a) * l, 0.03]], 4, bark));
  return out;
}

export function rock(seed: number): Part[] {
  const r = rng(seed);
  const out: Part[] = [blob(0, -0.12, 0, 0.9 + r() * 0.5, 0.55 + r() * 0.3, 0.8 + r() * 0.4, shade(C.ROCK, 0.9 + r() * 0.15), 0)];
  out.push(blob(0.4 + r() * 0.2, -0.08, 0.25, 0.45, 0.32, 0.4, shade(C.ROCK_D, 1), 0));
  return out;
}

export function tuft(): Part[] {
  // Nature look: nine bent blades from one root (near-white for the grass tint), 27 triangles.
  return [grassBlades(9, 0.52, 0.12, 2, 17)];
}

/** Short grass round the camera in first person (ground.ts): a loose handful of blades, 10 triangles. */
export function turfTuft(): Part[] {
  return [grassBlades(10, 0.2, 0.26, 1, 29)];
}

/** Round 3: a few wildflower heads held just above the grass (white; the season colours them). */
export function flower(): Part[] {
  return [blossoms([[0, 0, 0.42, 0.11], [0.1, 0.06, 0.34, 0.1], [-0.08, 0.07, 0.3, 0.09], [0.02, -0.1, 0.37, 0.1]])];
}

/** Round 3: a fern (bracken) for the woods' edges: nine toothed fronds arching out and down. */
export function fern(): Part[] {
  return [fronds(9, 0.95, 37)];
}

/** Nature look, stage 5: reeds with cattails, about 1.4 m; they stand in the water's edge (`banks.ts`). */
export function reeds(): Part[] {
  return [reedBed(13, 1.4, 0.32, 3, 51)];
}

/** Sedge: a low tuft of arching blades along the water. */
export function sedge(): Part[] {
  return [grassBlades(11, 0.62, 0.14, 2, 53)];
}

/** A river stone, worn round; near-white for its tint, darker towards its foot where it stays wet. */
export function riverStone(): Part[] {
  return [clump({ x: 0, y: 0.1, z: 0, w: 1.1, h: 0.72 }, { lo: -0.1, hi: 0.4, dark: 0.55, light: 1 }, 57, 0.1)];
}

/** A handful of flat pebbles. */
export function pebbles(): Part[] {
  return [pebbleBed([[0, 0, 0.13, 0.05, 1], [0.31, 0.1, 0.09, 0.04, 0.82], [-0.24, 0.2, 0.1, 0.045, 0.92], [0.08, -0.33, 0.11, 0.04, 0.88], [-0.34, -0.16, 0.08, 0.035, 1.04], [0.42, -0.22, 0.07, 0.03, 0.95]], 59)];
}

/** A low bush (M3c, forest edges and meadows): four jagged leafy lumps, near-white for the season tint. */
export function bush(): Part[] {
  const s: Shade = { lo: 0, hi: 0.95, dark: 0.62, light: 1.02 };
  const at: Clump[] = [
    { x: 0, y: 0.36, z: 0, w: 1.15, h: 1.0 },
    { x: 0.48, y: 0.24, z: 0.22, w: 0.85, h: 0.75 },
    { x: -0.38, y: 0.26, z: -0.32, w: 0.85, h: 0.8 },
    { x: -0.24, y: 0.2, z: 0.46, w: 0.75, h: 0.62 },
  ];
  return at.map((c, i) => clump(c, s, 300 + i, 0.2));
}

/** A far pine (M3c, past the near woods): four plain skirts, crown and trunk in one mesh. */
export function farPine(): Part[] {
  const t = (y: number, r: number, h: number, i: number): Part => cone(0, y, 0, r, h, shade(LEAF, 0.72 + i * 0.07), 5, i * 0.5);
  return [cyl(0, -0.1, 0, 0.17, 1.2, 0x6a5a48, 4, 0.8), t(0.78, 1.18, 1.7, 0), t(1.75, 0.92, 1.45, 1), t(2.65, 0.64, 1.3, 2), t(3.4, 0.36, 1.1, 3)];
}

/** A far oak: two jagged clumps on a short trunk. */
export function farOak(): Part[] {
  return [
    cyl(0, -0.1, 0, 0.27, 2.1, 0x74604c, 5, 0.7),
    clump({ x: 0.2, y: 2.65, z: 0.1, w: 2.85, h: 1.8 }, OAK_SHADE, 7, 0.2),
    clump({ x: -0.35, y: 3.2, z: -0.15, w: 2.4, h: 2.1 }, OAK_SHADE, 8, 0.2),
  ];
}

// ---- Round 2: more kinds of tree ----

/** A spruce: taller and narrower than the pine, close hanging tiers down to the ground (tinted dark blue-green). */
export function spruceCrown(): Part[] {
  return skirts(SPRUCE);
}

export function spruceFine(): Part[] {
  return [needles(SPRUCE, 1)];
}

export function spruceTrunk(): Part[] {
  const bark = 0x5f4837;
  return [limb([[0, -0.1, 0, 0.23], [0, 0.16, 0, 0.16], [0, 1.0, 0, 0.13], [0, 2.0, 0, 0.05]], 6, (ring, side) => shade(bark, (ring === 0 ? 0.74 : 0.92) + ((ring * 3 + side * 5) % 4) * 0.07))];
}

/** Bare forks for a broadleaf without its leaves: from each limb's end (or partway), thinning out and up. */
function forks(limbs: readonly (readonly (readonly [number, number, number])[])[], len: number, seed: number, c: number, up: number, r0: number): Part[] {
  const r = rng(seed);
  const out: Part[] = [];
  for (const l of limbs) {
    const end = l[l.length - 1]!;
    const mid = l[l.length - 2]!;
    const dir = Math.atan2(end[2] - mid[2], end[0] - mid[0]);
    for (const [f, side] of [[1, -0.45], [1, 0.55], [0.45, -1.0], [0.6, 1.0]] as const) {
      const b = [mid[0] + (end[0] - mid[0]) * f, mid[1] + (end[1] - mid[1]) * f, mid[2] + (end[2] - mid[2]) * f] as const;
      const a = dir + side + (r() - 0.5) * 0.4;
      const k = len * (0.75 + r() * 0.5);
      const m = [b[0] + Math.cos(a) * k * 0.45, b[1] + k * up, b[2] + Math.sin(a) * k * 0.45] as const;
      const e = [m[0] + Math.cos(a + 0.35) * k * 0.4, m[1] + k * up * 1.1, m[2] + Math.sin(a + 0.35) * k * 0.4] as const;
      out.push(limb([[...b, r0], [...m, r0 * 0.62], [...e, 0.006]], 3, () => c));
      const s = a - 0.8;
      out.push(limb([[...m, r0 * 0.55], [m[0] + Math.cos(s) * k * 0.42, m[1] + k * up * 0.75, m[2] + Math.sin(s) * k * 0.42, 0.006]], 3, () => c));
    }
  }
  return out;
}

/** The birch's trunk, a slight bend in it, thinning to a leader that ends inside the crown's top. */
const BIRCH: [number, number, number, number][] = [
  [0, -0.1, 0, 0.21],
  [0, 0.22, 0, 0.145],
  [0.03, 1.1, 0.01, 0.12],
  [0.0, 2.1, -0.02, 0.095],
  [-0.03, 3.1, 0.0, 0.06],
  [0.0, 4.2, 0.02, 0.008],
];
/** Its limbs: steep, each ending inside a clump of leaves. */
const BIRCH_LIMBS: [number, number, number][][] = [
  [[0, 1.75, 0], [0.24, 2.1, 0.1], [0.5, 2.55, 0.2]],
  [[0, 1.95, 0], [-0.22, 2.35, 0.14], [-0.44, 2.85, 0.28]],
  [[0, 2.15, 0], [0.04, 2.5, -0.26], [0.1, 2.95, -0.5]],
  [[-0.02, 2.5, 0], [-0.26, 2.9, -0.14], [-0.42, 3.4, -0.2]],
  [[-0.02, 2.7, 0], [0.18, 3.05, 0.16], [0.34, 3.5, 0.24]],
];
const BIRCH_CLUMPS: Clump[] = [
  { x: -0.01, y: 2.95, z: 0, w: 0.98, h: 1.5, n: 1 },
  { x: 0.5, y: 2.65, z: 0.2, w: 0.82, h: 1.05 },
  { x: -0.45, y: 2.9, z: 0.3, w: 0.8, h: 1.1 },
  { x: 0.1, y: 3.0, z: -0.5, w: 0.84, h: 1.15 },
  { x: -0.4, y: 3.5, z: -0.2, w: 0.78, h: 1.05 },
  { x: 0.33, y: 3.6, z: 0.24, w: 0.8, h: 1.1 },
  { x: -0.02, y: 4.2, z: 0.02, w: 0.72, h: 1.15 },
];
const BIRCH_SHADE: Shade = { lo: 2.0, hi: 4.6, dark: 0.7, light: 1.04 };

/** Bark: chalk white with a warm and a cool side, going rough and dark at the foot, grey-brown at the top. */
const birchBark = (ring: number, side: number): number => {
  const c = ring === 0 ? 0x6d665c : ring === 4 ? 0xb5a796 : 0xe6e1d6;
  return shade(c, 0.94 + ((ring * 5 + side * 3) % 4) * 0.03);
};

/** A birch: a slim white trunk with dark marks flat in its bark, and steep limbs up into the leaves. */
export function birchTrunk(): Part[] {
  const out = [limb(BIRCH, 7, birchBark)];
  for (const l of BIRCH_LIMBS) out.push(limb(l.map(([x, y, z], k) => [x, y, z, [0.05, 0.035, 0.012][k]!] as const), 3, () => 0xcfc8ba));
  // The bigger marks, flat in the bark; the fine dashes between them are the bark's grain (grain.ts).
  out.push(barkMarks(BIRCH, 7, BIRCH_MARKS, 0x3c3832));
  return out;
}

/** [height, side, half width (share of a side), half height]: long marks run on over the next side. */
const BIRCH_MARKS: [number, number, number, number][] = (() => {
  const r = rng(71);
  const out: [number, number, number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const y = 0.4 + (i / 9) * 2.6 + r() * 0.12;
    const side = Math.floor(r() * 7);
    const hh = 0.02 + r() * 0.018;
    out.push([y, side, 0.5, hh]);
    if (i % 2 === 0) out.push([y, (side + 1) % 7, 0.32, hh * 0.8]);
  }
  return out;
})();

/** A birch crown: loose, upright clumps (tinted light green, gold in autumn). */
export function birchCrown(lite = false): Part[] {
  return BIRCH_CLUMPS.map((c, i) => clump(lite ? { ...c, n: 0 } : c, BIRCH_SHADE, 200 + i, 0.18));
}

/** Close up: small hanging leaf sprays. */
export function birchFine(): Part[] {
  return [sprays(BIRCH_CLUMPS, BIRCH_SHADE, 231, 26, 0.19, 0.75)];
}

/** A birch's bare branches: fine and steep. */
export function birchTwigs(): Part[] {
  return forks([...BIRCH_LIMBS, [[-0.03, 3.1, 0], [-0.02, 3.6, 0.01]], [[-0.02, 3.5, 0], [0, 4.0, 0.02]]], 0.62, 271, 0x6b574c, 0.72, 0.018);
}

/** A dead snag: a grey trunk broken off in splinters, with bare limbs. */
export function snag(): Part[] {
  const bark = 0x857b6e;
  const col = (ring: number, side: number): number => shade(bark, (ring === 0 ? 0.76 : 0.9) + ((ring * 5 + side * 3) % 4) * 0.08);
  const out = [limb([[0, -0.1, 0, 0.3], [0, 0.18, 0, 0.2], [0.03, 1.1, 0, 0.165], [0, 2.0, 0.03, 0.13], [0.03, 2.55, 0.02, 0.1]], 7, col)];
  // The splintered top: three points of different heights on the broken end.
  for (const [a, h] of [[0.4, 0.42], [2.6, 0.26], [4.6, 0.16]] as const) out.push(limb([[0.03 + Math.cos(a) * 0.045, 2.5, 0.02 + Math.sin(a) * 0.045, 0.05], [0.03 + Math.cos(a) * 0.05, 2.55 + h, 0.02 + Math.sin(a) * 0.05, 0.006]], 4, () => 0xa3937c));
  for (const l of [[[0, 1.45, 0, 0.055], [0.34, 1.75, 0.08, 0.035], [0.62, 2.2, 0.05, 0.008]], [[0, 1.8, 0, 0.05], [-0.26, 2.05, 0.16, 0.03], [-0.36, 2.45, 0.3, 0.008]], [[0, 1.1, 0, 0.045], [-0.12, 1.2, -0.3, 0.008]], [[0.34, 1.75, 0.08, 0.025], [0.42, 1.95, 0.32, 0.007]]] as const) out.push(limb(l, 4, () => 0x7a7064));
  return out;
}

/** A far birch: two light clumps on a pale stem. */
export function farBirch(): Part[] {
  return [
    limb([[0, -0.1, 0, 0.17], [0, 2.6, 0, 0.1]], 4, () => 0xd5cfc2),
    clump({ x: 0, y: 2.9, z: 0, w: 1.75, h: 1.75 }, BIRCH_SHADE, 5, 0.2),
    clump({ x: -0.05, y: 3.9, z: 0, w: 1.15, h: 1.55 }, BIRCH_SHADE, 6, 0.2),
  ];
}

/** A far birch or oak without its leaves: stem and a fan of thin branches. */
export function farBareBirch(): Part[] {
  return [limb([[0, -0.1, 0, 0.17], [0, 2.1, 0, 0.1], [0, 4.2, 0, 0.01]], 4, () => 0xcbc5b8), ...farFan([[0.55, 2.0], [-0.5, 2.3], [0.42, 2.7]], 1.35, 0x8f8378)];
}

export function farBareOak(): Part[] {
  return [limb([[0, -0.1, 0, 0.32], [0, 2.0, 0, 0.18], [0.05, 3.5, 0, 0.02]], 4, () => 0x6f5f50), ...farFan([[1.2, 1.5], [-1.15, 1.6], [0.75, 1.9], [-0.7, 2.0]], 1.5, 0x6b5b4c)];
}

const farFan = (at: [number, number][], rise: number, c: number): Part[] => at.map(([reach, y], i) => limb([[0, y, 0, 0.07], [Math.cos(i * 1.9) * Math.abs(reach), y + rise, Math.sin(i * 1.9) * Math.abs(reach), 0.01]], 3, () => c));

// ---------- winter (round 3) ----------

/** Snow lying along the pine's boughs. */
export function pineSnow(): Part[] {
  return PINE.map(([t, seed]) => skirtSnow(t, seed));
}

export function spruceSnow(): Part[] {
  return SPRUCE.map(([t, seed]) => skirtSnow(t, seed));
}

// ---- Round 4: the forest floor (owner's ask: "stuff like dead logs in the forest") ----

/** A fallen trunk: bark log with a broken end, a root plate at the other, stubs and moss. */
export function fallenLog(): Part[] {
  const bark = 0x5c4632;
  const out: Part[] = [
    log(0, 0, 0, 0.22, 3.4, bark, 0, 8),
    // Root plate: a flattened disc of earth and roots stood on its edge at the butt end.
    { s: 'cyl', x: -1.75, y: -0.3, z: 0, w: 1.1, h: 0.16, d: 1.1, c: 0x4e3d2c, n: 8, rz: Math.PI / 2 } as Part,
    // Broken top: a pale splintered end.
    cyl(1.72, 0.06, 0, 0.17, 0.08, C.LOG_END, 6),
    // Branch stubs.
    { s: 'cyl', x: 0.5, y: 0.3, z: 0.12, w: 0.08, h: 0.5, d: 0.08, c: bark, n: 4, rx: 0.6 } as Part,
    { s: 'cyl', x: -0.4, y: 0.3, z: -0.1, w: 0.07, h: 0.42, d: 0.07, c: bark, n: 4, rx: -0.7 } as Part,
    // Moss along the top, and a little shelf fungus.
    blob(-0.3, 0.33, 0, 1.4, 0.14, 0.32, 0x5a6b37, 0),
    blob(0.9, 0.36, 0.03, 0.6, 0.1, 0.22, 0x667a3e, 0),
    blob(0.2, 0.18, 0.21, 0.22, 0.05, 0.14, 0xc7a46a, 0),
  ];
  return out;
}

/** A few fallen branches crossing on the ground. */
export function branches(): Part[] {
  const c = 0x5e4a36;
  return [
    log(0, 0, 0, 0.04, 1.4, c, 0.3, 4),
    log(0.1, 0.02, 0.15, 0.035, 1.1, shade(c, 0.85), -0.7, 4),
    log(-0.2, 0, -0.2, 0.03, 0.8, shade(c, 1.1), 1.4, 4),
    log(0.45, 0.04, 0.05, 0.025, 0.5, c, 2.1, 4),
  ];
}

/** A cluster of mushrooms (caps white-based; the season tints them, none in winter). */
export function mushrooms(): Part[] {
  const out: Part[] = [];
  const at: [number, number, number][] = [[0, 0, 1], [0.12, 0.06, 0.7], [-0.08, 0.1, 0.8]];
  for (const [x, z, s] of at) {
    out.push(cyl(x, 0, z, 0.025 * s, 0.13 * s, 0xe8e0cc, 4), blob(x, 0.1 * s, z, 0.16 * s, 0.08 * s, 0.16 * s, 0xffffff, 0));
  }
  return out;
}

/** A boulder with a moss cap on its shaded top, and a fern-green tuft at its foot. */
export function mossyRock(seed: number): Part[] {
  const r = rng(seed);
  return [
    ...rock(seed),
    blob(-0.1 + r() * 0.2, 0.15 + r() * 0.08, -0.1, 0.8, 0.2, 0.62, 0x58693a, 0),
    blob(0.3, 0.2, 0.15, 0.32, 0.1, 0.28, 0x6a7c42, 0),
  ];
}

/**
 * 6e: a planted sapling, about 1.3 m at full scale: a thin stem tied to a stake, three small
 * tiers of green, and a ring of turned earth round its foot. Its own colours (it stays green
 * through the year; the forester plants conifers).
 */
export function sapling(): Part[] {
  const g = 0x3f6e35;
  const tiers: Tier[] = [
    { y: 0.34, r: 0.32, h: 0.46, n: 6, turn: 0, droop: 0.05 },
    { y: 0.62, r: 0.24, h: 0.42, n: 5, turn: 0.7, droop: 0.04 },
    { y: 0.88, r: 0.15, h: 0.42, n: 5, turn: 1.5, droop: 0.02 },
  ];
  return [
    cyl(0, -0.02, 0, 0.32, 0.05, 0x5a4530, 7),
    cyl(0, 0, 0, 0.03, 0.75, 0x5a3f2a, 5),
    box(0.09, 0, 0.02, 0.04, 0.95, 0.04, 0x8b6e4a),
    box(0.05, 0.5, 0.02, 0.1, 0.03, 0.03, 0xb39a6c),
    ...tiers.map((t, i) => {
      const p = skirt(t, 90 + i, 0.86, 1.12);
      return { ...p, c: g, vc: p.vc!.map((c) => shade(g, (c & 255) / 232)) };
    }),
  ];
}

/** The shapes the trees are built from, for the checks in test/nature.test.ts (nothing floats, nothing clips). */
export const TREE_PLANS = {
  tiers: { pine: PINE, spruce: SPRUCE },
  crowns: { oak: { clumps: OAK_CLUMPS, limbs: OAK_LIMBS }, birch: { clumps: BIRCH_CLUMPS, limbs: BIRCH_LIMBS } },
  birch: BIRCH,
} as const;
