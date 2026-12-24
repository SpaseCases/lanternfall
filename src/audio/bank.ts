// M12: how loud every sound is, how many takes it has, and `make`, which draws one ready to play. Loudness
// is as the ear weighs it (dBA, the loudest eighth of a second; a loop or a piece as a whole), measured and
// set here, so the numbers below are what the game plays, not guesses. Combat sits on top (owner), then
// building and the town, then the land; music lies under all of it.

import { db, loudness, peak, type Buf } from './dsp.ts';
import { drawLoop, type LoopId } from './loops.ts';
import { drawPiece, type PieceId } from './music.ts';
import { drawShot, type ShotId } from './shots.ts';

export type { LoopId } from './loops.ts';
export type { PieceId } from './music.ts';
export type { ShotId } from './shots.ts';

export const RATE = { shot: 32000, loop: 24000, music: 24000 } as const;
/** Loudness (dBA) of each one-shot close by, and its takes. */
export const SHOT: Record<ShotId, readonly [level: number, takes: number]> = {
  hornTown: [-17, 1], hornRaid: [-17.8, 1], hornWin: [-18, 1], hornCall: [-23, 1], muster: [-25, 1],
  bow: [-31, 4], sling: [-32, 3], ballista: [-24.5, 2], catapult: [-22.5, 2], arrowHit: [-31, 4],
  clash: [-24, 6], shield: [-25, 4], flesh: [-26, 4], fall: [-28, 3], swing: [-31, 3], hurt: [-22, 2],
  hackWood: [-25, 4], hackStone: [-25, 4], ram: [-24, 3], boulder: [-24.5, 2], collapse: [-18, 2], cheer: [-21, 1], charge: [-21, 1],
  hammer: [-30, 5], axe: [-29, 4], pick: [-31, 4], anvil: [-31, 4], place: [-27, 3], placeStone: [-27, 3], knockDown: [-25, 2],
  strum: [-28, 1], low: [-29, 1], no: [-31, 1], click: [-36, 3], page: [-34, 2], coins: [-31, 1], bell: [-26, 1], alarm: [-21, 1],
  hoof: [-30, 4], step: [-36, 5], stepStone: [-35, 5], stepSnow: [-35, 4],
  thunder: [-20, 3], pigeon: [-40, 2], cuckoo: [-41, 1], owl: [-39, 2], crow: [-41, 3], frog: [-43, 3],
};
export const LOOP: Record<LoopId, number> = { wind: -43, leaves: -46, gale: -38, rain: -37, storm: -33, river: -39, fire: -31, murmur: -38, melee: -29, hooves: -31 };
export const PIECE: Record<PieceId, number> = { menu: -23, spring: -33, summer: -33, autumn: -33, winter: -34, danger: -30 };

export type Order = { kind: 'shot'; id: ShotId; take: number } | { kind: 'loop'; id: LoopId } | { kind: 'piece'; id: PieceId; seed: number };
export interface Made { rate: number; channels: Buf[] }

/** Never past this peak, whatever the loudness asks. */
const CEILING = 0.89;
/** A heavy hit may lean this far into the ceiling: it rounds off instead of clipping, and carries better on small speakers. */
const LEAN = 2.8;
function level(channels: Buf[], sr: number, want: number, whole: boolean): Buf[] {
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
  if (o.kind === 'loop') return { rate: RATE.loop, channels: level([drawLoop(o.id, RATE.loop)], RATE.loop, LOOP[o.id], true) };
  return { rate: RATE.music, channels: level(drawPiece(o.id, RATE.music, o.seed), RATE.music, PIECE[o.id], true) };
}
