// 9b: the buildings that feed the town, all on 2x2 tiles with the door toward +z: the farmhouse (a
// thatched barn and dwelling under one roof), the tower mill (its sails turn while the miller works:
// `spinning` in moving.ts), the bakery with its domed oven, the granary on staddle stones and the
// gatherer's round hut. Also the scarecrow of a field and the wild berry bush with its fruit.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { DARK, gablet, trodden, tuft } from './dressing.ts';
import { granary } from './stores.ts';
import { door, foot, frame, stack, storey, thatch, win } from './houses.ts';
import { at, barrel, blob, box, C, cone, cyl, fence, rng, roof, shade, thing } from './kit.ts';
import { centred, courseRoof, disc, drumStones, onDrum } from './masonry.ts';
import { flames, hung, litPanes, spinning, swinging } from './moving.ts';
import { brace, gableFrame, gables, rod } from './timber.ts';
import { pointCover } from './roofing.ts';
import { gabled, planks } from './worksites.ts';

const SHAKE = 0x6d5a45;
const BRICK = 0x9c5a42;
const SACK = 0xc7b48a;
const LOAF = 0xc98a45;
const BERRY = 0xd42a42;

const sack = (x: number, z: number, k = 1): Part[] => thing([blob(x, -0.03, z, 0.32, 0.46, 0.32, shade(SACK, k), 1), box(x, 0.4, z, 0.1, 0.09, 0.1, shade(SACK, k * 0.85), 0.4)]);

/** A round basket heaped with something. */
function basket(x: number, z: number, c: number, r = 0.2, y = 0): Part[] {
  const heap = [[0, 0], [0.09, 0.05], [-0.08, 0.06], [0.01, -0.1]].map(([dx, dz], i) => blob(x + dx!, y + 0.15, z + dz!, 0.17, 0.15, 0.17, shade(c, 0.88 + i * 0.09)));
  return thing([cyl(x, y, z, r * 0.8, 0.2, 0x9b7440, 9, 1.22), cyl(x, y + 0.17, z, r * 1.02, 0.045, 0x7d5a30, 9), ...heap]);
}

