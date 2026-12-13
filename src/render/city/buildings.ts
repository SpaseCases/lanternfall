// Every building model, code-built from parts (M3b). Each model sits on its footprint centred
// at the origin, front (door) toward +z. Walls are a centre post plus one arm per wall
// neighbour (src/render/townView.ts places them), so straight runs, corners and T-joins all
// meet. Props (barrels, carts, log and stone piles, fences, lantern posts) stay inside the
// footprint so units never walk through them.

import type { Part } from '../props.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, fence, lanternPost, log, rng, roof, shade, stones } from './kit.ts';

export interface Model {
  parts: Part[];
  /** Night lights (glow sprites), local positions. */
  lights?: [number, number, number][];
}

// ---------- grim: keep, walls, gate, tower ----------

function keep(): Model {
  const r = rng(11);
  const p: Part[] = [
    box(0, 0, 0, 5.0, 0.6, 5.0, C.STONE_D),
    box(0, 0.6, 0, 4.6, 6.4, 4.6, C.STONE),
    box(0, 2.6, 0, 4.72, 0.14, 4.72, C.STONE_D),
    box(0, 5.0, 0, 4.72, 0.14, 4.72, C.STONE_D),
    box(0, 6.75, 0, 4.9, 0.3, 4.9, C.STONE_D), // corbel band
    box(0, 0.6, 0, 4.64, 0.35, 4.64, C.MOSS), // damp base
  ];
  // Battlements.
  for (let i = 0; i < 5; i++) {
    const t = -1.9 + i * 0.95;
    for (const [x, z, w, d] of [[t, 2.3, 0.5, 0.3], [t, -2.3, 0.5, 0.3], [2.3, t, 0.3, 0.5], [-2.3, t, 0.3, 0.5]] as const) p.push(box(x, 7.05, z, w, 0.6, d, C.STONE));
  }
  // Slate pyramid roof and a banner.
  p.push(cone(0, 7.05, 0, 2.45, 2.6, C.SLATE, 4, Math.PI / 4), cyl(0, 9.4, 0, 0.05, 1.9, C.TIMBER, 5), box(0.48, 10.65, 0, 0.85, 0.55, 0.04, C.BANNER), box(0.48, 10.85, 0, 0.85, 0.08, 0.05, C.GOLD));
  // Corner turrets.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * 2.3;
      const z = sz * 2.3;
      p.push(cyl(x, 0, z, 1.0, 0.9, C.STONE_D, 10, 0.88), cyl(x, 0.9, z, 0.86, 7.7, C.STONE, 10, 0.95), cyl(x, 5.0, z, 0.86, 0.14, C.STONE_D, 10), cyl(x, 8.6, z, 0.98, 0.3, C.STONE_D, 10));
      p.push(cone(x, 8.9, z, 1.05, 2.3, C.SLATE, 10), cyl(x, 11.2, z, 0.04, 0.5, C.IRON, 4));
      for (const y of [3.4, 6.2]) p.push(box(x + sx * 0.62, y, z + sz * 0.62, 0.32, 0.7, 0.12, C.WINDOW, sx * sz > 0 ? -Math.PI / 4 : Math.PI / 4));
    }
  }
  // Door, steps, windows.
  p.push(box(0, 0.6, 2.33, 1.8, 2.7, 0.08, C.STONE_D), box(0, 0.6, 2.36, 1.3, 2.25, 0.1, C.DOOR), box(0, 1.2, 2.42, 1.3, 0.08, 0.02, C.IRON), box(0, 2.2, 2.42, 1.3, 0.08, 0.02, C.IRON));
  p.push(box(0, 0, 2.68, 1.9, 0.3, 0.55, C.STONE_L), box(0, 0.3, 2.56, 1.9, 0.3, 0.3, C.STONE_L));
  const win = (x: number, y: number, z: number, ry: number): void => {
    p.push(...at([box(0, y, 0, 0.4, 0.85, 0.1, C.WINDOW), box(0, y - 0.08, 0.05, 0.56, 0.08, 0.14, C.STONE_L)], x, z, ry));
  };
  for (const x of [-0.9, 0.9]) win(x, 4.1, 2.32, 0);
  for (const x of [-0.9, 0.9]) win(x, 4.1, -2.32, Math.PI);
  for (const z of [-0.9, 0.9]) {
    win(2.32, 4.1, z, Math.PI / 2);
    win(-2.32, 4.1, z, -Math.PI / 2);
  }
  // A few proud stones, kept off the door and windows.
  const face = (ry: number, front: boolean): Part[] => at([...(front ? [...stones(r, -2.15, -1.0, 1.0, 2.5, 2.3, C.STONE, 2), ...stones(r, 1.0, 2.15, 1.0, 2.5, 2.3, C.STONE, 2)] : stones(r, -2.15, 2.15, 1.0, 2.5, 2.3, C.STONE, 4)), ...stones(r, -2.15, 2.15, 5.2, 6.6, 2.3, C.STONE, 3)], 0, 0, ry);
  p.push(...face(0, true), ...face(Math.PI, false), ...face(Math.PI / 2, false), ...face(-Math.PI / 2, false));
  // Lantern posts, barrels.
  p.push(...lanternPost(-1.35, 2.75), ...lanternPost(1.35, 2.75), ...barrel(-2.45, 2.75), ...barrel(-2.0, 2.85, 0.55), ...crate(2.3, 2.75, 0.45, 0.3));
  return { parts: p, lights: [[-1.35, 1.95, 2.75], [1.35, 1.95, 2.75]] };
}

