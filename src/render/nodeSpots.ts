// 18: where on the land a building that lives off something can go: the stone for a quarry, the seams
// for a mine, the bushes for a gatherer's hut, a herd's woods for a hunting hut and the banks for a
// fishing hut. Pure; reads the sim, never writes it. Drawn by spotView.ts.
// 25: a woodcutter's are the trees round where it is held.

import { GRID } from '../sim/config.ts';
import { inGrid, tileIndex } from '../sim/grid.ts';
import type { SimState } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { treesInReach } from '../sim/work.ts';
import { bankTiles } from '../sim/wildlife.ts';

/** The tools whose spots are shown. */
export const SPOT_TOOLS = ['quarry', 'mine', 'gatherer', 'hunter', 'fisher', 'woodcutter'] as const;
export type SpotTool = (typeof SPOT_TOOLS)[number];
export const isSpotTool = (t: string | null): t is SpotTool => (SPOT_TOOLS as readonly string[]).includes(t ?? '');

/** A herd's woods are shown as a round patch this wide (tiles from the middle): the middle is what a hut has to reach. */
const WOODS = 3;

/** One tile to light; `mine`: on land you own (a town without regions owns it all). */
export interface Spot {
  t: number;
  mine: boolean;
}

/** Every tile in explored land that `kind` lives off, each once, in tile order. `at`: where a woodcutter's hut is held (it has too many trees to show them all). */
export function spotsFor(s: SimState, kind: SpotTool, at: { x: number; y: number } | null = null): Spot[] {
  const tiles = new Set<number>();
  if (kind === 'quarry') for (const n of s.nodes) (n.kind === 'stone' && n.left > 0) && tiles.add(n.t);
  if (kind === 'mine') for (const n of s.nodes) (n.kind !== 'stone' && n.kind !== 'tree' && n.left > 0) && tiles.add(n.t);
  if (kind === 'gatherer') for (const b of s.bushes) tiles.add(b.t);
  if (kind === 'fisher') for (const t of bankTiles(valleyFor(s.seed))) tiles.add(t);
  if (kind === 'woodcutter' && at) for (const k of treesInReach(s, at.x, at.y)) tiles.add(s.nodes[k]!.t);
  if (kind === 'hunter') for (const h of s.herds) {
    const x0 = h.home % GRID;
    const y0 = Math.floor(h.home / GRID);
    for (let y = y0 - WOODS; y <= y0 + WOODS; y++) for (let x = x0 - WOODS; x <= x0 + WOODS; x++) if (inGrid(x, y) && (x - x0) ** 2 + (y - y0) ** 2 <= (WOODS + 0.4) ** 2) tiles.add(tileIndex(x, y));
  }
  const v = s.territory ? valleyFor(s.seed) : null;
  const out: Spot[] = [];
  for (const t of [...tiles].sort((a, b) => a - b)) {
    const r = v ? s.regions[v.regionOf[t]!] : undefined;
    if (v && (!r || !r.revealed)) continue; // nobody has seen it yet
    out.push({ t, mine: !v || !!r?.claimed });
  }
  return out;
}
