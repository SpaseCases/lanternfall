// Livestock (9p): hens in a coop, pigs in a pen, sheep and cows on a byre's pastures. The sim counts the animals of
// each herd (a Flock); where each one stands is only drawn. Once a day a herd is fed, breeds and gives; its keeper
// brings in what it gave, cuts hay, and slaughters what's over the room (or, before winter, over the feed) by himself.
//
// Sheep and cows graze from spring to autumn and eat hay from the stores in winter; hens and pigs find their own food
// until winter, then eat grain or vegetables. A herd that isn't fed starves.

import { DAY_TICKS, DAYS_PER_SEASON, HORSE, KEEPER, LIVESTOCK, WELL, type Animal, type BuildingKind, type Resource } from './config.ts';
import { dayIndex, seasonOf } from './clock.ts';
import { findBuilding } from './grid.ts';
import { hasWater } from './happiness.ts';
import { horseRoom } from './stable.ts';
import { emit } from './state.ts';
import { full } from './stores.ts';
import type { Building, Flock, Pasture, SimState } from './types.ts';

export const freshFlock = (kind: Animal): Flock => ({ kind, n: LIVESTOCK[kind].found, grow: 0, starve: 0, ready: 0 });
/** The herd a building of this kind comes with (none for all but the coop and the pigpen). */
export const flockFor = (kind: BuildingKind): Flock | null => (kind === 'coop' ? freshFlock('hen') : kind === 'pigpen' ? freshFlock('pig') : null);

/** Animals a pasture holds. */
export const roomOn = (p: Pasture): number => Math.max(2, Math.floor((p.w * p.h) / LIVESTOCK[p.flock.kind].tiles));

export interface Herding {
  f: Flock;
  /** The coop, pigpen or byre whose keepers see to it, and its pasture (null in a coop or pigpen). */
  b: Building;
  p: Pasture | null;
  room: number;
}

/** Every herd in a finished building or on a finished byre's pasture. */
export function herdings(s: SimState): Herding[] {
  const out: Herding[] = [];
  for (const b of s.buildings) if (b.flock && b.work === 0) out.push({ f: b.flock, b, p: null, room: LIVESTOCK[b.flock.kind].room });
  for (const p of s.pastures) {
    const b = findBuilding(s, p.byre);
    if (b && b.work === 0) out.push({ f: p.flock, b, p, room: roomOn(p) });
  }
  return out;
}

type Fodder = 'hay' | 'grain';
/** What hens and pigs are given, in this order: what people would rather not miss comes last. */
const GRAIN: readonly Resource[] = ['barley', 'wheat', 'veg'];
/** Fodder of a kind in the stores. */
export const fodderIn = (s: SimState, k: Fodder): number => (k === 'hay' ? s.hay : GRAIN.reduce((a, r) => a + s[r], 0));
/** What all the herds on one kind of fodder eat on a winter's day. */
const eatsADay = (all: readonly Herding[], k: Fodder): number => all.reduce((a, h) => a + (LIVESTOCK[h.f.kind].eats === k ? h.f.n * LIVESTOCK[h.f.kind].feed : 0), 0);

/** Hay the pastures' herds need for a whole winter (the panel says it beside what's in store). */
export const winterHay = (s: SimState): number => Math.ceil(eatsADay(herdings(s), 'hay') * DAYS_PER_SEASON);

const lastOfAutumn = (tick: number): boolean => seasonOf(tick) === 'autumn' && seasonOf(tick + DAY_TICKS) === 'winter';

/** Is there one to slaughter: more than there's room for, or on autumn's last day more than the fodder will feed? */
export function surplus(s: SimState, h: Herding): boolean {
  if (h.f.n > h.room) return true;
  if (h.f.n <= KEEPER.pair || !lastOfAutumn(s.tick)) return false;
  const k = LIVESTOCK[h.f.kind].eats;
  return eatsADay(herdings(s), k) * DAYS_PER_SEASON > fodderIn(s, k);
}

export type Chore = 'slaughter' | 'collect' | 'mow';

/** What herd h needs of its keeper now, or null. */
export function choreAt(s: SimState, h: Herding): Chore | null {
  const def = LIVESTOCK[h.f.kind];
  if (surplus(s, h) && !full(s, 'meat')) return 'slaughter';
  if (def.gives && h.f.ready >= KEEPER.least && !full(s, def.gives)) return 'collect';
  if (h.p && h.p.hay >= KEEPER.least && seasonOf(s.tick) !== 'spring' && !full(s, 'hay')) return 'mow';
  return null;
}

