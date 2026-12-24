// 7k: the fallen, for drawing only: who was killed, how he goes down, where he lies and for how long. The sim takes a
// dead unit off the field in the same tick and knows nothing of this, so nothing here is saved or read back. 9m: those who
// die on the town's land are in `s.dead` till they're buried: they lie here till a cart takes them, a loaded game's too.
// A unit is one object from tick to tick, so the list of units from before a step still shows who left it dead
// (hp at 0) and who only went home, deserted or was disbanded.

import * as THREE from 'three';
import { ACLIP, type Fall } from '../data/armyClips.ts';
import { GRID, TILE } from '../sim/config.ts';
import { hash2 } from '../sim/rng.ts';
import { lying as outThere } from '../sim/burials.ts';
import type { Dead, SimState, Unit } from '../sim/types.ts';

/** How many lie there at most: past it the oldest sink away early. */
export const FALLEN_CAP = 100;
/** Seconds they lie after the fight's last moment, how far apart they go (s), and how long the sinking takes. */
export const REST_SECONDS = 30;
const SPREAD = 6;
export const SINK_SECONDS = 3;
/** A blow comes from someone this near (m). */
const BLOW_REACH = 3.2;
/** How far a man on his back reaches from his feet (m). */
const LENGTH = 1.7;
const STEEP = 0.7;

/** Which way his head lies in each fall: x his left, z ahead. */
export const HEAD: Record<Fall, readonly [number, number]> = { death: [0, -1], 'fall-back': [0, -1], 'fall-front': [0, 1], 'fall-side': [-1, 0] };

export interface Hit { /** The way the blow pushed him (any length). */ dx: number; dz: number; arrow: boolean }

/** How he goes down: by where the blow came from and what it was. `chance`: 0..1, his own. */
export function fallFor(yaw: number, hit: Hit | null, chance: number): Fall {
  const l = hit ? Math.hypot(hit.dx, hit.dz) : 0;
  if (!hit || l < 1e-6) return 'death';
  if (hit.arrow && chance < 0.6) return 'fall-side';
  const ahead = (hit.dx * Math.sin(yaw) + hit.dz * Math.cos(yaw)) / l;
  if (ahead > 0.35) return 'fall-front';
  // From the front or the side: now and then his knees just give.
  return chance > 0.85 ? 'death' : ahead < -0.35 ? 'fall-back' : chance > 0.5 ? 'fall-side' : 'death';
}

/** The fall he has room for, and which way he faces in it. `free`: is there open floor there? */
export function makeRoom(want: Fall, x: number, z: number, yaw: number, free: (x: number, z: number) => boolean): { fall: Fall; yaw: number } {
  const fits = (fall: Fall, y: number): boolean => {
    const [hx, hz] = HEAD[fall], s = Math.sin(y), c = Math.cos(y), wx = hx * c + hz * s, wz = -hx * s + hz * c;
    return free(x + wx * LENGTH * 0.55, z + wz * LENGTH * 0.55) && free(x + wx * LENGTH, z + wz * LENGTH);
  };
  if (fits(want, yaw)) return { fall: want, yaw };
  for (const other of ['fall-side', 'fall-back', 'fall-front'] as const) if (other !== want && fits(other, yaw)) return { fall: other, yaw };
  for (const turn of [0.8, -0.8, 1.57, -1.57, 2.4, -2.4, Math.PI]) if (fits(want, yaw + turn)) return { fall: want, yaw: yaw + turn };
  return { fall: 'death', yaw };
}

/** What the drawing knows of a man as he's killed. */
export interface Seen {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** His body's file, and for a horseman his horse's and whether his lance was down. */
  body: string;
  coat?: string;
  low: boolean;
  size: number;
  tints?: number[];
  near: boolean;
  /** The frames he and his horse were in, to fade from (-1: none). */
  frame: number;
  horseFrame: number;
  /** Up on a wall walk or a tower's floor. */
  high: boolean;
}
export interface Fallen extends Seen {
  /** The unit he was. */
  id: number;
  kind: Unit['kind'];
  fall: Fall;
  /** The way he faces once down; he turns to it as he falls. */
  to: number;
  at: number;
  /** When he starts to sink, once known. */
  sinkAt: number;
  /** The building under him, and the floor he dropped from if it was torn down. */
  under: number;
  dropped: { from: number; at: number } | null;
  /** 9m: he's one of the sim's dead: he lies there as long as they say. */
  kept: boolean;
  /** The lie of the land under him. */
  tilt: THREE.Quaternion;
  /** The middle of him as he lies: his pool's place. */
  px: number;
  py: number;
  pz: number;
}

