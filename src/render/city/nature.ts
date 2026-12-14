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

// ---- Round 2: more kinds of tree ----

/** A spruce: taller and narrower than the pine, seven close tiers down to the ground (tinted dark blue-green). */
export function spruceCrown(): Part[] {
  const out: Part[] = [];
  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    out.push(cone(0, 0.45 + t * 3.9, 0, 1.05 - t * 0.78, 1.25 - t * 0.35, shade(LEAF, 0.76 + (i % 2) * 0.14), 7, i * 0.5));
  }
  return out;
}

export function spruceTrunk(): Part[] {
  return [cyl(0, 0, 0, 0.15, 1.0, 0x4a3324, 6, 0.7), cyl(0, 0, 0, 0.2, 0.1, 0x3b291c, 6)];
}

/** A birch: a slim white trunk with dark marks, leaning limbs. */
export function birchTrunk(): Part[] {
  const out: Part[] = [cyl(0, 0, 0, 0.13, 3.3, 0xdcd6c8, 6, 0.55), cyl(0, 0, 0, 0.17, 0.25, 0x6a6258, 6, 0.8)];
  // Bark marks: short dark bands up the trunk.
  for (const [y, w, ry] of [[0.6, 0.2, 0.3], [1.1, 0.16, 1.4], [1.7, 0.18, 2.6], [2.3, 0.13, 0.9], [2.8, 0.1, 2.1]] as const) out.push(box(0, y, 0, w + 0.06, 0.06, w + 0.06, 0x2e2b27, ry));
  out.push({ s: 'cyl', x: 0.22, y: 2.1, z: 0.05, w: 0.08, h: 0.9, d: 0.08, c: 0xd2ccbe, n: 4, t: 0.5, rz: -0.6 } as Part);
  out.push({ s: 'cyl', x: -0.2, y: 2.4, z: -0.05, w: 0.07, h: 0.8, d: 0.07, c: 0xd2ccbe, n: 4, t: 0.5, rz: 0.65 } as Part);
  return out;
}

/** A birch crown: loose, upright, airy lumps (tinted light green, gold in autumn). */
export function birchCrown(): Part[] {
  const r = rng(29);
  const lumps: [number, number, number, number, number][] = [
    [0, 2.2, 0, 1.5, 2.2],
    [0.35, 2.7, 0.2, 1.1, 1.6],
    [-0.3, 2.9, -0.15, 1.0, 1.5],
    [0.05, 3.5, 0, 0.9, 1.3],
  ];
  return lumps.map(([x, y, z, w, h]) => blob(x, y, z, w, h, w, shade(LEAF, 0.82 + r() * 0.18), 0));
}

/** A dead snag: a grey, broken trunk with two bare limbs. */
export function snag(): Part[] {
  return [
    cyl(0, 0, 0, 0.2, 2.6, 0x6e655a, 6, 0.45),
    cyl(0, 0, 0, 0.28, 0.25, 0x5a5248, 6, 0.8),
    { s: 'cyl', x: 0.25, y: 1.5, z: 0, w: 0.1, h: 0.9, d: 0.1, c: 0x6e655a, n: 4, t: 0.4, rz: -0.9 } as Part,
    { s: 'cyl', x: -0.15, y: 2.0, z: 0.1, w: 0.09, h: 0.7, d: 0.09, c: 0x6e655a, n: 4, t: 0.4, rx: 0.5, rz: 0.7 } as Part,
  ];
}

/** A far birch: one narrow lump on a pale stem. */
export function farBirch(): Part[] {
  return [cyl(0, 0, 0, 0.14, 2.0, 0xcfc9bb, 5, 0.6), blob(0, 1.7, 0, 1.9, 2.8, 1.9, shade(LEAF, 0.9), 0)];
}
