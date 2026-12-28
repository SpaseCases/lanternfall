// 9h: weather. Each day's weather is worked out from the seed and the day alone, so it never moves the
// sim's other luck, tomorrow's can be told today, and nothing about it is saved. Only lightning's
// strikes are state. Scripted test towns (no territory) have clear skies. Numbers: WEATHER in config.ts.
//
// What it does: rain and storms put fires out and leave the ground soaked, which helps the crops;
// storms shorten the archers' and towers' range (raiders' too) and bring lightning; heavy snow slows everyone.

import { DAYS_PER_SEASON, GRID, SEASONS, WEATHER, type Season } from './config.ts';
import { dayIndex, tickAt } from './clock.ts';
import { setAlight } from './fire.ts';
import { buildingCentre, keepOf, tileCentre } from './grid.ts';
import { hash2 } from './rng.ts';
import { emit } from './state.ts';
import type { Building, SimState, Unit, Weather } from './types.ts';

/** A day's spell of weather: what, and the ticks it lasts ([from, to)). Clear and cloudy days have one too. */
export interface Spell {
  kind: Weather;
  from: number;
  to: number;
}

const seasonOfDay = (day: number): Season => SEASONS[Math.floor(day / DAYS_PER_SEASON) % SEASONS.length]!;
const dice = (seed: number, day: number, k: number): number => hash2(seed + 7001 + k * 131, day);

/** Is this one of its season's storm days? One a season, sometimes two, none in winter. */
function stormDay(seed: number, day: number): boolean {
  const n = Math.floor(day / DAYS_PER_SEASON);
  const at = day - n * DAYS_PER_SEASON;
  const first = Math.floor(dice(seed, n, 1) * DAYS_PER_SEASON);
  if (at === first) return true;
  const second = (first + 1 + Math.floor(dice(seed, n, 2) * (DAYS_PER_SEASON - 1))) % DAYS_PER_SEASON;
  return at === second && dice(seed, n, 3) < WEATHER.second;
}

function kindOf(seed: number, day: number): Weather {
  if (day <= 0) return 'clear'; // the first day
  const d = dice(seed, day, 4);
  if (seasonOfDay(day) === 'winter') return d < WEATHER.blizzard ? 'blizzard' : d < WEATHER.blizzard + WEATHER.snow ? 'snow' : d < 0.85 ? 'cloudy' : 'clear';
  if (stormDay(seed, day)) return 'storm';
  return d < WEATHER.rain ? 'rain' : d < WEATHER.rain + WEATHER.cloudy ? 'cloudy' : 'clear';
}

const spells = new Map<string, Spell>();

/** The spell that starts on `day` (0 = the first day). It may run into the next night, never into the next season. */
export function spellOf(seed: number, day: number): Spell {
  const key = `${seed}|${day}`;
  let sp = spells.get(key);
  if (sp) return sp;
  const kind = kindOf(seed, day);
  if (kind === 'clear' || kind === 'cloudy') sp = { kind, from: tickAt(day, 0), to: tickAt(day, 24) };
  else {
    const [least, most] = WEATHER.hours[kind];
    const [early, late] = WEATHER.starts;
    const from = early + dice(seed, day, 5) * (late - early);
    const last = (day + 1) % DAYS_PER_SEASON === 0 ? 24 : 24 + early - WEATHER.clouds;
    sp = { kind, from: tickAt(day, from), to: tickAt(day, Math.min(last, from + least + dice(seed, day, 6) * (most - least))) };
  }
  if (spells.size > 400) spells.clear();
  spells.set(key, sp);
  return sp;
}

/** Rain, a storm or snow falling now, with its spell; null under a dry sky. */
export function fallingAt(seed: number, tick: number): Spell | null {
  const day = dayIndex(tick);
  for (const d of [day, day - 1]) {
    const sp = spellOf(seed, d);
    if (sp.kind !== 'clear' && sp.kind !== 'cloudy' && tick >= sp.from && tick < sp.to) return sp;
  }
  return null;
}

