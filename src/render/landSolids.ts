// The stone and ore piles and the bandit camps: where townView.ts draws them, and the circles people
// walk round (motion.ts, villagerLife.ts, tools/collision-check.ts). Render-only: the sim walks
// over a deposit and through a camp. No DOM, no three.js.

import { BUILDINGS, GRID, NODES, TILE } from '../sim/config.ts';
import { digTiles, treePos, treesOn, treeStands } from '../sim/nodes.ts';
import { holdIn } from '../sim/holds.ts';
import type { SimState } from '../sim/types.ts';
import { valleyFor, type Valley } from '../sim/valley.ts';

/** Metres from the middle of a full stone or ore pile to its outermost rock, and from a tree's middle to the bark. */
const PILE_R = 0.95;
const TRUNK_R = 0.35;

/** Buildings pass: room for a rock pile on a tile where a tree stands (or leans in from the next): how far to shift it, and its largest scale. */
function pileRoom(state: SimState, tx: number, ty: number, v: Valley | null): [number, number, number] {
  const cx = (tx + 0.5) * TILE;
  const cz = (ty + 0.5) * TILE;
  const trees: [number, number][] = [];
  for (let y = ty - 1; y <= ty + 1; y++) {
    for (let x = tx - 1; x <= tx + 1; x++) {
      for (const k of treesOn(state, y * GRID + x)) {
        if (!treeStands(state.nodes[k]!)) continue;
        const p = treePos(state.nodes[k]!, v);
        if (Math.hypot(p.x - cx, p.z - cz) < PILE_R + TRUNK_R) trees.push([p.x - cx, p.z - cz]);
      }
    }
  }
  if (!trees.length) return [0, 0, 1];
  let best: [number, number, number] = [0, 0, 0.2];
  for (let i = -4; i <= 4; i++) {
    for (let j = -4; j <= 4; j++) {
      const [ox, oz] = [i * 0.14, j * 0.14];
      const r = Math.min(1 - Math.abs(ox), 1 - Math.abs(oz), ...trees.map(([x, z]) => Math.hypot(x - ox, z - oz) - TRUNK_R));
      if (r / PILE_R > best[2]) best = [ox, oz, Math.min(1, r / PILE_R)];
    }
  }
  return best;
}

export interface Pile { t: number; kind: 'stone' | 'ore'; x: number; z: number; /** Scale. */ k: number; /** A quarry or a mine digs here: its workers go in among the rocks, so it stops only the general. */ dug: boolean }

/** Every pile drawn now: not dug out, not built on, not in unexplored land (6d: the HUD doesn't name those either). */
export function pilesOf(state: SimState): Pile[] {
  const v = state.territory ? valleyFor(state.seed) : null;
  const out: Pile[] = [];
  const dug = new Set<number>();
  for (const b of state.buildings) if (b.kind === 'quarry' || b.kind === 'mine') for (const i of digTiles(state, b.kind === 'quarry' ? 'stone' : 'ore', b.x, b.y, BUILDINGS[b.kind].size)) dug.add(state.nodes[i]!.t);
  for (const n of state.nodes) {
    if (n.kind === 'tree' || n.left <= 0 || state.grid[n.t] || (v && state.regions[v.regionOf[n.t]!]?.revealed === false)) continue;
    const tx = n.t % GRID;
    const ty = (n.t - tx) / GRID;
    const full = n.kind === 'stone' ? NODES.stoneTile : NODES.oreTile;
    const [ox, oz, room] = pileRoom(state, tx, ty, v);
    out.push({ t: n.t, kind: n.kind, x: (tx + 0.5) * TILE + ox, z: (ty + 0.5) * TILE + oz, k: Math.min(room, 0.45 + 0.55 * Math.min(1, n.left / full)), dug: dug.has(n.t) });
  }
  return out;
}

/** In steps of 10 cm, so a pile being dug doesn't change them with every stroke. */
export const pileCircles = (piles: readonly Pile[], dug: boolean): number[] => piles.filter((p) => p.dug === dug).flatMap((p) => [p.x, p.z, Math.ceil(p.k * 7) / 10]);

export interface Camp { region: number; x: number; z: number; turn: number; held: boolean }

/** Every small camp drawn now, or its ruin (not in unexplored land; 8c: the strongholds are holdView.ts's). */
export function campsOf(state: SimState): Camp[] {
  if (!state.territory) return [];
  const v = valleyFor(state.seed);
  const out: Camp[] = [];
  state.regions.forEach((r, i) => {
    const vr = v.regions[i];
    if (!vr || r.camp === 'none' || !r.revealed || (state.warlords.length && holdIn(v, i))) return;
    out.push({ region: i, x: (vr.hx + 0.5) * TILE, z: (vr.hy + 0.5) * TILE, turn: ((((i + 1) * 2654435761) >>> 0) / 4294967296) * Math.PI * 2, held: r.camp === 'held' });
  });
  return out;
}

/** The camp's solid things (`camp` in city/worksites.ts), [x, z, r] in its own space: tents, shelter, fire, loot, seats, poles and stakes. */
const CAMP: readonly (readonly [number, number, number])[] = [
  [1.75, -1.5, 0.95], [-0.35, 2.05, 0.95], [-1.72, -1.38, 0.95], [0, 0, 0.5], [1.5, 0.5, 0.3], [-1.35, 0.62, 0.3],
  [1.15, 2.2, 0.35], [1.85, 2, 0.3], [0.72, 2.62, 0.22], [-2.35, 0.85, 0.27], [-2.25, 1.4, 0.22], [-0.35, -2.5, 0.12], [2.35, 1.1, 0.15],
  [2.95, 1.1, 0.42], [-2.43, 2, 0.42], [-2.95, -1.1, 0.42], [-0.51, -3.1, 0.42], [2.43, -2, 0.42],
];
/** What's left of one: the stakes still standing. */
const RUIN: readonly (readonly [number, number, number])[] = [[2.4, 2.27, 0.14], [0, 3.3, 0.14], [-2.83, 1.7, 0.14], [-1.99, -2.64, 0.14], [-0.6, -3.25, 0.14], [2.7, -1.89, 0.14]];

export const campCircles = (camps: readonly Camp[]): number[] =>
  camps.flatMap((c) => (c.held ? CAMP : RUIN).flatMap(([x, z, r]) => [c.x + x * Math.cos(c.turn) + z * Math.sin(c.turn), c.z - x * Math.sin(c.turn) + z * Math.cos(c.turn), r]));
