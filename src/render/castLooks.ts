// Which body and colours each armed unit and villager gets, render-only. A raider's role comes
// from the sim (it decides who carries a torch); his outfit (three per role, tools/people/army),
// his size and his colours come from his id, so the same man always looks the same. Colours fill
// the bodies' tint slots (src/render/crowd.ts): cloth A, cloth B, hair, skin. Soldiers also wear
// the player's crest (src/render/crest.ts). The general has one look and no tints.

import { ARMED, OUTFITS } from '../data/armyClips.ts';
import { packTint } from './crowd.ts';
import { bodyHash, RAIDER_BODIES, raiderBody } from '../sim/lights.ts';
import type { Unit } from '../sim/types.ts';
import { fade, GREYS, personOf, SKINS, unitRandom, VILLAGER_BODIES } from './villagerLooks.ts';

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
  // The villagers' bodies and colours are picked together: villagerLooks.ts.
  villager: VILLAGER_BODIES.map((b): [string, number] => [`villager-${b.name}`, b.weight]),
};

/** A body's role file name, without its outfit or its far version. */
export const baseOf = (body: string): string => body.replace(/-far$/, '').replace(/-[bc]$/, '');
/** The outfit a unit of this role wears. */
export const outfitOf = (base: string, id: number): string => base + OUTFITS[Math.floor(unitRandom(id, 8) * OUTFITS.length)]!;

/** Render-only size per role (instance scale); a villager's size comes with the rest of them (villagerLooks.ts). */
export const BODY_SCALE: Record<string, number> = {
  'raider-scout': 0.965, 'raider-archer': 0.965, 'raider-slinger': 0.98, 'raider-brute': 1.05, 'raider-chief': 1.1, 'knight-captain': 1.02, 'knight-archer': 0.985, general: 1.03, 'general-axe': 1.03, 'general-bow': 1.03, 'general-held': 1.03,
  // 34: the warlords stand over their men.
  'raider-lord-torch': 1.15, 'raider-lord-widow': 1.15, 'raider-lord-hammer': 1.17, 'raider-lord-rider': 1.13, 'raider-rider-lord': 1.08,
};
/** How big this man is drawn: his role's size, give or take a few centimetres. */
export const sizeOf = (body: string, id: number): number => {
  const base = baseOf(body), k = BODY_SCALE[base] ?? 1;
  return (ARMED as readonly string[]).includes(base) ? k * (1 + (unitRandom(id, 6) - 0.5) * 0.05) : k;
};

/** Raiders' cloth: hides, soot and dried-blood reds. Soldiers' under their crest: undyed wool and town colours. */
const RAID: [string, string][] = [['#4a382a', '#7d3324'], ['#3a332e', '#863a26'], ['#54402c', '#5c2a22'], ['#453a32', '#8a4a2a'], ['#33302e', '#74302a'], ['#5a4632', '#40362c']];
const TOWN: [string, string][] = [['#a89878', '#4c4a48'], ['#8f8671', '#3f4a5c'], ['#b3a78c', '#5a4a3a'], ['#9a8c70', '#44403c']];

/** One of a weighted list by a number from 0 to 1. */
function weighted<T>(list: T[], weight: (x: T) => number, u: number): T {
  let x = u * list.reduce((a, b) => a + weight(b), 0);
  for (const v of list) if ((x -= weight(v)) < 0) return v;
  return list[list.length - 1]!;
}

/** The body a unit of this role wears, outfit and all (independent of the torch rule `id % 3`). */
export function bodyFor(role: Role, id: number): string {
  if (role === 'villager') return personOf(id).body;
  const list = BODIES[role];
  let r = bodyHash(id, 7) % list.reduce((a, [, w]) => a + w, 0);
  for (const [b, w] of list) {
    if (r < w) return outfitOf(b, id);
    r -= w;
  }
  return list[0]![0];
}

/** 8: a raider's body by what he does in his band (horsemen: src/data/riders.ts). */
export const raiderFor = (id: number, role: Unit['role']): string => (role === 'sling' ? outfitOf('raider-slinger', id) : role === 'bow' || role === 'firebow' ? outfitOf('raider-archer', id) : role === 'torch' ? outfitOf(raiderBody(id, role), id) : bodyFor('raider', id));

export function roleOf(body: string): Role {
  return body.startsWith('raider') ? 'raider' : /knight|lancer/.test(body) ? 'knight' : 'villager'; // 7g: the lancers are knights
}

/** 8b: the general's colours on his horse's cloth, his surcoat and his lance: crimson and gold. */
export const GENERAL_TINTS: number[] = [packTint('#8a1a21'), packTint('#c99a3c'), 0, 0];

/** The four packed tint colours (cloth A, cloth B, hair, skin) for a unit wearing `body`. */
export function tintFor(body: string, id: number, out: number[] = [0, 0, 0, 0]): number[] {
  const role = roleOf(body);
  if (role === 'villager') {
    personOf(id, body.replace(/-far$/, '')).tints.forEach((t, i) => (out[i] = t));
    return out;
  }
  const dyes = role === 'raider' ? RAID : TOWN;
  const cloth = dyes[Math.floor(unitRandom(id, 1) * dyes.length)]!;
  const skin = weighted(SKINS, (s) => s.w, unitRandom(id, 4));
  // Sergeants, captains and chiefs are older men: more of them grey.
  const grey = unitRandom(id, 9) < (/sergeant|captain|chief/.test(body) ? 0.3 : 0.05);
  const shades = grey ? GREYS : weighted(skin.hair, (h) => h[1], unitRandom(id, 3))[0];
  const k = role === 'raider' ? 0.3 : 0.12;
  out[0] = packTint(fade(cloth[0], k));
  out[1] = packTint(fade(cloth[1], role === 'raider' ? 0.36 : k));
  out[2] = packTint(fade(shades[Math.floor(unitRandom(id, 5) * shades.length)]!, 0.16));
  out[3] = packTint(fade(skin.c, parseInt(skin.c.slice(3, 5), 16) < 0x95 ? 0.24 : 0.12));
  return out;
}
