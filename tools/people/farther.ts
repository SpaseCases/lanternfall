// The villagers' far version: the same rigged figure with a quarter of the triangles, for anyone a
// few pixels tall. Small parts go, then edges fold up onto one of their own ends (so bones, dyes
// and colours carry over untouched), the flattest first (quadric error).

import { add, cross, dot, len, mad, mul, norm, sub, type V3 } from './mesh.ts';
import type { Skinned } from './crowdBin.ts';

/** Never seen from far off. */
const SMALL = new Set(['thumb', 'finger', 'button', 'handle', 'collar', 'pouch', 'flap', 'strap', 'haft', 'axehead', 'axeedge', 'ear', 'lash', 'mouth', 'brow', 'eye', 'lace', 'slit', 'pin', 'sheath', 'buckle', 'placket', 'nape', 'feather', 'load', 'edge', 'tail', 'knot', 'fringe', 'arrow', 'fletch']);
/** The tool still has to show while someone works with it. */
const TOOL = new Set(['haft', 'axehead', 'toolhaft', 'toolhead', 'tooledge', 'toolload']);

/** Thin or small parts that have to hold together count for more than their size. */
const DEAR: Record<string, number> = { staff: 60, haft: 40, axehead: 20, toolhaft: 60, toolhead: 14, tooledge: 6, toolload: 4, palm: 14, cuff: 8, undersleeve: 8, forearm: 6, wraps: 5, plait: 16, beard: 5, moustache: 4, neck: 4, face: 3, hair: 2.5, hood: 2.5, hat: 2, trim: 3, shoe: 2.5, basket: 3, apron: 2 };

type Quad = Float64Array; // symmetric 4x4: 10 numbers
const quad = (n: V3, d: number, w: number): Quad => Float64Array.of(n[0] * n[0] * w, n[0] * n[1] * w, n[0] * n[2] * w, n[0] * d * w, n[1] * n[1] * w, n[1] * n[2] * w, n[1] * d * w, n[2] * n[2] * w, n[2] * d * w, d * d * w);
const cost = (q: Quad, p: V3): number => {
  const [x, y, z] = p;
  return q[0]! * x * x + 2 * q[1]! * x * y + 2 * q[2]! * x * z + 2 * q[3]! * x + q[4]! * y * y + 2 * q[5]! * y * z + 2 * q[6]! * y + q[7]! * z * z + 2 * q[8]! * z + q[9]!;
};

