// M12: what there is to hear. `Ears` compares the sim's state with what it was a moment ago and says which
// sounds that makes and where; `beds` says how loud the sounds that go on are (wind, water, a crowd, a fight).
// It only reads the state, so sound can't change the game; no WebAudio, so tools and tests run it too.

import { isStone } from '../render/falling.ts';
import { BUILDINGS, GRID, HANDWORK, TICK_HZ, TILE, type Season } from '../sim/config.ts';
import { seasonOf } from '../sim/clock.ts';
import { hash2 } from '../sim/rng.ts';
import type { Sky } from '../sim/weather.ts';
import type { Building, EventType, SimState, Unit } from '../sim/types.ts';
import type { Valley } from '../sim/valley.ts';
import { VCLIP } from '../data/villagerClips.ts';
import type { LoopId, PieceId, ShotId } from './bank.ts';

/** A sound to play: at a place on the land, or (no place) as loud wherever you look. */
export interface Cue { id: ShotId; x?: number; z?: number; gain?: number; rate?: number }
/** Where we listen from: the spot looked at (or his head), which way is right, how far sounds carry, and how close we are (0 to 1). */
export interface Listener { x: number; z: number; rx: number; rz: number; reach: number; near: number; first: boolean }
/** What a villager or a soldier is drawn doing (render/motion.ts's Body). */
export interface Doing { shown: number; start: number; rate: number }

/** From the overhead camera: the further up, the wider and the fainter. */
export const above = (x: number, z: number, dist: number, rx: number, rz: number): Listener =>
  ({ x, z, rx, rz, reach: 14 + dist * 0.5, near: 1 / (1 + (dist / 95) ** 1.6), first: false });
export const inHisEyes = (x: number, z: number, rx: number, rz: number): Listener => ({ x, z, rx, rz, reach: 9, near: 1, first: true });

/** How a sound at (x, z) reaches us: its loudness, left to right (-1 to 1), and where the distance dulls it (Hz). */
export function place(l: Listener, x: number, z: number): { gain: number; pan: number; dull: number } {
  const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz);
  const side = d < 1e-6 ? 0 : (dx * l.rx + dz * l.rz) / Math.max(d, l.reach * 0.6);
  return { gain: l.near / (1 + (d / l.reach) ** 2), pan: Math.max(-0.8, Math.min(0.8, side * 0.8)), dull: 900 + 13000 / (1 + (d / (l.reach * 1.6)) ** 2) * (0.4 + 0.6 * l.near) };
}

/** What the news sounds like. Those left out are silent: a line on the screen is enough. */
const NEWS: Partial<Record<EventType, Cue>> = {
  raidWarning: { id: 'hornTown' }, raidSpotted: { id: 'hornRaid' }, keepHit: { id: 'hornRaid' }, winter: { id: 'page' }, siege: { id: 'charge' }, sortieSeen: { id: 'hornRaid' }, sortieFire: { id: 'alarm' }, raidBroken: { id: 'hornWin' }, raidSurvived: { id: 'cheer' }, won: { id: 'cheer' },
  strongholdTaken: { id: 'hornWin' }, campCleared: { id: 'hornWin', gain: 0.7 }, raidOff: { id: 'strum' }, generalFell: { id: 'low' }, generalTaken: { id: 'low' }, generalBack: { id: 'hornCall' },
  called: { id: 'hornCall' }, recruited: { id: 'muster' }, squadRallied: { id: 'hornCall', gain: 0.7 }, squadBroken: { id: 'low' }, horseLost: { id: 'low' },
  built: { id: 'strum' }, claimed: { id: 'strum' }, scouted: { id: 'strum', gain: 0.8 }, gear: { id: 'coins' }, caravan: { id: 'coins' }, caravanLost: { id: 'low' },
  lordDown: { id: 'hornWin', gain: 0.7 }, lordThrown: { id: 'hornWin', gain: 0.5 }, lordTaken: { id: 'hornWin' }, lordSign: { id: 'low' }, lordEscaped: { id: 'alarm' }, lordFreed: { id: 'strum' },
  plundered: { id: 'low' }, villagerTaken: { id: 'low' }, villagerFreed: { id: 'strum' }, hunger: { id: 'low' }, villagerLeft: { id: 'low' }, deserted: { id: 'low' }, regionLost: { id: 'low' }, starved: { id: 'low' }, scoutLost: { id: 'low' }, keepFallen: { id: 'low' },
  fire: { id: 'alarm' }, buried: { id: 'bell' }, town: { id: 'page' }, denied: { id: 'no' },
};
/** The same news again within this long (s) keeps quiet. */
const HUSH: Partial<Record<EventType, number>> = { fire: 20, called: 1, denied: 0.2, raidSpotted: 8, built: 4, town: 1 };

