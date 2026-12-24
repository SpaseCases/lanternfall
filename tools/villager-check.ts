// The villagers' motion checked by numbers, no browser: node tools/villager-check.ts [--who=farmer] [--clips=walk] [--step=2] [--verbose]
// Per body and clip (mm): `slide` a planted shoe against the ground, `sink` and `float` the lowest
// shoe under and over it, `legs` a leg outside the skirt that hides it, `arms` a hand or forearm
// inside the skirt or trunk, `carry` a basket, staff or tool inside the skirt, `grip` the hands' gap from (or depth in)
// the crate, the cart's shafts or the tool they work with. FAIL past the limits in LIMIT.
import { CRATE, SHAFT } from '../src/data/villagerHold.ts';
import { ALL_VILLAGERS } from './people/cast.ts';
import { stiffApron } from '../src/render/villagerLooks.ts';
import { skinned, type Skinned } from './people/crowdBin.ts';
import { HOLDS, type Thing } from './people/kit.ts';
import type { V3 } from './people/mesh.ts';
import { ACTS, isAct } from './people/acts.ts';
import { bakeClip, boneNames, CLIPS, GROUPS, restOf, type ClipId, type ClipOut, type GroupName, type Rest } from './people/rig.ts';
import { FPS } from './people/skeleton.ts';

const args = process.argv.slice(2);
const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const step = Number(opt('step') ?? 2), verbose = args.includes('--verbose');
/** Kneeling, sitting and crouching turn the front hem back over the knees, where legs outside the cloth are right: looked at by eye. */
const FOLDED = new Set<ClipId>(['interact', 'dress', 'sit', 'cower']);
export const LIMIT = { slide: 13, sink: 8, float: 12, legs: 30, arms: 25, carry: 30, grip: 22 };
type Row = Record<keyof typeof LIMIT, number>;

const LEG = new Set(['leg', 'wraps', 'shaft', 'shoe']);
const HAND = new Set(['palm', 'finger', 'thumb', 'forearm']);
const CLOTH = new Set(['skirt', 'apron', 'torso', 'cloak']);
const BINS = 72;

/** The cloth's outline round a height, as the far side seen from the middle: by height slice and direction. */
interface Shell { y0: number; dy: number; mid: [number, number][]; far: Float64Array[]; near: Float64Array[] }
function shell(tri: V3[], slices = 60): Shell {
  let lo = 9, hi = -9;
  for (const p of tri) (lo = Math.min(lo, p[1])), (hi = Math.max(hi, p[1]));
  const dy = (hi - lo) / slices || 1;
  const segs: [number, number, number, number][][] = Array.from({ length: slices }, () => []);
  for (let i = 0; i < tri.length; i += 3) {
    const t = [tri[i]!, tri[i + 1]!, tri[i + 2]!];
    const a = Math.min(t[0]![1], t[1]![1], t[2]![1]), b = Math.max(t[0]![1], t[1]![1], t[2]![1]);
    for (let s = Math.max(0, Math.ceil((a - lo) / dy - 0.5)); s < slices; s++) {
      const y = lo + (s + 0.5) * dy;
      if (y > b) break;
      const cut: number[] = [];
      for (let e = 0; e < 3; e++) {
        const p = t[e]!, q = t[(e + 1) % 3]!;
        if (p[1] <= y === q[1] <= y) continue;
        const k = (y - p[1]) / (q[1] - p[1]);
        cut.push(p[0] + (q[0] - p[0]) * k, p[2] + (q[2] - p[2]) * k);
      }
      if (cut.length === 4) segs[s]!.push(cut as [number, number, number, number]);
    }
  }
  const mid: [number, number][] = [], far: Float64Array[] = [], near: Float64Array[] = [];
  for (const sg of segs) {
    let x0 = 9, x1 = -9, z0 = 9, z1 = -9;
    for (const [ax, az, bx, bz] of sg) (x0 = Math.min(x0, ax, bx)), (x1 = Math.max(x1, ax, bx)), (z0 = Math.min(z0, az, bz)), (z1 = Math.max(z1, az, bz));
    const c: [number, number] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const f = new Float64Array(BINS), n = new Float64Array(BINS).fill(9);
    for (let b = 0; b < BINS; b++) {
      const dx = Math.sin((b / BINS) * Math.PI * 2), dz = Math.cos((b / BINS) * Math.PI * 2);
      for (const [ax, az, bx, bz] of sg) {
        const px = ax - c[0], pz = az - c[1], ex = bx - ax, ez = bz - az;
        const det = ex * dz - ez * dx;
        if (Math.abs(det) < 1e-12) continue;
        const u = (dx * pz - dz * px) / det;
        if (u < -1e-6 || u > 1 + 1e-6) continue;
        const t = Math.abs(dx) > Math.abs(dz) ? (px + ex * u) / dx : (pz + ez * u) / dz;
        if (t > 0) (f[b] = Math.max(f[b]!, t)), (n[b] = Math.min(n[b]!, t));
      }
    }
    // Only a whole ring covers anything: not the hem's dips.
    if (f.some((v) => !v)) f.fill(0);
    mid.push(c); far.push(f); near.push(n);
  }
  return { y0: lo, dy, mid, far, near };
}
/** How far past the cloth's surface a point is (below 0: inside); null where there is no cloth round it. */
function past(s: Shell, p: V3): number | null {
  const k = Math.floor((p[1] - s.y0) / s.dy);
  if (k < 1 || k >= s.mid.length - 1) return null; // the hem's own edge is not "covered"
  const [cx, cz] = s.mid[k]!;
  const x = p[0] - cx, z = p[2] - cz, r = Math.hypot(x, z);
  const b = ((Math.atan2(x, z) / (Math.PI * 2)) * BINS + BINS) % BINS;
  const i = Math.floor(b), j = (i + 1) % BINS;
  const f = s.far[k]!, g = [f[i]!, f[j]!];
  if (!g[0] || !g[1]) return null;
  return r - Math.min(g[0], g[1]);
}