export function farther(cs: Skinned[], want: number): Skinned[] {
  const keep = cs.filter((c) => !SMALL.has(c.part) || TOOL.has(c.part));
  // Corners at one place in one part are one vertex.
  const at = new Map<string, number>();
  const verts: Skinned[] = [];
  const faces: number[][] = [];
  for (let i = 0; i < keep.length; i += 3) {
    const f = [0, 1, 2].map((j) => {
      const c = keep[i + j]!;
      const k = `${c.part},${c.slot},${c.pos.map((v) => Math.round(v * 3000)).join()}`;
      let v = at.get(k);
      if (v === undefined) at.set(k, (v = verts.length)), verts.push({ ...c });
      return v;
    });
    if (f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]) faces.push(f);
  }
  const Q = verts.map(() => new Float64Array(10) as Quad);
  const plus = (a: Quad, b: Quad): void => { for (let i = 0; i < 10; i++) a[i]! += b[i]!; };
  const normal = (f: number[]): V3 => cross(sub(verts[f[1]!]!.pos, verts[f[0]!]!.pos), sub(verts[f[2]!]!.pos, verts[f[0]!]!.pos));
  const edges = new Map<string, number>();
  const ek = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);
  for (const f of faces) {
    const n = normal(f), a = len(n);
    if (a < 1e-12) continue;
    const u = mul(n, 1 / a);
    const q = quad(u, -dot(u, verts[f[0]!]!.pos), a * (DEAR[verts[f[0]!]!.part] ?? 1));
    for (const v of f) plus(Q[v]!, q);
    for (let i = 0; i < 3; i++) { const k = ek(f[i]!, f[(i + 1) % 3]!); edges.set(k, (edges.get(k) ?? 0) + 1); }
  }
  // Open rims (hems, brims, sleeve ends) hold their line.
  for (const f of faces)
    for (let i = 0; i < 3; i++) {
      const a = f[i]!, b = f[(i + 1) % 3]!;
      if (edges.get(ek(a, b)) !== 1) continue;
      const e = sub(verts[b]!.pos, verts[a]!.pos);
      const u = norm(cross(e, normal(f)));
      const q = quad(u, -dot(u, verts[a]!.pos), dot(e, e) * 3 * (DEAR[verts[a]!.part] ?? 1));
      plus(Q[a]!, q);
      plus(Q[b]!, q);
    }
  let alive = faces.map((f) => [...f]);
  const colour = (a: Skinned, b: Skinned): number => Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]);
  while (alive.length > want) {
    const near = new Map<number, number[][]>();
    for (const f of alive) for (const v of f) { const l = near.get(v); if (l) l.push(f); else near.set(v, [f]); }
    const seen = new Set<string>();
    const moves: { from: number; to: number; e: number }[] = [];
    for (const f of alive)
      for (let i = 0; i < 3; i++) {
        const a = f[i]!, b = f[(i + 1) % 3]!, k = ek(a, b);
        if (seen.has(k)) continue;
        seen.add(k);
        const q = new Float64Array(Q[a]!) as Quad;
        plus(q, Q[b]!);
        const l = len(sub(verts[a]!.pos, verts[b]!.pos));
        const bones = verts[a]!.a === verts[b]!.a ? 0 : 1;
        const extra = (DEAR[verts[a]!.part] ?? 1) * l * l * l * (0.02 + 0.03 * bones + 0.25 * colour(verts[a]!, verts[b]!));
        const ea = cost(q, verts[b]!.pos), eb = cost(q, verts[a]!.pos);
        moves.push(ea <= eb ? { from: a, to: b, e: ea + extra } : { from: b, to: a, e: eb + extra });
      }
    moves.sort((x, y) => x.e - y.e);
    // A batch of the cheapest moves that don't touch each other.
    const touched = new Set<number>();
    const to = new Map<number, number>();
    let gone = 0;
    const room = Math.max(1, Math.min(alive.length - want, Math.ceil(alive.length * 0.06)));
    for (const m of moves) {
      if (gone >= room) break;
      const ring = near.get(m.from)!;
      if (ring.some((f) => f.some((v) => touched.has(v))) || touched.has(m.to)) continue;
      // No face may turn over.
      const bad = ring.some((f) => {
        if (f.includes(m.to)) return false;
        const g = f.map((v) => (v === m.from ? m.to : v));
        const n0 = normal(f), n1 = normal(g);
        return dot(n0, n1) < 0.2 * len(n0) * len(n1);
      });
      if (bad) continue;
      for (const f of ring) { for (const v of f) touched.add(v); if (f.includes(m.to)) gone++; }
      touched.add(m.to);
      to.set(m.from, m.to);
      plus(Q[m.to]!, Q[m.from]!);
    }
    if (!to.size) break;
    alive = alive.map((f) => f.map((v) => to.get(v) ?? v)).filter((f) => f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]);
  }
  // Soft normals again, with creases.
  const by = new Map<number, V3[]>();
  for (const f of alive) for (const v of f) { const l = by.get(v); const n = normal(f); if (l) l.push(n); else by.set(v, [n]); }
  return alive.flatMap((f) => {
    const me = norm(normal(f));
    return f.map((v) => {
      let n: V3 = [0, 0, 0];
      for (const o of by.get(v)!) if (dot(norm(o), me) > 0.5) n = add(n, o);
      return { ...verts[v]!, nor: norm(mad(n, me, 1e-9)) };
    });
  });
}
