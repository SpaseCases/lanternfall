// Buildings, trees and rocks as parts-as-data, built two ways from the same parts:
// flat-shaded low-poly (merged triangles with vertex colours) or filled into voxels
// (only exposed cube faces emitted). M3 look spike; the art pass (M11) replaces the parts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuildingKind } from '../sim/config.ts';

export type Kit = 'smooth' | 'voxel';

/** One part. x, z: centre; y: base; w along x, d along z, h up. Rotations in radians. */
export interface Part {
  s: 'box' | 'cyl' | 'cone' | 'roof';
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  c: number;
  n?: number;
  rx?: number;
  ry?: number;
  rz?: number;
}

const STONE = 0x9d978a;
const STONE_D = 0x7b766c;
const WOOD = 0x7a5232;
const WOOD_D = 0x55381f;
const PLASTER = 0xe6d7b4;
const THATCH = 0xc79f4c;
const ROOF_RED = 0x9a4630;
const SLATE = 0x5b6371;

const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, ry = 0): Part => ({ s: 'box', x, y, z, w, h, d, c, ry });
const cyl = (x: number, y: number, z: number, r: number, h: number, c: number, n = 8): Part => ({ s: 'cyl', x, y, z, w: r * 2, h, d: r * 2, c, n });
const cone = (x: number, y: number, z: number, r: number, h: number, c: number, n = 8): Part => ({ s: 'cone', x, y, z, w: r * 2, h, d: r * 2, c, n });
const roof = (x: number, y: number, z: number, w: number, h: number, d: number, c: number): Part => ({ s: 'roof', x, y, z, w, h, d, c });

function merlonRing(half: number, y: number, per: number, size: number, c: number): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < per; i++) {
    const t = -half + ((i + 0.5) / per) * half * 2;
    out.push(box(t, y, -half, size, size, size, c), box(t, y, half, size, size, size, c));
    if (i > 0 && i < per - 1) out.push(box(-half, y, t, size, size, size, c), box(half, y, t, size, size, size, c));
  }
  return out;
}

export const BUILDING_PARTS: Record<BuildingKind, Part[]> = {
  keep: [
    box(0, 0, 0, 5.0, 6.2, 5.0, STONE),
    box(0, 0, 0, 5.4, 0.6, 5.4, STONE_D),
    ...merlonRing(2.3, 6.2, 5, 0.55, STONE),
    ...[-2.35, 2.35].flatMap((x) => [-2.35, 2.35].flatMap((z) => [cyl(x, 0, z, 0.85, 7.4, STONE_D), cone(x, 7.4, z, 1.05, 1.7, SLATE)])),
    box(0, 0, 2.55, 1.2, 2.1, 0.2, WOOD_D),
    box(0, 6.2, 0, 1.6, 1.8, 1.6, STONE_D),
    roof(0, 8.0, 0, 1.9, 1.1, 1.9, SLATE),
  ],
  house: [
    box(0, 0, 0, 3.0, 2.0, 2.4, PLASTER),
    ...[-1.45, 1.45].flatMap((x) => [-1.15, 1.15].map((z) => box(x, 0, z, 0.18, 2.0, 0.18, WOOD_D))),
    box(0, 1.85, 0, 3.1, 0.15, 2.5, WOOD_D),
    roof(0, 2.0, 0, 3.4, 1.5, 3.0, THATCH),
    box(0, 0, 1.22, 0.7, 1.3, 0.1, WOOD_D),
    box(0.9, 2.2, -0.5, 0.4, 1.2, 0.4, STONE_D),
  ],
  woodcutter: [
    box(-0.3, 0, 0, 2.2, 1.8, 2.2, WOOD),
    roof(-0.3, 1.8, 0, 2.6, 1.0, 2.6, WOOD_D),
    ...[0.4, 0.75, 1.1].flatMap((z, i) => [{ s: 'cyl' as const, x: 1.25, y: 0.2 + (i === 1 ? 0.3 : 0), z: z - 0.4, w: 0.4, h: 1.4, d: 0.4, c: i === 1 ? 0x8b6340 : WOOD, n: 6, rz: Math.PI / 2 }]),
    cyl(1.1, 0, -0.9, 0.3, 0.45, 0x6a4628, 7),
  ],
  quarry: [
    box(-0.6, 0, -0.4, 1.6, 0.9, 1.3, STONE_D, 0.3),
    box(0.8, 0, 0.5, 1.1, 0.6, 1.0, STONE, -0.4),
    box(0.2, 0, -0.9, 0.7, 1.2, 0.8, STONE, 0.7),
    box(-0.9, 0, 0.9, 0.6, 0.45, 0.6, 0xb0aa9c),
    box(0.9, 0, -0.6, 0.5, 0.4, 0.5, 0xb0aa9c, 0.5),
  ],
  wall: [
    box(0, 0, 0, 2.0, 2.7, 1.3, STONE),
    box(0, 0, 0, 2.05, 0.4, 1.4, STONE_D),
    ...[-0.6, 0.6].flatMap((x) => [-0.42, 0.42].map((z) => box(x, 2.7, z, 0.5, 0.55, 0.45, STONE))),
  ],
  gate: [
    box(-0.8, 0, 0, 0.5, 3.8, 1.5, STONE_D),
    box(0.8, 0, 0, 0.5, 3.8, 1.5, STONE_D),
    box(0, 2.9, 0, 2.0, 0.9, 1.5, STONE),
    box(0, 0, 0, 1.1, 2.9, 0.25, WOOD_D),
    box(0, 1.2, 0.14, 1.1, 0.12, 0.05, 0x3a3a3a),
    box(0, 2.2, 0.14, 1.1, 0.12, 0.05, 0x3a3a3a),
  ],
  tower: [
    cyl(0, 0, 0, 0.85, 6.3, STONE, 8),
    cyl(0, 0, 0, 0.95, 0.5, STONE_D, 8),
    cyl(0, 6.3, 0, 1.0, 0.35, WOOD_D, 8),
    ...[0, 1, 2, 3].map((i) => box(Math.cos(i * Math.PI / 2 + 0.785) * 0.8, 6.65, Math.sin(i * Math.PI / 2 + 0.785) * 0.8, 0.14, 0.8, 0.14, WOOD_D)),
    cone(0, 7.4, 0, 1.25, 1.5, ROOF_RED, 8),
  ],
};

