// Nature look, stage 5: what grows and lies along the water. Reeds stand in slow shallows on
// the inside of bends, sedge leans over the edge, stones gather where the water runs hard or cuts its
// bank, and pebbles lie on the bars and beside the fords. All of it follows the drawn courses in
// `shores.ts`. Placed by hash; pure and render-only (`forest.ts` draws it with the bushes).

import { GRID, TILE } from '../../sim/config.ts';
import { FORD, WATER } from '../../sim/landgen.ts';
import type { Surface } from '../../sim/land.ts';
import { hash2 } from '../../sim/rng.ts';
import { EXIT_RUN } from '../../sim/shores.ts';
import type { Valley } from '../../sim/valley.ts';
import { smooth, valueNoise } from './terrain.ts';

export type BankKind = 'reeds' | 'sedge' | 'stone' | 'pebbles';
export interface BankPiece {
  kind: BankKind;
  x: number;
  z: number;
  /** Size, turn (rad) and how flat it lies (its height over its width, 1 as built). */
  s: number;
  yaw: number;
  flat: number;
  /** 0..1, the order they thin out in with the quality setting. */
  rank: number;
  /** Whether people walk round it (a stone on dry land or in a creek). */
  solid: boolean;
}

export const BANK_COUNTS: Record<BankKind, number> = { reeds: 620, sedge: 850, stone: 620, pebbles: 420 };
/** Tries per piece kept, at most. */
const TRIES = 14;

/** Metres to the drawn shore at x, z (negative in the water), between the corners. */
export function shoreDistance(surf: Surface, x: number, z: number): number {
  const W = GRID + 1;
  const fx = Math.min(GRID - 0.001, Math.max(0, x / TILE));
  const fz = Math.min(GRID - 0.001, Math.max(0, z / TILE));
  const ix = Math.floor(fx), iz = Math.floor(fz);
  const u = fx - ix, w = fz - iz;
  const k = iz * W + ix;
  const f = surf.shores.dist;
  return (f[k]! * (1 - u) + f[k + 1]! * u) * (1 - w) + (f[k + W]! * (1 - u) + f[k + W + 1]! * u) * w;
}

/** The nearest place at least `room` metres back from the drawn water: a tree of the sim's at the very edge is drawn on the bank, not in the stream. */
export function offWater(surf: Surface | null, x: number, z: number, room = 0.6): [number, number] {
  for (let i = 0; surf && i < 6; i++) {
    const d = shoreDistance(surf, x, z);
    if (d >= room) break;
    const gx = shoreDistance(surf, x + 0.7, z) - shoreDistance(surf, x - 0.7, z);
    const gz = shoreDistance(surf, x, z + 0.7) - shoreDistance(surf, x, z - 0.7);
    const l = Math.hypot(gx, gz);
    if (l < 0.05) break;
    x += (gx / l) * (room - d + 0.05);
    z += (gz / l) * (room - d + 0.05);
  }
  return [x, z];
}

export function bankPieces(v: Valley, surf: Surface): BankPiece[] {
  const { streams } = surf.shores;
  const ends: number[] = [];
  let total = 0;
  // Only as far as the valley's edge: a river is drawn on past it.
  for (const st of streams) ends.push((total += st.s[st.s.length - 1 - (st.exit ? EXIT_RUN / TILE : 0)]!));
  const out: BankPiece[] = [];
  const kinds: [BankKind, number][] = [['reeds', 2101], ['sedge', 2201], ['stone', 2301], ['pebbles', 2401]];
  for (const [kind, salt] of kinds) {
    let n = 0;
    for (let i = 0; n < BANK_COUNTS[kind] && i < BANK_COUNTS[kind] * TRIES; i++) {
      let at = hash2(i, salt) * total;
      const id = ends.findIndex((e) => at < e);
      if (id < 0) continue;
      if (id > 0) at -= ends[id - 1]!;
      const st = streams[id]!;
      let a = 0, b = st.s.length - 1;
      while (b - a > 1) {
        const m = (a + b) >> 1;
        if (st.s[m]! <= at) a = m;
        else b = m;
      }
      const t = (at - st.s[a]!) / Math.max(0.01, st.s[b]! - st.s[a]!);
      const mix = (q: Float32Array): number => q[a]! + (q[b]! - q[a]!) * t;
      const side = hash2(i, salt + 1) < 0.5 ? -1 : 1;
      const bend = mix(st.bend) * side;
      const ford = mix(st.ford);
      const drop = mix(st.drop);
      // How likely here, and how far from the shore (m): [nearest, furthest].
      const clump = valueNoise(at / 8 + id * 40, side * 9 + salt, 87);
      const h = hash2(i, salt + 2);
      let likely = 0;
      let off = 0;
      if (kind === 'reeds') {
        likely = smooth(0.52, 0.66, clump + bend * 0.12) * (1 - smooth(0.05, 0.2, ford)) * (1 - smooth(0.02, 0.05, drop)) * smooth(-0.3, 0, bend);
        off = st.river ? -1.2 + h * 1.4 : -0.45 + h * 0.75;
      } else if (kind === 'sedge') {
        likely = smooth(0.35, 0.6, clump) * (1 - smooth(0.1, 0.4, ford));
        off = -0.1 + h * h * 1.5;
      } else if (kind === 'stone') {
        likely = 0.12 + smooth(0.55, 0.7, clump) * 0.5 + smooth(0.03, 0.09, drop) * 0.6 + smooth(0.15, 0.5, -bend) * 0.4 + smooth(0.1, 0.5, ford) * 0.8;
        off = st.river ? -1.7 + h * 2.7 : -0.7 + h * 1.6;
      } else {
        likely = smooth(0.2, 0.45, bend) * 0.8 + smooth(0.2, 0.8, ford);
        off = -0.5 + h * 2.2;
      }
      if (hash2(i, salt + 3) > likely) continue;
      const dx = st.x[b]! - st.x[a]!, dz = st.z[b]! - st.z[a]!;
      const l = Math.hypot(dx, dz) || 1;
      const r = (mix(st.half) + off) * side;
      const x = st.x[a]! + dx * t - (dz / l) * r;
      const z = st.z[a]! + dz * t + (dx / l) * r;
      if (x < 1 || z < 1 || x > GRID * TILE - 1 || z > GRID * TILE - 1) continue;
      // Where two waters meet the shore is somewhere else.
      const d = shoreDistance(surf, x, z);
      if (Math.abs(d - off) > 0.7) continue;
      const flag = v.flags[Math.floor(z / TILE) * GRID + Math.floor(x / TILE)]!;
      // Nothing stands where people wade across; only flat pebbles lie there.
      if (flag & FORD && kind !== 'pebbles') continue;
      const k = hash2(i, salt + 4);
      const s = kind === 'reeds' ? (st.river ? 0.8 : 0.6) + k * 0.4 : kind === 'sedge' ? 0.7 + k * 0.6 : kind === 'stone' ? 0.24 + k * k * (st.river ? 0.85 : 0.55) : 0.75 + k * 0.6;
      const solid = kind === 'stone' && s > 0.45 && !(flag & WATER);
      out.push({ kind, x, z, s, yaw: hash2(i, salt + 5) * Math.PI * 2, flat: 0.75 + hash2(i, salt + 6) * 0.5, rank: hash2(i, salt + 7), solid });
      n++;
    }
  }
  return out;
}
