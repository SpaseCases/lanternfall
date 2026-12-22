// 7g: the river's fish, built in code: trout, salmon, pike and perch. One body plan: a tube of rings
// from the snout to the root of the tail, a gill cover standing proud of the body, a jaw of its own,
// fins as thin wedges with their rays, and the markings of `coats.ts` cut into the skin.
// Rest pose: snout toward +Z, the middle of the body at the origin.
import { lay, type Mark, type Tri, type Vert } from './coats.ts';
import { pushMatrix, type Baked } from './crowdFile.ts';
import { cross, curve, len, lerp, mix3, norm, sub, type V3 } from '../people/mesh.ts';
import * as THREE from 'three';

/** Along the fish: 0 at the snout, 1 at the root of the tail fin. Heights and widths are shares of that length. */
type Table = [number, number][];
interface Fin { from: number; to: number; /** Heights along it, front to back. */ high: Table; /** How far its edge lies behind its root. */ sweep: number; rays: number; spiny?: boolean; col?: string }
export interface Fish {
  /** Snout to the root of the tail fin (m). */
  size: number;
  up: Table; down: Table; wide: Table;
  /** The mouth's corner: how far back, how high; and how far the lower jaw stands ahead of the upper. */
  mouth: { back: number; y: number; jut: number };
  gill: number;
  eye: { at: number; y: number; r: number; iris: string };
  top: Fin[]; under: Fin[];
  /** The paired fins: root, length and width. */
  breast: { at: number; y: number; long: number }; belly: { at: number; long: number };
  tail: { long: number; high: number; fork: number };
  colour: { hide: string; fin: string; tail: string };
  marks(f: Shape): Mark[];
}
/** The body as functions, for markings: how far along a point is, and how high on the body (1 the back, -1 the belly). */
export interface Shape { along(p: V3): number; high(p: V3): number }

const SKIN = ['hide'];
const zone = (colour: string, at: (s: number, v: number, p: V3) => number, f: Shape, fine = 0.05, on = SKIN): Mark => ({ colour, on, fine, at: (p) => at(f.along(p), f.high(p), p) });
/** Round spots in staggered rows over the flank, a little out of line; `keep` says where (above 0), in shares of the length. */
const dots = (colour: string, step: number, size: number, f: Shape, L: number, keep: (s: number, v: number) => number, seed: number, on = SKIN, stretch = 1): Mark => ({
  colour, on, fine: size * L * 1.1, true: true,
  at: (p) => {
    const s = f.along(p) / stretch, y = p[1] / L;
    let best = -1;
    for (let i = Math.floor(s / step) - 1; i <= s / step + 1; i++) for (let j = Math.floor(y / step) - 1; j <= y / step + 1; j++) {
      const wob = (k: number): number => { const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + seed * 19.3 + (p[0] > 0 ? 0 : 41)) * 43758.5; return h - Math.floor(h); };
      const cs = (i + 0.5 * (j & 1) + 0.25 + 0.5 * wob(1)) * step, cy = (j + 0.25 + 0.5 * wob(2)) * step;
      best = Math.max(best, size * (0.6 + 0.4 * wob(3)) - Math.hypot(s - cs, y - cy));
    }
    return Math.min(best * L, keep(s * stretch, f.high(p)) * L);
  },
});

