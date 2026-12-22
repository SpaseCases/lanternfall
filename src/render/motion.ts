// Round 5: how units move on screen, render only. The sim moves units on a 2 m tile grid and
// doesn't know about trees, yard props or the true shape of a building, and its crowd push makes
// a raider at a wall zig-zag from tick to tick. This layer reads the sim and never writes it:
// - smooths each unit's position a little (the zig-zag is gone, the lag is under 0.1 m),
// - keeps bodies out of trunks, bushes, logs, boulders, yard props and building models, and
//   apart from each other, with an offset that eases in and relaxes back to the sim's path,
// - faces units along where they're really going (or at what they're hitting), turning smoothly,
// - picks the clip and its playback rate from the ground speed, so feet don't slide.

import { BUILDINGS, GRID, RAIDER, TICK_HZ, TILE } from '../sim/config.ts';
import type { Building, SimState, Unit } from '../sim/types.ts';
import { CLIP } from './crowd.ts';
import type { Rolling } from './haulModels.ts';

/** Ground speed (m/s) each clip's feet move at when played at rate 1 (measured from the baked clips). */
export const CLIP_SPEED = { walk: 0.97, run: 3.55 } as const;
/** The baked Sword_Attack: 1.53 s long, the blow lands at frame 14 (0.47 s). */
export const ATTACK = { seconds: 46 / 30, impact: 14 / 30 } as const;

const RADIUS = { villager: 0.3, raider: 0.34, general: 0.4, ram: 1.25, soldier: 0.36 } as const;
/** Building models sit inside their tiles by this much per side (walls, gates, towers fill theirs). */
const INSET: Partial<Record<Building['kind'], number>> = { house: 0.3, keep: 0.25, woodcutter: 0.35, forester: 0.35, quarry: 0.35 };

export interface Body {
  /** Smoothed sim position. */
  sx: number;
  sz: number;
  /** Offset from obstacles and neighbours. */
  ox: number;
  oz: number;
  /** Where it's drawn. */
  x: number;
  z: number;
  /** Velocity over the last few ticks, game metres per second. */
  vx: number;
  vz: number;
  yaw: number;
  clip: number;
  start: number;
  rate: number;
  loop: boolean;
  /** The sim's attack cooldown last tick (a jump up means a blow just landed). */
  cd: number;
  seen: number;
  /** Body radius (m). */
  r: number;
  /** Villagers: the clip and frame last drawn, and the frame a new clip fades from (-1: none) and since when. */
  shown: number;
  frame: number;
  fadeFrom: number;
  fadeAt: number;
  /** Villagers: drawn as the full body (near the camera) rather than the light one. */
  near: boolean;
  /** Villagers: the cart behind them, while they pull one. */
  cart?: Rolling | undefined;
  /** 7j: up top or on a ladder (no pushes from the ground, none out of the building it stands on). */
  hi: boolean;
}

export interface Obstacles {
  /** Called when any source changed: circles [x, z, r, ...] from the woods and the yards. */
  setCircles(lists: Float32Array[]): void;
  /** Building rectangles, rebuilt when the grid changes. */
  setBuildings(state: SimState): void;
  /** Pushes (x, z) out of everything static; returns through `out`. */
  resolve(x: number, z: number, r: number, gatesOpen: boolean, out: [number, number]): void;
  /** Whether a circle at (x, z) touches none of the trees and yard props. */
  clear(x: number, z: number, r: number): boolean;
  /** Goes up when the circles change. */
  rev: number;
  /** The town's hearth: one more circle to keep out of (`clear` doesn't count it). */
  fire: { x: number; z: number } | null;
}
/** The hearth's stones reach this far (m). */
const FIRE_R = 0.55;

const CELL = 4;
const SPAN = GRID * TILE; // it was 64 tiles, M1's map: on the 768 m land nothing pushed anyone out of trees or props
const CELLS = Math.ceil(SPAN / CELL);

