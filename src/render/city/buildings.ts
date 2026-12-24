// Every building model, code-built from parts (M3b). Each model sits on its footprint centred
// at the origin, front (door) toward +z. Walls are a centre post plus one arm per wall
// neighbour (src/render/townView.ts places them), so straight runs, corners and T-joins all
// meet. Props (barrels, carts, log and stone piles, fences, lantern posts) stay inside the
// footprint so units never walk through them.

import type { Part } from '../props.ts';
import { at, blob, box, C, cone, cyl, lanternPost, log, rng, roof, shade, thing } from './kit.ts';
import { keepParts } from './keep.ts';
import { GATE_LAMPS, gatehouseDoorParts, gatehouseParts } from './gatehouse.ts';
import { gateTimber } from './timberGate.ts';
import { mine, quarry } from './digs.ts';
import { storehouse } from './stores.ts';
import { outpost, scoutPost } from './lookouts.ts';
import { towerLifts, wallModels, type WallModel } from './wallLooks.ts';
import type { Deposit } from '../../sim/config.ts';
import { grandOf } from '../../sim/grand.ts';
import type { Building } from '../../sim/types.ts';
import { orePile, stonePile } from './rocks.ts';
import { houseModels, stack, win } from './houses.ts';
import { breweryModels } from './brewery.ts';
import { gothicChurch } from './church.ts';
import { morgueModels } from './morgue.ts';
import { civicModels } from './civic.ts';
import { coachingInn } from './inn.ts';
import { greatBarracks, greatTower, stoneShop, upScaffold, warehouse } from './bettered.ts';
import { homeModels } from './homes.ts';
import { flag, licking, litPanes, type Fx } from './moving.ts';
import { raiseScaffold, seatCamp, seatHall, seatManor } from './seats.ts';
import { cropModels } from './crops.ts';
import { penModels } from './pens.ts';
import { stable } from './horseYard.ts';
import { farmsteadModels } from './farmstead.ts';
import { hutModels } from './huts.ts';
import { coppersmith, forge, mint } from './forges.ts';
import { tradeModels } from './trading.ts';
import { barracks, camp, smelter, smithy, woodcutter } from './worksites.ts';
import { brace, gables, rod, vergeBoards } from './timber.ts';
import { siteModels } from './rising.ts';
import { builderHut, ruinModels } from './builderHut.ts';
import { sorted } from './wearing.ts';
import { ashlar, centred, courseRoof, loop, loopHole } from './masonry.ts';

export interface Model {
  parts: Part[];
  /** Night lights (glow sprites), local positions. */
  lights?: [number, number, number][];
  /** Round 2: where smoke, flames or sparks rise (drawn by buildingFx.ts). */
  fx?: Fx[];
  /** 7p: parts that only show once it has worn (city/wearing.ts); `parts` is the building new. */
  worn?: Part[];
}

// ---------- grim: keep, walls, gate, tower ----------

function keep(): Model {
  return { parts: keepParts(), lights: [[-1.35, 1.95, 2.87], [1.35, 1.95, 2.87]],
    fx: [-1.52, 1.52].flatMap((x) => [-0.2, 0.2].map((z) => ({ k: 'smoke' as const, p: [x, 11.5, z] as [number, number, number], when: 'hearth' as const }))) };
}

const WALL_H = 2.7;
const WALL_T = 1.3;
/** Round 3: the wall walk's level; the parapets rise from here to WALL_H, the merlons above. */
const WALK_Y = 2.2;
const PARAPET_T = 0.26;

/** The base every wall piece shares: a stepped, battered plinth with a damp band. */
function plinth(cx: number, w: number, d: number, down = 0): Part[] {
  return [
    box(cx, -down, 0, w, 0.32 + down, d + 0.26, C.STONE_D),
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
    for (const sx of [-1, 1]) p.push(box(sx * 0.3, 1.08, -0.12, 0.06, 0.2, 0.15, C.IRON));
  }
  return { parts: p };
}

/** The stone gatehouse's doors, shut across the passage or swung open against the piers. */
const gatehouseDoors = (open: boolean): Model => ({ parts: gatehouseDoorParts(open) });

/** Gatehouse: passage along z, walls join on ±x (7c: the doors are their own models, open or shut). */
const gate = (): Model => ({ parts: gatehouseParts(), lights: GATE_LAMPS });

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


// ---------- M5: the economy's buildings and building sites ----------




/** A deposit tile (townView scales it by what's left): `rocks.ts`. 7e: told apart by shape, not only colour, so each reads from the overhead camera. */
const depositRocks = (kind: Deposit): Model => ({ parts: kind === 'stone' ? stonePile() : orePile(kind) });

// ---------- M6: outposts and bandit camps ----------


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
export const BRAZIER_LIFT: Record<string, number> = { ...towerLifts('A'), tower: 9.0 };

