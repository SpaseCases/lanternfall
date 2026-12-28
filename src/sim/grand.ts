// 9c: a church or tavern grows into a grand one on its own plot (owner, 2026-12-23: "a smaller wooden church that you
// upgrade to a gothic church. The gothic church has more range", "Same with the tavern", "Put the bigger ones behind a
// larger town hall level"). It has `grade` 1, like a stone wall, and is a building site (serving nobody) while it's built.

import { AREA, ARROW_STOP_HEIGHT, GRAND, SEAT, TICK_HZ, UPGRADES, type BuildingKind } from './config.ts';
import { NOT_YOURS } from './landWords.ts';
import { isLost } from './lostLand.ts';
import { buildingAt } from './grid.ts';
import { seatLevel } from './seat.ts';
import { emit } from './state.ts';
import type { Building, SimState } from './types.ts';

export type GrandKind = keyof typeof GRAND;
type Graded = Pick<Building, 'kind' | 'grade'>;

export const canGrow = (kind: BuildingKind): kind is GrandKind => kind in GRAND;

/** Its grand version's numbers if it is one (or is being built into one). */
export const grandOf = (b: Graded): (typeof GRAND)[GrandKind] | null => (b.grade === 1 && canGrow(b.kind) ? GRAND[b.kind] : null);

/** How far (tiles, middle to middle) a well, church or tavern serves. */
export const areaOf = (b: { kind: 'well' | GrandKind; grade?: number }): number => (b.grade === 1 && b.kind !== 'well' ? GRAND[b.kind].area : AREA[b.kind]);

/** How high it stops arrows. */
export const topOf = (b: Graded): number => grandOf(b)?.tall ?? UPGRADES[b.kind]?.[b.grade - 1]?.tall ?? ARROW_STOP_HEIGHT[b.kind];

export type GrandProblem = 'none' | 'building' | 'lost' | 'grand' | 'locked' | 'wood' | 'stone' | null;

/** Why this building can't be made grand now, or null if it can. */
export function grandProblem(s: SimState, b: Building | null | undefined): GrandProblem {
  if (!b || !canGrow(b.kind)) return 'none';
  if (b.grade === 1) return 'grand';
  if (b.work > 0 || b.fire > 0) return 'building';
  if (isLost(s, b)) return 'lost'; // 28
  if (seatLevel(s) < GRAND[b.kind].level) return 'locked';
  if (s.wood < GRAND[b.kind].wood) return 'wood';
  if (s.stone < GRAND[b.kind].stone) return 'stone';
  return null;
}

export const GRAND_SAY: Record<Exclude<GrandProblem, null>, string> = {
  none: 'Only a church or a tavern can be made grand.',
  building: 'Finish it first.',
  lost: NOT_YOURS,
  grand: 'It is as grand as it gets.',
  locked: `That needs a ${SEAT.names[GRAND.church.level]}: raise your main building first.`,
  wood: 'Not enough wood.',
  stone: 'Not enough stone.',
};

/** Makes `b` the grand one: it keeps its damage, gains the difference in hp and goes to the builders. */
export function toGrand(b: Building): void {
  if (!canGrow(b.kind)) return;
  const g = GRAND[b.kind];
  b.grade = 1;
  b.hp += g.hp - g.from;
  b.pathHp = g.hp;
  b.work = Math.max(1, Math.round(g.build * TICK_HZ));
}

/** The 'upgrade' command on a church or tavern: paid now. */
export function enlarge(s: SimState, x: number, y: number): boolean {
  const b = buildingAt(s, x, y);
  const p = grandProblem(s, b);
  if (p) {
    emit(s, 'denied', GRAND_SAY[p]);
    return false;
  }
  const g = GRAND[b!.kind as GrandKind];
  s.wood -= g.wood;
  s.stone -= g.stone;
  toGrand(b!);
  s.walkRev++;
  return true;
}
