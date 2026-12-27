// Round 5: how units move on screen, render only. The sim moves units on a 2 m tile grid and
// doesn't know about trees, yard props or the true shape of a building, and its crowd push makes
// a raider at a wall zig-zag from tick to tick. This layer reads the sim and never writes it:
// - smooths each unit's position a little (the zig-zag is gone, the lag is under 0.1 m),
// - keeps bodies out of trunks, bushes, logs, boulders, yard props and building models, and
//   apart from each other, with an offset that eases in and relaxes back to the sim's path,
// - faces units along where they're really going (or at what they're hitting), turning smoothly,
// - picks the clip and its playback rate from the ground speed, so feet don't slide.

import type { Matrix4, Vector3 } from 'three';
import { indoors } from '../sim/home.ts';
import { atEngine, ladderAt } from './engineView.ts';
import { climbOn } from './siegeClimb.ts';
import { ENGINE_ROOM } from './siegeModels.ts';
import { BUILDINGS, GENERAL, GRID, RAIDER, TICK_HZ, TILE } from '../sim/config.ts';
import type { Building, GeneralInput, SimState, Unit } from '../sim/types.ts';
import { buildingById } from '../sim/field.ts';
import { atStairDoor } from '../sim/stairs.ts';
import { nextStep } from '../sim/ride.ts';
import { isFoot, isHigh, onWall, strandedDrop, walksOf } from '../sim/walks.ts';
import { drawnAt, offWalls, onWalk } from './wallWalk.ts';
import { CLIP } from './crowd.ts';
import type { Rolling } from './haulModels.ts';

/** Ground speed (m/s) each clip's feet move at when played at rate 1 (measured from the baked clips). */
export const CLIP_SPEED = { walk: 0.97, run: 3.55 } as const;
/** The baked Sword_Attack: 1.53 s long, the blow lands at frame 14 (0.47 s). */
export const ATTACK = { seconds: 46 / 30, impact: 14 / 30 } as const;

const RADIUS = { villager: 0.3, raider: 0.34, general: 0.4, ram: 1.25, soldier: 0.36, scout: 0.3 } as const;
/** 7h: a horse is 2.4 m long and 0.6 wide: a circle between the two. */
export const HORSE_R = 0.7;
/** Building models sit inside their tiles by this much per side (walls, gates, towers fill theirs). */
const INSET: Partial<Record<Building['kind'], number>> = { house: 0.3, keep: 0.25, woodcutter: 0.35, forester: 0.35, builder: 0.35, quarry: 0.35, farm: 0.3, windmill: 0.35, bakery: 0.3, granary: 0.4, gatherer: 0.35, hunter: 0.35, fisher: 0.35, smokehouse: 0.35, coop: 0.35, pigpen: 0.35, byre: 0.35, church: 0.3, morgue: 0.5, brewery: 0.3, tavern: 0.3 };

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
  /** 7h: a rider's horse: the frame it was last drawn in, and the one it fades from. */
  horseFrame?: number;
  horseFrom?: number;
  /** Villagers: drawn as the full body (near the camera) rather than the light one. */
  near: boolean;
  /** Villagers: the cart behind them, while they pull one. */
  cart?: Rolling | undefined;
  /** 7j: up top or on a ladder (no pushes from the ground, none out of the building it stands on). */
  hi: boolean;
  /** Going round a trunk or a prop that stood between it and its place: which way (1, -1), 0 when it isn't. */
  round: number;
  /** How much of its own width it keeps clear of things (m): little on leaving a place right up against a wall, then all of it. */
  room: number;
  /** 13b: far enough from the eye to be brought up to date every other frame only (`mayWait`); set by `place`. */
  far: boolean;
  /** 13b: left as he was this frame; the seconds of the frames he's been left; and the seconds this frame's step covers. */
  skip: boolean;
  wait: number;
  step: number;
  /** 13b: what was drawn of him last, to draw again when he's left as he was; `ok` once it's all there is to draw of him. */
  again?: Again;
}
export interface Again { ok: boolean; m: Matrix4; pos: Vector3; yaw: number; body: string; clip: number; tints: number[] | undefined; torch: Vector3 | null }