/** The clips that strike something: how long, when in them the blow lands, and what it sounds like. The times are tools/people/acts.ts's. */
export const BLOWS: Readonly<Record<number, { seconds: number; at: readonly number[]; id: ShotId; gain?: number; rate?: number }>> = {
  [VCLIP.chop]: { seconds: 1.7, at: [0.7], id: 'axe' },
  [VCLIP.hammer]: { seconds: 1.8, at: [0.3, 0.6], id: 'hammer' },
  [VCLIP.pick]: { seconds: 1.8, at: [0.74], id: 'pick' },
  [VCLIP.smith]: { seconds: 1.5, at: [0.38, 0.56], id: 'anvil' },
  [VCLIP.beat]: { seconds: 1.4, at: [0.27, 0.54], id: 'anvil', gain: 0.5, rate: 1.12 },
};

const middle = (b: Pick<Building, 'kind' | 'x' | 'y'>): [number, number] => [(b.x + BUILDINGS[b.kind].size / 2) * TILE, (b.y + BUILDINGS[b.kind].size / 2) * TILE];
const mounted = (s: SimState, u: Unit): boolean => u.role === 'rider' || (u.kind === 'general' && s.general.mounted) || (u.kind === 'soldier' && s.squads.some((q) => q.id === u.squad && q.type === 'cavalry'));

/** What else the drawing knows. */
export interface Seen {
  /** Seconds of animation, as the bodies' clips count them. */
  time: number;
  body?(id: number): Doing | undefined;
  /** 19: what was put down or fell since the last call, each as it lands (render/falling.ts). */
  falling?: readonly Cue[];
  /** Who has just gone down, oldest first. */
  fallen?: readonly { id: number; x: number; z: number }[];
}

export class Ears {
  private s: SimState | null = null;
  private tick = -1;
  private seq = 0;
  private hp = new Map<number, number>();
  private walls = new Map<number, { b: Building; hp: number; x: number; z: number; work: number; up: number }>();
  private arrows = new Map<number, [number, number]>();
  private shots = new Map<number, true>();
  private bolts = new Set<number>();
  private strikes = new Set<number>();
  private bursts = '';
  private down = new Set<number>();
  private blows = new Map<number, number>();
  private news = new Map<EventType, number>();
  private gen = { swing: 0, hit: 0, hurt: 0, block: 0, blow: -1, logs: 0, x: 0, z: 0, went: 0 };