/** The farmhouse: a boarded barn with a gabled wagon porch, and the farmer's rooms under the same thatch. */
export function farmhouse(): Model {
  const r = rng(31);
  const T = C.TIMBER;
  const L = shade(C.TIMBER_L, 1.05);
  const PL = 0xe9dcb8;
  const W = 3.3;
  const D = 1.95;
  const BASE = 0.36;
  const H = 1.95;
  const q: Part[] = [...foot(r, W, D, BASE, C.WARM), ...storey(BASE, H, W, D, PL, T)];
  // The dwelling on the right.
  q.push(...at(frame(BASE, H, 1.62, D / 2, [[1.12, 'd'], [0.66, 'w']], T), 0.82, 0), ...door(0.54, BASE, D / 2, T, C.WARM, 0x7a4a2c), ...win(1.31, 1.42, D / 2, { t: T, w: 0.34, h: 0.42, shut: undefined, flowers: true }));
  q.push(...at(frame(BASE, H, D, W / 2, [[0.7, '/'], [1, 'w'], [0.7, '\\']], T, -0.004), 0, 0, Math.PI / 2), ...at(win(0, 1.5, W / 2, { t: T, shut: 0x6b7f4a }), 0, 0, Math.PI / 2));
  // The barn: boards on its front, its end and its half of the back.
  q.push(...planks(-1.6, -0.05, BASE, H, D / 2 + 0.03, L), ...at(planks(-D / 2 + 0.06, D / 2 - 0.06, BASE, H, W / 2 + 0.03, L), 0, 0, -Math.PI / 2));
  q.push(...at([...planks(0.05, 1.6, BASE, H, D / 2 + 0.03, L), ...at(frame(BASE, H, 1.6, D / 2, [[1, 'w'], [0.8, '/']], T), -0.82, 0), ...win(-1.15, 1.42, D / 2, { t: T, w: 0.4, h: 0.42 })], 0, 0, Math.PI));
  q.push(...at([box(0, 1.25, W / 2 + 0.08, 0.5, 0.42, 0.05, DARK), box(0, 1.19, W / 2 + 0.1, 0.62, 0.06, 0.1, T), box(0, 1.67, W / 2 + 0.09, 0.62, 0.07, 0.08, T)], 0, 0, -Math.PI / 2));
  const RH = 1.55;
  const RD = D + 0.86;
  const RW = W + 0.34;
  q.push(...thatch(H - 0.06, RW, RH, RD), ...gables(H - 0.04, 0, RW, RH, RD, L));
  for (const s of [-1, 1]) q.push(...at(gableFrame(H, RW / 2 + 0.03, RH * 0.78, RD * 0.78, T), 0, 0, (s * Math.PI) / 2));
  q.push(...stack(1.05, -0.32, 2.7, 4.0, 0.46, 0.5, BRICK, 2));
  // The wagon porch: high enough for a load of hay, its two leaves standing open.
  const px = -0.82;
  const pz = D / 2 + 0.58;
  const PH = 1.86;
  q.push(box(px, 0.02, D / 2 + 0.1, 1.06, 1.72, 0.05, DARK), blob(px - 0.12, -0.05, D / 2 + 0.3, 0.72, 0.62, 0.42, C.HAY, 1), blob(px + 0.24, -0.05, D / 2 + 0.34, 0.42, 0.34, 0.36, shade(C.HAY, 0.88), 1));
  for (const s of [-1, 1]) {
    q.push(box(px + s * 0.6, 0, D / 2 + 0.33, 0.08, PH - 0.02, 0.44, L), box(px + s * 0.6, 0, pz, 0.15, PH, 0.15, T));
    q.push(box(px + s * 0.6, 0.08, pz + 0.345, 0.07, 1.52, 0.56, C.DOOR), ...[0.3, 1.2].map((y) => box(px + s * 0.6, y, pz + 0.36, 0.1, 0.07, 0.5, T)));
  }
  q.push(box(px, PH - 0.14, pz, 1.36, 0.16, 0.16, T), brace(px - 0.54, 1.4, px - 0.22, PH - 0.13, pz, T, 0.08), brace(px + 0.54, 1.4, px + 0.22, PH - 0.13, pz, T, 0.08));
  const PZ = 1.12;
  const PW = 1.24;
  q.push(...at([roof(0, PH - 0.07, 0, PW - 0.04, 0.24, 1.72, C.THATCH_D), ...courseRoof(PH, 0, PW, 0.92, 1.62, 3, C.THATCH, 0.03, 0.06), roof(0, PH + 0.7, 0, PW + 0.04, 0.34, 0.6, C.THATCH_D), ...gables(PH, 0, PW, 0.92, 1.62, L)], px, PZ, -Math.PI / 2));
  q.push(...at(gableFrame(PH + 0.02, PZ + PW / 2 + 0.03, 0.92 * 0.78, 1.62 * 0.78, T), px, 0));
  const p = at(q, 0, -0.62);
  // The yard: a hayrick round its pole, a barrel, what the fields gave.
  p.push(...thing([cyl(1.42, 0, 1.38, 0.38, 0.4, C.HAY, 10, 1.14), cone(1.42, 0.4, 1.38, 0.46, 0.78, shade(C.HAY, 0.92), 10), cyl(1.42, 0.9, 1.38, 0.03, 0.42, T, 4)]));
  p.push(...basket(0.62, 1.62, 0x8fae52), ...basket(0.2, 1.72, 0xc77a35, 0.17), ...barrel(-1.76, 0.7, 0.6));
  return { parts: litPanes(p), lights: [[0.95, 1.7, 0.66]], fx: [{ k: 'smoke', p: [1.05, 4.42, -0.94], when: 'hearth' }] };
}

/** Where the sails turn: the hub's height and how far out they stand. */
const HUB = 4.92;
const SAIL = 2.3;

