// 7h: the stable (3x3) and the scout post (2x2). The stable is a long open-fronted barn over a
// fenced yard; the horses in the yard are drawn by unitView.ts, as many as the town has, standing
// at STALLS, so nothing else may be put there. The scout post is a small lookout: a roofed
// platform on four braced legs with a ladder, over a bench, a map table and packs.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, fence, lanternPost, log, rng, shade, thing } from './kit.ts';
import { centred, courseRoof } from './masonry.ts';
import { flag, litPanes } from './moving.ts';
import { flat, straw } from './paving.ts';
import { brace, crest, gableFrame, gables, ladder, rod } from './timber.ts';
import { gabled, planks } from './worksites.ts';

const SHAKE = 0x6d5a45;
const IRON_L = 0x8d9298;

/** Where horses stand in a stable's yard, before its turn: x, z from its middle (m), and facing. */
export const STALLS: readonly (readonly [number, number, number])[] = [
  [-1.95, 1.15, 0.12],
  [0.0, 1.0, -0.2],
  [1.95, 1.2, Math.PI + 0.15],
  [-0.98, 1.2, Math.PI - 0.1],
  [0.98, 1.1, 0.08],
];
/** The yard's ground over the building's footing (m). */
export const YARD_FLOOR = 0.04;

/** A stable (3x3): five stalls under one shake roof with a hay loft, a trodden yard in front with its gate open, a stone trough, tack over the rails and a rick. */
export function stable(): Model {
  const r = rng(131);
  const T = C.TIMBER;
  const L = shade(C.TIMBER_L, 0.98);
  const p: Part[] = [box(0, 0, 0, 5.8, YARD_FLOOR, 5.8, shade(C.SOIL, 0.95))];
  const w = 5.3;
  const zb = -2.62;
  const zf = -0.72;
  const zm = (zb + zf) / 2;
  const d = zf - zb;
  const H = 2.25;
  const q: Part[] = [];
  // A low stone foot at the back and the ends, boards over it.
  q.push(box(0, 0.04, -d / 2, w, 0.42, 0.2, C.STONE_D));
  for (const s of [-1, 1]) q.push(box(s * (w / 2), 0.04, 0, 0.2, 0.42, d - 0.22, C.STONE_D));
  q.push(...at(planks(-w / 2 + 0.06, w / 2 - 0.06, 0.46, H, d / 2 - 0.02, L, 0.26), 0, 0, Math.PI));
  for (const s of [-1, 1]) q.push(...at(planks(-d / 2 + 0.09, d / 2 - 0.09, 0.46, H, w / 2 - 0.02, L, 0.26), 0, 0, (s * Math.PI) / 2));
  // Six posts along the front with a rail, a brace each side of every opening, half doors of boards.
  const bay = w / 5;
  for (let i = 0; i <= 5; i++) {
    const x = -w / 2 + i * bay;
    q.push(box(x, 0.04, d / 2, 0.26, 0.12, 0.26, C.WARM_D), box(x, 0.16, d / 2, 0.16, H - 0.16, 0.16, T));
    if (i < 5) q.push(brace(x + 0.08, 1.8, x + 0.4, H, d / 2, T, 0.08), brace(x + bay - 0.08, 1.8, x + bay - 0.4, H, d / 2, T, 0.08));
    // Partitions between the stalls.
    if (i > 0 && i < 5) q.push(box(x, 0.03, 0, 0.07, 1.28, d - 0.36, shade(L, 0.8)));
  }
  for (let i = 0; i < 5; i++) {
    const x = -w / 2 + (i + 0.5) * bay;
    const c = i % 2 ? 0x5f4a34 : 0x6a5138;
    q.push({ ...box(x, 0.14, d / 2 + 0.01, bay - 0.24, 0.98, 0.06, c), door: true });
    for (const y of [0.26, 0.92]) q.push(box(x, y, d / 2 + 0.05, bay - 0.28, 0.08, 0.04, 0xcdbb96));
    q.push(brace(x - 0.36, 0.34, x + 0.36, 0.92, d / 2 + 0.05, 0xcdbb96, 0.06));
    // Straw on the floor and dark behind it.
    q.push(box(x, 0.045, -0.02, bay - 0.14, 0.09, d - 0.4, shade(C.HAY, 0.8 + r() * 0.15)), box(x, 0.5, -d / 2 + 0.08, bay - 0.14, H - 0.62, 0.06, 0x2a211a));
  }
  q.push(box(0, H - 0.02, d / 2, w + 0.2, 0.16, 0.17, T), box(0, H - 0.02, -d / 2, w + 0.2, 0.16, 0.17, T));
  // The roof: shakes, boarded gables with a frame, a loft dormer with hay in its mouth over the middle stall.
  const RH = 1.45;
  const RD = d + 0.62;
  const RW = w + 0.36;
  q.push(...gabled(H + 0.1, 0, RW, RH, RD, 6, SHAKE, T), ...gables(H + 0.11, 0, RW, RH, RD, L));
  for (const s of [-1, 1]) q.push(...at(gableFrame(H + 0.13, RW / 2 + 0.03, RH * 0.78, RD * 0.78, T), 0, 0, (s * Math.PI) / 2));
  const D = d / 2 + 0.2;
  q.push(box(0, H + 0.16, D - 0.42, 1.1, 0.78, 0.84, L), box(0, H + 0.24, D + 0.005, 0.74, 0.62, 0.05, 0x2a211a), blob(0, H + 0.18, D - 0.02, 0.62, 0.42, 0.3, C.HAY));
  for (const s of [-1, 1]) q.push(box(s * 0.42, H + 0.16, D + 0.02, 0.1, 0.78, 0.08, T));
  q.push(...at([...courseRoof(H + 0.92, 0, 1.05, 0.5, 1.4, 2, SHAKE, 0.016, 0.04), ...gables(H + 0.93, 0, 1.05, 0.5, 1.4, L).slice(0, 1)], 0, D - 0.42, Math.PI / 2));
  q.push(...crest(0, H + 1.0, D + 0.13, 0.2));
  p.push(...at(q, 0, zm));
  // The yard's fence, its gate standing open to the south.
  p.push(...at(fence(-2.78, -0.75, 2.76, 1.05), 0, 0), ...at(fence(0.75, 2.78, 2.76, 1.05), 0, 0));
  for (const s of [-1, 1]) {
    p.push(...at(fence(-2.6, 0.5, 2.78, 1.05), 0, 0, (s * Math.PI) / 2).map((o) => (s > 0 ? o : { ...o, z: -o.z })));
    p.push(box(s * 0.7, 0, 2.76, 0.16, 1.5, 0.16, T), cone(s * 0.7, 1.5, 2.76, 0.13, 0.16, T, 4));
  }
  p.push(...yard());
  return { parts: litPanes(p) };
}

