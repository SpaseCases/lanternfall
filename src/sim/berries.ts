// Wild berries (9b): patches of bushes at the edge of the woods, placed from the seed when the town
// is founded (never from the sim's rng, so the rest of the land stays as it was). They bear from
// mid-summer to the end of autumn; a gatherer's hut has them picked, and next summer they bear again.

import { BERRY, BUILDINGS, DAYS_PER_SEASON, DAY_TICKS, GRID } from './config.ts';
import { dayIndex } from './clock.ts';
import { inGrid, tileIndex } from './grid.ts';
import { CORE, CREEK, STEEP, WATER } from './landgen.ts';
import { onCampGround } from './nodes.ts';
import { hash2 } from './rng.ts';
import type { Building, ResourceNode, SimState, Unit } from './types.ts';
import type { Valley } from './valley.ts';

/** The bushes of a town founded on `seed` (pure). */
export function placeBushes(seed: number, v: Valley, nodes: readonly ResourceNode[]): SimState['bushes'] {
  const taken = new Uint8Array(GRID * GRID);
  const woods = new Uint8Array(GRID * GRID);
  for (const n of nodes) {
    taken[n.t] = 1;
    if (n.kind !== 'tree') continue;
    const x = n.t % GRID;
    const y = (n.t - x) / GRID;
    for (let ty = y - BERRY.woods; ty <= y + BERRY.woods; ty++) for (let tx = x - BERRY.woods; tx <= x + BERRY.woods; tx++) if (inGrid(tx, ty)) woods[tileIndex(tx, ty)] = 1;
  }
  const free = (x: number, y: number): boolean => {
    if (!inGrid(x, y)) return false;
    const t = tileIndex(x, y);
    return !taken[t] && woods[t] === 1 && !(v.flags[t]! & (WATER | CORE | STEEP | CREEK)) && !onCampGround(v, x, y) && Math.max(Math.abs(x - GRID / 2), Math.abs(y - GRID / 2)) > 6;
  };
  const out: SimState['bushes'] = [];
  const cells = Math.floor(GRID / BERRY.cell);
  for (let c = 0; c < cells * cells; c++) {
    const h = (k: number): number => hash2(seed, 40009 + c * 31 + k);
    if (h(0) >= BERRY.share) continue;
    const cx = ((c % cells) + h(1)) * BERRY.cell;
    const cy = (Math.floor(c / cells) + h(2)) * BERRY.cell;
    const want = BERRY.patch[0] + Math.floor(h(3) * (BERRY.patch[1] - BERRY.patch[0] + 1));
    for (let k = 0, got = 0; k < 12 && got < want; k++) {
      const x = Math.floor(cx + (h(4 + k * 2) - 0.5) * 2 * BERRY.spread);
      const y = Math.floor(cy + (h(5 + k * 2) - 0.5) * 2 * BERRY.spread);
      if (!free(x, y)) continue;
      taken[tileIndex(x, y)] = 1;
      out.push({ t: tileIndex(x, y), left: 0 });
      got++;
    }
  }
  return out;
}

/** Are berries ripe at this time of year? */
export function berrySeason(tick: number): boolean {
  const day = (dayIndex(tick) % (DAYS_PER_SEASON * 4)) + (tick % DAY_TICKS) / DAY_TICKS;
  return day >= BERRY.from && day < BERRY.to;
}

/** Once a tick: the bushes come into fruit, and drop what's left when autumn ends. */
export function ripenBushes(s: SimState): void {
  if (s.tick === 0 || berrySeason(s.tick) === berrySeason(s.tick - 1)) return;
  const left = berrySeason(s.tick) ? BERRY.berries : 0;
  for (const b of s.bushes) b.left = left;
  s.bushRev++;
}

const near = (b: Pick<Building, 'x' | 'y'>, t: number): number => {
  const half = BUILDINGS.gatherer.size / 2;
  const x = t % GRID;
  return (x + 0.5 - b.x - half) ** 2 + ((t - x) / GRID + 0.5 - b.y - half) ** 2;
};

/** The bushes a hut at (x, y) reaches. */
export const bushesNear = (s: SimState, x: number, y: number): SimState['bushes'] => s.bushes.filter((b) => near({ x, y }, b.t) <= BERRY.reach * BERRY.reach);

export const bushAt = (s: SimState, t: number): SimState['bushes'][number] | null => s.bushes.find((b) => b.t === t) ?? null;

/** The nearest bush with fruit that no other picker is after, or -1. */
export function pickBush(s: SimState, b: Building, u: Unit): number {
  let best = -1;
  let bestD = BERRY.reach * BERRY.reach;
  for (const o of s.bushes) {
    if (o.left <= 0) continue;
    const d = near(b, o.t);
    if (d > bestD || (d === bestD && best >= 0)) continue;
    if (s.units.some((v) => v !== u && v.kind === 'villager' && v.plant === o.t)) continue;
    best = o.t;
    bestD = d;
  }
  return best;
}

/** Picks up to n berries off the bush on tile t. */
export function pickBerries(s: SimState, t: number, n: number): number {
  const b = bushAt(s, t);
  if (!b) return 0;
  const got = Math.min(n, b.left);
  b.left -= got;
  if (got > 0) s.bushRev++;
  return got;
}
