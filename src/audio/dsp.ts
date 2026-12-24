// M12: the sound workshop. Every sound is worked out as plain numbers here, from things that vibrate (a
// plucked string, a struck plank or blade, a column of air in a horn) and shaped noise, not from bare
// oscillators: those are what sounds "synthy". No WebAudio and no DOM, so tools and tests render the same
// samples the game plays.

export type Buf = Float32Array;
export type Rng = () => number;

/** A small seeded random (mulberry32): 0 <= r() < 1. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (r: Rng, a: number, b: number): number => a + (b - a) * r();
export const db = (d: number): number => 10 ** (d / 20);
export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
export const silence = (sr: number, seconds: number): Buf => new Float32Array(Math.ceil(sr * seconds));

/** Adds `src` into `dst` from `at` seconds. */
export function add(dst: Buf, src: Buf, sr: number, at = 0, gain = 1): void {
  const from = Math.round(at * sr);
  const n = Math.min(src.length, dst.length - from);
  for (let i = Math.max(0, -from); i < n; i++) dst[from + i]! += src[i]! * gain;
}
/** Multiplies by a level that changes with time (s). */
export function shape(b: Buf, sr: number, level: (t: number) => number): Buf {
  for (let i = 0; i < b.length; i++) b[i]! *= level(i / sr);
  return b;
}
/** Up in `attack` s, then falling to a thousandth in `fall` s. */
export const hit = (attack: number, fall: number) => (t: number): number => (t < attack ? t / attack : 10 ** ((-3 * (t - attack)) / fall));
/** Up, held, and down again. */
export const swell = (up: number, hold: number, down: number) => (t: number): number => {
  const k = t < up ? t / up : t < up + hold ? 1 : Math.max(0, 1 - (t - up - hold) / down);
  return k * k * (3 - 2 * k);
};

/** White noise, or softer in the highs: pink, or brown (a rumble). */
export function noise(sr: number, seconds: number, r: Rng, kind: 'white' | 'pink' | 'brown' = 'white'): Buf {
  const b = silence(sr, seconds);
  let p0 = 0, p1 = 0, p2 = 0, br = 0;
  for (let i = 0; i < b.length; i++) {
    const w = r() * 2 - 1;
    if (kind === 'white') b[i] = w * 0.6;
    else if (kind === 'pink') {
      p0 = 0.99765 * p0 + w * 0.099046;
      p1 = 0.963 * p1 + w * 0.2965164;
      p2 = 0.57 * p2 + w * 1.0526913;
      b[i] = (p0 + p1 + p2 + w * 0.1848) * 0.25;
    } else b[i] = (br = br * 0.992 + w * 0.1) * 1.1;
  }
  return b;
}

/** A state-variable filter, in place; the frequency (Hz) may move with time. */
export function filter(b: Buf, sr: number, kind: 'low' | 'high' | 'band', freq: number | ((t: number) => number), q = 0.7): Buf {
  let s1 = 0, s2 = 0, g = 0, h = 0;
  const k = 1 / q;
  const set = (f: number): void => {
    g = Math.tan((Math.PI * Math.min(f, sr * 0.45)) / sr);
    h = 1 / (1 + g * (g + k));
  };
  if (typeof freq === 'number') set(freq);
  for (let i = 0; i < b.length; i++) {
    if (typeof freq !== 'number' && i % 32 === 0) set(freq(i / sr));
    const x = b[i]!;
    const v1 = h * (s1 + g * (x - s2));
    const v2 = s2 + g * v1;
    s1 = 2 * v1 - s1;
    s2 = 2 * v2 - s2;
    b[i] = kind === 'low' ? v2 : kind === 'band' ? v1 * k : x - k * v1 - v2;
  }
  return b;
}

/** A slow wander between 0 and 1, `every` s a step, smooth, and the same at both ends of `seconds`. */
export function drift(r: Rng, seconds: number, every: number): (t: number) => number {
  const n = Math.max(2, Math.round(seconds / every));
  const p = Array.from({ length: n }, () => r());
  return (t) => {
    const x = (((t / seconds) % 1) + 1) % 1 * n;
    const i = Math.floor(x), f = x - i;
    return p[i % n]! + (p[(i + 1) % n]! - p[i % n]!) * f * f * (3 - 2 * f);
  };
}

/** A way something rings: pitch (Hz), how long it takes to die (s), how strongly. */
export type Mode = readonly [f: number, dies: number, g: number];
/**
 * Something struck: its modes set ringing by one push `contact` s long. A longer push is a softer mallet and
 * leaves the high modes still, as real things do; `glide`: how much sharper a drumskin starts.
 */
