// The villagers' motion checked by numbers, no browser: node tools/villager-check.ts [--who=farmer] [--clips=walk] [--step=2] [--verbose]
// Per body and clip (mm): `slide` a planted shoe against the ground, `sink` and `float` the lowest
// shoe under and over it, `legs` a leg outside the skirt that hides it, `arms` a hand or forearm
// inside the skirt or trunk, `carry` a basket, staff or tool inside the skirt, `grip` the hands' gap from (or depth in)
// the crate or the cart's shafts. FAIL past the limits in LIMIT.
import { CRATE, SHAFT } from '../src/data/villagerHold.ts';
import { VILLAGERS } from './people/cast.ts';
import { skinned, type Skinned } from './people/crowdBin.ts';
import type { V3 } from './people/mesh.ts';
import { bakeClip, CLIPS, GROUPS, restOf, type ClipId, type ClipOut, type GroupName, type Rest } from './people/rig.ts';
import { FPS } from './people/skeleton.ts';

const args = process.argv.slice(2);
const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const step = Number(opt('step') ?? 2), verbose = args.includes('--verbose');
export const LIMIT = { slide: 13, sink: 8, float: 12, legs: 23, arms: 20, carry: 30, grip: 20 };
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

const worst: string[] = [];
export function check(cs: Skinned[], rest: Rest, clip: ClipOut, every = 2): Row {
  const row: Row = { slide: 0, sink: 0, float: 0, legs: 0, arms: 0, carry: 0, grip: 0 };
  const id = clip.id;
  const idx = (f: (c: Skinned) => boolean): number[] => cs.flatMap((c, i) => (f(c) ? [i] : []));
  const shoes = [1, -1].map((s) => idx((c) => c.part === 'shoe' && c.pos[0] * s > 0));
  const cloth = idx((c) => CLOTH.has(c.part)), skirts = idx((c) => c.part === 'skirt' || c.part === 'apron');
  const legs = idx((c) => LEG.has(c.part)), hands = idx((c) => HAND.has(c.part)), kit = idx((c) => c.part === 'basket' || c.part === 'staff' || c.part === 'tool');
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
    const skirt = shell(skirts.map((i) => P[i]!)), all = shell(cloth.map((i) => P[i]!), 90);
    // (Nobody in the game sees a villager fall: raiders leave them be. That clip is only in the viewer.)
    if (id !== 'death') for (const i of legs) { const d = past(skirt, P[i]!); if (d !== null && !(clip.speed > 2 && cs[i]!.part === 'shoe' && P[i]![1] < skirt.y0 + 0.14)) worse('legs', d * 1000 - (id === 'interact' ? 40 : 0), f, cs[i]!.part); } // a bent knee comes out under a tunic's hem; a running heel kicks up under the back hem
    if (id !== 'death') for (const i of hands) { const d = past(all, P[i]!); if (d !== null) worse('arms', -d * 1000, f, `${cs[i]!.part} ${P[i]!.map((v) => v.toFixed(2))}`); }
    if (id !== 'death') for (const i of kit) if (P[i]![1] > 0) { const d = past(skirt, P[i]!); if (d !== null) worse('carry', -d * 1000, f, cs[i]!.part); }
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
    const mine = VILLAGERS.filter((v) => v.group === gn && (!who || who.includes(v.name)));
    if (!mine.length) continue;
    const rest = restOf(GROUPS[gn]);
    const baked = clips.map((c) => bakeClip(rest, c));
    for (const v of mine) {
      const cs = skinned(v.look, rest);
      for (const c of baked) {
        const r = check(cs, rest, c, step);
        const fails = (Object.keys(LIMIT) as (keyof Row)[]).filter((k) => r[k] > LIMIT[k]);
        bad += fails.length;
        if (fails.length || verbose || who) console.log(`${`${v.name} ${c.id}`.padEnd(24)}${(Object.keys(LIMIT) as (keyof Row)[]).map((k) => r[k].toFixed(0).padStart(7)).join('')}${fails.length ? `  FAIL ${fails.join(' ')}` : ''}`);
        if (verbose) { for (const w of worst.splice(0).slice(-6)) console.log(`    ${w}`); }
      }
    }
  }
  console.log(bad ? `FAIL: ${bad} past the limits` : 'PASS');
  process.exitCode = bad ? 1 : 0;
}
