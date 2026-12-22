// Leaves, boughs and limbs for the trees (nature look, Dec 2026): builders that return
// `mesh` parts, triangles with their own colours, for what boxes and cones can't do. A crown is
// jagged clumps shaded from dark and deep to light and high; a conifer's tier is a skirt of
// drooping boughs; trunks and limbs are bent, tapered tubes. Each part carries plain shapes
// (`vox`) for the voxel look. Pure and seeded; nothing here is read by the sim.

import * as THREE from 'three';
import type { Part } from '../props.ts';
import { blob, cone, rng, shade } from './kit.ts';

/** Crown greys: the season tint multiplies these. */
export const LEAF = 0xe8e8e8;

type V3 = readonly [number, number, number];

/** Triangles being gathered: nine numbers and one colour each, wound anticlockwise from outside. */
class Soup {
  v: number[] = [];
  vc: number[] = [];
  tri(a: V3, b: V3, c: V3, col: number): void {
    this.v.push(...a, ...b, ...c);
    this.vc.push(col);
  }
  part(c: number, vox: Part[]): Part {
    return { s: 'mesh', x: 0, y: 0, z: 0, w: 0, h: 0, d: 0, c, v: this.v, vc: this.vc, vox };
  }
}

const icos = [0, 1].map((n) => {
  const g = new THREE.IcosahedronGeometry(0.5, n);
  return Array.from((g.index ? g.toNonIndexed() : g).getAttribute('position').array as Float32Array);
});

/** 0..1 from a direction (rounded, so a corner shared by several triangles moves as one) and a seed. */
function dirHash(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(Math.round(x * 64) + 77, 374761393) ^ Math.imul(Math.round(y * 64) + 191, 668265263) ^ Math.imul(Math.round(z * 64) + 313, 1274126177) ^ Math.imul(seed + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 15), 2654435761);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** A leaf clump: centre, size, and how fine it is (0: 20 triangles, 1: 80). */
export interface Clump {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  n?: 0 | 1;
}

/** How a crown is shaded: from `dark` at height `lo` to `light` at `hi`. */
export interface Shade {
  lo: number;
  hi: number;
  dark: number;
  light: number;
}

const lit = (s: Shade, y: number): number => s.dark + (s.light - s.dark) * Math.min(1, Math.max(0, (y - s.lo) / (s.hi - s.lo)));

/** One jagged clump of leaves; `jag` is how far its corners go in and out (share of its size). */
export function clump(c: Clump, s: Shade, seed: number, jag = 0.16): Part {
  const src = icos[c.n ?? 0]!;
  const out = new Soup();
  const at = (i: number): V3 => {
    const x = src[i * 3]!;
    const y = src[i * 3 + 1]!;
    const z = src[i * 3 + 2]!;
    const k = 1 - jag + 2 * jag * dirHash(x, y, z, seed);
    return [c.x + x * k * c.w, c.y + y * k * c.h, c.z + z * k * c.w];
  };
  for (let i = 0; i < src.length / 3; i += 3) {
    const a = at(i);
    const b = at(i + 1);
    const d = at(i + 2);
    const my = (a[1] + b[1] + d[1]) / 3;
    const mx = (src[i * 3]! + src[i * 3 + 3]! + src[i * 3 + 6]!) / 1.5;
    const under = (my - c.y) / (c.h / 2);
    const speck = 0.93 + 0.14 * dirHash(mx, under, a[2] - c.z, seed + 9);
    out.tri(a, b, d, shade(LEAF, lit(s, my) * speck * (under < -0.35 ? 0.86 : 1)));
  }
  return out.part(LEAF, [blob(c.x, c.y - c.h / 2, c.z, c.w, c.h, c.w, shade(LEAF, lit(s, c.y)))]);
}

/**
 * Leaf sprays standing out of the clumps: thin folded kites, `per` clump, rooted inside the clump so
 * none floats. `hang` bends them down (birches weep). Drawn both sides (see forest.ts).
 */