/** The herd of keeper's building b that needs him most: slaughter first, then collecting, then hay. `skip`: how many of the same chore another keeper is at. */
export function pickHerd(s: SimState, b: Building, worker: number): Herding | null {
  const own = herdings(s).filter((h) => h.b === b);
  const slot = Math.max(0, b.workers.indexOf(worker));
  for (const c of ['slaughter', 'collect', 'mow'] as const) {
    const due = own.filter((h) => choreAt(s, h) === c);
    if (due.length) return due[slot % due.length]!;
  }
  return null;
}

/** Why the keepers of b have nothing to do. */
export function restNote(s: SimState, b: Building): string {
  if (b.kind === 'byre' && !s.pastures.some((p) => p.byre === b.id)) return 'It has no pasture: drag one near it.';
  return 'The animals are seen to.';
}

/** One chore done on herd h: what the keeper picks up, or null if someone was quicker. */
export function doChore(s: SimState, h: Herding): { res: 'meat' | 'eggs' | 'milk' | 'wool' | 'hay'; n: number } | null {
  const c = choreAt(s, h);
  const def = LIVESTOCK[h.f.kind];
  if (c === 'slaughter') {
    h.f.n--;
    return { res: 'meat', n: def.meat };
  }
  if (c === 'collect') {
    const n = Math.min(KEEPER.load, Math.floor(h.f.ready));
    h.f.ready -= n;
    return { res: def.gives!, n };
  }
  if (c === 'mow') {
    const n = Math.min(KEEPER.load, Math.floor(h.p!.hay));
    h.p!.hay -= n;
    return { res: 'hay', n };
  }
  return null;
}

/** Takes `n` of a fodder from the stores; returns the share of it there was. */
function feed(s: SimState, k: Fodder, n: number): number {
  const need = Math.ceil(n);
  if (need <= 0) return 1;
  let left = need;
  for (const r of k === 'hay' ? (['hay'] as const) : GRAIN) {
    const t = Math.min(left, s[r]);
    s[r] -= t;
    left -= t;
  }
  return 1 - left / need;
}

/** Each dawn, after the people have eaten: the herds are fed, breed and give, the grass grows, and mares foal. */
export function stepHerds(s: SimState): void {
  const season = seasonOf(s.tick);
  const winter = season === 'winter';
  const first = dayIndex(s.tick) % DAYS_PER_SEASON === 0;
  const all = herdings(s);
  const fed = winter ? { hay: feed(s, 'hay', eatsADay(all, 'hay')), grain: feed(s, 'grain', eatsADay(all, 'grain')) } : { hay: 1, grain: 1 };
  let died = 0;
  for (const { f, b, p, room } of all) {
    const def = LIVESTOCK[f.kind];
    if (winter) {
      f.starve += (1 - fed[def.eats]) * f.n * KEEPER.starve;
      const n = Math.min(f.n, Math.floor(f.starve));
      f.starve -= n;
      f.n -= n;
      died += n;
    } else {
      f.starve = 0;
      // A herd that died out starts again in spring with a few bought in from the next valley.
      if (season === 'spring' && first && f.n < KEEPER.pair) f.n = Math.min(def.found, room);
      if (b.workers.length > 0 && f.n >= KEEPER.pair && f.n < room + KEEPER.over) {
        f.grow += f.n * def.births * (hasWater(s, b) ? WELL.animals : 1);
        const n = Math.min(Math.floor(f.grow), room + KEEPER.over - f.n);
        f.n += n;
        f.grow = Math.min(1, f.grow - n);
      }
    }
    if (def.gives) {
      const got = def.gives === 'wool' ? (season === 'summer' && first ? f.n * def.rate : 0) : f.n * def.rate * (winter ? KEEPER.winter * fed[def.eats] : 1);
      // Eggs and milk nobody fetches go to waste; a fleece waits.
      f.ready = def.gives === 'wool' ? f.ready + got : Math.min(f.ready + got, Math.max(KEEPER.load, f.n * def.rate * KEEPER.waits));
    }
    if (p) {
      if (winter) p.hay = 0;
      else if (season !== 'autumn') p.hay += Math.max(0, p.w * p.h * KEEPER.grass - f.n * def.grazes);
    }
  }
  if (died) emit(s, 'starved', `${died === 1 ? 'An animal has' : `${died} animals have`} starved: there isn't enough ${fed.hay < 1 ? 'hay' : 'grain'} for the winter.`);
  if (!winter) foal(s);
}

/** Two horses or more in the stables, room for another and hay for the mare: now and then a foal. */
function foal(s: SimState): void {
  if (s.horses < KEEPER.pair || s.horses >= horseRoom(s) || s.hay < HORSE.foalHay) return;
  s.foal += s.horses * HORSE.foals;
  if (s.foal < 1) return;
  s.foal -= 1;
  s.hay -= HORSE.foalHay;
  s.horses++;
  emit(s, 'horses', 'A foal has been born at the stable.');
}
