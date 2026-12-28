// 8b: the general's war horse: getting on and off, riding it, what it runs down, the lance, and losing it.
// It comes round toward where he looks; W and S set the pace, sprint is the gallop. No trig: turns are a
// fixed cosine and sine a tick. The player's push arrives as a direction, so only its part along his look counts.

import { DT, GRID, HORSEBACK, LANCE, SADDLE, TILE } from './config.ts';
import { landBlocked } from './field.ts';
import { hurt } from './general.ts';
import { tileIndex } from './grid.ts';
import { emit } from './state.ts';
import { moveBy } from './units.ts';
import type { General, GeneralInput, SimState, Unit } from './types.ts';
import { offGround } from './walks.ts';
import { paceIn } from './weather.ts';

/** He comes out of the main building: his horse stands ready beside the door, on the nearest free ground. */
export function bringHorse(s: SimState, u: Unit): void {
  const h = s.general.horse;
  if (!h || h.out) return;
  const land = landBlocked(s);
  const free = (x: number, z: number): boolean => {
    const i = Math.floor(x / TILE);
    const j = Math.floor(z / TILE);
    return i >= 0 && j >= 0 && i < GRID && j < GRID && s.grid[tileIndex(i, j)] === 0 && !land[tileIndex(i, j)];
  };
  const spots = [[2.4, 0.6], [-2.4, 0.6], [2.4, 2.6], [-2.4, 2.6], [0, 3], [4.4, 1.6], [-4.4, 1.6]] as const;
  const [dx, dz] = spots.find(([a, b]) => free(u.x + a, u.z + b)) ?? [0, 0];
  Object.assign(h, { out: true, x: u.x + dx, z: u.z + dz, hx: 0, hz: 1, pace: 0 });
}

/** He's gone inside, or fallen: the horse is back in the stable. */
export function stableHorse(s: SimState): void {
  const g = s.general;
  g.mounted = false;
  g.couch = 0;
  if (g.horse) (g.horse.out = false), (g.horse.pace = 0);
}

/** Is he near enough to get on? */
export function canMount(s: SimState, u: Unit): boolean {
  const h = s.general.horse;
  if (!h || !h.out || s.general.mounted || offGround(u) || u.climbTo >= 0) return false;
  return (h.x - u.x) ** 2 + (h.z - u.z) ** 2 <= HORSEBACK.call ** 2;
}

/** E: on or off. */
export function useHorse(s: SimState, u: Unit): void {
  const g = s.general;
  if (g.mounted) dismount(s, u);
  else if (canMount(s, u)) {
    const h = g.horse!;
    g.mounted = true;
    u.x = h.x;
    u.z = h.z;
    h.pace = 0;
    letGo(g);
    if (!SADDLE.has(g.weapon)) g.weapon = 'sword';
  }
}

/** Whatever he was doing with his weapon stops. */
function letGo(g: General): void {
  g.swing = -1;
  g.queued = false;
  g.blocking = false;
  g.draw = 0;
  g.couch = 0;
}

/** Down on the horse's left side, or its right if something stands there. */
function dismount(s: SimState, u: Unit): void {
  const g = s.general;
  const h = g.horse!;
  g.mounted = false;
  h.pace = 0;
  h.x = u.x;
  h.z = u.z;
  letGo(g);
  if (g.weapon === 'lance') g.weapon = 'sword';
  moveBy(s, u, h.hz * 1.1, -h.hx * 1.1);
  if ((u.x - h.x) ** 2 + (u.z - h.z) ** 2 < 0.8) moveBy(s, u, -h.hz * 1.1, h.hx * 1.1);
}

/** A blow or a shot at him in the saddle: the horse takes its share. Returns what's left for him. */
export function horseTakes(s: SimState, u: Unit, dmg: number): number {
  const g = s.general;
  const h = g.horse;
  if (!g.mounted || !h) return dmg;
  h.hp -= dmg * HORSEBACK.share;
  if (h.hp <= 0) {
    dismount(s, u);
    g.horse = null;
    g.stagger = HORSEBACK.thrown;
    emit(s, 'horseLost', 'The general’s war horse has been killed under him.', u);
  }
  return dmg * (1 - HORSEBACK.share);
}

/** Its wounds close as his do (`calm`: he hasn't been hurt for a while), and at twice the pace in the stable. */
export function mendHorse(s: SimState, calm: boolean): void {
  const h = s.general.horse;
  if (h && h.hp < HORSEBACK.hp && (calm || !h.out)) h.hp = Math.min(HORSEBACK.hp, h.hp + HORSEBACK.regen * (h.out ? 1 : 2) * DT);
}

/** Turns the horse one tick toward (fx, fz). */
function comeRound(h: { hx: number; hz: number; pace: number }, fx: number, fz: number): void {
  const k = Math.min(1, Math.max(0, h.pace) / HORSEBACK.gallop);
  const c = HORSEBACK.turnSlow[0] + (HORSEBACK.turnFast[0] - HORSEBACK.turnSlow[0]) * k;
  const n = HORSEBACK.turnSlow[1] + (HORSEBACK.turnFast[1] - HORSEBACK.turnSlow[1]) * k;
  if (h.hx * fx + h.hz * fz >= c) {
    h.hx = fx;
    h.hz = fz;
    return;
  }
  const t = h.hx * fz - h.hz * fx >= 0 ? n : -n;
  const x = h.hx * c - h.hz * t;
  const z = h.hx * t + h.hz * c;
  const l = Math.sqrt(x * x + z * z);
  h.hx = x / l;
  h.hz = z / l;
}