function pose(cs: Skinned[], fr: number[][]): V3[] {
  const at = (m: number[], p: V3): V3 => [m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + m[3]!, m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2] + m[7]!, m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2] + m[11]!];
  return cs.map((c) => {
    const a = at(fr[c.a]!, c.pos);
    if (!c.w) return a;
    const b = at(fr[c.b]!, c.pos);
    return [a[0] + (b[0] - a[0]) * c.w, a[1] + (b[1] - a[1]) * c.w, a[2] + (b[2] - a[2]) * c.w];
  });
}
/** Signed distance from the crate's box. */
const box = (p: V3): number => {
  const d = CRATE.at.map((c, i) => Math.abs(p[i]! - c) - CRATE.size[i]! / 2);
  const out = Math.hypot(...d.map((v) => Math.max(0, v)));
  return out > 0 ? out : Math.max(...d);
};
/** Signed distance from the nearer shaft (a 5 cm square bar taken as round). */
const shaft = (p: V3): number => {
  const x = Math.abs(p[0]) - SHAFT.x, l = Math.hypot(1, SHAFT.slope), dy = p[1] - SHAFT.y - (p[2] - SHAFT.z) * SHAFT.slope;
  return Math.hypot(x, dy / l) - 0.025;
};

/** Distance from a point to a triangle. */
function near(p: V3, a: V3, b: V3, c: V3): number {
  const sb = (u: V3, v: V3): V3 => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dt = (u: V3, v: V3): number => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = sb(b, a), ac = sb(c, a), ap = sb(p, a), d1 = dt(ab, ap), d2 = dt(ac, ap), at = (v: number, w: number): number => Math.hypot(ap[0] - ab[0] * v - ac[0] * w, ap[1] - ab[1] * v - ac[1] * w, ap[2] - ab[2] * v - ac[2] * w);
  if (d1 <= 0 && d2 <= 0) return at(0, 0);
  const bp = sb(p, b), d3 = dt(ab, bp), d4 = dt(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
  const cp = sb(p, c), d5 = dt(ab, cp), d6 = dt(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return at(1 - w, w); }
  const k = 1 / (va + vb + vc);
  return at(vb * k, vc * k);
}
type Hit = (from: number[], P: V3[], out: 1 | -1, say: (mm: number, i: number) => void) => void;
/**
 * Bent and kneeling bodies aren't a stack of rings, so an act's clipping is found edge by edge: every
 * edge of a leg, arm or tool that runs through a face of the cloth, and how far its end gets past it
 * (`out` 1: outside, legs; -1: inside, hands and tools).
 */
function faces(cs: Skinned[], cloth: number[], P: V3[]): Hit {
  const T: { a: V3; b: V3; c: V3; n: V3; lo: number[]; hi: number[] }[] = [];
  for (let k = 0; k < cloth.length; k += 3) {
    const i = cloth[k]!, a = P[i]!, b = P[i + 1]!, c = P[i + 2]!;
    const flat = (p: V3, q: V3, r: V3): V3 => { const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]; return [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]; };
    const n0 = flat(cs[i]!.pos, cs[i + 1]!.pos, cs[i + 2]!.pos), m = cs[i]!.nor, n = flat(a, b, c), l = Math.hypot(...n);
    if (l < 1e-9) continue;
    const g = cs[i]!.pos;
    if (m[0] * g[0] + m[2] * (g[2] + 0.022) < -0.15 * Math.hypot(g[0], g[2] + 0.022)) continue; // a lining
    const s = (n0[0] * m[0] + n0[1] * m[1] + n0[2] * m[2] < 0 ? -1 : 1) / l;
    T.push({ a, b, c, n: [n[0] * s, n[1] * s, n[2] * s] as V3, lo: [0, 1, 2].map((x) => Math.min(a[x]!, b[x]!, c[x]!)), hi: [0, 1, 2].map((x) => Math.max(a[x]!, b[x]!, c[x]!)) });
  }
  const vol = (p: V3, a: V3, b: V3, c: V3): number => {
    const x = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], y = [b[0] - p[0], b[1] - p[1], b[2] - p[2]], z = [c[0] - p[0], c[1] - p[1], c[2] - p[2]];
    return x[0]! * (y[1]! * z[2]! - y[2]! * z[1]!) - x[1]! * (y[0]! * z[2]! - y[2]! * z[0]!) + x[2]! * (y[0]! * z[1]! - y[1]! * z[0]!);
  };
  return (from, Q, out, say) => {
    for (let k = 0; k < from.length; k += 3) for (let e = 0; e < 3; e++) {
      const i = from[k + e]!, j = from[k + ((e + 1) % 3)]!, p = Q[i]!, q = Q[j]!;
      if (p[1] < 0.01 && q[1] < 0.01) continue;
      for (const t of T) {
        if (Math.min(p[0], q[0]) > t.hi[0]! || Math.max(p[0], q[0]) < t.lo[0]! || Math.min(p[1], q[1]) > t.hi[1]! || Math.max(p[1], q[1]) < t.lo[1]! || Math.min(p[2], q[2]) > t.hi[2]! || Math.max(p[2], q[2]) < t.lo[2]!) continue;
        const dp = (p[0] - t.a[0]) * t.n[0] + (p[1] - t.a[1]) * t.n[1] + (p[2] - t.a[2]) * t.n[2], dq = (q[0] - t.a[0]) * t.n[0] + (q[1] - t.a[1]) * t.n[1] + (q[2] - t.a[2]) * t.n[2];
        if (dp * dq > 0) continue;
        const u = vol(p, q, t.a, t.b) > 0, v = vol(p, q, t.b, t.c) > 0, w = vol(p, q, t.c, t.a) > 0;
        if (u !== v || v !== w) continue;
        const [m, d] = dp * out > dq * out ? [i, dp * out] : [j, dq * out];
        if (d < 0.004) continue;
        // Not past one face only: how far from any cloth.
        let least = d;
        for (const o of T) if (least > 0) least = Math.min(least, near(Q[m]!, o.a, o.b, o.c));
        say(least * 1000, m);
      }
    }
  };
}

