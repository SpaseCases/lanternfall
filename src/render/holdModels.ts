// 8c: the hall and the watchtower of a
// stronghold as parts, its ruin, and where everything in it stands (`holdPlan`, pure: the same
// stronghold every time). holdView.ts draws it; the banners are lordBanners.ts's. The ring of stakes, the
// hall and the tower stand on the ground src/sim/holds.ts blocks; tents and gear keep off the
// openings and off the places its men stand on.

import * as THREE from 'three';
import { GRID, HOLD, TILE, type LordId } from '../sim/config.ts';
import type { Hold } from '../sim/holds.ts';
import { walkable, type Land } from '../sim/landgen.ts';
import { box, C, cone, cyl, rng, roof, shade } from './city/kit.ts';
import { centred } from './city/masonry.ts';
import { gables, ladder, rod, roundShield, vergeBoards } from './city/timber.ts';
import { emblem, LORD_LOOK } from './lordBanners.ts';
import type { Part } from './props.ts';
import { siegeLook, siegePieces, skull, type SiegePiece } from './siegeModels.ts';

const DARK = 0x3a2a1e;
const WOOD = 0x54402c;
const CHAR = 0x1f1a17;

// ---- The hall and the watchtower ----

const HALL = { w: 8.6, d: 4.7, wall: 2.35, rise: 2.9 } as const;
const TOWER = { deck: 5.4, half: 1.25, foot: 1.6, top: 9.2 } as const;

/** A row of upright logs from (x0, z0) to (x1, z1). */
function logs(r: () => number, x0: number, z0: number, x1: number, z1: number, y: number, h: number, skip: (k: number) => boolean = () => false): Part[] {
  const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.34);
  const out: Part[] = [];
  for (let i = 0; i <= n; i++) if (!skip(i / n)) out.push({ ...cyl(x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n, 0.19, h + (r() - 0.5) * 0.05, shade(WOOD, 0.8 + r() * 0.4), 6), open: true });
  return out;
}