export function createObstacles(): Obstacles {
  let circles = new Float32Array(0);
  /** Per cell: indices (into circles / 3) of circles overlapping it. */
  let grid: Array<number[] | undefined> = [];
  /** x0, z0, x1, z1, gate (1/0). */
  let rects: number[] = [];
  let rectGrid: Array<number[] | undefined> = [];
  const cellsOf = (x0: number, z0: number, x1: number, z1: number, cb: (c: number) => void): void => {
    const a = Math.max(0, Math.floor(x0 / CELL));
    const b = Math.min(CELLS - 1, Math.floor(x1 / CELL));
    const c = Math.max(0, Math.floor(z0 / CELL));
    const d = Math.min(CELLS - 1, Math.floor(z1 / CELL));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) cb(j * CELLS + i);
  };
  return {
    rev: 0,
    fire: null,
    setCircles(lists) {
      this.rev++;
      let n = 0;
      for (const l of lists) n += l.length;
      circles = new Float32Array(n);
      let o = 0;
      for (const l of lists) {
        circles.set(l, o);
        o += l.length;
      }
      grid = new Array<number[] | undefined>(CELLS * CELLS);
      for (let i = 0; i < circles.length / 3; i++) {
        const x = circles[i * 3]!;
        const z = circles[i * 3 + 1]!;
        const r = circles[i * 3 + 2]!;
        cellsOf(x - r - 0.5, z - r - 0.5, x + r + 0.5, z + r + 0.5, (c) => (grid[c] ??= []).push(i));
      }
    },
    setBuildings(state) {
      rects = [];
      rectGrid = new Array<number[] | undefined>(CELLS * CELLS);
      for (const b of state.buildings) {
        const size = BUILDINGS[b.kind].size;
        const inset = INSET[b.kind] ?? 0;
        const x0 = b.x * TILE + inset;
        const z0 = b.y * TILE + inset;
        const x1 = (b.x + size) * TILE - inset;
        const z1 = (b.y + size) * TILE - inset;
        const i = rects.length / 5;
        rects.push(x0, z0, x1, z1, b.kind === 'gate' ? 1 : 0);
        cellsOf(x0 - 1, z0 - 1, x1 + 1, z1 + 1, (c) => (rectGrid[c] ??= []).push(i));
      }
    },
    resolve(x, z, r, gatesOpen, out) {
      const ci = Math.min(CELLS - 1, Math.max(0, Math.floor(x / CELL)));
      const cj = Math.min(CELLS - 1, Math.max(0, Math.floor(z / CELL)));
      const cell = cj * CELLS + ci;
      for (const i of grid[cell] ?? []) {
        const cx = circles[i * 3]!;
        const cz = circles[i * 3 + 1]!;
        const rr = circles[i * 3 + 2]! + r;
        const dx = x - cx;
        const dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2);
        if (d < 1e-4) {
          x = cx + rr;
          continue;
        }
        x = cx + (dx / d) * rr;
        z = cz + (dz / d) * rr;
      }
      const f = this.fire;
      if (f) {
        const d = Math.hypot(x - f.x, z - f.z);
        if (d < FIRE_R + r && d > 1e-4) {
          x = f.x + ((x - f.x) / d) * (FIRE_R + r);
          z = f.z + ((z - f.z) / d) * (FIRE_R + r);
        }
      }
      for (const i of rectGrid[cell] ?? []) {
        if (gatesOpen && rects[i * 5 + 4]) continue;
        const x0 = rects[i * 5]!;
        const z0 = rects[i * 5 + 1]!;
        const x1 = rects[i * 5 + 2]!;
        const z1 = rects[i * 5 + 3]!;
        const px = Math.min(x1, Math.max(x0, x));
        const pz = Math.min(z1, Math.max(z0, z));
        const dx = x - px;
        const dz = z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          x = px + (dx / d) * r;
          z = pz + (dz / d) * r;
        } else {
          // Inside: out through the nearest side.
          const l = x - x0;
          const rt = x1 - x;
          const t = z - z0;
          const b = z1 - z;
          const m = Math.min(l, rt, t, b);
          if (m === l) x = x0 - r;
          else if (m === rt) x = x1 + r;
          else if (m === t) z = z0 - r;
          else z = z1 + r;
        }
      }
      out[0] = x;
      out[1] = z;
    },
    clear(x, z, r) {
      let ok = true;
      cellsOf(x - r, z - r, x + r, z + r, (c) => {
        for (const i of grid[c] ?? []) if ((circles[i * 3]! - x) ** 2 + (circles[i * 3 + 1]! - z) ** 2 < (circles[i * 3 + 2]! + r) ** 2) ok = false;
      });
      return ok;
    },
  };
}

export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Smoothing factor for a step of dt (paused, dt = 0: settle at once, nothing is moving). */
export const ease = (dt: number, tau: number): number => (dt <= 0 ? 1 : 1 - Math.exp(-dt / tau));

