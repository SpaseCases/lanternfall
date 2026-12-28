// 7f: the main building's level (camp, hall, manor, keep), raising it, what it unlocks, how many
// regions it lets you hold, the rising cost of outposts, and the spoils of a camp or a raid.
// The main building is the `keep` kind with its level in `grade` (like 7c's wall grades), so
// pathing, raids, the stores and the loss rule work at every level.

import { BUILDINGS, GRAND, SEAT, SPOILS, SQUAD, TICK_HZ, WALK, type BuildableKind } from './config.ts';
import { ringsOf } from './valley.ts';
import { keepOf } from './grid.ts';
import { towerKind } from './walks.ts';
import { villagerCount } from './economy.ts';
import { emit } from './state.ts';
import { addToStores } from './stores.ts';
import { valleyOf } from './territory.ts';
import type { Building, SimState } from './types.ts';

export type SeatLevel = 0 | 1 | 2 | 3;

/** The level the main building stands at now (a raise still building counts as the old level). */
export function seatLevel(s: SimState): SeatLevel {
  const k = keepOf(s);
  if (!k) return 0;
  return Math.max(0, k.grade - (k.work > 0 ? 1 : 0)) as SeatLevel;
}

/** A level's name: camp, hall, manor or keep. */
export function seatName(level: number): string {
  return SEAT.names[Math.max(0, Math.min(3, level))]!;
}

/** What the main building is called now (whatever level it stands at; a scripted town has a keep). */
export function seatNow(s: SimState): string {
  return s.territory ? seatName(seatLevel(s)) : 'keep';
}

/** The main building's full hp at the level it stands at. */
export function seatHp(b: Building): number {
  return SEAT.hp[Math.max(0, Math.min(3, b.grade - (b.work > 0 ? 1 : 0)))]!;
}

/** Regions held or being claimed (an outpost site counts: it will hold one). */
export function regionsHeld(s: SimState): number {
  let n = 0;
  for (const st of s.regions) if (st.claimed || st.outpost >= 0) n++;
  return n;
}

/** How many regions the main building lets you hold (no cap in a scripted town: territory is off). */
export function regionCap(s: SimState): number {
  return SEAT.regions[seatLevel(s)]!;
}

/** The level a building needs, and whether yours has it (always, in a scripted town). */
export function lockedBy(s: SimState, kind: BuildableKind): number | null {
  const need = SEAT.unlock[kind] ?? 0;
  return s.territory && seatLevel(s) < need ? need : null;
}

/** Stone walls and gatehouses need a hall. */
export function stoneLocked(s: SimState): boolean {
  return s.territory && seatLevel(s) < SEAT.stoneWall;
}

/** What a building costs to place now: its BUILDINGS row, but each outpost after the first costs more. */
export function costOf(s: SimState, kind: BuildableKind, x?: number, y?: number): { wood: number; stone: number } {
  const def = BUILDINGS[kind];
  // 7j: a fire lookout or a log tower is all timber; the stone tower (beside stone) keeps its row.
  if (kind === 'tower' && x !== undefined && y !== undefined && towerKind(s, x, y) !== 'stone') return { ...WALK.woodTower };
  if (kind !== 'outpost' || !s.territory) return { wood: def.wood, stone: def.stone };
  // Outposts already held or being built beyond the home region (start outposts count: they hold land).
  const k = Math.max(0, regionsHeld(s) - 1);
  const f = 1 + SEAT.outpostRise * k;
  return { wood: Math.round(def.wood * f), stone: Math.round(def.stone * f) };
}

export type RaiseProblem = 'top' | 'raising' | 'wood' | 'stone' | 'gold' | 'people' | 'none' | null;

export const RAISE_SAY: Record<Exclude<RaiseProblem, null>, string> = {
  top: 'The keep is as high as it goes.',
  raising: 'It is being raised already.',
  wood: 'Not enough wood to raise it.',
  stone: 'Not enough stone to raise it.',
  gold: 'Not enough gold to raise it.',
  people: 'Not enough people live here to raise it yet.',
  none: 'There is no main building.',
};