/** The warlord's hall, its door toward +z: log walls under a steep hide roof, his shields and drapes along the front. y 0 is its floor; `drop`: how far the ground falls away under it. */
export function hallParts(lord: LordId, drop: number): Part[] {
  const r = rng(840);
  const { w, d, wall, rise } = HALL;
  const { cloth, trim, mark } = LORD_LOOK[lord];
  const B = 0.35;
  const p: Part[] = [box(0, -drop - 0.3, 0, w + 0.7, drop + 0.3 + B, d + 0.7, shade(C.STONE_D, 0.8))];
  p.push(box(0, B, 0, w - 0.1, wall - 0.05, d - 0.1, shade(DARK, 0.8)));
  p.push(...logs(r, -w / 2, d / 2, w / 2, d / 2, B, wall, (k) => Math.abs(k - 0.5) < 0.09), ...logs(r, -w / 2, -d / 2, w / 2, -d / 2, B, wall), ...logs(r, -w / 2, -d / 2 + 0.34, -w / 2, d / 2 - 0.34, B, wall), ...logs(r, w / 2, -d / 2 + 0.34, w / 2, d / 2 - 0.34, B, wall));
  // The roof: hides in bands, a ridge pole, boards up the gables that cross over them.
  const y = B + wall - 0.12;
  const [rw, rd] = [w + 1.3, d + 1.7];
  const n = 9;
  for (let i = 0; i < n; i++) p.push(roof(-rw / 2 + ((i + 0.5) * rw) / n, y - (i % 2) * 0.05, 0, rw / n + 0.02, rise, rd, shade([0x5d4a35, 0x4a3a2b, 0x6b563d][i % 3]!, 0.92 + r() * 0.16)));
  p.push(...gables(y, 0, w + 0.5, rise, rd, WOOD), ...vergeBoards(y, 0, rw, rise, rd, DARK, 0.24), rod([-rw / 2 - 0.35, y + rise, 0], [rw / 2 + 0.35, y + rise, 0], 0.1, DARK, 6));
  for (const s of [-1, 1]) {
    const x = s * (rw / 2 + 0.05);
    for (const k of [-1, 1]) p.push(rod([x, y + rise - 0.7, k * 0.75], [x, y + rise + 0.95, -k * 0.8], 0.075, DARK, 5));
    p.push(...skull(0, 0, 0, 0.62).map((q) => ({ ...q, x: s * (rw / 2 + 0.16) + s * q.z, z: -s * q.x, ry: (s * Math.PI) / 2, y: q.y + y + rise - 0.75 })));
    // Battens hold the hides down.
    for (const f of [0.35, 0.72]) p.push(rod([-rw / 2, y + rise * (1 - f) + 0.03, s * (rd / 2) * f], [rw / 2, y + rise * (1 - f) + 0.03, s * (rd / 2) * f], 0.05, DARK, 5));
  }
  p.push(box(1.7, y + rise - 0.12, 0, 1.1, 0.34, 0.8, DARK), roof(1.7, y + rise + 0.32, 0, 1.4, 0.42, 1.2, 0x4a3a2b));
  // The porch: posts, a hood with his emblem in its gable, steps, a dark doorway.
  const f = d / 2;
  p.push(box(0, B, f + 0.06, 1.4, 2.05, 0.12, CHAR), box(0, B + 1.98, f + 0.12, 1.75, 0.22, 0.24, DARK));
  for (const s of [-1, 1]) p.push(box(s * 0.78, B, f + 0.12, 0.2, 2.1, 0.24, DARK), cyl(s * 1.15, -0.2, f + 1.35, 0.14, 2.75, DARK, 7), ...skull(s * 1.15, 2.1, f + 1.52, 0.34));
  p.push(box(0, 0, f + 0.75, 2.4, B, 1.5, shade(C.STONE_D, 0.9)), box(0, -0.2, f + 1.7, 1.7, 0.4, 0.45, C.STONE_D));
  p.push(roof(0, 2.5, f + 0.75, 1.9, 1.25, 3.0, 0x5d4a35, Math.PI / 2), roof(0, 2.52, f + 1.72, 0.05, 1.05, 2.5, cloth, Math.PI / 2), ...emblem(lord, 0, 2.98, f + 1.76, 0.62));
  // Drapes and shields in his colours.
  for (const s of [-1, 1]) {
    const x = s * 2.25;
    const z = f + 0.24;
    p.push(box(x, B + 0.35, z, 0.95, 1.85, 0.05, cloth), box(x, B + 0.35, z + 0.005, 0.96, 0.12, 0.055, trim), rod([x - 0.6, B + 2.2, z], [x + 0.6, B + 2.2, z], 0.045, DARK, 5), ...emblem(lord, x, B + 1.25, z + 0.04, 0.78));
    for (const k of [3.25, 3.95]) p.push(...roundShield(s * k, B + 1.3, f + 0.2, 0.33, k < 3.5 ? cloth : trim, k < 3.5 ? mark : cloth));
  }
  return p;
}

