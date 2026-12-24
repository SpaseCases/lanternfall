// 9f: the weaver's shop, the market square with its stalls, and the trading post. Fronts to +z.
// The square is one model and each stall another, so townView.ts can set up those that have goods.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { door, foot, frame, hood, stack, storey, thatch, win } from './houses.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, log, rng, shade, thing } from './kit.ts';
import { centred, disc } from './masonry.ts';
import { pointCover } from './roofing.ts';
import { flag, hung, litPanes, swinging, working } from './moving.ts';
import { flagstones, flat } from './paving.ts';
import { brace, crest, gableFrame, gables, rod } from './timber.ts';
import { gabled, planks } from './worksites.ts';

const CREAM = 0xe8dfc6;
const RED = 0xa63a2c;
const BLUE = 0x3d5f8c;
const OCHRE = 0xcf9a35;
const GREEN = 0x5b7f45;
const PLUM = 0x7a4668;
const SACK = 0xc7b48a;
const WICKER = 0xa9824f;

/** Where the weaver stands, facing the loom at the back of the open bay. */
export const WEAVER_MAN = [0.79, -0.42] as const;
/** The way in to it: between the cloth on the frame and the dye vats. */
export const WEAVER_GAP = 0.42;

/** A bolt of cloth lying along x, its end turns showing. */
const bolt = (x: number, y: number, z: number, len: number, r: number, c: number): Part[] => [log(x, y, z, r, len, c, 0, 9), log(x, y + r * 0.62, z, r * 0.38, len + 0.006, CREAM, 0, 7)];

