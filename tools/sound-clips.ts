// M12: clips to listen to away from the game (`node tools/sound-check.ts <dir> --clips`): the pieces, and a
// real raid and a working town from the sim, heard through the game's own ears.ts at the game's own levels.

import { LOOP, make, PIECE, RATE, RECORDED, RECORDED_LOOP, SHOT, TRACK_LEVEL, type LoopId, type PieceId, type ShotId } from '../src/audio/bank.ts';
import { SOUND_CUTS } from '../src/data/soundCuts.ts';
import { decode, type Sound } from './audio-browser.ts';
import { db, rng, type Buf } from '../src/audio/dsp.ts';
import { Falling } from '../src/render/falling.ts';
import { above, beds, BLOWS, Ears, place, type Around, type Cue, type Listener } from '../src/audio/ears.ts';
import { VCLIP } from '../src/data/villagerClips.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { DAY_TICKS, TICK_HZ, TILE } from '../src/sim/config.ts';
import { hourOf, seasonOf } from '../src/sim/clock.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { applyCommands, step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { siegeFort } from '../src/sim/town.ts';
import type { SimState, Unit } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { skyAt } from '../src/sim/weather.ts';

const SR = RATE.shot;
export interface Clip { name: string; channels: Buf[]; rate: number }

const shots = new Map<string, Buf>(), loops = new Map<LoopId, Buf>();
/** The recorded sounds as the game ships them. */
const [cuts] = await decode(['public/sound/cuts.ogg'], SR);
export const recorded = (id: keyof typeof SOUND_CUTS, take: number): Buf => { const [at, s] = SOUND_CUTS[id][take]!; return cuts!.channels[0]!.slice(Math.round(at * SR), Math.round((at + s) * SR)); };
const tracks = new Map<string, Sound>();
export async function loadMusic(): Promise<void> {
  const list = [...new Set(Object.values(PIECE).flatMap((p) => p.tracks))];
  (await decode(list.map((n) => `public/sound/${n}.ogg`), SR)).forEach((s, i) => tracks.set(list[i]!, s));
}
const takesOf = (id: ShotId): number => (id in RECORDED ? SOUND_CUTS[id as keyof typeof RECORDED].length : SHOT[id as keyof typeof SHOT][1]);
const shotOf = (id: ShotId, take: number): Buf => {
  const key = `${id} ${take}`;
  if (!shots.has(key)) shots.set(key, id in RECORDED ? recorded(id as keyof typeof RECORDED, take) : make({ kind: 'shot', id: id as keyof typeof SHOT, take }).channels[0]!);
  return shots.get(key)!;
};
class Tape {
  L: Buf; R: Buf;
  private r = rng(5);
  private last = new Map<ShotId, number>();
  /** How often each sound was heard. */
  tally: Partial<Record<ShotId, number>> = {};
  constructor(seconds: number) { this.L = new Float32Array(Math.ceil(seconds * SR)); this.R = new Float32Array(this.L.length); }
  cue(t: number, c: Cue, l: Listener | null): void {
    if (t - (this.last.get(c.id) ?? -1) < 0.05) return;
    const at = c.x === undefined || !l ? null : place(l, c.x, c.z!), g = (c.gain ?? 1) * (at?.gain ?? 1);
    if (g < 0.015) return;
    this.last.set(c.id, t);
    this.tally[c.id] = (this.tally[c.id] ?? 0) + 1;
    const b = shotOf(c.id, Math.floor(this.r() * takesOf(c.id))), rate = (c.rate ?? 1) * (at ? 0.95 + this.r() * 0.1 : 1);
    const a = (((at?.pan ?? 0) + 1) * Math.PI) / 4, soft = Math.exp((-2 * Math.PI * (at?.dull ?? 14000)) / SR), from = Math.round(t * SR);
    let lp = 0;
    for (let i = 0, x = 0; x < b.length - 1 && from + i < this.L.length; i++, x += rate) {
      const k = Math.floor(x), v = b[k]! + (b[k + 1]! - b[k]!) * (x - k);
      lp = v + (lp - v) * soft;
      this.L[from + i]! += lp * g * Math.cos(a) * 1.2;
      this.R[from + i]! += lp * g * Math.sin(a) * 1.2;
    }
  }
  /** A bed whose level moves between the points given, `every` s apart. */
  bed(id: LoopId, level: number[], every: number): void {
    if (!level.some((v) => v > 0.001)) return;
    if (!loops.has(id)) loops.set(id, id in RECORDED_LOOP ? recorded(id as keyof typeof RECORDED_LOOP, 0) : make({ kind: 'loop', id: id as keyof typeof LOOP }).channels[0]!);
    const b = loops.get(id)!, k = id in RECORDED_LOOP ? 1 : RATE.loop / SR;
    let g = level[0]!;
    for (let i = 0; i < this.L.length; i++) {
      const to = level[Math.min(level.length - 1, Math.floor(i / SR / every))]!;
      g += (to - g) / (SR * 0.6);
      const x = (i * k) % b.length, j = Math.floor(x), v = (b[j]! + (b[(j + 1) % b.length]! - b[j]!) * (x - j)) * g;
      this.L[i]! += v;
      this.R[i]! += v;
    }
  }
  song(id: PieceId, t: number, seconds: number, which = 0, more = 1): void {
    const { channels: [l, r], rate } = tracks.get(PIECE[id].tracks[which]!)!, gain = more * db(PIECE[id].level - TRACK_LEVEL), n = Math.min(seconds * SR, (l!.length * SR) / rate);
    for (let i = 0; i < n; i++) {
      const x = (i * rate) / SR, j = Math.floor(x), o = Math.round(t * SR) + i, f = x - j, k = gain * Math.min(1, (n - i) / SR / 2);
      if (o >= this.L.length) break;
      this.L[o]! += (l![j]! + ((l![j + 1] ?? 0) - l![j]!) * f) * k;
      this.R[o]! += (r![j]! + ((r![j + 1] ?? 0) - r![j]!) * f) * k;
    }
  }
  done(name: string): Clip {
    for (const b of [this.L, this.R]) for (let i = 0; i < b.length; i++) b[i] = 0.94 * Math.tanh((b[i]! * 1.6) / 0.94) * Math.min(1, (b.length - i) / SR / 0.8);
    return { name, channels: [this.L, this.R], rate: SR };
  }
}

