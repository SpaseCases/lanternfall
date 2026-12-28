// 9g: houses, workshops, storehouses, barracks and archer towers built up in place (owner, 2026-12-23: a house gives
// "Room, happiness, and taxes" at each step; workshops 25% faster, a storehouse twice the room, a barracks a third
// squad, a tower more range and hp). It keeps working as it was while the builders are on it: what's left to do is in
// `Building.up`, not `work`, and `grade` goes up when that's done. Numbers in UPGRADES, HOUSE and BETTER (config.ts).

import { BETTER, BUILDINGS, GRID, HOUSE, SEAT, SQUAD, STORE_ADD, TICK_HZ, TOWER, UPGRADES, WORKSHOPS, type BuildingKind, type UpgradeStep } from './config.ts';
import { NOT_YOURS } from './landWords.ts';
import { isLost } from './lostLand.ts';
import { keepOf } from './grid.ts';
import { seatLevel } from './seat.ts';
import { emit } from './state.ts';
import type { Building, SimState } from './types.ts';

type Graded = Pick<Building, 'kind' | 'grade'>;

const stepsOf = (kind: BuildingKind): readonly UpgradeStep[] => UPGRADES[kind] ?? [];

/** The step a building stands at (null as first built, or if its kind has none). */
export const stepOf = (b: Graded): UpgradeStep | null => stepsOf(b.kind)[b.grade - 1] ?? null;
/** The step it can still be built up to (null at the top). */
export const nextStep = (b: Graded): UpgradeStep | null => stepsOf(b.kind)[b.grade] ?? null;

/** Do builders have work here: a site, or an upgrade under way. */
export const inHand = (b: Pick<Building, 'work' | 'up'>): boolean => b.work > 0 || b.up > 0;

/** What its upgrades cost, up to the step it stands at. */
export function stepsPrice(b: Graded): { wood: number; stone: number } {
  const p = { wood: 0, stone: 0 };
  for (const g of stepsOf(b.kind).slice(0, b.grade)) (p.wood += g.wood), (p.stone += g.stone);
  return p;
}

/** Villagers a house has room for. */
export const roomIn = (b: Graded): number => HOUSE.room[b.grade] ?? HOUSE.room[0]!;
/** Of each good, what a storehouse holds. */
export const storeRoom = (b: Graded): number => STORE_ADD * (b.grade ? BETTER.store : 1);
/** Squads a barracks trains. */
export const squadsAt = (b: Graded): number => SQUAD.perBarracks + (b.grade ? BETTER.squads : 0);
/** 9l: squads a building of the town trains now: a finished barracks its two or three, the main building one from the hall on. */
export const squadRoom = (s: SimState, b: Building): number => (b.kind === 'barracks' ? (b.work > 0 ? 0 : squadsAt(b)) : b.kind === 'keep' && seatLevel(s) >= 1 ? 1 : 0);
/** 9l: how many more squads the town can raise: at the barracks, and at the hall. */
export function squadsFree(s: SimState): { barracks: number; hall: number } {
  const out = { barracks: 0, hall: 0 };
  for (const b of s.buildings) {
    const room = squadRoom(s, b);
    if (room) out[b.kind === 'keep' ? 'hall' : 'barracks'] += Math.max(0, room - s.squads.filter((q) => q.barracks === b.id).length);
  }
  return out;
}
/** How far an archer tower shoots (m). */
export const towerRange = (b: Graded): number => (b.grade ? BETTER.range : TOWER.range);
/** How fast a workshop works for being a better one. */
export const shopPace = (b: Graded): number => (b.grade && WORKSHOPS.includes(b.kind) ? BETTER.pace : 1);

export type StepProblem = 'none' | 'building' | 'fire' | 'lost' | 'top' | 'locked' | 'wood' | 'stone' | null;

/** Why this building can't be built up now, or null if it can. */
export function stepProblem(s: SimState, b: Building | null | undefined): StepProblem {
  if (!b || !UPGRADES[b.kind]) return 'none';
  if (inHand(b)) return 'building';
  if (b.fire > 0) return 'fire';
  if (isLost(s, b)) return 'lost'; // 28
  const g = nextStep(b);
  if (!g) return 'top';
  if (seatLevel(s) < g.level) return 'locked';
  if (s.wood < g.wood) return 'wood';
  if (s.stone < g.stone) return 'stone';
  return null;
}

