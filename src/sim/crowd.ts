// Crowding (M2): attackers push apart so a band spreads along a wall
// instead of stacking on one tile. A spatial hash of tile-sized cells is
// built once a tick from positions at the start of the tick, so the result
// doesn't depend on the order units move in.

import { CROWD, GRID, TILE } from './config.ts';
import { hash2 } from './rng.ts';
import type { SimState, Unit } from './types.ts';

/** Units that push raiders: raiders, rams, the general (M4: they stand off round him) and soldiers (M7). */
const isAttacker = (u: Unit): boolean => (u.kind === 'raider' || u.kind === 'ram' || u.kind === 'general' || u.kind === 'soldier') && u.hp > 0;

/**
 * Push vectors for raiders and soldiers (M7), as a flat array [x0, z0, x1, z1, ...] by index
 * in `s.units` (zeros for everyone else). Raiders push raiders; rams push
 * raiders and aren't pushed themselves. Each neighbour within reach adds
 * (1 - d / radius) along the line between them.
 */
export function crowdPushes(s: SimState): Float64Array {
  const units = s.units;
  const out = new Float64Array(units.length * 2);
  const cells = new Map<number, number[]>();
  let any = false;
  for (let i = 0; i < units.length; i++) {
    const u = units[i]!;
    if (!isAttacker(u)) continue;
    any = true;
    const key = Math.floor(u.z / TILE) * GRID + Math.floor(u.x / TILE);
    const list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  }
  if (!any) return out;
  for (let i = 0; i < units.length; i++) {
    const u = units[i]!;
    if ((u.kind !== 'raider' && u.kind !== 'soldier') || u.hp <= 0 || u.ctrl !== 'ai') continue;
    const cx = Math.floor(u.x / TILE);
    const cz = Math.floor(u.z / TILE);
    let px = 0;
    let pz = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = cells.get((cz + dz) * GRID + (cx + dx));
        if (!list) continue;
        for (const j of list) {
          if (j === i) continue;
          const o = units[j]!;
          // 7j: up top and on the ground don't jostle (nor anyone on a ladder or in a stair tower).
          if (u.up !== o.up || u.climbTo >= 0 || o.climbTo >= 0 || u.tw >= 0 || o.tw >= 0) continue;
          const r = o.kind === 'ram' ? CROWD.ramRadius : o.kind === 'general' ? CROWD.generalRadius : CROWD.radius;
          let ex = u.x - o.x;
          let ez = u.z - o.z;
          const d2 = ex * ex + ez * ez;
          if (d2 >= r * r) continue;
          const d = Math.sqrt(d2);
          if (d < 1e-6) {
            // Exactly on top of each other: split along a direction both agree on.
            const a = hash2(Math.min(u.id, o.id), Math.max(u.id, o.id)) * Math.PI * 2;
            const sign = u.id < o.id ? 1 : -1;
            ex = Math.cos(a) * sign;
            ez = Math.sin(a) * sign;
          } else {
            ex /= d;
            ez /= d;
          }
          const k = 1 - d / r;
          px += ex * k;
          pz += ez * k;
        }
      }
    }
    out[i * 2] = px;
    out[i * 2 + 1] = pz;
  }
  return out;
}