const WALL_H = 2.7;
const WALL_T = 1.3;

/** Wall post at the tile centre (x, z within ±0.65; its plinth ±0.72). */
function wallCore(): Model {
  return {
    parts: [
      box(0, 0, 0, WALL_T + 0.14, 0.45, WALL_T + 0.14, C.STONE_D),
      box(0, 0.45, 0, WALL_T, WALL_H - 0.45, WALL_T, C.STONE),
      box(0, 0.45, 0, WALL_T + 0.04, 0.3, WALL_T + 0.04, C.MOSS),
      box(0, WALL_H, 0, WALL_T - 0.3, 0.06, WALL_T - 0.3, C.STONE_D),
    ],
  };
}

/**
 * Wall arm from the post (x = 0.65) to the tile edge (x = 1), plus its share of the
 * battlements: a merlon on each face at x = 0.5, so a straight run has one per metre.
 * Arm and post meet end to end (no overlapping faces, so nothing flickers).
 */
function wallArm(): Model {
  const x0 = WALL_T / 2;
  const L = 1 - x0;
  const cx = x0 + L / 2;
  const p: Part[] = [
    box(0.72 + 0.14, 0, 0, 0.28, 0.45, WALL_T + 0.14, C.STONE_D),
    box(cx, 0.45, 0, L, WALL_H - 0.45, WALL_T, C.STONE),
    box(cx, 0.45, 0, L, 0.3, WALL_T + 0.04, C.MOSS),
    box(cx, WALL_H, 0, L, 0.06, WALL_T - 0.3, C.STONE_D),
  ];
  for (const z of [-1, 1]) {
    p.push(box(0.5, WALL_H, z * 0.5, 0.46, 0.62, 0.3, C.STONE), box(0.5, WALL_H + 0.18, z * 0.66, 0.09, 0.34, 0.02, C.WINDOW));
    p.push(box(0.84, 1.25, z * 0.66, 0.1, 0.5, 0.02, C.WINDOW), box(0.84, 1.15, z * 0.68, 0.24, 0.07, 0.04, C.STONE_L));
  }
  return { parts: p };
}

