// 7f: the main building's first three levels (the keep is the fourth, keep.ts) and the scaffold
// round one being raised. Each fills the keep's 3 × 3 footprint (±3 m), door or open side toward
// +z. Round 2 (owner: "especially the other keep starting points before you upgrade it to the keep"):
// one town growing up, with the same red and gilt flag, arms and porch from the camp to the keep. Buildings pass: everything stands within SEAT of the middle, so the scaffold clears it.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, barrel, blob, box, C, cone, crate, cyl, lanternPost, log, rng, roof, shade, thing } from './kit.ts';
import { archHole, archWindow, ashlar, centred, courseRoof, disc, drumStones, loop, onDrum, quoins, type Hole } from './masonry.ts';
import { pointCover } from './roofing.ts';
import { flag, flames, hung, litPanes } from './moving.ts';
import { brace, crest, flagPole, gableFrame, gables, ladder, rod, roundShield, vergeBoards } from './timber.ts';

const CANVAS = 0xd9ccb0;
const CANVAS_D = 0xb9aa8a;
/** The scaffold's poles stand here; its planks reach in to SCAFFOLD - 0.17. */
const SCAFFOLD = 2.82;

/** A ridge tent: canvas over a ridge pole on two uprights, a red stripe at each end, its door at the +x end. */
function ridgeTent(x: number, z: number, len: number, wid: number, h: number, ry: number, c: number): Part[] {
  const q: Part[] = [
    roof(0, 0, 0, len, h, wid, c),
    roof(0, h - 0.18, 0, len + 0.06, 0.2, 0.3, C.BANNER), // the ridge band
    cyl(len / 2 + 0.02, 0, 0, 0.035, h + 0.25, C.TIMBER, 4),
    cyl(-len / 2 - 0.02, 0, 0, 0.035, h + 0.25, C.TIMBER, 4),
    roof(len / 2 + 0.01, 0, 0, 0.03, h * 0.7, wid * 0.42, C.WINDOW), // the open door
    box(len / 2 + 0.12, 0, wid * 0.24, 0.04, h * 0.42, 0.24, shade(c, 0.92), 0.5), // a flap tied back
  ];
  for (const sx of [-1, 1]) q.push(roof(sx * (len / 2 - 0.16), 0, 0, 0.16, h + 0.012, wid + 0.03, C.BANNER));
  // Pegs at the corners.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.push(box(sx * (len / 2 + 0.14), 0, sz * (wid / 2 + 0.12), 0.06, 0.18, 0.06, C.LOG));
  return at(q, x, z, ry);
}

/** A round striped tent: canvas and red in turn on its wall and roof, a scalloped valance, guy ropes. The front (+z) is left open for the door. */
function pavilion(x: number, z: number, r: number, wall: number, rise: number): Part[] {
  const n = 12;
  const R = r + 0.2;
  const q: Part[] = [cyl(0, 0, 0, r, wall, CANVAS, n), cone(0, wall - 0.03, 0, R, rise, shade(CANVAS, 1.04), n), cyl(0, wall - 0.13, 0, R - 0.03, 0.1, CANVAS_D, n)];
  const side = 2 * R * Math.sin(Math.PI / n);
  const flat = R * Math.cos(Math.PI / n);
  const slope = Math.hypot(rise, flat);
  const lean = Math.atan2(flat, rise);
  for (let f = 0; f < n; f++) {
    const a = ((f + 0.5) / n) * Math.PI * 2;
    const front = f === 0 || f === n - 1;
    const odd = f % 2 === 1;
    // A red panel on every other face of the roof: a thin triangle lying on the canvas.
    if (odd) q.push(centred({ s: 'roof', x: Math.sin(a) * (flat / 2 + 0.006), z: Math.cos(a) * (flat / 2 + 0.006), w: 0.03, h: slope, d: side, c: C.BANNER, rz: lean, ry: a - Math.PI / 2 }, wall - 0.03 + rise / 2 + 0.004));
    if (!front && odd) q.push(...onDrum([box(0, 0.02, 0, 2 * r * Math.sin(Math.PI / n) * 0.96, wall - 0.12, 0.03, C.BANNER)], 0, 0, r, n, f));
    // The valance: a tongue of cloth under each face, red and cream in turn, stirring in the wind.
    q.push(...at(hung([box(0, wall - 0.24, 0, side * 0.86, 0.22, 0.025, odd ? shade(CANVAS, 1.05) : C.BANNER)], wall - 0.02, 0.22, 0.02, f), Math.sin(a) * (flat - 0.02), Math.cos(a) * (flat - 0.02), a));
    // Guy ropes to pegs, left off the front.
    if (f % 3 === 1 && Math.cos(a) < 0.8) q.push(rod([Math.sin(a) * (flat - 0.04), wall - 0.03, Math.cos(a) * (flat - 0.04)], [Math.sin(a) * (R + 0.26), 0.08, Math.cos(a) * (R + 0.26)], 0.012, C.ROPE, 3), box(Math.sin(a) * (R + 0.27), 0, Math.cos(a) * (R + 0.27), 0.06, 0.16, 0.06, C.LOG, a));
  }
  return at(q, x, z);
}

