// 7p: the builder's hut (2x2): an open carpenter's shed. The left half is boarded up with a door,
// the right half an open work bay with a bench, a vice and hanging tools; in the yard stand a
// sawhorse with a plank on it, a stack of planks, a ladder against the wall and cut stone. And
// what's left of a wall, gate or tower raiders knocked down: low rubble men walk over.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { deck, trodden } from './dressing.ts';
import { at, blob, box, C, cyl, log, rng, shade, thing } from './kit.ts';
import { centred, courseRoof } from './masonry.ts';
import { frame, storey, win } from './houses.ts';
import { litPanes, working } from './moving.ts';
import { laid } from './roofing.ts';
import { brace, gableFrame, gables, ladder, rod, vergeBoards } from './timber.ts';

const FRESH = 0xc9a26b;
/** Paler than the woodcutter's, so the two tell apart from above. */
const SHAKE = 0x94805f;

/** 7p (milestone 11: rebuilt): a framed workshop whose right half is still going up: bare rafters and laths, new shingles creeping along them, an open bay with the bench under it, a hoist, a trestle, lime and stone in the yard. */
export function builderHut(): Model {
  const r = rng(77);
  const T = C.TIMBER;
  const L = shade(C.TIMBER_L, 1.08);
  const [zb, zf, H] = [-1.55, 0.05, 1.95];
  const zm = (zb + zf) / 2;
  const [xl, xm, xr] = [-1.62, -0.06, 1.58];
  const p: Part[] = trodden(shade(C.SOIL, 1.16), [[0.1, -0.5, 1.7, 0.92], [-0.85, 1.0, 0.95, 1.04], [0.9, 0.95, 1.0, 1.0]]);
  // The finished half: brick and plaster between dark timbers, on a stone foot.
  const [w, d, cx] = [xm - xl, zf - zb, (xl + xm) / 2];
  const s1: Part[] = [box(0, 0, 0, w + 0.14, 0.2, d + 0.14, C.WARM_D), ...storey(0.16, H, w, d, C.PLASTER, T)];
  s1.push(...frame(0.16, H, w, d / 2, [[0.27, '-'], [0.86, 'd'], [0.36, 'b']], T), ...at(frame(0.16, H, w, d / 2, [[1, 'b'], [1, 'B']], T), 0, 0, Math.PI));
  for (const s of [-1, 1]) s1.push(...at(frame(0.16, H, d, w / 2, s < 0 ? [[1, 'b'], [0.9, 'b'], [1, 'B']] : [[1, '/'], [1, '\\']], T, -0.004), 0, 0, (s * Math.PI) / 2));
  s1.push(...at(win(0, 1.34, w / 2 + 0.01, { t: T, w: 0.38, h: 0.4, shut: 0x7a8c94 }), 0, 0, -Math.PI / 2));
  p.push(...at(s1, cx, zm));
  p.push({ ...box(-0.82, 0.08, zf + 0.055, 0.64, 1.46, 0.06, C.DOOR), door: true }, box(-0.82, 1.54, zf + 0.055, 0.86, 0.12, 0.12, T), box(-0.82, 0, zf + 0.24, 0.8, 0.09, 0.28, C.WARM));
  for (const s of [-1, 1]) p.push(box(-0.82 + s * 0.37, 0.05, zf + 0.055, 0.1, 1.5, 0.1, T));
  for (const y of [0.42, 1.16]) p.push(box(-0.86, y, zf + 0.09, 0.5, 0.05, 0.02, C.IRON));
  // The bay still going up: pale new posts, plates and braces, a boarded floor.
  p.push(...at(deck(78, -0.66, 0.66, 0.02, 0, d, FRESH, 0.26), 0.78, zm));
  for (const z of [zb, zf]) p.push(box(xr, 0, z, 0.3, 0.12, 0.3, C.WARM_D), box(xr, 0.12, z, 0.16, H - 0.12, 0.16, FRESH), brace(xr - 0.07, 1.36, xr - 0.52, H, z, FRESH, 0.09), box((xm + xr) / 2 + 0.08, H - 0.04, z, xr - xm + 0.27, 0.15, 0.175, shade(FRESH, 0.9)));
  p.push(box(xr, H - 0.05, zm, 0.14, 0.14, d, FRESH), box(xr, 1.04, zm, 0.09, 0.09, d - 0.1, shade(FRESH, 0.86)), brace(0.1, 0.2, 1.46, 1.86, zb + 0.03, shade(FRESH, 0.92), 0.08));
  for (const s of [-1, 1]) p.push(...at([brace(s * 0.72, 1.42, s * 0.28, H, 0, FRESH, 0.09)], xr, zm, Math.PI / 2));
  // The roof: shingles over the finished half; past them rafters, laths and the ridge pole, with the lowest courses begun.
  const [y0, RH, RD] = [H + 0.1, 1.22, d + 0.86];
  const cover = xm + 0.24, left = xl - 0.2;
  p.push(...at([...courseRoof(y0, 0, cover - left, RH, RD, 5, SHAKE, 0.016, 0.045), ...gables(y0 + 0.01, 0, cover - left, RH, RD, C.PLASTER)], (cover + left) / 2, zm));
  p.push(...at([...vergeBoards(y0 + 0.01, 0, cover - left + 0.03, RH + 0.09, RD + 0.05, T, 0.12).filter((q) => q.x < 0), ...at(gableFrame(y0 + 0.03, (cover - left) / 2 + 0.03, RH * 0.78, RD * 0.78, T), 0, 0, -Math.PI / 2)], (cover + left) / 2, zm));
  p.push(log((left + 1.86) / 2, y0 + RH - 0.0, zm, 0.07, 1.98 - left, FRESH, 0, 7));
  for (const x of [0.5, 0.92, 1.34, 1.72]) for (const s of [-1, 1]) p.push(rod([x, y0 - 0.06, zm + s * (RD / 2 + 0.07)], [x, y0 + RH + 0.1, zm - s * 0.07], 0.052, shade(FRESH, 0.86 + r() * 0.24), 4));
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const u = 0.08 + k * 0.165, z = zm + s * (RD / 2) * (1 - u), y = y0 + RH * u + 0.07;
      p.push(rod([cover - 0.05, y, z], [1.985 - (k % 3) * 0.012, y, z], 0.026, shade(FRESH, 1.1), 4));
    }
    // The first courses of new shingles, further along at the eave.
    const lap = (seed: number, half: number, x: number, u0: number, u1: number): Part[] => at(laid(seed, { top: [half, y0 + RH * u1 + 0.08, (RD / 2) * (1 - u1)], low: [half, y0 + RH * u0 + 0.06, (RD / 2) * (1 - u0) + 0.03] }, FRESH, { cover: 'shake' }), x, 0);
    const g = [...lap(81, 0.42, cover + 0.36, 0, 0.3), ...lap(82, 0.2, cover + 0.16, 0.3, 0.52)];
    p.push(...(s > 0 ? at(g, 0, zm) : at(g, 2 * (cover + 0.28), zm, Math.PI)));
  }
  // The bench along the back: a vice, a plank half planed, tools on a board over it.
  p.push(box(0.8, 0.74, -1.17, 1.24, 0.09, 0.5, FRESH), box(0.8, 0.3, -1.17, 1.1, 0.05, 0.4, T));
  for (const x of [0.26, 1.34]) for (const z of [-1.36, -0.98]) p.push(box(x, 0.06, z, 0.1, 0.69, 0.1, T));
  p.push(box(0.36, 0.62, -0.89, 0.22, 0.2, 0.08, C.IRON), box(0.92, 0.825, -1.12, 0.8, 0.05, 0.16, shade(FRESH, 1.12)), box(0.78, 0.87, -1.12, 0.22, 0.09, 0.09, T));
  // The hoist: a mast with an arm over the yard, a bundle of shingles going up while they work.
  const [hx, hz] = [1.72, 0.62];
  p.push(box(hx, 0, hz, 0.36, 0.12, 0.36, C.WARM_D), box(hx, 0.05, hz, 0.14, 3.5, 0.14, L), rod([hx + 0.06, 3.42, hz], [hx - 1.0, 3.42, hz], 0.055, L, 6), rod([hx, 2.7, hz], [hx - 0.6, 3.38, hz], 0.04, T, 5), log(hx, 0.86, hz + 0.16, 0.09, 0.3, T, 0, 8), log(hx, 0.92, hz + 0.16, 0.03, 0.68, C.IRON, 0, 5), rod([hx, 1.0, hz + 0.16], [hx, 3.42, hz + 0.08], 0.013, C.ROPE, 3));
  p.push(...working([box(hx - 0.92, 1.92, hz, 0.024, 1.5, 0.024, C.ROPE), box(hx - 0.92, 1.56, hz, 0.5, 0.3, 0.32, shade(FRESH, 1.06)), box(hx - 0.92, 1.63, hz, 0.515, 0.045, 0.335, shade(FRESH, 0.7)), box(hx - 0.92, 1.75, hz, 0.515, 0.045, 0.335, shade(FRESH, 0.7)), box(hx - 0.92, 1.55, hz, 0.05, 0.38, 0.35, C.ROPE)], [0, 0.18, 0], 1.0));
  // The trestle in the yard, a long plank across it, shavings below.
  const [sx, sz] = [0.62, 1.16];
  for (const s of [-1, 1]) {
    p.push(box(sx + s * 0.42, 0.52, sz, 0.09, 0.1, 0.56, T));
    for (const e of [-1, 1]) p.push(rod([sx + s * 0.42, 0.0, sz + e * 0.32], [sx + s * 0.42, 0.58, sz + e * 0.14], 0.035, T, 4));
  }
  p.push(box(sx, 0.62, sz + 0.1, 1.55, 0.05, 0.24, FRESH), box(sx - 0.1, 0.62, sz - 0.16, 1.34, 0.05, 0.22, shade(FRESH, 0.9)), blob(sx + 0.2, -0.04, sz, 0.8, 0.13, 0.66, 0xe0c48e, 1));
  // Planks stacked on bearers, end on beside the way to the door.
  const stack = [-0.4, 0.4].map((x) => box(x, 0, 0, 0.1, 0.1, 0.62, T));
  for (let row = 0; row < 4; row++) for (let i = 0; i < 3 - (row === 3 ? 1 : 0); i++) stack.push(box((r() - 0.5) * 0.08, 0.1 + row * 0.075, -0.21 + i * 0.205 + (row === 3 ? 0.1 : 0), 1.18 + r() * 0.08, 0.07, 0.19, shade(FRESH, 0.84 + r() * 0.24)));
  p.push(...at(stack, -1.62, 1.28, Math.PI / 2));
  // Cut stone, a pile of brick, a trough of lime with its shovel.
  for (const [x, y, z] of [[1.7, 0, 1.1], [1.7, 0, 1.5], [1.7, 0.21, 1.3]] as const) p.push(box(x, y, z, 0.32, 0.2, 0.37, shade(C.CUT, 0.9 + r() * 0.2)));
  for (let k = 0; k < 3; k++) for (let i = 0; i < 4 - k; i++) p.push(box(1.16 + (r() - 0.5) * 0.02, k * 0.11, 1.62 + (i - (3 - k) / 2) * 0.13, 0.34, 0.105, 0.12, shade(0xa85a40, 0.84 + r() * 0.32)));
  p.push(...thing([box(-0.16, 0, 1.56, 0.62, 0.2, 0.42, L), box(-0.16, 0.19, 1.56, 0.52, 0.03, 0.32, 0xe9e5d8), rod([-0.08, 0.2, 1.54], [0.2, 0.86, 1.62], 0.02, C.LOG_END, 4)]));
  // The ladder leans on the end wall.
  p.push(...at(ladder(0, 0.36, 2.1, 0.24, 0.4, FRESH), xl - 0.02, zm + 0.42, -Math.PI / 2));
  return { parts: litPanes(p) };
}

