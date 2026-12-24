// 9d: the rough frontier huts, all on 2x2 tiles with the door toward +z: the hunter's log hut, the
// fisher's plank hut on posts with its jetty out over the water (-z at turn 0, as `jettyDir` in
// sim/wildlife.ts), and the squat stone smokehouse. Each has a clear spot to put a catch down (9n).

import { CATCH_SPOT as SPOTS } from '../../sim/config.ts';
import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, cyl, log, rng, roof, shade, thing } from './kit.ts';
import { ashlar, centred, quoins } from './masonry.ts';
import { hung, litPanes, swinging } from './moving.ts';
import { rod } from './timber.ts';
import { planks } from './worksites.ts';

const BARK = 0x6f5138;
const BONE = 0xd9cdb0;
const HIDE = 0xa9764a;
const MEAT = 0x9c4436;
const SMOKED = 0x7a3a24;
const FISH = 0x9fb0b4;
const NET = 0xa8966c;
const DARK = 0x2a2420;
const MOSS = 0x6f7d45;

/** Where a catch goes down, in the model's own metres (x, height over its base, z). */
export const CATCH_SPOT = { ...SPOTS, smokehouse: [1.3, 0.62, 1.32] } as const satisfies Record<string, readonly [number, number, number]>;

/** The fishing hut's deck: its height over the base, how far out the jetty runs, and its floors as x0, x1, z0, z1. */
export const DECK = { y: 0.42, end: -6.05, floors: [[-1.95, 1.95, -1.95, 1.85], [-0.7, 1.95, -3.1, -1.95], [-0.7, 0.7, -6.05, -3.1]] as const } as const;
/** The fisher's way over it, from the bank to where he stands (`jettyEnd`). */
export const DECK_WAY = [[0.8, 2.5], [0.8, 1.4], [0.8, -2.2], [0, -3.2], [0, -5.4]] as const;

/** Rows of split shakes on a slope that falls toward +z, from (yTop, zTop) down to (yLow, zLow): each its own width and shade, the eave ragged. */
export function shakes(r: () => number, x0: number, x1: number, [yTop, zTop]: readonly [number, number], [yLow, zLow]: readonly [number, number], n: number, c: number, wide = 0.3): Part[] {
  const p: Part[] = [];
  const [run, rise] = [zLow - zTop, yTop - yLow];
  const a = Math.atan2(rise, run), len = Math.hypot(run, rise) / n;
  for (let i = 0; i < n; i++) {
    const m = Math.max(2, Math.round((x1 - x0) / wide)), odd = (i % 2) * 0.03, cuts = [x0 + odd];
    for (let k = 1; k < m; k++) cuts.push(x0 + Math.round(((k + (r() - 0.5) * 0.5) * (x1 - x0)) / m / 0.06) * 0.06 + odd);
    cuts.push(x1 - 0.02 - odd);
    for (let k = 0; k < m; k++) {
      // Each lies on the row below, so its butt end stands proud and throws a line of shadow.
      const l = len * 1.3 + (r() - 0.3) * 0.07, f = (n - i) * len - len * 0.4 + (i ? 0 : 0.03) + (r() - 0.5) * 0.03, o = 0.05 + r() * 0.014;
      const w = cuts[k + 1]! - cuts[k]! - 0.016;
      p.push({ ...centred({ s: 'box', x: (cuts[k]! + cuts[k + 1]!) / 2, z: zTop + f * Math.cos(a) + o * Math.sin(a), w, h: 0.042, d: l, c: shade(c, 0.76 + r() * 0.42), rx: a - 0.07 }, yTop - f * Math.sin(a) + o * Math.cos(a)), ...(r() < 0.1 ? { gone: 0.2 + r() * 0.25 } : {}) });
    }
  }
  return p;
}

/** A rough roof, ridge along x, from the eaves at y: shakes over a dark core that stops short of them, a log for a ridge, poles crossed at the gables. */
export function shakeRoof(seed: number, y: number, w: number, h: number, d: number, n: number, c: number, over: number, horns = 0.24): Part[] {
  const r = rng(seed), p: Part[] = [roof(0, y - 0.03, 0, w - over * 2, h, d - 0.06, shade(c, 0.5))];
  const side = (): Part[] => shakes(r, -w / 2, w / 2, [y + h, 0], [y, d / 2], n, c);
  p.push(...side(), ...at(side(), 0, 0, Math.PI));
  p.push(log(0, y + h + 0.0, 0, 0.075, w - 0.08, shade(C.TIMBER_L, 1.05), 0, 7));
  const a = Math.atan2(h, d / 2);
  for (const sx of [-1, 1]) for (const s of [-1, 1]) {
    const [zz, k] = [s * (d / 2 + 0.06), sx * (w / 2 + (s > 0 ? 0.045 : -0.02))];
    p.push(rod([k, y - 0.03, zz], [k, y + h + 0.06 + horns * Math.sin(a), -s * horns * Math.cos(a)], 0.045, shade(C.TIMBER_L, s > 0 ? 0.92 : 1.08), 6));
  }
  return p;
}

