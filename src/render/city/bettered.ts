// 9g: what storehouses, barracks, workshops and archer towers look like built up, and the scaffold round anything
// being built up. The storehouse and the barracks are models of their own; a workshop keeps its shape and gets stone
// walls, slate and a paved yard; a tower gets a stone skirt, slate and the town's banners (owner, 2026-12-23).

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { finial, SLATES, slated, stoneFaces, stoneWin } from './homes.ts';
import { stack } from './houses.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, log, rng, shade, thing } from './kit.ts';
import { archHole, archWindow, courseRoof, drumStones, loopHole, loop, onDrum, quoins, type Hole } from './masonry.ts';
import { litPanes } from './moving.ts';
import { brace, crest, gables, ladder, roundShield } from './timber.ts';
import { barracksYard } from './worksites.ts';

const LIME = 0xb5ab95;
const TRIM = 0xd0c6ae;
const FLAGS = 0x99938a;

const rgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
/** How much lighter or darker `c` is than `base`, if it is a shade of it; else 0. */
function shadeOf(c: number, base: number): number {
  const a = rgb(c);
  const b = rgb(base);
  const k = (a[0] + a[1] + a[2]) / (b[0] + b[1] + b[2]);
  return a.every((v, i) => Math.abs(v - Math.min(255, b[i]! * k)) < 5) ? k : 0;
}
const bright = (c: number): number => rgb(c).reduce((a, b) => a + b, 1);
const ROOFS = [C.TILE, C.TILE_D, C.THATCH, C.THATCH_D, 0x6d5a45] as const;

/** A workshop built up: what was plaster is stone, what was tile, thatch or shakes is slate, and its yard is paved. */
export function stoneShop(m: Model, size: number, shakes = false): Model {
  const s = size * 2 - 0.2;
  let paved = false;
  let top: Part | null = null;
  const parts = m.parts.map((p): Part => {
    if (p.s === 'box' && p.y <= 0 && p.h < 0.1 && p.w > size && p.d > size) {
      paved = true;
      return { ...p, c: FLAGS };
    }
    // Shakes of many tones: every thin board lying on a slope is a slate.
    if (shakes && p.s === 'box' && Math.abs(p.rx ?? 0) > 0.2 && Math.min(p.w, p.h, p.d) < 0.12 && Math.max(p.w, p.h, p.d) < 0.9) {
      const [a, b, c] = rgb(p.c);
      return { ...p, c: shade(SLATES, 0.72 + ((a + b + c) / 765) * 0.75) };
    }
    const wall = shadeOf(p.c, C.PLASTER);
    if (wall) return { ...p, c: shade(LIME, wall) };
    if (p.s === 'roof' || p.skin || p.s === 'cone' || (p.s === 'cyl' && (p.t ?? 1) < 0.9) || (p.s === 'box' && Math.abs(p.rx ?? 0) > 0.2)) {
      for (const base of ROOFS) {
        const k = shadeOf(p.c, base);
        if (!k) continue;
        if (p.s === 'roof' && (!top || p.y + p.h > top.y + top.h)) top = p;
        const slate = shade(SLATES, k * (base === C.TILE_D || base === C.THATCH_D ? 0.72 : 1));
        if (p.s === 'mesh') return { ...p, c: slate, vc: p.vc!.map((v) => shade(slate, bright(v) / bright(p.c))) };
        return { ...p, c: shade(SLATES, k * (base === C.TILE_D || base === C.THATCH_D ? 0.72 : 1)) };
      }
    }
    return p;
  });
  if (!paved) parts.push(box(0, 0, 0, s, 0.035, s, FLAGS));
  // Gilt points at both ends of the highest ridge.
  const ridge = top as Part | null;
  if (ridge) {
    const a = ridge.ry ?? 0;
    for (const e of [-1, 1]) {
      const u = e * (ridge.w / 2 - 0.12);
      parts.push(...finial(ridge.x + Math.cos(a) * u, ridge.y + ridge.h - 0.05, ridge.z - Math.sin(a) * u, 0.8));
    }
  }
  return { ...m, parts };
}