// ---------- rubble ----------

type Rubble = 'stone' | 'timber';

/** A heap `half` metres each way: blocks (or broken logs) thrown about, highest in the middle, nothing over `top`. */
function heap(seed: number, half: number, count: number, top: number, of: Rubble): Part[] {
  const r = rng(seed);
  const p: Part[] = [];
  const dust = of === 'stone' ? 0x7f786b : shade(C.SOIL, 0.9);
  p.push(cyl(0, -0.1, 0, half * 0.98, 0.15, dust, 9, 0.8), cyl(half * 0.12, 0, half * -0.1, half * 0.62, top * 0.4, shade(dust, 0.92), 8, 0.55));
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + r() * 0.5;
    const far = Math.sqrt((i + 0.5) / count) * half * 0.86;
    const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
    const y = Math.max(-0.05, top * 0.42 * (1 - far / (half * 0.62)) - 0.04) + (r() - 0.5) * 0.02;
    const c = shade([0x8f8674, 0x7d7a73, 0x9c8f78, 0x726c62][Math.floor(r() * 4)]!, 0.9 + r() * 0.2);
    if (of === 'stone' || i % 5 === 4) {
      const s = 0.2 + r() * 0.26;
      p.push(centred({ s: 'box', x, z, w: s * 1.3, h: s * 0.75, d: s, c, ry: r() * 6.28, rx: 0.12 + r() * 0.4 }, y + s * 0.3));
    } else {
      const len = 0.6 + r() * 0.8;
      const k = 0.09 + r() * 0.05;
      const ry = r() * 6.28;
      p.push(log(x, y, z, k, len, shade(C.LOG, 0.7 + r() * 0.35), ry, 7), log(x + Math.cos(ry) * (len / 2 + 0.005), y + k * 0.3, z - Math.sin(ry) * (len / 2 + 0.005), k * 0.72, 0.014, C.LOG_END, ry, 6));
    }
  }
  return p;
}