const around = (s: SimState): Around => ({ sky: skyAt(s), season: seasonOf(s.tick), hour: hourOf(s.tick), valley: valleyFor(s.seed) });
/** Runs the sim for `seconds` onto the tape, listening from where `from` says. */
function listen(t: Tape, s: SimState, seconds: number, from: () => Listener, each?: (tick: number) => void): void {
  const ears = new Ears(), falling = new Falling(), levels = {} as Record<LoopId, number[]>;
  for (const id of [...Object.keys(LOOP), ...Object.keys(RECORDED_LOOP)] as LoopId[]) levels[id] = [];
  for (let i = 0; i < seconds * TICK_HZ; i++) {
    each?.(i);
    step(s, []);
    const l = from();
    falling.look(s, { dt: 1 / TICK_HZ, paused: false, speed: 1 });
    for (const c of ears.hear(s, l, { time: i / TICK_HZ, falling: falling.cues })) t.cue(i / TICK_HZ, c, l);
    if (i % 8 === 0) for (const [id, v] of Object.entries(beds(s, l, around(s), true))) levels[id as LoopId].push(v);
  }
  console.log('  heard:', JSON.stringify(t.tally), 'beds at most:', JSON.stringify(Object.fromEntries(Object.entries(levels).map(([k, v]) => [k, +Math.max(...v).toFixed(2)]))));
  for (const [id, v] of Object.entries(levels)) t.bed(id as LoopId, v, 8 / TICK_HZ);
}

