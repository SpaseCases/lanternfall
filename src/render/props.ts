// Parts-as-data geometry: every building, tree and prop (src/render/city/) is a list of
// parts, built two ways: flat-shaded low-poly (merged triangles with vertex colours) or
// filled into voxels (only exposed cube faces emitted).

import * as THREE from 'three';
import { armsAttribute, armsGeometry, dyed } from './heraldry.ts';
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
  /** cyl: top radius as a fraction of the bottom one (tapered towers, trunks). cone: pointed at both ends, widest at this share of its height (an ear of grain). */
  t?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  /** mesh: nine numbers a triangle (added to x, y, z), a colour a triangle, and plain shapes for the voxel look. */
  v?: number[];
  vc?: number[];
  vox?: Part[];
  /** A loose thing (barrel, crate, lantern post, cart): its parts share a number, and the clip check keeps it out of everything else. */
  g?: number;
  /** A door you walk out of (front +z before `ry`): the clip check keeps the ground before it free. */
  door?: boolean;
  /** ico: a broken lump instead of an even one: its own number, which decides where it split. */
  jag?: number;
  /** cyl, cone: no end faces, for an end that is always buried (a model drawn hundreds of times). */
  open?: boolean;
  /** Moves in the shader (src/render/city/moving.ts): cloth in the wind, flames, hoists. The part is drawn at rest here. */
  mv?: Motion;
  /** A window pane that may light up at night: its own number, 0 to 1 (exclusive of 0), which decides on which nights. */
  lit?: number;
  /** 7p: there only from this much wear on, or only until it (city/wearing.ts). */
  worn?: number;
  gone?: number;
  /** 11: a roof's pieces laid on the part under it (city/roofing.ts): the clip check looks at that part instead. */
  skin?: boolean;
  /** 11: the core under such pieces: they lie up to 5 cm over it, so a corner that stands out of it less than 3 cm doesn't show. */
  laid?: boolean;
  /** 9j: a box that shows the town's crest on its +z and -z faces: a flag (cut to the crest's own shape, from its `mv`'s fixed edge), a shield, or hung cloth. */
  arms?: 'flag' | 'shield' | 'cloth';
}

/**
 * How a part moves: every point slides along `by` (metres, in the part's own frame) on a slow wave,
 * by the share u it lies away from its fixed edge: 0 at `from`, 1 at `from + len` along `ax`,
 * both measured from the part's centre. `len` 0: the whole part moves as one.
 */
export interface Motion {
  ax: 'x' | 'y';
  from: number;
  len: number;
  by: [number, number, number];
  /** Radians per second, and how far the wave lags at u = 1 (a ripple running out along a flag). */
  speed: number;
  lag?: number;
  phase?: number;
  /** Only while somebody works there (else it moves with the wind setting). */
  work?: boolean;
  /** Presses into what it rests on (a bellows' board into its bag): the clip check lets it. */
  squash?: boolean;
  /** Cuts along `ax`, so cloth bends. */
  cuts?: number;
  /** 11: cloth that follows the weather: a flag from its pole (`flagAt` in city/moving.ts, along x), or hung from its top. */
  cloth?: 'flag' | 'hung';
  /** 9b: turns instead of sliding: round this point (x, y in the model's own frame), about z, while somebody works there. `speed`: radians a second. */
  spin?: [number, number];
}

const tmpC = new THREE.Color();