  /** The sounds since the last call. The first look at a town is silent: nothing has just happened in it. */
  hear(s: SimState, l: Listener, seen: Seen): Cue[] {
    const out: Cue[] = [];
    const fresh = this.s !== s || s.tick < this.tick;
    if (fresh) {
      this.hp.clear(); this.walls.clear(); this.arrows.clear(); this.shots.clear(); this.bolts.clear(); this.strikes.clear(); this.down.clear(); this.blows.clear(); this.news.clear();
      this.seq = s.eventSeq;
      this.s = s;
    }
    // Building while paused moves no ticks, but still makes a sound.
    if (fresh || s.tick !== this.tick || s.eventSeq !== this.seq || s.buildings.length !== this.walls.size) this.compare(s, fresh, out);
    this.tick = s.tick;
    this.work(s, l, seen, out);
    out.push(...(seen.falling ?? []));
    for (const f of seen.fallen ?? []) if (!this.down.has(f.id)) {
      this.down.add(f.id);
      if (!fresh) out.push({ id: 'fall', x: f.x, z: f.z });
    }
    if (this.down.size > 600) this.down = new Set((seen.fallen ?? []).map((f) => f.id));
    return fresh ? [] : out;
  }

  private compare(s: SimState, fresh: boolean, out: Cue[]): void {
    for (const e of s.events) {
      if (e.seq <= this.seq) continue;
      const cue = NEWS[e.type], last = this.news.get(e.type);
      // The same word is used for a band going home with what it came for: no horn for that.
      if (e.type === 'raidSpotted' && !s.raids.some((r) => !r.done && !r.leaving)) continue;
      if (cue && (last === undefined || s.tick - last >= (HUSH[e.type] ?? 2) * TICK_HZ)) out.push(cue);
      this.news.set(e.type, s.tick);
    }
    this.seq = s.eventSeq;

    // Shots in the air, and coming down.
    const air = new Map<number, [number, number]>();
    for (const a of s.arrows) {
      air.set(a.id, [a.x, a.z]);
      if (!this.arrows.has(a.id)) out.push({ id: a.by === 'stone' || a.by === 'torch' ? 'sling' : 'bow', x: a.x, z: a.z });
    }
    for (const [id, [x, z]] of this.arrows) if (!air.has(id)) out.push({ id: 'arrowHit', x, z });
    this.arrows = air;
    const bolts = new Set(s.bolts.map((b) => b.id));
    for (const b of s.bolts) if (!this.bolts.has(b.id)) out.push({ id: 'crossbow', x: b.x, z: b.z, gain: b.heavy ? 1.4 : 1, rate: b.heavy ? 0.8 : 1 });
    this.bolts = bolts;
    const shots = new Map<number, true>();
    for (const e of s.shots) {
      shots.set(e.id, true);
      if (!this.shots.has(e.id)) out.push({ id: e.kind, x: e.x, z: e.z });
    }
    this.shots = shots;
    for (const b of s.bursts) if (!this.bursts.includes(`${b.x},${b.z},${b.tick};`)) out.push({ id: 'boulder', x: b.x, z: b.z });
    this.bursts = s.bursts.map((b) => `${b.x},${b.z},${b.tick};`).join('');
    for (const k of s.strikes) if (!this.strikes.has(k.id)) out.push({ id: 'thunder' });
    this.strikes = new Set(s.strikes.map((k) => k.id));

    // Blows on people: steel on steel, on a shield, or neither.
    const hp = new Map<number, number>();
    const walled = new Set(s.squads.filter((q) => q.stance === 'shields').map((q) => q.id));
    for (const u of s.units) {
      hp.set(u.id, u.hp);
      const was = this.hp.get(u.id);
      if (was === undefined || was - u.hp < 1 || u.kind === 'general') continue;
      const h = hash2(u.id, s.tick);
      const id: ShotId = u.kind === 'ram' ? 'hackWood' : u.kind === 'villager' || u.kind === 'scout' ? 'flesh' : walled.has(u.squad) ? 'shield' : h < 0.45 ? 'clash' : h < 0.75 ? 'shield' : 'flesh';
      out.push({ id, x: u.x, z: u.z });
    }
    this.hp = hp;

    // Buildings: hacked at and finished. (Put down and brought down: `seen.falling`.)
    const walls: typeof this.walls = new Map();
    for (const b of s.buildings) {
      const was = this.walls.get(b.id), [x, z] = was ? [was.x, was.z] : middle(b);
      walls.set(b.id, { b, hp: b.hp, x, z, work: b.work, up: b.up });
      if (!was) continue;
      const lost = was.hp - b.hp;
      if (lost >= 1 && b.fire === 0) {
        const rammed = s.units.some((u) => u.kind === 'ram' && u.engine === 'ram' && Math.hypot(u.x - x, u.z - z) < 7);
        out.push({ id: rammed && lost >= 8 ? 'ram' : isStone(b) ? 'hackStone' : 'hackWood', x, z });
      }
      if ((was.work > 0 && b.work === 0) || (was.up > 0 && b.up === 0)) out.push({ id: 'hammer', x, z, gain: 1.4, rate: 0.8 });
    }
    this.walls = walls;

    // The general.
    const g = s.general, u = g.unit >= 0 ? s.units.find((o) => o.id === g.unit) : undefined, was = this.gen;
    if (u && !fresh) {
      const here = { x: u.x, z: u.z };
      if (g.swingTick !== was.swing && g.weapon !== 'bow' && g.weapon !== 'crossbow') out.push({ id: 'swing', ...here });
      if (g.hitTick !== was.hit) out.push({ id: hash2(g.hitTick, 3) < 0.5 ? 'clash' : 'flesh', ...here, gain: 1.4 });
      if (g.blockTick !== was.block) out.push({ id: 'shield', ...here, gain: 1.4 });
      if (g.hurtTick !== was.hurt) out.push({ id: 'hurt', ...here });
      if (g.tool === 'hammer' && g.blow >= 0 && g.blow !== was.blow && Math.floor((g.blow + 1) / TICK_HZ) !== Math.floor((was.blow + 1) / TICK_HZ)) out.push({ id: 'hammer', ...here, gain: 1.3 });
      // 20: his hatchet, as each blow lands.
      if (g.tool === 'hatchet' && g.blow !== was.blow && g.blow % HANDWORK.blow === Math.round(HANDWORK.blow * HANDWORK.logs.lands)) out.push({ id: 'axe', ...here, gain: 1.3 });
      // Logs put down (shouldered, they make no sound of their own).
      if (was.logs > g.logs) out.push({ id: 'place', ...here, gain: 0.7, rate: 1.25 });
      const d = Math.hypot(u.x - was.x, u.z - was.z);
      const went = d < 3 ? was.went + d : 0, stride = g.mounted ? 1.5 : 1.05;
      if (went >= stride) {
        const t = Math.floor(u.z / TILE) * GRID + Math.floor(u.x / TILE);
        const hard = u.up || u.tw >= 0 || s.cobbles.includes(t);
        out.push({ id: g.mounted ? 'hoof' : hard ? 'stepStone' : seasonOf(s.tick) === 'winter' ? 'stepSnow' : 'step', ...here });
      }
      this.gen = { swing: g.swingTick, hit: g.hitTick, hurt: g.hurtTick, block: g.blockTick, blow: g.blow, logs: g.logs, x: u.x, z: u.z, went: went >= stride ? went % stride : went };
    } else this.gen = { swing: g.swingTick, hit: g.hitTick, hurt: g.hurtTick, block: g.blockTick, blow: g.blow, logs: g.logs, x: u?.x ?? 0, z: u?.z ?? 0, went: 0 };
  }

