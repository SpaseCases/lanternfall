// Who each villager is, render-only: a unit's id picks a body, a size and colours that belong
// together, so the same villager always looks the same. Skin first, then hair that goes with it
// (grey for the old), then a pair of dyes that suit each other. The town is mostly fair, as a
// medieval European village would be. No three here: the tools and tests read it too.

import type { BuildingKind } from '../sim/config.ts';

/** The villagers' bodies (public/units/villager-<name>.bin and -far.bin), and how often each is picked. */
export const VILLAGER_BODIES: { name: string; woman: boolean; old: boolean; weight: number; size: number }[] = [
  { name: 'farmer', woman: false, old: false, weight: 8, size: 0.99 },
  { name: 'hooded', woman: false, old: false, weight: 5, size: 0.99 },
  { name: 'smith', woman: false, old: false, weight: 3, size: 1.005 },
  { name: 'labourer', woman: false, old: false, weight: 7, size: 0.98 },
  { name: 'trader', woman: false, old: false, weight: 3, size: 0.99 },
  { name: 'kirtle', woman: true, old: false, weight: 6, size: 0.93 },
  { name: 'maid', woman: true, old: false, weight: 5, size: 0.92 },
  { name: 'goodwife', woman: true, old: false, weight: 5, size: 0.93 },
  { name: 'crownbraid', woman: true, old: false, weight: 5, size: 0.93 },
  { name: 'widow', woman: true, old: true, weight: 3, size: 0.915 },
  { name: 'loosehair', woman: true, old: false, weight: 4, size: 0.925 },
  { name: 'elder', woman: false, old: true, weight: 4, size: 0.97 },
];

/** 9q: the trades with clothes of their own, the buildings whose workers wear them, and their two
 *  dyes: the same in every town, so a job reads by its colour from above. One body for men and one
 *  for women each (villager-<name>-man.bin, -woman.bin): the clothes change, the person doesn't. */
export const WORK_LOOKS: { name: 'hunter' | 'fisher' | 'smithy' | 'miner' | 'baker' | 'priest' | 'herder'; kinds: BuildingKind[]; cloth: [string, string] }[] = [
  { name: 'hunter', kinds: ['hunter'], cloth: ['#5f7038', '#2f5a30'] },
  { name: 'fisher', kinds: ['fisher'], cloth: ['#33608c', '#a9b3ae'] },
  { name: 'smithy', kinds: ['smithy', 'forge', 'coppersmith', 'smelter', 'mint'], cloth: ['#77716c', '#3a2f28'] },
  { name: 'miner', kinds: ['mine', 'quarry'], cloth: ['#b0a690', '#6e3352'] },
  { name: 'baker', kinds: ['bakery', 'windmill'], cloth: ['#d8cdb4', '#a88f66'] },
  { name: 'priest', kinds: ['church'], cloth: ['#2b2632', '#d9c078'] },
  { name: 'herder', kinds: ['byre', 'coop', 'pigpen'], cloth: ['#a8906a', '#a34a24'] },
];
export const WORK_BODIES: { name: string; woman: boolean }[] = WORK_LOOKS.flatMap((w) => [{ name: `${w.name}-man`, woman: false }, { name: `${w.name}-woman`, woman: true }]);
/** Every villager body's name, everyday and work. */
export const ALL_BODIES: string[] = [...VILLAGER_BODIES, ...WORK_BODIES].map((b) => `villager-${b.name}`);
/** The men's leather and linen aprons hang over a short tunic and won't fold small: they don't cower. */
export const stiffApron = (body: string): boolean => /^villager-(smith|smithy-man|baker-man)$/.test(body);

/** The body drawn for a villager whose own didn't load. */
export const VILLAGER_FALLBACK = 'villager-farmer';