/** The weather now. */
export function weatherNow(s: SimState): Weather {
  if (s.weather) return s.weather;
  if (!s.territory) return 'clear';
  const sp = fallingAt(s.seed, s.tick);
  if (sp) return sp.kind;
  return spellOf(s.seed, dayIndex(s.tick)).kind === 'clear' ? 'clear' : 'cloudy';
}

export const raining = (s: SimState): boolean => {
  const w = weatherNow(s);
  return w === 'rain' || w === 'storm';
};

/** Is the ground still soaked: raining, or it stopped less than WEATHER.soaked ticks ago? */
export function soaked(s: SimState): boolean {
  if (raining(s)) return true;
  if (!s.territory || s.weather) return false;
  const day = dayIndex(s.tick);
  for (let d = day; d >= day - 2; d--) {
    const sp = spellOf(s.seed, d);
    if ((sp.kind === 'rain' || sp.kind === 'storm') && s.tick >= sp.to && s.tick < sp.to + WEATHER.soaked) return true;
  }
  return false;
}

/** How far men and towers shoot now, × their range. */
export const rangeIn = (s: SimState): number => (weatherNow(s) === 'storm' ? WEATHER.range : 1);
/** Is he an easy mark, storm or not: standing there hacking or shooting? Towers and archers reach him at their full range, so a storm never leaves a wall or the keep uncovered. */
export const inPlainSight = (u: Pick<Unit, 'attackCd'>): boolean => u.attackCd > 0;
/** How fast everyone walks and rides now, × their speed. */
export const paceIn = (s: SimState): number => (weatherNow(s) === 'blizzard' ? WEATHER.pace : 1);

// ---- Lightning ----

/** What stands tall enough to draw it. */
const TALL: ReadonlySet<Building['kind']> = new Set(['keep', 'tower', 'stairtower', 'enginetower', 'church', 'windmill', 'granary']);
const NAME: Partial<Record<Building['kind'], string>> = { keep: 'main building', tower: 'tower', stairtower: 'stair tower', enginetower: 'engine tower', church: 'church', windmill: 'windmill', granary: 'granary' };

const middle = (t: number): { x: number; z: number } => ({ x: tileCentre(t % GRID), z: tileCentre(Math.floor(t / GRID)) });

/** Lightning strikes near (or in) the town: a tall building, a tree or open ground. Tests and the dev hook call it too. */
export function strike(s: SimState, no: number): void {
  const L = WEATHER.lightning;
  const roll = (k: number): number => hash2(s.seed + 9001 + k * 17, no);
  const k = keepOf(s);
  if (!k) return;
  const c = buildingCentre(k);
  const hit = (x: number, z: number, heat: number): void => {
    s.strikes.push({ id: s.nextId++, x, z, tick: s.tick });
    setAlight(s, x, z, heat);
  };
  const tall = s.buildings.filter((b) => TALL.has(b.kind) && b.work === 0);
  if (roll(1) < Math.min(L.tall, L.each * tall.length)) {
    const b = tall[Math.floor(roll(2) * tall.length)]!;
    const at = buildingCentre(b);
    emit(s, 'struck', `Lightning has struck the ${NAME[b.kind] ?? 'town'}.`, b);
    return hit(at.x, at.z, L.heat[0] + (L.heat[1] - L.heat[0]) * roll(3));
  }
  const a = roll(4) * Math.PI * 2;
  const r = (0.25 + 0.75 * roll(5)) * L.reach;
  const x = c.x + Math.cos(a) * r;
  const z = c.z + Math.sin(a) * r;
  // The tree nearest where it comes down, if one stands there.
  let best = -1;
  let bd = L.draws ** 2;
  for (let i = 0; i < s.nodes.length; i++) {
    const n = s.nodes[i]!;
    if (n.kind !== 'tree' || n.left <= 0) continue;
    const p = middle(n.t);
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bd) (bd = d), (best = n.t);
  }
  if (best < 0) return void s.strikes.push({ id: s.nextId++, x, z, tick: s.tick });
  const p = middle(best);
  hit(p.x, p.z, 1);
}