/** `great` (9g, 11e): slates for the thatch, and a long light window let into the roof for a second loom. */
/** The weaver's: a thatched house with an open bay, the loom at work in it, dyed cloth on a tenter frame and two vats in the yard. */
export function weaver(great = false): Model {
  const r = rng(211);
  const T = C.TIMBER;
  const W = 3.3;
  const D = 1.9;
  const cz = -0.75;
  const F = 0.26;
  const H = 2.2;
  const zf = D / 2;
  // The closed half on the left; the bay on the right has a floor, a back, an end wall and a post.
  const cx = -0.86;
  const w = 1.58;
  const q: Part[] = [...foot(r, W, D, F, C.WARM)];
  q.push(...at(storey(F, H, w, D, C.PLASTER, T), cx, 0));
  q.push(...at(frame(F, H, w, zf, [[1, 'd']], T), cx, 0), ...at(frame(F, H, W, zf, [[1, 'x'], [1, 'b'], [1, 'x']], T), 0, 0, Math.PI));
  q.push(...at(frame(F, H, D, W / 2, [[1, '/'], [1, '\\']], T), 0, 0, -Math.PI / 2));
  q.push(...door(cx, F, zf, T, C.WARM));
  const x0 = cx + w / 2;
  const x1 = W / 2;
  const bx = (x0 + x1) / 2;
  q.push(box(bx, F, -zf + 0.05, x1 - x0, H - F, 0.1, C.PLASTER), box(x1 - 0.065, F, -0.02, 0.1, H - F, D - 0.1, C.PLASTER));
  q.push(...at(frame(F, H, D, W / 2, [[1, 'b'], [1, 'b']], T), 0, 0, Math.PI / 2));
  q.push(box(x1 - 0.09, F, zf - 0.09, 0.18, H - F, 0.18, T), box(bx, H - 0.16, zf - 0.08, x1 - x0, 0.16, 0.16, T), brace(x1 - 0.12, 1.6, x1 - 0.55, H - 0.1, zf - 0.08, T, 0.09), brace(x0 + 0.06, 1.6, x0 + 0.5, H - 0.1, zf - 0.08, T, 0.09));
  // The loom: four posts, beams, the warp slanting to the cloth beam, and the batten that beats while someone weaves.
  const lx = bx;
  const lz = -0.3;
  for (const s of [-1, 1]) for (const z of [lz - 0.36, lz + 0.3]) q.push(box(lx + s * 0.56, F, z, 0.09, 1.42, 0.09, C.TIMBER_L));
  for (const [y, z] of [[1.6, lz - 0.36], [1.6, lz + 0.3], [0.92, lz + 0.3], [1.2, lz - 0.36]] as const) q.push(box(lx, y, z, 1.2, 0.09, 0.1, C.TIMBER_L));
  for (const s of [-1, 1]) q.push(box(lx + s * 0.56, 1.52, lz - 0.03, 0.08, 0.08, 0.6, C.TIMBER_L));
  q.push(log(lx, 0.72, lz + 0.3, 0.09, 1.02, BLUE, 0, 9), centred({ s: 'box', x: lx, z: lz - 0.02, w: 0.92, h: 0.02, d: 0.72, c: CREAM, rx: 0.36 }, 1.13));
  for (const x of [-0.3, 0, 0.3]) q.push(centred({ s: 'box', x: lx + x, z: lz - 0.02, w: 0.07, h: 0.03, d: 0.7, c: RED, rx: 0.36 }, 1.13));
  q.push(...working([box(lx, 0.98, lz + 0.05, 0.98, 0.46, 0.045, shade(C.TIMBER_L, 1.25))], [0, 0, 0.07], 4.4));
  // Bolts of finished cloth on a shelf at the back.
  q.push(box(bx, 1.72, -zf + 0.24, 1.3, 0.05, 0.3, C.TIMBER_L));
  for (const [i, c] of [RED, OCHRE, GREEN].entries()) q.push(blob(bx - 0.42 + i * 0.42, 1.76, -zf + 0.26, 0.34, 0.2, 0.24, c));
  // Thatch over all of it, framed gables, a chimney at the closed end.
  if (great) {
    const [dx, dz, dw] = [0.1, 0.98, 1.66];
    q.push(box(dx, H + 0.22, dz - 0.45, dw, 0.86, 0.9, C.PLASTER), box(dx, H + 0.6, dz + 0.01, dw - 0.3, 0.36, 0.05, C.WINDOW), box(dx, H + 0.55, dz + 0.05, dw - 0.14, 0.08, 0.16, T), box(dx, H + 0.95, dz + 0.03, dw - 0.14, 0.09, 0.1, T));
    for (let i = 0; i < 5; i++) q.push(box(dx + (i - 2) * 0.34, H + 0.6, dz + 0.035, 0.06, 0.36, 0.06, T));
    for (const s of [-1, 1]) q.push(box(dx + s * (dw / 2 - 0.05), H + 0.3, dz + 0.01, 0.12, 0.77, 0.08, T));
    q.push(...at([...gabled(H + 1.06, 0, 1.3, 0.42, dw + 0.36, 2, C.TILE, T), ...gables(H + 1.07, 0, 1.16, 0.4, dw + 0.2, C.PLASTER).slice(0, 2)], dx, dz - 0.48, -Math.PI / 2));
  }
  q.push(...(great ? gabled(H, 0, W + 0.62, 1.5, D + 0.8, 6, C.TILE, T) : thatch(H, W + 0.62, 1.62, D + 0.8)), ...gables(H + 0.01, 0, W + 0.02, 1.4, D + 0.2, C.PLASTER));
  for (const s of [-1, 1]) q.push(...at(gableFrame(H + 0.04, (W + 0.02) / 2 + 0.02, 1.12, D * 0.86, T, s < 0), 0, 0, (s * Math.PI) / 2));
  q.push(...stack(-1.12, -0.42, H + 0.35, H + 1.95, 0.46, 0.42, C.WARM, 1));
  const p = at(q, 0, cz);
  // The tenter frame out front on the left: two lengths of dyed cloth drying, stirred by the wind.
  const tz = 1.62;
  for (const x of [-1.72, -0.72, 0.28]) p.push(box(x, 0, tz, 0.09, 1.5, 0.09, T));
  p.push(box(-0.72, 1.42, tz, 2.16, 0.07, 0.07, T));
  p.push(...hung([box(-1.22, 0.38, tz, 0.82, 1.03, 0.025, RED), box(-1.22, 0.365, tz, 0.84, 0.1, 0.036, OCHRE)], 1.41, 1.05, 0.09), ...hung([box(-0.22, 0.52, tz, 0.82, 0.89, 0.025, BLUE)], 1.41, 0.9, 0.08, 1.3));
  // Dye vats on the right, a stirring pole in one, a basket of fleece and one of flax.
  for (const [x, z, c] of [[1.42, 1.5, BLUE], [0.82, 1.62, PLUM]] as const) p.push(cyl(x, 0, z, 0.27, 0.46, C.TIMBER_L, 10, 1.1), cyl(x, 0.1, z, 0.292, 0.05, C.IRON, 10), cyl(x, 0.34, z, 0.305, 0.05, C.IRON, 10), cyl(x, 0.46, z, 0.25, 0.012, shade(c, 0.8), 10));
  p.push(rod([1.36, 0.3, 1.5], [1.6, 1.12, 1.36], 0.025, C.TIMBER_L, 5));
  p.push(...thing([cyl(1.6, 0, 0.72, 0.2, 0.24, WICKER, 9, 1.2), blob(1.6, 0.18, 0.72, 0.4, 0.24, 0.4, 0xe4dcc8)]));
  return { parts: litPanes(p), lights: [[cx, 1.7, cz + zf + 0.4]], fx: [{ k: 'smoke', p: [-1.12, H + 2.35, cz - 0.42] }] };
}

