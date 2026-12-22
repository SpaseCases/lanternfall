// 7g: the war horse's armour, over its saddle and bridle: a steel face plate (chanfron) with the crest's boss, a
// mail cover on the neck, and a cloth trapper in two halves in the crest's colours. The cloth ends above elbow and
// stifle, so the legs swing free. Built on the horse at rest like the tack; the horse itself is never changed.

import { add, cross, dot, mad, mul, norm, shade, smooth, sub, type Col, type V3 } from '../mesh.ts';
import { BRASS, MAIL, MAIL_D, STEEL } from './figure.ts';
import { Solid } from './rein.ts';
import { mp } from './rig.ts';
import { RIDE, type RigMesh, type SkinFn } from './skin.ts';
import { boss, clear, Coat, drape, follow, moments, RIDDEN, soft, type Armour, HEAD, medal, type TackLook } from './tack.ts';

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t, DEG = Math.PI / 180;

interface Sheet { name: string; kind: string; lift: number; th: number; most?: number; hair?: boolean; col: (i: number, j: number) => Col; edge: Col; on: SkinFn; rigid?: boolean; lined?: Col; bump?: (i: number, j: number) => number; /** Lays a point over what is already there. */ over?: (p: V3, clear: number) => V3 }
/** A sheet lying on the hide: `at` are points on or near it. Returns its outer points. */
function sheet(m: RigMesh, c: Coat, at: V3[][], o: Sheet): V3[][] {
  const R = at.length, C = at[0]!.length, hit = at.map((r) => r.map((p) => c.near(p))), I = (i: number): number => Math.max(0, Math.min(R - 1, i)), J = (j: number): number => Math.max(0, Math.min(C - 1, j));
  let n = hit.map((r) => r.map((h) => h.n));
  for (let k = 0; k < 2; k++) n = n.map((r, i) => r.map((v, j) => norm(add(mul(v, 2), add(add(n[I(i - 1)]![j]!, n[I(i + 1)]![j]!), add(r[J(j - 1)]!, r[J(j + 1)]!))))));
  const p = hit.map((r, i) => r.map((h, j) => mad(h.p, n[i]![j]!, o.lift + (o.bump?.(i, j) ?? 0))));
  // Between its points too.
  for (let k = 0; k < 6; k++) for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < C; j++) for (const [u, v] of [[0.5, 0], [0, 0.5], [0.5, 0.5], [0.25, 0.25], [0.75, 0.75], [0.25, 0.75], [0.75, 0.25]] as const) {
    const q = [[i, j, (1 - u) * (1 - v)], [i + 1, j, u * (1 - v)], [i, j + 1, (1 - u) * v], [i + 1, j + 1, u * v]] as [number, number, number][];
    const h = c.near(q.reduce((a, [x, y, w]) => mad(a, p[x]![y]!, w), [0, 0, 0] as V3)), short = o.lift * 0.75 - h.d;
    if (short > 0 && h.d > -0.05) for (const [x, y, w] of q) if (w > 0.1) p[x]![y] = mad(p[x]![y]!, n[x]![y]!, short * 0.7);
  }
  if (!o.rigid) clear(p, (i, j) => n[i]![j]!, o.on, o.lift * 0.6, false, o.most ?? 0.04, o.hair);
  if (o.over) {
    for (let k = 0; k < 8; k++) for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < C; j++) for (const [u, v] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5], [0.25, 0.25], [0.75, 0.75], [0.25, 0.75], [0.75, 0.25], [1, 1]] as const) {
      const q = [[i, j, (1 - u) * (1 - v)], [i + 1, j, u * (1 - v)], [i, j + 1, (1 - u) * v], [i + 1, j + 1, u * v]] as [number, number, number][], a = q.reduce((a, [x, y, w]) => mad(a, p[x]![y]!, w), [0, 0, 0] as V3), d = sub(o.over(a, 0.006), a);
      if (dot(d, d) > 1e-10) for (const [x, y, w] of q) if (w > 0.1) p[x]![y] = add(p[x]![y]!, d);
    }
  }
  const top = p.map((r, i) => r.map((v, j) => mad(v, n[i]![j]!, o.th)));
  m.kind = o.kind; m.skin = o.on;
  const face = (a: V3, b: V3, q: V3, d: V3, want: V3, k: Col): void => { for (const [x, y, z] of [[a, b, q], [a, q, d]] as [V3, V3, V3][]) if (dot(cross(sub(y, x), sub(z, x)), want) > 0) m.tri(x, y, z, k); else m.tri(x, z, y, k); };
  m.part(o.name, 32, true);
  for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < C; j++) face(top[i]![j]!, top[i + 1]![j]!, top[i + 1]![j + 1]!, top[i]![j + 1]!, n[i]![j]!, o.col(i, j));
  m.part(`${o.name}-edge`, 32, true);
  const rim: [number, number][] = [];
  for (let j = 0; j < C; j++) rim.push([0, j]);
  for (let i = 1; i < R; i++) rim.push([i, C - 1]);
  for (let j = C - 2; j >= 0; j--) rim.push([R - 1, j]);
  for (let i = R - 2; i >= 0; i--) rim.push([i, 0]);
  const mid = mul(p.flat().reduce((a, b) => add(a, b), [0, 0, 0] as V3), 1 / (R * C));
  for (let k = 0; k + 1 < rim.length; k++) { const [a, b] = rim[k]!, [d, e] = rim[k + 1]!, A = top[a]![b]!, B = top[d]![e]!; face(A, B, p[d]![e]!, p[a]![b]!, sub(mul(add(A, B), 0.5), mid), o.edge); }
  if (o.lined) { m.part(`${o.name}-lining`, 32, true); for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < C; j++) if (i < 2 || i >= R - 4) face(p[i]![j]!, p[i + 1]![j]!, p[i + 1]![j + 1]!, p[i]![j + 1]!, mul(n[i]![j]!, -1), o.lined); }
  return top;
}
/** Sheets as one solid. Out is away from the middle of the chest or the rump. */
const joined = (sheets: V3[][][]): Solid => {
  const pos: number[] = [], nor: number[] = [];
  for (const g of sheets) for (let i = 0; i + 1 < g.length; i++) for (let j = 0; j + 1 < g[0]!.length; j++) for (const t of [[g[i]![j]!, g[i + 1]![j]!, g[i + 1]![j + 1]!], [g[i]![j]!, g[i + 1]![j + 1]!, g[i]![j + 1]!]] as V3[][]) {
    let n = cross(sub(t[1]!, t[0]!), sub(t[2]!, t[0]!));
    if (dot(n, sub(t[0]!, [0, t[0]![1] > 1.42 ? 1.2 : t[0]![1], t[0]![2] > 0 ? 0.25 : -0.72])) < 0) n = mul(n, -1);
    for (const v of t) (pos.push(...v), nor.push(...norm(n)));
  }
  return new Solid([{ pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(0) }], () => true);
};
const solidOf = (g: V3[][]): Solid => joined([g]);

