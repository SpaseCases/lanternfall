// The crowd cast's variants and colours (4b part 2, render-only). Each role has a few baked
// bodies (tools/bake/cast.ts); a unit's id picks its body and its colours, so the same unit
// always looks the same. Colours fill the bodies' tint slots (src/render/crowd.ts): cloth A,
// cloth B, hair, skin. Knights also wear the player's crest (src/render/crest.ts).

import { packTint } from './crowd.ts';
import { bodyHash, RAIDER_BODIES } from '../sim/lights.ts';

export type Role = 'raider' | 'knight' | 'villager';

/** Bodies per role and how often each is picked (weights). */
export const BODIES: Record<Role, [string, number][]> = {
  // 7i: the sim decides who carries a torch at night (a lit raider is easier to shoot), so the raiders' bodies live there.
  raider: RAIDER_BODIES,
  knight: [
    ['knight', 4],
    ['knight-sergeant', 4],
    ['knight-captain', 1],
  ],
  villager: [
    ['villager', 4],
    ['villager-woman', 4],
    ['villager-old', 2],
    ['villager-girl', 3],
  ],
};

/**
 * The torch-carrying body for a raider body at night. 4c: bodies not listed (brute, chief) carry
 * none and keep their own body; with `id % 3` that's about 23% of raiders (was 33%).
 */
export const TORCH_BODY: Record<string, string> = { raider: 'raider-torch', 'raider-scout': 'raider-scout-torch' };

/** Render-only size per body (instance scale): the chieftain stands taller, women and the old a little shorter. */
export const BODY_SCALE: Record<string, number> = { 'raider-chief': 1.1, 'raider-brute': 1.05, 'villager-woman': 0.95, 'villager-girl': 0.93, 'villager-old': 0.96 };

const RAIDER_A = ['#2a2622', '#3a2e24', '#2e3328', '#3b2422', '#26282e', '#4a3a2a', '#352a2e'];
const RAIDER_B = ['#1e1a18', '#2c2420', '#3a2a1e', '#24221e', '#40302a', '#2a2a26'];
const VILLAGE_A = ['#b8a888', '#8a4a2c', '#5a6a3a', '#4a5a7a', '#a8823a', '#7a7468', '#9a3a32', '#6a5a7a'];
const VILLAGE_B = ['#d8ccb0', '#c8b898', '#6a5440', '#8a7a5a', '#4a3c2e', '#a89878'];
const KNIGHT_A = ['#5a4a38', '#4a4038', '#3a3a40', '#5a5048'];
const KNIGHT_B = ['#4a3020', '#3a2818', '#2e241c'];
const HAIR = ['#1c1612', '#2e1e14', '#4a2e1a', '#6a3a1c', '#8a6a3a', '#3a3430', '#a8844a'];
const GREY = ['#b8b4ac', '#d8d4cc', '#8a8680', '#a8a098'];
const SKIN = ['#e8bc98', '#d4a07a', '#b07a56', '#f2caa8', '#8e5c40', '#c48c64'];

/** Small integer hash (the same one unitView uses for clip phase), salted; the sim's, so bodies agree with `carriesTorch`. */
const hash = bodyHash;
const pick = <T>(xs: T[], id: number, salt: number): T => xs[hash(id, salt) % xs.length]!;

/** The body a unit of this role wears (independent of the torch rule `id % 3`). */
export function bodyFor(role: Role, id: number): string {
  const list = BODIES[role];
  let total = 0;
  for (const [, w] of list) total += w;
  let r = hash(id, 7) % total;
  for (const [b, w] of list) {
    if (r < w) return b;
    r -= w;
  }
  return list[0]![0];
}

export function roleOf(body: string): Role {
  return body.startsWith('raider') ? 'raider' : body.includes('knight') ? 'knight' : 'villager'; // 7g: 'horse-knight' is a knight
}

/** The four packed tint colours (cloth A, cloth B, hair, skin) for a unit wearing `body`. */
export function tintFor(body: string, id: number, out: number[] = [0, 0, 0, 0]): number[] {
  const role = roleOf(body);
  const a = role === 'raider' ? RAIDER_A : role === 'knight' ? KNIGHT_A : VILLAGE_A;
  const b = role === 'raider' ? RAIDER_B : role === 'knight' ? KNIGHT_B : VILLAGE_B;
  out[0] = packTint(pick(a, id, 1));
  out[1] = packTint(pick(b, id, 2));
  out[2] = packTint(body === 'villager-old' ? pick(GREY, id, 3) : pick(HAIR, id, 3));
  out[3] = packTint(pick(SKIN, id, 4));
  return out;
}
