// 9f: the caravan's covered wagon, as data (no DOM). It faces +z; the origin is on the ground under
// the middle of its bed. The wheels are drawn on their own so they can turn.

import { at, barrel, blob, box, C, cyl, log, shade, thing } from './city/kit.ts';
import { centred } from './city/masonry.ts';
import { rod } from './city/timber.ts';
import { wheelParts, WHEEL } from './haulModels.ts';
import type { Part } from './props.ts';

const OAK = 0x8a6740;
const OAK_D = 0x6b4c2e;
const CANVAS = 0xe6dcc2;
const TRIM = 0x3d5f8c;

/** Its wheels: x of each side, z of the axles, their size against the handcart's (WHEEL). */
export const WAGON_WHEELS = [[0.78, 0.85, 1.05], [0.78, -0.85, 1.3]] as const;
export const wagonWheel = (): Part[] => wheelParts();
export const wheelRadius = (k: number): number => WHEEL.r * k;

/** How far the horse's middle stands before the wagon's. */
export const HITCH = 3.0;

export function wagonParts(): Part[] {
  const p: Part[] = [];
  const top = 0.86;
  for (const [, z, k] of WAGON_WHEELS) p.push(box(0, WHEEL.r * k - 0.05, z, 1.5, 0.1, 0.1, OAK_D), box(0, WHEEL.r * k + 0.04, z, 0.9, top - 0.1 - WHEEL.r * k, 0.16, OAK_D));
  p.push(box(0, top - 0.14, 0, 0.16, 0.1, 2.5, OAK_D));
  // The bed and its sides: three boards each, held by stakes that lean out a little.
  for (let i = 0; i < 5; i++) p.push(box(-0.48 + i * 0.24, top - 0.05, 0, 0.23, 0.06, 2.7, shade(OAK, i % 2 ? 0.92 : 1.06)));
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) p.push(box(s * (0.6 + k * 0.012), top + 0.005 + k * 0.155, 0, 0.045, 0.145, 2.7, k === 2 ? TRIM : shade(OAK, k ? 1.05 : 0.9)));
    for (const z of [-1.22, -0.42, 0.42, 1.22]) p.push(box(s * 0.655, top - 0.06, z, 0.05, 0.58, 0.08, OAK_D));
  }
  for (const z of [-1.35, 1.35]) p.push(box(0, top, z, 1.2, 0.34, 0.05, shade(OAK, 0.96)));
  // The canvas: a tilt in five breadths over hoops, open at both ends, faded where it creases.
  const R = 0.64;
  const mid = top + 0.46;
  const N = 9;
  for (let b = 0; b < 5; b++) {
    const z = -1.04 + b * 0.52;
    const r = R + (b % 2 ? 0.014 : 0);
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N - 0.5) * Math.PI;
      p.push(centred({ s: 'box', x: Math.sin(a) * r, z, w: 2 * r * Math.tan(Math.PI / N / 2) * 1.03, h: 0.035, d: 0.53, c: shade(CANVAS, b % 2 ? 0.93 : 1.02), rz: -a }, mid + Math.cos(a) * r * 1.08));
    }
  }
  for (const z of [-1.3, 1.3]) for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N - 0.5) * Math.PI;
    p.push(centred({ s: 'box', x: Math.sin(a) * (R + 0.02), z, w: 2 * R * Math.tan(Math.PI / N / 2) * 1.1, h: 0.07, d: 0.06, c: TRIM, rz: -a }, mid + Math.cos(a) * (R + 0.02) * 1.08));
  }
  // What shows at the ends: bales behind, sacks before, a barrel and a pan slung on the sides.
  p.push(...thing([box(-0.22, top + 0.01, -1.0, 0.62, 0.42, 0.5, 0xa63a2c), box(-0.22, top + 0.01, -1.0, 0.07, 0.43, 0.51, C.ROPE)]), ...thing([box(0.32, top + 0.01, -1.02, 0.4, 0.6, 0.46, 0xcf9a35)]));
  p.push(...thing([blob(-0.24, top - 0.06, 0.98, 0.5, 0.46, 0.44, 0xc7b48a)]), ...thing([blob(0.26, top - 0.06, 1.0, 0.46, 0.38, 0.42, 0xbfa87c)]));
  p.push(...at(barrel(0, 0, 0.46), 0.86, 0).map((q) => ({ ...q, y: q.y + 0.72 })), box(0.8, 0.66, 0, 0.36, 0.06, 0.4, OAK_D));
  p.push(cyl(-0.72, 0.98, 0.0, 0.16, 0.05, C.IRON, 10), log(-0.72, 0.94, 0.0, 0.02, 0.1, C.IRON));
  // The driver's board and the shafts to the horse's shoulders, with the bar they pull from.
  p.push(box(0, top + 0.3, 1.52, 1.1, 0.06, 0.32, OAK), box(0, 0.6, 1.42, 0.9, 0.09, 0.09, OAK_D));
  for (const s of [-1, 1]) p.push(rod([s * 0.42, 0.64, 1.4], [s * 0.4, 1.02, HITCH + 0.55], 0.04, OAK, 6), box(s * 0.45, 0.62, 1.52, 0.08, 0.6, 0.06, OAK_D));
  // A collar and a back strap that join the shafts over him.
  for (const z of [HITCH + 0.42, HITCH - 0.18]) p.push(box(0, 1.6, z, 0.5, 0.04, 0.09, 0x5a3a24), ...[-1, 1].map((s) => rod([s * 0.25, 1.61, z], [s * 0.4, 1.0, z], 0.022, 0x5a3a24, 5)));
  return p;
}
