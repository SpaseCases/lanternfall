// The keep, level 4 of the main building (redrawn in the buildings pass, owner: "the keep
// building I know could use some work", "not clipping is a primary priority"). A great tower
// inside the same 3 × 3 footprint: a stepped foot, a stone body between four round turrets, a
// recessed gate under an arch, tall hall windows, a fighting parapet on corbels, and a slate-roofed
// upper hall with stepped gables, dormers and chimneys. One stair turret stands taller and flies
// the banner, so it reads from every side. The door stays on +z with its steps and lanterns.

import type { Part } from '../props.ts';
import { at, barrel, box, C, cone, crate, cyl, lanternPost, roof, shade } from './kit.ts';
import { flag, hung } from './moving.ts';
import { archHole, archWindow, ashlar, centred, courseRoof, disc, drumStones, loop, loopHole, merlons, onDrum, type Hole } from './masonry.ts';

const B = 2.2; // the body's half width
const T = 2.24; // turret centres
const TR = 0.68; // turret radius
const N = 12; // sides of a turret
const FOOT = 0.72; // top of the stepped foot, the door's floor
const PAR = 6.3; // the parapet's floor

const TRIM = C.STONE_L;
const BODY = C.STONE;

/** A round corner turret: foot, shaft with a ring at each floor, a corbelled head with loops, and a coursed slate cone. */
function turret(sx: number, sz: number, seed: number, head: number): Part[] {
  const x = sx * T;
  const z = sz * T;
  const p: Part[] = [
    cyl(x, 0, z, 0.76, 0.42, C.STONE_D, N),
    cyl(x, 0.42, z, 0.76, 0.5, shade(C.STONE_D, 1.1), N, 0.92),
    cyl(x, 0.9, z, TR, head - 0.9, BODY, N),
    cyl(x, 3.18, z, TR + 0.05, 0.14, TRIM, N),
    cyl(x, 5.86, z, TR + 0.05, 0.14, TRIM, N),
    // The head steps out in two rings under a drum.
    cyl(x, head - 0.42, z, TR + 0.02, 0.24, C.STONE_D, N, 1.13),
    cyl(x, head - 0.18, z, TR + 0.13, 0.18, TRIM, N),
    cyl(x, head, z, TR + 0.1, 1.05, BODY, N),
    cyl(x, head + 1.05, z, TR + 0.16, 0.12, C.STONE_D, N),
  ];
  // Loops on the outward face, one to a floor, stepped round as a stair would light them.
  const out = Math.round((Math.atan2(sx, sz) / (Math.PI * 2)) * N - 0.5 + N) % N;
  const lit: [number, number][] = [[out, 1.75], [(out + 1) % N, 4.25]];
  if (head > 8) lit.push([(out + N - 1) % N, 6.75]);
  for (const [f, y] of lit) p.push(...onDrum(loop(0, y, 0, 0.62, TRIM), x, z, TR, N, f));
  for (let k = 0; k < 4; k++) p.push(...onDrum([box(0, head + 0.3, 0.005, 0.2, 0.5, 0.05, C.WINDOW), box(0, head + 0.22, 0.02, 0.32, 0.08, 0.1, TRIM)], x, z, TR + 0.1, N, (out + k * 3) % N));
  // Faces turned into the body carry no stones.
  const inward = (f: number): boolean => {
    const a = ((f + 0.5) / N) * Math.PI * 2;
    const px = x + Math.sin(a) * TR;
    const pz = z + Math.cos(a) * TR;
    return Math.abs(px) < B + 0.12 && Math.abs(pz) < B + 0.12;
  };
  p.push(...drumStones(seed, x, z, TR, N, 1.0, head - 0.5, 0.2, (f, y) => inward(f) || (y > 2.75 && y < 3.35) || (y > 5.45 && y < 6.05) || lit.some(([g, ly]) => g === f && y + 0.34 > ly - 0.08 && y < ly + 0.72)));
  // The cone, in three courses, and a finial.
  const y = head + 1.17;
  for (let k = 0; k < 3; k++) {
    const f = k * 0.3;
    p.push(cone(x, y + f * 2.3 + k * 0.03, z, 0.98 * (1 - f) + 0.02 * k, 2.3 * (1 - f), shade(C.SLATE, [1, 0.9, 1.1][k]!), N));
  }
  p.push(cyl(x, y + 2.2, z, 0.035, 0.5, C.IRON, 4), cone(x, y + 2.66, z, 0.08, 0.2, C.GOLD, 5));
  return p;
}