/** The watchtower: splayed legs, a boarded deck under a hide roof, a ladder up its +z side. */
export function towerParts(lord: LordId, drop: number): Part[] {
  const r = rng(841);
  const { deck, half, foot } = TOWER;
  const { cloth, trim, mark } = LORD_LOOK[lord];
  const p: Part[] = [];
  const at = (sx: number, sz: number, y: number): [number, number, number] => { const k = foot + ((half - 0.1 - foot) * y) / deck; return [sx * k, y, sz * k]; };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(rod(at(sx, sz, -drop - 0.3), at(sx, sz, deck), 0.15, WOOD, 7), rod([sx * half * 0.92, deck, sz * half * 0.92], [sx * half * 0.92, deck + 2.3, sz * half * 0.92], 0.075, DARK, 5));
  for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]] as const) {
    for (const y of [0.5, 2.75]) p.push(rod(at(a[0], a[1], y), at(b[0], b[1], y), 0.08, DARK, 5));
    const front = a[1] === 1 && b[1] === 1;
    p.push(rod(at(a[0], a[1], 2.8), at(b[0], b[1], 5.1), 0.065, WOOD, 5), rod(at(b[0], b[1], 2.8), at(a[0], a[1], 5.1), 0.065, WOOD, 5));
    if (!front) p.push(rod(at(a[0], a[1], 0.55), at(b[0], b[1], 2.7), 0.065, WOOD, 5), rod(at(b[0], b[1], 0.55), at(a[0], a[1], 2.7), 0.065, WOOD, 5));
  }
  p.push(box(0, deck, 0, half * 2 + 0.5, 0.16, half * 2 + 0.5, WOOD), box(0, deck - 0.16, 0, half * 2 + 0.2, 0.16, half * 2 + 0.2, DARK));
  // The parapet's boards, uneven; a way in from the ladder.
  for (let side = 0; side < 4; side++) for (let i = 0; i < 9; i++) {
    const u = -half - 0.02 + (i * (half * 2 + 0.04)) / 8;
    if (side === 0 && Math.abs(u) < 0.45) continue;
    const [s, c] = [Math.sin((side * Math.PI) / 2), Math.cos((side * Math.PI) / 2)];
    const e = half + 0.14;
    p.push(box(u * c + e * s, deck + 0.1, e * c - u * s, 0.29, 0.95 + r() * 0.16, 0.07, shade(WOOD, 0.8 + r() * 0.45), (side * Math.PI) / 2));
  }
  p.push(cone(0, deck + 2.25, 0, half * 1.72, 1.35, 0x5d4a35, 4, Math.PI / 4), cone(0, deck + 2.62, 0, half * 1.27, 1.06, 0x4a3a2b, 4, Math.PI / 4));
  for (const s of [-1, 1]) for (const q of roundShield(0, deck + 0.62, 0, 0.36, cloth, mark)) p.push({ ...q, x: s * (half + 0.24) + s * q.z, z: -s * q.x, ry: (s * Math.PI) / 2 });
  p.push(...ladder(0, foot + 0.55, deck + 0.3, 0.55, 0.55, DARK), box(0, deck + 0.1, -half - 0.22, 1.5, 0.9, 0.04, trim), box(0, deck + 0.16, -half - 0.24, 1.36, 0.78, 0.04, cloth));
  return p;
}

/** What's left of the hall: its stone foot, burnt log ends, a fallen roof beam or two, ash. */
export function hallRuin(drop: number): Part[] {
  const r = rng(842);
  const { w, d } = HALL;
  const p: Part[] = [box(0, -drop - 0.3, 0, w + 0.7, drop + 0.42, d + 0.7, shade(C.STONE_D, 0.62)), box(0.4, 0.1, 0.1, w - 0.6, 0.06, d - 0.5, CHAR)];
  for (const [x0, z0, x1, z1] of [[-w / 2, d / 2, w / 2, d / 2], [-w / 2, -d / 2, w / 2, -d / 2], [-w / 2, -d / 2, -w / 2, d / 2], [w / 2, -d / 2, w / 2, d / 2]] as const) {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.36);
    for (let i = 0; i <= n; i++) if (r() < 0.62) p.push({ ...cyl(x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0.18, 0.25 + r() ** 3 * 1.7, shade(CHAR, 0.8 + r() * 0.9), 6, 0.6) });
  }
  p.push(rod([-3.9, 0.25, 1.4], [1.2, 1.35, -1.2], 0.13, CHAR, 6), rod([3.6, 0.2, 1.7], [0.6, 1.0, -0.9], 0.11, DARK, 6), rod([-2.8, 0.2, -1.9], [-1.1, 0.9, 1.1], 0.1, CHAR, 6), rod([1.4, 0.2, -1.8], [3.4, 0.32, 0.7], 0.1, DARK, 6), ...skull(2.1, 0.36, 1.2, 0.5));
  for (let i = 0; i < 9; i++) p.push({ s: 'ico', x: (r() - 0.5) * w * 0.8, y: 0.02, z: (r() - 0.5) * d * 0.7, w: 0.6 + r() * 0.9, h: 0.25 + r() * 0.3, d: 0.6 + r() * 0.6, c: shade(0x3b3632, 0.7 + r() * 0.6), n: 0 });
  return p;
}

