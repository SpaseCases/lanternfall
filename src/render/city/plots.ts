// 9c: the earth a building stands on (owner, 2026-12-23: "the brown plots the buildings sit on ... make them merge with
// the ground"). A building stands level at its plot's highest ground; round it the ground itself now rises to it: a flat
// top and a soft bank down to the land, drawn with the valley floor's own material, so grass, paths and snow run over it.

import * as THREE from 'three';
import { GRID, TILE } from '../../sim/config.ts';
import { groundAt } from './terrain.ts';

/** The top of a bank over the ground a building's model stands on (m). Keep it under the 0.03 m of the models' floor
    slabs: at the same height the two flicker (12b: the camp's soil). */
export const BANK_TOP = 0.01;
const SPAN = GRID * TILE;

/** One plot: its middle, its side and the height its building stands at. */
export interface Plot { x: number; z: number; size: number; y: number }

/** Adds a plot's bank: a middle, a rim round the top, a ring half way down and one just under the land. */
function bank(p: Plot, pos: number[], uv: number[], index: number[]): void {
  const base = pos.length / 3;
  const put = (x: number, y: number, z: number): void => void (pos.push(x, y, z), uv.push(x / SPAN, 1 - z / SPAN));
  const top = p.y + BANK_TOP;
  const h = p.size / 2 - 0.1;
  const n = Math.max(2, Math.round(p.size));
  const count = n * 4;
  put(p.x, top, p.z);
  const rim: [number, number, number, number][] = [];
  for (let side = 0; side < 4; side++) for (let i = 0; i < n; i++) {
    // Round the square, starting at a corner; at the corners the bank runs out on the diagonal.
    const u = -h + (2 * h * i) / n;
    const [a, b] = i === 0 ? [-Math.SQRT1_2, Math.SQRT1_2] : [0, 1];
    const turn = ([x, z]: [number, number]): [number, number] => (side === 0 ? [x, z] : side === 1 ? [z, -x] : side === 2 ? [-x, -z] : [-z, x]);
    rim.push([...turn([u, h]), ...turn([a, b])]);
  }
  for (const [x, z] of rim) put(p.x + x, top, p.z + z);
  for (const f of [0.5, 1]) for (const [x, z, dx, dz] of rim) {
    const rise = Math.max(0, top - groundAt(p.x + x, p.z + z));
    const reach = Math.min(Math.max(0.8, rise * 0.7), 0.25 + rise * 1.2) * f;
    const [X, Z] = [p.x + x + dx * reach, p.z + z + dz * reach];
    const g = groundAt(X, Z);
    put(X, f === 1 ? g - 0.04 : Math.max(g + 0.01, g + (top - g) * 0.55), Z);
  }
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    index.push(base, base + 1 + i, base + 1 + j);
    for (const r of [0, 1]) {
      const [a, b, c, d] = [r * count + i, r * count + j, (r + 1) * count + i, (r + 1) * count + j].map((k) => base + 1 + k) as [number, number, number, number];
      index.push(a, c, b, b, c, d);
    }
  }
}

/** The banks of all the plots as one mesh's geometry. */
export function banksGeometry(plots: readonly Plot[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const p of plots) bank(p, pos, uv, index);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