/** 13b: where the picture is looked at from, and the general, if he's about: nobody near him waits. */
export interface Eye { x: number; y: number; z: number; general: { x: number; z: number } | undefined }
/** 13b (owner, 2026-12-27: "Far people" may update their steps every other frame): past this far from the eye (m), this far from the general (m), and moving less than a pixel a frame (800 high, a view of 50 degrees). */
export const WAIT = { eye: 50, general: 30, pixel: 1 / 858 } as const;
export function mayWait(b: Pick<Body, 'x' | 'z' | 'vx' | 'vz'>, y: number, eye: Eye, dt: number): boolean {
  const d2 = (b.x - eye.x) ** 2 + (b.z - eye.z) ** 2 + (y - eye.y) ** 2;
  if (d2 < WAIT.eye ** 2 || (b.vx * b.vx + b.vz * b.vz) * dt * dt > d2 * WAIT.pixel ** 2) return false;
  return !eye.general || (b.x - eye.general.x) ** 2 + (b.z - eye.general.z) ** 2 > WAIT.general ** 2;
}

export interface Obstacles {
  /** Called when any source changed: circles [x, z, r, ...] from the woods and the yards. */
  setCircles(lists: Float32Array[]): void;
  /** Building rectangles, rebuilt when the grid changes. */
  setBuildings(state: SimState): void;
  /** Pushes (x, z) out of everything static; returns through `out`. */
  /** `yards`: the smithies, smelters and (9d) fishing huts, and 9l the weaver's, are open too (villagers work inside; villagerLife.ts takes them in by the gate). */
  resolve(x: number, z: number, r: number, gatesOpen: boolean, out: [number, number], yards?: boolean): void;
  /** Whether a circle at (x, z) touches none of the trees and yard props. */
  clear(x: number, z: number, r: number): boolean;
  /** The circles (the hearth too) touching this box, flat [x, z, r, ...]; the list is used again by the next call. */
  near(x0: number, z0: number, x1: number, z1: number): readonly number[];
  /** Goes up when the circles change. */
  rev: number;
  /** The town's hearth: one more circle to keep out of (`clear` doesn't count it). */
  fire: { x: number; z: number } | null;
  /** Piles being dug, flat [x, z, r, ...]: only the player's general keeps off them (the diggers work in there). */
  diggings: Float32Array;
}
/** The hearth's stones reach this far (m). */
const FIRE_R = 0.55;
/** How fast (m/s) someone pushed off their place gets back to it. */
const CATCH_UP = 2.5;
/** A lamp post's foot (m), in the middle of its tile: people walk past it on the same tile. */
const POST_R = 0.28;

const CELL = 4;
const SPAN = GRID * TILE; // it was 64 tiles, M1's map: on the 768 m land nothing pushed anyone out of trees or props
const CELLS = Math.ceil(SPAN / CELL);