/** Gatehouse: passage along z, walls join on ±x. */
function gate(): Model {
  const p: Part[] = [];
  for (const sx of [-1, 1]) {
    const x = sx * 0.78;
    p.push(box(x, 0, 0, 0.5, 0.5, 1.7, C.STONE_D), box(x, 0.5, 0, 0.44, 3.4, 1.6, C.STONE), box(x, 3.9, 0, 0.5, 0.12, 1.7, C.STONE_D));
    for (const z of [-0.55, 0.55]) p.push(box(x, 4.02, z, 0.44, 0.55, 0.4, C.STONE));
  }
  p.push(box(0, 2.85, 0, 1.12, 1.05, 1.6, C.STONE), box(0, 2.75, 0.81, 1.12, 0.1, 0.04, C.STONE_D), box(0, 2.75, -0.81, 1.12, 0.1, 0.04, C.STONE_D));
  for (const x of [-0.27, 0.27]) p.push(box(x, 4.02, 0.55, 0.3, 0.55, 0.4, C.STONE), box(x, 4.02, -0.55, 0.3, 0.55, 0.4, C.STONE));
  // Doors (two leaves) with iron bands, a portcullis edge showing above.
  // Doors swung open against the piers (villagers pass; raiders are stopped by the sim).
  for (const sx of [-1, 1]) {
    p.push(box(sx * 0.5, 0, -0.3, 0.1, 2.75, 0.56, C.DOOR));
    for (const y of [0.6, 1.5, 2.4]) p.push(box(sx * 0.44, y, -0.3, 0.03, 0.08, 0.56, C.IRON));
  }
  for (let i = 0; i < 5; i++) p.push(box(-0.44 + i * 0.22, 2.55, 0.42, 0.05, 0.3, 0.05, C.IRON));
  p.push(box(0, 2.78, 0.42, 1.1, 0.06, 0.05, C.IRON));
  return { parts: p, lights: [[-0.78, 3.3, 0.95], [0.78, 3.3, 0.95], [-0.78, 3.3, -0.95], [0.78, 3.3, -0.95]] };
}

function tower(): Model {
  const p: Part[] = [
    cyl(0, 0, 0, 0.99, 1.0, C.STONE_D, 10, 0.88),
    cyl(0, 1.0, 0, 0.86, 5.0, C.STONE, 10, 0.96),
    cyl(0, 0.95, 0, 0.9, 0.3, C.MOSS, 10),
    cyl(0, 3.2, 0, 0.86, 0.12, C.STONE_D, 10),
    cyl(0, 5.9, 0, 0.96, 0.32, C.STONE_D, 10), // corbels
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    p.push(box(Math.sin(a) * 0.82, 2.2 + (i % 2) * 1.6, Math.cos(a) * 0.82, 0.12, 0.6, 0.12, C.WINDOW, a));
  }
  // Timber hoarding: posts and a rail, open for the archers, then the slate cone.
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    p.push(box(Math.sin(a) * 0.86, 6.2, Math.cos(a) * 0.86, 0.12, 1.0, 0.12, C.TIMBER, a));
  }
  p.push(cyl(0, 6.22, 0, 0.98, 0.12, C.TIMBER_L, 10), cyl(0, 6.66, 0, 0.93, 0.08, C.TIMBER, 10));
  p.push(cone(0, 7.2, 0, 1.2, 1.9, C.SLATE, 10), cyl(0, 9.0, 0, 0.035, 0.7, C.IRON, 4), box(0.2, 9.4, 0, 0.36, 0.22, 0.03, C.BANNER));
  return { parts: p, lights: [[0, 6.9, 0]] };
}

// ---------- cozy: houses, woodcutter, quarry ----------

interface HouseOpts {
  seed: number;
  roof: 'thatch' | 'tile';
  jetty: boolean;
  chimney: number;
  yard: 'barrels' | 'garden' | 'woodpile';
}