/** A pole sticking out of the heap at a slant. */
const spar = (x: number, z: number, dx: number, dz: number, h: number): Part => rod([x, 0, z], [x + dx, h, z + dz], 0.06, shade(C.TIMBER, 0.8), 6);

// ---------- burnt shells (7r) ----------

const COAL = 0x2b2623;
const CHAR = 0x3d322b;
const ASH = 0x6d6760;

/** A house, workshop or hall burnt out, `n` tiles a side: charred posts and wall stubs, fallen beams, ash, and the hearth still up. */
function shell(seed: number, n: number): Part[] {
  const r = rng(seed);
  const half = n - 0.42;
  const p: Part[] = [box(0, -0.04, 0, half * 2 + 0.2, 0.1, half * 2 + 0.2, shade(COAL, 0.9)), cyl(0.1, 0.05, -0.1, half * 0.8, 0.14, ASH, 9, 0.7), cyl(-half * 0.35, 0.05, half * 0.3, half * 0.5, 0.2, shade(ASH, 0.8), 8, 0.6)];
  // Stone footings all round, soot over them.
  for (const s of [-1, 1]) p.push(box(0, 0, s * half, half * 2 + 0.24, 0.24, 0.26, shade(C.WARM_D, 0.62)), box(s * half, 0, 0, 0.26, 0.23, half * 2, shade(C.WARM_D, 0.56)));
  // Posts, burnt off at any height, the corners tallest.
  for (let i = -n; i <= n; i++) for (const s of [-1, 1]) for (const across of [true, false]) {
    if (Math.abs(i) === n && !across) continue;
    const at = (i / n) * half;
    const h = Math.abs(i) === n ? 1.5 + r() * 0.9 : r() < 0.3 ? 0 : 0.35 + r() * 0.95;
    if (!h) continue;
    const [x, z] = across ? [at, s * half] : [s * half, at];
    p.push(box(x, 0.2, z, 0.16, h, 0.16, i % 2 ? COAL : CHAR), cyl(x, 0.19 + h, z, 0.075, 0.16, shade(COAL, 0.8), 4, 0.15));
  }
  // Boards still nailed between some of them.
  for (let i = 0; i < n * 5; i++) {
    const at = (r() - 0.5) * 2 * (half - 0.4);
    const s = r() < 0.5 ? -1 : 1;
    const h = 0.3 + r() * 0.5;
    const out = half + 0.065 + (i % 15) * 0.006; // boards that overlap don't flicker
    p.push(i % 2 ? box(at, 0.22, s * out, 0.3 + r() * 0.3, h, 0.05, shade(CHAR, 0.8 + r() * 0.4)) : box(s * out, 0.22, at, 0.05, h, 0.3 + r() * 0.3, shade(CHAR, 0.8 + r() * 0.4)));
  }
  // The roof came down inside: rafters every way, some still leaning on the walls.
  for (let i = 0; i < n * 5; i++) {
    const a = r() * 6.28;
    const [x, z] = [(r() - 0.5) * half * 1.1, (r() - 0.5) * half * 1.1];
    const len = 0.6 + r() * half * 0.5;
    const lean = i % 3 === 0 ? 0.6 + r() * 0.7 : 0.15 + r() * 0.2;
    p.push(rod([x - Math.cos(a) * len * 0.5, 0.12, z - Math.sin(a) * len * 0.5], [x + Math.cos(a) * len * 0.5, lean, z + Math.sin(a) * len * 0.5], 0.055 + r() * 0.03, i % 2 ? COAL : CHAR, 5));
  }
  // The hearth and what's left of its chimney.
  const [hx, hz] = [half * 0.55, -half * 0.55];
  p.push(box(hx, 0.04, hz, 0.72, 0.8, 0.62, shade(C.WARM_D, 0.7)), box(hx, 0.84, hz, 0.5, 0.62, 0.46, shade(C.WARM_D, 0.6)), box(hx - 0.07, 1.46, hz + 0.04, 0.3, 0.2, 0.34, shade(C.WARM_D, 0.5)));
  return p;
}