export function sprays(clumps: Clump[], s: Shade, seed: number, per: number, len: number, hang = 0.25): Part {
  const r = rng(seed);
  const out = new Soup();
  for (const c of clumps) {
    for (let i = 0; i < per; i++) {
      const a = r() * Math.PI * 2;
      const up = r() * 1.7 - 0.85;
      const flat = Math.sqrt(1 - up * up);
      const dx = Math.cos(a) * flat;
      const dz = Math.sin(a) * flat;
      const bx = c.x + dx * c.w * 0.4;
      const by = c.y + up * c.h * 0.4;
      const bz = c.z + dz * c.w * 0.4;
      const l = len * (0.75 + r() * 0.5) + c.w * 0.06;
      const tip: V3 = [bx + dx * l, by + up * l * 0.6 - hang * l, bz + dz * l];
      // Its width lies across the way it points, with the fold a little proud of the edges.
      const wide = l * (0.24 + r() * 0.12);
      const sx = -Math.sin(a) * wide;
      const sz = Math.cos(a) * wide;
      const mid: V3 = [bx + dx * l * 0.55, by + up * l * 0.4 + l * 0.06, bz + dz * l * 0.55];
      const left: V3 = [mid[0] + sx, mid[1] - l * 0.12, mid[2] + sz];
      const right: V3 = [mid[0] - sx, mid[1] - l * 0.12, mid[2] - sz];
      const base: V3 = [bx, by, bz];
      const col = lit(s, by) * (0.9 + r() * 0.2);
      out.tri(base, left, tip, shade(LEAF, col));
      out.tri(base, tip, right, shade(LEAF, col * 0.9));
    }
  }
  return out.part(LEAF, []);
}

/** A tier of boughs on a conifer: base height, reach, height to its peak, how many boughs. */
export interface Tier {
  y: number;
  r: number;
  h: number;
  n: number;
  /** Turn, and how far the tips hang below the base. */
  turn: number;
  droop: number;
  x?: number;
  z?: number;
}

interface Bough {
  tip: V3;
  ridge: V3;
  /** The hollow between this bough and the next. */
  gap: V3;
}

/** The boughs of a tier; the snow and the needle sprays are laid on the same ones. */
export function boughs(t: Tier, seed: number): Bough[] {
  const r = rng(seed);
  const cx = t.x ?? 0;
  const cz = t.z ?? 0;
  const at = (a: number, rad: number, y: number): V3 => [cx + Math.cos(a) * rad, y, cz + Math.sin(a) * rad];
  const out: Bough[] = [];
  for (let i = 0; i < t.n; i++) {
    const a = t.turn + ((i + (r() - 0.5) * 0.34) / t.n) * Math.PI * 2;
    const reach = t.r * (0.86 + r() * 0.2);
    const sag = t.droop * (0.6 + r() * 0.8);
    out.push({
      tip: at(a, reach, t.y - sag),
      ridge: at(a, reach * 0.52, t.y + t.h * 0.36),
      gap: at(t.turn + ((i + 0.5) / t.n) * Math.PI * 2, t.r * (0.56 + r() * 0.1), t.y + t.h * 0.1),
    });
  }
  return out;
}

const peak = (t: Tier): V3 => [t.x ?? 0, t.y + t.h, t.z ?? 0];

/** The green of a tier: each bough a ridge with a hollow either side, dark underneath. */
export function skirt(t: Tier, seed: number, dark: number, light: number): Part {
  const b = boughs(t, seed);
  const r = rng(seed + 5);
  const out = new Soup();
  const top = peak(t);
  const under: V3 = [t.x ?? 0, t.y + t.h * 0.16, t.z ?? 0];
  for (let i = 0; i < b.length; i++) {
    const { tip, ridge, gap } = b[i]!;
    const prev = b[(i + b.length - 1) % b.length]!.gap;
    const k = 0.92 + r() * 0.16;
    // Darker near the trunk, lighter at the tips where the new needles are.
    out.tri(top, gap, ridge, shade(LEAF, dark * k));
    out.tri(top, ridge, prev, shade(LEAF, dark * k * 0.96));
    out.tri(ridge, gap, tip, shade(LEAF, light * k));
    out.tri(ridge, tip, prev, shade(LEAF, light * k * 0.94));
    out.tri(gap, under, tip, shade(LEAF, dark * 1.05));
    out.tri(tip, under, prev, shade(LEAF, dark));
  }
  return out.part(LEAF, [cone(t.x ?? 0, t.y, t.z ?? 0, t.r, t.h, shade(LEAF, (dark + light) / 2), 7, t.turn)]);
}