/** The tower come down: stumps of its legs, the rest in a heap. */
export function towerRuin(drop: number): Part[] {
  const p: Part[] = [];
  for (const [sx, sz, h] of [[-1, -1, 1.7], [1, -1, 0.7], [1, 1, 1.15], [-1, 1, 0.45]] as const) p.push(rod([sx * 1.6, -drop - 0.3, sz * 1.6], [sx * 1.5, h, sz * 1.5], 0.15, h > 1 ? WOOD : CHAR, 7));
  p.push(rod([-1.5, 0.15, 0.6], [1.7, 0.35, -0.5], 0.13, CHAR, 6), rod([-0.4, 0.15, -1.6], [0.7, 0.55, 1.6], 0.12, DARK, 6), rod([1.4, 0.12, 1.2], [-1.2, 0.5, -0.9], 0.08, WOOD, 5), centred({ s: 'box', x: 0.2, z: 0.1, w: 1.9, h: 0.12, d: 1.5, c: DARK, rx: 0.2, ry: 0.5 }, 0.42));
  return p;
}

/** One sharpened log of the ring, leaning out toward +z. `broken`: snapped off low. */
export function stakeParts(i: number, broken = false): Part[] {
  const r = rng(850 + i);
  const c = shade(C.LOG, 0.72 + r() * 0.4);
  if (broken) return [rod([0, -0.3, -0.08], [0, 0.3 + r() * 0.5, 0.06], 0.12, shade(c, 0.6), 5)];
  const h = 1.55 + r() * 0.4;
  return [rod([0, -0.35, -0.14], [0, h, 0.2], 0.125, c, 5), centred({ s: 'cone', x: 0, z: 0.235, w: 0.25, h: 0.42, d: 0.25, c: shade(C.LOG_END, 0.95), n: 5, rx: 0.18 }, h + 0.19)];
}
/** A low spike before the ring. */
export const spikeParts = (): Part[] => [rod([0, -0.15, -0.35], [0, 0.95, 0.65], 0.075, C.LOG, 5), rod([0, 0.95, 0.65], [0, 1.18, 0.86], 0.035, C.LOG_END, 5)];
/** A post beside an opening. */
export const postParts = (): Part[] => [cyl(0, -0.4, 0, 0.21, 3.6, DARK, 7, 0.85), cone(0, 3.2, 0, 0.18, 0.4, WOOD, 7), cyl(0, 2.0, 0, 0.215, 0.14, C.ROPE, 7), ...skull(0, 2.65, 0.2, 0.42)];
/** The Torchman's fire basket. */
const basket = (): Part[] => [
  ...[0, 2.1, 4.2].map((a) => rod([Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45], [Math.sin(a) * 0.12, 1.5, Math.cos(a) * 0.12], 0.045, C.IRON, 5)), cyl(0, 1.35, 0, 0.26, 0.4, C.IRON, 8, 1.35), cyl(0, 1.72, 0, 0.31, 0.06, 0xe8641c, 8),
  ...[[0, 0, 0.42], [0.13, 0.05, 0.3], [-0.11, 0.09, 0.34]].map(([x, z, h]) => cone(x!, 1.76, z!, 0.13, h!, h! > 0.4 ? 0xffb040 : 0xff7a20, 5)),
];
/** The Grey Widow's hanging: her cloth and her moon between two poles. */
const veil = (): Part[] => {
  const { cloth, trim } = LORD_LOOK.widow;
  return [
    ...[-1, 1].map((s) => rod([s * 1.05, 0, 0], [s * 1.0, 2.9, 0], 0.075, DARK, 6)), rod([-1.2, 2.7, 0], [1.2, 2.7, 0], 0.05, DARK, 5),
    box(0, 0.75, 0, 1.7, 1.92, 0.05, cloth), box(0, 0.6, 0, 1.7, 0.2, 0.055, trim), box(0, 2.5, 0, 1.72, 0.14, 0.06, trim), ...emblem('widow', 0, 1.65, 0.03, 1.15),
  ];
};
/** The Red Rider's rail: hay, a trough and a saddle over the bar. */
const rail = (): Part[] => [
  ...[-1.5, 0, 1.5].map((x) => cyl(x, 0, 0, 0.08, 1.15, DARK, 6)), rod([-1.7, 1.02, 0], [1.7, 1.02, 0], 0.06, WOOD, 6), box(0.75, 0, 0.62, 1.3, 0.42, 0.5, WOOD), box(0.75, 0.36, 0.62, 1.14, 0.07, 0.36, 0x4a6a78),
  { s: 'ico', x: -0.85, y: -0.05, z: 0.65, w: 1.2, h: 0.75, d: 0.85, c: C.HAY, n: 1 }, { s: 'ico', x: -0.7, y: 0.95, z: 0, w: 0.6, h: 0.3, d: 0.55, c: 0x6b3a22, n: 1 }, box(-0.7, 0.62, 0.24, 0.5, 0.45, 0.04, LORD_LOOK.rider.cloth), box(-0.7, 0.62, -0.24, 0.5, 0.45, 0.04, LORD_LOOK.rider.cloth),
];
export const HOLD_PROPS = { basket, veil, rail } as const;

