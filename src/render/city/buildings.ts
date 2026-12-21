// Every building model, code-built from parts (M3b). Each model sits on its footprint centred
// at the origin, front (door) toward +z. Walls are a centre post plus one arm per wall
// neighbour (src/render/townView.ts places them), so straight runs, corners and T-joins all
// meet. Props (barrels, carts, log and stone piles, fences, lantern posts) stay inside the
// footprint so units never walk through them.

import type { Part } from '../props.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, fence, lanternPost, log, rng, roof, shade, stones, thing } from './kit.ts';
import { keepParts } from './keep.ts';
import { gatehouseDoorParts, gatehouseParts } from './gatehouse.ts';
import { crag, orePile, stonePile } from './rocks.ts';
import { raiseScaffold, seatCamp, seatHall, seatManor } from './seats.ts';
import { brace, gables, ladder } from './timber.ts';
import { ashlar, centred, courseRoof, drumStones, loop, loopHole } from './masonry.ts';

export interface Model {
  parts: Part[];
  /** Night lights (glow sprites), local positions. */
  lights?: [number, number, number][];
}

// ---------- grim: keep, walls, gate, tower ----------

function keep(): Model {
  return { parts: keepParts(), lights: [[-1.35, 1.95, 2.87], [1.35, 1.95, 2.87]] };
}

const WALL_H = 2.7;
const WALL_T = 1.3;
/** Round 3: the wall walk's level; the parapets rise from here to WALL_H, the merlons above. */
const WALK_Y = 2.2;
const PARAPET_T = 0.26;

/** The base every wall piece shares: a stepped, battered plinth with a damp band. */
function plinth(cx: number, w: number, d: number): Part[] {
  return [
    box(cx, 0, 0, w, 0.32, d + 0.26, C.STONE_D),
    box(cx, 0.32, 0, w, 0.18, d + 0.12, shade(C.STONE_D, 1.08)),
    box(cx, 0.5, 0, w, 0.22, d + 0.04, C.MOSS),
  ];
}

/** Wall post at the tile centre (x, z within ±0.65; its plinth ±0.78). */
function wallCore(): Model {
  const h = WALK_Y - 0.5;
  const p: Part[] = [
    ...plinth(0, WALL_T + 0.02, WALL_T),
    box(0, 0.5, 0, WALL_T, h, WALL_T, C.STONE),
    box(0, WALK_Y - 0.02, 0, WALL_T - 2 * PARAPET_T, 0.04, WALL_T - 0.1, C.STONE_D), // wall walk
    box(0, WALK_Y - 0.28, 0, WALL_T + 0.02, 0.12, WALL_T + 0.12, C.STONE_L), // string course
  ];
  // Parapets on both faces (the merlons are the arms' share), blocks, and one arrow loop a face.
  for (const sz of [-1, 1]) {
    p.push(box(0, WALK_Y, sz * (WALL_T / 2 - PARAPET_T / 2), WALL_T, WALL_H - WALK_Y, PARAPET_T, C.STONE));
    p.push(box(0, WALL_H, sz * (WALL_T / 2 - PARAPET_T / 2), WALL_T, 0.05, PARAPET_T + 0.06, C.STONE_L));
    p.push(...at([...ashlar(21 + sz, -0.62, 0.62, 0.74, WALK_Y - 0.32, WALL_T / 2, [loopHole(0, 1.0, 0.62, true)]), ...loop(0, 1.0, WALL_T / 2, 0.62, C.STONE_L, true)], 0, 0, sz > 0 ? 0 : Math.PI));
  }
  // Blocks on the ends too (they show where the wall stops or turns).
  for (const sx of [-1, 1]) p.push(...at(ashlar(31 + sx, -0.62, 0.62, 0.74, WALK_Y - 0.32, WALL_T / 2), 0, 0, (sx * Math.PI) / 2));
  return { parts: p };
}

/**
 * Wall arm from the post (x = 0.65) to the tile edge (x = 1), plus its share of the
 * battlements: a merlon on each face at x = 0.5, so a straight run has one per metre.
 * Arm and post meet end to end (no overlapping faces, so nothing flickers).
 */
function wallArm(len = 1): Model {
  const x0 = WALL_T / 2;
  const x1 = len;
  const L = x1 - x0;
  const cx = x0 + L / 2;
  const mx = len === 1 ? 0.5 : x0 + L * 0.55; // the merlon's place along the arm
  const p: Part[] = [
    ...plinth(cx, L, WALL_T),
    box(cx, 0.5, 0, L, WALK_Y - 0.5, WALL_T, C.STONE),
    box(cx, WALK_Y - 0.02, 0, L, 0.04, WALL_T - 0.1, C.STONE_D),
    box(cx, WALK_Y - 0.28, 0, L, 0.12, WALL_T + 0.12, C.STONE_L),
  ];
  for (const sz of [-1, 1]) {
    const zf = sz * (WALL_T / 2 - PARAPET_T / 2);
    p.push(box(cx, WALK_Y, zf, L, WALL_H - WALK_Y, PARAPET_T, C.STONE), box(cx, WALL_H, zf, L, 0.05, PARAPET_T + 0.06, C.STONE_L));
    // The merlon: a capped block with an arrow slit, a corbel under the string course below it.
    p.push(box(mx, WALL_H + 0.05, zf, 0.5, 0.58, PARAPET_T + 0.02, C.STONE), box(mx, WALL_H + 0.63, zf, 0.56, 0.06, PARAPET_T + 0.1, C.STONE_L));
    p.push(box(mx, WALL_H + 0.16, sz * (WALL_T / 2 + 0.005), 0.08, 0.36, 0.02, C.WINDOW));
    p.push(box(x1 - 0.18, WALK_Y - 0.46, sz * (WALL_T / 2 + 0.06), 0.16, 0.18, 0.12, C.STONE_D));
    // The far face is the near one turned half round, so its blocks are laid on -x1..-x0 (7c: they sat on the wrong half before).
    p.push(...at(sz > 0 ? ashlar(41 + sz, x0, x1, 0.74, WALK_Y - 0.32, WALL_T / 2) : ashlar(41 + sz, -x1, -x0, 0.74, WALK_Y - 0.32, WALL_T / 2), 0, 0, sz > 0 ? 0 : Math.PI));
  }
  return { parts: p };
}

/**
 * A pier where a wall turns, ends or meets another (round 3): a broader, taller block with its
 * own crenellation, so corners and ends read as strong points rather than a bent slab.
 */
function wallPier(): Model {
  const r = rng(51);
  const S = 1.62;
  const top = WALL_H + 0.55;
  const p: Part[] = [box(0, 0, 0, S + 0.28, 0.4, S + 0.28, C.STONE_D), box(0, 0.4, 0, S + 0.12, 0.2, S + 0.12, shade(C.STONE_D, 1.08)), box(0, 0.6, 0, S, top - 0.6, S, C.STONE)];
  p.push(box(0, 0.6, 0, S + 0.04, 0.24, S + 0.04, C.MOSS), box(0, top - 0.3, 0, S + 0.14, 0.14, S + 0.14, C.STONE_L), box(0, top, 0, S - 0.4, 0.04, S - 0.4, C.STONE_D));
  for (let f = 0; f < 4; f++) {
    const ry = (f * Math.PI) / 2;
    p.push(...at([...ashlar(61 + f, -S / 2 + 0.03, S / 2 - 0.03, 0.9, top - 0.52, S / 2, [loopHole(0, 1.4, 0.7)]), ...loop(0, 1.4, S / 2, 0.7, C.STONE_L)], 0, 0, ry));
    // Two merlons a face, with corbels under the course, and a loop.
    for (const x of [-0.5, 0.5]) p.push(...at([box(x, top, S / 2 - 0.15, 0.48, 0.62, 0.3, C.STONE), box(x, top + 0.62, S / 2 - 0.15, 0.54, 0.06, 0.38, C.STONE_L), box(x, top - 0.5, S / 2 + 0.06, 0.18, 0.2, 0.12, C.STONE_D)], 0, 0, ry));
    p.push(...at([box((f % 2 ? 1 : -1) * (0.3 + r() * 0.2), 0.86, S / 2 + 0.022, 0.06, 0.4 + r() * 0.3, 0.05, shade(C.STONE_D, 0.85))], 0, 0, ry));
  }
  return { parts: p };
}

// ---------- 7c: the log palisade and the timber gate ----------

const LOG_R = 0.15;
const PALI_H = 2.5;

/** One upright pointed log at (x, z): an 8-sided trunk (half-turn symmetric, so two arms meeting on a tile edge draw it the same) and its point. */
function stake(x: number, z: number, h: number, c: number, r = LOG_R): Part[] {
  return [cyl(x, 0, z, r, h, c, 8, 0.94), cone(x, h, z, r * 0.94, 0.42, shade(c, 0.86), 8)];
}

const STAKE_TONES = [C.LOG, shade(C.LOG, 0.9), shade(C.LOG, 1.08), shade(C.LOG, 0.96)];

/** The palisade's centre post: one log a touch thicker than the rest. */
function palisadeCore(): Model {
  return { parts: [cyl(0, 0, 0, 0.32, 0.18, C.SOIL, 8), ...stake(0, 0, PALI_H + 0.1, STAKE_TONES[0]!, 0.17)] };
}

/**
 * A run of logs from the centre post toward +x, `len` long (1 to a tile edge, √2 to a corner):
 * logs every len / n, the last one on the edge itself (its neighbour's arm draws the same log
 * there, an 8-sided shape turned half round: the same faces, so nothing flickers), with a rail
 * pegged across each face and a bank of earth along the foot.
 */
function palisadeArm(len = 1): Model {
  const n = len === 1 ? 4 : 5;
  const step = len / n;
  const p: Part[] = [box(len / 2, 0, 0, len, 0.16, 0.6, C.SOIL)];
  for (let i = 1; i <= n; i++) {
    // The edge log's height can't depend on which side drew it: both draw index n.
    const h = PALI_H + [0.06, -0.1, 0.14, -0.04, 0.02][(i - 1) % 5]!;
    p.push(...stake(i * step, 0, h, STAKE_TONES[i % STAKE_TONES.length]!));
  }
  for (const sz of [-1, 1]) p.push(box(len / 2, 1.75, sz * (LOG_R + 0.03), len, 0.1, 0.06, C.TIMBER_L), box(len / 2, 0.55, sz * (LOG_R + 0.03), len, 0.1, 0.06, C.TIMBER_L));
  return { parts: p };
}

/** Where a palisade turns, ends or meets another: a big corner post with a lookout step. */
function palisadePier(): Model {
  const p: Part[] = [cyl(0, 0, 0, 0.5, 0.2, C.SOIL, 8), ...stake(0, 0, PALI_H + 0.7, shade(C.LOG, 0.92), 0.27)];
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) p.push(box(Math.cos(a) * 0.3, 1.7, -Math.sin(a) * 0.3, 0.16, 0.1, 0.16, C.TIMBER));
  return { parts: p };
}

/**
 * 7c round 2: one metre of straight stone wall, centred on x = 0 (x from -0.5 to 0.5), laid end
 * to end along a run and stretched a little to fit it exactly (`wallRuns.ts`), so a run of any
 * angle reads as one straight wall. `merlon`: its merlon on each face at x = 0 (left off beside
 * piers and towers, which have their own); `seed` varies the blocks so a run doesn't repeat.
 */
function wallSpan(seed: number, merlon = true): Model {
  const p: Part[] = [
    ...plinth(0, 1, WALL_T),
    box(0, 0.5, 0, 1, WALK_Y - 0.5, WALL_T, C.STONE),
    box(0, WALK_Y - 0.02, 0, 1, 0.04, WALL_T - 0.1, C.STONE_D),
    box(0, WALK_Y - 0.28, 0, 1, 0.12, WALL_T + 0.12, C.STONE_L),
  ];
  for (const sz of [-1, 1]) {
    const zf = sz * (WALL_T / 2 - PARAPET_T / 2);
    p.push(box(0, WALK_Y, zf, 1, WALL_H - WALK_Y, PARAPET_T, C.STONE), box(0, WALL_H, zf, 1, 0.05, PARAPET_T + 0.06, C.STONE_L));
    if (merlon) {
      p.push(box(0, WALL_H + 0.05, zf, 0.5, 0.58, PARAPET_T + 0.02, C.STONE), box(0, WALL_H + 0.63, zf, 0.56, 0.06, PARAPET_T + 0.1, C.STONE_L));
      p.push(box(0, WALL_H + 0.16, sz * (WALL_T / 2 + 0.005), 0.08, 0.36, 0.02, C.WINDOW));
      p.push(box(0, WALK_Y - 0.46, sz * (WALL_T / 2 + 0.06), 0.16, 0.18, 0.12, C.STONE_D));
    }
    p.push(...at(ashlar(seed * 2 + (sz > 0 ? 1 : 0), -0.5, 0.5, 0.74, WALK_Y - 0.32, WALL_T / 2), 0, 0, sz > 0 ? 0 : Math.PI));
  }
  return { parts: p };
}