export function createObstacles(): Obstacles {
  let circles = new Float32Array(0);
  /** The lists `setCircles` was given, and the lamp posts from `setBuildings`. */
  let given: Float32Array = new Float32Array(0);
  let posts: number[] = [];
  /** Per cell: indices (into circles / 3) of circles overlapping it. */
  let grid: Array<number[] | undefined> = [];
  /** x0, z0, x1, z1, what it is (0 solid, 1 a gate, 2 a yard people work inside). */
  let rects: number[] = [];
  let rectGrid: Array<number[] | undefined> = [];
  const found: number[] = [];
  const cellsOf = (x0: number, z0: number, x1: number, z1: number, cb: (c: number) => void): void => {
    const a = Math.max(0, Math.floor(x0 / CELL));
    const b = Math.min(CELLS - 1, Math.floor(x1 / CELL));
    const c = Math.max(0, Math.floor(z0 / CELL));
    const d = Math.min(CELLS - 1, Math.floor(z1 / CELL));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) cb(j * CELLS + i);
  };
  /** Adds a circle to `found` if it reaches into the box. */
  const take = (x: number, z: number, r: number, x0: number, z0: number, x1: number, z1: number): void => {
    if (x + r < x0 || x - r > x1 || z + r < z0 || z - r > z1) return;
    for (let k = 0; k < found.length; k += 3) if (found[k] === x && found[k + 1] === z) return; // in two cells
    found.push(x, z, r);
  };
  const around = (i: number, cb: (c: number) => void): void => {
    const x = circles[i * 3]!, z = circles[i * 3 + 1]!, r = circles[i * 3 + 2]! + 0.5;
    cellsOf(x - r, z - r, x + r, z + r, cb);
  };
  const lay = (): void => {
    circles = new Float32Array(given.length + posts.length);
    circles.set(given);
    circles.set(posts, given.length);
    grid = new Array<number[] | undefined>(CELLS * CELLS);
    for (let i = 0; i < circles.length / 3; i++) around(i, (c) => (grid[c] ??= []).push(i));
  };
  return {
    rev: 0,
    fire: null,
    diggings: new Float32Array(0),
    setCircles(lists) {
      this.rev++;
      let n = 0;
      for (const l of lists) n += l.length;
      const was = given;
      given = new Float32Array(n);
      let o = 0;
      for (const l of lists) {
        given.set(l, o);
        o += l.length;
      }
      // 13: a felled tree or a dug pile changes a few circles in place: only those move cells.
      const moved: number[] = [];
      if (was.length !== n || circles.length !== n + posts.length) return lay();
      for (let i = 0; i < n && moved.length <= 64; i += 3) if (was[i] !== given[i] || was[i + 1] !== given[i + 1] || was[i + 2] !== given[i + 2]) moved.push(i / 3);
      if (moved.length > 64) return lay();
      for (const i of moved) {
        around(i, (c) => (grid[c] = grid[c]?.filter((k) => k !== i)));
        circles.set(given.subarray(i * 3, i * 3 + 3), i * 3);
        around(i, (c) => {
          const list = (grid[c] ??= []);
          list.push(i);
          list.sort((a, b) => a - b); // in the order `lay` leaves them
        });
      }
    },
    setBuildings(state) {
      rects = [];
      rectGrid = new Array<number[] | undefined>(CELLS * CELLS);
      const lamps: number[] = [];
      for (const b of state.buildings) {
        if (b.kind === 'lamp') {
          lamps.push((b.x + 0.5) * TILE, (b.y + 0.5) * TILE, POST_R);
          continue;
        }
        const size = BUILDINGS[b.kind].size;
        const inset = INSET[b.kind] ?? 0;
        const x0 = b.x * TILE + inset;
        const z0 = b.y * TILE + inset;
        const x1 = (b.x + size) * TILE - inset;
        const z1 = (b.y + size) * TILE - inset;
        const i = rects.length / 5;
        rects.push(x0, z0, x1, z1, b.kind === 'gate' ? 1 : b.kind === 'smithy' || b.kind === 'smelter' || b.kind === 'forge' || b.kind === 'fisher' || b.kind === 'weaver' ? 2 : 0);
        cellsOf(x0 - 1, z0 - 1, x1 + 1, z1 + 1, (c) => (rectGrid[c] ??= []).push(i));
      }
      if (lamps.length !== posts.length || lamps.some((n, i) => n !== posts[i])) {
        this.rev++;
        posts = lamps;
        lay();
      }
    },
    resolve(x, z, r, gatesOpen, out, yards = false) {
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
        const what = rects[i * 5 + 4]!;
        if ((gatesOpen && what === 1) || (yards && what === 2)) continue;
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
    near(x0, z0, x1, z1) {
      // (Asked for everyone, every frame: no functions made here, or they pile up as garbage.)
      found.length = 0;
      const i1 = Math.min(CELLS - 1, Math.floor(x1 / CELL));
      const j1 = Math.min(CELLS - 1, Math.floor(z1 / CELL));
      for (let j = Math.max(0, Math.floor(z0 / CELL)); j <= j1; j++) {
        for (let i = Math.max(0, Math.floor(x0 / CELL)); i <= i1; i++) {
          const cell = grid[j * CELLS + i];
          if (cell) for (let k = 0; k < cell.length; k++) take(circles[cell[k]! * 3]!, circles[cell[k]! * 3 + 1]!, circles[cell[k]! * 3 + 2]!, x0, z0, x1, z1);
        }
      }
      if (this.fire) take(this.fire.x, this.fire.z, FIRE_R, x0, z0, x1, z1);
      return found;
    },
  };
}

