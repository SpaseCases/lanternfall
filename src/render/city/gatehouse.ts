// The stone gatehouse in a wall (7c; milestone 11: rebuilt) and its doors. The passage runs along z,
// 1.12 m wide and 2.75 m high, and the walls join on ±x; both road faces are the same. Four corner
// turrets on corbels stand over the wall walk, with the winding house of the portcullis between them.
// It breaks bit by bit as it is hit: chips and cracks, then stones off the top and a turret's roof,
// then rubble at its foot (never in the passage).

import type { Part } from '../props.ts';
import { at, box, C, cone, cyl, shade } from './kit.ts';
import { ashlar, centred, drumStones, loop, loopHole, merlons, onDrum, type Hole } from './masonry.ts';
import { chunks, ridgeCap } from './dressing.ts';
import { gableCover, pointCover } from './roofing.ts';
import { brace, gables } from './timber.ts';
import { wearAt } from './wearing.ts';

const HALF = 0.56; // half the passage
const HEAD = 2.75; // its height
const FACE = 0.8; // the wall faces at z ±FACE
const SPRING = HEAD - HALF; // where the arch starts
const TOP = 4.02; // the floor behind the parapet
const SLATE = shade(C.SLATE, 1.22);
/** The corner turrets: their middles and radius. */
const TUR = { x: 0.88, z: 0.7, r: 0.29 };

/** Where the lanterns hang (Model.lights). */
export const GATE_LAMPS: [number, number, number][] = [-1, 1].flatMap((z) => [-1, 1].map((x): [number, number, number] => [x * 0.84, 2.62, z * 1.0]));

/** Corner stones up a pier, long and short in turn, clear of the arch and the loops. */
function corner(s: number): Part[] {
  const p: Part[] = [];
  for (let k = 0; k < 8; k++) {
    const y = 0.74 + k * 0.3;
    const [a, b] = k % 2 ? [0.13, 0.46] : [0.24, 0.26];
    p.push(box(s * (1.0 - a / 2 + 0.042), y, FACE - b / 2 + 0.046, a, 0.26, b, shade(C.STONE_L, k % 3 ? 0.98 : 0.88)));
  }
  return p;
}

