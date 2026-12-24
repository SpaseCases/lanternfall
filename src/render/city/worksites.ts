// Buildings pass, round 2 (owner: "Upgrade other buildings like the houses"): the work places that
// still looked plain beside the new keep, drawn again: the woodcutter's yard, the smithy, the
// smelter, the barracks and the bandit camp. Same footprints and doors as before.
// What moves in them (saw, bellows, glow, flags) is marked with the helpers in moving.ts.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { foot, frame, stack, storey, win } from './houses.ts';
import { DARK, gableBoards, leanTo, ridgeLog, trodden } from './dressing.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, lanternPost, log, rng, roof, shade, thing } from './kit.ts';
import { ashlar, centred, courseRoof, drumStones, quoins, type Hole } from './masonry.ts';
import { flag, flames, hung, litPanes, swinging, working } from './moving.ts';
import { wearAt } from './wearing.ts';
import { brace, crest, gableFrame, gables, rod, roundShield, vergeBoards } from './timber.ts';

const SHAKE = 0x6d5a45;
const IRON_L = 0x8d9298;
const SACK = 0xc7b48a;
const BARK = 0x6f5138;
const MOSS = 0x6f7d45;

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

/**
 * The woodcutter's yard: a cabin of waney boards with its steep gable to the street, a low open shed
 * against it stacked with trunks, a log on trestles being sawn, a round stack of split wood drying.
 */