export const FISH: Record<string, Fish> = {
  trout: {
    size: 0.42,
    up: [[0, 0.012], [0.03, 0.032], [0.08, 0.055], [0.16, 0.08], [0.26, 0.102], [0.4, 0.115], [0.55, 0.1], [0.75, 0.064], [0.9, 0.046], [1, 0.05]],
    down: [[0, 0.014], [0.03, 0.03], [0.08, 0.05], [0.16, 0.078], [0.26, 0.103], [0.42, 0.12], [0.58, 0.104], [0.75, 0.064], [0.9, 0.044], [1, 0.05]],
    wide: [[0, 0.016], [0.03, 0.03], [0.08, 0.044], [0.16, 0.058], [0.26, 0.066], [0.4, 0.068], [0.6, 0.052], [0.8, 0.028], [1, 0.012]],
    mouth: { back: 0.1, y: -0.024, jut: -0.003 }, gill: 0.225, eye: { at: 0.09, y: 0.022, r: 0.0165, iris: '#b59a4a' },
    top: [{ from: 0.42, to: 0.56, high: [[0, 0.055], [0.25, 0.098], [1, 0.045]], sweep: 0.05, rays: 9 }, { from: 0.8, to: 0.825, high: [[0, 0.028], [1, 0.02]], sweep: 0.035, rays: 2, col: '#8d5a34' }],
    under: [{ from: 0.71, to: 0.8, high: [[0, 0.05], [0.25, 0.085], [1, 0.035]], sweep: 0.045, rays: 7 }],
    breast: { at: 0.245, y: -0.062, long: 0.125 }, belly: { at: 0.53, long: 0.095 }, tail: { long: 0.15, high: 0.115, fork: 0.25 },
    colour: { hide: '#8f7c46', fin: '#a08a55', tail: '#7d6c42' },
    marks: (f) => [
      zone('#5c5a38', (s, v) => (v - 0.42 + 0.05 * Math.sin(s * 40)) * 0.05, f), zone('#c9b47c', (_, v) => (-0.38 - v) * 0.05, f), zone('#ddd3b4', (_, v) => (-0.74 - v) * 0.05, f),
      dots('#cdbb86', 0.066, 0.0165, f, 0.42, (s, v) => Math.min(v + 0.42, 0.4 - v, s - 0.27, 0.94 - s) * 0.1, 3), dots('#a5402c', 0.066, 0.0102, f, 0.42, (s, v) => Math.min(v + 0.42, 0.4 - v, s - 0.27, 0.94 - s) * 0.1, 3),
      dots('#2f2b20', 0.05, 0.0098, f, 0.42, (s, v) => Math.min(v - 0.3, s - 0.13, 0.95 - s) * 0.1, 8), { ...dots('#3a3323', 0.04, 0.009, f, 0.42, (s) => Math.min(s - 0.4, 0.7 - s), 5, ['fin']) },
    ],
  },
  salmon: {
    size: 0.72,
    up: [[0, 0.01], [0.03, 0.026], [0.08, 0.046], [0.16, 0.07], [0.26, 0.09], [0.42, 0.104], [0.58, 0.092], [0.78, 0.056], [0.92, 0.036], [1, 0.042]],
    down: [[0, 0.012], [0.03, 0.026], [0.08, 0.044], [0.16, 0.07], [0.26, 0.093], [0.42, 0.11], [0.58, 0.096], [0.78, 0.055], [0.92, 0.035], [1, 0.042]],
    wide: [[0, 0.014], [0.03, 0.026], [0.08, 0.038], [0.16, 0.05], [0.26, 0.059], [0.42, 0.062], [0.6, 0.05], [0.8, 0.027], [1, 0.011]],
    mouth: { back: 0.088, y: -0.018, jut: 0.004 }, gill: 0.2, eye: { at: 0.08, y: 0.018, r: 0.0115, iris: '#b8b08c' },
    top: [{ from: 0.41, to: 0.53, high: [[0, 0.05], [0.2, 0.088], [1, 0.032]], sweep: 0.05, rays: 9 }, { from: 0.805, to: 0.825, high: [[0, 0.024], [1, 0.016]], sweep: 0.03, rays: 2 }],
    under: [{ from: 0.71, to: 0.8, high: [[0, 0.05], [0.2, 0.074], [1, 0.026]], sweep: 0.045, rays: 7 }],
    breast: { at: 0.215, y: -0.058, long: 0.115 }, belly: { at: 0.54, long: 0.08 }, tail: { long: 0.155, high: 0.125, fork: 0.42 },
    colour: { hide: '#a9b3b6', fin: '#6f7a80', tail: '#59656c' },
    marks: (f) => [
      zone('#7d8c94', (_, v) => (v - 0.28) * 0.07, f, 0.09), zone('#4d5c68', (s, v) => (v - 0.55 + 0.03 * Math.sin(s * 34)) * 0.07, f, 0.09), zone('#dcdedb', (_, v) => (-0.42 - v) * 0.07, f, 0.09),
      dots('#2f3a42', 0.05, 0.0085, f, 0.72, (s, v) => Math.min(v - 0.12, s - 0.1, 0.9 - s) * 0.1, 6),
    ],
  },
  pike: {
    size: 0.86,
    up: [[0, 0.015], [0.04, 0.023], [0.09, 0.03], [0.14, 0.042], [0.2, 0.056], [0.3, 0.069], [0.5, 0.08], [0.7, 0.078], [0.82, 0.055], [0.93, 0.034], [1, 0.038]],
    down: [[0, 0.02], [0.04, 0.028], [0.09, 0.034], [0.14, 0.044], [0.2, 0.057], [0.3, 0.072], [0.5, 0.084], [0.7, 0.078], [0.82, 0.052], [0.93, 0.032], [1, 0.038]],
    wide: [[0, 0.028], [0.04, 0.036], [0.09, 0.037], [0.14, 0.04], [0.2, 0.048], [0.3, 0.056], [0.55, 0.06], [0.75, 0.044], [0.9, 0.022], [1, 0.011]],
    mouth: { back: 0.125, y: -0.012, jut: 0.01 }, gill: 0.255, eye: { at: 0.135, y: 0.024, r: 0.0118, iris: '#c9a93f' },
    top: [{ from: 0.735, to: 0.87, high: [[0, 0.045], [0.35, 0.085], [1, 0.055]], sweep: 0.055, rays: 9 }],
    under: [{ from: 0.765, to: 0.88, high: [[0, 0.04], [0.35, 0.078], [1, 0.05]], sweep: 0.055, rays: 8 }],
    breast: { at: 0.27, y: -0.05, long: 0.09 }, belly: { at: 0.52, long: 0.08 }, tail: { long: 0.14, high: 0.11, fork: 0.42 },
    colour: { hide: '#6c7444', fin: '#97793f', tail: '#8a6f3c' },
    marks: (f) => [
      zone('#49512f', (s, v) => (v - 0.5 + 0.06 * Math.sin(s * 50)) * 0.06, f, 0.09), zone('#d6d0ae', (s, v) => (-0.6 - v + 0.05 * Math.sin(s * 44)) * 0.06, f, 0.09),
      // Pale beans in slanting rows, the pike's own pattern.
      dots('#b9b77c', 0.031, 0.0112, f, 0.86, (s, v) => Math.min(0.62 - v, v + 0.66, s - 0.275, 0.96 - s) * 0.1, 4, SKIN, 1.9),
      zone('#4c3f22', (s, _, p) => 0.012 * Math.sin(s * 130 + p[1] * 40) - 0.004, f, 0.03, ['fin', 'tail']),
    ],
  },
  perch: {
    size: 0.3,
    up: [[0, 0.012], [0.03, 0.034], [0.08, 0.064], [0.16, 0.108], [0.24, 0.142], [0.34, 0.162], [0.5, 0.148], [0.7, 0.096], [0.88, 0.052], [1, 0.054]],
    down: [[0, 0.014], [0.03, 0.036], [0.08, 0.062], [0.16, 0.094], [0.26, 0.122], [0.4, 0.138], [0.56, 0.124], [0.74, 0.078], [0.88, 0.05], [1, 0.054]],
    wide: [[0, 0.018], [0.03, 0.036], [0.08, 0.052], [0.16, 0.068], [0.26, 0.078], [0.4, 0.08], [0.6, 0.06], [0.8, 0.032], [1, 0.013]],
    mouth: { back: 0.088, y: -0.034, jut: 0.003 }, gill: 0.275, eye: { at: 0.115, y: 0.034, r: 0.023, iris: '#c98f35' },
    top: [{ from: 0.29, to: 0.6, high: [[0, 0.07], [0.3, 0.135], [1, 0.035]], sweep: 0.035, rays: 12, spiny: true, col: '#6e6a4c' }, { from: 0.635, to: 0.8, high: [[0, 0.07], [0.25, 0.088], [1, 0.045]], sweep: 0.04, rays: 8, col: '#857a48' }],
    under: [{ from: 0.68, to: 0.8, high: [[0, 0.06], [0.25, 0.092], [1, 0.04]], sweep: 0.05, rays: 7, col: '#bf4f2a' }],
    breast: { at: 0.29, y: -0.055, long: 0.13 }, belly: { at: 0.34, long: 0.12 }, tail: { long: 0.17, high: 0.12, fork: 0.35 },
    colour: { hide: '#97934f', fin: '#c4552d', tail: '#b84a28' },
    marks: (f) => [
      zone('#666a3a', (_, v) => (v - 0.5) * 0.04, f, 0.04), zone('#d9d0a2', (_, v) => (-0.55 - v) * 0.04, f, 0.04),
      // Six dark bars from the back, narrowing to a point low on the side.
      zone('#33392a', (s, v) => { const at = [0.3, 0.42, 0.54, 0.66, 0.78, 0.9].map((c, i) => (i % 2 ? 0.017 : 0.025) * Math.min(1, (v + 0.52) / 0.8) - Math.abs(s - c - 0.012 * Math.sin(v * 5 + i))); return v < -0.52 ? -0.01 : Math.max(...at) * 0.3; }, f, 0.007),
      zone('#25281f', (s, _, p) => 0.02 - Math.hypot(s - 0.585, p[1] / 0.3 - 0.185), f, 0.008, ['fin0']),
    ],
  },
};