function menuClip(): Clip { const t = new Tape(128); t.song('menu', 0, 128); return t.done('1-menu-music'); }
function seasonsClip(): Clip {
  // Twenty-four seconds of each, louder than in the game.
  const t = new Tape(150);
  ([['spring', 0], ['summer', 0], ['summer', 1], ['autumn', 0], ['winter', 0], ['winter', 1]] as const).forEach(([id, k], i) => t.song(id, i * 25, 24, k, 2));
  return t.done('2-town-music');
}
function raidClip(): Clip {
  const t = new Tape(62), s = siegeFort(3, 2);
  s.raids.length = 0;
  t.cue(0.2, { id: 'hornTown' }, null);
  t.song('danger', 6, 56);
  const keep = s.buildings.find((b) => b.kind === 'keep')!, mid = [(keep.x + 1.5) * TILE, (keep.y + 1.5) * TILE] as const;
  applyCommands(s, [{ t: 'squad', type: 'knight', size: 12, x: mid[0], z: mid[1] - 16 }, { t: 'squad', type: 'archer', size: 10, x: mid[0], z: mid[1] - 12 }, { t: 'raid', size: 26, edge: 0, rams: 1 }]);
  // The march in isn't played: from when the first of them is near the town.
  const foes = (): Unit[] => s.units.filter((u) => u.kind === 'raider' || u.kind === 'ram');
  const gap = (): number => Math.min(...foes().map((u) => Math.hypot(u.x - mid[0], u.z - mid[1])));
  for (let i = 0; i < 400 * TICK_HZ && (foes().length === 0 || gap() > 62); i++) step(s, []);
  let x = mid[0], z = mid[1] - 20;
  const part = new Tape(56);
  listen(part, s, 56, () => {
    // The camera follows the nearest of them.
    const f = foes().sort((a, b) => Math.hypot(a.x - mid[0], a.z - mid[1]) - Math.hypot(b.x - mid[0], b.z - mid[1]))[0];
    if (f) { x += (f.x - x) * 0.02; z += (f.z - z) * 0.02; }
    return above(x, z, 38, 1, 0);
  });
  part.cue(0.3, { id: 'hornRaid' }, null);
  const o = 6 * SR;
  for (let i = 0; i < part.L.length && o + i < t.L.length; i++) { t.L[o + i]! += part.L[i]!; t.R[o + i]! += part.R[i]!; }
  return t.done('3-raid');
}
function townClip(): Clip {
  const t = new Tape(40), s = createState(1);
  s.nextRaid = NO_RAIDS;
  while (s.tick < 5.42 * DAY_TICKS) step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
  s.weather = 'clear';
  const keep = s.buildings.find((b) => b.kind === 'keep')!, x = (keep.x + 1.5) * TILE, z = (keep.y + 1.5) * TILE + 8;
  listen(t, s, 40, () => above(x, z, 26, 1, 0));
  for (const [when, id] of [[4, 'songbird'], [11, 'pigeon'], [19, 'songbird'], [26, 'cuckoo'], [33, 'songbird']] as const) t.cue(when, { id, x: x + 14, z: z - 20, gain: 1.6 }, above(x, z, 26, 1, 0));
  // Who swings what is known only to the drawing, so these six are placed by hand, each at his clip's own beat.
  for (const [clip, dx, dz, rate] of [[VCLIP.hammer, -6, 3, 1], [VCLIP.hammer, 4, -8, 0.93], [VCLIP.smith, 13, 2, 1], [VCLIP.chop, -20, -9, 0.97], [VCLIP.pick, 19, -13, 1.04], [VCLIP.hammer, -11, 12, 1.06]] as const) {
    const w = BLOWS[clip]!;
    for (let n = 0; n < 40; n++) for (const k of w.at) {
      const when = ((n + k) * w.seconds) / rate + (dx & 3) * 0.4;
      // They stop now and then, as people do.
      if (when < 39 && (n + dx * 7 + 200) % 9 > 2) t.cue(when, { id: w.id, x: x + dx, z: z + dz }, above(x, z, 26, 1, 0));
    }
  }
  return t.done('4-town-at-work');
}
function landClip(): Clip {
  // A spring morning, a summer night with crickets, a spring night with a nightingale.
  const t = new Tape(52);
  const run = (id: LoopId, from: number, to: number, v: number): void => t.bed(id, Array.from({ length: 104 }, (_, i) => (i / 2 >= from && i / 2 < to ? v : 0)), 0.5);
  run('wind', 0, 52, 0.5); run('leaves', 0, 18, 0.7); run('birdsong', 0, 18, 1); run('crickets', 18, 36, 1); run('river', 36, 52, 0.6);
  for (const [at, id] of [[2, 'songbird'], [7, 'songbird'], [10, 'cuckoo'], [15, 'songbird'], [24, 'owl'], [31, 'frog'], [37, 'nightingale'], [45, 'nightingale']] as const) t.cue(at, { id, gain: 1.4 }, null);
  return t.done('5-birds-and-crickets');
}
/** One at a time, in the order the milestone's list names them. */
export const ONE_BY_ONE: readonly ShotId[] = ['hornTown', 'hornRaid', 'hornWin', 'clash', 'clash', 'shield', 'flesh', 'bow', 'bow', 'crossbow', 'arrowHit', 'ballista', 'catapult', 'boulder', 'ram', 'collapse', 'cheer', 'hackWood', 'hackStone', 'songbird', 'songbird', 'songbird', 'nightingale'];
function eachClip(): Clip {
  const gaps = ONE_BY_ONE.map((id) => shotOf(id, 0).length / SR + 0.7);
  const t = new Tape(gaps.reduce((a, b) => a + b, 0.3));
  let at = 0.2;
  ONE_BY_ONE.forEach((id, i) => { console.log(`  ${at.toFixed(0)} s ${id}`); t.cue(at, { id }, null); at += gaps[i]!; });
  return t.done('6-one-by-one');
}

export const clips = async (): Promise<Clip[]> => (await loadMusic(), [menuClip(), seasonsClip(), raidClip(), townClip(), landClip(), eachClip()]);
