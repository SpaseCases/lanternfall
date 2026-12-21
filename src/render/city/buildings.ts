// Every building model, code-built from parts (M3b). Each model sits on its footprint centred
// at the origin, front (door) toward +z. Walls are a centre post plus one arm per wall
// neighbour (src/render/townView.ts places them), so straight runs, corners and T-joins all
// meet. Props (barrels, carts, log and stone piles, fences, lantern posts) stay inside the
// footprint so units never walk through them.

import type { Part } from '../props.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, lanternPost, log, rng, roof, shade, stones, thing } from './kit.ts';
import { keepParts } from './keep.ts';
import { gatehouseDoorParts, gatehouseParts } from './gatehouse.ts';
import { crag, orePile, stonePile } from './rocks.ts';
import { houseModels, stack, win } from './houses.ts';
import { flag, licking, litPanes, swinging, working, type Fx } from './moving.ts';
import { raiseScaffold, seatCamp, seatHall, seatManor } from './seats.ts';
import { barracks, camp, farm, smelter, smithy, woodcutter } from './worksites.ts';
import { brace, gableFrame, gables, ladder, rod, vergeBoards } from './timber.ts';
import { ashlar, centred, courseRoof, loop, loopHole, quoins } from './masonry.ts';

export interface Model {
  parts: Part[];
  /** Night lights (glow sprites), local positions. */
  lights?: [number, number, number][];
  /** Round 2: where smoke, flames or sparks rise (drawn by buildingFx.ts). */
  fx?: Fx[];
}

// ---------- grim: keep, walls, gate, tower ----------

function keep(): Model {
  return { parts: keepParts(), lights: [[-1.35, 1.95, 2.87], [1.35, 1.95, 2.87]],
    // Only the chimney the flag doesn't fly over.
    fx: [-0.2, 0.2].map((z) => ({ k: 'smoke', p: [-1.52, 11.5, z], when: 'hearth' })) };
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
    box(cx, 0.5, 0, w, 0.22, d + 0.04, C.DAMP),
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
  p.push(box(0, 0.6, 0, S + 0.04, 0.24, S + 0.04, C.DAMP), box(0, top - 0.3, 0, S + 0.14, 0.14, S + 0.14, C.STONE_L), box(0, top, 0, S - 0.4, 0.04, S - 0.4, C.STONE_D));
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
    cyl(0, 0.95, 0, 0.9, 0.3, C.DAMP, 10),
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
  p.push(cone(0, 7.2, 0, 1.2, 1.9, C.SLATE, 10), cyl(0, 9.0, 0, 0.035, 0.7, C.IRON, 4), ...flag(0.03, 9.27, 0, 0.62, 0.38));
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
  p.push(cone(0, H + 1.15, 0, 1.75, 1.25, shade(C.TIMBER_L, 0.8), 4, Math.PI / 4), cyl(0, H + 2.3, 0, 0.035, 0.75, C.IRON, 4), ...flag(0.03, H + 2.5, 0, 0.6, 0.36));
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
  p.push(cyl(0, TOP + 3.0, 0, 0.035, 0.75, C.IRON, 4), ...flag(0.03, TOP + 3.3, 0, 0.6, 0.36));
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
  p.push(box(0, 0.58, 0, S + 0.04, 0.24, S + 0.04, C.DAMP));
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
  p.push(cyl(-0.7, TOP, 0.7, 0.04, 1.9, C.IRON, 4), ...flag(-0.67, TOP + 1.4, 0.7, 0.74, 0.44));
  return { parts: p, lights: [[0, TOP + 0.9, 0]] };
}

