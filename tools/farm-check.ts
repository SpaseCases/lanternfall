// 7g: does anything on a farm animal pass through anything else, come loose, or leave a hole?
//   node tools/farm-check.ts [pig|sheep|chicken] [colour]     PASS, or a line per problem
// Every piece must be closed and rooted in what carries it; no two pieces may cross where it can be seen
// (outside every skin), or lie in one plane; the feet stand on the ground.
import { pathToFileURL } from 'node:url';
import { buildChicken, buildPig, buildSheep, CHICKENS, PIGS, SHEEP, type Made } from './bake/farm.ts';
import { cross, dot, norm, sub, type V3 } from './people/mesh.ts';

export const FARM: Record<string, () => Made> = Object.fromEntries([
  ...Object.entries(PIGS).map(([n, c]) => [`pig ${n}`, () => buildPig(c)]), ...Object.entries(SHEEP).map(([n, c]) => [`sheep ${n}`, () => buildSheep(c)]), ...Object.entries(CHICKENS).map(([n, c]) => [`chicken ${n}`, () => buildChicken(c)]),
] as [string, () => Made][]);
const SKINS = ['skin', 'snout', 'head', 'fleece', 'legs', 'body', 'wing', 'skull'];
/** Where the edge pq goes through the triangle abc. */
function through(p: V3, q: V3, a: V3, b: V3, c: V3): V3 | null {
  const d = sub(q, p), e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h);
  if (Math.abs(det) < 1e-16) return null;
  const s = sub(p, a), u = dot(s, h) / det, k = cross(s, e1), w = dot(d, k) / det, t = dot(e2, k) / det;
  return u < 0 || w < 0 || u + w > 1 || t < 0 || t > 1 ? null : [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
}
/** Problems of one animal at rest; `seen` is how far outside a skin a crossing must be to count (m). */
export function farmProblems(m: Made, seen = 0.0008): string[] {
  const g = m.figure, out: string[] = [], T = g.tris, L = (p: V3): V3 => [p[0], p[1] + g.drop, p[2]];
  const key = (p: V3): string => p.map((x) => Math.round(x * 2e5)).join();
  for (const q of g.pieces) {
    const edges = new Map<string, number>();
    for (let i = q.from; i < q.to; i++) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) { const x = key(T[i]!.v[a].p), y = key(T[i]!.v[b].p); if (x !== y) edges.set(x < y ? `${x}|${y}` : `${y}|${x}`, (edges.get(x < y ? `${x}|${y}` : `${y}|${x}`) ?? 0) + 1); }
    const odd = [...edges.values()].filter((n) => n % 2).length;
    if (odd) out.push(`${q.name}: ${odd} open edges`);
    if (q.root) { let deep = 9; for (let i = q.from; i < q.to; i++) for (const v of T[i]!.v) deep = Math.min(deep, q.root(L(v.p))); if (deep > -0.0005) out.push(`${q.name}: not rooted (${(deep * 1000).toFixed(1)} mm off)`); }
  }
  // Every piece's edges against the triangles of the others nearby.
  const of = new Int32Array(T.length), C = 0.02, grid = new Map<string, number[]>();
  g.pieces.forEach((q, k) => of.fill(k, q.from, q.to));
  const cells = (ps: V3[]): string[] => { const lo = [0, 1, 2].map((k) => Math.floor(Math.min(...ps.map((p) => p[k]!)) / C)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(...ps.map((p) => p[k]!)) / C)), o: string[] = []; for (let x = lo[0]!; x <= hi[0]!; x++) for (let y = lo[1]!; y <= hi[1]!; y++) for (let z = lo[2]!; z <= hi[2]!; z++) o.push(`${x},${y},${z}`); return o; };
  T.forEach((t, i) => { for (const c of cells(t.v.map((v) => v.p))) { const l = grid.get(c); l ? l.push(i) : grid.set(c, [i]); } });
  const sees = (p: V3): number => Math.min(...g.skins.map((f) => f(L(p))));
  // A piece leaves the skin once: past its root it may not dip back in.
  for (const q of g.pieces) {
    if (q.name === 'eyeball') { let far = -9; for (let i = q.from; i < q.to; i++) for (const v of T[i]!.v) far = Math.max(far, sees(v.p)); if (far < 0.0005) out.push('eyeball: buried in the skin'); }
    // The legs come out of the fleece once on each side, and nowhere else.
    const legs = q.name === 'legs', most = legs ? 2 : 1;
    if (q.part === 'eye' || (SKINS.includes(q.name) && !legs)) continue;
    const own = legs ? g.pieces.filter((x) => SKINS.includes(x.name)).indexOf(q) : -1, past = (p: V3): number => Math.min(...g.skins.map((f, i) => (i === own ? 9 : f(L(p)))));
    const up = new Map<string, string>(), side = new Map<string, number>(), find = (k: string): string => { while (up.get(k) !== k) k = up.get(k)!; return k; };
    for (let i = q.from; i < q.to; i++) for (const v of T[i]!.v) { const k = key(v.p); if (!side.has(k)) { const d = past(v.p); side.set(k, d > 0.0006 ? 1 : d < -0.0006 ? -1 : 0); } }
    for (const want of [1, -1]) {
      up.clear(); for (const [k, d] of side) if (d !== -want) up.set(k, k);
      for (let i = q.from; i < q.to; i++) { const ks = T[i]!.v.map((v) => key(v.p)).filter((k) => up.has(k)); for (const k of ks) up.set(find(k), find(ks[0]!)); }
      const parts = new Map<string, string[]>(); for (const [k, d] of side) if (d === want) (parts.get(find(k)) ?? parts.set(find(k), []).get(find(k))!).push(k);
      if (parts.size > most) { const at = [...parts.values()].sort((a, b) => a.length - b.length)[0]![0]!.split(',').map((x) => (Number(x) / 2e5).toFixed(3)).join(' '); out.push(`${q.name}: ${want > 0 ? 'out of' : 'into'} the skin in ${parts.size} places (${at})`); }
    }
  }
  // A crossing is hidden when it lies inside a skin other than the ones crossing there.
  const skinOf = new Map<number, number>();
  { let k = 0; g.pieces.forEach((q, i) => { if (SKINS.includes(q.name)) skinOf.set(i, k++); }); }
  const open = (p: V3, a: number, b: number): boolean => g.skins.every((f, k) => k === skinOf.get(a) || k === skinOf.get(b) || f(L(p)) > seen);
  const hits = new Map<string, { n: number; lo: V3; hi: V3 }>(), flat = new Map<string, number>();
  const pair = (a: number, b: number): string => [g.pieces[a]!.name, g.pieces[b]!.name].sort().join(' x ');
  /** Meeting on purpose: a piece and the skin it grows from; skins growing out of one another; an eye's own parts. */
  const meant = (a: number, b: number): boolean => skinOf.has(a) || skinOf.has(b) || (T[g.pieces[a]!.from]!.part === 'eye' && T[g.pieces[b]!.from]!.part === 'eye') || /^(claw|toe|shank|spur)\|(claw|toe|shank|spur)$/.test(`${g.pieces[a]!.name}|${g.pieces[b]!.name}`) && m.bones.length < 20 || /tail tuft/.test(pair(a, b)) || pair(a, b) === 'bristle x bristle' || pair(a, b) === 'beak x lower beak';
  T.forEach((t, i) => {
    const v = t.v.map((x) => x.p) as [V3, V3, V3], done = new Set<number>(), mid: V3 = [0, 1, 2].map((k) => (v[0][k]! + v[1][k]! + v[2][k]!) / 3) as V3, n = norm(cross(sub(v[1], v[0]), sub(v[2], v[0])));
    for (const c of cells(v)) for (const j of grid.get(c)!) {
      if (of[j] === of[i] || done.has(j) || meant(of[i]!, of[j]!)) continue;
      done.add(j);
      const w = T[j]!.v.map((x) => x.p) as [V3, V3, V3];
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
        const p = through(v[a], v[b], w[0], w[1], w[2]);
        if (!p || !open(p, of[i]!, of[j]!)) continue;
        const k = pair(of[i]!, of[j]!), h = hits.get(k) ?? { n: 0, lo: [9, 9, 9] as V3, hi: [-9, -9, -9] as V3 };
        h.n++; for (let d = 0; d < 3; d++) (h.lo[d] = Math.min(h.lo[d]!, p[d]!)), (h.hi[d] = Math.max(h.hi[d]!, p[d]!));
        hits.set(k, h);
      }
      const u = norm(cross(sub(w[1], w[0]), sub(w[2], w[0]))), off = dot(sub(mid, w[0]), u);
      if (dot(n, u) > 0.999 && Math.abs(off) < 0.0004 && through([mid[0] + u[0] * 0.01, mid[1] + u[1] * 0.01, mid[2] + u[2] * 0.01], [mid[0] - u[0] * 0.01, mid[1] - u[1] * 0.01, mid[2] - u[2] * 0.01], ...w) && open(mid, of[i]!, of[j]!)) flat.set(pair(of[i]!, of[j]!), (flat.get(pair(of[i]!, of[j]!)) ?? 0) + 1);
    }
  });
  for (const [k, h] of hits) out.push(`${k}: cross in ${h.n} places, y ${h.lo[1].toFixed(3)} to ${h.hi[1].toFixed(3)}, z ${h.lo[2].toFixed(3)} to ${h.hi[2].toFixed(3)}`);
  for (const [k, n] of flat) out.push(`${k}: ${n} faces in one plane`);
  // The finished mesh: whole after the markings were cut, nothing under the ground.
  const b = m.baked, P = b.positions, e2 = new Map<string, number>();
  const at = (i: number): string => [0, 1, 2].map((d) => Math.round(P[i * 3 + d]! * 1e5)).join();
  for (let t = 0; t < b.index.length; t += 3) for (const [x, y] of [[0, 1], [1, 2], [2, 0]] as const) { const p = at(b.index[t + x]!), q = at(b.index[t + y]!); if (p !== q) { const k = p < q ? `${p}|${q}` : `${q}|${p}`; e2.set(k, (e2.get(k) ?? 0) + 1); } }
  const slits = [...e2.values()].filter((n) => n % 2).length;
  if (slits) out.push(`finished mesh: ${slits} edges with no neighbour`);
  let low = 9; for (let i = 1; i < P.length; i += 3) low = Math.min(low, P[i]!);
  if (Math.abs(low) > 0.0005) out.push(`lowest point ${(low * 1000).toFixed(1)} mm`);
  for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i]!)) { out.push('a point is not a number'); break; }
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const want = process.argv.slice(2).join(' ');
  let bad = 0;
  for (const [n, make] of Object.entries(FARM)) if (n.startsWith(want)) { const m = make(), p = farmProblems(m); console.log(`${n}: ${m.baked.index.length / 3} triangles, ${m.figure.pieces.length} pieces: ${p.length ? '' : 'PASS'}`); { const n = new Map<string, number>(); for (const x of p) n.set(x, (n.get(x) ?? 0) + 1); for (const [x, k] of n) console.log(`  ${x}${k > 1 ? ` (x${k})` : ''}`); } bad += p.length; }
  process.exitCode = bad ? 1 : 0;
}