// ---- The plan ----

export type HoldPiece = SiegePiece | keyof typeof HOLD_PROPS | 'post';
/** A thing in the yard; `r`: the ground it needs round its middle (m). `m`: a piece of an engine, in the engine's space. */
export interface HoldItem { piece: HoldPiece; x: number; z: number; yaw: number; size: number; r: number; m?: THREE.Matrix4 }
export interface HoldStake { x: number; z: number; yaw: number; kind: number }
export interface BannerSpot { lord: LordId; x: number; y: number; z: number; yaw: number; k: number }
export interface HoldPlan {
  x: number;
  z: number;
  items: HoldItem[];
  stakes: HoldStake[];
  spikes: HoldStake[];
  /** The logs lashed along the ring: from stake to stake. */
  rails: [HoldStake, HoldStake][];
  hall: { x: number; z: number; yaw: number };
  tower: { x: number; z: number; yaw: number };
  /** `y`: over the ground there, or over the hall's floor or the tower's foot (`on`). */
  banners: { on: 'ground' | 'hall' | 'tower'; x: number; y: number; z: number; yaw: number; k: number }[];
}

const TENTS: Record<LordId, readonly (readonly [HoldPiece, number])[]> = {
  torch: [['tentA', 1.4], ['tentD', 1.7], ['tentA', 1.4], ['tentB', 1.2]],
  widow: [['tentF', 1.8], ['tentB', 1.2], ['tentF', 1.8]],
  hammer: [['tentE', 2.3], ['tentA', 1.4], ['tentE', 2.3], ['tentD', 1.7]],
  rider: [['tentD', 1.7], ['tentF', 1.8], ['tentA', 1.4]],
};
const FRONT = [Math.PI, Math.PI / 2, 0, -Math.PI / 2] as const;
const mid = (n: number): number => (n + 0.5) * TILE;
/** Room a man needs round his place. */
const MAN = 0.6;