export function strike(out: Buf, sr: number, at: number, modes: readonly Mode[], contact: number, gain = 1, glide = 0): void {
  const from = Math.round(at * sr);
  const push = Math.max(2, Math.round(contact * sr));
  let area = 0;
  for (let i = 0; i < push; i++) area += Math.sin((Math.PI * (i + 0.5)) / push);
  for (const [f, dies, g] of modes) {
    if (f > sr * 0.42) continue;
    const n = Math.min(out.length - from, Math.ceil(dies * sr) + push);
    const rr = 10 ** (-3 / (dies * sr));
    let w = (2 * Math.PI * f) / sr;
    let c = 2 * rr * Math.cos(w);
    const k = (g * gain * Math.sin(w)) / area;
    let y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) {
      if (glide && i % 32 === 0) {
        w = (2 * Math.PI * f * (1 + glide * Math.exp(-i / sr / 0.035))) / sr;
        c = 2 * rr * Math.cos(w);
      }
      const y = c * y1 - rr * rr * y2 + (i < push ? Math.sin((Math.PI * (i + 0.5)) / push) * k : 0);
      y2 = y1;
      y1 = y;
      out[from + i]! += y;
    }
  }
}

/** A puff of filtered noise. */
export function puff(out: Buf, sr: number, r: Rng, o: { at?: number; attack?: number; fall: number; gain?: number; kind?: 'white' | 'pink' | 'brown'; low?: number | ((t: number) => number); high?: number; band?: number | ((t: number) => number); q?: number }): void {
  const b = noise(sr, (o.attack ?? 0.002) + o.fall, r, o.kind ?? 'pink');
  if (o.band) filter(b, sr, 'band', o.band, o.q ?? 1);
  if (o.low) filter(b, sr, 'low', o.low, 0.7);
  if (o.high) filter(b, sr, 'high', o.high, 0.7);
  shape(b, sr, hit(o.attack ?? 0.002, o.fall));
  add(out, b, sr, o.at ?? 0, o.gain ?? 1);
}

/** A gut string plucked with a fingertip (Karplus-Strong): `vel` 0 to 1, `ring` s for the note to die. */
export function pluck(out: Buf, sr: number, r: Rng, at: number, f: number, vel: number, ring: number, gain = 1): void {
  const damp = 0.5;
  const whole = sr / f - damp;
  let n = Math.floor(whole);
  let frac = whole - n;
  if (frac < 0.1) { frac += 1; n--; }
  const ap = (1 - frac) / (1 + frac);
  const line = new Float32Array(n);
  // The string pulled aside at one place and let go: its slope, rounded by the finger's width.
  const place = Math.max(2, Math.round(n * between(r, 0.2, 0.27)));
  for (let i = 0; i < n; i++) line[i] = (i < place ? 1 / place : -1 / (n - place)) * place + (r() - 0.5) * 0.1;
  const soft = Math.exp((-2 * Math.PI * (900 + 1700 * vel)) / sr);
  let lp = 0;
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < n; i++) line[i] = lp = line[i]! + (lp - line[i]!) * soft;
  const keep = 10 ** (-3 / (f * ring));
  const from = Math.round(at * sr);
  const len = Math.min(out.length - from, Math.ceil(ring * sr));
  let last = 0, x1 = 0, y1 = 0, j = 0;
  const g = gain * (0.35 + 0.65 * vel);
  for (let i = 0; i < len; i++) {
    const v = line[j]!;
    const avg = keep * (v * (1 - damp) + last * damp);
    last = v;
    const y = ap * avg + x1 - ap * y1;
    x1 = avg;
    y1 = y;
    line[j] = y;
    if (++j === n) j = 0;
    // The end of a note is let go over its last tenth, or it would click.
    out[from + i]! += v * g * Math.min(1, (len - i) / (len * 0.1));
  }
}

