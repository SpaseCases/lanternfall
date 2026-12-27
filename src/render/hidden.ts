// The faces nobody can see: every building is made of convex parts pushed into each other, so
// about a third of its triangles sit inside a wall or flat on the ground. They are left out when
// a building's geometry is made (once per model), so a richer model costs less to draw.
// A triangle goes only when the whole of it, moved out a hair, is inside one other part, so
// nothing in view can disappear. Moving parts neither hide nor lose anything. A part that comes or
// goes with wear (7p) hides only while it's there: a triangle goes when something covers it at
// every wear its own part is there (11c).

import * as THREE from 'three';
import { armsGeometry } from './heraldry.ts';
import { smoothGeometry, type Kit, type Part, voxelGeometry } from './props.ts';

const OUT = 0.003;
const SLACK = 0.0008;

interface Hull { box: THREE.Box3; planes: number[]; from: number; to: number }

/** `smoothGeometry` without the triangles that no camera above the ground can see. */
export function visibleGeometry(parts: Part[]): THREE.BufferGeometry {
  const g = smoothGeometry(parts);
  const pos = g.getAttribute('position').array as Float32Array;
  const nor = g.getAttribute('normal').array as Float32Array;
  const count = pos.length / 9;
  // The merged triangles come part by part, so a part's own share gives its face planes.
  const hulls: (Hull | null)[] = [];
  const owner = new Uint16Array(count);
  let t = 0;
  for (const [i, p] of parts.entries()) {
    const box = new THREE.Box3();
    const planes: number[] = [];
    for (const end = t + trianglesOf(p); t < end; t++) {
      owner[t] = i;
      const a = t * 9;
      for (let v = a; v < a + 9; v += 3) box.expandByPoint(tmp.set(pos[v]!, pos[v + 1]!, pos[v + 2]!));
      const [x, y, z] = [nor[a]!, nor[a + 1]!, nor[a + 2]!];
      const d = x * pos[a]! + y * pos[a + 1]! + z * pos[a + 2]!;
      let known = x === 0 && y === 0 && z === 0;
      for (let k = 0; k < planes.length && !known; k += 4) known = planes[k]! * x + planes[k + 1]! * y + planes[k + 2]! * z > 0.99999 && Math.abs(planes[k + 3]! - d) < 1e-4;
      if (!known) planes.push(x, y, z, d);
    }
    hulls.push(p.mv || p.arms || p.open || p.s === 'mesh' ? null : { box, planes, from: p.worn ?? 0, to: p.gone ?? Infinity });
  }
  if (t !== count) throw new Error(`hidden.ts: ${count} triangles, ${t} counted`);
  const keep: number[] = [];
  const q = new Float64Array(9);
  for (t = 0; t < count; t++) {
    const p = parts[owner[t]!]!;
    const a = t * 9;
    let hidden = false;
    if (!p.mv) {
      for (let k = 0; k < 9; k++) q[k] = pos[a + k]! + nor[a + (k % 3)]! * OUT;
      hidden = nor[a + 1]! < -0.99 && Math.max(pos[a + 1]!, pos[a + 4]!, pos[a + 7]!) < 0.011;
      const [from, to] = [p.worn ?? 0, p.gone ?? Infinity];
      covers.length = 0;
      for (let h = 0; h < hulls.length && !hidden; h++) {
        const u = hulls[h];
        if (h === owner[t] || !u || u.to <= from || u.from >= to || !within(u, q)) continue;
        if (u.from <= from && u.to >= to) hidden = true;
        else covers.push(u);
      }
      if (!hidden && covers.length > 1) {
        covers.sort((a, b) => a.from - b.from);
        let so = from;
        for (const u of covers) if (u.from <= so && u.to > so) so = u.to;
        hidden = so >= to;
      }
    }
    if (!hidden) keep.push(t);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const n = attr.itemSize * 3;
    const src = (attr as THREE.BufferAttribute).array as Float32Array;
    const dst = new Float32Array(keep.length * n);
    for (const [i, k] of keep.entries()) dst.set(src.subarray(k * n, (k + 1) * n), i * n);
    out.setAttribute(name, new THREE.BufferAttribute(dst, attr.itemSize));
  }
  // 19: where each part's triangles end, for a building that breaks into its parts (fallingView.ts).
  const ends = new Uint32Array(parts.length);
  for (const k of keep) ends[owner[k]!]!++;
  for (let i = 1; i < ends.length; i++) ends[i]! += ends[i - 1]!;
  out.userData.ends = ends;
  g.dispose();
  return out;
}

const tmp = new THREE.Vector3();
const covers: Hull[] = [];

function within(h: Hull, q: Float64Array): boolean {
  const { min, max } = h.box;
  for (let v = 0; v < 9; v += 3) if (q[v]! < min.x - SLACK || q[v]! > max.x + SLACK || q[v + 1]! < min.y - SLACK || q[v + 1]! > max.y + SLACK || q[v + 2]! < min.z - SLACK || q[v + 2]! > max.z + SLACK) return false;
  const p = h.planes;
  for (let k = 0; k < p.length; k += 4) for (let v = 0; v < 9; v += 3) if (p[k]! * q[v]! + p[k + 1]! * q[v + 1]! + p[k + 2]! * q[v + 2]! - p[k + 3]! > SLACK) return false;
  return true;
}

/** How many triangles `smoothGeometry` makes of a part. */
function trianglesOf(p: Part): number {
  if (p.s === 'mesh') return p.v!.length / 9;
  if (p.arms === 'flag' || p.arms === 'shield') { return armsGeometry(p).getAttribute('position').count / 3; }
  const n = p.n ?? 8;
  if (p.s === 'box') return p.mv ? 12 + 8 * ((p.mv.ax === 'x' || p.mv.ax === 'y' ? p.mv.cuts ?? 1 : 1) - 1) : 12;
  if (p.s === 'roof') return 8;
  if (p.s === 'ico' && p.jag === undefined) return 20 * ((p.n ?? 0) + 1) ** 2;
  return solo(p, n);
}

/** Cylinders, cones and broken stones: how many come out isn't fixed, so ask three. */
function solo(p: Part, n: number): number {
  const key = `${p.s}${n}${p.open ? 'o' : ''}${p.t === 0 ? 'z' : ''}${p.s === 'cone' && p.t !== undefined ? 't' : ''}${p.jag ?? ''}`;
  let c = counts.get(key);
  if (c === undefined) {
    const g = smoothGeometry([{ ...p, mv: undefined, lit: undefined, worn: undefined, gone: undefined }]);
    counts.set(key, (c = g.getAttribute('position').count / 3));
    g.dispose();
  }
  return c;
}
const counts = new Map<string, number>();

/** A building's geometry in the look's kit. */
export const modelGeometry = (parts: Part[], kit: Kit, voxel = 0.25): THREE.BufferGeometry => (kit === 'voxel' ? voxelGeometry(parts, voxel) : visibleGeometry(parts));
