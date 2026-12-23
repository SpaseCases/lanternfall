// Buildings pass, round 2 (owner: "Upgrade other buildings like the houses"): the work places that
// still looked plain beside the new keep, drawn again: the woodcutter's yard, the smithy, the
// smelter, the farm's barn, the barracks and the bandit camp. Same footprints and doors as before.
// What moves in them (saw, bellows, glow, flags) is marked with the helpers in moving.ts.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { foot, frame, stack, storey, win } from './houses.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, fence, lanternPost, log, rng, roof, shade, thing } from './kit.ts';
import { ashlar, centred, courseRoof, drumStones, quoins, type Hole } from './masonry.ts';
import { flag, flames, hung, litPanes, swinging, working } from './moving.ts';
import { brace, crest, gableFrame, gables, rod, roundShield, vergeBoards } from './timber.ts';

const SHAKE = 0x6d5a45;
const IRON_L = 0x8d9298;
const SACK = 0xc7b48a;

/** Upright planks closing a wall between x0 and x1 (facing +z at `z`): a board with dark gaps. */
export function planks(x0: number, x1: number, y0: number, y1: number, z: number, c: number, step = 0.24): Part[] {
  const p: Part[] = [box((x0 + x1) / 2, y0, z, x1 - x0, y1 - y0, 0.08, c)];
  const n = Math.round((x1 - x0) / step);
  for (let i = 1; i < n; i++) p.push(box(x0 + (i * (x1 - x0)) / n, y0 + 0.01, z, 0.022, y1 - y0 - 0.02, 0.1, shade(c, 0.62)));
  return p;
}

/** A roof of shakes or tiles with its underside, ridge cap and boards along the gables. */
export function gabled(y: number, z: number, w: number, h: number, d: number, n: number, c: number, trim: number): Part[] {
  return [roof(0, y - 0.05, z, w - 0.04, 0.22, d + 0.05, shade(c, 0.68)), ...courseRoof(y, z, w, h, d, n, c, 0.016, 0.045), roof(0, y + h - 0.13, z, w + 0.03, 0.27, 0.36, shade(c, 0.68)), ...vergeBoards(y + 0.01, z, w + 0.03, h + 0.09, d + 0.05, trim, 0.12)];
}

/** An axe standing in a block at (x, y, z), its bit sunk in the wood. */
const axe = (x: number, y: number, z: number): Part[] => [centred({ s: 'box', x: x - 0.17, z, w: 0.045, h: 0.6, d: 0.045, c: C.TIMBER_L, rz: 0.55 }, y + 0.33), centred({ s: 'box', x: x + 0.01, z, w: 0.13, h: 0.18, d: 0.035, c: IRON_L, rz: 0.55 }, y + 0.05)];

/** The woodcutter's yard: a plank workshop and an open saw shed under one roof, a log on trestles being sawn, a chopping block. */
export function woodcutter(): Model {
  const r = rng(5);
  const T = C.TIMBER;
  const W = 3.3;
  const zb = -1.62;
  const zf = -0.12;
  const zm = (zb + zf) / 2;
  const H = 1.92;
  const p: Part[] = [];
  // Posts on pad stones, plates, and a brace in each corner of the open bays.
  const xs = [-1.56, -0.32, 1.56];
  for (const x of xs) for (const z of [zb, zf]) p.push(box(x, 0, z, 0.3, 0.12, 0.3, C.WARM_D), box(x, 0.12, z, 0.17, H - 0.12, 0.17, T));
  for (const z of [zb, zf]) p.push(box(0, H - 0.02, z, W, 0.15, 0.16, T));
  for (const x of xs) p.push(box(x, H - 0.03, zm, 0.14, 0.14, zf - zb, T));
  p.push(brace(-0.25, 1.35, 0.25, H, zf, T, 0.09), brace(1.49, 1.35, 1.0, H, zf, T, 0.09));
  // The workshop on the left, boarded on three sides with a door; the shed's back wall.
  const L = shade(C.TIMBER_L, 1.04);
  p.push(...planks(-1.47, -0.4, 0.06, H, zf - 0.01, L, 0.21), ...at(planks(-1.48, 1.47, 0.06, H, -zb + 0.01, L), 0, 0, Math.PI));
  for (const x of [-1.56, -0.32]) p.push(...at(planks(zb + 0.08, zf - 0.08, 0.06, H, Math.abs(x) - 0.01, L), 0, 0, Math.sign(x) * (Math.PI / 2)).map((q) => ({ ...q, z: q.z + (Math.sign(x) > 0 ? 2 * zm : 0) })));
  p.push({ ...box(-0.86, 0.08, zf + 0.05, 0.66, 1.42, 0.06, C.DOOR), door: true }, box(-0.86, 1.5, zf + 0.05, 0.86, 0.1, 0.1, T));
  for (const y of [0.4, 1.12]) p.push(box(-0.9, y, zf + 0.085, 0.5, 0.05, 0.02, C.IRON));
  for (const x of [-1.24, -0.48]) p.push(box(x, 0.08, zf + 0.05, 0.09, 1.42, 0.09, T));
  p.push(...at(win(0.92, 1.3, -zb + 0.05, { t: T, w: 0.4, h: 0.4 }), 0, 0, Math.PI), ...at(win(0, 1.25, 1.59, { t: T, w: 0.42, h: 0.4 }), 0, zm, -Math.PI / 2));
  // A steep shake roof with boarded gables and a pair of antlers over the front.
  p.push(...gabled(H + 0.1, zm, W + 0.14, 1.3, 2.36, 6, SHAKE, T), ...gables(H + 0.11, zm, W + 0.14, 1.3, 2.36, L));
  for (const s of [-1, 1]) p.push(...at(gableFrame(H + 0.13, (W + 0.14) / 2 + 0.03, 1.3 * 0.78, 2.36 * 0.78, T), 0, zm, (s * Math.PI) / 2));
  // Logs stacked in the open bay, a wall of split wood on the right end.
  for (let row = 0; row < 4; row++) for (let i = 0; i < 4 - row; i++) {
    const x = 0.62 + (r() - 0.5) * 0.06;
    p.push(log(x, row * 0.24, -1.33 + i * 0.29 + row * 0.145, 0.15, 1.5, shade(C.LOG, 0.88 + r() * 0.25), 0, 7), log(x + 0.755, 0.04 + row * 0.24, -1.33 + i * 0.29 + row * 0.145, 0.11, 0.014, C.LOG_END, 0, 6));
  }
  for (let row = 0; row < 5; row++) for (let i = 0; i < 6 - (row % 2); i++) p.push(box(1.74, row * 0.17, -1.45 + i * 0.22 + (row % 2) * 0.11, 0.22, 0.17, 0.19, shade(i % 3 ? C.LOG_END : C.LOG, 0.86 + r() * 0.2)));
  // The log on its trestles, cut half through by a frame saw that runs while someone works.
  const lz = 1.12;
  const ly = 0.62;
  for (const x of [-1.45, -0.2]) for (const s of [-1, 1]) p.push(rod([x, 0.02, lz + s * 0.4], [x, ly + 0.26, lz - s * 0.37], 0.045, T, 4));
  for (const [x, w] of [[-1.23, 0.992], [-0.2, 1.012]] as const) p.push(log(x, ly, lz, 0.17, w, C.LOG, 0, 8), log(x + Math.sign(x + 0.72) * (w / 2 + 0.005), ly + 0.04, lz, 0.13, 0.014, C.LOG_END, 0, 8));
  p.push(...working([box(-0.72, ly + 0.02, lz, 0.016, 0.17, 1.0, IRON_L), ...[-0.5, 0.5].map((d) => box(-0.72, ly - 0.02, lz + d, 0.035, 0.5, 0.05, C.TIMBER_L)), box(-0.72, ly + 0.45, lz, 0.034, 0.045, 0.96, C.TIMBER_L)], [0, 0, 0.16], 4.2));
  p.push(blob(-0.72, -0.06, lz, 0.55, 0.16, 0.62, 0xd9b77c));
  // The chopping block, an axe in it, split wood lying round.
  p.push(cyl(1.18, 0, 0.98, 0.3, 0.46, C.LOG, 9), cyl(1.18, 0.46, 0.98, 0.27, 0.02, C.LOG_END, 9), ...axe(1.2, 0.48, 0.98));
  for (const [x, z, a] of [[0.72, 1.45, 0.6], [1.1, 1.55, -0.4], [1.62, 1.35, 1.2], [1.62, 0.6, 0.3]] as const) p.push(box(x, 0, z, 0.13, 0.12, 0.36, shade(C.LOG_END, 0.88 + r() * 0.15), a));
  p.push(...thing([cyl(-1.65, 0, 1.68, 0.2, 0.3, C.LOG, 7), cyl(-1.65, 0.3, 1.68, 0.18, 0.02, C.LOG_END, 7)]));
  return { parts: p };
}