/** What each hand is on in an act: its tool, or the other thing it holds. */
const IN_HAND: Partial<Record<ClipId, Partial<Record<'l' | 'r', Thing>>>> = { hammer: { l: 'peg' }, smith: { l: 'tongs' }, shoot: { l: 'bow' } };
const TOOLS = new Set(['toolhaft', 'toolhead', 'tooledge', 'toolload']);
/** Signed distance from a tool's handle. */
function haft(t: Thing, m: number[]): (p: V3) => number {
  const at = (p: V3): V3 => [m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + m[3]!, m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2] + m[7]!, m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2] + m[11]!];
  const lines = HOLDS[t]!.map((h) => ({ l: h.line.map(at), r: h.r }));
  return (p) => {
    let d = 9;
    for (const { l, r } of lines) for (let i = 0; i + 1 < l.length; i++) {
      const a = l[i]!, b = l[i + 1]!, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
      const u = Math.max(0, Math.min(1, (v[0]! * e[0]! + v[1]! * e[1]! + v[2]! * e[2]!) / (e[0]! ** 2 + e[1]! ** 2 + e[2]! ** 2)));
      d = Math.min(d, Math.hypot(v[0]! - e[0]! * u, v[1]! - e[1]! * u, v[2]! - e[2]! * u) - r);
    }
    return d;
  };
}

