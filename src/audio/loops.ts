// M12: the sounds that go on: wind, water, rain, fire, and people in number. Each is drawn a little too long
// and folded into an endless loop. Kept low and soft: they play under everything else, all the time.

import { add, between, drift, filter, fold, noise, puff, rng, shape, silence, strike, voice, type Buf, type Rng, type Vowel } from './dsp.ts';

const OVER = 1.5;
interface Loop { seconds: number; draw(o: Buf, sr: number, r: Rng, whole: number): void }

/** Air moving: soft noise whose pitch and strength come and go in slow gusts. */
function gusts(o: Buf, sr: number, r: Rng, whole: number, lo: number, hi: number, q: number, calm: number, gain: number, kind: 'pink' | 'brown' = 'pink'): void {
  const slow = drift(r, whole, 2.2), fine = drift(r, whole, 0.6);
  // Long lulls and short blows, not an even hiss.
  const g = (t: number): number => slow(t) ** 1.8;
  const b = filter(noise(sr, whole, r, kind), sr, 'band', (t) => lo + (hi - lo) * (0.75 * g(t) + 0.25 * fine(t)), q);
  add(o, shape(b, sr, (t) => calm + (1 - calm) * g(t + 0.3) * (0.65 + 0.35 * fine(t + 0.2))), sr, 0, gain);
}
/** Small water: each drop's bubble rings for a moment, rising as it nears the top. */
function bubbles(o: Buf, sr: number, r: Rng, whole: number, each: number, lo: number, hi: number, gain: number): void {
  for (let i = 0; i < whole * each; i++) {
    const f = lo * (hi / lo) ** r();
    const n = Math.floor(sr * between(r, 0.02, 0.07)), from = Math.floor(r() * (o.length - n)), g = gain * r() ** 2, up = between(r, 0.1, 0.5);
    let ph = 0;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      ph += (2 * Math.PI * f * (1 + up * t)) / sr;
      o[from + k]! += Math.sin(ph) * g * Math.exp(-4 * t) * Math.min(1, k / 40) * (1 - t);
    }
  }
}