/** How near the way from (ax, az) to (bx, bz) comes to (x, z). */
function passes(ax: number, az: number, bx: number, bz: number, x: number, z: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l = dx * dx + dz * dz;
  const t = l > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

/**
 * What's left of a push (mx, mz; at most 1 long, `step` metres a tick) for a body of radius `r` at
 * (x, z): never into a trunk, a boulder or a yard prop, along it instead; always free to go away
 * from one. The player's general (main.ts): the sim keeps him out of buildings and water, but
 * doesn't know these as they're drawn.
 */
export function keepOff(o: Pick<Obstacles, 'near' | 'diggings'>, x: number, z: number, mx: number, mz: number, step: number, r: number, out: [number, number]): void {
  const reach = r + step;
  const l = [...o.near(x - reach, z - reach, x + reach, z + reach)];
  const g = o.diggings;
  for (let k = 0; k < g.length; k += 3) if (Math.hypot(x - g[k]!, z - g[k + 1]!) < g[k + 2]! + reach) l.push(g[k]!, g[k + 1]!, g[k + 2]!);
  // Twice, so a push turned aside by one doesn't go into the next.
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < l.length; k += 3) {
      const dx = x - l[k]!;
      const dz = z - l[k + 1]!;
      const d = Math.hypot(dx, dz);
      if (d < 1e-4) continue;
      const into = -(mx * dx + mz * dz) / d;
      const room = Math.max(0, d - l[k + 2]! - r) / step;
      if (into <= room) continue;
      mx += (dx / d) * (into - room);
      mz += (dz / d) * (into - room);
    }
  }
  // Wedged between two: neither way is open, so he stands.
  for (let k = 0; k < l.length; k += 3) {
    const d = Math.hypot(x + mx * step - l[k]!, z + mz * step - l[k + 1]!);
    if (d < l[k + 2]! + r - 0.02 && d < Math.hypot(x - l[k]!, z - l[k + 1]!) - 1e-6) mx = mz = 0;
  }
  out[0] = mx;
  out[1] = mz;
}

/**
 * The player's push for this tick, kept out of the trunks and props round him (`keepOff`) and his
 * body's width off buildings: the sim stops only his middle at a building's edge, and his eyes
 * would look in through the wall. Gates, ladders and a stair tower's door he walks right into. Up
 * top, on a ladder or inside a stair tower (the sim holds his whole body off its walls) there's
 * nothing to keep off.
 */