/** 7c round 2: one metre of palisade centred on x = 0: four logs a quarter metre apart, the rails and the bank; laid end to end like `wallSpan`. */
function palisadeSpan(seed: number): Model {
  const p: Part[] = [box(0, 0, 0, 1, 0.16, 0.6, C.SOIL)];
  for (let i = 0; i < 4; i++) {
    const h = PALI_H + [0.06, -0.1, 0.14, -0.04, 0.02, -0.08, 0.1, 0][(i + seed * 4) % 8]!; // no two neighbours the same height
    p.push(...stake(-0.375 + i * 0.25, 0, h, STAKE_TONES[(i + seed) % STAKE_TONES.length]!));
  }
  for (const sz of [-1, 1]) p.push(box(0, 1.75, sz * (LOG_R + 0.03), 1, 0.1, 0.06, C.TIMBER_L), box(0, 0.55, sz * (LOG_R + 0.03), 1, 0.1, 0.06, C.TIMBER_L));
  return { parts: p };
}

/**
 * 7c round 3: the timber gate's frame. Two big gate posts on log footings with the wall's end
 * logs tight against them, a lintel log across with knee braces on both faces and a painted
 * shield (round 4 took the little gable roof off, as the owner asked), with a lantern hung on a
 * bracket from each post. Passage along z, walls join on ±x.
 */
function gateTimber(): Model {
  const POST = 0.82;
  const p: Part[] = [box(0, 0, 0, 2.0, 0.1, 1.4, shade(C.SOIL, 1.08))];
  for (const sx of [-1, 1]) {
    const x = sx * POST;
    // The post: a footing ring, the log, an end cap and two iron bands.
    p.push(cyl(x, 0, 0, 0.36, 0.22, C.SOIL, 8), cyl(x, 0, 0, 0.26, 3.05, shade(C.LOG, 0.9), 8, 0.92), cyl(x, 3.05, 0, 0.25, 0.05, C.LOG_END, 8));
    for (const y of [0.7, 2.2]) p.push(cyl(x, y, 0, 0.27, 0.07, C.IRON, 8));
    // A shorter log either side of it along the wall line, so the palisade runs into the post.
    p.push(...stake(sx * 1.02, 0, 2.65, STAKE_TONES[1]!, 0.14));
    // Knee braces from the post up to the lintel, on both faces.
    for (const z of [-0.2, 0.2]) p.push(brace(x - sx * 0.24, 2.25, sx * 0.3, 2.86, z, C.TIMBER, 0.11));
    // A lantern on an iron bracket, out on the road face of one post and the town face of the other.
    const lz = sx * 0.34;
    p.push(box(x - sx * 0.05, 2.28, lz * 0.75, 0.05, 0.05, 0.3, C.IRON), box(x - sx * 0.05, 1.98, lz + sx * 0.04, 0.14, 0.04, 0.14, C.IRON), box(x - sx * 0.05, 2.02, lz + sx * 0.04, 0.11, 0.16, 0.11, C.LAMP), cone(x - sx * 0.05, 2.18, lz + sx * 0.04, 0.1, 0.12, C.IRON, 4, Math.PI / 4));
  }
  // The lintel log (centred) and a plank under it on each face.
  p.push(log(0, 2.86, 0, 0.19, 2.25, C.LOG, 0, 8));
  for (const z of [-0.2, 0.2]) p.push(box(0, 2.76, z, 1.4, 0.1, 0.06, C.TIMBER));
  // A shield painted on the lintel, on both faces (round 4: no roof, as the owner asked).
  for (const sz of [-1, 1]) p.push(box(0, 2.74, sz * 0.21, 0.34, 0.42, 0.03, C.BANNER), box(0, 2.82, sz * 0.225, 0.07, 0.28, 0.02, C.GOLD), box(0, 2.93, sz * 0.225, 0.22, 0.06, 0.02, C.GOLD));
  return { parts: p, lights: [[-POST + 0.05, 2.12, -0.38], [POST - 0.05, 2.12, 0.38]] };
}

/**
 * One leaf of the timber gate: five pointed planks (taller toward the middle, so the shut pair
 * rises to a gentle peak like the palisade), two ledges and a Z brace behind, and iron strap
 * hinges and studs on the outer face. Hung at x = 0, reaching to x = w; +z is its outer face.
 */
function timberLeaf(w: number, sx: number): Part[] {
  const p: Part[] = [];
  const n = 5;
  const pw = w / n;
  for (let i = 0; i < n; i++) {
    const h = 2.42 + i * 0.05;
    const c = shade(C.TIMBER_L, 0.9 + ((i * 7 + (sx > 0 ? 3 : 0)) % 4) * 0.05);
    p.push(box((i + 0.5) * pw, 0.05, 0, pw - 0.015, h, 0.1, c), cone((i + 0.5) * pw, 0.05 + h, 0, pw * 0.5, 0.16, c, 4, Math.PI / 4));
  }
  // Ledges and the brace on the inner face.
  p.push(box(w / 2, 0.5, -0.08, w, 0.14, 0.06, C.TIMBER), box(w / 2, 1.95, -0.08, w, 0.14, 0.06, C.TIMBER), brace(0.06, 0.6, w - 0.06, 1.9, -0.08, C.TIMBER, 0.11));
  // Strap hinges from the hinge side, studs along them, and a ring pull near the middle.
  for (const y of [0.5, 1.95]) {
    p.push(box(w * 0.36, y + 0.02, 0.06, w * 0.72, 0.07, 0.025, C.IRON));
    for (let k = 1; k <= 3; k++) p.push(box(k * w * 0.2, y + 0.035, 0.075, 0.04, 0.04, 0.02, shade(C.IRON, 1.3)));
  }
  p.push(cyl(w - 0.08, 1.18, 0.075, 0.06, 0.02, C.IRON, 6));
  return p;
}

/** The timber gate's leaves, shut across the passage (barred) or swung back along it (the bar leant on a post). */
function gateLeaves(open: boolean): Model {
  const w = 0.56;
  const p: Part[] = [];
  for (const sx of [-1, 1]) {
    const hinge = sx * 0.56;
    // Shut: from the hinge toward the middle. Open: swung 90° inward, along the passage.
    // The right leaf is the left one mirrored (not turned), so both show their straps on the same face.
    const leaf = timberLeaf(w, sx).map((q) => (sx > 0 ? { ...q, x: -q.x, ry: -(q.ry ?? 0), rz: q.rz === undefined ? undefined : -q.rz } : q));
    p.push(...at(leaf, hinge, open ? -0.1 : 0, open ? -sx * (Math.PI / 2) : 0));
  }
  if (open) {
    // The bar, leant upright against the inner side of a post.
    p.push({ s: 'box', x: -0.62, y: 0, z: -0.42, w: 0.1, h: 1.6, d: 0.12, c: C.TIMBER, rx: 0.08 });
  } else {
    // The bar across the inner face, in an iron bracket on each leaf.
    p.push(box(0, 1.12, -0.2, 1.24, 0.12, 0.1, C.TIMBER));
    for (const sx of [-1, 1]) p.push(box(sx * 0.3, 1.08, -0.15, 0.06, 0.2, 0.06, C.IRON));
  }
  return { parts: p };
}

/** The stone gatehouse's doors, shut across the passage or swung open against the piers. */
const gatehouseDoors = (open: boolean): Model => ({ parts: gatehouseDoorParts(open) });

/** Gatehouse: passage along z, walls join on ±x (7c: the doors are their own models, open or shut). */
const gate = (): Model => ({ parts: gatehouseParts(), lights: [[-0.78, 3.3, 0.95], [0.78, 3.3, 0.95], [-0.78, 3.3, -0.95], [0.78, 3.3, -0.95]] });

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

/**
 * 7c round 3: a log watchtower, drawn where a tower stands among palisades: a plank-clad
 * blockhouse on four corner posts (the palisade runs into it), X braces above, a fighting
 * platform with a plank breastwork and gaps to shoot through, a ladder up one side, and a
 * shingled pyramid roof with a flag.
 */
function towerTimber(): Model {
  const H = 4.1; // platform floor
  const K = 0.8; // corner posts at ±K
  const p: Part[] = [cyl(0, 0, 0, 1.15, 0.2, C.SOIL, 8)];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) p.push(cyl(sx * K, 0, sz * K, 0.17, H + 1.15, shade(C.LOG, 0.9), 8, 0.92));
  // The blockhouse: plank cladding on four faces, a sill log and a log band at the top.
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const face: Part[] = [];
    for (let i = 0; i < 6; i++) face.push(box(-0.65 + i * 0.26, 0.15, K - 0.02, 0.25, 2.45 + (i % 2) * 0.06, 0.1, shade(C.LOG, 0.94 + (i % 3) * 0.05)));
    face.push(box(0, 2.55, K + 0.04, 1.7, 0.16, 0.1, C.TIMBER), box(0.35, 1.2, K + 0.04, 0.12, 0.42, 0.04, C.WINDOW));
    // X braces between the posts above it.
    face.push(brace(-K + 0.1, 2.7, K - 0.1, H - 0.08, K, C.TIMBER, 0.1), brace(K - 0.1, 2.7, -K + 0.1, H - 0.08, K, C.TIMBER, 0.1));
    p.push(...at(face, 0, 0, r));
  }
  // The platform: joists out past the posts, the floor, and a breastwork of planks with gaps.
  for (const z of [-0.95, 0, 0.95]) p.push(box(0, H - 0.16, z, 2.5, 0.18, 0.14, C.TIMBER));
  p.push(box(0, H, 0, 2.4, 0.12, 2.4, C.TIMBER_L));
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const side: Part[] = [];
    for (let i = 0; i < 5; i++) side.push(box(-0.96 + i * 0.48, H + 0.12, 1.15, 0.3, i % 2 ? 0.72 : 1.0, 0.08, shade(C.TIMBER_L, 0.92 + (i % 2) * 0.08)));
    side.push(box(0, H + 0.62, 1.17, 2.4, 0.08, 0.06, C.TIMBER));
    p.push(...at(side, 0, 0, r));
  }
  // A ladder up the -z side.
  for (const sx of [-1, 1]) p.push(box(sx * 0.2, 0, -K - 0.22, 0.07, H + 0.3, 0.07, C.TIMBER_L));
  for (let y = 0.35; y < H; y += 0.38) p.push(box(0, y, -K - 0.22, 0.4, 0.05, 0.05, C.TIMBER));
  // The roof on its posts, and the flag.
  p.push(cone(0, H + 1.15, 0, 1.75, 1.25, shade(C.TIMBER_L, 0.8), 4, Math.PI / 4), cyl(0, H + 2.3, 0, 0.035, 0.75, C.IRON, 4), box(0.2, H + 2.7, 0, 0.36, 0.22, 0.03, C.BANNER));
  return { parts: p, lights: [[0, H + 0.9, 0]] };
}

/**
 * 7c round 3: a free-standing archer tower, built like a fire lookout: four tall splayed log legs
 * on stone pads, X braces in three bays, a stair of ladders, a catwalk with a rail all round, and
 * a cab open on every side above a plank sill, under a hipped shingle roof.
 */