export const LOOPS = {
  /** A mild day's air, and its leaves. */
  wind: { seconds: 15, draw(o, sr, r, whole) {
    gusts(o, sr, r, whole, 150, 480, 0.8, 0.12, 1);
    gusts(o, sr, r, whole, 800, 1500, 0.7, 0.03, 0.3);
  } },
  leaves: { seconds: 13, draw(o, sr, r, whole) {
    gusts(o, sr, r, whole, 800, 1500, 0.8, 0.04, 0.8);
    gusts(o, sr, r, whole, 300, 600, 0.7, 0.12, 0.6);
  } },
  /** Winter: a low moan round the walls. */
  gale: { seconds: 17, draw(o, sr, r, whole) {
    gusts(o, sr, r, whole, 130, 360, 1, 0.12, 1.1);
    gusts(o, sr, r, whole, 240, 520, 7, 0.05, 0.9);
    gusts(o, sr, r, whole, 60, 120, 0.8, 0.4, 1.2, 'brown');
  } },
  rain: { seconds: 11, draw(o, sr, r, whole) {
    const b = filter(filter(noise(sr, whole, r, 'pink'), sr, 'high', 350), sr, 'low', 2600);
    const g = drift(r, whole, 1.6);
    add(o, shape(b, sr, (t) => 0.8 + 0.2 * g(t)), sr, 0, 0.55);
    for (let i = 0; i < whole * 170; i++) puff(o, sr, r, { at: r() * (whole - 0.05), fall: 0.012, band: between(r, 700, 2600), q: 1.5, gain: 0.5 * r() ** 2 });
    bubbles(o, sr, r, whole, 30, 500, 1300, 0.16);
  } },
  storm: { seconds: 11, draw(o, sr, r, whole) {
    const b = filter(filter(noise(sr, whole, r, 'pink'), sr, 'high', 220), sr, 'low', 2400);
    const g = drift(r, whole, 1.1);
    add(o, shape(b, sr, (t) => 0.6 + 0.4 * g(t)), sr, 0, 0.9);
    gusts(o, sr, r, whole, 150, 380, 0.9, 0.2, 1.3);
    bubbles(o, sr, r, whole, 50, 400, 1100, 0.2);
  } },
  river: { seconds: 12, draw(o, sr, r, whole) {
    gusts(o, sr, r, whole, 320, 620, 0.6, 0.6, 0.7);
    gusts(o, sr, r, whole, 900, 1500, 0.6, 0.5, 0.25);
    bubbles(o, sr, r, whole, 110, 320, 1150, 0.3);
  } },
  fire: { seconds: 9, draw(o, sr, r, whole) {
    gusts(o, sr, r, whole, 90, 220, 0.6, 0.45, 1.1, 'brown');
    gusts(o, sr, r, whole, 350, 800, 0.6, 0.3, 0.35);
    // Snaps come in little runs.
    for (let i = 0; i < whole * 7; i++) {
      const at = r() * (whole - 0.4), n = 1 + Math.floor(r() * 5);
      for (let k = 0; k < n; k++) strike(o, sr, at + r() * 0.25, [[between(r, 500, 1500), 0.012, 1], [between(r, 1500, 2800), 0.006, 0.6]], 0.0006, 0.9 * r() ** 2.5);
    }
  } },
  /** The town talking: two dozen people, none of whom you can make out. */
  murmur: { seconds: 12, draw(o, sr, r, whole) {
    const V: readonly Vowel[] = ['uh', 'oh', 'eh', 'oo', 'ah'];
    for (let i = 0; i < 22; i++) {
      let at = r() * 1.5;
      const f = r() < 0.55 ? between(r, 95, 140) : between(r, 165, 225), g = between(r, 0.25, 1);
      while (at < whole - 0.6) {
        const len = Math.min(whole - at, between(r, 0.7, 2.4));
        voice(o, sr, r, at, f * between(r, 0.92, 1.1), len, { effort: 0.15, vowels: V, syllable: between(r, 0.16, 0.24), rise: between(r, -0.1, 0.1), gain: g });
        at += len + between(r, 0.2, 1.8);
      }
    }
    filter(o, sr, 'low', 1500);
  } },
  /** Men fighting: shouts over shouts, and the weight of feet. */
  melee: { seconds: 11, draw(o, sr, r, whole) {
    for (let i = 0; i < 95; i++) {
      const len = between(r, 0.35, 1.3);
      voice(o, sr, r, r() * (whole - len), between(r, 90, 185), len, { effort: between(r, 0.6, 1), vowels: [['ah'], ['uh', 'ah'], ['oh'], ['eh', 'ah']][Math.floor(r() * 4)] as Vowel[], rise: between(r, 0, 0.3), gain: between(r, 0.15, 0.8) });
    }
    filter(o, sr, 'low', 1900);
    for (let i = 0; i < whole * 14; i++) strike(o, sr, r() * (whole - 0.2), [[between(r, 60, 110), 0.1, 1]], 0.01, between(r, 0.1, 0.4));
  } },
  /** Horses at a canter: three beats and a gap, several at once. */
  hooves: { seconds: 6.6, draw(o, sr, r, whole) {
    for (let h = 0; h < 5; h++) {
      const pace = 6.6 / (12 + h % 3), off = r() * pace, g = between(r, 0.4, 1);
      for (let t = off; t < whole - 0.2; t += pace) for (const [d, v] of [[0, 0.8], [0.13, 0.7], [0.26, 1]] as const) {
        const at = t + d + r() * 0.012;
        strike(o, sr, at, [[between(r, 85, 115), 0.08, 1], [between(r, 180, 240), 0.05, 0.5]], 0.006, g * v, 0.2);
        puff(o, sr, r, { at, fall: 0.05, band: between(r, 450, 800), gain: 0.35 * g * v });
      }
    }
  } },
} satisfies Record<string, Loop>;

export type LoopId = keyof typeof LOOPS;
export const LOOP_IDS = Object.keys(LOOPS) as LoopId[];

export function drawLoop(id: LoopId, sr: number): Buf {
  const { seconds, draw } = LOOPS[id] as Loop;
  const whole = seconds + OVER;
  const o = silence(sr, whole);
  draw(o, sr, rng(77000 + LOOP_IDS.indexOf(id)), whole);
  filter(o, sr, 'high', 45);
  return fold(o, sr, seconds);
}
