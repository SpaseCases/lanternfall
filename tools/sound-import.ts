// M12: cuts the game's recorded sounds and music out of the CC0 packs (CREDITS.md) in reference/packs/audio/
// (not in git: too big; the pages to get them from are in CREDITS.md), into what the game ships:
//   public/sound/cuts.ogg      every recorded sound, one after another, at the loudness bank.ts gives it
//   src/data/soundCuts.ts      where each take starts in it and how long it is
//   public/sound/<piece>.ogg   the music, all at one loudness
//   node tools/sound-import.ts [--no-music]
// Run it again after changing a level in bank.ts's RECORDED or RECORDED_LOOP.

import fs from 'node:fs';
import { level, RECORDED, RECORDED_LOOP, TRACK_LEVEL, type RecordedId, type RecordedLoop } from '../src/audio/bank.ts';
import { add, between, db, filter, fold, loudness, peak, rng, shape, silence, type Buf, type Rng } from '../src/audio/dsp.ts';
import { decode, encode } from './audio-browser.ts';
import { measure } from './sound-check.ts';

const SR = 48000, P = 'reference/packs/audio/';
const W1 = 'medieval-sound-effects-weapon-impacts/x-medieval_sfx_weapon_on_weapon_1_of_2/', T1 = 'medieval-sound-effects-weapon-textures/x-medieval_sfx_textures_1_of_2/';
const WOOD = '35-wooden-crackshitsdestructions/x-independent_nu_ljudbank-wood_crack_hit_destruction/wood_impact/';
const num = (n: number): string => String(n).padStart(2, '0');
/** The packs' files, by short names. */
const FILES = {
  blades: [`${W1}Axe Norse Sword Blade on Blade.wav`, `${W1}Axe Katana Blade on Blade.wav`, `${W1}Axe Sabre Blade on Blade.wav`, `${W1}Axe Sabre Blade on Hilt.wav`, `${W1}Axe Norse Sword Haft on Blade.wav`, `${W1}Mace Seax Blade.wav`],
  hafts: [`${W1}Axe Spear Haft on Haft.wav`, `${W1}Mace Spear Haft.wav`],
  haft: [`${W1}Axe Spear Blade on haft.wav`, `${W1}Axe Katana Haft on Blade.wav`],
  stuck: [`${W1}Dagger Spear Blade on Haft.wav`],
  mace: [`${W1}Mace Spear Blade.wav`, `${W1}Mace Axe Blade and Haft.wav`],
  bow: [`${T1}English Longbow Shoot.wav`, `${T1}Scythian Recurve Shoot.wav`],
  crossbow: [`${T1}Crossbow Shoot.wav`],
  swish: [`${T1}Katana Swing.wav`],
  thump: Array.from({ length: 10 }, (_, i) => `10-impactshield-blocks/x-impact_-_starninjas/impact.${i + 1}.ogg`),
  boots: [1, 2, 3].map((i) => `fantasy-weapons-and-apparel-sfx-library/x-weapons-apparel/sfx/boots-leather-jump-${num(i)}.wav`),
  timber: [1, 4, 5, 7, 8, 9, 10, 11, 12, 22, 23, 24, 25].map((i) => `${WOOD}impactwood${num(i)}.mp3.flac`),
  crack: [1, 2, 3, 4, 6, 8, 9, 10].map((i) => `${WOOD}crack${num(i)}.mp3.flac`),
  crowd: ['crowd-shoutingspeaking-ambience/crowd_shouting.ogg'],
  horns: ['war-horns/war_horns.mp3'], fanfare: ['just-a-random-fanfare/fanfare.ogg'],
  birds: ['ambient-bird-sounds/birds-isaiah658.ogg'], garden: ['bird-chirping-sounds/birdchirping071414.wav'], nightingale: ['wikimedia-nightingale/nightingale2.ogg'], crickets: ['crickets-ambient-noise-loopable/crickets.mp3'],
} satisfies Record<string, string[]>;
type Pack = keyof typeof FILES;
export const MUSIC: Record<string, string> = {
  'kings-feast': 'medieval-kings-feast/Kings_Feast.mp3', 'bards-tale': 'medieval-the-bards-tale/The_Bards_Tale.mp3', 'market-day': 'medieval-market-day/Market_Day.mp3', 'minstrel-dance': 'medieval-minstrel-dance/Minstrel_Dance.mp3',
  'harvest-season': 'medieval-harvest-season/harvestseason.mp3', 'old-tower-inn': 'medieval-the-old-tower-inn/The_Old_Tower_Inn.mp3', exploration: 'medieval-exploration/Exploration.mp3', battle: 'medieval-battle/battle.mp3',
};