/** `great` (9g, 11e): a railed gallery round the tower and a fantail behind the cap. */
/** The tower mill: a stone foot, a limewashed tower that narrows to a shingled cap, four cloth sails on a windshaft. */
export function windmill(great = false): Model {
  const T = C.TIMBER;
  const N = 12;
  const TURN = Math.PI / N; // a flat face toward the door
  const Z = -0.2;
  const R = 1.5;
  const FACE = Math.cos(Math.PI / N);
  const LIME = 0xe8e1cc;
  const FOOT = 1.55;
  const TOP = 4.45;
  const rad = (y: number): number => 1.4 - 0.36 * ((y - FOOT) / (TOP - FOOT));
  const b: Part[] = [cyl(0, 0, 0, R + 0.08, 0.22, C.STONE_D, N), cyl(0, 0.2, 0, R, FOOT - 0.2, C.WARM, N), ...drumStones(41, 0, 0, R, N, 0.26, FOOT - 0.02, 0.62, (f) => f === 11, C.WARM)];
  b.push(cyl(0, FOOT - 0.02, 0, R + 0.07, 0.12, shade(C.WARM, 1.14), N), cyl(0, FOOT, 0, rad(FOOT), TOP - FOOT, LIME, N, rad(TOP) / rad(FOOT)));
  // Two timber hoops, and windows that climb round the tower with the stair.
  for (const y of [2.55, 3.6]) b.push(cyl(0, y, 0, rad(y) + 0.035, 0.1, T, N, 0.988));
  b.push(cyl(0, TOP - 0.02, 0, rad(TOP) + 0.12, 0.14, T, N));
  // The cap: shingles in courses drawn in to a point, a gilt ball on top.
  b.push(...at([...pointCover(TOP + 0.1, 1.3, 2.5, N, SHAKE, 411, { cut: 0.26 }), ...pointCover(TOP + 0.73, 1.0, 0.8, N, shade(SHAKE, 1.06), 431)], 0, 0, -TURN), blob(0, TOP + 1.51, 0, 0.2, 0.2, 0.2, C.GOLD, 1));
  if (great) {
    // The gallery the miller reefs his sails from: boards on struts, a rail all round, clear under the sails' sweep.
    const G = 1.72;
    b.push(cyl(0, 1.97, 0, G - 0.08, 0.08, T, N), cyl(0, 2.04, 0, G, 0.09, shade(C.TIMBER_L, 1.25), N));
    for (let k = 0; k < N; k++) {
      const a = (k * Math.PI * 2) / N;
      const [sn, cs] = [Math.sin(a), Math.cos(a)];
      b.push(box(sn * (G - 0.07), 2.12, cs * (G - 0.07), 0.07, 0.42, 0.07, T, a));
      if (k % 2) b.push(rod([sn * 1.44, 1.5, cs * 1.44], [sn * (G - 0.12), 1.99, cs * (G - 0.12)], 0.045, T, 4));
      b.push(...at([box(0, 2.46, (G - 0.07) * FACE, 2 * (G - 0.07) * Math.sin(Math.PI / N), 0.06, 0.06, 0xe0d6bd)], 0, 0, a + TURN));
    }
  }
  const p = at(b, 0, Z, TURN);
  /** A small window on the face `f` steps round from the door, leaning on the tower where it's widest. */
  const peep = (f: number, y: number): Part[] => at(win(0, y, rad(y - 0.35) * FACE - 0.03, { t: T, w: 0.34, h: 0.42 }), 0, Z, (f * Math.PI * 2) / N);
  const low = great ? 2.96 : 2.1;
  p.push(...peep(3, low), ...peep(9, 3.15), ...peep(6, low), ...peep(5, 3.95), ...peep(0, 3.1));
  p.push(...at(door(0, 0.3, R * FACE, T, C.WARM, 0x6b4327), 0, Z));
  if (great) {
    // The fantail that turns the cap to the wind: six vanes on two stays.
    const [fy, fz] = [5.8, -1.5];
    for (const s of [-1, 1]) p.push(rod([s * 0.2, TOP + 0.85, Z - 0.6], [s * 0.1, fy, fz], 0.045, T, 5));
    p.push(rod([-0.2, fy, fz], [0.2, fy, fz], 0.11, C.IRON, 6));
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      p.push(centred({ s: 'box', x: k % 2 ? 0.02 : -0.02, z: fz + Math.sin(a) * 0.3, w: 0.035, h: 0.44, d: 0.24, c: k % 2 ? 0xf0ead8 : 0xb4483a, rx: a }, fy + Math.cos(a) * 0.3));
    }
  }
  // The windshaft and the sails: a stock each way, laths, and cloth on one side of every arm.
  const sz = Z + 1.72;
  p.push(centred({ s: 'cyl', x: 0, z: Z + 1.25, w: 0.3, h: 0.86, d: 0.3, c: T, n: 8, rx: Math.PI / 2 }, HUB));
  const s: Part[] = [disc(0, HUB, sz + 0.02, 0.2, 0.26, T, 8), disc(0, HUB, sz + 0.17, 0.1, 0.1, C.IRON, 8)];
  for (let k = 0; k < 4; k++) {
    const [ux, uy] = [[0, 1], [1, 0], [0, -1], [-1, 0]][k]!;
    /** A flat piece on the arm: `u` metres out from the hub, `v` to its side. */
    const lay = (u0: number, u1: number, v0: number, v1: number, z: number, d: number, c: number): Part => {
      const [u, v, lu, lv] = [(u0 + u1) / 2, (v0 + v1) / 2, u1 - u0, v1 - v0];
      const [w, h] = k % 2 ? [lu, lv] : [lv, lu];
      return box(ux! * u + uy! * v, HUB + uy! * u - ux! * v - h / 2, z, w, h, d, c);
    };
    s.push(lay(0.12, SAIL, -0.06, 0.06, sz + (k % 2 ? 0.012 : 0), 0.1, T));
    s.push(lay(0.52, SAIL - 0.04, 0.06, 0.62, sz - 0.01, 0.025, k % 2 ? 0xe9dfc4 : 0xded2b2), lay(0.5, SAIL - 0.02, 0.6, 0.65, sz, 0.06, C.TIMBER_L));
    for (let i = 0; i < 6; i++) s.push(lay(0.55 + i * 0.335, 0.59 + i * 0.335, -0.16, 0.66, sz + 0.024, 0.036, C.TIMBER_L));
  }
  p.push(...spinning(s, 0, HUB, 0.9));
  // Grain waiting, a worn millstone against the wall.
  p.push(...sack(1.3, 1.45), ...sack(1.66, 1.3, 0.92), ...sack(1.52, 1.72, 1.05), ...thing([centred({ s: 'cyl', x: -1.3, z: 1.4, w: 0.8, h: 0.15, d: 0.8, c: C.STONE_L, n: 14, rx: Math.PI / 2 - 0.22 }, 0.41), centred({ s: 'cyl', x: -1.3, z: 1.425, w: 0.2, h: 0.17, d: 0.2, c: DARK, n: 8, rx: Math.PI / 2 - 0.22 }, 0.41)]));
  return { parts: litPanes(p), lights: [[0.62, 1.55, 1.5]] };
}