/** One road face, built facing +z. `k` tells the two apart where they break. */
function face(seed: number, k: number): Part[] {
  const p: Part[] = [];
  const holes: Hole[] = [[-0.86, 0.86, 1.98, 3.06], [-0.572, 0.572, 0, 2], ...[-1, 1].flatMap((s): Hole[] => [loopHole(s * 0.72, 1.15, 0.62), s < 0 ? [-1, -0.75, 0.7, 3.1] : [0.75, 1, 0.7, 3.1]]), [-0.26, 0.26, 3.1, 3.8]];
  p.push(...ashlar(seed, -0.985, 0.985, 0.74, 3.7, FACE, holes, 0.86, 0.3));
  // The arch: fill in the corners, then nine wedge stones, the keystone longer and prouder.
  for (const s of [-1, 1]) {
    p.push(...corner(s));
    p.push(box(s * 0.52, SPRING + 0.3, FACE - 0.07, 0.1, 0.27, 0.15, C.STONE), box(s * 0.42, SPRING + 0.43, FACE - 0.07, 0.12, 0.14, 0.144, C.STONE));
    p.push(box(s * (HALF + 0.13), SPRING - 0.13, FACE + 0.02, 0.3, 0.12, 0.13, C.STONE_L));
    p.push(...loop(s * 0.72, 1.15, FACE, 0.62, C.STONE_L));
    // A guard stone at the foot of the pier keeps cart wheels off it.
    p.push(cyl(s * 0.72, -0.05, 0.98, 0.14, 0.42, C.STONE_L, 7, 0.72));
    // A lantern on an iron bracket.
    const x = s * 0.84;
    p.push(box(x, 2.82, FACE + 0.12, 0.04, 0.04, 0.26, C.IRON), brace(x, 2.62, x, 2.84, FACE + 0.05, C.IRON, 0.03), cone(x, 2.7, FACE + 0.2, 0.12, 0.12, C.IRON, 4, Math.PI / 4));
    p.push(box(x, 2.54, FACE + 0.2, 0.12, 0.16, 0.12, C.LAMP), box(x, 2.5, FACE + 0.2, 0.16, 0.04, 0.16, C.IRON));
  }
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * Math.PI - Math.PI / 2;
    const key = i === 4;
    const len = key ? 0.36 : 0.26;
    const R = HALF + len / 2 - 0.02;
    p.push(centred({ s: 'box', x: Math.sin(a) * R, z: FACE + (key ? 0.02 : 0), w: 0.25, h: len, d: key ? 0.22 : 0.165 + (i % 2) * 0.03, c: shade(C.STONE_L, i % 2 ? 0.84 : 1.02), rz: -a }, SPRING + Math.cos(a) * R));
  }
  // A string course under the town's shield, which stands in a carved frame.
  for (const s of [-1, 1]) p.push(box(s * 0.44, 3.12, FACE + 0.02, 0.38, 0.09, 0.12, C.STONE_L));
  p.push(box(0, 3.12, FACE + 0.03, 0.48, 0.66, 0.1, C.STONE_L), box(0, 3.76, FACE + 0.05, 0.58, 0.08, 0.16, shade(C.STONE_L, 1.08)), { ...box(0, 3.17, FACE + 0.06, 0.4, 0.5, 0.09, C.BANNER), arms: 'shield' });
  // Corbels, and the merlons between the turrets: one of them comes down.
  for (const x of [-0.42, 0.42]) p.push(box(x, 3.66, FACE + 0.05, 0.13, 0.22, 0.14, C.STONE_D));
  const row = merlons(-0.25, 0.25, 2, TOP, FACE - 0.11, 0.3, 0.46, 0.28, C.STONE, C.STONE_L);
  p.push(...row.map((q) => (q.x * k > 0 ? { ...q, gone: wearAt(0.5 + (k > 0 ? 0 : 0.3)) } : q)));
  p.push(...chunks(410 + k, [[0.25 * k, FACE - 0.12, 0.3]], C.STONE, TOP - 0.02).map((q) => ({ ...q, worn: wearAt(0.5 + (k > 0 ? 0 : 0.3)) })));

  // Hit: chips knocked out of the face and cracks through it, the arch stones last.
  for (const [i, [x, y, w, h]] of ([[-0.66 * k, 0.86, 0.26, 0.2], [0.68 * k, 2.02, 0.22, 0.17], [0.42 * k, 3.36, 0.24, 0.2], [-0.5 * k, 3.4, 0.3, 0.14], [0.8 * k, 0.8, 0.18, 0.26]] as const).entries()) {
    const [worn, c] = [wearAt(0.04 + i * 0.09), shade(C.STONE_D, 0.78)];
    p.push({ ...box(x, y, FACE + 0.016, w, h, 0.05, c), worn }, { ...box(x + w * 0.24, y - h * 0.3, FACE + 0.014, w * 0.6, h * 1.5, 0.05, shade(c, 0.9)), worn });
  }
  for (const [i, line] of ([[[0.3, 3.08], [0.44, 3.3], [0.36, 3.5], [0.5, 3.68]], [[-0.66, 2.1], [-0.6, 2.42], [-0.74, 2.7], [-0.66, 3.05]]] as const).entries()) for (let j = 0; j + 1 < line.length; j++) {
    const [a, b] = [line[j]!, line[j + 1]!];
    p.push({ ...brace(a[0] * k, a[1], b[0] * k, b[1], FACE + 0.026 + i * 0.002, 0x37342f, 0.035), worn: wearAt(0.12 + i * 0.2 + j * 0.05) });
  }
  // What came down lies against the piers, clear of the way through.
  p.push(...chunks(430 + k * 7, [[0.84 * k, 1.12, 0.42], [0.98 * k, 0.94, 0.3], [0.72 * k, 1.28, 0.26], [-0.9 * k, 1.06, 0.34], [-0.72 * k, 1.2, 0.2], [0.98 * k, 1.34, 0.18]], shade(C.STONE, 1.04)).map((q, i) => ({ ...q, worn: wearAt(0.62 + i * 0.06) })));
  return p;
}

