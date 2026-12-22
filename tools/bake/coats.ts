// 7g: the horse's coats. A coat is colours for the source model's parts (body, mane, muzzle, hooves)
// and markings laid over them in order. A marking is a field over the standing horse (metres; above 0
// is inside): the mesh is cut along its edge, so a sock or a patch has a clean outline and the
// model keeps its flat facets. Bones and frames don't change, so every coat shares the horse's movements.
import type { HorseCoat } from '../../src/data/horseCoats.ts';
import type { Baked } from './crowdFile.ts';

type V = [number, number, number];
type Part = 'body' | 'light' | 'dark' | 'hair' | 'muzzle' | 'hoof' | 'eye' | 'white';
/** The source's flat colours (sRGB) and the part each one paints. */
const PARTS: Record<string, Part> = { '110,75,44': 'body', '140,96,56': 'light', '84,58,35': 'dark', '50,50,50': 'hair', '55,46,33': 'muzzle', '96,91,83': 'hoof', '20,20,20': 'eye', '168,168,168': 'white' };
export interface Mark {
  /** Above 0 inside; `bone` is what the point hangs on. */
  at(p: V, bone: string): number;
  colour: string;
  /** The parts it colours (default: the hide's). */
  on?: string[];
  /** The longest edge (m) left where the marking's edge runs (finer = rounder). */
  fine?: number;
  /** The field is a true distance (m): only edges the marking can reach are halved. */
  true?: boolean;
}
export interface Coat { body: string; light: string; dark: string; hair: string; muzzle: string; hoof: string; marks: Mark[]; /** How much facets differ in lightness, 0-1. */ mottle?: number }