const loaf = (x: number, y: number, z: number, k = 1): Part => blob(x, y, z, 0.24, 0.13, 0.17, shade(LOAF, k), 1);

/** `great` (9g, 11e): an oven half as big again under a tall banded chimney. */
/** The bakery: a shop with its hatch let down over the street, and a brick oven domed out of its side. */
export function bakery(great = false): Model {
  const r = rng(43);
  const T = C.TIMBER;
  const PL = 0xf0dfb4;
  const W = 2.35;
  const D = 2.1;
  const BASE = 0.34;
  const H = 2.05;
  const q: Part[] = [...foot(r, W, D, BASE, C.WARM), ...storey(BASE, H, W, D, PL, T)];
  q.push(...frame(BASE, H, W, D / 2, [[1.05, 'd'], [1.2, 'd']], T), ...door(-0.62, BASE, D / 2, T, C.WARM, 0x8a5a2e));
  q.push(...at(frame(BASE, H, W, D / 2, [[0.6, 'b'], [1, 'w'], [0.6, 'b']], T), 0, 0, Math.PI), ...at(win(0, 1.42, D / 2, { t: T, shut: 0x9a4a35 }), 0, 0, Math.PI));
  q.push(...at(frame(BASE, H, D, W / 2, [[0.7, '/'], [1, 'w'], [0.7, '\\']], T, -0.004), 0, 0, -Math.PI / 2), ...at(win(0, 1.42, W / 2, { t: T, shut: 0x9a4a35 }), 0, 0, -Math.PI / 2));
  // The hatch: a dark opening, its shelf of loaves, the flap propped up as an awning.
  const hx = 0.56;
  const hz = D / 2;
  q.push(box(hx, 1.0, hz + 0.02, 0.84, 0.72, 0.07, DARK), box(hx, 0.9, hz + 0.24, 0.98, 0.07, 0.46, C.TIMBER_L), box(hx, 1.72, hz + 0.03, 0.98, 0.08, 0.09, T));
  for (const s of [-1, 1]) q.push(box(hx + s * 0.45, 0.97, hz + 0.03, 0.07, 0.75, 0.08, T), rod([hx + s * 0.4, 0.4, hz + 0.06], [hx + s * 0.4, 0.89, hz + 0.4], 0.03, T, 4));
  q.push(centred({ s: 'box', x: hx, z: hz + 0.3, w: 1.0, h: 0.05, d: 0.6, c: 0xa8452f, rx: 0.42 }, 1.7));
  for (const [i, dx] of [-0.32, 0, 0.32].entries()) q.push(loaf(hx + dx, 0.97, hz + 0.32, 0.92 + i * 0.1), loaf(hx + dx + 0.03, 0.97, hz + 0.12, 1.08 - i * 0.08));
  const RH = 1.4;
  const RD = D + 0.62;
  const RW = W + 0.36;
  q.push(...gabled(H, 0, RW, RH, RD, 6, C.TILE, T), ...gables(H + 0.01, 0, RW, RH, RD, PL));
  for (const s of [-1, 1]) q.push(...at(gableFrame(H + 0.03, RW / 2 + 0.03, RH * 0.78, RD * 0.78, T), 0, 0, (s * Math.PI) / 2));
  const p = at(q, -0.68, -0.68);
  // The oven against the right-hand wall: a brick bench, the dome, its mouth toward the street.
  const ox = 1.22;
  const oz = -0.62;
  p.push(box(ox, 0, oz, 1.26, 0.74, 1.62, BRICK), box(ox, 0.7, oz, 1.32, 0.09, 1.68, shade(C.WARM, 1.08)));
  for (let i = 0; i < 3; i++) p.push(box(ox, 0.1 + i * 0.2, oz, 1.285, 0.025, 1.645, shade(BRICK, 0.7)));
  p.push(great ? blob(ox, 0.2, oz - 0.12, 1.4, 2.06, 1.6, 0xc98a5c, 2) : blob(ox, 0.2, oz, 1.22, 1.62, 1.44, 0xb9714f, 2));
  p.push(box(ox, 0.78, oz + 0.5, 0.72, 0.6, 0.34, shade(BRICK, 0.94)), box(ox, 1.37, oz + 0.5, 0.8, 0.09, 0.4, shade(BRICK, 1.15)), box(ox, 0.82, oz + 0.66, 0.46, 0.4, 0.05, 0x1c1512), box(ox, 1.2, oz + 0.665, 0.56, 0.08, 0.07, C.STONE_L));
  p.push(box(ox, 0.78, oz + 0.76, 0.32, 0.07, 0.14, 0x5a2a18), ...flames(ox, 0.83, oz + 0.765, 0.06, 0.24));
  const top = great ? 4.75 : 3.75;
  p.push(...stack(ox - 0.02, oz - 0.5, 0.75, top, great ? 0.74 : 0.46, great ? 0.66 : 0.44, BRICK, great ? 2 : 1));
  if (great) for (const y of [2.5, 3.05, 3.6]) p.push(box(ox - 0.02, y, oz - 0.5, 0.79, 0.13, 0.71, 0xd9c9a2));
  // Its sign over the street: a gilt loaf on an iron arm.
  p.push(box(-1.72, 1.84, 0.7, 0.05, 0.05, 0.62, C.IRON), ...swinging([box(-1.72, 1.7, 0.9, 0.02, 0.15, 0.02, C.IRON), blob(-1.72, 1.46, 0.9, 0.14, 0.26, 0.42, C.GOLD, 1)], 1.84, 0.4, 0.05, 'x'));
  // Firewood by the oven, flour at the door, a peel leaning on the bench.
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) p.push(box(1.0 + i * 0.2 + row * 0.1, row * 0.17, 1.02, 0.18, 0.17, 0.5, shade(i % 2 ? C.LOG_END : C.LOG, 0.9 + r() * 0.2)));
  p.push(...sack(-0.45, 1.35, 1.1), ...sack(-0.12, 1.5, 1.16), ...barrel(1.6, 1.66, 0.58));
  return { parts: litPanes(p), lights: [[ox, 1.05, 0.4]], fx: [{ k: 'smoke', p: [ox - 0.02, top + 0.41, oz - 0.5], when: 'work' }] };
}


