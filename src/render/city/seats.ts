// 7f: the main building's first three levels (the keep is the fourth, keep.ts) and the scaffold
// round one being raised. Each fills the keep's 3 × 3 footprint (±3 m), door or open side toward
// +z. Buildings pass: everything stands within SEAT of the middle, so the scaffold clears it.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, lanternPost, log, rng, roof, shade, stones, thing } from './kit.ts';
import { archHole, archWindow, ashlar, centred, courseRoof, disc, drumStones, loop, onDrum, quoins, type Hole } from './masonry.ts';
import { bannerPole, brace, gables, ladder } from './timber.ts';

const CANVAS = 0xd9ccb0;
const CANVAS_D = 0xb9aa8a;
/** The scaffold's poles stand here; its planks reach in to SCAFFOLD - 0.17. */
const SCAFFOLD = 2.82;

/** A ridge tent: canvas over a ridge pole on two uprights, its door at the +x end. */
function ridgeTent(x: number, z: number, len: number, wid: number, h: number, ry: number, c: number): Part[] {
  const q: Part[] = [
    roof(0, 0, 0, len, h, wid, c),
    roof(0, h - 0.18, 0, len + 0.06, 0.2, 0.3, shade(c, 0.86)), // the ridge seam
    cyl(len / 2 + 0.02, 0, 0, 0.035, h + 0.25, C.TIMBER, 4),
    cyl(-len / 2 - 0.02, 0, 0, 0.035, h + 0.25, C.TIMBER, 4),
    roof(len / 2 + 0.01, 0, 0, 0.03, h * 0.7, wid * 0.42, C.WINDOW), // the open door
    box(len / 2 + 0.12, 0, wid * 0.24, 0.04, h * 0.42, 0.24, shade(c, 0.92), 0.5), // a flap tied back
  ];
  // Pegs at the corners.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.push(box(sx * (len / 2 + 0.14), 0, sz * (wid / 2 + 0.12), 0.06, 0.18, 0.06, C.LOG));
  return at(q, x, z, ry);
}

/** A stack of logs lying along x (before `at`), each row resting in the one below. */
function logStack(rows: readonly number[], len: number, rad: number, r: () => number): Part[] {
  const p: Part[] = [];
  for (const [row, n] of rows.entries()) for (let i = 0; i < n; i++) p.push(log(0, row * rad * 1.76, (i - (n - 1) / 2) * rad * 2.06, rad, len - r() * 0.05, shade(C.LOG, 0.86 + r() * 0.28), 0, 7));
  return p;
}