const HIDE: string[] = ['body', 'light', 'dark'];
const hash = (x: number, y: number, z: number): number => { let h = (Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth noise, -1 to 1, `size` metres a lump. */
export function noise(p: V, size: number, seed = 0): number {
  const q = p.map((v) => v / size + 50), i = q.map(Math.floor) as V, f = q.map((v, k) => v - i[k]!).map((v) => v * v * (3 - 2 * v));
  let s = 0;
  for (let c = 0; c < 8; c++) { const d = [c & 1, (c >> 1) & 1, c >> 2]; s += hash(i[0] + d[0]! + seed * 101, i[1] + d[1]!, i[2] + d[2]!) * d.reduce((w, on, k) => w * (on ? f[k]! : 1 - f[k]!), 1); }
  return s * 2 - 1;
}

// ---------- the markings ----------
type LegName = 'fl' | 'fr' | 'hl' | 'hr';
const legOf = (p: V): LegName => `${p[2] > -0.25 ? 'f' : 'h'}${p[0] > 0 ? 'l' : 'r'}` as LegName;
/** Coloured from the hoof up to a height on each leg, with an uneven top. */
export const legs = (colour: string, h: Partial<Record<LegName, number>>, rough = 0.025): Mark => ({ colour, on: HIDE, fine: 0.05, at: (p, bone) => { const top = h[legOf(p)]; return top === undefined || /Tail|Head/.test(bone) ? -1 : top + rough * noise(p, 0.07, 3) + (p[2] > -0.25 ? 0 : 0.03 * Math.sin(p[2] * 30)) - p[1]; } });
const FACE0: V = [0.013, 1.885, 0.998], FACE1: V = [0.013, 1.535, 1.23];
/** A white face: wide at the forehead and nose by `w` (m across, from the poll 0 to the lip 1), on the front of the head only. */
export const face = (colour: string, w: (t: number) => number, on = [...HIDE, 'muzzle']): Mark => ({
  colour, on, fine: 0.035,
  at: (p, bone) => {
    if (bone !== 'Head') return -1;
    const d = [FACE1[1] - FACE0[1], FACE1[2] - FACE0[2]] as const, L2 = d[0] ** 2 + d[1] ** 2, t = ((p[1] - FACE0[1]) * d[0] + (p[2] - FACE0[2]) * d[1]) / L2, behind = ((p[1] - FACE0[1]) * d[1] - (p[2] - FACE0[2]) * d[0]) / Math.sqrt(L2);
    return Math.min(w(Math.max(-0.2, Math.min(1.2, t))) / 2 - Math.abs(p[0] - 0.013), 0.06 + behind * Math.sign(-1), 0.2);
  },
});
export const blaze = (colour: string, wide = 0.055): Mark => face(colour, (t) => (t < 0.02 ? -0.1 : wide * (t < 0.3 ? 1.25 : 0.8 + 0.5 * Math.max(0, t - 0.6))));
export const star = (colour: string, size = 0.05): Mark => face(colour, (t) => 2 * (size / 2 - Math.abs(t - 0.2) * 0.42 * 0.8));
/** Big patches with wavering edges: balls at [x, y, z, radius]; x's sign keeps a patch on its side. */
export const patches = (colour: string, balls: [number, number, number, number][], on = HIDE, waver = 0.07): Mark => ({ colour, on, fine: 0.07, at: (p, bone) => (bone === 'Head' ? -1 : Math.max(...balls.map(([x, y, z, r]) => r - Math.hypot((p[0] - x) * 0.8, p[1] - y, p[2] - z))) + waver * noise(p, 0.16, 7)) });
/** Round spots scattered where `where` is above 0: one at most per `cell` metres. */
export const spots = (colour: string, cell: number, size: number, where: (p: V) => number, share = 1, seed = 1): Mark => ({
  colour, on: ['body'], fine: size * 1.1,
  at: (p) => {
    const w = where(p);
    if (w < -0.1) return -1;
    let best = -1;
    const c = p.map((v) => Math.floor(v / cell));
    for (let i = 0; i < 27; i++) {
      const q = [c[0]! + (i % 3) - 1, c[1]! + (Math.floor(i / 3) % 3) - 1, c[2]! + Math.floor(i / 9) - 1] as V;
      if (hash(q[0], q[1], q[2] + seed * 57) > share) continue;
      const o = [0, 1, 2].map((k) => (q[k]! + 0.25 + 0.5 * hash(q[0] + k * 17, q[1] + seed, q[2])) * cell);
      best = Math.max(best, size * (0.6 + 0.4 * hash(q[2], q[0], q[1] + seed)) - Math.hypot(p[0] - o[0]!, p[1] - o[1]!, p[2] - o[2]!));
    }
    return Math.min(best, w);
  },
});
/** The dark line down a dun's back. */
const stripe = (colour: string): Mark => ({ colour, on: HIDE, fine: 0.06, at: (p, bone) => (/Head|Neck|Tail/.test(bone) || p[1] < 1.36 ? -1 : 0.024 - Math.abs(p[0])) });
/** The mane or tail where a field is above 0. */
const hairWhere = (colour: string, at: (p: V) => number): Mark => ({ colour, on: ['hair'], fine: 0.08, at });

const WHITE = '#e4ddd0', PALE = '#b5a68c';
export const COATS: Record<HorseCoat, Coat> = {
  bay: { body: '#6e4b2c', light: '#8c6038', dark: '#543a23', hair: '#323232', muzzle: '#372e21', hoof: '#605b53', marks: [] },
  'dark-bay': { body: '#573a29', light: '#6b4931', dark: '#432c1f', hair: '#2b2827', muzzle: '#2f2520', hoof: '#4a453e', marks: [legs('#2e2825', { fl: 0.62, fr: 0.62, hl: 0.66, hr: 0.66 }, 0.05), legs(WHITE, { hl: 0.2 }), star(WHITE)] },
  chestnut: { body: '#854f2d', light: '#9c633a', dark: '#6c3f24', hair: '#a87a4c', muzzle: '#5e4030', hoof: '#7d705d', marks: [legs(WHITE, { hl: 0.36, hr: 0.3, fl: 0.2 }), blaze(WHITE)] },
  palomino: { body: '#b98a45', light: '#cda45f', dark: '#977036', hair: '#e2d6bb', muzzle: '#6f5946', hoof: '#8d7d64', marks: [legs(WHITE, { fl: 0.24, fr: 0.3, hl: 0.34, hr: 0.38 }), blaze(WHITE, 0.045)] },
  dun: { body: '#a5875a', light: '#b99c6e', dark: '#856b46', hair: '#2b2521', muzzle: '#3b3027', hoof: '#514a40', marks: [stripe('#4a3626'), legs('#33291f', { fl: 0.58, fr: 0.58, hl: 0.62, hr: 0.62 }, 0.05)] },
  black: { body: '#3b3838', light: '#494545', dark: '#2f2c2c', hair: '#262424', muzzle: '#2b2828', hoof: '#4a4641', marks: [star(WHITE, 0.06), legs(WHITE, { hr: 0.24 })] },
  grey: { body: '#a3a29e', light: '#bdbbb5', dark: '#7f7e7b', hair: '#77767a', muzzle: '#454342', hoof: '#4d4a46', mottle: 0.03, marks: [
    { colour: '#83827f', on: HIDE, fine: 0.09, at: (p, b) => (/Head|Neck/.test(b) ? -1 : 0.95 - p[1] + 0.07 * noise(p, 0.2, 5)) }, { colour: '#5c5b5a', on: HIDE, fine: 0.06, at: (p, b) => (/Head/.test(b) ? -1 : 0.6 - p[1] + 0.05 * noise(p, 0.12, 5)) },
    spots('#b5b3ad', 0.115, 0.05, (p) => Math.min(p[1] - 0.98, 0.3 - p[2], 1) + 0.1 * noise(p, 0.3, 2), 0.95)] },
  white: { body: '#d9d4c8', light: '#e6e2d8', dark: '#bdb7aa', hair: '#ece8de', muzzle: '#6b625c', hoof: '#6d675d', mottle: 0.02, marks: [] },
  'blue-roan': { body: '#6d7278', light: '#7f858b', dark: '#565a60', hair: '#2a2a2e', muzzle: '#29292c', hoof: '#403d3a', mottle: 0.06, marks: [
    { colour: '#35353a', on: HIDE, fine: 0.05, at: (p) => (p[1] > 1.2 && p[2] > 0.3 ? 0.6 * p[2] + 0.8 * p[1] - 1.8 : 0.62 - p[1]) + 0.05 * noise(p, 0.1, 5) }] },
  'bay-pinto': { body: '#6d4a30', light: '#866042', dark: '#553823', hair: '#262322', muzzle: '#372a22', hoof: PALE, marks: [
    legs(WHITE, { fl: 0.72, fr: 0.66, hl: 0.6, hr: 0.7 }, 0.06), patches(WHITE, [[0.12, 1.5, 0.12, 0.27], [-0.14, 1.32, 0.2, 0.3], [0.24, 1.2, -0.42, 0.25], [-0.16, 1.45, -0.72, 0.28], [0, 0.92, -0.1, 0.2]]),
    hairWhere(WHITE, (p) => (p[2] > 0 ? 0.5 - p[2] : -1)), blaze(WHITE, 0.07)] },
  'black-pinto': { body: '#3a3635', light: '#474241', dark: '#2e2a29', hair: '#252222', muzzle: '#302b2a', hoof: PALE, marks: [
    legs(WHITE, { fl: 0.6, fr: 0.74, hl: 0.68, hr: 0.56 }, 0.06), patches(WHITE, [[0.2, 1.25, 0.05, 0.31], [-0.1, 1.5, -0.12, 0.29], [0.1, 1.42, -0.9, 0.27], [-0.24, 1.15, 0.35, 0.2], [0.05, 1.62, 0.5, 0.18]]),
    hairWhere(WHITE, (p) => (p[2] < 0 ? 1.05 - p[1] : 0.62 - Math.abs(p[2] - 0.5) * 4)), star(WHITE, 0.055)] },
  spotted: { body: '#774c30', light: '#8d5f3f', dark: '#5f3b25', hair: '#3a2c25', muzzle: '#4e382d', hoof: '#8d7f6b', marks: [
    patches(WHITE, [[0, 1.42, -0.86, 0.5], [0, 1.45, -0.5, 0.33]], HIDE, 0.1), spots('#6a4029', 0.115, 0.042, (p) => Math.max(0.44 - Math.hypot(p[1] - 1.42, p[2] + 0.86), 0.28 - Math.hypot(p[1] - 1.45, p[2] + 0.5)), 1, 4), legs(WHITE, { hl: 0.26, hr: 0.22 }), star(WHITE)] },
};

const hex = (c: string): V => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as V;

/** A corner: its place and facing, every bone it leans on (its first corner's strongest first), and the marking's value there. */
export interface Vert { p: V; n: V; w: Map<number, number>; f: number }
/** The point `k` of the way from one corner to the next. The same from either side of an edge, so neighbours stay joined. */
function between(a: Vert, b: Vert, k: number): Vert {
  const w = new Map<number, number>(), mix = (x: V, y: V): V => [0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * k) as V;
  for (const [v, s] of [[a, 1 - k], [b, k]] as const) for (const [bone, x] of v.w) w.set(bone, (w.get(bone) ?? 0) + x * s);
  return { p: mix(a.p, b.p), n: mix(a.n, b.n), w, f: 0 };
}
const main = (v: Vert): number => { let best = -1, w = -1; for (const [b, x] of v.w) if (x > w + 1e-9 || (x > w - 1e-9 && b < best)) (best = b), (w = x); return best; };
/** A corner may lean on two bones only. For one that leans on more, the pair and share that keep it closest to where all of them would put it, over the horse's movements. */
function twoBones(horse: Baked, v: Vert, beats: number[]): [number, number, number] {
  const all = [...v.w].filter((q) => q[1] > 0.001);
  if (all.length < 3) return [all[0]![0], all[1]?.[0] ?? all[0]![0], all.length === 1 ? 1 : all[0]![1] / (all[0]![1] + all[1]![1])];
  const at = (f: number, b: number): V => { const o = (f * horse.boneCount + b) * 12, e = horse.frames; return [0, 4, 8].map((r) => e[o + r]! * v.p[0] + e[o + r + 1]! * v.p[1] + e[o + r + 2]! * v.p[2] + e[o + r + 3]!) as V; };
  const q = all.map(([b]) => beats.map((f) => at(f, b))), sum = all.reduce((s, x) => s + x[1], 0), goal = beats.map((_, f) => [0, 1, 2].map((k) => all.reduce((s, x, i) => s + (x[1] / sum) * q[i]![f]![k]!, 0)));
  let best: [number, number, number] = [all[0]![0], all[0]![0], 1], least = Infinity;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    let up = 0, dn = 1e-12;
    goal.forEach((g, f) => g.forEach((x, k) => { const d = q[i]![f]![k]! - q[j]![f]![k]!; up += (x - q[j]![f]![k]!) * d; dn += d * d; }));
    const w = Math.min(1, Math.max(0, up / dn));
    let miss = 0;
    goal.forEach((g, f) => g.forEach((x, k) => (miss += (w * q[i]![f]![k]! + (1 - w) * q[j]![f]![k]! - x) ** 2)));
    if (miss < least) (least = miss), (best = [all[i]![0], all[j]![0], w]);
  }
  return best;
}
const ordered = (a: Vert, b: Vert): boolean => a.p[0] - b.p[0] || a.p[1] - b.p[1] || a.p[2] - b.p[2] ? (a.p[0] - b.p[0] || a.p[1] - b.p[1] || a.p[2] - b.p[2]) < 0 : true;

export interface Tri { v: [Vert, Vert, Vert]; part: string; c: V }
/** Lay markings over a mesh in order, cutting it along their edges; `hide` is what a marking colours when it doesn't say; `loose` parts share no edge with another, so a marking that isn't on them leaves them whole. */
export function lay(tris: Tri[], marks: Mark[], hide: string[], boneOf: (v: Vert) => string, loose: string[] = []): Tri[] {
  for (const m of marks) {
    const on = m.on ?? hide, c = hex(m.colour), fine = m.fine ?? 0.07, val = (v: Vert): number => (v.f = m.at(v.p, boneOf(v)) || 1e-6);
    // Every part is cut, so no edge is left whole on one side only; the marking colours just its own parts.
    const skip = (t: Tri): boolean => loose.includes(t.part) && !on.includes(t.part);
    let open = tris.filter((t) => !skip(t));
    const out = tris.filter(skip);
    // Halve long edges near the marking's edge (both neighbours decide alike, from the edge alone).
    for (let round = 0; round < 5; round++) {
      const next: Tri[] = [];
      for (const t of open) {
        const v = t.v;
        v.forEach(val);
        const cut = [0, 1, 2].map((k) => {
          const [a, b] = [v[k]!, v[(k + 1) % 3]!], L = Math.hypot(...a.p.map((x, i) => x - b.p[i]!));
          return L > fine && (!m.true || Math.abs(a.f) + Math.abs(b.f) < L * 1.2) && Math.min(Math.abs(a.f), Math.abs(b.f)) < L && (a.f * b.f < 0 || Math.min(Math.abs(a.f), Math.abs(b.f)) < L * 0.6) ? (ordered(a, b) ? between(a, b, 0.5) : between(b, a, 0.5)) : null;
        });
        const n = cut.filter(Boolean).length, mk = (a: Vert, b: Vert, d: Vert): void => void next.push({ ...t, v: [{ ...a }, { ...b }, { ...d }] });
        if (!n) mk(...v);
        else if (n === 3) (mk(v[0], cut[0]!, cut[2]!), mk(v[1], cut[1]!, cut[0]!), mk(v[2], cut[2]!, cut[1]!), mk(cut[0]!, cut[1]!, cut[2]!));
        else {
          const k = n === 1 ? cut.findIndex(Boolean) : cut.findIndex((x, i) => x && cut[(i + 1) % 3]), [a, b, d] = [v[k]!, v[(k + 1) % 3]!, v[(k + 2) % 3]!];
          if (n === 1) (mk(a, cut[k]!, d), mk(cut[k]!, b, d));
          else (mk(cut[k]!, b, cut[(k + 1) % 3]!), mk(a, cut[k]!, cut[(k + 1) % 3]!), mk(a, cut[(k + 1) % 3]!, d));
        }
      }
      const same = next.length === open.length;
      open = next;
      if (same) break;
    }
    // Then cut along the edge itself.
    for (const t of open) {
      const v = t.v;
      v.forEach(val);
      const inside = v.map((q) => q.f > 0), n = inside.filter(Boolean).length;
      if (n === 0) out.push(t);
      else if (n === 3) out.push(on.includes(t.part) ? { ...t, c } : t);
      else {
        const k = inside.findIndex((x) => x === (n === 1)), [a, b, d] = [v[k]!, v[(k + 1) % 3]!, v[(k + 2) % 3]!];
        const x = (p: Vert, q: Vert): Vert => (ordered(p, q) ? between(p, q, p.f / (p.f - q.f)) : between(q, p, q.f / (q.f - p.f)));
        const ab = x(a, b), ad = x(a, d), mine = on.includes(t.part) ? c : t.c, ca = n === 1 ? mine : t.c, cb = n === 1 ? t.c : mine;
        out.push({ ...t, v: [{ ...a }, ab, ad], c: ca }, { ...t, v: [{ ...ab }, { ...b }, { ...d }], c: cb }, { ...t, v: [{ ...ab }, { ...d }, { ...ad }], c: cb });
      }
    }
    tris = out;
  }
  return tris;
}

/** A horse in another coat: the same bones and frames, its mesh cut along the markings. */
export function paint(horse: Baked, boneNames: string[], coat: Coat): Baked {
  const at = (i: number): Vert => ({ p: [0, 1, 2].map((k) => horse.positions[i * 3 + k]!) as V, n: [0, 1, 2].map((k) => horse.normals[i * 3 + k]!) as V, w: new Map(horse.weights[i * 2 + 1]! && horse.bones[i * 2] !== horse.bones[i * 2 + 1] ? [[horse.bones[i * 2]!, horse.weights[i * 2]! / 255], [horse.bones[i * 2 + 1]!, horse.weights[i * 2 + 1]! / 255]] : [[horse.bones[i * 2]!, 1]]), f: 0 });
  let tris: Tri[] = [];
  for (let t = 0; t < horse.index.length; t += 3) {
    const ids = [0, 1, 2].map((k) => horse.index[t + k]!), part = PARTS[[0, 1, 2].map((k) => horse.colors[ids[0]! * 3 + k]).join(',')];
    if (!part) throw new Error(`coats: no part for colour ${[0, 1, 2].map((k) => horse.colors[ids[0]! * 3 + k]).join(',')}`);
    const v = ids.map(at) as Tri['v'];
    let c = part === 'eye' ? ([20, 20, 20] as V) : part === 'white' ? ([168, 168, 168] as V) : hex(coat[part]);
    if (coat.mottle && HIDE.includes(part)) { const m = v[0].p.map((x, k) => Math.round((x + v[1].p[k]! + v[2].p[k]!) * 40)), s = 1 + coat.mottle * (hash(m[0]!, m[1]!, m[2]!) * 2 - 1); c = c.map((x) => Math.min(255, Math.round(x * s))) as V; }
    tris.push({ v, part, c });
  }
  tris = lay(tris, coat.marks, HIDE, (v) => boneNames[main(v)]!);
  // Back to shared corners, each place leaning on the same two bones whichever side it is seen from.
  const beats = horse.clips.flatMap((c) => Array.from({ length: 6 }, (_, k) => c.start + Math.floor((k / 6) * c.count))), held = new Map<string, [number, number, number]>();
  const seen = new Map<string, number>(), pos: number[] = [], nor: number[] = [], col: number[] = [], bon: number[] = [], wgt: number[] = [], idx: number[] = [];
  for (const t of tris) for (const v of t.v) {
    const place = v.p.map((x) => x.toFixed(5)).join(), k = [place, ...v.n.map((x) => x.toFixed(2)), ...t.c].join();
    let i = seen.get(k);
    if (i === undefined) {
      const on = held.get(place) ?? twoBones(horse, v, beats), w = Math.round(on[2] * 255);
      held.set(place, on);
      seen.set(k, (i = pos.length / 3));
      pos.push(...v.p), nor.push(...v.n), col.push(...t.c), bon.push(on[0], on[1]), wgt.push(w, 255 - w);
    }
    idx.push(i);
  }
  return { ...horse, positions: new Float32Array(pos), normals: new Float32Array(nor), colors: new Uint8Array(col), bones: new Uint8Array(bon), weights: new Uint8Array(wgt), index: new Uint32Array(idx) };
}
