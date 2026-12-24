// Milestone 11: roofs laid piece by piece (owner: "Yes, all of them"): tiles, slates, shakes, bundles of
// thatch and sods over a dark core, on gables (`courseRoof`), pyramids and round huts. One slope is one
// `mesh` part with four triangles a piece (its top and its butt end), so a whole roof costs about as much
// as ten boxes. Pieces that slip as a building runs down are parts of their own (`gone`), and the core
// shows through where they were.

import type { Part } from '../props.ts';
import { rng, roof, shade } from './kit.ts';
import { onSlope, wearAt } from './wearing.ts';

export type Cover = 'tile' | 'slate' | 'shake' | 'thatch' | 'turf';
interface Kind { wide: number; long: number; thick: number; tone: number; rag: number; uneven: number }
/** Metres: a piece's width, the length that shows, its thickness; how far its shade, its butt end and its width stray. */
const KIND: Record<Cover, Kind> = {
  tile: { wide: 0.25, long: 0.29, thick: 0.05, tone: 0.15, rag: 0.012, uneven: 0.08 },
  slate: { wide: 0.29, long: 0.27, thick: 0.035, tone: 0.16, rag: 0.012, uneven: 0.3 },
  shake: { wide: 0.29, long: 0.34, thick: 0.045, tone: 0.2, rag: 0.035, uneven: 0.5 },
  thatch: { wide: 0.34, long: 0.42, thick: 0.085, tone: 0.1, rag: 0.075, uneven: 0.5 },
  turf: { wide: 0.46, long: 0.44, thick: 0.08, tone: 0.13, rag: 0.05, uneven: 0.4 },
};
const NEW_WOOD = 0xc39a63;

