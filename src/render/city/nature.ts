// Trees and the wild (M3b): fuller pines from tiered cones, oaks from blob crowns on a
// branching trunk, and stumps. Crowns are near-white vertex colours so the material's colour
// tints them by season; trunks keep their own colours. All parts-as-data (src/render/props.ts).

import type { Part } from '../props.ts';
import { blob, box, C, cone, cyl, log, rng, shade } from './kit.ts';

/** Crown greys: the season tint multiplies these. */
const LEAF = 0xe8e8e8;

export function pineCrown(): Part[] {
  const out: Part[] = [];
  // Round 3: six tiers, each a little off-centre and turned, so the outline is ragged, not a
  // stack of neat cones; the lowest tier droops.
  const tiers = [
    [0.8, 1.3, 1.5],
    [1.4, 1.12, 1.4],
    [2.0, 0.94, 1.25],
    [2.55, 0.76, 1.1],
    [3.05, 0.56, 1.0],
    [3.5, 0.34, 0.9],
  ] as const;
  const jit = [[0.06, -0.04], [-0.07, 0.05], [0.05, 0.07], [-0.05, -0.06], [0.04, 0.03], [0, 0]];
  tiers.forEach(([y, r, h], i) => out.push(cone(jit[i]![0]!, y, jit[i]![1]!, r, h, shade(LEAF, 0.76 + (i % 2) * 0.14), 7, i * 0.45)));
  return out;
}

export function pineTrunk(): Part[] {
  return [cyl(0, 0, 0, 0.17, 1.3, 0x4e3524, 6, 0.7), cyl(0, 0, 0, 0.24, 0.12, 0x3f2b1d, 6)];
}

/** `lite` (round 4, the Low quality setting): seven plain lumps instead of eleven, none faceted. */
export function oakCrown(lite = false): Part[] {
  // Round 3: a broad, lumpy crown in layers: darker inner masses, lighter outer lumps that
  // break the outline, a few faceted ones (more triangles) where the eye lands.
  const r = rng(17);
  const out: Part[] = [];
  const inner: [number, number, number, number][] = [[0, 2.6, 0, 2.4], [0.1, 3.2, 0.05, 1.8]];
  for (const [x, y, z, s] of inner) out.push(blob(x, y - s * 0.4, z, s, s * 0.78, s, shade(LEAF, 0.66 + r() * 0.08), 1));
  const outer = lite ? 5 : 9;
  for (let i = 0; i < outer; i++) {
    const a = (i / outer) * Math.PI * 2 + r() * 0.4;
    const rad = 0.75 + r() * 0.35;
    const y = 2.15 + r() * 1.1;
    const s = 0.9 + r() * 0.6;
    out.push(blob(Math.cos(a) * rad, y - s * 0.4, Math.sin(a) * rad, s, s * 0.75, s, shade(LEAF, 0.8 + r() * 0.2), !lite && i % 3 === 0 ? 1 : 0));
  }
  out.push(blob(0.05, 3.55, 0, 1.25, 0.9, 1.2, shade(LEAF, 0.95), 0));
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
  // Round 3: a clump of eight thin blades of different heights leaning out every way
  // (near-white for the grass tint), so a meadow reads as grass, not a field of little cones.
  // A leaning part is centred at y + w/2, so each blade's y is raised by h/2 - w/2 to keep
  // its foot on the ground.
  const out: Part[] = [];
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4;
    const rad = i === 0 ? 0 : 0.05 + (i % 3) * 0.04;
    const h = 0.5 - (i % 4) * 0.06;
    const w = 0.09 - (i % 2) * 0.02;
    const lean = i === 0 ? 0.12 : 0.22 + (i % 3) * 0.1;
    out.push({ s: 'cone', x: Math.cos(a) * rad, y: h / 2 - w / 2 - 0.02, z: Math.sin(a) * rad, w, h, d: w, c: shade(LEAF, 0.82 + (i % 3) * 0.08), n: 3, rx: lean, ry: Math.PI / 2 - a } as Part);
  }
  return out;
}

/** Round 3: a few wildflower heads held just above the grass (white; the season colours them).
 * Stems would be thinner than a pixel, so they are left out. */
