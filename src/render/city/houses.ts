// The four houses (round 2, owner: "Upgrade other buildings like the houses"): four different
// homes, not one house in four colours. All on 2 × 2 tiles (±2 m), door toward +z:
//   A  a thatched cottage: one low floor, a great end chimney, a hedge garden and a beehive
//   B  a town house: gable to the street, two jettied floors, carved boards, an oriel
//   C  a stone farmhouse: rubble walls, shake roof, an outside stair to the loft over the woodpile
//   D  a cross-wing house: a brick-panelled range and a taller gabled wing side by side
// The clip check (tools/clip-check.ts) reads every one; ids choose between them in buildings.ts.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, fence, log, rng, roof, shade, stones, thing } from './kit.ts';
import { ashlar, centred, courseRoof, quoins, type Hole } from './masonry.ts';
import { litPanes } from './moving.ts';
import { brace, gableFrame, gables, rod, vergeBoards } from './timber.ts';

const BRICK = 0x9c5a42;
const SHAKE = 0x6d5a45;
const LEAF = 0x5e8a3c;

/** The stone foot: a course of random stones all round and a drip course on top. */
export function foot(r: () => number, w: number, d: number, h: number, c: number): Part[] {
  const p: Part[] = [box(0, 0, 0, w + 0.18, h, d + 0.18, c), box(0, h - 0.05, 0, w + 0.24, 0.06, d + 0.24, shade(c, 1.12))];
  for (const ry of [0, Math.PI]) p.push(...at(stones(r, -w / 2, w / 2, 0.04, h - 0.12, (d + 0.18) / 2, c, 5), 0, 0, ry));
  for (const ry of [Math.PI / 2, -Math.PI / 2]) p.push(...at(stones(r, -d / 2, d / 2, 0.04, h - 0.12, (w + 0.18) / 2, c, 3), 0, 0, ry));
  return p;
}

/** A bay of a framed wall: its share of the width, and what fills it: door, window, cross, two braces (up or down), plain, brick panels. */
export type Bay = readonly [number, 'd' | 'w' | 'x' | '/' | '\\' | '-' | 'b' | 'B'];

/** One face of a framed storey, facing +z at depth `out`: posts between the bays, a rail at sill height, plates top and bottom. */
export function frame(y0: number, y1: number, len: number, out: number, bays: readonly Bay[], t: number, deep = 0): Part[] {
  const h = y1 - y0;
  const rail = y0 + Math.min(0.78, h * 0.44);
  const z = out + 0.015 + deep;
  const total = bays.reduce((a, b) => a + b[0], 0);
  const p: Part[] = [box(0, y0, z, len - 0.02, 0.12, 0.05, t), box(0, y1 - 0.12, z, len - 0.02, 0.12, 0.05, t)];
  let x = -len / 2 + 0.06;
  const k = (len - 0.12) / total;
  for (const [i, [share, kind]] of bays.entries()) {
    if (i > 0) p.push(box(x, y0, z, 0.11, h, 0.05, t));
    const a = x + 0.05;
    x += share * k;
    const b = x - 0.05;
    const m = (a + b) / 2;
    if (kind === 'd') continue;
    if (kind === 'x') {
      p.push(brace(a, y0 + 0.1, b, y1 - 0.1, z, t), brace(b, y0 + 0.1, a, y1 - 0.1, z, t));
      continue;
    }
    p.push(box(m, rail, z, b - a + 0.06, 0.09, 0.05, t));
    if (kind === '/') p.push(brace(a, y0 + 0.1, b, rail, z, t, 0.08), brace(a, rail + 0.08, b, y1 - 0.1, z, t, 0.08));
    else if (kind === '\\') p.push(brace(b, y0 + 0.1, a, rail, z, t, 0.08), brace(b, rail + 0.08, a, y1 - 0.1, z, t, 0.08));
    else if (kind === 'b' || kind === 'B') {
      // Brick laid between the timbers, in courses that alternate a little in tone.
      for (const [lo, hi] of kind === 'B' ? [[y0 + 0.12, rail], [rail + 0.09, y1 - 0.12]] as const : [[y0 + 0.12, rail]] as const) {
        const n = Math.max(2, Math.round((hi - lo) / 0.24));
        for (let j = 0; j < n; j++) p.push(box(m, lo + (j * (hi - lo)) / n, out + 0.004, b - a, (hi - lo) / n - 0.018, 0.03, shade(BRICK, j % 2 ? 0.92 : 1.06)));
      }
    }
  }
  return p;
}

/** Plaster box with its four corner posts and plates; the faces go on with `frame`. */
export function storey(y0: number, y1: number, w: number, d: number, plaster: number, t: number): Part[] {
  const p: Part[] = [box(0, y0 + 0.02, 0, w, y1 - y0 - 0.04, d, plaster)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(sx * (w / 2 - 0.045), y0, sz * (d / 2 - 0.045), 0.19, y1 - y0, 0.19, t));
  return p;
}

