// 9v: squad tactics. What a shield wall, braced pikes, a volley and a charge do; the numbers are in
// config.ts (SHIELDS, BRACE, VOLLEY, CHARGE) and army.ts asks here while it runs the squads. The first
// three are a stance on top of the squad's order, so a shield wall can march and archers can loose a
// volley from a wall; the charge is an order. A stance ends with the next order (a shield wall lasts
// through a move). Only pikemen ever take one by themselves: standing still, with horsemen riding at them.

import { shotTakes } from './chiefs.ts';
import { BRACE, CAVALRY, CHARGE, DT, SHIELDS, SOLDIER, SOLDIER_SPEED, TACTICS, TICK_HZ, VOLLEY, WALK, type SquadType, type Tactic } from './config.ts';
import { randRange } from './rng.ts';
import type { Arrow, SimState, Squad, Unit } from './types.ts';
import { heightOf, offGround, onTop } from './walks.ts';
import { rangeIn } from './weather.ts';

export const TACTIC_NAME: Record<Tactic, string> = { shields: 'shield wall', volley: 'volley', charge: 'charge', brace: 'brace' };
const WHO: Record<Tactic, string> = { shields: 'Only knights carry the shields for a shield wall.', volley: 'Only archers can loose a volley.', charge: 'Only knights and cavalry can charge.', brace: 'Only pikemen can brace.' };

export const isTactic = (order: string): order is Tactic => order in TACTIC_NAME;
export const canDo = (type: SquadType, t: Tactic): boolean => TACTICS[type].includes(t);
/** Why a squad can't do a tactic, or null. */
export function tacticProblem(q: Squad, t: Tactic): string | null {
  if (!canDo(q.type, t)) return WHO[t];
  return q.state === 'broken' ? `${q.name} is running.` : null;
}

/** Drops the squad's stance. */
export function endStance(q: Squad): void {
  q.stance = '';
  q.own = false;
  q.clock = 0;
}

const isHorse = (e: Unit, squads: ReadonlyMap<number, Squad>): boolean => (e.kind === 'soldier' ? squads.get(e.squad)?.type === 'cavalry' : e.role === 'rider');

/** The enemy nearest the banner within r that passes `keep`, or null. */
function nearest(q: Squad, foes: readonly Unit[], r: number, keep?: (e: Unit) => boolean): Unit | null {
  let best: Unit | null = null;
  let bd = r * r;
  for (const e of foes) {
    if (e.hp <= 0 || (keep && !keep(e))) continue;
    const d = (e.x - q.ax) ** 2 + (e.z - q.az) ** 2;
    if (d < bd) (bd = d), (best = e);
  }
  return best;
}

/** Do horsemen ride at these men (and no bigger crowd on foot press them)? */
function riddenAt(q: Squad, men: readonly Unit[], foes: readonly Unit[], squads: ReadonlyMap<number, Squad>): boolean {
  let horse = 0;
  let foot = 0;
  for (const e of foes) {
    if (e.hp <= 0) continue;
    const d = (e.x - q.ax) ** 2 + (e.z - q.az) ** 2;
    if (!isHorse(e, squads)) {
      if (d < BRACE.crowd ** 2) foot++;
      continue;
    }
    if (d > BRACE.see ** 2) continue;
    // A raider's horseman has his mark in `dest`; an enemy squad's comes when it's told to fight.
    const o = e.kind === 'soldier' ? squads.get(e.squad)?.order : '';
    if (d < BRACE.near ** 2 || o === 'attack' || o === 'charge' || (e.kind !== 'soldier' && men.some((m) => m.id === e.dest))) horse++;
  }
  return horse > 0 && horse >= foot;
}

/**
 * Once a tick for a squad that isn't running: pikemen brace by themselves, a wall of shields or pikes
 * turns to the enemy, a charge that has struck ends. True when the squad looses a volley this tick.
 */
export function stepStance(s: SimState, q: Squad, men: readonly Unit[], foes: readonly Unit[], squads: ReadonlyMap<number, Squad>): boolean {
  if (q.order === 'charge') {
    if (q.clock > 0 && --q.clock === 0) {
      q.order = 'attack';
      q.flankX = -2; // in among them already
    }
    return false;
  }
  const still = q.order === 'gate' || (q.order === 'hold' && !q.out && q.state !== 'rally');
  if (q.type === 'pike' && (q.stance === '' || q.own) && (s.tick + q.id) % 5 === 0) {
    const on = still && (q.ax - q.gx) ** 2 + (q.az - q.gz) ** 2 < 1 && riddenAt(q, men, foes, squads);
    if (on !== q.own) {
      q.own = on;
      q.stance = on ? 'brace' : '';
    }
  }
  if ((q.stance === 'shields' || q.stance === 'brace') && q.order === 'hold' && (s.tick + q.id) % TICK_HZ === 0) {
    const e = (q.stance === 'brace' ? nearest(q, foes, SHIELDS.turnR, (o) => isHorse(o, squads)) : null) ?? nearest(q, foes, SHIELDS.turnR);
    if (e) face(q, e.x, e.z);
  }
  if (q.stance !== 'volley') return false;
  if (q.clock > 0) {
    q.clock--;
    return false;
  }
  if (q.order !== 'hold' && q.order !== 'walls') return false; // still walking into range
  if (!foes.some((e) => e.hp > 0 && !offGround(e) && inRing(q, e.x, e.z, VOLLEY.r)) || !men.some((m) => canLoose(s, q, m))) return false;
  q.clock = VOLLEY.reload;
  return true;
}

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;
/** The facing the squad turns to where it stands. */
function face(q: Squad, x: number, z: number): void {
  const d = Math.sqrt((x - q.ax) ** 2 + (z - q.az) ** 2);
  if (d < 1) return;
  q.ofx = r4((x - q.ax) / d);
  q.ofz = r4((z - q.az) / d);
}
const inRing = (q: Squad, x: number, z: number, r: number): boolean => (x - q.aimX) ** 2 + (z - q.aimZ) ** 2 <= r * r;