/** A stack of logs lying along x (before `at`), each row resting in the one below. */
function logStack(rows: readonly number[], len: number, rad: number, r: () => number): Part[] {
  const p: Part[] = [];
  for (const [row, n] of rows.entries()) for (let i = 0; i < n; i++) p.push(log(0, row * rad * 1.76, (i - (n - 1) / 2) * rad * 2.06, rad, len - r() * 0.05, shade(C.LOG, 0.86 + r() * 0.28), 0, 7));
  return p;
}

/** Level 0: the camp. A striped pavilion and two tents round a cooking fire, the town's first flag, a stake fence, stores under a lean-to. */
export function seatCamp(): Model {
  const r = rng(91);
  const p: Part[] = [cyl(0, 0, 0, 2.95, 0.03, shade(C.SOIL, 0.9), 14), cyl(0, 0.02, 0.4, 1.4, 0.02, shade(C.SOIL, 0.75), 10)];
  // The pavilion at the back, its door open behind tied flaps, a rug before it, the flag on its peak.
  const pz = -1.2;
  p.push(...pavilion(0, pz, 1.1, 1.36, 1.35));
  p.push(box(0, 0, pz + 1.04, 0.62, 1.08, 0.12, C.WINDOW), box(0, 1.08, pz + 1.05, 0.74, 0.09, 0.13, C.GOLD));
  for (const s of [-1, 1]) p.push(box(s * 0.4, 0, pz + 1.16, 0.19, 1.1, 0.05, CANVAS_D, s * 0.6), box(s * 0.4, 0.5, pz + 1.16, 0.2, 0.06, 0.065, C.GOLD, s * 0.6));
  p.push(box(0, 0.02, pz + 1.5, 0.66, 0.03, 0.44, C.BANNER), box(0, 0.02, pz + 1.5, 0.56, 0.036, 0.34, C.GOLD), box(0, 0.02, pz + 1.5, 0.5, 0.042, 0.28, C.BANNER));
  p.push(cyl(0, 2.55, pz, 0.035, 1.15, C.TIMBER, 5), ...flag(0.03, 3.2, pz, 0.62, 0.4), cone(0, 3.7, pz, 0.07, 0.18, C.GOLD, 5));
  // Two ridge tents either side, their doors turned toward the fire and the front.
  p.push(...ridgeTent(-1.82, 0.28, 1.6, 1.25, 1.22, -1.27, CANVAS), ...ridgeTent(1.82, 0.28, 1.6, 1.25, 1.18, -1.87, shade(CANVAS, 0.95)));
  // The cooking fire: a ring of stones, a pot on a chain from a tripod, logs to sit on.
  const fz = 0.85;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    p.push(box(Math.cos(a) * 0.46, 0, fz + Math.sin(a) * 0.46, 0.18, 0.15 + r() * 0.05, 0.2, shade(C.STONE_D, 0.9 + r() * 0.2), -a));
  }
  p.push(cyl(0, 0.02, fz, 0.34, 0.05, 0x2a2420, 8), log(0, 0.05, fz, 0.05, 0.5, 0x3a2414, 0.5, 5), log(0, 0.08, fz, 0.05, 0.5, 0x3a2414, -0.9, 5), ...flames(0, 0.07, fz, 0.22, 0.44));
  for (const a of [0.5, 2.6, 4.7]) p.push(rod([Math.sin(a) * 0.66, 0.02, fz + Math.cos(a) * 0.66], [Math.sin(a) * -0.05, 1.5, fz + Math.cos(a) * -0.05], 0.03, C.TIMBER));
  p.push(cyl(0, 0.92, fz, 0.012, 0.5, C.IRON, 3), cyl(0, 0.62, fz, 0.15, 0.24, C.IRON, 8, 1.25), cyl(0, 0.86, fz, 0.205, 0.035, shade(C.IRON, 1.25), 8));
  p.push(log(0.1, 0.02, 1.78, 0.13, 1.1, C.LOG, 0.12), log(-0.98, 0.02, 1.66, 0.12, 0.7, shade(C.LOG, 0.92), -0.6));
  // The town's flag, front left, over a stand of spears with a shield against it.
  p.push(...flagPole(-1.75, 2.2, 4.3, 1.2));
  for (const a of [0.3, 2.4, 4.5]) p.push(rod([-2.32 + Math.sin(a) * 0.24, 0.02, 1.45 + Math.cos(a) * 0.24], [-2.32 - Math.sin(a) * 0.06, 1.62, 1.45 - Math.cos(a) * 0.06], 0.02, C.TIMBER_L, 4), rod([-2.32 - Math.sin(a) * 0.06, 1.61, 1.45 - Math.cos(a) * 0.06], [-2.32 - Math.sin(a) * 0.1, 1.84, 1.45 - Math.cos(a) * 0.1], 0.035, 0xb7bcc2, 4));
  // Stores under a lean-to, front right: a canvas sheet from two low posts up to two tall ones.
  p.push(box(1.7, 0, 2.06, 1.45, 0.06, 0.9, C.TIMBER_L));
  for (const x of [1.05, 2.35]) p.push(cyl(x, 0, 1.67, 0.035, 1.06, C.TIMBER, 5), cyl(x, 0, 2.45, 0.035, 1.36, C.TIMBER, 5));
  p.push(centred({ s: 'box', x: 1.7, z: 2.06, w: 1.55, h: 0.04, d: 1.0, c: CANVAS_D, rx: -0.366 }, 1.22), centred({ s: 'box', x: 1.7, z: 2.06, w: 0.3, h: 0.05, d: 1.01, c: C.BANNER, rx: -0.366 }, 1.22));
  p.push(...crate(1.3, 1.97, 0.4, 0.06, 0.06), ...crate(1.3, 1.97, 0.28, 0.5, 0.46), ...at(thing([blob(0, 0.03, 0, 0.32, 0.34, 0.32, 0xb8a072), blob(-0.02, 0.03, 0.27, 0.3, 0.28, 0.26, 0xa89062)]), 2.23, 1.95), ...barrel(1.81, 2.16, 0.55));
  p.push(...at(logStack([3, 2, 1], 0.5, 0.09, r), 1.72, -1.5));
  // The first defence: sharpened stakes round the back and sides, bound by two rails.
  const STAKES = 27;
  for (let i = 0; i < STAKES; i++) {
    const a = Math.PI * (0.97 + (i / (STAKES - 1)) * 1.06);
    const h = 0.98 + r() * 0.2;
    const c = shade(C.LOG, 0.86 + r() * 0.24);
    const [x, z] = [Math.cos(a) * 2.6, Math.sin(a) * 2.6];
    p.push(cyl(x, 0, z, 0.115, h, c, 6), cone(x, h - 0.005, z, 0.115, 0.24, shade(c, 1.2), 6));
  }
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.97 + ((i + 0.5) / 9) * 1.06);
    p.push(box(Math.cos(a) * 2.45, 0.62, Math.sin(a) * 2.45, 1.0, 0.09, 0.05, C.TIMBER, -a + Math.PI / 2));
  }
  p.push(...lanternPost(-0.8, 2.5, 1.8));
  return { parts: litPanes(p), lights: [[0, 0.5, fz], [-0.8, 1.62, 2.5]], fx: [{ k: 'fire', p: [0, 0.2, fz], size: 0.42 }, { k: 'smoke', p: [0, 1.05, fz], size: 0.6 }] };
}