/** The armour. Returns what lays a strap over the cloth instead of under it. */
export function barding(m: RigMesh, full: Coat, look: TackLook): Armour {
  const skin = new Coat(full.r, true), on = follow(skin), field = (i: number, j: number): Col => shade(look.cloth, (i + j) % 2 ? 0.94 : 1.05);
  const body = { kind: 'trapper', lift: 0.009, th: 0.006, on, edge: shade(look.trim, 0.8), lined: shade(look.cloth, 0.45) };
  // The front half: round the chest from one side of the saddle to the other.
  const nf = 27, rf = 9, front = Array.from({ length: rf }, (_, i) => Array.from({ length: nf }, (_, j): V3 => {
    const a = lerp(-122, 122, j / (nf - 1)), k = Math.abs(a), top = lerp(1.37, 1.485, smooth(15, 85, k)), y = lerp(top, 1.075 + 0.03 * smooth(70, 122, k), (i === 0 ? 0 : i === 1 ? 0.09 : lerp(0.09, 1, (i - 1) / (rf - 2)))), d: V3 = [Math.sin(a * DEG), 0, Math.cos(a * DEG)];
    return (skin.out([0, y, 0.2], d, 0.6) ?? skin.near([d[0] * 0.23, y, 0.2 + d[2] * 0.4])).p;
  }));
  const chest = soft(skin, front), F = sheet(m, skin, front, { ...body, on: chest, most: 0.05, name: 'front', col: (i, j) => (i === rf - 2 || i === 0 || j === 0 || j === nf - 2 ? look.trim : field(i, j)) });
  // The back half: from the spine down each flank and round to the tail.
  const hangs: SkinFn[] = [], nb = 11, rb = 12, B = [1, -1].map((s) => {
    const back = Array.from({ length: rb }, (_, i) => Array.from({ length: nb }, (_, j): V3 => {
      const u = j / (nb - 1), v = i / (rb - 1), z = lerp(-0.672, -0.9, u), az = lerp(90, 158, u) * DEG, O: V3 = [0, 1.3, z];
      if (v < 0.55) { const e = lerp(89, 0, v / 0.55) * DEG, d: V3 = [Math.sin(az) * Math.cos(e) * s, Math.sin(e), Math.cos(az) * Math.cos(e)]; return (skin.out(O, d, 0.6) ?? skin.near(mad(O, d, 0.26))).p; }
      // Lower down the buttocks part: from inside each thigh, not from between them.
      const f = (v - 0.55) / 0.45, y = lerp(1.3, 1.08, f), turn = az - 14 * DEG * f * u, d: V3 = [Math.sin(turn) * s, 0, Math.cos(turn)], from: V3 = [0.13 * f * u * s, y, z + 0.05 * f * u];
      return (skin.out(from, d, 0.4) ?? skin.near(mad(from, d, 0.2))).p;
    }));
    const hung = drape(skin, back);
    hangs.push(hung);
    const out = sheet(m, skin, back, { ...body, on: hung, lift: 0.012, most: 0.07, name: 'back', col: (i, j) => (i === rb - 2 || j === 0 || j === nb - 2 ? look.trim : field(i, j)) });
    for (const [i, j] of [[8, 3], [8, 6]] as const) lozenge(m, out, i, j, [s, 0.2, 0], look, hung);
    return out;
  });
  for (const j of [5, nf - 6]) lozenge(m, F, 6, j, [j > nf / 2 ? 1 : -1, 0, 0.6], look, chest);
  const layers = [F, ...B].map(solidOf), over = (p: V3, clear = 0.004): V3 => { for (const s of layers) { const h = s.over(p); if (h && h.square > 0.6 && h.d < clear && h.d > -0.06) return mad(p, h.n, clear - h.d); } return p; };
  // Mail on the neck, over the mane, from behind the ears to the withers.
  const nk = 19, rk = 13, neck = Array.from({ length: rk }, (_, i) => Array.from({ length: nk }, (_, j): V3 => {
    const v = i === 0 ? 0 : i === rk - 1 ? 1 : lerp(0.04, 0.96, (i - 1) / (rk - 3)), o: V3 = [0.004, lerp(1.735, 1.385, v), lerp(0.735, 0.225, v)], ax = norm([0, -0.35, -0.51]), up = norm(cross([1, 0, 0], ax)), U = up[1] < 0 ? mul(up, -1) : up, a = lerp(-138, 138, j / (nk - 1)) * (1 - 0.42 * smooth(0.55, 1, v)) * DEG, d = add(mul(U, Math.cos(a)), [Math.sin(a), 0, 0] as V3);
    return (full.out(o, d, 0.45) ?? full.near(mad(o, d, 0.15))).p;
  }));
  sheet(m, full, neck, { over, name: 'crinet', kind: 'mail', lift: 0.012, th: 0.005, on: soft(full, neck), hair: true, edge: MAIL_D, lined: shade(MAIL_D, 0.6), col: (i, j) => (i === 0 || i === rk - 2 ? BRASS : shade(MAIL, (i % 2 ? 0.86 : 1.02) * (j % 2 ? 0.97 : 1.03))) });
  chanfron(m, skin, look);
  // The trapper as it lies at every moment, for the straps to be fitted on.
  const hung: [V3[][], SkinFn][] = [[F, chest], ...B.map((g, k): [V3[][], SkinFn] => [g, hangs[k]!])];
  const base = moments().slice(0, RIDDEN).map((M) => joined(hung.map(([g, w]) => g.map((r) => r.map((p) => w(p).reduce((a, [b, s]) => mad(a, mp(M.get(b)!, p), s), [0, 0, 0] as V3))))));
  return { over: (p) => over(p, 0.012), base, chest };
}

