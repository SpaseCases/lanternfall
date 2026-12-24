// 9u: what every building reaches, for the ranges drawn on the ground. Pure, and only numbers the rules
// themselves use (config.ts, `areaOf`, `towerRange`); test/reach.test.ts tries the rules just inside and
// just outside each edge. A new building goes in `reachesOf` or in `NO_REACH`: the test asks for one.

import { AREA, BERRY, BUILDINGS, ENGINE, FIELD, FIREWOOD_REACH, FORESTER, HUNT, LIGHT, MORGUE, PASTURE, REPAIR, TILE, WOOD_REACH, type EngineKind } from './config.ts';
import { areaOf } from './grand.ts';
import { buildingCentre } from './grid.ts';
import type { Building } from './types.ts';
import { towerRange } from './upgrades.ts';

/** What happens inside a reach; each has its own colour and words. */
export type ReachWhat = 'water' | 'church' | 'tavern' | 'shots' | 'safe' | 'light' | 'wood' | 'plants' | 'berries' | 'deer' | 'fields' | 'pasture' | 'repair' | 'dead'
  /** 9v: where archers' volleys land. */
  | 'volley';

/** A circle, or a square (`square`), round (x, z) in metres. r: to its edge; min: nothing nearer than this. */
export interface Reach {
  what: ReachWhat;
  square: boolean;
  x: number;
  z: number;
  r: number;
  min: number;
}

/** A building that stands, or the ghost of one. */
export type Reacher = Pick<Building, 'kind' | 'x' | 'y'> & { grade?: number; torch?: boolean; brazier?: boolean; engine?: { kind: EngineKind } | null; turn?: number };

/** Buildings that work only where they stand (a fishing hut has its water: `waterAt`). */
export const NO_REACH: ReadonlySet<Building['kind']> = new Set<Building['kind']>([
  'granary', 'smelter', 'smithy', 'forge', 'coppersmith', 'mint', 'weaver', 'windmill', 'bakery', 'brewery', 'smokehouse', 'coop', 'pigpen',
  'quarry', 'mine', 'stable', 'scoutpost', 'outpost', 'market', 'tradepost', 'fisher',
]);

/** Everything a building reaches, the one it's built for first. `weather`: how far archers see now (`rangeIn`). */
export function reachesOf(b: Reacher, weather = 1): Reach[] {
  const c = buildingCentre(b);
  const round = (what: ReachWhat, r: number, min = 0): Reach => ({ what, square: false, ...c, r, min });
  const tiles = (what: ReachWhat, n: number): Reach => round(what, n * TILE);
  const square = (what: ReachWhat, n: number): Reach => ({ what, square: true, ...c, r: (BUILDINGS[b.kind].size / 2 + n) * TILE, min: 0 });
  const grade = b.grade ?? 0;
  const L = LIGHT.radius;
  switch (b.kind) {
    case 'well': case 'church': case 'tavern': return [tiles(b.kind === 'well' ? 'water' : b.kind, areaOf({ kind: b.kind, grade }))];
    case 'tower': return [round('shots', towerRange({ kind: b.kind, grade }) * weather), tiles('safe', AREA.guard), tiles('light', b.brazier ? L.brazier : L.torch)];
    case 'enginetower': {
      const safe = tiles('safe', AREA.guard);
      if (!b.engine) return [safe];
      return [round('shots', ENGINE[b.engine.kind].range, ENGINE[b.engine.kind].min), safe];
    }
    case 'stairtower': return [tiles('safe', AREA.guard), tiles('light', L.torch)];
    case 'barracks': return [tiles('safe', AREA.guard)];
    case 'lamp': return [tiles('light', L.lamp)];
    case 'gate': return [tiles('light', L.torch)];
    case 'house': return [tiles('light', L.house)];
    case 'wall': return b.brazier ? [tiles('light', L.brazier)] : b.torch ? [tiles('light', L.torch)] : [];
    case 'keep': return [tiles('light', L.seat), tiles('wood', FIREWOOD_REACH)];
    case 'storehouse': return [tiles('wood', FIREWOOD_REACH)];
    case 'woodcutter': return [tiles('wood', WOOD_REACH)];
    case 'forester': return [tiles('plants', FORESTER.reach)];
    case 'gatherer': return [tiles('berries', BERRY.reach)];
    case 'hunter': return [tiles('deer', HUNT.reach)];
    case 'farm': return [square('fields', FIELD.reach)];
    case 'byre': return [square('pasture', PASTURE.reach)];
    case 'builder': return [tiles('repair', REPAIR.reach)];
    case 'morgue': return [tiles('dead', MORGUE.reach)];
    default: return [];
  }
}

/** Is a point (metres) inside a reach? */
export function covers(r: Reach, x: number, z: number): boolean {
  if (r.square) return Math.abs(x - r.x) <= r.r && Math.abs(z - r.z) <= r.r;
  const d2 = (x - r.x) ** 2 + (z - r.z) ** 2;
  return d2 <= r.r ** 2 && d2 >= r.min ** 2;
}