const TABLE = 1024, SHADES = 14;
const horns = new Map<string, Float32Array[]>();
/** One turn of a horn's wave at each strength of breath: soft is round, loud is brassy, as in a real horn. */
function hornWaves(f: number, bright: number, r: Rng): Float32Array[] {
  const key = `${Math.round(f)} ${bright}`;
  const had = horns.get(key);
  if (had) return had;
  const phase = Array.from({ length: 40 }, () => (r() - 0.5) * 1.6);
  const out = Array.from({ length: SHADES }, (_, s) => {
    const p = s / (SHADES - 1);
    const t = new Float32Array(TABLE);
    const fall = 1.5 - (1.5 - 0.42 / bright) * p ** 0.8;
    for (let h = 1; h <= 40 && f * h < 3600; h++) {
      const at = f * h;
      // The bell passes the middle best and lets little past 1.5 kHz.
      const bell = (0.45 + Math.exp(-(((at - 520) / 420) ** 2))) / (1 + (at / (1300 * bright)) ** 4);
      const a = Math.exp(-fall * (h - 1)) * bell;
      for (let i = 0; i < TABLE; i++) t[i]! += a * Math.sin((2 * Math.PI * h * i) / TABLE + phase[h - 1]!);
    }
    return t;
  });
  horns.set(key, out);
  return out;
}
/** A horn blown: breath `vel` 0 to 1, with the lip finding the note, a little unsteadiness and the air in it. */
export function blow(out: Buf, sr: number, r: Rng, at: number, f: number, seconds: number, vel: number, o: { gain?: number; bright?: number; attack?: number; scoop?: number; rough?: number; tail?: number; bend?: (t: number) => number } = {}): void {
  const { gain = 1, bright = 1, attack = 0.07, scoop = 60, rough = 0, tail = 0.16, bend } = o;
  const waves = hornWaves(f, bright, r);
  const total = seconds + tail;
  const n = Math.ceil(total * sr);
  const from = Math.round(at * sr);
  const wob = drift(r, total + 1, 0.09), slow = drift(r, total + 1, 0.4), shake = drift(r, total + 1, 0.014);
  const air = filter(noise(sr, total, r, 'pink'), sr, 'band', f * 2.6, 0.8);
  let ph = r(), inc = f / sr, level = 0;
  for (let i = 0; i < n && from + i < out.length; i++) {
    const t = i / sr;
    if (i % 16 === 0) {
      const cents = -scoop * Math.exp(-t / 0.045) + (wob(t) - 0.5) * 9 + (slow(t) - 0.5) * 8 + (shake(t) - 0.5) * 70 * rough + (bend?.(t) ?? 0) + Math.sin(t * 2 * Math.PI * 4.7) * 5 * Math.min(1, Math.max(0, t - 0.45) * 2);
      inc = (f * 2 ** (cents / 1200)) / sr;
      const up = 1 - Math.exp((-t / attack) * 2.2);
      const down = t > seconds ? Math.max(0, 1 - (t - seconds) / tail) : 1;
      level = up * down * (0.86 + 0.14 * slow(t + 0.3)) * (1 - rough * 0.5 * shake(t + 0.5));
    }
    ph += inc;
    if (ph >= 1) ph--;
    const s = Math.min(0.999, vel * level) * (SHADES - 1);
    const a = waves[Math.floor(s)]!, b = waves[Math.floor(s) + 1]!;
    const x = ph * TABLE, i0 = Math.floor(x), k = x - i0, i1 = (i0 + 1) % TABLE, m = s - Math.floor(s);
    const v = (a[i0]! + (a[i1]! - a[i0]!) * k) * (1 - m) + (b[i0]! + (b[i1]! - b[i0]!) * k) * m;
    out[from + i]! += (v * level + air[i]! * (0.05 * level + 0.25 * Math.exp(-t / 0.05)) * vel) * gain * vel;
  }
}

/** Vowels: the first three formants (Hz). */
export const VOWEL = { ah: [710, 1150, 2400], oh: [500, 880, 2350], oo: [340, 860, 2200], eh: [540, 1650, 2450], uh: [600, 1180, 2350] } as const;
export type Vowel = keyof typeof VOWEL;
/** One person's voice for `seconds`: a throat's pulses and breath through a mouth that moves between vowels. */
export function voice(out: Buf, sr: number, r: Rng, at: number, f: number, seconds: number, o: { gain?: number; effort?: number; vowels: readonly Vowel[]; syllable?: number; rise?: number }): void {
  const { gain = 1, effort = 0.3, vowels, syllable = 0, rise = 0 } = o;
  const n = Math.ceil(seconds * sr);
  const b = new Float32Array(n);
  const wob = drift(r, seconds + 1, 0.12);
  const mouth = drift(r, seconds + 1, syllable || 0.5);
  const beat = drift(r, seconds + 1, syllable ? syllable / 2 : 0.3);
  const open = Math.max(0.34, 0.62 - effort * 0.22);
  let ph = r(), was = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (f * (1 + (wob(t) - 0.5) * 0.2 + rise * Math.sin((Math.PI * t) / seconds))) / sr;
    if (ph >= 1) ph -= 1;
    const p = ph / open;
    const flow = p < 0.66 ? 0.5 - 0.5 * Math.cos((Math.PI * p) / 0.66) : p < 1 ? Math.cos((Math.PI / 2) * ((p - 0.66) / 0.34)) : 0;
    b[i] = (flow - was) * (sr / f) * 0.12 + (r() - 0.5) * (0.05 + effort * 0.16) * (0.3 + flow);
    was = flow;
  }
  const size = between(r, 0.92, 1.1);
  const vow = (t: number): readonly [number, number, number] => {
    const x = mouth(t) * (vowels.length - 1e-6);
    return VOWEL[vowels[Math.floor(x)]!] as readonly [number, number, number];
  };
  const smoothAt = (k: 0 | 1 | 2) => { let v = 0; return (t: number): number => { const to = vow(t)[k] * size; return (v = v ? v + (to - v) * 0.03 : to); }; };
  const whole = new Float32Array(n);
  for (const [k, g, q] of [[0, 1, 6], [1, 0.5 + effort * 0.3, 8], [2, 0.12 + effort * 0.12, 9]] as const) add(whole, filter(b.slice(), sr, 'band', smoothAt(k), q), sr, 0, g);
  const edge = Math.min(0.09, seconds / 3);
  shape(whole, sr, (t) => Math.min(1, t / edge, (seconds - t) / edge) * (syllable ? Math.max(0, beat(t) * 1.5 - 0.3) : 0.75 + 0.25 * beat(t)));
  add(out, whole, sr, at, gain);
}