/** Level 0: the camp. Canvas tents and a pavilion round a fire pit and the banner pole, stores under a lean-to. */
export function seatCamp(): Model {
  const r = rng(91);
  const p: Part[] = [cyl(0, 0, 0, 2.95, 0.03, shade(C.SOIL, 0.9), 14), cyl(0, 0.02, 0.4, 1.4, 0.02, shade(C.SOIL, 0.75), 10)];
  // The pavilion at the back: a round tent with a red valance under its roof and a pennant.
  const pz = -1.3;
  p.push(cyl(0, 0, pz, 1.13, 1.27, CANVAS, 10), cyl(0, 1.04, pz, 1.21, 0.2, C.BANNER, 10), cone(0, 1.235, pz, 1.32, 1.28, shade(CANVAS, 1.04), 10));
  p.push(box(0, 0, pz + 1.08, 0.7, 1.0, 0.06, C.WINDOW));
  for (const s of [-1, 1]) p.push(box(s * 0.42, 0, pz + 1.14, 0.2, 1.02, 0.06, CANVAS_D, s * 0.5));
  p.push(cyl(0, 2.35, pz, 0.03, 0.75, C.TIMBER, 4), box(0.2, 2.85, pz, 0.36, 0.16, 0.02, C.BANNER));
  // Two ridge tents either side, their doors turned toward the fire and the front.
  p.push(...ridgeTent(-1.82, 0.28, 1.6, 1.25, 1.22, -1.27, CANVAS), ...ridgeTent(1.82, 0.28, 1.6, 1.25, 1.18, -1.87, shade(CANVAS, 0.95)));
  // The fire pit: a ring of stones, embers, a spit on two forks, logs to sit on.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    p.push(box(Math.cos(a) * 0.46, 0, 0.6 + Math.sin(a) * 0.46, 0.18, 0.15 + r() * 0.05, 0.2, shade(C.STONE_D, 0.9 + r() * 0.2), -a));
  }
  p.push(cyl(0, 0.02, 0.6, 0.34, 0.05, 0x2a2420, 8), cone(0, 0.05, 0.6, 0.26, 0.46, 0xff8a2a, 5), cone(0.07, 0.05, 0.55, 0.15, 0.32, 0xffd060, 5));
  for (const x of [-0.66, 0.66]) p.push(cyl(x, 0, 0.6, 0.03, 0.75, C.TIMBER, 4));
  p.push(log(0, 0.725, 0.6, 0.025, 1.44, C.IRON, 0, 4));
  p.push(log(0.1, 0.02, 1.5, 0.13, 1.1, C.LOG, 0.12), log(-0.85, 0.02, 1.42, 0.12, 0.7, shade(C.LOG, 0.92), -0.6));
  // The banner pole, front left.
  p.push(...bannerPole(-1.6, 2.2, 3.6));
  // Stores under a lean-to, front right: a canvas sheet from two low posts up to two tall ones.
  p.push(box(1.7, 0, 2.06, 1.45, 0.06, 0.9, C.TIMBER_L));
  for (const x of [1.05, 2.35]) p.push(cyl(x, 0, 1.67, 0.035, 1.06, C.TIMBER, 5), cyl(x, 0, 2.45, 0.035, 1.36, C.TIMBER, 5));
  p.push(centred({ s: 'box', x: 1.7, z: 2.06, w: 1.55, h: 0.04, d: 1.0, c: CANVAS_D, rx: -0.366 }, 1.22));
  p.push(...crate(1.3, 1.97, 0.4, 0.06, 0.06), ...crate(1.3, 1.97, 0.28, 0.5, 0.46), ...at(thing([blob(0, 0.03, 0, 0.32, 0.34, 0.32, 0xb8a072), blob(-0.02, 0.03, 0.27, 0.3, 0.28, 0.26, 0xa89062)]), 2.23, 1.95), ...barrel(1.81, 2.16, 0.55));
  p.push(...at(logStack([3, 2, 1], 0.5, 0.09, r), 1.66, -1.42));
  // A hurdle fence round the back, gaps at the front.
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.05 + (i / 8) * 0.9);
    p.push(box(Math.cos(a) * 2.62, 0, Math.sin(a) * 2.62, 0.82, 0.7, 0.06, shade(C.LOG, 0.92 + r() * 0.14), -a + Math.PI / 2));
  }
  p.push(...lanternPost(0.6, 2.36, 1.8));
  return { parts: p, lights: [[0, 0.5, 0.6], [0.6, 1.62, 2.36]] };
}