/** Level 1: the hall. A great timber hall on a stone foot under steep thatch: shields along its walls, carved gables with crossed horns, a porch, a louvre on the ridge. */
export function seatHall(): Model {
  const r = rng(92);
  const L = 4.5; // along x
  const D = 2.9;
  const SILL = 0.5;
  const H = 2.2; // eaves
  const T = C.TIMBER;
  const p: Part[] = [box(0, 0, 0, L + 0.3, 0.2, D + 0.3, C.STONE_D), box(0, 0.2, 0, L + 0.18, SILL - 0.2, D + 0.18, C.STONE), box(0, SILL - 0.02, 0, L + 0.24, 0.07, D + 0.24, C.STONE_L)];
  for (const ry of [0, Math.PI]) p.push(...at(ashlar(121 + ry, -L / 2 + 0.05, L / 2 - 0.05, 0.2, SILL - 0.02, D / 2 + 0.09, ry === 0 ? [[-0.85, 0.85, 0, 1]] : [], 0.8, 0.28), 0, 0, ry));
  for (const ry of [-Math.PI / 2, Math.PI / 2]) p.push(...at(ashlar(125 + ry, -D / 2 + 0.05, D / 2 - 0.05, 0.2, SILL - 0.02, L / 2 + 0.09, [], 0.8, 0.28), 0, 0, ry));
  // Walls of upright planks between stout posts, a rail at sill height, a plate under the eaves.
  p.push(box(0, SILL + 0.05, 0, L, H - SILL - 0.05, D, C.TIMBER_L));
  const wall = (len: number, out: number, posts: readonly number[], ry: number, open: readonly Hole[]): void => {
    const q: Part[] = [];
    const n = Math.round(len / 0.2);
    for (let i = 0; i <= n; i++) {
      const x = -len / 2 + 0.1 + (i * (len - 0.2)) / n;
      if (posts.some((a) => Math.abs(a - x) < 0.12) || open.some(([a, b]) => x > a && x < b)) continue;
      q.push(box(x, SILL + 0.2, out + 0.004, 0.02, H - SILL - 0.34, 0.01, shade(T, 0.8)));
    }
    for (const x of posts) q.push(box(x, SILL + 0.05, out + 0.035, 0.2, H - SILL - 0.05, 0.12, T), box(x, H - 0.42, out + 0.05, 0.27, 0.13, 0.14, shade(T, 1.25)));
    p.push(...at(q, 0, 0, ry));
  };
  const long = [-L / 2 + 0.1, -1.08, 1.08, L / 2 - 0.1];
  const wide = [-D / 2 + 0.1, 0, D / 2 - 0.1];
  wall(L, D / 2, long, 0, [[-0.8, 0.8, 0, 9], [-1.98, -1.32, 0, 9], [1.32, 1.98, 0, 9]]);
  wall(L, D / 2, [-L / 2 + 0.1, -1.08, 0, 1.08, L / 2 - 0.1], Math.PI, []);
  for (const sx of [-1, 1]) wall(D, L / 2, wide, (sx * Math.PI) / 2, []);
  p.push(box(0, H - 0.12, 0, L + 0.24, 0.14, D + 0.24, shade(T, 0.9)));
  // Raking struts prop the long back wall, and painted shields hang between the posts.
  for (const x of [-1.62, -0.54, 0.54, 1.62]) p.push(...at(roundShield(x, 1.36, D / 2 + 0.03, 0.3, [C.BANNER, 0x2f4a6b][Math.round(x * 2) & 1]!, C.CHARGE), 0, 0, Math.PI));
  for (const x of [-1.08, 0, 1.08]) p.push(rod([x, 0.02, -D / 2 - 0.75], [x, 1.68, -D / 2 - 0.08], 0.07, T, 6));
  for (const sx of [-1, 1]) for (const z of [-0.68, 0.68]) p.push(...at(roundShield(sx * z, 1.36, L / 2 + 0.03, 0.3, z * sx > 0 ? C.BANNER : 0x2f4a6b, C.CHARGE), 0, 0, (sx * Math.PI) / 2));
  // Steep thatch, ridge along x, in courses with a cap laid over and pinned with hazel rods.
  const RH = 2.4;
  const RW = L + 0.45;
  const RD = D + 1.3;
  p.push(roof(0, H - 0.12, 0, RW - 0.06, 0.4, RD + 0.1, C.THATCH_D), ...courseRoof(H - 0.05, 0, RW, RH, RD, 5, C.THATCH, 0.03, 0.06));
  p.push(roof(0, H + RH - 0.42, 0, RW + 0.05, 0.7, 1.0, C.THATCH_D));
  // Gables: planks, a frame, a slatted window, carved boards along the verge ending in crossed horns with gilt tips.
  p.push(...gables(H - 0.05, 0, RW, RH, RD, C.TIMBER_L), ...vergeBoards(H - 0.02, 0, RW + 0.06, RH + 0.2, RD + 0.12, shade(T, 1.12), 0.2));
  const gz = RW / 2 + 0.03;
  for (const sx of [-1, 1]) {
    const g = gableFrame(H + 0.03, gz, RH * 0.78, RD * 0.78, T, true);
    g.push(box(0, H + 0.2, gz + 0.004, 0.5, 0.5, 0.05, shade(T, 1.25)), box(0, H + 0.25, gz + 0.012, 0.38, 0.4, 0.05, C.WINDOW));
    for (const y of [0.34, 0.45, 0.56]) g.push(box(0, H + y, gz + 0.02, 0.4, 0.035, 0.06, T));
    p.push(...at(g, 0, 0, (sx * Math.PI) / 2));
    for (const s of [-1, 1]) {
      // Each horn runs on from the verge board, up past the ridge.
      const x = sx * (RW / 2 + 0.075 + s * 0.012);
      const lean = Math.atan2(RD / 2, RH);
      const c = s > 0 ? T : shade(T, 1.12);
      p.push(centred({ s: 'box', x, z: s * 0.2, w: 0.07, h: 0.86, d: 0.14, c, rx: s * lean }, H + RH + 0.38), centred({ s: 'box', x, z: s * 0.52, w: 0.075, h: 0.14, d: 0.15, c: C.GOLD, rx: s * lean }, H + RH + 0.38 + 0.32 / Math.tan(lean)));
    }
  }
  // The louvre over the hearth, where the smoke gets out; the flag at the other end of the ridge.
  const lx = -1.05;
  const top = H + RH;
  p.push(box(lx, top - 0.35, 0, 0.74, 0.75, 0.56, T));
  for (const sz of [-1, 1]) for (const y of [0.08, 0.2]) p.push(box(lx, top + y, sz * 0.285, 0.6, 0.05, 0.04, C.THATCH_D));
  p.push(roof(lx, top + 0.4, 0, 0.98, 0.42, 0.96, C.THATCH_D), box(lx, top + 0.78, 0, 1.0, 0.07, 0.12, T));
  p.push(box(1.05, top + 0.12, 0, 0.26, 0.3, 0.26, T), cyl(1.05, top + 0.36, 0, 0.05, 1.75, T, 6), ...flag(1.09, top + 1.3, 0, 1.15, 0.72), cone(1.05, top + 2.1, 0, 0.1, 0.22, C.GOLD, 5));
  // The porch: a steep gable on carved posts over double doors, the arms in its peak, steps up.
  const dz = D / 2;
  p.push({ ...box(0, SILL, dz + 0.02, 1.2, 1.42, 0.08, C.DOOR), door: true }, box(0, SILL, dz + 0.06, 0.04, 1.4, 0.02, shade(C.DOOR, 0.7)), box(0, SILL + 1.42, dz + 0.035, 1.5, 0.15, 0.13, T));
  for (const x of [-0.67, 0.67]) p.push(box(x, SILL, dz + 0.035, 0.14, 1.42, 0.126, T));
  for (const y of [0.78, 1.52]) p.push(box(0, y, dz + 0.065, 1.12, 0.06, 0.03, C.IRON));
  for (const x of [-0.08, 0.08]) p.push(box(x, 1.16, dz + 0.07, 0.035, 0.16, 0.05, C.GOLD));
  const PX = 0.92;
  const pz = dz + 0.96;
  for (const x of [-PX, PX]) {
    p.push(box(x, 0, pz, 0.3, 0.3, 0.3, C.STONE_L), cyl(x, 0.3, pz, 0.1, 1.72, T, 8), cyl(x, 0.62, pz, 0.125, 0.09, C.GOLD, 8), cyl(x, 1.74, pz, 0.14, 0.12, shade(T, 1.25), 8), box(x, 1.98, dz + 0.55, 0.12, 0.13, 1.06, T));
    p.push(brace(x * 0.94, 1.5, x * 0.5, 2.0, pz, T, 0.09));
  }
  const PH = 1.15;
  const PD = 2.3;
  const PL = 1.165; // clear of the raise scaffold's deck
  p.push(...at([
    ...courseRoof(2.08, 0, PL, PH, PD, 3, C.THATCH, 0.03, 0.06), roof(0, 2.02, 0, PL - 0.04, 0.24, PD + 0.08, C.THATCH_D), roof(0, 2.08 + PH - 0.2, 0, PL + 0.02, 0.4, 0.6, C.THATCH_D),
    roof(PL / 2 + 0.005, 2.1, 0, 0.04, PH * 0.78, PD * 0.78, C.TIMBER_L),
    ...vergeBoards(2.1, 0, PL + 0.043, PH + 0.14, PD + 0.08, shade(T, 1.12), 0.15).filter((q) => q.x > 0),
  ], 0, dz + 0.55, -Math.PI / 2));
  p.push(box(0, 2.06, dz + 0.55 + PL / 2 + 0.03, 1.8, 0.13, 0.06, T), ...crest(0, 2.78, dz + 0.55 + PL / 2 + 0.05, 0.42));
  p.push(box(0, 0, dz + 0.6, 1.5, 0.18, 0.84, shade(C.STONE_L, 0.95)), box(0, 0.18, dz + 0.45, 1.44, 0.17, 0.62, C.STONE_L), box(0, 0.35, dz + 0.27, 1.34, 0.16, 0.34, shade(C.STONE_L, 1.05)));
  // Shuttered windows either side, a shield over the far bay.
  for (const x of [-1.65, 1.65]) {
    p.push(box(x, 1.1, dz + 0.02, 0.48, 0.6, 0.08, shade(T, 1.25)), box(x, 1.15, dz + 0.03, 0.38, 0.5, 0.08, C.WINDOW), box(x, 1.155, dz + 0.04, 0.035, 0.49, 0.08, T), box(x, 1.38, dz + 0.038, 0.37, 0.035, 0.08, T), box(x, 1.04, dz + 0.05, 0.62, 0.07, 0.15, T));
    for (const s of [-1, 1]) p.push(box(x + s * 0.33, 1.1, dz + 0.03, 0.17, 0.6, 0.07, C.SHUTTER));
  }
  // Split billets at the end wall, barrels, a crate, lanterns by the porch.
  p.push(...at(logStack([6, 5, 4], 0.26, 0.085, r), L / 2 + 0.29, -0.72));
  p.push(...barrel(1.95, 2.28, 0.6), ...barrel(2.44, 2.2, 0.5), ...crate(-1.95, 2.3, 0.44, 0.15), ...crate(-2.42, 2.22, 0.34, -0.2));
  p.push(...lanternPost(-1.36, 2.5, 1.85), ...lanternPost(1.36, 2.5, 1.85));
  return { parts: litPanes(p), lights: [[-1.36, 1.67, 2.5], [1.36, 1.67, 2.5]], fx: [{ k: 'smoke', p: [lx, top + 0.72, 0], size: 1.4, when: 'hearth' }] };
}