/** The eight pitches of the square: x, z and the way each stall faces (all toward the middle). */
export const PITCHES: readonly (readonly [number, number, number])[] = [
  [-2.55, -2.95, 0], [0, -2.95, 0], [2.55, -2.95, 0],
  [-2.95, 0, Math.PI / 2], [2.95, 0, -Math.PI / 2],
  [-2.55, 2.95, Math.PI], [2.55, 2.95, Math.PI], [0, 2.95, Math.PI],
];

/** The square itself: worn, uneven flags inside a kerb, a roofed market cross on six stone piers in the middle, bunting between the corner posts, and goods left along the kerb between the pitches. */
export function market(): Model {
  const r = rng(223);
  const T = C.TIMBER;
  const p: Part[] = [box(0, -0.02, 0, 7.8, 0.06, 7.8, shade(C.SOIL, 0.92))];
  // Trodden pale down the four ways in and round the cross; the cross's own steps hide the middle.
  const trod = (x: number, z: number): number => Math.max(0, 1 - Math.min(Math.abs(x), Math.abs(z), Math.abs(Math.hypot(x, z) - 1.75)) / 0.75);
  p.push(flagstones(224, 7.5, 0.04, 0.5, C.WARM, { bare: 0.05, clear: (x, z) => Math.hypot(x, z) < 1.0, trod }));
  // The kerb, stone by stone, sunk here and there.
  for (let f = 0; f < 4; f++) for (let i = 0; i < 4; i++) p.push(...at([box(-2.93 + i * 1.94, -0.02, 3.83, 1.9, 0.1 + r() * 0.035, 0.17, shade(C.STONE, 0.86 + r() * 0.3))], 0, 0, (f * Math.PI) / 2));
  // The market cross: three worn steps, six piers with braces to a ring beam, a tiled cap, and a lantern under a gilt vane.
  const N = 6, R = 0.95, EAVE = 2.42;
  for (const [i, rad] of [1.32, 1.18, 1.04].entries()) p.push(cyl(0, 0.04 + i * 0.13, 0, rad, 0.13, shade(i % 2 ? C.STONE_L : C.STONE, 1.06), N * 2));
  const FLOOR = 0.43;
  for (let k = 0; k < N; k++) p.push(...at([
    box(0, FLOOR, R - 0.14, 0.3, 0.2, 0.3, C.STONE), box(0, FLOOR + 0.2, R - 0.14, 0.2, 1.42, 0.2, C.STONE_L), box(0, FLOOR + 1.6, R - 0.14, 0.28, 0.1, 0.28, C.WARM),
    ...[-1, 1].map((s) => centred({ s: 'box', x: s * 0.2, z: R - 0.17, w: 0.08, h: 0.42, d: 0.1, c: T, rz: -s * 0.75 }, FLOOR + 1.74)),
  ], 0, 0, ((k + 0.5) * Math.PI * 2) / N));
  p.push(cyl(0, EAVE - 0.16, 0, 1.06, 0.18, T, N), ...pointCover(EAVE, 1.5, 1.35, N, C.TILE, 226, { cut: 0.74 }));
  // Tie the eaves: a lead roll down each hip.
  for (let k = 0; k < N; k++) {
    const a = ((k + 0.5) * Math.PI * 2) / N;
    p.push(rod([Math.sin(a) * 1.5, EAVE + 0.05, Math.cos(a) * 1.5], [Math.sin(a) * 0.4, EAVE + 1.04, Math.cos(a) * 0.4], 0.05, shade(C.TILE_D, 0.8), 4));
  }
  const L = EAVE + 0.98;
  p.push(cyl(0, L, 0, 0.36, 0.1, T, N), cyl(0, L + 0.1, 0, 0.24, 0.3, C.LAMP, N), cyl(0, L + 0.38, 0, 0.36, 0.06, T, N), cone(0, L + 0.43, 0, 0.36, 0.42, C.SLATE, N), cyl(0, L + 0.8, 0, 0.03, 0.56, C.IRON, 5), blob(0, L + 0.84, 0, 0.18, 0.18, 0.18, C.GOLD, 1), box(0, L + 1.18, 0, 0.42, 0.06, 0.07, C.GOLD), box(0.2, L + 1.12, 0, 0.12, 0.18, 0.04, C.GOLD));
  // Inside: the town's old weighing beam over a stone, and a sack on it.
  p.push(cyl(0, FLOOR, 0, 0.3, 0.42, C.STONE_L, 8), cyl(0, FLOOR + 0.42, 0, 0.36, 0.08, C.STONE, 8), cyl(0, FLOOR + 0.5, 0, 0.04, 1.2, C.IRON, 5), box(0, FLOOR + 1.44, 0, 0.9, 0.06, 0.06, C.GOLD), ...[-0.4, 0.4].flatMap((x) => [box(x, FLOOR + 1.06, 0, 0.02, 0.4, 0.02, C.IRON), cyl(x, FLOOR + 1.02, 0, 0.13, 0.04, C.GOLD, 8)]));
  // Corner posts with pennants, and bunting along the back and the front, sagging between them.
  const e = 3.72;
  for (const x of [-e, e]) for (const z of [-e, e]) p.push(cyl(x, 0.03, z, 0.13, 0.22, C.STONE_D, 8), cyl(x, 0.2, z, 0.055, 2.95, T, 7), blob(x, 3.12, z, 0.15, 0.15, 0.15, C.GOLD, 1), ...flag(x + (x < 0 ? 0.05 : -0.05), 2.72, z, 0.5, 0.3, x < 0 ? 1 : -1));
  const DYES = [RED, CREAM, BLUE, OCHRE, GREEN];
  const sag = (x: number): number => 3.04 - 0.42 * (1 - (x / e) ** 2);
  for (const f of [0, 2]) {
    const [v, vc, line]: [number[], number[], Part[]] = [[], [], []];
    for (let i = 0; i < 6; i++) line.push(rod([-e + (i * e) / 3, sag(-e + (i * e) / 3), 0], [-e + ((i + 1) * e) / 3, sag(-e + ((i + 1) * e) / 3), 0], 0.014, C.ROPE, 3));
    for (let i = 0; i < 17; i++) {
      const x = -3.2 + i * 0.4, y = sag(x), lean = (r() - 0.5) * 0.12;
      const [a, b, c] = [[x - 0.11, y, 0], [x + 0.11, y, 0], [x + lean * 0.4, y - 0.27, lean]] as const;
      v.push(...a, ...c, ...b, ...a, ...b, ...c); // both sides
      vc.push(DYES[i % 5]!, shade(DYES[i % 5]!, 0.85));
    }
    p.push(...at([...line, flat(v, vc, RED, 6.6, 0.1)], 0, 0, (f * Math.PI) / 2).map((q) => ({ ...q, x: q.x + Math.sin((f * Math.PI) / 2) * e, z: q.z + Math.cos((f * Math.PI) / 2) * e })));
  }
  // What came in this morning, hard against the kerb where no pitch stands: the ways in between stay open.
  const sack = (x: number, z: number, k = 1): Part[] => thing([blob(x, 0.02, z, 0.32 * k, 0.44 * k, 0.28 * k, SACK)]);
  p.push(...crate(-3.52, 1.42, 0.38, 0.1, 0.04), ...crate(-3.5, 1.84, 0.34, -0.15, 0.04), ...crate(-3.53, 1.45, 0.28, 0.4, 0.42), ...sack(-3.13, 1.68, 0.86));
  p.push(...at(barrel(0, 0, 0.56), 3.52, -1.42), ...at(barrel(0, 0, 0.5), 3.5, -1.92), ...sack(3.2, -1.68));
  p.push(...thing([cyl(3.5, 0.04, 1.5, 0.2, 0.22, WICKER, 9, 1.2), blob(3.5, 0.18, 1.5, 0.4, 0.22, 0.4, 0xb23a2e)]), ...thing([cyl(3.52, 0.04, 1.96, 0.18, 0.2, WICKER, 9, 1.2), blob(3.52, 0.16, 1.96, 0.36, 0.2, 0.36, 0x7fa03c)]));
  p.push(...thing([box(-3.55, 0.04, -1.6, 0.3, 0.3, 0.86, C.TIMBER_L), ...[-0.26, 0, 0.26].map((d, i) => blob(-3.55, 0.24, -1.6 + d, 0.28, 0.24, 0.28, [0xd97a2c, 0x6f9a3c, 0xe4dcc8][i]!))]));
  return { parts: p, lights: [[0, 1.75, 0.5]], fx: [] };
}