export function steerGeneral(o: Pick<Obstacles, 'near' | 'diggings'>, s: SimState, u: Unit, input: GeneralInput): GeneralInput {
  const step = (input.sprint ? GENERAL.sprint : GENERAL.walk) / TICK_HZ;
  if (u.up && u.climbTo < 0 && onWall(s, u)) {
    // 7m: along the walk as it's drawn, between its parapet and its kerb, wherever that leaves the tiles.
    if ((input.mx || input.mz) && strandedDrop(s, u, input.mx, input.mz) >= 0) return input;
    const q = onWalk(u.x + input.mx * step, u.z + input.mz * step);
    if (!q || q.off < 1e-3) return input;
    let mx = (q.x - u.x) / step;
    let mz = (q.z - u.z) / step;
    const l = Math.hypot(mx, mz);
    if (l > 1) (mx /= l), (mz /= l);
    return { ...input, mx, mz };
  }
  // 8b: in the saddle the horse goes its own way (`nextStep`): only what holds it off the trunks and walls as drawn is sent.
  if (s.general.mounted) {
    const { dx, dz } = nextStep(s.general, input), l = Math.hypot(dx, dz);
    if (l < 1e-5) return input;
    const to: [number, number] = [0, 0], off: [number, number] = [0, 0], r = HORSE_R * 0.8;
    keepOff(o, u.x, u.z, dx / l, dz / l, l, r, to);
    offWalls(s, u.x + to[0] * l, u.z + to[1] * l, r, u.x, u.z, off);
    return { ...input, nx: off[0] - u.x - dx, nz: off[1] - u.z - dz };
  }
  if (u.up || u.climbTo >= 0 || u.tw >= 0 || (!input.mx && !input.mz)) return input;
  const R = RADIUS.general;
  const to: [number, number] = [0, 0];
  keepOff(o, u.x, u.z, input.mx, input.mz, step, R, to);
  // 7m: and off the walls as they're drawn, where a curve leaves its tiles.
  const off: [number, number] = [0, 0];
  offWalls(s, u.x + to[0] * step, u.z + to[1] * step, R, u.x, u.z, off);
  to[0] = (off[0] - u.x) / step;
  to[1] = (off[1] - u.z) / step;
  const most = Math.hypot(to[0], to[1]);
  if (most > 1) (to[0] /= most), (to[1] /= most);
  const door = atStairDoor(walksOf(s).towers, u.x, u.z);
  /** A building on tile (i, j) he can't walk into from the tile (fi, fj) before it. */
  const solid = (i: number, j: number, fi: number, fj: number): boolean => {
    if (i < 0 || j < 0 || i >= GRID || j >= GRID) return false;
    const t = j * GRID + i;
    const b = s.grid[t] ? buildingById(s, s.grid[t]!) : undefined;
    return !!b && b.kind !== 'gate' && b.kind !== 'lamp' && b.id !== door && !(isHigh(s, t) && isFoot(s, t, fj * GRID + fi));
  };
  /** One way at a time, so he slides along a wall: `a` goes, `b` is across. */
  const room = (a: number, b: number, push: number, at: (i: number, j: number, fi: number, fj: number) => boolean): number => {
    const way = Math.sign(push);
    const front = a + way * R;
    const i = Math.floor((front + push * step) / TILE);
    if (!way || i === Math.floor(a / TILE)) return push;
    const now = Math.floor(a / TILE);
    const j = Math.floor(b / TILE);
    let shut = false;
    for (const side of [-1, 1]) {
      const k = Math.floor((b + side * (R - 0.01)) / TILE);
      // Shoved up against a building beside him (a raider did it): that side doesn't hold him, or he'd stick at its next tile.
      const beside = k !== j && at(now, k, now, j);
      if (!beside && at(i, k, i - way, k)) shut = true;
    }
    if (!shut && !at(i, j, i - way, j)) return push;
    const edge = (way > 0 ? i : i + 1) * TILE;
    return (way * Math.max(0, way * (edge - front) - 1e-3)) / step;
  };
  const mx = room(u.x, u.z, to[0], solid);
  const mz = room(u.z, u.x + mx * step, to[1], (j, i, fj, fi) => solid(i, j, fi, fj));
  return { ...input, mx, mz };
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
  /** Once a frame: where each unit is drawn and how it faces. `dt` is game seconds since the last frame. With an `eye`, half of those far from it are left as they were (13b). */
  place(state: SimState, lerp: (u: Unit) => [number, number], dt: number, folk?: (id: number) => Walker | undefined, eye?: Eye): void;
  body(id: number): Body | undefined;
  /** Sets a body's clip, keeping its phase when only the rate changes. */
  play(b: Body, clip: number, rate: number, loop: boolean, t: number, restart: boolean, sync?: number): void;
  /** The attack clip for a raider at a wall, its blow landing on the sim's hit ticks. */
  wallAttack(b: Body, u: Unit, t: number): void;
  obstacles: Obstacles;
}

/** 6d: a camp's bandits stay hidden while their region is unexplored (the camp is too). 13b: nor are they worked out: often more than half of all raiders. */
export const unseen = (s: SimState, u: Unit): boolean => u.camp >= 0 && s.regions[u.camp]?.revealed === false;

