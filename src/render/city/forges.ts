// 9e: the forge (steel from iron and coal), the coppersmith's shop and the
// mint. Footprints of 2x2 tiles (4 m), fronts to +z, like the smithy and the smelter in worksites.ts.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { finial } from './homes.ts';
import { door, foot, frame, stack, storey, win } from './houses.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, rng, shade, thing } from './kit.ts';
import { archHole, archWindow, ashlar, centred, disc, drumStones, loop, onDrum, quoins } from './masonry.ts';
import { pointCover } from './roofing.ts';
import { flames, flag, litPanes, swinging, working } from './moving.ts';
import { gableFrame, gables, rod } from './timber.ts';
import { gabled, planks } from './worksites.ts';

const BRICK = 0x9c5a42;
const STEEL = 0xa9b6c6;
const COPPER = 0xc8703c;
const COPPER_L = 0xe39a5e;
const VERDIGRIS = 0x5f9c86;
const COAL = 0x1f1e22;

/** Where the forge's man stands, facing its back: his anvil is under the hammer from here (as SMITH in villagerLife.ts). */
export const FORGE_MAN = [0.95, 0.95] as const;

/** Where the anvil stands from a smith who faces the back. */
const ANVIL = [0.17, -0.53] as const;

/**
 * The forge: a brick bottle kiln with a deep stone mouth, and a slate-roofed shed over a trip hammer
 * (owner: "I liked the original design just refine it. Don't worry about the animated fire but keep
 * the smoke"). It smokes all the time, thicker and darker while the smith works.
 */