/** Level 2: the manor. A stone ground floor under a jettied timber-framed storey, an oriel over the door, framed gables, a tile roof, a stair tower. */
export function seatManor(): Model {
  const W = 4.5; // along x
  const D = 3.4;
  const G = 2.5; // stone ground floor
  const U = 2.0; // timber upper storey
  const T = C.TIMBER;
  const PL = 0xe6d8b6;
  const p: Part[] = [box(0, 0, 0, W + 0.3, 0.4, D + 0.3, C.STONE_D), box(0, 0.4, 0, W + 0.14, 0.1, D + 0.14, shade(C.STONE_D, 1.12)), box(0, 0.5, 0, W, G - 0.5, D, C.STONE)];
  p.push(...quoins(W, D, 0.52, G - 0.12, C.STONE_L));
  // The stair tower stands at the front left corner, right over the roof's corner so no eave shows through it; blocks, posts and windows stop short of it.
  const tx = -1.98;
  const tz = 1.85;
  const TR = 0.66;
  const trim = shade(C.STONE_L, 1.08);
  // Ground floor: an arched door in the middle of the front that the tower leaves, arched windows on all four sides, laid blocks between them.
  const DX = 0.47;
  const door: Hole = [DX - 0.66, DX + 0.66, 0, 2.5];
  const face = (seed: number, len: number, out: number, ry: number, xs: readonly number[], from = -len / 2 + 0.5, extra: readonly Hole[] = []): void => {
    const holes = [...xs.map((x) => archHole(x, 1.2, 0.36, 0.6)), ...extra];
    p.push(...at([...ashlar(seed, from, len / 2 - 0.5, 0.56, G - 0.14, out, holes), ...xs.flatMap((x) => archWindow(x, 1.2, out, 0.36, 0.6, trim))], 0, 0, ry));
  };
  face(94, W, D / 2, 0, [-0.62, 1.48], tx + TR + 0.06, [door]);
  face(95, W, D / 2, Math.PI, [-1.35, 0, 1.35]);
  face(96, D, W / 2, Math.PI / 2, [-0.65, 0.65]);
  // On the left the face runs from the back (-z is +x here) to the stair tower.
  p.push(...at([...ashlar(97, -D / 2 + 0.5 + 0.28, D / 2 - 0.5, 0.56, G - 0.14, W / 2, [archHole(0.62, 1.2, 0.36, 0.6), [-D, -tz + TR + 0.06, 0, G]]), ...archWindow(0.62, 1.2, W / 2, 0.36, 0.6, trim)], 0, 0, -Math.PI / 2).filter((q) => q.z < tz - TR - 0.02));
  // The door: two leaves under a round stone arch, iron straps, steps up.
  const dz = D / 2;
  p.push(box(DX, 0.4, dz + 0.02, 1.24, 1.25, 0.12, trim), disc(DX, 1.65, dz + 0.02, 0.62, 0.12, trim, 16));
  p.push({ ...box(DX, 0.4, dz + 0.05, 0.94, 1.25, 0.1, C.DOOR), door: true }, disc(DX, 1.65, dz + 0.05, 0.47, 0.1, C.DOOR, 16), box(DX, 0.4, dz + 0.056, 0.035, 1.7, 0.1, shade(C.DOOR, 0.6)));
  for (const y of [0.75, 1.5]) for (const s of [-1, 1]) p.push(box(DX + s * 0.25, y, dz + 0.062, 0.4, 0.06, 0.1, C.IRON));
  for (const s of [-1, 1]) p.push(box(DX + s * 0.08, 1.1, dz + 0.066, 0.04, 0.14, 0.1, C.GOLD));
  p.push(box(DX, 0, dz + 0.42, 1.6, 0.2, 0.76, C.STONE_L), box(DX, 0.2, dz + 0.3, 1.5, 0.19, 0.46, shade(C.STONE_L, 0.95)));
  // The jetty: joist ends under the overhanging upper floor.
  const uw = W + 0.3;
  const ud = D + 0.3;
  const y0 = G + 0.16;
  const y1 = y0 + U;
  p.push(box(0, G, 0, W + 0.4, 0.16, D + 0.4, shade(T, 0.9)));
  for (let i = 0; i < 9; i++) for (const sz of [-1, 1]) p.push(box(-W / 2 + 0.2 + i * ((W - 0.4) / 8), G - 0.1, sz * (D / 2 + 0.09), 0.1, 0.11, 0.2, T));
  // Upper storey: plaster in a frame, a bay for every window, braces in the bays without one.
  p.push(box(0, y0, 0, uw, U, ud, PL));
  const step5 = (uw - 0.12) / 5;
  const storey = (len: number, out: number, bays: number, lit: readonly number[], ry: number, skip: readonly number[] = []): void => {
    const q: Part[] = [];
    const step = (len - 0.12) / bays;
    // Rails and posts share one depth and colour; the end walls' frame sits a touch shallower, so corners never tie.
    const z = out + (bays === 5 ? 0.015 : 0.011);
    for (const y of [y0, y0 + 0.86, y1 - 0.13]) q.push(box(0, y, z, len - (bays === 5 ? 0 : 0.01), 0.12, 0.05, T));
    for (let i = 0; i <= bays; i++) q.push(box(-len / 2 + 0.06 + i * step, y0, z, 0.12, U, 0.05, T));
    for (let i = 0; i < bays; i++) {
      if (skip.includes(i)) continue;
      const a = -len / 2 + 0.12 + i * step;
      const b = a + step - 0.12;
      const m = (a + b) / 2;
      if (lit.includes(i)) {
        q.push(box(m, y0 + 1.02, out + 0.02, 0.6, 0.74, 0.07, shade(T, 1.18)), box(m, y0 + 1.08, out + 0.03, 0.48, 0.62, 0.07, C.WINDOW), box(m, y0 + 1.085, out + 0.04, 0.04, 0.605, 0.07, T), box(m, y0 + 1.38, out + 0.038, 0.465, 0.035, 0.07, T), box(m, y0 + 0.98, out + 0.05, 0.7, 0.05, 0.14, shade(T, 1.18)));
        // A lozenge of braces under each window.
        q.push(brace(a, y0 + 0.12, m, y0 + 0.86, z, T, 0.08), brace(b, y0 + 0.12, m, y0 + 0.86, z, T, 0.08));
      } else {
        q.push(i % 2 ? brace(a, y0 + 0.98, b, y1 - 0.13, z, T) : brace(b, y0 + 0.98, a, y1 - 0.13, z, T), brace(a, y0 + 0.86, b, y0 + 0.12, z, T));
      }
    }
    p.push(...at(q, 0, 0, ry));
  };
  storey(uw, ud / 2, 5, [1, 4], 0, [0, 2, 3]);
  storey(uw, ud / 2, 5, [1, 3], Math.PI);
  storey(ud, uw / 2, 4, [1, 2], Math.PI / 2);
  storey(ud, uw / 2, 4, [1, 2], -Math.PI / 2, [0]);
  // Tile roof, ridge along x, framed gables with an attic window and boards along the verge.
  const RH = 2.0;
  const RW = uw + 0.2;
  const RD = ud + 0.6;
  p.push(roof(0, y1 - 0.1, 0, RW - 0.05, 0.3, RD + 0.06, C.TILE_D), ...courseRoof(y1 - 0.04, 0, RW, RH, RD, 6, C.TILE, 0.018, 0.045), roof(0, y1 + RH - 0.2, 0, RW + 0.03, 0.36, 0.46, C.TILE_D), ...gables(y1 - 0.04, 0, RW, RH, RD, PL));
  for (const sx of [-1, 1]) {
    const gz = RW / 2 + 0.03;
    const g = [...gableFrame(y1 + 0.02, gz, RH * 0.78, RD * 0.78, T, true), box(0, y1 + 0.16, gz + 0.006, 0.52, 0.46, 0.05, shade(T, 1.18)), box(0, y1 + 0.21, gz + 0.014, 0.4, 0.37, 0.05, C.WINDOW), box(0, y1 + 0.215, gz + 0.022, 0.035, 0.36, 0.05, T)];
    // The stair tower stands in front of the left gable's front corner.
    p.push(...at(g, 0, 0, (sx * Math.PI) / 2).filter((q) => sx > 0 || q.z < 1.1));
  }
  p.push(...vergeBoards(y1 - 0.03, 0, RW + 0.06, RH + 0.12, RD + 0.06, T, 0.16).filter((q) => q.x > 0 || q.z < 0));
  // The oriel: a bay window carried on brackets over the door, up through the eaves under its own gable, the arms on its breast.
  const oz = ud / 2;
  const OW = 2 * step5 - 0.36;
  const out = 0.42;
  const of = oz + out;
  p.push(box(DX, y0 - 0.02, oz + out / 2, OW + 0.1, 0.14, out + 0.08, T), box(DX, y0 + 0.12, oz + out / 2 - 0.3, OW, 2.5, out + 0.6, PL));
  for (const s of [-1, 1]) p.push(box(DX + s * 0.58, G - 0.1, dz + 0.24, 0.14, 0.12, 0.44, T), box(DX + s * (OW / 2 - 0.05), y0 + 0.12, of - 0.045, 0.13, 2.5, 0.13, T), box(DX + s * 0.34, y0 + 0.92, of + 0.012, 0.055, 1.2, 0.05, C.TIMBER_L));
  p.push(box(DX, y0 + 0.92, of + 0.014, 0.07, 1.2, 0.05, C.TIMBER_L));
  for (const [y, h] of [[y0 + 0.82, 0.11], [y0 + 1.5, 0.07], [y0 + 2.08, 0.11]] as const) p.push(box(DX, y, of + 0.018, OW, h, 0.06, h < 0.1 ? C.TIMBER_L : T));
  p.push(box(DX, y0 + 0.93, of + 0.003, OW - 0.16, 1.15, 0.03, C.WINDOW), box(DX, y0 + 0.78, of + 0.06, OW + 0.12, 0.06, 0.14, shade(T, 1.18)));
  for (const s of [-1, 1]) p.push(brace(DX + s * 0.52, y0 + 0.14, DX + s * 0.06, y0 + 0.8, of + 0.012, T, 0.08));
  const OL = 1.9;
  const OH = 1.0;
  const OD = OW + 0.44;
  p.push(...at([
    ...courseRoof(y0 + 2.5, 0, OL, OH, OD, 3, C.TILE, 0.018, 0.045), roof(0, y0 + 2.5 + OH - 0.18, 0, OL + 0.02, 0.32, 0.4, C.TILE_D), roof(OL / 2 + 0.005, y0 + 2.51, 0, 0.04, OH * 0.78, OD * 0.78, PL),
    ...vergeBoards(y0 + 2.51, 0, OL + 0.04, OH + 0.1, OD + 0.05, T, 0.13).filter((q) => q.x > 0),
  ], DX, of + 0.16 - OL / 2, -Math.PI / 2));
  p.push(box(DX, y0 + 2.5, of + 0.19, OD * 0.68, 0.09, 0.05, T), box(DX, y0 + 2.5, of + 0.19, 0.09, OH * 0.6, 0.05, T), ...crest(DX, y0 + 0.74, of + 0.03, 0.4));
  // Two dormers on the back slope.
  for (const x of [-1.05, 1.05]) {
    p.push(...at([
      box(0, y1 + 0.45, 0.85, 0.86, 0.85, 0.95, PL), box(0, y1 + 0.9, 1.3, 0.5, 0.34, 0.08, C.WINDOW), box(0, y1 + 0.9, 1.31, 0.04, 0.335, 0.08, T), box(0, y1 + 0.85, 1.32, 0.62, 0.05, 0.12, T),
      box(-0.4, y1 + 0.45, 1.3, 0.09, 0.85, 0.1, T), box(0.4, y1 + 0.45, 1.3, 0.09, 0.85, 0.1, T), box(0, y1 + 1.24, 1.3, 0.88, 0.07, 0.097, T),
      ...at([...courseRoof(y1 + 1.3, 0, 1.44, 0.5, 1.1, 2, C.TILE, 0.018, 0.045), roof(0.72, y1 + 1.31, 0, 0.04, 0.36, 0.8, PL)], 0, 0.74, -Math.PI / 2),
    ], x, 0, Math.PI));
  }
  // One broad stack astride the ridge at the right-hand end, two flues in it.
  const cx = 1.72;
  const top = y1 + RH;
  p.push(box(cx, top - 0.6, 0, 0.5, 1.45, 0.92, C.STONE), box(cx, top + 0.3, 0, 0.6, 0.09, 1.02, C.STONE_L), box(cx, top + 0.85, 0, 0.62, 0.13, 1.04, C.STONE_L));
  for (const ry of [Math.PI / 2, -Math.PI / 2]) p.push(...at(ashlar(131, -0.44, 0.44, top + 0.4, top + 0.85, 0.25, [], 0.7, 0.22), cx, 0, ry));
  for (const s of [-0.24, 0.24]) p.push(cyl(cx, top + 0.98, s, 0.11, 0.3, C.TILE_D, 7));
  // The stair tower: laid stone, loops winding up it, a corbelled head under a slate cap and the flag.
  p.push(cyl(tx, 0, tz, TR + 0.1, 0.45, C.STONE_D, 12, 0.94), cyl(tx, 0.45, tz, TR, y1 + 0.25, C.STONE, 12), cyl(tx, G - 0.02, tz, TR + 0.05, 0.12, C.STONE_L, 12), cyl(tx, y1 + 0.42, tz, TR + 0.05, 0.12, C.STONE_L, 12), cyl(tx, y1 + 0.54, tz, TR + 0.08, 0.2, C.STONE_D, 12));
  const loops: [number, number][] = [[0, 1.3], [10, 2.9], [0, 4.0]]; // face, height
  p.push(...drumStones(98, tx, tz, TR, 12, 0.55, y1 + 0.35, 0.5, (f, y) => (y > G - 0.4 && y < G + 0.12) || loops.some(([g, h]) => g === f && y > h - 0.45 && y < h + 0.7)));
  for (const [f, y] of loops) p.push(...onDrum(loop(0, y, 0, 0.55, C.STONE_L), tx, tz, TR, 12, f));
  p.push(...at(pointCover(y1 + 0.73, TR + 0.17, 1.86, 12, C.SLATE, 171), tx, tz), cone(tx, y1 + 2.05, tz, 0.26, 0.6, C.SLATE_D, 12), cyl(tx, y1 + 2.4, tz, 0.045, 1.5, T, 6), ...flag(tx + 0.03, y1 + 3.1, tz, 1.1, 0.7), cone(tx, y1 + 3.88, tz, 0.1, 0.22, C.GOLD, 5));
  // Lanterns by the steps, stores along the front and the back.
  p.push(...lanternPost(DX - 0.98, 2.42, 2.0), ...lanternPost(DX + 0.98, 2.42, 2.0), ...barrel(1.95, 2.2, 0.6), ...barrel(2.42, 2.12, 0.5), ...crate(1.5, -2.16, 0.45, 0.1), ...crate(2.05, -2.14, 0.4, -0.12), ...barrel(-1.7, -2.16, 0.55));
  return { parts: litPanes(p), lights: [[DX - 0.98, 1.82, 2.42], [DX + 0.98, 1.82, 2.42]], fx: [-0.24, 0.24].map((s) => ({ k: 'smoke', p: [cx, top + 1.26, s], size: 1.1, when: 'hearth' })) };
}