/** What makes the stable's yard a yard, all of it clear of STALLS and the way in: ground cut up by hooves, straw, a stone trough and pump, tack on the rails, hay with a fork in it. */
function yard(): Part[] {
  const r = rng(137);
  const T = C.TIMBER;
  const Y = YARD_FLOOR;
  const p: Part[] = [];
  // The ground: a pale trodden way from the gate fanning out to the stalls, dark mud by the trough, and hoofprints.
  const [v, vc]: [number[], number[]] = [[], []];
  const patch = (x: number, z: number, rx: number, rz: number, y: number, c: number): void => {
    const n = 11, ring = Array.from({ length: n }, (_, i) => [x + Math.sin((i / n) * Math.PI * 2) * rx * (0.76 + r() * 0.4), y, z + Math.cos((i / n) * Math.PI * 2) * rz * (0.76 + r() * 0.4)]);
    for (let i = 0; i < n; i++) v.push(x, y, z, ...ring[i]!, ...ring[(i + 1) % n]!), vc.push(shade(c, 0.95 + r() * 0.1));
  };
  const DUST = shade(C.SOIL, 1.3);
  for (const [x, z, rx, rz] of [[0, 2.2, 0.62, 0.8], [0, 1.1, 1.5, 0.75], [-1.5, 0.35, 1.0, 0.75], [1.5, 0.4, 1.0, 0.72], [0, 0, 1.2, 0.5]] as const) patch(x, z, rx, rz, Y + 0.006 + r() * 0.004, DUST);
  for (const [x, z, rx, rz] of [[-1.75, 2.1, 0.85, 0.42], [1.9, 1.5, 0.5, 0.45], [-2.3, 0.9, 0.35, 0.6], [0.55, 0.75, 0.42, 0.26]] as const) patch(x, z, rx, rz, Y + 0.013 + r() * 0.003, shade(C.SOIL, 0.84));
  for (let i = 0; i < 40; i++) {
    const [x, z, a] = [(r() - 0.5) * 4.9, -0.35 + r() * 2.75, r() * 7], c = shade(C.SOIL, 0.55 + r() * 0.12), y = Y + 0.02;
    // One print: two bent halves, open at the heel.
    for (const s of [-1, 1]) {
      const at2 = (u: number, w: number): number[] => [x + Math.cos(a) * u * s + Math.sin(a) * w, y, z - Math.sin(a) * u * s + Math.cos(a) * w];
      const [q0, q1, q2, q3] = [at2(0.0, 0.085), at2(0.075, 0.02), at2(0.06, -0.07), at2(0.02, 0.03)];
      if (s > 0) v.push(...q0, ...q1, ...q2, ...q0, ...q2, ...q3);
      else v.push(...q0, ...q2, ...q1, ...q0, ...q3, ...q2);
      vc.push(c, c);
    }
  }
  p.push(flat(v, vc, C.SOIL, 5.6, 3.4));
  p.push(straw(138, [[-2.1, -0.42, 0.42], [-1.06, -0.4, 0.42], [0, -0.42, 0.42], [1.06, -0.4, 0.42], [2.1, -0.42, 0.42], [1.8, 2.15, 0.62], [1.2, 1.7, 0.8], [-0.6, 0.8, 1.3], [1.9, 2.0, 0.7]], 130, Y + 0.018));
  // The trough: cut from one stone, water in it, a pump at its end and a pail.
  const [tx, tz] = [-1.72, 2.46];
  const S = shade(C.STONE_L, 1.02);
  p.push(...[-0.48, 0.48].map((x) => box(tx + x, Y, tz, 0.22, 0.12, 0.4, C.STONE_D)), box(tx, Y + 0.12, tz, 1.46, 0.1, 0.52, C.STONE));
  for (const s of [-1, 1]) p.push(box(tx, Y + 0.21, tz + s * 0.19, 1.4, 0.3, 0.08, shade(S, s > 0 ? 1 : 0.94)), box(tx + s * 0.64, Y + 0.21, tz, 0.1, 0.28, 0.32, S));
  p.push(box(tx, Y + 0.2, tz, 1.22, 0.2, 0.32, 0x5f8ba3), box(tx + 0.2, Y + 0.395, tz + 0.04, 0.4, 0.012, 0.1, 0x9cc0cf));
  const px = tx - 0.86;
  p.push(box(px, Y, tz, 0.17, 1.12, 0.17, C.TIMBER_L), box(px, Y + 1.1, tz, 0.23, 0.07, 0.23, T), box(px + 0.2, Y + 0.76, tz, 0.3, 0.07, 0.08, C.IRON), box(px + 0.33, Y + 0.68, tz, 0.06, 0.1, 0.07, C.IRON), rod([px, Y + 1.0, tz - 0.1], [px - 0.02, Y + 0.62, tz - 0.3], 0.025, C.IRON, 5));
  p.push(...thing([cyl(-0.86, Y, 2.5, 0.1, 0.22, C.TIMBER_L, 8, 1.25), cyl(-0.86, Y + 0.14, 2.5, 0.126, 0.03, C.IRON, 8), cyl(-0.86, Y + 0.22, 2.5, 0.11, 0.008, 0x5f8ba3, 8)]));
  // Tack: saddles over their blankets on the side rails, a striped blanket airing, bridles hung from the posts.
  const RAIL = 0.86; // the top of a rail 1.05 high
  const saddle = (z: number, side: number, cloth: number, trim: number): Part[] => at([
    box(0, RAIL + 0.005, 0, 0.56, 0.035, 0.2, cloth), ...[-1, 1].flatMap((s) => [box(0, RAIL - 0.36, s * 0.085, 0.56, 0.39, 0.03, cloth), box(0, RAIL - 0.375, s * 0.088, 0.585, 0.06, 0.05, trim), box(0.02, RAIL - 0.24, s * 0.115, 0.3, 0.29, 0.035, 0x6a3b20), box(0.02, RAIL - 0.5, s * 0.12, 0.08, 0.28, 0.03, C.IRON)]),
    box(0, RAIL + 0.03, 0, 0.42, 0.07, 0.24, 0x7c4726), centred({ s: 'box', x: 0.19, z: 0, w: 0.07, h: 0.17, d: 0.18, c: 0x57301a, rz: -0.25 }, RAIL + 0.15), centred({ s: 'box', x: -0.2, z: 0, w: 0.07, h: 0.13, d: 0.27, c: 0x57301a, rz: 0.3 }, RAIL + 0.13),
  ], side * 2.78, z, Math.PI / 2);
  p.push(...saddle(-0.12, 1, 0x8f2f28, C.GOLD), ...saddle(-0.12, -1, 0x3f6a45, C.GOLD));
  const drape = (x: number, z: number, turn: number, c: number, c2: number): Part[] => at([-1, 0, 1].flatMap((i) => [box(i * 0.2, RAIL + 0.004, 0, 0.2, 0.03, 0.14, i % 2 ? c2 : c), ...[-1, 1].map((s) => box(i * 0.2, RAIL - 0.46, s * 0.062, 0.2, 0.49, 0.025, i % 2 ? c2 : c))]), x, z, turn);
  p.push(...drape(1.77, 2.76, 0, 0xa63a2c, 0xe0d0a8), ...drape(-2.78, 0.66, Math.PI / 2, 0xb9862f, 0x59402a));
  for (const [x, z] of [[2.27, 2.722], [2.53, 2.722]] as const) p.push(...[-0.07, 0.07].map((d) => box(x + d, 0.4, z, 0.025, 0.42, 0.03, 0x57301a)), box(x, 0.8, z, 0.165, 0.03, 0.05, 0x57301a), box(x, 0.4, z, 0.165, 0.03, 0.03, 0x57301a), box(x, 0.56, z - 0.01, 0.18, 0.025, 0.03, C.IRON));
  // Hay forked down in the corner, the fork left in it, and two bound sheaves of straw.
  p.push(blob(2.28, Y - 0.06, 2.24, 0.74, 0.62, 0.62, C.HAY, 1), blob(2.0, Y - 0.05, 2.34, 0.6, 0.4, 0.5, shade(C.HAY, 0.88), 1), rod([2.2, Y + 0.3, 2.2], [1.92, 1.28, 1.98], 0.022, C.TIMBER_L, 5));
  for (const [x, y] of [[1.42, 0], [1.08, 0], [1.25, 0.25]] as const) p.push(...thing([log(x, Y + y, 2.42, 0.15, 0.42, shade(C.HAY, 0.94 + y * 0.4), Math.PI / 2, 8), log(x, Y + y - 0.012, 2.42, 0.162, 0.05, C.ROPE, Math.PI / 2, 8)]));
  return p;
}