/** A `mesh` part: its triangles as given, turned by `ry`, each its own colour. */
function meshGeometry(p: Part): THREE.BufferGeometry {
  const pos = new Float32Array(p.v!);
  if (p.ry) {
    const [c, s] = [Math.cos(p.ry), Math.sin(p.ry)];
    for (let i = 0; i < pos.length; i += 3) {
      const [x, z] = [pos[i]!, pos[i + 2]!];
      pos[i] = x * c + z * s;
      pos[i + 2] = z * c - x * s;
    }
  }
  const col = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i]! += p.x;
    pos[i + 1]! += p.y;
    pos[i + 2]! += p.z;
    if (i % 9 === 0) tmpC.setHex(dyed(p.vc?.[i / 9] ?? p.c));
    tmpC.toArray(col, i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/**
 * A broken stone filling w × h × d: the hull of a few points thrown unevenly round a lump, so no
 * two faces match (an `ico` is a die). It sits on a broad foot: a ring of corners at the bottom,
 * another round its middle, a smaller broken top. Convex like every part. 11 points: 18 triangles or fewer.
 */
function brokenStone(seed: number, w: number, h: number, d: number): THREE.BufferGeometry {
  let a = (seed * 7919 + 17) >>> 0;
  const r = (): number => ((a = (Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
  const pts: THREE.Vector3[] = [];
  // Corners in the ring, its height and how much that varies, how far out they stand.
  for (const [n, y, dy, k0, k1] of [[5, -1, 0.1, 0.92, 1], [3, -0.05, 0.5, 0.62, 0.78], [3, 0.8, 0.45, 0.25, 0.55]] as const) {
    const turn = r() * 6;
    for (let i = 0; i < n; i++) {
      const t = turn + ((i + (r() - 0.5) * 0.6) / n) * Math.PI * 2;
      const k = k0 + (k1 - k0) * r();
      pts.push(new THREE.Vector3(Math.cos(t) * k, y + dy * (r() - 0.3), Math.sin(t) * k));
    }
  }
  const b = new THREE.Box3().setFromPoints(pts);
  const size = b.getSize(new THREE.Vector3());
  const mid = b.getCenter(new THREE.Vector3());
  for (const q of pts) q.sub(mid).divide(size).multiply(new THREE.Vector3(w, h, d));
  const pos: number[] = [];
  const n = new THREE.Vector3();
  const u = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) for (let j = 0; j < pts.length; j++) for (let k = 0; k < pts.length; k++) {
    if (j <= i || k <= i || j === k) continue; // each face once, starting at its lowest corner
    n.subVectors(pts[j]!, pts[i]!).cross(u.subVectors(pts[k]!, pts[i]!));
    if (pts.every((q, m) => m === i || m === j || m === k || u.subVectors(q, pts[i]!).dot(n) < 0)) pos.push(...pts[i]!.toArray(), ...pts[j]!.toArray(), ...pts[k]!.toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** Two cones base to base, `at` of the way up. */
function spindle(r: number, h: number, n: number, at: number): THREE.BufferGeometry {
  const ring = Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2) * r, (at - 0.5) * h, Math.cos((i / n) * Math.PI * 2) * r]);
  const pos = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % n]!;
    return [...a, ...b, 0, h / 2, 0, ...b, ...a, 0, -h / 2, 0];
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

function partGeometry(p: Part, extra = false, ages = false, crested = false): THREE.BufferGeometry {
  if (p.s === 'mesh') {
    const m = meshGeometry(p);
    if (extra) motionAttributes(m, p);
    if (ages) wearAttribute(m, p);
    if (crested) armsAttribute(m, p);
    return m;
  }
  let g: THREE.BufferGeometry;
  const cuts = p.mv?.cuts ?? 1;
  if (p.arms === 'flag' || p.arms === 'shield') g = armsGeometry(p);
  else if (p.s === 'box') g = new THREE.BoxGeometry(p.w, p.h, p.d, p.mv?.ax === 'x' ? cuts : 1, p.mv?.ax === 'y' ? cuts : 1);
  else if (p.s === 'cyl') g = new THREE.CylinderGeometry((p.w / 2) * (p.t ?? 1), p.w / 2, p.h, p.n ?? 8, 1, p.open);
  else if (p.s === 'cone' && p.t !== undefined) g = spindle(p.w / 2, p.h, p.n ?? 8, p.t);
  else if (p.s === 'cone') g = new THREE.ConeGeometry(p.w / 2, p.h, p.n ?? 8, 1, p.open);
  else if (p.s === 'ico' && p.jag !== undefined) g = brokenStone(p.jag, p.w, p.h, p.d);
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
  if (crested) armsAttribute(g, p);
  if (extra) motionAttributes(g, p);
  g.rotateX(p.rx ?? 0);
  g.rotateZ(p.rz ?? 0);
  g.rotateY(p.ry ?? 0);
  // Base at y (a part lying on its side keeps its centre at y + half its thickness).
  const lying = Math.abs(p.rz ?? 0) > 0.1 || Math.abs(p.rx ?? 0) > 0.1;
  g.translate(p.x, p.y + (lying ? p.w / 2 : p.h / 2), p.z);
  tmpC.setHex(dyed(p.c));
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) tmpC.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (extra && p.mv?.spin) spinAttributes(g, p.mv.spin);
  if (ages) wearAttribute(g, p);
  return g;
}

/** 9b: a turning part: `mv` is each point's arm from the hub, and a pane number below 0 tells the shader so. */
function spinAttributes(g: THREE.BufferGeometry, [x, y]: [number, number]): void {
  const pos = g.getAttribute('position');
  const mv = g.getAttribute('mv') as THREE.BufferAttribute;
  const mw = g.getAttribute('mw') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) mv.setXYZW(i, pos.getX(i) - x, pos.getY(i) - y, 0, 0), mw.setXY(i, 0, -1);
}

/** `wr`: the wear a part shows from, and the wear it's gone from (0: never). */
function wearAttribute(g: THREE.BufferGeometry, p: Part): void {
  g.setAttribute('wr', new THREE.BufferAttribute(Float32Array.from({ length: g.getAttribute('position').count * 2 }, (_, i) => (i % 2 ? p.gone : p.worn) ?? 0), 2));
}

const UP = new THREE.Vector3(0, 1, 0);
/** 11: in the pane's place (0 to 1, below 0 turning): this corner is hung cloth, or a flag, whose `mv` is its distance from the pole along the way it faces, and its length. */
export const MW_HUNG = 2, MW_FLAG = 3;
/** `mv`: how far and which way each point moves, and its phase; `mw`: the speed (below 0: only while working) and the pane's number. */
function motionAttributes(g: THREE.BufferGeometry, p: Part): void {
  const pos = g.getAttribute('position');
  const mv = new Float32Array(pos.count * 4);
  const mw = new Float32Array(pos.count * 2);
  const m = p.mv;
  const by = new THREE.Vector3();
  if (m) by.set(...m.by).applyMatrix4(new THREE.Matrix4().makeRotationY(p.ry ?? 0).multiply(new THREE.Matrix4().makeRotationZ(p.rz ?? 0)).multiply(new THREE.Matrix4().makeRotationX(p.rx ?? 0)));
  for (let i = 0; i < pos.count; i++) {
    if (m) {
      if (m.cloth === 'flag') {
        // How far from the pole, which way the cloth faces, and its length (below 0: it flies toward -x).
        by.set(0, 0, 1).applyAxisAngle(UP, p.ry ?? 0).multiplyScalar(Math.max(0, (pos.getX(i) - m.from) * Math.sign(m.len)));
        mv.set([by.x, by.y, by.z, m.len], i * 4);
        mw.set([m.speed, MW_FLAG], i * 2);
        continue;
      }
      const u = m.len === 0 ? 1 : Math.max(0, ((m.ax === 'x' ? pos.getX(i) : pos.getY(i)) - m.from) / m.len);
      mv.set([by.x * u, by.y * u, by.z * u, (m.phase ?? 0) - (m.lag ?? 0) * u], i * 4);
      mw[i * 2] = m.work ? -m.speed : m.speed;
    }
    mw[i * 2 + 1] = m?.cloth ? MW_HUNG : (p.lit ?? 0);
  }
  g.setAttribute('mv', new THREE.BufferAttribute(mv, 4));
  g.setAttribute('mw', new THREE.BufferAttribute(mw, 2));
}

/** Low-poly: merged, flat-shaded, vertex-coloured. Models with nothing moving and no panes carry no extra data. */
export function smoothGeometry(parts: Part[]): THREE.BufferGeometry {
  const extra = parts.some((p) => p.mv || p.lit);
  const ages = parts.some((p) => p.worn !== undefined || p.gone !== undefined);
  const crested = parts.some((p) => p.arms);
  const g = mergeGeometries(parts.map((p) => partGeometry(p, extra, ages, crested)))!;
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
    const v = dy / p.h;
    const r = (p.w / 2) * (p.t !== undefined && v < p.t ? v / p.t : (1 - v) / (1 - (p.t ?? 0)));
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
        c.setHex(dyed(parts[p]!.c)).multiplyScalar(0.9 + jitter(x0 + i, j, z0 + k) * 0.16);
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