/** Level 1: the hall. A long timber hall on a stone sill under a steep thatch, crossed gable horns, a porch. */
export function seatHall(): Model {
  const r = rng(92);
  const L = 4.6; // along x
  const D = 3.0;
  const SILL = 0.35;
  const H = 2.05; // eaves
  const p: Part[] = [box(0, 0, 0, L + 0.25, SILL, D + 0.25, C.STONE_D)];
  for (const ry of [0, Math.PI]) p.push(...at(stones(r, -L / 2, L / 2, 0.03, SILL - 0.05, (D + 0.25) / 2, C.STONE, 7), 0, 0, ry));
  for (const ry of [-Math.PI / 2, Math.PI / 2]) p.push(...at(stones(r, -D / 2, D / 2, 0.03, SILL - 0.05, (L + 0.25) / 2, C.STONE, 5), 0, 0, ry));
  // Plank walls between posts; the front's middle post makes way for the door.
  p.push(box(0, SILL, 0, L, H - SILL, D, C.TIMBER_L));
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * (L / 4 - 0.02);
    for (const sz of [-1, 1]) if (i !== 2 || sz < 0) p.push(box(x, SILL, sz * (D / 2 + 0.03), 0.2, H - SILL, 0.12, C.TIMBER));
  }
  for (const sx of [-1, 1]) for (const z of [-D / 2 + 0.08, 0, D / 2 - 0.08]) p.push(box(sx * (L / 2 + 0.03), SILL, z, 0.12, H - SILL, 0.2, C.TIMBER));
  // Planks: thin dark seams on every face.
  for (const [len, out, n, ry] of [[L, D / 2, 24, 0], [L, D / 2, 24, Math.PI], [D, L / 2, 15, Math.PI / 2], [D, L / 2, 15, -Math.PI / 2]] as const) {
    const q: Part[] = [];
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + 0.2 + i * ((len - 0.4) / (n - 1));
      if (Math.abs(x) > 0.11) q.push(box(x, SILL + 0.05, out + 0.004, 0.02, H - SILL - 0.2, 0.01, shade(C.TIMBER, 0.8)));
    }
    p.push(...at(q, 0, 0, ry));
  }
  p.push(box(0, H - 0.12, 0, L + 0.22, 0.14, D + 0.22, shade(C.TIMBER, 0.9))); // wall plate
  // Steep thatch, ridge along x, in courses, with a capped ridge and smoke holes.
  const RH = 2.3;
  const RW = L + 0.5;
  const RD = D + 1.3;
  p.push(roof(0, H - 0.12, 0, RW - 0.06, 0.4, RD + 0.1, C.THATCH_D), ...courseRoof(H - 0.05, 0, RW, RH, RD, 4, C.THATCH, 0.035, 0.07));
  p.push(roof(0, H + RH - 0.4, 0, RW + 0.05, 0.62, 0.95, C.THATCH_D));
  for (const x of [-1.2, 1.2]) p.push(box(x, H + RH - 0.03, 0, 0.5, 0.36, 0.5, 0x3a2e24), roof(x, H + RH + 0.33, 0, 0.66, 0.24, 0.72, C.THATCH_D));
  // Gable ends: planked triangles with crossed horns over the verge.
  p.push(...gables(H - 0.05, 0, RW, RH, RD, C.TIMBER_L));
  for (const sx of [-1, 1]) {
    // The horns follow the verge down from where they cross; one stands a hair in front of the other.
    for (const s of [-1, 1]) p.push(centred({ s: 'box', x: sx * (RW / 2 + 0.03 + s * 0.012), z: s * 0.24, w: 0.07, h: 1.5, d: 0.12, c: s > 0 ? C.TIMBER : shade(C.TIMBER, 1.12), rx: -s * 0.75 }, H + RH + 0.02));
  }
  // The porch: a little gabled roof on two posts over the double doors, steps up.
  p.push({ ...box(0, SILL, D / 2 + 0.02, 1.3, 1.5, 0.08, C.DOOR), door: true }, box(0, SILL, D / 2 + 0.06, 0.04, 1.48, 0.02, shade(C.DOOR, 0.7)), box(0, SILL + 1.5, D / 2 + 0.03, 1.56, 0.14, 0.12, C.TIMBER));
  for (const x of [-0.71, 0.71]) p.push(box(x, SILL, D / 2 + 0.03, 0.12, 1.5, 0.118, C.TIMBER));
  for (const y of [0.75, 1.5]) p.push(box(0, y, D / 2 + 0.065, 1.2, 0.05, 0.03, C.IRON));
  for (const x of [-0.9, 0.9]) p.push(cyl(x, 0, D / 2 + 0.93, 0.08, 2.0, C.TIMBER, 6), box(x, 1.95, D / 2 + 0.52, 0.1, 0.1, 1.0, C.TIMBER));
  p.push(...at([roof(0, 1.98, 0, 1.1, 0.24, 2.24, C.THATCH_D), roof(0, 2.02, 0, 1.14, 0.88, 2.1, C.THATCH), roof(0.58, 2.03, 0, 0.03, 0.66, 1.6, C.TIMBER_L)], 0, D / 2 + 0.5, -Math.PI / 2));
  p.push(box(0, 0, D / 2 + 0.42, 1.6, 0.17, 0.86, C.STONE_L), box(0, 0.17, D / 2 + 0.28, 1.6, 0.16, 0.5, shade(C.STONE_L, 0.95)));
  // Small shuttered windows between the front's posts.
  for (const x of [-1.68, 1.68]) {
    p.push(box(x, 1.05, D / 2 + 0.02, 0.44, 0.44, 0.08, C.WINDOW), box(x, 1.0, D / 2 + 0.05, 0.52, 0.06, 0.14, C.TIMBER));
    for (const s of [-1, 1]) p.push(box(x + s * 0.31, 1.03, D / 2 + 0.03, 0.17, 0.48, 0.08, C.SHUTTER));
  }
  // The banner pole, split billets stacked at the end wall, barrels, a crate and lanterns by the porch.
  p.push(...bannerPole(-2.3, 2.42, 4.1, 0.34));
  p.push(...at(logStack([6, 5, 4], 0.26, 0.085, r), L / 2 + 0.23, -0.72));
  p.push(...barrel(1.72, 2.3, 0.6), ...barrel(2.26, 2.3, 0.5), ...crate(-1.72, 2.3, 0.4, 0.15));
  p.push(...lanternPost(-1.28, 2.4, 1.85), ...lanternPost(1.28, 2.4, 1.85));
  return { parts: p, lights: [[-1.28, 1.67, 2.4], [1.28, 1.67, 2.4]] };
}