/** Upright boards closing both gables of a roof whose ridge runs along x: `w` apart, `d` wide at the foot. */
export function gableBoards(seed: number, y: number, w: number, h: number, d: number, c: number, step = 0.21): Part[] {
  const r = rng(seed), p: Part[] = [], n = Math.round(d / step);
  for (const sx of [-1, 1]) for (let i = 0; i < n; i++) {
    const z = -d / 2 + ((i + 0.5) * d) / n, top = h * (1 - (Math.abs(z) + d / n / 2) / (d / 2));
    if (top > 0.05) p.push(box(sx * (w / 2 + 0.03), y, z, 0.05 + (i % 2) * 0.012, top - 0.05, d / n - 0.016, shade(c, 0.82 + r() * 0.34)));
  }
  return p;
}

/** Round billets stacked along x, their cut ends toward +z. */
function billets(seed: number, x: number, z: number, n: number, rows: number, rad = 0.095, len = 0.5): Part[] {
  const r = rng(seed), p: Part[] = [];
  for (let k = 0; k < rows; k++) for (let i = 0; i < n - k; i++) {
    const [bx, by, l] = [x + (i - (n - 1 - k) / 2) * rad * 2.02, k * rad * 1.76, len * (0.9 + r() * 0.2)];
    p.push(log(bx, by, z, rad, l, shade(BARK, 0.8 + r() * 0.35), Math.PI / 2, 7), log(bx, by + rad * 0.17, z, rad * 0.83, l + 0.02, shade(C.LOG_END, 0.88 + r() * 0.2), Math.PI / 2, 7));
  }
  return p;
}

/** A lantern hanging from (x, y, z): a hook, an iron cap and foot, and the light between them. */
export const lantern = (x: number, y: number, z: number): Part[] => [box(x, y - 0.12, z, 0.02, 0.13, 0.02, C.IRON), cone(x, y - 0.2, z, 0.1, 0.09, C.IRON, 6), box(x, y - 0.36, z, 0.1, 0.17, 0.1, C.LAMP), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(x + a * 0.055, y - 0.37, z + b * 0.055, 0.018, 0.19, 0.018, C.IRON))), box(x, y - 0.4, z, 0.15, 0.04, 0.15, C.IRON)];

/** A log wall along x at depth z, from height y0: `n` logs of radius r, each a little its own shade. */
export function logs(r: () => number, len: number, y0: number, z: number, n: number, rad: number, gap?: readonly [number, number, number]): Part[] {
  const p: Part[] = [];
  for (let i = 0; i < n; i++) {
    const y = y0 + i * rad * 1.86;
    const c = shade(BARK, 0.86 + r() * 0.3);
    const runs = gap && y < gap[2] ? [[-len / 2, gap[0]], [gap[1], len / 2]] : [[-len / 2, len / 2]];
    for (const [a, b] of runs as [number, number][]) {
      p.push(log((a + b) / 2, y, z, rad, b - a, c, 0, 7));
      for (const [x, s] of [[a, -1], [b, 1]] as const) if (Math.abs(x) > len / 2 - 0.01) p.push(log(x + s * 0.006, y + rad * 0.2, z, rad * 0.8, 0.03, C.LOG_END, 0, 7));
    }
  }
  return p;
}

/** A pair of antlers on a skull plate, facing +z: their root at (x, y). */
function antlers(x: number, y: number, z: number, k = 1): Part[] {
  const p: Part[] = [box(x, y - 0.1 * k, z, 0.22 * k, 0.3 * k, 0.07, 0x9a7a50), blob(x, y - 0.06 * k, z + 0.06, 0.13 * k, 0.17 * k, 0.12, BONE)];
  for (const s of [-1, 1]) {
    const pt = (u: number, v: number, w: number): [number, number, number] => [x + s * u * k, y + v * k, z + 0.06 + w * k];
    const beam = [pt(0.04, 0.04, 0), pt(0.26, 0.16, 0.08), pt(0.42, 0.42, 0.1), pt(0.36, 0.7, 0.06)];
    for (let i = 0; i < 3; i++) p.push(rod(beam[i]!, beam[i + 1]!, (0.034 - i * 0.006) * k, shade(BONE, 1 - i * 0.04), 5));
    p.push(rod(pt(0.2, 0.13, 0.06), pt(0.24, 0.38, 0.16), 0.02 * k, BONE, 4), rod(pt(0.36, 0.31, 0.1), pt(0.24, 0.58, 0.14), 0.02 * k, BONE, 4), rod(pt(0.42, 0.42, 0.1), pt(0.6, 0.62, 0.12), 0.02 * k, BONE, 4));
  }
  return p;
}