/** The half-width of a tower's fighting top between two heights (its ladder, on the -z side, left out). */
function halfOf(parts: readonly Part[], y0: number, y1: number): number {
  let h = 0;
  for (const p of parts) {
    if ((p.s !== 'box' && p.s !== 'cyl') || p.rx || p.rz || p.mv || p.y > y1 || p.y + p.h < y0) continue;
    const turned = Math.abs(Math.sin(p.ry ?? 0)) > 0.5;
    h = Math.max(h, p.z + (turned ? p.w : p.d) / 2);
  }
  return h;
}

/** An archer tower built up: a stone skirt round its foot, slate over it, and a banner down each side of its parapet (not over a `ladder`). */
export function greatTower(m: Model, rail: [number, number], ladder: boolean): Model {
  const tiles = m.parts.find((p) => p.skin)?.c;
  const slate = shade(SLATES, 0.94);
  const toSlate = (p: Part): Part => {
    // A roof laid in pieces (roofing.ts): its core, its pieces, and the ones that slipped (not the bare boards over holes).
    if (p.laid) return { ...p, c: shade(slate, 0.5) };
    if (p.skin) return { ...p, c: slate, vc: p.vc!.map((v) => shade(slate, bright(v) / bright(p.c))) };
    if (tiles !== undefined && p.s === 'box' && p.rx && p.y > rail[1] && shadeOf(p.c, tiles)) return { ...p, c: shade(slate, 1.12) };
    return p.y > rail[0] && p.w > 1 && !p.mv && (p.s === 'cone' || p.s === 'roof' || (p.s === 'cyl' && (p.t ?? 1) < 0.9)) ? { ...p, c: shade(SLATES, p.y > rail[1] + 1.4 ? 1.08 : 0.94) } : p;
  };
  const parts = m.parts.map(toSlate);
  // The skirt: three courses stepping in, dressed blocks on each.
  const r = rng(301);
  for (let k = 0; k < 3; k++) {
    const w = 2.78 - k * 0.1;
    parts.push(box(0, k * 0.42, 0, w, 0.42, w, shade(C.STONE, 0.86 + k * 0.05)));
    for (let f = 0; f < 4; f++) for (let i = 0; i < 4; i++) if (r() < 0.75) parts.push(...at([box(-w / 2 + (i + 0.5) * (w / 4), k * 0.42 + 0.03, w / 2 + 0.01, w / 4 - 0.07, 0.34, 0.04, shade(C.STONE, 0.9 + r() * 0.3))], 0, 0, (f * Math.PI) / 2));
  }
  const z = halfOf(parts, rail[0], rail[1]) + 0.085;
  for (const f of [0, 1, 3, ...(ladder ? [] : [2])]) {
    const q: Part[] = [box(0, rail[1] - 0.06, z - 0.08, 0.78, 0.07, 0.24, C.TIMBER), { ...box(0, rail[1] - 1.3, z, 0.62, 1.26, 0.04, C.BANNER), arms: 'cloth' }];
    for (const s of [-1, 1]) q.push(cone(s * 0.2, rail[1] - 1.42, z, 0.06, 0.14, C.GOLD, 4));
    parts.push(...at(q, 0, 0, (f * Math.PI) / 2));
  }
  return { ...m, parts, ...(m.worn ? { worn: m.worn.map(toSlate) } : {}) };
}