/** The smithy: a stone forge open to the front, a hooded hearth with bellows, an anvil, a sign over the street. */
export function smithy(): Model {
  const r = rng(51);
  const T = C.TIMBER;
  const ST = C.STONE_L;
  const W = 3.1;
  const zb = -1.5;
  const zf = 0.42;
  const zm = (zb + zf) / 2;
  const D = zf - zb;
  const H = 2.05;
  const p: Part[] = [box(0, 0, 0, 3.8, 0.04, 3.8, shade(C.SOIL, 0.95)), box(0, 0.04, -0.655, W - 0.42, 0.05, 1.27, shade(C.STONE_D, 0.9))]; // the floor ends at the anvil: the smith stands on the soil before it
  // Stone to the height of a man's chest, boards above, corner posts to the plate.
  const wall = (len: number, out: number, ry: number, z: number, hole: Hole[]): void => void p.push(...at([box(0, 0, out - 0.1, len, 1.15, 0.2, ST), ...ashlar(52 + Math.round(ry * 3 + 9), -len / 2 + 0.05, len / 2 - 0.05, 0.06, 1.1, out, [], 0.7, 0.32, ST), box(0, 1.15, out - 0.09, len, 0.08, 0.26, shade(ST, 1.12)), ...planks(-len / 2, len / 2, 1.23, H, out - 0.1, C.TIMBER_L, 0.22).filter((q) => q.w > 1 || !hole.some((h) => q.x > h[0] && q.x < h[1]))], 0, z, ry));
  wall(W, -zb, Math.PI, 0, [[-0.4, 0.4, 0, 9]]);
  wall(D - 0.2, W / 2, -Math.PI / 2, zm + 0.1, [[-0.4, 0.4, 0, 9]]);
  wall(D - 0.2, W / 2, Math.PI / 2, zm + 0.1, [[-0.4, 0.4, 0, 9]]);
  for (const s of [-1, 1]) p.push(...at(win(0, 1.66, W / 2 - 0.04, { t: T, w: 0.48, h: 0.4 }), 0, zm + 0.1, (s * Math.PI) / 2));
  for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) p.push(box(x, 0, zf, 0.24, 0.3, 0.24, ST), box(x, 0.3, zf, 0.18, H - 0.3, 0.18, T), box(x, 1.15, zb + 0.1, 0.18, H - 1.15, 0.18, T));
  p.push(box(0, H, zf, W + 0.1, 0.16, 0.17, T), box(0, H, zb + 0.1, W + 0.1, 0.16, 0.17, T));
  for (const s of [-1, 1]) p.push(box(s * (W / 2 - 0.05), H, zm, 0.16, 0.15, D - 0.1, T), brace(s * (W / 2 - 0.08), 1.4, s * (W / 2 - 0.62), H + 0.02, zf, T, 0.09));
  p.push(...gabled(H + 0.12, zm, W + 0.44, 1.15, D + 0.62, 5, C.TILE_D, T), ...gables(H + 0.13, zm, W + 0.44, 1.15, D + 0.62, C.PLASTER));
  for (const s of [-1, 1]) p.push(...at(gableFrame(H + 0.15, (W + 0.44) / 2 + 0.03, 1.15 * 0.78, (D + 0.62) * 0.78, T), 0, zm, (s * Math.PI) / 2));
  // The hearth: a stone bed of coals under a flared hood, the stack straight up through the roof.
  const hx = -0.62;
  const hz = -1.0;
  const HE = shade(C.STONE_D, 1.05);
  p.push(box(hx, 0.09, hz, 1.2, 0.62, 0.72, HE), ...ashlar(57, hx - 0.56, hx + 0.56, 0.1, 0.66, hz + 0.36, [], 0.8, 0.28, HE), box(hx, 0.71, hz + 0.02, 1.28, 0.08, 0.78, C.STONE));
  p.push(box(hx, 0.79, hz + 0.02, 0.8, 0.05, 0.44, 0xff7a24), ...flames(hx, 0.83, hz + 0.02, 0.13, 0.26));
  for (const [x, z] of [[-0.3, 0.12], [0.24, 0.14], [0.08, -0.12], [-0.16, -0.1]] as const) p.push(blob(hx + x, 0.8, hz + z, 0.16, 0.1, 0.14, 0x2c2522));
  p.push(...[0, 1, 2].map((i) => box(hx, 1.42 + i * 0.2, hz - 0.03 - i * 0.05, 1.16 - i * 0.24, 0.2, 0.66 - i * 0.1, shade(C.STONE, 1 - i * 0.05))));
  for (const s of [-1, 1]) p.push(box(hx + s * 0.52, 0.79, hz - 0.2, 0.09, 0.64, 0.09, C.IRON));
  p.push(...stack(hx, hz - 0.13, 2.02, 4.05, 0.52, 0.46, C.STONE, 1));
  // Bellows on a frame beside it, breathing while the smith works.
  const bx = 0.42;
  p.push(box(bx, 0.55, hz, 0.62, 0.05, 0.46, T), box(bx, 0.09, hz, 0.1, 0.46, 0.3, T), rod([bx - 0.28, 0.64, hz], [hx + 0.5, 0.8, hz], 0.035, C.IRON, 6), box(bx, 0.6, hz, 0.56, 0.12, 0.4, 0x6b3d28));
  p.push(...working([box(bx + 0.01, 0.7, hz, 0.5, 0.12, 0.36, 0x5a3322), box(bx + 0.03, 0.82, hz, 0.62, 0.045, 0.44, C.TIMBER_L)], [0, -0.05, 0], 3.1, 0, true));
  // The anvil on its stump (its top at 0.67, for the smith's swing), a hammer on it, the quench tub, tongs and horseshoes on the wall.
  p.push(cyl(0.15, 0.04, -0.12, 0.23, 0.34, C.LOG, 9), box(0.15, 0.38, -0.12, 0.3, 0.09, 0.2, C.IRON), box(0.15, 0.47, -0.12, 0.17, 0.09, 0.14, C.IRON), box(0.13, 0.56, -0.12, 0.54, 0.11, 0.19, shade(C.IRON, 1.25)), centred({ s: 'cone', x: 0.5, z: -0.12, w: 0.17, h: 0.24, d: 0.17, c: shade(C.IRON, 1.25), n: 6, rz: -Math.PI / 2 }, 0.61));
  p.push(box(-0.02, 0.67, -0.12, 0.2, 0.035, 0.05, 0xff8a34));
  p.push(...at(barrel(0, 0, 0.5), 1.06, -0.5).map((q) => ({ ...q, y: q.y + 0.09 })));
  for (let i = 0; i < 3; i++) p.push(box(0.5 + i * 0.2, 1.4, zb + 0.16, 0.035, 0.42 - i * 0.06, 0.04, C.IRON));
  p.push(box(0.7, 1.8, zb + 0.165, 0.72, 0.05, 0.06, T));
  // In the yard: a grindstone in its trough, a rack of blades, charcoal and bar iron at the back.
  p.push(log(-1.35, 0.26, 1.2, 0.27, 0.11, 0x9a948a, 0, 12), log(-1.35, 0.505, 1.2, 0.025, 0.4, C.IRON, 0, 6), box(-1.35, 0.04, 1.2, 0.22, 0.19, 0.5, C.TIMBER_L));
  for (const x of [-1.53, -1.17]) p.push(box(x, 0.04, 1.2, 0.07, 0.54, 0.12, T));
  for (const x of [0.62, 1.42]) p.push(box(x, 0, 1.3, 0.08, 1.2, 0.08, T), box(x, 0.04, 1.3, 0.1, 0.06, 0.5, T));
  p.push(box(1.02, 0.95, 1.3, 0.88, 0.06, 0.08, T));
  for (let i = 0; i < 4; i++) {
    const x = 0.77 + i * 0.17;
    const len = 0.6 + r() * 0.12;
    p.push(box(x, 0.93 - len, 1.362, 0.05, len, 0.02, 0xb7bcc2), box(x, 0.93, 1.362, 0.14, 0.04, 0.05, C.IRON), box(x, 0.97, 1.362, 0.035, 0.15, 0.035, C.TIMBER_L), box(x, 1.12, 1.362, 0.055, 0.05, 0.05, C.GOLD));
  }
  p.push(cone(1.0, 0.03, -1.72, 0.2, 0.3, 0x26221f, 8), ...[0, 1, 2].map((i) => box(-0.6, 0.04 + i * 0.07, -1.74, 1.2 - i * 0.2, 0.07, 0.16, shade(0x6d6f73, 0.9 + (i % 2) * 0.2))));
  // The sign: a board with a gilt horseshoe on an iron arm, swaying in the wind.
  const sx = W / 2 - 0.35;
  p.push(box(sx, 2.06, zf + 0.42, 0.045, 0.045, 0.68, C.IRON));
  p.push(...swinging([box(sx, 1.95, zf + 0.44, 0.02, 0.11, 0.3, C.IRON), box(sx, 1.51, zf + 0.44, 0.05, 0.45, 0.42, 0x3a2a20), box(sx, 1.83, zf + 0.44, 0.07, 0.05, 0.2, C.GOLD), box(sx, 1.61, zf + 0.35, 0.07, 0.23, 0.05, C.GOLD), box(sx, 1.61, zf + 0.53, 0.07, 0.23, 0.05, C.GOLD)], 2.06, 0.55, 0.06, 'x'));
  return { parts: p, lights: [[hx, 1.0, hz + 0.45]], fx: [{ k: 'smoke', p: [hx, 4.48, hz - 0.13], dark: true, size: 1.1, when: 'work' }, { k: 'sparks', p: [0, 0.75, -0.12], when: 'work' }] };
}

