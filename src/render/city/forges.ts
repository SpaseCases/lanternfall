// 9e: the forge (steel from iron and coal), the coppersmith's shop and the
// mint. Footprints of 2x2 tiles (4 m), fronts to +z, like the smithy and the smelter in worksites.ts.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { door, foot, frame, stack, storey, win } from './houses.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, rng, shade, thing } from './kit.ts';
import { archHole, archWindow, ashlar, centred, disc, quoins } from './masonry.ts';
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
 * The forge (owner: "Redo the forge and make sure it's animated with the fire and smoke"): a great
 * open hearth under a stepped stone hood and a tall stack, a crucible furnace burning in the yard,
 * twin bellows under a slate roof. The fires never go out; the bellows, the sparks and the thick
 * smoke come with the smith.
 */
export function forge(): Model {
  const r = rng(91);
  const T = C.TIMBER;
  const ST = C.STONE;
  const p: Part[] = [box(0, 0, 0, 3.8, 0.04, 3.8, shade(C.STONE_D, 0.72))];
  // Worn flagstones.
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if (r() < 0.7) p.push(box(-1.5 + i * 0.75, 0.04, 0.12 + j * 0.46, 0.66, 0.014 + r() * 0.012, 0.38, shade(C.STONE_D, 0.86 + r() * 0.3)));
  // The hearth: a coursed block, piers either side of the fire, a sooty brick back.
  const hx = -0.45;
  const W = 2.1;
  const zb = -1.75;
  const zf = -0.42;
  const zm = (zb + zf) / 2;
  const D = zf - zb;
  const bed = 0.82;
  p.push(box(hx, 0.04, zm, W, bed - 0.04, D, ST), box(hx, bed, zb + 0.08, W - 0.5, 1.06, 0.15, ST), box(hx, bed, zb + 0.24, W - 0.5, 1.06, 0.18, shade(BRICK, 0.5)));
  for (const s of [-1, 1]) p.push(box(hx + s * (W / 2 - 0.16), bed, zm, 0.32, 1.06, D, ST), ...at(ashlar(301 + s, -D / 2 + 0.04, D / 2 - 0.04, 0.1, bed + 1.0, W / 2, [], 0.85, 0.3, C.STONE_L), hx, zm, (s * Math.PI) / 2));
  p.push(...ashlar(304, hx - W / 2 + 0.05, hx + W / 2 - 0.05, 0.1, bed - 0.08, zf, [[hx - 0.36, hx + 0.36, 0, 0.66]], 0.9, 0.3, C.STONE_L), ...at(ashlar(305, -W / 2 + 0.05, W / 2 - 0.05, 0.1, bed + 1.0, D / 2, [], 0.85, 0.3, C.STONE_L), hx, zm, Math.PI));
  // The ash hole under the bed, glowing.
  p.push(box(hx, 0.06, zf + 0.005, 0.56, 0.44, 0.03, 0x1d1613), box(hx, 0.06, zf + 0.012, 0.44, 0.14, 0.03, 0xd9521a), box(hx, 0.5, zf + 0.02, 0.76, 0.14, 0.1, C.STONE_L));
  // The bed of fire: embers from pier to pier, black coal at the edges, a stone lip, and flames all along it.
  const fz = zf - 0.42;
  p.push(box(hx, bed, fz, W - 0.66, 0.07, 0.72, 0xff6a1c), box(hx, bed + 0.02, fz, W - 1.05, 0.08, 0.42, 0xffb347), box(hx, bed - 0.02, zf + 0.0, W + 0.08, 0.1, 0.18, C.STONE_L));
  for (let i = 0; i < 9; i++) p.push(blob(hx - 0.62 + i * 0.155, bed + 0.01, fz + (i % 2 ? 0.27 : -0.27) + (r() - 0.5) * 0.06, 0.2, 0.13, 0.17, i % 3 ? COAL : 0xc2410f));
  for (const [dx, rad, h] of [[-0.44, 0.15, 0.5], [0, 0.2, 0.72], [0.44, 0.15, 0.54]] as const) p.push(...flames(hx + dx, bed + 0.09, fz, rad, h));
  // The hood, drawn in by steps to the stack.
  const top = bed + 1.06;
  p.push(box(hx, top, zm, W + 0.16, 0.2, D + 0.16, C.STONE_L));
  for (let i = 0; i < 5; i++) {
    const f = i / 5;
    p.push(box(hx, top + 0.2 + i * 0.21, zm - 0.06 * i, W - f * 1.35, 0.21, D - f * 0.62, shade(ST, i % 2 ? 0.92 : 1.05)));
  }
  const sy = top + 1.25;
  const sz = zm - 0.28;
  p.push(box(hx, sy, sz, 0.74, 1.62, 0.7, BRICK));
  for (let k = 0; k < 8; k++) p.push(box(hx, sy + 0.02 + k * 0.19, sz, 0.765, 0.085, 0.725, shade(BRICK, k % 2 ? 0.92 : 1.1)));
  p.push(box(hx, sy + 1.62, sz, 0.94, 0.12, 0.9, C.STONE_L), box(hx, sy + 1.74, sz, 0.8, 0.1, 0.76, ST), box(hx, sy + 1.84, sz, 0.54, 0.015, 0.5, 0x15110f));
  // A sword and crossed hammers of iron on the hood's breast.
  p.push(box(hx, top + 0.03, zf + 0.09, 0.9, 0.13, 0.03, C.IRON), box(hx, top + 0.055, zf + 0.1, 0.7, 0.07, 0.03, STEEL));
  // The bellows house against the hearth: posts, a slate roof, two great bellows breathing in turn.
  const bx = 1.31;
  const bzm = -1.02;
  for (const x of [0.82, 1.72]) for (const z of [-1.7, -0.34]) p.push(box(x, 0.04, z, 0.22, 0.14, 0.22, ST), box(x, 0.18, z, 0.14, 1.62, 0.14, T));
  for (const x of [0.82, 1.72]) p.push(box(x, 1.765, bzm, 0.13, 0.13, 1.56, T));
  p.push(...at(planks(-0.4, 0.4, 0.04, 1.8, 1.7, C.TIMBER_L), bx, 0, Math.PI));
  p.push(...at([...gabled(1.94, 0, 1.72, 0.6, 1.16, 4, C.SLATE, T), ...gables(1.95, 0, 1.6, 0.57, 1.1, C.TIMBER_L)], bx, bzm, Math.PI / 2));
  p.push(box(bx, 0.04, bzm, 0.16, 0.4, 1.0, T), box(bx, 0.44, bzm, 0.72, 0.06, 1.2, T));
  for (const [i, z] of [-1.33, -0.71].entries()) {
    p.push(box(bx, 0.5, z, 0.62, 0.14, 0.5, 0x6b3d28), rod([bx - 0.3, 0.58, z], [hx + W / 2 - 0.02, 0.62, z], 0.05, C.IRON, 6));
    p.push(...working([box(bx + 0.01, 0.64, z, 0.56, 0.2, 0.44, 0x5a3322), box(bx + 0.02, 0.84, z, 0.68, 0.05, 0.54, C.TIMBER_L)], [0, -0.07, 0], 2.4, i * Math.PI, true));
  }
  // The crucible furnace: a ring of brick with the fire standing out of it, a pot of steel hung over it on an iron crane.
  const cx = -1.12;
  const cz = 1.02;
  for (let k = 0; k < 4; k++) p.push(cyl(cx, 0.04 + k * 0.13, cz, 0.56 - k * 0.018, 0.13, shade(BRICK, k % 2 ? 0.82 : 1.1), 12));
  p.push(cyl(cx, 0.56, cz, 0.56, 0.08, C.STONE_L, 12), cyl(cx, 0.64, cz, 0.42, 0.015, 0xff6a1c, 12), cyl(cx, 0.655, cz, 0.26, 0.012, 0xffc558, 10));
  p.push(...flames(cx - 0.02, 0.66, cz, 0.22, 0.46), ...flames(cx + 0.24, 0.65, cz + 0.12, 0.09, 0.26));
  for (const [i, y] of [0.2, 0.46].entries()) p.push(cyl(cx, y, cz, 0.575 - i * 0.02, 0.045, C.IRON, 12));
  p.push(box(-1.78, 0.04, cz - 0.42, 0.12, 2.0, 0.12, C.IRON), rod([-1.78, 1.96, cz - 0.42], [cx, 1.96, cz], 0.035, C.IRON, 6), rod([-1.78, 1.5, cz - 0.42], [-1.42, 1.94, cz - 0.19], 0.025, C.IRON, 5));
  p.push(...swinging([cyl(cx, 1.55, cz, 0.018, 0.41, C.IRON, 5), cyl(cx, 1.3, cz, 0.13, 0.26, 0x4b4038, 10, 1.25), cyl(cx, 1.56, cz, 0.135, 0.012, 0xffc558, 10)], 1.96, 0.66, 0.025, 'x'));
  // His anvil, a white-hot bar on it, and the quench trough.
  const ax = FORGE_MAN[0] + ANVIL[0];
  const az = FORGE_MAN[1] + ANVIL[1];
  p.push(cyl(ax, 0.04, az, 0.23, 0.34, C.LOG, 9), box(ax, 0.38, az, 0.3, 0.09, 0.2, C.IRON), box(ax, 0.47, az, 0.17, 0.09, 0.14, C.IRON), box(ax - 0.02, 0.56, az, 0.54, 0.11, 0.19, shade(C.IRON, 1.25)), box(ax - 0.12, 0.67, az, 0.26, 0.035, 0.05, 0xffb45a));
  p.push(...thing([box(1.66, 0.04, 1.35, 0.36, 0.34, 0.8, C.TIMBER_L), box(1.66, 0.3, 1.35, 0.26, 0.09, 0.68, 0x4d6a78)]));
  // Coal heaped by the hearth, and steel stacked crosswise, blue beside the smelter's iron.
  for (let i = 0; i < 9; i++) p.push(blob(-1.6 + (i % 3) * 0.2 + r() * 0.05, i > 5 ? 0.17 : 0.02, -0.06 + Math.floor((i % 6) / 3) * 0.2, 0.3, 0.25, 0.28, shade(COAL, 0.8 + r() * 0.9)));
  for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) {
    const c = shade(STEEL, 0.86 + r() * 0.2);
    p.push(k % 2 ? box(0.02, 0.04 + k * 0.08, 1.36 + i * 0.18, 0.52, 0.08, 0.13, c) : box(-0.16 + i * 0.18, 0.04 + k * 0.08, 1.54, 0.13, 0.08, 0.52, c));
  }
  const smoke: [number, number, number] = [hx, sy + 1.95, sz];
  return {
    parts: p,
    lights: [[hx, bed + 0.32, fz], [cx, 0.86, cz]],
    fx: [
      { k: 'smoke', p: smoke, size: 1.7 }, { k: 'smoke', p: smoke, dark: true, size: 2.5, when: 'work' }, { k: 'sparks', p: smoke, size: 1.2, when: 'work' },
      { k: 'fire', p: [hx, bed + 0.17, fz], size: 0.8 }, { k: 'fire', p: [cx, 0.73, cz], size: 0.6 }, { k: 'sparks', p: [ax - 0.1, 0.76, az], when: 'work' },
    ],
  };
}

