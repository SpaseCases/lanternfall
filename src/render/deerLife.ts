// 9d: the deer as drawn: they follow their sim selves (sim/wildlife.ts) round the trunks, graze or
// look about while they stand, walk, bolt, and go down when they're shot. Pure: unitView.ts draws them.
// A deer the sim's hunter has shot stands till the drawn one, who may be a few steps behind, has
// loosed; one that's dressed lies there till he's done with it.

import { hash2 } from '../sim/rng.ts';
import { TICK_HZ, TILE } from '../sim/config.ts';
import type { Deer, SimState } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { ease, wrap } from './motion.ts';
import { SLOT } from './riderActs.ts';

/** How much room (m) a deer keeps from the middle of itself to a trunk. */
const GIRTH = 0.42;
/** The longest (s) it waits for the drawn hunter to loose, and to be done with it. */
const WAIT = { fall: 14, gone: 30 };

export interface DrawnDeer {
  id: number;
  buck: boolean;
  x: number;
  z: number;
  yaw: number;
  /** Ground speed, eased (m/s). */
  speed: number;
  clip: number;
  start: number;
  rate: number;
  loop: boolean;
  // What it was last drawn in, for the fade (unitView's drawBody).
  shown: number;
  frame: number;
  fadeFrom: number;
  fadeAt: number;
  /** Since when (s) it's down as drawn; NaN while it stands. */
  fell: number;
  /** Since when the sim has it down, or gone; NaN before. */
  shot: number;
  gone: number;
}

export interface Hunt {
  /** A hunter as drawn has yet to loose at this deer; he has yet to be done with it. */
  aims(id: number): boolean;
  needs(id: number): boolean;
}
export interface DeerLife {
  /** Before the sim steps. */
  tick(state: SimState): void;
  /** Once a frame. `near`: circles [x, z, r, ...] touching a box; `pace`: the ground speed a clip slot was made at. */
  place(state: SimState, alpha: number, dt: number, t: number, near: (x0: number, z0: number, x1: number, z1: number) => readonly number[], pace: (buck: boolean, slot: number) => number, hunt: Hunt): readonly DrawnDeer[];
  at(id: number): DrawnDeer | undefined;
}

