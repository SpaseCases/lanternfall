// M12: how loud every sound is, how many takes it has, and `make`, which draws one ready to play. Loudness
// is as the ear weighs it (dBA, the loudest eighth of a second; a loop as a whole), measured and
// set here, so the numbers below are what the game plays, not guesses. Combat sits on top (owner), then
// building and the town, then the land; music lies under all of it.

import { db, loudness, peak, type Buf } from './dsp.ts';
import { drawLoop, type DrawnLoop } from './loops.ts';
import { drawShot, type DrawnId } from './shots.ts';

export const RATE = { shot: 32000, loop: 24000 } as const;
/** Recorded sounds (tools/sound-import.ts cuts them at these levels; their takes are in data/soundCuts.ts): fighting, horns, shouting, songbirds. */
export const RECORDED = {
  hornTown: -19, hornRaid: -18, hornWin: -20, bow: -30, crossbow: -29, ballista: -23, catapult: -22, arrowHit: -30, clash: -24, shield: -24, flesh: -26, fall: -28, swing: -31, hurt: -22,
  hackWood: -25, hackStone: -25, ram: -20, boulder: -20, collapse: -18, cheer: -22, charge: -22, songbird: -36, nightingale: -36,
} as const;
export const RECORDED_LOOP = { melee: -29, crickets: -41, birdsong: -43 } as const;
export type RecordedId = keyof typeof RECORDED;
export type RecordedLoop = keyof typeof RECORDED_LOOP;
export type ShotId = DrawnId | RecordedId;
export type LoopId = DrawnLoop | RecordedLoop;
/** The sounds drawn in code: loudness (dBA) close by, and takes. */
export const SHOT: Record<DrawnId, readonly [level: number, takes: number]> = {
  hornCall: [-23, 1], muster: [-25, 1], sling: [-32, 3],
  hammer: [-30, 5], axe: [-29, 4], pick: [-31, 4], anvil: [-31, 4], place: [-27, 3], placeStone: [-27, 3], knockDown: [-23, 3],
  gravel: [-28, 3], gravelUp: [-29, 3], treeCrack: [-26, 3], treeDown: [-24, 3],
  strum: [-28, 1], low: [-29, 1], no: [-31, 1], click: [-36, 3], page: [-34, 2], coins: [-31, 1], bell: [-26, 1], alarm: [-21, 1],
  hoof: [-30, 4], step: [-36, 5], stepStone: [-35, 5], stepSnow: [-35, 4],
  thunder: [-20, 3], pigeon: [-40, 2], cuckoo: [-41, 1], owl: [-39, 2], crow: [-41, 3], frog: [-43, 3],
};
export const LOOP: Record<DrawnLoop, number> = { wind: -43, leaves: -46, gale: -38, rain: -37, storm: -33, river: -39, fire: -31, murmur: -38, hooves: -31 };
/** The music: recorded pieces (public/sound/<name>.ogg, all cut to TRACK_LEVEL), and how loud each plays. A season with two takes them in turn. */
export type PieceId = 'menu' | 'spring' | 'summer' | 'autumn' | 'winter' | 'danger';
export const TRACK_LEVEL = -21;
export const PIECE: Record<PieceId, { level: number; tracks: readonly string[] }> = {
  menu: { level: -23, tracks: ['kings-feast'] },
  spring: { level: -31, tracks: ['bards-tale'] },
  summer: { level: -31, tracks: ['market-day', 'minstrel-dance'] },
  autumn: { level: -31, tracks: ['harvest-season'] },
  winter: { level: -32, tracks: ['old-tower-inn', 'exploration'] },
  danger: { level: -28, tracks: ['battle'] },
};

export type Order = { kind: 'shot'; id: DrawnId; take: number } | { kind: 'loop'; id: DrawnLoop };
export interface Made { rate: number; channels: Buf[] }

/** Never past this peak, whatever the loudness asks. */
const CEILING = 0.89;
/** A heavy hit may lean this far into the ceiling: it rounds off instead of clipping, and carries better on small speakers. */
const LEAN = 2.8;
export function level(channels: Buf[], sr: number, want: number, whole: boolean): Buf[] {
  const loud = (cs: Buf[]): number => 10 * Math.log10(cs.reduce((s, c) => s + 10 ** (loudness(c, sr, whole) / 10), 0) / cs.length);
  const top = Math.max(1e-9, ...channels.map(peak));
  let k = db(want - loud(channels));
  if (k * top <= CEILING * 0.7) {
    for (const c of channels) for (let i = 0; i < c.length; i++) c[i]! *= k;
    return channels;
  }
  const round = (): Buf[] => channels.map((c) => c.map((v) => CEILING * Math.tanh((v * k) / CEILING)));
  let out = round();
  for (let i = 0; i < 4; i++) {
    k = Math.min(k * db(want - loud(out)), (LEAN * CEILING) / top);
    out = round();
  }
  return out;
}
export function make(o: Order): Made {
  if (o.kind === 'shot') return { rate: RATE.shot, channels: level([drawShot(o.id, RATE.shot, o.take)], RATE.shot, SHOT[o.id][0], false) };
  return { rate: RATE.loop, channels: level([drawLoop(o.id, RATE.loop)], RATE.loop, LOOP[o.id], true) };
}