/** Where everything in a stronghold stands (metres). */
export function holdPlan(v: Land, h: Hold): HoldPlan {
  const r = rng(8300 + h.region * 41 + h.x);
  const [cx, cz] = [mid(h.x), mid(h.y)];
  const yaw = FRONT[h.front]!;
  const hall = { x: (h.hall.x + h.hall.w / 2) * TILE, z: (h.hall.y + h.hall.h / 2) * TILE, yaw };
  const tower = { x: (h.tower.x + h.tower.size / 2) * TILE, z: (h.tower.y + h.tower.size / 2) * TILE, yaw: yaw + Math.PI };
  const men = h.spots.slice(0, HOLD.men[1]).map((t) => [mid(t % GRID), mid(Math.floor(t / GRID))] as const);
  const items: HoldItem[] = [];
  const boxes = [[h.hall.x, h.hall.y, h.hall.w, h.hall.h], [h.tower.x, h.tower.y, h.tower.size, h.tower.size]].map((b) => b.map((n) => n * TILE) as [number, number, number, number]);
  const free = (x: number, z: number, R: number): boolean => {
    if (Math.hypot(x - cx, z - cz) + R > (HOLD.ring - 0.4) * TILE || Math.hypot(x - cx, z - cz) < R + 1.2) return false;
    for (const [dx, dz] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]] as const) {
      const [tx, tz] = [Math.floor((x + dx) / TILE), Math.floor((z + dz) / TILE)];
      if (tx < 0 || tz < 0 || tx >= GRID || tz >= GRID || !walkable(v, tz * GRID + tx)) return false;
    }
    // Off the ways in, all the way to the yard's middle ground.
    if (h.gates.some((g) => (x - cx) * g.dx + (z - cz) * g.dy > 5 && Math.abs((x - cx) * g.dy - (z - cz) * g.dx) < 1.6 * TILE + R)) return false;
    if (boxes.some(([bx, bz, w, d]) => Math.hypot(Math.max(bx - x, 0, x - bx - w), Math.max(bz - z, 0, z - bz - d)) < R + 0.3)) return false;
    return !men.some(([mx, mz]) => Math.hypot(mx - x, mz - z) < R + MAN) && !items.some((i) => Math.hypot(i.x - x, i.z - z) < i.r + R + 0.15);
  };
  const put = (piece: HoldPiece, x: number, z: number, y: number, R: number, size = 1): boolean => {
    if (!free(x, z, R * size)) return false;
    items.push({ piece, x, z, yaw: y, size, r: R * size });
    return true;
  };
  const spot = (a: number, d: number): [number, number] => [cx + Math.sin(yaw + a) * d, cz + Math.cos(yaw + a) * d];
  const face = (x: number, z: number): number => Math.atan2(cx - x, cz - z) + (r() - 0.5) * 0.3;

  // The banners by the main opening first, so nothing takes their ground.
  const banners: HoldPlan['banners'] = [
    { on: 'hall', x: hall.x, y: 0.35 + HALL.wall + HALL.rise - 0.4, z: hall.z, yaw, k: 0.8 },
    { on: 'tower', x: tower.x, y: TOWER.top - 0.5, z: tower.z, yaw: yaw + Math.PI / 4, k: 0.6 },
  ];
  const g0 = h.gates[0]!;
  const out0 = Math.atan2(g0.dx, g0.dy);
  for (const s of [-1, 1]) {
    const [x, z] = [cx + g0.dx * 19 + s * g0.dy * 5.1, cz + g0.dy * 19 - s * g0.dx * 5.1];
    banners.push({ on: 'ground', x, y: 0, z, yaw: out0, k: 0.66 });
    items.push({ piece: 'post', x: cx + g0.dx * 17.3 + s * g0.dy * 4.2, z: cz + g0.dy * 17.3 - s * g0.dx * 4.2, yaw: out0, size: 1.15, r: 0.3 }, { piece: 'totem', x, z, yaw: out0, size: 0.001, r: 0.5 });
  }
  for (const g of h.gates.slice(1)) for (const s of [-1, 1]) items.push({ piece: 'post', x: cx + g.dx * 17.3 + s * g.dy * 4.2, z: cz + g.dy * 17.3 - s * g.dx * 4.2, yaw: Math.atan2(g.dx, g.dy), size: 1, r: 0.3 });

  // What tells one lord's yard from another's, either side of the hall.
  const near = (n: number, d0: number, d1: number, wide: number, place: (x: number, z: number) => boolean): void => {
    for (let k = 0, left = n; k < 60 && left > 0; k++) {
      const [x, z] = spot((r() - 0.5) * 2 * wide, d0 + r() * (d1 - d0));
      if (place(x, z)) left--;
    }
  };
  if (h.lord === 'torch') near(5, 5, 14, Math.PI, (x, z) => put('basket', x, z, r() * 6, 0.5, 1.15));
  if (h.lord === 'widow') near(3, 7, 15, Math.PI, (x, z) => put('veil', x, z, face(x, z), 1.25, 1.1));
  if (h.lord === 'rider') near(3, 8, 15, Math.PI, (x, z) => put('rail', x, z, face(x, z), 1.75));
  if (h.lord === 'hammer') near(1, 8, 14.5, Math.PI, (x, z) => {
    if (!free(x, z, 2.5)) return false;
    const a = face(x, z);
    for (const e of siegePieces(siegeLook('ram', { built: 0.75 }))) items.push({ piece: e.piece, x, z, yaw: a, size: 1, r: 2.5, m: e.m });
    return true;
  });
  // Tents along the stakes, then smaller ones in the gaps further in.
  const kinds = TENTS[h.lord];
  let tents = 0;
  for (const [d, n, most] of [[14.6, 30, 11], [11, 22, 14]] as const) for (let i = 0; i < n && tents < most; i++) {
    const [piece, R] = kinds[Math.floor(r() * kinds.length)]!;
    const [x, z] = spot(((i + r() * 0.5) / n) * Math.PI * 2, d + (r() - 0.5) * 0.8);
    if (put(piece, x, z, face(x, z), R, 1 + r() * 0.12) || put('tentB', x, z, face(x, z), 1.2)) tents++;
  }
  near(2, 2.4, 4, Math.PI, (x, z) => put('seats', x, z, face(x, z), 1.0));
  near(3, 5, 15, Math.PI, (x, z) => put('rack', x, z, face(x, z), 1.1));
  near(3, 6, 15.5, Math.PI, (x, z) => put('stores', x, z, face(x, z), 1.0));
  near(1, 5, 12, Math.PI, (x, z) => put('spit', x, z, face(x, z), 1.25));
  near(1, 6, 15, Math.PI, (x, z) => put('cart', x, z, r() * 6, 2.2));
  near(2, 5, 14, Math.PI, (x, z) => put('totem', x, z, face(x, z), 0.6));

  // The ring: a log every 40 cm where the ground is blocked.
  const blocked = h.stakes.map((t) => [mid(t % GRID), mid(Math.floor(t / GRID))] as const);
  const stakes: HoldStake[] = [];
  const spikes: HoldStake[] = [];
  const rails: HoldPlan['rails'] = [];
  const R = HOLD.ring * TILE;
  const n = Math.round((Math.PI * 2 * R) / 0.4);
  let from: HoldStake | null = null;
  let last: HoldStake | null = null;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const [x, z] = [cx + Math.sin(a) * R, cz + Math.cos(a) * R];
    const on = i < n && blocked.some(([bx, bz]) => Math.max(Math.abs(bx - x), Math.abs(bz - z)) < TILE * 0.62);
    if (on) {
      last = { x: x + (r() - 0.5) * 0.08, z: z + (r() - 0.5) * 0.08, yaw: a, kind: Math.floor(r() * 6) };
      stakes.push(last);
      if (i % 4 === 1 && !banners.some((b) => b.on === 'ground' && Math.hypot(b.x - x, b.z - z) < 2.2)) spikes.push({ x: cx + Math.sin(a) * (R + 0.6), z: cz + Math.cos(a) * (R + 0.6), yaw: a + (r() - 0.5) * 0.25, kind: 0 });
      if (!from) from = last;
    }
    if (from && last && from !== last && (!on || i % 5 === 0)) rails.push([from, last]), (from = on ? last : null);
    if (!on) from = null;
  }
  return { x: cx, z: cz, items, stakes, spikes, rails, hall, tower, banners };
}
