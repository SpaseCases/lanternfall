// 9i: a building going up, in three stages inside its scaffold, shared by footprint size: footings
// in the bare earth, then the timber frame with its rafters, then boarded walls under a roof that is
// still open at the top. townView.ts picks the stage from how much work is left. Front to +z.

import { BUILDINGS, GRAND, TICK_HZ } from '../../sim/config.ts';
import { canGrow } from '../../sim/grand.ts';
import type { Building } from '../../sim/types.ts';
import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, box, C, cyl, log, rng, shade } from './kit.ts';
import { centred } from './masonry.ts';
import { brace, ladder, rod } from './timber.ts';

export type Stage = 1 | 2 | 3;
/** The share of the work done at which the frame, then the walls, stand. (Builders dig for the first quarter: villagerLife.ts.) */
const FRAME_AT = 0.25;
const WALLS_AT = 0.62;
/** How far up a site is, from the work left on it. (A church or tavern being made grand starts over, with that work.) */
export function siteStage(b: Pick<Building, 'kind' | 'work' | 'grade'>): Stage {
  const total = (b.grade > 0 && canGrow(b.kind) ? GRAND[b.kind].build : BUILDINGS[b.kind].build) * TICK_HZ;
  const done = 1 - b.work / total;
  return done < FRAME_AT ? 1 : done < WALLS_AT ? 2 : 3;
}

/** The timber waiting, and a few cut stones: less of it as the walls go up. */
function heap(r: () => number, x: number, z: number, len: number, stage: Stage): Part[] {
  const p: Part[] = [];
  for (let i = 0; i < 5 - stage; i++) p.push(log(x + (i % 3) * 0.04 - 0.04, 0.08 + Math.floor(i / 2) * 0.13, z + (i % 2) * 0.17, 0.08, len, shade(C.LOG, 0.9 + r() * 0.2), 0, 6));
  return p;
}

/** One tile: a well, a lamp post. */
function small(stage: Stage): Model {
  const r = rng(61);
  const p: Part[] = [box(0, 0, 0, 1.76, 0.09, 1.76, shade(C.SOIL, 1.1))];
  const k = stage === 1 ? 0.24 : 0.42;
  for (const s of [-1, 1]) p.push(box(0, 0.05, s * 0.5, 1.2, k, 0.2, shade(C.STONE_L, 0.95 + r() * 0.1)), box(s * 0.5, 0.05, 0, 0.2, k, 0.8, shade(C.STONE_L, 0.95 + r() * 0.1)));
  if (stage > 1) for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) p.push(box(x, 0.45, z, 0.09, 1.15, 0.09, C.TIMBER_L));
  if (stage > 2) for (const s of [-1, 1]) p.push(box(0, 1.56, s * 0.5, 1.14, 0.09, 0.1, C.TIMBER_L), box(s * 0.5, 1.56, 0, 0.1, 0.09, 0.9, C.TIMBER_L));
  p.push(...heap(r, 0, 0.7, 0.8, stage));
  return { parts: p };
}

