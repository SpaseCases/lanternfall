// Parts-as-data geometry: every building, tree and prop (src/render/city/) is a list of
// parts, built two ways: flat-shaded low-poly (merged triangles with vertex colours) or
// filled into voxels (only exposed cube faces emitted).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Kit = 'smooth' | 'voxel';

/** One part. x, z: centre; y: base; w along x, d along z, h up. Rotations in radians. */
export interface Part {
  /** ico: an ellipsoid blob w × h × d (bushes, rocks). mesh: its own triangles in `v` (leaves and limbs, city/foliage.ts). */
  s: 'box' | 'cyl' | 'cone' | 'roof' | 'ico' | 'mesh';
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  c: number;
  n?: number;
  /** cyl: top radius as a fraction of the bottom one (tapered towers, trunks). */
  t?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  /** mesh: nine numbers a triangle (added to x, y, z), a colour a triangle, and plain shapes for the voxel look. */
  v?: number[];
  vc?: number[];
  vox?: Part[];
}

const tmpC = new THREE.Color();

/** A `mesh` part: its triangles as given, each its own colour. */
function meshGeometry(p: Part): THREE.BufferGeometry {
  const pos = new Float32Array(p.v!);
  const col = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i]! += p.x;
    pos[i + 1]! += p.y;
    pos[i + 2]! += p.z;
    if (i % 9 === 0) tmpC.setHex(p.vc?.[i / 9] ?? p.c);
    tmpC.toArray(col, i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function partGeometry(p: Part): THREE.BufferGeometry {
  if (p.s === 'mesh') return meshGeometry(p);
  let g: THREE.BufferGeometry;
  if (p.s === 'box') g = new THREE.BoxGeometry(p.w, p.h, p.d);
  else if (p.s === 'cyl') g = new THREE.CylinderGeometry((p.w / 2) * (p.t ?? 1), p.w / 2, p.h, p.n ?? 8);
  else if (p.s === 'cone') g = new THREE.ConeGeometry(p.w / 2, p.h, p.n ?? 8);
  else if (p.s === 'ico') g = new THREE.IcosahedronGeometry(0.5, p.n ?? 0).scale(p.w, p.h, p.d);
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
  if (p.s === 'ico') return (dx / (p.w / 2)) ** 2 + ((dy - p.h / 2) / (p.h / 2)) ** 2 + (dz / (p.d / 2)) ** 2 <= 1;
  if (p.s === 'cyl') return dx * dx + dz * dz <= ((p.w / 2) * (1 - (1 - (p.t ?? 1)) * (dy / p.h))) ** 2;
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
export function voxelGeometry(list: Part[], size = 0.25): THREE.BufferGeometry {
  const parts = list.flatMap((p) => (p.s === 'mesh' ? (p.vox ?? []) : [p]));
  if (parts.length === 0) return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3)).setAttribute('color', new THREE.Float32BufferAttribute([], 3));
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