/** A trestle under a striped awning, 2 m wide: `goods` stand on the counter (its top at 0.86) or hang from the front rail. */
function pitch(a: number, b: number, goods: Part[]): Model {
  const T = C.TIMBER;
  const p: Part[] = [];
  for (const x of [-0.92, 0.92]) p.push(box(x, 0, -0.52, 0.08, 2.2, 0.08, T), box(x, 0, 0.62, 0.08, 1.78, 0.08, T));
  p.push(box(0, 2.13, -0.52, 1.92, 0.08, 0.08, T), box(0, 1.71, 0.62, 1.92, 0.08, 0.08, T));
  // The awning falls to the front, in eight stripes, with a scalloped edge that stirs.
  for (let i = 0; i < 8; i++) {
    const x = -0.875 + i * 0.25;
    const c = i % 2 ? a : b;
    p.push(centred({ s: 'box', x, z: 0.08, w: 0.25, h: 0.045, d: 1.46, c, rx: 0.345 }, 2.0));
    p.push(...hung([box(x, 1.58, 0.768, 0.235, 0.19, 0.03, shade(c, 0.92))], 1.77, 0.2, 0.03, i * 0.4));
  }
  // The counter: boards on trestles, a cloth down its front.
  p.push(box(0, 0.8, 0.3, 1.78, 0.06, 0.62, C.TIMBER_L), box(0, 0.22, 0.6, 1.7, 0.58, 0.035, shade(a, 0.86)));
  for (const x of [-0.7, 0.7]) p.push(box(x, 0, 0.3, 0.07, 0.8, 0.46, T));
  return { parts: [...p, ...goods] };
}
const TOP = 0.86;
/** A shallow basket on the counter, heaped with `c`. */
const basket = (x: number, z: number, c: number, k = 1): Part[] => thing([cyl(x, TOP, z, 0.14 * k, 0.09, WICKER, 9, 1.25), blob(x, TOP + 0.05, z, 0.28 * k, 0.15, 0.28 * k, c)]);
/** A joint or a fish hung from the front rail by a hook. */
const hook = (x: number, h: number, w: number, c: number): Part[] => swinging([box(x, 1.71 - 0.12, 0.62, 0.015, 0.12, 0.015, C.IRON), blob(x, 1.59 - h, 0.62, w, h + 0.06, w * 0.7, c)], 1.71, h + 0.12, 0.02, 'x');