function towerLookout(): Model {
  const TOP = 5.4; // the catwalk floor
  const FOOT = 0.88; // legs at ±FOOT on the ground ...
  const HEAD = 0.58; // ... leaning in to ±HEAD at the top
  const p: Part[] = [];
  const lean = Math.atan2(FOOT - HEAD, TOP);
  const off = (y: number): number => FOOT - (FOOT - HEAD) * (y / TOP);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    p.push(box(sx * FOOT, 0, sz * FOOT, 0.42, 0.24, 0.42, C.STONE_D));
    const m = off(TOP / 2);
    // A leg leaning in on both axes, centred on its midpoint.
    p.push({ s: 'cyl', x: sx * m, y: 0.2, z: sz * m, w: 0.24, h: TOP - 0.2, d: 0.24, c: shade(C.LOG, 0.9), n: 7, t: 0.85, rx: -sz * lean, rz: sx * lean });
  }
  // Girts and X braces in three bays, on all four faces.
  const bays = [0.4, 2.1, 3.8, TOP - 0.1];
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const face: Part[] = [];
    for (let i = 0; i < bays.length; i++) {
      const y = bays[i]!;
      face.push(box(0, y, off(y) + 0.02, off(y) * 2 + 0.1, 0.12, 0.1, C.TIMBER));
      if (i === 0) continue;
      const y0 = bays[i - 1]! + 0.12;
      const z = (off(y) + off(y0)) / 2 + 0.06;
      face.push(brace(-off(y0) + 0.05, y0, off(y) - 0.05, y - 0.02, z, C.TIMBER_L, 0.08), brace(off(y0) - 0.05, y0, -off(y) + 0.05, y - 0.02, z + 0.04, C.TIMBER_L, 0.08));
    }
    p.push(...at(face, 0, 0, r));
  }
  // A stair of ladders up the -z face, with landings.
  for (let k = 0; k < 3; k++) {
    const y0 = k * 1.8;
    const zl = -off(y0 + 0.9) - 0.3;
    const xl = k % 2 ? 0.25 : -0.25;
    for (const dx of [-0.17, 0.17]) p.push(box(xl + dx, y0, zl, 0.06, 1.9, 0.06, C.TIMBER_L));
    for (let y = y0 + 0.3; y < y0 + 1.7; y += 0.36) p.push(box(xl, y, zl, 0.34, 0.05, 0.05, C.TIMBER));
    if (k > 0) p.push(box(0, y0 - 0.06, zl + 0.02, 0.9, 0.08, 0.42, C.TIMBER_L));
  }
  // The catwalk and its rail.
  p.push(box(0, TOP, 0, 2.3, 0.12, 2.3, C.TIMBER_L));
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const side: Part[] = [box(0, TOP + 0.85, 1.12, 2.3, 0.07, 0.07, C.TIMBER), box(0, TOP + 0.45, 1.12, 2.3, 0.05, 0.05, C.TIMBER)];
    for (const x of [-1.1, -0.37, 0.37, 1.1]) side.push(box(x, TOP + 0.1, 1.12, 0.07, 0.8, 0.07, C.TIMBER));
    // The cab wall: a plank sill, open shutters above it, corner posts.
    side.push(box(0, TOP + 0.1, 0.72, 1.44, 0.72, 0.08, shade(C.LOG, 1.02)), box(0, TOP + 0.82, 0.74, 1.48, 0.08, 0.1, C.TIMBER));
    side.push(box(0, TOP + 1.65, 0.72, 1.44, 0.2, 0.08, shade(C.LOG, 1.02)));
    for (const x of [-0.72, 0, 0.72]) side.push(box(x, TOP + 0.1, 0.72, 0.1, 1.75, 0.1, C.TIMBER));
    p.push(...at(side, 0, 0, r));
  }
  // A hipped shingle roof with a deep eave, a finial and a flag.
  p.push(box(0, TOP + 1.85, 0, 1.9, 0.08, 1.9, C.TIMBER));
  p.push(cone(0, TOP + 1.93, 0, 1.85, 1.1, shade(C.TIMBER_L, 0.78), 4, Math.PI / 4));
  p.push(cyl(0, TOP + 3.0, 0, 0.035, 0.75, C.IRON, 4), box(0.2, TOP + 3.4, 0, 0.36, 0.22, 0.03, C.BANNER));
  return { parts: p, lights: [[0, TOP + 1.2, 0]] };
}

/**
 * 7c round 4: the tower in a stone wall (owner's reference: a square tower over the wall). A
 * square stone body on a battered plinth, cross-shaped arrow loops on every face, and a fighting
 * top that overhangs on a ring of corbels with dark gaps between them (machicolations), crowned by
 * a parapet with merlons; the archers' floor, a hatch and a flag. Walls run into its sides.
 */
function towerWall(): Model {
  const S = 2.31; // the body, square
  const TOP = 5.6; // the fighting floor
  const OUT = 0.3; // how far the top overhangs
  const p: Part[] = [box(0, 0, 0, S + 0.34, 0.36, S + 0.34, C.STONE_D), box(0, 0.36, 0, S + 0.16, 0.22, S + 0.16, shade(C.STONE_D, 1.08)), box(0, 0.58, 0, S, TOP - 0.58, S, C.STONE)];
  p.push(box(0, 0.58, 0, S + 0.04, 0.24, S + 0.04, C.MOSS));
  // The floor up top and a hatch in it.
  p.push(box(0, TOP - 0.06, 0, S + OUT * 2 - 0.1, 0.12, S + OUT * 2 - 0.1, C.STONE_D), box(0.5, TOP + 0.06, -0.5, 0.5, 0.03, 0.5, C.TIMBER));
  const n = 6;
  for (let f = 0; f < 4; f++) {
    const ry = (f * Math.PI) / 2;
    const loops = [[f % 2 ? 0.3 : -0.3, 1.9], [f % 2 ? -0.25 : 0.25, 3.7]] as const;
    const face: Part[] = ashlar(141 + f, -S / 2 + 0.06, S / 2 - 0.06, 0.95, TOP - 0.7, S / 2, loops.map(([x, y]) => loopHole(x, y, 0.8, true)));
    // Cross loops, one above the other (offset so neighbouring faces don't line up).
    for (const [x, y] of loops) face.push(...loop(x, y, S / 2, 0.8, C.STONE_L, true));
    // The corbels, with a dark arch between each pair, under a string course.
    for (let i = 0; i <= n; i++) {
      const x = -S / 2 - OUT + 0.08 + (i * (S + OUT * 2 - 0.16)) / n;
      face.push(box(x, TOP - 0.62, S / 2 + OUT / 2, 0.16, 0.22, OUT, C.STONE_D), box(x, TOP - 0.4, S / 2 + OUT / 2, 0.18, 0.34, OUT, C.STONE));
      if (i < n) {
        const mx = x + (S + OUT * 2 - 0.16) / n / 2;
        face.push(box(mx, TOP - 0.62, S / 2 + 0.02, 0.22, 0.42, 0.04, C.WINDOW), cone(mx, TOP - 0.24, S / 2 + 0.02, 0.13, 0.16, C.WINDOW, 4, Math.PI / 4));
      }
    }
    // The parapet on the corbels, a string course, and merlons with crenels between.
    const W = S + OUT * 2;
    face.push(box(0, TOP - 0.06, S / 2 + OUT - 0.14, W, 0.6, 0.28, C.STONE), box(0, TOP - 0.1, S / 2 + OUT - 0.12, W + 0.04, 0.08, 0.34, C.STONE_L));
    face.push(box(0, TOP + 0.54, S / 2 + OUT - 0.14, W, 0.06, 0.32, C.STONE_L));
    for (let i = 0; i < 4; i++) {
      const x = -W / 2 + 0.3 + (i * (W - 0.6)) / 3;
      face.push(box(x, TOP + 0.6, S / 2 + OUT - 0.14, 0.5, 0.6, 0.28, C.STONE), box(x, TOP + 1.2, S / 2 + OUT - 0.14, 0.56, 0.06, 0.34, C.STONE_L));
    }
    // A damp streak down the face.
    face.push(box((f % 2 ? 1 : -1) * (0.7 + f * 0.05), 0.84, S / 2 + 0.022, 0.07, 0.7 + f * 0.12, 0.05, shade(C.STONE_D, 0.85)));
    p.push(...at(face, 0, 0, ry));
  }
  p.push(cyl(-0.7, TOP, 0.7, 0.04, 1.9, C.IRON, 4), box(-0.48, TOP + 1.5, 0.7, 0.44, 0.3, 0.03, C.BANNER));
  return { parts: p, lights: [[0, TOP + 0.9, 0]] };
}

// ---------- cozy: houses, woodcutter, quarry ----------

interface HouseOpts {
  seed: number;
  roof: 'thatch' | 'tile';
  jetty: boolean;
  chimney: number;
  yard: 'barrels' | 'garden' | 'woodpile';
  /** Round 3: the plaster's limewash (cream, white, ochre, pink) and the frame's timber. */
  plaster: number;
  timber: number;
  /** A lean-to on the back, a pentice over the door, or a dormer on the front slope. */
  extra: 'outshot' | 'pentice' | 'dormer' | 'none';
  flowers: boolean;
}

/**
 * A half-timbered cottage (round 3): a stone plinth, close timber framing proud of a limewashed
 * infill with sole plate, mid rail and braces, a coursed roof (layered thatch or tile courses)
 * with plastered gables, a stone chimney with a pot, a planked door in a frame, glazed
 * windows with mullions, shutters and sills, and one extra per house.
 */