const names = (Object.keys(FILES) as Pack[]).flatMap((k) => FILES[k]);
const tapes = new Map((await decode(names.map((f) => P + f), SR)).map((s, i) => {
  const one = new Float32Array(s.channels[0]!.length);
  for (const c of s.channels) add(one, c, SR, 0, 1 / s.channels.length);
  return [names[i]!, one] as const;
}));

const tape = (k: Pack): Buf => tapes.get(FILES[k][0]!)!;

/** Every blow in a recording: where it lands (s) and how long till the next. */
function blows(b: Buf): { at: number; room: number; loud: number }[] {
  const h = SR / 200, e: number[] = [];
  for (let i = 0; i + h <= b.length; i += h) e.push(peak(b.subarray(i, i + h)));
  const top = Math.max(...e), at: number[] = [];
  for (let i = 0; i < e.length; i++) if (e[i]! > top * 0.25 && e[i]! > 3 * Math.max(1e-5, ...e.slice(Math.max(0, i - 6), i)) && (!at.length || i / 200 - at.at(-1)! > 0.25)) at.push(i / 200);
  if (!at.length) at.push(e.indexOf(top) / 200);
  return at.map((t, i) => ({ at: Math.max(0, t - 0.006), room: (at[i + 1] ?? b.length / SR) - t - 0.02, loud: Math.max(...e.slice(t * 200, t * 200 + 20)) }));
}
const found = new Map<Pack, { b: Buf; at: number; room: number; loud: number }[]>();
function hitsOf(k: Pack): { b: Buf; at: number; room: number; loud: number }[] {
  if (!found.has(k)) {
    const per = FILES[k].map((f) => blows(tapes.get(f)!).map((x) => ({ ...x, b: tapes.get(f)! })));
    // One from each recording in turn, so neighbouring takes come from different weapons.
    found.set(k, Array.from({ length: 40 }, (_, i) => per.flatMap((l) => (l[i] ? [l[i]] : []))).flat());
  }
  return found.get(k)!;
}
/** A stretch of a recording at another speed (slower is deeper), its ends softened. */
function cut(b: Buf, from: number, seconds: number, rate = 1, up = 0.002, down = seconds * 0.45): Buf {
  const o = silence(SR, seconds);
  for (let i = 0; i < o.length; i++) { const x = from * SR + i * rate, k = Math.floor(x); o[i] = (b[k] ?? 0) + ((b[k + 1] ?? 0) - (b[k] ?? 0)) * (x - k); }
  return shape(o, SR, (t) => Math.min(1, t / up, Math.max(0, seconds - t - 0.004) / down));
}
interface Layer { at?: number; gain?: number; rate?: number; low?: number; high?: number; long?: number }
/** Lays blow `n` of a pack into `o`, all blows at one peak first. */
function lay(o: Buf, k: Pack, n: number, l: Layer = {}): void {
  const all = hitsOf(k), h = all[n % all.length]!, rate = l.rate ?? 1;
  const c = cut(h.b, h.at, Math.min(l.long ?? 1.2, h.room / rate, o.length / SR - (l.at ?? 0)), rate);
  if (l.low) filter(c, SR, 'low', l.low);
  if (l.high) filter(c, SR, 'high', l.high);
  add(o, c, SR, l.at ?? 0, (l.gain ?? 1) / (peak(c) || 1));
}
/** A crowd out of one recording: three pieces of it at three depths. */
function throng(o: Buf, r: Rng, rates: readonly number[], low: number): void {
  const b = tape('crowd'), s = o.length / SR;
  for (const rate of rates) add(o, cut(b, r() * (b.length / SR - s * rate - 0.1), s, rate, 0.05, 0.05), SR);
  filter(filter(o, SR, 'low', low), SR, 'high', 130);
}
/** Phrases of song between silences. */
function phrases(b: Buf, floor: number, gap: number, least: number, most: number): [number, number][] {
  const h = 0.05, on: boolean[] = [];
  const c = filter(b.slice(), SR, 'high', 1500);
  for (let t = 0; (t + h) * SR < b.length; t += h) on.push(loudness(c.subarray(Math.round(t * SR), Math.round((t + h) * SR)), SR, true) > floor);
  const out: [number, number][] = [];
  let from = -1, last = 0;
  on.concat(Array<boolean>(40).fill(false)).forEach((v, i) => {
    if (v) { if (from < 0) from = i; last = i; } else if (from >= 0 && (i - last) * h > gap) {
      const a = Math.max(0, from * h - 0.04), s = (last - from + 1) * h + 0.12;
      if (s >= least) out.push([a, Math.min(most, s)]);
      from = -1;
    }
  });
  return out;
}
const song = (b: Buf, [from, s]: [number, number]): Buf => filter(filter(cut(b, from, s, 1, 0.03, 0.12), SR, 'high', 1100), SR, 'low', 9000);