// ---------- cozy: work sites (the houses are in houses.ts) ----------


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
  // A steep shake roof with carved boards and log gables, a stone chimney, a window at the back and each end.
  const RW = w + 0.7;
  const RD = d + 0.56;
  const SHAKE = 0x5c4630;
  p.push(roof(0, 1.74, cz, RW - 0.04, 0.22, RD + 0.05, shade(SHAKE, 0.7)), ...courseRoof(1.78, cz, RW, 1.2, RD, 6, SHAKE, 0.016, 0.05), roof(0, 2.86, cz, RW + 0.03, 0.26, 0.36, 0x3f2f20), ...vergeBoards(1.79, cz, RW + 0.03, 1.3, RD + 0.05, C.TIMBER, 0.13), ...gables(1.79, cz, RW, 1.2, RD, shade(C.LOG, 0.8)));
  for (const sx of [-1, 1]) {
    // Antlers in each gable.
    const g: Part[] = [box(0, 2.0, RW / 2 + 0.05, 0.2, 0.26, 0.06, C.TIMBER_L), blob(0, 2.06, RW / 2 + 0.11, 0.11, 0.16, 0.12, 0xd8ccb0)];
    for (const s of [-1, 1]) g.push(rod([s * 0.03, 2.2, RW / 2 + 0.1], [s * 0.22, 2.36, RW / 2 + 0.12], 0.016, 0xd8ccb0, 4), rod([s * 0.21, 2.34, RW / 2 + 0.12], [s * 0.2, 2.52, RW / 2 + 0.12], 0.014, 0xd8ccb0, 4), rod([s * 0.12, 2.27, RW / 2 + 0.11], [s * 0.1, 2.42, RW / 2 + 0.11], 0.013, 0xd8ccb0, 4));
    p.push(...at(g, 0, cz, (sx * Math.PI) / 2));
    p.push(...at(win(0, 1.1, w / 2 + 0.13, { t: C.TIMBER, w: 0.44, h: 0.42 }), 0, cz, (sx * Math.PI) / 2));
  }
  p.push(...at(win(-0.5, 1.1, d / 2 + 0.13, { t: C.TIMBER, w: 0.44, h: 0.42, shut: C.SHUTTER }), 0, cz, Math.PI));
  // A hood of shakes over the door on two brackets.
  p.push(centred({ s: 'box', x: -0.55, z: fz + 0.3, w: 1.15, h: 0.06, d: 0.62, c: shade(SHAKE, 1.15), rx: 0.35 }, 1.7));
  for (const s of [-1, 1]) p.push(rod([-0.55 + s * 0.46, 1.32, fz], [-0.55 + s * 0.46, 1.6, fz + 0.42], 0.035, C.TIMBER, 4));
  p.push(...stack(0.85, cz - 0.55, 0.18, 3.35, 0.46, 0.46, C.WARM_D, 1), ...at(ashlar(63, -0.23, 0.23, 0.2, 1.6, 0.23, [], 0.9, 0.3, C.WARM_D), 0.85, cz - 0.55, Math.PI));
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
  return { parts: litPanes(p), lights: [[1.85, 1.35, 1.9]], fx: [{ k: 'smoke', p: [0.85, 3.72, cz - 0.55], when: 'hearth' }] };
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
  // The crane: a braced mast on crossed sills, a jib with a pulley, a windlass, a block that goes up and down while they work.
  const T = C.TIMBER;
  p.push(box(-1.55, 0.04, 0.4, 0.66, 0.13, 0.16, T), box(-1.55, 0.04, 0.4, 0.16, 0.125, 1.3, T), box(-1.55, 0.16, 0.4, 0.17, 2.75, 0.17, T));
  for (const s of [-1, 1]) p.push(...at([brace(s * 0.56, 0.16, s * 0.07, 0.95, 0, C.TIMBER_L, 0.09)], -1.55, 0.4, Math.PI / 2));
  p.push(box(-0.93, 2.72, 0.4, 1.5, 0.13, 0.13, T), brace(-1.5, 1.85, -0.75, 2.74, 0.4, C.TIMBER_L, 0.09), box(-1.55, 2.91, 0.4, 0.1, 0.34, 0.1, T), rod([-1.55, 3.2, 0.4], [-0.3, 2.86, 0.4], 0.018, C.ROPE, 4), rod([-1.55, 3.2, 0.4], [-1.83, 2.4, 0.4], 0.018, C.ROPE, 4));
  p.push(log(-1.55, 1.05, 0.59, 0.11, 0.4, C.LOG, 0, 8), ...[-1, 1].map((s) => log(-1.55 + s * 0.22, 1.0, 0.59, 0.16, 0.04, T, 0, 8)), centred({ s: 'cyl', x: -0.45, z: 0.4, w: 0.24, h: 0.06, d: 0.24, c: C.TIMBER_L, n: 10, rx: Math.PI / 2 }, 2.6));
  p.push(...working([box(-0.33, 1.46, 0.4, 0.025, 1.12, 0.025, C.ROPE), box(-0.33, 1.42, 0.4, 0.3, 0.05, 0.06, C.IRON), box(-0.33, 1.08, 0.4, 0.44, 0.34, 0.36, shade(C.CUT, 1.05)), box(-0.33, 1.076, 0.4, 0.05, 0.35, 0.38, C.ROPE)], [0, 0.11, 0], 1.1));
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
  p.push(...stones(r, -w / 2, -0.84, 0.1, 1.3, fz, C.STONE_L, 3), ...stones(r, 0.84, w / 2, 0.1, 1.3, fz, C.STONE_L, 3), ...at(stones(r, -w / 2, w / 2, 0.1, 1.3, d / 2, C.STONE_L, 6), 0, z0, Math.PI));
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
  p.push(...courseRoof(2.65, z0, w + 0.5, 1.2, d + 0.6, 5, C.TILE), roof(0, 3.78, z0, w + 0.51, 0.19, 0.36, C.TILE_D), ...gables(2.65, z0, w + 0.5, 1.2, d + 0.6, C.PLASTER), ...vergeBoards(2.66, z0, w + 0.53, 1.31, d + 0.67, C.TIMBER, 0.13));
  for (const s of [-1, 1]) p.push(...at([...gableFrame(2.68, (w + 0.5) / 2 + 0.03, 1.2 * 0.78, (d + 0.6) * 0.78, C.TIMBER, true), box(0, 2.79, (w + 0.5) / 2 + 0.036, 0.42, 0.24, 0.05, 0x2a2420)], 0, z0, (s * Math.PI) / 2));
  // Big double doors, a loft door, the hoist beam over it and the rope from the beam's tip.
  p.push(...at(quoins(w, d, 0.02, 1.46, shade(C.STONE_L, 1.1), 0.36), 0, z0));
  p.push({ ...box(0, 0, fz + 0.05, 1.3, 1.35, 0.1, C.DOOR), door: true }, box(0, 0.02, fz + 0.11, 0.05, 1.3, 0.03, C.TIMBER), box(0, 1.35, fz + 0.06, 1.62, 0.14, 0.16, C.TIMBER));
  for (const s of [-1, 1]) p.push(box(s * 0.72, 0, fz + 0.06, 0.14, 1.35, 0.14, C.TIMBER), ...[0.25, 0.98].map((y) => box(s * 0.34, y, fz + 0.105, 0.54, 0.06, 0.03, C.IRON)), brace(s * 0.6, 0.36, s * 0.08, 0.96, fz + 0.095, shade(C.DOOR, 1.35), 0.07));
  p.push(box(0, 1.75, fz + 0.08, 0.7, 0.72, 0.04, C.DOOR), box(0, 2.52, fz + 0.3, 0.12, 0.12, 0.8, C.TIMBER));
  p.push(...swinging([box(0, 1.5, fz + 0.62, 0.03, 1.02, 0.03, C.ROPE), blob(0, 1.16, fz + 0.62, 0.3, 0.42, 0.26, 0xc7b48a), box(0, 1.5, fz + 0.62, 0.09, 0.07, 0.09, shade(0xc7b48a, 0.8))], 2.52, 1.2, 0.09, 'x'));
  p.push(...crate(-1.3, 1.69, 0.5, 0.08), ...crate(-1.32, 1.69, 0.4, -0.3, 0.5), ...barrel(1.62, 1.66), ...barrel(1.05, 1.69, 0.55));
  for (const [x, z, k] of [[-0.86, 1.6, 0.95], [1.84, -0.5, 1], [1.84, -0.12, 0.9]] as const) p.push(...thing([blob(x, -0.03, z, 0.28, 0.4, 0.3, shade(0xc7b48a, k), 1), box(x, 0.35, z, 0.09, 0.08, 0.09, shade(0xc7b48a, k * 0.9), 0.4)]));
  return { parts: p };
}