function house(o: HouseOpts): Model {
  const r = rng(o.seed);
  const W = 3.1;
  const D = 2.5;
  const BASE = 0.45;
  const top = o.jetty ? 3.05 : 2.4;
  const T = o.timber;
  const stone = shade(C.WARM, 1.02);
  const p: Part[] = [box(0, 0, 0, W + 0.18, BASE, D + 0.18, stone), box(0, BASE - 0.05, 0, W + 0.24, 0.06, D + 0.24, shade(stone, 1.12))];
  for (const ry of [0, Math.PI]) p.push(...at(stones(r, -W / 2, W / 2, 0.04, BASE - 0.12, (D + 0.18) / 2, stone, 5), 0, 0, ry));
  for (const ry of [Math.PI / 2, -Math.PI / 2]) p.push(...at(stones(r, -D / 2, D / 2, 0.04, BASE - 0.12, (W + 0.18) / 2, stone, 3), 0, 0, ry));
  /** One storey: plaster with its frame proud of it, on all four faces. */
  const storey = (y0: number, y1: number, w: number, d: number, upper: boolean): void => {
    const h = y1 - y0;
    const rail = y0 + Math.min(0.92, h * 0.47);
    p.push(box(0, y0 + 0.02, 0, w, h - 0.04, d, o.plaster)); // 7b: off the frame's end faces
    p.push(box(0, y0, 0, w + 0.06, 0.14, d + 0.06, T)); // sole plate
    p.push(box(0, y1 - 0.13, 0, w + 0.07, 0.14, d + 0.07, T)); // wall plate
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(sx * (w / 2 - 0.05), y0, sz * (d / 2 - 0.05), 0.17, h, 0.17, T));
    // Front and back (z faces): mid rail, two studs, and braces in the upper panels.
    for (const sz of [-1, 1]) {
      const z = sz * (d / 2 + 0.015);
      p.push(box(0, rail, z, w - 0.02, 0.1, 0.05, T)); // ends inside the corner posts
      for (const x of [-0.22, 1.05]) p.push(box(sz * x, y0, z, 0.11, h, 0.05, T));
      for (const sx of [-1, 1]) p.push(brace(sx * (w / 2 - 0.12), rail + 0.08, sx * (w / 2 - 0.58), y1 - 0.12, z, T));
      if (upper) p.push(brace(-0.2, rail + 0.08, 0.3, y1 - 0.12, z, T), brace(0.8, rail + 0.08, 0.3, y1 - 0.12, z, T));
    }
    // Ends (x faces): a centre post, the rail, and a St Andrew's cross in the plain end's lower panel.
    for (const sx of [-1, 1]) {
      const parts: Part[] = [box(0, rail, 0, d - 0.02, 0.1, 0.05, T), box(0, y0, 0, 0.11, h, 0.05, T)];
      if (sx < 0 || upper) parts.push(brace(-d / 2 + 0.12, y0 + 0.12, -0.08, rail, 0, T), brace(d / 2 - 0.12, y0 + 0.12, 0.08, rail, 0, T));
      parts.push(brace(-d / 2 + 0.12, rail + 0.08, -0.1, y1 - 0.12, 0, T), brace(d / 2 - 0.12, rail + 0.08, 0.1, y1 - 0.12, 0, T));
      p.push(...at(parts.map((q) => ({ ...q, z: q.z + w / 2 + 0.015 })), 0, 0, (sx * Math.PI) / 2));
    }
  };
  if (o.jetty) {
    storey(BASE, 1.7, W, D, false);
    // The jetty: joist ends showing under the overhanging upper floor.
    p.push(box(0, 1.7, 0, W + 0.28, 0.14, D + 0.28, T));
    for (let i = 0; i < 6; i++) p.push(box(-1.3 + i * 0.52, 1.6, D / 2 + 0.08, 0.1, 0.1, 0.18, T), box(-1.3 + i * 0.52, 1.6, -D / 2 - 0.08, 0.1, 0.1, 0.18, T));
    storey(1.84, top, W + 0.22, D + 0.22, true);
  } else {
    storey(BASE, top, W, D, false);
  }
  const hw = W / 2;
  const hd = D / 2;
  // Door: a planked leaf in a frame with a lintel, iron hinges, and a worn step.
  p.push({ ...box(0.55, BASE + 0.03, hd + 0.01, 0.76, 1.37, 0.1, C.DOOR), door: true });
  for (const x of [0.37, 0.55, 0.73]) p.push(box(x, BASE + 0.04, hd + 0.065, 0.02, 1.3, 0.01, shade(C.DOOR, 0.7)));
  for (const y of [0.75, 1.5]) p.push(box(0.5, y, hd + 0.07, 0.5, 0.05, 0.01, C.IRON));
  for (const x of [0.12, 0.98]) p.push(box(x, BASE, hd + 0.03, 0.12, 1.5, 0.08, T));
  p.push(box(0.55, BASE + 1.48, hd + 0.03, 1.0, 0.13, 0.1, T), box(0.55, 0, hd + 0.3, 0.95, 0.2, 0.42, shade(stone, 1.08)), box(0.55, 0, hd + 0.62, 0.7, 0.1, 0.25, shade(stone, 0.95)));
  /** A window: dark glazing with a mullion and transom, shutters, a sill, maybe a flower box. */
  const win = (x: number, y: number, z: number, ry: number, flowers = false): void => {
    const q: Part[] = [
      box(0, y - 0.26, 0.02, 0.58, 0.56, 0.06, T),
      box(0, y - 0.22, 0.04, 0.48, 0.48, 0.04, C.WINDOW),
      box(0, y - 0.22, 0.07, 0.04, 0.48, 0.02, T),
      box(0, y - 0.01, 0.07, 0.48, 0.035, 0.02, T),
      box(-0.36, y - 0.25, 0.06, 0.15, 0.52, 0.04, C.SHUTTER),
      box(0.36, y - 0.25, 0.06, 0.15, 0.52, 0.04, C.SHUTTER),
      box(0, y - 0.31, 0.09, 0.7, 0.06, 0.14, T),
    ];
    if (flowers) {
      q.push(box(0, y - 0.47, 0.14, 0.56, 0.15, 0.16, shade(C.TIMBER_L, 1.1)));
      for (let i = 0; i < 4; i++) q.push(blob(-0.2 + i * 0.13, y - 0.33, 0.14, 0.15, 0.13, 0.13, [0xc8473c, 0xe2c04a, 0xd7d0e6, 0x5f8a3c][i]!));
    }
    p.push(...at(q, x, z, ry));
  };
  win(-0.75, 1.21, hd, 0, o.flowers);
  win(o.extra === 'outshot' ? 1.07 : 0.2, 1.21, -hd, Math.PI); // beside the lean-to, not behind it
  win(hw, 1.21, 0.1, Math.PI / 2);
  if (o.jetty) {
    const uhd = hd + 0.11;
    win(-0.75, 2.62, uhd, 0, o.flowers);
    win(0.75, 2.62, uhd, 0);
    win(-0.4, 2.62, -uhd, Math.PI);
    win(-hw - 0.11, 2.62, 0, -Math.PI / 2);
  }
  // Roof, ridge along x: courses as stepped layers (each a hair proud of the one above), so the
  // slopes read as thatch bundles or rows of tiles; plastered gables under the verges.
  const ow = o.jetty ? 0.11 : 0;
  const rw = W + 2 * ow + 0.34;
  const rd = D + 2 * ow + 0.85;
  const thatch = o.roof === 'thatch';
  const rh = thatch ? 1.8 : 1.6;
  const n = thatch ? 3 : 6;
  const step = thatch ? 0.09 : 0.04;
  const c0 = thatch ? C.THATCH : C.TILE;
  // 7b: every course's slope works out to the same plane (the step only widens it), so they
  // flickered against each other. Each course sits LIFT higher than the one below it, so the
  // upper ones lie on top and their lower edges show as steps; the ridge rises with them.
  const LIFT = thatch ? 0.035 : 0.015;
  const ridgeUp = (n - 1) * LIFT;
  for (let k = 0; k < n; k++) {
    const f = k / n;
    p.push(roof(0, top - 0.04 + f * rh + k * LIFT, 0, rw + (thatch ? 0.06 : 0) + k * 0.03, rh * (1 - f) + step * (rh / rd) * 2, rd * (1 - f) + step * 2, shade(c0, k % 2 ? 0.92 : 1.0 + r() * 0.04)));
  }
  if (thatch) p.push(roof(0, top + rh - 0.42 + ridgeUp, 0, rw + 0.1, 0.5, 0.9, C.THATCH_D), roof(0, top - 0.1, 0, rw + 0.1, 0.22, rd + 0.16, C.THATCH_D));
  else p.push(roof(0, top + rh - 0.24 + ridgeUp, 0, rw + 0.04, 0.32, 0.44, C.TILE_D), box(0, top - 0.11, 0, rw - 0.02, 0.08, rd, C.TILE_D));
  for (const sx of [-1, 1]) {
    // The gable: plaster set in under the verge, with a king post, collar and two braces.
    const gx = sx * (rw / 2 + (thatch ? 0.05 : 0.02));
    const gh = rh * 0.74;
    const gd = rd * 0.74;
    p.push(roof(gx, top - 0.02, 0, 0.03, gh, gd, o.plaster));
    const g: Part[] = [box(0, top, 0, 0.1, gh - 0.14, 0.04, T), box(0, top + gh * 0.36, 0, gd * 0.62, 0.09, 0.04, T), brace(-gd * 0.42, top + 0.04, -0.06, top + gh * 0.34, 0, T), brace(gd * 0.42, top + 0.04, 0.06, top + gh * 0.34, 0, T)];
    p.push(...at(g.map((q) => ({ ...q, z: q.z + Math.abs(gx) + 0.03 })), 0, 0, (sx * Math.PI) / 2));
  }
  // Stone chimney with a cap and a pot, through the back slope.
  const ch = shade(C.WARM, 0.96);
  p.push(box(o.chimney, 1.1, -0.55, 0.52, top + 1.2, 0.52, ch), box(o.chimney, top + 2.28, -0.55, 0.64, 0.12, 0.64, shade(ch, 1.12)), cyl(o.chimney + 0.08, top + 2.4, -0.55, 0.09, 0.26, C.TILE_D, 6));
  // The house's extra.
  if (o.extra === 'outshot') {
    // A lean-to along the back on the house's own stone base, its roof a single slope from
    // under the eaves; the plaster is carried up under the slope (a gable half inside the wall).
    const deep = 0.62;
    const up = deep * Math.tan(0.6);
    p.push(box(-0.35, 0, -hd - deep / 2, 1.96, BASE, deep + 0.06, stone));
    p.push(box(-0.35, BASE, -hd - deep / 2, 1.9, 1.0, deep, o.plaster), roof(-0.35, BASE + 1.0, -hd, 1.9, up, deep * 2, o.plaster));
    p.push(box(-0.35, BASE + 0.01, -hd - deep / 2, 1.94, 0.12, deep + 0.04, T));
    for (const x of [-1.24, 0.54]) p.push(box(x, BASE, -hd - deep + 0.03, 0.13, 0.98, 0.13, T));
    p.push(centred({ s: 'box', x: -0.35, z: -hd - 0.35, w: 2.1, h: 0.08, d: 0.88, c: thatch ? C.THATCH_D : C.TILE, rx: -0.6 }, BASE + 1.0 + (deep - 0.35) * Math.tan(0.6) + 0.055));
  } else if (o.extra === 'pentice') {
    // A little roof over the door on two brackets: sloping down and out from the wall.
    // (A tilted part is centred at y + w/2, hence the w/2 taken off its y.)
    p.push({ s: 'box', x: 0.55, y: BASE + 1.55 - 0.6, z: hd + 0.3, w: 1.2, h: 0.07, d: 0.62, c: thatch ? C.THATCH_D : C.TILE, rx: 0.5 } as Part);
    p.push({ s: 'box', x: 0.55, y: BASE + 1.66, z: hd + 0.04, w: 1.3, h: 0.08, d: 0.1, c: T } as Part);
    for (const x of [0.05, 1.05]) p.push({ s: 'box', x, y: BASE + 1.36 - 0.04, z: hd + 0.2, w: 0.08, h: 0.08, d: 0.46, c: T, rx: -0.75 } as Part);
  } else if (o.extra === 'dormer') {
    // A dormer on the front slope with its own little gable.
    const dz = rd / 2 * 0.42;
    const dy = top + rh * 0.4;
    p.push(box(-0.7, dy - 0.3, dz, 0.9, 0.85, 0.7, o.plaster), box(-0.7, dy - 0.31, dz + 0.36, 0.96, 0.87, 0.06, T));
    p.push(box(-0.7, dy - 0.05, dz + 0.4, 0.44, 0.44, 0.04, C.WINDOW), box(-0.7, dy - 0.04, dz + 0.42, 0.04, 0.42, 0.02, T));
    p.push(roof(-0.7, dy + 0.55, dz - 0.05, 1.18, 0.55, 1.05, C.TILE, Math.PI / 2));
  }
  // Yard, inside the 4 × 4 footprint.
  if (o.yard === 'barrels') p.push(...barrel(-1.65, 1.62), ...barrel(-1.15, 1.7, 0.55), ...crate(1.7, 1.7, 0.45, 0.2));
  else if (o.yard === 'garden') {
    p.push(...fence(-1.85, -0.25, 1.85), ...at(fence(1.35, 1.85, 0), -1.85, 0, -Math.PI / 2));
    for (let i = 0; i < 4; i++) p.push(blob(-1.55 + i * 0.36, -0.04, 1.6, 0.3, 0.3 + r() * 0.12, 0.3, shade(0x5e8a3c, 0.85 + r() * 0.3)));
  } else {
    // Woodpile against the left end, end grain out, under a plank lean-to.
    for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) p.push(log(-hw - 0.255, row * 0.19, -0.6 + i * 0.19 + (row % 2) * 0.09, 0.095, 0.36, shade(C.LOG, 0.9 + r() * 0.25), 0, 6));
    p.push(box(-hw - 0.225, 0.62, 0, 0.44, 0.05, 1.6, C.TIMBER_L));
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
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) p.push(log(0, row * 0.235, -1.25 + i * 0.28 + row * 0.14, 0.15, 2.3 - ((i + row * 2) % 3) * 0.05, shade(C.LOG, 0.9 + r() * 0.25), 0, 7));
  // Chopping block with an axe, split wood, a stump and a hand cart.
  p.push(cyl(0.85, 0, 0.9, 0.32, 0.5, C.LOG, 8), cyl(0.85, 0.5, 0.9, 0.3, 0.02, C.LOG_END, 8), box(0.92, 0.5, 0.86, 0.05, 0.6, 0.05, C.TIMBER_L), box(0.92, 0.5, 0.78, 0.04, 0.14, 0.16, C.IRON));
  for (let i = 0; i < 5; i++) p.push(box(0.2 + r() * 1.2, 0, 0.3 + r() * 0.5, 0.1, 0.08, 0.4, C.LOG_END, r() * 3));
  p.push(cyl(-1.55, 0, 1.55, 0.3, 0.35, C.LOG, 7), cyl(-1.55, 0.35, 1.55, 0.28, 0.02, C.LOG_END, 7));
  p.push(...cart(-0.55, 1.15, 0.2, 'logs', r));
  return { parts: p };
}

/**
 * 6e: the forester's lodge (2x2): a small log cabin with a shingled roof and a stone chimney at
 * the back, and in front a fenced nursery bed of saplings in rows, a spade, a watering can and
 * a sack of seed.
 */