/** The hunting hut: a low log hut with its gable to the street, antlers over the door, a hide on its frame, game on the rail. */
export function hunter(): Model {
  const r = rng(71);
  const T = C.TIMBER;
  const [W, D, R, N] = [2.2, 2.3, 0.12, 8];
  const H = 0.12 + N * R * 1.86;
  const b: Part[] = [box(0, 0, 0, W - 0.04, 0.16, D - 0.04, C.ROCK_D)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.push(blob(sx * (W / 2 - 0.02), -0.12, sz * (D / 2 - 0.02), 0.52, 0.36, 0.5, C.ROCK, 1));
  // A dark core behind logs that cross at the corners, one wall's half a log above the other's.
  b.push(box(0, 0.12, 0, W - 0.14, H - 0.12, D - 0.14, DARK));
  b.push(...logs(r, W + 0.44, 0.12, D / 2 - 0.1, N, R, [-0.46, 0.46, 1.42]), ...logs(r, W + 0.44, 0.12, -D / 2 + 0.1, N, R));
  for (const s of [-1, 1]) b.push(...at(logs(r, D + 0.44, 0.12 + R * 0.93, 0, N - 1, R), s * (W / 2 - 0.1), 0, Math.PI / 2));
  const fz = D / 2;
  b.push({ ...box(0, 0.14, fz - 0.1, 0.76, 1.24, 0.12, C.DOOR), door: true }, ...[0.34, 0.98].map((y) => box(0, y, fz - 0.03, 0.7, 0.07, 0.025, T)), box(0.25, 0.7, fz - 0.03, 0.05, 0.12, 0.05, BONE));
  for (const s of [-1, 1]) b.push(box(s * 0.44, 0.1, fz - 0.07, 0.12, 1.4, 0.26, T));
  b.push(box(0, 1.44, fz - 0.06, 1.14, 0.14, 0.28, T), box(0, 0, fz + 0.2, 0.86, 0.12, 0.36, C.ROCK));
  // A small window beside the door.
  b.push(box(0.79, 0.86, fz + 0.03, 0.36, 0.36, 0.06, C.WINDOW), box(0.79, 0.78, fz + 0.04, 0.5, 0.08, 0.12, T), box(0.79, 1.21, fz + 0.04, 0.5, 0.08, 0.1, T), ...[-1, 1].map((s) => box(0.79 + s * 0.21, 0.84, fz + 0.04, 0.07, 0.4, 0.09, T)), box(0.79, 0.86, fz + 0.055, 0.03, 0.36, 0.04, T));
  // The roof, ridge along z: split shakes gone green on the weather side, a fieldstone chimney through it.
  const [RW, RH, RD] = [D + 0.75, 1.3, W + 0.95];
  b.push(...at([...shakeRoof(711, H - 0.06, RW, RH, RD, 5, 0x7a6c4c, 0.36), ...gableBoards(712, H - 0.04, RW - 0.72, RH, RD - 0.2, C.TIMBER_L)], 0, 0, Math.PI / 2));
  const up = (x: number, o: number): number => H - 0.06 + RH * (1 - Math.abs(x) / (RD / 2)) + o;
  for (const [x, z, k] of [[-0.95, -0.55, 1], [-1.25, 0.5, 0.85], [-0.6, 0.72, 0.7], [-0.5, -1.0, 0.6], [-1.3, -0.1, 0.7], [1.2, 0.75, 0.6]] as const) b.push(centred({ s: 'ico', x, z, w: 0.56 * k, h: 0.13, d: 0.7 * k, c: shade(MOSS, 0.86 + k * 0.2), n: 1, rz: -Math.sign(x) * Math.atan2(RH, RD / 2) }, up(x, 0.1)));
  const [cx, cz] = [0.62, -0.62], stone = rng(713);
  b.push(box(cx, H + 0.2, cz, 0.44, 1.32, 0.44, C.ROCK_D));
  for (let k = 0; k < 6; k++) for (const [i, [u, v, w, d]] of ([[0.13, 0.235, 0.2, 0.07], [-0.1, 0.235, 0.22, 0.07], [0.235, 0.1, 0.07, 0.22], [0.235, -0.13, 0.07, 0.2], [-0.12, -0.235, 0.24, 0.07], [-0.235, 0.02, 0.07, 0.3]] as const).entries()) if (k > 2 || u > 0) b.push(box(cx + u * (k % 2 && i < 2 ? -1 : 1), H + 0.24 + k * 0.205, cz + v, w, 0.175, d, shade(C.ROCK, 0.84 + stone() * 0.34)));
  b.push(box(cx, H + 1.5, cz, 0.6, 0.09, 0.6, C.ROCK), box(cx, H + 1.59, cz, 0.3, 0.05, 0.3, DARK));
  // Antlers on the collar between the gable's crossed poles, clear of the roof.
  b.push(box(0, H + 0.3, RW / 2 + 0.02, 2.3, 0.12, 0.14, T), ...antlers(0, H + 0.42, RW / 2 + 0.13, 1.25));
  const p = at(b, -0.62, -0.5);
  // The hide, laced into a frame of poles that leans by the wall.
  const hide: Part[] = [];
  const [fw, fh] = [0.62, 1.5];
  const lean = (x: number, y: number, o = 0): [number, number, number] => [x, y, 0.02 - y * 0.15 + o];
  for (const s of [-1, 1]) hide.push(rod([s * fw, 0, 0], [s * fw * 0.94, fh + 0.2, -0.25], 0.042, T, 6));
  for (const y of [0.22, fh]) hide.push(rod(lean(-fw - 0.14, y), lean(fw + 0.14, y), 0.038, shade(T, 1.25), 6));
  const skin = (x: number, y: number, w: number, h: number, c: number, o = 0): Part => centred({ s: 'ico', x, z: 0.02 - y * 0.15 + o, w, h, d: 0.06, c, n: 1, rx: -0.149 }, y);
  hide.push(skin(0, 0.86, 0.8, 1.06, HIDE), skin(0, 0.86, 0.4, 0.8, shade(HIDE, 0.76), 0.018), skin(0, 1.32, 0.26, 0.26, shade(HIDE, 1.1), 0.004));
  for (const [x, y, u, v] of [[-0.26, 1.2, -0.42, 1.34], [0.26, 1.2, 0.42, 1.34], [-0.26, 0.54, -0.42, 0.42], [0.26, 0.54, 0.42, 0.42]] as const) hide.push(rod(lean(x, y), lean(u, v), 0.062, shade(HIDE, 0.92), 6), rod(lean(u, v), lean(Math.sign(u) * 0.6, v + (v > 1 ? 0.1 : -0.06)), 0.011, C.ROPE, 3));
  for (const [x, y, u, v] of [[-0.38, 0.86, -0.6, 0.9], [0.38, 0.86, 0.6, 0.9], [0, 1.42, 0, 1.5], [-0.14, 0.38, -0.2, 0.24], [0.14, 0.38, 0.2, 0.24]] as const) hide.push(rod(lean(x, y), lean(u, v), 0.011, C.ROPE, 3));
  p.push(...at(hide, 1.34, -0.35, Math.PI / 2 - 0.12));
  // The porch: a lean-to on two trunks, whose beam is the hanging rail: a haunch, hares and a bird to one side of the door.
  const [px0, px1, pz] = [-1.78, 0.42, 1.5];
  for (const x of [px0, px1]) p.push(cyl(x, 0, pz, 0.075, 1.6, shade(BARK, 1.05), 7), blob(x, -0.1, pz, 0.3, 0.22, 0.3, C.ROCK, 1), rod([x, 1.22, pz], [x + (x < 0 ? 0.36 : -0.36), 1.62, pz], 0.036, T, 5));
  p.push(rod([px0 - 0.16, 1.64, pz], [px1 + 0.16, 1.64, pz], 0.06, shade(BARK, 1.15), 7));
  for (const x of [-1.6, -0.68, 0.24]) p.push(rod([x, 1.92, 0.66], [x, 1.62, 1.76], 0.035, T, 5));
  p.push(...shakes(rng(714), px0 - 0.14, px1 + 0.14, [1.93, 0.77], [1.67, 1.82], 3, 0x7a6c4c));
  const game = (x: number, parts: Part[]): Part[] => swinging([box(x, 1.1, pz, 0.025, 0.52, 0.025, C.ROPE), ...parts], 1.6, 0.8, 0.035, 'x');
  p.push(...game(-1.52, [blob(-1.52, 0.72, pz, 0.27, 0.62, 0.24, MEAT, 1), blob(-1.51, 0.7, pz + 0.04, 0.2, 0.3, 0.2, 0xd9b9a0, 1), box(-1.52, 1.26, pz, 0.05, 0.1, 0.05, BONE)]));
  p.push(...game(-1.2, [blob(-1.2, 0.86, pz, 0.14, 0.46, 0.14, 0x9a8264, 1), blob(-1.2, 0.75, pz + 0.02, 0.11, 0.17, 0.12, 0xa68f70), ...[-1, 1].map((s) => cone(-1.2 + s * 0.028, 0.62, pz + 0.01, 0.024, 0.18, 0xb49c7c, 4))]));
  p.push(...game(0.16, [blob(0.16, 0.95, pz, 0.17, 0.38, 0.17, 0x5a6a4c, 1), blob(0.16, 0.86, pz + 0.01, 0.09, 0.13, 0.1, 0x2f5a48), box(0.16, 0.85, pz + 0.06, 0.02, 0.02, 0.06, C.GOLD)]));
  p.push(...lantern(-0.2, 1.6, pz));
  // Wood for the fire, stacked behind the hide.
  p.push(...thing(billets(715, 1.42, -1.56, 5, 4)));
  // A split-log bench, clear for what he brings home, and the chopping block.
  const [bx, by, bz] = CATCH_SPOT.hunter;
  p.push(...thing([box(bx, by - 0.12, bz, 1.0, 0.12, 0.56, C.TIMBER_L), ...[-1, 1].flatMap((s) => [-1, 1].map((k) => rod([bx + s * 0.42, 0, bz + k * 0.24], [bx + s * 0.34, by - 0.1, bz + k * 0.16], 0.04, T, 5)))]));
  p.push(...thing([cyl(1.66, 0, 0.72, 0.21, 0.4, C.LOG, 8), cyl(1.66, 0.4, 0.72, 0.18, 0.02, C.LOG_END, 8), centred({ s: 'box', x: 1.66, z: 0.72, w: 0.05, h: 0.26, d: 0.03, c: 0xb9bdc0, rx: 0.12 }, 0.54), box(1.66, 0.66, 0.735, 0.045, 0.13, 0.04, T)]));
  return { parts: litPanes(p), lights: [[-0.2, 1.35, 1.55]] };
}

/** A fish hung by its tail, its length along y down from `y`. */
const dried = (x: number, y: number, z: number, k: number, c: number): Part[] => swinging([blob(x, y - 0.42 * k, z, 0.075, 0.36 * k, 0.13 * k, c), cone(x, y - 0.1 * k, z, 0.06 * k, 0.1 * k, shade(c, 0.8), 4)], y, 0.4, 0.03, 'x');

/** The fishing hut: planks on posts at the water's edge, nets on the wall, a rack of fish, and a jetty. */
export function fisher(): Model {
  const r = rng(83);
  const T = C.TIMBER;
  const WOOD = 0x8a7257;
  const Y = DECK.y;
  const p: Part[] = [];
  // The decks: boards across the way you walk, on beams, on posts that go down past the bed.
  for (const [k, [x0, x1, z0, z1]] of DECK.floors.entries()) {
    const n = Math.round((z1 - z0) / 0.27);
    for (let i = 0; i < n; i++) p.push(box((x0 + x1) / 2 + (r() - 0.5) * 0.05, Y - 0.07 - (i % 2) * 0.004, z0 + ((i + 0.5) * (z1 - z0)) / n, x1 - x0, 0.07, (z1 - z0) / n - 0.025, shade(WOOD, 0.84 + r() * 0.3)));
    for (const x of k === 0 ? [-1.7, 0, 1.7] : [x0 + 0.17, x1 - 0.17]) p.push(box(x, Y - 0.215 - k * 0.003, (z0 + z1) / 2, 0.13, 0.14, z1 - z0 - 0.02, T));
  }
  const post = (x: number, z: number, top: number): Part[] => [cyl(x, -3.2, z, 0.085, 3.2 + top, shade(T, 0.95 + r() * 0.25), 7)];
  for (const x of [-1.82, 0, 1.82]) for (const z of [-1.8, 0, 1.7]) p.push(...post(x, z, Y - 0.08));
  p.push(...post(1.86, -3.02, 1.02), ...post(1.86, -2.0, 1.02));
  for (const z of [-3.02, -4.4, -5.9]) for (const s of [-1, 1]) p.push(...post(s * 0.78, z, z === -4.4 ? Y + 0.16 : 1.02));
  for (const s of [-1, 1]) p.push(cyl(s * 0.78, 0.9, -5.9, 0.105, 0.06, C.ROPE, 7), cyl(s * 0.78, Y + 0.06, -4.4, 0.105, 0.05, C.ROPE, 7));
  // Two steps up from the bank.
  p.push(box(0.8, 0.2, 1.97, 1.1, 0.06, 0.26, shade(WOOD, 0.92)), box(0.8, 0.02, 2.22, 1.1, 0.06, 0.26, shade(WOOD, 0.84)), ...[-1, 1].flatMap((s) => [box(0.8 + s * 0.47, -0.2, 1.97, 0.08, 0.41, 0.2, T), box(0.8 + s * 0.47, -0.2, 2.22, 0.08, 0.23, 0.2, T)]));
  // The hut.
  const [W, D, H] = [1.95, 2.5, 1.85];
  const [hx, hz] = [-0.86, -0.42];
  const L = 0x8d7a62;
  const q: Part[] = [box(0, 0, 0, W - 0.06, H, D - 0.06, shade(L, 0.6))];
  q.push(...planks(-W / 2, -0.4, 0, H, D / 2, L), ...planks(0.4, W / 2, 0, H, D / 2, L), box(0, 1.45, D / 2 - 0.004, 0.82, H - 1.45 - 0.06, 0.06, L));
  q.push(...at(planks(-W / 2, W / 2, 0, H, D / 2, shade(L, 0.94)), 0, 0, Math.PI), ...at(planks(-D / 2, D / 2, 0, H, W / 2, L), 0, 0, Math.PI / 2), ...at(planks(-D / 2, D / 2, 0, H, W / 2, shade(L, 0.92)), 0, 0, -Math.PI / 2));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.push(box(sx * W / 2, 0, sz * D / 2, 0.14, H, 0.14, T));
  q.push({ ...box(0, 0.02, D / 2 + 0.01, 0.74, 1.36, 0.08, 0x54707a), door: true }, ...[0.28, 1.0].map((y) => box(0, y, D / 2 + 0.06, 0.68, 0.07, 0.025, T)), box(0.24, 0.66, D / 2 + 0.06, 0.05, 0.1, 0.05, C.IRON));
  for (const s of [-1, 1]) q.push(box(s * 0.42, 0, D / 2 + 0.03, 0.1, 1.42, 0.12, T));
  q.push(box(0, 1.4, D / 2 + 0.035, 1.02, 0.11, 0.13, T));
  // A shuttered window to the water.
  q.push(...at([box(0, 1.02, D / 2 + 0.05, 0.42, 0.42, 0.03, C.WINDOW), box(0, 0.95, D / 2 + 0.06, 0.56, 0.07, 0.09, T), box(0, 1.44, D / 2 + 0.06, 0.56, 0.07, 0.08, T), ...[-1, 1].map((s) => box(s * 0.36, 1.0, D / 2 + 0.06, 0.24, 0.46, 0.04, 0x54707a))], 0, 0, Math.PI));
  // A steep roof of silvered shakes, boards in the gables, a stovepipe with its hat.
  const [RW, RH, RD] = [D + 0.6, 1.25, W + 0.66];
  q.push(...at([...shakeRoof(831, H - 0.06, RW, RH, RD, 5, 0x9a9384, 0.3), ...gableBoards(832, H - 0.04, RW - 0.6, RH, RD - 0.2, shade(L, 1.1), 0.19)], 0, 0, Math.PI / 2));
  q.push(cyl(0.5, H + 0.3, -0.62, 0.085, 1.22, 0x3f4144, 8), cyl(0.5, H + 0.62, -0.62, 0.13, 0.05, C.IRON, 8), ...[-1, 1].map((s) => box(0.5 + s * 0.07, H + 1.5, -0.62, 0.015, 0.12, 0.015, C.IRON)), cone(0.5, H + 1.6, -0.62, 0.17, 0.12, 0x3f4144, 8));
  // The sign over the porch: a fish cut from a board.
  const sz = RW / 2 + 0.05, sy = H + 0.44;
  q.push(box(0, H + 0.3, sz - 0.03, 1.94, 0.1, 0.14, T), blob(0.04, sy - 0.01, sz + 0.03, 0.62, 0.26, 0.09, 0xd8cfb4, 1), box(0.2, sy + 0.15, sz + 0.075, 0.035, 0.035, 0.02, DARK), rod([-0.2, sy + 0.12, sz + 0.03], [-0.38, sy + 0.27, sz + 0.03], 0.038, 0xc4b896, 4), rod([-0.2, sy + 0.12, sz + 0.03], [-0.38, sy, sz + 0.03], 0.038, 0xc4b896, 4));
  // The porch over the door, on two crooked posts.
  for (const x of [-0.94, 0.9]) q.push(rod([x, 0, 1.98], [x * 0.97, 1.6, 2.02], 0.055, shade(T, 1.2), 6));
  q.push(rod([-1.12, 1.6, 2.02], [1.08, 1.6, 2.02], 0.048, T, 6), ...shakes(rng(833), -1.1, 1.06, [1.9, D / 2 + 0.05], [1.64, 2.26], 3, 0x9a9384));
  q.push(...lantern(0.62, 1.56, 2.02));
  // Oars stood by the corner.
  for (const [x, o] of [[0.66, 0], [0.8, 0.05]] as const) q.push(rod([x, 0, D / 2 + 0.3], [x + 0.05, 1.7, D / 2 + 0.13 + o * 0.4], 0.024, 0xb08d5c, 5), centred({ s: 'box', x: x + 0.045, z: D / 2 + 0.165 + o * 0.4, w: 0.13, h: 0.44, d: 0.03, c: 0xb5482f, rx: -0.1 }, 1.4));
  p.push(...at(q.map((o) => ({ ...o, y: o.y + Y })), hx, hz));
  const wall = hx + W / 2 + 0.075;
  const net: Part[] = [];
  for (let i = 0; i < 6; i++) net.push(box(wall, Y + 0.62, hz - 0.95 + i * 0.26, 0.016, 0.9, 0.02, NET));
  for (let i = 0; i < 5; i++) net.push(box(wall + 0.004, Y + 0.68 + i * 0.19, hz - 0.3, 0.016, 0.018, 1.34, shade(NET, 0.9)));
  p.push(...hung(net, Y + 1.52, 0.9, 0.02), box(wall, Y + 1.52, hz - 0.3, 0.05, 0.05, 1.6, T));
  for (let i = 0; i < 5; i++) p.push(blob(wall + 0.01, Y + 0.56, hz - 0.86 + i * 0.28, 0.11, 0.11, 0.11, i % 2 ? 0xb5482f : 0xd8cfb4));
  // The fish rack along the outer edge of the deck.
  for (const z of [-1.5, 1.2]) p.push(rod([1.56, Y, z], [1.72, Y + 1.44, z], 0.035, T, 5), rod([1.88, Y, z], [1.72, Y + 1.44, z], 0.035, T, 5));
  for (const [y, n] of [[1.42, 9], [0.86, 8]] as const) {
    p.push(rod([1.72, Y + y, -1.68], [1.72, Y + y, 1.38], 0.026, C.TIMBER_L, 5));
    for (let i = 0; i < n; i++) p.push(...dried(1.72, Y + y - 0.02, -1.3 + (i * 2.32) / (n - 1), 0.8 + r() * 0.24, shade(i % 3 ? FISH : 0xb09a78, 0.9 + r() * 0.2)));
  }
  // A net drying between the landing's posts, a creel and a coil of rope out of the way.
  p.push(rod([1.86, 0.98, -3.02], [1.86, 0.98, -2.0], 0.025, C.ROPE, 4));
  for (let i = 0; i < 4; i++) p.push(box(1.86, Y + 0.04, -2.84 + i * 0.22, 0.016, 0.52, 0.018, NET));
  for (let i = 0; i < 3; i++) p.push(box(1.863, Y + 0.1 + i * 0.16, -2.51, 0.016, 0.018, 0.86, shade(NET, 0.9)));
  p.push(...thing([cyl(-0.42, Y, -3.35, 0.16, 0.26, 0x9b7440, 9, 1.18), cyl(-0.42, Y + 0.25, -3.35, 0.2, 0.03, 0x7d5a30, 9), ...[0, 1, 2, 3].map((i) => ({ ...blob(-0.42 + (i - 1.5) * 0.06, Y + 0.24, -3.35 + (i % 2 ? 0.05 : -0.04), 0.07, 0.09, 0.26, shade(FISH, 0.85 + i * 0.1)), ry: i * 0.5 }))]));
  p.push(...thing([cyl(1.32, Y, -2.82, 0.2, 0.07, C.ROPE, 9), cyl(1.32, Y + 0.07, -2.82, 0.16, 0.06, shade(C.ROPE, 0.86), 9)]));
  // Eel traps and a basket of the day's catch on the landing.
  for (const [x, z, k] of [[0.95, -2.86, 1], [1.62, -2.42, 0.85]] as const) p.push(...thing([{ ...cyl(x, Y, z, 0.17 * k, 0.46 * k, 0x9b7440, 9), t: 0.55 }, ...[0.1, 0.24, 0.37].map((y, i) => cyl(x, Y + y * k, z, (0.172 - i * 0.022) * k, 0.03, 0x6f4f28, 9))]));
  // A light at the jetty's end.
  p.push(rod([-0.78, 0.95, -5.9], [-0.8, 2.05, -5.92], 0.05, T, 6), rod([-0.8, 2.0, -5.92], [-0.32, 2.06, -5.92], 0.03, T, 5), rod([-0.8, 1.72, -5.92], [-0.52, 2.02, -5.92], 0.022, T, 4), ...lantern(-0.38, 2.04, -5.92));
  return { parts: litPanes(p), lights: [[-0.24, 1.75, 1.6], [-0.38, 1.8, -5.9]] };
}

/** `great` (9g, 11e): a tall smoke tower of louvres along the ridge, a gilt fish over it. */
/** The smokehouse: squat stone under a shingled roof, smoke seeping from the louvre along its ridge while it works. */
export function smokehouse(great = false): Model {
  const T = C.TIMBER;
  const [W, D, H] = [2.5, 2.2, 1.55];
  const b: Part[] = [box(0, 0, 0, W + 0.2, 0.24, D + 0.2, C.WARM_D), box(0, 0.2, 0, W, H - 0.2, D, C.WARM)];
  const hole = [-0.62, 0.62, 0, 1.5] as const;
  b.push(...ashlar(91, -W / 2 + 0.1, W / 2 - 0.1, 0.24, H, D / 2, [hole], 0.86, 0.3, C.WARM), ...at(ashlar(92, -W / 2 + 0.1, W / 2 - 0.1, 0.24, H, D / 2, [], 0.86, 0.3, C.WARM), 0, 0, Math.PI));
  for (const s of [-1, 1]) b.push(...at(ashlar(93 + s, -D / 2 + 0.1, D / 2 - 0.1, 0.24, H, W / 2, [], 0.86, 0.3, C.WARM), 0, 0, (s * Math.PI) / 2));
  b.push(...quoins(W, D, 0.24, H, C.STONE_L, 0.4));
  // A low, heavy door, sooty round its edges.
  const fz = D / 2;
  b.push(box(0, 0.24, fz + 0.01, 1.0, 1.16, 0.05, 0x3a322c), { ...box(0, 0.24, fz + 0.04, 0.76, 1.08, 0.1, C.DOOR), door: true }, ...[0.4, 1.02].map((y) => box(-0.03, y, fz + 0.095, 0.66, 0.07, 0.02, C.IRON)), box(0.26, 0.74, fz + 0.1, 0.06, 0.1, 0.03, C.IRON));
  for (const s of [-1, 1]) b.push(box(s * 0.46, 0.2, fz + 0.05, 0.14, 1.16, 0.14, C.STONE_L));
  b.push(box(0, 1.34, fz + 0.06, 1.16, 0.2, 0.16, C.STONE_L), box(0, 0, fz + 0.3, 0.94, 0.14, 0.4, C.STONE_L));
  const [RW, RH, RD] = [W + 0.68, 1.4, D + 0.8];
  b.push(...shakeRoof(931, H - 0.06, RW, RH, RD, 6, 0x6b5c4c, 0.3, 0.16), ...gableBoards(932, H - 0.04, RW - 0.6, RH, RD - 0.2, shade(C.TIMBER_L, 0.95)));
  // Smoke holes in the gables, black round the edges.
  for (const s of [-1, 1]) b.push(box(s * (RW / 2 - 0.258), H + 0.3, 0, 0.06, 0.42, 0.4, DARK), ...[0, 1, 2].map((i) => box(s * (RW / 2 - 0.24), H + 0.34 + i * 0.13, 0, 0.06, 0.05, 0.46, shade(T, 1.15))));
  for (const [x, z, k] of [[-0.9, 0.9, 1], [0.95, 1.05, 0.8], [-0.4, -1.0, 0.9], [0.8, -0.7, 0.7]] as const) b.push(centred({ s: 'ico', x, z, w: 0.7 * k, h: 0.12, d: 0.5 * k, c: shade(MOSS, 0.7 + k * 0.15), n: 1, rx: Math.sign(z) * Math.atan2(RH, RD / 2) }, H - 0.06 + RH * (1 - Math.abs(z) / (RD / 2)) + 0.1));
  // The louvre along the ridge: dark slats under a little roof of its own.
  const ly = H + RH - 0.26;
  const [ll, lh, ld] = great ? [1.7, 1.14, 0.62] : [1.3, 0.52, 0.36]; // its length, height and depth
  b.push(box(0, ly, 0, ll, lh, ld, 0x2a2320), ...Array.from({ length: Math.round((lh - 0.2) / 0.105) }, (_, i) => box(0, ly + 0.2 + i * 0.105, 0, ll + 0.04, 0.035, ld + 0.07, shade(T, 1.2))));
  for (const s of [-1, 1]) b.push(box(s * (ll / 2), ly, 0, 0.09, lh + 0.02, ld + 0.06, T));
  if (great) for (const s of [-1, 1]) b.push(box(0, ly + 0.05, s * (ld / 2 + 0.02), 0.1, lh - 0.04, 0.06, T));
  const cap = (): Part[] => shakes(rng(933), -ll / 2 - 0.19, ll / 2 + 0.19, [ly + lh + 0.3, 0], [ly + lh + 0.01, ld / 2 + 0.26], great ? 3 : 2, 0x6b5c4c, 0.26);
  b.push(roof(0, ly + lh - 0.02, 0, ll + 0.26, 0.34, ld + 0.46, 0x3b332c), ...cap(), ...at(cap(), 0, 0, Math.PI), log(0, ly + lh + 0.29, 0, 0.055, ll + 0.5, C.TIMBER_L, 0, 6));
  if (great) {
    const y = ly + lh + 0.3;
    b.push(cyl(0, y, 0, 0.03, 0.62, C.IRON, 5), blob(0.02, y + 0.5, 0, 0.62, 0.24, 0.1, C.GOLD, 1), box(-0.32, y + 0.48, 0, 0.12, 0.28, 0.05, C.GOLD));
  }
  const p = at(b, -0.4, -0.55);
  // The lean-to over them, from the gable out to the posts.
  p.push(...at(shakes(rng(934), -0.78, 1.72, [2.04, 0.93], [1.7, 1.94], 3, 0x6b5c4c), 0, 0, Math.PI / 2));
  for (const z of [-1.4, -0.52, 0.35]) p.push(rod([1.03, 1.985, z], [1.9, 1.7, z], 0.035, T, 5));
  // The fire's own hole in the side wall: a stone hood, embers in its mouth.
  p.push(box(-1.8, 0, -0.62, 0.34, 0.66, 0.84, C.WARM_D), centred({ s: 'box', x: -1.8, z: -0.62, w: 0.36, h: 0.12, d: 0.96, c: C.STONE_L, rz: 0.28 }, 0.74), box(-1.8, 0.1, -0.2, 0.22, 0.34, 0.03, DARK), box(-1.8, 0.44, -0.19, 0.31, 0.12, 0.08, C.STONE_L), ...[-1, 1].map((s) => box(-1.8 + s * 0.14, 0, -0.19, 0.07, 0.44, 0.07, C.STONE)));
  for (const [x, c] of [[-1.86, 0xff8a2a], [-1.79, 0xffb347], [-1.73, 0xe0521c]] as const) p.push(blob(x, 0.1, -0.17, 0.08, 0.08, 0.07, c));
  // Under the lean-to: what's done, hung to cool. Hams and split fish on a pole.
  for (const z of [-1.4, 0.35]) p.push(cyl(1.7, 0, z, 0.055, 1.74, T, 6), rod([1.7, 1.2, z], [1.3, 1.56, z], 0.035, T, 4));
  p.push(rod([1.62, 1.55, -1.6], [1.62, 1.55, 0.55], 0.035, C.TIMBER_L, 5));
  for (const [i, z] of [-1.12, -0.82, -0.52, -0.22, 0.08].entries()) {
    if (i % 2) p.push(...dried(1.62, 1.53, z, 1.05, 0xa87a48));
    else p.push(...swinging([box(1.62, 1.32, z, 0.025, 0.22, 0.025, C.ROPE), blob(1.62, 0.92, z, 0.22, 0.42, 0.24, shade(SMOKED, 0.9 + i * 0.1), 1), box(1.62, 1.24, z, 0.05, 0.12, 0.05, BONE)], 1.53, 0.6, 0.03, 'x'));
  }
  // Split alder against the wall, a slab table to lay the catch on, brine.
  p.push(...thing(billets(17, -1.36, 1.02, 5, 3, 0.1, 0.5)));
  const [tx, ty, tz] = CATCH_SPOT.smokehouse;
  p.push(...thing([box(tx, ty - 0.12, tz, 0.98, 0.12, 0.62, C.STONE_L), box(tx - 0.3, 0, tz, 0.2, ty - 0.12, 0.48, C.WARM_D), box(tx + 0.3, 0, tz, 0.2, ty - 0.12, 0.48, C.WARM_D)]));
  p.push(...barrel(-1.62, 1.62, 0.6));
  return { parts: p, lights: [[-0.4, 1.0, 0.75]], fx: (great ? [-0.74, 0.74] : [-0.42, 0.42]).map((x) => ({ k: 'smoke' as const, p: [x - 0.4, ly + lh + 0.34, -0.55] as [number, number, number], when: 'work' as const, size: 1.15 })) };
}

export const hutModels = { hunter: hunter(), fisher: fisher(), smokehouse: smokehouse() } satisfies Record<string, Model>;
