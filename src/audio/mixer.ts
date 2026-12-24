// M12: plays the sounds: the only file that touches WebAudio. Three sliders (music, battle and town, nature)
// into one limiter. Some sounds are drawn in the worker, the recorded ones are cut out of one file; the music
// streams from its own files. Browsers allow no sound before the first click or key, so nothing is made until then.

import { SOUND_CUTS } from '../data/soundCuts.ts';
import { LOOP, PIECE, RECORDED_LOOP, SHOT, TRACK_LEVEL, type LoopId, type Order, type PieceId, type ShotId } from './bank.ts';
import type { DrawnLoop } from './loops.ts';
import type { DrawnId } from './shots.ts';
import { db } from './dsp.ts';
import { place, type Cue, type Listener } from './ears.ts';
import type { Answer, Ask } from './worker.ts';

export interface Volumes { music: number; effects: number; nature: number }
type Bus = keyof Volumes;

const NATURE = new Set<LoopId | ShotId>(['wind', 'leaves', 'gale', 'rain', 'storm', 'river', 'thunder', 'pigeon', 'cuckoo', 'owl', 'crow', 'frog', 'songbird', 'nightingale', 'crickets', 'birdsong']);
/** Sounds at once, and the least time (s) between two of a kind: past that a fight is only louder, not clearer. */
const VOICES = 28, APART = 0.05;
/** Softer than this isn't worth a voice. */
const FAINT = 0.015;
/** Sliders start at 80%: that plays the levels in bank.ts as they are, with some room above. */
const curve = (v: number): number => (v / 0.8) ** 2;

export class Mixer {
  private ctx: AudioContext | null = null;
  private buses = {} as Record<Bus, GainNode>;
  private worker: Worker | null = null;
  private asked = 0;
  private waiting = new Map<number, (b: AudioBuffer) => void>();
  private shots = new Map<ShotId, AudioBuffer[]>();
  private loops = new Map<LoopId, GainNode>();
  private lastTake = new Map<ShotId, number>();
  private lastAt = new Map<ShotId, number>();
  private voices = 0;
  private song: { id: PieceId; gain: GainNode; el: HTMLAudioElement } | null = null;
  private wanted: PieceId | null = null;
  private restUntil = 0;
  /** Which of a season's pieces is next. */
  private turn = Math.floor(Math.random() * 2);
  private volumes: Volumes;