/** How far a man lobs his arrow now (m): further from a wall, less in a storm. */
export const volleyRange = (s: SimState, up: boolean): number => VOLLEY.range * (up ? WALK.rangeUp : 1) * rangeIn(s);
/** Is he standing where he can reach the ring? */
export const canLoose = (s: SimState, q: Squad, u: Unit): boolean => u.hp > 0 && (onTop(u) || !offGround(u)) && inRing(q, u.x, u.z, volleyRange(s, onTop(u)));

/** One man's arrow of the volley: up, and down somewhere in the ring. */
export function looseVolley(s: SimState, q: Squad, u: Unit, edge: number): void {
  let dx = 0;
  let dz = 0;
  for (let i = 0; i < 4; i++) {
    dx = randRange(s, -VOLLEY.r, VOLLEY.r);
    dz = randRange(s, -VOLLEY.r, VOLLEY.r);
    if (dx * dx + dz * dz <= VOLLEY.r ** 2) break;
    dx = dz = 0;
  }
  const tx = q.aimX + dx;
  const tz = q.aimZ + dz;
  const y = 1.5 + heightOf(s, u);
  const ttl = Math.max(TICK_HZ / 2, Math.ceil(Math.sqrt((tx - u.x) ** 2 + (tz - u.z) ** 2) / VOLLEY.speed / DT));
  const t = ttl * DT;
  s.arrows.push({ id: s.nextId++, x: u.x, y, z: u.z, target: -1, ttl, dmg: VOLLEY.damage * edge, by: 'volley', tx, tz, vy: (VOLLEY.g * t) / 2 - y / t });
}

/** Moves a volley's arrow one tick; true when it's down (and whoever stands there is hit). */
export function flyVolley(s: SimState, a: Arrow): boolean {
  a.x += (a.tx! - a.x) / a.ttl;
  a.z += (a.tz! - a.z) / a.ttl;
  a.y += a.vy! * DT - (VOLLEY.g * DT * DT) / 2;
  a.vy! -= VOLLEY.g * DT;
  if (--a.ttl > 0) return false;
  let hit: Unit | null = null;
  let bd = VOLLEY.hit ** 2;
  for (const e of s.units) {
    if ((e.kind !== 'raider' && e.kind !== 'ram') || e.hp <= 0 || offGround(e)) continue;
    const d = (e.x - a.x) ** 2 + (e.z - a.z) ** 2;
    if (d < bd) (bd = d), (hit = e);
  }
  if (hit) hit.hp -= a.dmg * shotTakes(s, hit);
  return true;
}

/** The part of a shot's damage a man takes, by the way it flies (dx, dz): little through a shield wall's front. */
export function shotShare(s: SimState, t: Unit, dx: number, dz: number): number {
  if (t.kind !== 'soldier') return shotTakes(s, t); // 33
  const q = s.squads.find((o) => o.id === t.squad);
  if (q?.stance !== 'shields') return 1;
  return dx * q.fx + dz * q.fz <= -SHIELDS.cos * Math.sqrt(dx * dx + dz * dz) ? SHIELDS.shot : 1;
}
/** The part of a horseman's blow a man takes: braced pikemen keep him off. */
export const riddenShare = (q: Squad | undefined): number => (q?.stance === 'brace' ? BRACE.ridden : 1);

/** A soldier's top speed (m/s): his brain asks for less in formation. */
export function topSpeed(q: Squad | undefined): number {
  if (q?.order === 'charge' && q.state !== 'broken' && (q.type === 'knight' || q.type === 'cavalry')) return CHARGE[q.type].speed;
  return q?.type === 'cavalry' ? CAVALRY.gallop : SOLDIER_SPEED;
}
/** How fast the squad marches (m/s). */
export const marchSpeed = (q: Squad): number => SOLDIER[q.type].speed * (q.stance === 'shields' ? SHIELDS.pace : 1);

/** × a man's blow at a horseman or at anyone on foot, by his squad's stance. */
export const stanceBlow = (q: Squad, horse: boolean): number => (q.stance === 'shields' ? SHIELDS.damage : q.stance === 'brace' ? (horse ? BRACE.horse : BRACE.foot) : 1);