export interface FallenView {
  readonly list: Fallen[];
  /** Before a sim step, and once more before drawing: finds who the last step killed. */
  watch(state: SimState, look: (u: Unit) => Seen | null): void;
  /** Once a frame: ages them, drops them off torn-down floors, lets go of the oldest. `look`: how one of the sim's dead looks whose death wasn't seen. */
  update(state: SimState, time: number, look?: (d: Dead) => Seen | null): void;
  /** Where to draw him now: writes his place and turn. */
  pose(f: Fallen, time: number, pos: THREE.Vector3, q: THREE.Quaternion): void;
  clear(): void;
}

const UP = new THREE.Vector3(0, 1, 0);
const smooth = (u: number): number => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
const tileAt = (x: number, z: number): number => {
  const tx = Math.floor(x / TILE), ty = Math.floor(z / TILE);
  return tx < 0 || ty < 0 || tx >= GRID || ty >= GRID ? -1 : ty * GRID + tx;
};

export function createFallen(ground: (x: number, z: number) => number): FallenView {
  const list: Fallen[] = [];
  let units: Unit[] | null = null;
  let of: SimState | null = null;
  let time = 0;
  let lastFight = -Infinity;
  let grid = '';
  /** Arrows and bolts in the air before the step, and where they were. */
  const shots: { ref: { x: number; z: number; target?: number; by?: string }; x: number; z: number }[] = [];
  const e = new THREE.Euler();
  const qt = new THREE.Quaternion();
  const n = new THREE.Vector3();

  const hitOn = (state: SimState, u: Unit, all: Unit[]): Hit | null => {
    const shot = shots.find((s) => s.ref.target === u.id && !(state.arrows as unknown[]).includes(s.ref) && Math.hypot(s.ref.x - u.x, s.ref.z - u.z) < 3)
      ?? shots.find((s) => s.ref.by === 'volley' && !(state.arrows as unknown[]).includes(s.ref) && Math.hypot(s.ref.x - u.x, s.ref.z - u.z) < 1.2)
      ?? shots.find((s) => s.ref.target === undefined && !(state.bolts as unknown[]).includes(s.ref) && Math.hypot(s.ref.x - u.x, s.ref.z - u.z) < 1.5);
    if (shot) return { dx: u.x - shot.x, dz: u.z - shot.z, arrow: true };
    const enemy = (o: Unit): boolean => o.kind === 'raider' || o.kind === 'ram' || (o.kind === 'soldier' && !!state.squads.find((q) => q.id === o.squad)?.side);
    const mine = enemy(u);
    let best: Unit | null = null, bd = BLOW_REACH;
    for (const o of all) {
      if (o === u || o.kind === 'villager' || enemy(o) === mine) continue;
      const d = Math.hypot(o.x - u.x, o.z - u.z);
      if (d < bd) (bd = d), (best = o);
    }
    return best ? { dx: u.x - best.x, dz: u.z - best.z, arrow: false } : null;
  };

  /** `u`: the one killed just now, among `all`; without `all`, one who has lain there a while. */
  const add = (state: SimState, u: Pick<Unit, 'id' | 'kind'>, seen: Seen, all: Unit[] | null): void => {
    const id = u.id, under = state.grid[tileAt(seen.x, seen.z)] ?? 0;
    // On the ground: clear of buildings. Up top: along the same floor.
    const free = (x: number, z: number): boolean => { const g = state.grid[tileAt(x, z)] ?? 0; return seen.high ? g === under || (g !== 0 && state.buildings.find((b) => b.id === g)?.kind === 'wall') : g === 0 || g === under; };
    // A horse and its rider have one fall between them.
    const r = seen.coat ? { fall: 'death' as Fall, yaw: seen.yaw } : makeRoom(all ? fallFor(seen.yaw, hitOn(state, u as Unit, all), hash2(id, 71)) : 'fall-back', seen.x, seen.z, seen.yaw, free);
    const [hx, hz] = seen.coat ? [1.5, 0] : HEAD[r.fall], s = Math.sin(r.yaw), c = Math.cos(r.yaw), wx = hx * c + hz * s, wz = -hx * s + hz * c;
    const tilt = new THREE.Quaternion();
    const px = seen.x + wx * 0.95, pz = seen.z + wz * 0.95;
    let py = seen.y;
    if (!seen.high) {
      // Along him from feet to head, and across him at the middle.
      const g = (x: number, z: number): number => ground(x, z), clampSlope = (v: number): number => Math.max(-STEEP, Math.min(STEEP, v));
      const l = Math.hypot(wx, wz), ux = wx / l, uz = wz / l;
      const along = clampSlope((g(seen.x + ux * LENGTH, seen.z + uz * LENGTH) - g(seen.x, seen.z)) / LENGTH), across = clampSlope((g(px - uz * 0.45, pz + ux * 0.45) - g(px + uz * 0.45, pz - ux * 0.45)) / 0.9);
      n.set(-along * ux + across * uz, 1, -along * uz - across * ux).normalize();
      tilt.setFromUnitVectors(UP, n);
      py = seen.y + along * 0.95 * l;
    }
    list.push({ ...seen, id, kind: u.kind, fall: r.fall, to: r.yaw, at: all ? time : time - 60, sinkAt: Infinity, under, dropped: null, kept: false, tilt, px, py, pz });
    if (all) lastFight = time;
  };

  const clear = (): void => {
    list.length = 0;
    shots.length = 0;
    units = null;
    lastFight = -Infinity;
  };
  return {
    list,
    clear,
    watch(state, look) {
      if (state !== of) {
        clear();
        of = state;
      }
      if (units && units !== state.units) {
        for (const u of units) {
          if (u.hp > 0 || u.kind === 'ram' || u.raid === -2) continue;
          // The general is off the field alive when he walks into the keep.
          if (u.kind === 'general' && !state.general.captive) continue;
          const seen = look(u);
          if (seen) add(state, u, seen, units);
        }
      }
      units = state.units;
      shots.length = 0;
      for (const a of state.arrows) shots.push({ ref: a, x: a.x, z: a.z });
      for (const b of state.bolts) shots.push({ ref: b, x: b.x, z: b.z });
    },
    update(state, now, look) {
      time = now;
      if (!list.length && !state.dead.length) return;
      // 9m: the sim's dead, the latest first as far as the cap goes: they lie till they're fetched.
      const out = state.dead.filter(outThere), old = list.reduce((k, f) => k + (f.kept || out.some((d) => d.id === f.id) ? 0 : 1), 0);
      const keep = new Map(out.slice(Math.max(0, out.length - Math.max(0, FALLEN_CAP - old))).map((d) => [d.id, d]));
      for (let i = list.length - 1; i >= 0; i--) {
        const f = list[i]!;
        if (keep.has(f.id)) f.kept = true;
        else if (f.kept) {
          // On the cart: gone. Else the wild (or the cap) takes him.
          if (state.dead.some((d) => d.id === f.id && !outThere(d))) list.splice(i, 1);
          else (f.kept = false), (f.sinkAt = now);
        }
      }
      if (look) for (const d of keep.values()) {
        if (list.some((f) => f.id === d.id)) continue;
        const seen = look(d);
        if (seen) add(state, d, seen, null), (list[list.length - 1]!.kept = true);
      }
      if (state.raids.some((r) => !r.done)) lastFight = now;
      const over = now - lastFight > 0.5;
      let lying = 0;
      for (const f of list) if (f.sinkAt === Infinity || f.sinkAt > now) lying++;
      const key = `${state.gridRev}`, built = key !== grid;
      grid = key;
      for (const f of list) {
        if (f.sinkAt <= now) continue;
        f.sinkAt = f.kept ? Infinity : over ? Math.max(lastFight + REST_SECONDS, f.at + SINK_SECONDS) + hash2(f.id, 72) * SPREAD : Infinity;
        if (lying > FALLEN_CAP && !f.kept) {
          f.sinkAt = now;
          lying--;
          continue;
        }
        const under = built ? (state.grid[tileAt(f.x, f.z)] ?? 0) : f.under;
        if (under === f.under) continue;
        if (f.high) {
          // The floor went from under him.
          f.dropped = { from: f.y, at: now };
          f.high = false;
          f.y = ground(f.x, f.z);
          f.py = ground(f.px, f.pz);
        } else if (under && !f.kept) f.sinkAt = now; // built over
        f.under = under;
      }
      for (let i = list.length - 1; i >= 0; i--) if (now - list[i]!.sinkAt > SINK_SECONDS) list.splice(i, 1);
    },
    pose(f, now, pos, q) {
      const t = now - f.at;
      let y = f.y - Math.max(0, now - f.sinkAt) * (f.coat ? 0.4 : 0.2);
      if (f.dropped) y = Math.max(y, f.dropped.from - 4.9 * (now - f.dropped.at) ** 2);
      pos.set(f.x, y, f.z);
      const turn = Math.atan2(Math.sin(f.to - f.yaw), Math.cos(f.to - f.yaw));
      q.setFromEuler(e.set(0, f.yaw + turn * smooth(t / 0.4), 0));
      if (f.dropped === null) q.premultiply(qt.identity().slerp(f.tilt, smooth((t - 0.15) / 0.8)));
    },
  };
}
export const fallClip = (f: Fallen): number => ACLIP[f.fall];
