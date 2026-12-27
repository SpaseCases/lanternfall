// 7d: raiders grouped into bands, nearest the keep first, for the N key (again for the next band)
// and the raid button. Raiders and rams count; bandits (raiders guarding a camp), soldiers and
// the general don't. Pure.

import type { Raid, Unit } from '../sim/types.ts';

export interface Band {
  x: number;
  z: number;
  n: number;
  /** Metres from the keep. */
  d: number;
}

/** Raiders within this of one another (m) are one band. */
export const BAND_LINK = 18;

/** The raiders and rams that count, less (8) the bands nobody has seen yet. */
export function seenFoes(units: readonly Unit[], raids: readonly Raid[]): Unit[] {
  const unseen = new Set(raids.filter((r) => !r.done && !r.seen).map((r) => r.id));
  return units.filter((u) => !unseen.has(u.raid) && (u.kind === 'raider' || u.kind === 'ram') && u.hp > 0 && u.camp < 0);
}

export function raidBands(units: readonly Unit[], keepX: number, keepZ: number, raids: readonly Raid[] = []): Band[] {
  const foes = seenFoes(units, raids);
  const band = new Int32Array(foes.length).fill(-1);
  const out: Band[] = [];
  for (let i = 0; i < foes.length; i++) {
    if (band[i]! >= 0) continue;
    // Flood out from this raider through any within BAND_LINK.
    const id = out.length;
    band[i] = id;
    const queue = [i];
    let x = 0;
    let z = 0;
    for (let k = 0; k < queue.length; k++) {
      const a = foes[queue[k]!]!;
      x += a.x;
      z += a.z;
      for (let j = 0; j < foes.length; j++) {
        if (band[j]! >= 0) continue;
        const b = foes[j]!;
        if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= BAND_LINK * BAND_LINK) {
          band[j] = id;
          queue.push(j);
        }
      }
    }
    x /= queue.length;
    z /= queue.length;
    out.push({ x, z, n: queue.length, d: Math.hypot(x - keepX, z - keepZ) });
  }
  return out.sort((a, b) => a.d - b.d || b.n - a.n);
}