/** The gate: piers and an arch of cut stones standing out from the wall, a door set back inside, a shield above. */
function portal(): Part[] {
  const p: Part[] = [];
  const W = 0.62; // half the opening
  const SPRING = 2.2;
  const Z0 = B;
  const Z1 = B + 0.42;
  const zc = (Z0 + Z1) / 2 - 0.05;
  const dp = Z1 - Z0 + 0.1;
  for (const s of [-1, 1]) {
    p.push(box(s * (W + 0.21), FOOT, zc, 0.42, 3.42 - FOOT, dp, BODY));
    p.push(box(s * (W + 0.21), 0, zc + 0.04, 0.54, FOOT + 0.03, dp + 0.08, C.STONE_D));
    p.push(box(s * (W + 0.21), SPRING - 0.14, zc + 0.03, 0.5, 0.14, dp, TRIM)); // impost
    // Behind the arch stones: what fills the corners over the curve.
    p.push(box(s * (W - 0.09), SPRING + 0.44, zc - 0.04, 0.2, 0.6, dp - 0.08, BODY), box(s * (W - 0.03), SPRING + 0.28, zc - 0.045, 0.1, 0.2, dp - 0.09, BODY));
  }
  p.push(box(0, SPRING + 0.8, zc - 0.03, W * 2 + 0.02, 0.44, dp - 0.06, BODY));
  // Seven wedge stones round the arch, the keystone longer.
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * Math.PI - Math.PI / 2;
    const key = i === 3;
    const len = key ? 0.36 : 0.27;
    const R = W + len / 2 - 0.02;
    p.push(centred({ s: 'box', x: Math.sin(a) * R, z: zc + (key ? 0.045 : 0.025), w: 0.29, h: len, d: dp - (key ? 0.02 : 0.03), c: shade(TRIM, i % 2 ? 0.9 : 1), rz: -a }, SPRING + Math.cos(a) * R));
  }
  // A coping over it, and the town's shield on the wall above.
  p.push(box(0, 3.42, zc + 0.02, W * 2 + 1.0, 0.12, dp + 0.06, TRIM));
  p.push(roof(0, 3.54, zc - 0.01, dp - 0.02, 0.62, W * 2 + 0.8, C.SLATE, Math.PI / 2), roof(0, 3.54, zc + 0.02, dp - 0.01, 0.4, W * 2 + 0.2, BODY, Math.PI / 2));
  p.push(box(0, 3.62, Z1 + 0.05, 0.26, 0.24, 0.06, C.BANNER), box(0, 3.64, Z1 + 0.07, 0.06, 0.2, 0.05, C.GOLD));
  // The door: two planked leaves with an arched head, straps and studs, set back in the opening.
  p.push({ ...box(0, FOOT, B + 0.03, W * 2, SPRING - FOOT, 0.1, C.DOOR), door: true }, disc(0, SPRING, B + 0.03, W, 0.1, C.DOOR, 14));
  p.push(box(0, FOOT, B + 0.06, 0.04, SPRING - FOOT + W - 0.04, 0.06, shade(C.DOOR, 0.6)));
  for (const s of [-1, 1]) {
    for (const x of [0.21, 0.42]) p.push(box(s * x, FOOT, B + 0.057, 0.018, SPRING - FOOT, 0.06, shade(C.DOOR, 0.72)));
    for (const y of [1.0, 1.9]) p.push(box(s * 0.33, y, B + 0.066, 0.5, 0.07, 0.06, C.IRON));
    p.push(box(s * 0.1, 1.42, B + 0.07, 0.05, 0.16, 0.06, C.GOLD));
  }
  // Steps, the top one running in between the piers to the door.
  p.push(box(0, 0, 2.52, 1.23, FOOT + 0.005, 0.5, TRIM), box(0, 0, 2.76, 1.36, 0.48, 0.24, shade(TRIM, 0.94)), box(0, 0, 2.86, 1.5, 0.24, 0.28, shade(TRIM, 0.88)));
  return p;
}