/** Snow on a tier: laid along the upper part of the same boughs, just proud of them. */
export function skirtSnow(t: Tier, seed: number): Part {
  const b = boughs(t, seed);
  const out = new Soup();
  const lift = 0.035;
  const top = peak(t);
  const cap: V3 = [top[0], top[1] + lift, top[2]];
  const mix = (a: V3, c: V3, k: number): V3 => [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k + lift, a[2] + (c[2] - a[2]) * k];
  for (let i = 0; i < b.length; i++) {
    const { tip, ridge, gap } = b[i]!;
    const prev = b[(i + b.length - 1) % b.length]!.gap;
    const rd = mix(ridge, tip, 0);
    const end = mix(ridge, tip, 0.62);
    const g = mix(top, gap, 0.72);
    const pg = mix(top, prev, 0.72);
    const w = 0.93 + (i % 2) * 0.07;
    out.tri(cap, g, rd, shade(0xffffff, w));
    out.tri(cap, rd, pg, shade(0xffffff, w * 0.96));
    out.tri(rd, g, end, shade(0xffffff, w));
    out.tri(rd, end, pg, shade(0xffffff, w * 0.96));
  }
  return out.part(0xffffff, [cone(t.x ?? 0, t.y + t.h * 0.36, t.z ?? 0, t.r * 0.64 + 0.04, t.h * 0.66, 0xffffff, 7, t.turn)]);
}

/** Needle sprays at the ends of a tier's boughs: two small drooping blades each, rooted in the bough. */
export function needles(tiers: [Tier, number][], light: number): Part {
  const out = new Soup();
  for (const [t, seed] of tiers) {
    const r = rng(seed + 11);
    for (const { tip, ridge } of boughs(t, seed)) {
      const dx = tip[0] - ridge[0];
      const dy = tip[1] - ridge[1];
      const dz = tip[2] - ridge[2];
      const l = Math.hypot(dx, dz) || 1;
      for (const side of [-1, 1]) {
        const f = 0.35 + r() * 0.3;
        const base: V3 = [ridge[0] + dx * f, ridge[1] + dy * f - 0.01, ridge[2] + dz * f];
        const sx = (-dz / l) * side;
        const sz = (dx / l) * side;
        const reach = t.r * (0.26 + r() * 0.12);
        const end: V3 = [base[0] + sx * reach + dx * 0.35, base[1] + dy * 0.4 - reach * 0.3, base[2] + sz * reach + dz * 0.35];
        const along: V3 = [base[0] + dx * 0.32, base[1] + dy * 0.3, base[2] + dz * 0.32];
        const col = shade(LEAF, light * (0.92 + r() * 0.14));
        if (side > 0) out.tri(base, end, along, col);
        else out.tri(base, along, end, col);
      }
    }
  }
  return out.part(LEAF, []);
}