export function forge(great = false): Model {
  const r = rng(91);
  const T = C.TIMBER;
  const p: Part[] = [box(0, 0, 0, 3.8, 0.04, 3.8, shade(C.STONE_D, 0.72))];
  // Worn flagstones across the yard.
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) if (r() < 0.75) p.push(box(-1.5 + i * 0.75, 0.04, 0.62 + j * 0.46, 0.66, 0.014 + r() * 0.012, 0.38, shade(C.STONE_D, 0.86 + r() * 0.3)));
  // The kiln: a stone drum, then brick drawn in to a neck, hooped with iron.
  const kx = -0.8;
  const kz = -0.72;
  const R = 1.02;
  p.push(cyl(kx, 0, kz, R, 0.62, C.STONE_D, 14), cyl(kx, 0.62, kz, R + 0.05, 0.1, C.STONE_L, 14));
  // Dressed blocks round the drum, one to a face, save behind the mouth.
  for (let i = 1; i < 13; i++) for (let k = 0; k < 2; k++) p.push(...at([box(0, 0.05 + k * 0.285, R * Math.cos(Math.PI / 14), 0.41, 0.265, 0.05, shade(C.STONE_L, 0.8 + r() * 0.24))], kx, kz, ((i + 0.5) * Math.PI) / 7));
  const up = great ? 0.6 : 0; // 9g, 11e: a taller neck, and a second kiln where the coal was
  const rings: [number, number, number, number][] = [[0.72, 1.0, 0.94, 0.9], [1.72, 0.7, 0.9, 0.7], [2.42, 0.7, 0.7, 0.46], [3.12, 0.85 + up, 0.46, 0.38]];
  for (const [i, [y, h, r0, r1]] of rings.entries()) {
    const n = Math.round(h / 0.17);
    // Courses of brick, each a hair in from the one below, alternating in tone.
    for (let k = 0; k < n; k++) {
      const a = r0 + ((r1 - r0) * k) / n;
      const b = r0 + ((r1 - r0) * (k + 1)) / n;
      p.push(cyl(kx, y + (k * h) / n, kz, a + (k % 2 ? 0 : 0.012), h / n, shade(BRICK, (k + i) % 2 ? 0.86 : 1.06), 14, b / a));
    }
  }
  for (const [y, rad] of [[1.16, 0.935], [1.98, 0.84], [2.66, 0.64]] as const) p.push(cyl(kx, y, kz, rad, 0.07, C.IRON, 14));
  // Clasps on the hoops, and two spy holes with the glow behind them.
  for (const [y, rad] of [[1.16, 0.935], [1.98, 0.84], [2.66, 0.64]] as const) for (const a of [-0.67, 0.67]) p.push(...at([box(0, y - 0.025, rad - 0.01, 0.1, 0.12, 0.07, shade(C.IRON, 1.35))], kx, kz, a));
  for (const a of [-0.67, 0.67]) p.push(...at([box(0, 1.4, 0.87, 0.26, 0.26, 0.1, C.STONE_L), box(0, 1.46, 0.885, 0.13, 0.14, 0.1, 0xff8a2c)], kx, kz, a));
  // The top: courses stepped out to a stone rim.
  p.push(cyl(kx, 3.79 + up, kz, 0.43, 0.09, shade(BRICK, 1.12), 14), cyl(kx, 3.88 + up, kz, 0.47, 0.09, shade(BRICK, 0.84), 14), cyl(kx, 3.97 + up, kz, 0.52, 0.12, C.STONE_L, 14), cyl(kx, 4.09 + up, kz, 0.36, 0.015, 0x15110f, 12));
  // The mouth: a deep arch of dressed stone, dark inside, a banked bed of coals behind an iron grate.
  const mz = kz + R;
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) p.push(box(kx + s * 0.39, 0.04 + k * 0.3, mz + 0.1, k % 2 ? 0.2 : 0.24, 0.3, 0.52, shade(C.STONE_L, k % 2 ? 0.9 : 1.04)));
  p.push(box(kx, 0.04, mz - 0.02, 0.6, 1.2, 0.08, 0x1d1613), box(kx, 0.04, mz + 0.12, 0.58, 0.2, 0.4, C.STONE_D));
  p.push(box(kx, 0.24, mz + 0.15, 0.54, 0.06, 0.3, 0xff6a1c), box(kx, 0.24, mz + 0.06, 0.5, 0.24, 0.16, 0xf2551a), box(kx, 0.24, mz + 0.09, 0.3, 0.17, 0.2, 0xffb347));
  for (let i = 0; i < 7; i++) p.push(blob(kx - 0.21 + i * 0.07, i % 2 ? 0.26 : 0.4, mz + (i % 2 ? 0.25 : 0.12), 0.13, 0.1, 0.12, i % 3 ? COAL : 0xffc558));
  for (let i = 0; i < 5; i++) p.push(box(kx - 0.2 + i * 0.1, 0.24, mz + 0.335, 0.022, 0.17, 0.022, C.IRON));
  p.push(box(kx, 0.41, mz + 0.335, 0.54, 0.03, 0.035, C.IRON));
  for (let i = 0; i < 9; i++) {
    const a = ((i - 4) / 4) * 1.42;
    const key = i === 4;
    p.push(centred({ s: 'box', x: kx + Math.sin(a) * 0.39, z: mz + (key ? 0.12 : 0.1), w: 0.16, h: key ? 0.27 : 0.2, d: i % 2 ? 0.49 : 0.52, c: shade(C.STONE_L, key ? 1.12 : i % 2 ? 0.9 : 1.04), rz: -a }, 0.94 + Math.cos(a) * 0.39));
  }
  p.push(box(kx, 0.04, mz + 0.55, 1.06, 0.1, 0.38, C.STONE));
  // The shed over the hammer: posts on pads, a slate roof, boards to the back and the right.
  const hx = 1.12;
  const zb = -1.62;
  const zf = -0.12;
  for (const x of [0.5, 1.74]) for (const z of [zb, zf]) p.push(box(x, 0.04, z, 0.24, 0.16, 0.24, C.STONE), box(x, 0.2, z, 0.15, 1.75, 0.15, T));
  for (const z of [zb, zf]) p.push(box(hx, 1.95, z, 1.4, 0.14, 0.15, T));
  p.push(...at(planks(-0.55, 0.55, 0.04, 1.95, 1.62, C.TIMBER_L), hx, 0, Math.PI));
  p.push(...at(planks(-0.68, 0.68, 0.04, 1.95, 0.61, C.TIMBER_L), hx, (zb + zf) / 2, Math.PI / 2));
  p.push(...at([...gabled(2.07, 0, 1.96, 0.78, 1.62, 5, C.SLATE, T), ...gables(2.08, 0, 1.96, 0.78, 1.62, C.TIMBER_L)], hx, (zb + zf) / 2, 0).filter((q) => q.x + q.w / 2 > 0.1));
  // Tongs and hammers on a rail along the back.
  p.push(box(hx, 1.5, zb + 0.09, 1.1, 0.07, 0.1, T));
  for (let i = 0; i < 4; i++) {
    const x = hx - 0.4 + i * 0.26;
    p.push(box(x, 1.02, zb + 0.155, 0.035, 0.56, 0.035, i % 2 ? C.TIMBER_L : C.IRON), i % 2 ? box(x, 0.94, zb + 0.155, 0.17, 0.1, 0.08, C.IRON) : box(x, 0.97, zb + 0.155, 0.09, 0.07, 0.04, shade(C.IRON, 1.3)));
  }
  // The trip hammer: a beam between two cheeks, an iron head that beats while he works, a block under it.
  const bz = -1.05;
  for (const s of [-1, 1]) p.push(box(1.42, 0.04, bz + s * 0.17, 0.16, 1.02, 0.1, T));
  p.push(rod([1.42, 0.92, bz - 0.2], [1.42, 0.92, bz + 0.2], 0.035, C.IRON, 6));
  p.push(...working([box(1.08, 0.86, bz, 1.0, 0.13, 0.15, C.TIMBER_L), box(0.68, 0.6, bz, 0.24, 0.5, 0.21, C.IRON)], [0, 0.06, 0], 5.2));
  p.push(cyl(0.7, 0.04, bz, 0.21, 0.24, C.LOG, 9), box(0.7, 0.28, bz, 0.3, 0.16, 0.26, shade(C.IRON, 1.2)));
  // His anvil out front, a white-hot bar on it, and the quench trough.
  const ax = FORGE_MAN[0] + ANVIL[0];
  const az = FORGE_MAN[1] + ANVIL[1];
  p.push(cyl(ax, 0.04, az, 0.23, 0.34, C.LOG, 9), box(ax, 0.38, az, 0.3, 0.09, 0.2, C.IRON), box(ax, 0.47, az, 0.17, 0.09, 0.14, C.IRON), box(ax - 0.02, 0.56, az, 0.54, 0.11, 0.19, shade(C.IRON, 1.25)), box(ax - 0.12, 0.67, az, 0.26, 0.035, 0.05, 0xffb45a));
  p.push(...thing([box(1.66, 0.04, 1.2, 0.36, 0.34, 0.9, C.TIMBER_L), box(1.66, 0.3, 1.2, 0.26, 0.09, 0.78, 0x4d6a78)]));
  // Coal in a boarded bay, and steel stacked crosswise, blue beside the smelter's iron.
  const cz = 1.32;
  if (great) {
    const [x, z] = [-1.34, 1.36];
    p.push(cyl(x, 0, z, 0.52, 0.34, C.STONE_D, 12), cyl(x, 0.34, z, 0.55, 0.07, C.STONE_L, 12));
    for (const [y, h, r0, r1, n] of [[0.41, 0.75, 0.49, 0.44, 3], [1.16, 0.6, 0.44, 0.25, 3], [1.76, 0.6, 0.25, 0.2, 2]] as const) for (let k = 0; k < n; k++) {
      const [a, b] = [r0 + ((r1 - r0) * k) / n, r0 + ((r1 - r0) * (k + 1)) / n];
      p.push(cyl(x, y + (k * h) / n, z, a + (k % 2 ? 0 : 0.012), h / n, shade(BRICK, k % 2 ? 0.86 : 1.06), 12, b / a));
    }
    p.push(cyl(x, 0.9, z, 0.485, 0.06, C.IRON, 12), cyl(x, 1.7, z, 0.31, 0.06, C.IRON, 12), cyl(x, 2.36, z, 0.28, 0.1, C.STONE_L, 12), cyl(x, 2.46, z, 0.19, 0.015, 0x15110f, 10));
    p.push(box(x, 0.04, z + 0.47, 0.5, 0.6, 0.16, C.STONE_L), box(x, 0.12, z + 0.53, 0.3, 0.38, 0.06, 0x1d1613), box(x, 0.13, z + 0.55, 0.24, 0.14, 0.05, 0xff8a2c));
  } else p.push(box(-1.34, 0.04, cz + 0.42, 0.98, 0.32, 0.07, C.TIMBER_L), box(-1.8, 0.04, cz + 0.02, 0.07, 0.38, 0.8, C.TIMBER_L), box(-0.84, 0.04, cz + 0.12, 0.07, 0.26, 0.6, C.TIMBER_L));
  if (!great) for (let i = 0; i < 9; i++) p.push(blob(-1.58 + (i % 3) * 0.23 + r() * 0.05, i > 5 ? 0.18 : 0.0, cz - 0.16 + Math.floor((i % 6) / 3) * 0.27, 0.34, 0.28, 0.32, shade(COAL, 0.8 + r() * 0.9)));
  for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) {
    const c = shade(STEEL, 0.86 + r() * 0.2);
    p.push(k % 2 ? box(-0.28, 0.04 + k * 0.08, 1.26 + i * 0.18, 0.52, 0.08, 0.13, c) : box(-0.46 + i * 0.18, 0.04 + k * 0.08, 1.44, 0.13, 0.08, 0.52, c));
  }
  const smoke: [number, number, number] = [kx, 4.2 + up, kz];
  return {
    parts: p,
    lights: [[kx, 0.55, mz + 0.2]],
    fx: [{ k: 'smoke', p: smoke, size: 1.7 }, { k: 'smoke', p: smoke, dark: true, size: 2.4, when: 'work' }, ...(great ? [{ k: 'smoke' as const, p: [-1.34, 2.6, 1.36] as [number, number, number], size: 1.1, when: 'work' as const }] : []), { k: 'sparks', p: [ax - 0.1, 0.76, az], when: 'work' }],
  };
}

