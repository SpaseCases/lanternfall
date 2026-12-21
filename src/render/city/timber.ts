// Buildings pass: carpentry shared by the building models.

import type { Part } from '../props.ts';
import { box, C, cone, cyl, roof, shade } from './kit.ts';
import { centred } from './masonry.ts';

/** A timber between two points on a face in the x-y plane (z is the face depth). */
export function brace(x1: number, y1: number, x2: number, y2: number, z: number, c: number, t = 0.1): Part {
  const L = Math.hypot(x2 - x1, y2 - y1);
  const rz = Math.atan2(-(x2 - x1), y2 - y1);
  // A part turned on z sits with its centre at y + w / 2 (see props.ts), so lower it by that.
  return { s: 'box', x: (x1 + x2) / 2, y: (y1 + y2) / 2 - t / 2, z, w: t, h: L, d: 0.05, c, rz };
}

/** A ladder leaning toward -z: its foot stands at (x, z) and its top rests `top` up, `lean` metres nearer. */
export function ladder(x: number, z: number, top: number, lean: number, w = 0.38, c: number = C.LOG): Part[] {
  const a = Math.atan2(lean, top);
  const p: Part[] = [];
  for (const s of [-1, 1]) p.push(centred({ s: 'box', x: x + (s * w) / 2, z: z - lean / 2, w: 0.06, h: Math.hypot(top, lean), d: 0.06, c, rx: -a }, top / 2 + 0.01));
  for (let y = 0.28; y < top - 0.1; y += 0.32) p.push(box(x, y, z - (lean * (y + 0.02)) / top, w - 0.03, 0.045, 0.045, shade(c, 1.15)));
  return p;
}

/** Planked or plastered triangles closing a gable roof's ends (ridge along x), a hair proud of the courses. */
export const gables = (y: number, z: number, w: number, h: number, d: number, c: number): Part[] => [-1, 1].map((sx) => roof(sx * (w / 2 + 0.005), y + 0.01, z, 0.04, h * 0.78, d * 0.78, c));

/** The banner pole: the town's colours on a crossbar, a gilt finial. */
export function bannerPole(x: number, z: number, h: number, foot = 0.4): Part[] {
  return [
    box(x, 0, z, foot, 0.18, foot, C.STONE_D),
    cyl(x, 0.18, z, 0.07, h, C.TIMBER, 6),
    box(x + 0.42, h - 0.12, z, 0.9, 0.06, 0.06, C.TIMBER),
    box(x + 0.42, h - 1.3, z, 0.78, 1.18, 0.04, C.BANNER),
    box(x + 0.42, h - 0.82, z, 0.3, 0.3, 0.08, C.GOLD),
    cone(x, h + 0.18, z, 0.1, 0.28, C.GOLD, 5),
  ];
}