/** An echo: eight crossing delays that lose their highs, as a hall or a valley does. Gives the wet sound, left and right. */
export function hall(b: Buf, sr: number, o: { size?: number; dies: number; dull?: number; wait?: number }): [Buf, Buf] {
  const { size = 1, dies, dull = 2600, wait = 0.012 } = o;
  const ms = [29.7, 37.1, 41.1, 43.7, 53.3, 61.9, 67.7, 79.1];
  const lines = ms.map((m) => new Float32Array(Math.max(8, Math.round((m * size * sr) / 1000))));
  const keep = lines.map((l) => 10 ** ((-3 * l.length) / sr / dies));
  const soft = Math.exp((-2 * Math.PI * dull) / sr);
  const at = lines.map(() => 0), lp = lines.map(() => 0), v = new Float64Array(8);
  const L = new Float32Array(b.length), R = new Float32Array(b.length);
  const pre = Math.round(wait * sr);
  for (let i = 0; i < b.length; i++) {
    const x = i >= pre ? b[i - pre]! : 0;
    let sum = 0;
    for (let k = 0; k < 8; k++) sum += v[k] = lp[k] = lines[k]![at[k]!]! + (lp[k]! - lines[k]![at[k]!]!) * soft;
    sum *= 0.25;
    for (let k = 0; k < 8; k++) {
      const l = lines[k]!;
      l[at[k]!] = x * (k & 1 ? -0.4 : 0.4) + (v[k]! - sum) * keep[k]!;
      if (++at[k]! >= l.length) at[k] = 0;
    }
    L[i] = v[0]! + v[2]! + v[4]! - v[6]!;
    R[i] = v[1]! + v[3]! - v[5]! + v[7]!;
  }
  return [L, R];
}

/** Makes an endless loop: `seconds` long, its end laid over what came before its start. */
export function fold(b: Buf, sr: number, seconds: number): Buf {
  const n = Math.round(seconds * sr), over = b.length - n;
  const out = b.slice(0, n);
  for (let i = 0; i < over; i++) {
    const k = i / over;
    out[i] = b[i]! * Math.sqrt(k) + b[n + i]! * Math.sqrt(1 - k);
  }
  return out;
}

/** As the ear weighs it (the A curve, which counts a rumble for little): a copy. */
export function heard(b: Buf, sr: number): Buf {
  const out = b.slice();
  for (const f of [20.6, 20.6, 107.7, 737.9]) {
    const a = Math.exp((-2 * Math.PI * f) / sr);
    let x1 = 0, y1 = 0;
    for (let i = 0; i < out.length; i++) {
      const x = out[i]!;
      y1 = a * (y1 + x - x1);
      x1 = x;
      out[i] = y1;
    }
  }
  return shape(out, sr, () => 1.259);
}
/** How loud (dB, as heard): the loudest eighth of a second, or the whole for something that goes on. */
export function loudness(b: Buf, sr: number, whole = false): number {
  const a = heard(b, sr);
  const w = whole ? a.length : Math.min(a.length, Math.round(sr / 8));
  let most = 0, sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i]! ** 2 - (i >= w ? a[i - w]! ** 2 : 0);
    if (i >= w - 1 && sum > most) most = sum;
  }
  return 10 * Math.log10(most / w + 1e-12);
}
export function peak(b: Buf): number {
  let m = 0;
  for (const v of b) m = Math.max(m, Math.abs(v));
  return m;
}