export const TREE_TRUNK: Part[] = [cyl(0, 0, 0, 0.22, 1.8, WOOD, 6)];
export const TREE_CANOPY: Part[] = [cone(0, 1.2, 0, 1.6, 2.8, 0xffffff, 7), cone(0, 2.8, 0, 1.15, 2.4, 0xf2f2f2, 7)];

const tmpC = new THREE.Color();

function partGeometry(p: Part): THREE.BufferGeometry {
  let g: THREE.BufferGeometry;
  if (p.s === 'box') g = new THREE.BoxGeometry(p.w, p.h, p.d);
  else if (p.s === 'cyl') g = new THREE.CylinderGeometry(p.w / 2, p.w / 2, p.h, p.n ?? 8);
  else if (p.s === 'cone') g = new THREE.ConeGeometry(p.w / 2, p.h, p.n ?? 8);
  else {
    // Gable roof: ridge along x.
    const hw = p.w / 2;
    const hd = p.d / 2;
    const hy = p.h / 2;
    const v = [
      [-hw, -hy, -hd], [hw, -hy, -hd], [hw, hy, 0], [-hw, hy, 0], // back slope
      [hw, -hy, hd], [-hw, -hy, hd], [-hw, hy, 0], [hw, hy, 0], // front slope
    ];
    const pos: number[] = [];
    const quad = (a: number, b: number, c: number, d: number): void => {
      for (const i of [a, b, c, a, c, d]) pos.push(...v[i]!);
    };
    quad(0, 3, 2, 1);
    quad(4, 7, 6, 5);
    pos.push(...v[0]!, ...v[1]!, ...v[4]!, ...v[0]!, ...v[4]!, ...v[5]!); // underside
    pos.push(-hw, -hy, -hd, -hw, -hy, hd, -hw, hy, 0); // gable ends
    pos.push(hw, -hy, hd, hw, -hy, -hd, hw, hy, 0);
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  }
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g.rotateX(p.rx ?? 0);
  g.rotateZ(p.rz ?? 0);
  g.rotateY(p.ry ?? 0);
  // Base at y (a part lying on its side keeps its centre at y + half its thickness).
  const lying = Math.abs(p.rz ?? 0) > 0.1 || Math.abs(p.rx ?? 0) > 0.1;
  g.translate(p.x, p.y + (lying ? p.w / 2 : p.h / 2), p.z);
  tmpC.setHex(p.c);
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) tmpC.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Low-poly: merged, flat-shaded, vertex-coloured. */
export function smoothGeometry(parts: Part[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts.map(partGeometry))!;
  g.computeVertexNormals();
  return g;
}