/** 9g: how high each tower's parapet runs (m), for the banners on a built-up one. */
const RAILS = { towerWall: [4.6, 6.0], towerTimber: [4.1, 4.9], towerLookout: [4.9, 5.45] } as const satisfies Record<string, readonly [number, number]>;
type Tower = keyof typeof RAILS;
/** 9g: the built-up towers, made from the plain ones a clan wears. */
export const greatTowers = (of: Record<Tower, Model>): Record<`${Tower}Great`, Model> =>
  Object.fromEntries((Object.keys(RAILS) as Tower[]).map((k) => [`${k}Great`, sorted(greatTower(of[k], [...RAILS[k]], k !== 'towerWall'))])) as Record<`${Tower}Great`, Model>;
const plainWalls = wallModels('B', 'A') as Record<WallModel, Model>;

export const MODELS = {
  keep: keep(),
  seatCamp: seatCamp(),
  seatHall: seatHall(),
  seatManor: seatManor(),
  raiseScaffold: raiseScaffold(),
  wallCore: wallCore(),
  wallArm: wallArm(),
  wallArmDiag: wallArm(Math.SQRT2),
  palisadeCore: palisadeCore(),
  palisadeArm: palisadeArm(),
  palisadeArmDiag: palisadeArm(Math.SQRT2),
  gate: gate(),
  gateDoorsShut: gatehouseDoors(false),
  gateDoorsOpen: gatehouseDoors(true),
  gateTimber: gateTimber(),
  ...plainWalls, // 7m: the default clan's; clanWalls.ts puts on another's
  gateLeavesShut: gateLeaves(false),
  gateLeavesOpen: gateLeaves(true),
  tower: tower(),
  ...houseModels,
  ...homeModels, // 9g
  storehouseGreat: warehouse(),
  barracksGreat: greatBarracks(),
  windmillGreat: stoneShop(farmsteadModels.windmill, 2),
  bakeryGreat: stoneShop(farmsteadModels.bakery, 2),
  smokehouseGreat: stoneShop(hutModels.smokehouse, 2, true),
  breweryGreat: stoneShop(breweryModels.brewery, 2),
  smelterGreat: stoneShop(smelter(), 2),
  smithyGreat: stoneShop(smithy(), 2),
  forgeGreat: stoneShop(forge(), 2),
  coppersmithGreat: stoneShop(coppersmith(), 2),
  mintGreat: stoneShop(mint(), 2),
  weaverGreat: stoneShop(tradeModels.weaver, 2),
  ...greatTowers(plainWalls),
  upScaffold1: upScaffold(1),
  upScaffold2: upScaffold(2),
  upScaffold3: upScaffold(3),
  ...civicModels,
  churchGrand: gothicChurch(),
  tavernGrand: coachingInn(),
  ...breweryModels,
  ...morgueModels, // 9m
  woodcutter: woodcutter(),
  forester: forester(),
  builder: builderHut(),
  ...ruinModels,
  quarry: quarry(),
  storehouse: storehouse(),
  ...farmsteadModels,
  ...hutModels,
  ...penModels, // 9p-b
  ...cropModels,
  mine: mine(),
  smelter: smelter(),
  smithy: smithy(),
  forge: forge(),
  coppersmith: coppersmith(),
  mint: mint(),
  ...tradeModels, // 9f
  barracks: barracks(),
  stable: stable(),
  scoutpost: scoutPost(),
  ...siteModels, // 9i
  stoneRocks: depositRocks('stone'),
  oreRocks: depositRocks('ore'),
  coalRocks: depositRocks('coal'),
  copperRocks: depositRocks('copper'),
  goldRocks: depositRocks('goldore'),
  outpost: outpost(),
  lamp: lampPost(),
  wallTorch: wallTorch(),
  brazierWall: brazierWall(),
  brazierTop: brazierTop(),
  camp: camp(),
  campRuin: campRuin(),
} satisfies Record<string, Model>;
for (const k of Object.keys(MODELS) as (keyof typeof MODELS)[]) MODELS[k] = sorted(MODELS[k]);

export type ModelName = keyof typeof MODELS;
/** 9g: the homes by grade: huts, cottages (the four houses), stone houses. */
export const HOMES: readonly (readonly ModelName[])[] = [['hutA', 'hutB', 'hutC'], ['houseA', 'houseB', 'houseC', 'houseD'], ['stoneHouseA', 'stoneHouseB', 'stoneHouseC']];
/** 7f: the main building's model at each level (camp, hall, manor, keep). */
export const SEAT_MODELS: ModelName[] = ['seatCamp', 'seatHall', 'seatManor', 'keep'];
/** Which house a building's id draws, at its grade. */
export const houseOf = (id: number, grade: number): ModelName => {
  const of = HOMES[grade] ?? HOMES[0]!;
  return of[(id * 7 + (id >> 2)) % of.length]!;
};
/** 9g: the model of a finished building that isn't the main building, a wall, a gate or a tower: by its grade. */
export const modelOf = (b: Pick<Building, 'id' | 'kind' | 'grade'>): ModelName => (b.kind === 'house' ? houseOf(b.id, b.grade) : ((b.grade ? (grandOf(b) ? `${b.kind}Grand` : `${b.kind}Great`) : b.kind) as ModelName));