/** What a roof of this colour is made of. */
export function coverOf(c: number): Cover {
  const [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  if (g > r) return b > g ? 'slate' : 'turf';
  if (b >= r) return 'slate';
  if (r > g * 1.7) return 'tile';
  return r > 150 && r > b * 1.9 ? 'thatch' : 'shake';
}

/** A slope falling toward +z: half its width and where it lies (y, z), at its top and its foot; `x`: its middle. */
export interface Slope { top: readonly [half: number, y: number, z: number]; low: readonly [half: number, y: number, z: number]; x?: number }

const mesh = (c: number, v: number[], vc: number[], s: Slope): Part => ({
  s: 'mesh', x: 0, y: 0, z: 0, w: 2 * Math.max(s.top[0], s.low[0]), h: s.top[1] - s.low[1], d: s.low[2] - s.top[2], c, v, vc, skin: true,
});

/**
 * One slope covered in pieces. `size` scales them (a church's are bigger, or it would take thousands);
 * `holes`: how many places wear through, every third of them boarded over.
 */
export function laid(seed: number, s: Slope, c: number, o: { cover?: Cover; size?: number; holes?: number } = {}): Part[] {
  const k = KIND[o.cover ?? coverOf(c)], size = o.size ?? 1, r = rng(seed), mid = s.x ?? 0;
  const [rise, run] = [s.top[1] - s.low[1], s.low[2] - s.top[2]];
  const len = Math.hypot(rise, run), tilt = Math.atan2(rise, run);
  const rows = Math.max(1, Math.round(len / (k.long * size))), step = len / rows;
  const half = (v: number): number => s.top[0] + ((s.low[0] - s.top[0]) * Math.min(v, len)) / len;
  /** A spot `v` down the slope and `up` off it. */
  const spot = (x: number, v: number, up: number): [number, number, number] => [mid + x, s.top[1] - v * Math.sin(tilt) + up * Math.cos(tilt), s.top[2] + v * Math.cos(tilt) + up * Math.sin(tilt)];

  const bad: { x: number; v: number; wide: number; from: number; boards: boolean; v2: number[]; c2: number[] }[] = [];
  for (let i = 0; i < (o.holes ?? 0); i++) {
    const v = (Math.floor(r() * Math.max(1, rows - 1)) + (rows > 1 ? 1 : 0) + 0.5) * step;
    const boards = i % 3 === 2;
    bad.push({ x: ((i + 0.2 + r() * 0.6) / o.holes! - 0.5) * 2 * half(v) * 0.86, v, wide: (0.2 + r() * 0.18) * Math.sqrt(size), from: wearAt(boards ? 0.3 + r() * 0.5 : r() * 0.9), boards, v2: [], c2: [] });
  }

  const [v0, c0]: [number[], number[]] = [[], []];
  for (let i = 0; i < rows; i++) {
    const [a, b] = [i * step, (i + 1) * step];
    const [ha, hb] = [half(a), half(b)];
    const n = Math.max(1, Math.round((2 * hb) / (k.wide * size)));
    // Every second row starts half a piece in.
    const cuts = [-1];
    for (let j = 1; j < n + (i % 2); j++) cuts.push(((j - (i % 2) * 0.5 + (r() - 0.5) * k.uneven) / n) * 2 - 1);
    cuts.push(1);
    for (let j = 0; j + 1 < cuts.length; j++) {
      const last = i === rows - 1;
      const [x0, x1] = [cuts[j]! * hb, cuts[j + 1]! * hb];
      const [t0, t1] = [Math.max(-ha, Math.min(ha, x0)), Math.max(-ha, Math.min(ha, x1))];
      const lift = k.thick + r() * 0.014, over = (last ? 0.035 : 0.02) + k.rag * 0.5;
      const [e0, e1] = [b + over + (r() - 0.5) * 2 * k.rag, b + over + (r() - 0.5) * 2 * k.rag];
      const [tl, tr, bl, br] = [spot(t0, a - 0.01, 0.006), spot(t1, a - 0.01, 0.006), spot(x0, e0, lift), spot(x1, e1, lift)];
      const [fl, fr] = [spot(x0, e0, last ? -0.03 : 0.004), spot(x1, e1, last ? -0.03 : 0.004)];
      const col = shade(c, 1.02 + (r() - 0.5) * 2 * k.tone), end = shade(col, 0.72);
      const [cx, cv] = [(x0 + x1) / 2, (a + b) / 2];
      const hole = bad.find((q) => !q.boards && Math.abs(cv - q.v) < step * 0.9 && Math.abs(cx - q.x) < q.wide * (Math.abs(cv - q.v) < step * 0.3 ? 1.1 : 0.55));
      (hole?.v2 ?? v0).push(...tl, ...bl, ...br, ...tl, ...br, ...tr, ...bl, ...fl, ...fr, ...bl, ...fr, ...br);
      (hole?.c2 ?? c0).push(col, col, end, end);
    }
  }
  const out: Part[] = [mesh(c, v0, c0, s)];
  for (const q of bad) {
    if (q.v2.length) out.push({ ...mesh(c, q.v2, q.c2, s), gone: q.from });
    const [x, y, z] = spot(q.x, q.v, 0);
    if (q.boards) for (const e of [-1, 0, 1]) out.push({ ...onSlope(x + e * q.wide * 0.72, y, z, q.wide * 0.66, step * (1.7 + r() * 0.4), 0.035, tilt, k.thick + 0.035 + (e ? 0 : 0.012), shade(NEW_WOOD, 0.86 + r() * 0.24)), worn: q.from });
    // One that slid down and hangs askew.
    else out.push({ ...onSlope(x - q.wide * 0.6, y - step * 0.8 * Math.sin(tilt), z + step * 0.8 * Math.cos(tilt), 0.2 * size, step * 0.9, 0.025, tilt, k.thick + 0.035, shade(c, 1.12), 0.35), worn: q.from });
  }
  return out;
}

const turnTo = (parts: Part[], a: number): Part[] => {
  const [cs, sn] = [Math.cos(a), Math.sin(a)];
  return parts.map((p) => ({ ...p, x: p.x * cs + p.z * sn, z: -p.x * sn + p.z * cs, ry: (p.ry ?? 0) + a }));
};
/** Bigger pieces on a roof of more than about 30 square metres. */
const sizeFor = (area: number): number => Math.min(1.6, Math.max(1, Math.sqrt(area / 30)));

/** A gable roof, ridge along x: a dark core and its two covered slopes, the eaves `step` past the walls' depth, the ridge `up` higher than h. */
export function gableCover(y: number, w: number, h: number, d: number, c: number, step = 0.05, up = 0, cover?: Cover): Part[] {
  const rise = (step * 2 * h) / d + up;
  const s: Slope = { top: [w / 2, y + h + rise, 0], low: [w / 2, y, d / 2 + step] };
  const area = (w * d) / Math.cos(Math.atan2(2 * h, d));
  const o = { cover, size: sizeFor(area), holes: w < 0.9 ? 0 : Math.max(1, Math.min(7, Math.round((w * d) / 2.6))) };
  const seed = Math.round((w * 371 + d * 133 + y * 97) * 10);
  return [{ ...roof(0, y, 0, w, h + rise, d + step * 2, shade(c, (cover ?? coverOf(c)) === 'thatch' ? 0.8 : 0.5)), laid: true }, ...laid(seed, s, c, o), ...turnTo(laid(seed + 7, s, c, o), Math.PI)];
}

/** A pointed roof of `n` faces (a face to +z), `r` from its middle to a corner: its core and covered faces, from the eaves at y to `cut` of its height. */
export function pointCover(y: number, r: number, h: number, n: number, c: number, seed: number, o: { cover?: Cover; cut?: number; holes?: number } = {}): Part[] {
  const a = Math.PI / n, cut = o.cut ?? 1;
  const [side, flat] = [r * Math.sin(a), r * Math.cos(a)];
  const s: Slope = { top: [side * (1 - cut), y + h * cut, flat * (1 - cut)], low: [side, y, flat] };
  const core: Part = { ...(cut < 1 ? { s: 'cyl', h: h * cut, t: 1 - cut } : { s: 'cone', h }), x: 0, y, z: 0, w: r * 2, d: r * 2, c: shade(c, 0.5), n, ry: a, laid: true };
  const size = n <= 4 ? sizeFor(n * side * Math.hypot(h, flat)) : 1;
  return [core, ...Array.from({ length: n }, (_, i) => turnTo(laid(seed + i * 11, s, c, { cover: o.cover, size, holes: o.holes ?? (n <= 4 ? 1 : i % 3 ? 0 : 1) }), (i * 2 * Math.PI) / n)).flat()];
}