/** The banners either side of the hall windows: a rod, cloth with a gilt band, two tails. */
function banner(x: number, y: number, z: number, h: number): Part[] {
  const cloth = [
    box(x, y - h, z + 0.09, 0.44, h, 0.03, C.BANNER),
    box(x, y - 0.34, z + 0.09, 0.448, 0.08, 0.045, C.GOLD),
    box(x, y - h * 0.72, z + 0.09, 0.16, 0.24, 0.045, C.GOLD),
    ...[-1, 1].map((s) => box(x + s * 0.14, y - h - 0.2, z + 0.09, 0.16, 0.2, 0.03, C.BANNER)),
  ];
  return [
    box(x, y, z + 0.09, 0.56, 0.05, 0.05, C.TIMBER),
    ...hung(cloth, y, h + 0.2, 0.025, x),
    ...[-1, 1].map((s) => box(x + s * 0.24, y - 0.02, z + 0.03, 0.05, 0.09, 0.12, C.IRON)),
  ];
}

export function keepParts(): Part[] {
  const p: Part[] = [
    // The foot, in two steps; the body; a string course at each floor.
    box(0, 0, 0, 4.92, 0.36, 4.92, C.STONE_D),
    box(0, 0.36, 0, 4.72, 0.36, 4.72, shade(C.STONE_D, 1.12)),
    box(0, FOOT, 0, B * 2, PAR - FOOT, B * 2, BODY),
    box(0, FOOT, 0, B * 2 + 0.05, 0.2, B * 2 + 0.05, C.DAMP),
    box(0, 3.2, 0, B * 2 + 0.12, 0.12, B * 2 + 0.12, TRIM),
    box(0, PAR - 0.02, 0, B * 2 - 0.1, 0.06, B * 2 - 0.1, C.STONE_D),
  ];
  for (const [i, [sx, sz]] of ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).entries()) p.push(...turret(sx, sz, 301 + i, i === 3 ? 9.1 : 7.35));
  // The banner on the tall stair turret.
  p.push(cyl(-T, 12.4, -T, 0.045, 1.9, C.TIMBER, 5), ...flag(-T + 0.03, 13.4, -T, 1.1, 0.7), cone(-T, 14.3, -T, 0.09, 0.18, C.GOLD, 5));

  // Four faces between the turrets: 3 m of wall each.
  const HALF = 1.5;
  /** One face: openings, blocks round them, corbels and the parapet. */
  const face = (ry: number, seed: number, parts: Part[], holes: Hole[]): void => {
    const q: Part[] = [...parts, ...ashlar(seed, -HALF, HALF, 1.0, 3.14, B, holes, 0.5, 0.42), ...ashlar(seed + 20, -HALF, HALF, 3.4, 5.6, B, holes, 0.5, 0.42)];
    // Corbels, a course on them, the parapet and its merlons.
    for (let i = 0; i < 7; i++) q.push(box(-1.38 + i * 0.46, 5.66, B + 0.11, 0.2, 0.2, 0.22, C.STONE_D), box(-1.38 + i * 0.46, 5.86, B + 0.14, 0.22, 0.2, 0.28, BODY));
    q.push(box(0, 6.06, B + 0.13, 3.2, 0.14, 0.32, TRIM), box(0, 6.2, B + 0.13, 3.2, 0.52, 0.26, BODY));
    q.push(...merlons(-1.2, 1.2, 4, 6.72, B + 0.13, 0.46, 0.5, 0.26, BODY, TRIM));
    p.push(...at(q, 0, 0, ry));
  };
  const hall = (x: number): Part[] => archWindow(x, 3.98, B, 0.5, 0.95, TRIM);
  const hallHole = (x: number): Hole => archHole(x, 3.98, 0.5, 0.95);
  // Front: the gate, two hall windows, the banners.
  face(0, 311, [...portal(), ...hall(-0.42), ...hall(0.42), ...banner(-1.16, 5.5, B, 1.5), ...banner(1.16, 5.5, B, 1.5)], [[-1.2, 1.2, 0, 4.2], hallHole(-0.42), hallHole(0.42), [-1.46, -0.86, 3.6, 5.62], [0.86, 1.46, 3.6, 5.62]]);
  // Right: three hall windows over a store under a slate lean-to, so the side reads even from straight on.
  const store: Part[] = [];
  const lean = 0.42;
  store.push(centred({ s: 'box', x: 0, z: B + 0.37, w: 2.5, h: 0.08, d: 0.9, c: C.SLATE, rx: lean }, 2.12), box(0, 2.3, B + 0.05, 2.44, 0.1, 0.14, C.TIMBER), box(0, 1.76, B + 0.68, 2.36, 0.12, 0.12, C.TIMBER));
  for (const s of [-1, 1]) store.push(box(s * 1.1, 0, B + 0.68, 0.13, 1.78, 0.13, C.TIMBER), box(s * 1.1, 1.78, B + 0.34, 0.1, 0.1, 0.68, C.TIMBER));
  face(Math.PI / 2, 312, [...store, ...hall(-0.95), ...hall(0), ...hall(0.95)], [[-1.32, 1.32, 1.7, 2.5], hallHole(-0.95), hallHole(0), hallHole(0.95)]);
  // Back: one great window over two loops.
  face(Math.PI, 313, [...archWindow(0, 3.85, B, 0.8, 0.95, TRIM), ...loop(-0.95, 4.0, B, 0.8, TRIM, true), ...loop(0.95, 4.0, B, 0.8, TRIM, true), ...loop(-0.6, 1.6, B, 0.8, TRIM), ...loop(0.6, 1.6, B, 0.8, TRIM)], [archHole(0, 3.85, 0.8, 0.95), loopHole(-0.95, 4.0, 0.8, true), loopHole(0.95, 4.0, 0.8, true), loopHole(-0.6, 1.6, 0.8), loopHole(0.6, 1.6, 0.8)]);
  // Left: a small timber closet carried on beams, a window beside it, loops below.
  const closet: Part[] = [box(0.62, 3.9, B + 0.27, 0.9, 1.35, 0.56, C.TIMBER_L), box(0.62, 3.78, B + 0.28, 1.0, 0.12, 0.62, C.TIMBER), box(0.62, 5.2, B + 0.28, 1.0, 0.1, 0.62, C.TIMBER)];
  for (const s of [-1, 1]) closet.push(box(0.62 + s * 0.44, 3.9, B + 0.53, 0.1, 1.3, 0.1, C.TIMBER), box(0.62 + s * 0.3, 3.5, B + 0.12, 0.14, 0.28, 0.24, C.STONE_D));
  for (let i = 0; i < 4; i++) closet.push(box(0.35 + i * 0.18, 3.92, B + 0.553, 0.018, 1.27, 0.01, C.TIMBER));
  closet.push(box(0.62, 4.4, B + 0.565, 0.23, 0.36, 0.03, C.WINDOW), centred({ s: 'box', x: 0.62, z: B + 0.3, w: 1.1, h: 0.07, d: 0.78, c: C.SLATE, rx: 0.42 }, 5.47));
  face(-Math.PI / 2, 314, [...closet, ...hall(-0.7), ...loop(-0.7, 1.7, B, 0.7, TRIM), ...loop(0.7, 1.7, B, 0.7, TRIM)], [[0.05, 1.2, 3.45, 5.75], hallHole(-0.7), loopHole(-0.7, 1.7, 0.7), loopHole(0.7, 1.7, 0.7)]);

  // The upper hall, set back behind the parapet: windows, stepped gables, slate, dormers, chimneys.
  const UW = 3.0; // along x
  const UD = 2.7;
  const EAVE = 7.75;
  const RISE = 2.25;
  p.push(box(0, PAR, 0, UW, EAVE - PAR, UD, shade(BODY, 1.08)), box(0, EAVE - 0.14, 0, UW + 0.02, 0.12, UD + 0.12, TRIM));
  for (const ry of [0, Math.PI]) {
    const q: Part[] = [];
    for (const x of [-0.95, 0, 0.95]) q.push(box(x, 6.86, UD / 2 + 0.02, 0.46, 0.6, 0.07, TRIM), box(x, 6.92, UD / 2 + 0.035, 0.32, 0.48, 0.06, C.WINDOW), box(x, 6.92, UD / 2 + 0.05, 0.035, 0.48, 0.05, TRIM));
    p.push(...at(q, 0, 0, ry));
  }
  p.push(...courseRoof(EAVE - 0.02, 0, UW - 0.1, RISE, UD + 0.3, 5, C.SLATE));
  p.push(box(0, EAVE + RISE + 0.01, 0, UW - 0.24, 0.12, 0.14, C.SLATE_D));
  // Stepped gables: each step stands a little over the slates behind it.
  const STEPS = 5;
  for (const sx of [-1, 1]) {
    const x = sx * (UW / 2 + 0.02);
    for (let i = 0; i < STEPS; i++) {
      const w = (UD + 0.42) * (1 - i / STEPS) + 0.06;
      const y = EAVE - 0.05 + i * (RISE / STEPS);
      p.push(box(x, y, 0, 0.26, RISE / STEPS + 0.14, w, shade(BODY, 1.08)), box(x, y + RISE / STEPS + 0.14, 0, 0.32, 0.05, w + 0.05, TRIM));
    }
    p.push(...at(archWindow(0, 8.1, 0, 0.34, 0.5, TRIM), x + sx * 0.13, 0, (sx * Math.PI) / 2));
    // A chimney standing on each gable's top step, in the middle, so both ends read even.
    p.push(box(x, EAVE + RISE + 0.12, 0, 0.42, 0.98, 0.78, BODY), box(x, EAVE + RISE + 0.34, 0, 0.5, 0.08, 0.86, TRIM), box(x, EAVE + RISE + 1.06, 0, 0.54, 0.12, 0.9, TRIM));
    for (const dz of [-0.2, 0.2]) p.push(cyl(x, EAVE + RISE + 1.17, dz, 0.1, 0.28, C.TILE_D, 6));
  }
  // The town's flag over the hall, on the ridge: it flies between the chimneys, clear of the smoke of both.
  const FX = -0.35;
  p.push(box(FX, EAVE + RISE - 0.02, 0, 0.3, 0.3, 0.3, TRIM), cyl(FX, EAVE + RISE + 0.2, 0, 0.05, 2.7, C.TIMBER, 6), ...flag(FX + 0.04, EAVE + RISE + 1.88, 0, 1.15, 0.86), cone(FX, EAVE + RISE + 2.88, 0, 0.1, 0.22, C.GOLD, 5));
  // Dormers, front and back.
  for (const ry of [0, Math.PI]) {
    const q: Part[] = [];
    for (const x of [-0.62, 0.62]) {
      q.push(box(x, EAVE + 0.2, 0.98, 0.52, 0.62, 0.5, shade(BODY, 1.08)), box(x, EAVE + 0.3, 1.24, 0.28, 0.4, 0.05, C.WINDOW), box(x, EAVE + 0.24, 1.25, 0.4, 0.06, 0.09, TRIM));
      q.push(roof(x, EAVE + 0.8, 0.86, 0.95, 0.42, 0.72, shade(C.SLATE, 0.86), Math.PI / 2));
    }
    p.push(...at(q, 0, 0, ry));
  }
  // At the door: the lantern posts where they were; stores under the lean-to.
  p.push(...lanternPost(-1.35, 2.87), ...lanternPost(1.35, 2.87));
  p.push(...barrel(2.73, 0.72), ...barrel(2.73, 0.2, 0.55), ...crate(2.72, -0.42, 0.44, 0.1), ...crate(2.72, -0.42, 0.32, 0.5, 0.44));
  return p;
}