/** A raise under way: scaffold poles and planks round the old level, a ladder, a hoist, stacked stone and timber. */
export function raiseScaffold(): Model {
  const r = rng(96);
  const p: Part[] = [];
  const S = SCAFFOLD;
  const H = 5.65;
  for (const x of [-S, -S / 3, S / 3, S]) for (const z of [-S, S]) p.push(cyl(x, 0, z, 0.06, H, C.TIMBER_L, 5));
  for (const z of [-S / 3, S / 3]) for (const x of [-S, S]) p.push(cyl(x, 0, z, 0.06, H, C.TIMBER_L, 5));
  // The first deck clears the head of anybody at the door.
  const plank = shade(C.TIMBER_L, 1.1);
  for (const y of [2.0, 3.4, 4.8]) {
    for (const s of [-S, S]) {
      p.push(box(0, y, s, 2 * S + 0.34, 0.06, 0.34, plank), box(s, y, 0, 0.34, 0.06, 2 * S - 0.36, plank));
      p.push(box(0, y + 0.7, s, 2 * S, 0.05, 0.05, C.TIMBER_L), box(s, y + 0.7, 0, 0.05, 0.05, 2 * S, C.TIMBER_L));
    }
  }
  // Cross braces on the long faces.
  for (const z of [-S - 0.045, S + 0.045]) for (const [a, b] of [[-S, -S / 3], [S / 3, S]] as const) p.push(brace(a, 0.1, b, 1.96, z, C.TIMBER_L, 0.07), brace(a, 2.1, b, 3.36, z, C.TIMBER_L, 0.07));
  // A ladder up the front to the second deck, a hoist with a rope, materials on the ground clear of the door.
  p.push(...ladder(1.4, S + 0.5, 3.75, 0.32));
  p.push(cyl(-S, H, -S, 0.05, 1.0, C.TIMBER, 4), box(-S + 0.6, H + 0.9, -S, 1.3, 0.1, 0.1, C.TIMBER), cyl(-S + 1.2, H + 0.24, -S, 0.015, 0.68, C.ROPE, 3), box(-S + 1.2, H + 0.05, -S, 0.3, 0.2, 0.3, C.CUT));
  for (let i = 0; i < 5; i++) p.push(box(-2.4 + (i % 3) * 0.42 + (i > 2 ? 0.2 : 0), i > 2 ? 0.28 : 0, S + 0.3, 0.38, 0.28, 0.32, shade(C.CUT, 0.9 + r() * 0.2)));
  p.push(...at(logStack([3, 2], 0.95, 0.08, r), 2.24, S + 0.32));
  return { parts: p };
}