/** Level 2: the manor. A stone ground floor with a jettied timber-framed upper storey, a tile roof, a stair tower. */
export function seatManor(): Model {
  const W = 4.5; // along x
  const D = 3.4;
  const G = 2.5; // stone ground floor
  const U = 2.0; // timber upper storey
  const T = C.TIMBER;
  const PL = 0xe6d8b6;
  const p: Part[] = [box(0, 0, 0, W + 0.3, 0.4, D + 0.3, C.STONE_D), box(0, 0.4, 0, W + 0.14, 0.1, D + 0.14, shade(C.STONE_D, 1.12)), box(0, 0.5, 0, W, G - 0.5, D, C.STONE)];
  p.push(...quoins(W, D, 0.52, G - 0.12, C.STONE_L));
  // The stair tower stands at the front left corner, right over the roof's corner so no eave shows through it; blocks, posts and windows stop short of it.
  const tx = -1.98;
  const tz = 1.85;
  const TR = 0.66;
  const trim = shade(C.STONE_L, 1.08);
  // Ground floor: an arched door, arched windows on all four sides, laid blocks between them.
  const DX = 0.2;
  const door: Hole = [DX - 0.74, DX + 0.74, 0, 2.5];
  const face = (seed: number, len: number, out: number, ry: number, xs: readonly number[], from = -len / 2 + 0.5, extra: readonly Hole[] = []): void => {
    const holes = [...xs.map((x) => archHole(x, 1.2, 0.36, 0.6)), ...extra];
    p.push(...at([...ashlar(seed, from, len / 2 - 0.5, 0.56, G - 0.14, out, holes), ...xs.flatMap((x) => archWindow(x, 1.2, out, 0.36, 0.6, trim))], 0, 0, ry));
  };
  face(94, W, D / 2, 0, [-0.95, 1.48], tx + TR + 0.06, [door]);
  face(95, W, D / 2, Math.PI, [-1.35, 0, 1.35]);
  face(96, D, W / 2, Math.PI / 2, [-0.65, 0.65]);
  // On the left the face runs from the back (-z is +x here) to the stair tower.
  p.push(...at([...ashlar(97, -D / 2 + 0.5 + 0.28, D / 2 - 0.5, 0.56, G - 0.14, W / 2, [archHole(0.62, 1.2, 0.36, 0.6), [-D, -tz + TR + 0.06, 0, G]]), ...archWindow(0.62, 1.2, W / 2, 0.36, 0.6, trim)], 0, 0, -Math.PI / 2).filter((q) => q.z < tz - TR - 0.02));
  // The door: two leaves under a round stone arch, iron straps, steps up.
  const dz = D / 2;
  p.push(box(DX, 0.4, dz + 0.02, 1.3, 1.25, 0.12, trim), disc(DX, 1.65, dz + 0.02, 0.65, 0.12, trim, 16));
  p.push({ ...box(DX, 0.4, dz + 0.05, 0.98, 1.25, 0.1, C.DOOR), door: true }, disc(DX, 1.65, dz + 0.05, 0.49, 0.1, C.DOOR, 16), box(DX, 0.4, dz + 0.056, 0.035, 1.7, 0.1, shade(C.DOOR, 0.6)));
  for (const y of [0.75, 1.5]) for (const s of [-1, 1]) p.push(box(DX + s * 0.26, y, dz + 0.062, 0.42, 0.06, 0.1, C.IRON));
  p.push(box(DX, 2.12, dz + 0.04, 0.2, 0.24, 0.14, C.STONE)); // the keystone
  p.push(box(DX, 0, dz + 0.42, 1.6, 0.2, 0.76, C.STONE_L), box(DX, 0.2, dz + 0.3, 1.6, 0.19, 0.46, shade(C.STONE_L, 0.95)));
  // The jetty: joist ends under the overhanging upper floor.
  const uw = W + 0.3;
  const ud = D + 0.3;
  const y0 = G + 0.16;
  const y1 = y0 + U;
  p.push(box(0, G, 0, W + 0.4, 0.16, D + 0.4, shade(T, 0.9)));
  for (let i = 0; i < 9; i++) for (const sz of [-1, 1]) p.push(box(-W / 2 + 0.2 + i * ((W - 0.4) / 8), G - 0.1, sz * (D / 2 + 0.09), 0.1, 0.11, 0.2, T));
  // Upper storey: plaster in a frame, a bay for every window, braces in the bays without one.
  p.push(box(0, y0, 0, uw, U, ud, PL));
  const storey = (len: number, out: number, bays: number, lit: readonly number[], ry: number, skip = -1): void => {
    const q: Part[] = [];
    const step = (len - 0.12) / bays;
    // Rails and posts share one depth and colour; the end walls' frame sits a touch shallower, so corners never tie.
    const z = out + (bays === 5 ? 0.015 : 0.011);
    for (const y of [y0, y0 + 0.86, y1 - 0.13]) q.push(box(0, y, z, len - (bays === 5 ? 0 : 0.01), 0.12, 0.05, T));
    for (let i = 0; i <= bays; i++) q.push(box(-len / 2 + 0.06 + i * step, y0, z, 0.12, U, 0.05, T));
    for (let i = 0; i < bays; i++) {
      if (i === skip) continue;
      const a = -len / 2 + 0.12 + i * step;
      const b = a + step - 0.12;
      const m = (a + b) / 2;
      if (lit.includes(i)) {
        q.push(box(m, y0 + 1.02, out + 0.02, 0.6, 0.74, 0.07, shade(T, 1.18)), box(m, y0 + 1.08, out + 0.03, 0.48, 0.62, 0.07, C.WINDOW), box(m, y0 + 1.085, out + 0.04, 0.04, 0.605, 0.07, T), box(m, y0 + 1.38, out + 0.038, 0.465, 0.035, 0.07, T), box(m, y0 + 0.98, out + 0.05, 0.7, 0.05, 0.14, shade(T, 1.18)));
        // A lozenge of braces under each window.
        q.push(brace(a, y0 + 0.12, m, y0 + 0.86, z, T, 0.08), brace(b, y0 + 0.12, m, y0 + 0.86, z, T, 0.08));
      } else {
        q.push(i % 2 ? brace(a, y0 + 0.98, b, y1 - 0.13, z, T) : brace(b, y0 + 0.98, a, y1 - 0.13, z, T), brace(a, y0 + 0.86, b, y0 + 0.12, z, T));
      }
    }
    p.push(...at(q, 0, 0, ry));
  };
  storey(uw, ud / 2, 5, [1, 2, 3], 0, 0);
  storey(uw, ud / 2, 5, [1, 3], Math.PI);
  storey(ud, uw / 2, 4, [1, 2], Math.PI / 2);
  storey(ud, uw / 2, 4, [1, 2], -Math.PI / 2, 0);
  // Tile roof, ridge along x, plastered gables with a frame, a dormer front and back, a chimney.
  const RH = 1.9;
  const RW = uw + 0.2;
  const RD = ud + 0.6;
  p.push(roof(0, y1 - 0.1, 0, RW - 0.05, 0.3, RD + 0.06, C.TILE_D), ...courseRoof(y1 - 0.04, 0, RW, RH, RD, 6, C.TILE, 0.018, 0.045), roof(0, y1 + RH - 0.2, 0, RW + 0.03, 0.34, 0.46, C.TILE_D), ...gables(y1 - 0.04, 0, RW, RH, RD, PL));
  for (const [x, ry] of [[0.55, 0], [0.4, Math.PI]] as const) {
    p.push(...at([
      box(0, y1 + 0.45, 0.85, 0.86, 0.85, 0.95, PL), box(0, y1 + 0.9, 1.3, 0.5, 0.34, 0.08, C.WINDOW), box(0, y1 + 0.9, 1.31, 0.04, 0.335, 0.08, T), box(0, y1 + 0.85, 1.32, 0.62, 0.05, 0.12, T),
      box(-0.4, y1 + 0.45, 1.3, 0.09, 0.85, 0.1, T), box(0.4, y1 + 0.45, 1.3, 0.09, 0.85, 0.1, T), box(0, y1 + 1.24, 1.3, 0.88, 0.07, 0.097, T),
      ...at([...courseRoof(y1 + 1.3, 0, 1.44, 0.5, 1.1, 2, C.TILE, 0.018, 0.045), roof(0.72, y1 + 1.31, 0, 0.04, 0.36, 0.8, PL)], 0, 0.74, -Math.PI / 2),
    ], x, 0, ry));
  }
  p.push(box(1.62, y1 + 0.3, -0.62, 0.58, RH + 0.35, 0.58, C.STONE), box(1.62, y1 + RH + 0.65, -0.62, 0.7, 0.12, 0.7, C.STONE_L), box(1.62, y1 + RH + 0.4, -0.62, 0.64, 0.08, 0.64, C.STONE_D));
  for (const s of [-0.14, 0.14]) p.push(cyl(1.62 + s, y1 + RH + 0.77, -0.62, 0.09, 0.26, C.TILE_D, 6));
  // The stair tower: laid stone, loops winding up it, a corbelled head under a slate cap and a banner.
  p.push(cyl(tx, 0, tz, TR + 0.1, 0.45, C.STONE_D, 12, 0.94), cyl(tx, 0.45, tz, TR, y1 + 0.25, C.STONE, 12), cyl(tx, y1 + 0.42, tz, TR + 0.05, 0.12, C.STONE_L, 12), cyl(tx, y1 + 0.54, tz, TR + 0.08, 0.2, C.STONE_D, 12));
  const loops: [number, number][] = [[0, 1.3], [10, 2.9], [0, 4.1]]; // face, height
  p.push(...drumStones(98, tx, tz, TR, 12, 0.55, y1 + 0.35, 0.5, (f, y) => loops.some(([g, h]) => g === f && y > h - 0.45 && y < h + 0.7)));
  for (const [f, y] of loops) p.push(...onDrum(loop(0, y, 0, 0.55, C.STONE_L), tx, tz, TR, 12, f));
  p.push(cone(tx, y1 + 0.74, tz, TR + 0.13, 1.75, C.SLATE, 12), cone(tx, y1 + 1.98, tz, 0.26, 0.55, C.SLATE_D, 12), cyl(tx, y1 + 2.4, tz, 0.035, 0.95, T, 5), box(tx + 0.3, y1 + 2.9, tz, 0.56, 0.36, 0.03, C.BANNER), blob(tx, y1 + 3.33, tz, 0.11, 0.11, 0.11, C.GOLD));
  // Lanterns by the steps, stores along the front and the back.
  p.push(...lanternPost(-0.76, 2.4, 2.0), ...lanternPost(1.16, 2.4, 2.0), ...barrel(1.72, 2.15, 0.6), ...barrel(2.28, 2.18, 0.5), ...crate(1.5, -2.16, 0.45, 0.1), ...crate(2.05, -2.14, 0.4, -0.12), ...barrel(-1.7, -2.16, 0.55));
  return { parts: p, lights: [[-0.76, 1.82, 2.4], [1.16, 1.82, 2.4]] };
}