/** A round pot or pan of beaten copper standing at y: its belly, a rolled rim, the dark inside. */
const pot = (x: number, y: number, z: number, r: number, h: number, c: number = COPPER): Part[] => [cyl(x, y, z, r * 0.82, h, c, 10, 1.22), cyl(x, y + h, z, r * 1.06, 0.03, shade(c, 1.2), 10), cyl(x, y + h + 0.03, z, r * 0.88, 0.008, 0x4a2b1c, 10)];

/** `great` (9g, 11e): a cupola twice the size, in bright copper. */
/** The coppersmith's: a framed shop with a counter of bright pots under an awning, a copper cupola gone green, a great cauldron on its fire. */
export function coppersmith(great = false): Model {
  const r = rng(97);
  const T = C.TIMBER;
  const W = 3.0;
  const D = 2.0;
  const cz = -0.62;
  const F = 0.3;
  const H = 2.3;
  const zf = cz + D / 2;
  const body: Part[] = [...foot(r, W, D, F, C.WARM), ...storey(F, H, W, D, C.PLASTER, T)];
  body.push(...frame(F, H, W, D / 2, [[1, 'd'], [1.75, 'd']], T), ...at(frame(F, H, W, D / 2, [[1, '/'], [1, 'b'], [1, '\\']], T), 0, 0, Math.PI));
  for (const s of [-1, 1]) body.push(...at([...frame(F, H, D, W / 2, [[1, 'b'], [1, 'b']], T)], 0, 0, (s * Math.PI) / 2));
  // The door on the left, the shop's wide window on the right with its counter let down.
  body.push(...door(-0.92, F, D / 2, T, C.WARM), ...win(0.6, 1.5, D / 2, { t: T, w: 1.3, h: 0.66, lights: 4 }));
  const p: Part[] = at(body, 0, cz);
  p.push(box(0.6, 0.98, zf + 0.27, 1.56, 0.07, 0.5, C.TIMBER_L), ...[-0.02, 1.22].map((x) => rod([x, 0.62, zf + 0.02], [x, 0.98, zf + 0.44], 0.035, T, 4)));
  for (const [x, rad, h, c] of [[0.06, 0.13, 0.2, COPPER], [0.4, 0.1, 0.14, COPPER_L], [0.72, 0.15, 0.24, COPPER], [1.1, 0.12, 0.13, COPPER_L]] as const) p.push(...pot(x, 1.05, zf + 0.3, rad, h, c));
  // The awning: striped boards on two poles, pans hung from its edge.
  for (const x of [-0.24, 1.46]) p.push(box(x, 0, zf + 0.86, 0.08, 1.84, 0.08, T));
  p.push(box(0.61, 1.84, zf + 0.86, 1.84, 0.08, 0.09, T));
  for (let i = 0; i < 7; i++) p.push(centred({ s: 'box', x: -0.17 + i * 0.26, z: zf + 0.54, w: 0.256, h: 0.05, d: 0.98, c: i % 2 ? 0xd9c9a2 : 0x2f6d62, rx: 0.34 }, 2.09));
  for (const [i, x] of [0.02, 0.42, 0.82, 1.2].entries()) p.push(...swinging([box(x, 1.52, zf + 0.86, 0.03, 0.32, 0.02, C.IRON), disc(x, 1.42, zf + 0.86, i % 2 ? 0.12 : 0.15, 0.05, i % 2 ? COPPER_L : COPPER, 12)], 1.84, 0.5, 0.03, 'x'));
  // The tiled roof, and on its ridge a cupola in sheet copper gone green, with a gilt ball.
  p.push(...gabled(H, cz, W + 0.5, 1.35, D + 0.62, 6, C.TILE, T), ...gables(H + 0.01, cz, W + 0.36, 1.33, D + 0.5, C.PLASTER));
  for (const s of [-1, 1]) p.push(...at(gableFrame(H + 0.05, (W + 0.36) / 2 + 0.03, 1.0, 1.9, T), 0, cz, (s * Math.PI) / 2));
  const ux = 0.62;
  const [uw, uh, cap] = great ? [0.94, 1.28, COPPER] : [0.6, 0.94, VERDIGRIS]; // how wide, how tall, its sheet copper
  const uy = H + 0.95 + uh;
  p.push(box(ux, H + 0.95, cz, uw, uh, uw, C.TIMBER_L));
  for (let f = 0; f < 4; f++) p.push(...at(Array.from({ length: great ? 6 : 3 }, (_, i) => box(0, uy - 0.16 - i * 0.09, uw / 2 + 0.005, uw - 0.16, 0.05, 0.05, shade(T, 0.8))), ux, cz, (f * Math.PI) / 2));
  if (great) p.push(box(ux, uy - 0.01, cz, 1.14, 0.08, 1.14, shade(COPPER, 0.7)), cyl(ux, uy + 0.06, cz, 0.72, 0.08, COPPER_L, 8), cyl(ux, uy + 0.13, cz, 0.68, 0.34, cap, 8, 0.8), cyl(ux, uy + 0.46, cz, 0.55, 0.05, COPPER_L, 8), cone(ux, uy + 0.5, cz, 0.52, 0.85, shade(cap, 0.9), 8), blob(ux, uy + 1.27, cz, 0.22, 0.22, 0.22, C.GOLD, 1));
  else p.push(box(ux, H + 1.88, cz, 0.78, 0.07, 0.78, shade(VERDIGRIS, 0.8)), cone(ux, H + 1.95, cz, 0.5, 0.74, cap, 8), cyl(ux, H + 1.93, cz, 0.54, 0.07, shade(VERDIGRIS, 1.2), 8, 0.96), blob(ux, H + 2.63, cz, 0.17, 0.17, 0.17, C.GOLD, 1));
  p.push(...stack(-1.05, cz - 0.45, H + 0.3, H + 1.75, 0.48, 0.44, BRICK, 2));
  // In the yard: the great cauldron over its fire on three iron legs, sheets of copper, green ore in a crate.
  const qx = -1.52; // 11: beside the way to the door, not on it
  const qz = 1.5;
  p.push(cyl(qx, 0, qz, 0.42, 0.04, 0x3a332d, 10), ...flames(qx, 0.04, qz, 0.16, 0.17));
  for (let i = 0; i < 3; i++) {
    const a = 0.5 + (i * Math.PI * 2) / 3;
    p.push(rod([qx + Math.sin(a) * 0.46, 0, qz + Math.cos(a) * 0.46], [qx + Math.sin(a) * 0.36, 0.5, qz + Math.cos(a) * 0.36], 0.03, C.IRON, 5));
  }
  p.push(cyl(qx, 0.34, qz, 0.24, 0.16, shade(COPPER, 0.72), 12, 1.6), cyl(qx, 0.5, qz, 0.385, 0.34, COPPER, 12, 1.06), cyl(qx, 0.84, qz, 0.44, 0.05, COPPER_L, 12), cyl(qx, 0.89, qz, 0.36, 0.01, 0x4a2b1c, 12));
  p.push(...thing([...crate(1.55, 1.6, 0.42, 0.2), ...[[1.48, 1.55], [1.62, 1.64]].map(([x, z]) => blob(x!, 0.38, z!, 0.24, 0.2, 0.22, 0x2f9a86))]));
  p.push(...thing([0, 1, 2, 3].map((i) => box(0.62 + i * 0.02, i * 0.04, 1.52, 0.62, 0.04, 0.42, shade(COPPER, i % 2 ? 0.86 : 1.08), 0.03 * i))));
  return { parts: litPanes(p), lights: [[qx, 0.5, qz + 0.5]], fx: [{ k: 'smoke', p: [-1.05, H + 2.2, cz - 0.45], when: 'work' }] };
}