export interface Win { w?: number; h?: number; shut?: number; flowers?: boolean; t: number; lights?: number }
/** A window facing +z, its middle at (x, y): glazing bars, a frame, a sill, shutters and a flower box if asked. */
export function win(x: number, y: number, z: number, o: Win): Part[] {
  const w = o.w ?? 0.46;
  const h = o.h ?? 0.5;
  const q: Part[] = [
    box(x, y - h / 2 - 0.05, z + 0.02, w + 0.12, h + 0.1, 0.08, shade(o.t, 1.2)),
    box(x, y - h / 2, z + 0.03, w, h, 0.08, C.WINDOW),
    box(x, y - 0.018, z + 0.036, w - 0.01, 0.036, 0.08, shade(o.t, 1.2)),
    box(x, y - h / 2 - 0.09, z + 0.07, w + 0.24, 0.06, 0.15, shade(o.t, 1.2)),
  ];
  const n = o.lights ?? 2;
  for (let i = 1; i < n; i++) q.push(box(x - w / 2 + (i * w) / n, y - h / 2 + 0.005, z + 0.04, 0.036, h - 0.01, 0.08, shade(o.t, 1.2)));
  if (o.shut !== undefined) for (const s of [-1, 1]) q.push(box(x + s * (w / 2 + 0.145), y - h / 2 - 0.02, z + 0.035, 0.16, h + 0.04, 0.07, o.shut), box(x + s * (w / 2 + 0.145), y + h * 0.12, z + 0.04, 0.165, 0.045, 0.07, shade(o.shut, 0.7)));
  if (o.flowers) {
    q.push(box(x, y - h / 2 - 0.24, z + 0.14, w + 0.1, 0.15, 0.17, C.TIMBER_L));
    for (let i = 0; i < 4; i++) q.push(blob(x - 0.2 + i * 0.13, y - h / 2 - 0.12, z + 0.14, 0.16, 0.15, 0.15, [0xc8473c, 0xe2c04a, LEAF, 0xd7d0e6][i]!));
  }
  return q;
}

/** The front door: planks, iron straps and a ring in a timber frame, a worn step or two. `y` is the floor. */
export function door(x: number, y: number, z: number, t: number, stone: number, c: number = C.DOOR): Part[] {
  const p: Part[] = [{ ...box(x, y, z + 0.02, 0.78, 1.4, 0.1, c), door: true }];
  for (const d of [-0.19, 0, 0.19]) p.push(box(x + d, y + 0.01, z + 0.07, 0.02, 1.36, 0.012, shade(c, 0.66)));
  for (const d of [0.28, 1.06]) p.push(box(x - 0.05, y + d, z + 0.074, 0.6, 0.055, 0.014, C.IRON));
  p.push(box(x + 0.27, y + 0.66, z + 0.075, 0.07, 0.09, 0.03, C.GOLD));
  for (const s of [-1, 1]) p.push(box(x + s * 0.45, y, z + 0.035, 0.13, 1.42, 0.1, t));
  p.push(box(x, y + 1.42, z + 0.04, 1.08, 0.14, 0.12, t));
  p.push(box(x, 0, z + 0.32, 0.98, y - 0.16, 0.44, shade(stone, 1.08)));
  if (y > 0.4) p.push(box(x, 0, z + 0.62, 1.05, (y - 0.16) / 2, 0.26, shade(stone, 0.98)));
  return p;
}

/** A little sloping roof over a door on two brackets. */
export function hood(x: number, y: number, z: number, w: number, c: number, t: number): Part[] {
  return [
    centred({ s: 'box', x, z: z + 0.3, w, h: 0.07, d: 0.66, c, rx: 0.5 }, y),
    box(x, y + 0.08, z + 0.045, w + 0.08, 0.09, 0.11, t),
    ...[-1, 1].map((s) => rod([x + s * (w / 2 - 0.12), y - 0.46, z + 0.05], [x + s * (w / 2 - 0.12), y - 0.1, z + 0.46], 0.04, t, 4)),
  ];
}

/** Thatch, ridge along x: thick courses, a dark underside, a cap with a cut edge pinned by hazel rods. */
export function thatch(y: number, w: number, h: number, d: number, c: number = C.THATCH): Part[] {
  const p = [roof(0, y - 0.07, 0, w - 0.05, 0.3, d + 0.1, C.THATCH_D), ...courseRoof(y, 0, w, h, d, 4, c, 0.032, 0.075)];
  p.push(roof(0, y + h - 0.32, 0, w + 0.04, 0.56, 0.98, C.THATCH_D));
  const lean = Math.atan2(0.49, 0.56);
  for (const s of [-1, 1]) {
    // Two rods along each side of the cap and a zigzag of spars between them.
    const n = 6;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      p.push(centred({ s: 'box', x, z: s * 0.3, w: 0.035, h: 0.34, d: 0.035, c: C.TIMBER_L, rx: -s * lean }, y + h - 0.32 + 0.56 * (1 - 0.3 / 0.49) + 0.012));
    }
    p.push(box(0, y + h - 0.32 + 0.56 * (1 - 0.42 / 0.49) - 0.004, s * 0.42, w + 0.05, 0.035, 0.035, C.TIMBER_L), box(0, y + h - 0.32 + 0.56 * (1 - 0.18 / 0.49) - 0.004, s * 0.18, w + 0.05, 0.035, 0.035, C.TIMBER_L));
  }
  return p;
}