/** A raise under way: scaffold poles and planks round the old level, a ladder, a hoist, stacked stone and timber. */
export function raiseScaffold(): Model {
  const r = rng(96);
  const p: Part[] = [];
  const S = SCAFFOLD;
  const H = 5.65;
  for (const x of [-S, -S / 3, S / 3, S]) for (const z of [-S, S]) p.push(cyl(x, 0, z, 0.06, H, C.TIMBER_L, 5));
  for (const z of [-S / 3, S / 3]) for (const x of [-S, S]) p.push(cyl(x, 0, z, 0.06, H, C.TIMBER_L, 5));
  // The first deck clears the head of anybody at the door.
  const plank = shade(C.TIMBER_L, 1.1);
  for (const y of [2.0, 3.4, 4.8]) {
    for (const s of [-S, S]) {
      p.push(box(0, y, s, 2 * S + 0.34, 0.06, 0.34, plank), box(s, y, 0, 0.34, 0.06, 2 * S - 0.36, plank));
      p.push(box(0, y + 0.7, s, 2 * S, 0.05, 0.05, C.TIMBER_L), box(s, y + 0.7, 0, 0.05, 0.05, 2 * S, C.TIMBER_L));
    }
  }
  // Cross braces on the long faces.
  for (const z of [-S - 0.045, S + 0.045]) for (const [a, b] of [[-S, -S / 3], [S / 3, S]] as const) p.push(brace(a, 0.1, b, 1.96, z, C.TIMBER_L, 0.07), brace(a, 2.1, b, 3.36, z, C.TIMBER_L, 0.07));
  // A ladder up the front to the second deck, a hoist with a rope, materials on the ground clear of the door.
  p.push(...ladder(1.4, S + 0.5, 3.75, 0.32));
  p.push(cyl(-S, H, -S, 0.05, 1.0, C.TIMBER, 4), box(-S + 0.6, H + 0.9, -S, 1.3, 0.1, 0.1, C.TIMBER), cyl(-S + 1.2, H + 0.24, -S, 0.015, 0.68, C.ROPE, 3), box(-S + 1.2, H + 0.05, -S, 0.3, 0.2, 0.3, C.CUT));
  for (let i = 0; i < 5; i++) p.push(box(-2.4 + (i % 3) * 0.42 + (i > 2 ? 0.2 : 0), i > 2 ? 0.28 : 0, S + 0.3, 0.38, 0.28, 0.32, shade(C.CUT, 0.9 + r() * 0.2)));
  p.push(...at(logStack([3, 2], 0.95, 0.08, r), 2.24, S + 0.32));
  return { parts: p };
}