/** The stalls, in the order of STALLS (src/sim/market.ts). */
function stalls(): Model[] {
  const loaf = (x: number, y: number, z: number, ry = 0): Part[] => thing([{ ...blob(x, y, z, 0.27, 0.15, 0.17, 0xb87a3c), ry }]);
  return [
    pitch(GREEN, CREAM, [...basket(-0.64, 0.28, 0x6f9a3c), ...basket(-0.24, 0.34, 0xd97a2c), ...basket(0.18, 0.26, 0x8a3050), ...basket(0.6, 0.34, 0xc7c46a), ...thing([blob(-0.5, -0.05, -0.62, 0.4, 0.46, 0.36, SACK)]), ...crate(0.45, -0.6, 0.4)]),
    pitch(OCHRE, CREAM, [...[-0.66, -0.34, 0, 0.32, 0.66].flatMap((x, i) => loaf(x, TOP, 0.22 + (i % 2) * 0.16, i * 0.5)), ...loaf(-0.18, TOP + 0.07, 0.28), ...loaf(0.17, TOP + 0.02, 0.3, 0.6), ...thing([blob(-0.5, -0.05, -0.62, 0.44, 0.5, 0.4, 0xe4dcc8)]), ...barrel(0.45, -0.62, 0.52)]),
    pitch(RED, CREAM, [...hook(-0.6, 0.34, 0.2, 0x9c4436), ...hook(-0.2, 0.26, 0.17, 0x7a3a24), ...hook(0.22, 0.36, 0.21, 0xa8523e), ...hook(0.62, 0.24, 0.16, 0x7a3a24), box(0.3, TOP, 0.26, 0.5, 0.07, 0.36, C.LOG_END), blob(0.22, TOP + 0.06, 0.24, 0.24, 0.12, 0.18, 0x9c4436), blob(-0.4, TOP, 0.28, 0.34, 0.16, 0.24, 0xa8523e)]),
    pitch(BLUE, CREAM, [box(0, TOP, 0.3, 1.5, 0.05, 0.46, 0xb9ccd0), ...[-0.56, -0.28, 0, 0.28, 0.56].flatMap((x, i) => thing([{ ...blob(x, TOP + 0.04, 0.3, 0.13, 0.08, 0.36, i % 2 ? 0x8fa3ac : 0xa9b7b4), ry: 0.25 }])), ...barrel(-0.45, -0.62, 0.55), ...barrel(0.35, -0.62, 0.55)]),
    pitch(0xd9b24a, 0xf0ead8, [...basket(-0.62, 0.3, 0xe9d2b0), ...basket(-0.22, 0.32, 0xe9d2b0), ...thing([cyl(0.22, TOP, 0.28, 0.16, 0.13, 0xe2c04a, 12)]), ...thing([cyl(0.24, TOP + 0.13, 0.28, 0.13, 0.11, 0xe9cf74, 12)]), ...thing([cyl(0.64, TOP, 0.3, 0.1, 0.24, C.TIMBER_L, 9), cyl(0.64, TOP + 0.24, 0.3, 0.085, 0.01, 0xf4f0e4, 9)])]),
    pitch(PLUM, CREAM, [...[-0.5, 0.05].flatMap((x) => thing([log(x, TOP, 0.24, 0.17, 0.46, C.TIMBER_L, 0, 10), log(x - 0.13, TOP - 0.012, 0.24, 0.182, 0.05, C.IRON, 0, 10), log(x + 0.13, TOP - 0.012, 0.24, 0.182, 0.05, C.IRON, 0, 10)])), ...[0.5, 0.66, 0.8].flatMap((x, i) => thing([cyl(x, TOP, 0.2 + i * 0.12, 0.05, 0.13, C.TIMBER_L, 8)])), ...barrel(-0.4, -0.62, 0.62), ...barrel(0.25, -0.62, 0.62)]),
    pitch(BLUE, OCHRE, [...bolt(-0.5, TOP, 0.18, 0.5, 0.08, RED), ...bolt(-0.5, TOP, 0.42, 0.5, 0.08, GREEN), ...bolt(0.12, TOP, 0.18, 0.5, 0.08, PLUM), ...bolt(0.12, TOP, 0.42, 0.5, 0.08, BLUE), ...hung([box(0.66, 1.0, 0.62, 0.36, 0.71, 0.025, RED), box(0.66, 0.985, 0.62, 0.38, 0.08, 0.036, OCHRE)], 1.71, 0.72, 0.05)]),
    pitch(0x2f6d62, CREAM, [...[-0.6, -0.2, 0.22].flatMap((x, i) => swinging([box(x, 1.45, 0.62, 0.02, 0.26, 0.015, C.IRON), disc(x, 1.36, 0.62, i % 2 ? 0.12 : 0.15, 0.04, i % 2 ? 0xe39a5e : 0xc8703c, 12)], 1.71, 0.45, 0.02, 'x')), ...[[-0.55, 0.13, 0.2], [-0.15, 0.1, 0.14], [0.25, 0.14, 0.22], [0.64, 0.11, 0.16]].flatMap(([x, R, h]) => thing([cyl(x!, TOP, 0.3, R! * 0.82, h!, 0xc8703c, 10, 1.22), cyl(x!, TOP + h!, 0.3, R! * 0.88, 0.008, 0x4a2b1c, 10)]))]),
  ];
}
const [stall0, stall1, stall2, stall3, stall4, stall5, stall6, stall7] = stalls() as [Model, Model, Model, Model, Model, Model, Model, Model];

