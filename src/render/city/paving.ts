// Milestone 11e: worn ground, drawn as one flat `mesh` a yard: uneven flagstones (two triangles a stone, over a
// darker bed that shows in the joints) and straw. They lie within 3 cm of what's under them, so nothing that stands
// there moves. Triangles face up (counter-clockwise from above).

import type { Part } from '../props.ts';
import { C, rng, shade } from './kit.ts';

const MOSS = 0x6b6b46;
export const flat = (v: number[], vc: number[], c: number, w: number, d: number): Part => ({ s: 'mesh', x: 0, y: 0, z: 0, w, h: 0.03, d, c, v, vc, skin: true });

/**
 * Flagstones over a square `s` wide whose bed's top is at y: courses of odd widths, every stone a little out of level.
 * `bare`: the share that is missing; `clear`: no stone is laid where something hides it; `trod` (0 to 1): how worn a place is, paler and lower.
 */
export function flagstones(seed: number, s: number, y: number, size: number, c: number, o: { bare?: number; clear?: (x: number, z: number) => boolean; trod?: (x: number, z: number) => number } = {}): Part {
  const r = rng(seed), v: number[] = [], vc: number[] = [], h = s / 2;
  const rows = Math.round(s / size);
  let z0 = -h;
  for (let i = 0; i < rows; i++) {
    const z1 = i === rows - 1 ? h : -h + ((i + 1 + (r() - 0.5) * 0.3) * s) / rows;
    let x0 = -h - r() * size * 0.5;
    while (x0 < h - 0.08) {
      let x1 = x0 + size * (0.72 + r() * 0.75);
      if (x1 > h - size * 0.4) x1 = h;
      const [a, b] = [Math.max(-h, x0), x1], cx = (a + b) / 2, cz = (z0 + z1) / 2;
      const [k, tone, gone] = [o.trod?.(cx, cz) ?? 0, r(), r() < (o.bare ?? 0.06)];
      x0 = x1;
      if (o.clear?.(cx, cz)) continue;
      const g = (): number => 0.018 + r() * 0.03, up = (): number => y + 0.006 + r() * 0.02 * (1 - k * 0.7);
      const p = [[a + g(), up(), z0 + g()], [a + g(), up(), z1 - g()], [b - g(), up(), z1 - g()], [b - g(), up(), z0 + g()]] as const;
      const col = gone ? shade(MOSS, 0.7 + tone * 0.35) : shade(c, 0.8 + tone * 0.26 + k * 0.16);
      v.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]);
      vc.push(col, tone > 0.8 ? shade(col, 0.93) : col);
    }
    z0 = z1;
  }
  return flat(v, vc, c, s, s);
}

/** Loose straw: `n` stalks thrown about the given spots (x, z, reach). */
export function straw(seed: number, spots: readonly (readonly [number, number, number])[], n: number, y: number, c: number = C.HAY): Part {
  const r = rng(seed), v: number[] = [], vc: number[] = [];
  for (let i = 0; i < n; i++) {
    const [sx, sz, R] = spots[i % spots.length]!;
    const [a, q, t] = [r() * 7, Math.sqrt(r()) * R, r() * 3.2], x = sx + Math.cos(a) * q, z = sz + Math.sin(a) * q;
    const [l, w, h] = [0.11 + r() * 0.12, 0.016 + r() * 0.012, y + 0.008 + r() * 0.016];
    const [ux, uz] = [Math.cos(t), Math.sin(t)];
    const at = (e: number, f: number): number[] => [x + ux * l * e - uz * w * f, h, z + uz * l * e + ux * w * f];
    v.push(...at(-1, -1), ...at(-1, 1), ...at(1, 1), ...at(-1, -1), ...at(1, 1), ...at(1, -1));
    const col = shade(c, 0.78 + r() * 0.34);
    vc.push(col, col);
  }
  return flat(v, vc, c, 1, 1);
}