/** The warehouse (2 x 2): two floors of stone, a cart arch, a hoist gable over the street. */
export function warehouse(): Model {
  const W = 3.4;
  const D = 2.9;
  const F = 1.95;
  const H = 3.35;
  const q: Part[] = [box(0, 0, 0, W + 0.16, 0.26, D + 0.16, C.STONE_D), box(0, 0.26, 0, W, H - 0.26, D, LIME), box(0, F, 0, W + 0.1, 0.12, D + 0.1, TRIM), ...quoins(W, D, 0.28, F, TRIM, 0.42), ...quoins(W, D, F + 0.13, H - 0.04, TRIM, 0.42)];
  const slit = (x: number): Hole => loopHole(x, 0.75, 0.6);
  const lo = [[[-0.98, 0.98, 0, 1.95]], [slit(-0.7), slit(0.7)], [slit(-1), slit(0), slit(1)], [slit(-0.7), slit(0.7)]] as Hole[][];
  const hw = (x: number): Hole => [x - 0.5, x + 0.5, 2.35, 3.2];
  const up = [[[-0.62, 0.62, 2, 4], hw(-1.05), hw(1.05)], [hw(0)], [hw(-0.8), hw(0.8)], [hw(0)]] as Hole[][];
  q.push(...stoneFaces(311, W, D, 0.3, F, lo), ...stoneFaces(321, W, D, F + 0.13, H - 0.04, up));
  for (const x of [-1, 0, 1]) q.push(...at(loop(x, 0.75, D / 2, 0.6, TRIM), 0, 0, Math.PI));
  for (const s of [-1, 1]) q.push(...at([...[-0.7, 0.7].flatMap((x) => loop(x, 0.75, W / 2, 0.6, TRIM)), ...stoneWin(0, 2.74, W / 2, 0.44, 0.46, C.DOOR)], 0, 0, (s * Math.PI) / 2));
  for (const x of [-0.8, 0.8]) q.push(...at(stoneWin(x, 2.74, D / 2, 0.44, 0.46, C.DOOR), 0, 0, Math.PI));
  for (const x of [-1.05, 1.05]) q.push(...stoneWin(x, 2.74, D / 2, 0.4, 0.46));
  // The great doors under a stone arch of three blocks a side.
  const z = D / 2;
  q.push({ ...box(0, 0, z + 0.05, 1.4, 1.5, 0.1, C.DOOR), door: true }, box(0, 0.02, z + 0.11, 0.05, 1.46, 0.03, C.TIMBER), box(0, 1.5, z + 0.07, 1.84, 0.26, 0.2, TRIM), box(0, 1.47, z + 0.09, 0.3, 0.38, 0.24, shade(TRIM, 1.08)));
  for (const s of [-1, 1]) q.push(box(s * 0.81, 0, z + 0.07, 0.22, 1.5, 0.18, TRIM), ...[0.28, 1.08].map((y) => box(s * 0.36, y, z + 0.105, 0.6, 0.07, 0.03, C.IRON)));
  const RH = 1.45;
  const RW = W + 0.36;
  const RD = D + 0.62;
  q.push(...slated(H, RW, RH, RD, 6), ...gables(H + 0.01, 0, RW, RH, RD, LIME));
  // The hoist gable: a loft door high over the street, its beam and a bale on the rope.
  q.push(box(0, F + 0.12, z + 0.05, 1.0, H - F + 0.62, 0.22, LIME), box(0, 2.35, z + 0.15, 0.66, 0.96, 0.06, C.DOOR), box(0, 2.28, z + 0.17, 0.84, 0.08, 0.14, TRIM), box(0, 3.32, z + 0.17, 0.84, 0.12, 0.1, TRIM), box(0, H + 0.4, 0.95, 1.0, 0.34, 1.0, LIME));
  q.push(...at(courseRoof(H + 0.72, 0, 1.5, 0.5, 1.4, 3, SLATES, 0.016, 0.04), 0, z - 0.42, -Math.PI / 2), ...at(gables(H + 0.72, 0, 1.5, 0.5, 1.4, LIME), 0, z - 0.42, -Math.PI / 2));
  q.push(box(0, 3.66, z + 0.4, 0.13, 0.13, 0.76, C.TIMBER), box(0, 2.62, z + 0.68, 0.03, 1.06, 0.03, C.ROPE), box(0, 2.24, z + 0.68, 0.36, 0.38, 0.3, 0xc7b48a), box(0, 2.4, z + 0.68, 0.375, 0.05, 0.315, C.ROPE));
  q.push(...finial(-RW / 2 + 0.12, H + RH + 0.08, 0), ...finial(RW / 2 - 0.12, H + RH + 0.08, 0));
  const p = at(q, 0, -0.32);
  p.push(...crate(-1.6, 1.62, 0.5, 0.08), ...crate(-1.62, 1.62, 0.38, -0.3, 0.5), ...barrel(1.66, 1.62), ...barrel(1.14, 1.68, 0.55), ...thing([blob(-1.12, -0.03, 1.66, 0.28, 0.4, 0.3, 0xc7b48a, 1), box(-1.12, 0.35, 1.66, 0.09, 0.08, 0.09, 0xb7a47a, 0.4)]));
  return { parts: p };
}