export function woodcutter(): Model {
  const r = rng(5);
  const T = C.TIMBER;
  const L = shade(C.TIMBER_L, 1.04);
  const ROOF = 0x65573c;
  const [x0, x1, zb, zf, H] = [-1.72, -0.12, -1.66, -0.12, 1.86];
  const [xm, zm] = [(x0 + x1) / 2, (zb + zf) / 2];
  const p: Part[] = trodden(shade(C.SOIL, 1.1), [[0.35, -0.6, 1.4, 0.9], [-0.7, 1.05, 0.98, 1.0], [0.8, 1.05, 1.0, 0.94]]);
  // The cabin: stone sills, corner posts, wavy-edged boards lying one over another.
  p.push(box(xm, 0, zm, x1 - x0 + 0.16, 0.14, zf - zb + 0.13, C.ROCK_D), box(xm, 0.1, zm, x1 - x0 - 0.06, H - 0.1, zf - zb - 0.06, DARK));
  const wall = (len: number, z: number, gap?: readonly [number, number, number]): Part[] => {
    const q: Part[] = [];
    for (let i = 0; i < 9; i++) {
      const y = 0.13 + i * 0.192;
      for (const [a, b] of gap && y < gap[2] ? [[-len / 2, gap[0]], [gap[1], len / 2]] as const : [[-len / 2, len / 2]] as const) q.push({ ...box((a + b) / 2, y, z + (i % 2) * 0.014, b - a, 0.2 - r() * 0.02, 0.075, shade(L, 0.74 + r() * 0.4)), ...(r() < 0.08 ? { gone: wearAt(r()) } : {}) });
    }
    return q;
  };
  const [w, d] = [x1 - x0, zf - zb];
  p.push(...at(wall(w - 0.1, d / 2 - 0.02, [-0.38, 0.5, 1.5]), xm, zm), ...at(wall(w - 0.1, d / 2 - 0.02), xm, zm, Math.PI), ...at(wall(d - 0.1, w / 2 - 0.02), xm, zm, -Math.PI / 2), ...at(wall(d - 0.1, w / 2 - 0.02), xm, zm, Math.PI / 2));
  for (const x of [x0, x1]) for (const z of [zb, zf]) p.push(box(x, 0.08, z, 0.2, H - 0.06, 0.2, T));
  p.push({ ...box(-0.86, 0.08, zf + 0.05, 0.66, 1.42, 0.06, C.DOOR), door: true }, box(-0.86, 1.5, zf + 0.05, 0.9, 0.12, 0.13, T), box(-0.86, 0, zf + 0.26, 0.8, 0.09, 0.3, C.ROCK));
  for (const y of [0.4, 1.12]) p.push(box(-0.9, y, zf + 0.085, 0.5, 0.05, 0.02, C.IRON));
  for (const x of [-1.24, -0.48]) p.push(box(x, 0.08, zf + 0.05, 0.1, 1.42, 0.1, T));
  p.push(...at(win(0, 1.15, d / 2 + 0.03, { t: T, w: 0.4, h: 0.4, shut: 0x6b5a3a }), xm, zm, Math.PI), ...at(win(0, 1.15, w / 2 + 0.03, { t: T, w: 0.42, h: 0.4, shut: 0x6b5a3a }), xm, zm, -Math.PI / 2));
  // Its roof, ridge toward the street: mossy shakes, a log along the top, boards in the gable, a big saw blade hung on them.
  const [RW, RH, RD] = [d + 0.62, 1.42, w + 0.62];
  p.push(...at([...gabled(H + 0.02, 0, RW, RH, RD, 6, ROOF, T).map((q) => (q.s === 'roof' && q.d === 0.36 ? { ...q, y: q.y - 0.03, h: 0.32, d: 0.44 } : q)), ...ridgeLog(H + RH + 0.13, 0, RW + 0.18, C.LOG, 0.085), ...gableBoards(15, H + 0.035, RW - 0.03, RH - 0.04, RD - 0.12, L, 0.16)], xm, zm + 0.02, -Math.PI / 2));
  const gz = zm + 0.02 + RW / 2 + 0.075;
  p.push(box(xm, H - 0.01, gz - 0.035, w + 0.36, 0.13, 0.17, T));
  for (let i = 0; i < 7; i++) p.push(box(xm - 0.48 + i * 0.16, H + 0.3 - Math.abs(i - 3) * 0.012, gz, 0.158, 0.16 - Math.abs(i - 3) * 0.018, 0.03, IRON_L), cone(xm - 0.48 + i * 0.16, H + 0.22, gz, 0.05, 0.1, IRON_L, 4));
  for (const s of [-1, 1]) p.push(box(xm + s * 0.6, H + 0.24, gz + 0.004, 0.06, 0.3, 0.06, C.LOG_END));
  for (const [x, z, k] of [[-0.36, -0.9, 1], [-1.4, -0.4, 0.85]] as const) p.push(centred({ s: 'ico', x, z, w: 0.5 * k, h: 0.12, d: 0.62 * k, c: shade(MOSS, 0.86 + k * 0.2), n: 1, rz: -Math.sign(x - xm) * Math.atan2(RH, RD / 2) }, H + 0.215 + RH * (1 - Math.abs(x - xm) / (RD / 2))));
  // The shed: poles, a low roof falling away from the cabin, whole trunks under it with their ends to the street.
  p.push(...at(leanTo(16, 1.72, 1.98, 1.46, 1.92, ROOF, { holes: 3 }), -0.06, zm - 0.02, Math.PI / 2));
  for (const z of [zb + 0.04, zf]) p.push(cyl(1.68, 0, z, 0.075, 1.5, T, 7), cyl(0.78, 0, z, 0.07, 1.72, T, 7), rod([-0.04, 1.9, z], [1.86, 1.38, z], 0.055, L, 6), rod([1.68, 1.05, z], [1.34, 1.5, z], 0.035, T, 5));
  p.push(rod([1.68, 1.44, zb - 0.1], [1.68, 1.44, zf + 0.12], 0.05, L, 6));
  for (const [row, n] of [5, 4, 3].entries()) for (let i = 0; i < n; i++) {
    const [x, y, k, len] = [0.24 + i * 0.335 + row * 0.168, row * 0.268, 0.158 + r() * 0.012, 1.56 + (r() - 0.5) * 0.12];
    const c = shade(i % 4 === 2 ? 0x8f8674 : BARK, 0.86 + r() * 0.34);
    p.push(log(x, y, zm + 0.02, k, len, c, Math.PI / 2, 7));
    for (const s of [-1, 1]) p.push(log(x, y + k * 0.14, zm + 0.02 + s * (len / 2 + 0.005), k * 0.86, 0.016, shade(C.LOG_END, 0.9 + r() * 0.18), Math.PI / 2, 7), log(x, y + k * 0.62, zm + 0.02 + s * (len / 2 + 0.01), k * 0.38, 0.02, shade(C.LOG_END, 0.7), Math.PI / 2, 5));
  }
  // The log on its trestles, cut half through by a frame saw that runs while someone works.
  const lz = 1.12;
  const ly = 0.62;
  for (const x of [-1.45, -0.2]) for (const s of [-1, 1]) p.push(rod([x, 0.02, lz + s * 0.4], [x, ly + 0.26, lz - s * 0.37], 0.045, T, 4));
  for (const [x, len] of [[-1.23, 0.992], [-0.2, 1.012]] as const) p.push(log(x, ly, lz, 0.17, len, BARK, 0, 8), log(x + Math.sign(x + 0.72) * (len / 2 + 0.005), ly + 0.02, lz, 0.148, 0.014, C.LOG_END, 0, 8), log(x + Math.sign(x + 0.72) * (len / 2 + 0.01), ly + 0.1, lz, 0.07, 0.016, shade(C.LOG_END, 0.72), 0, 7));
  p.push(...working([box(-0.72, ly + 0.02, lz, 0.016, 0.17, 1.0, IRON_L), ...[-0.5, 0.5].map((q) => box(-0.72, ly - 0.02, lz + q, 0.035, 0.5, 0.05, C.TIMBER_L)), box(-0.72, ly + 0.45, lz, 0.034, 0.045, 0.96, C.TIMBER_L)], [0, 0, 0.16], 4.2));
  p.push(blob(-0.72, -0.06, lz, 0.7, 0.18, 0.76, 0xd9b77c, 1), blob(-0.5, -0.05, lz + 0.3, 0.4, 0.12, 0.36, 0xe3c58e, 1));
  // Split wood stacked in the round to dry, bark thatched over its top.
  const [hx, hz] = [1.24, 1.12];
  for (let k = 0; k < 4; k++) for (let i = 0; i < 11; i++) {
    const a = ((i + (k % 2) * 0.5) / 11) * Math.PI * 2, R = 0.36;
    p.push(...at([box(0, 0.02 + k * 0.19, R, 0.19 + r() * 0.04, 0.176, 0.4, shade(i % 3 ? C.LOG_END : 0xa67c4c, 0.8 + r() * 0.32))], hx, hz, a));
  }
  p.push(cyl(hx, 0, hz, 0.4, 0.78, DARK, 9), cyl(hx, 0.77, hz, 0.6, 0.2, shade(BARK, 0.92), 10, 0.62), cyl(hx, 0.95, hz, 0.42, 0.15, shade(BARK, 1.12), 9, 0.3));
  // The chopping block between them, an axe in it, billets lying round.
  p.push(cyl(0.38, 0, 1.52, 0.24, 0.38, BARK, 9), cyl(0.38, 0.38, 1.52, 0.225, 0.02, C.LOG_END, 9), ...axe(0.4, 0.4, 1.52));
  for (const [x, z, a] of [[0.04, 1.78, 0.6], [0.72, 1.82, -0.4], [0.5, 1.02, 1.2], [0.2, 1.12, 0.3]] as const) p.push(box(x, 0.02, z, 0.12, 0.11, 0.32, shade(C.LOG_END, 0.86 + r() * 0.2), a));
  p.push(...thing([cyl(-1.68, 0, 1.7, 0.2, 0.3, BARK, 7), cyl(-1.68, 0.3, 1.7, 0.18, 0.02, C.LOG_END, 7)]));
  return { parts: litPanes(p) };
}