function house(o: HouseOpts): Model {
  const r = rng(o.seed);
  const W = 3.1;
  const D = 2.5;
  const BASE = 0.45;
  const top = o.jetty ? 3.05 : 2.4;
  const p: Part[] = [box(0, 0, 0, W + 0.12, BASE, D + 0.12, C.WARM_D)];
  /** One storey of plaster with its timber frame, w × d, from y0 to y1. */
  const storey = (y0: number, y1: number, w: number, d: number): void => {
    const h = y1 - y0;
    p.push(box(0, y0, 0, w, h, d, C.PLASTER));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(sx * (w / 2 - 0.06), y0, sz * (d / 2 - 0.06), 0.16, h, 0.16, C.TIMBER));
    for (const x of [-0.8, 0.8]) p.push(box(x, y0, 0, 0.12, h, d + 0.05, C.TIMBER));
    p.push(box(0, y0, 0, w + 0.05, h, 0.12, C.TIMBER));
    p.push(box(0, y1 - 0.12, 0, w + 0.06, 0.14, d + 0.06, C.TIMBER));
  };
  if (o.jetty) {
    storey(BASE, 1.7, W, D);
    p.push(box(0, 1.7, 0, W + 0.26, 0.14, D + 0.26, C.TIMBER));
    storey(1.84, top, W + 0.22, D + 0.22);
  } else {
    storey(BASE, top, W, D);
    p.push(box(0, 1.35, 0, W + 0.06, 0.12, D + 0.06, C.TIMBER));
  }
  const hw = W / 2;
  const hd = D / 2;
  // Door (front, +z) and a step.
  p.push(box(0.55, BASE, hd, 0.72, 1.38, 0.12, C.DOOR), box(0.55, 1.83, hd + 0.02, 0.92, 0.1, 0.1, C.TIMBER), box(0.55, 0, hd + 0.3, 0.9, 0.22, 0.4, C.WARM));
  /** Window with shutters and a sill on a face; (x, z) is the face point, ry turns +z to the face's outward normal. */
  const win = (x: number, y: number, z: number, ry: number): void => {
    p.push(...at([box(0, y, 0.02, 0.5, 0.5, 0.08, C.WINDOW), box(-0.33, y, 0.05, 0.14, 0.52, 0.05, C.SHUTTER), box(0.33, y, 0.05, 0.14, 0.52, 0.05, C.SHUTTER), box(0, y - 0.07, 0.08, 0.66, 0.06, 0.12, C.TIMBER)], x, z, ry));
  };
  win(-0.75, 0.95, hd, 0);
  win(0.2, 0.95, -hd, Math.PI);
  win(hw, 0.95, 0.1, Math.PI / 2);
  if (o.jetty) {
    const uhd = hd + 0.11;
    win(-0.75, 2.3, uhd, 0);
    win(0.75, 2.3, uhd, 0);
    win(-0.4, 2.3, -uhd, Math.PI);
    win(-hw - 0.11, 2.3, 0, -Math.PI / 2);
  }
  // Roof, ridge along x.
  const ow = o.jetty ? 0.11 : 0;
  const rw = W + 2 * ow + 0.7;
  const rd = D + 2 * ow + 0.8;
  if (o.roof === 'thatch') {
    p.push(roof(0, top, 0, rw, 1.75, rd, C.THATCH), roof(0, top + 1.33, 0, rw + 0.04, 0.42, 0.8, C.THATCH_D), roof(0, top - 0.08, 0, rw + 0.08, 0.2, rd + 0.1, C.THATCH_D));
  } else {
    p.push(roof(0, top, 0, rw - 0.2, 1.6, rd - 0.15, C.TILE), roof(0, top + 1.3, 0, rw - 0.16, 0.3, 0.5, C.TILE_D), box(0, top - 0.06, 0, rw - 0.2, 0.08, rd - 0.15, C.TILE_D));
  }
  p.push(box(o.chimney, 1.2, -0.55, 0.5, top + 0.7, 0.5, C.WARM), box(o.chimney, top + 1.9, -0.55, 0.6, 0.12, 0.6, C.WARM_D));
  // Yard, inside the 4 × 4 footprint.
  if (o.yard === 'barrels') p.push(...barrel(-1.65, 1.62), ...barrel(-1.15, 1.7, 0.55), ...crate(1.62, 1.6, 0.45, 0.4));
  else if (o.yard === 'garden') {
    p.push(...fence(-1.85, -0.25, 1.85), ...at(fence(1.35, 1.85, 0), -1.85, 0, -Math.PI / 2));
    for (let i = 0; i < 4; i++) p.push(blob(-1.55 + i * 0.36, 0, 1.6, 0.3, 0.3 + r() * 0.12, 0.3, shade(0x5e8a3c, 0.85 + r() * 0.3)));
  } else {
    // Woodpile against the left end, end grain out, under a plank lean-to.
    for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) p.push(log(-hw - 0.27, row * 0.19, -0.6 + i * 0.19 + (row % 2) * 0.09, 0.095, 0.36, shade(C.LOG, 0.9 + r() * 0.25), 0, 6));
    p.push(box(-hw - 0.27, 0.62, 0, 0.5, 0.05, 1.6, C.TIMBER_L));
  }
  return { parts: p, lights: [[-0.75, 0.95, hd + 0.25], [0.55, 1.95, hd + 0.25]] };
}