/** The smelter: a stepped stone furnace with an arched, glowing mouth, bellows under a lean roof, ore, charcoal and iron. */
export function smelter(): Model {
  const r = rng(41);
  const T = C.TIMBER;
  const p: Part[] = [box(0, 0, 0, 3.8, 0.04, 3.8, shade(C.SOIL, 0.85))];
  const fx = -0.62;
  const fz = -0.62;
  const B = 1.9;
  const S = C.STONE_D;
  // The base, coursed on every side, cut back in two steps to the round of the stack.
  p.push(box(fx, 0, fz, B, 1.35, B, S), box(fx, 1.35, fz, B + 0.1, 0.1, B + 0.1, C.STONE), box(fx, 1.45, fz, 1.5, 0.55, 1.5, shade(S, 1.06)), box(fx, 2.0, fz, 1.6, 0.09, 1.6, C.STONE));
  for (let k = 0; k < 4; k++) p.push(...at([...ashlar(43 + k, -B / 2 + 0.36, B / 2 - 0.36, 0.06, 1.3, B / 2, k === 0 ? [[-0.52, 0.52, 0, 1.08]] : [], 0.75, 0.32, C.STONE), ...ashlar(143 + k, -0.7, 0.7, 1.48, 1.98, 0.75, [], 0.6, 0.25, C.STONE)], fx, fz, (k * Math.PI) / 2));
  p.push(...at(quoins(B, B, 0.05, 1.33, shade(C.STONE_L, 0.92), 0.42), fx, fz));
  p.push(cyl(fx, 2.09, fz, 0.6, 1.6, shade(C.STONE, 0.94), 10, 0.74), ...drumStones(47, fx, fz, 0.555, 10, 2.2, 2.55, 0.6, undefined, C.STONE_L), ...[2.75, 3.3].map((y) => cyl(fx, y, fz, 0.6 * (1 - 0.26 * ((y - 2.09) / 1.6)) + 0.025, 0.08, C.IRON, 10)));
  p.push(cyl(fx, 3.69, fz, 0.54, 0.16, C.STONE, 10), cyl(fx, 3.85, fz, 0.36, 0.02, 0x1d1a18, 10));
  // The mouth: a stone arch, the fire in it, a clay lip and a runner of hot iron to the pigs in the sand.
  const mz = fz + B / 2;
  p.push(box(fx, 0.04, mz + 0.03, 0.62, 0.78, 0.1, 0xff8a2a), box(fx, 0.04, mz + 0.045, 0.36, 0.52, 0.1, 0xffc558));
  for (const s of [-1, 1]) p.push(box(fx + s * 0.41, 0, mz + 0.09, 0.2, 0.68, 0.24, C.STONE_L), centred({ s: 'box', x: fx + s * 0.27, z: mz + 0.085, w: 0.2, h: 0.42, d: 0.23, c: shade(C.STONE_L, 1.06), rz: s * 0.85 }, 0.81));
  p.push(box(fx, 0.86, mz + 0.1, 0.22, 0.2, 0.28, shade(C.STONE_L, 1.12)));
  p.push(box(fx, 0.04, mz + 0.3, 0.34, 0.14, 0.4, 0x4a3b32), box(fx, 0.04, mz + 0.62, 0.17, 0.06, 1.05, 0xff9a3a));
  p.push(box(fx, 0.03, mz + 0.98, 1.3, 0.045, 0.62, 0x5a4838));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.push(box(fx + s * 0.32, 0.06, mz + 0.77 + i * 0.2, 0.44, 0.045, 0.11, i === 2 ? 0x7c4a38 : 0xff7a2c));
  // The bellows house: a lean, shaked roof on posts to the right, big twin bellows below it.
  const hx = 1.14;
  const zs = [-1.55, 0.2];
  for (const x of [0.52, 1.72]) for (const z of zs) p.push(box(x, 0.04, z, 0.14, 1.72, 0.14, T));
  for (const x of [0.52, 1.72]) p.push(box(x, 1.72, -0.675, 0.13, 0.13, 1.95, T));
  p.push(...at(gabled(1.82, 0, 2.2, 0.72, 1.5, 4, SHAKE, T), hx, -0.68, Math.PI / 2), ...at(gables(1.83, 0, 2.2, 0.72, 1.5, C.TIMBER_L), hx, -0.68, Math.PI / 2));
  p.push(...at(planks(-0.56, 0.56, 0.04, 1.74, 1.6, C.TIMBER_L), hx, 0, Math.PI));
  p.push(box(hx, 0.04, -0.68, 0.14, 0.42, 0.9, T), box(hx, 0.44, -0.68, 0.76, 0.06, 1.3, T));
  for (const [i, z] of [-1.0, -0.36].entries()) {
    p.push(box(hx, 0.5, z, 0.66, 0.12, 0.5, 0x6b3d28), rod([hx - 0.32, 0.58, z], [fx + B / 2 - 0.02, 0.5, z], 0.05, C.IRON, 6));
    p.push(...working([box(hx + 0.02, 0.6, z, 0.6, 0.14, 0.46, 0x5a3322), box(hx + 0.03, 0.74, z, 0.72, 0.05, 0.54, C.TIMBER_L)], [0, -0.05, 0], 2.2, i * Math.PI, true));
  }
  // Ore, charcoal in a plank bin, bar iron stacked crosswise, a shovel.
  for (let i = 0; i < 8; i++) p.push(blob(0.62 + (i % 3) * 0.24 + r() * 0.08, (i > 5 ? 0.13 : 0), 1.42 + Math.floor((i % 6) / 3) * 0.24, 0.32, 0.24, 0.3, shade(0x8a4b2e, 0.8 + r() * 0.35)));
  p.push(...thing([box(1.52, 0.04, 0.88, 0.62, 0.3, 0.7, C.TIMBER_L), box(1.52, 0.2, 0.88, 0.5, 0.16, 0.58, 0x26221f), blob(1.52, 0.24, 0.88, 0.46, 0.3, 0.52, 0x2c2724, 0)]));
  for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) p.push(k % 2 ? box(-1.62, 0.04 + k * 0.08, 0.82 + i * 0.18, 0.5, 0.08, 0.13, shade(0x74777c, 0.9 + r() * 0.2)) : box(-1.79 + i * 0.17, 0.04 + k * 0.08, 1.0, 0.13, 0.08, 0.5, shade(0x74777c, 0.9 + r() * 0.2)));
  return { parts: p, lights: [[fx, 0.45, mz + 0.35]], fx: [{ k: 'smoke', p: [fx, 3.95, fz], dark: true, size: 1.6, when: 'work' }, { k: 'sparks', p: [fx, 3.9, fz], size: 1.2, when: 'work' }, { k: 'fire', p: [fx, 0.3, mz + 0.24], size: 0.5, when: 'work' }] };
}