function forester(): Model {
  const r = rng(61);
  const p: Part[] = [];
  const w = 2.7;
  const d = 2.0;
  const cz = -0.75;
  // Log walls: courses along x on the long faces, along z on the ends, corners crossing.
  p.push(box(0, 0, cz, w + 0.2, 0.18, d + 0.2, C.STONE_D));
  for (let k = 0; k < 6; k++) {
    const y = 0.18 + k * 0.27;
    for (const sz of [-1, 1]) p.push(log(0, y, cz + sz * (d / 2), 0.14, w + 0.35, shade(C.LOG, 0.88 + r() * 0.2), 0, 7));
    if (k < 5) for (const sx of [-1, 1]) p.push(log(sx * (w / 2), y + 0.13, cz, 0.14, d + 0.3, shade(C.LOG, 0.88 + r() * 0.2), Math.PI / 2, 7));
  }
  p.push(box(0, 0.18, cz, w - 0.1, 1.6, d - 0.1, shade(C.LOG, 0.7)));
  // Door and a shuttered window on the front face.
  const fz = cz + d / 2 + 0.13;
  p.push({ ...box(-0.55, 0.18, fz, 0.72, 1.35, 0.06, C.DOOR), door: true }, box(-0.55, 1.5, fz + 0.01, 0.9, 0.12, 0.08, C.TIMBER));
  for (const y of [0.55, 1.15]) p.push(box(-0.55, y, fz + 0.04, 0.6, 0.05, 0.02, C.IRON));
  p.push(box(0.6, 0.85, fz, 0.5, 0.45, 0.05, C.WINDOW), box(0.27, 0.83, fz + 0.02, 0.16, 0.5, 0.04, C.SHUTTER), box(0.93, 0.83, fz + 0.02, 0.16, 0.5, 0.04, C.SHUTTER), box(0.6, 0.8, fz + 0.05, 0.62, 0.05, 0.12, C.TIMBER));
  // Shingled roof (ridge along x) in two courses, and a stone chimney through the back slope.
  p.push(roof(0, 1.76, cz, w + 0.7, 1.05, d + 0.48, 0x5c4630), roof(0, 2.15, cz, w + 0.74, 0.72, (d + 0.48) * 0.66, shade(0x5c4630, 0.88)), roof(0, 2.74, cz, w + 0.78, 0.17, 0.4, 0x3f2f20));
  for (const sx of [-1, 1]) p.push(roof(sx * (w / 2 + 0.35), 1.78, cz, 0.05, 0.74, d * 0.86, shade(C.LOG, 0.8)));
  p.push(box(0.85, 0.18, cz - 0.55, 0.46, 2.9, 0.46, C.WARM_D), box(0.85, 3.08, cz - 0.55, 0.56, 0.1, 0.56, C.WARM));
  // The nursery bed: dark soil in a low plank frame, three rows of saplings of a few sizes.
  const bz = 1.15;
  p.push(box(0.2, 0, bz, 2.9, 0.12, 1.25, shade(C.SOIL, 0.8)));
  for (const sz of [-1, 1]) p.push(box(0.2, 0, bz + sz * 0.64, 3.0, 0.2, 0.06, C.TIMBER_L));
  for (const sx of [-1, 1]) p.push(box(0.2 + sx * 1.48, 0, bz, 0.06, 0.2, 1.3, C.TIMBER_L));
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 6; i++) {
      const x = -1.0 + i * 0.47 + (row % 2) * 0.12;
      const z = bz - 0.4 + row * 0.4;
      const h = 0.22 + r() * 0.3 + row * 0.05;
      p.push(cyl(x, 0.1, z, 0.018, h * 0.5, C.TIMBER_L, 4), cone(x, 0.1 + h * 0.25, z, 0.09 + h * 0.18, h, shade(0x3f6b34, 0.85 + r() * 0.3), 6));
    }
  }
  // A spade in the soil, a watering can, a seed sack and a stack of young stock in pots.
  p.push({ s: 'box', x: 1.55, y: 0.1, z: 0.35, w: 0.04, h: 0.9, d: 0.04, c: C.TIMBER_L, rz: 0.25 } as Part, box(1.47, 0.02, 0.35, 0.2, 0.22, 0.03, C.IRON));
  p.push(cyl(-1.6, 0, 0.3, 0.13, 0.24, 0x6f7276, 8), box(-1.45, 0.14, 0.3, 0.22, 0.03, 0.03, 0x6f7276), blob(-1.62, -0.04, 1.75, 0.38, 0.42, 0.32, shade(0xc7b48a, 0.95)));
  for (let i = 0; i < 3; i++) {
    const z = -1.4 + i * 0.3;
    p.push(...thing([cyl(-1.77, 0, z, 0.1, 0.16, C.TILE_D, 7, 0.8), cone(-1.77, 0.14, z, 0.12, 0.34, shade(0x46753a, 0.9 + r() * 0.2), 6)]));
  }
  p.push(...lanternPost(1.85, 1.9, 1.6));
  return { parts: p, lights: [[1.85, 1.35, 1.9]] };
}

function cart(x: number, z: number, ry: number, load: 'logs' | 'stone', r: () => number): Part[] {
  const p: Part[] = [box(0, 0.38, 0, 1.2, 0.1, 0.8, C.TIMBER_L), box(0, 0.48, 0.38, 1.2, 0.22, 0.05, C.TIMBER), box(0, 0.48, -0.38, 1.2, 0.22, 0.05, C.TIMBER), box(-0.58, 0.48, 0, 0.05, 0.22, 0.8, C.TIMBER)];
  for (const z of [-0.45, 0.45]) p.push(log(0.1, 0, z, 0.33, 0.07, C.TIMBER, Math.PI / 2, 10));
  p.push(box(0.95, 0.4, 0.22, 0.75, 0.05, 0.05, C.TIMBER_L), box(0.95, 0.4, -0.22, 0.75, 0.05, 0.05, C.TIMBER_L));
  if (load === 'logs') for (let i = 0; i < 3; i++) p.push(log(0, 0.48, -0.22 + i * 0.22, 0.1, 1.1, shade(C.LOG, 0.95 + r() * 0.2), 0, 6));
  else for (let i = 0; i < 4; i++) p.push(box(-0.3 + (i % 2) * 0.55, 0.47 + Math.floor(i / 2) * 0.22, i % 2 ? 0.15 : -0.15, 0.4 - Math.floor(i / 2) * 0.08, 0.225, 0.3 - Math.floor(i / 2) * 0.05, shade(C.CUT, 0.9 + r() * 0.15)));
  return at(p, x, z, ry);
}

function quarry(): Model {
  const r = rng(9);
  const p: Part[] = [box(0, 0, 0, 3.8, 0.04, 3.8, shade(C.SOIL, 1.05))];
  // Rock outcrop at the back, cut into ledges at its foot, with wedge marks along the cuts.
  p.push(...crag(10, -0.75, -1.12, 2.1, 1.45, 1.9, C.ROCK), ...crag(11, 0.95, -1.2, 1.7, 1.25, 1.35, C.ROCK_D, 5), ...crag(12, 1.45, -0.42, 0.75, 0.9, 0.7, C.ROCK, 3));
  p.push(box(-0.35, 0, -0.5, 1.3, 0.55, 0.8, C.CUT), box(-0.5, 0.55, -0.75, 0.96, 0.45, 0.6, shade(C.CUT, 0.92)), box(0.45, 0, -0.72, 0.5, 0.95, 0.5, shade(C.CUT, 0.86)));
  for (let i = 0; i < 5; i++) p.push(box(-0.83 + i * 0.24, 0.32, -0.098, 0.05, 0.16, 0.02, shade(C.CUT, 0.62)));
  // Stacked cut blocks.
  for (let i = 0; i < 6; i++) {
    const row = i < 3 ? 0 : i < 5 ? 1 : 2;
    const k = i < 3 ? i : i < 5 ? i - 3 : 0;
    p.push(box(1.05 + k * 0.42 + row * 0.21 - 0.42, row * 0.32, 1.2, 0.39, 0.32, 0.5 - row * 0.04, shade(C.CUT, 0.88 + r() * 0.2)));
  }
  // A wooden crane with a hanging block.
  p.push(box(-1.55, 0, 0.4, 0.16, 2.6, 0.16, C.TIMBER), box(-1.0, 2.45, 0.4, 1.3, 0.12, 0.12, C.TIMBER), brace(-1.52, 1.7, -0.85, 2.48, 0.4, C.TIMBER_L, 0.09), box(-1.55, 0, 0.4, 0.5, 0.12, 0.5, C.TIMBER));
  p.push(box(-0.45, 1.25, 0.4, 0.03, 1.2, 0.03, C.ROPE), box(-0.45, 0.9, 0.4, 0.4, 0.35, 0.35, C.CUT));
  p.push(...cart(0.6, 0.35, -0.3, 'stone', r));
  // Rubble and a pick.
  for (let i = 0; i < 6; i++) p.push(blob(-1.6 + r() * 3.2, 0, -0.1 + r() * 1.9, 0.18 + r() * 0.15, 0.12 + r() * 0.08, 0.18 + r() * 0.15, shade(C.ROCK, 0.85 + r() * 0.3)));
  p.push(box(-0.9, 0.02, 1.4, 0.06, 0.06, 0.8, C.TIMBER_L, 0.4), box(-0.75, 0.02, 1.75, 0.5, 0.05, 0.06, C.IRON, 0.4));
  return { parts: p };
}


// ---------- M5: the economy's buildings and building sites ----------

/**
 * A storehouse (2x2): stone ground floor, timber loft with a hoist beam, crates and sacks at the
 * door. 7b (owner: "the rope in the wrong spot and the other sides remarkably bare"): the hoist
 * beam sits over the loft door and the rope hangs from its tip with a sack; stones, frame and
 * windows go round all four faces.
 */
function storehouse(): Model {
  const r = rng(21);
  const p: Part[] = [];
  const w = 3.2;
  const d = 2.8;
  const z0 = -0.1;
  const fz = z0 + d / 2;
  p.push(box(0, 0, z0, w, 1.5, d, C.STONE_L));
  for (const ry of [0, Math.PI]) p.push(...at(stones(r, -w / 2, w / 2, 0.1, 1.3, d / 2, C.STONE_L, 6), 0, z0, ry));
  for (const ry of [Math.PI / 2, -Math.PI / 2]) p.push(...at(stones(r, -d / 2, d / 2, 0.1, 1.3, w / 2, C.STONE_L, 5), 0, z0, ry));
  p.push(box(0, 1.5, z0, w + 0.1, 1.15, d + 0.1, C.PLASTER));
  /** One face of the loft's frame in its own frame (x along the face, z out of it), then turned on. */
  const face = (len: number, out: number, posts: number[], ry: number, extra: Part[]): void => {
    const q: Part[] = [box(0, 2.0, out + 0.01, len, 0.1, 0.05, C.TIMBER), ...extra];
    for (const x of posts) q.push(box(x, 1.52, out, 0.12, 1.1, 0.05, C.TIMBER));
    p.push(...at(q, 0, z0, ry));
  };
  /** A small shuttered window in the loft, and a barred slit in the stone floor. */
  const loftWin = (x: number, out: number): Part[] => [
    box(x, 2.15, out + 0.02, 0.5, 0.4, 0.04, 0x2a2420),
    box(x - 0.33, 2.15, out + 0.03, 0.15, 0.4, 0.04, C.DOOR),
    box(x + 0.33, 2.15, out + 0.03, 0.15, 0.4, 0.04, C.DOOR),
    box(x, 2.1, out + 0.06, 0.9, 0.05, 0.1, C.TIMBER),
  ];
  // The slit stands proud of the random stones (their faces reach 9 cm) in a cut surround.
  const slit = (x: number, out: number): Part[] => [
    box(x, 0.5, out + 0.05, 0.3, 0.7, 0.11, shade(C.STONE_L, 1.08)),
    box(x, 0.6, out + 0.065, 0.12, 0.5, 0.1, 0x2a2420),
    box(x, 0.61, out + 0.12, 0.03, 0.48, 0.02, C.IRON),
  ];
  const fp = [-w / 2, -w / 6, w / 6, w / 2];
  face(w, d / 2 + 0.06, fp, 0, []);
  face(w, d / 2 + 0.06, fp, Math.PI, [...loftWin(-0.75, d / 2 + 0.06), ...slit(0.8, d / 2), ...slit(-0.8, d / 2)]);
  for (const sx of [-1, 1]) {
    const extra = [...loftWin(0, w / 2 + 0.06), ...slit(sx * 0.7, w / 2)];
    // Braces either side of the window, from the posts down to the rail.
    extra.push(brace(-d / 2 + 0.1, 2.1, -0.5, 2.6, w / 2 + 0.07, C.TIMBER), brace(d / 2 - 0.1, 2.1, 0.5, 2.6, w / 2 + 0.07, C.TIMBER));
    face(d, w / 2 + 0.06, [-d / 2 + 0.06, d / 2 - 0.06], (sx * Math.PI) / 2, extra);
  }
  p.push(...courseRoof(2.65, z0, w + 0.5, 1.2, d + 0.6, 5, C.TILE), roof(0, 3.78, z0, w + 0.53, 0.19, 0.36, C.TILE_D), ...gables(2.65, z0, w + 0.5, 1.2, d + 0.6, C.TIMBER_L));
  // Big double doors, a loft door, the hoist beam over it and the rope from the beam's tip.
  p.push({ ...box(0, 0, fz + 0.05, 1.3, 1.35, 0.1, C.DOOR), door: true }, box(0, 0.02, fz + 0.11, 0.05, 1.3, 0.03, C.TIMBER));
  p.push(box(0, 1.75, fz + 0.08, 0.7, 0.72, 0.04, C.DOOR), box(0, 2.52, fz + 0.3, 0.12, 0.12, 0.8, C.TIMBER));
  p.push(box(0, 1.5, fz + 0.62, 0.03, 1.02, 0.03, C.ROPE), blob(0, 1.18, fz + 0.62, 0.28, 0.38, 0.24, 0xc7b48a));
  p.push(...crate(-1.3, 1.69, 0.5, 0.08), ...crate(-1.32, 1.69, 0.4, -0.3, 0.5), ...barrel(1.62, 1.66), ...barrel(1.05, 1.69, 0.55));
  for (const [x, z, k] of [[-0.86, 1.6, 0.95], [1.84, -0.5, 1], [1.84, -0.12, 0.9]] as const) p.push(...thing([blob(x, -0.03, z, 0.28, 0.4, 0.3, shade(0xc7b48a, k), 1), box(x, 0.35, z, 0.09, 0.08, 0.09, shade(0xc7b48a, k * 0.9), 0.4)]));
  return { parts: p };
}

