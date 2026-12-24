// The outpost and the scout post (2x2 each; milestone 11: rebuilt). The outpost is a small fort: a
// stone room with a timber stage and a jettied lookout on it, inside a ring of sharpened logs. The
// scout post is a camp round a rough lookout: half of its platform roofed, a signal mast, a hide tent.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, log, rng, shade, thing } from './kit.ts';
import { boarding, chunks, deck, hipCaps, leanTo, stakeAt, trodden, tuft } from './dressing.ts';
import { lantern } from './huts.ts';
import { ashlar, loop, loopHole, quoins, type Hole } from './masonry.ts';
import { flag, swinging } from './moving.ts';
import { pointCover } from './roofing.ts';
import { brace, crest, ladder, rod, roundShield } from './timber.ts';
import { wearAt } from './wearing.ts';
import { hideTent } from './worksites.ts';

const HIDE = 0xa9805a;

export function outpost(): Model {
  const r = rng(71);
  const T = C.TIMBER, L = C.TIMBER_L;
  const p: Part[] = trodden(shade(C.SOIL, 1.0), [[0, 0, 1.85, 0.94], [0.1, 1.3, 0.72, 1.12], [-1.1, 0.9, 0.7, 1.04], [1.1, 0.8, 0.75, 0.88]]);
  // The stone room: battered foot, laid blocks, corner stones, a door in front and a loop each side.
  const [S, H1] = [2.0, 1.86];
  p.push(box(0, 0, 0, S + 0.24, 0.3, S + 0.24, C.STONE_D), box(0, 0.3, 0, S + 0.12, 0.12, S + 0.12, C.DAMP), box(0, 0.3, 0, S, H1 - 0.3, S, C.STONE));
  const doorway: Hole = [-0.6, 0.6, 0, 1.66];
  for (let f = 0; f < 4; f++) p.push(...at([...ashlar(74 + f, -S / 2 + 0.02, S / 2 - 0.02, 0.425, H1, S / 2, f ? [loopHole(0, 0.86, 0.56, true)] : [doorway], 0.9, 0.28), ...(f ? loop(0, 0.86, S / 2, 0.56, C.STONE_L, true) : [])], 0, 0, (f * Math.PI) / 2));
  p.push(...quoins(S, S, 0.44, H1, C.STONE_L, 0.34));
  p.push({ ...box(0, 0.3, S / 2 + 0.03, 0.76, 1.24, 0.1, C.DOOR), door: true }, ...[0.55, 1.2].map((y) => box(0, y, S / 2 + 0.085, 0.7, 0.06, 0.02, C.IRON)), box(0.26, 0.9, S / 2 + 0.09, 0.06, 0.09, 0.03, C.GOLD));
  for (const s of [-1, 1]) p.push(box(s * 0.47, 0.3, S / 2 + 0.04, 0.17, 1.24, 0.14, C.STONE_L));
  p.push(box(0, 1.54, S / 2 + 0.05, 1.24, 0.2, 0.18, C.STONE_L), box(0, 0, S / 2 + 0.26, 1.0, 0.285, 0.3, C.STONE), box(0, 0, S / 2 + 0.52, 1.1, 0.15, 0.26, C.STONE_L));
  // The stage: four raking posts, boarded to breast height, crossed braces and a ladder above.
  p.push(box(0, H1, 0, S + 0.2, 0.13, S + 0.2, C.STONE_L));
  const [y0, y1, a0, a1] = [H1 + 0.12, 4.42, 0.84, 0.74];
  const out = (y: number): number => a0 + ((a1 - a0) * (y - y0)) / (y1 - y0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.push(rod([x * a0, y0, z * a0], [x * a1, y1 + 0.1, z * a1], 0.12, shade(C.LOG, 0.86), 8));
  for (let f = 0; f < 4; f++) {
    const g: Part[] = boarding(171 + f, -0.76, 0.76, y0, y0 + 0.86, a0 - 0.02, L, 0.19, 0.12);
    g.push(rod([-out(3.0), 2.94, out(2.94)], [out(3.0), 2.94, out(2.94)], 0.065, T, 6));
    if (f) g.push(rod([-out(3), 3.0, out(3)], [out(4.4), 4.4, out(4.4) + 0.02], 0.05, L, 5), rod([out(3), 3.0, out(3) - 0.05], [-out(4.4), 4.4, out(4.4) - 0.06], 0.05, shade(L, 0.86), 5));
    p.push(...at(g, 0, 0, (f * Math.PI) / 2));
  }
  p.push(...ladder(0, 0.9, y1 - 2.72, 0.08, 0.42, L).map((q) => ({ ...q, y: q.y + 2.76 })));
  // The lookout juts out on beam ends: boards, a breast of planks with pointed tops, shields hung on it.
  for (const x of [-0.7, 0, 0.7]) p.push(box(x, y1, 0, 0.16, 0.16, 2.72, T), ...[-1, 1].map((s) => box(x, y1 + 0.02, s * 1.365, 0.12, 0.12, 0.02, C.LOG_END)));
  for (const s of [-1, 1]) p.push(box(0, y1 + 0.05, s * 0.95, 2.28, 0.1, 0.12, T));
  p.push(...deck(181, -1.13, 1.13, y1 + 0.15, 0, 2.24, L, 0.28));
  const f1 = y1 + 0.2, B = 1.16;
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.push(box(x * B, f1, z * B, 0.15, 1.66, 0.15, T), rod([x * a1, 3.86, z * a1], [x * (B - 0.02), y1 + 0.02, z * (B - 0.02)], 0.05, T, 5));
  for (let f = 0; f < 4; f++) {
    const g: Part[] = [box(0, f1 + 0.52, B - 0.03, 2.2, 0.08, 0.06, T), box(0, f1 + 1.58, B, 2.5, 0.12, 0.13, T)];
    for (let i = 0; i < 9; i++) {
      const c = shade(L, 0.8 + r() * 0.36), x = -0.96 + i * 0.24;
      g.push(box(x, f1 - 0.16, B + 0.035, 0.215, 0.84, 0.05, c), { ...cone(x, f1 + 0.68, B + 0.035, 0.12, 0.13, c, 4, Math.PI / 4), d: 0.07, ...((i + f * 2) % 7 === 3 ? { gone: wearAt(0.2 + f * 0.2) } : {}) });
    }
    g.push(...(f ? roundShield(0, f1 + 0.28, B + 0.09, 0.27, f === 2 ? C.BANNER : 0x5b6f86, C.CHARGE) : crest(0, f1 + 0.56, B + 0.1, 0.5)));
    for (const s of [-1, 1]) g.push(brace(s * 1.06, f1 + 1.2, s * 0.72, f1 + 1.6, B, T, 0.08));
    p.push(...at(g, 0, 0, (f * Math.PI) / 2));
  }
  // A shake roof with poles down its corners, the town's flag flying from its point.
  const [ry, R, RH] = [f1 + 1.62, 2.02, 1.2];
  p.push(...pointCover(ry, R, RH, 4, 0x7a6046, 91, { holes: 1 }), ...hipCaps(ry, R, RH, 4, T, 1, 0.07));
  p.push(cyl(0, ry + RH - 0.12, 0, 0.05, 1.45, T, 6), ...flag(0.05, ry + RH + 0.68, 0, 0.95, 0.58), cone(0, ry + RH + 1.33, 0, 0.09, 0.2, C.GOLD, 5));
  p.push(...lantern(0, ry - 0.02, 0));
  // The ring of sharpened logs, a gap for the path, tied with a rail; a few come loose.
  const ring: [number, number][] = [];
  for (let i = 0; i < 14; i++) {
    const u = -1.72 + i * (3.44 / 13);
    ring.push([u, -1.74]);
    if (i > 0) ring.push([-1.74, u], [1.74, u]);
    if (Math.abs(u) > 0.78 && Math.abs(u) < 1.7) ring.push([u, 1.74]);
  }
  for (const [i, [x, z]] of ring.entries()) p.push(...stakeAt(x + (r() - 0.5) * 0.04, -0.05, z + (r() - 0.5) * 0.04, 0.86 + r() * 0.26, 0.1, shade(C.LOG, 0.78 + r() * 0.36), 5).map((q) => (i % 9 === 4 ? { ...q, gone: wearAt((i % 5) * 0.2) } : q)));
  for (const s of [-1, 1]) p.push(box(s * 1.63, 0.56, 0, 0.06, 0.09, 3.4, T), box(s * 1.24, 0.56, 1.63, 0.86, 0.09, 0.06, T), ...stakeAt(s * 0.72, 0, 1.74, 1.42, 0.13, C.LOG, 7));
  p.push(box(0, 0.56, -1.63, 3.4, 0.09, 0.06, T));
  p.push(...crate(-1.34, 1.3, 0.4, 0.08), ...barrel(1.34, 1.32, 0.55), ...lantern(0.72, 1.36, 1.92), box(0.72, 1.34, 1.86, 0.04, 0.04, 0.2, C.IRON));
  return { parts: p, lights: [[0, ry - 0.3, 0], [0.72, 1.08, 1.98]] };
}

/** The scout post: a rough lookout of poles, its platform half under a shake roof and half open to the sky, a signal mast through it; a hide tent, a map table and a saddle rail below. */
export function scoutPost(): Model {
  const r = rng(133);
  const T = C.TIMBER, L = C.TIMBER_L, BARK = shade(C.LOG, 0.92);
  const p: Part[] = trodden(shade(C.SOIL, 1.02), [[-0.35, -0.3, 1.5, 0.92], [0.9, 0.85, 0.98, 1.05], [-0.85, 1.05, 0.85, 1.0], [0.7, -0.9, 0.95, 0.86]]);
  const [cx, cz, F] = [-0.5, -0.55, 3.0];
  const q: Part[] = [];
  // Legs that rake outward, no two of a tone, lashed cross poles on three sides.
  for (const x of [-1, 1]) for (const z of [-1, 1]) q.push(...chunks(141 + x * 2 + z, [[x * 1.12, z * 1.12, 0.36]], C.ROCK), rod([x * 1.1, 0, z * 1.1], [x * 0.84, F + 0.05, z * 0.84], 0.1, shade(BARK, 0.86 + r() * 0.3), 7));
  for (const a of [Math.PI, -Math.PI / 2, Math.PI / 2]) q.push(...at([rod([-1.05, 0.5, 1.1], [0.86, 2.7, 0.9], 0.05, L, 5), rod([1.05, 0.5, 1.18], [-0.86, 2.7, 0.98], 0.05, shade(L, 0.84), 5), blob(0, 1.52, 1.08, 0.17, 0.17, 0.2, C.ROPE)], 0, 0, a));
  for (let f = 0; f < 4; f++) q.push(...at([rod([-1.12, F, 0.86], [1.12, F, 0.86], 0.075, BARK, 6)], 0, f % 2 ? 0 : 0, (f * Math.PI) / 2).map((o) => ({ ...o, y: o.y + (f % 2 ? 0.0 : 0.012) })));
  q.push(...deck(145, -1.12, 1.12, F + 0.09, 0, 2.2, L, 0.25));
  // The rail: woven withies between uprights, a gap for the ladder on the right.
  const f1 = F + 0.14;
  for (const [x, z, h] of [[-1, -1, 2.35], [1, -1, 2.35], [-1, 0.06, 1.75], [1, 0.06, 1.75], [-1, 1, 0.98], [1, 1, 0.98], [0, 1, 0.98]] as const) q.push(cyl(x, f1, z, 0.06, h, T, 6));
  const weave = (x0: number, x1: number): Part[] => Array.from({ length: 6 }, (_, i) => box((x0 + x1) / 2, f1 + 0.06 + i * 0.125, 1 + (i % 2 ? 0.035 : -0.035), x1 - x0, 0.115, 0.05, shade([0x9a7a4c, 0x86683f, 0xa98a58][i % 3]!, 0.9 + r() * 0.2)));
  q.push(...weave(-0.945, 0.945), ...at(weave(-0.945, 0.945), 0, 0, Math.PI), ...at(weave(-0.93, 0.93), 0, 0, -Math.PI / 2), ...at(weave(-0.96, -0.3), 0, 0, Math.PI / 2));
  for (const z of [-1, 1]) q.push(rod([-1.1, f1 + 0.86, z], [1.1, f1 + 0.86, z], 0.045, T, 5));
  q.push(rod([-1, f1 + 0.86, -1.1], [-1, f1 + 0.86, 1.1], 0.045, T, 5));
  // A lean-to roof over the back half, falling to the front, its poles past the eaves.
  q.push(...at(leanTo(151, 2.5, f1 + 2.42, f1 + 1.72, 1.55, 0x7c6a45, { holes: 3 }), 0, -1.2));
  for (const x of [-1.1, 0, 1.1]) q.push(rod([x, f1 + 2.5, -1.36], [x, f1 + 1.6, 0.5], 0.045, T, 5));
  q.push(rod([-1.3, f1 + 2.3, -1.0], [1.3, f1 + 2.3, -1.0], 0.05, T, 5), rod([-1.3, f1 + 1.76, 0.06], [1.3, f1 + 1.76, 0.06], 0.05, T, 5));
  // The signal mast through the open corner: cross-trees with stays, a pitch basket and the town's flag.
  const [mx, mz] = [-0.62, 0.62];
  q.push(cyl(mx, F, mz, 0.075, 3.3, BARK, 7, 0.7), rod([mx - 0.62, F + 2.35, mz], [mx + 0.62, F + 2.35, mz], 0.04, T, 5), ...flag(mx + 0.05, F + 2.62, mz, 0.9, 0.52), cone(mx, F + 3.28, mz, 0.075, 0.2, C.GOLD, 5));
  for (const s of [-1, 1]) q.push(rod([mx + s * 0.58, F + 2.36, mz], [mx + s * 0.08, F + 0.95, mz + 0.05], 0.012, C.ROPE, 3));
  q.push(...swinging([box(mx + 0.56, F + 2.04, mz, 0.02, 0.32, 0.02, C.ROPE), cone(mx + 0.56, F + 1.8, mz, 0.1, 0.26, 0xd9cdb0, 6)], F + 2.36, 0.6, 0.04, 'x'));
  p.push(...at(q, cx, cz));
  // A ladder up to the gap in the rail.
  p.push(...at(ladder(0.33, 1.5, F + 0.75, 0.36, 0.4, L), cx, cz, Math.PI / 2));

  // Under it: a table with the map held down by stones, a stool.
  p.push(...deck(155, cx - 0.56, cx + 0.56, 0.7, cz + 0.1, 0.78, L, 0.28), ...[-0.42, 0.42].flatMap((x) => [-0.2, 0.4].map((z) => box(cx + x, 0, cz + z, 0.08, 0.72, 0.08, T))));
  p.push(box(cx, 0.76, cz + 0.1, 0.78, 0.014, 0.52, 0xe2d5ac), box(cx - 0.1, 0.77, cz + 0.12, 0.34, 0.012, 0.05, 0x6d87a0, 0.4), box(cx + 0.16, 0.77, cz + 0.02, 0.14, 0.012, 0.14, 0x7f9a5a), ...chunks(157, [[cx + 0.32, cz + 0.28, 0.1], [cx - 0.32, cz - 0.08, 0.11]], C.STONE, 0.75), cyl(cx + 0.1, 0, cz + 0.78, 0.17, 0.36, C.LOG, 8), cyl(cx + 0.1, 0.36, cz + 0.78, 0.155, 0.015, C.LOG_END, 8));
  // The scouts' hide tent, and their fire: a ring of stones, a pot on its poles.
  p.push(...at(hideTent(1.4, 0.75, HIDE, r), 1.2, -1.16, 0.25), ...tuft(1.86, 0, -0.5, 1.1), ...tuft(-1.8, 0, 0.9, 1.2));
  const [hx, hz] = [1.2, 0.3];
  p.push(...chunks(161, Array.from({ length: 7 }, (_, i): [number, number, number] => [hx + Math.sin(i * 0.9) * 0.27, hz + Math.cos(i * 0.9) * 0.27, 0.17]), C.ROCK), cyl(hx, 0, hz, 0.22, 0.07, 0x211d1b, 8), log(hx, 0.05, hz, 0.045, 0.4, 0x3d2a1c, 0.6, 5), log(hx, 0.08, hz, 0.045, 0.36, 0x4a3322, 2.2, 5));
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; p.push(rod([hx + Math.sin(a) * 0.4, 0, hz + Math.cos(a) * 0.4], [hx - Math.sin(a) * 0.05, 1.0, hz - Math.cos(a) * 0.05], 0.024, T, 4)); }
  p.push(box(hx, 0.56, hz, 0.02, 0.42, 0.02, C.IRON), cyl(hx, 0.34, hz, 0.12, 0.2, C.IRON, 8, 1.2));
  // The saddle rail in front, two saddles over it with their blankets; packs and water.
  const sz = 1.42;
  for (const x of [-1.5, 0.1]) p.push(rod([x, 0, sz - 0.26], [x, 0.86, sz + 0.02], 0.045, T, 5), rod([x, 0, sz + 0.26], [x, 0.86, sz - 0.02], 0.045, T, 5));
  p.push(rod([-1.68, 0.84, sz], [0.28, 0.84, sz], 0.06, BARK, 7));
  for (const [x, c] of [[-1.08, 0x8a3b32], [-0.34, 0x4a5f7a]] as const) p.push(...thing([box(x, 0.9, sz, 0.46, 0.035, 0.24, c), ...[-1, 1].map((s) => box(x, 0.52, sz + s * 0.12, 0.45, 0.405, 0.03, shade(c, 0.9))), blob(x, 0.9, sz, 0.4, 0.16, 0.24, 0x5a3820, 1), box(x - 0.17, 0.98, sz, 0.06, 0.16, 0.18, 0x6d4628), box(x + 0.17, 0.98, sz, 0.05, 0.12, 0.16, 0x6d4628), ...[-1, 1].map((s) => box(x, 0.505, sz + s * 0.142, 0.12, 0.05, 0.03, C.IRON))]));
  p.push(...barrel(1.62, 1.12, 0.58), ...crate(1.5, 1.66, 0.42, 0.2), blob(0.82, -0.02, 1.62, 0.4, 0.44, 0.3, 0x7a5a38, 1), box(0.82, 0.16, 1.77, 0.24, 0.06, 0.03, 0xcdbb96));
  p.push(...at(lantern(0, 0, 0), cx + 0.62, cz + 0.86).map((o) => ({ ...o, y: o.y + 2.99 })));
  return { parts: p, lights: [[cx + 0.62, 2.72, cz + 0.92]] };
}