  constructor(volumes: Volumes) {
    this.volumes = { ...volumes };
    const wake = (): void => {
      if (!this.ctx) this.begin();
      void this.ctx?.resume().then(() => {
        if (this.ctx?.state !== 'running') return;
        for (const e of ['pointerdown', 'keydown', 'click'] as const) window.removeEventListener(e, wake, true);
      });
    };
    for (const e of ['pointerdown', 'keydown', 'click'] as const) window.addEventListener(e, wake, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      void (document.hidden ? this.ctx.suspend() : this.ctx.resume());
      if (document.hidden) this.song?.el.pause();
      else void this.song?.el.play().catch(() => {});
    });
  }

  /** Whether anything can be heard yet. */
  get on(): boolean { return this.ctx?.state === 'running'; }
  stats(): object {
    return { state: this.ctx?.state ?? 'waiting for a click', shots: this.shots.size, loops: Object.fromEntries([...this.loops].map(([k, g]) => [k, +g.gain.value.toFixed(3)])), voices: this.voices, song: this.song ? `${this.song.id}: ${this.song.el.src.split('/').pop()} at ${this.song.el.currentTime.toFixed(0)} s` : null, wanted: this.wanted, waiting: this.waiting.size };
  }

  private begin(): void {
    try {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
    } catch {
      return; // no sound here: the game goes on without it
    }
    const ctx = this.ctx;
    this.worker.onmessage = ({ data: { n, made } }: MessageEvent<Answer>) => {
      const b = ctx.createBuffer(made.channels.length, made.channels[0]!.length, made.rate);
      made.channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
      this.waiting.get(n)?.(b);
      this.waiting.delete(n);
    };
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -7;
    limit.knee.value = 5;
    limit.ratio.value = 14;
    limit.attack.value = 0.002;
    limit.release.value = 0.18;
    // The browser's limiter turns everything up by itself (about 4 dB with these): taken back out here.
    const out = ctx.createGain();
    out.gain.value = 0.64;
    limit.connect(out).connect(ctx.destination);
    for (const k of ['music', 'effects', 'nature'] as const) {
      const g = (this.buses[k] = ctx.createGain());
      g.gain.value = curve(this.volumes[k]);
      g.connect(limit);
    }
    // First what the menus need, then the alarms, then the rest; all of it takes a second or two in the background.
    this.sing();
    void this.cut(ctx);
    const ids = Object.keys(SHOT) as DrawnId[];
    const early: DrawnId[] = ['click', 'page', 'no', 'place'];
    for (const id of [...early, ...ids.filter((i) => !early.includes(i))]) for (let take = 0; take < SHOT[id][1]; take++) void this.draw({ kind: 'shot', id, take }).then((b) => {
      const had = this.shots.get(id);
      if (had) had.push(b);
      else this.shots.set(id, [b]);
    });
    for (const id of Object.keys(LOOP) as DrawnLoop[]) void this.draw({ kind: 'loop', id }).then((b) => this.lay(ctx, id, b));
  }
  /** A bed, silent until setBeds wants it. */
  private lay(ctx: AudioContext, id: LoopId, b: AudioBuffer): void {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b;
    src.loop = true;
    g.gain.value = 0;
    src.connect(g).connect(this.buses[NATURE.has(id) ? 'nature' : 'effects']);
    src.start(0, Math.random() * b.duration);
    this.loops.set(id, g);
  }
  /** Fetches the recorded sounds and cuts them apart. Without the file the game only loses those. */
  private async cut(ctx: AudioContext): Promise<void> {
    try {
      const res = await fetch('./sound/cuts.ogg');
      if (!res.ok) throw new Error(`${res.status}`);
      const all = await ctx.decodeAudioData(await res.arrayBuffer()), from = all.getChannelData(0), sr = all.sampleRate;
      for (const [id, takes] of Object.entries(SOUND_CUTS) as [ShotId | LoopId, readonly (readonly [number, number])[]][]) {
        const bs = takes.map(([at, seconds]) => {
          const n = Math.round(seconds * sr), b = ctx.createBuffer(1, n, sr), k = Math.round(at * sr);
          b.copyToChannel(from.subarray(k, k + n), 0);
          return b;
        });
        if (id in RECORDED_LOOP) this.lay(ctx, id as LoopId, bs[0]!);
        else this.shots.set(id as ShotId, bs);
      }
    } catch (e) {
      console.warn('The recorded sounds could not be loaded:', e);
    }
  }
  private draw(order: Order): Promise<AudioBuffer> {
    return new Promise((done) => {
      const n = ++this.asked;
      this.waiting.set(n, done);
      this.worker!.postMessage({ n, order } satisfies Ask);
    });
  }

  setVolumes(v: Volumes): void {
    this.volumes = { ...v };
    if (this.ctx) for (const k of ['music', 'effects', 'nature'] as const) this.buses[k].gain.setTargetAtTime(curve(v[k]), this.ctx.currentTime, 0.04);
  }

  play(cue: Cue, l: Listener | null = null): void {
    const ctx = this.ctx, takes = this.shots.get(cue.id);
    if (!ctx || ctx.state !== 'running' || !takes) return;
    const now = ctx.currentTime;
    if (this.voices >= VOICES || now - (this.lastAt.get(cue.id) ?? -1) < APART) return;
    const at = cue.x === undefined || !l ? null : place(l, cue.x, cue.z!);
    const gain = (cue.gain ?? 1) * (at?.gain ?? 1);
    if (gain < FAINT) return;
    // Never the same take twice running, and never quite the same pitch.
    const last = this.lastTake.get(cue.id) ?? -1;
    let k = Math.floor(Math.random() * takes.length);
    if (k === last && takes.length > 1) k = (k + 1) % takes.length;
    this.lastTake.set(cue.id, k);
    this.lastAt.set(cue.id, now);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = takes[k]!;
    src.playbackRate.value = (cue.rate ?? 1) * (at ? 0.95 + Math.random() * 0.1 : 1);
    g.gain.value = gain;
    const nodes: AudioNode[] = [src, g];
    if (at) {
      const f = ctx.createBiquadFilter(), p = ctx.createStereoPanner();
      f.type = 'lowpass';
      f.frequency.value = at.dull;
      p.pan.value = at.pan;
      nodes.push(f, p);
    }
    nodes.push(this.buses[NATURE.has(cue.id) ? 'nature' : 'effects']);
    for (let i = 1; i < nodes.length; i++) nodes[i - 1]!.connect(nodes[i]!);
    this.voices++;
    src.onended = () => { this.voices--; for (const n of nodes.slice(0, -1)) n.disconnect(); };
    src.start();
  }

  setBeds(levels: Partial<Record<LoopId, number>>, share = 1): void {
    if (!this.ctx) return;
    for (const [id, g] of this.loops) g.gain.setTargetAtTime((levels[id] ?? 0) * share, this.ctx.currentTime, id === 'melee' || id === 'hooves' ? 0.3 : 0.9);
  }

  /** The music wanted now, or none. A change fades over; a season's piece plays once and then leaves a long quiet. */
  music(id: PieceId | null): void {
    if (id === this.wanted) { if (this.ctx) this.sing(); return; }
    // Out of danger the quiet comes first; into it, no waiting.
    this.restUntil = id === 'danger' || id === 'menu' || !this.ctx || this.wanted === null ? 0 : this.ctx.currentTime + 20;
    this.wanted = id;
    if (!this.ctx) return;
    if (this.song && this.song.id !== id) {
      const { gain, el } = this.song, fade = this.song.id === 'danger' ? 2.2 : 0.9;
      gain.gain.setTargetAtTime(0, this.ctx.currentTime, fade);
      setTimeout(() => { el.pause(); el.removeAttribute('src'); el.load(); gain.disconnect(); }, fade * 6000);
      this.song = null;
    }
    this.sing();
  }
  private sing(): void {
    const ctx = this.ctx, id = this.wanted;
    if (!ctx || !id || this.song || ctx.currentTime < this.restUntil) return;
    const { level, tracks } = PIECE[id];
    const el = new Audio(`./sound/${tracks[this.turn++ % tracks.length]!}.ogg`), gain = ctx.createGain();
    el.loop = id === 'danger';
    gain.gain.value = db(level - TRACK_LEVEL);
    ctx.createMediaElementSource(el).connect(gain).connect(this.buses.music);
    const song = (this.song = { id, gain, el });
    const over = (rest: number): void => {
      if (this.song !== song) return;
      gain.disconnect();
      this.song = null;
      this.restUntil = ctx.currentTime + rest;
      if (id === 'menu') setTimeout(() => this.sing(), rest * 1000 + 200);
    };
    el.onended = () => over(id === 'menu' ? 5 : 50 + Math.random() * 60);
    // A file that won't load or play is tried again later, not over and over.
    el.onerror = () => over(30);
    el.play().catch(() => over(3));
  }
}