function woodcutter(): Model {
  const r = rng(5);
  const p: Part[] = [];
  // Open shed: four posts, a plank back wall, a shingled roof.
  for (const x of [-1.3, 1.3]) for (const z of [-1.5, -0.2]) p.push(box(x, 0, z, 0.16, z < -1 ? 2.0 : 1.75, 0.16, C.TIMBER));
  p.push(box(0, 0, -1.55, 2.6, 1.9, 0.08, C.TIMBER_L), box(0, 1.7, -0.85, 2.8, 0.12, 1.5, C.TIMBER));
  p.push(roof(0, 1.82, -0.85, 3.1, 0.75, 2.0, 0x6a4a30), roof(0, 2.4, -0.85, 3.12, 0.17, 0.45, 0x4f3622));
  // Log stack under the shed.
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) p.push(log(0, row * 0.29, -1.25 + i * 0.3 + row * 0.15, 0.15, 2.3, shade(C.LOG, 0.9 + r() * 0.25), 0, 7));
  // Chopping block with an axe, split wood, a stump and a hand cart.
  p.push(cyl(0.85, 0, 0.9, 0.32, 0.5, C.LOG, 8), cyl(0.85, 0.5, 0.9, 0.3, 0.02, C.LOG_END, 8), box(0.92, 0.5, 0.86, 0.05, 0.6, 0.05, C.TIMBER_L), box(0.92, 0.5, 0.78, 0.04, 0.14, 0.16, C.IRON));
  for (let i = 0; i < 5; i++) p.push(box(0.2 + r() * 1.2, 0, 0.3 + r() * 0.5, 0.1, 0.08, 0.4, C.LOG_END, r() * 3));
  p.push(cyl(-1.55, 0, 1.55, 0.3, 0.35, C.LOG, 7), cyl(-1.55, 0.35, 1.55, 0.28, 0.02, C.LOG_END, 7));
  p.push(...cart(-0.55, 1.15, 0.2, 'logs', r));
  return { parts: p };
}

function cart(x: number, z: number, ry: number, load: 'logs' | 'stone', r: () => number): Part[] {
  const p: Part[] = [box(0, 0.38, 0, 1.2, 0.1, 0.8, C.TIMBER_L), box(0, 0.48, 0.38, 1.2, 0.22, 0.05, C.TIMBER), box(0, 0.48, -0.38, 1.2, 0.22, 0.05, C.TIMBER), box(-0.58, 0.48, 0, 0.05, 0.22, 0.8, C.TIMBER)];
  for (const z of [-0.45, 0.45]) p.push(log(0.1, 0, z, 0.33, 0.07, C.TIMBER, Math.PI / 2, 10));
  p.push(box(0.95, 0.4, 0.22, 0.75, 0.05, 0.05, C.TIMBER_L), box(0.95, 0.4, -0.22, 0.75, 0.05, 0.05, C.TIMBER_L));
  if (load === 'logs') for (let i = 0; i < 3; i++) p.push(log(0, 0.48, -0.22 + i * 0.22, 0.1, 1.1, shade(C.LOG, 0.95 + r() * 0.2), 0, 6));
  else for (let i = 0; i < 4; i++) p.push(box(-0.3 + (i % 2) * 0.55, 0.48 + Math.floor(i / 2) * 0.2, (i % 2 ? 0.15 : -0.15), 0.4, 0.22, 0.3, shade(C.CUT, 0.9 + r() * 0.15)));
  return at(p, x, z, ry);
}