/** A brick or stone stack with a drip course, a head and pots. */
export function stack(x: number, z: number, y0: number, y1: number, w: number, d: number, c: number, pots = 1): Part[] {
  const p: Part[] = [box(x, y0, z, w, y1 - y0, d, c), box(x, y1 - 0.42, z, w + 0.08, 0.07, d + 0.08, shade(c, 1.14)), box(x, y1, z, w + 0.12, 0.12, d + 0.12, shade(c, 1.14))];
  for (let i = 0; i < pots; i++) p.push(cyl(x, y1 + 0.12, z + (i - (pots - 1) / 2) * 0.28, 0.095, 0.26, C.TILE_D, 6, 0.86));
  return p;
}
const smoke = (x: number, y: number, z: number): Model['fx'] => [{ k: 'smoke', p: [x, y, z], when: 'hearth' }];

/** A round cottage bush, or a rose of the given colour climbing from (x, z) up a wall. */
const bush = (x: number, z: number, s: number, c: number = LEAF): Part => blob(x, -0.05, z, s, s * 0.9, s, c, 1);

/** A: the thatched cottage. */
function cottage(): Model {
  const r = rng(1);
  const W = 3.0;
  const D = 2.35;
  const BASE = 0.42;
  const H = 2.2;
  const T = C.TIMBER;
  const PL = 0xeee3c6;
  const stone = shade(C.WARM, 1.02);
  const cx = -0.18; // the end chimney stands on the right
  const q: Part[] = [...foot(r, W, D, BASE, stone), ...storey(BASE, H, W, D, PL, T)];
  q.push(...frame(BASE, H, W, D / 2, [[1.15, 'w'], [0.5, '\\'], [0.95, 'd'], [0.45, '/']], T));
  q.push(...at(frame(BASE, H, W, D / 2, [[0.6, '/'], [1, 'w'], [0.5, '-'], [0.6, '\\']], T), 0, 0, Math.PI));
  q.push(...at(frame(BASE, H, D, W / 2, [[0.7, '/'], [1, 'w'], [0.7, '\\']], T, -0.004), 0, 0, -Math.PI / 2));
  q.push(...at(frame(BASE, H, D, W / 2, [[0.7, '/'], [1, '-'], [0.7, '\\']], T, -0.004), 0, 0, Math.PI / 2));
  const DX = 0.52;
  q.push(...door(DX, BASE, D / 2, T, stone, 0x3f5f6a), ...hood(DX, BASE + 1.62, D / 2, 1.24, C.THATCH_D, T));
  q.push(...win(-0.92, 1.5, D / 2, { t: T, shut: 0x3f5f6a, flowers: true }), ...at(win(0.1, 1.5, D / 2, { t: T, shut: 0x3f5f6a }), 0, 0, Math.PI), ...at(win(0, 1.5, W / 2, { t: T }), 0, 0, -Math.PI / 2));
  // The thatch comes low, with a window peeping out from under an eyebrow of it.
  const RH = 1.95;
  const RD = D + 1.05;
  const RW = W + 0.42;
  q.push(...thatch(H - 0.06, RW, RH, RD), ...gables(H - 0.04, 0, RW, RH, RD, PL));
  for (const sx of [-1, 1]) q.push(...at(gableFrame(H, RW / 2 + 0.03, RH * 0.78, RD * 0.78, T, sx < 0), 0, 0, (sx * Math.PI) / 2));
  q.push(...at([box(0, H + 0.14, RW / 2 + 0.036, 0.5, 0.44, 0.05, shade(T, 1.2)), box(0, H + 0.19, RW / 2 + 0.044, 0.38, 0.34, 0.05, C.WINDOW), box(0, H + 0.195, RW / 2 + 0.052, 0.036, 0.33, 0.05, shade(T, 1.2))], 0, 0, -Math.PI / 2));
  const ex = -0.92;
  q.push(...at([box(0, H + 0.36, 0.92, 0.72, 0.62, 0.8, PL), box(0, H + 0.44, 1.3, 0.76, 0.52, 0.06, T), box(0, H + 0.53, 1.315, 0.56, 0.32, 0.06, C.WINDOW), box(0, H + 0.535, 1.322, 0.036, 0.31, 0.06, T),
    ...at([roof(0, H + 0.9, 0, 1.2, 0.58, 1.3, C.THATCH), roof(0, H + 0.86, 0, 1.16, 0.2, 1.36, C.THATCH_D), roof(0, H + 1.24, 0, 1.23, 0.28, 0.56, C.THATCH_D)], 0, 0.88, -Math.PI / 2)], ex, 0));
  // The great chimney up the end wall: a broad breast that steps in twice on its way up.
  const chx = W / 2 + 0.2;
  const ch = shade(C.WARM, 0.94);
  const cap = shade(ch, 1.14);
  q.push(box(chx, 0, 0, 0.6, 1.5, 1.3, ch), box(chx - 0.02, 1.5, 0, 0.54, 0.09, 1.2, cap), box(chx - 0.02, 1.59, 0, 0.5, 1.15, 0.92, ch), box(chx - 0.03, 2.74, 0, 0.46, 0.09, 0.8, cap));
  q.push(...stack(chx - 0.03, 0, 2.83, H + RH + 0.7, 0.44, 0.56, ch, 1));
  q.push(...at(stones(r, -0.6, 0.6, 0.5, 1.45, 0.3, ch, 6), chx, 0, Math.PI / 2), ...at(stones(r, -0.42, 0.42, 1.65, 2.7, 0.25, ch, 5), chx - 0.02, 0, Math.PI / 2));
  const p = at(q, cx, -0.22);
  // The garden: a low wattle fence, herbs in rows, roses by the door, a beehive on its stand.
  p.push(...fence(-1.86, -0.3, 1.86, 0.55), ...at(fence(0.98, 1.86, 0, 0.55), -1.86, 0, -Math.PI / 2));
  p.push(box(-1.08, 0, 1.5, 1.4, 0.05, 0.52, shade(C.SOIL, 0.85)));
  for (let i = 0; i < 4; i++) p.push(blob(-1.6 + i * 0.34, 0, 1.5, 0.28, 0.26 + r() * 0.12, 0.28, shade(LEAF, 0.85 + r() * 0.3)), blob(-1.6 + i * 0.34, 0.2 + r() * 0.05, 1.5, 0.12, 0.12, 0.12, [0xe2c04a, 0xc8473c, 0xd7d0e6, 0xe58fa0][i]!));
  p.push(bush(1.12, 1.24, 0.42), blob(1.12, 0.22, 1.3, 0.14, 0.14, 0.14, 0xe58fa0), blob(1.02, 0.12, 1.4, 0.12, 0.12, 0.12, 0xe58fa0));
  p.push(...thing([box(1.62, 0, 1.55, 0.46, 0.22, 0.4, C.TIMBER_L), cyl(1.62, 0.22, 1.55, 0.19, 0.16, C.HAY, 9), cyl(1.62, 0.38, 1.55, 0.19, 0.14, shade(C.HAY, 0.9), 9, 0.86), cone(1.62, 0.52, 1.55, 0.165, 0.17, C.HAY, 9), box(1.62, 0.25, 1.74, 0.09, 0.05, 0.03, 0x2a2420)]));
  return { parts: litPanes(p), lights: [[-1.1, 1.1, 1.2], [0.34, 1.75, 1.2]], fx: smoke(cx + chx - 0.03, H + RH + 1.1, -0.22) };
}