/** A bent, tapered limb through `pts` ([x, y, z, radius]); `col` by ring and side. Closed at the far end. */
export function limb(pts: readonly (readonly [number, number, number, number])[], n: number, col: (ring: number, side: number) => number, turn = 0): Part {
  const out = new Soup();
  const dir = new THREE.Vector3();
  const u = new THREE.Vector3();
  const w = new THREE.Vector3();
  const rings: V3[][] = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    // Across the limb: the one frame rule for every ring, so it never twists.
    u.set(1, 0, 0).addScaledVector(dir, -dir.x);
    if (u.lengthSq() < 0.05) u.set(0, 0, 1).addScaledVector(dir, -dir.z);
    u.normalize();
    w.crossVectors(u, dir);
    const ring: V3[] = [];
    for (let k = 0; k < n; k++) {
      const t = turn + (k / n) * Math.PI * 2;
      const c = Math.cos(t) * p[3];
      const s = Math.sin(t) * p[3];
      ring.push([p[0] + u.x * c + w.x * s, p[1] + u.y * c + w.y * s, p[2] + u.z * c + w.z * s]);
    }
    return ring;
  });
  for (let i = 0; i + 1 < rings.length; i++) {
    const lo = rings[i]!;
    const hi = rings[i + 1]!;
    const last = i + 2 === rings.length && pts[i + 1]![3] < 0.012;
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      const c = col(i, k);
      if (last) {
        const p = pts[i + 1]!;
        out.tri(lo[k]!, [p[0], p[1], p[2]], lo[j]!, c);
        continue;
      }
      out.tri(lo[k]!, hi[k]!, lo[j]!, c);
      out.tri(lo[j]!, hi[k]!, hi[j]!, c);
    }
  }
  const end = pts[pts.length - 1]!;
  if (end[3] >= 0.012) {
    const top = rings[rings.length - 1]!;
    for (let k = 0; k < n; k++) out.tri(top[k]!, [end[0], end[1], end[2]], top[(k + 1) % n]!, col(rings.length - 1, k));
  }
  const vox: Part[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const h = Math.max(0.05, b[1] - a[1]);
    vox.push({ s: 'cyl', x: (a[0] + b[0]) / 2, y: a[1], z: (a[2] + b[2]) / 2, w: Math.max(0.12, a[3] * 2), h, d: Math.max(0.12, a[3] * 2), c: col(i, 0), n: 6, t: 0.8 });
  }
  return out.part(col(0, 0), vox);
}

/**
 * Bark marks laid flat on a limb's own faces (birch): each a thin dash on one side of one
 * stretch of the limb, 9 mm proud, so none sticks out as a hoop.
 */
export function barkMarks(pts: readonly (readonly [number, number, number, number])[], n: number, marks: readonly (readonly [number, number, number, number])[], c: number, turn = 0): Part {
  const out = new Soup();
  // marks: [height, side, half width as a share of the side, half height]
  for (const [y, side, hw, hh] of marks) {
    let i = 0;
    while (i + 2 < pts.length && pts[i + 1]![1] < y) i++;
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const at = (yy: number, f: number): V3 => {
      const t = (yy - a[1]) / (b[1] - a[1]);
      const r = a[3] + (b[3] - a[3]) * t;
      const cx = a[0] + (b[0] - a[0]) * t;
      const cz = a[2] + (b[2] - a[2]) * t;
      const t0 = turn + (side / n) * Math.PI * 2;
      const t1 = turn + ((side + 1) / n) * Math.PI * 2;
      const mid = (t0 + t1) / 2;
      const px = (Math.cos(t0) * (1 - f) + Math.cos(t1) * f) * r + Math.cos(mid) * 0.009;
      const pz = (Math.sin(t0) * (1 - f) + Math.sin(t1) * f) * r + Math.sin(mid) * 0.009;
      return [cx + px, yy, cz + pz];
    };
    // A dash with ragged ends.
    const l0 = at(y - hh * 0.5, 0.5 - hw);
    const l1 = at(y + hh, 0.5 - hw * 0.8);
    const r0 = at(y - hh, 0.5 + hw * 0.75);
    const r1 = at(y + hh * 0.5, 0.5 + hw);
    out.tri(l0, l1, r0, c);
    out.tri(l1, r1, r0, c);
  }
  return out.part(c, []);
}

