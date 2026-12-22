// 7g: the pig, sheep and chicken in motion: does anything pass through anything, come loose, slide or sink?
//   node tools/farm-motion.ts check pig|sheep|chicken|fish [colour or fish] [--clips=walk,graze] [--every=1] [--part=1/4]    PASS, or a line per problem; exits 1
//   node tools/farm-motion.ts strip pig|sheep|chicken|fish <colour or fish> <clip> <out.png> [--n=8] [--yaw=1.57] [--cols=2] [--pixel]
// Each frame is held against the still the owner approved: what touches there may touch here, nothing else may, and
// nothing may go more than `DEEP` further in or `LOOSE` further out of the skin it grows from. Run animals side by side.
import { pathToFileURL } from 'node:url';
import { FARM_MOVES, farmBake, type Moving } from './bake/farmBake.ts';
import { FISH } from './bake/fish.ts';
import { fishBake } from './bake/fishMoves.ts';
import { skinPositions } from './bake/crowdFile.ts';
import { matsAt } from './bake/animals.ts';
import { cross, dot, norm, sub, type V3 } from './people/mesh.ts';

/** Metres, for an animal a metre long; a hen's are a third. */
const DEEP = 0.006, LOOSE = 0.004;
const at = (p: ArrayLike<number>, i: number): V3 => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
function hit(p: V3, q: V3, a: V3, b: V3, c: V3): V3 | null {
  const d = sub(q, p), e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h);
  if (Math.abs(det) < 1e-15) return null;
  const s = sub(p, a), u = dot(s, h) / det, k = cross(s, e1), w = dot(d, k) / det, t = dot(e2, k) / det;
  return u < 0 || w < 0 || u + w > 1 || t < 0 || t > 1 ? null : [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
}
/** The parts a body is told apart by: each separate piece, and a skin cut up by the limb that carries it. */
function parts(m: Moving): { of: Int32Array; names: string[]; pos: Float32Array; bone: Int32Array; skinBase: boolean[] } {
  const g = m.made.figure, T = g.tris, names: string[] = [], of = new Int32Array(T.length), pos = new Float32Array(T.length * 9), bone = new Int32Array(T.length), id = new Map<string, number>(), skinBase: boolean[] = [];
  g.pieces.forEach((q, k) => {
    const skin = m.skins.has(q.name);
    for (let i = q.from; i < q.to; i++) {
      const sum = new Map<number, number>();
      T[i]!.v.forEach((v, c) => { pos.set(v.p, i * 9 + c * 3); for (const [b, w] of v.w) sum.set(b, (sum.get(b) ?? 0) + w); });
      const b = (bone[i] = [...sum].sort((x, y) => y[1] - x[1])[0]![0]), n = skin ? `${q.name}:${m.limb(m.made.bones[b]!)}` : `${q.name}#${k}`;
      if (!id.has(n)) (id.set(n, names.length), names.push(n), skinBase.push(skin));
      of[i] = id.get(n)!;
    }
  });
  return { of, names, pos, bone, skinBase };
}
export interface Problem { what: string; worst: number; frames: number; at: string }
export function motionProblems(m: Moving, clips?: string[], every = 1, tell = false, part: [number, number] = [1, 1]): { problems: Problem[]; frames: number } {
  const g = m.made.figure, T = g.tris, { of, names, skinBase } = parts(m), found = new Map<string, Problem>(), size = m.size;
  const note = (what: string, worst: number, where: string): void => { const p = found.get(what); if (!p) found.set(what, { what, worst, frames: 1, at: where }); else { p.frames++; if (worst > p.worst) (p.worst = worst), (p.at = where); } };
  // The figure's own corners (before colours were cut in), each once, with their two bones as they are baked.
  const key = new Map<string, number>(), P: number[] = [], Bn: number[] = [], Wt: number[] = [], tri = new Int32Array(T.length * 3);
  T.forEach((t, i) => t.v.forEach((v, c) => {
    const w = [...v.w].filter((x) => x[1] > 0.001).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 2), w0 = w.length > 1 ? Math.round((w[0]![1] / (w[0]![1] + w[1]![1])) * 255) : 255, k = `${of[i]}|${v.p.map((x) => x.toFixed(6))}|${w[0]![0]}|${w0}`;
    let n = key.get(k);
    if (n === undefined) (key.set(k, (n = P.length / 3)), P.push(...v.p), Bn.push(w[0]![0], w[1]?.[0] ?? w[0]![0]), Wt.push(w0, 255 - w0));
    tri[i * 3 + c] = n;
  }));
  const place = (f: number): number[] => skinPositions(P, Bn, Wt, matsAt(m.baked, f));
  const C = 0.05 * size;
  /** Every pair of parts that cross, with the furthest apart two of their crossing points lie. */
  const crossings = (p: ArrayLike<number>, skip: (a: number, b: number) => boolean, cut?: Uint8Array): Map<string, { n: number; lo: V3; hi: V3 }> => {
    const grid = new Map<number, number[]>(), out = new Map<string, { n: number; lo: V3; hi: V3 }>(), lo = new Int32Array(T.length * 3), hi = new Int32Array(T.length * 3), k3 = (x: number, y: number, z: number): number => (x + 500) * 1e6 + (y + 500) * 1e3 + z + 500;
    for (let i = 0; i < T.length; i++) {
      for (let d = 0; d < 3; d++) { const [a, b, c] = [p[tri[i * 3]! * 3 + d]!, p[tri[i * 3 + 1]! * 3 + d]!, p[tri[i * 3 + 2]! * 3 + d]!]; (lo[i * 3 + d] = Math.floor(Math.min(a, b, c) / C)), (hi[i * 3 + d] = Math.floor(Math.max(a, b, c) / C)); }
      for (let x = lo[i * 3]!; x <= hi[i * 3]!; x++) for (let y = lo[i * 3 + 1]!; y <= hi[i * 3 + 1]!; y++) for (let z = lo[i * 3 + 2]!; z <= hi[i * 3 + 2]!; z++) { const k = k3(x, y, z), l = grid.get(k); l ? l.push(i) : grid.set(k, [i]); }
    }
    const seen = new Int32Array(T.length).fill(-1);
    for (let i = 0; i < T.length; i++) {
      const v = [0, 1, 2].map((c) => at(p, tri[i * 3 + c]!)) as [V3, V3, V3];
      for (let x = lo[i * 3]!; x <= hi[i * 3]!; x++) for (let y = lo[i * 3 + 1]!; y <= hi[i * 3 + 1]!; y++) for (let z = lo[i * 3 + 2]!; z <= hi[i * 3 + 2]!; z++) for (const j of grid.get(k3(x, y, z))!) {
        if (of[j] === of[i] || seen[j] === i || skip(of[i]!, of[j]!)) continue;
        seen[j] = i;
        const w = [0, 1, 2].map((c) => at(p, tri[j * 3 + c]!)) as [V3, V3, V3];
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
          const q = hit(v[a], v[b], ...w);
          if (!q) continue;
          if (cut) { if (skinBase[of[j]!]) cut[i] = 1; if (skinBase[of[i]!]) cut[j] = 1; }
          const k = of[i]! < of[j]! ? `${of[i]}|${of[j]}` : `${of[j]}|${of[i]}`, h = out.get(k) ?? { n: 0, lo: [9, 9, 9] as V3, hi: [-9, -9, -9] as V3 };
          h.n++;
          for (let d = 0; d < 3; d++) (h.lo[d] = Math.min(h.lo[d]!, q[d]!)), (h.hi[d] = Math.max(h.hi[d]!, q[d]!));
          out.set(k, h);
        }
      }
    }
    return out;
  };
  // Limbs of one skin that join share corners; those pairs, and what already meets in the still, are left out.
  const joined = new Set<string>(), own = new Map<number, Set<number>>();
  const spot = new Map<string, Set<number>>();
  T.forEach((t, i) => t.v.forEach((v) => { const k = v.p.map((x) => x.toFixed(5)).join(); (spot.get(k) ?? spot.set(k, new Set()).get(k)!).add(of[i]!); }));
  for (const s of spot.values()) if (s.size > 1) for (const a of s) for (const b of s) if (a < b) joined.add(`${a}|${b}`), (own.get(a) ?? own.set(a, new Set()).get(a)!).add(b);
  const still = crossings(P, () => false), pair = (a: number, b: number): string => (a < b ? `${a}|${b}` : `${b}|${a}`), meets = new Set([...still.keys(), ...joined]);
  const label = (n: string): string => n.replace(/#\d+$/, '');
  // How deep each corner of a grown piece sits in its skin: against the nearest skin facet under it in the still.
  const hold: { v: number; t: number; h: number; name: string }[] = [], skinTris: number[] = [];
  for (let i = 0; i < T.length; i++) if (skinBase[of[i]!]) skinTris.push(i);
  const mid = (p: ArrayLike<number>, t: number): V3 => { const [a, b, c] = [0, 1, 2].map((k) => at(p, tri[t * 3 + k]!)) as [V3, V3, V3]; return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]; };
  const face = (p: ArrayLike<number>, t: number): V3 => { const [a, b, c] = [0, 1, 2].map((k) => at(p, tri[t * 3 + k]!)) as [V3, V3, V3]; return norm(cross(sub(b, a), sub(c, a))); };
  g.pieces.forEach((q, k) => {
    if (!q.root || m.skins.has(q.name)) return;
    // The facets of the skin it grows from, and whether a point stands right over one of them.
    const part = names.indexOf(`${q.name}#${k}`), seen = new Set<number>(), host = skinTris.filter((t) => { const c = mid(P, t); return Math.abs(q.root!([Math.abs(c[0]), c[1] + g.drop, c[2]])) < 0.005 * size; });
    const over = (p: V3, t: number): boolean => { const v = [0, 1, 2].map((c) => at(P, tri[t * 3 + c]!)), n = face(P, t); return [0, 1, 2].every((c) => dot(cross(sub(v[(c + 1) % 3]!, v[c]!), sub(p, v[c]!)), n) >= 0); };
    for (let i = q.from; i < q.to; i++) for (let c = 0; c < 3; c++) {
      const v = tri[i * 3 + c]!, p = at(P, v);
      if (seen.has(v)) continue;
      seen.add(v);
      let best = -1, h = 0.018 * size;
      for (const t of host) { const e = dot(sub(p, mid(P, t)), face(P, t)); if (Math.abs(e) < Math.abs(h) && over(p, t)) (h = e), (best = t); }
      if (best >= 0) hold.push({ v, t: best, h, name: names[part]! });
    }
  });
  // A grown piece (and a leg out of the wool) comes out of the skin where it does in the still, and nowhere else: cut each
  // where it crosses a skin and count what is left, leaving out crumbs.
  const grown = g.pieces.map((q, k) => ({ q, k })).filter(({ q }) => q.root && (q.name === 'legs' || !m.skins.has(q.name)) || (q.name === 'head' && m.skins.has('fleece')));
  const pieceOf = new Int32Array(T.length); g.pieces.forEach((q, k) => pieceOf.fill(k, q.from, q.to));
  const skinsOf = new WeakMap<number[], number[][]>(), bySkin = (host: number[]): number[][] => {
    let l = skinsOf.get(host);
    if (!l) { const by = new Map<string, number[]>(); for (const t of host) { const n = names[of[t]!]!.split(':')[0]!; (by.get(n) ?? by.set(n, []).get(n)!).push(t); } skinsOf.set(host, (l = [...by.values()])); }
    return l;
  };
  /** Inside a skin: a line from it goes through that skin an odd number of times (two lines out of three). */
  const buried = (p: ArrayLike<number>, v: number, host: number[]): boolean => {
    const o = at(p, v), to = [[0.31, 5, 0.17], [4.9, 0.71, -0.43], [-0.37, 0.53, -5.1]] as V3[];
    return bySkin(host).some((ts) => to.filter((d) => ts.reduce((n, t) => n + (hit(o, [o[0] + d[0], o[1] + d[1], o[2] + d[2]], ...([0, 1, 2].map((c) => at(p, tri[t * 3 + c]!)) as [V3, V3, V3])) ? 1 : 0), 0) % 2).length > 1);
  };
  const hosts = grown.map(({ q, k }) => (q.name === 'legs' || q.name === 'head' ? skinTris.filter((t) => pieceOf[t] !== k && names[of[t]!]!.startsWith('fleece')) : m.skins.has(q.name) ? skinTris.filter((t) => pieceOf[t] !== k) : skinTris));
  const pieces = (p: ArrayLike<number>, cut: Uint8Array): Map<string, number> => {
    const out = new Map<string, number>(), up = new Map<number, number>(), find = (x: number): number => { while (up.get(x) !== x) x = up.get(x)!; return x; };
    for (const [gi, { q, k }] of grown.entries()) {
      up.clear();
      const id = (v: number): number => same[v]!;
      for (let i = q.from; i < q.to; i++) if (!cut[i]) { const v = [0, 1, 2].map((c) => id(tri[i * 3 + c]!)); for (const x of v) if (!up.has(x)) up.set(x, x); up.set(find(v[0]!), find(v[1]!)); up.set(find(v[1]!), find(v[2]!)); }
      const box = new Map<number, [V3, V3]>();
      for (const v of up.keys()) { const r = find(v), b = box.get(r) ?? [[9, 9, 9], [-9, -9, -9]] as [V3, V3], x = at(p, v); for (let d = 0; d < 3; d++) (b[0][d] = Math.min(b[0][d]!, x[d]!)), (b[1][d] = Math.max(b[1][d]!, x[d]!)); box.set(r, b); }
      const host = hosts[gi]!;
      out.set(`${q.name}#${k}`, [...box].filter(([r, [a, b]]) => Math.hypot(...sub(b, a)) > (q.name === 'legs' || q.name === 'head' ? 0.035 : 0.012) * size && !buried(p, r, host)).length);
    }
    return out;
  };
  const spots = new Map<string, number>(), same = Int32Array.from({ length: P.length / 3 }, (_, i) => { const k = at(P, i).map((x) => x.toFixed(6)).join(); const j = spots.get(k); if (j !== undefined) return j; spots.set(k, i); return i; });
  const cutBy = (p: ArrayLike<number>): Uint8Array => { const cut = new Uint8Array(T.length); crossings(p, (a, b) => !(skinBase[a] || skinBase[b]), cut); return cut; };
  const stillPieces = pieces(P, cutBy(P));
  if (tell) { const by = new Map<string, number>(); for (const q of hold) by.set(label(q.name), (by.get(label(q.name)) ?? 0) + 1); console.log('corners held to a skin:', Object.fromEntries(by), '\nparts outside the skin at rest:', Object.fromEntries([...stillPieces].filter(([k]) => !/bristle/.test(k)))); }
  // Every sixth corner of each wing, and what share of them is inside the body.
  const wings = [1, -1].map((s) => [...new Set(g.pieces.flatMap((q) => (m.opens?.has(q.name) ? Array.from({ length: (q.to - q.from) * 3 }, (_, i) => same[tri[q.from * 3 + i]!]!) : [])))].filter((v) => P[v * 3]! * s > 0).filter((_, i) => i % 6 === 0)), inside = (p: ArrayLike<number>, w: number[]): number => w.filter((v) => buried(p, v, skinTris)).length / Math.max(1, w.length), wasIn = wings.map((w) => inside(P, w));
  let n = 0;
  for (const c of m.baked.clips) {
    if (c.name.includes('(') || (clips && !clips.includes(c.name))) continue;
    const mv = m.moves[c.name]!, plant: Record<string, { from: number; z: number; x: number }> = {};
    for (let f = Math.ceil((c.count * (part[0] - 1)) / part[1]); f < (c.count * part[0]) / part[1]; f += every) {
      n++;
      const p = place(c.start + f), where = `${c.name} frame ${f}`;
      let low = 9; for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]!);
      if (low < -0.001 && !m.swims?.has(c.name)) note(`${c.name}: under the ground`, -low, where);
      if (mv.rest && f > c.count * 0.4 && low > 0.002) note(`${c.name}: off the ground`, low, where);
      for (const [k, h] of crossings(p, (a, b) => meets.has(pair(a, b)))) {
        const [a, b] = k.split('|').map(Number) as [number, number];
        if ([names[a]!, names[b]!].some((x) => x.startsWith('legs:')) && [names[a]!, names[b]!].some((x) => x.startsWith('fleece:'))) continue; // counted below
        const span = Math.hypot(...sub(h.hi, h.lo));
        // Two limbs of one skin squeezed together at the joint they share a neighbour in only crease.
        if (skinBase[a] && skinBase[b] && names[a]!.split(':')[0] === names[b]!.split(':')[0] && m.crease(names[a]!.split(':')[1]!, names[b]!.split(':')[1]!)) continue;
        if (m.opens && [names[a]!, names[b]!].some((x) => m.opens!.has(label(x))) && [names[a]!, names[b]!].includes('body:trunk')) continue; // a wing's root; how much of it is inside is counted below
        const own = m.coat && [names[a]!, names[b]!].every((x) => m.coat!.test(label(x)));
        if (span > (own ? 0.01 : 0.004 * size)) note(`${c.name}: ${[label(names[a]!), label(names[b]!)].sort().join(' x ')}`, span, `${where} at ${h.lo.map((x, d) => ((x + h.hi[d]!) / 2).toFixed(3)).join(' ')}`);
      }
      if (m.opens) { const cut = cutBy(p); g.pieces.forEach((q, k) => { if (m.opens!.has(q.name) && !q.name.includes(' ') && !cut.subarray(q.from, q.to).some(Boolean)) note(`${c.name}: ${q.name} parts from the body`, 0.01, `${where} piece ${k}`); }); wings.forEach((w, i) => { const x = inside(p, w); if (x > wasIn[i]! + 0.1) note(`${c.name}: a wing goes into the body`, (x - wasIn[i]!) / 10, `${where}, ${Math.round(x * 100)}% of it, ${Math.round(wasIn[i]! * 100)}% at rest`); }); }
      for (const [k, x] of pieces(p, cutBy(p))) if (x > Math.max(1, stillPieces.get(k)!)) note(`${c.name}: ${label(k)} pokes through the skin again`, 0.01, where);
      for (const q of hold) {
        const h = dot(sub(at(p, q.v), mid(p, q.t)), face(p, q.t));
        if (!m.opens?.has(label(q.name)) && q.h > 0.001 * size && h < -0.0008 * size && q.h - h > DEEP * size + (m.folds?.[label(q.name)] ?? 0)) note(`${c.name}: ${label(q.name)} sinks into its skin`, q.h - h, where);
        if (q.h < -0.001 * size && h > 0.0008 * size && h - q.h > LOOSE * size + Math.min(0.004, m.folds?.[label(q.name)] ?? 0) && !m.opens?.has(label(q.name)) && !m.blade?.(label(q.name), at(P, q.v))) note(`${c.name}: ${label(q.name)} comes out of its skin`, h - q.h, where);
      }
      // Planted feet: soles on the ground, going back at the clip's own speed.
      for (const [leg, ids] of Object.entries(m.feet)) {
        if (Array.from({ length: Math.min(every, f + 1) }, (_, e) => f - e).some((e) => !mv.down?.(leg as never, e / c.count))) delete plant[leg];
        if (!mv.down?.(leg as never, f / c.count)) continue;
        const v = m.soleOf(p, ids, P), s = plant[leg] ?? (plant[leg] = { from: f, z: v[2], x: v[0] }), go = Math.hypot(v[2] - (s.z - (mv.speed * (f - s.from)) / 60), v[0] - s.x);
        if (go > 0.004 * size) note(`${c.name}: foot ${leg} slides`, go, where);
        if (Math.abs(v[1]) > 0.004 * size) note(`${c.name}: foot ${leg} off the ground`, Math.abs(v[1]), where);
      }
    }
    if (mv.loop) {
      const all = Array.from({ length: c.count }, (_, f) => place(c.start + f)), jump = (f: number): number => { const [a, b, d] = [all[(f + c.count - 1) % c.count]!, all[f]!, all[(f + 1) % c.count]!]; let w = 0; for (let i = 0; i < b.length; i += 3) w = Math.max(w, Math.hypot(a[i]! - 2 * b[i]! + d[i]!, a[i + 1]! - 2 * b[i + 1]! + d[i + 1]!, a[i + 2]! - 2 * b[i + 2]! + d[i + 2]!)); return w; };
      const js = all.map((_, f) => jump(f)), inner = Math.max(...js.slice(2, -2)), seam = Math.max(js[0]!, js.at(-1)!);
      if (seam > inner * 1.3 + 0.001) note(`${c.name}: a jump where it loops`, seam, 'seam');
      if (inner > m.jerk) note(`${c.name}: a jerk`, inner, `frame ${js.indexOf(inner)}`);
    }
  }
  return { problems: [...found.values()].sort((a, b) => b.worst - a.worst), frames: n };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2), plain = args.filter((a) => !a.startsWith('--')), opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const [cmd, kind = 'pig', colour] = plain;
  if (cmd === 'strip') {
    const S = await import('./animal-shots.ts'), m = kind === 'fish' ? fishBake(colour!) : farmBake(kind, colour!), clip = plain[3]!, c = m.baked.clips.find((x) => x.name === clip)!, n = Number(opt('n') ?? 8), once = !m.moves[clip]!.loop;
    S.save(plain[4]!, S.strip((b) => S.soupOf(m.baked, c.start + Math.min(c.count - 1, Math.round(once ? (b * n * (c.count - 1)) / (n - 1) : b * c.count))), c.count / 60, c.speed ?? 0, { n, yaw: Number(opt('yaw') ?? Math.PI / 2), cols: Number(opt('cols') ?? 2), w: 700, h: 520, pitch: Number(opt('pitch') ?? 0.1) }));
  } else {
    let bad = 0;
    for (const k of Object.keys(kind === 'fish' ? FISH : FARM_MOVES[kind]!)) {
      if (colour && k !== colour) continue;
      const t = Date.now(), { problems, frames } = motionProblems(kind === 'fish' ? fishBake(k) : farmBake(kind, k), opt('clips')?.split(','), Number(opt('every') ?? 1), args.includes('--tell'), opt('part')?.split('/').map(Number) as [number, number] | undefined);
      console.log(`${kind} ${k}: ${problems.length ? `${problems.length} problems` : 'PASS'} (${frames} frames, ${Math.round((Date.now() - t) / 1000)} s)`);
      for (const p of problems) console.log(`  ${(p.worst * 1000).toFixed(1).padStart(6)} mm  ${p.what} (${p.frames} frames; worst ${p.at})`);
      bad += problems.length;
    }
    process.exitCode = bad ? 1 : 0;
  }
}