/** `great` (9g, 11e): a round strongroom tower on its back corner, and gilt hips to the roof. */
/** The mint: a strong stone house with barred windows, an iron-bound door under a great gilt coin, a corner turret and the town's flag. */
export function mint(great = false): Model {
  const p: Part[] = [];
  const W = 2.7;
  const D = 2.7;
  const cz = -0.38;
  const H = 2.75;
  const ST = C.STONE_L;
  const door0 = -0.3;
  const b: Part[] = [box(0, 0, 0, W + 0.22, 0.34, D + 0.22, C.STONE_D), box(0, 0.34, 0, W + 0.14, 0.07, D + 0.14, C.STONE), box(0, 0.3, 0, W, H - 0.3, D, ST)];
  const wy = 1.35;
  const front: [number, number, number, number][] = [[door0 - 0.62, door0 + 0.62, 0, 2.5], [0.48, 1.12, wy - 0.2, wy + 1.1]];
  b.push(...ashlar(201, -W / 2 + 0.4, W / 2 - 0.4, 0.44, H - 0.1, D / 2, front, 0.8, 0.34, ST));
  for (const [f, len, out] of [[1, D, W / 2], [2, W, D / 2], [3, D, W / 2]] as const) {
    const xs = great && f === 1 ? [-0.55] : [-0.55, 0.55];
    b.push(...at([...ashlar(202 + f, -len / 2 + 0.4, len / 2 - 0.4, 0.44, H - 0.1, out, xs.map((x) => archHole(x, wy, 0.4, 0.62)), 0.8, 0.34, ST), ...xs.flatMap((x) => barred(x, wy, out))], 0, 0, (f * Math.PI) / 2));
  }
  b.push(...quoins(W, D, 0.42, H - 0.05, shade(ST, 1.12), 0.4));
  b.push(...barred(0.8, wy, D / 2));
  // A cornice on corbels under the eaves.
  b.push(box(0, H, 0, W + 0.24, 0.14, D + 0.24, shade(ST, 1.1)));
  for (let f = 0; f < 4; f++) {
    const [len, out] = f % 2 ? [D, W / 2] : [W, D / 2];
    b.push(...at([-2, -1, 0, 1, 2].map((i) => box((i * (len - 0.5)) / 4, H - 0.18, out + 0.05, 0.16, 0.18, 0.14, C.STONE)), 0, 0, (f * Math.PI) / 2));
  }
  // The door: iron-bound oak in a deep stone frame, two steps, and the coin over it.
  const z = D / 2;
  b.push({ ...box(door0, 0.3, z + 0.05, 0.8, 1.42, 0.08, C.DOOR), door: true });
  for (const y of [0.42, 0.78, 1.14, 1.5]) b.push(box(door0, y, z + 0.085, 0.76, 0.08, 0.03, C.IRON));
  for (const x of [-0.26, 0, 0.26]) b.push(box(door0 + x, 0.34, z + 0.09, 0.05, 1.34, 0.035, C.IRON));
  for (const s of [-1, 1]) b.push(box(door0 + s * 0.5, 0.3, z + 0.08, 0.2, 1.42, 0.22, shade(ST, 1.12)));
  b.push(box(door0, 1.72, z + 0.09, 1.28, 0.2, 0.26, shade(ST, 1.16)));
  b.push(box(door0, 0, z + 0.36, 1.1, 0.28, 0.5, C.STONE), box(door0, 0, z + 0.7, 1.2, 0.14, 0.3, C.STONE));
  b.push(disc(door0, 2.24, z + 0.07, 0.36, 0.12, shade(C.GOLD, 0.7), 18), disc(door0, 2.24, z + 0.09, 0.315, 0.12, C.GOLD, 18), box(door0, 2.12, z + 0.155, 0.3, 0.07, 0.03, shade(C.GOLD, 0.66)), ...[-0.11, 0, 0.11].map((x) => box(door0 + x, 2.19, z + 0.155, 0.055, 0.15, 0.03, shade(C.GOLD, 0.66))));
  // A hipped slate roof in two pitches, laid slate by slate, its lead ridge gilt at the top.
  const eave = W / 2 + 0.2;
  const N = 6;
  b.push(...pointCover(H + 0.14, (eave + 0.03) * Math.SQRT2, (N * 0.23) / 0.82, 4, C.SLATE, 1170, { cut: 0.82 }));
  if (great) {
    const [tx, tz, R, TH] = [1.32, -0.98, 0.5, 4.35];
    const e = eave * 0.98;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (sx < 0 || sz > 0) b.push(rod([sx * e, H + 0.24, sz * e], [sx * e * 0.2, H + 1.56, sz * e * 0.2], 0.05, C.GOLD, 5));
    b.push(cyl(tx, 0, tz, R + 0.1, 0.4, C.STONE_D, 12), cyl(tx, 0.4, tz, R, TH - 0.4, ST, 12), cyl(tx, H, tz, R + 0.06, 0.14, shade(ST, 1.1), 12), cyl(tx, TH - 0.2, tz, R + 0.1, 0.22, shade(ST, 1.12), 12), ...drumStones(207, tx, tz, R, 12, 0.5, TH - 0.3, 0.42, (_f, y) => Math.abs(y - H) < 0.4, ST));
    for (const [f, y] of [[2, 1.2], [3, 3.2], [0, 3.25], [5, 2.0]] as const) b.push(...onDrum(loop(0, y, 0, 0.55, shade(ST, 1.14)), tx, tz, R, 12, f));
    b.push(...at(pointCover(TH + 0.02, R + 0.24, 1.35, 12, C.SLATE, 1190), tx, tz), ...finial(tx, TH + 1.28, tz, 1.1));
  }
  p.push(...at(b, 0, cz));
  const top = H + 0.14 + N * 0.23;
  p.push(box(0, top - 0.02, cz, 0.62, 0.1, 0.56, C.STONE), cyl(0, top + 0.08, cz, 0.04, 1.15, C.IRON, 6), blob(0, top + 1.2, cz, 0.15, 0.15, 0.15, C.GOLD, 1), ...flag(0.04, top + 0.66, cz, 0.72, 0.44));
  // Outside: a strongbox of coins, scales on a table, sacks of ore.
  p.push(...thing([box(1.18, 0, 1.5, 0.66, 0.34, 0.42, C.TIMBER_L), box(1.18, 0.34, 1.5, 0.56, 0.06, 0.32, C.GOLD), box(0.98, 0, 1.5, 0.07, 0.36, 0.45, C.IRON), box(1.38, 0, 1.5, 0.07, 0.36, 0.45, C.IRON), centred({ s: 'box', x: 1.18, z: 1.27, w: 0.66, h: 0.09, d: 0.42, c: C.TIMBER, rx: -1.2 }, 0.49)]));
  p.push(...at(barrel(0, 0, 0.56), -1.58, 1.62), ...[[-1.14, 1.34, 0.36]].flatMap(([x, zz, s]) => thing([cyl(x!, 0, zz!, s! * 0.5, s! * 0.9, 0xc7b48a, 8, 0.8), blob(x!, s! * 0.8, zz!, s! * 0.7, s! * 0.4, s! * 0.7, 0xd99a1e)])));
  return { parts: litPanes(p), lights: [[door0 + 0.8, 1.6, cz + D / 2 + 0.4]], fx: [] };
}

/** An arched window with iron bars. */
const barred = (x: number, y: number, z: number): Part[] => [...archWindow(x, y, z, 0.4, 0.62, shade(C.STONE_L, 1.14)), ...[-0.13, 0.13].map((d) => box(x + d, y, z + 0.075, 0.028, 0.74, 0.03, C.IRON)), ...[0.18, 0.5].map((h) => box(x, y + h, z + 0.08, 0.4, 0.028, 0.035, C.IRON))];