/** One bent, tapering blade: `seg` stretches up from (x, z), leaning out along `a`. Drawn both sides. */
function blade(out: Soup, x: number, z: number, a: number, h: number, w: number, lean: number, seg: number, c: (t: number) => number): void {
  const dx = Math.cos(a);
  const dz = Math.sin(a);
  // Its width lies across the lean, turned a little so no blade is ever seen dead edge-on with its neighbours.
  const sx = -Math.sin(a + 0.5) * w * 0.5;
  const sz = Math.cos(a + 0.5) * w * 0.5;
  const at = (t: number, side: number): V3 => {
    const k = side * (1 - t * t);
    return [x + dx * lean * t * t + sx * k, h * t * (1 - 0.18 * t * (lean / h)) - 0.03, z + dz * lean * t * t + sz * k];
  };
  for (let i = 0; i < seg; i++) {
    const t0 = i / seg;
    const t1 = (i + 1) / seg;
    out.tri(at(t0, -1), at(t0, 1), at(t1, 1), c(t0));
    if (i < seg - 1) out.tri(at(t0, -1), at(t1, 1), at(t1, -1), c((t0 + t1) / 2));
  }
}

/** A clump of grass: `n` blades up to `h` high, dark at the root and light at the tip. */
export function grassBlades(n: number, h: number, spread: number, seg: number, seed: number): Part {
  const r = rng(seed);
  const out = new Soup();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.5;
    const d = spread * Math.sqrt((i + 0.3) / n);
    const k = 0.62 + r() * 0.38;
    const tone = 0.92 + r() * 0.16;
    blade(out, Math.cos(a) * d, Math.sin(a) * d, a + (r() - 0.5), h * k, 0.045 + h * 0.05, h * (0.2 + r() * 0.35), seg, (t) => shade(LEAF, (0.86 + 0.22 * t) * tone));
  }
  return out.part(LEAF, [cone(0, 0, 0, spread + 0.06, h * 0.8, shade(LEAF, 0.9), 4)]);
}

/** Wildflowers: open heads on thin stems ([x, z, height, size]); white for the season's tint, darker in the middle; the stems pure green, which ground.ts swaps for the stem colour untinted. */
export function blossoms(heads: readonly (readonly [number, number, number, number])[]): Part {
  const out = new Soup();
  heads.forEach(([x, z, h, s], j) => {
    const n = 5;
    const lo: V3 = [x, h - s * 0.55, z];
    const mid: V3 = [x, h + s * 0.22, z];
    const rim = (i: number): V3 => {
      const a = j + (i / n) * Math.PI * 2;
      return [x + Math.cos(a) * s * 0.5, h + s * 0.02, z + Math.sin(a) * s * 0.5];
    };
    for (let i = 0; i < n; i++) {
      out.tri(rim(i + 1), rim(i), mid, i % 2 ? 0xffffff : 0xe6e6e6);
      out.tri(rim(i), rim(i + 1), lo, 0xd0d0d0);
    }
    out.tri([x - 0.008, 0, z], [x + 0.008, 0, z], lo, 0x00ff00);
  });
  return out.part(0xffffff, heads.map(([x, z, h, s]) => blob(x, h - s / 2, z, s, s * 0.7, s, 0xffffff, 0)));
}

/** A cattail's head under the season's tint: brown on green reeds and on straw. */
const HEAD = 0xb87254;