/** The gatherer's hut: a low round wattle hut under a living roof with flowers in it, skeps humming on a bench, trays of berries and roots drying in rows. */
export function gatherer(): Model {
  const T = C.TIMBER;
  const N = 12;
  const R = 1.12;
  const H = 1.44;
  const CLAY = 0xb49a70;
  const TURF = 0x64803a;
  const r = rng(57);
  const b: Part[] = [cyl(0, 0, 0, R + 0.1, 0.2, C.ROCK_D, N), cyl(0, 0.1, 0, R, H - 0.1, CLAY, N)];
  for (let f = 0; f < N; f++) {
    const a = (f / N) * Math.PI * 2;
    b.push(cyl(Math.sin(a) * R, 0.1, Math.cos(a) * R, 0.055, H - 0.1, T, 5));
    if (f === N - 1) continue; // the door's face
    b.push(...onDrum([0.3, 0.52, 0.74, 0.96, 1.18].map((y, i) => box(0, y, 0.01, 0.6, 0.1, 0.05, shade(C.TIMBER_L, (f + i) % 2 ? 1.16 : 0.9))), 0, 0, R, N, f));
  }
  // The living roof in two pitches, a rough stone and clay collar where the smoke would go, poles through it.
  const Y = H - 0.14;
  b.push(...pointCover(Y, 1.64, 1.05, N, TURF, 58, { cover: 'turf', cut: 0.5, holes: 0 }), ...pointCover(Y + 0.5, 0.96, 1.12, N, shade(TURF, 1.12), 59, { cover: 'turf', cut: 0.8, holes: 0 }));
  b.push(cyl(0, Y + 1.34, 0, 0.26, 0.2, 0x8a7a48, 9, 0.8), cyl(0, Y + 1.38, 0, 0.255, 0.06, C.ROPE, 9));
  for (const [dx, dz] of [[0.2, 0.1], [-0.16, 0.16], [-0.05, -0.22], [0.12, -0.14]]) b.push(rod([-dx! * 0.5, Y + 1.3, -dz! * 0.5], [dx!, Y + 1.88, dz!], 0.03, T, 5));
  /** A spot on the lower roof: `a` round it, `u` up it from the eaves (0 to 1). */
  const on = (a: number, u: number): [number, number, number] => { const q = 1.6 * (1 - u * 0.5); return [Math.sin(a) * q, Y + 1.05 * u * 0.5 + 0.07, Math.cos(a) * q]; };
  for (let i = 0; i < 16; i++) {
    const a = 0.75 + i * 0.37 + r() * 0.2;
    const [x, y, z] = on(a, 0.12 + r() * 0.7);
    if (Math.cos(a) > 0.76) continue; // the porch roof meets it there
    const [x2, , z2] = on(a + 0.08, 0.3);
    if (i % 4 === 3) b.push(...tuft(x * 0.97, y - 0.1, z * 0.97, 1.2, 0x8aa04a));
    else b.push(blob(x, y - 0.07, z, 0.16, 0.17, 0.16, [0xe6d44e, 0xefe9da, 0xc06aa0][i % 3]!), blob(x2, on(a, 0.3)[1] - 0.07, z2, 0.13, 0.15, 0.13, [0xe6d44e, 0xefe9da, 0xc06aa0][i % 3]!));
  }
  for (const [a, u] of [[1.5, 0.3], [3.6, 0.45], [5.2, 0.25]] as const) { const [x, y, z] = on(a, u); b.push(centred({ s: 'ico', x, z, w: 0.55, h: 0.16, d: 0.5, c: 0x4c6a30, n: 1 }, y + 0.0)); }
  const p = at(b, -0.62, -0.55, Math.PI / N);
  p.unshift(...trodden(shade(C.SOIL, 1.12), [[-0.4, 0.2, 1.4, 0.94], [0.75, 0.95, 1.05, 1.04], [1.05, -0.5, 0.9, 0.98]]));
  const fz = -0.55 + R * Math.cos(Math.PI / N);
  p.push({ ...box(-0.62, 0.1, fz + 0.04, 0.68, 1.22, 0.1, C.DOOR), door: true }, ...[-0.4, 0.4].map((s) => box(-0.62 + s, 0, fz + 0.05, 0.11, 1.36, 0.13, T)), box(-0.62, 1.285, fz + 0.06, 0.98, 0.1, 0.14, T), box(-0.36, 0.7, fz + 0.1, 0.06, 0.1, 0.03, C.IRON), box(-0.62, 0, fz + 0.3, 0.78, 0.09, 0.34, C.ROCK));
  // A little turfed porch over the door on two crooked poles, herbs hung under it.
  p.push(...at(gablet(1.44, 1.24, 0.5, 1.0, shade(TURF, 0.94), C.TIMBER_L, T), -0.62, fz + 0.62));
  for (const s of [-1, 1]) p.push(rod([-0.62 + s * 0.6, 0, fz + 0.62], [-0.62 + s * 0.52, 1.46, fz + 0.58], 0.05, T, 6), rod([-0.62 + s * 0.54, 1.44, fz - 0.02], [-0.62 + s * 0.54, 1.44, fz + 0.7], 0.04, T, 5));
  for (const [x, c] of [[-0.42, 0x7f9a4c], [0.42, 0x9a86b8]] as const) p.push({ ...cone(-0.62 + x, 1.06, fz + 0.62, 0.1, 0.34, c, 6) }, box(-0.62 + x, 1.36, fz + 0.62, 0.03, 0.12, 0.03, C.ROPE));

  // The drying rack down the right side: bunches of herbs on a string, a shelf of trays below them.
  const [rx, z0, z1] = [1.5, -1.62, 0.62];
  for (const z of [z0, (z0 + z1) / 2, z1]) p.push(rod([rx - 0.32, 0, z], [rx + 0.02, 1.62, z], 0.04, T, 5), rod([rx + 0.32, 0, z], [rx - 0.02, 1.62, z], 0.04, T, 5), rod([rx - 0.3, 0.56, z], [rx + 0.3, 0.56, z], 0.03, T, 5));
  p.push(rod([rx, 1.58, z0 - 0.16], [rx, 1.58, z1 + 0.16], 0.038, C.TIMBER_L, 5));
  const HERB = [0x7f9a4c, 0x9a86b8, 0xb7a34e, 0x5f7f43, 0xc58a5a, 0x86a355, 0xb0687a];
  for (const [i, z] of [-1.36, -1.07, -0.78, -0.22, 0.07, 0.36].entries()) p.push(...swinging([{ ...cone(rx, 1.04, z, 0.13, 0.4, HERB[i]!, 6) }, box(rx, 1.4, z, 0.05, 0.16, 0.05, C.ROPE)], 1.56, 0.5, 0.05, 'x'));
  // Woven trays, each with its own harvest: this is what tells the hut from above.
  const tray = (x: number, y: number, z: number, w: number, d: number, c: number): Part[] => {
    const q: Part[] = [box(x, y, z, w, 0.05, d, 0xb48a50), box(x, y + 0.03, z, w - 0.06, 0.045, d - 0.06, shade(c, 0.72))];
    for (const s of [-1, 1]) q.push(box(x, y + 0.01, z + s * (d / 2 - 0.01), w + 0.04, 0.08, 0.04, 0x8d6735), box(x + s * (w / 2 - 0.01), y + 0.012, z, 0.04, 0.072, d, 0x8d6735));
    for (let i = 0; i < 6; i++) q.push(blob(x + ((i % 3) - 1) * w * 0.28 + (r() - 0.5) * 0.04, y + 0.05, z + (i < 3 ? -1 : 1) * d * 0.21 + (r() - 0.5) * 0.04, 0.13, 0.1, 0.13, shade(c, 0.86 + r() * 0.36)));
    return q;
  };
  for (const s of [-1, 1]) p.push(rod([rx + s * 0.2, 0.585, z0 - 0.04], [rx + s * 0.2, 0.585, z1 + 0.04], 0.028, C.TIMBER_L, 5));
  for (const [i, c] of [0xd8a53a, BERRY, 0x4a4a86].entries()) p.push(...tray(rx, 0.603, -1.24 + i * 0.74, 0.56, 0.62, c));
  // A low stand of trays in front.
  for (const x of [0.2, 1.36]) for (const z of [1.1, 1.66]) p.push(rod([x, 0, z], [x, 0.36, z], 0.035, T, 5));
  for (const z of [1.1, 1.66]) p.push(rod([0.1, 0.36, z], [1.46, 0.36, z], 0.03, C.TIMBER_L, 5));
  p.push(...tray(0.46, 0.39, 1.38, 0.6, 0.66, BERRY), ...tray(1.1, 0.39, 1.38, 0.6, 0.66, 0xc9793f));
  p.push(...basket(0.42, 0.62, BERRY, 0.24), ...basket(1.72, 1.12, 0xb98a5a, 0.2), ...basket(1.72, 1.6, 0x4a4a86, 0.2));
  // Straw skeps on a bench by the fence.
  p.push(box(-1.42, 0.3, 1.36, 0.94, 0.06, 0.42, C.TIMBER_L), ...[-1.76, -1.08].map((x) => box(x, 0, 1.36, 0.08, 0.32, 0.36, T)));
  for (const x of [-1.64, -1.2]) p.push(...thing([cyl(x, 0.36, 1.36, 0.19, 0.12, 0xd3a950, 9, 0.98), cyl(x, 0.48, 1.36, 0.186, 0.1, 0xc0933f, 9, 0.88), cyl(x, 0.58, 1.36, 0.163, 0.09, 0xd9b45e, 9, 0.7), cone(x, 0.67, 1.36, 0.114, 0.09, 0xc0933f, 9), box(x, 0.37, 1.545, 0.08, 0.05, 0.02, DARK)]));
  p.push(...at(fence(-0.55, 0.55, 0, 0.5), -1.36, 1.8));
  return { parts: p };
}