/** Once a tick: a storm's lightning. Each stretch of `every` ticks may have one strike, at a tick of its own. */
export function stepWeather(s: SimState): void {
  const L = WEATHER.lightning;
  if (s.strikes.length && s.tick - s.strikes[0]!.tick > L.shows) s.strikes = s.strikes.filter((o) => s.tick - o.tick <= L.shows);
  const no = Math.floor(s.tick / L.every);
  if (s.tick !== no * L.every + Math.floor(hash2(s.seed + 9000, no) * L.every)) return;
  if (hash2(s.seed + 8999, no) < L.chance && weatherNow(s) === 'storm') strike(s, no);
}

// ---- For the drawing and the forecast ----

/** How the sky looks: 0 to 1 each. `cloud` gathers before rain and clears after; `gloom` is how dark it is. */
export interface Sky {
  cloud: number;
  gloom: number;
  rain: number;
  snow: number;
  /** Wet ground, drying after the rain. */
  wet: number;
  /** Fresh snow lying on roofs: it builds up as it falls and is gone a day after. */
  lying: number;
}

const LOOK: Record<Weather, Omit<Sky, 'wet' | 'lying'>> = {
  clear: { cloud: 0, gloom: 0, rain: 0, snow: 0 },
  cloudy: { cloud: 0.6, gloom: 0.15, rain: 0, snow: 0 },
  rain: { cloud: 0.9, gloom: 0.45, rain: 0.55, snow: 0 },
  storm: { cloud: 1, gloom: 0.85, rain: 1, snow: 0 },
  snow: { cloud: 0.85, gloom: 0.2, rain: 0, snow: 0.45 },
  blizzard: { cloud: 1, gloom: 0.45, rain: 0, snow: 1 },
};

const ramp = (x: number): number => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

/** The sky at the state's tick, or as `forced` weather looks. Only the drawing reads it. */
export function skyAt(s: SimState, forced: Weather | null = s.weather): Sky {
  if (forced) return { ...LOOK[forced], wet: LOOK[forced].rain > 0 ? 1 : 0, lying: LOOK[forced].snow > 0 ? 0.5 + 0.5 * LOOK[forced].snow : 0 };
  const out: Sky = { cloud: 0, gloom: 0, rain: 0, snow: 0, wet: 0, lying: 0 };
  if (!s.territory) return out;
  const hour = tickAt(0, 1) - tickAt(0, 0);
  const day = dayIndex(s.tick);
  for (let d = day - 2; d <= day + 1; d++) {
    const sp = spellOf(s.seed, d);
    if (sp.kind === 'clear') continue;
    const look = LOOK[sp.kind];
    // Clouds gather over the hours before and clear after; the rain itself comes and goes within its spell.
    const lead = WEATHER.clouds * hour;
    const near = Math.min(ramp((s.tick - sp.from + lead) / lead), ramp((sp.to + lead / 2 - s.tick) / (lead / 2)));
    const on = Math.min(ramp((s.tick - sp.from) / (hour * 0.5)), ramp((sp.to - s.tick) / (hour * 0.5)));
    out.cloud = Math.max(out.cloud, look.cloud * near);
    out.gloom = Math.max(out.gloom, look.gloom * near);
    out.rain = Math.max(out.rain, look.rain * on);
    out.snow = Math.max(out.snow, look.snow * on);
    if (look.snow > 0 && s.tick >= sp.from) out.lying = Math.max(out.lying, (0.5 + 0.5 * look.snow) * (s.tick < sp.to ? ramp((s.tick - sp.from) / (hour * 4)) : ramp(1 - (s.tick - sp.to) / (hour * 24))));
    if (look.rain > 0 && s.tick >= sp.from) out.wet = Math.max(out.wet, s.tick < sp.to ? ramp((s.tick - sp.from) / hour) : ramp(1 - (s.tick - sp.to) / (WEATHER.soaked / 2)));
  }
  return out;
}

/** What a day brings, for the sign by the clock: null when the weather is held (tests) or there is none. */
export function forecast(s: SimState, day: number): Spell | null {
  return s.weather || !s.territory ? null : spellOf(s.seed, day);
}