const worst: string[] = [];
export function check(cs: Skinned[], rest: Rest, clip: ClipOut, every = 2): Row {
  const row: Row = { slide: 0, sink: 0, float: 0, legs: 0, arms: 0, carry: 0, grip: 0 };
  const id = clip.id;
  const idx = (f: (c: Skinned) => boolean): number[] => cs.flatMap((c, i) => (f(c) ? [i] : []));
  const shoes = [1, -1].map((s) => idx((c) => c.part === 'shoe' && c.pos[0] * s > 0));
  const cloth = idx((c) => CLOTH.has(c.part)), skirts = idx((c) => c.part === 'skirt' || c.part === 'apron');
  const legs = idx((c) => LEG.has(c.part)), hands = idx((c) => HAND.has(c.part)), kit = idx((c) => c.part === 'basket' || c.part === 'staff' || c.part === 'tool'), tools = idx((c) => TOOLS.has(c.part));
  const names = boneNames(rest.g), act = isAct(id) ? ACTS[id] as { tool?: Thing; hands?: ('l' | 'r')[] } : null;
  const worse = (k: keyof Row, mm: number, f: number, note = ''): void => {
    if (mm > row[k]) { row[k] = mm; if (verbose && mm > LIMIT[k]) worst.push(`${id} f${f} ${k} ${mm.toFixed(0)} ${note}`); }
  };
  const posed = clip.frames.map((fr, f) => (f % every && !clip.speed ? null : pose(cs, fr)));
  const drift = [0, 0], from = [[0, 0], [0, 0]];
  for (let f = 0; f < clip.count; f++) {
    const P = posed[f];
    if (!P) continue;
    const low = shoes.map((s) => Math.min(...s.map((i) => P[i]![1])));
    worse('sink', -Math.min(...low) * 1000, f);
    if (id !== 'death' && !(clip.speed > 2)) worse('float', Math.min(...low) * 1000, f);
    if (clip.speed) {
      const Q = posed[(f + 1) % clip.count]!;
      shoes.forEach((s, k) => {
        // The part of the sole that is on the ground in both frames should stay where it is on the ground.
        const on = s.filter((i) => P[i]![1] < 0.006 && Q[i]![1] < 0.006);
        if (!on.length) { drift[k] = 0; from[k] = [0, 0]; return; }
        const dx = on.reduce((a, i) => a + Q[i]![0] - P[i]![0], 0) / on.length, dz = on.reduce((a, i) => a + Q[i]![2] - P[i]![2] + clip.speed / FPS, 0) / on.length;
        worse('slide', Math.hypot(dx, dz) * 1000, f, k ? 'right' : 'left');
      });
    }
    if (f % every) continue;
    if (act) {
      const S = faces(cs, skirts, P), A = faces(cs, cloth, P);
      if (!FOLDED.has(id)) S(legs, P, 1, (mm, i) => worse('legs', mm, f, `${cs[i]!.part} ${P[i]!.map((v) => v.toFixed(2))}`));
      A(hands, P, -1, (mm, i) => worse('arms', mm, f, `${cs[i]!.part} ${P[i]!.map((v) => v.toFixed(2))}`));
      A(tools.filter((i) => names[cs[i]!.a] !== 'stool'), P, -1, (mm, i) => worse('carry', mm, f, `${names[cs[i]!.a]} ${cs[i]!.part} ${P[i]!.map((v) => v.toFixed(2))}`));
    }
    const skirt = shell(skirts.map((i) => P[i]!)), all = shell(cloth.map((i) => P[i]!), 90);
    // (Nobody in the game sees a villager fall: raiders leave them be. That clip is only in the viewer.)
    if (id !== 'death' && !act) for (const i of legs) { const d = past(skirt, P[i]!); if (d !== null && !(clip.speed > 2 && cs[i]!.part === 'shoe' && P[i]![1] < skirt.y0 + 0.14)) worse('legs', d * 1000, f, cs[i]!.part); } // a running heel kicks up under the back hem
    if (id !== 'death' && !act) for (const i of hands) { const d = past(all, P[i]!); if (d !== null) worse('arms', -d * 1000, f, `${cs[i]!.part} ${P[i]!.map((v) => v.toFixed(2))}`); }
    if (id !== 'death') for (const i of kit) if (P[i]![1] > 0) { const d = past(skirt, P[i]!); if (d !== null) worse('carry', -d * 1000, f, cs[i]!.part); }
    if (act) for (const k of ['l', 'r'] as const) {
      const t = IN_HAND[id]?.[k] ?? (act.tool && (act.hands ?? ['l', 'r']).includes(k) ? act.tool : null);
      if (!t) continue;
      const on = haft(t, clip.frames[f]![names.indexOf(t)]!), s = k === 'l' ? 1 : -1;
      const m = Math.min(...hands.filter((i) => cs[i]!.pos[0] * s > 0 && cs[i]!.part !== 'forearm').map((i) => on(P[i]!)));
      worse('grip', Math.abs(m) * 1000, f, `${t} ${k} ${m > 0 ? 'off it' : 'in it'}`);
    }
    const thing = id === 'carry' || id === 'carryrun' || id === 'hold' ? box : id.startsWith('pull') ? shaft : null;
    if (thing) for (const s of [1, -1]) {
      const d = hands.filter((i) => cs[i]!.pos[0] * s > 0 && cs[i]!.part !== 'forearm').map((i) => thing(P[i]!));
      const m = Math.min(...d);
      worse('grip', Math.abs(m) * 1000, f, m > 0 ? 'off it' : 'in it');
    }
  }
  return row;
}