/** A round pot or pan of beaten copper standing at y: its belly, a rolled rim, the dark inside. */
const pot = (x: number, y: number, z: number, r: number, h: number, c: number = COPPER): Part[] => [cyl(x, y, z, r * 0.82, h, c, 10, 1.22), cyl(x, y + h, z, r * 1.06, 0.03, shade(c, 1.2), 10), cyl(x, y + h + 0.03, z, r * 0.88, 0.008, 0x4a2b1c, 10)];

/** The coppersmith's: a framed shop with a counter of bright pots under an awning, a copper cupola gone green, a great cauldron on its fire. */
export function coppersmith(): Model {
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
  p.push(box(ux, H + 0.95, cz, 0.6, 0.94, 0.6, C.TIMBER_L));
  for (let f = 0; f < 4; f++) p.push(...at([0, 1, 2].map((i) => box(0, H + 1.55 + i * 0.09, 0.305, 0.44, 0.05, 0.05, shade(T, 0.8))), ux, cz, (f * Math.PI) / 2));
  p.push(box(ux, H + 1.88, cz, 0.78, 0.07, 0.78, shade(VERDIGRIS, 0.8)), cone(ux, H + 1.95, cz, 0.5, 0.74, VERDIGRIS, 8), cyl(ux, H + 1.93, cz, 0.54, 0.07, shade(VERDIGRIS, 1.2), 8, 0.96), blob(ux, H + 2.63, cz, 0.17, 0.17, 0.17, C.GOLD, 1));
  p.push(...stack(-1.05, cz - 0.45, H + 0.3, H + 1.75, 0.48, 0.44, BRICK, 2));
  // In the yard: the great cauldron over its fire on three iron legs, sheets of copper, green ore in a crate.
  const qx = -1.02;
  const qz = 1.32;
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

/** The mint: a strong stone house with barred windows, an iron-bound door under a great gilt coin, a corner turret and the town's flag. */
export function mint(): Model {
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
    const xs = [-0.55, 0.55];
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
  // A hipped slate roof in two pitches, laid in courses, its lead ridge gilt at the top.
  const S = Math.SQRT1_2;
  const hip = (y: number, half: number, h: number, t: number, c: number): Part => ({ s: 'cyl', x: 0, y, z: 0, w: half / S * 2, h, d: (half / S) * 2, c, n: 4, t, ry: Math.PI / 4 });
  const eave = W / 2 + 0.2;
  const N = 6;
  for (let k = 0; k < N; k++) {
    const a = eave * (1 - (k / N) * 0.82);
    const e = eave * (1 - ((k + 1) / N) * 0.82);
    b.push(hip(H + 0.14 + k * 0.23, a + 0.03, 0.23, e / (a + 0.03), shade(C.SLATE, [1, 0.88, 1.1][k % 3]!)));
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
