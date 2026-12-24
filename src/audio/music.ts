// M12: the music (owner: "Quiet lute and drums", changing with season and danger; "heraldry music on the main
// menu"). Every tune is our own. A piece is a melody and its chords; `lute` sets it for one player's fingers,
// a little differently on each playing (`seed`).

import { add, between, blow, fold, hall, hz, peak, pluck, rng, silence, type Buf, type Rng } from './dsp.ts';
import { drum } from './shots.ts';

export type PieceId = 'menu' | 'spring' | 'summer' | 'autumn' | 'winter' | 'danger';
export const PIECE_IDS: readonly PieceId[] = ['menu', 'spring', 'summer', 'autumn', 'winter', 'danger'];

const LETTER: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** 'f#4' as a MIDI note. */
export function midi(name: string): number {
  const m = /^([a-g])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`Not a note: ${name}`);
  return 12 * (Number(m[3]) + 1) + LETTER[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export interface Note { t: number; len: number; m: number }
/** "d4:1 g4:.5 | r:2": notes and their beats; every bar must be full. */
export function tune(text: string, beats: number): Note[] {
  const out: Note[] = [];
  text.split('|').forEach((bar, b) => {
    let t = 0;
    for (const w of bar.trim().split(/\s+/)) {
      const [n, l] = w.split(':');
      if (n !== 'r') out.push({ t: b * beats + t, len: Number(l), m: midi(n!) });
      t += Number(l);
    }
    if (Math.abs(t - beats) > 1e-6) throw new Error(`Bar ${b + 1} has ${t} beats: ${bar}`);
  });
  return out;
}
/** A chord's notes above its root: 'Am', 'G', 'D5' (no third). */
const chord = (name: string): { root: number; tones: number[] } => {
  const m = /^([A-G][#b]?)(m|5)?$/.exec(name)!;
  const root = midi(`${m[1]!.toLowerCase()}2`);
  return { root: root < 40 ? root + 12 : root, tones: m[2] === '5' ? [0, 7] : m[2] === 'm' ? [0, 3, 7] : [0, 4, 7] };
};

interface Part { melody: string; chords: string }
interface Piece { bpm: number; beats: number; parts: Record<string, Part>; form: string; vel: number; busy: number; drum: number; low?: number }

const PIECES: Record<Exclude<PieceId, 'menu' | 'danger'>, Piece> = {
  spring: {
    bpm: 100, beats: 3, form: 'ABA', vel: 0.55, busy: 0.75, drum: 0,
    parts: {
      A: { melody: 'd4:1 g4:1 a4:1 | b4:2 a4:1 | g4:1 e4:1 g4:1 | d4:3 | e4:1 g4:1 a4:1 | b4:1 d5:1 b4:1 | a4:2 g4:.5 f#4:.5 | g4:3', chords: 'G G C G C G D G' },
      B: { melody: 'b4:1 d5:1 b4:1 | c5:2 a4:1 | b4:1 g4:1 e4:1 | f#4:2 d4:1 | g4:1 a4:1 b4:1 | a4:1 f4:1 d4:1 | g4:1.5 a4:.5 f#4:1 | g4:3', chords: 'G Am Em D G Dm D G' },
    },
  },
  summer: {
    bpm: 106, beats: 4, form: 'ABA', vel: 0.62, busy: 0.7, drum: 0.42,
    parts: {
      A: { melody: 'd4:1 f#4:.5 g4:.5 a4:1 a4:1 | b4:.5 a4:.5 g4:.5 f#4:.5 e4:1 g4:1 | f#4:1 a4:1 d5:1 a4:1 | g4:1 e4:1 e4:2 | d4:1 f#4:.5 g4:.5 a4:1 d5:1 | c5:1 b4:.5 a4:.5 g4:1 b4:1 | a4:1 f#4:1 e4:1.5 f#4:.5 | d4:3 r:1', chords: 'D Em D C D G D D' },
      B: { melody: 'a4:1 a4:.5 b4:.5 c5:1 b4:1 | a4:1 g4:1 e4:2 | g4:1 g4:.5 a4:.5 b4:1 a4:1 | g4:1 f#4:1 d4:2 | a4:1 d5:1 c5:1 a4:1 | b4:1 g4:1 a4:1 f#4:1 | g4:1 e4:1 f#4:.5 e4:.5 c4:1 | d4:4', chords: 'Am Em G D D5 G C D' },
    },
  },
  autumn: {
    bpm: 82, beats: 3, form: 'ABA', vel: 0.5, busy: 0.6, drum: 0,
    parts: {
      A: { melody: 'a4:1.5 b4:.5 c5:1 | b4:1 g4:2 | a4:1 e4:1 d4:1 | e4:3 | c4:1 d4:1 e4:1 | g4:1.5 f4:.5 e4:1 | d4:1 b3:1 c4:.5 b3:.5 | a3:3', chords: 'Am G Dm Am C C G Am' },
      B: { melody: 'e4:1 a4:1 b4:1 | c5:2 b4:1 | d5:1 c5:1 a4:1 | b4:3 | a4:1 g4:1 e4:1 | f4:1 a4:1 c5:1 | b4:1 g4:1 e4:1 | a4:3', chords: 'Am Am Dm G C F Em Am' },
    },
  },
  winter: {
    bpm: 60, beats: 4, form: 'AB', vel: 0.42, busy: 0.4, drum: 0.2,
    parts: {
      A: { melody: 'd4:2 a4:2 | g4:1 f4:1 e4:2 | f4:2 d4:1 c4:1 | d4:4 | f4:2 a4:2 | c5:1.5 bb4:.5 a4:2 | g4:1 e4:1 f4:1 e4:1 | d4:4', chords: 'Dm C Bb Dm F F C Dm' },
      B: { melody: 'a4:3 g4:1 | f4:2 g4:2 | bb4:2 a4:1 g4:1 | a4:4 | f4:1.5 e4:.5 d4:2 | c4:2 e4:2 | d4:1 c4:1 a3:2 | d4:4', chords: 'Dm Bb Gm Dm Bb C Am Dm' },
    },
  },
};

interface Stage { sr: number; r: Rng; dry: [Buf, Buf]; wet: Buf }
const stage = (sr: number, seconds: number, seed: number): Stage => ({ sr, r: rng(seed), dry: [silence(sr, seconds), silence(sr, seconds)], wet: silence(sr, seconds) });
/** Plays something into the room at a place from left (-1) to right (1). */
function at(s: Stage, pan: number, send: number, t: number, seconds: number, play: (o: Buf) => void): void {
  const o = silence(s.sr, seconds);
  play(o);
  const a = ((pan + 1) * Math.PI) / 4;
  add(s.dry[0], o, s.sr, t, Math.cos(a));
  add(s.dry[1], o, s.sr, t, Math.sin(a));
  add(s.wet, o, s.sr, t, send);
}
/** One course of a lute: two gut strings a hair apart; in the bass the second is an octave up. */
function string(s: Stage, t: number, m: number, vel: number, len: number, pan = 0): void {
  const f = hz(m), r = s.r;
  const ring = Math.min(len, 3.4 * (196 / f) ** 0.45);
  const when = Math.max(0, t + between(r, -0.007, 0.007));
  at(s, pan + (m - 60) * 0.008, 0.3, when, ring + 0.05, (o) => {
    pluck(o, s.sr, r, 0, f * 2 ** (between(r, -2.5, 0) / 1200), vel, ring, 0.6);
    pluck(o, s.sr, r, between(r, 0.002, 0.007), (m < 50 ? f * 2 : f) * 2 ** (between(r, 0, 2.5) / 1200), vel * 0.8, ring * 0.9, m < 50 ? 0.18 : 0.4);
    // The wooden body under the strings.
    const body = o.slice();
    for (const [fb, q, g] of [[118, 5, 0.5], [235, 6, 0.4], [420, 5, 0.25]] as const) add(o, bandOf(body, s.sr, fb, q), s.sr, 0, g);
  });
}
function bandOf(b: Buf, sr: number, f: number, q: number): Buf {
  const out = b.slice(), g = Math.tan((Math.PI * f) / sr), k = 1 / q, h = 1 / (1 + g * (g + k));
  let s1 = 0, s2 = 0;
  for (let i = 0; i < out.length; i++) {
    const v1 = h * (s1 + g * (out[i]! - s2)), v2 = s2 + g * v1;
    s1 = 2 * v1 - s1;
    s2 = 2 * v2 - s2;
    out[i] = v1 * k;
  }
  return out;
}

/** Sets a melody over its chords for the lute: thumb on the bass, fingers between the tune's notes. */
function lute(s: Stage, part: Part, beats: number, spb: number, t0: number, vel: number, busy: number, last: boolean): void {
  const r = s.r, notes = tune(part.melody, beats), chords = part.chords.trim().split(/\s+/);
  if (chords.length !== part.melody.split('|').length) throw new Error('A chord for every bar');
  const end = chords.length * beats;
  // The player leans on the beat and slows into the last bar.
  const time = (b: number): number => t0 + spb * (b + (last && b > end - beats ? ((b - end + beats) ** 2 / beats) * 0.22 : 0));
  for (const n of notes) string(s, time(n.t), n.m, vel * between(r, 0.92, 1.08) * (n.t % beats === 0 ? 1.08 : 1), n.len * spb + 1.4, 0.05);
  chords.forEach((name, b) => {
    const c = chord(name), t = b * beats;
    string(s, time(t), c.root, vel * 0.85, beats * spb + 0.6, -0.1);
    const inner = c.tones.flatMap((k) => [c.root + 12 + k, c.root + 24 + k]).filter((m) => m >= 50 && m <= 64);
    let k = Math.floor(r() * inner.length);
    if (last && b === chords.length - 1) return inner.slice(0, 3).forEach((m, i) => string(s, time(t) + 0.07 * (i + 1), m, vel * 0.6, 3));
    for (let x = 0.5; x < beats; x += 0.5) {
      const tuned = notes.some((n) => Math.abs(n.t - t - x) < 0.01);
      if (beats === 4 && x === 2) string(s, time(t + x), c.root + 7, vel * 0.65, 2 * spb + 0.3, -0.1);
      else if (r() < busy * (tuned ? 0.3 : x % 1 === 0 ? 1 : 0.7)) {
        k = (k + (r() < 0.7 ? 1 : 2)) % inner.length;
        string(s, time(t + x), inner[k]!, vel * between(r, 0.42, 0.55), 1.3, 0);
      }
    }
  });
}
/** A hand drum, low and soft. */
const tap = (s: Stage, t: number, f: number, vel: number, pan = 0.25): void => at(s, pan, 0.35, t, 0.8, (o) => drum(o, s.sr, s.r, 0, f, vel, 0.45));
const horn = (s: Stage, t: number, m: number, len: number, vel: number, pan: number, gain = 1): void => {
  for (const d of [-1, 1]) at(s, pan + d * 0.12, 0.6, t + between(s.r, 0, 0.018), len + 0.4, (o) => blow(o, s.sr, s.r, 0, hz(m) * 2 ** ((d * 3.5) / 1200), len, vel, { gain: gain * 0.6, attack: 0.055, scoop: 45, tail: 0.22 }));
};

function finish(s: Stage, dies: number, wet: number): [Buf, Buf] {
  const [L, R] = hall(s.wet, s.sr, { size: 1.15, dies, dull: 2100 });
  add(s.dry[0], L, s.sr, 0, wet);
  add(s.dry[1], R, s.sr, 0, wet);
  return s.dry;
}

function quiet(p: Piece, sr: number, seed: number): [Buf, Buf] {
  const spb = 60 / p.bpm;
  const forms = [...p.form], bars = 8, lead = 0.3;
  const s = stage(sr, lead + forms.length * bars * p.beats * spb + 5, seed);
  forms.forEach((f, i) => {
    const t0 = lead + i * bars * p.beats * spb;
    lute(s, p.parts[f]!, p.beats, spb, t0, p.vel * (f === 'B' ? 1.05 : 1), p.busy, i === forms.length - 1);
    if (!p.drum || (i === 0 && p.busy > 0.5)) return; // the drum joins after the first time through
    for (let b = 0; b < bars * p.beats; b++) {
      if (i === forms.length - 1 && b >= (bars - 1) * p.beats) break;
      const beat = b % p.beats, t = t0 + b * spb;
      if (p.busy < 0.5) { if (beat === 0) tap(s, t, 70, p.drum); continue; }
      if (beat === 0 || beat === 2) tap(s, t, 88, p.drum * (beat ? 0.75 : 1));
      if (beat === 1 || beat === 3) tap(s, t + spb / 2, 124, p.drum * between(s.r, 0.45, 0.65));
      if (beat === 3 && s.r() < 0.5) tap(s, t, 124, p.drum * 0.5);
    }
  });
  return finish(s, 1.5, 0.55);
}

/** Raiders at the walls: a war drum, a low lute going round, and far horns. Loops. */
function danger(sr: number, seed: number): [Buf, Buf] {
  const spb = 60 / 102, bars = 16, len = bars * 4 * spb, over = 3;
  const s = stage(sr, len + over, seed);
  const bass = ['d3', 'd3', 'f3', 'e3', 'd3', 'd3', 'c3', 'e3'].map(midi);
  const roots = ['d3', 'd3', 'bb2', 'c3', 'd3', 'd3', 'bb2', 'a2'].map(midi);
  for (let b = 0; b < bars; b++) {
    const t = b * 4 * spb, up = roots[b % 8]! - 50;
    for (const [x, f, v] of [[0, 56, 1], [0.75, 82, 0.4], [1.5, 82, 0.6], [2, 56, 0.85], [3, 82, 0.6], [3.5, 82, 0.5]] as const) tap(s, t + x * spb, f, v, f < 60 ? 0 : 0.3);
    if (b % 4 === 3) for (const [x, v] of [[2.5, 0.5], [2.75, 0.55], [3.25, 0.65], [3.75, 0.75]] as const) tap(s, t + x * spb, 104, v, -0.3);
    bass.forEach((m, i) => string(s, t + i * 0.5 * spb, m + up, i % 4 ? 0.42 : 0.6, 0.9, -0.15));
    if (b % 2 === 0) string(s, t, roots[b % 8]! - 12, 0.6, 3, -0.2);
  }
  for (const [b, m, l] of [[4, 'd3', 2.5], [4.75, 'a3', 4], [6, 'g3', 3], [6.75, 'e3', 4], [12, 'd3', 2.5], [12.75, 'a3', 3], [13.5, 'bb3', 4], [14.75, 'a3', 4]] as const) horn(s, b * 4 * spb, midi(m), l * spb, 0.5, b < 10 ? -0.35 : 0.35, 0.5);
  const [L, R] = finish(s, 1.8, 0.5);
  return [fold(L, sr, len), fold(R, sr, len)];
}

/** The title: a herald's fanfare for horns and drums, a verse for the lute, and the fanfare again. */
const FANFARE = 'd4:1.5 d4:.5 d4:1 a3:1 | d4:1 f#4:1 a4:2 | g4:1.5 f#4:.5 e4:1 d4:1 | e4:3 a3:1 | d4:1.5 d4:.5 d4:1 f#4:1 | a4:1.5 g4:.5 f#4:1 d4:1 | e4:1 g4:1 f#4:1 e4:1 | d4:4';
const FAN_CHORDS = 'D D G A D D A D'.split(' ');
const VERSE: Part = { melody: 'a4:2 b4:1 a4:1 | g4:2 f#4:2 | e4:1 f#4:1 g4:1 e4:1 | f#4:4 | b4:2 a4:1 g4:1 | f#4:2 d4:2 | g4:1 f#4:1 e4:1 c4:1 | d4:4', chords: 'D Em A D G D C D' };
function menu(sr: number, seed: number): [Buf, Buf] {
  const spb = 60 / 88, bar = 4 * spb;
  const s = stage(sr, 26 * bar + 5, seed);
  const beatDrums = (t: number, full: boolean): void => {
    for (const [x, f, v] of [[0, 58, 0.95], [1.5, 96, 0.45], [2, 58, 0.7], [3, 96, 0.55], [3.5, 96, 0.4]] as const) if (full || f < 60) tap(s, t + x * spb, f, v, f < 60 ? 0 : 0.35);
  };
  for (let b = 0; b < 2; b++) beatDrums(b * bar, true);
  for (let i = 0; i < 8; i++) tap(s, bar + (2 + i * 0.25) * spb, 104, 0.25 + i * 0.06, -0.3);
  for (const [from, vel] of [[2, 0.66], [18, 0.74]] as const) {
    for (const n of tune(FANFARE, 4)) {
      const c = chord(FAN_CHORDS[Math.floor(n.t / 4)]!), t = (from * 4 + n.t) * spb, len = n.len * spb * (n.len >= 2 ? 0.94 : 0.86);
      horn(s, t, n.m, len, vel, -0.3);
      // The second horn takes the chord's note a third or more below.
      let m = n.m - 3;
      while (!c.tones.includes((((m - c.root) % 12) + 12) % 12)) m--;
      horn(s, t, m, len, vel * 0.85, 0.3, 0.75);
    }
    FAN_CHORDS.forEach((name, b) => {
      const m = chord(name).root, t = (from + b) * bar;
      for (const x of b % 4 === 3 ? [0] : [0, 2]) horn(s, t + x * spb, m, (b % 4 === 3 ? 3.5 : 1.8) * spb, vel * 0.8, 0, 0.8);
      beatDrums(t, from > 2 || b % 2 === 1);
    });
  }
  lute(s, VERSE, 4, spb, 10 * bar, 0.7, 0.75, false);
  for (let b = 0; b < 8; b++) {
    beatDrums((10 + b) * bar, false);
    if (b >= 4) horn(s, (10 + b) * bar, chord(VERSE.chords.split(' ')[b]!).root + 12, 3.6 * spb, 0.34, 0.3, 0.6); // a held note under the verse's second half
  }
  return finish(s, 2.2, 0.6);
}

/** A piece, left and right, its peak at 0.9 (bank.ts sets how loud it plays). */
export function drawPiece(id: PieceId, sr: number, seed: number): [Buf, Buf] {
  const lr = id === 'menu' ? menu(sr, seed) : id === 'danger' ? danger(sr, seed) : quiet(PIECES[id], sr, seed);
  const k = 0.9 / Math.max(peak(lr[0]), peak(lr[1]));
  for (const b of lr) for (let i = 0; i < b.length; i++) b[i]! *= k;
  return lr;
}
