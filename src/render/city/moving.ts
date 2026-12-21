// Buildings pass, round 2 (owner: "I also want the world to be animated, having smoke and other
// stuff happen in the buildings"): the moving parts of the models. A part that moves carries
// `mv` (src/render/props.ts); the town's one material slides it in the vertex shader
// (src/render/city/townMaterial.ts), so a flag costs no frame time on the CPU and no extra draw.
// What rises out of a building (smoke, flames, sparks) is `Model.fx`, drawn by buildingFx.ts.

import type { Motion, Part } from '../props.ts';
import { box, C, cone } from './kit.ts';

/** Where something rises from a building. `size` 1 is a cottage's chimney. */
export interface Fx {
  k: 'smoke' | 'fire' | 'sparks';
  p: [number, number, number];
  size?: number;
  /** Only while somebody works there; `hearth` follows the household's mealtimes and the cold. Neither: always. */
  when?: 'work' | 'hearth';
  /** Darker smoke (charcoal, ore). */
  dark?: boolean;
}

/** A flag flying from a pole at x toward +x (before `at`): cloth w × h with a gilt band, its bottom at y. */
export function flag(x: number, y: number, z: number, w: number, h: number, dir: 1 | -1 = 1, c: number = C.BANNER, band = true): Part[] {
  const cx = x + (dir * w) / 2;
  const mv: Motion = { ax: 'x', from: (-dir * w) / 2, len: dir * w, by: [0, 0, 0.13 * w], speed: 3.4, lag: 3.6, cuts: 6 };
  const p: Part[] = [{ ...box(cx, y, z, w, h, 0.03, c), mv }];
  if (band) p.push({ ...box(cx, y + h * 0.4, z, w - 0.004, h * 0.2, 0.044, C.GOLD), mv });
  return p;
}

/** Cloth hung from its top edge (a banner on a crossbar or a wall rod): it swings `amp` metres at its foot. */
export function hung(parts: Part[], top: number, len: number, amp: number, phase = 0): Part[] {
  return parts.map((p) => ({ ...p, mv: { ax: 'y', from: top - (p.y + p.h / 2), len: -len, by: [0, 0, amp], speed: 1.7, lag: 1.1, phase, cuts: p.h > len * 0.5 ? 4 : 1 } satisfies Motion }));
}

/** Parts hanging still from a point at height `top`: they swing as one, stiff, `amp` metres at `len` below it. */
export function swinging(parts: Part[], top: number, len: number, amp: number, axis: 'x' | 'z' = 'z'): Part[] {
  return parts.map((p) => ({ ...p, mv: { ax: 'y', from: top - (p.y + p.h / 2), len: -len, by: axis === 'z' ? [0, 0, amp] : [amp, 0, 0], speed: 1.3 } satisfies Motion }));
}

/** Parts that travel together while somebody works there, `by` either way from where they stand. */
export function working(parts: Part[], by: [number, number, number], speed: number, phase = 0): Part[] {
  return parts.map((p) => {
    // The slide is given in the model's frame; a part is turned by its own `ry` first.
    const c = Math.cos(-(p.ry ?? 0));
    const s = Math.sin(-(p.ry ?? 0));
    if (Math.abs(p.rx ?? 0) > 1e-6 || Math.abs(p.rz ?? 0) > 1e-6) throw new Error('working(): only upright parts');
    return { ...p, mv: { ax: 'y', from: 0, len: 0, by: [by[0] * c + by[2] * s, by[1], -by[0] * s + by[2] * c], speed, phase, work: true } satisfies Motion };
  });
}

/** Tongues of flame: cones (radius, height) round (x, z) whose tips lick about, over a base at y. */
export function flames(x: number, y: number, z: number, r: number, h: number): Part[] {
  const lick = (p: Part, i: number, amp: number): Part => ({ ...p, mv: { ax: 'y', from: -p.h / 2, len: p.h, by: [amp * Math.cos(i * 2.1), amp * 0.9, amp * Math.sin(i * 2.1)], speed: 7.3 + i * 2.2, phase: i * 1.7 } });
  return [
    lick(cone(x, y, z, r, h, 0xff6a1a, 6), 0, r * 0.4),
    lick(cone(x + r * 0.42, y, z - r * 0.22, r * 0.56, h * 0.7, 0xff9a30, 5), 1, r * 0.32),
    lick(cone(x - r * 0.34, y, z + r * 0.36, r * 0.44, h * 0.58, 0xffd860, 5), 2, r * 0.28),
  ];
}

/** Marks the dark panes of a model as windows with somebody behind them: each gets its own number, so they light up one by one. */
export function litPanes(parts: Part[], pane: number = C.WINDOW): Part[] {
  let n = 0;
  return parts.map((p) => (p.c === pane ? { ...p, lit: 0.05 + (((n++ * 0.618034) % 1) * 0.9) } : p));
}