/** A farm (3x3): fenced, furrowed soil, a thatched barn, a hayrick and a scarecrow. The crop on it is drawn apart (crops.ts). */
export function farm(): Model {
  const T = C.TIMBER;
  const p: Part[] = [box(0, 0, 0, 5.6, 0.05, 5.6, C.SOIL)];
  for (let i = 0; i < 9; i++) p.push(box(-2.4 + i * 0.6, 0.05, 0.2, 0.22, 0.06, 4.6, shade(C.SOIL, 0.82)));
  p.push(...fence(-2.8, 2.8, -2.8), ...fence(-2.8, -0.75, 2.8), ...fence(0.75, 2.8, 2.8)); // the way in: 1.4 m clear in the middle of the front
  p.push(...at(fence(-2.8, 2.8, 0), -2.8, 0, Math.PI / 2), ...at(fence(-2.8, 1.2, 0), 2.8, 0, Math.PI / 2));
  // The barn in the back corner: gable to the field, boards between posts, a hay door above.
  const w = 1.16;
  const d = 1.1;
  const H = 1.2;
  const L = C.TIMBER_L;
  const b: Part[] = [box(0, 0, 0, w + 0.1, 0.16, d + 0.1, C.WARM_D), box(0, 0.16, 0, w, H - 0.16, d, L)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.push(box(sx * (w / 2 - 0.03), 0.16, sz * (d / 2 - 0.03), 0.13, H - 0.16, 0.13, T));
  for (const [len, out, ry] of [[w, d / 2, Math.PI], [d, w / 2, Math.PI / 2], [d, w / 2, -Math.PI / 2]] as const) b.push(...at([...[-0.3, -0.1, 0.1, 0.3].map((x) => box(x, 0.17, out, 0.022, H - 0.2, 0.03, shade(L, 0.62))), box(0, 0.62, out + 0.005, len - 0.12, 0.08, 0.04, T)], 0, 0, ry));
  const fz = d / 2;
  b.push({ ...box(0, 0.1, fz + 0.01, 0.62, 0.96, 0.05, C.DOOR), door: true }, ...[0.14, 0.92].map((y) => box(0, y, fz + 0.04, 0.6, 0.06, 0.03, 0xd8c9a6)), brace(-0.26, 0.2, 0.26, 0.92, fz + 0.04, 0xd8c9a6, 0.055), brace(0.26, 0.2, -0.26, 0.92, fz + 0.035, shade(0xd8c9a6, 0.94), 0.055));
  for (const s of [-1, 1]) b.push(box(s * 0.35, 0.1, fz + 0.035, 0.07, 1.0, 0.06, T));
  b.push(...at([roof(0, H - 0.05, 0, 1.42, 0.2, 1.52, C.THATCH_D), ...courseRoof(H, 0, 1.46, 0.95, 1.44, 3, C.THATCH, 0.03, 0.06), roof(0, H + 0.71, 0, 1.5, 0.36, 0.56, C.THATCH_D), ...gables(H, 0, 1.46, 0.95, 1.44, L)], 0, 0, Math.PI / 2));
  b.push(box(0, H + 0.12, 0.755, 0.36, 0.34, 0.05, T), box(0, H + 0.15, 0.765, 0.28, 0.28, 0.05, 0x2a2420), blob(0, H + 0.12, 0.74, 0.26, 0.2, 0.2, C.HAY));
  p.push(...at(b, 2.02, -2.02));
  // A hayrick built round its pole, a scarecrow in an old coat.
  p.push(...thing([cyl(2.1, 0.03, 2.08, 0.42, 0.4, C.HAY, 9, 1.12), cone(2.1, 0.43, 2.08, 0.5, 0.75, shade(C.HAY, 0.92), 9), cyl(2.1, 0.9, 2.08, 0.03, 0.42, T, 4)]));
  // It stands between two furrows, on a pole tall enough to look over full-grown grain.
  const S: Part[] = [box(0, 0.25, 0, 0.92, 0.06, 0.06, T), ...hung([box(0, -0.22, 0, 0.4, 0.56, 0.18, 0x7a4b38), box(-0.32, 0.04, 0, 0.3, 0.29, 0.15, 0x7a4b38), box(0.32, 0.04, 0, 0.3, 0.29, 0.15, 0x7a4b38)], 0.34, 0.56, 0.05)];
  S.push(box(0, 0.33, 0, 0.3, 0.07, 0.2, 0xa8763c), blob(0, 0.4, 0, 0.27, 0.3, 0.27, C.HAY), cyl(0, 0.64, 0, 0.25, 0.03, 0x5b4a2c, 8), cone(0, 0.66, 0, 0.15, 0.26, 0x5b4a2c, 7));
  p.push(box(-1.5, 0, -1.6, 0.07, 2.0, 0.07, T), ...at(S.map((q) => ({ ...q, y: q.y + 1.3 })), -1.5, -1.6));
  return { parts: p };
}

/** A hide tent of poles, its mouth toward +z: dark inside, flaps drawn back, poles crossed over the top, a patch or two. */
export function hideTent(h: number, R: number, c: number, r: () => number): Part[] {
  const n = 8;
  const turn = Math.PI / n; // a flat side faces +z
  const p: Part[] = [cone(0, 0, 0, R, h, c, n, turn), cyl(0, 0, 0, R * 1.02, h * 0.09, shade(c, 0.72), n, 0.92)].map((q) => ({ ...q, ry: turn }));
  const flat = R * Math.cos(turn);
  const lean = Math.atan2(flat, h);
  // Things laid on the leaning front: `u` up the slope from the ground, `s` across.
  const on = (s: number, u: number, w: number, len: number, t: number, col: number, face = 0, o = 0.01): Part => at([centred({ s: 'box', x: s, z: flat - Math.sin(lean) * u + o, w, h: len, d: t, c: col, rx: -lean }, Math.cos(lean) * u)], 0, 0, face)[0]!;
  p.push(on(0, 0.22, 0.44, 0.42, 0.05, 0x1c1713, 0, 0.018), on(0, 0.6, 0.38, 0.4, 0.05, 0x1c1713), on(0, 0.9, 0.24, 0.24, 0.05, 0x1c1713));
  for (const s of [-1, 1]) p.push(on(s * 0.2, 0.34, 0.08, 0.56, 0.05, shade(c, 1.28), 0, 0.04));
  for (const f of [2, 5]) p.push(on((r() - 0.5) * 0.2, 0.45 + r() * 0.4, 0.3, 0.26, 0.04, shade(c, f === 2 ? 1.35 : 0.7), (f * Math.PI) / 4));
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.3;
    p.push(rod([-Math.cos(a) * 0.06, h - 0.22, -Math.sin(a) * 0.06], [Math.cos(a) * 0.24, h + 0.42 + (i % 2) * 0.1, Math.sin(a) * 0.24], 0.028, C.TIMBER, 4));
  }
  return p;
}