/** B: the town house. Built with its gable toward +x, then turned to face the street. */
function townHouse(): Model {
  const r = rng(2);
  const W = 2.7; // across the street front
  const D = 3.0;
  const BASE = 0.45;
  const F1 = 2.0;
  const F2 = 3.65;
  const T = 0x3a2618;
  const PL = 0xf0ece0;
  const stone = shade(C.STONE_L, 0.98);
  const z0 = -0.28;
  const q: Part[] = [...foot(r, W, D, BASE, stone), ...storey(BASE, F1, W, D, PL, T)];
  // Ground floor: a door, a broad shop-like window; crosses down the sides.
  q.push(...frame(BASE, F1, W, D / 2, [[1.45, 'w'], [1.15, 'd']], T));
  q.push(...at(frame(BASE, F1, W, D / 2, [[0.8, 'x'], [1, 'w'], [0.8, 'x']], T), 0, 0, Math.PI));
  for (const sx of [-1, 1]) q.push(...at(frame(BASE, F1, D, W / 2, [[0.8, 'x'], [1, 'w'], [0.8, 'x']], T, -0.004), 0, 0, (sx * Math.PI) / 2), ...at(win(0, 1.5, W / 2, { t: T, w: 0.42, h: 0.42 }), 0, 0, (sx * Math.PI) / 2));
  q.push(...door(0.67, BASE, D / 2, T, stone, 0x6b2a22), ...win(-0.6, 1.48, D / 2, { t: T, w: 0.84, h: 0.5, lights: 4 }), ...at(win(0, 1.5, D / 2, { t: T, w: 0.42, h: 0.42 }), 0, 0, Math.PI));
  // The first jetty: joist ends on a moulded beam, a floor leaning out over the street.
  const w2 = W + 0.24;
  const d2 = D + 0.34;
  q.push(box(0, F1, 0, w2 + 0.08, 0.13, d2 + 0.08, T));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) q.push(box(-1.1 + i * 0.44, F1 - 0.1, s * (D / 2 + 0.1), 0.11, 0.105, 0.21, shade(T, 1.35)));
  const y2 = F1 + 0.13;
  q.push(...storey(y2, F2, w2, d2, PL, T));
  q.push(...frame(y2, F2, w2, d2 / 2, [[0.62, '\\'], [1.3, 'w'], [0.62, '/']], T), ...at(frame(y2, F2, w2, d2 / 2, [[0.9, 'w'], [0.7, 'x'], [0.9, 'w']], T), 0, 0, Math.PI));
  for (const sx of [-1, 1]) q.push(...at(frame(y2, F2, d2, w2 / 2, [[0.75, '/'], [0.8, 'w'], [0.7, 'x'], [0.8, 'w'], [0.75, '\\']], T, -0.004), 0, 0, (sx * Math.PI) / 2), ...at([-0.73, 0.73].flatMap((x) => win(x, y2 + 1.06, w2 / 2, { t: T, w: 0.4, h: 0.46 })), 0, 0, (sx * Math.PI) / 2));
  for (const x of [-0.97, 0.97]) q.push(...at(win(x, y2 + 1.06, d2 / 2, { t: T, w: 0.4, h: 0.46 }), 0, 0, Math.PI));
  // The oriel over the street: a box of glass on two curved brackets, its own little tiled roof.
  const oz = d2 / 2;
  q.push(box(0, y2 + 0.5, oz + 0.13, 1.06, 0.36, 0.3, T), box(0, y2 + 0.86, oz + 0.12, 1.0, 0.56, 0.26, C.WINDOW), box(0, y2 + 1.41, oz + 0.13, 1.06, 0.09, 0.3, T));
  for (const x of [-0.5, -0.17, 0.17, 0.5]) q.push(box(x, y2 + 0.855, oz + 0.255, x * x > 0.1 ? 0.07 : 0.04, 0.56, 0.05, shade(T, 1.5)));
  q.push(box(0, y2 + 1.13, oz + 0.253, 0.95, 0.04, 0.045, shade(T, 1.5)), box(0, y2 + 0.58, oz + 0.285, 0.8, 0.2, 0.03, 0x6b2a22));
  for (const x of [-0.42, 0.42]) q.push(rod([x, y2 + 0.14, oz + 0.02], [x, y2 + 0.52, oz + 0.2], 0.05, T, 4));
  // The attic: a steep tiled roof with its gable to the street, jettied once more.
  const RH = 2.0;
  const RW = d2 + 0.42;
  const RD = w2 + 0.6;
  const g: Part[] = [roof(0, F2 - 0.06, 0, RW - 0.04, 0.26, RD + 0.05, C.TILE_D), ...courseRoof(F2, 0, RW, RH, RD, 6, C.TILE, 0.016, 0.042), roof(0, F2 + RH - 0.16, 0, RW + 0.03, 0.32, 0.42, C.TILE_D), ...gables(F2 + 0.01, 0, RW, RH, RD, PL), ...vergeBoards(F2 + 0.02, 0, RW + 0.05, RH + 0.14, RD + 0.06, T, 0.15)];
  const gz = RW / 2 + 0.03;
  for (const s of [-1, 1]) g.push(...at([...gableFrame(F2 + 0.05, gz, RH * 0.78, RD * 0.78, T, true), box(0, F2 + 0.2, gz + 0.006, 0.52, 0.48, 0.05, shade(T, 1.4)), box(0, F2 + 0.25, gz + 0.014, 0.4, 0.39, 0.05, C.WINDOW), box(0, F2 + 0.255, gz + 0.022, 0.036, 0.38, 0.05, shade(T, 1.4))], 0, 0, (s * Math.PI) / 2));
  g.push(cone(gz + 0.03, F2 + RH + 0.1, 0, 0.07, 0.4, T, 5));
  // A dormer on the right slope, the chimney through the left one.
  g.push(...at([box(0, F2 + 0.42, 1.06, 0.7, 0.62, 0.6, PL), box(0, F2 + 0.5, 1.35, 0.74, 0.55, 0.05, T), box(0, F2 + 0.57, 1.36, 0.5, 0.38, 0.06, C.WINDOW), box(0, F2 + 0.575, 1.368, 0.036, 0.37, 0.06, shade(T, 1.4)),
    ...at([...courseRoof(F2 + 1.03, 0, 1.1, 0.44, 0.98, 2, C.TILE, 0.016, 0.042), roof(0.555, F2 + 1.04, 0, 0.03, 0.32, 0.72, PL)], 0, 0.9, -Math.PI / 2)], -0.2, 0));
  q.push(...at(g, 0, 0, -Math.PI / 2));
  q.push(...stack(-0.62, -0.72, F2 + 0.5, F2 + RH + 0.75, 0.42, 0.66, BRICK, 2));
  const p = at(q, 0, z0);
  p.push(...barrel(-1.5, 1.62, 0.58), ...barrel(-1.0, 1.68, 0.5), ...crate(1.62, 1.66, 0.42, 0.2));
  return { parts: litPanes(p), lights: [[-0.6, 1.2, 1.5], [0.67, 1.95, 1.5]], fx: [-0.14, 0.14].map((s) => ({ k: 'smoke', p: [-0.62, F2 + RH + 1.15, z0 - 0.72 + s], size: 0.85, when: 'hearth' })) };
}