/** A scout post (2x2): a roofed lookout on four braced legs, a ladder up its side, a map table and packs under it, a pennant on top. */
export function scoutPost(): Model {
  const T = C.TIMBER;
  const L = C.TIMBER_L;
  const p: Part[] = [box(0, 0, 0, 3.6, 0.04, 3.6, shade(C.SOIL, 0.95))];
  const z0 = -0.45;
  const F = 3.1; // the platform's floor
  const s0 = 1.0; // legs at the ground
  const s1 = 0.78; // and under the floor
  const q: Part[] = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) q.push(box(x * s0, 0.02, z * s0, 0.36, 0.16, 0.36, C.WARM_D), rod([x * s0, 0.12, z * s0], [x * s1, F, z * s1], 0.09, C.LOG, 7));
  // Crossed braces on three sides; the front is open to the table.
  for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) q.push(...at([rod([-0.95, 0.6, 0.93], [0.83, 2.6, 0.87], 0.045, T, 5), rod([0.95, 0.6, 1.0], [-0.83, 2.6, 0.95], 0.045, T, 5)], 0, 0, a));
  // The floor on its beams, a boarded rail with a gap for the ladder on the right.
  for (const z of [-0.78, 0.78]) q.push(box(0, F - 0.02, z, 2.2, 0.15, 0.16, T));
  for (let i = 0; i < 8; i++) q.push(box(-0.945 + i * 0.27, F + 0.13, 0, 0.26, 0.07, 2.1, i % 2 ? L : shade(L, 0.9)));
  const f1 = F + 0.2;
  for (const x of [-1, 1]) for (const z of [-1, 1]) q.push(box(x * 0.94, f1, z * 0.94, 0.12, 1.9, 0.12, T));
  for (const a of [0, Math.PI, -Math.PI / 2]) q.push(...at([...planks(-0.86, 0.86, f1 + 0.05, f1 + 0.78, 0.94, L, 0.22), box(0, f1 + 0.78, 0.94, 1.76, 0.08, 0.15, T)], 0, 0, a));
  q.push(...at([box(-0.6, f1 + 0.78, 0.94, 0.56, 0.08, 0.1, T), box(0.6, f1 + 0.78, 0.94, 0.56, 0.08, 0.1, T)], 0, 0, Math.PI / 2));
  // The roof, a horn hung under its eave, the pennant.
  q.push(box(0, f1 + 1.86, -0.94, 2.1, 0.12, 0.13, T), box(0, f1 + 1.86, 0.94, 2.1, 0.12, 0.13, T));
  q.push(...gabled(f1 + 1.98, 0, 2.4, 0.85, 2.5, 4, SHAKE, T), ...gables(f1 + 1.99, 0, 2.4, 0.85, 2.5, L));
  q.push(cyl(0, f1 + 2.7, 0, 0.045, 1.5, T, 5), ...flag(0.04, f1 + 3.55, 0, 0.8, 0.46), cone(0, f1 + 4.2, 0, 0.07, 0.18, C.GOLD, 5));
  p.push(...at(q, 0, z0));
  // The ladder up to the gap.
  p.push(...at(ladder(0, 1.45, F + 0.6, 0.36), 0, z0, Math.PI / 2));
  // Under it: a table with a map weighted by stones, a bench; packs, a water cask, spare boots' worth of kit in front.
  p.push(box(-0.1, 0.72, z0 - 0.1, 1.1, 0.07, 0.72, L), ...[-0.5, 0.3].flatMap((x) => [-0.36, 0.16].map((z) => box(x, 0.04, z0 + z, 0.08, 0.68, 0.08, T))));
  p.push(box(-0.1, 0.79, z0 - 0.1, 0.72, 0.012, 0.48, 0xdccfa8), box(-0.2, 0.802, z0 - 0.05, 0.3, 0.006, 0.05, 0x6d87a0), blob(0.2, 0.79, z0 + 0.05, 0.1, 0.07, 0.09, C.STONE), blob(-0.4, 0.79, z0 - 0.28, 0.1, 0.07, 0.09, C.STONE));
  p.push(log(-0.55, 0.03, 1.35, 0.17, 1.3, C.LOG, 0.08), ...barrel(1.45, 1.35, 0.6), ...crate(-1.4, 0.55 + z0 + 0.85, 0.42, 0.3));
  p.push(blob(0.45, 0.02, 1.45, 0.36, 0.42, 0.28, 0x7a5a38, 1), box(0.45, 0.3, 1.6, 0.2, 0.05, 0.06, IRON_L), ...lanternPost(-1.5, 1.45, 1.9));
  return { parts: litPanes(p), lights: [[-1.5, 1.65, 1.45]] };
}