/** The pace his input asks for. */
function wanted(g: General, inp: Pick<GeneralInput, 'mx' | 'mz' | 'sprint'>): number {
  const push = inp.mx * g.fx + inp.mz * g.fz;
  if (push > 0.2) return inp.sprint ? HORSEBACK.gallop : push < 0.7 ? HORSEBACK.walk : HORSEBACK.trot;
  return push < -0.2 ? -HORSEBACK.back : 0;
}

/** The horse's next step in metres, without taking it: the renderer asks too, to hold it off what it draws. */
export function nextStep(g: General, inp: Pick<GeneralInput, 'mx' | 'mz' | 'fx' | 'fz' | 'sprint'>): { dx: number; dz: number } {
  const h = { ...g.horse! };
  pacing(g, h, inp);
  return { dx: h.hx * h.pace * DT, dz: h.hz * h.pace * DT };
}

function pacing(g: General, h: { hx: number; hz: number; pace: number }, inp: Pick<GeneralInput, 'mx' | 'mz' | 'sprint'>): void {
  comeRound(h, g.fx, g.fz);
  const want = g.stagger > 0 ? 0 : wanted(g, inp);
  if (want > h.pace) h.pace = Math.min(want, h.pace + (h.pace < 0 ? HORSEBACK.brake : HORSEBACK.gain) * DT);
  // Easing off he only slows; reined in (S) he pulls up short.
  else h.pace = Math.max(want, h.pace - (want < 0 || want > 0 ? HORSEBACK.brake : HORSEBACK.gain) * DT);
}

/** One tick in the saddle: turn, pace, move, and what it runs into. */
export function rideAct(s: SimState, u: Unit, inp: GeneralInput): void {
  const g = s.general;
  const h = g.horse!;
  pacing(g, h, inp);
  let dx = h.hx * h.pace * DT;
  let dz = h.hz * h.pace * DT;
  const full = Math.abs(h.pace) * DT;
  if (inp.nx || inp.nz) {
    dx += inp.nx;
    dz += inp.nz;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l > full) (dx *= full / l), (dz *= full / l);
  }
  const x = u.x;
  const z = u.z;
  const snow = paceIn(s); // 9h: heavy snow
  moveBy(s, u, dx * snow, dz * snow);
  // Held up by a building, the water or a trunk, it has only the pace it really made.
  if (h.pace > 0) h.pace = Math.min(h.pace, Math.max(0, ((u.x - x) * h.hx + (u.z - z) * h.hz) / DT / snow + 0.6));
  h.x = u.x;
  h.z = u.z;
  trample(s, u, g);
}

/** Raiders in the horse's way: at speed they're run down, else shoved aside. A ram stops it. */
function trample(s: SimState, u: Unit, g: General): void {
  const h = g.horse!;
  const T = HORSEBACK.trample;
  for (const o of s.units) {
    if (o.hp <= 0 || (o.kind !== 'raider' && o.kind !== 'ram') || offGround(o)) continue;
    const dx = o.x - u.x;
    const dz = o.z - u.z;
    const r = o.kind === 'ram' ? 1.9 : T.reach;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d >= r || d < 1e-6) continue;
    const ahead = dx * h.hx + dz * h.hz > 0.25 * d;
    if (o.kind === 'ram') {
      moveBy(s, u, (-dx / d) * (r - d), (-dz / d) * (r - d));
      if (ahead) h.pace = Math.min(h.pace, 0.5);
    } else if (ahead && h.pace >= HORSEBACK.trampleAt && o.timer >= 0) {
      hurt(s, o, T.damage, T.stagger);
      h.pace *= 1 - T.slows;
    } else moveBy(s, o, (dx / d) * (r - d), (dz / d) * (r - d));
  }
  h.x = u.x;
  h.z = u.z;
}

/** How hard a blow from the saddle lands for the horse's pace, 1 standing. */
export const rideBlow = (g: General): number => (g.mounted && g.horse ? 1 + HORSEBACK.blow * Math.max(0, g.horse.pace) / HORSEBACK.gallop : 1);

/** The lance this tick: held, it comes down and strikes the first foe it meets. Returns the stamina spent. */
export function lanceAct(s: SimState, u: Unit, g: General, hold: boolean): number {
  if (g.swing >= 0) {
    // Raising it again after a blow.
    if (++g.swing >= LANCE.recover) g.swing = -1;
    g.couch = 0;
    return 0;
  }
  if (!hold) {
    g.couch = Math.max(0, g.couch - 2);
    return 0;
  }
  g.couch = Math.min(LANCE.ready, g.couch + 1);
  if (g.couch < LANCE.ready || g.stamina < LANCE.stamina) return 0;
  let best: Unit | null = null;
  let bestD = Infinity;
  for (const o of s.units) {
    if (o.hp <= 0 || (o.kind !== 'raider' && o.kind !== 'ram') || offGround(o)) continue;
    const dx = o.x - u.x;
    const dz = o.z - u.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > LANCE.reach + (o.kind === 'ram' ? 0.7 : 0) || d >= bestD || dx * g.fx + dz * g.fz < LANCE.cos * d) continue;
    best = o;
    bestD = d;
  }
  if (!best) return 0;
  const k = Math.min(1, Math.max(0, g.horse!.pace) / HORSEBACK.gallop);
  hurt(s, best, Math.round(LANCE.jab + (LANCE.charge - LANCE.jab) * k * k), LANCE.stagger);
  g.swing = 0;
  g.swingTick = s.tick;
  g.couch = 0;
  return LANCE.stamina;
}
