// Trees and the wild (M3b): fuller pines from tiered cones, oaks from blob crowns on a
// branching trunk, and stumps. Crowns are near-white vertex colours so the material's colour
// tints them by season; trunks keep their own colours. All parts-as-data (src/render/props.ts).

import type { Part } from '../props.ts';
import { blob, box, C, cone, cyl, rng, shade } from './kit.ts';

/** Crown greys: the season tint multiplies these. */
const LEAF = 0xe8e8e8;

export function pineCrown(): Part[] {
  const out: Part[] = [];
  // Five tiers, each wider at the bottom, overlapping so no trunk shows between them.
  const tiers = [
    [0.9, 1.25, 1.6],
    [1.6, 1.05, 1.4],
    [2.25, 0.85, 1.2],
    [2.85, 0.62, 1.05],
    [3.4, 0.38, 0.95],
  ] as const;
  tiers.forEach(([y, r, h], i) => out.push(cone(0, y, 0, r, h, shade(LEAF, 0.78 + (i % 2) * 0.12), 7, i * 0.45)));
  return out;
}

export function pineTrunk(): Part[] {
  return [cyl(0, 0, 0, 0.17, 1.3, 0x4e3524, 6, 0.7), cyl(0, 0, 0, 0.24, 0.12, 0x3f2b1d, 6)];
}

export function oakCrown(): Part[] {
  const r = rng(17);
  const out: Part[] = [];
  const lumps: [number, number, number, number][] = [
    [0, 2.7, 0, 2.3],
    [0.8, 2.35, 0.3, 1.5],
    [-0.75, 2.4, -0.2, 1.6],
    [0.15, 2.45, -0.85, 1.4],
    [-0.2, 2.3, 0.85, 1.4],
    [0.1, 3.35, 0.05, 1.5],
  ];
  for (const [x, y, z, s] of lumps) out.push(blob(x, y - s * 0.4, z, s, s * 0.8, s, shade(LEAF, 0.8 + r() * 0.2), 0));
  return out;
}

export function oakTrunk(): Part[] {
  return [
    cyl(0, 0, 0, 0.26, 2.3, 0x5a4330, 7, 0.65),
    // Root flare and two limbs reaching into the crown.
    cyl(0, 0, 0, 0.36, 0.3, 0x4c3828, 7, 0.75),
    { s: 'cyl', x: 0.35, y: 1.55, z: 0.05, w: 0.18, h: 1.1, d: 0.18, c: 0x5a4330, n: 5, t: 0.6, rz: -0.7 } as Part,
    { s: 'cyl', x: -0.3, y: 1.7, z: -0.1, w: 0.16, h: 1.0, d: 0.16, c: 0x5a4330, n: 5, t: 0.6, rx: 0.2, rz: 0.75 } as Part,
  ];
}

export function stump(): Part[] {
  return [cyl(0, 0, 0, 0.3, 0.42, 0x5a4330, 7, 0.9), cyl(0, 0.42, 0, 0.26, 0.02, C.LOG_END, 7), box(0.28, 0, 0.05, 0.3, 0.1, 0.12, 0x4c3828, 0.4)];
}

export function rock(seed: number): Part[] {
  const r = rng(seed);
  const out: Part[] = [blob(0, -0.12, 0, 0.9 + r() * 0.5, 0.55 + r() * 0.3, 0.8 + r() * 0.4, shade(C.ROCK, 0.9 + r() * 0.15), 0)];
  out.push(blob(0.4 + r() * 0.2, -0.08, 0.25, 0.45, 0.32, 0.4, shade(C.ROCK_D, 1), 0));
  return out;
}

export function tuft(): Part[] {
  // Three blades leaning out, near-white for the grass tint.
  return [cone(0, 0, 0, 0.09, 0.42, LEAF, 3), cone(0.08, 0, 0.04, 0.07, 0.32, shade(LEAF, 0.85), 3, 1), cone(-0.06, 0, 0.06, 0.07, 0.36, shade(LEAF, 0.92), 3, 2)];
}

/** A low bush (M3c, forest edges and meadows): three leafy lumps, near-white for the season tint. */
export function bush(): Part[] {
  return [
    blob(0, -0.15, 0, 1.3, 0.95, 1.2, shade(LEAF, 0.82), 0),
    blob(0.45, -0.12, 0.2, 0.85, 0.7, 0.8, shade(LEAF, 0.92), 0),
    blob(-0.35, -0.1, -0.3, 0.8, 0.65, 0.85, shade(LEAF, 0.74), 0),
  ];
}

/** A far pine (M3c, past the near woods): three tiers and a stub, crown and trunk in one mesh. */
export function farPine(): Part[] {
  return [
    cyl(0, 0, 0, 0.17, 1.0, 0x6a5a48, 5, 0.7),
    cone(0, 0.8, 0, 1.25, 1.8, shade(LEAF, 0.8), 6),
    cone(0, 1.85, 0, 0.92, 1.5, shade(LEAF, 0.9), 6, 0.5),
    cone(0, 2.75, 0, 0.58, 1.3, shade(LEAF, 0.82), 6, 1),
  ];
}

/** A far oak: one lumpy crown on a short trunk. */
export function farOak(): Part[] {
  return [cyl(0, 0, 0, 0.26, 1.9, 0x6a5a48, 5, 0.7), blob(0, 1.55, 0, 3.6, 2.9, 3.4, shade(LEAF, 0.86), 0), blob(0.5, 2.6, 0.2, 2.2, 1.8, 2.1, shade(LEAF, 0.95), 0)];
}