const takes = (n: number, seconds: number, draw: (o: Buf, i: number, r: Rng) => void): Buf[] => Array.from({ length: n }, (_, i) => { const o = silence(SR, seconds); draw(o, i, rng(400 + i * 17)); return o; });
/** The `n` that ring least on one high note, out of more: the owner wants no high ting. */
const dullest = (n: number, all: Buf[]): Buf[] => all.map((b) => ({ b, m: measure(b, SR) })).sort((a, b) => a.m.shrill + a.m.above3k * 20 - b.m.shrill - b.m.above3k * 20).slice(0, n).map((x) => x.b);
/** Each recorded sound's takes, before their loudness is set. Metal is kept low: weight, not ting. */
const SOUNDS: Record<RecordedId, () => Buf[]> = {
  hornTown: () => [cut(tape('horns'), 4.32, 4, 1, 0.02, 0.9)],
  hornRaid: () => [cut(tape('horns'), 8.32, 5.1, 0.94, 0.02, 1.2)],
  hornWin: () => [cut(tape('fanfare'), 0, 9.5, 1, 0.005, 1.5)],
  bow: () => dullest(8, takes(14, 0.5, (o, i) => lay(o, 'bow', i, { low: 3600 }))),
  crossbow: () => takes(5, 0.6, (o, i) => lay(o, 'crossbow', i, { low: 4500, rate: 0.9 })),
  ballista: () => takes(3, 1.1, (o, i) => { lay(o, 'crossbow', i, { rate: 0.55, low: 3500 }); lay(o, 'timber', i + 3, { rate: 0.6, low: 1800, gain: 0.7, at: 0.01 }); }),
  catapult: () => takes(3, 1.6, (o, i) => { lay(o, 'crack', i + 4, { rate: 0.6, low: 1800, gain: 0.35, long: 0.4 }); lay(o, 'timber', i, { rate: 0.5, low: 2000, at: 0.28, long: 1.3 }); lay(o, 'bow', i, { rate: 0.5, low: 1500, at: 0.24, gain: 0.5 }); }),
  arrowHit: () => takes(8, 0.35, (o, i) => { lay(o, 'stuck', i, { low: 4500 }); lay(o, 'thump', i, { low: 900, gain: 0.45, long: 0.15 }); }),
  clash: () => dullest(12, takes(36, 0.65, (o, i, r) => { lay(o, 'blades', i, { rate: between(r, 0.78, 0.9), low: 3400 }); lay(o, 'hafts', i, { rate: 0.8, low: 1800, gain: 0.5 }); })),
  shield: () => takes(8, 0.5, (o, i) => { lay(o, 'hafts', i, { rate: 0.78, low: 3500 }); lay(o, 'thump', i, { rate: 0.8, low: 1100, gain: 0.8, long: 0.3 }); }),
  flesh: () => takes(6, 0.4, (o, i) => { lay(o, 'thump', i, { rate: 0.85, low: 1900, long: 0.35 }); lay(o, 'boots', i, { low: 1500, gain: 0.5 }); }),
  fall: () => takes(4, 0.8, (o, i) => { lay(o, 'boots', i, { rate: 0.75, low: 1500 }); lay(o, 'thump', i + 4, { rate: 0.6, low: 900, at: 0.05 }); lay(o, 'thump', i, { rate: 0.7, low: 800, at: 0.24, gain: 0.5 }); lay(o, 'haft', i, { at: 0.18, gain: 0.12, low: 3000 }); }),
  swing: () => takes(6, 0.4, (o, i) => lay(o, 'swish', i, { high: 250, low: 3500 })),
  hurt: () => takes(3, 0.5, (o, i) => { lay(o, 'thump', i + 2, { rate: 0.7, low: 1400 }); lay(o, 'hafts', i + 3, { rate: 0.7, low: 1600, gain: 0.5 }); }),
  hackWood: () => takes(8, 0.6, (o, i) => { lay(o, 'timber', i, { rate: 0.95, low: 3200, long: 0.5 }); lay(o, 'haft', i, { low: 3000, gain: 0.4 }); }),
  hackStone: () => takes(6, 0.5, (o, i) => { lay(o, 'mace', i, { rate: 0.75, low: 2600, long: 0.3 }); lay(o, 'timber', i + 5, { rate: 0.7, low: 900, gain: 0.8, long: 0.35 }); }),
  ram: () => takes(4, 1.4, (o, i) => { lay(o, 'timber', i, { rate: 0.45, low: 1500, long: 1.3 }); lay(o, 'thump', i, { rate: 0.4, low: 500 }); lay(o, 'crack', i, { rate: 0.8, low: 2500, gain: 0.35, at: 0.05 }); }),
  boulder: () => takes(3, 2, (o, i, r) => { lay(o, 'timber', i + 6, { rate: 0.38, low: 1300, long: 1.8 }); lay(o, 'thump', i, { rate: 0.33, low: 450 }); for (let k = 0; k < 6; k++) lay(o, k % 2 ? 'mace' : 'timber', i * 6 + k, { at: between(r, 0.12, 1.1), rate: between(r, 0.5, 0.8), low: 1600, gain: between(r, 0.1, 0.3), long: 0.4 }); }),
  collapse: () => takes(2, 3.8, (o, i, r) => { lay(o, 'timber', i, { rate: 0.42, low: 1800, long: 1.8 }); for (let k = 0; k < 16; k++) lay(o, k % 2 ? 'crack' : 'timber', i * 16 + k, { at: r() ** 1.3 * 2.6, rate: between(r, 0.5, 0.95), low: 2600, gain: between(r, 0.3, 0.8) }); }),
  cheer: () => takes(2, 4.2, (o, _, r) => { throng(o, r, [0.8, 0.88, 0.97], 3400); shape(o, SR, (t) => Math.min(1, 0.15 + t / 0.5) * Math.min(1, (4.2 - t) / 1.8)); }),
  charge: () => takes(1, 4, (o, _, r) => { throng(o, r, [0.72, 0.8, 0.86], 2800); shape(o, SR, (t) => Math.min(1, 0.05 + (t / 1.1) ** 2) * Math.min(1, (4 - t) / 1.4)); }),
  songbird: () => [...phrases(tape('birds'), -36, 0.3, 0.5, 3.5).slice(0, 8).map((p) => song(tape('birds'), p)), ...phrases(tape('garden'), -52, 0.4, 0.4, 2).slice(0, 2).map((p) => song(tape('garden'), p))],
  nightingale: () => phrases(tape('nightingale'), -45, 0.45, 2, 6).slice(0, 5).map((p) => song(tape('nightingale'), p)),
};
const LOOPS: Record<RecordedLoop, () => Buf> = {
  /** Men fighting, a little way off: shouting, and weapons in no order. */
  melee: () => {
    const s = 14, o = silence(SR, s + 1.5), r = rng(9);
    throng(o, r, [0.7, 0.78, 0.86], 1700);
    const k = db(-26 - loudness(o, SR, true));
    shape(o, SR, () => k);
    const far = silence(SR, s + 1.5);
    for (let i = 0; i < 46; i++) lay(far, (['blades', 'hafts', 'thump', 'blades', 'hafts'] as const)[i % 5]!, i * 3 + 1, { at: r() * (s + 0.8), rate: between(r, 0.72, 0.9), gain: between(r, 0.1, 0.4), low: 2600, long: 0.5 });
    add(o, far, SR, 0, db(-24 - loudness(far, SR, true)));
    return fold(o, SR, s);
  },
  crickets: () => filter(fold(cut(tape('crickets'), 0.05, 11.3, 1, 0.001, 0.001), SR, 9.8), SR, 'low', 6500),
  /** Birds all about, a way off, under the single songs. */
  birdsong: () => { const o = silence(SR, 26); add(o, cut(tape('birds'), 1, 26, 0.97, 0.5, 0.5), SR); return fold(filter(filter(o, SR, 'high', 1200), SR, 'low', 5200), SR, 24); },
};

