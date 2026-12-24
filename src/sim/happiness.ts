// 9c: happiness: one town score, 0 to 100, from the parts in MOOD.parts. Worked out at dawn
// (`stepMood`) and kept in `s.mood`; `moodNow` says what it would be this minute, for the panel.
// Homes are what counts: a part's share is the share of the villagers whose home it reaches.

import { ALE, AREA, BUILDINGS, FOOD_KINDS, FOOD_PER_DAY, GRID, HOUSE, MOOD, MOOD_PARTS, WARES, WELL, type MoodPart } from './config.ts';
import { blessed, unburied } from './burials.ts';
import { seasonOf } from './clock.ts';
import { walledIn } from './enclosed.ts';
import { areaOf, type GrandKind } from './grand.ts';
import { findBuilding, inGrid, keepOf, tileIndex } from './grid.ts';
import { eaters } from './larder.ts';
import { litMask } from './lights.ts';
import { isRoad } from './roads.ts';
import { nobleLift } from './noble.ts';
import { townLift } from './townEvents.ts';
import type { Building, SimState } from './types.ts';
import { shopPace } from './upgrades.ts';

export interface Home {
  b: Building;
  /** Villagers living there. */
  folk: number;
}

/** Every home with someone in it: the main building first, then the houses in the order built. */
export function homesOf(s: SimState): Home[] {
  const folk = new Map<number, number>();
  const keep = keepOf(s);
  for (const u of s.units) {
    if (u.kind !== 'villager') continue;
    const id = u.home >= 0 && findBuilding(s, u.home) ? u.home : keep ? keep.id : -1;
    folk.set(id, (folk.get(id) ?? 0) + 1);
  }
  return s.buildings.filter((b) => folk.has(b.id)).map((b) => ({ b, folk: folk.get(b.id)! }));
}

type Spot = Pick<Building, 'kind' | 'x' | 'y'>;
const mid = (b: Spot): [number, number] => [b.x + BUILDINGS[b.kind].size / 2, b.y + BUILDINGS[b.kind].size / 2];

/** Is the middle of `b` within `r` tiles of the middle of `from`? */
export function inArea(from: Spot, b: Spot, r: number): boolean {
  const [x, y] = mid(from);
  const [X, Y] = mid(b);
  return (x - X) ** 2 + (y - Y) ** 2 <= r * r;
}

const open = (b: Building): boolean => b.work === 0 && b.fire === 0;
const served = (s: SimState, kind: 'well' | 'church', b: Building): boolean => s.buildings.some((o) => o.kind === kind && open(o) && (BUILDINGS[kind].workers === 0 || o.workers.length > 0) && inArea(o, b, areaOf(o as { kind: GrandKind; grade: number })));

/** Does a well reach this building? */
export const hasWater = (s: SimState, b: Building): boolean => served(s, 'well', b);

export interface Taproom {
  b: Building;
  homes: Home[];
  /** Ale it pours at dawn, and whether it has it (and someone to pour). */
  need: number;
  pours: boolean;
}

/** The finished taverns with the homes each pours for (a home drinks at the first one built that reaches it). */
export function taverns(s: SimState, homes = homesOf(s)): Taproom[] {
  const taken = new Set<Home>();
  return s.buildings.filter((b) => b.kind === 'tavern' && b.work === 0).map((b) => {
    const own = homes.filter((h) => !taken.has(h) && inArea(b, h.b, areaOf(b as { kind: 'tavern'; grade: number })));
    for (const h of own) taken.add(h);
    const need = Math.ceil(own.length / ALE.homes);
    return { b, homes: own, need, pours: b.fire === 0 && b.workers.length > 0 && b.held * ALE.cask >= Math.max(1, need) };
  });
}

/** 9e: copper wares this many homes use a day. */
export const waresNeed = (homes: number): number => Math.ceil(homes / WARES.homes);

/** Kinds of food the town has enough of to notice. */
export function foodKinds(s: SimState): number {
  const least = Math.max(1, eaters(s) * FOOD_PER_DAY * MOOD.enough);
  const has = FOOD_KINDS.filter((k) => s.buildings.reduce((a, b) => a + (b.larder ? b.larder[k] : 0), s[k]) >= least);
  // 9d: smoked meat or fish is no new taste beside the fresh.
  return has.length - (has.includes('smoked') && (has.includes('meat') || has.includes('fish')) ? 1 : 0);
}

/** The share of the road tiles beside homes that are lit at night (none without roads). */
function litStreets(s: SimState, homes: readonly Home[]): number {
  const lit = litMask(s);
  const seen = new Set<number>();
  let on = 0;
  for (const { b } of homes) {
    const n = BUILDINGS[b.kind].size;
    for (let y = b.y - AREA.street; y < b.y + n + AREA.street; y++) for (let x = b.x - AREA.street; x < b.x + n + AREA.street; x++) {
      if (!inGrid(x, y)) continue;
      const t = tileIndex(x, y);
      if (seen.has(t) || !isRoad(s, t)) continue;
      seen.add(t);
      if (lit[t]) on++;
    }
  }
  return seen.size ? on / seen.size : 0;
}