function inside(p: Part, x: number, y: number, z: number): boolean {
  // Into the part's own frame.
  let dx = x - p.x;
  let dz = z - p.z;
  const lying = Math.abs(p.rz ?? 0) > 0.1;
  let dy = y - p.y;
  if (p.ry) {
    const c = Math.cos(-p.ry);
    const s = Math.sin(-p.ry);
    [dx, dz] = [dx * c + dz * s, -dx * s + dz * c];
  }
  if (lying) {
    // Lying cylinder along x: radius in (y, z), length along x.
    const r = p.w / 2;
    const cy = dy - r;
    return Math.abs(dx) <= p.h / 2 && cy * cy + dz * dz <= r * r;
  }
  if (dy < 0 || dy > p.h) return false;
  if (p.s === 'box') return Math.abs(dx) <= p.w / 2 && Math.abs(dz) <= p.d / 2;
  if (p.s === 'cyl') return dx * dx + dz * dz <= (p.w / 2) ** 2;
  if (p.s === 'cone') {
    const r = (p.w / 2) * (1 - dy / p.h);
    return dx * dx + dz * dz <= r * r;
  }
  return Math.abs(dx) <= p.w / 2 && Math.abs(dz) <= (p.d / 2) * (1 - dy / p.h);
}

const FACES: [number, number, number, number[][]][] = [
  [1, 0, 0, [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
  [-1, 0, 0, [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
  [0, 1, 0, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
  [0, -1, 0, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [0, 0, 1, [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]],
  [0, 0, -1, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
];

function jitter(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Voxel: every part filled at `size`, later parts win, exposed faces only, a little colour noise per voxel. */
export function voxelGeometry(parts: Part[], size = 0.25): THREE.BufferGeometry {
  const box3 = new THREE.Box3();
  for (const p of parts) {
    const r = Math.max(p.w, p.d, p.s === 'cyl' && p.rz ? p.h : 0) / 2 + 0.01;
    box3.expandByPoint(new THREE.Vector3(p.x - r - (p.rz ? p.h / 2 : 0), p.y, p.z - r));
    box3.expandByPoint(new THREE.Vector3(p.x + r + (p.rz ? p.h / 2 : 0), p.y + Math.max(p.h, p.w), p.z + r));
  }
  const x0 = Math.floor(box3.min.x / size);
  const z0 = Math.floor(box3.min.z / size);
  const nx = Math.ceil(box3.max.x / size) - x0;
  const ny = Math.ceil(box3.max.y / size);
  const nz = Math.ceil(box3.max.z / size) - z0;
  const cell = new Int32Array(nx * ny * nz).fill(-1);
  const at = (i: number, j: number, k: number): number => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : cell[(j * nz + k) * nx + i]!);
  for (let j = 0; j < ny; j++) {
    for (let k = 0; k < nz; k++) {
      for (let i = 0; i < nx; i++) {
        const x = (x0 + i + 0.5) * size;
        const y = (j + 0.5) * size;
        const z = (z0 + k + 0.5) * size;
        for (let p = parts.length - 1; p >= 0; p--) {
          if (inside(parts[p]!, x, y, z)) {
            cell[(j * nz + k) * nx + i] = p;
            break;
          }
        }
      }
    }
  }
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (let j = 0; j < ny; j++) {
    for (let k = 0; k < nz; k++) {
      for (let i = 0; i < nx; i++) {
        const p = at(i, j, k);
        if (p < 0) continue;
        c.setHex(parts[p]!.c).multiplyScalar(0.9 + jitter(x0 + i, j, z0 + k) * 0.16);
        for (const [fx, fy, fz, quad] of FACES) {
          if (at(i + fx, j + fy, k + fz) >= 0) continue;
          const corners = quad.map((q) => [(x0 + i + q[0]!) * size, (j + q[1]!) * size, (z0 + k + q[2]!) * size]);
          for (const t of [0, 1, 2, 0, 2, 3]) {
            pos.push(...corners[t]!);
            nor.push(fx, fy, fz);
            col.push(c.r, c.g, c.b);
          }
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export function buildGeometry(parts: Part[], kit: Kit, voxel = 0.25): THREE.BufferGeometry {
  return kit === 'voxel' ? voxelGeometry(parts, voxel) : smoothGeometry(parts);
}
