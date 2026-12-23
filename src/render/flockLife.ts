// 9p-b: the livestock as drawn. The sim only counts a herd (sim/livestock.ts); here each one gets a
// place: hens in the coop's run, pigs in the pen, sheep and cows about their pasture, inside the
// fence. They stand with their heads down, wander off a few steps, keep out of each other and of
// people. At night hens go up the ramp and the rest lie down where they are. In winter the
// pasture's herd stands round its hay crib. Pure: unitView.ts draws them. The newest few are young.

import { hash2 } from '../sim/rng.ts';
import { BUILDINGS, TILE, type Animal } from '../sim/config.ts';
import { hourOf, seasonOf } from '../sim/clock.ts';
import { herdings, type Herding } from '../sim/livestock.ts';
import type { Building, SimState } from '../sim/types.ts';
import { COOP, CRIB, PEN, type Room } from './city/pens.ts';
import { wrap } from './motion.ts';
import { SLOT } from './riderActs.ts';

/** `r`: the room one takes up; `edge`: from a pasture's fence to its middle, whichever way it faces; `walk`: m/s; `down`: how far its body comes down when it lies on its folded legs. */
export const BEAST: Record<Animal, { r: number; edge: number; walk: number; down: number }> = {
  hen: { r: 0.17, edge: 0, walk: 0.42, down: 0 },
  pig: { r: 0.42, edge: 0, walk: 0.7, down: 0.26 },
  sheep: { r: 0.5, edge: 0.95, walk: 0.7, down: 0.3 },
  cow: { r: 0.8, edge: 1.5, walk: 0.65, down: 0.5 },
};
/** The newest ones' sizes, the last born first. */
export const YOUNG = [0.5, 0.58, 0.68, 0.8] as const;
/** How many of a herd of n are drawn young: none of a new herd's first ones, but for a lamb or two among four. */
export const youngIn = (n: number): number => Math.min(YOUNG.length, Math.floor(n / 4));

/** Where a pasture's crib stands, from the pasture's corner (m): along the north fence, off its gaps. */
export const cribAt = (w: number): [number, number] => [Math.min(2.5, w - 1.2) * TILE, 0.75];

/** Smoothing for a step of dt; paused, nothing moves. */
const ease = (dt: number, tau: number): number => 1 - Math.exp(-Math.max(0, dt) / tau);

export interface DrawnAnimal {
  serial: number;
  kind: Animal;
  body: string;
  /** Its coop or pen (its floor is what it stands on), or null on a pasture's open ground. */
  b: Building | null;
  /** In the world, and how far above (or, lying down, below) the floor its feet are. */
  x: number;
  z: number;
  up: number;
  yaw: number;
  size: number;
  hidden: boolean;
  near: boolean;
  clip: number;
  start: number;
  rate: number;
  loop: boolean;
  shown: number;
  frame: number;
  fadeFrom: number;
  fadeAt: number;
  // In its fold's own metres.
  lx: number;
  lz: number;
  face: number;
  goal: [number, number] | null;
  eats: boolean;
  /** When (s) it next makes up its mind, and how far it is into lying down (0 to 1). */
  next: number;
  rest: number;
  lies: boolean;
  /** Hens: how far up the ramp (0 to 1), and whether it's on its way in. */
  climb: number;
  turns: number;
}

interface Fold { key: string; kind: Animal; b: Building | null; ox: number; oz: number; turn: number; room: Room; crib: [number, number] | null; list: DrawnAnimal[]; seen: number }

export interface FlockLife {
  /** Once a frame. `people`: x, z, x, z ... of whoever walks about; `pace`: the ground speed a body's clip was made at. */
  place(state: SimState, dt: number, t: number, people: readonly number[], pace: (body: string, slot: number) => number): readonly DrawnAnimal[];
}

function roomOf(h: Herding): Room {
  if (h.f.kind === 'hen') return COOP;
  if (h.f.kind === 'pig') return PEN;
  const { w, h: d } = h.p!, e = BEAST[h.f.kind].edge, [cx, cz] = cribAt(w);
  const eat = [-1.15, 0, 1.15].map((x) => [cx + x, cz + CRIB.deep + (h.f.kind === 'cow' ? 1.3 : 0.75)] as const);
  return { floor: 0, in: [[e, e, w * TILE - e, d * TILE - e]], round: [-0.9, 0, 0.9].map((x) => [cx + x, cz, 0.5] as const), eat };
}