/** A farm (3x3): fenced, furrowed soil and a small shed. The crop on it is its own model (farmCrop). */
function farm(): Model {
  const p: Part[] = [box(0, 0, 0, 5.6, 0.05, 5.6, C.SOIL)];
  for (let i = 0; i < 9; i++) p.push(box(-2.4 + i * 0.6, 0.05, 0.2, 0.22, 0.06, 4.6, shade(C.SOIL, 0.82)));
  p.push(...fence(-2.8, 2.8, -2.8), ...fence(-2.8, 2.8, 2.8));
  p.push(...at(fence(-2.8, 2.8, 0), -2.8, 0, Math.PI / 2), ...at(fence(-2.8, 1.2, 0), 2.8, 0, Math.PI / 2));
  // Shed in the back corner, a hay pile, a scarecrow.
  p.push(box(2.05, 0, -2.0, 1.1, 1.1, 1.1, C.TIMBER_L), roof(2.05, 1.1, -2.0, 1.4, 0.55, 1.4, C.THATCH), { ...box(2.05, 0, -1.43, 0.45, 0.85, 0.04, C.DOOR), door: true });
  p.push(blob(2.2, 0, 2.15, 0.9, 0.6, 0.7, C.HAY));
  p.push(box(-1.2, 0, -1.6, 0.07, 1.7, 0.07, C.TIMBER), box(-1.2, 1.25, -1.6, 0.9, 0.06, 0.06, C.TIMBER), blob(-1.2, 1.55, -1.6, 0.26, 0.28, 0.26, C.HAY), cone(-1.2, 1.75, -1.6, 0.25, 0.25, 0x5b4a2c, 6));
  return { parts: p };
}

/** The crop on a farm, full grown at scale 1 (townView scales it by growth and tints it by season). */
function farmCrop(): Model {
  const p: Part[] = [];
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 7; j++) {
      const x = -2.4 + i * 0.6;
      const z = -1.6 + j * 0.62 + (i % 2) * 0.15;
      if (x < 1.35 || z > -1.2) p.push(box(x, 0.06, z, 0.32, 0.7, 0.3, 0xffffff)); // none in the shed
    }
  }
  return { parts: p };
}

/** A mine (2x2): a timber-framed adit into a rocky mound, rails and an ore tub. */
function mine(): Model {
  const r = rng(31);
  const p: Part[] = [box(0, 0, 0, 3.8, 0.04, 3.8, shade(C.SOIL, 0.9))];
  p.push(...crag(32, 0, -1.02, 3.3, 1.7, 2.45, C.ROCK_D, 8), ...crag(33, -1.25, -0.55, 1.1, 1.4, 1.35, C.ROCK, 4), ...crag(34, 1.25, -0.5, 1.1, 1.4, 1.1, C.ROCK, 4), ...crag(35, -0.98, -0.32, 0.75, 0.6, 1.5, C.ROCK_D, 2), ...crag(36, 0.98, -0.34, 0.75, 0.6, 1.35, C.ROCK_D, 2), box(0, 0, -0.6, 1.3, 1.62, 0.9, C.ROCK_D));
  // The adit: dark mouth, two posts and a lintel.
  p.push(box(0, 0, -0.15, 1.1, 1.35, 0.2, 0x151416), box(-0.62, 0, 0.0, 0.18, 1.55, 0.18, C.TIMBER), box(0.62, 0, 0.0, 0.18, 1.55, 0.18, C.TIMBER), box(0, 1.5, 0.0, 1.5, 0.2, 0.24, C.TIMBER));
  // Rails out of the mouth, an ore tub and spoil.
  for (const x of [-0.25, 0.25]) p.push(box(x, 0.05, 0.94, 0.05, 0.05, 1.88, C.IRON));
  for (let i = 0; i < 5; i++) p.push(box(0, 0.03, 0.2 + i * 0.4, 0.75, 0.04, 0.1, C.TIMBER_L));
  p.push(box(0, 0.2, 1.2, 0.7, 0.42, 0.62, C.TIMBER), box(0, 0.2, 1.2, 0.74, 0.06, 0.66, C.IRON), box(0, 0.55, 1.2, 0.74, 0.05, 0.66, C.IRON));
  for (const x of [-0.25, 0.25]) for (const z of [1.02, 1.38]) p.push(log(x, 0.1, z, 0.08, 0.06, shade(C.IRON, 1.2), 0, 8));
  for (let i = 0; i < 4; i++) p.push(blob(-0.15 + r() * 0.3, 0.55, 1.05 + r() * 0.3, 0.2, 0.15, 0.2, shade(0x8a4b2e, 0.85 + r() * 0.3)));
  for (let i = 0; i < 6; i++) p.push(blob(1.0 + r() * 0.7, 0, 0.6 + r() * 1.1, 0.3 + r() * 0.2, 0.18 + r() * 0.12, 0.3 + r() * 0.2, shade(0x7d5a44, 0.85 + r() * 0.3)));
  p.push(...lanternPost(-1.3, 1.1, 1.8));
  return { parts: p, lights: [[-1.3, 1.55, 1.1]] };
}

/** A smelter (2x2): a stone bloomery with a tall stack, bellows, a charcoal heap and iron bars. */
function smelter(): Model {
  const r = rng(41);
  const p: Part[] = [box(0, 0, 0, 3.8, 0.04, 3.8, shade(C.SOIL, 0.85))];
  // Lean-to roof over the work floor.
  for (const x of [-1.6, 1.6]) for (const z of [-0.05, 1.15]) p.push(box(x, 0, z, 0.15, 1.92, 0.15, C.TIMBER));
  for (const z of [-0.05, 1.15]) p.push(box(0, 1.8, z, 3.3, 0.12, 0.12, C.TIMBER));
  p.push(...courseRoof(1.9, 0.55, 3.6, 0.6, 1.5, 3, 0x6a4a30));
  // The furnace: a stone drum, the stack, a glowing mouth.
  p.push(cyl(-0.3, 0, -0.7, 0.85, 1.4, C.STONE_D, 10, 0.8), cyl(-0.3, 1.34, -0.7, 0.74, 0.1, C.STONE, 10));
  for (let k = 0; k < 3; k++) p.push(...drumStones(43 + k, -0.3, -0.7, 0.85 - 0.121 * (0.28 + k * 0.4), 10, 0.13 + k * 0.4, 0.45 + k * 0.4, 0.75, (f, y) => (f === 0 || f === 9) && y < 0.9, C.STONE));
  p.push(cyl(-0.3, 1.42, -0.7, 0.42, 2.3, C.STONE, 8, 0.85), cyl(-0.3, 2.5, -0.7, 0.42, 0.1, C.STONE_D, 8), cyl(-0.3, 3.7, -0.7, 0.42, 0.15, C.STONE_D, 8));
  // The mouth: cheeks and a lintel round the glow.
  p.push(box(-0.3, 0.1, 0.06, 0.46, 0.42, 0.16, 0xff8a2a), box(-0.3, 0.52, 0.08, 0.8, 0.16, 0.24, C.STONE_L));
  for (const x of [-0.6, 0]) p.push(box(x, 0, 0.08, 0.16, 0.53, 0.22, C.STONE));
  // Bellows, charcoal and a stack of bars.
  p.push(box(0.75, 0.3, -0.6, 0.7, 0.28, 0.5, 0x5a3a22), box(0.4, 0.4, -0.6, 0.3, 0.08, 0.08, C.IRON));
  p.push(cone(0.98, 0, 0.45, 0.5, 0.5, 0x26221f, 9), blob(0.9, -0.04, 0.95, 0.42, 0.25, 0.36, 0x302a26));
  for (let i = 0; i < 6; i++) p.push(box(-1.2 + (i % 3) * 0.24, Math.floor(i / 3) * 0.08, 1.35, 0.18, 0.08, 0.6, shade(0x6d6f73, 0.9 + r() * 0.2)));
  for (let i = 0; i < 4; i++) p.push(blob(0.1 + i * 0.27, 0, 1.4 + r() * 0.3, 0.2, 0.14, 0.2, shade(0x8a4b2e, 0.85 + r() * 0.3)));
  return { parts: p, lights: [[-0.3, 0.4, 0.3]] };
}

/** A smithy (2x2): a timber forge house with an open front, hearth, anvil and a rack of blades. */
function smithy(): Model {
  const r = rng(51);
  const p: Part[] = [box(0, 0, 0, 3.8, 0.04, 3.8, shade(C.SOIL, 0.95))];
  p.push(box(0, 0, -1.3, 3.2, 2.0, 0.18, C.STONE_L), box(-1.55, 0, -0.4, 0.16, 2.0, 1.9, C.TIMBER_L), box(1.55, 0, -0.4, 0.16, 2.0, 1.9, C.TIMBER_L));
  for (const x of [-1.5, 1.5]) p.push(box(x, 0, 0.55, 0.18, 2.0, 0.18, C.TIMBER));
  p.push(...at(ashlar(52, -1.5, 1.5, 0.1, 1.9, 0.09, [], 0.55, 0.34, C.STONE_L), 0, -1.3, Math.PI), ...courseRoof(2.0, -0.4, 3.6, 0.9, 2.4, 4, C.TILE_D), roof(0, 2.82, -0.4, 3.63, 0.18, 0.34, C.TILE), ...gables(2.0, -0.4, 3.6, 0.9, 2.4, C.TIMBER_L));
  // Hearth and chimney against the back, anvil on a stump, quench tub, grindstone, a weapon rack.
  p.push(box(-0.6, 0, -0.95, 1.1, 0.7, 0.6, C.STONE_D), box(-0.6, 0.7, -0.95, 0.8, 0.06, 0.4, 0xff7a24), box(-0.6, 0.7, -1.2, 0.6, 2.7, 0.35, C.STONE), box(-0.6, 3.4, -1.2, 0.72, 0.1, 0.47, C.STONE_L));
  p.push(cyl(0.35, 0, -0.1, 0.22, 0.45, C.LOG, 8), box(0.35, 0.45, -0.1, 0.55, 0.22, 0.22, C.IRON), box(0.7, 0.55, -0.1, 0.2, 0.1, 0.12, C.IRON));
  p.push(...barrel(1.05, -0.8, 0.5));
  p.push(log(-1.1, 0.24, 1.0, 0.27, 0.11, 0x9a948a, 0, 12), log(-1.1, 0.485, 1.0, 0.025, 0.36, C.IRON, 0, 6));
  for (const x of [-1.27, -0.93]) p.push(box(x, 0, 1.0, 0.07, 0.56, 0.12, C.TIMBER));
  p.push(box(-1.1, 0.04, 1.0, 0.42, 0.18, 0.34, C.TIMBER_L));
  p.push(box(1.1, 0, 1.2, 0.08, 1.2, 0.08, C.TIMBER), box(0.4, 0, 1.2, 0.08, 1.2, 0.08, C.TIMBER), box(0.75, 0.95, 1.2, 0.8, 0.06, 0.08, C.TIMBER));
  // Four blades hung point down from the bar by their guards.
  for (let i = 0; i < 4; i++) {
    const x = 0.5 + i * 0.17;
    const len = 0.6 + r() * 0.12;
    p.push(box(x, 0.93 - len, 1.262, 0.05, len, 0.02, 0xb7bcc2), box(x, 0.93, 1.262, 0.14, 0.04, 0.05, C.IRON), box(x, 0.97, 1.262, 0.035, 0.15, 0.035, C.TIMBER_L), box(x, 1.12, 1.262, 0.055, 0.05, 0.05, C.GOLD));
  }
  return { parts: p, lights: [[-0.6, 0.85, -0.7]] };
}

