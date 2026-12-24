// 9l: where builders camp (sim/home.ts `siteCamps`): a tent with its fire on open ground beside the site.
import { landBlocked } from '../sim/field.ts';
import { GRID, TILE, BUILDINGS } from '../sim/config.ts';
import { terrainHeight } from '../sim/land.ts';
import { isRoad } from '../sim/roads.ts';
import { isLaid } from '../sim/yards.ts';
import type { Building, SimState } from '../sim/types.ts';

/** The tent's middle, which way its mouth looks (toward the site), and where they stoop to go in. Null where there's no room. */
export interface TentPlace { x: number; z: number; yaw: number; mouth: [number, number] }
/** Tiles between the site and the tent, at most; the most the ground under it may fall (m). */
const GAP = 3;
const FALL = 0.7;
/** From the middle toward the mouth (m): between the tent and its fire. */
const MOUTH = 0.68;

const known = new Map<string, TentPlace | null>();

export function tentPlace(s: SimState, b: Building): TentPlace | null {
  const key = `${s.seed}|${b.id}|${b.x},${b.y}|${s.gridRev}|${s.nodeRev}`;
  const had = known.get(key);
  if (had !== undefined) return had;
  if (known.size > 64) known.clear();
  const size = BUILDINGS[b.kind].size;
  const lo = 2 + GAP;
  const trees = new Set<number>();
  for (const n of s.nodes) {
    const x = n.t % GRID, y = (n.t - x) / GRID;
    if (n.left > 0 && x >= b.x - lo && x <= b.x + size + lo && y >= b.y - lo && y <= b.y + size + lo) trees.add(n.t);
  }
  const wild = landBlocked(s);
  const clear = (x: number, y: number): boolean => {
    const t = y * GRID + x;
    return x >= 0 && y >= 0 && x < GRID && y < GRID && s.grid[t] === 0 && !wild[t] && !isRoad(s, t) && !isLaid(s, t) && !trees.has(t);
  };
  let best: TentPlace | null = null;
  let least = Infinity;
  for (let y = b.y - lo; y <= b.y + size + GAP; y++) for (let x = b.x - lo; x <= b.x + size + GAP; x++) {
    // Two tiles by two, a step clear of the site.
    const gx = Math.max(b.x - (x + 2), x - (b.x + size), 0), gy = Math.max(b.y - (y + 2), y - (b.y + size), 0);
    if (Math.max(gx, gy) < 1 || !clear(x, y) || !clear(x + 1, y) || !clear(x, y + 1) || !clear(x + 1, y + 1)) continue;
    const cx = (x + 1) * TILE, cz = (y + 1) * TILE;
    const hs = [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6], [0, 0]].map(([dx, dz]) => terrainHeight(cx + dx!, cz + dz!));
    const fall = Math.max(...hs) - Math.min(...hs);
    if (fall > FALL) continue;
    const dx = (b.x + size / 2) * TILE - cx, dz = (b.y + size / 2) * TILE - cz;
    const cost = Math.hypot(dx, dz) + fall * 6;
    if (cost >= least) continue;
    least = cost;
    const yaw = Math.abs(dx) > Math.abs(dz) ? (Math.sign(dx) * Math.PI) / 2 : dz > 0 ? 0 : Math.PI;
    best = { x: cx, z: cz, yaw, mouth: [cx + Math.sin(yaw) * MOUTH, cz + Math.cos(yaw) * MOUTH] };
  }
  known.set(key, best);
  return best;
}