function quarry(): Model {
  const r = rng(9);
  const p: Part[] = [box(0, 0, 0, 3.8, 0.04, 3.8, shade(C.SOIL, 1.05))];
  // Rock outcrop at the back with cut steps.
  p.push(blob(-0.9, 0, -1.15, 2.0, 1.9, 1.5, C.ROCK), blob(0.7, 0, -1.3, 1.7, 1.45, 1.2, C.ROCK_D), blob(1.5, 0, -0.5, 0.9, 0.8, 1.1, C.ROCK));
  p.push(box(-0.35, 0, -0.55, 1.1, 0.55, 0.7, C.CUT), box(-0.5, 0.55, -0.85, 0.9, 0.45, 0.5, shade(C.CUT, 0.92)));
  // Stacked cut blocks.
  for (let i = 0; i < 6; i++) {
    const row = i < 3 ? 0 : i < 5 ? 1 : 2;
    const k = i < 3 ? i : i < 5 ? i - 3 : 0;
    p.push(box(1.05 + k * 0.42 + row * 0.21 - 0.42, row * 0.32, 1.2, 0.4, 0.31, 0.5, shade(C.CUT, 0.88 + r() * 0.2)));
  }
  // A wooden crane with a hanging block.
  p.push(box(-1.55, 0, 0.4, 0.16, 2.6, 0.16, C.TIMBER), box(-1.0, 2.45, 0.4, 1.3, 0.12, 0.12, C.TIMBER), box(-1.5, 1.6, 0.4, 0.5, 0.08, 0.08, C.TIMBER_L));
  p.push(box(-0.45, 1.25, 0.4, 0.03, 1.2, 0.03, C.ROPE), box(-0.45, 0.9, 0.4, 0.4, 0.35, 0.35, C.CUT));
  p.push(...cart(0.6, 0.35, -0.3, 'stone', r));
  // Rubble and a pick.
  for (let i = 0; i < 6; i++) p.push(blob(-1.6 + r() * 3.2, 0, -0.1 + r() * 1.9, 0.18 + r() * 0.15, 0.12 + r() * 0.08, 0.18 + r() * 0.15, shade(C.ROCK, 0.85 + r() * 0.3)));
  p.push(box(-0.9, 0.02, 1.4, 0.06, 0.06, 0.8, C.TIMBER_L, 0.4), box(-0.75, 0.02, 1.75, 0.5, 0.05, 0.06, C.IRON, 0.4));
  return { parts: p };
}

export const MODELS = {
  keep: keep(),
  wallCore: wallCore(),
  wallArm: wallArm(),
  gate: gate(),
  tower: tower(),
  houseA: house({ seed: 1, roof: 'thatch', jetty: false, chimney: 1.0, yard: 'barrels' }),
  houseB: house({ seed: 2, roof: 'tile', jetty: true, chimney: -1.0, yard: 'garden' }),
  houseC: house({ seed: 3, roof: 'thatch', jetty: false, chimney: -0.9, yard: 'woodpile' }),
  woodcutter: woodcutter(),
  quarry: quarry(),
} satisfies Record<string, Model>;

export type ModelName = keyof typeof MODELS;
export const HOUSES: ModelName[] = ['houseA', 'houseB', 'houseC'];
