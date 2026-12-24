// The storehouse and the granary (2x2 each; milestone 11: rebuilt).

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, rng, shade, thing } from './kit.ts';
import { boarding, DARK, gablet, hipCaps, leanTo, ridgeCap, trodden } from './dressing.ts';
import { frame } from './houses.ts';
import { ashlar, courseRoof, quoins, type Hole } from './masonry.ts';
import { litPanes, swinging } from './moving.ts';
import { pointCover } from './roofing.ts';
import { brace, gableFrame, gables, rod, vergeBoards } from './timber.ts';

const SACK = 0xc7b48a;
const GRAIN = 0xe0b54c;
const sack = (x: number, z: number, k = 1, y = 0): Part[] => thing([blob(x, y - 0.03, z, 0.32, 0.46, 0.32, shade(SACK, k), 1), box(x, y + 0.4, z, 0.1, 0.09, 0.1, shade(SACK, k * 0.85), 0.4)]);

/**
 * The storehouse: stone below, a framed loft over it, a tall hoist gable over the big doors with a
 * sack going up, and an open tiled lean-to of barrels and crates down its left side. The rope hangs
 * from the beam's tip, clear of the doors (owner, 7b).
 */
export function storehouse(): Model {
  const T = C.TIMBER;
  const [cx, z0, w, d] = [0.27, -0.12, 2.66, 2.76];
  const fz = z0 + d / 2;
  const H1 = 1.6, H = 2.72;
  const STONE = C.WARM;
  const b: Part[] = [box(0, 0, 0, w + 0.16, 0.2, d + 0.16, C.WARM_D), box(0, 0.05, 0, w, H1 - 0.05, d, STONE)];
  // Laid stone on all four faces, cut away round the doors and the barred slits.
  const slit = (x: number, out: number): Part[] => [box(x, 0.62, out + 0.02, 0.36, 0.62, 0.1, shade(STONE, 1.2)), box(x, 0.7, out + 0.045, 0.18, 0.46, 0.08, DARK), ...[-0.04, 0.04].map((dx) => box(x + dx, 0.71, out + 0.07, 0.022, 0.44, 0.05, C.IRON))];
  const slitHole = (x: number): Hole => [x - 0.21, x + 0.21, 0.6, 1.26];
  b.push(...ashlar(21, -w / 2 + 0.02, w / 2 - 0.02, 0.22, H1, d / 2, [[-1.02, 0.5, 0, 1.6], slitHole(0.92)], 0.94, 0.27, STONE), ...slit(0.92, d / 2));
  b.push(...at([...ashlar(22, -w / 2 + 0.02, w / 2 - 0.02, 0.22, H1, d / 2, [slitHole(-0.7), slitHole(0.7)], 0.94, 0.27, STONE), ...slit(-0.7, d / 2), ...slit(0.7, d / 2)], 0, 0, Math.PI));
  b.push(...at([...ashlar(23, -d / 2 + 0.02, d / 2 - 0.02, 0.22, H1, w / 2, [slitHole(-0.6), slitHole(0.6)], 0.94, 0.27, STONE), ...slit(-0.6, w / 2), ...slit(0.6, w / 2)], 0, 0, Math.PI / 2), ...at(ashlar(24, -d / 2 + 0.02, d / 2 - 0.02, 0.22, H1, w / 2, [], 0.8, 0.27, STONE), 0, 0, -Math.PI / 2));
  b.push(...quoins(w, d, 0.22, H1, shade(STONE, 1.16), 0.34));
  // The loft: it juts a little over a row of beam ends, framed all round.
  const [W, D] = [w + 0.16, d + 0.16];
  b.push(box(0, H1, 0, W + 0.02, 0.12, D + 0.02, T), box(0, H1 + 0.1, 0, W - 0.02, H - H1 - 0.1, D - 0.02, C.PLASTER));
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) if (s < 0 || i < 2 || i > 4) b.push(box(-W / 2 + 0.14 + i * ((W - 0.28) / 6), H1 - 0.13, s * (D / 2 - 0.02), 0.11, 0.13, 0.16, shade(T, 1.2)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.push(box(sx * (W / 2 - 0.05), H1 + 0.02, sz * (D / 2 - 0.05), 0.17, H - H1, 0.17, T));
  b.push(...frame(H1 + 0.1, H, W, D / 2 - 0.01, [[0.62, '/'], [0.98, 'd'], [0.62, '-'], [0.6, '\\']], T), ...at(frame(H1 + 0.1, H, W, D / 2 - 0.01, [[1, '/'], [0.9, '-'], [0.9, '-'], [1, '\\']], T), 0, 0, Math.PI));
  for (const s of [-1, 1]) b.push(...at(frame(H1 + 0.1, H, D, W / 2 - 0.01, [[1, '/'], [0.9, '-'], [1, '\\']], T), 0, 0, (s * Math.PI) / 2));
  // Shuttered vents in the loft.
  const vent = (x: number, out: number): Part[] => [box(x, 2.18, out, 0.4, 0.32, 0.07, DARK), ...[0, 1, 2].map((i) => box(x, 2.2 + i * 0.1, out + 0.02, 0.4, 0.045, 0.06, C.TIMBER_L)), ...[-1, 1].map((s) => box(x + s * 0.24, 2.14, out + 0.015, 0.09, 0.42, 0.07, T))];
  b.push(...vent(0.64, D / 2), ...at([...vent(-0.36, D / 2), ...vent(0.36, D / 2)], 0, 0, Math.PI), ...at(vent(0, W / 2), 0, 0, Math.PI / 2), ...at(vent(0, W / 2), 0, 0, -Math.PI / 2));
  // The main roof, ridge along x, with a vent and a cock on it.
  const [RW, RH, RD] = [W + 0.42, 1.18, D + 0.46];
  b.push(...courseRoof(H, 0, RW, RH, RD, 5, C.TILE), ridgeCap(H + RH + 0.17, 0, RW + 0.03, C.TILE_D), ...gables(H + 0.01, 0, RW, RH, RD, C.PLASTER), ...vergeBoards(H + 0.01, 0, RW + 0.03, RH + 0.1, RD + 0.1, T, 0.13));
  for (const s of [-1, 1]) b.push(...at([...gableFrame(H + 0.03, RW / 2 + 0.03, RH * 0.78, RD * 0.78, T, true), box(0, H + 0.14, RW / 2 + 0.036, 0.42, 0.26, 0.05, DARK)], 0, 0, (s * Math.PI) / 2));
  b.push(box(0.72, H + RH - 0.1, 0, 0.42, 0.44, 0.42, C.TIMBER_L), ...[0, 1, 2].map((i) => box(0.72, H + RH + 0.1 + i * 0.08, 0, 0.45, 0.035, 0.45, T)), { ...cone(0.72, H + RH + 0.33, 0, 0.42, 0.34, C.TILE_D, 4), ry: Math.PI / 4 });
  const p = at(b, cx, z0);

  // The hoist gable over the doors: a boarded front, a loft door open on the dark, the beam and its sack.
  const gz = fz + 0.16;
  p.push(box(0, H1 + 0.02, fz - 0.42, 1.12, 1.56, 1.12, C.TIMBER_L), ...boarding(27, -0.56, -0.3, H1 + 0.06, 3.14, gz, C.TIMBER_L, 0.13), ...boarding(28, 0.3, 0.56, H1 + 0.06, 3.14, gz, C.TIMBER_L, 0.13), ...boarding(29, -0.3, 0.3, 2.66, 3.14, gz, C.TIMBER_L, 0.2));
  p.push(box(0, 1.82, gz - 0.01, 0.62, 0.86, 0.06, DARK), box(0, 1.735, gz + 0.03, 0.87, 0.09, 0.16, T), box(0, 2.64, gz + 0.03, 0.76, 0.09, 0.09, T));
  // Its two shutters stand back against the wall.
  for (const s of [-1, 1]) p.push(box(s * 0.34, 1.82, gz + 0.03, 0.08, 0.84, 0.07, T), box(s * 0.53, 1.84, gz + 0.055, 0.28, 0.8, 0.05, C.SHUTTER), ...[1.95, 2.42].map((y) => box(s * 0.53, y, gz + 0.083, 0.26, 0.05, 0.02, C.IRON)));
  p.push(...at(gablet(3.1, 1.36, 0.84, 1.75, C.TILE, C.TIMBER_L, T), 0, gz + 0.12), ...at([ridgeCap(4.11, 0, 1.8, C.TILE_D, 0.24)], 0, gz - 0.6, Math.PI / 2));
  p.push(box(0, 3.22, gz + 0.24, 0.13, 0.15, 0.94, T), box(0, 3.12, gz + 0.6, 0.06, 0.12, 0.16, C.IRON), brace(0, 2.8, 0, 3.24, gz + 0.06, T, 0.1));
  p.push(...swinging([box(0, 2.14, gz + 0.6, 0.03, 1.0, 0.03, C.ROPE), blob(0, 1.78, gz + 0.6, 0.36, 0.46, 0.34, SACK, 1), box(0, 2.12, gz + 0.6, 0.1, 0.09, 0.1, shade(SACK, 0.8))], 3.14, 1.2, 0.07, 'x'));

  // The big doors under a stone lintel.
  p.push({ ...box(0, 0, fz + 0.05, 1.3, 1.35, 0.1, C.DOOR), door: true }, box(0, 0.02, fz + 0.11, 0.05, 1.3, 0.03, T), box(0, 1.35, fz + 0.06, 1.66, 0.2, 0.18, shade(STONE, 1.22)));
  for (const s of [-1, 1]) p.push(box(s * 0.73, 0, fz + 0.06, 0.16, 1.35, 0.16, shade(STONE, 1.12)), ...[0.25, 0.98].map((y) => box(s * 0.34, y, fz + 0.105, 0.54, 0.06, 0.03, C.IRON)), brace(s * 0.6, 0.36, s * 0.08, 0.96, fz + 0.095, shade(C.DOOR, 1.35), 0.07));

  // The lean-to: posts and a tiled roof over a rack of barrels, crates and sacks.
  const lx = cx - w / 2;
  p.push(box(lx - 0.36, 0, z0 - 0.02, 0.72, 0.07, 2.5, shade(C.WARM_D, 0.94)), ...at(leanTo(25, 2.72, 2.24, 1.72, 0.74, C.TILE, { holes: 2 }), lx - 0.02, z0 - 0.02, -Math.PI / 2));
  for (const z of [-1.2, 0, 1.2]) p.push(box(lx - 0.62, 0.05, z0 + z, 0.13, 1.72, 0.13, T), rod([lx - 0.62, 1.25, z0 + z], [lx - 0.06, 1.8, z0 + z], 0.04, T, 5));
  p.push(box(lx - 0.62, 1.7, z0, 0.12, 0.11, 2.66, T));
  // Barrels on their sides in two rows, the upper one in the hollows.
  for (const [y, zs] of [[0.07, [-1.0, -0.52, -0.04]], [0.455, [-0.76, -0.28]]] as const) for (const z of zs) for (const [x, rr, ww, c] of [[0, 0.23, 0.56, 0x7b5531], [-0.17, 0.238, 0.05, C.IRON], [0.17, 0.238, 0.05, C.IRON], [-0.005, 0.19, 0.575, 0x5e3f22]] as const) p.push({ s: 'cyl', x: lx - 0.36 + x, y: y + 0.23 - rr, z: z0 + z, w: rr * 2, h: ww, d: rr * 2, c, n: 9, rz: Math.PI / 2 });
  p.push(...crate(lx - 0.36, z0 + 0.52, 0.48, 0.06, 0.07), ...crate(lx - 0.34, z0 + 0.52, 0.38, -0.2, 0.55), ...sack(lx - 0.36, z0 + 1.02, 0.96, 0.07));
  // Goods on the front and round the right side.
  p.push(...trodden(0x8f8268, [[0, 1.45, 0.62, 1], [0.5, 1.52, 0.42, 0.92], [-0.6, 1.5, 0.45, 1.06]]));
  p.push(...barrel(1.66, 1.62), ...barrel(1.14, 1.68, 0.55), ...crate(-1.15, 1.62, 0.5, 0.08), ...crate(-1.17, 1.62, 0.38, -0.3, 0.5), ...sack(1.84, -0.62), ...sack(1.84, -0.22, 0.9));
  return { parts: p };
}

/** Grain heaped in a tub. */
const grainTub = (x: number, z: number, k = 1): Part[] => thing([cyl(x, 0, z, 0.2 * k, 0.3, 0x9b7440, 9, 1.16), cyl(x, 0.07, z, 0.217 * k, 0.04, C.IRON, 9), cyl(x, 0.27, z, 0.245 * k, 0.045, 0x7d5a30, 9), cone(x, 0.3, z, 0.21 * k, 0.17, GRAIN, 9)]);
/** A sheaf standing on its cut ends. */
const sheaf = (x: number, z: number, k = 1): Part[] => thing([cyl(x, 0, z, 0.17 * k, 0.36 * k, shade(GRAIN, 0.82), 7, 0.55), cyl(x, 0.32 * k, z, 0.105 * k, 0.07, C.ROPE, 7), cyl(x, 0.38 * k, z, 0.09 * k, 0.32 * k, GRAIN, 7, 2.1), cone(x, 0.69 * k, z, 0.185 * k, 0.12, shade(GRAIN, 1.12), 7)]);

/** The granary: a boarded store up on staddle stones where no rat climbs, its shake roof in two tiers with a louvred gallery between and a hatch gable on every side. */
export function granary(): Model {
  const r = rng(47);
  const T = C.TIMBER;
  const L = shade(C.TIMBER_L, 1.3);
  const SHAKE = 0x8a6d45;
  const S = 2.6;
  const Z = -0.3;
  const Y = 0.68;
  const H = 2.2;
  const b: Part[] = trodden(shade(C.SOIL, 1.2), [[0, 0, 1.45, 0.86], [0.5, 1.4, 0.8, 1.05], [-0.5, 1.45, 0.7, 0.96]]);
  for (const x of [-1.1, 0, 1.1]) for (const z of [-1.1, 0, 1.1]) b.push(cyl(x, 0, z, 0.2, 0.42, C.STONE, 8, 0.64), cyl(x, 0.4, z, 0.33, 0.13, C.STONE_L, 9, 0.7));
  for (const x of [-1.1, 0, 1.1]) b.push(box(x, 0.52, 0, 0.2, 0.18, S + 0.3, T), ...[-1, 1].map((s) => box(x, 0.54, s * (S / 2 + 0.155), 0.16, 0.14, 0.02, C.LOG_END)));
  b.push(box(0, Y, 0, S + 0.18, 0.1, S + 0.18, shade(T, 1.25)), box(0, Y + 0.08, 0, S - 0.06, H - Y - 0.08, S - 0.06, DARK));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.push(box(sx * (S / 2 - 0.04), Y + 0.09, sz * (S / 2 - 0.04), 0.2, H - Y - 0.09, 0.2, T));
  // Four faces of lying boards, no two of a tone, between posts and crossed braces; an air gap under the eaves.
  for (let f = 0; f < 4; f++) {
    const q: Part[] = [box(0, H - 0.13, S / 2 + 0.02, S - 0.02, 0.13, 0.08, T)];
    for (let i = 0; i < 6; i++) q.push({ ...box((r() - 0.5) * 0.02, Y + 0.1 + i * 0.19, S / 2 - 0.02 + (i % 2) * 0.008, S - 0.22, 0.178, 0.06, shade(L, 0.76 + r() * 0.34)), ...(i === 3 && f % 2 ? { gone: 0.36 + f * 0.03 } : {}) });
    for (const x of f ? [-0.42, 0.42] : [-0.56, 0.56]) q.push(box(x, Y + 0.1, S / 2 + 0.02, 0.13, H - Y - 0.22, 0.06, T));
    if (f) q.push(brace(-0.34, Y + 0.14, 0.34, H - 0.36, S / 2 + 0.03, shade(T, 1.25), 0.09), brace(0.34, Y + 0.14, -0.34, H - 0.36, S / 2 + 0.018, shade(T, 1.25), 0.09));
    for (const s of [-1, 1]) q.push(brace(s * 1.12, Y + 0.14, s * (f ? 0.52 : 0.66), H - 0.36, S / 2 + 0.024, shade(T, 1.25), 0.09));
    for (let i = 0; i < 7; i++) q.push(box(-0.96 + i * 0.32, H - 0.24, S / 2, 0.05, 0.14, 0.05, T));
    b.push(...at(q, 0, 0, (f * Math.PI) / 2));
  }
  // The lower tier, wide over the walls, a hatch gable breaking each side.
  const R = (S + 0.92) * Math.SQRT1_2, RH = 1.75, cut = 0.56;
  b.push(...pointCover(H - 0.04, R, RH, 4, SHAKE, 61, { cut, holes: 1 }), ...hipCaps(H - 0.04, R, RH, 4, shade(SHAKE, 0.68), cut, 0.075));
  for (let f = 0; f < 4; f++) {
    const g: Part[] = [box(0, H + 0.02, 1.2, 0.62, 0.62, 0.5, L), box(0, H + 0.14, 1.445, 0.4, 0.44, 0.04, f ? DARK : GRAIN), ...[-1, 1].map((s) => box(s * 0.26, H + 0.06, 1.45, 0.09, 0.58, 0.07, T)), box(0, H + 0.1, 1.46, 0.6, 0.07, 0.1, T)];
    if (f) for (let i = 0; i < 3; i++) g.push(box(0, H + 0.2 + i * 0.13, 1.46, 0.43, 0.05, 0.06, L));
    g.push(...at(gablet(H + 0.6, 0.86, 0.42, 0.95, SHAKE, L, T), 0, 1.5));
    b.push(...at(g, 0, 0, (f * Math.PI) / 2));
  }
  // The gallery: slats all round for the draught, then the upper tier and the cock.
  const GY = H - 0.04 + RH * cut - 0.06, GR = 1.02;
  b.push(box(0, GY, 0, GR, 0.46, GR, DARK));
  for (let f = 0; f < 4; f++) b.push(...at([...[0, 1, 2].map((i) => box(0, GY + 0.1 + i * 0.12, GR / 2, GR - 0.04, 0.06, 0.05, L)), box(GR / 2, GY, GR / 2, 0.12, 0.48, 0.12, T), box(0, GY, GR / 2, 0.08, 0.46, 0.07, T)], 0, 0, (f * Math.PI) / 2));
  b.push(...pointCover(GY + 0.42, 1.06, 0.9, 4, SHAKE, 67, { holes: 0 }), ...hipCaps(GY + 0.42, 1.06, 0.9, 4, shade(SHAKE, 0.68), 1, 0.06));
  const cy = GY + 1.3;
  b.push(cyl(0, cy, 0, 0.022, 0.46, C.IRON, 5), box(0, cy + 0.26, 0, 0.4, 0.03, 0.03, C.IRON), box(-0.09, cy + 0.3, 0, 0.18, 0.18, 0.025, C.GOLD), box(0.04, cy + 0.39, 0, 0.1, 0.15, 0.024, C.GOLD));
  // The door on its landing, and steps that stop short of the sill.
  const fz = S / 2;
  b.push({ ...box(0, Y + 0.1, fz + 0.03, 0.8, 1.28, 0.08, C.DOOR), door: true }, ...[0.32, 1.0].map((y) => box(0, Y + 0.1 + y, fz + 0.075, 0.74, 0.06, 0.02, C.IRON)), box(0, Y + 1.38, fz + 0.04, 1.0, 0.1, 0.1, T));
  for (const s of [-1, 1]) b.push(box(s * 0.45, Y + 0.1, fz + 0.04, 0.1, 1.28, 0.1, T));
  b.push(box(0, 0, fz + 0.36, 0.96, 0.44, 0.3, C.WARM), box(0, 0, fz + 0.66, 1.02, 0.22, 0.3, C.WARM_D));
  const p = at(b, 0, Z);
  p.push(...sack(1.02, 1.5), ...sack(1.36, 1.68, 0.92), ...sack(1.7, 1.46, 1.05), ...grainTub(-0.82, 1.72), ...grainTub(1.3, 1.24, 0.9), ...crate(-1.72, 1.5, 0.4, 0.1), ...sheaf(-1.25, 1.36), ...sheaf(-1.3, 1.74, 0.92));
  return { parts: litPanes(p) };
}