// Dyes a village could afford, a little faded: main cloth, second cloth.
const C = {
  madder: '#8f3f2e', brick: '#a0583a', rust: '#9c6236', weld: '#b8944a', mustard: '#a5803a', straw: '#bfa872',
  woad: '#4f6b84', dusk: '#3f5468', slate: '#6b7a80', moss: '#66703f', olive: '#757245', forest: '#47573f', sage: '#8a9070',
  walnut: '#6a4c34', bark: '#54402f', oat: '#b5a384', wool: '#9c8c70', grey: '#7d776c', plum: '#6b4350', rose: '#a86a5c', cream: '#c9bb9a',
};
export const MEN_DYES: [string, string][] = [
  [C.madder, C.walnut], [C.woad, C.wool], [C.moss, C.bark], [C.mustard, C.dusk], [C.oat, C.walnut], [C.forest, C.oat], [C.rust, C.grey],
  [C.slate, C.bark], [C.wool, C.madder], [C.olive, C.walnut], [C.dusk, C.oat], [C.brick, C.dusk], [C.walnut, C.sage], [C.grey, C.moss],
];
export const WOMEN_DYES: [string, string][] = [
  [C.madder, C.cream], [C.woad, C.weld], [C.moss, C.straw], [C.weld, C.woad], [C.rose, C.forest], [C.dusk, C.oat], [C.plum, C.sage],
  [C.brick, C.slate], [C.olive, C.madder], [C.sage, C.plum], [C.slate, C.rust], [C.oat, C.madder], [C.forest, C.mustard], [C.walnut, C.woad],
];
const FAIR_HAIR = ['#b08a52', '#c2a068', '#8f6a3c', '#a07844'], RED = ['#93451f', '#a3582c', '#7c3a1f'], BROWN = ['#4d3220', '#5f4029', '#3b271b', '#6d4c30', '#7a5636'], DARK = ['#241914', '#2e2019', '#1b1411'];
/** Skin, how often of a hundred, and the hair that goes with it. */
export const SKINS: { c: string; w: number; hair: [string[], number][] }[] = [
  { c: '#ecc4a6', w: 22, hair: [[FAIR_HAIR, 4], [RED, 2.4], [BROWN, 4]] },
  { c: '#e4b794', w: 26, hair: [[FAIR_HAIR, 3], [RED, 1], [BROWN, 6], [DARK, 1]] },
  { c: '#e0a888', w: 16, hair: [[FAIR_HAIR, 2.5], [RED, 1.6], [BROWN, 5]] },
  { c: '#d6a27a', w: 14, hair: [[FAIR_HAIR, 1.2], [BROWN, 6], [DARK, 1.5]] },
  { c: '#c98f68', w: 9, hair: [[BROWN, 4], [DARK, 2]] },
  { c: '#b9825a', w: 7, hair: [[DARK, 5], [BROWN, 2]] },
  { c: '#8f5f40', w: 3, hair: [[DARK, 1]] },
  { c: '#6a432e', w: 3, hair: [[DARK, 1]] },
];
export const GREYS = ['#a8a196', '#c4beb2', '#8b857b', '#b5aa9a'];

const toLin = (v: number): number => (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toByte = (v: number): number => Math.round(Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)) * 255);
/** A colour faded toward grey (in linear light), packed 0xRRGGBB: the game's warm sun and film curve push colours hard. */
export function fade(hex: string, k: number): number {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => toLin(v / 255));
  const g = 0.3 * c[0]! + 0.55 * c[1]! + 0.15 * c[2]!;
  const [r, gg, b] = c.map((v, i) => toByte(v + ((i === 2 ? g * 1.06 : g) - v) * k));
  return (r! << 16) | (gg! << 8) | b!;
}

export interface Person {
  /** File name of the body. */
  body: string;
  woman: boolean;
  old: boolean;
  /** Size of the body as drawn. */
  size: number;
  skin: string;
  hair: string;
  cloth: [string, string];
  /** Cloth A, cloth B, hair, skin: packed 0xRRGGBB, as src/render/crowd.ts takes them. */
  tints: [number, number, number, number];
}

/** A steady random number (0 to 1) per villager and question, with no link between questions. */
export function unitRandom(id: number, salt: number): number {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const unit = unitRandom;
function weighted<T>(list: T[], weight: (x: T) => number, u: number): T {
  let x = u * list.reduce((a, b) => a + weight(b), 0);
  for (const v of list) if ((x -= weight(v)) < 0) return v;
  return list[list.length - 1]!;
}

/** The villager with this id, in their own clothes; `body` fixes the body (line-ups and the asset viewer). */
export function personOf(id: number, body?: string): Person {
  const work = body && WORK_BODIES.find((x) => `villager-${x.name}` === body);
  if (work) return inClothes(personOf(id, work.woman ? 'villager-kirtle' : 'villager-farmer'), WORK_LOOKS.find((w) => work.name.startsWith(`${w.name}-`))!);
  const b = VILLAGER_BODIES.find((x) => `villager-${x.name}` === body) ?? weighted(VILLAGER_BODIES, (x) => x.weight, unit(id, 7));
  const skin = weighted(SKINS, (s) => s.w, unit(id, 4));
  const shades = weighted(skin.hair, (h) => h[1], unit(id, 3))[0];
  const hair = b.old ? GREYS[Math.floor(unit(id, 5) * GREYS.length)]! : shades[Math.floor(unit(id, 5) * shades.length)]!;
  const dyes = b.woman ? WOMEN_DYES : MEN_DYES;
  const cloth = dyes[Math.floor(unit(id, 1) * dyes.length)]!;
  return {
    body: `villager-${b.name}`, woman: b.woman, old: b.old, size: b.size * (1 + (unit(id, 6) - 0.5) * 0.06), skin: skin.c, hair, cloth,
    tints: [fade(cloth[0], 0.3), fade(cloth[1], 0.3), fade(hair, 0.16), fade(skin.c, parseInt(skin.c.slice(3, 5), 16) < 0x95 ? 0.24 : 0.12)],
  };
}

/** The same person in a trade's clothes: skin, hair, sex, age and size stay. */
const inClothes = (p: Person, w: (typeof WORK_LOOKS)[number]): Person => ({ ...p, body: `villager-${w.name}-${p.woman ? 'woman' : 'man'}`, cloth: w.cloth, tints: [fade(w.cloth[0], 0.15), fade(w.cloth[1], 0.15), p.tints[2], p.tints[3]] });
/** 9q: the villager with this id as they're dressed while they work at `kind` (null: no job). */
export function dressed(id: number, kind: BuildingKind | null): Person {
  const p = personOf(id), w = kind && WORK_LOOKS.find((x) => x.kinds.includes(kind));
  return w ? inClothes(p, w) : p;
}