/** A bandit camp (about 7 m across): a chief's shelter and two hide tents round a roasting fire, stakes, a skull totem, loot. */
export function camp(): Model {
  const r = rng(81);
  const T = C.TIMBER;
  const BONE = 0xe8e0cc;
  const p: Part[] = [cyl(0, 0, 0, 3.2, 0.03, shade(C.SOIL, 0.8), 14)];
  // The fire in a ring of stones, a haunch on the spit over it.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    p.push(blob(Math.cos(a) * 0.56, -0.05, Math.sin(a) * 0.56, 0.26, 0.24, 0.24, shade(C.STONE_D, 0.85 + r() * 0.3)));
  }
  p.push(cyl(0, 0.02, 0, 0.44, 0.03, 0x2a2420, 8), log(0, 0.03, 0.06, 0.06, 0.72, C.LOG, 0.5, 5), log(0, 0.05, -0.04, 0.06, 0.7, 0x3a2a20, -0.7, 5), ...flames(0, 0.08, 0, 0.24, 0.52));
  for (const x of [-0.86, 0.86]) for (const s of [-1, 1]) p.push(rod([x, 0.02, s * 0.24], [x, 1.22, -s * 0.07], 0.035, T, 4));
  p.push(log(0, 1.05, 0, 0.025, 2.0, C.IRON, 0, 5), blob(0, 0.9, 0, 0.6, 0.34, 0.34, 0x8a4a2c, 1), log(0.36, 1.04, 0, 0.035, 0.2, BONE, 0, 5));
  p.push(log(1.5, 0.02, 0.5, 0.15, 1.0, C.LOG, Math.PI / 2 - 0.25), log(-1.35, 0.02, 0.62, 0.15, 1.0, C.LOG, Math.PI / 2 + 0.4));
  // Two hide tents facing the fire.
  for (const [x, z, h, c] of [[1.75, -1.5, 1.95, 0x6b5a44], [-0.35, 2.05, 1.85, 0x5a4633]] as const) p.push(...at(hideTent(h, 0.98, c, r), x, z, Math.atan2(-x, -z)));
  // The chief's shelter: striped hides over a ridge pole between crossed poles, furs inside, his flag.
  const q: Part[] = [];
  const TH = 1.75;
  const TD = 1.9;
  const TW = 2.0;
  for (const [i, c] of [0x7a2f28, 0x40342a, 0x7a2f28, 0x40342a, 0x7a2f28].entries()) q.push(roof(-0.8 + i * 0.4, 0, 0, 0.4, TH, TD, c));
  q.push(roof(-1.005, 0.0, 0, 0.03, TH * 0.86, TD * 0.8, shade(0x40342a, 0.8)), roof(1.005, 0.0, 0, 0.03, TH * 0.82, TD * 0.62, 0x1c1713));
  for (const s of [-1, 1]) for (const sz of [-1, 1]) q.push(rod([s * 1.08, 0.02, sz * (TD / 2 + 0.07)], [s * 1.08, TH + 0.42, -sz * 0.2], 0.04, T, 4));
  q.push(log(0, TH - 0.02, 0, 0.045, TW + 0.5, T, 0, 5), box(1.2, 0.02, 0, 0.55, 0.05, 0.75, 0x8a7355), blob(1.32, TH - 0.12, 0, 0.17, 0.24, 0.3, BONE));
  for (const s of [-1, 1]) q.push(centred({ s: 'cone', x: 1.32, z: s * 0.24, w: 0.09, h: 0.32, d: 0.09, c: shade(BONE, 0.8), n: 5, rx: s * 1.0 }, TH + 0.12));
  p.push(...at(q, -1.72, -1.38, Math.atan2(1.38, 1.72)));
  p.push(cyl(-0.35, 0, -2.5, 0.05, 3.1, T, 5), ...flag(-0.3, 2.35, -2.5, 0.95, 0.62, 1, 0x231d1b, false), cone(-0.35, 3.1, -2.5, 0.07, 0.22, C.IRON, 4));
  // The totem: skulls on a crossed pole with feathers hanging from it.
  p.push(cyl(2.35, 0, 1.1, 0.06, 2.0, T, 5), box(2.35, 1.5, 1.1, 0.9, 0.07, 0.07, T), blob(2.35, 1.94, 1.1, 0.25, 0.28, 0.27, BONE, 1), box(2.35, 1.88, 1.17, 0.13, 0.1, 0.12, BONE));
  for (const s of [-1, 1]) p.push(box(2.35 + s * 0.06, 2.06, 1.215, 0.055, 0.06, 0.05, 0x1c1713), blob(2.35 + s * 0.38, 1.52, 1.1, 0.18, 0.2, 0.18, shade(BONE, 0.9)), ...hung([box(2.35 + s * 0.22, 1.12, 1.1, 0.13, 0.38, 0.03, s < 0 ? 0x7a2f28 : 0x40342a)], 1.5, 0.38, 0.05, s));
  // Loot: an open chest, sacks, a crate, a keg. Spears and shields stacked by it.
  p.push(...at([box(0, 0.02, 0, 0.62, 0.3, 0.4, 0x5b3c22), box(0, 0.32, 0, 0.52, 0.05, 0.3, C.GOLD), blob(0.08, 0.3, 0, 0.3, 0.16, 0.22, C.GOLD), ...[-0.24, 0.24].map((x) => box(x, 0.015, 0, 0.06, 0.312, 0.415, C.IRON)), centred({ s: 'box', x: 0, z: -0.27, w: 0.62, h: 0.38, d: 0.06, c: 0x5b3c22, rx: -0.35 }, 0.5)], 1.15, 2.2, 0.5));
  p.push(...crate(1.85, 2.0, 0.44, 0.4), ...barrel(-2.35, 0.85, 0.52), blob(0.72, -0.03, 2.62, 0.34, 0.4, 0.32, SACK), blob(-2.25, -0.03, 1.4, 0.36, 0.42, 0.34, shade(SACK, 0.88)));
  // Sharpened stakes leaning out all round, with gaps, lashed to a rail in threes.
  for (let g = 0; g < 6; g++) {
    if (g === 1) continue; // the way in
    const a0 = (g / 6) * Math.PI * 2 + 0.36;
    for (let i = -1; i <= 1; i++) {
      const a = a0 + i * 0.13;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      p.push(rod([c * 3.08, -0.05, s * 3.08], [c * 3.26, 0.95 + r() * 0.2, s * 3.26], 0.06, C.LOG, 5));
    }
    const e = (d: number): [number, number, number] => [Math.cos(a0 + d) * 3.17, 0.62, Math.sin(a0 + d) * 3.17];
    p.push(rod(e(-0.19), e(0.19), 0.035, T, 4));
  }
  return { parts: p, lights: [[0, 0.6, 0]], fx: [{ k: 'smoke', p: [0, 1.25, 0], size: 0.9 }, { k: 'fire', p: [0, 0.3, 0], size: 0.7 }] };
}

