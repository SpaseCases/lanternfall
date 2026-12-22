// The church and the tavern (owner, round 3: "Draw them now"). Models only: nothing in the build
// menu or the sim knows them yet; that is milestone 9c. Both stand on 3 × 3 tiles (±3 m), door
// toward +z:
//   church  a parish church of warm limestone: a nave under stone slates with buttresses and
//           round-headed coloured windows, a bell tower with a shingled spire at its shoulder,
//           a few graves and a yew behind the churchyard wall
//   tavern  the biggest house in the street: stone below, timber above, a room built out over the
//           porch, a great chimney, a painted tankard swinging on its post, a table in the yard

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, cyl, lanternPost, rng, roof, shade, stones, thing } from './kit.ts';
import { archHole, archWindow, ashlar, centred, courseRoof, disc, loop, quoins, type Hole } from './masonry.ts';
import { door, foot, frame, stack, storey, win } from './houses.ts';
import { litPanes, swinging } from './moving.ts';
import { brace, gableFrame, gables, rod, vergeBoards } from './timber.ts';

/** A square spire in courses of shingles, its foot `w` wide at y. */
function spire(y: number, w: number, h: number, n: number, c: number): Part[] {
  const p: Part[] = [];
  for (let k = 0; k < n; k++) {
    const f = k / n;
    p.push(cone(0, y + f * h + k * 0.012, 0, ((w * (1 - f)) / 2 + 0.035) * Math.SQRT2, h * (1 - f) + 0.05, shade(c, [1, 0.9, 1.08, 0.95][k % 4]!), 4, Math.PI / 4));
  }
  return p;
}

/** A buttress in two steps with weathered caps, standing out from a wall at depth z (faces +z). */
const buttress = (x: number, z: number, h: number, c: number, cap: number): Part[] => [
  box(x, 0, z + 0.16, 0.36, h * 0.56, 0.36, c),
  box(x, h * 0.56, z + 0.17, 0.42, 0.08, 0.4, cap),
  box(x, h * 0.56 + 0.08, z + 0.07, 0.32, h * 0.38, 0.2, shade(c, 1.05)),
  box(x, h * 0.94 + 0.08, z + 0.08, 0.37, 0.08, 0.24, cap),
];