/** The great barracks (3 x 3): a stone hall of two floors with a round tower at its end, over the same yard. */
export function greatBarracks(): Model {
  const W = 3.9;
  const D = 2.35;
  const F = 2.1;
  const H = 3.6;
  const T = C.TIMBER;
  const TONE = 0xa29c90;
  const x0 = -0.8;
  const DX = 0.65; // the door, clear of the flag and the lantern in the yard
  const z0 = -1.45;
  const z = D / 2;
  const q: Part[] = [box(0, 0, 0, W + 0.18, 0.4, D + 0.18, C.STONE_D), box(0, 0.4, 0, W, H - 0.4, D, TONE), box(0, F, 0, W + 0.1, 0.12, D + 0.1, TRIM), ...quoins(W, D, 0.42, F, TRIM, 0.42), ...quoins(W, D, F + 0.13, H - 0.04, TRIM, 0.42)];
  const xs = [-1.2];
  const ups = [-1.3, -0.45, 1.38];
  const lo = [[[DX - 0.8, DX + 0.8, 0, 2.1], ...xs.map((x) => archHole(x, 0.98, 0.42, 0.46))], [], ups.map((x) => loopHole(-x, 0.9, 0.6)), [loopHole(0, 0.9, 0.6)]] as Hole[][];
  const wh = (x: number): Hole => [x - 0.5, x + 0.5, 2.4, 3.3];
  const up = [[...ups.map(wh), [DX - 0.42, DX + 0.42, 2.2, 3.4]], [], ups.map((x) => wh(-x)), [wh(0)]] as Hole[][];
  q.push(...stoneFaces(331, W, D, 0.44, F, lo, TONE), ...stoneFaces(341, W, D, F + 0.13, H - 0.04, up, TONE));
  for (const x of xs) q.push(...archWindow(x, 0.98, z, 0.42, 0.46, TRIM));
  for (const x of ups) q.push(...stoneWin(x, 2.82, z, 0.4, 0.48), ...at([...loop(-x, 0.9, z, 0.6, TRIM), ...stoneWin(-x, 2.82, z, 0.4, 0.48)], 0, 0, Math.PI));
  q.push(...at([...loop(0, 0.9, W / 2, 0.6, TRIM), ...stoneWin(0, 2.82, W / 2, 0.44, 0.48, 0x7c2a26)], 0, 0, -Math.PI / 2));
  // The door up two broad steps, the arms over it, a banner either side.
  q.push(box(DX, 0, z + 0.3, 1.24, 0.385, 0.46, C.STONE), box(DX, 0, z + 0.62, 1.24, 0.19, 0.26, C.STONE));
  const front: Part[] = [];
  front.push({ ...box(0, 0.4, z + 0.04, 0.86, 1.36, 0.1, C.DOOR), door: true }, box(0, 0.41, z + 0.095, 0.03, 1.33, 0.02, shade(C.DOOR, 0.6)), ...[0.66, 1.44].map((y) => box(0, y, z + 0.095, 0.74, 0.07, 0.03, C.IRON)), box(0, 1.76, z + 0.07, 1.3, 0.2, 0.2, TRIM));
  for (const s of [-1, 1]) front.push(box(s * 0.54, 0.4, z + 0.06, 0.2, 1.36, 0.18, TRIM));
  front.push({ ...box(-1.0, 0.92, z + 0.05, 0.34, 1.05, 0.05, C.BANNER), arms: 'cloth' }, box(-1.0, 1.93, z + 0.07, 0.46, 0.07, 0.11, T), ...crest(0, 3.12, z + 0.02, 0.6));
  q.push(...at(front, DX, 0));
  const RH = 1.5;
  const RW = W + 0.3;
  const RD = D + 0.62;
  q.push(...slated(H, RW, RH, RD, 6), ...gables(H + 0.01, 0, RW, RH, RD, TONE), ...stack(-1.2, -0.42, H + 0.6, H + RH + 0.55, 0.5, 0.5, C.STONE, 2), ...finial(-RW / 2 + 0.12, H + RH + 0.08, 0));
  const p: Part[] = [box(0, 0, 0, 5.8, 0.04, 5.8, FLAGS), ...at(q, x0, z0)];
  // The tower at the right end: a crown of merlons under a steep cap, the shields of the town's squads on it.
  const [tx, tz, R, N, TH] = [1.9, -1.4, 0.9, 12, 5.3];
  const drum = (y: number, rad: number, h: number, c: number, t = 1): Part => cyl(tx, y, tz, rad, h, c, N, t);
  p.push(drum(0, R + 0.12, 0.46, C.STONE_D), drum(0.46, R, TH - 0.46, TONE), drum(F, R + 0.05, 0.12, TRIM), drum(TH - 0.3, R + 0.16, 0.32, TRIM), ...drumStones(351, tx, tz, R, N, 0.52, TH - 0.4, 0.45, (f, y) => Math.abs(y - F) < 0.42 || f === 0 || f === N - 1 || f > 6, TONE));
  for (const [f, y] of [[0, 1.2], [N - 1, 2.8], [2, 3.7]] as const) p.push(...onDrum(loop(0, y, 0, 0.62, TRIM), tx, tz, R, N, f));
  for (let f = 0; f < N; f += 2) p.push(...onDrum([box(0, TH, -0.02, 0.36, 0.46, 0.2, TONE), box(0, TH + 0.46, -0.02, 0.42, 0.06, 0.26, TRIM)], tx, tz, R + 0.12, N, f));
  p.push(drum(TH, R - 0.18, 0.62, shade(TONE, 0.8)), drum(TH + 0.6, R + 0.2, 0.1, shade(SLATES, 0.66)));
  for (let k = 0; k < 4; k++) p.push(drum(TH + 0.68 + k * 0.42, (R + 0.18) * (1 - k / 4.15), 0.5, shade(SLATES, [1, 0.9, 1.07, 0.95][k]!), Math.max(0.05, (1 - (k + 1.12) / 4.15) / (1 - k / 4.15))));
  p.push(...finial(tx, TH + 2.32, tz, 1.2));
  p.push(...onDrum(roundShield(0, 4.2, 0.03, 0.24, C.BANNER, C.CHARGE), tx, tz, R, N, 0), ...onDrum(roundShield(0, 4.2, 0.03, 0.24, 0x2f4a6b, 0xe8e0cc), tx, tz, R, N, N - 1));
  p.push(...barracksYard());
  return { parts: litPanes(p), lights: [[-1.0, 1.65, 0.24], [x0 - 1.2, 1.2, 0]], fx: [{ k: 'smoke', p: [x0 - 1.2, H + RH + 1.0, z0 - 0.42], when: 'hearth' }] };
}