export const FISH_BONES = ['Head', 'Body1', 'Body2', 'Body3', 'Tail', 'Jaw', 'FinL', 'FinR', 'BellyL', 'BellyR'];
export const cornerKey = (p: V3): string => p.map((x) => x.toFixed(6)).join();
/** A separate piece of the body, as facets `from` up to `to`; `root` marks what grows from the skin (for the motion check). */
export interface FishPiece { name: string; from: number; to: number; root?: (p: V3) => number }
export interface FishBody {
  baked: Baked; joints: V3[]; /** The facets before the markings are cut in, piece by piece. */ figure: { tris: Tri[]; pieces: FishPiece[]; drop: number; /** The corners the fins grow from (`cornerKey`): these stay in the body when a fin opens. */ stems: Set<string> };
  /** Where the jaw hinges, and where each paired fin turns (breast left and right, belly left and right). */ jaw: V3; fins: V3[];
  /** Half the body's width along it, in metres. */ half: (s: number) => number; /** The bones of the spine that carry the skin at a point. */ spine: (p: V3) => Map<number, number>;
}
/** Where the spine's shares change over. The head is one piece back to the second of these, so that is the first place it bends. */
export const JOINTS = [0.24, 0.42, 0.6, 0.77, 0.94];
const SIDES = 14, RINGS = [0, 0.018, 0.045, 0.075, 0.105, 0.135, 0.165, 0.2, 0.235, 0.275, 0.325, 0.38, 0.44, 0.5, 0.56, 0.62, 0.68, 0.74, 0.8, 0.86, 0.92, 0.97, 1];

