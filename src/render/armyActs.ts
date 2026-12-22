// What a raider, a soldier or the general is seen doing: the clip and its pace, from what the sim
// says is going on round him. Render-only: outcomes, timings and speeds are the sim's.

import { ACLIP, type ArmyClip } from '../data/armyClips.ts';
import { TICK_HZ } from '../sim/config.ts';
import { ATTACK, type Body, type Motion } from './motion.ts';
import { unitRandom } from './villagerLooks.ts';

/**
 * easy: nothing near. ready: an enemy in sight, shield up. attack: going for him. flee: broken,
 * running for home (and crouched low once he stops). cheer: they've won.
 */
export type Mood = 'easy' | 'ready' | 'attack' | 'flee' | 'cheer';

const ACTS: Record<Mood, { stand: ArmyClip; walk: ArmyClip; run: ArmyClip; runAbove: number }> = {
  easy: { stand: 'idle', walk: 'walk', run: 'run', runAbove: 1.9 },
  ready: { stand: 'guard', walk: 'advance', run: 'run', runAbove: 1.9 },
  attack: { stand: 'guard', walk: 'advance', run: 'charge', runAbove: 1.3 },
  flee: { stand: 'crouch', walk: 'walk', run: 'flee', runAbove: 0.9 },
  cheer: { stand: 'cheer', walk: 'walk', run: 'run', runAbove: 1.9 },
};
/** The general walks and runs faster than his men. */
const GENERAL_RUNS = 2.6;
const MOVING = new Set<number>((['walk', 'run', 'advance', 'charge', 'flee'] as const).map((c) => ACLIP[c]));
const RUNS = new Set<number>((['run', 'charge', 'flee'] as const).map((c) => ACLIP[c]));

export interface Act { clip: number; rate: number; moving: boolean }
/**
 * Standing, walking or running in this mood, feet matched to the ground. `now` is the clip he's
 * in (a little slack, so nobody flickers), `pace` the speed (m/s, at size 1) a clip's feet were
 * planted at, `stand` how he stands when nothing's near.
 */
export function armyGait(speed: number, now: number, mood: Mood, pace: (clip: number) => number, size: number, stand: number = ACLIP.idle, general = false): Act {
  const a = ACTS[mood];
  if (speed < (MOVING.has(now) ? 0.2 : 0.35)) return { clip: mood === 'easy' ? stand : ACLIP[a.stand], rate: 1, moving: false };
  const above = general ? GENERAL_RUNS : a.runAbove;
  const clip = ACLIP[speed > above - (RUNS.has(now) ? 0.25 : 0) ? a.run : a.walk];
  const rate = speed / (pace(clip) * size);
  return { clip, rate: RUNS.has(clip) ? clamp(rate, 0.65, 1.5) : clamp(rate, 0.6, 2.1), moving: true };
}

/** How he stands with nothing to do: mostly straight, sometimes at his ease; bandits by their fire also sit low. */
export function easyStand(id: number, t: number, camp: boolean): number {
  const u = unitRandom(id, 40 + Math.floor(t / 24 + unitRandom(id, 11)));
  if (camp) return u < 0.3 ? ACLIP.crouch : u < 0.75 ? ACLIP.rest : ACLIP.idle;
  return u < 0.3 ? ACLIP.rest : ACLIP.idle;
}

/** Where in its swing a chop is, seconds of the clip. */
const phaseOf = (b: Body, t: number): number => ((((t - b.start) * b.rate) % ATTACK.seconds) + ATTACK.seconds) % ATTACK.seconds;
/** In the middle of a blow: let it finish, even if what he hit is gone. */
export const midSwing = (b: Body, t: number): boolean => b.clip === ACLIP.chop && phaseOf(b, t) > 0.25 && phaseOf(b, t) < 1.12;

/** Blow after blow, `period` seconds apart, each landing when the sim's does (`cd`: ticks until the next). */
export function swingLoop(motion: Motion, b: Body, cd: number, period: number, t: number): void {
  const rate = ATTACK.seconds / period;
  const hit = cd > b.cd;
  b.cd = cd;
  const next = t + (cd / TICK_HZ - ATTACK.impact / rate);
  if (b.clip !== ACLIP.chop) motion.play(b, ACLIP.chop, rate, true, t, true, next - period);
  else {
    if (b.rate !== rate) motion.play(b, ACLIP.chop, rate, true, t, false);
    if (!hit) return;
    // Back on the blow if it has drifted more than a few frames.
    const err = (((b.start - next) % period) + period) % period;
    if (Math.min(err, period - err) > 0.12) b.start = next - period;
  }
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