function church(): Model {
  const r = rng(91);
  const WALL = 0xb1a58b;
  const TRIM = 0xd2c7aa;
  const SLATE = 0x5d6460;
  const SHINGLE = 0x5f5348;
  const GLASS = 0x2b3f66;
  const RUBY = 0x7a2430;
  const T = C.TIMBER;
  const W = 3.2;
  const D = 4.8;
  const H = 2.85;
  const cx = 0.98;
  const cz = -0.18;
  // The nave: a plinth, courses of stone, buttresses between round-headed windows.
  const q: Part[] = [box(0, 0, 0, W + 0.24, 0.32, D + 0.24, shade(C.WARM_D, 0.98)), box(0, 0.32, 0, W + 0.12, 0.07, D + 0.12, TRIM), box(0, 0.39, 0, W, H - 0.39, D, WALL), ...quoins(W, D, 0.42, H - 0.1, TRIM, 0.42)];
  const wy = 1.18;
  const face = (seed: number, out: number, ry: number, wins: number[], butts: number[], from: number, to: number): void => {
    q.push(...at([...ashlar(seed, from, to, 0.42, H - 0.12, out, [...wins.map((x) => archHole(x, wy, 0.5, 0.8)), ...butts.map((x): Hole => [x - 0.24, x + 0.24, 0, 2.6])], 0.66, 0.3, WALL), ...wins.flatMap((x) => [...archWindow(x, wy, out, 0.5, 0.8, TRIM, GLASS), box(x, wy + 0.2, out + 0.05, 0.2, 0.2, 0.05, RUBY)]), ...butts.flatMap((x) => buttress(x, out, 2.45, shade(WALL, 0.95), TRIM))], 0, 0, ry));
  };
  const e = D / 2 - 0.5;
  face(911, W / 2, Math.PI / 2, [-1.52, 0, 1.52], [-0.76, 0.76], -e, e);
  // On the left the tower covers the front half: seen from that side, x runs from the back of the church to its front.
  face(912, W / 2, -Math.PI / 2, [-1.55, -0.35], [-0.95], -e, 0.2);
  const back = [-0.52, 0.52];
  q.push(...at([...ashlar(913, -1.1, 1.1, 0.42, H - 0.12, D / 2, back.map((x) => archHole(x, 1.0, 0.56, 1.05)), 0.66, 0.3, WALL), ...back.flatMap((x) => [...archWindow(x, 1.0, D / 2, 0.56, 1.05, TRIM, GLASS), box(x, 1.24, D / 2 + 0.05, 0.22, 0.22, 0.05, RUBY)])], 0, 0, Math.PI));
  // The west door: two orders of stone round double oak doors, three steps up to it.
  const fz = D / 2;
  const fl = 0.36;
  q.push(...ashlar(914, -1.1, 1.1, 0.42, H - 0.12, fz, [[-0.86, 0.86, 0, 2.62]], 0.66, 0.3, WALL));
  for (const [w, h, o, c] of [[1.56, 1.36, 0.03, shade(TRIM, 0.94)], [1.28, 1.36, 0.07, TRIM]] as const) q.push(box(0, fl, fz + o, w, h, 0.12, c), disc(0, fl + h, fz + o, w / 2, 0.12, c, 16));
  q.push({ ...box(0, fl, fz + 0.1, 1.0, 1.36, 0.1, 0x5b3b22), door: true }, disc(0, fl + 1.36, fz + 0.1, 0.5, 0.1, 0x5b3b22, 16), box(0, fl + 0.01, fz + 0.115, 0.035, 1.82, 0.09, shade(C.DOOR, 0.55)));
  for (const s of [-1, 1]) q.push(...[0.3, 1.05].map((y) => box(s * 0.25, fl + y, fz + 0.112, 0.42, 0.06, 0.09, C.IRON)), disc(s * 0.12, fl + 0.72, fz + 0.12, 0.055, 0.09, C.GOLD, 6));
  q.push(box(0, 0, fz + 0.3, 1.7, 0.36, 0.44, shade(C.WARM, 1.06)), box(0, 0, fz + 0.42, 1.9, 0.24, 0.46, shade(C.WARM, 0.98)), box(0, 0, fz + 0.5, 2.1, 0.12, 0.52, shade(C.WARM, 1.04)));
  // The roof, ridge front to back: stone slates, a stone coping on the gables, a wheel window over the door.
  const RH = 2.5;
  const RL = D + 0.34;
  const RD = W + 0.6;
  const g: Part[] = [box(0, H - 0.1, 0, D + 0.06, 0.12, W + 0.1, TRIM), roof(0, H - 0.05, 0, RL - 0.04, 0.24, RD + 0.05, shade(SLATE, 0.72)), ...courseRoof(H, 0, RL, RH, RD, 8, SLATE, 0.014, 0.04), roof(0, H + RH - 0.1, 0, RL + 0.03, 0.26, 0.34, shade(SLATE, 0.72)), ...gables(H + 0.01, 0, RL, RH, RD, WALL), ...vergeBoards(H + 0.01, 0, RL + 0.05, RH + 0.12, RD + 0.06, TRIM, 0.17)];
  for (const s of [-1, 1]) {
    const z = RL / 2 + 0.03;
    const wheel: Part[] = [disc(0, H + 0.72, z, 0.52, 0.07, TRIM, 14), disc(0, H + 0.72, z + 0.02, 0.4, 0.07, GLASS, 14), ...[0, 1, 2].map((k) => centred({ s: 'box', x: 0, z: z + 0.028 + k * 0.004, w: 0.05, h: 0.8, d: 0.07, c: TRIM, rz: (k * Math.PI) / 3 }, H + 0.72)), disc(0, H + 0.72, z + 0.045, 0.13, 0.07, RUBY, 8), box(0, H - 0.03, z + 0.012, 2.6, 0.1, 0.06, TRIM)];
    g.push(...at(wheel, 0, 0, (s * Math.PI) / 2));
  }
  g.push(...at([cyl(0, H + RH - 0.02, 0, 0.05, 0.62, C.GOLD, 5), box(0, H + RH + 0.34, 0, 0.36, 0.07, 0.07, C.GOLD)], -RL / 2 + 0.1, 0, Math.PI / 2));
  q.push(...at(g, 0, 0, -Math.PI / 2));
  const p = at(q, cx, cz);

  // The tower at the nave's shoulder: two stages, the upper one open on all sides round the bell.
  const w = 1.78;
  const A = 3.55; // the string course under the belfry
  const B = 5.3; // the belfry's top
  const t: Part[] = [box(0, 0, 0, w + 0.24, 0.36, w + 0.24, shade(C.WARM_D, 0.98)), box(0, 0.36, 0, w + 0.12, 0.07, w + 0.12, TRIM), box(0, 0.43, 0, w, A - 0.43, w, WALL), ...quoins(w, w, 0.46, A - 0.1, TRIM, 0.42).filter((k) => k.x < 0 || k.y < 2.2 || k.y > 3.1)];
  for (const [i, ry] of [0, Math.PI, -Math.PI / 2].entries()) {
    const slits = i === 0 ? [0.95, 2.35] : [1.7];
    t.push(...at([...ashlar(920 + i, -w / 2 + 0.46, w / 2 - 0.46, 0.46, A - 0.1, w / 2, slits.map((y): Hole => [-0.2, 0.2, y - 0.12, y + 0.72]), 0.7, 0.3, WALL), ...slits.flatMap((y) => loop(0, y, w / 2, 0.6, TRIM))], 0, 0, ry));
  }
  t.push(box(0, A, 0, w + 0.16, 0.14, w + 0.16, TRIM));
  const bw = w - 0.1;
  const pier = 0.34;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) t.push(box(sx * (bw / 2 - pier / 2), A + 0.14, sz * (bw / 2 - pier / 2), pier, B - A - 0.14, pier, shade(WALL, 1.03)));
  for (let k = 0; k < 4; k++) {
    // A sill, a round head cut in steps, and the wall over it.
    const o = bw / 2 - 0.13;
    const gap = bw - pier * 2;
    t.push(...at([box(0, A + 0.14, o, gap, 0.24, 0.22, shade(WALL, 0.96)), box(0, A + 0.38, o + 0.02, gap, 0.06, 0.28, TRIM), box(0, B - 0.34, o, gap, 0.34, 0.24, WALL), ...[-1, 1].flatMap((s) => [box(s * (gap / 2 - 0.08), B - 0.56, o, 0.16, 0.22, 0.236, WALL), box(s * (gap / 2 - 0.19), B - 0.42, o, 0.1, 0.08, 0.232, WALL)])], 0, 0, (k * Math.PI) / 2));
  }
  t.push(box(0, B, 0, bw + 0.2, 0.14, bw + 0.2, TRIM));
  const BRONZE = 0xa67c36;
  const hang = B - 0.26; // the beam lies in the walls over the openings
  t.push(box(0, hang, 0, bw - 0.16, 0.14, 0.16, T));
  t.push(...swinging([box(0, hang - 0.1, 0, 0.12, 0.12, 0.13, C.IRON), cyl(0, hang - 0.3, 0, 0.22, 0.2, BRONZE, 10, 0.7), cyl(0, hang - 0.76, 0, 0.33, 0.46, BRONZE, 10, 0.66), cyl(0, hang - 0.85, 0, 0.39, 0.09, shade(BRONZE, 1.2), 10, 0.86), cyl(0, hang - 0.96, 0, 0.055, 0.13, C.IRON, 5)], hang, 0.9, 0.08));
  const sy = B + 0.14;
  t.push(cone(0, sy, 0, (bw / 2 + 0.26) * Math.SQRT2, 0.62, shade(SHINGLE, 0.78), 4, Math.PI / 4), ...spire(sy + 0.12, bw + 0.02, 2.9, 9, SHINGLE));
  t.push(cyl(0, sy + 2.86, 0, 0.045, 0.95, C.GOLD, 5), blob(0, sy + 3.0, 0, 0.2, 0.2, 0.2, C.GOLD), box(0, sy + 3.48, 0, 0.42, 0.07, 0.07, C.GOLD));
  p.push(...at(t, -1.42, 1.0));

  // The churchyard: a low wall, a yew, four graves in the grass.
  const cope = shade(C.WARM, 1.1);
  p.push(box(-2.82, 0, -1.5, 0.24, 0.42, 2.7, C.WARM_D), box(-2.82, 0.42, -1.5, 0.32, 0.08, 2.76, cope), box(-1.86, 0, -2.78, 1.66, 0.42, 0.22, C.WARM_D), box(-1.86, 0.42, -2.78, 1.66, 0.08, 0.3, cope));
  p.push(...at(stones(r, -1.2, 1.2, 0.04, 0.38, 0.12, C.WARM_D, 5), -2.82, -1.5, -Math.PI / 2));
  const YEW = 0x3d5633;
  p.push(...thing([cyl(-2.26, 0, -2.2, 0.09, 0.4, T, 6), blob(-2.26, 0.26, -2.2, 0.82, 1.0, 0.82, YEW, 1), blob(-2.24, 0.96, -2.2, 0.56, 0.72, 0.56, shade(YEW, 1.14), 1)]));
  for (const [x, z, h, k] of [[-1.42, -2.1, 0.5, 1], [-1.42, -1.2, 0.56, 0.92], [-2.24, -1.2, 0.46, 1.06], [-2.24, -0.42, 0.52, 0.96]] as const) {
    const c = shade(C.STONE_L, k);
    p.push(...thing([box(x, 0, z, 0.38, h, 0.1, c), disc(x, h, z, 0.19, 0.094, c, 10), box(x, 0, z + 0.32, 0.4, 0.07, 0.5, shade(C.SOIL, 0.95 + r() * 0.1))]));
  }
  p.push(...lanternPost(-0.62, 2.62, 1.9));
  return { parts: litPanes(litPanes(p, GLASS), RUBY), lights: [[-0.62, 1.65, 2.62]] };
}