  /** Hammers, axes and picks, as each blow is seen to land. */
  private work(s: SimState, l: Listener, seen: Seen, out: Cue[]): void {
    if (!seen.body) return;
    const far = l.reach * 3;
    for (const u of s.units) {
      if (u.kind !== 'villager' || Math.abs(u.x - l.x) > far || Math.abs(u.z - l.z) > far) continue;
      const b = seen.body(u.id), w = b && BLOWS[b.shown];
      if (!w) { this.blows.delete(u.id); continue; }
      const turns = ((seen.time - b.start) * b.rate) / w.seconds;
      let n = 0;
      for (const at of w.at) n += Math.floor(turns - at);
      const was = this.blows.get(u.id);
      this.blows.set(u.id, n);
      if (was !== undefined && n - was === 1) out.push({ id: w.id, x: u.x, z: u.z, gain: w.gain, rate: w.rate });
    }
  }
}

/** Metres to the nearest river, creek or pond from every tile, worked out once for a valley. */
let waterFor: Valley | null = null;
let water: { d: Uint16Array; to: Int32Array } | null = null;
export function nearestWater(v: Valley, x: number, z: number): { d: number; x: number; z: number } | null {
  if (waterFor !== v) {
    const d = new Uint16Array(GRID * GRID).fill(65535), to = new Int32Array(GRID * GRID).fill(-1);
    // 13b: plain numbers in a fixed list: this was a 30 ms frame on a slow Mac.
    const list = new Int32Array(GRID * GRID);
    let n = 0;
    const wet = (t: number): void => { if (d[t]) { d[t] = 0; to[t] = t; list[n++] = t; } };
    v.riverOf.forEach((r, t) => { if (r) wet(t); });
    for (const c of v.creeks) c.forEach(wet);
    for (let i = 0; i < n; i++) {
      const t = list[i]!, tx = t % GRID, far = d[t]! + 1, near = to[t]!;
      if (tx > 0 && d[t - 1] === 65535) (d[t - 1] = far), (to[t - 1] = near), (list[n++] = t - 1);
      if (tx < GRID - 1 && d[t + 1] === 65535) (d[t + 1] = far), (to[t + 1] = near), (list[n++] = t + 1);
      if (t >= GRID && d[t - GRID] === 65535) (d[t - GRID] = far), (to[t - GRID] = near), (list[n++] = t - GRID);
      if (t < GRID * (GRID - 1) && d[t + GRID] === 65535) (d[t + GRID] = far), (to[t + GRID] = near), (list[n++] = t + GRID);
    }
    waterFor = v;
    water = { d, to };
  }
  const tx = Math.floor(x / TILE), ty = Math.floor(z / TILE);
  if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) return null;
  const t = water!.to[ty * GRID + tx]!;
  if (t < 0) return null;
  const wx = ((t % GRID) + 0.5) * TILE, wz = (Math.floor(t / GRID) + 0.5) * TILE;
  return { d: Math.hypot(wx - x, wz - z), x: wx, z: wz };
}