/** A building site the size of n tiles: a pegged-out footing, scaffold poles and timber stacks. */
function site(n: number): Model {
  const r = rng(60 + n);
  const s = n * 2 - 0.3;
  const h = s / 2;
  const p: Part[] = [box(0, 0, 0, s + 0.06, 0.05, s + 0.06, shade(C.SOIL, 1.1))];
  // Footing stones round the edge.
  for (const [x, z, w, d] of [[0, -h + 0.15, s, 0.3], [0, h - 0.15, s, 0.3], [-h + 0.15, 0, 0.3, s - 0.6], [h - 0.15, 0, 0.3, s - 0.6]] as const) {
    p.push(box(x, 0, z, w, 0.32, d, shade(C.STONE_L, 0.95 + r() * 0.1)));
  }
  if (n >= 2) {
    // Corner poles with ledgers and a ladder.
    for (const x of [-h + 0.3, h - 0.3]) for (const z of [-h + 0.3, h - 0.3]) p.push(box(x, 0, z, 0.1, 2.4, 0.1, C.TIMBER_L));
    for (const y of [1.1, 2.2]) {
      p.push(box(0, y, -h + 0.3, s - 0.5, 0.07, 0.07, C.TIMBER_L), box(0, y, h - 0.3, s - 0.5, 0.07, 0.07, C.TIMBER_L));
      p.push(box(-h + 0.3, y, 0, 0.07, 0.07, s - 0.5, C.TIMBER_L), box(h - 0.3, y, 0, 0.07, 0.07, s - 0.5, C.TIMBER_L));
    }
    p.push(box(-h + 0.3, 1.16, 0, 0.5, 0.05, s - 0.6, C.TIMBER), ...at(ladder(0, 0, 1.5, 0.45, 0.36), -h + 1.0, 0.1, Math.PI / 2));
  }
  // Timber and stone waiting to go up.
  for (let i = 0; i < 4; i++) p.push(log(0.3, 0.04 + Math.floor(i / 2) * 0.14, h * 0.2 + (i % 2) * 0.18, 0.08, Math.min(1.6, s * 0.55), shade(C.LOG, 0.9 + r() * 0.2), 0.1, 6));
  p.push(box(-h * 0.35, 0.05, -h * 0.35, 0.5, 0.3, 0.4, C.CUT), box(-h * 0.35 + 0.1, 0.35, -h * 0.35, 0.4, 0.25, 0.35, shade(C.CUT, 0.9)));
  return { parts: p };
}

/** A deposit tile (townView scales it by what's left): `rocks.ts`. 7e: told apart by shape, not only colour, so each reads from the overhead camera. */
const depositRocks = (ore: boolean): Model => ({ parts: ore ? orePile() : stonePile() });

// ---------- M6: outposts and bandit camps ----------

/** An outpost (2x2): a timber watchtower on a stone plinth, a short palisade and the town's banner. */
function outpost(): Model {
  const r = rng(71);
  const p: Part[] = [box(0, 0, 0, 3.8, 0.04, 3.8, shade(C.SOIL, 0.95))];
  // Plinth and four corner posts rising to a lookout platform with a rail and a roof.
  p.push(box(0, 0, 0, 2.2, 0.7, 2.2, C.STONE_D), box(0, 0.7, 0, 2.28, 0.12, 2.28, C.STONE));
  for (let f = 0; f < 4; f++) p.push(...at(ashlar(74 + f, -1.05, 1.05, 0.06, 0.7, 1.1, f === 0 ? [[-0.46, 0.46, 0, 0.7]] : [], 0.7, 0.32), 0, 0, (f * Math.PI) / 2));
  p.push(box(0, 0, 1.24, 0.86, 0.5, 0.26, C.STONE), box(0, 0, 1.42, 0.92, 0.25, 0.24, C.STONE_L));
  for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]] as const) p.push(box(x, 0.8, z, 0.2, 3.88, 0.2, C.TIMBER));
  // Girts half way up and crossed braces between the posts, on all four sides.
  for (let f = 0; f < 4; f++) {
    const g: Part[] = [box(0, 2.62, 0.85, 1.6, 0.12, 0.12, C.TIMBER_L)];
    for (const [a, b] of [[0.86, 2.62], [2.74, 4.6]] as const) g.push(brace(-0.76, a, 0.76, b, 0.86, C.TIMBER_L, 0.09), brace(0.76, a, -0.76, b, 0.81, shade(C.TIMBER_L, 0.92), 0.09));
    p.push(...at(g, 0, 0, (f * Math.PI) / 2));
  }
  p.push(box(0, 4.6, 0, 2.3, 0.16, 2.3, C.TIMBER_L));
  // The rail: planks with a cap, on four posts that carry the roof.
  for (let f = 0; f < 4; f++) {
    const g: Part[] = [box(0, 5.26, 1.09, 2.0, 0.07, 0.13, C.TIMBER)];
    for (let i = 0; i < 6; i++) g.push(box(-0.82 + i * 0.328, 4.74, 1.09, 0.3, 0.54, 0.07, shade(C.TIMBER_L, 0.86 + (i % 3) * 0.07)));
    p.push(...at(g, 0, 0, (f * Math.PI) / 2));
  }
  for (const [x, z] of [[-1.06, -1.06], [1.06, -1.06], [-1.06, 1.06], [1.06, 1.06]] as const) p.push(box(x, 4.74, z, 0.14, 1.42, 0.14, C.TIMBER));
  p.push(cone(0, 6.1, 0, 1.75, 1.1, C.THATCH_D, 4, Math.PI / 4), cone(0, 6.32, 0, 1.44, 0.96, shade(C.THATCH, 0.94), 4, Math.PI / 4));
  // A ladder up the front, the banner on a pole, a palisade arc with a gap for the path.
  for (let i = 0; i < 8; i++) p.push(box(0, 1.05 + i * 0.45, 1.02, 0.46, 0.05, 0.04, C.TIMBER_L));
  p.push(box(-0.25, 0.8, 1.02, 0.05, 3.82, 0.06, C.TIMBER), box(0.25, 0.8, 1.02, 0.05, 3.82, 0.06, C.TIMBER));
  p.push(cyl(0.9, 6.25, -0.9, 0.04, 1.6, C.TIMBER, 5), box(1.25, 7.3, -0.9, 0.7, 0.45, 0.04, C.BANNER), box(1.25, 7.48, -0.9, 0.68, 0.07, 0.05, C.GOLD));
  for (let i = 0; i < 9; i++) {
    const x = -1.75 + i * 0.44;
    if (Math.abs(x) < 0.5) continue;
    p.push(cone(x, 0, -1.75, 0.11, 1.3 + r() * 0.25, C.LOG, 5), cone(-1.75, 0, x, 0.11, 1.2 + r() * 0.25, C.LOG, 5), cone(1.75, 0, x, 0.11, 1.2 + r() * 0.25, C.LOG, 5));
  }
  p.push(...crate(-1.4, 1.4, 0.42, 0.08), ...barrel(1.42, 1.42, 0.55));
  return { parts: p, lights: [[0, 5.3, 0]] };
}

/** A bandit camp (about 7 m across): three hide tents round a fire, a stake fence, loot and a skull pole. */
function camp(): Model {
  const r = rng(81);
  const p: Part[] = [];
  const HIDE = 0x6b5a44;
  const HIDE_D = 0x4a3c2c;
  // Trodden ground, the fire ring, logs to sit on.
  p.push(cyl(0, 0, 0, 3.2, 0.03, shade(C.SOIL, 0.8), 12));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    p.push(box(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55, 0.22, 0.16, 0.2, C.STONE_D, a));
  }
  p.push(cone(0, 0.02, 0, 0.32, 0.5, 0xff8a2a, 5), cone(0.1, 0.02, -0.05, 0.18, 0.35, 0xffd060, 5));
  p.push(log(1.25, 0.02, 0.2, 0.12, 1.1, C.LOG, 0.4), log(-1.1, 0.02, 0.5, 0.12, 1.0, C.LOG, -0.5));
  // Tents: hide cones on a pole, each turned toward the fire.
  for (const [x, z, h] of [[-1.9, -1.4, 1.9], [1.8, -1.6, 1.7], [-0.2, 2.2, 2.0]] as const) {
    p.push(cone(x, 0, z, 1.05, h, (r() < 0.5 ? HIDE : HIDE_D), 6), cyl(x, h - 0.15, z, 0.04, 0.45, C.TIMBER, 4));
  }
  // A ring of sharpened stakes with gaps, a skull pole, a loot pile.
  for (let i = 0; i < 18; i++) {
    if (i % 6 === 2) continue;
    const a = (i / 18) * Math.PI * 2 + 0.1;
    p.push(cone(Math.cos(a) * 3.3, 0, Math.sin(a) * 3.3, 0.08, 0.9 + r() * 0.4, C.LOG, 4));
  }
  p.push(cyl(2.4, 0, 1.4, 0.04, 2.1, C.TIMBER, 4), blob(2.4, 2.05, 1.4, 0.2, 0.22, 0.2, 0xe8e0cc));
  p.push(...crate(1.6, 2.0, 0.45, 0.5), ...barrel(-2.3, 1.4, 0.5), box(1.1, 0, 2.6, 0.5, 0.3, 0.35, C.GOLD, 0.3));
  return { parts: p, lights: [[0, 0.6, 0]] };
}

/** A cleared camp: fallen tent poles, a cold black hearth, a few stakes left standing. */
function campRuin(): Model {
  const r = rng(82);
  const p: Part[] = [cyl(0, 0, 0, 2.6, 0.03, shade(C.SOIL, 0.7), 12), cyl(0, 0, 0, 0.6, 0.05, 0x2a2420, 8)];
  for (const [x, z, a] of [[-1.9, -1.4, 0.5], [1.8, -1.6, -0.7], [-0.2, 2.2, 1.9]] as const) p.push(log(x, 0, z, 0.05, 1.8, 0x2e2620, a), log(x + 0.2, 0.07, z - 0.1, 0.05, 1.4, 0x2e2620, a + 1.2));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r();
    p.push(cone(Math.cos(a) * 3.3, 0, Math.sin(a) * 3.3, 0.08, 0.5 + r() * 0.5, 0x3d3228, 4));
  }
  return { parts: p };
}


// ---------- M7: the army ----------

