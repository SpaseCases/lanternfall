// 9c: the well and the brewery.
//   well     one tile (±1 m): a ring of rough stones with a real shaft, a windlass and its pail,
//            a roof of hand-split shingles
//   brewery  2 × 2 tiles (±2 m), door toward +z: a framed brewhouse with a round brick malt kiln at
//            its shoulder, the kiln's white cowl turned from the wind, casks rolled out on a stand

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, cyl, rng, shade, thing } from './kit.ts';
import { centred, disc, drumStones } from './masonry.ts';
import { pointCover } from './roofing.ts';
import { door, foot, frame, storey, win } from './houses.ts';
import { litPanes, swinging } from './moving.ts';
import { brace, gableFrame, gables, rod } from './timber.ts';
import { gabled } from './worksites.ts';

const SHAKE = 0x6d5a45;
const BRICK = 0x9c5a42;
const DARK = 0x2a2420;

function well(): Model {
  const T = C.TIMBER;
  const r = rng(71);
  const p: Part[] = [];
  // Uneven flagstones worn round it, moss in the joints.
  p.push(cyl(0, 0, 0, 0.93, 0.045, 0x5f6248, 14));
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.1;
    p.push({ ...box(Math.cos(a) * 0.8, 0.02, Math.sin(a) * 0.8, 0.25, 0.05 + r() * 0.03, 0.36 + r() * 0.05, shade(C.STONE, 0.82 + r() * 0.3)), ry: -a });
  }
  // The shaft: four courses of rough stones laid in a ring, every other course half a stone round,
  // mossy at the foot; dark behind them, and the water a good way down.
  const N = 13;
  const wide = (rad: number): number => 2 * rad * Math.tan(Math.PI / N);
  for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) {
    const a = ((i + (k % 2) / 2) / N) * Math.PI * 2;
    const out = 0.545 + r() * 0.035;
    const c = k === 0 && r() < 0.55 ? 0x72795a : shade(r() < 0.25 ? C.WARM : C.STONE, 0.8 + r() * 0.36);
    p.push({ ...box(Math.cos(a) * out, 0.05 + k * 0.165, Math.sin(a) * out, 0.2, 0.155, wide(0.6) - 0.012, c), ry: -a });
  }
  p.push(cyl(0, 0.03, 0, 0.5, 0.36, 0x23303a, N), cyl(0, 0.385, 0, 0.36, 0.012, 0x4d6f80, 9));
  // The kerb: broad dressed stones, rubbed pale where the rope and the pails go over.
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.25) / N) * Math.PI * 2;
    p.push({ ...box(Math.cos(a) * 0.565, 0.705, Math.sin(a) * 0.565, 0.29, 0.095 + (i === N - 1 ? 3 : i % 3) * 0.009, wide(0.7) - 0.014, shade(C.STONE_L, 0.92 + r() * 0.16)), ry: -a });
  }
  // Two posts on stone pads, a cross-beam over each with braces under the plates.
  for (const s of [-1, 1]) {
    p.push(box(s * 0.8, 0.03, 0, 0.24, 0.17, 0.26, shade(C.STONE_D, 1.1)), box(s * 0.8, 0.19, 0, 0.13, 1.66, 0.15, T), box(s * 0.8, 1.68, 0, 0.12, 0.12, 1.3, shade(T, 1.25)));
    p.push(...at([brace(0.06, 1.34, 0.44, 1.7, 0, T, 0.08), brace(-0.06, 1.34, -0.44, 1.7, 0, T, 0.08)], s * 0.8, 0, Math.PI / 2));
    p.push(box(s * 0.8, 1.79, 0, 0.1, 0.5, 0.1, T));
  }
  // Plates along the beams, for the roof to lie on.
  for (const s of [-1, 1]) p.push(box(0, 1.79, s * 0.56, 1.64, 0.17, 0.09, shade(T, 1.1)));
  // The windlass: an axle, a fat drum wound with turns of rope, a crank with a worn handle.
  p.push(rod([-0.75, 1.3, 0], [0.75, 1.3, 0], 0.035, C.IRON, 6), rod([-0.5, 1.3, 0], [0.5, 1.3, 0], 0.095, C.TIMBER_L, 9));
  for (const x of [-0.5, 0.5]) p.push(rod([x - 0.025, 1.3, 0], [x + 0.025, 1.3, 0], 0.15, T, 9));
  for (let i = 0; i < 6; i++) p.push(rod([-0.2 + i * 0.07, 1.3, 0], [-0.145 + i * 0.07, 1.3, 0], 0.118 + (i % 2) * 0.012, i % 2 ? C.ROPE : shade(C.ROPE, 0.85), 8));
  p.push(rod([0.86, 1.3, 0], [0.93, 1.3, 0], 0.04, C.IRON, 6), box(0.91, 1.02, 0, 0.035, 0.3, 0.05, C.IRON), rod([0.92, 1.05, 0], [1.0, 1.05, 0], 0.032, C.TIMBER_L, 6));
  // The pail on its rope, hooped, with an iron bail.
  const pail = (x: number, y: number, z: number): Part[] => [cyl(x, y, z, 0.115, 0.22, 0x8a6238, 9, 1.22), cyl(x, y + 0.04, z, 0.127, 0.028, C.IRON, 9), cyl(x, y + 0.155, z, 0.142, 0.028, C.IRON, 9), cyl(x, y + 0.213, z, 0.112, 0.012, 0x4d6f80, 9)];
  p.push(box(0.05, 1.03, 0.12, 0.026, 0.27, 0.026, C.ROPE), rod([-0.08, 0.93, 0.12], [0.05, 1.05, 0.12], 0.012, C.IRON, 4), rod([0.18, 0.93, 0.12], [0.05, 1.05, 0.12], 0.012, C.IRON, 4), ...pail(0.05, 0.74, 0.12));
  // The roof: boards on the beams, then rows of shingles, no two alike, some gone green.
  const EAVE = 1.78;
  const RISE = 0.62;
  const SPAN = 0.8;
  const slope = Math.atan2(RISE, SPAN);
  const run = Math.hypot(RISE, SPAN);
  const shingle = [SHAKE, 0x7b6750, 0x615140, 0x75715c, 0x6b7350];
  for (const s of [-1, 1]) {
    p.push(centred({ s: 'box', x: 0, z: (s * SPAN) / 2, w: 1.78, h: 0.035, d: run, c: shade(T, 1.2), rx: s * slope }, EAVE + RISE / 2));
    for (let k = 0; k < 5; k++) {
      const u = (k + 0.42) / 5;
      const n = 8 + (k % 2);
      const wide = 1.9 - k * 0.022; // no two rows end flush
      const w = wide / n;
      for (let i = 0; i < n; i++) {
        const lift = 0.043 + r() * 0.012;
        const slip = (r() - 0.5) * 0.035;
        p.push(centred({ s: 'box', x: -wide / 2 + (i + 0.5) * w, z: s * (SPAN * (1 - u) + Math.sin(slope) * lift + slip * Math.cos(slope)), w: w - 0.014, h: 0.028, d: 0.27, c: shade(shingle[Math.floor(r() * r() * shingle.length)]!, 0.9 + r() * 0.22), rx: s * (slope - 0.09) }, EAVE + RISE * u + Math.cos(slope) * lift - slip * Math.sin(slope)));
      }
    }
  }
  p.push(rod([-0.97, EAVE + RISE + 0.045, 0], [0.97, EAVE + RISE + 0.045, 0], 0.06, shade(T, 1.3), 7));
  // A second pail and a coil of rope by the kerb, ferns and moss where it drips.
  p.push(...thing(pail(0.42, 0.075, 0.82)));
  p.push(blob(-0.55, 0.0, 0.68, 0.3, 0.24, 0.24, 0x5e8a3c), blob(-0.72, 0.0, 0.48, 0.22, 0.17, 0.22, 0x6f9a48), blob(0.5, 0.0, -0.72, 0.28, 0.2, 0.22, 0x587f3a));
  return { parts: p };
}