/** The clip and rate a unit on the move wants, from its ground speed (game m/s). */
export function gait(speed: number, wasMoving: boolean, runAbove: number): { clip: number; rate: number } | null {
  if (speed < (wasMoving ? 0.2 : 0.35)) return null;
  if (speed > runAbove) return { clip: CLIP.run, rate: Math.min(1.5, Math.max(0.7, speed / CLIP_SPEED.run)) };
  return { clip: CLIP.walk, rate: Math.min(2.1, Math.max(0.6, speed / CLIP_SPEED.walk)) };
}

/** A villager as villagerLife.ts moves them: they go by this, not by the sim's place. */
export interface Walker { x: number; z: number; hidden: boolean; fixed: boolean }

export interface Motion {
  /** Once a tick, before the sim steps: the unit's velocity over the last ticks. */
  tick(state: SimState): void;
  /** Once a frame: where each unit is drawn and how it faces. `dt` is game seconds since the last frame. */
  place(state: SimState, lerp: (u: Unit) => [number, number], dt: number, folk?: (id: number) => Walker | undefined): void;
  body(id: number): Body | undefined;
  /** Sets a body's clip, keeping its phase when only the rate changes. */
  play(b: Body, clip: number, rate: number, loop: boolean, t: number, restart: boolean, sync?: number): void;
  /** The attack clip for a raider at a wall, its blow landing on the sim's hit ticks. */
  wallAttack(b: Body, u: Unit, t: number): void;
  obstacles: Obstacles;
}