/** A barracks (3x3): a long timber hall on a stone base, a yard with a weapon rack, a straw dummy, archery butts and the town's banner. */
function barracks(): Model {
  const r = rng(91);
  const p: Part[] = [box(0, 0, 0, 5.8, 0.04, 5.8, shade(C.SOIL, 0.9))];
  // The hall along the back: stone base, plastered timber frame, a long tiled roof, a door and shuttered windows.
  const w = 5.2;
  const d = 2.4;
  const z0 = -1.43; // the eaves stop at the footprint's edge
  p.push(box(0, 0, z0, w, 0.9, d, C.STONE_D), ...stones(r, -w / 2, w / 2, 0.1, 0.8, z0 + d / 2, C.STONE_D, 8));
  p.push(box(0, 0.9, z0, w, 1.4, d, C.PLASTER));
  // 7b: the middle post stops above the door's lintel (it ran down through the door).
  for (let i = 0; i <= 6; i++) p.push(i === 3 ? box(0, 1.87, z0 + d / 2 + 0.05, 0.13, 0.43, 0.05, C.TIMBER) : box(-w / 2 + (i * w) / 6, 0.9, z0 + d / 2 + 0.05, 0.13, 1.4, 0.05, C.TIMBER));
  p.push(box(0, 1.55, z0 + d / 2 + 0.06, w, 0.1, 0.05, C.TIMBER));
  p.push(...courseRoof(2.3, z0, w + 0.5, 1.3, d + 0.7, 5, C.TILE_D), roof(0, 3.52, z0, w + 0.53, 0.2, 0.38, C.TILE), ...gables(2.3, z0, w + 0.5, 1.3, d + 0.7, C.TIMBER_L));
  p.push({ ...box(0, 0, z0 + d / 2 + 0.04, 0.9, 1.75, 0.07, C.DOOR), door: true }, box(0, 1.75, z0 + d / 2 + 0.05, 1.1, 0.12, 0.08, C.TIMBER));
  for (const x of [-2.17, -1.3, 1.3, 2.17]) p.push(box(x, 1.15, z0 + d / 2 + 0.06, 0.4, 0.45, 0.04, 0x2a2420), box(x - 0.28, 1.15, z0 + d / 2 + 0.09, 0.16, 0.45, 0.03, C.DOOR));
  p.push(box(2.1, 2.1, z0 - 0.4, 0.45, 1.9, 0.45, C.STONE));
  // The same frame round the back and the ends, a window in each, so no side is a bare box.
  const wall = (len: number, out: number, n: number, ry: number): void => {
    const q: Part[] = [box(0, 1.55, out + 0.01, len - 0.02, 0.1, 0.05, C.TIMBER)];
    for (let i = 0; i <= n; i++) q.push(box(-len / 2 + 0.07 + (i * (len - 0.14)) / n, 0.9, out, 0.13, 1.4, 0.05, C.TIMBER));
    for (const x of n > 3 ? [-1.29, 1.29] : [0]) q.push(box(x, 1.66, out + 0.005, 0.42, 0.4, 0.05, C.WINDOW), box(x, 1.62, out + 0.02, 0.52, 0.06, 0.1, C.TIMBER_L));
    q.push(...stones(r, -len / 2, len / 2, 0.1, 0.8, out - 0.02, C.STONE_D, n + 2));
    p.push(...at(q, 0, z0, ry));
  };
  wall(w, d / 2 + 0.02, 6, Math.PI);
  for (const sx of [-1, 1]) wall(d - 0.03, w / 2 + 0.02, 3, (sx * Math.PI) / 2);
  // A weapon rack: spears leaning on a rail, a row of shields.
  p.push(box(-2.3, 0, 0.6, 0.09, 1.3, 0.09, C.TIMBER), box(-2.3, 0, 2.0, 0.09, 1.3, 0.09, C.TIMBER), box(-2.3, 1.1, 1.3, 0.08, 0.08, 1.5, C.TIMBER));
  for (let i = 0; i < 5; i++) {
    const z = 0.75 + i * 0.3;
    p.push(box(-2.24, 0, z, 0.04, 2.1, 0.04, C.TIMBER_L, 0), cone(-2.24, 2.1, z, 0.05, 0.25, C.IRON, 4));
  }
  // 7b: the shields hang upright from the rail (they lay flat in the air).
  for (let i = 0; i < 3; i++) p.push(log(-2.365, 0.9 - 0.24, 0.85 + i * 0.5, 0.24, 0.05, i % 2 ? C.BANNER : 0x2f4a6b, 0, 10));
  // A straw dummy on a post and a pair of archery butts.
  p.push(box(0.2, 0, 1.4, 0.08, 1.2, 0.08, C.TIMBER), blob(0.2, 0.75, 1.4, 0.32, 0.6, 0.26, C.HAY), box(0.2, 1.05, 1.4, 0.8, 0.07, 0.07, C.TIMBER), blob(0.2, 1.3, 1.4, 0.18, 0.2, 0.18, C.HAY));
  // 7b (owner: "clipping and weird stuff on the targets"): each butt is a straw boss standing
  // on edge, facing the yard (-x), on two posts behind it, with a white face and a red mark,
  // each a little proud of the one behind (they lay flat, the faces floating over them).
  for (const z of [0.6, 1.8]) {
    p.push(log(2.45, 0.25, z, 0.42, 0.25, C.HAY, 0, 12));
    for (const dz of [-0.3, 0.3]) p.push(box(2.6, 0, z + dz, 0.06, 1.0, 0.06, C.TIMBER));
    p.push(log(2.31, 0.67 - 0.3, z, 0.3, 0.04, 0xe8e0cc, 0, 12), log(2.285, 0.67 - 0.16, z, 0.16, 0.04, C.BANNER, 0, 10));
  }
  // 7b (owner: "the flag pole placement"): the banner flies in the yard, clear of the eaves
  // (the pole stood under them and ran up through the roof).
  p.push(cyl(-1.2, 0, 1.0, 0.05, 4.0, C.TIMBER, 5), cone(-1.2, 4.0, 1.0, 0.1, 0.14, C.GOLD, 5));
  p.push(box(-0.85, 3.05, 1.0, 0.7, 0.8, 0.04, C.BANNER), box(-0.85, 3.4, 1.0, 0.66, 0.08, 0.05, C.GOLD));
  p.push(...barrel(1.25, 0.08, 0.55), ...barrel(1.8, 0.12, 0.5), ...crate(-1.5, 2.4, 0.45, 0.4));
  p.push(...lanternPost(0.8, 0.08, 1.9));
  return { parts: p, lights: [[0.8, 1.65, 0.08]] };
}


/** 7i: a lamp post (1 tile): an iron post on a stone foot with a lantern under a little hood, a bracket arm and a second lamp on it. */
function lampPost(): Model {
  const p: Part[] = [];
  p.push(cyl(0, 0, 0, 0.26, 0.22, C.STONE_D, 8), cyl(0, 0.21, 0, 0.17, 0.08, 0x6a665e, 8));
  p.push(...lanternPost(0, 0, 2.3));
  // A bracket arm out to the front with a hanging lamp.
  p.push(box(0, 2.05, 0.28, 0.05, 0.05, 0.56, C.IRON), box(0, 1.82, 0.52, 0.03, 0.22, 0.03, C.IRON));
  p.push(box(0, 1.56, 0.52, 0.18, 0.24, 0.18, C.LAMP), box(0, 1.78, 0.52, 0.22, 0.05, 0.22, C.IRON), box(0, 1.52, 0.52, 0.22, 0.04, 0.22, C.IRON));
  return { parts: thing(p), lights: [[0, 2.13, 0], [0, 1.68, 0.52]] };
}

/** 7j: stone steps up the inside of a stone wall to its walk: the wall runs along x, the steps stand against its inside face (+z), rising toward +x. */
function wallStairs(): Model {
  const p: Part[] = [];
  const n = 7;
  const run = 1.9 / n;
  const rise = WALK_Y / n;
  const z = WALL_T / 2 + 0.38;
  // Each step a block from the ground; the top one is flush with the walk.
  for (let i = 0; i < n; i++) p.push(box(-0.96 + (i + 0.5) * run, 0, z, run, rise * (i + 1), 0.76, C.STONE));
  // A worn tread line on each step.
  for (let i = 0; i < n; i++) p.push(box(-0.96 + (i + 0.5) * run, rise * (i + 1), z, run * 0.8, 0.02, 0.7, C.STONE_L));
  return { parts: p };
}

/** 7i: a torch on a wall: an iron cresset (a basket of burning pitch) on a pole standing up through the wall's top. */
function wallTorch(): Model {
  const p: Part[] = [];
  const top = 3.35;
  p.push(cyl(0, 0, 0, 0.07, top, 0x3a2a1c, 6));
  // The basket: four iron staves round a ring, and the flame in it.
  p.push(cyl(0, top, 0, 0.2, 0.05, C.IRON, 8), cyl(0, top + 0.28, 0, 0.24, 0.04, C.IRON, 8));
  for (const [dx, dz] of [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]] as const) p.push(box(dx, top, dz, 0.04, 0.32, 0.04, C.IRON));
  p.push(cone(0, top + 0.03, 0, 0.18, 0.55, 0xff8a2a, 5), cone(0.05, top + 0.03, -0.04, 0.13, 0.44, 0xffd060, 5, 0.6));
  return { parts: p, lights: [[0, top + 0.35, 0]] };
}

/** 7i: a brazier's fire bowl: a wide iron cauldron with a lip and a band, on three splayed legs, heaped with burning logs and a tall fire. Base at y = 0. */
function brazierBowl(y0: number): Part[] {
  const p: Part[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    p.push(box(Math.sin(a) * 0.32, y0, Math.cos(a) * 0.32, 0.07, 0.5, 0.07, C.IRON, a));
  }
  p.push(cyl(0, y0 + 0.42, 0, 0.36, 0.14, C.IRON, 10, 1.35), cyl(0, y0 + 0.56, 0, 0.5, 0.06, shade(C.IRON, 1.2), 10), cyl(0, y0 + 0.48, 0, 0.47, 0.03, 0x6b4a2a, 10));
  // Logs across the bowl, then the fire: a wide red-orange body and a yellow heart.
  for (const a of [0.2, 1.3, 2.4]) p.push(box(0, y0 + 0.62, 0, 0.75, 0.1, 0.1, 0x3a2414, a));
  p.push(cone(0, y0 + 0.6, 0, 0.42, 1.0, 0xff6a1a, 6), cone(0.12, y0 + 0.6, -0.08, 0.28, 0.75, 0xff9a30, 5), cone(-0.08, y0 + 0.62, 0.1, 0.18, 0.55, 0xffd860, 5));
  return p;
}

/** 7i: a brazier on a wall: a squat stone pillar rising through the wall's top, its fire bowl on a capstone. */
function brazierWall(): Model {
  const top = 3.45;
  const p: Part[] = [cyl(0, 0, 0, 0.42, top - 0.15, C.STONE_D, 8, 0.86), cyl(0, top - 0.18, 0, 0.44, 0.18, C.STONE, 8)];
  p.push(...brazierBowl(top));
  return { parts: p, lights: [[0, top + 1.0, 0]] };
}

/** 7i: a brazier on top of a tower (placed at `BRAZIER_LIFT` for the tower's model): an iron cradle and the fire bowl. */
function brazierTop(): Model {
  const p: Part[] = [cyl(0, 0, 0, 0.3, 0.12, C.IRON, 6)];
  p.push(...brazierBowl(0.1));
  return { parts: p, lights: [[0, 1.1, 0]] };
}

/** 7i: how high a brazier stands on each tower model: on the stone tower's open fighting floor, on the roof's peak of the timber ones (a beacon above the shingles). */
export const BRAZIER_LIFT: Record<string, number> = { towerWall: 5.62, towerTimber: 6.3, towerLookout: 8.25, tower: 9.0 };

export const MODELS = {
  keep: keep(),
  seatCamp: seatCamp(),
  seatHall: seatHall(),
  seatManor: seatManor(),
  raiseScaffold: raiseScaffold(),
  wallCore: wallCore(),
  wallArm: wallArm(),
  wallPier: wallPier(),
  wallArmDiag: wallArm(Math.SQRT2),
  palisadeCore: palisadeCore(),
  palisadeArm: palisadeArm(),
  palisadeArmDiag: palisadeArm(Math.SQRT2),
  palisadePier: palisadePier(),
  wallSpanA: wallSpan(81),
  wallSpanB: wallSpan(83),
  wallSpanC: wallSpan(85),
  wallSpanPlain: wallSpan(87, false),
  palisadeSpanA: palisadeSpan(0),
  palisadeSpanB: palisadeSpan(1),
  gate: gate(),
  gateDoorsShut: gatehouseDoors(false),
  gateDoorsOpen: gatehouseDoors(true),
  gateTimber: gateTimber(),
  towerTimber: towerTimber(),
  towerLookout: towerLookout(),
  towerWall: towerWall(),
  gateLeavesShut: gateLeaves(false),
  gateLeavesOpen: gateLeaves(true),
  tower: tower(),
  houseA: house({ seed: 1, roof: 'thatch', jetty: false, chimney: 1.0, yard: 'barrels', plaster: 0xe6d8b6, timber: C.TIMBER, extra: 'pentice', flowers: true }),
  houseB: house({ seed: 2, roof: 'tile', jetty: true, chimney: -1.0, yard: 'garden', plaster: 0xece7da, timber: C.TIMBER, extra: 'dormer', flowers: false }),
  houseC: house({ seed: 3, roof: 'thatch', jetty: false, chimney: -0.9, yard: 'woodpile', plaster: 0xdcc28e, timber: 0x55392a, extra: 'outshot', flowers: false }),
  houseD: house({ seed: 4, roof: 'tile', jetty: false, chimney: 0.95, yard: 'barrels', plaster: 0xe3cbbb, timber: 0x5b4636, extra: 'outshot', flowers: true }),
  woodcutter: woodcutter(),
  forester: forester(),
  quarry: quarry(),
  storehouse: storehouse(),
  farm: farm(),
  farmCrop: farmCrop(),
  mine: mine(),
  smelter: smelter(),
  smithy: smithy(),
  barracks: barracks(),
  site1: site(1),
  site2: site(2),
  site3: site(3),
  stoneRocks: depositRocks(false),
  oreRocks: depositRocks(true),
  outpost: outpost(),
  lamp: lampPost(),
  wallTorch: wallTorch(),
  wallStairs: wallStairs(),
  brazierWall: brazierWall(),
  brazierTop: brazierTop(),
  camp: camp(),
  campRuin: campRuin(),
} satisfies Record<string, Model>;

export type ModelName = keyof typeof MODELS;
export const HOUSES: ModelName[] = ['houseA', 'houseB', 'houseC', 'houseD'];
/** 7f: the main building's model at each level (camp, hall, manor, keep). */
export const SEAT_MODELS: ModelName[] = ['seatCamp', 'seatHall', 'seatManor', 'keep'];
/** Which house a building's id draws. */
export const houseOf = (id: number): ModelName => HOUSES[(id * 7 + (id >> 2)) % HOUSES.length]!;