/** The crop on a farm, full grown at scale 1 (townView scales it by growth and tints it by season). */
function farmCrop(): Model {
  const p: Part[] = [];
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 7; j++) {
      const x = -2.4 + i * 0.6;
      const z = -1.6 + j * 0.59 + (i % 2) * 0.1; // the last row stops at 2.2, a way along the front fence
      if ((x < 1.35 || z > -1.2) && !(x > 1.3 && z > 1.3)) p.push(box(x, 0.06, z, 0.32, 0.7, 0.3, 0xffffff)); // none in the shed or under the hayrick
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
  p.push(box(0, 0, -0.15, 1.1, 1.35, 0.2, 0x151416));
  // Two stout frames, a shake roof over them and crossed picks on the front beam.
  for (const [z, k] of [[0.0, 1], [0.62, 1.15]] as const) {
    for (const s of [-1, 1]) p.push(box(s * 0.62, 0.04, z, 0.18, 1.5, 0.18, shade(C.TIMBER, k)), brace(s * 0.56, 1.18, s * 0.26, 1.54, z, C.TIMBER_L, 0.09));
    p.push(box(0, 1.54, z, 1.56, 0.18, 0.2, shade(C.TIMBER, k)));
  }
  p.push(...at([roof(0, 1.69, 0, 1.16, 0.18, 1.86, shade(0x6d5a45, 0.68)), ...courseRoof(1.72, 0, 1.2, 0.62, 1.8, 4, 0x6d5a45, 0.016, 0.045), ...gables(1.73, 0, 1.2, 0.62, 1.8, C.TIMBER_L).slice(1), ...vergeBoards(1.73, 0, 1.23, 0.7, 1.85, C.TIMBER, 0.1).filter((q) => q.x > 0)], 0, 0.36, -Math.PI / 2));
  for (const s of [-1, 1]) p.push(brace(-s * 0.2, 1.79, s * 0.2, 2.08, 0.995 + (s > 0 ? 0.012 : 0), C.TIMBER_L, 0.045), brace(s * 0.06, 2.125, s * 0.25, 1.98, 1.0, 0x8d9298, 0.05));
  // Rails out of the mouth, an ore tub and spoil.
  for (const x of [-0.25, 0.25]) p.push(box(x, 0.065, 0.94, 0.05, 0.05, 1.88, C.IRON));
  for (let i = 0; i < 5; i++) p.push(box(0, 0.03, 0.2 + i * 0.4, 0.75, 0.04, 0.1, C.TIMBER_L));
  // The tub runs out and back a little while the miners work.
  const tub: Part[] = [box(0, 0.26, 1.35, 0.7, 0.4, 0.62, C.TIMBER_L), box(0, 0.27, 1.35, 0.74, 0.06, 0.66, C.IRON), box(0, 0.6, 1.35, 0.74, 0.05, 0.66, C.IRON)];
  for (const s of [-1, 1]) tub.push(box(s * 0.36, 0.33, 1.35, 0.03, 0.27, 0.07, C.IRON));
  for (let i = 0; i < 5; i++) tub.push(blob(-0.2 + (i % 3) * 0.2, 0.56, 1.2 + (i % 2) * 0.28, 0.26, 0.2, 0.26, shade(0x8a4b2e, 0.85 + r() * 0.3)));
  p.push(...working(tub, [0, 0, 0.2], 0.8));
  for (const x of [-0.25, 0.25]) for (const z of [1.17, 1.53]) p.push(...working([box(x, 0.115, z, 0.06, 0.15, 0.15, shade(C.IRON, 1.2))], [0, 0, 0.2], 0.8));
  for (let i = 0; i < 6; i++) p.push(blob(1.0 + r() * 0.7, 0, 0.6 + r() * 1.1, 0.3 + r() * 0.2, 0.18 + r() * 0.12, 0.3 + r() * 0.2, shade(0x7d5a44, 0.85 + r() * 0.3)));
  p.push(...lanternPost(-1.3, 1.1, 1.8));
  return { parts: p, lights: [[-1.3, 1.55, 1.1]] };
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
  p.push(cyl(0.9, 6.25, -0.9, 0.04, 1.6, C.TIMBER, 5), ...flag(0.94, 7.24, -0.9, 0.95, 0.58));
  for (let i = 0; i < 9; i++) {
    const x = -1.75 + i * 0.44;
    if (Math.abs(x) < 0.5) continue;
    p.push(cone(x, 0, -1.75, 0.11, 1.3 + r() * 0.25, C.LOG, 5), cone(-1.75, 0, x, 0.11, 1.2 + r() * 0.25, C.LOG, 5), cone(1.75, 0, x, 0.11, 1.2 + r() * 0.25, C.LOG, 5));
  }
  p.push(...crate(-1.4, 1.4, 0.42, 0.08), ...barrel(1.42, 1.42, 0.55));
  return { parts: p, lights: [[0, 5.3, 0]] };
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
  p.push(...licking([cone(0, top + 0.03, 0, 0.18, 0.55, 0xff8a2a, 5), cone(0.05, top + 0.03, -0.04, 0.13, 0.44, 0xffd060, 5, 0.6)], 0.2));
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
  p.push(...licking([cone(0, y0 + 0.6, 0, 0.42, 1.0, 0xff6a1a, 6), cone(0.12, y0 + 0.6, -0.08, 0.28, 0.75, 0xff9a30, 5), cone(-0.08, y0 + 0.62, 0.1, 0.18, 0.55, 0xffd860, 5)], 0.22));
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
  ...houseModels,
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