export function flower(): Part[] {
  const heads: [number, number, number][] = [[0, 0, 0.42], [0.1, 0.06, 0.34], [-0.08, 0.07, 0.3], [0.02, -0.1, 0.37]];
  return heads.map(([x, z, h]) => blob(x, h - 0.04, z, 0.1, 0.07, 0.1, 0xffffff, 0));
}

/** Round 3: a fern (bracken) for the woods' edges: seven fronds arching out and down. */
export function fern(): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < 7; i++) {
    const ry = (i / 7) * Math.PI * 2 + (i % 2) * 0.3;
    const len = 0.75 + (i % 3) * 0.15;
    // A frond: a thin blade tipped up from flat, then turned to its direction.
    out.push({ s: 'box', x: Math.sin(ry) * len * 0.42, y: 0.12 + (i % 2) * 0.06, z: Math.cos(ry) * len * 0.42, w: 0.2, h: 0.02, d: len, c: shade(LEAF, 0.8 + (i % 3) * 0.08), rx: -0.45, ry } as Part);
  }
  out.push(cyl(0, 0, 0, 0.05, 0.25, shade(LEAF, 0.7), 4));
  return out;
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
export function birchCrown(lite = false): Part[] {
  // Round 3: airy and upright, with small hanging lumps on the outside (birches weep a little).
  const r = rng(29);
  const out: Part[] = [];
  const lumps: [number, number, number, number, number][] = [
    [0, 2.2, 0, 1.4, 2.1],
    [0.35, 2.7, 0.2, 1.05, 1.55],
    [-0.3, 2.9, -0.15, 0.95, 1.45],
    [0.05, 3.5, 0, 0.85, 1.25],
  ];
  for (const [x, y, z, w, h] of lumps) out.push(blob(x, y, z, w, h, w, shade(LEAF, 0.78 + r() * 0.2), 0));
  for (let i = 0; i < (lite ? 2 : 6); i++) {
    const a = (i / 6) * Math.PI * 2 + r() * 0.5;
    const rad = 0.6 + r() * 0.25;
    out.push(blob(Math.cos(a) * rad, 1.9 + r() * 1.3, Math.sin(a) * rad, 0.45 + r() * 0.2, 0.7 + r() * 0.3, 0.45 + r() * 0.2, shade(LEAF, 0.84 + r() * 0.16), 0));
  }
  return out;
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

// ---------- winter (round 3) ----------

/** Snow caps for the pine: a white cone over the top of each tier, slightly proud of it. */
export function pineSnow(): Part[] {
  const tiers = [
    [0.8, 1.3, 1.5],
    [1.4, 1.12, 1.4],
    [2.0, 0.94, 1.25],
    [2.55, 0.76, 1.1],
    [3.05, 0.56, 1.0],
    [3.5, 0.34, 0.9],
  ] as const;
  const jit = [[0.06, -0.04], [-0.07, 0.05], [0.05, 0.07], [-0.05, -0.06], [0.04, 0.03], [0, 0]];
  return tiers.map(([y, r, h], i) => cone(jit[i]![0]!, y + h * 0.36, jit[i]![1]!, r * 0.64 + 0.04, h * 0.66, shade(0xffffff, 0.92 + (i % 2) * 0.08), 7, i * 0.45));
}

/** Snow caps for the spruce's tiers. */
export function spruceSnow(): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const y = 0.45 + t * 3.9;
    const r = 1.05 - t * 0.78;
    const h = 1.25 - t * 0.35;
    out.push(cone(0, y + h * 0.37, 0, r * 0.63 + 0.04, h * 0.65, shade(0xffffff, 0.92 + (i % 2) * 0.08), 7, i * 0.5));
  }
  return out;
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
  return [
    cyl(0, -0.02, 0, 0.32, 0.05, 0x5a4530, 7),
    cyl(0, 0, 0, 0.03, 0.75, 0x5a3f2a, 5),
    box(0.09, 0, 0.02, 0.04, 0.95, 0.04, 0x8b6e4a),
    box(0.05, 0.5, 0.02, 0.1, 0.03, 0.03, 0xb39a6c),
    cone(0, 0.3, 0, 0.3, 0.5, shade(g, 0.9), 6),
    cone(0.02, 0.6, -0.01, 0.23, 0.45, g, 6, 0.5),
    cone(0, 0.88, 0.01, 0.14, 0.42, shade(g, 1.12), 6, 1.0),
  ];
}