const out: Buf[] = [], table: Record<string, [number, number][]> = {}, GAP = 0.06;
let at = 0.05;
const put = (id: string, b: Buf): void => { (table[id] ??= []).push([+at.toFixed(5), +(b.length / SR).toFixed(5)]); out.push(b); at += b.length / SR + GAP; };
for (const [id, draw] of Object.entries(SOUNDS)) for (const b of draw()) { const [x] = level([filter(b, SR, 'high', 45)], SR, RECORDED[id as RecordedId], false); x![0] = 0; put(id, x!); }
for (const [id, draw] of Object.entries(LOOPS)) put(id, level([draw()], SR, RECORDED_LOOP[id as RecordedLoop], true)[0]!);
const all = silence(SR, at);
Object.values(table).flat().forEach(([from], i) => add(all, out[i]!, SR, from));
const [cuts] = await encode([{ rate: SR, channels: [all] }], 80);
fs.mkdirSync('public/sound', { recursive: true });
fs.writeFileSync('public/sound/cuts.ogg', cuts!);
fs.writeFileSync('src/data/soundCuts.ts', `// Written by tools/sound-import.ts: don't edit. Where each recorded sound's takes are in public/sound/cuts.ogg: start and length (s).\nexport const SOUND_CUTS = {\n${Object.entries(table).map(([id, l]) => `  ${id}: [${l.map(([a, s]) => `[${a}, ${s}]`).join(', ')}],`).join('\n')}\n} satisfies Record<string, readonly (readonly [at: number, seconds: number])[]>;\n`);
console.log(`cuts.ogg ${(at).toFixed(0)} s ${cuts!.length >> 10} KB:`, Object.entries(table).map(([k, l]) => `${k} ${l.length}`).join(', '));