export function createMotion(): Motion {
  const bodies = new Map<number, Body>();
  const obstacles = createObstacles();
  const out: [number, number] = [0, 0];
  const last = new Map<number, [number, number]>();
  /** Neighbour hash for separation: 2 m cells over last frame's drawn positions. */
  const near = new Map<number, Body[]>();
  let frame = 0;
  const key = (x: number, z: number): number => Math.floor(z / 2) * 1000 + Math.floor(x / 2);
  const attackRate = ATTACK.seconds / (RAIDER.attackTicks / TICK_HZ);

  /**
   * Pushed out of a trunk, a body whose place has moved on past the middle would come out the far
   * side at once: through it. Instead it goes round the edge, at its own pace and a bit, until the
   * way to its place is open. Takes the place wanted from `out` and leaves there where it gets to.
   */
  const goRound = (b: Body, u: Unit, r: number, gatesOpen: boolean, dt: number): void => {
    const dx = out[0] - b.x;
    const dz = out[1] - b.z;
    const d = Math.hypot(dx, dz);
    // A jump (respawn, another town) isn't a walk; nor is standing still.
    if (d < 1e-3 || d > (u.kind === 'villager' ? 6 : 3.5)) {
      b.round = 0;
      return;
    }
    let cx = 0;
    let cz = 0;
    let first = Infinity;
    const l = obstacles.near(Math.min(b.x, out[0]) - r, Math.min(b.z, out[1]) - r, Math.max(b.x, out[0]) + r, Math.max(b.z, out[1]) + r);
    for (let k = 0; k < l.length; k += 3) {
      const away = Math.hypot(l[k]! - b.x, l[k + 1]! - b.z);
      if (away >= first || passes(b.x, b.z, out[0], out[1], l[k]!, l[k + 1]!) > l[k + 2]! + r * 0.6) continue;
      first = away;
      cx = l[k]!;
      cz = l[k + 1]!;
    }
    const most = Math.min(7, Math.hypot(b.vx, b.vz) * 1.4 + 1.2) * dt;
    if (first === Infinity && !b.round && (u.kind !== 'villager' || d <= most)) return;
    if (first === Infinity) {
      // Past it: catch up, no faster than that.
      if (d <= most) b.round = 0;
      // (Out of the walls again: the straight way back may cut a corner.)
      else obstacles.resolve(b.x + (dx / d) * most, b.z + (dz / d) * most, r, gatesOpen, out, u.kind === 'villager');
      return;
    }
    const ax = (b.x - cx) / first;
    const az = (b.z - cz) / first;
    if (!b.round) b.round = (ax * dz - az * dx || (u.id & 1) - 0.5) > 0 ? 1 : -1;
    obstacles.resolve(b.x - az * b.round * most, b.z + ax * b.round * most, r, gatesOpen, out, u.kind === 'villager');
    // Nowhere to go that way: try the other.
    if (Math.hypot(out[0] - b.x, out[1] - b.z) < most * 0.2) b.round = -b.round;
  };

  const m: Motion = {
    obstacles,
    body: (id) => bodies.get(id),
    tick(state) {
      for (const u of state.units) {
        const p = last.get(u.id);
        const b = bodies.get(u.id);
        // 7n: an engine's crew are drawn where the sim has them; the other villagers go by villagerLife.ts.
        if (p && b && (u.kind !== 'villager' || atEngine(u))) {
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
    place(state, lerp, since, folk, eye) {
      frame++;
      near.clear();
      for (const b of bodies.values()) {
        const k = key(b.x, b.z);
        const l = near.get(k);
        if (l) l.push(b);
        else near.set(k, [b]);
      }
      const stamp = state.tick;
      // 8: raiders ride too.
      const mounted = new Set(state.squads.filter((q) => q.type === 'cavalry').map((q) => q.id));
      const radius = (u: Unit): number => (u.role === 'rider' || (u.kind === 'general' && state.general.mounted) || (u.kind === 'soldier' && mounted.has(u.squad)) ? HORSE_R : u.kind === 'ram' ? ENGINE_ROOM[u.engine || 'ram'] : RADIUS[u.kind]);
      // (For the seconds a step covers: this frame's, or two frames' for someone who was left as he was in the last.)
      const spanOf = (secs: number) => ({ secs, smooth: ease(secs, 0.07), off: ease(secs, 0.12), relax: Math.exp(-secs / 0.6), pace: ease(secs, 0.15) });
      const one = spanOf(since);
      let two = one;
      for (const u of state.units) {
        const own = u.kind === 'villager' ? folk?.(u.id) : undefined;
        if (own ? own.hidden : u.kind === 'villager' && indoors(u)) continue;
        if (unseen(state, u)) continue;
        let b = bodies.get(u.id);
        if (b) {
          b.far = !!eye && u.kind !== 'general' && mayWait(b, b.again?.pos.y ?? eye.y, eye, since);
          b.skip = b.far && b.wait === 0 && !!b.again?.ok && ((u.id + frame) & 1) === 0 && (u.kind !== 'raider' || u.timer === 0) && u.climbTo < 0 && !u.up && u.tw < 0 && stamp - b.seen < 8;
          if (b.skip) {
            b.seen = stamp;
            b.wait = since;
            continue;
          }
          b.step = since + b.wait;
          b.wait = 0;
        }
        const dt = b ? b.step : since;
        if (dt !== one.secs && dt !== two.secs) two = spanOf(dt);
        const { smooth: kSmooth, off: kOff, relax, pace } = dt === one.secs ? one : two;
        // 7n: on an engine tower's ladder, on its rungs; just off it, where the sim has them (it moved them in one tick).
        const rung = u.climbTo >= 0 ? (ladderAt(state, u) ?? climbOn(state, u)) : null; // 8a: a raider on a ladder, too
        const [bx, bz] = own ? [own.x, own.z] : rung ? [rung.x, rung.z] : u.climb < 0 && u.task === 'crew' ? [u.x, u.z] : lerp(u);
        if (!b) {
          b = { sx: bx, sz: bz, ox: 0, oz: 0, x: bx, z: bz, vx: 0, vz: 0, yaw: NaN, clip: -1, start: 0, rate: 1, loop: true, cd: 0, seen: stamp, r: radius(u), hi: false, shown: -1, frame: -1, fadeFrom: -1, fadeAt: 0, near: false, round: 0, room: radius(u), far: false, skip: false, wait: 0, step: since };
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
          b.vx += ((b.sx - px) / dt - b.vx) * pace;
          b.vz += ((b.sz - pz) / dt - b.vz) * pace;
        }
        if (own?.fixed) {
          // At work or at rest: exactly there, their tool on what it strikes.
          b.hi = false;
          // Pushed off it on the way there: the last steps at a walk, not in a flash.
          const off = Math.hypot(b.ox, b.oz);
          const back = off > 1e-6 ? Math.min(kOff, dt > 0 ? (CATCH_UP * dt) / off : 1) : 1;
          b.ox -= b.ox * back;
          b.oz -= b.oz * back;
          b.x = b.sx + b.ox;
          b.z = b.sz + b.oz;
          b.room = 0.02;
          continue;
        }
        const r = (b.room = Math.min(radius(u), b.room + dt * 0.9));
        b.hi = u.up || u.climbTo >= 0 || u.tw >= 0;
        if (u.kind === 'ram' || b.hi) {
          b.x = b.sx;
          b.z = b.sz;
          if (!player && u.climbTo < 0 && (u.tw >= 0 || (u.up && onWall(state, u)))) {
            drawnAt(u, b.sx, b.sz, out);
            [b.x, b.z] = out;
          }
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
            for (const o of l) {
              // (The distance first: in a raid most are out of reach.)
              const orad = o.r;
              const rr = r + orad;
              const dx = cx - o.x;
              const dz = cz - o.z;
              const d2 = dx * dx + dz * dz;
              if (d2 >= rr * rr || o === b || stamp - o.seen > 1 || o.hi) continue;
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
        const folkly = u.kind === 'villager';
        obstacles.resolve(cx, cz, r, gatesOpen, out, folkly);
        if (!player) offWalls(state, out[0], out[1], r, bx, bz, out);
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
        obstacles.resolve(b.sx + b.ox, b.sz + b.oz, r, gatesOpen, out, folkly);
        if (!player) offWalls(state, out[0], out[1], r, bx, bz, out);
        if (!player && dt > 0) goRound(b, u, r, gatesOpen, dt);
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