/** A site `n` tiles wide at a stage of its building. */
function site(n: number, stage: Stage): Model {
  if (n === 1) return small(stage);
  const r = rng(60 + n);
  const h = n - 0.15; // half its width
  const half = h - 0.68; // half the building's
  const W = half * 2;
  const FOOT = 0.32;
  const EAVE = 2.0 + n * 0.14;
  const RISE = half * 0.95;
  // New timber: paler than a finished building's, so the frame stands out from the earth.
  const L = shade(C.TIMBER_L, 1.45);
  const T = shade(C.TIMBER, 1.75);
  const p: Part[] = [box(0, 0, 0, h * 2 + 0.06, 0.09, h * 2 + 0.06, shade(C.SOIL, 1.1))];
  // The scaffold: corner poles, ledgers, planks to stand on; the second lift goes up with the walls.
  const S = h - 0.2;
  const lifts = stage === 1 ? [1.1] : [1.1, 2.15];
  const top = lifts[lifts.length - 1]! + 0.75;
  for (const x of [-S, S]) for (const z of [-S, S]) p.push(cyl(x, 0, z, 0.055, top, L, 5));
  if (n > 2) for (const s of [-S, S]) p.push(cyl(0, 0, -S, 0.055, top, L, 5), cyl(s, 0, 0, 0.055, top, L, 5));
  for (const [i, y] of lifts.entries()) {
    for (const s of [-S, S]) p.push(box(0, y, s, 2 * S + 0.16, 0.06, 0.06, L), box(s, y, 0, 0.06, 0.06, 2 * S - 0.1, L));
    // Planks along both sides, and across the back once the frame is up.
    for (const s of [-1, 1]) p.push(box(s * (S - 0.02), y + 0.06, 0, 0.32, 0.045, 2 * S + 0.1, shade(L, 1.15 - i * 0.06)));
    if (stage > 1) p.push(box(0, y + 0.06, -S + 0.02, 2 * S - 0.4, 0.045, 0.32, shade(L, 1.1)));
  }
  p.push(...at(ladder(0, 0, 1.75, 0.3, 0.34), -S + 0.02, S + 0.34));

  // ---- Footings: a low course of stones where the walls will stand, the gap for the door in front.
  const stoneRow = (len: number): Part[] => {
    const k = Math.max(3, Math.round(len / 0.5));
    return Array.from({ length: k }, (_, i) => box(-len / 2 + ((i + 0.5) * len) / k, 0.05, 0, len / k - 0.03, FOOT - 0.05 + (stage === 1 ? (r() - 0.6) * 0.1 : 0), 0.3, shade(C.STONE_L, 0.86 + r() * 0.2)));
  };
  const door = -half * 0.4;
  p.push(...at(stoneRow(W + 0.2), 0, -half));
  for (const s of [-1, 1]) p.push(...at(stoneRow(W - 0.32), s * half, 0, Math.PI / 2));
  const [a, b] = [half + 0.1 + door - 0.5, half + 0.1 - door - 0.5];
  p.push(...at(stoneRow(a), -half - 0.1 + a / 2, half), ...at(stoneRow(b), half + 0.1 - b / 2, half));
  if (stage === 1) {
    // Bare earth inside, the timber and stone still in the middle.
    p.push(...heap(r, half * 0.2, -half * 0.35, Math.min(2.4, W * 0.7), 1));
    if (n > 3) p.push(...heap(r, -half * 0.45, -half * 0.55, 2.4, 1), ...heap(r, half * 0.4, half * 0.4, 2.0, 1));
    p.push(box(-half * 0.45, 0.08, half * 0.3, 0.46, 0.26, 0.36, C.CUT), box(-half * 0.45 + 0.04, 0.34, half * 0.3, 0.36, 0.22, 0.3, shade(C.CUT, 0.9)));
    return { parts: p };
  }

  // ---- The frame: a sill, posts, a plate, braces at the corners, tie beams and pairs of rafters.
  const bays = Math.max(2, Math.round(W / 1.25));
  const post = (i: number): number => -half + (i * W) / bays;
  p.push(box(0, 0.09, 0, W - 0.3, 0.06, W - 0.3, shade(L, 0.95)));
  const wall = (front: boolean): Part[] => {
    const q: Part[] = front
      ? [box((door - 0.45 - half) / 2, FOOT, half, half + door - 0.45, 0.13, 0.16, T), box((door + 0.45 + half) / 2, FOOT, half, half - door - 0.45, 0.13, 0.16, T)]
      : [box(0, FOOT, half, W - 0.16, 0.13, 0.16, T)];
    q.push(box(0, EAVE - 0.14, half, W + 0.14, 0.14, 0.16, T));
    for (let i = 1; i < bays; i++) if (!front || Math.abs(post(i) - door) > 0.55) q.push(box(post(i), FOOT + 0.12, half, 0.11, EAVE - FOOT - 0.26, 0.12, L));
    if (front) for (const s of [-1, 1]) q.push(box(door + s * 0.45, FOOT - 0.05, half, 0.11, EAVE - FOOT - 0.09, 0.13, T));
    q.push(brace(half - 0.1, FOOT + 0.7, half - 0.62, EAVE - 0.16, half + 0.01, L, 0.09));
    if (!front) q.push(brace(-half + 0.1, FOOT + 0.7, -half + 0.62, EAVE - 0.16, half + 0.01, L, 0.09));
    return q;
  };
  for (let f = 0; f < 4; f++) p.push(...at(wall(f === 0), 0, 0, (f * Math.PI) / 2));
  for (const x of [-half, half]) for (const z of [-half, half]) p.push(box(x, FOOT - 0.02, z, 0.18, EAVE - FOOT + 0.03, 0.18, T));
  // Rafters over every post, the ridge along x.
  const ridge = EAVE + RISE;
  const out = 0.12;
  const eaveY = EAVE + 0.03 - (out * RISE) / half;
  for (let i = 0; i <= bays; i++) {
    const x = post(i);
    for (const s of [-1, 1]) p.push(rod([x, eaveY, s * (half + out)], [x, ridge, 0], 0.055, L, 4));
    if (i > 0 && i < bays) p.push(box(x, EAVE - 0.165, 0, 0.11, 0.13, W - 0.1, L));
    else p.push(box(x, EAVE - 0.02, 0, 0.1, RISE - 0.02, 0.1, L));
  }
  p.push(box(0, ridge - 0.08, 0, W + 0.24, 0.13, 0.1, T));
  p.push(...heap(r, half * 0.3, half + 0.26, Math.min(1.7, W * 0.6), stage));
  if (stage === 2) return { parts: p };

  // ---- The walls: boards between the posts, a door and windows left open; battens and the first courses on the roof.
  const board = (x0: number, x1: number, y0: number, y1: number, k: number): Part => box((x0 + x1) / 2, y0, half - 0.02, x1 - x0, y1 - y0, 0.07, shade(C.PLASTER, k));
  const LOW = 1.0;
  const HIGH = Math.min(EAVE - 0.3, 1.62);
  const fill = (front: boolean): Part[] => {
    const q: Part[] = [];
    for (let i = 0; i < bays; i++) {
      let [x0, x1] = [post(i) + 0.05, post(i + 1) - 0.05];
      const k = 0.9 + r() * 0.12;
      if (front && x0 < door + 0.45 && x1 > door - 0.45) {
        // Beside the door, as much as there is room for.
        if (door - 0.5 - x0 > 0.08) q.push(board(x0, door - 0.5, FOOT + 0.12, EAVE - 0.14, k));
        if (x1 - (door + 0.5) < 0.08) continue;
        x0 = door + 0.5;
      }
      const w = x1 - x0;
      if (w < 0.7 || i % 2 === (front ? 1 : 0)) {
        q.push(board(x0, x1, FOOT + 0.12, EAVE - 0.14, k));
        continue;
      }
      const m = (x0 + x1) / 2;
      q.push(board(x0, x1, FOOT + 0.12, LOW, k), board(x0, x1, HIGH, EAVE - 0.14, k), board(x0, m - 0.24, LOW, HIGH, k), board(m + 0.24, x1, LOW, HIGH, k));
      q.push(box(m, LOW - 0.02, half + 0.01, 0.6, 0.07, 0.15, T));
    }
    return q;
  };
  for (let f = 0; f < 4; f++) p.push(...at(fill(f === 0), 0, 0, (f * Math.PI) / 2));
  const slope = Math.atan2(RISE, half);
  /** A strip along the roof, its middle `u` (0 eave to 1 ridge) up the slope, `up` m off the rafters. */
  const strip = (s: number, u: number, wide: number, thick: number, up: number, c: number, len = W + 0.3): Part => {
    const y = EAVE + 0.03 + RISE * u + Math.cos(slope) * up;
    const z = half * (1 - u) + Math.sin(slope) * up;
    return centred({ s: 'box', x: 0, z: s * z, w: len, h: thick, d: wide, c, rx: s * slope }, y);
  };
  for (const s of [-1, 1]) {
    for (const u of [0.58, 0.76, 0.92]) p.push(strip(s, u, 0.07, 0.04, 0.045, L));
    for (let i = 0; i < 3; i++) p.push(strip(s, 0.0 + i * 0.16, (half * 0.2) / Math.cos(slope), 0.06, 0.055 + i * 0.012, shade(C.THATCH, 1.04 - (i % 2) * 0.1), W + 0.3 - i * 0.02));
  }
  return { parts: p };
}

const SIZES = [1, 2, 3, 4, 5] as const;
const STAGES = [1, 2, 3] as const;
export type SiteModel = `site${(typeof SIZES)[number]}_${Stage}`;
export const siteModel = (b: Pick<Building, 'kind' | 'work' | 'grade'>): SiteModel => `site${BUILDINGS[b.kind].size as (typeof SIZES)[number]}_${siteStage(b)}`;
export const siteModels = Object.fromEntries(SIZES.flatMap((n) => STAGES.map((k) => [`site${n}_${k}`, site(n, k)]))) as Record<SiteModel, Model>;
