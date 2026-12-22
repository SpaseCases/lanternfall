// Buildings pass: the stone gatehouse in a wall (7c) and its doors. The passage runs along z,
// 1.12 m wide and 2.75 m high, and the walls join on ±x; both road faces are the same.

import type { Part } from '../props.ts';
import { at, box, C, cone, shade } from './kit.ts';
import { ashlar, centred, loop, loopHole, merlons, type Hole } from './masonry.ts';

const HALF = 0.56; // half the passage
const HEAD = 2.75; // its height
const FACE = 0.8; // the wall faces at z ±FACE
const SPRING = HEAD - HALF; // where the arch starts

/** One road face, built facing +z. */
function face(seed: number): Part[] {
  const p: Part[] = [];
  const holes: Hole[] = [[-0.86, 0.86, 1.9, 3.18], [-0.572, 0.572, 0, 2], loopHole(-0.78, 1.15, 0.7), loopHole(0.78, 1.15, 0.7), [-0.24, 0.24, 3.1, 3.72]];
  p.push(...ashlar(seed, -0.985, 0.985, 0.72, 3.62, FACE, holes, 0.6, 0.36));
  // The arch: fill in the corners, then seven wedge stones, the keystone longer and prouder.
  for (const s of [-1, 1]) {
    p.push(box(s * 0.52, SPRING + 0.3, FACE - 0.07, 0.1, 0.27, 0.15, C.STONE), box(s * 0.42, SPRING + 0.43, FACE - 0.07, 0.12, 0.14, 0.144, C.STONE));
    p.push(box(s * (HALF + 0.13), SPRING - 0.13, FACE + 0.02, 0.3, 0.12, 0.13, C.STONE_L));
    p.push(...loop(s * 0.78, 1.15, FACE, 0.7, C.STONE_L));
  }
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * Math.PI - Math.PI / 2;
    const key = i === 3;
    const len = key ? 0.34 : 0.25;
    const R = HALF + len / 2 - 0.02;
    p.push(centred({ s: 'box', x: Math.sin(a) * R, z: FACE + (key ? 0.02 : 0), w: 0.31, h: len, d: key ? 0.2 : 0.165 + (i % 2) * 0.012, c: shade(C.STONE_L, i % 2 ? 0.88 : 1), rz: -a }, SPRING + Math.cos(a) * R));
  }
  // The town's shield over the keystone.
  p.push(box(0, 3.24, FACE + 0.03, 0.34, 0.38, 0.09, C.STONE_L), box(0, 3.27, FACE + 0.05, 0.26, 0.32, 0.08, C.BANNER), box(0, 3.29, FACE + 0.06, 0.06, 0.28, 0.08, C.GOLD), box(0, 3.45, FACE + 0.058, 0.2, 0.06, 0.08, C.GOLD));
  // Corbels under the parapet's course, and its merlons.
  for (let i = 0; i < 7; i++) p.push(box(-0.9 + i * 0.3, 3.7, FACE + 0.04, 0.13, 0.18, 0.12, C.STONE_D));
  p.push(...merlons(-0.8, 0.8, 4, 4.02, FACE - 0.11, 0.34, 0.52, 0.28, C.STONE, C.STONE_L));
  // A lantern on an iron bracket each side.
  for (const s of [-1, 1]) {
    const x = s * 0.78;
    p.push(box(x, 3.44, FACE + 0.1, 0.04, 0.04, 0.24, C.IRON), cone(x, 3.36, FACE + 0.15, 0.11, 0.1, C.IRON, 4, Math.PI / 4));
    p.push(box(x, 3.21, FACE + 0.15, 0.12, 0.16, 0.12, C.LAMP), box(x, 3.17, FACE + 0.15, 0.15, 0.04, 0.15, C.IRON));
  }
  return p;
}

export function gatehouseParts(): Part[] {
  const p: Part[] = [];
  for (const s of [-1, 1]) {
    // A pier: a stepped foot that keeps the passage clear, a damp band, the body.
    p.push(box(s * (HALF + 0.235), 0, 0, 0.47, 0.42, 1.78, C.STONE_D), box(s * (HALF + 0.228), 0.42, 0, 0.456, 0.18, 1.68, shade(C.STONE_D, 1.1)), box(s * (HALF + 0.22), 0.6, 0, 0.44, 3.28, FACE * 2, C.STONE));
    p.push(box(s * (HALF + 0.22), 0.6, 0, 0.45, 0.1, FACE * 2 + 0.03, C.DAMP));
    // 7m: blocks only above the wall that joins here.
    p.push(...at(ashlar(171 + s, -0.76, 0.76, 2.96, 3.68, 1.0, [], 0.55, 0.36), 0, 0, (s * Math.PI) / 2));
  }
  // The block over the passage, the course all round, the floor behind the parapet.
  p.push(box(0, HEAD, 0, HALF * 2 + 0.02, 3.88 - HEAD, FACE * 2 - 0.006, C.STONE), box(0, 3.88, 0, 2.06, 0.14, FACE * 2 + 0.16, C.STONE_L), box(0, 4.0, 0, 1.94, 0.04, 1.1, C.STONE_D));
  // The portcullis, drawn up: its spikes show under the block.
  for (let i = 0; i < 5; i++) p.push(box(-0.44 + i * 0.22, 2.5, 0.42, 0.05, 0.35, 0.05, C.IRON));
  p.push(box(0, 2.62, 0.42, 1.1, 0.06, 0.06, C.IRON));
  p.push(...face(181), ...at(face(191), 0, 0, Math.PI));
  return p;
}

/** The doors, shut across the passage or swung back along its sides. */
export function gatehouseDoorParts(open: boolean): Part[] {
  // One leaf, hung at x = 0 and reaching to x = w, +z its outer face.
  const w = 0.545;
  const leaf: Part[] = [box(w / 2, 0.02, 0, w, HEAD - 0.05, 0.08, C.DOOR)];
  for (let i = 1; i < 4; i++) leaf.push(box((i * w) / 4, 0.03, 0, 0.016, HEAD - 0.07, 0.086, shade(C.DOOR, 0.65)));
  for (const y of [0.5, 1.35, 2.1]) {
    leaf.push(box(w / 2 - 0.01, y, 0, w - 0.05, 0.08, 0.1, C.IRON));
    for (let i = 0; i < 4; i++) leaf.push(box(0.075 + i * 0.13, y + 0.022, 0.05, 0.035, 0.035, 0.02, shade(C.IRON, 1.4)));
  }
  leaf.push(box(w - 0.09, 1.1, 0.045, 0.06, 0.12, 0.03, C.IRON));
  const p: Part[] = [];
  for (const s of [-1, 1]) {
    const mine = leaf.map((q) => (s > 0 ? { ...q, x: -q.x } : q));
    p.push(...at(mine, s * (open ? 0.505 : 0.55), open ? -0.06 : -0.02, open ? -s * (Math.PI / 2) : 0));
  }
  return p;
}