/** C: the stone farmhouse. */
function farmhouse(): Model {
  const r = rng(3);
  const W = 2.75;
  const D = 2.6;
  const H = 2.35;
  const T = 0x55392a;
  const WALL = 0xa79a83;
  const TRIM = 0xc2b698;
  const x0 = 0.42; // the outside stair takes the left
  const q: Part[] = [box(0, 0, 0, W + 0.16, 0.3, D + 0.16, shade(C.WARM_D, 0.95)), box(0, 0.3, 0, W, H - 0.3, D, WALL), ...quoins(W, D, 0.32, H - 0.1, TRIM, 0.4)];
  const DX = 0.3;
  const wh = (x: number, w = 0.46): Hole => [x - w / 2 - 0.2, x + w / 2 + 0.2, 1.0, 1.95];
  const course = (seed: number, len: number, out: number, holes: Hole[], ry: number): void => void q.push(...at(ashlar(seed, -len / 2 + 0.48, len / 2 - 0.48, 0.34, H - 0.1, out, holes, 0.72, 0.3, WALL), 0, 0, ry));
  course(141, W, D / 2, [[DX - 0.6, DX + 0.6, 0, 2.05], wh(-0.72)], 0);
  course(142, W, D / 2, [wh(-0.45), wh(0.55)], Math.PI);
  course(143, D, W / 2, [wh(0)], Math.PI / 2);
  course(144, D, W / 2, [], -Math.PI / 2);
  // Openings with a stone lintel over each.
  const swin = (x: number, out: number, ry: number): void => void q.push(...at([...win(x, 1.48, out, { t: T, shut: ry === 0 ? 0x7a5a2c : undefined }), box(x, 1.8, out + 0.02, 0.74, 0.16, 0.1, TRIM)], 0, 0, ry));
  swin(-0.72, D / 2, 0);
  swin(-0.45, D / 2, Math.PI);
  swin(0.55, D / 2, Math.PI);
  swin(0, W / 2, Math.PI / 2);
  q.push(...door(DX, 0.36, D / 2, T, C.WARM, 0x6a4a2c), box(DX, 1.93, D / 2 + 0.02, 1.2, 0.18, 0.1, TRIM));
  // A shake roof, ridge along x, with plank gables, a loft door at the stair's head and a stone stack.
  const RH = 1.75;
  const RD = D + 0.8;
  const RW = W + 0.3;
  q.push(box(0, H - 0.11, 0, RW - 0.1, 0.1, D + 0.2, T), roof(0, H - 0.05, 0, RW - 0.04, 0.24, RD + 0.05, shade(SHAKE, 0.72)), ...courseRoof(H, 0, RW, RH, RD, 7, SHAKE, 0.016, 0.05), roof(0, H + RH - 0.14, 0, RW + 0.03, 0.3, 0.4, shade(SHAKE, 0.72)), ...gables(H + 0.01, 0, RW, RH, RD, shade(C.TIMBER_L, 1.05)));
  const gz = RW / 2 + 0.025;
  for (const s of [-1, 1]) {
    const g: Part[] = [];
    for (let i = -5; i <= 5; i++) {
      const top = RH * 0.78 * (1 - Math.abs(i * 0.21) / (RD * 0.39)) - 0.06;
      if (top > 0.12 && !(Math.abs(i) <= 1)) g.push(box(i * 0.21, H + 0.02, gz + 0.002, 0.022, top, 0.02, shade(C.TIMBER_L, 0.7)));
    }
    if (s < 0) g.push(box(0, H + 0.03, gz + 0.02, 0.56, 0.98, 0.06, T), box(0, H + 0.04, gz + 0.03, 0.44, 0.88, 0.06, 0x6a4a2c), box(-0.02, H + 0.6, gz + 0.036, 0.38, 0.05, 0.06, C.IRON), box(-0.02, H + 0.22, gz + 0.036, 0.38, 0.05, 0.06, C.IRON));
    else g.push(box(0, H + 0.3, gz + 0.02, 0.5, 0.5, 0.06, T), box(0, H + 0.35, gz + 0.03, 0.38, 0.4, 0.06, C.WINDOW), box(0, H + 0.355, gz + 0.038, 0.036, 0.39, 0.06, T));
    q.push(...at(g, 0, 0, (s * Math.PI) / 2));
  }
  q.push(...vergeBoards(H + 0.01, 0, RW + 0.03, RH + 0.1, RD + 0.05, T, 0.13));
  q.push(...stack(0.78, -0.45, H + 0.5, H + RH + 0.6, 0.52, 0.52, shade(C.WARM_D, 1.05), 1));
  // The outside stair: up the left wall from the front to a landing at the loft door, logs stacked under it.
  const sx = -W / 2 - 0.36;
  const top = H - 0.02;
  const n = 9;
  q.push(box(sx - 0.02, top - 0.1, -0.16, 0.6, 0.1, 0.9, C.TIMBER_L));
  for (const z of [-0.54, 0.22]) q.push(box(sx - 0.24, 0, z, 0.1, top + 0.72, 0.1, T));
  for (let i = 0; i < n; i++) q.push(box(sx, ((i + 1) * (top - 0.1)) / (n + 1) - 0.03, 1.72 - ((i + 0.5) * 1.42) / n, 0.5, 0.055, 0.21, shade(C.TIMBER_L, 1.1)));
  for (const d of [-0.25, 0.25]) q.push(rod([sx + d, 0.02, 1.76], [sx + d, top - 0.12, 0.26], 0.05, T, 4));
  q.push(rod([sx - 0.25, 0.75, 1.72], [sx - 0.25, top + 0.68, 0.24], 0.03, T, 4), box(sx - 0.25, 0, 1.7, 0.08, 0.82, 0.08, T), box(sx - 0.24, top + 0.62, -0.16, 0.06, 0.07, 0.84, T));
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - (row % 2); i++) q.push(log(sx + 0.03, row * 0.17, -0.95 + i * 0.2 + (row % 2) * 0.1, 0.095, 0.5, shade(C.LOG, 0.86 + r() * 0.28), 0, 6));
  const p = at(q, x0, -0.24);
  // A trough and a milk churn by the door, a barrow of roots.
  p.push(...thing([box(-0.42, 0, 1.6, 0.95, 0.3, 0.42, C.WARM_D), box(-0.42, 0.24, 1.6, 0.8, 0.065, 0.28, 0x4d6a78)]), ...barrel(1.62, 1.56, 0.56));
  return { parts: litPanes(p), lights: [[-0.3, 1.1, 1.35], [0.72, 1.85, 1.35]], fx: smoke(x0 + 0.78, H + RH + 0.98, -0.69) };
}

