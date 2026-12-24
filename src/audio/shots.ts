// M12: the one-shots. Each recipe draws into silence of its own length; `take` makes every take a little
// different. Low and dull on purpose: nothing here rings above what the real thing does (owner: no
// "high pitched synthy audio").

import { add, between, blow, filter, hall, hit, noise, pluck, puff, rng, shape, silence, strike as ring, swell, voice, type Buf, type Mode, type Rng, type Vowel } from './dsp.ts';

interface Recipe { seconds: number; draw(o: Buf, sr: number, r: Rng, take: number): void }

/**
 * A blow on something hard. The push is far shorter than a drumstick's, and round each named ring lies a crowd
 * of lesser, shorter ones: a few clean rings alone would sound like a xylophone, not like timber or steel.
 */
function strike(o: Buf, sr: number, at: number, modes: readonly Mode[], contact: number, gain = 1, glide = 0): void {
  const r = rng(Math.round(at * 1e5) + Math.round(modes[0]![0] * 977));
  const all: Mode[] = [];
  for (const [f, d, g] of modes) {
    all.push([f, d, g * 0.7]);
    for (let i = 0; i < 7; i++) all.push([f * between(r, 0.72, 1.45), d * between(r, 0.3, 0.85), g * between(r, 0.15, 0.6) * (r() < 0.5 ? -1 : 1)]);
  }
  ring(o, sr, at, all, contact * 0.36, gain, glide);
}
const scaled = (m: readonly Mode[], pitch: number, ring = 1): Mode[] => m.map(([f, d, g]) => [f * pitch, d * ring, g]);
/** A timber: a few low, short, uneven rings. */
const WOOD: readonly Mode[] = [[180, 0.11, 0.55], [320, 0.09, 0.8], [545, 0.07, 1], [870, 0.05, 0.9], [1380, 0.034, 0.65], [2150, 0.02, 0.4]];
const LOG: readonly Mode[] = [[88, 0.2, 0.75], [149, 0.17, 1], [251, 0.12, 0.95], [402, 0.09, 0.75], [660, 0.055, 0.5], [1080, 0.03, 0.3]];
const STONE: readonly Mode[] = [[410, 0.05, 0.6], [930, 0.035, 0.8], [1520, 0.028, 0.8], [2350, 0.02, 0.5]];
/** A blade: many uneven partials, dead within a third of a second (a hand holds it). */
const BLADE: readonly Mode[] = [[430, 0.16, 0.35], [710, 0.22, 0.6], [1130, 0.24, 0.85], [1690, 0.21, 0.9], [2310, 0.16, 0.7], [3120, 0.11, 0.4], [4100, 0.06, 0.2]];
const ANVIL: readonly Mode[] = [[395, 0.4, 0.5], [860, 0.55, 0.8], [1370, 0.45, 0.65], [2140, 0.28, 0.4], [2930, 0.16, 0.2]];
/** A drumskin's own modes. */
const skin = (f: number, dies: number): Mode[] => [[f, dies, 1], [f * 1.594, dies * 0.7, 0.55], [f * 2.136, dies * 0.5, 0.38], [f * 2.296, dies * 0.45, 0.25], [f * 2.653, dies * 0.4, 0.2], [f * 2.918, dies * 0.32, 0.14]];
/** A church bell: hum, prime, minor third, fifth, octave and up. */
const bellOf = (f: number, dies: number): Mode[] => [[f * 0.5, dies, 0.55], [f, dies * 0.7, 0.8], [f * 1.003, dies * 0.6, 0.35], [f * 1.19, dies * 0.55, 0.6], [f * 1.5, dies * 0.35, 0.3], [f * 2, dies * 0.32, 0.6], [f * 2.52, dies * 0.18, 0.2], [f * 3.01, dies * 0.14, 0.16], [f * 4.1, dies * 0.08, 0.07]];