/** The fish standing still, with the bones it will swim on. */
export function buildFish(f: Fish): FishBody {
  const L = f.size, up = curve(f.up), down = curve(f.down), wide = curve(f.wide), z = (s: number): number => (0.5 - s) * L;
  const shape: Shape = { along: (p) => 0.5 - p[2] / L, high: (p) => { const s = Math.min(1, Math.max(0, 0.5 - p[2] / L)); return p[1] / L / (p[1] > 0 ? up(s) : down(s)); } };
  const tris: Tri[] = [], pieces: FishPiece[] = [], fins: V3[] = [], stems = new Set<string>(), rgb = (c: string): V3 => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as V3;
  /** Up to two joints of the spine, eased from one to the next. */
  const spine = (p: V3): Map<number, number> => {
    const s = shape.along(p), i = JOINTS.findIndex((j) => s < j + 0.09);
    if (i < 0) return new Map([[4, 1]]);
    if (i === 0 && s < JOINTS[0]! - 0.09) return new Map([[0, 1]]);
    const k = Math.min(1, Math.max(0, (s - JOINTS[i]! + 0.09) / 0.18)), w = k * k * (3 - 2 * k), from = i === 0 ? 0 : i - 1, to = i === 0 ? 0 : i;
    return from === to || w === 0 ? new Map([[from, 1]]) : new Map([[from, 1 - w], [to, w]]);
  };
  const tri = (a: V3, b: V3, c: V3, part: string, col: V3, bone?: number): void => {
    const n = cross(sub(b, a), sub(c, a));
    if (len(n) < 1e-10) return;
    const u = norm(n), v = (p: V3): Vert => ({ p, n: u, w: bone === undefined ? spine(p) : new Map([[bone, 1]]), f: 0 });
    tris.push({ v: [v(a), v(b), v(c)], part, c: col });
  };
  const piece = (name: string, make: () => void): void => { const from = tris.length; make(); pieces.push({ name, from, to: tris.length, root: name === 'body' ? undefined : () => 0 }); };
  // ---- the body: rings, the gill cover's edge standing out over the ring behind it
  const mouthY = (s: number): number => lerp(-0.004, f.mouth.y, Math.min(1, s / f.mouth.back));
  const ring = (s: number, grow: number, cut: 'upper' | 'lower' | null, shift = 0): V3[] => Array.from({ length: SIDES }, (_, k) => {
    const a = (k / SIDES) * Math.PI * 2 + Math.PI / 2, c = Math.cos(a), n = Math.sin(a), bow = 0.03 * (1 - n * n) * Math.exp(-(((s - f.gill) / 0.045) ** 2)), t = Math.min(1, s + bow), end = s > 0.96 ? ((s - 0.96) / 0.04) * 0.022 * (1 - n * n) : 0;
    const g = 1 + (grow - 1) * (1 - 0.85 * n ** 4);
    let y = n * (n > 0 ? up(t) : down(t)) * g, x = Math.sign(c) * Math.abs(c) ** 0.94 * wide(t) * g;
    if (cut === 'upper') y = Math.max(y, mouthY(s));
    if (cut === 'lower') (y = Math.min(y, mouthY(s) - 0.0016 - 0.0022 * (1 - s / f.mouth.back))), (x *= 0.95);
    return [x * L, y * L, z(t + shift + end)];
  });
  const tube = (rows: V3[][], part: (i: number, q: V3[]) => [string, V3], bone?: number, caps: [boolean, boolean] = [true, true]): void => {
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < SIDES; k++) {
      const n = (k + 1) % SIDES, [a, b, c, d] = [rows[i]![k]!, rows[i]![n]!, rows[i + 1]![n]!, rows[i + 1]![k]!], [p, col] = part(i, [a, b, c, d]);
      if ((i + k) % 2) (tri(a, d, b, p, col, bone), tri(b, d, c, p, col, bone));
      else (tri(a, d, c, p, col, bone), tri(a, c, b, p, col, bone));
    }
    for (const [on, row, flip] of [[caps[0], rows[0]!, true], [caps[1], rows[rows.length - 1]!, false]] as const) if (on) {
      const m = row.reduce((s, p) => [s[0] + p[0] / SIDES, s[1] + p[1] / SIDES, s[2] + p[2] / SIDES] as V3, [0, 0, 0] as V3), [p, col] = part(flip ? 0 : rows.length - 2, row);
      for (let k = 0; k < SIDES; k++) flip ? tri(m, row[k]!, row[(k + 1) % SIDES]!, p, col, bone) : tri(m, row[(k + 1) % SIDES]!, row[k]!, p, col, bone);
    }
  };
  const hide = rgb(f.colour.hide), inside: V3 = [116, 70, 62], flat = (q: V3[]): boolean => { const n = norm(cross(sub(q[2]!, q[0]!), sub(q[3]!, q[1]!))); return Math.abs(n[1]) > 0.8 && q.every((p) => Math.abs(p[1] / L - mouthY(shape.along(p))) < 0.006); };
  const front = RINGS.filter((s) => s < f.mouth.back - 0.008), rest = RINGS.filter((s) => s > f.mouth.back + 0.012 && Math.abs(s - f.gill) > 0.014);
  const rows: [number, V3[]][] = [...front.map((s) => [s, ring(s, 1, 'upper')] as [number, V3[]]), [f.mouth.back, ring(f.mouth.back, 1, 'upper')], [f.mouth.back + 0.001, ring(f.mouth.back + 0.001, 1, null)]];
  for (const s of rest.filter((q) => q < f.gill)) rows.push([s, ring(s, 1 + 0.045 * Math.max(0, 1 - (f.gill - s) / 0.12), null)]);
  rows.push([f.gill, ring(f.gill, 1.045, null)], [f.gill + 0.002, ring(f.gill + 0.002, 0.965, null)]);
  for (const s of rest.filter((q) => q > f.gill)) rows.push([s, ring(s, 1 - 0.03 * Math.max(0, 1 - (s - f.gill) / 0.08), null)]);
  piece('body', () => tube(rows.map((r) => r[1]), (i, q) => (rows[i]![0] === f.gill ? ['gill', [70, 40, 32]] : rows[i]![0] <= f.mouth.back && flat(q) ? ['mouth', inside] : ['hide', hide])));
  const jaw = [...front, f.mouth.back].map((s) => ring(s, 1, 'lower', -f.mouth.jut * (1 - s / f.mouth.back)));
  // Its root runs back inside the throat, so it stays joined when it opens.
  jaw.push(ring(f.mouth.back + 0.03, 0.8, 'lower'));
  piece('jaw', () => tube(jaw, (_, q) => (flat(q) ? ['mouth', inside] : ['hide', hide]), 5));
  // ---- fins: thin wedges, thick at the root, each ray a shade apart
  const fan = (root: (u: number) => V3, edge: (u: number) => V3, rays: number, thick: number, out: V3, part: string, col: string, bone?: number, spiny = false): void => {
    const c = rgb(col), off = (p: V3, k: number): V3 => [p[0] + out[0] * k, p[1] + out[1] * k, p[2] + out[2] * k], n = rays * 2;
    const tip = (i: number): V3 => (spiny && i % 2 ? mix3(root(i / n), edge(i / n), 0.8) : !spiny && i % 2 ? mix3(root(i / n), edge(i / n), 0.965) : edge(i / n));
    for (let i = 0; i <= n; i++) for (const s of [1, -1]) stems.add(cornerKey(off(root(i / n), s * thick)));
    for (let i = 0; i < n; i++) {
      const [r0, r1, e0, e1] = [root(i / n), root((i + 1) / n), tip(i), tip(i + 1)], m0 = mix3(r0, e0, 0.5), m1 = mix3(r1, e1, 0.5), k = i % 2 ? 0.9 : 1.06;
      for (const s of [1, -1]) {
        const quad = (a: V3, b: V3, cc: V3, d: V3, tone: number): void => { const q = c.map((x) => Math.min(255, Math.round(x * k * tone))) as V3; s > 0 ? (tri(a, b, cc, part, q, bone), tri(a, cc, d, part, q, bone)) : (tri(a, cc, b, part, q, bone), tri(a, d, cc, part, q, bone)); };
        quad(off(r0, s * thick), off(r1, s * thick), off(m1, s * thick * 0.45), off(m0, s * thick * 0.45), 0.92);
        quad(off(m0, s * thick * 0.45), off(m1, s * thick * 0.45), e1, e0, 1.06);
      }
    }
    // The two ends of the wedge.
    for (const [u, i, flip] of [[0, 0, false], [1, n, true]] as const) { const r = root(u), e = tip(i), m = mix3(r, e, 0.5), P = [off(r, thick), off(m, thick * 0.45), e, off(m, -thick * 0.45), off(r, -thick)]; for (let j = 1; j < 4; j++) flip ? tri(P[0]!, P[j + 1]!, P[j]!, part, c, bone) : tri(P[0]!, P[j]!, P[j + 1]!, part, c, bone); }
  };
  const X: V3 = [1, 0, 0], thin = 0.004 * L;
  f.top.forEach((q, i) => { const h = curve(q.high); piece('back fin', () => fan((u) => { const s = lerp(q.from, q.to, u); return [0, (up(s) - 0.012) * L, z(s)]; }, (u) => { const s = lerp(q.from, q.to, u); return [0, (up(s) + h(u)) * L, z(s + q.sweep * (0.7 + 0.6 * u))]; }, q.rays, thin, X, `fin${i || ''}` === 'fin' && q.spiny ? 'fin0' : 'fin', q.col ?? f.colour.fin, undefined, q.spiny)); });
  f.under.forEach((q) => { const h = curve(q.high); piece('under fin', () => fan((u) => { const s = lerp(q.to, q.from, u); return [0, -(down(s) - 0.012) * L, z(s)]; }, (u) => { const s = lerp(q.to, q.from, u); return [0, -(down(s) + h(1 - u)) * L, z(s + q.sweep * (1.3 - 0.6 * u))]; }, q.rays, thin, X, 'under', q.col ?? f.colour.fin)); });
  const t = f.tail, h1 = up(1) * 0.92;
  // On the spine's own shares, like the skin at its root.
  piece('tail', () => fan((u) => [0, lerp(h1, -h1, u) * L, z(0.985)], (u) => { const v = 1 - 2 * u; return [0, v * t.high * L, z(1 + t.long * (1 - t.fork * (1 - Math.abs(v) ** 1.5)))]; }, 9, thin * 1.25, X, 'tail', f.colour.tail));
  for (const side of [1, -1]) {
    const pair = (at: number, y: number, long: number, wide0: number, lean: V3, bone: number): void => {
      const s1 = at + wide0, wy = (s: number): V3 => { const v = Math.max(-0.98, y / down(s)); return [side * Math.sqrt(1 - v * v) ** 0.94 * wide(s) * 0.9 * L, y * L, z(s)]; }, dir = norm([lean[0] * side, lean[1], lean[2]]), a = wy(at), b = wy(s1), n = norm(cross(sub(a, b), dir)), aft = norm(cross(n, dir)).map((x, _, q) => x * (q[2]! > 0 ? -1 : 1)) as V3;
      fins[bone - 6] = mix3(a, b, 0.5);
      piece(bone < 8 ? 'breast fin' : 'belly fin', () => fan((u) => { const p = side > 0 ? mix3(a, b, u) : mix3(b, a, u); return [p[0] - dir[0] * 0.022 * L, p[1] - dir[1] * 0.022 * L, p[2] - dir[2] * 0.022 * L]; }, (u) => { const w = side > 0 ? u : 1 - u, o = mix3(a, b, w), l = long * L * (1 - 0.5 * w ** 1.4) * (1 - 0.2 * (1 - w) ** 6), turn = 0.95 * w - 0.35, c = Math.cos(turn), k = Math.sin(turn), d = [0, 1, 2].map((i) => dir[i]! * c + aft[i]! * k) as V3; return [o[0] + d[0] * l, o[1] + d[1] * l, o[2] + d[2] * l]; }, 6, thin * 0.7, side > 0 ? [-n[0], -n[1], -n[2]] : n, 'pair', f.colour.fin, bone));
    };
    pair(f.breast.at, f.breast.y, f.breast.long, 0.03, [0.62, -0.42, -0.8], side > 0 ? 6 : 7);
    pair(f.belly.at, -down(f.belly.at) * 0.86, f.belly.long, 0.03, [0.38, -0.62, -0.75], side > 0 ? 8 : 9);
    // ---- the eye: a dark rim, the iris and a pupil, each a little further out, with a glint
    const e = f.eye, y = e.y, v = y / up(e.at), ex = Math.sqrt(1 - v * v) ** 0.94 * wide(e.at), o: V3 = [side * ex * L, y * L, z(e.at)], n = norm([side, 0.32, 0.22]), across = norm(cross([0, 1, 0], n)), over = cross(n, across);
    const disc = (r: number, lift: number, r1: number, lift1: number, col: V3, dx = 0, dy = 0): void => {
      const at = (rr: number, l: number, k: number): V3 => { const q = (k / 10) * Math.PI * 2, cx = rr * Math.cos(q) + dx, cy = rr * Math.sin(q) + dy; return [0, 1, 2].map((i) => o[i]! + (across[i]! * cx + over[i]! * cy + n[i]! * l) * L) as V3; }, mid = at(0, lift1, 0);
      for (let k = 0; k < 10; k++) (tri(at(r, lift, k), at(r, lift, k + 1), at(r1, lift1, k + 1), 'eye', col, 0), tri(at(r, lift, k), at(r1, lift1, k + 1), at(r1, lift1, k), 'eye', col, 0), tri(at(r1, lift1, k), at(r1, lift1, k + 1), mid, 'eye', col, 0));
    };
    const r = e.r;
    piece('eye', () => {
    disc(r * 1.18, -0.35 * r, r * 1.02, 0.2 * r, [44, 38, 28]);
    disc(r * 0.98, 0.15 * r, r * 0.8, 0.36 * r, rgb(e.iris));
    disc(r * 0.56, 0.3 * r, r * 0.42, 0.46 * r, [16, 15, 14]);
    disc(r * 0.15, 0.42 * r, r * 0.11, 0.52 * r, [215, 218, 212], r * 0.16 * side, r * 0.2);
    });
  }
  // ---- markings, then a slight difference from facet to facet
  const figure = { tris: tris.slice(), pieces, drop: 0, stems };
  const done = lay(tris, f.marks(shape), SKIN, () => '', ['fin', 'fin0', 'under', 'tail', 'pair', 'eye']);
  // A cut corner takes the spine's shares where it lies, not a mix of its neighbours' (that can be three bones).
  for (const q of done) if (!['pair', 'eye'].includes(q.part)) for (const v of q.v) if (!v.w.has(5)) v.w = spine(v.p);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], bon: number[] = [], wgt: number[] = [], idx: number[] = [], seen = new Map<string, number>();
  for (const q of done) {
    const n = q.v[0].n, m = q.v.reduce((s, v) => s + v.n[0] * 7 + v.n[1] * 13 + v.n[2] * 29, 0), tone = q.part === 'hide' ? 1 + 0.045 * Math.sin(m * 57) : 1, c = q.c.map((x) => Math.min(255, Math.max(0, Math.round(x * tone))));
    for (const v of q.v) {
      const w = [...v.w].filter((x) => x[1] > 0.001).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 2), w0 = w.length > 1 ? Math.round((w[0]![1] / (w[0]![1] + w[1]![1])) * 255) : 255, k = [...v.p.map((x) => x.toFixed(6)), ...n.map((x) => x.toFixed(3)), ...c].join();
      let i = seen.get(k);
      if (i === undefined) (seen.set(k, (i = pos.length / 3)), pos.push(...v.p), nor.push(...n), col.push(...c), bon.push(w[0]![0], w[1]?.[0] ?? w[0]![0]), wgt.push(w0, 255 - w0));
      idx.push(i);
    }
  }
  const frames: number[] = [], I = new THREE.Matrix4();
  for (let b = 0; b < FISH_BONES.length; b++) pushMatrix(frames, I, I);
  return {
    baked: { positions: new Float32Array(pos), normals: new Float32Array(nor), colors: new Uint8Array(col), bones: new Uint8Array(bon), weights: new Uint8Array(wgt), index: new Uint32Array(idx), frames: new Float32Array(frames), boneCount: FISH_BONES.length, clips: [{ name: 'rest', start: 0, count: 1, seconds: 1 / 60 }], fps: 60 },
    joints: JOINTS.map((s) => [0, 0, z(s)] as V3), figure, fins, jaw: [0, f.mouth.y * L, z(f.mouth.back)], half: (s) => wide(Math.min(1, Math.max(0, s))) * L, spine,
  };
}