if (!process.argv.includes('--no-music')) {
  const list = Object.entries(MUSIC), songs = await decode(list.map(([, f]) => P + f), SR);
  const done = songs.map((s, i) => {
    // The silence at the ends goes; a hard end is eased.
    const [l, r] = [s.channels[0]!, s.channels[1] ?? s.channels[0]!];
    let a = 0, z = l.length - 1;
    while (Math.abs(l[a]!) + Math.abs(r[a]!) < 0.002) a++;
    while (Math.abs(l[z]!) + Math.abs(r[z]!) < 0.002) z--;
    const two = [l.slice(a, z), r.slice(a, z)], n = z - a;
    for (const c of two) shape(c, SR, (t) => Math.min(1, t / 0.01, (n / SR - t) / 0.15));
    const is = 10 * Math.log10((10 ** (loudness(two[0]!, SR, true) / 10) + 10 ** (loudness(two[1]!, SR, true) / 10)) / 2);
    const k = db(TRACK_LEVEL - is), top = Math.max(...two.map(peak)) * k;
    // Where that would clip, the tops are rounded off.
    for (const c of two) for (let j = 0; j < c.length; j++) { const v = c[j]! * k, m = Math.abs(v); c[j] = top <= 0.97 || m < 0.7 ? v : Math.sign(v) * (0.7 + 0.27 * Math.tanh((m - 0.7) / 0.27)); }
    console.log(`${list[i]![0]} ${(n / SR).toFixed(0)} s, was ${is.toFixed(1)} dBA, peak then ${top.toFixed(2)}`);
    return { rate: SR, channels: two };
  });
  (await encode(done, 96)).forEach((b, i) => { fs.writeFileSync(`public/sound/${list[i]![0]}.ogg`, b); console.log(`${list[i]![0]}.ogg ${b.length >> 10} KB`); });
}