/** A barracks (3x3): a long framed hall with the town's arms, and a yard with a weapon rack, a straw dummy, archery butts and the flag. */
export function barracks(): Model {
  const r = rng(91);
  const T = C.TIMBER;
  const p: Part[] = [box(0, 0, 0, 5.8, 0.04, 5.8, shade(C.SOIL, 0.9))];
  const w = 5.0;
  const d = 2.3;
  const z0 = -1.4;
  const B = 0.85;
  const H = 2.3;
  const q: Part[] = [...foot(r, w, d, B, C.STONE_D), ...storey(B, H, w, d, C.PLASTER, T)];
  q.push(...frame(B, H, w, d / 2, [[0.8, '/'], [0.75, 'w'], [0.7, 'x'], [1.25, 'd'], [0.7, 'x'], [0.75, 'w'], [0.8, '\\']], T));
  q.push(...at(frame(B, H, w, d / 2, [[0.8, '/'], [0.8, 'w'], [0.8, 'x'], [0.8, '-'], [0.8, 'x'], [0.8, 'w'], [0.8, '\\']], T), 0, 0, Math.PI));
  for (const s of [-1, 1]) q.push(...at([...frame(B, H, d, w / 2, [[0.7, '/'], [0.9, 'w'], [0.7, '\\']], T, -0.004), ...win(0, B + 0.98, w / 2, { t: T, w: 0.5, h: 0.44 })], 0, 0, (s * Math.PI) / 2));
  const wx = 1.32;
  for (const x of [-wx, wx]) q.push(...win(x, B + 0.98, d / 2, { t: T, w: 0.46, h: 0.44, shut: 0x7c2a26 }), ...at(win(x * 1.055, B + 0.98, d / 2, { t: T, w: 0.46, h: 0.44 }), 0, 0, Math.PI));
  // The porch: a gabled hood on posts over the door, the arms in its gable, banners either side.
  q.push(box(0, 0.04, d / 2 + 0.1, 1.24, B - 0.04, 0.2, C.STONE_D), box(0, 0.04, d / 2 + 0.42, 1.16, 0.44, 0.5, C.STONE), box(0, 0.04, d / 2 + 0.77, 1.16, 0.2, 0.24, C.STONE));
  q.push({ ...box(0, B, d / 2 + 0.03, 0.82, 1.3, 0.1, C.DOOR), door: true }, box(0, B + 0.01, d / 2 + 0.085, 0.03, 1.27, 0.02, shade(C.DOOR, 0.6)), ...[0.22, 1.0].map((y) => box(0, B + y, d / 2 + 0.085, 0.7, 0.06, 0.03, C.IRON)));
  for (const s of [-1, 1]) q.push(box(s * 0.47, B, d / 2 + 0.05, 0.13, 1.32, 0.12, T), box(s * 0.62, 0.04, d / 2 + 0.62, 0.12, 2.2, 0.12, T));
  q.push(box(0, 2.22, d / 2 + 0.62, 1.4, 0.12, 0.13, T));
  q.push(...at([...courseRoof(2.32, 0, 1.0, 0.66, 1.74, 3, C.TILE, 0.016, 0.04), ...gables(2.33, 0, 1.0, 0.66, 1.74, C.PLASTER).slice(0, 1), roof(0.51, 2.33, 0, 0.04, 0.52, 1.36, C.PLASTER), ...vergeBoards(2.33, 0, 1.02, 0.74, 1.78, T, 0.1).filter((v) => v.x < 0)], 0, d / 2 + 0.38, Math.PI / 2));
  q.push(...crest(0, 2.7, d / 2 + 0.905, 0.27));
  for (const s of [-1, 1]) q.push(...at(roundShield(0, 1.4, 0, 0.2, s < 0 ? C.BANNER : 0x2f4a6b, C.GOLD), s * 2.24, d / 2 + 0.06));
  // A long tiled roof with framed gables, a chimney at the right end.
  const RH = 1.5;
  const RD = d + 0.66;
  const RW = w + 0.5;
  q.push(...gabled(H, 0, RW, RH, RD, 6, C.TILE_D, T), ...gables(H + 0.01, 0, RW, RH, RD, C.PLASTER));
  for (const s of [-1, 1]) q.push(...at([...gableFrame(H + 0.04, RW / 2 + 0.03, RH * 0.78, RD * 0.78, T, true), box(0, H + 0.17, RW / 2 + 0.036, 0.42, 0.36, 0.05, C.WINDOW)], 0, 0, (s * Math.PI) / 2));
  q.push(...stack(1.75, -0.42, H + 0.6, H + RH + 0.55, 0.46, 0.46, C.STONE, 1));
  p.push(...at(q, 0, z0));
  // A weapon rack: spears against a rail, shields hung on its outside.
  for (const z of [0.6, 2.0]) p.push(box(-2.3, 0, z, 0.09, 1.3, 0.09, T), box(-2.3, 0.04, z, 0.46, 0.07, 0.1, T));
  p.push(box(-2.3, 1.1, 1.3, 0.08, 0.08, 1.5, T));
  for (let i = 0; i < 5; i++) p.push(box(-2.24, 0, 0.75 + i * 0.3 - 0.05, 0.04, 2.1, 0.04, C.TIMBER_L), cone(-2.24, 2.1, 0.75 + i * 0.3 - 0.05, 0.05, 0.25, IRON_L, 4));
  for (let i = 0; i < 3; i++) p.push(...at(roundShield(0, 0.95, 0, 0.23, i % 2 ? C.BANNER : 0x2f4a6b, i % 2 ? C.GOLD : 0xe8e0cc), -2.375, 0.82 + i * 0.5, -Math.PI / 2));
  // A straw dummy with a painted shield, and a pair of archery butts facing the yard.
  p.push(box(0.35, 0, 1.6, 0.08, 1.3, 0.08, T), box(0.35, 0.04, 1.6, 0.6, 0.06, 0.1, T), blob(0.35, 0.72, 1.6, 0.36, 0.66, 0.3, C.HAY, 1), box(0.35, 1.08, 1.6, 0.86, 0.07, 0.07, T), blob(0.35, 1.32, 1.6, 0.21, 0.24, 0.21, C.HAY, 1), cyl(0.35, 1.46, 1.6, 0.13, 0.1, IRON_L, 7, 0.7), ...roundShield(0.72, 1.1, 1.66, 0.18, 0x2f4a6b, 0xe8e0cc));
  for (const z of [0.9, 2.05]) {
    p.push(log(2.45, 0.25, z, 0.42, 0.25, C.HAY, 0, 12));
    for (const dz of [-0.3, 0.3]) p.push(box(2.6, 0, z + dz, 0.06, 1.0, 0.06, T));
    p.push(log(2.31, 0.67 - 0.3, z, 0.3, 0.04, 0xe8e0cc, 0, 12), log(2.285, 0.67 - 0.16, z, 0.16, 0.04, C.BANNER, 0, 10));
  }
  // The flag in the yard, clear of the eaves.
  p.push(box(-1.3, 0, 1.25, 0.4, 0.22, 0.4, C.STONE_D), cyl(-1.3, 0, 1.25, 0.06, 4.6, T, 6), ...flag(-1.24, 3.62, 1.25, 1.35, 0.84), cone(-1.3, 4.6, 1.25, 0.1, 0.24, C.GOLD, 5));
  p.push(...barrel(1.35, 0.22, 0.55), ...barrel(1.9, 0.2, 0.5), ...crate(-1.45, 2.4, 0.45, 0.4), ...lanternPost(-1.0, 0.24, 1.9));
  return { parts: litPanes(p), lights: [[-1.0, 1.65, 0.24]], fx: [{ k: 'smoke', p: [1.75, H + RH + 0.93, z0 - 0.42], when: 'hearth' }] };
}