/** D: the cross-wing house: a long low range and a tall gabled wing. */
function wingHouse(): Model {
  const r = rng(4);
  const T = 0x5b4636;
  const PL = 0xe7c9b4;
  const BASE = 0.4;
  const stone = shade(C.WARM, 0.98);
  const SH = 0x7a3b34;
  // The wing, left: two floors, the gable to the front.
  const w = 1.72;
  const d = 3.0;
  const F1 = 1.95;
  const F2 = 3.2;
  const a: Part[] = [...foot(r, w, d, BASE, stone), ...storey(BASE, F1, w, d, PL, T)];
  a.push(...frame(BASE, F1, w, d / 2, [[0.36, 'B'], [0.9, 'w'], [0.36, 'B']], T), ...at(frame(BASE, F1, w, d / 2, [[1, 'B'], [1, 'B']], T), 0, 0, Math.PI), ...at(frame(BASE, F1, d, w / 2, [[0.8, 'B'], [1, 'w'], [0.8, 'B']], T, -0.004), 0, 0, -Math.PI / 2));
  a.push(...win(0, 1.42, d / 2, { t: T, w: 0.62, h: 0.5, lights: 3, flowers: true }), ...at(win(0, 1.42, w / 2, { t: T, shut: SH }), 0, 0, -Math.PI / 2));
  const w2 = w + 0.16;
  const d2 = d + 0.16;
  a.push(box(0, F1, 0, w2 + 0.06, 0.12, d2 + 0.06, T));
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) a.push(box(-0.66 + i * 0.44, F1 - 0.09, s * (d / 2 + 0.06), 0.1, 0.095, 0.15, T));
  a.push(...storey(F1 + 0.12, F2, w2, d2, PL, T), ...frame(F1 + 0.12, F2, w2, d2 / 2, [[0.5, '/'], [0.86, 'w'], [0.5, '\\']], T), ...at(frame(F1 + 0.12, F2, w2, d2 / 2, [[0.5, '/'], [0.86, 'w'], [0.5, '\\']], T), 0, 0, Math.PI));
  for (const sx of [-1, 1]) a.push(...at(frame(F1 + 0.12, F2, d2, w2 / 2, [[0.7, '/'], [0.8, sx < 0 ? 'w' : '-'], [0.8, '-'], [0.7, '\\']], T, -0.004), 0, 0, (sx * Math.PI) / 2));
  a.push(...win(0, F1 + 0.84, d2 / 2, { t: T, w: 0.56, h: 0.42, shut: SH }), ...at(win(0, F1 + 0.84, d2 / 2, { t: T, w: 0.5, h: 0.42 }), 0, 0, Math.PI), ...at(win(-0.4, F1 + 0.84, w2 / 2, { t: T, w: 0.42, h: 0.42 }), 0, 0, -Math.PI / 2));
  const RH = 1.35;
  const RW = d2 + 0.34;
  const RD = w2 + 0.44;
  const TILE = shade(C.TILE, 0.93);
  a.push(...at([
    roof(0, F2 - 0.06, 0, RW - 0.04, 0.22, RD + 0.05, C.TILE_D), ...courseRoof(F2, 0, RW, RH, RD, 5, TILE, 0.016, 0.04), roof(0, F2 + RH - 0.14, 0, RW + 0.03, 0.28, 0.38, C.TILE_D), ...gables(F2 + 0.01, 0, RW, RH, RD, PL), ...vergeBoards(F2 + 0.02, 0, RW + 0.05, RH + 0.1, RD + 0.05, T, 0.13),
    ...[-1, 1].flatMap((s) => at(gableFrame(F2 + 0.05, RW / 2 + 0.03, RH * 0.78, RD * 0.78, T), 0, 0, (s * Math.PI) / 2)),
  ], 0, 0, -Math.PI / 2));
  const wx = -0.86;
  const p: Part[] = at(a, wx, -0.18);
  // The range, right: one floor of brick panels, the door under a hood, its roof running into the wing.
  const L = 1.86;
  const D = 2.3;
  const H = 2.1;
  const mx = wx + w / 2 + L / 2 - 0.04;
  const b: Part[] = [...foot(r, L, D, BASE, stone).filter((q) => q.x > -L / 2 + 0.2 || q.w > 1), ...storey(BASE, H, L, D, PL, T)];
  b.push(...frame(BASE, H, L, D / 2, [[0.22, '-'], [1.1, 'd'], [0.56, 'B']], T), ...at(frame(BASE, H, L, D / 2, [[0.5, 'B'], [0.9, 'w'], [0.5, 'B']], T), 0, 0, Math.PI), ...at(frame(BASE, H, D, L / 2, [[0.6, 'B'], [0.9, 'w'], [0.6, 'B']], T, -0.004), 0, 0, Math.PI / 2));
  b.push(...door(-0.13, BASE, D / 2, T, stone, SH), ...hood(-0.13, BASE + 1.6, D / 2, 1.16, TILE, T), ...at(win(0, 1.42, D / 2, { t: T, shut: SH }), 0, 0, Math.PI), ...at(win(0, 1.42, L / 2, { t: T, shut: SH }), 0, 0, Math.PI / 2));
  const rw = L + 0.5;
  const rh = 1.3;
  const rd = D + 0.7;
  b.push(...at([roof(0, H - 0.06, 0, rw - 0.04, 0.22, rd + 0.05, C.TILE_D), ...courseRoof(H, 0, rw, rh, rd, 5, C.TILE, 0.016, 0.04), roof(0, H + rh - 0.14, 0, rw + 0.03, 0.28, 0.38, C.TILE_D), gables(H + 0.01, 0, rw, rh, rd, PL)[1]!, ...vergeBoards(H + 0.02, 0, rw + 0.05, rh + 0.1, rd + 0.05, T, 0.13).filter((q) => q.x > 0), ...at(gableFrame(H + 0.05, rw / 2 + 0.03, rh * 0.78, rd * 0.78, T), 0, 0, Math.PI / 2)], -0.04, 0));
  p.push(...at(b, mx, -0.32));
  // One brick stack where the two roofs meet, serving both.
  const sx = wx + w / 2 + 0.42;
  p.push(...stack(sx, -0.32, H + 0.8, F2 + RH + 0.42, 0.5, 0.5, BRICK, 1));
  // The yard: washing on a line is the props' share; here a rain butt, a bench under the window, a log to split.
  p.push(...barrel(1.72, 1.28, 0.66), ...thing([box(-0.95, 0.3, 1.68, 1.0, 0.06, 0.26, C.TIMBER_L), box(-1.3, 0, 1.68, 0.08, 0.3, 0.22, T), box(-0.6, 0, 1.68, 0.08, 0.3, 0.22, T)]));
  p.push(...thing([cyl(1.78, 0, -1.74, 0.17, 0.3, C.LOG, 7), cyl(1.78, 0.3, -1.74, 0.16, 0.015, C.LOG_END, 7)]));
  return { parts: litPanes(p), lights: [[wx, 1.1, 1.55], [mx - 0.13, 1.85, 1.1]], fx: smoke(sx, F2 + RH + 0.8, -0.32) };
}

export const houseModels = { houseA: cottage(), houseB: townHouse(), houseC: farmhouse(), houseD: wingHouse() } satisfies Record<string, Model>;