export function stepSays(b: Graded, p: Exclude<StepProblem, null>): string {
  switch (p) {
    case 'none': return "That can't be built up.";
    case 'building': return 'The builders are still at it.';
    case 'fire': return 'It is on fire.';
    case 'lost': return NOT_YOURS;
    case 'top': return 'It is as good as it gets.';
    case 'locked': return `That needs a ${SEAT.names[nextStep(b)?.level ?? 0]!.toLowerCase()}: raise your main building first.`;
    case 'wood': return 'Not enough wood.';
    case 'stone': return 'Not enough stone.';
  }
}

/** The 'upgrade' command on one of these: paid now, built by the villagers. */
export function buildUp(s: SimState, b: Building): boolean {
  const p = stepProblem(s, b);
  if (p) {
    emit(s, 'denied', stepSays(b, p));
    return false;
  }
  const g = nextStep(b)!;
  s.wood -= g.wood;
  s.stone -= g.stone;
  b.up = Math.max(1, Math.round(g.build * TICK_HZ));
  return true;
}

/** 25: what one order to build up a street would do now. */
export interface StreetPlan {
  /** The houses it builds up a step, nearest the main building first, and what they cost together. */
  now: Building[];
  wood: number;
  stone: number;
  /** Houses the stores can't pay for too. */
  left: number;
  /** Houses whose next step waits for a better main building, and that level. */
  locked: number;
  level: number;
}

/**
 * 25: which of these houses can be built up a step, and the price: as many as the stores pay for,
 * nearest the main building first (one that costs too much is passed over for the next). The tool
 * shows it and the command pays it.
 */
export function streetPlan(s: SimState, ids: readonly number[]): StreetPlan {
  const p: StreetPlan = { now: [], wood: 0, stone: 0, left: 0, locked: 0, level: 0 };
  const asked = new Set(ids);
  const k = keepOf(s);
  const mid = (b: Building): [number, number] => [b.x + BUILDINGS[b.kind].size / 2, b.y + BUILDINGS[b.kind].size / 2];
  const [kx, ky] = k ? mid(k) : [GRID / 2, GRID / 2];
  const far = (b: Building): number => (mid(b)[0] - kx) ** 2 + (mid(b)[1] - ky) ** 2;
  for (const b of s.buildings.filter((o) => o.kind === 'house' && asked.has(o.id)).sort((a, o) => far(a) - far(o) || a.id - o.id)) {
    const why = stepProblem(s, b);
    const g = nextStep(b);
    if (why === 'locked') p.locked++, (p.level = Math.max(p.level, g!.level));
    if (!g || (why && why !== 'wood' && why !== 'stone')) continue;
    if (p.wood + g.wood > s.wood || p.stone + g.stone > s.stone) {
      p.left++;
      continue;
    }
    p.now.push(b);
    p.wood += g.wood;
    p.stone += g.stone;
  }
  return p;
}

/** 25: the 'upgradeHouses' command: a whole street a step up with one order. */
export function upgradeHouses(s: SimState, ids: readonly number[]): void {
  const p = streetPlan(s, ids);
  if (!p.now.length) {
    emit(s, 'denied', p.left ? "The stores can't pay for any of them." : 'No house there can be built up now.');
    return;
  }
  for (const b of p.now) buildUp(s, b);
  if (p.left) emit(s, 'idle', `${p.now.length} ${p.now.length === 1 ? 'house is' : 'houses are'} being built up. The stores can't pay for the other ${p.left} yet.`);
}

/** The builders are done: a step better. It keeps its damage and gains the difference in hp. */
export function builtUp(s: SimState, b: Building, hpOf: (b: Building) => number): void {
  const old = hpOf(b);
  b.up = 0;
  b.grade++;
  b.hp += hpOf(b) - old;
  b.pathHp = b.hp;
  s.gridRev++; // its drawing, and the way round its door
  s.walkRev++;
}