/** A field's scarecrow: an old coat and a straw hat on a pole tall enough to look over ripe grain. */
export function scarecrow(): Model {
  const c = 0x7a4b38;
  const coat = hung([box(0, 1.08, 0, 0.42, 0.58, 0.18, c), box(-0.34, 1.34, 0, 0.3, 0.3, 0.15, shade(c, 1.12)), box(0.34, 1.34, 0, 0.3, 0.3, 0.15, shade(c, 1.12))], 1.66, 0.58, 0.05);
  return { parts: [cyl(0, -0.2, 0, 0.05, 1.95, C.TIMBER, 5), box(0, 1.55, 0, 0.94, 0.06, 0.06, C.TIMBER), ...coat, box(0, 1.65, 0, 0.3, 0.07, 0.2, 0xa8763c), blob(0, 1.7, 0, 0.27, 0.3, 0.27, C.HAY), cyl(0, 1.93, 0, 0.27, 0.035, 0x9c7f3e, 9), cone(0, 1.95, 0, 0.16, 0.26, 0x9c7f3e, 8)] };
}

/** A wild berry bush: loose clumps in greys, because the season's colour comes per bush; the fruit is drawn apart. */
const CLUMPS: readonly (readonly [number, number, number, number])[] = [[0, 0, 0.98, 0.8], [0.4, 0.2, 0.68, 0.56], [-0.38, 0.24, 0.7, 0.6], [0.22, -0.4, 0.66, 0.6], [-0.3, -0.34, 0.6, 0.5]];
export function berryBush(): Model {
  return { parts: CLUMPS.map(([x, z, w, h], i) => ({ ...blob(x, -0.1, z, w, h, w * 0.95, [0xffffff, 0xdcdcdc, 0xececec, 0xd2d2d2, 0xf4f4f4][i]!), ry: i * 1.3 })) };
}

/** What hangs on it: red berries in twos and threes over the top and sides, big enough to see from above. In two halves: a bush half picked shows one. */
export function berryFruit(half: 0 | 1): Model {
  const r = rng(57);
  const p: Part[] = [];
  for (const [x, z, w, h] of CLUMPS) for (let i = 0; i < 4; i++) {
    const a = i * 1.9 + r() * 1.2;
    const up = 0.5 + r() * 0.42; // from the clump's waist (0) to its crown (1)
    const out = Math.sqrt(1 - up * up) * 0.9;
    p.push({ ...cone(x + Math.cos(a) * out * (w / 2), -0.1 + (h / 2) * (1 + up * 0.94) - 0.07, z + Math.sin(a) * out * (w / 2), 0.105, 0.2, shade(BERRY, 0.9 + r() * 0.4), 4, r() * 3), t: 0.5 });
  }
  return { parts: p.filter((_, i) => i % 2 === half) };
}

export const farmsteadModels = {
  farm: farmhouse(), windmill: windmill(), bakery: bakery(), granary: granary(), gatherer: gatherer(),
  scarecrow: scarecrow(), berryBush: berryBush(), berryFruit: berryFruit(0), berryFruitMore: berryFruit(1),
} satisfies Record<string, Model>;