/** The trading post: a boarded warehouse on a stone foot with a loading door, a hoist and a deck, scales, and a yard of bales and barrels by the hitching rail. */
export function tradepost(): Model {
  const r = rng(227);
  const T = C.TIMBER;
  const L = shade(C.TIMBER_L, 1.06);
  const p: Part[] = [box(0, -0.02, 0, 5.8, 0.06, 5.8, shade(C.SOIL, 0.95))];
  for (let i = 0; i < 16; i++) p.push(box(-2.5 + (i % 8) * 0.7 + r() * 0.12, 0.03, 1.35 + Math.floor(i / 8) * 0.75 + r() * 0.2, 0.42 + r() * 0.2, 0.02, 0.4 + r() * 0.2, shade(C.WARM_D, 0.8 + r() * 0.3)));
  // The hall: ridge along x, 4.9 by 2.5 m.
  const W = 4.9;
  const D = 2.5;
  const cz = -1.42;
  const F = 0.5;
  const H = 2.75;
  const zf = D / 2;
  const q: Part[] = [...foot(r, W, D, F, C.WARM_D)];
  q.push(box(0, F, 0, W - 0.1, H - F, D - 0.1, shade(L, 0.7)));
  q.push(...planks(-W / 2 + 0.08, W / 2 - 0.08, F, H, zf - 0.05, L, 0.27), ...at(planks(-W / 2 + 0.08, W / 2 - 0.08, F, H, zf - 0.05, L, 0.27), 0, 0, Math.PI));
  for (const s of [-1, 1]) q.push(...at(planks(-zf + 0.08, zf - 0.08, F, H, W / 2 - 0.05, L, 0.27), 0, 0, (s * Math.PI) / 2));
  for (const x of [-W / 2 + 0.06, -0.8, 0.8, W / 2 - 0.06]) for (const s of [-1, 1]) q.push(box(x, F, s * (zf - 0.02), 0.18, H - F, 0.16, T));
  q.push(box(0, H - 0.12, zf - 0.01, W + 0.04, 0.16, 0.17, T), box(0, H - 0.12, -zf + 0.01, W + 0.04, 0.16, 0.17, T));
  // The office door on the left; the wide loading door in the middle stands open on the dark, bales within; a window on the right.
  q.push(...door(-1.74, F, zf + 0.01, T, C.WARM), ...hood(-1.74, F + 1.82, zf, 1.1, C.SLATE, T), ...win(1.62, 1.72, zf, { t: T, w: 0.74, h: 0.6, lights: 3, shut: C.SHUTTER }));
  q.push(box(0, F, zf + 0.015, 1.36, 1.72, 0.04, 0x241c16), box(0, F + 1.72, zf + 0.05, 1.6, 0.14, 0.12, T));
  for (const s of [-1, 1]) q.push(...at([box(s * 0.34, F + 0.02, 0, 0.66, 1.66, 0.06, C.DOOR), box(s * 0.34, F + 0.3, 0.035, 0.6, 0.07, 0.03, C.IRON), box(s * 0.34, F + 1.2, 0.035, 0.6, 0.07, 0.03, C.IRON)], s * 0.7, zf + 0.09));
  // The deck before it, with a ramp to the yard.
  q.push(box(0.35, F - 0.1, zf + 0.55, 3.0, 0.1, 1.0, C.TIMBER_L));
  for (let i = 1; i < 9; i++) q.push(box(-1.15 + i * 0.333, F - 0.06, zf + 0.55, 0.02, 0.065, 1.006, shade(C.TIMBER_L, 0.6)));
  for (const x of [-1.05, 0.35, 1.75]) q.push(box(x, 0, zf + 0.98, 0.13, F - 0.1, 0.13, T));
  // Tiles above, framed gables, and the hoist's beam under its own little gable over the loading door.
  q.push(...gabled(H, 0, W + 0.5, 1.5, D + 0.7, 6, C.TILE, T), ...gables(H + 0.01, 0, W + 0.36, 1.48, D + 0.56, L));
  for (const s of [-1, 1]) q.push(...at(gableFrame(H + 0.05, (W + 0.36) / 2 + 0.03, 1.14, 2.36, T), 0, 0, (s * Math.PI) / 2));
  const hz = zf + 0.1;
  q.push(box(0, H + 0.05, hz - 0.5, 1.3, 0.72, 1.0, L), box(0, H + 0.12, hz + 0.005, 0.72, 0.58, 0.04, 0x241c16));
  q.push(...at([...gabled(H + 0.74, 0, 1.5, 0.52, 1.56, 3, C.TILE, T), ...gables(H + 0.75, 0, 1.4, 0.5, 1.44, L)], 0, hz - 0.5, Math.PI / 2));
  q.push(box(0, H + 0.72, hz + 0.34, 0.12, 0.13, 0.96, T), cyl(0, H + 0.6, hz + 0.68, 0.07, 0.13, C.IRON, 8));
  q.push(...swinging([box(0, 1.52, hz + 0.68, 0.025, H - 0.92, 0.025, C.ROPE), box(0, 1.1, hz + 0.68, 0.46, 0.44, 0.4, SACK), box(0, 1.094, hz + 0.68, 0.06, 0.457, 0.41, C.ROPE)], H + 0.6, 2.2, 0.05, 'x'));
  p.push(...at(q, 0, cz));
  // The great scales in the yard: a post, a beam, two pans on chains.
  const sx = -1.75;
  const sz = 1.55;
  p.push(box(sx, 0.03, sz, 0.6, 0.12, 0.5, C.STONE), box(sx, 0.15, sz, 0.13, 1.72, 0.13, T), box(sx, 1.8, sz, 1.5, 0.09, 0.09, T), blob(sx, 1.87, sz, 0.18, 0.18, 0.18, C.GOLD, 1));
  for (const s of [-1, 1]) p.push(...swinging([...[-0.17, 0.17].map((d) => box(sx + s * 0.66 + d, 0.86, sz, 0.018, 0.94, 0.018, C.IRON)), box(sx + s * 0.66, 0.8, sz, 0.48, 0.06, 0.44, C.TIMBER_L), blob(sx + s * 0.66, 0.85, sz, 0.32, s < 0 ? 0.26 : 0.2, 0.3, s < 0 ? SACK : 0x8d9298)], 1.8, 1.0, 0.03, 'x'));
  // Bales, crates and barrels on the right, and the rail where horses are tied.
  p.push(...crate(2.3, 0.78, 0.62, 0.1), ...crate(2.32, 0.8, 0.46, 0.5, 0.62), ...barrel(2.4, 0.18, 0.66), ...barrel(2.4, 1.5, 0.66));
  p.push(...thing([box(1.72, 0.03, 1.62, 0.62, 0.36, 0.46, BLUE), box(1.72, 0.03, 1.62, 0.07, 0.37, 0.47, C.ROPE)]), ...thing([box(1.74, 0.4, 1.62, 0.54, 0.3, 0.42, RED), box(1.74, 0.4, 1.62, 0.06, 0.31, 0.43, C.ROPE)]));
  for (const x of [0.0, 0.95, 1.9]) p.push(box(x, 0, 2.6, 0.12, 1.0, 0.12, T));
  p.push(log(0.95, 0.86, 2.6, 0.055, 1.98, C.TIMBER_L, 0, 7));
  // The sign: the town's arms on a tall post, with a pennant to see it by.
  p.push(cyl(-2.62, 0.03, 2.6, 0.18, 0.2, C.STONE_D, 8), cyl(-2.62, 0.2, 2.6, 0.065, 3.7, T, 7), blob(-2.62, 3.86, 2.6, 0.17, 0.17, 0.17, C.GOLD, 1), ...flag(-2.56, 3.22, 2.6, 0.95, 0.62), ...at(crest(0, 2.2, 0.075, 0.42), -2.62, 2.6));
  return { parts: litPanes(p), lights: [[-1.0, 1.9, cz + zf + 0.4], [-2.4, 1.6, 2.5]], fx: [] };
}

export const tradeModels = { weaver: weaver(), market: market(), tradepost: tradepost(), stall0, stall1, stall2, stall3, stall4, stall5, stall6, stall7 } satisfies Record<string, Model>;