/** The scaffold round a building of `n` tiles while it's built up: outside its eaves, the door left free. */
export function upScaffold(n: 1 | 2 | 3): Model {
  const S = n === 1 ? 1.72 : n + 0.34;
  const H = n === 1 ? 4.5 : 4.0;
  const decks = n === 1 ? [3.0] : [2.05, 3.3];
  const w = C.TIMBER_L;
  const plank = shade(w, 1.15);
  const p: Part[] = [];
  for (const x of [-S, S]) for (const z of [-S, S]) p.push(cyl(x, 0, z, 0.055, H, w, 5));
  if (n > 1) for (const s of [-S, S]) p.push(cyl(0, 0, -S, 0.055, H, w, 5), cyl(s, 0, 0, 0.055, H, w, 5));
  for (const y of decks) {
    for (const s of [-S, S]) {
      p.push(box(0, y, s, 2 * S + 0.24, 0.05, 0.26, plank), box(s, y, 0, 0.26, 0.05, 2 * S - 0.28, plank));
      p.push(box(0, y + 0.62, s, 2 * S, 0.045, 0.045, w), box(s, y + 0.62, 0, 0.045, 0.045, 2 * S, w));
    }
  }
  for (const s of [-1, 1]) p.push(...at([brace(-S, 0.15, S, decks[0]! - 0.05, S + 0.05, w, 0.06)], 0, 0, (s * Math.PI) / 2));
  p.push(...ladder(S - 0.45, S + 0.42, decks[0]! + 0.55, 0.28));
  p.push(log(-S + 0.5, 0, S + 0.2, 0.08, 0.9, C.LOG, 0, 6), log(-S + 0.5, 0, S + 0.37, 0.08, 0.9, shade(C.LOG, 1.1), 0, 6));
  return { parts: p.filter((q, i) => p.findIndex((o) => o.x === q.x && o.z === q.z && o.y === q.y && o.w === q.w && o.d === q.d) === i) };
}