/** A tankard with a head of foam, facing +z: s metres tall, standing at y. */
const tankard = (x: number, y: number, z: number, s: number, t: number, c: number): Part[] => [
  box(x, y, z, s * 0.62, s * 0.8, t, c),
  box(x, y + s * 0.1, z, s * 0.66, s * 0.08, t + 0.012, shade(c, 0.7)),
  box(x, y + s * 0.56, z, s * 0.66, s * 0.08, t + 0.012, shade(c, 0.7)),
  box(x, y + s * 0.8, z, s * 0.7, s * 0.2, t + 0.008, 0xf6f0de),
  box(x + s * 0.42, y + s * 0.6, z, s * 0.24, s * 0.09, t * 0.8, c),
  box(x + s * 0.42, y + s * 0.18, z, s * 0.24, s * 0.09, t * 0.8, c),
  box(x + s * 0.5, y + s * 0.26, z, s * 0.09, s * 0.36, t * 0.8, c),
];

function tavern(): Model {
  const r = rng(95);
  const T = 0x3f2a1c;
  const PL = 0xecd3a0;
  const WALL = 0xa99c86;
  const TRIM = 0xc6bb9e;
  const TILE = shade(C.TILE, 0.92);
  const SH = 0x2f5a52;
  const W = 4.6;
  const D = 2.9;
  const BASE = 0.36;
  const F1 = 2.2;
  const F2 = 3.72;
  const z0 = -1.02;
  const bx = -1.0; // the porch and the room over it
  const q: Part[] = [...foot(r, W, D, BASE, shade(C.WARM_D, 1)), box(0, BASE, 0, W, F1 - BASE, D, WALL), ...quoins(W, D, BASE + 0.03, F1 - 0.12, TRIM, 0.38)];
  // Stone below: broad windows on the street, so the taproom's fire shows.
  const wall = (seed: number, len: number, out: number, holes: Hole[], ry: number): void => void q.push(...at(ashlar(seed, -len / 2 + 0.48, len / 2 - 0.48, BASE + 0.04, F1 - 0.14, out, holes, 0.68, 0.3, WALL), 0, 0, ry));
  const wide: Hole[] = [0.5, 1.6].map((x) => [x - 0.42, x + 0.42, 1.0, 2.0]);
  wall(951, W, D / 2, [[bx - 0.62, bx + 0.62, 0, 2.2], ...wide], 0);
  wall(952, W, D / 2, [-1.4, 0, 1.4].map((x): Hole => [x - 0.4, x + 0.4, 1.0, 2.0]), Math.PI);
  wall(953, D, W / 2, [[-0.4, 0.4, 1.0, 2.0]], -Math.PI / 2);
  for (const x of [0.5, 1.6]) q.push(...win(x, 1.45, D / 2, { t: T, w: 0.68, h: 0.62, lights: 3 }), box(x, 1.84, D / 2 + 0.02, 0.92, 0.15, 0.1, TRIM));
  for (const x of [-1.4, 0, 1.4]) q.push(...at([...win(x, 1.45, D / 2, { t: T, w: 0.5, h: 0.5 }), box(x, 1.78, D / 2 + 0.02, 0.74, 0.15, 0.1, TRIM)], 0, 0, Math.PI));
  q.push(...at([...win(0, 1.45, W / 2, { t: T, w: 0.5, h: 0.5 }), box(0, 1.78, W / 2 + 0.02, 0.74, 0.15, 0.1, TRIM)], 0, 0, -Math.PI / 2));
  q.push(...door(bx, BASE, D / 2, T, C.WARM, 0x7a2f28));
  // Timber above, leaning out over the street on its joists.
  const w2 = W + 0.16;
  const d2 = D + 0.26;
  const y2 = F1 + 0.13;
  q.push(box(0, F1, 0, w2 + 0.06, 0.13, d2 + 0.06, T));
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
    const x = -2.07 + i * 0.46;
    if (s > 0 && Math.abs(x - bx) < 0.95) continue;
    q.push(box(x, F1 - 0.1, s * (D / 2 + 0.07), 0.11, 0.105, 0.17, shade(T, 1.35)));
  }
  q.push(...storey(y2, F2, w2, d2, PL, T));
  q.push(...frame(y2, F2, w2, d2 / 2, [[0.42, '-'], [1.74, 'd'], [0.24, '-'], [0.85, 'w'], [0.5, 'x'], [0.85, 'w'], [0.3, '-']], T));
  q.push(...at(frame(y2, F2, w2, d2 / 2, [[0.7, 'x'], [0.9, 'w'], [0.7, '/'], [0.7, '\\'], [0.9, 'w'], [0.7, 'x']], T), 0, 0, Math.PI));
  for (const s of [-1, 1]) q.push(...at(frame(y2, F2, d2, w2 / 2, [[0.8, '/'], [0.9, s < 0 ? 'w' : '-'], [0.8, '\\']], T, -0.004), 0, 0, (s * Math.PI) / 2));
  const wx = (from: number, share: number): number => -w2 / 2 + 0.06 + ((from + share / 2) * (w2 - 0.12)) / 4.9;
  for (const x of [wx(2.4, 0.85), wx(3.75, 0.85)]) q.push(...win(x, y2 + 0.95, d2 / 2, { t: T, w: 0.42, h: 0.46, shut: undefined, flowers: true }));
  for (const s of [-1, 1]) q.push(...at(win(s * 1.17, y2 + 0.95, d2 / 2, { t: T, w: 0.44, h: 0.46 }), 0, 0, Math.PI));
  q.push(...at(win(0, y2 + 0.95, w2 / 2, { t: T, w: 0.46, h: 0.46, shut: SH }), 0, 0, -Math.PI / 2));
  // The main roof, a dormer over the street.
  const RH = 1.95;
  const RW = w2 + 0.4;
  const RD = d2 + 0.62;
  q.push(roof(0, F2 - 0.06, 0, RW - 0.04, 0.24, RD + 0.05, C.TILE_D), ...courseRoof(F2, 0, RW, RH, RD, 6, TILE, 0.016, 0.042), roof(0, F2 + RH - 0.15, 0, RW + 0.03, 0.3, 0.4, C.TILE_D), ...gables(F2 + 0.01, 0, RW, RH, RD, PL), ...vergeBoards(F2 + 0.02, 0, RW + 0.05, RH + 0.12, RD + 0.06, T, 0.14));
  const gz = RW / 2 + 0.03;
  for (const s of [-1, 1]) q.push(...at([...gableFrame(F2 + 0.05, gz, RH * 0.78, RD * 0.78, T, s < 0), ...(s < 0 ? [box(0, F2 + 0.2, gz + 0.006, 0.52, 0.46, 0.05, shade(T, 1.4)), box(0, F2 + 0.25, gz + 0.014, 0.4, 0.36, 0.05, C.WINDOW), box(0, F2 + 0.255, gz + 0.022, 0.036, 0.35, 0.05, shade(T, 1.4))] : [])], 0, 0, (s * Math.PI) / 2));
  q.push(...at([box(0, F2 + 0.42, 0.98, 0.7, 0.66, 0.6, PL), box(0, F2 + 0.52, 1.27, 0.74, 0.55, 0.05, T), box(0, F2 + 0.59, 1.28, 0.5, 0.38, 0.06, C.WINDOW), box(0, F2 + 0.595, 1.288, 0.036, 0.37, 0.06, shade(T, 1.4)),
    ...at([...courseRoof(F2 + 1.07, 0, 1.1, 0.46, 0.98, 2, TILE, 0.016, 0.042), roof(0.555, F2 + 1.08, 0, 0.03, 0.34, 0.72, PL)], 0, 0.82, -Math.PI / 2)], 1.15, 0));
  // The room over the porch: a gable to the street, carried on two carved posts.
  const bw = 1.76;
  const reach = 0.86;
  const bz = d2 / 2 + reach - 0.6;
  const b: Part[] = [box(0, F1 - 0.004, 0, bw + 0.08, 0.135, 1.26, T), ...storey(y2 + 0.002, F2 + 0.003, bw, 1.2, PL, T), ...frame(y2, F2, bw, 0.6, [[0.42, '/'], [0.86, 'w'], [0.42, '\\']], T), ...win(0, y2 + 0.93, 0.6, { t: T, w: 0.6, h: 0.5, lights: 3, shut: SH })];
  for (const s of [-1, 1]) {
    b.push(...at([box(0.16, y2 + 0.67, bw / 2 + 0.011, 0.86, 0.09, 0.05, T), box(0.16, y2, bw / 2 + 0.011, 0.86, 0.12, 0.05, T), box(0.16, F2 - 0.12, bw / 2 + 0.011, 0.86, 0.12, 0.05, T)].map((k) => ({ ...k, x: -s * k.x })), 0, 0, (s * Math.PI) / 2));
    const x = s * (bw / 2 - 0.12);
    b.push(box(x, 0, 0.46, 0.34, 0.24, 0.34, C.WARM), box(x, 0.24, 0.46, 0.18, F1 - 0.24, 0.18, T), box(x, 1.2, 0.46, 0.23, 0.1, 0.23, shade(T, 1.4)), brace(x - s * 0.06, 1.72, x - s * 0.46, F1 - 0.02, 0.46, shade(T, 1.25), 0.1));
  }
  const bl = 2.5;
  const bh = 1.45;
  const bd = bw + 0.5;
  b.push(...at([roof(0, F2 - 0.055, 0, bl - 0.04, 0.22, bd + 0.05, C.TILE_D), ...courseRoof(F2 + 0.004, 0, bl, bh, bd, 5, TILE, 0.016, 0.042), roof(0, F2 + bh - 0.14, 0, bl + 0.03, 0.28, 0.38, C.TILE_D), gables(F2 + 0.012, 0, bl, bh, bd, PL)[1]!, ...vergeBoards(F2 + 0.02, 0, bl + 0.05, bh + 0.11, bd + 0.05, T, 0.13).filter((k) => k.x > 0), ...at(gableFrame(F2 + 0.05, bl / 2 + 0.03, bh * 0.78, bd * 0.78, T), 0, 0, Math.PI / 2)], 0, 0.6 + 0.2 - bl / 2, -Math.PI / 2));
  q.push(...at(b, bx, bz));
  // The great chimney on the end wall, stepping in as it climbs: two fires, two pots.
  const chx = W / 2 + 0.17;
  const ch = shade(C.WARM_D, 1.08);
  const cap = shade(ch, 1.14);
  q.push(box(chx, 0, 0, 0.6, 1.7, 1.5, ch), box(chx - 0.02, 1.7, 0, 0.56, 0.09, 1.4, cap), box(chx - 0.02, 1.79, 0, 0.52, 1.35, 1.05, ch), box(chx - 0.03, 3.14, 0, 0.48, 0.09, 0.95, cap));
  q.push(...stack(chx - 0.03, 0, 3.23, F2 + RH + 0.62, 0.52, 0.74, ch, 2));
  q.push(...at(stones(r, -0.7, 0.7, 0.3, 1.64, 0.3, ch, 7), chx, 0, Math.PI / 2), ...at(stones(r, -0.48, 0.48, 1.86, 3.1, 0.26, ch, 5), chx - 0.02, 0, Math.PI / 2));
  const p = at(q, 0, z0);

  // The sign on its post: a gilt tankard on a painted board, swinging.
  const px = 2.62;
  const pz = 2.45;
  p.push(box(px, 0, pz, 0.32, 0.18, 0.32, C.STONE_D), box(px, 0.18, pz, 0.14, 2.75, 0.14, T), box(px - 0.5, 2.62, pz, 1.16, 0.1, 0.09, T), brace(px - 0.05, 2.34, px - 0.2, 2.62, pz, shade(T, 1.3), 0.07), cone(px, 2.93, pz, 0.13, 0.18, C.GOLD, 4, Math.PI / 4));
  const hang = 2.62;
  const board: Part[] = [-0.24, 0.24].map((x) => box(px - 0.66 + x, hang - 0.18, pz, 0.025, 0.2, 0.025, C.IRON));
  board.push(box(px - 0.66, hang - 0.86, pz, 0.74, 0.7, 0.05, T), box(px - 0.66, hang - 0.81, pz, 0.64, 0.6, 0.07, 0x7a2f28), ...tankard(px - 0.663, hang - 0.74, pz, 0.44, 0.1, C.GOLD));
  p.push(...swinging(board, hang, 0.86, 0.11));
  // The yard: a trestle table with its benches and mugs, casks by the wall, one tapped on its side.
  const tx = 0.98;
  const tz = 1.86;
  p.push(...thing([box(tx, 0.62, tz, 1.5, 0.07, 0.52, C.TIMBER_L), ...[-0.55, 0.55].map((x) => box(tx + x, 0, tz, 0.09, 0.62, 0.4, T)), box(tx, 0.28, tz, 1.05, 0.06, 0.07, T), ...[[-0.46, 0.1], [-0.08, -0.13], [0.42, 0.08]].flatMap(([x, z]) => [cyl(tx + x!, 0.69, tz + z!, 0.06, 0.13, 0x8a6740, 7), cyl(tx + x!, 0.82, tz + z!, 0.052, 0.025, 0xf6f0de, 7)]), cyl(tx + 0.1, 0.69, tz + 0.04, 0.13, 0.04, C.WARM, 8), blob(tx + 0.1, 0.72, tz + 0.04, 0.2, 0.12, 0.16, 0xb9803f)]));
  for (const s of [-1, 1]) p.push(...thing([box(tx, 0.34, tz + s * 0.52, 1.4, 0.06, 0.24, C.TIMBER_L), ...[-0.52, 0.52].map((x) => box(tx + x, 0, tz + s * 0.52, 0.08, 0.34, 0.2, T))]));
  p.push(...barrel(-2.4, 0.86, 0.66), ...barrel(-2.52, 1.5, 0.58));
  p.push(...thing([box(-2.38, 0, 2.14, 0.5, 0.16, 0.1, T), box(-2.38, 0, 2.56, 0.5, 0.16, 0.1, T), centred({ s: 'cyl', x: -2.38, z: 2.35, w: 0.54, h: 0.66, d: 0.54, c: 0x7b5531, n: 9, rx: Math.PI / 2 }, 0.41), ...[2.13, 2.57].map((z) => centred({ s: 'cyl', x: -2.38, z, w: 0.57, h: 0.05, d: 0.57, c: C.IRON, n: 9, rx: Math.PI / 2 }, 0.41)), rod([-2.38, 0.27, 2.66], [-2.38, 0.27, 2.78], 0.03, C.GOLD, 5)]));
  // Lanterns on the porch posts.
  const lz = z0 + bz + 0.46 + 0.16;
  for (const s of [-1, 1]) p.push(box(bx + s * (bw / 2 - 0.12), 1.86, lz - 0.02, 0.05, 0.05, 0.14, C.IRON), box(bx + s * (bw / 2 - 0.12), 1.56, lz, 0.17, 0.24, 0.17, C.LAMP), box(bx + s * (bw / 2 - 0.12), 1.8, lz, 0.21, 0.06, 0.21, C.IRON), box(bx + s * (bw / 2 - 0.12), 1.51, lz, 0.2, 0.05, 0.2, C.IRON));
  const top = F2 + RH + 1.0;
  return { parts: litPanes(p), lights: [[bx + bw / 2, 1.6, lz + 0.1], [1.0, 1.4, 0.9]], fx: [-0.14, 0.14].map((s) => ({ k: 'smoke', p: [chx - 0.03, top, z0 + s], size: 1.05, when: 'hearth' })) };
}

/** Drawn, not yet built by anyone: `BUILDABLE`, the menu and the sim don't know them (9c). */
export const civicModels = { church: church(), tavern: tavern() } satisfies Record<string, Model>;