/** A corner turret on its corbel, a slit on each outer side, a slate cap with a gilt point. `falls`: the wear its roof comes off at. */
function turret(sx: number, sz: number, falls?: number): Part[] {
  const { x, z, r } = TUR;
  const n = 8, a = ((sx > 0 ? 1 : -1) * (sz > 0 ? 1 : 3) * Math.PI) / 4;
  const p: Part[] = [cyl(0, 3.14, 0, 0.12, 0.2, C.STONE_D, n, 1.6), cyl(0, 3.32, 0, 0.2, 0.2, shade(C.STONE_D, 1.12), n, 1.5), cyl(0, 3.52, 0, r + 0.05, 0.09, C.STONE_L, n)];
  p.push(cyl(0, 3.61, 0, r, 1.0, C.STONE, n), ...drumStones(201 + sx * 3 + sz * 7, 0, 0, r, n, 3.64, 4.6, 0.6, (f) => f === 0 || f === 7));
  for (const f of [0, 7]) p.push(...onDrum([box(0, 3.92, 0, 0.15, 0.46, 0.05, C.STONE_L), box(0, 3.97, 0.012, 0.07, 0.36, 0.05, C.WINDOW)], 0, 0, r, n, f));
  const cap: Part[] = [cyl(0, 4.61, 0, r + 0.07, 0.1, C.STONE_L, n), ...pointCover(4.7, r + 0.16, 0.92, n, SLATE, 220 + sx * 5 + sz * 11, { holes: 0 }), cyl(0, 5.55, 0, 0.022, 0.24, C.IRON, 4), { ...cone(0, 5.72, 0, 0.06, 0.2, C.GOLD, 5) }];
  if (falls === undefined) p.push(...cap);
  else {
    p.push(...cap.map((q) => ({ ...q, gone: falls })));
    // Its broken rim, and dark inside.
    p.push({ ...cyl(0, 4.6, 0, r * 0.72, 0.03, 0x24221f, n), worn: falls }, ...chunks(440 + sx + sz * 3, [[0.17, 0.08, 0.26], [-0.12, 0.16, 0.3], [-0.1, -0.17, 0.22]], C.STONE, 4.52).map((q) => ({ ...q, worn: falls })));
  }
  return at(p, sx * x, sz * z, a);
}

export function gatehouseParts(): Part[] {
  const p: Part[] = [];
  for (const s of [-1, 1]) {
    // A pier: a stepped foot that keeps the passage clear, a damp band, the body.
    p.push(box(s * (HALF + 0.235), 0, 0, 0.47, 0.42, 1.78, C.STONE_D), box(s * (HALF + 0.228), 0.42, 0, 0.456, 0.18, 1.68, shade(C.STONE_D, 1.1)), box(s * (HALF + 0.22), 0.6, 0, 0.44, 3.28, FACE * 2, C.STONE));
    p.push(box(s * (HALF + 0.22), 0.6, 0, 0.45, 0.1, FACE * 2 + 0.03, C.DAMP));
    // Its side: laid stone all the way up (a wall covers the lower part), a loop over the wall walk, one merlon.
    p.push(...at([...ashlar(171 + s, -0.5, 0.5, 0.74, 3.7, 1.0, [loopHole(0, 3.1, 0.46)], 0.84, 0.3), ...loop(0, 3.1, 1.0, 0.46, C.STONE_L), ...merlons(0, 0, 1, TOP, 0.88, 0.34, 0.46, 0.24, C.STONE, C.STONE_L), ...[-0.32, 0.32].map((x) => box(x, 3.66, 1.04, 0.13, 0.22, 0.14, C.STONE_D))], 0, 0, (s * Math.PI) / 2));
  }
  // The block over the passage with its beams, the course all round, boards behind the parapet.
  p.push(box(0, HEAD, 0, HALF * 2 + 0.02, 3.88 - HEAD, FACE * 2 - 0.006, C.STONE), box(0, 3.88, 0, 2.06, 0.14, FACE * 2 + 0.16, C.STONE_L), box(0, 4.0, 0, 1.94, 0.04, 1.1, C.STONE_D));
  // The portcullis, drawn up: its spikes show under the block.
  for (let i = 0; i < 5; i++) p.push(box(-0.44 + i * 0.22, 2.5, 0.42, 0.05, 0.35, 0.05, C.IRON), { ...cone(-0.44 + i * 0.22, 2.4, 0.42, 0.035, 0.1, C.IRON, 4), rx: Math.PI, y: 2.415 });
  p.push(box(0, 2.62, 0.42, 1.1, 0.06, 0.06, C.IRON));
  // The winding house over it, its ridge along the wall.
  p.push(box(0, TOP, 0, 0.72, 0.56, 0.6, C.STONE_L), ...[0, Math.PI].flatMap((a) => at(ashlar(231 + a, -0.35, 0.35, TOP + 0.03, TOP + 0.56, 0.3, [[-0.1, 0.1, TOP, TOP + 0.6]], 0.8, 0.25), 0, 0, a)), ...[1, -1].map((s) => box(0, TOP + 0.16, s * 0.29, 0.13, 0.3, 0.05, C.WINDOW)));
  p.push(...gableCover(TOP + 0.54, 0.9, 0.5, 0.78, SLATE, 0.04), ridgeCap(TOP + 1.12, 0, 0.94, shade(C.SLATE, 0.9), 0.24), ...gables(TOP + 0.55, 0, 0.9, 0.5, 0.78, C.STONE));
  p.push(...turret(1, 1, wearAt(0.55)), ...turret(-1, 1), ...turret(1, -1), ...turret(-1, -1, wearAt(0.9)));
  p.push(...face(181, 1), ...at(face(191, -1), 0, 0, Math.PI));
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
