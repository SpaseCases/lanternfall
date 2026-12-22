// 7g: the pig, the sheep and the chicken with their movements, ready for the game's files (tools/bake-animals.ts) and for
// the motion check (tools/farm-motion.ts).
import { SLOTS } from './animals.ts';
import type { Baked } from './crowdFile.ts';
import { buildChicken, buildPig, buildSheep, CHICKENS, PIGS, SHEEP, type Made } from './farm.ts';
import { bakeMoves, pigMoves, sheepMoves, type Move } from './farmMoves.ts';
import { fowlMoves, fowlPose, type FowlMoment } from './fowlMoves.ts';
import type { V3 } from '../people/mesh.ts';

export interface Moving {
  made: Made; baked: Baked; moves: Partial<Record<string, Move>>; miss: Record<string, number>;
  /** 1 for an animal about a metre long. */ size: number;
  /** Pieces that are skins; which limb a bone belongs to; limbs that may crease against each other where they join. */
  skins: Set<string>; limb: (bone: string) => string; crease: (a: string, b: string) => boolean;
  /** Each foot's bone, and where its sole is. */
  feet: Record<string, number>; soleOf: (posed: ArrayLike<number>, bone: number, rest: ArrayLike<number>) => V3;
  /** Pieces that may leave the skin they lie on (a wing opening): they must stay joined to it, and no more of them may be inside it than at rest. */ opens?: Set<string>;
  /** How much further a piece may go into its own skin where its joint folds, metres. */ folds?: Record<string, number>;
  /** Feathers that lie over one another and the skin under them: these may shuffle up to a centimetre along each other (how deep they go is measured apart). */ coat?: RegExp;
  /** Corners of a part that swings open from its root (a fish's paired fins), where they are at rest: the blade may lift off the skin it lay against; its root may not. */ blade?: (piece: string, rest: V3) => boolean;
  /** Movements made in the water, where there is no ground to go under (fish). */ swims?: Set<string>;
  /** The largest change of pace allowed in one frame, metres. */ jerk: number;
}
/** Colours by animal; the first is the one the plain name stands for. */
export const FARM_MOVES: Record<string, Record<string, () => Made>> = {
  pig: Object.fromEntries(Object.entries(PIGS).map(([n, c]) => [n, () => buildPig(c)])),
  sheep: Object.fromEntries(Object.entries(SHEEP).map(([n, c]) => [n, () => buildSheep(c)])),
  chicken: Object.fromEntries(Object.entries(CHICKENS).map(([n, c]) => [n, () => buildChicken(c)])),
};
/** Colours of one shape move alike, so their files can share the frames: the first of the shape is the one solved. */
const shapeOf = (kind: string, colour: string): string => (colour === 'ram' || colour === 'cock' ? colour : Object.keys(FARM_MOVES[kind]!)[0]!);
const solved = new Map<string, { moves: Partial<Record<string, Move>>; b: ReturnType<typeof bakeMoves> }>();
function movesOf(kind: string, colour: string): { moves: Partial<Record<string, Move>>; b: ReturnType<typeof bakeMoves> } {
  const shape = shapeOf(kind, colour), k = `${kind} ${shape}`, had = solved.get(k);
  if (had) return had;
  const m = FARM_MOVES[kind]![shape]!(), moves = (kind === 'pig' ? pigMoves(m) : kind === 'sheep' ? sheepMoves(m) : fowlMoves(m)) as Partial<Record<string, Move>>, out = { moves, b: bakeMoves(m, moves, SLOTS, kind === 'chicken' ? (q, o: FowlMoment) => fowlPose(q, o) : undefined) };
  solved.set(k, out);
  return out;
}
const quadLimb = (b: string): string => (/^(neck|head|ear)/.test(b) ? 'head' : /^tail/.test(b) ? 'tail' : /^(body|hind|chest|scap)/.test(b) ? 'trunk' : `${/humerus|femur/.test(b) ? 'thigh' : 'leg'} ${/_h[lr]$|femur|tibia/.test(b) ? 'hind' : 'fore'} ${b.at(-1)}`);
export function farmBake(kind: string, colour: string): Moving {
  const made = FARM_MOVES[kind]![colour]!(), { moves, b } = movesOf(kind, colour);
  const base = { made, moves, miss: b.miss, baked: { ...made.baked, frames: b.frames, clips: b.clips } };
  /** The corner that stands nearest a spot on the ground, for each foot; its height is from where it stood. */
  const soles = (spot: Record<number, [number, number]>): Moving['soleOf'] => { const at = new Map<number, number>(); return (p, bone, rest) => { let i = at.get(bone); if (i === undefined) { let d = 9; const [x, z] = spot[bone]!; for (let k = 0; k < rest.length / 3; k++) { const e = Math.hypot(rest[k * 3]! - x, rest[k * 3 + 1]!, rest[k * 3 + 2]! - z); if (e < d) (d = e), (i = k); } at.set(bone, i!); } return [p[i! * 3]!, p[i! * 3 + 1]! - rest[i! * 3 + 1]!, p[i! * 3 + 2]!]; }; };
  if (kind === 'chicken') {
    const f = made.joints!.foot_l!, l = made.bones.indexOf('foot_l'), r = made.bones.indexOf('foot_r');
    return { ...base, size: 0.36, jerk: 0.05, opens: new Set(['wing', 'wing feather']), folds: { shank: 0.016, hackle: 0.004 }, coat: /^(hackle|ear lobe|wing feather|body:head|body:trunk|skull:head)$/, feet: { l, r }, soleOf: soles({ [l]: [f[0], f[2] + 0.03], [r]: [-f[0], f[2] + 0.03] }), skins: new Set(['body', 'skull']), limb: (x) => (/^(neck|head|beak)/.test(x) ? 'head' : /^(body|tail|wing)/.test(x) ? 'trunk' : `leg ${x.at(-1)}`), crease: (a, c) => a === 'trunk' || c === 'trunk' };
  }
  const sk = made.skeleton!, feet = Object.fromEntries((['fl', 'fr', 'hl', 'hr'] as const).map((l) => [l, made.bones.indexOf(`hoof_${l}`)]));
  return {
    ...base, size: 1, feet, jerk: 0.05,
    skins: new Set(['skin', 'snout', 'head', 'fleece', 'legs']), limb: quadLimb,
    crease: (a, c) => { const leg = (x: string): string => x.replace(/^(thigh|leg) /, ''); return leg(a) === leg(c) || a === 'trunk' || c === 'trunk'; },
    soleOf: soles(Object.fromEntries((['fl', 'fr', 'hl', 'hr'] as const).map((l) => [feet[l]!, [sk.toe[l].x, sk.toe[l].z]]))),
  };
}