/** A length of log wall burnt down to its stumps. */
function burntLogs(): Part[] {
  const r = rng(761);
  const p: Part[] = [cyl(0, -0.06, 0, 0.95, 0.12, COAL, 9, 0.8)];
  for (let i = 0; i < 7; i++) {
    const h = 0.25 + r() * 0.95;
    p.push(cyl((i - 3) * 0.27, 0, (r() - 0.5) * 0.12, 0.13, h, i % 2 ? COAL : CHAR, 7, 0.9), cyl((i - 3) * 0.27, h - 0.01, 0, 0.1, 0.14, shade(COAL, 0.8), 6, 0.2));
  }
  p.push(rod([-0.7, 0.08, 0.55], [0.5, 0.14, 0.75], 0.1, CHAR, 7), rod([0.75, 0.08, -0.7], [-0.3, 0.3, -0.35], 0.09, COAL, 7));
  return p;
}

/** What's left by what fell: a wall or gate's tile, a tower's, and the big (2x2) towers'. */
export const ruinModels = {
  ruinStone: { parts: heap(701, 0.95, 20, 0.5, 'stone') } as Model,
  ruinTimber: { parts: [...heap(702, 0.95, 15, 0.42, 'timber'), spar(-0.5, -0.3, 0.15, -0.2, 0.75)] } as Model,
  ruinTower: { parts: [...heap(703, 1.0, 30, 0.85, 'stone'), spar(0.4, 0.3, 0.3, 0.1, 1.0)] } as Model,
  ruinLookout: { parts: [...heap(704, 1.0, 24, 0.6, 'timber'), spar(-0.45, -0.35, -0.1, 0.25, 1.15), spar(0.5, -0.2, 0.2, 0.3, 0.9)] } as Model,
  shell2: { parts: shell(751, 2) } as Model,
  shell3: { parts: shell(753, 3) } as Model,
  shell4: { parts: shell(755, 4) } as Model,
  shell5: { parts: shell(771, 5) } as Model,
  shellLogs: { parts: burntLogs() } as Model,
  ruinBig: { parts: [...heap(705, 1.95, 62, 1.15, 'stone'), spar(0.9, 0.5, 0.3, 0.3, 1.3), spar(-0.8, 0.7, -0.4, 0.1, 1.1), spar(-0.2, -1.1, 0.5, -0.2, 0.95)] } as Model,
};