export interface Around { sky: Pick<Sky, 'cloud' | 'gloom' | 'rain' | 'snow'>; season: Season; hour: number; valley: Valley }
export type Beds = Record<LoopId, number>;

const been = new Map<number, [number, number]>();
/** How loud each of the sounds that go on is now, 0 to about 1. Called a few times a second. */
export function beds(s: SimState, l: Listener, a: Around, moving: boolean): Beds {
  const near = (x: number, z: number): number => place(l, x, z).gain;
  let folk = 0, fight = 0, horses = 0;
  const now = new Map<number, [number, number]>();
  for (const u of s.units) {
    if (u.hp <= 0) continue;
    if (u.kind === 'villager') { if (u.task !== 'sheltered' && a.hour > 5.5 && a.hour < 22) folk += near(u.x, u.z); continue; }
    if ((u.kind === 'raider' || u.kind === 'soldier') && u.attackCd > 0) fight += near(u.x, u.z);
    if (mounted(s, u)) {
      const was = been.get(u.id);
      if (moving && was && Math.hypot(u.x - was[0], u.z - was[1]) > 0.5) horses += near(u.x, u.z);
      now.set(u.id, [u.x, u.z]);
    }
  }
  been.clear();
  for (const [k, v] of now) been.set(k, v);
  let fire = 0;
  for (const b of s.buildings) if (b.fire > 0) fire += near(...middle(b)) * (0.4 + 0.6 * b.fire);
  for (const w of s.wild) for (const { t } of w.burning) fire += near(((t % GRID) + 0.5) * TILE, (Math.floor(t / GRID) + 0.5) * TILE) * 0.2;
  const w = nearestWater(a.valley, l.x, l.z);
  const t = Math.min(GRID * GRID - 1, Math.max(0, Math.floor(l.z / TILE) * GRID + Math.floor(l.x / TILE)));
  const winter = a.season === 'winter', wild = Math.max(a.sky.snow, a.sky.gloom);
  // Up high there is more wind and less of everything else.
  const high = 1 - l.near;
  const crowd = (n: number, full: number): number => Math.min(1, Math.sqrt(n / full));
  const storm = Math.max(0, (a.sky.rain - 0.6) / 0.4);
  // Birds and crickets keep still in the rain and near a fight.
  const calm = Math.max(0, 1 - a.sky.rain * 2.5) * (fight > 0 ? 0.25 : 1) * (0.3 + 0.7 * l.near);
  const woods = a.valley.woods[t] ?? 0, day = Math.min(1, Math.max(0, a.hour - 4.5), Math.max(0, 20.5 - a.hour)), dawn = a.hour < 9 ? 1 : 0.6;
  const dark = Math.min(1, Math.max(0, a.hour - 20, 5 - a.hour));
  return {
    wind: winter ? 0.25 : Math.min(1, 0.45 + 0.35 * a.sky.cloud + 0.4 * high),
    gale: winter ? Math.min(1, 0.4 + 0.6 * wild + 0.2 * high) : 0.6 * storm,
    leaves: winter ? 0 : (0.3 + 0.7 * woods) * l.near * (a.season === 'autumn' ? 1 : 0.8),
    rain: a.sky.rain * (1 - storm) * 1.4 * (0.6 + 0.4 * l.near),
    storm: storm * (0.6 + 0.4 * l.near),
    river: w && !(winter && a.sky.snow > 0.9) ? near(w.x, w.z) : 0,
    fire: Math.min(1, Math.sqrt(fire)),
    murmur: folk < 1.2 ? 0 : crowd(folk - 1.2, 24),
    melee: fight < 1 ? 0 : crowd(fight, 16),
    birdsong: winter ? 0 : calm * day * dawn * (0.5 + 0.5 * woods) * (a.season === 'autumn' ? 0.3 : 1),
    crickets: a.season === 'summer' ? calm * dark : a.season === 'autumn' ? calm * dark * 0.35 : 0,
    hooves: horses > 0 ? crowd(horses, 6) : 0,
  };
}