/** The brewery. `great` (9g, 11e): a kiln half as tall again and a great tun in place of the casks. */
export function brewery(great = false): Model {
  const r = rng(77);
  const T = C.TIMBER;
  const PL = 0xe6d3a6;
  const W = 2.3;
  const D = 2.3;
  const BASE = 0.36;
  const H = 2.2;
  // The brewhouse: a wide door for the casks, louvred gables that let the steam out.
  const q: Part[] = [...foot(r, W, D, BASE, C.WARM), ...storey(BASE, H, W, D, PL, T)];
  q.push(...frame(BASE, H, W, D / 2, [[1.1, 'd'], [0.9, 'w'], [0.35, '-']], T), ...door(-0.56, BASE, D / 2, T, C.WARM, 0x4f6b4a), ...win(0.5, 1.42, D / 2, { t: T, w: 0.44, h: 0.46 }));
  q.push(...at(frame(BASE, H, W, D / 2, [[0.7, '/'], [1, 'w'], [0.7, '\\']], T), 0, 0, Math.PI), ...at(win(0, 1.42, D / 2, { t: T, shut: 0x4f6b4a }), 0, 0, Math.PI));
  q.push(...at(frame(BASE, H, D, W / 2, [[0.7, 'x'], [1, 'w'], [0.7, 'x']], T, -0.004), 0, 0, -Math.PI / 2), ...at(win(0, 1.42, W / 2, { t: T, shut: 0x4f6b4a }), 0, 0, -Math.PI / 2));
  const RH = 1.45;
  const RW = W + 0.36;
  const RD = D + 0.56;
  q.push(...gabled(H, 0, RW, RH, RD, 6, SHAKE, T), ...gables(H + 0.01, 0, RW, RH, RD, PL));
  for (const s of [-1, 1]) {
    q.push(...at(gableFrame(H + 0.03, RW / 2 + 0.03, RH * 0.78, RD * 0.78, T), 0, 0, (s * Math.PI) / 2));
    for (let i = 0; i < 3; i++) q.push(...at([box(0, H + 0.36 + i * 0.13, RW / 2 + 0.05, 0.46, 0.05, 0.07, i % 2 ? DARK : C.TIMBER_L)], 0, 0, (s * Math.PI) / 2));
  }
  const p = at(q, -0.72, -0.62);
  // The malt kiln: a brick drum, a tall shingled cone, and the cowl on top.
  const kx = 1.04;
  const kz = -0.8;
  const N = 12;
  const K = 0.88;
  const up = great ? 0.75 : 0; // how much taller the drum stands
  const B = 2.4 + up;
  p.push(cyl(kx, 0, kz, K + 0.07, 0.24, C.STONE_D, N), cyl(kx, 0.22, kz, K, 2.12 + up, BRICK, N), ...drumStones(78, kx, kz, K, N, 0.3, 2.2 + up, 0.5, () => false, shade(BRICK, 1.12)), cyl(kx, 2.3 + up, kz, K + 0.09, 0.12, shade(BRICK, 1.2), N));
  if (great) for (const y of [0.95, 1.95]) p.push(cyl(kx, y, kz, K + 0.03, 0.14, 0xd0c6ae, N));
  p.push(...at(pointCover(B, K + 0.15, 2.5, N, SHAKE, 791, { cut: 0.69 }), kx, kz));
  p.push(cyl(kx, B + 1.68, kz, 0.38, 0.09, T, N), cone(kx, B + 1.75, kz, 0.35, great ? 1.0 : 0.78, 0xf0ead8, 10), box(kx, B + 1.8, kz + 0.2, 0.26, 0.36, 0.12, DARK), rod([kx, B + (great ? 2.66 : 2.46), kz], [kx, B + (great ? 2.66 : 2.46), kz + 0.5], 0.022, C.IRON, 5));
  // Its stoke hole, glowing toward the street.
  p.push(box(kx, 0.26, kz + K - 0.02, 0.5, 0.52, 0.16, shade(C.WARM, 1.05)), box(kx, 0.3, kz + K + 0.05, 0.3, 0.34, 0.05, 0x1c1512), box(kx, 0.31, kz + K + 0.07, 0.22, 0.1, 0.03, C.LAMP));
  // Casks on a stand and on the ground, a sack of barley, malt spread to dry in a tray.
  // Built up, one great tun on a cradle, its tap to the street.
  const [ux, uy, uz, U] = [0.98, 0.72, 1.12, 0.56];
  const round = (z: number, r: number, l: number, c: number): Part => centred({ s: 'cyl', x: ux, z, w: r * 2, h: l, d: r * 2, c, n: 14, rx: Math.PI / 2 }, uy);
  if (great) p.push(...thing([box(ux, 0, uz - 0.34, 1.06, 0.3, 0.14, T), box(ux, 0, uz + 0.34, 1.06, 0.3, 0.14, T), round(uz, U, 1.06, 0x86603a), ...[-0.44, -0.2, 0.2, 0.44].map((d) => round(uz + d, U + 0.022, 0.07, C.IRON)), round(uz + 0.52, U - 0.07, 0.06, 0x9a7146), box(ux, 0.36, uz + 0.62, 0.07, 0.07, 0.2, C.GOLD), box(ux, 1.24, uz, 0.16, 0.08, 0.16, C.TIMBER_L)]));
  else p.push(...thing([box(0.98, 0, 0.86, 1.36, 0.16, 0.09, T), box(0.98, 0, 1.24, 1.36, 0.16, 0.09, T), ...[0.6, 1.24].flatMap((x, i) => [
    centred({ s: 'cyl', x, z: 1.05, w: 0.56, h: 0.72, d: 0.56, c: i ? 0x7b5531 : 0x86603a, n: 10, rx: Math.PI / 2 }, 0.43),
    ...[-0.22, 0.22].map((dz) => centred({ s: 'cyl', x, z: 1.05 + dz, w: 0.585, h: 0.045, d: 0.585, c: C.IRON, n: 10, rx: Math.PI / 2 }, 0.43)),
    disc(x, 0.43, 1.42, 0.05, 0.06, C.TIMBER_L, 6),
  ])]));
  p.push(...barrel(-0.28, 1.5, 0.64), ...barrel(0.24, 1.7, 0.5), blob(-1.62, -0.03, 1.02, 0.34, 0.5, 0.3, 0xc7b48a));
  p.push(...thing([box(-1.42, 0, 1.6, 0.72, 0.09, 0.46, C.TIMBER_L), box(-1.42, 0.08, 1.6, 0.62, 0.05, 0.36, 0xc89a4e)]));
  // The sign over the door: a sheaf-gold cask on an iron arm.
  p.push(box(-0.72, 1.98, 0.8, 0.05, 0.05, 0.56, C.IRON), ...swinging([box(-0.72, 1.84, 0.98, 0.02, 0.15, 0.02, C.IRON), centred({ s: 'cyl', x: -0.72, z: 0.98, w: 0.24, h: 0.32, d: 0.24, c: C.GOLD, n: 9 }, 1.68)], 1.98, 0.4, 0.05, 'x'));
  return { parts: litPanes(p), lights: [[kx, 0.6, kz + K + 0.3]], fx: [{ k: 'smoke', p: [kx, B + (great ? 2.8 : 2.55), kz], when: 'work' }] };
}

export const breweryModels = { well: well(), brewery: brewery() } satisfies Record<string, Model>;