/** Why the main building can't be raised a level now, or null if it can. */
export function raiseProblem(s: SimState): RaiseProblem {
  const k = keepOf(s);
  if (!k) return 'none';
  if (k.work > 0) return 'raising';
  if (k.grade >= 3) return 'top';
  const c = SEAT.raise[k.grade + 1]!;
  if (s.wood < c.wood) return 'wood';
  if (s.stone < c.stone) return 'stone';
  if (s.gold < c.gold) return 'gold';
  if (villagerCount(s) < c.people) return 'people';
  return null;
}

/** The 'raise' command: pay for the next level; the builders put it up round the old one. */
export function raise(s: SimState): boolean {
  const p = raiseProblem(s);
  if (p) {
    emit(s, 'denied', RAISE_SAY[p]);
    return false;
  }
  const k = keepOf(s)!;
  const to = k.grade + 1;
  const c = SEAT.raise[to]!;
  s.wood -= c.wood;
  s.stone -= c.stone;
  s.gold -= c.gold;
  k.grade = to;
  k.work = Math.max(1, Math.round(c.build * TICK_HZ));
  emit(s, 'raising', `The builders start raising the ${seatName(to - 1)} to a ${seatName(to)}.`);
  return true;
}

/** The builders finished a raise: the new level stands, with the hp it adds. */
export function onRaised(s: SimState, k: Building): void {
  const old = SEAT.hp[Math.max(0, k.grade - 1)]!;
  k.hp += SEAT.hp[k.grade]! - old;
  k.pathHp = k.hp;
  // 9l: the hall can raise a small squad, and has old weapons for it.
  const arms = k.grade === 1 ? addToStores(s, 'weapons', SQUAD.hallArms) : 0;
  emit(s, 'raised', `The ${seatName(k.grade)} is raised: you may hold ${k.grade >= 3 ? 'every region' : `${SEAT.regions[k.grade]} regions`}${unlockedAt(k.grade)}.${arms ? ` ${arms} old weapons hang in it, enough for a squad: raise one in the Army panel.` : ''}`, k);
}

function unlockedAt(level: number): string {
  const names = (Object.keys(SEAT.unlock) as BuildableKind[]).filter((kind) => SEAT.unlock[kind] === level);
  if (level === SEAT.stoneWall) names.push('stone wall' as BuildableKind);
  if (level === GRAND.church.level) names.push('a Gothic church' as BuildableKind, 'a coaching inn' as BuildableKind);
  // 9g: what can be built up from here on.
  const up = [...(level === 1 ? ['cottages'] : level === 2 ? ['stone houses', 'better workshops', 'storehouses, barracks and towers'] : [])];
  names.push(...(up as BuildableKind[]));
  return names.length ? `, and build ${names.join(', ')}` : '';
}

/** A message for a building the main building is too low for. */
export function lockedSay(kind: BuildableKind, level: number): string {
  return `${kind[0]!.toUpperCase()}${kind.slice(1)} needs a ${seatName(level)}: raise your main building first.`;
}

/** Spoils of a cleared bandit camp in region r: gold and food, more the farther out it lies. */
export function campSpoils(s: SimState, r: number): { gold: number; food: number } {
  const v = valleyOf(s);
  const ring = ringsOf(v);
  const f = Math.min(1, Math.max(0, ((ring[r] ?? 1) - 1) / (SPOILS.farRing - 1)));
  const gold = Math.round(SPOILS.campGold[0] + f * (SPOILS.campGold[1] - SPOILS.campGold[0]));
  const food = Math.round(SPOILS.campFood[0] + f * (SPOILS.campFood[1] - SPOILS.campFood[0]));
  return { gold, food };
}

/** Spoils of a beaten raid of `size` raiders. */
export function raidSpoils(size: number): { gold: number; stone: number; weapons: number } {
  return { gold: SPOILS.raidGold * size, stone: SPOILS.raidStone * size, weapons: Math.floor(size / SPOILS.raidWeaponEvery) };
}