export function drum(o: Buf, sr: number, r: Rng, at: number, f: number, vel: number, dies = 0.5, gain = 1): void {
  ring(o, sr, at, scaled(skin(f, dies), between(r, 0.99, 1.01)), 0.0075 - 0.0045 * vel, gain * vel, 0.12 * vel);
  puff(o, sr, r, { at, fall: 0.05, low: 900 + 900 * vel, gain: 0.12 * vel * gain });
}
/** Echoes a sound off the hills: quiet, dull and late. */
function valley(o: Buf, sr: number, wet: number, dies = 2.2): void {
  const [L, R] = hall(o, sr, { size: 2.4, dies, dull: 900, wait: 0.11 });
  add(o, L, sr, 0, wet);
  add(o, R, sr, 0.035, wet * 0.7);
}
const thud = (o: Buf, sr: number, r: Rng, at: number, f: number, gain: number): void => {
  ring(o, sr, at, [[f, 0.1, 1], [f * 1.7, 0.08, 0.7], [f * 2.6, 0.055, 0.5], [f * 4.1, 0.03, 0.25]], 0.009, gain, 0.25);
  puff(o, sr, r, { at, fall: 0.07, low: 700, gain: gain * 0.3 });
};
/** Broken bits coming to rest. */
function rubble(o: Buf, sr: number, r: Rng, from: number, to: number, count: number, modes: readonly Mode[], gain: number): void {
  for (let i = 0; i < count; i++) {
    const k = r() ** 1.7;
    strike(o, sr, from + (to - from) * k, scaled(modes, between(r, 0.6, 1.5)), between(r, 0.0008, 0.003), gain * between(r, 0.2, 1) * (1 - k * 0.75));
  }
}
const step = (o: Buf, sr: number, r: Rng, low: number, grit: number, high: number): void => {
  thud(o, sr, r, 0.01, between(r, 75, 95), low);
  for (const [at, g] of [[0.008, 1], [between(r, 0.07, 0.1), 0.6]] as const) puff(o, sr, r, { at, attack: 0.012, fall: 0.09, high: 300, low: high, gain: grit * g });
};