export function createDeerLife(): DeerLife {
  const all = new Map<number, DrawnDeer>();
  const prev = new Map<number, [number, number]>();
  const list: DrawnDeer[] = [];
  let seed = NaN;
  let last = -1;

  const born = (d: Deer, t: number): DrawnDeer => {
    const down = d.down > 0;
    return { id: d.id, buck: d.buck, x: d.x, z: d.z, yaw: hash2(d.id, 41) * Math.PI * 2, speed: 0, clip: down ? SLOT.fall : SLOT.idle, start: down ? t - 60 : t - hash2(d.id, 42) * 6, rate: 1, loop: !down, shown: -1, frame: 0, fadeFrom: -1, fadeAt: 0, fell: down ? t - 60 : NaN, shot: down ? t - 60 : NaN, gone: NaN };
  };
  const play = (o: DrawnDeer, clip: number, rate: number, t: number, loop = true): void => {
    if (o.clip === clip) {
      if (o.rate !== rate) o.start = t - ((t - o.start) * o.rate) / rate;
    } else o.start = loop && clip !== SLOT.walk && clip !== SLOT.gallop ? t - hash2(o.id, 43) * 5 : t;
    o.clip = clip;
    o.rate = rate;
    o.loop = loop;
  };
  /** Out of any trunk or boulder it would stand in. */
  const clear = (o: { x: number; z: number }, l: readonly number[]): void => {
    for (let k = 0; k < l.length; k += 3) {
      const dx = o.x - l[k]!, dz = o.z - l[k + 1]!, r = l[k + 2]! + GIRTH, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d < 1e-4) o.x += r;
      else (o.x = l[k]! + (dx / d) * r), (o.z = l[k + 1]! + (dz / d) * r);
    }
  };

  return {
    tick(state) {
      prev.clear();
      for (const d of state.deer) if (d.to >= 0) prev.set(d.id, [d.x, d.z]);
    },
    at: (id) => all.get(id),
    place(state, alpha, dt, t, near, pace, hunt) {
      if (state.seed !== seed || state.tick < last) all.clear(), prev.clear();
      seed = state.seed;
      last = state.tick;
      list.length = 0;
      const v = state.territory ? valleyFor(state.seed) : null;
      const hidden = (x: number, z: number): boolean => !!v && state.regions[v.regionOf[v.w * Math.floor(z / TILE) + Math.floor(x / TILE)]!]?.revealed === false;
      const seen = new Set<number>();
      for (const d of state.deer) {
        seen.add(d.id);
        // 9n: on the general's shoulders.
        if (d.held) {
          all.delete(d.id);
          continue;
        }
        // In the fog they aren't drawn, nor kept up with.
        if (hidden(d.x, d.z)) {
          all.delete(d.id);
          continue;
        }
        let o = all.get(d.id);
        const p = prev.get(d.id);
        const tx = p ? p[0] + (d.x - p[0]) * alpha : d.x, tz = p ? p[1] + (d.z - p[1]) * alpha : d.z;
        if (!o || Math.hypot(tx - o.x, tz - o.z) > 12) all.set(d.id, (o = born(d, t)));
        list.push(o);
        if (d.down > 0) {
          if (Number.isNaN(o.shot)) o.shot = t;
          if (Number.isNaN(o.fell) && (!hunt.aims(d.id) || t - o.shot > WAIT.fall)) (o.fell = t), (o.clip = -1);
        }
        if (!Number.isNaN(o.fell)) {
          play(o, SLOT.fall, 1, t, false);
          o.speed = 0;
          continue;
        }
        // After its sim self, no faster than it could, and round what stands between.
        const dx = tx - o.x, dz = tz - o.z, far = Math.hypot(dx, dz), run = state.tick < state.herds[d.herd]!.fled;
        const l = near(Math.min(o.x, tx) - 1.5, Math.min(o.z, tz) - 1.5, Math.max(o.x, tx) + 1.5, Math.max(o.z, tz) + 1.5);
        const [ox, oz] = [o.x, o.z];
        if (dt > 0 && far > 0.02) {
          const go = Math.min(far, (run ? 9 : 1.5 + Math.max(0, far - 1)) * dt);
          o.x += (dx / far) * go;
          o.z += (dz / far) * go;
          clear(o, l);
          // Head on into a trunk: along its edge, the side its number says.
          if (far > 0.6 && Math.hypot(o.x - ox, o.z - oz) < go * 0.3) {
            const side = d.id & 1 ? 1 : -1;
            o.x += (-dz / far) * go * side;
            o.z += (dx / far) * go * side;
            clear(o, l);
          }
        } else clear(o, l);
        const mx = o.x - ox, mz = o.z - oz;
        if (dt > 0) o.speed += (Math.min(9, Math.hypot(mx, mz) / dt) - o.speed) * ease(dt, 0.12);
        if (dt > 0 && Math.hypot(mx, mz) / dt > 0.3) o.yaw += wrap(Math.atan2(mx, mz) - o.yaw) * ease(dt, run ? 0.12 : 0.3);
        const moving = o.clip === SLOT.walk || o.clip === SLOT.gallop;
        if (o.speed > (moving ? 0.2 : 0.4)) {
          const slot = o.speed > (o.clip === SLOT.gallop ? 2.4 : 2.9) ? SLOT.gallop : SLOT.walk;
          play(o, slot, Math.min(slot === SLOT.walk ? 2.4 : 2, Math.max(0.5, o.speed / pace(o.buck, slot))), t);
        } else {
          // Heads up for a while after a fright, else mostly down in the grass.
          const alert = state.tick < state.herds[d.herd]!.fled + 12 * TICK_HZ && state.herds[d.herd]!.fled > 0;
          play(o, !alert && hash2(d.id, 100 + Math.floor(t / 11 + hash2(d.id, 44))) < 0.68 ? SLOT.graze : SLOT.idle, 1, t);
        }
      }
      for (const [id, o] of all) {
        if (seen.has(id)) continue;
        if (Number.isNaN(o.gone)) o.gone = t;
        if (!hunt.needs(id) || t - o.gone > WAIT.gone) {
          all.delete(id);
          continue;
        }
        if (Number.isNaN(o.fell) && !hunt.aims(id)) (o.fell = t), (o.clip = -1);
        if (!Number.isNaN(o.fell)) play(o, SLOT.fall, 1, t, false);
        list.push(o);
      }
      return list;
    },
  };
}
