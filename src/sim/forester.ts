// 6e: the forester. Its workers plant saplings on free ground round the hut, only in forest
// regions of yours (the owner: "only in forest bioms"); a sapling is a tree after one season.
// The rules on ground live here; the walking and planting is the villager brain's (economy.ts).

import { bushAt } from './berries.ts';
import { isField } from './fields.ts';
import { BUILDINGS, FORESTER, GRID } from './config.ts';
import { inGrid, tileIndex } from './grid.ts';
import { buildable } from './landgen.ts';
import { depositAt, onCampGround, treeNear, treesOn } from './nodes.ts';
import { isRoad } from './roads.ts';
import type { Building, SimState, Unit } from './types.ts';
import { valleyFor } from './valley.ts';

/** The middle of a hut's footprint with its corner at (x, y), in tiles. */
function centreOf(x: number, y: number): [number, number] {
  const half = BUILDINGS.forester.size / 2;
  return [x + half, y + half];
}

/** Tiles within FORESTER.reach of a hut with its corner at (x, y) (tile centres inside the circle), nearest first, ties in tile order. */
export function plantCircle(x: number, y: number): number[] {
  const [cx, cy] = centreOf(x, y);
  const R = FORESTER.reach;
  const out: [number, number][] = [];
  for (let ty = Math.floor(cy - R); ty <= Math.ceil(cy + R); ty++) {
    for (let tx = Math.floor(cx - R); tx <= Math.ceil(cx + R); tx++) {
      if (!inGrid(tx, ty)) continue;
      const d = (tx + 0.5 - cx) ** 2 + (ty + 0.5 - cy) ** 2;
      if (d <= R * R) out.push([d, tileIndex(tx, ty)]);
    }
  }
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return out.map(([, t]) => t);
}

/** Forest ground of yours: in a region of kind forest (claimed, while territory is on), dry, not a ford, mountain or steep slope, off a camp's ground. */
export function forestGround(s: SimState, t: number): boolean {
  const v = valleyFor(s.seed);
  const r = v.regionOf[t]!;
  const reg = v.regions[r];
  if (!reg || reg.kind !== 'forest') return false;
  if (s.territory && !s.regions[r]?.claimed) return false;
  if (!buildable(v, t)) return false;
  const x = t % GRID;
  return !onCampGround(v, x, (t - x) / GRID);
}

export type PlantProblem = 'notForest' | 'taken' | 'tree' | 'deposit' | 'targeted' | null;

/** Why a sapling can't go on tile t now, or null. `by`: the planter asking (its own target doesn't count). */
export function plantProblem(s: SimState, t: number, by: Unit | null = null): PlantProblem {
  if (!forestGround(s, t)) return 'notForest';
  if (s.grid[t] || isRoad(s, t) || isField(s, t) || bushAt(s, t)) return 'taken';
  if (depositAt(s, t)) return 'deposit';
  const x = t % GRID;
  if (treeNear(s, x, (t - x) / GRID, FORESTER.spacing)) return 'tree';
  for (const o of s.units) if (o !== by && o.kind === 'villager' && o.plant >= 0 && Math.abs((o.plant % GRID) - x) <= FORESTER.spacing && Math.abs(Math.floor(o.plant / GRID) - Math.floor(t / GRID)) <= FORESTER.spacing) return 'targeted';
  return null;
}

/** Trees and saplings standing (not stumps) on the tiles of a hut's circle. */
export function standingIn(s: SimState, b: Building): number {
  let n = 0;
  for (const t of plantCircle(b.x, b.y)) for (const k of treesOn(s, t)) if (s.nodes[k]!.left > 0 || s.nodes[k]!.sap) n++;
  return n;
}

/** Is any tile within reach of a hut at (x, y) forest ground of yours? (The build ghost's check.) */
export function forestInReach(s: SimState, x: number, y: number): boolean {
  return plantCircle(x, y).some((t) => forestGround(s, t));
}

/**
 * Where a planter of hut b plants next: the free forest tile nearest the hut, or -1, and 'full'
 * once FORESTER.cap trees stand in its circle. Tiles touching the hut stay clear for its door.
 */
export function pickPlantTile(s: SimState, b: Building, u: Unit): number | 'full' {
  const circle = plantCircle(b.x, b.y);
  // Saplings on their way count too, so two planters can't both take the last place.
  const inCircle = new Set(circle);
  let pending = 0;
  for (const o of s.units) if (o !== u && o.kind === 'villager' && o.plant >= 0 && inCircle.has(o.plant)) pending++;
  if (standingIn(s, b) + pending >= FORESTER.cap) return 'full';
  const size = BUILDINGS.forester.size;
  for (const t of circle) {
    const x = t % GRID;
    const y = (t - x) / GRID;
    if (x >= b.x - 1 && x <= b.x + size && y >= b.y - 1 && y <= b.y + size) continue;
    if (plantProblem(s, t, u) === null) return t;
  }
  return -1;
}