/** `great` (9g, 11e): a broad stack with two flues and a smoke vent along the ridge. */
/** The smithy: a stone forge open to the front, a hooded hearth with bellows, an anvil, a sign over the street. */
export function smithy(great = false): Model {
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
  const top = great ? 4.6 : 4.05;
  p.push(...stack(hx, hz - 0.13, 2.02, top, great ? 0.86 : 0.52, great ? 0.68 : 0.46, C.STONE, great ? 2 : 1));
  if (great) {
    p.push(...at(ashlar(58, -0.4, 0.4, 3.0, top - 0.44, 0.34, [], 0.7, 0.24, C.STONE), hx, hz - 0.13), ...at(ashlar(59, -0.4, 0.4, 3.0, top - 0.44, 0.34, [], 0.7, 0.24, C.STONE), hx, hz - 0.13, Math.PI));
    // The vent: louvres either side under a little roof of its own.
    const [vx, vy] = [0.86, H + 0.12 + 1.15 - 0.24];
    p.push(box(vx, vy, zm, 0.94, 0.6, 0.5, 0x2a2320), ...[-1, 1].map((s) => box(vx + s * 0.47, vy, zm, 0.09, 0.62, 0.56, T)), ...[0, 1, 2].map((i) => box(vx, vy + 0.26 + i * 0.12, zm, 0.98, 0.04, 0.57, shade(T, 1.3))));
    p.push(...at(gabled(vy + 0.6, 0, 1.3, 0.4, 0.96, 2, C.TILE_D, T), vx, zm));
  }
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
  return { parts: p, lights: [[hx, 1.0, hz + 0.45]], fx: [{ k: 'smoke', p: [hx, top + 0.43, hz - 0.13], dark: true, size: 1.1, when: 'work' }, { k: 'sparks', p: [0, 0.75, -0.12], when: 'work' }] };
}

