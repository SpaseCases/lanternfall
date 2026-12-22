// 7g: the pig, the sheep and the chicken with their movements, ready for the game's files (tools/bake-animals.ts) and for
// the motion check (tools/farm-motion.ts).
import { SLOTS } from './animals.ts';
import type { Baked } from './crowdFile.ts';
import { buildPig, buildSheep, PIGS, SHEEP, type Made } from './farm.ts';
import { bakeMoves, pigMoves, sheepMoves, type Move } from './farmMoves.ts';
import type { V3 } from '../people/mesh.ts';

export interface Moving {
  made: Made; baked: Baked; moves: Partial<Record<string, Move>>; miss: Record<string, number>;
  /** 1 for an animal about a metre long. */ size: number;
  /** Pieces that are skins; which limb a bone belongs to; limbs that may crease against each other where they join. */
  skins: Set<string>; limb: (bone: string) => string; crease: (a: string, b: string) => boolean;
  /** Each foot's bone, and where its sole is. */
  feet: Record<string, number>; soleOf: (posed: ArrayLike<number>, bone: number, rest: ArrayLike<number>) => V3;
  /** The largest change of pace allowed in one frame, metres. */ jerk: number;
}
/** Colours by animal; the first is the one the plain name stands for. */
export const FARM_MOVES: Record<string, Record<string, () => Made>> = {
  pig: Object.fromEntries(Object.entries(PIGS).map(([n, c]) => [n, () => buildPig(c)])),
  sheep: Object.fromEntries(Object.entries(SHEEP).map(([n, c]) => [n, () => buildSheep(c)])),
};
/** Colours of one shape move alike, so their files can share the frames: the first of the shape is the one solved. */
const shapeOf = (kind: string, colour: string): string => (colour === 'ram' ? 'ram' : Object.keys(FARM_MOVES[kind]!)[0]!);
const solved = new Map<string, { moves: Partial<Record<string, Move>>; b: ReturnType<typeof bakeMoves> }>();
function movesOf(kind: string, colour: string): { moves: Partial<Record<string, Move>>; b: ReturnType<typeof bakeMoves> } {
  const shape = shapeOf(kind, colour), k = `${kind} ${shape}`, had = solved.get(k);
  if (had) return had;
  const m = FARM_MOVES[kind]![shape]!(), moves = kind === 'pig' ? pigMoves(m) : sheepMoves(m), out = { moves, b: bakeMoves(m, moves, SLOTS) };
  solved.set(k, out);
  return out;
}
const quadLimb = (b: string): string => (/^(neck|head|ear)/.test(b) ? 'head' : /^tail/.test(b) ? 'tail' : /^(body|hind|chest|scap)/.test(b) ? 'trunk' : `${/humerus|femur/.test(b) ? 'thigh' : 'leg'} ${/_h[lr]$|femur|tibia/.test(b) ? 'hind' : 'fore'} ${b.at(-1)}`);
export function farmBake(kind: string, colour: string): Moving {
  const made = FARM_MOVES[kind]![colour]!(), { moves, b } = movesOf(kind, colour);
  const sk = made.skeleton!, feet = Object.fromEntries((['fl', 'fr', 'hl', 'hr'] as const).map((l) => [l, made.bones.indexOf(`hoof_${l}`)]));
  return {
    made, moves, miss: b.miss, baked: { ...made.baked, frames: b.frames, clips: b.clips }, size: 1, feet, jerk: 0.05,
    skins: new Set(['skin', 'snout', 'head', 'fleece', 'legs']), limb: quadLimb,
    crease: (a, c) => { const leg = (x: string): string => x.replace(/^(thigh|leg) /, ''); return leg(a) === leg(c) || a === 'trunk' || c === 'trunk'; },
    // The toe: the sole's foremost corner as it stands.
    soleOf: (() => { const toe = new Map<number, number>(); return (p, bone, rest) => { let i = toe.get(bone); if (i === undefined) { const l = Object.keys(feet).find((k) => feet[k] === bone) as 'fl', t = sk.toe[l]; let d = 9; for (let k = 0; k < rest.length / 3; k++) { const e = Math.hypot(rest[k * 3]! - t.x, rest[k * 3 + 1]!, rest[k * 3 + 2]! - t.z); if (e < d) (d = e), (i = k); } toe.set(bone, i!); } return [p[i! * 3]!, p[i! * 3 + 1]!, p[i! * 3 + 2]!]; }; })(),
  };
}