export function createFlockLife(): FlockLife {
  const folds = new Map<string, Fold>();
  const out: DrawnAnimal[] = [];
  let seed = NaN, last = -1, asked = -1, serial = 0, round = 0;
  let herds: Herding[] = [];

  const inside = (room: Room, x: number, z: number): [number, number] => {
    let best: [number, number] = [x, z], far = Infinity;
    for (const [x0, z0, x1, z1] of room.in) {
      const p: [number, number] = [Math.min(x1, Math.max(x0, x)), Math.min(z1, Math.max(z0, z))], d = Math.hypot(p[0] - x, p[1] - z);
      if (d < far) (best = p), (far = d);
    }
    return best;
  };
  /** Is there room at (x, z) for `a`, next to where the others are and mean to go? */
  const free = (f: Fold, a: DrawnAnimal, x: number, z: number): boolean => {
    const r = BEAST[f.kind].r;
    if (f.room.round.some(([cx, cz, cr]) => Math.hypot(cx - x, cz - z) < cr + r * 0.9)) return false;
    return !f.list.some((o) => o !== a && !o.hidden && (Math.hypot(o.lx - x, o.lz - z) < r * (o.size + a.size) || (o.goal !== null && Math.hypot(o.goal[0] - x, o.goal[1] - z) < r * (o.size + a.size))));
  };
  /** Somewhere to go: anywhere in the fold at first (`wide`), then a few steps off; in winter by the crib. */
  const pick = (f: Fold, a: DrawnAnimal, wide: boolean, winter: boolean): [number, number] | null => {
    const n = f.list.length, h = (k: number): number => hash2(a.serial * 7 + k, a.turns);
    a.eats = false;
    if ((f.kind === 'hen' || f.kind === 'pig' || winter) && h(1) < (winter ? 0.6 : 0.3)) {
      const start = Math.floor(h(2) * f.room.eat.length);
      for (let i = 0; i < f.room.eat.length; i++) {
        const [x, z] = f.room.eat[(start + i) % f.room.eat.length]!, p = inside(f.room, x, z);
        if (Math.hypot(p[0] - x, p[1] - z) < 0.3 && free(f, a, ...p)) return (a.eats = true), p;
      }
    }
    for (let i = 0; i < 14; i++) {
      const [u, v] = [h(10 + i * 2), h(11 + i * 2)];
      let x: number, z: number;
      if (winter && f.crib) {
        const d = 1.4 + Math.sqrt(u) * (1 + i * 0.12) * Math.sqrt(n) * BEAST[f.kind].r * 1.9, an = (v - 0.5) * Math.PI;
        (x = f.crib[0] + Math.sin(an) * d), (z = f.crib[1] + Math.cos(an) * d);
      } else if (wide || f.b) {
        const [x0, z0, x1, z1] = f.room.in[Math.floor(h(3 + i) * f.room.in.length)]!;
        (x = x0 + u * (x1 - x0)), (z = z0 + v * (z1 - z0));
      } else {
        const d = 1.5 + u * 5, an = v * Math.PI * 2;
        (x = a.lx + Math.sin(an) * d), (z = a.lz + Math.cos(an) * d);
      }
      const p = inside(f.room, x, z);
      if (free(f, a, ...p)) return p;
    }
    return null;
  };
  const play = (a: DrawnAnimal, clip: number, rate: number, t: number): void => {
    if (a.clip === clip) {
      if (a.rate !== rate) a.start = t - ((t - a.start) * a.rate) / rate;
    } else a.start = t - (clip === SLOT.walk ? 0 : hash2(a.serial, 43) * 5);
    a.clip = clip;
    a.rate = rate;
  };
  const bodyOf = (f: Fold, id: number): string => {
    const r = hash2(id, 61);
    // One cock, ram or bull to a herd, once there are enough to need one.
    const male = f.list.length >= 3 && !f.list.some((o) => /cock|ram|bull/.test(o.body));
    if (f.kind === 'hen') return male ? 'chicken-cock' : r < 0.5 ? 'chicken' : r < 0.75 ? 'chicken-white' : 'chicken-speckled';
    if (f.kind === 'sheep') return male ? 'sheep-ram' : r < 0.6 ? 'sheep' : r < 0.8 ? 'sheep-black-face' : 'sheep-brown';
    if (f.kind === 'pig') return ['pig', 'pig-rusty', 'pig-saddleback', 'pig-spotted'][Math.floor(r * 4)]!;
    return male ? 'bull' : 'cow';
  };
  const want = (f: Fold, i: number): number => {
    const k = f.list.length - 1 - i;
    return k < youngIn(f.list.length) ? YOUNG[k]! : 0.94 + hash2(f.list[i]!.serial, 62) * 0.12;
  };

  return {
    place(state, dt, t, people, pace) {
      if (state.seed !== seed || state.tick < last) folds.clear(), (asked = -1), (serial = 0);
      seed = state.seed;
      last = state.tick;
      if (asked < 0 || state.tick - asked >= 5) (herds = herdings(state)), (asked = state.tick);
      out.length = 0;
      round++;
      const hour = hourOf(state.tick), winter = seasonOf(state.tick) === 'winter';
      for (const h of herds) {
        const key = h.p ? `p${h.p.id}` : `b${h.b.id}`;
        let f = folds.get(key), fresh = false;
        if (!f) {
          const b = h.p ? null : h.b, half = b ? (BUILDINGS[b.kind].size * TILE) / 2 : 0;
          f = { key, kind: h.f.kind, b, ox: b ? b.x * TILE + half : h.p!.x * TILE, oz: b ? b.y * TILE + half : h.p!.y * TILE, turn: b ? (b.turn * Math.PI) / 2 : 0, room: roomOf(h), crib: h.p ? cribAt(h.p.w) : null, list: [], seen: 0 };
          folds.set(key, f);
          fresh = true;
        }
        f.seen = round;
        const def = BEAST[f.kind];
        // The oldest go first, and what's born is the newest.
        while (f.list.length > h.f.n) f.list.shift();
        while (f.list.length < h.f.n) {
          const id = fresh ? (h.p?.id ?? h.b.id) * 97 + f.list.length : 1e6 + serial++;
          const a: DrawnAnimal = { serial: id, kind: f.kind, body: bodyOf(f, id), b: f.b, x: 0, z: 0, up: 0, yaw: 0, size: 1, hidden: false, near: false, clip: SLOT.idle, start: t - hash2(id, 42) * 6, rate: 1, loop: true, shown: -1, frame: 0, fadeFrom: -1, fadeAt: 0, lx: 0, lz: 0, face: hash2(id, 41) * Math.PI * 2, goal: null, eats: false, next: t + hash2(id, 44) * 9, rest: 0, lies: false, climb: 0, turns: 0 };
          const mum = fresh ? undefined : f.list[Math.floor(hash2(id, 45) * f.list.length)];
          const p = pick(f, a, !mum, winter) ?? inside(f.room, mum?.lx ?? f.ox, mum?.lz ?? f.oz);
          [a.lx, a.lz] = p;
          f.list.push(a);
          if (!fresh) a.size = YOUNG[0];
          const late = hour >= 21 || hour < 5;
          if (fresh && late) f.kind === 'hen' ? ((a.climb = 1), (a.hidden = true)) : ((a.rest = 1), (a.lies = true));
        }
        if (fresh) for (const [i, a] of f.list.entries()) a.size = want(f, i);
        const cs = Math.cos(f.turn), sn = Math.sin(f.turn);
        for (const [i, a] of f.list.entries()) {
          const to = want(f, i);
          a.size += (to - a.size) * ease(dt, 40);
          const own = hash2(a.serial, 46) * 1.2, bed = hour >= 19.6 + own || hour < 5.4 + own * 0.7;
          const r = def.r * a.size;
          let walking = false;
          // Somebody close by: it moves over, as long as it's on its feet.
          let shy = false;
          if (!f.b) for (let k = 0; k < people.length; k += 2) {
            const px = people[k]! - f.ox, pz = people[k + 1]! - f.oz, d = Math.hypot(a.lx - px, a.lz - pz);
            if (d > r + 0.45) continue;
            shy = true;
            if (!a.goal && a.rest < 0.05) {
              const away = inside(f.room, a.lx + ((a.lx - px) / (d || 1)) * (2 + r), a.lz + ((a.lz - pz) / (d || 1)) * (2 + r));
              if (free(f, a, ...away)) (a.goal = away), (a.eats = false), (a.lies = false), (a.next = t + 9);
            }
          }
          if (f.kind === 'hen' && (bed || a.climb > 0)) {
            // To the foot of the ramp, up it and in; down again in the morning.
            const [foot, top] = COOP.ramp, long = Math.hypot(foot[1] - top[1], foot[2] - top[2]);
            if (a.climb > 0 || Math.hypot(a.lx - foot[0], a.lz - foot[2]) < 0.12) {
              // One at a time on the ramp.
              const busy = f.list.some((o) => o !== a && o.climb > 0 && o.climb < 1 && !o.hidden && (bed ? o.climb >= a.climb && o.climb - a.climb < 0.3 && (o.climb > a.climb || o.serial < a.serial) : o.climb <= a.climb && a.climb - o.climb < 0.3 && (o.climb < a.climb || o.serial < a.serial)));
              if (!busy || a.hidden && bed) a.climb = Math.min(1, Math.max(0, a.climb + ((bed ? 1 : -1) * def.walk * dt) / long));
              walking = !busy;
              a.hidden = a.climb >= 1;
              a.goal = null;
              a.lx = foot[0] + (top[0] - foot[0]) * a.climb;
              a.lz = foot[2] + (top[2] - foot[2]) * a.climb;
              const face = bed ? Math.PI : 0;
              a.face += wrap(face - a.face) * ease(dt, 0.15);
              if (a.climb <= 0) (a.next = t), (a.turns += 1);
            } else (a.goal = [foot[0], foot[2]]), (a.eats = false), (a.next = t + 9);
          } else if (!a.goal) {
            if (bed && !shy) a.lies = true;
            else if (t >= a.next) {
              a.turns++;
              a.lies = false;
              if (a.rest < 0.05) {
                const roll = hash2(a.serial, 200 + a.turns);
                // A while on its feet, a stroll, or now and then a lie down by day too.
                if (roll < 0.12 && f.kind !== 'hen' && !winter) (a.lies = true), (a.next = t + 25 + roll * 200);
                else if (roll < 0.4) a.next = t + 5 + roll * 20;
                else (a.goal = pick(f, a, false, winter)), (a.next = t + (a.goal ? 14 : 4));
              }
            }
          }
          if (a.goal && a.climb === 0) {
            a.lies = false;
            const dx = a.goal[0] - a.lx, dz = a.goal[1] - a.lz, d = Math.hypot(dx, dz);
            if (d < 0.05 || t > a.next) (a.goal = null), (a.next = t + 6 + hash2(a.serial, 300 + a.turns) * 16);
            else if (a.rest < 0.05) {
              const off = wrap(Math.atan2(dx, dz) - a.face);
              a.face += off * ease(dt, 0.3);
              // It turns before it goes, so it never walks sideways.
              const go = Math.min(d, def.walk * (0.6 + 0.4 * a.size) * dt * Math.max(0, Math.cos(off)) ** 2);
              let x = a.lx + (dx / d) * go, z = a.lz + (dz / d) * go;
              const shove = (cx: number, cz: number, cr: number): void => {
                const ex = x - cx, ez = z - cz, e = Math.hypot(ex, ez);
                if (e >= cr) return;
                // Out of it, and round it the side its number says.
                const s = a.serial & 1 ? 1 : -1, ux = e > 1e-4 ? ex / e : 1, uz = e > 1e-4 ? ez / e : 0, m = Math.min(cr - e, 1.2 * dt);
                x += ux * m - uz * s * go * 0.8;
                z += uz * m + ux * s * go * 0.8;
              };
              // (hens crowd in at the ramp's foot)
              const home = f.kind === 'hen' && bed;
              if (!home || d > 0.9) for (const [cx, cz, cr] of f.room.round) shove(cx, cz, cr + r * 0.8);
              if (!home) for (const o of f.list) if (o !== a && !o.hidden) shove(o.lx, o.lz, r + def.r * o.size);
              if (!home || d > 0.9) [x, z] = inside(f.room, x, z);
              a.lx = x;
              a.lz = z;
              walking = true;
            }
          }
          a.rest = Math.min(1, Math.max(0, a.rest + ((a.lies ? 1 : -1) * dt) / 2.2));
          if (!a.goal && a.eats && a.climb === 0) {
            const [cx, cz] = f.room.round.reduce((p, q) => (Math.hypot(q[0] - a.lx, q[1] - a.lz) < Math.hypot(p[0] - a.lx, p[1] - a.lz) ? q : p));
            a.face += wrap(Math.atan2(cx - a.lx, cz - a.lz) - a.face) * ease(dt, 0.3);
          }
          if (walking) play(a, SLOT.walk, Math.max(0.5, (def.walk * (0.6 + 0.4 * a.size)) / (pace(a.body, SLOT.walk) * a.size)), t);
          else play(a, a.rest > 0 || a.climb > 0 || (!a.eats && hash2(a.serial, 100 + Math.floor(t / 10 + hash2(a.serial, 44))) > (winter && !f.b ? 0.15 : 0.7)) ? SLOT.idle : winter && !f.b && !a.eats ? SLOT.idle : SLOT.graze, 1, t);
          const soft = a.rest * a.rest * (3 - 2 * a.rest);
          a.up = -def.down * a.size * soft + (a.climb > 0 ? (COOP.ramp[1][1] - COOP.ramp[0][1]) * a.climb : 0);
          a.x = f.ox + a.lx * cs + a.lz * sn;
          a.z = f.oz - a.lx * sn + a.lz * cs;
          a.yaw = a.face + f.turn;
          if (!a.hidden) out.push(a);
        }
      }
      for (const [k, f] of folds) if (f.seen !== round) folds.delete(k);
      return out;
    },
  };
}