export function createMotion(): Motion {
  const bodies = new Map<number, Body>();
  const obstacles = createObstacles();
  const out: [number, number] = [0, 0];
  const last = new Map<number, [number, number]>();
  /** Neighbour hash for separation: 2 m cells over last frame's drawn positions. */
  const near = new Map<number, number[]>();
  const key = (x: number, z: number): number => Math.floor(z / 2) * 1000 + Math.floor(x / 2);
  const attackRate = ATTACK.seconds / (RAIDER.attackTicks / TICK_HZ);

  const m: Motion = {
    obstacles,
    body: (id) => bodies.get(id),
    tick(state) {
      for (const u of state.units) {
        const p = last.get(u.id);
        const b = bodies.get(u.id);
        if (p && b && u.kind !== 'villager') {
          const vx = (u.x - p[0]) * TICK_HZ;
          const vz = (u.z - p[1]) * TICK_HZ;
          // A jump (respawn, the keep) isn't a velocity.
          if (vx * vx + vz * vz < 100) {
            b.vx += (vx - b.vx) * 0.2;
            b.vz += (vz - b.vz) * 0.2;
          }
        }
        if (p) {
          p[0] = u.x;
          p[1] = u.z;
        } else last.set(u.id, [u.x, u.z]);
      }
      if (last.size > 2 * state.units.length + 64) {
        const live = new Set(state.units.map((u) => u.id));
        for (const id of [...last.keys()]) if (!live.has(id)) last.delete(id);
      }
    },
    place(state, lerp, dt, folk) {
      near.clear();
      for (const [id, b] of bodies) {
        const k = key(b.x, b.z);
        const l = near.get(k);
        if (l) l.push(id);
        else near.set(k, [id]);
      }
      const stamp = state.tick;
      const kSmooth = ease(dt, 0.07);
      const kOff = ease(dt, 0.12);
      const relax = Math.exp(-dt / 0.6);
      for (const u of state.units) {
        const own = u.kind === 'villager' ? folk?.(u.id) : undefined;
        if (own ? own.hidden : u.task === 'sheltered') continue;
        const [bx, bz] = own ? [own.x, own.z] : lerp(u);
        let b = bodies.get(u.id);
        if (!b) {
          b = { sx: bx, sz: bz, ox: 0, oz: 0, x: bx, z: bz, vx: 0, vz: 0, yaw: NaN, clip: -1, start: 0, rate: 1, loop: true, cd: 0, seen: stamp, r: RADIUS[u.kind], hi: false, shown: -1, frame: -1, fadeFrom: -1, fadeAt: 0, near: false };
          bodies.set(u.id, b);
        }
        b.seen = stamp;
        const px = b.sx;
        const pz = b.sz;
        const player = u.kind === 'general' && u.ctrl === 'player';
        // The player's general isn't smoothed: the first-person camera rides him.
        if (player || (bx - b.sx) ** 2 + (bz - b.sz) ** 2 > 9) {
          b.sx = bx;
          b.sz = bz;
        } else {
          b.sx += (bx - b.sx) * kSmooth;
          b.sz += (bz - b.sz) * kSmooth;
        }
        if (own && dt > 0) {
          const k = ease(dt, 0.15);
          b.vx += ((b.sx - px) / dt - b.vx) * k;
          b.vz += ((b.sz - pz) / dt - b.vz) * k;
        }
        if (own?.fixed) {
          // At work or at rest: exactly there, their tool on what it strikes.
          b.hi = false;
          b.ox -= b.ox * kOff;
          b.oz -= b.oz * kOff;
          b.x = b.sx + b.ox;
          b.z = b.sz + b.oz;
          continue;
        }
        const r = RADIUS[u.kind];
        b.hi = u.up || u.climbTo >= 0;
        if (u.kind === 'ram' || b.hi) {
          b.x = b.sx;
          b.z = b.sz;
          continue;
        }
        // Where it would stand: the sim's place plus what's left of the last push.
        let cx = b.sx + b.ox * relax;
        let cz = b.sz + b.oz * relax;
        // Apart from neighbours (each takes half the overlap; a ram pushes the whole way).
        const ci = Math.floor(cx / 2);
        const cj = Math.floor(cz / 2);
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const l = near.get((cj + dj) * 1000 + ci + di);
            if (!l) continue;
            for (const id of l) {
              if (id === u.id) continue;
              const o = bodies.get(id)!;
              if (stamp - o.seen > 1 || o.hi) continue;
              const orad = o.r;
              const rr = r + orad;
              const dx = cx - o.x;
              const dz = cz - o.z;
              const d2 = dx * dx + dz * dz;
              if (d2 >= rr * rr) continue;
              const d = Math.sqrt(d2);
              const share = orad > 1 ? 1 : 0.5;
              if (d < 1e-4) {
                cx += ((u.id & 1) * 2 - 1) * rr * share;
                continue;
              }
              cx += (dx / d) * (rr - d) * share;
              cz += (dz / d) * (rr - d) * share;
            }
          }
        }
        const gatesOpen = u.kind !== 'raider';
        obstacles.resolve(cx, cz, r, gatesOpen, out);
        let tx = out[0] - b.sx;
        let tz = out[1] - b.sz;
        const len = Math.hypot(tx, tz);
        if (len > 2.5) {
          tx *= 2.5 / len;
          tz *= 2.5 / len;
        }
        if (player) {
          b.ox = tx;
          b.oz = tz;
        } else {
          b.ox += (tx - b.ox) * kOff;
          b.oz += (tz - b.oz) * kOff;
        }
        // A last hard push out of anything static, so a body never sinks into a trunk or a wall.
        obstacles.resolve(b.sx + b.ox, b.sz + b.oz, r, gatesOpen, out);
        b.ox = out[0] - b.sx;
        b.oz = out[1] - b.sz;
        b.x = out[0];
        b.z = out[1];
      }
      if (bodies.size > 2 * state.units.length + 64) for (const [id, b] of bodies) if (stamp - b.seen > 2) bodies.delete(id);
    },
    play(b, clip, rate, loop, t, restart, sync) {
      if (b.clip === clip && !restart) {
        if (b.rate !== rate) {
          // Same clip, new speed: keep the step it's on.
          b.start = t - ((t - b.start) * b.rate) / rate;
          b.rate = rate;
        }
        b.loop = loop;
        return;
      }
      b.clip = clip;
      b.rate = rate;
      b.loop = loop;
      b.start = sync ?? t;
    },
    wallAttack(b, u, t) {
      const hit = u.attackCd > b.cd;
      b.cd = u.attackCd;
      const lockAt = t - ATTACK.impact / attackRate;
      if (b.clip !== CLIP.chop) {
        // Wind up into the next blow: it lands attackCd ticks from now.
        const next = t + u.attackCd / TICK_HZ;
        this.play(b, CLIP.chop, attackRate, true, t, true, next - ATTACK.impact / attackRate);
        return;
      }
      if (b.rate !== attackRate) this.play(b, CLIP.chop, attackRate, true, t, false);
      if (hit) {
        // Keep the swing on the blow: re-lock if it has drifted more than a few frames.
        const period = ATTACK.seconds / attackRate;
        const err = (((b.start - lockAt) % period) + period) % period;
        if (Math.min(err, period - err) > 0.12) b.start = lockAt;
      }
    },
  };
  return m;
}