if (process.argv[1]?.endsWith('villager-check.ts')) {
  const who = opt('who')?.split(','), clips = (opt('clips')?.split(',') ?? CLIPS) as ClipId[];
  let bad = 0;
  console.log(`${'mm'.padEnd(24)}${Object.keys(LIMIT).map((k) => k.padStart(7)).join('')}`);
  for (const gn of Object.keys(GROUPS) as GroupName[]) {
    const mine = ALL_VILLAGERS.filter((v) => v.group === gn && (!who || who.includes(v.name)));
    if (!mine.length) continue;
    const rest = restOf(GROUPS[gn]);
    const baked = clips.map((c) => bakeClip(rest, c));
    for (const v of mine) {
      const cs = skinned(v.look, rest);
      for (const c of baked) {
        const r = check(cs, rest, c, step);
        const fails = stiffApron(`villager-${v.name}`) && c.id === 'cower' ? [] : /* the game never has him cower */ (Object.keys(LIMIT) as (keyof Row)[]).filter((k) => r[k] > LIMIT[k] + 0.5);
        bad += fails.length;
        if (fails.length || verbose || who) console.log(`${`${v.name} ${c.id}`.padEnd(24)}${(Object.keys(LIMIT) as (keyof Row)[]).map((k) => r[k].toFixed(0).padStart(7)).join('')}${fails.length ? `  FAIL ${fails.join(' ')}` : ''}`);
        if (verbose) { for (const w of worst.splice(0).slice(-6)) console.log(`    ${w}`); }
      }
    }
  }
  console.log(bad ? `FAIL: ${bad} past the limits` : 'PASS');
  process.exitCode = bad ? 1 : 0;
}