/** How much of each part the town has now, 0 to 1. */
export function moodShares(s: SimState): Record<MoodPart, number> {
  const homes = homesOf(s);
  const all = homes.reduce((a, h) => a + h.folk, 0);
  const share = (of: (h: Home) => number): number => (all ? homes.reduce((a, h) => a + h.folk * of(h), 0) / all : 0);
  const poured = new Set(taverns(s, homes).filter((t) => t.pours).flatMap((t) => t.homes.map((h) => h.b.id)));
  const ring = walledIn(s);
  const guards = s.buildings.filter((b) => (b.kind === 'tower' || b.kind === 'stairtower' || b.kind === 'enginetower' || b.kind === 'barracks') && b.work === 0);
  const winter = seasonOf(s.tick) === 'winter';
  const houses = homes.filter((h) => h.b.kind === 'house');
  const housed = houses.reduce((a, h) => a + h.folk, 0);
  return {
    food: Math.min(1, foodKinds(s) / MOOD.kinds),
    water: share((h) => (hasWater(s, h.b) ? 1 : 0)),
    church: share((h) => (served(s, 'church', h.b) ? 1 : 0)),
    tavern: share((h) => (poured.has(h.b.id) ? 1 : 0)),
    wares: Math.min(1, s.wares / Math.max(1, waresNeed(homes.length))), // 9e
    burials: 1 - unburied(s, homes), // 9m
    homes: housed ? houses.reduce((a, h) => a + h.folk * HOUSE.mood[h.b.grade]!, 0) / housed : 0, // 9g: of those who live in a house
    // Firewood at home is warm; fetching it from the stores every morning is a quarter less so.
    warmth: !winter ? 1 : share((h) => (h.b.kind === 'house' && h.b.fuel >= h.folk ? 1 : s.wood < all ? 0 : h.b.kind === 'house' ? 0.75 : 1)),
    safety: share((h) => (ring[(h.b.y + 1) * GRID + h.b.x + 1] ? 0.5 : 0) + (guards.some((g) => inArea(g, h.b, AREA.guard)) ? 0.5 : 0)),
    streets: litStreets(s, homes),
    taxes: 1 - s.tax / 2,
  };
}

/** A small town is content with little: the least its score can be. */
export function smallTown(villagers: number): number {
  const { score, from, to } = MOOD.small;
  return Math.round(score * Math.max(0, Math.min(1, (to - villagers) / (to - from))));
}

export interface Mood {
  score: number;
  /** Points from each part, before the small town's least. */
  parts: Record<MoodPart, number>;
  /** The least the score can be in a town this small. */
  least: number;
  /** 9m: what a burial in reach of a church adds for now; 9t: and what events add or take. */
  lift: number;
}

export function moodNow(s: SimState): Mood {
  const shares = moodShares(s);
  const parts = {} as Record<MoodPart, number>;
  let sum = 0;
  for (const p of MOOD_PARTS) sum += parts[p] = Math.round(shares[p] * MOOD.parts[p] * 10) / 10;
  let villagers = 0;
  for (const u of s.units) if (u.kind === 'villager') villagers++;
  // 9m: the unburied weigh on a small town too, and a burial in reach of a church lifts anyone.
  const least = Math.max(0, Math.round(smallTown(villagers) - (MOOD.parts.burials - parts.burials)));
  const lift = blessed(s) + townLift(s) + nobleLift(s); // 9t: and events; 9j: and the house
  return { score: Math.max(0, Math.min(100, Math.max(least, Math.round(sum)) + lift)), parts, least, lift };
}

/** How fast villagers work for the town's happiness. */
export const moodSpeed = (s: SimState): number => (s.mood.score > MOOD.high ? MOOD.fast : s.mood.score < MOOD.low ? MOOD.slow : 1);

/** How fast a workplace works: happiness, and water for the bakery and the brewery. */
export const workPace = (s: SimState, b: Building | null): number => moodSpeed(s) * (b && (b.kind === 'bakery' || b.kind === 'brewery') && hasWater(s, b) ? WELL.work : 1) * (b ? shopPace(b) : 1);

/** Dawn: the day's score, then the ale that was poured for it. True if somebody has had enough and leaves. */
export function stepMood(s: SimState): boolean {
  s.mood.score = moodNow(s).score;
  s.mood.low = s.mood.score < MOOD.leave ? s.mood.low + 1 : 0;
  for (const t of taverns(s)) if (t.pours) t.b.held -= t.need / ALE.cask;
  return s.mood.low >= MOOD.days;
}