/** The birds and beasts of the hour, one call at a time: which, or none. `dice`: 0 to 1. */
export function wildCall(a: Around, dice: number): ShotId | null {
  if (a.sky.rain > 0.3 || a.sky.snow > 0.6) return null;
  const night = a.hour < 5 || a.hour > 20.5;
  if (night && a.season === 'spring' && dice >= 0.6) return 'nightingale';
  if (night) return a.season === 'winter' ? (dice < 0.5 ? 'owl' : null) : dice < 0.4 ? 'owl' : a.season !== 'autumn' ? 'frog' : null;
  if (a.season === 'winter') return dice < 0.6 ? 'crow' : null;
  if (a.season === 'autumn') return dice < 0.7 ? 'crow' : 'pigeon';
  return dice < 0.6 ? 'songbird' : a.season === 'spring' && dice < 0.75 ? 'cuckoo' : dice < 0.95 ? 'pigeon' : 'crow';
}

/** Which music fits: the raid's while men are coming at the town, otherwise the season's. */
export function pieceFor(s: SimState, season: Season): PieceId {
  if (s.outcome === 'won') return 'menu';
  const raid = s.raids.some((r) => !r.done && r.alive > 0 && r.seen && r.near && !r.broke && !r.leaving && (r.siege === 0 || r.phase === 'assault'));
  return raid && s.outcome === 'playing' ? 'danger' : season;
}