export const SHOTS = {
  // ---- Raids and combat ----
  /** The scouts' horn, an ox horn from the tower: two long calls and their echo off the hills. */
  hornTown: { seconds: 6.2, draw(o, sr, r) {
    for (const [at, len, f, v] of [[0.02, 0.95, 174.6, 0.62], [1.15, 2.3, 233.1, 0.8]] as const) {
      blow(o, sr, r, at, f, len, v, { attack: 0.13, scoop: 170, rough: 0.16, tail: 0.3, bright: 0.85 });
      blow(o, sr, r, at + 0.03, f * 1.004, len, v * 0.8, { attack: 0.16, scoop: 120, rough: 0.12, tail: 0.3, gain: 0.5, bright: 0.8 });
    }
    valley(o, sr, 0.5);
  } },
  /** The raiders' horns: deep, rough and not quite together. */
  hornRaid: { seconds: 5.6, draw(o, sr, r) {
    for (const [at, f, v] of [[0.02, 98, 0.95], [0.1, 97, 0.85], [0.24, 73.4, 0.9], [1.7, 110, 1], [1.78, 109, 0.9], [1.86, 73.4, 0.9]] as const)
      blow(o, sr, r, at, f, at < 1 ? 1.15 : 1.9, v, { attack: 0.16, scoop: 220, rough: 0.55, tail: 0.35, bright: 0.95 });
    for (const at of [0, 0.42, 1.68, 2.1, 3.3]) drum(o, sr, r, at, 58, 1, 0.7, 1.5);
    valley(o, sr, 0.42);
  } },
  hornWin: { seconds: 5, draw(o, sr, r) {
    for (const [at, len, f] of [[0.02, 0.24, 146.8], [0.3, 0.24, 220], [0.58, 0.5, 220], [1.15, 1.7, 293.7]] as const) {
      blow(o, sr, r, at, f, len, 0.72, { attack: 0.05 });
      blow(o, sr, r, at + 0.02, f * (f > 290 ? 0.749 : 1.003), len, 0.62, { attack: 0.06, gain: 0.7 });
      blow(o, sr, r, at + 0.01, 73.4, len, 0.6, { attack: 0.06, gain: 0.6 });
    }
    valley(o, sr, 0.4, 1.8);
  } },
  hornCall: { seconds: 2.4, draw(o, sr, r) {
    blow(o, sr, r, 0.01, 196, 0.22, 0.6, { attack: 0.05 });
    blow(o, sr, r, 0.26, 261.6, 0.7, 0.68, { attack: 0.06 });
    valley(o, sr, 0.35, 1.4);
  } },
  muster: { seconds: 2.4, draw(o, sr, r) {
    for (const [at, v] of [[0, 0.9], [0.3, 0.5], [0.45, 0.5], [0.6, 0.9], [0.9, 0.5], [1.05, 0.55], [1.2, 1]] as const) drum(o, sr, r, at, v > 0.8 ? 92 : 128, v, 0.4);
  } },
  bow: { seconds: 0.4, draw(o, sr, r) {
    const f = between(r, 105, 135);
    ring(o, sr, 0, [[f, 0.09, 1], [f * 2.03, 0.06, 0.6], [f * 3.1, 0.04, 0.35], [f * 5.2, 0.025, 0.2]], 0.002, 1);
    puff(o, sr, r, { attack: 0.015, fall: 0.2, band: (t) => 1500 - 2600 * t, q: 1.1, gain: 0.5 });
  } },
  sling: { seconds: 0.4, draw(o, sr, r) {
    puff(o, sr, r, { attack: 0.07, fall: 0.18, band: (t) => 500 + 2500 * t, q: 1.4, gain: 0.8 });
    puff(o, sr, r, { at: 0.09, fall: 0.025, band: 1100, gain: 0.7 });
  } },
  ballista: { seconds: 0.9, draw(o, sr, r) {
    strike(o, sr, 0, scaled(LOG, between(r, 0.95, 1.05)), 0.002, 1.3);
    ring(o, sr, 0.004, [[62, 0.35, 1], [124, 0.22, 0.6], [187, 0.14, 0.4], [311, 0.08, 0.2]], 0.004, 1);
    puff(o, sr, r, { at: 0.01, attack: 0.02, fall: 0.35, band: (t) => 1200 - 1500 * t, q: 1, gain: 0.5 });
  } },
  catapult: { seconds: 1.3, draw(o, sr, r) {
    // The arm comes up, groaning, and slams into its beam.
    puff(o, sr, r, { attack: 0.2, fall: 0.14, band: (t) => 160 + 900 * t, q: 1.6, gain: 1 });
    strike(o, sr, 0.24, scaled(LOG, 0.75, 1.4), 0.004, 2);
    strike(o, sr, 0.27, WOOD, 0.002, 0.7);
    strike(o, sr, 0.52, scaled(LOG, 0.8), 0.006, 0.5);
    puff(o, sr, r, { at: 0.22, attack: 0.05, fall: 0.6, band: (t) => 600 - 500 * t, q: 0.9, gain: 0.6 });
  } },
  arrowHit: { seconds: 0.25, draw(o, sr, r) {
    strike(o, sr, 0, scaled(WOOD, between(r, 0.95, 1.35), 0.8), 0.0012, 1);
    puff(o, sr, r, { fall: 0.03, low: 2200, gain: 0.8 });
  } },
  clash: { seconds: 0.5, draw(o, sr, r, take) {
    const p = between(r, 0.72, 1.02);
    strike(o, sr, 0.002, scaled(BLADE, p), 0.0009, 0.8);
    strike(o, sr, 0.004 + r() * 0.006, scaled(BLADE, p * between(r, 1.13, 1.24), 0.8), 0.001, 0.55);
    puff(o, sr, r, { fall: 0.035, band: 1700, q: 0.7, gain: 0.6 });
    // Some blows slide along the blade.
    if (take % 2) puff(o, sr, r, { at: 0.02, attack: 0.03, fall: 0.16, band: (t) => 1500 + 2200 * t, q: 2.2, gain: 0.35 });
    thud(o, sr, r, 0, 140, 0.35);
  } },
  shield: { seconds: 0.35, draw(o, sr, r) {
    strike(o, sr, 0, scaled(WOOD, between(r, 0.62, 0.82), 1.3), 0.0022, 1);
    strike(o, sr, 0.002, scaled(BLADE, 0.8, 0.35), 0.0015, 0.14);
    thud(o, sr, r, 0, 105, 0.5);
  } },
  flesh: { seconds: 0.3, draw(o, sr, r) {
    thud(o, sr, r, 0, between(r, 95, 130), 0.9);
    puff(o, sr, r, { at: 0.004, attack: 0.006, fall: 0.07, band: between(r, 600, 900), q: 0.8, gain: 0.7 });
  } },
  fall: { seconds: 0.6, draw(o, sr, r) {
    thud(o, sr, r, 0.02, between(r, 62, 78), 1);
    thud(o, sr, r, between(r, 0.12, 0.18), 90, 0.5);
    puff(o, sr, r, { at: 0.03, attack: 0.03, fall: 0.2, low: 900, gain: 0.35 });
    strike(o, sr, between(r, 0.05, 0.12), scaled(BLADE, 0.7, 0.3), 0.002, 0.08);
  } },
  swing: { seconds: 0.35, draw(o, sr, r) {
    puff(o, sr, r, { attack: 0.1, fall: 0.2, band: (t) => 420 + 700 * Math.sin(Math.min(1, t / 0.24) * Math.PI), q: 1.3, gain: 1 });
  } },
  hurt: { seconds: 0.4, draw(o, sr, r) {
    thud(o, sr, r, 0, 80, 1.2);
    strike(o, sr, 0.003, scaled(BLADE, 0.7, 0.4), 0.002, 0.2);
    puff(o, sr, r, { at: 0.05, attack: 0.03, fall: 0.2, band: 700, q: 1.2, gain: 0.3 });
  } },
  hackWood: { seconds: 0.45, draw(o, sr, r) {
    strike(o, sr, 0, scaled(LOG, between(r, 0.9, 1.15)), 0.0016, 1);
    strike(o, sr, 0.003, scaled(WOOD, between(r, 0.8, 1.1)), 0.001, 0.5);
    puff(o, sr, r, { fall: 0.08, low: 2400, high: 300, gain: 1 });
    rubble(o, sr, r, 0.06, 0.35, 4, scaled(WOOD, 1.6), 0.1);
  } },
  hackStone: { seconds: 0.45, draw(o, sr, r) {
    strike(o, sr, 0, scaled(STONE, between(r, 0.65, 0.9)), 0.001, 1);
    thud(o, sr, r, 0, 120, 0.7);
    puff(o, sr, r, { fall: 0.07, band: 1300, q: 0.6, gain: 0.7 });
    rubble(o, sr, r, 0.06, 0.4, 7, STONE, 0.12);
  } },
  ram: { seconds: 1.1, draw(o, sr, r) {
    strike(o, sr, 0, scaled(LOG, between(r, 0.58, 0.66), 1.8), 0.006, 2);
    drum(o, sr, r, 0, 47, 1, 0.45, 1.2);
    strike(o, sr, 0.01, scaled(WOOD, 0.7), 0.002, 0.5);
    rubble(o, sr, r, 0.08, 0.8, 8, WOOD, 0.14);
  } },
  boulder: { seconds: 1.9, draw(o, sr, r) {
    drum(o, sr, r, 0, 42, 1, 0.6, 1.8);
    puff(o, sr, r, { fall: 0.5, kind: 'brown', low: 500, gain: 1.6 });
    strike(o, sr, 0.004, scaled(STONE, 0.5, 2), 0.002, 1);
    puff(o, sr, r, { fall: 0.14, low: 1900, gain: 0.8 });
    rubble(o, sr, r, 0.1, 1.7, 26, scaled(STONE, 0.7), 0.24);
  } },
  collapse: { seconds: 3.4, draw(o, sr, r) {
    for (let i = 0; i < 7; i++) {
      const at = i === 0 ? 0 : between(r, 0.1, 1.5);
      strike(o, sr, at, scaled(LOG, between(r, 0.5, 1.1), 1.5), between(r, 0.002, 0.005), between(r, 0.7, 1.4));
      strike(o, sr, at + 0.01, scaled(WOOD, between(r, 0.6, 1.2)), 0.001, 0.5);
    }
    puff(o, sr, r, { attack: 0.25, fall: 2.6, kind: 'brown', low: 420, gain: 2 });
    puff(o, sr, r, { attack: 0.3, fall: 2, low: 1500, high: 200, gain: 0.5 });
    rubble(o, sr, r, 0.2, 3.1, 50, scaled(WOOD, 0.9), 0.3);
    rubble(o, sr, r, 0.3, 3.1, 30, scaled(STONE, 0.6), 0.2);
  } },
  /** Many throats at once: a raid beaten off. */
  cheer: { seconds: 3.6, draw(o, sr, r) {
    const V: readonly (readonly Vowel[])[] = [['ah'], ['oo', 'ah'], ['eh', 'ah'], ['oh']];
    for (let i = 0; i < 34; i++) for (let k = 0; k < 2; k++)
      voice(o, sr, r, between(r, 0, 0.35) + k * between(r, 1.2, 1.6), between(r, 125, 235), between(r, 0.9, 1.6), { effort: between(r, 0.6, 1), vowels: V[Math.floor(r() * V.length)]!, rise: between(r, 0.05, 0.3), gain: between(r, 0.3, 1) });
    filter(o, sr, 'low', 2600);
    shape(o, sr, (t) => Math.min(1, (3.6 - t) / 1.4));
    valley(o, sr, 0.15, 1.2);
  } },
  /** The band's shout as it attacks. */
  charge: { seconds: 3.4, draw(o, sr, r) {
    for (let i = 0; i < 30; i++) voice(o, sr, r, between(r, 0, 0.4), between(r, 95, 170), between(r, 1.6, 2.6), { effort: between(r, 0.8, 1), vowels: [['ah'], ['uh', 'ah'], ['oh', 'ah']][i % 3] as Vowel[], rise: between(r, 0.1, 0.35), gain: between(r, 0.3, 1) });
    filter(o, sr, 'low', 2300);
    shape(o, sr, (t) => Math.min(1, (3.4 - t) / 1.2));
    valley(o, sr, 0.15, 1.2);
  } },
  // ---- Building and town ----
  hammer: { seconds: 0.25, draw(o, sr, r) {
    strike(o, sr, 0, scaled(WOOD, between(r, 1, 1.5)), 0.0012, 1);
    puff(o, sr, r, { fall: 0.03, low: 2600, gain: 0.8 });
  } },
  axe: { seconds: 0.4, draw(o, sr, r) {
    strike(o, sr, 0, scaled(LOG, between(r, 1.2, 1.5)), 0.0014, 1);
    strike(o, sr, 0.002, scaled(WOOD, between(r, 1.1, 1.35)), 0.001, 0.45);
    puff(o, sr, r, { fall: 0.06, low: 2400, high: 350, gain: 0.9 });
  } },
  pick: { seconds: 0.35, draw(o, sr, r) {
    strike(o, sr, 0, scaled(STONE, between(r, 0.8, 1.05)), 0.0008, 0.9);
    strike(o, sr, 0, scaled(BLADE, 0.95, 0.35), 0.0012, 0.16);
    thud(o, sr, r, 0, 150, 0.4);
    rubble(o, sr, r, 0.05, 0.3, 5, STONE, 0.13);
  } },
  anvil: { seconds: 0.8, draw(o, sr, r) {
    strike(o, sr, 0, scaled(ANVIL, between(r, 0.97, 1.03)), 0.0013, 0.8);
    thud(o, sr, r, 0, 170, 0.5);
  } },
  /** Something set down on the land: a building begun. */
  place: { seconds: 0.5, draw(o, sr, r) {
    thud(o, sr, r, 0, 85, 1);
    strike(o, sr, 0.004, scaled(WOOD, between(r, 0.7, 0.9)), 0.002, 0.6);
    strike(o, sr, between(r, 0.1, 0.15), scaled(WOOD, between(r, 0.9, 1.1)), 0.002, 0.3);
  } },
  placeStone: { seconds: 0.5, draw(o, sr, r) {
    thud(o, sr, r, 0, 80, 1);
    strike(o, sr, 0.003, scaled(STONE, 0.6), 0.0018, 0.6);
    puff(o, sr, r, { at: 0.02, attack: 0.04, fall: 0.15, band: 900, q: 0.8, gain: 0.4 });
  } },
  knockDown: { seconds: 1, draw(o, sr, r) {
    for (let i = 0; i < 4; i++) strike(o, sr, i * between(r, 0.08, 0.16), scaled(LOG, between(r, 0.9, 1.4)), 0.002, 1 - i * 0.18);
    rubble(o, sr, r, 0.15, 0.9, 12, WOOD, 0.25);
  } },
  /** Good news: a slow strum across a lute's low strings. */
  strum: { seconds: 2.6, draw(o, sr, r) {
    [98, 146.8, 196, 246.9, 293.7].forEach((f, i) => { for (const d of [0.9993, 1.0007]) pluck(o, sr, r, i * 0.045, f * d, 0.6, 2.4, 0.5); });
  } },
  /** Bad news: a muffled drum. */
  low: { seconds: 1.1, draw(o, sr, r) {
    drum(o, sr, r, 0, 68, 0.6, 0.5);
    drum(o, sr, r, 0.34, 62, 0.45, 0.5);
  } },
  no: { seconds: 0.3, draw(o, sr) {
    strike(o, sr, 0, scaled(WOOD, 0.85, 0.7), 0.004, 1);
    strike(o, sr, 0.1, scaled(WOOD, 0.75, 0.7), 0.004, 0.8);
  } },
  click: { seconds: 0.12, draw(o, sr, r) {
    strike(o, sr, 0, scaled(WOOD, between(r, 1.7, 1.9), 0.5), 0.0022, 1);
  } },
  page: { seconds: 0.5, draw(o, sr, r) {
    for (const [at, g] of [[0, 1], [0.13, 0.7]] as const) puff(o, sr, r, { at, attack: 0.05, fall: 0.17, band: (t) => 1100 + 2200 * t, q: 0.7, gain: g });
  } },
  coins: { seconds: 0.6, draw(o, sr, r) {
    for (let i = 0; i < 7; i++) strike(o, sr, i * 0.05 + r() * 0.03, scaled([[980, 0.05, 0.8], [1540, 0.05, 1], [2390, 0.03, 0.5]], between(r, 0.85, 1.15)), 0.0007, between(r, 0.3, 0.8));
    thud(o, sr, r, 0.04, 160, 0.5);
  } },
  bell: { seconds: 5, draw(o, sr, r) {
    ring(o, sr, 0, bellOf(262, 4.6), 0.003, 0.7);
    puff(o, sr, r, { fall: 0.03, low: 1200, gain: 0.1 });
  } },
  /** Fire: the same bell rung fast. */
  alarm: { seconds: 5, draw(o, sr, r) {
    for (let i = 0; i < 7; i++) ring(o, sr, i * 0.42 + r() * 0.03, bellOf(330, 1.9), 0.002, i % 2 ? 0.55 : 0.75);
  } },
  hoof: { seconds: 0.2, draw(o, sr, r) {
    thud(o, sr, r, 0, between(r, 105, 135), 1);
    puff(o, sr, r, { fall: 0.04, band: between(r, 500, 800), gain: 0.5 });
  } },
  step: { seconds: 0.28, draw(o, sr, r) { step(o, sr, r, 0.7, 0.4, 1500); } },
  stepStone: { seconds: 0.25, draw(o, sr, r) {
    step(o, sr, r, 0.5, 0.4, 2300);
    strike(o, sr, 0.008, scaled(WOOD, between(r, 1.1, 1.4), 0.5), 0.002, 0.5);
  } },
  stepSnow: { seconds: 0.35, draw(o, sr, r) {
    // Grains giving way under the foot.
    for (let i = 0; i < 45; i++) puff(o, sr, r, { at: r() ** 1.2 * 0.22, fall: 0.014, band: between(r, 700, 2200), q: 1.2, gain: between(r, 0.2, 0.7) });
    thud(o, sr, r, 0.02, 80, 0.4);
  } },
  // ---- The land ----
  thunder: { seconds: 7, draw(o, sr, r) {
    const b = noise(sr, 7, r, 'brown');
    const at = [0, 0.35 + r(), 1.6 + r(), 2.8 + r()], big = [1, 0.7, 0.75, 0.45];
    shape(b, sr, (t) => at.reduce((s, a, i) => s + (t < a ? 0 : big[i]! * hit(0.06 + i * 0.12, 3.6)(t - a)), 0));
    filter(b, sr, 'low', (t) => 90 + 900 * Math.exp(-t * 1.4));
    add(o, b, sr, 0, 3);
    puff(o, sr, r, { fall: 0.45, low: (t) => 3000 * Math.exp(-t * 6) + 200, gain: 1.2 });
  } },
  /** A wood pigeon: coo COO coo, coo-coo. */
  pigeon: { seconds: 3.4, draw(o, sr, r) {
    const f = between(r, 400, 440);
    for (const [at, len, p, v] of [[0.05, 0.28, 0.97, 0.6], [0.42, 0.62, 1.05, 1], [1.16, 0.5, 1, 0.85], [1.82, 0.26, 1.03, 0.7], [2.2, 0.42, 0.97, 0.7]] as const) {
      const n = noise(sr, len, r, 'pink');
      filter(filter(n, sr, 'band', (t) => f * p * (1 + 0.035 * Math.sin((Math.PI * t) / len)), 34), sr, 'band', f * p, 6);
      shape(n, sr, (t) => swell(0.09, len - 0.2, 0.11)(t) * (0.8 + 0.2 * Math.sin(t * 150)));
      add(o, n, sr, at, v * 5);
    }
    valley(o, sr, 0.4, 1.2);
  } },
  cuckoo: { seconds: 5.4, draw(o, sr, r) {
    const f = between(r, 545, 580);
    for (let k = 0; k < 3; k++) for (const [at, len, p] of [[0, 0.17, 1.2], [0.36, 0.3, 1]] as const) {
      const n = noise(sr, len, r, 'pink');
      filter(filter(n, sr, 'band', (t) => f * p * (1 - 0.04 * (t / len)), 45), sr, 'band', f * p, 8);
      shape(n, sr, swell(0.04, len - 0.12, 0.08));
      add(o, n, sr, 0.05 + k * 1.32 + at, 6);
    }
    valley(o, sr, 0.5, 1.4);
  } },
  owl: { seconds: 4.6, draw(o, sr, r) {
    const f = between(r, 330, 375);
    for (const [at, len, shake] of [[0.05, 0.75, 0], [2, 0.16, 0], [2.45, 1.4, 1]] as const) {
      const n = noise(sr, len, r, 'pink');
      filter(filter(n, sr, 'band', (t) => f * (1 + 0.05 * Math.sin((Math.PI * t) / len)), 36), sr, 'band', f, 6);
      shape(n, sr, (t) => swell(0.07, len - 0.22, 0.15)(t) * (shake ? 0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 11) * Math.max(0, 1 - t) : 1));
      add(o, n, sr, at, 5);
    }
    valley(o, sr, 0.6, 1.8);
  } },
  /** Rooks: hoarse and low, from a way off. */
  crow: { seconds: 2.6, draw(o, sr, r) {
    const count = 2 + Math.floor(r() * 2), f = between(r, 210, 260);
    for (let k = 0; k < count; k++) voice(o, sr, r, k * between(r, 0.5, 0.65), f * between(r, 0.95, 1.05), between(r, 0.26, 0.36), { effort: 2.4, vowels: ['ah', 'eh'], rise: 0.15 });
    filter(o, sr, 'low', 1900);
    valley(o, sr, 0.35, 1.3);
  } },
  frog: { seconds: 1.4, draw(o, sr, r) {
    const f = between(r, 380, 560), n = 3 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) for (let i = 0; i < 6; i++) ring(o, sr, k * 0.26 + i * 0.017, [[f, 0.03, 1], [f * 2.1, 0.02, 0.4]], 0.0015, 0.3 + 0.1 * i);
  } },
} satisfies Record<string, Recipe>;

export type ShotId = keyof typeof SHOTS;
export const SHOT_IDS = Object.keys(SHOTS) as ShotId[];

/** One take of a one-shot, its ends quiet and its rumble below hearing taken out. */
export function drawShot(id: ShotId, sr: number, take: number): Buf {
  const { seconds, draw } = SHOTS[id] as Recipe;
  const o = silence(sr, seconds);
  draw(o, sr, rng(1000 * (SHOT_IDS.indexOf(id) + 1) + take), take);
  filter(o, sr, 'high', 52);
  const end = Math.min(0.25, seconds * 0.2);
  return shape(o, sr, (t) => Math.min(1, t / 0.0015, Math.max(0, seconds - t) / end));
}