/** `great` (9g, 11e): two stacks on the furnace, one of them half as tall again. */
/** The smelter: a stepped stone furnace with an arched, glowing mouth, bellows under a lean roof, ore, charcoal and iron. */
export function smelter(great = false): Model {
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
  const stacks: [number, number, number][] = great ? [[fx - 0.37, 0.45, 2.45], [fx + 0.43, 0.37, 1.35]] : [[fx, 0.6, 1.6]]; // where, how wide, how tall
  for (const [x, rad, h] of stacks) {
    const k = rad / 0.6;
    p.push(cyl(x, 2.09, fz, rad, h, shade(C.STONE, 0.94), 10, 0.74), ...drumStones(47, x, fz, rad * 0.925, 10, 2.2, 2.55, 0.6, undefined, C.STONE_L), ...[0.41, 0.756].map((f) => cyl(x, 2.09 + f * h, fz, rad * (1 - 0.26 * f) + 0.025, 0.08, C.IRON, 10)));
    p.push(cyl(x, 2.09 + h, fz, 0.54 * k, 0.16, great ? C.STONE_L : C.STONE, 10), cyl(x, 2.25 + h, fz, 0.36 * k, 0.02, 0x1d1a18, 10));
  }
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
  return { parts: p, lights: [[fx, 0.45, mz + 0.35]], fx: [...stacks.map(([x, , h]) => ({ k: 'smoke' as const, p: [x, (great ? 2.5 : 2.35) + h, fz] as [number, number, number], dark: true, size: great ? 1.25 : 1.6, when: 'work' as const })), { k: 'sparks', p: [stacks[0]![0], 2.3 + stacks[0]![2], fz], size: 1.2, when: 'work' }, { k: 'fire', p: [fx, 0.3, mz + 0.24], size: 0.5, when: 'work' }] };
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

/** 9l: builders' camp beside a far site (4 m square): a patched canvas tent, its mouth toward +z, and a cooking fire before it. */
export function siteTent(): Model {
  const r = rng(83);
  const T = C.TIMBER;
  const p: Part[] = [cyl(0, 0, 0, 1.75, 0.03, shade(C.SOIL, 0.85), 12)];
  // Four lengths of canvas over a ridge pole, the front dark inside with its flaps drawn back.
  for (let i = 0; i < 4; i++) p.push(roof(0, 0, -1.3 + i * 0.46, 0.455, 1.35 + (i % 2) * 0.025, 1.7, shade(i === 1 ? 0xb39c74 : 0xc9b68f, 0.94 + r() * 0.12), Math.PI / 2));
  p.push(roof(0, 0, 0.325, 0.05, 1.08, 1.05, 0x1c1713, Math.PI / 2));
  for (const s of [-1, 1]) p.push(rod([s * 0.62, 0.02, 0.36], [s * 0.1, 1.12, 0.36], 0.05, 0xdac9a2, 5));
  p.push(rod([0, 1.36, -1.68], [0, 1.36, 0.42], 0.035, T, 5));
  for (const z of [-1.6, 0.38]) p.push(rod([0, 0, z], [0, 1.55, z], 0.04, T, 5));
  for (const s of [-1, 1]) for (const z of [-1.2, -0.2]) p.push(rod([s * 0.52, 0.55, z], [s * 1.2, 0.03, z], 0.013, C.ROPE, 4), cone(s * 1.2, 0, z, 0.035, 0.16, T, 4));
  // The fire: stones, two logs, a pot hung from three poles.
  const fz = 1.2;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    p.push(blob(Math.cos(a) * 0.32, -0.03, fz + Math.sin(a) * 0.32, 0.17, 0.16, 0.16, shade(C.STONE_D, 0.85 + r() * 0.3)));
  }
  p.push(log(0, 0.03, fz + 0.03, 0.045, 0.42, C.LOG, 0.5, 5), log(0, 0.05, fz - 0.03, 0.045, 0.42, 0x3a2a20, -0.7, 5), ...flames(0, 0.07, fz, 0.13, 0.28));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    p.push(rod([Math.cos(a) * 0.45, 0, fz + Math.sin(a) * 0.45], [-Math.cos(a) * 0.04, 1.12, fz - Math.sin(a) * 0.04], 0.022, T, 4));
  }
  p.push(rod([0, 0.68, fz], [0, 1.06, fz], 0.01, C.IRON, 4), cyl(0, 0.46, fz, 0.13, 0.22, C.IRON, 8, 1.15));
  // A log to sit on, a bedroll airing, the axe in its block.
  p.push(log(-0.95, 0.02, 1.0, 0.12, 0.8, C.LOG, Math.PI / 2 - 0.3), log(1.0, 0.02, 0.62, 0.11, 0.6, 0x7a4b3a, 0.35, 7), ...axe(1.05, 0, 1.15));
  return { parts: p, lights: [[0, 0.35, fz]], fx: [{ k: 'smoke', p: [0, 1.25, fz], size: 0.5 }, { k: 'fire', p: [0, 0.12, fz], size: 0.2 }] };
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
  p.push(cyl(-0.35, 0, -2.5, 0.05, 3.1, T, 5), ...flag(-0.3, 2.35, -2.5, 0.95, 0.62, 1, 0x231d1b), cone(-0.35, 3.1, -2.5, 0.07, 0.22, C.IRON, 4));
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
  for (const s of [-1, 1]) q.push(...at(roundShield(0, 1.4, 0, 0.2, s < 0 ? C.BANNER : 0x2f4a6b, C.CHARGE), s * 2.24, d / 2 + 0.06));
  // A long tiled roof with framed gables, a chimney at the right end.
  const RH = 1.5;
  const RD = d + 0.66;
  const RW = w + 0.5;
  q.push(...gabled(H, 0, RW, RH, RD, 6, C.TILE_D, T), ...gables(H + 0.01, 0, RW, RH, RD, C.PLASTER));
  for (const s of [-1, 1]) q.push(...at([...gableFrame(H + 0.04, RW / 2 + 0.03, RH * 0.78, RD * 0.78, T, true), box(0, H + 0.17, RW / 2 + 0.036, 0.42, 0.36, 0.05, C.WINDOW)], 0, 0, (s * Math.PI) / 2));
  q.push(...stack(1.75, -0.42, H + 0.6, H + RH + 0.55, 0.46, 0.46, C.STONE, 1));
  p.push(...at(q, 0, z0), ...barracksYard());
  return { parts: litPanes(p), lights: [[-1.0, 1.65, 0.24]], fx: [{ k: 'smoke', p: [1.75, H + RH + 0.93, z0 - 0.42], when: 'hearth' }] };
}

/** The yard before a barracks, plain or great (9g). */
export function barracksYard(): Part[] {
  const T = C.TIMBER;
  const p: Part[] = [];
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
  return p;
}