/** Reeds: stiff blades from one root, with a few cattails standing over them. Near-white for the season's tint. Drawn both sides. */
export function reedBed(n: number, h: number, spread: number, heads: number, seed: number): Part {
  const r = rng(seed);
  const out = new Soup();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.6;
    const d = spread * Math.sqrt((i + 0.3) / n);
    const k = 0.6 + r() * 0.4;
    const tone = 0.88 + r() * 0.2;
    blade(out, Math.cos(a) * d, Math.sin(a) * d, a + (r() - 0.5), h * k, 0.075, h * (0.08 + r() * 0.2), 2, (t) => shade(LEAF, (0.66 + 0.42 * t) * tone));
  }
  for (let i = 0; i < heads; i++) {
    const a = i * 2.1 + 0.9;
    const x = Math.cos(a) * spread * 0.5, z = Math.sin(a) * spread * 0.5;
    const top = h * (0.92 + r() * 0.2);
    const tx = x + Math.cos(a) * 0.06, tz = z + Math.sin(a) * 0.06;
    // The stem, crossed so it shows from every side.
    out.tri([x - 0.022, -0.03, z], [x + 0.022, -0.03, z], [tx, top + 0.05, tz], shade(LEAF, 0.9));
    out.tri([x, -0.03, z - 0.022], [x, -0.03, z + 0.022], [tx, top + 0.05, tz], shade(LEAF, 0.9));
    // The brown head: three-sided, on the stem's top.
    const at = (j: number, y: number, w: number): V3 => [tx + Math.cos(j * 2.094) * w, y, tz + Math.sin(j * 2.094) * w];
    for (let j = 0; j < 3; j++) {
      out.tri(at(j, top - 0.2, 0.034), at(j, top, 0.03), at(j + 1, top - 0.2, 0.034), HEAD);
      out.tri(at(j, top, 0.03), at(j + 1, top, 0.03), at(j + 1, top - 0.2, 0.034), HEAD);
      out.tri(at(j, top, 0.03), [tx, top + 0.11, tz], at(j + 1, top, 0.03), HEAD);
    }
  }
  return out.part(LEAF, [cone(0, 0, 0, spread + 0.06, h * 0.9, shade(LEAF, 0.85), 5)]);
}

/** Flat pebbles sunk in the ground: [x, z, radius, height, grey]. */
export function pebbleBed(at: readonly (readonly [number, number, number, number, number])[], seed: number): Part {
  const r = rng(seed);
  const out = new Soup();
  for (const [x, z, w, h, g] of at) {
    const n = 5;
    const turn = r() * 6;
    const long = 0.7 + r() * 0.3;
    const ring = (i: number, k: number, y: number): V3 => {
      const a = turn + (i / n) * Math.PI * 2;
      return [x + Math.cos(a) * w * k, y, z + Math.sin(a) * w * k * long];
    };
    const c = shade(LEAF, g);
    for (let i = 0; i < n; i++) {
      out.tri(ring(i, 1, -0.05), ring(i, 0.72, h), ring(i + 1, 1, -0.05), shade(c, 0.84));
      out.tri(ring(i, 0.72, h), ring(i + 1, 0.72, h), ring(i + 1, 1, -0.05), shade(c, 0.84));
      if (i > 1) out.tri(ring(0, 0.72, h), ring(i, 0.72, h), ring(i - 1, 0.72, h), c);
      if (i === n - 1) out.tri(ring(0, 0.72, h), ring(2, 0.72, h), ring(1, 0.72, h), c);
    }
  }
  return out.part(LEAF, at.map(([x, z, w, h, g]) => blob(x, h / 2, z, w * 2, h * 1.6, w * 2, shade(LEAF, g), 0)));
}

/** Fern fronds: arching blades with a toothed edge, folded along the middle. Drawn both sides. */
export function fronds(n: number, len: number, seed: number): Part {
  const r = rng(seed);
  const out = new Soup();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.35;
    const l = len * (0.78 + r() * 0.4);
    const rise = l * (0.75 + r() * 0.35);
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const at = (t: number, side: number): V3 => {
      const w = side * l * 0.19 * Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.86));
      return [dx * l * t - dz * w, -0.03 + rise * (1.9 * t - 1.75 * t * t) - Math.abs(w) * 0.35, dz * l * t + dx * w];
    };
    const K = 4;
    for (let k = 0; k < K; k++) {
      const t0 = k / K;
      const t1 = (k + 1) / K;
      const c = shade(LEAF, 0.72 + 0.3 * t0 + (k % 2) * 0.05);
      for (const s of [-1, 1]) {
        // A tooth: from the middle rib out to the edge, swept towards the tip.
        const m0 = at(t0, 0);
        const m1 = at(t1, 0);
        const e = at(Math.min(0.97, t0 + (t1 - t0) * 0.8), s * 1.1);
        if (s < 0) out.tri(m0, m1, e, c);
        else out.tri(m0, e, m1, shade(c, 0.92));
      }
    }
  }
  return out.part(LEAF, [cone(0, 0, 0, len * 0.7, len * 0.5, shade(LEAF, 0.85), 6)]);
}