/** A gold diamond sewn on a sheet, its corners on the sheet's own points. */
function lozenge(m: RigMesh, g: V3[][], i: number, j: number, out: V3, look: TackLook, on: SkinFn): void {
  const o = g[i]![j]!, P = [g[i - 1]![j]!, g[i]![j + 1]!, g[i + 1]![j]!, g[i]![j - 1]!].map((p, k) => add(o, mul(sub(p, o), k % 2 ? 0.8 : 1.15))), n0 = norm(cross(sub(P[1]!, P[3]!), sub(P[0]!, P[2]!))), n = dot(n0, out) < 0 ? mul(n0, -1) : n0, on_ = solidOf(g);
  // Lifted by the most the sheet's own folds come through it.
  let up = 0;
  for (let k = 0; k < 4; k++) for (const [u, v] of [[0.3, 0.3], [0.6, 0.2], [0.2, 0.6], [0.5, 0], [0.5, 0.5], [0.95, 0]] as const) { const h = on_.over(add(mul(o, 1 - u - v), add(mul(P[k]!, u), mul(P[(k + 1) % 4]!, v)))); if (h && h.d < 0) up = Math.max(up, -h.d); }
  const top = mad(o, n, up + 0.009);
  m.kind = 'trapper'; m.skin = on;
  m.part('charge', 30, true);
  for (let k = 0; k < 4; k++) { const a = mad(P[k]!, n, up + 0.006), b = mad(P[(k + 1) % 4]!, n, up + 0.006), c = shade(look.trim, k % 2 ? 1.05 : 0.95); if (dot(cross(sub(b, a), sub(top, a)), n) > 0) m.tri(a, b, top, c); else m.tri(b, a, top, c); }
}
/** The face plate: from the forelock to the nose, ridged down the middle, the eyes left free under brass brows. */
function chanfron(m: RigMesh, skin: Coat, look: TackLook): void {
  const X = 0.013, on = RIDE(HEAD), nv = 9, nu = 9;
  const at = Array.from({ length: nv }, (_, i) => Array.from({ length: nu }, (_, j): V3 => {
    const v = i === 0 ? 0 : i === nv - 1 ? 1 : lerp(0.045, 0.955, (i - 1) / (nv - 3)), u = j === 0 ? -1 : j === nu - 1 ? 1 : lerp(-0.86, 0.86, (j - 1) / (nu - 3)), w = lerp(0.088, 0.056, smooth(0, 0.75, v)) - 0.022 * Math.exp(-(((v - 0.22) / 0.12) ** 2));
    const y = lerp(1.872, 1.6, v), z = lerp(1.05, 1.2, v), o: V3 = [X + u * w, y, z];
    return (skin.out(sub(o, mul(norm([0, 0.5, 0.86]), 0.1)), norm([0, 0.5, 0.86]), 0.3) ?? skin.near(o)).p;
  }));
  const plate = sheet(m, skin, at, { name: 'chanfron', kind: 'plate', lift: 0.015, th: 0.004, rigid: true, on, edge: BRASS, bump: (_, j) => 0.013 * (1 - Math.abs((j / (nu - 1)) * 2 - 1)) ** 2, col: (i, j) => (i === 0 || i === nv - 2 || j === 0 || j === nu - 2 ? BRASS : shade(STEEL, j < nu / 2 ? 0.98 : 1.04)) });
  const mid = plate[2]![4]!, n = norm([0, 0.5, 0.86] as V3);
  medal(m, mad(mid, n, -0.002), n, 0.036, look, on);
  // A short spike on the boss.
  m.kind = 'plate'; m.skin = on;
  m.part('spike', 40, true);
  m.tube([mad(mid, n, 0.004), mad(mid, n, 0.03), mad(mid, n, 0.07)], [0.011, 0.0075, 0.0012], 6, () => STEEL, { face: [1, 0, 0] });
  for (const i of [4, 6]) for (const j of [1, 7]) boss(m, plate[i]![j]!, n, 0.007, BRASS, on);
}
