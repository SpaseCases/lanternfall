// 7b: every model in the game, one entry each, for the asset viewer (viewer.html) and
// tools/asset-shot.ts. No DOM and no Node modules here: the page and Node both read it.
// `build()` says where a model comes from; each reader draws it its own way:
//   parts  buildings, yard props, nature: parts-as-data (src/render/props.ts), one or more
//          pieces, a piece may be tinted per season like the forest tints it
//   crowd  a baked person, public/units/<name>.bin
//   fp     the general's first-person arms and weapon (createViewModel)
//   gear   one weapon, shield or tool. Node builds it alone (tools/people/army/piece.ts); the page
//          shows it on the baked person named in `on`
// test/catalog.test.ts checks nothing is missing (every MODELS key, weapon and baked body).

import { WAGON_WHEELS, wagonParts, wagonWheel, wheelRadius } from '../render/wagon.ts';
import { RIDERS } from '../data/riders.ts';
import { FARM_BODIES } from '../data/farmAnimals.ts';
import { FISH_BODIES } from '../data/fish.ts';
import { HORSE_COATS, horseBody } from '../data/horseCoats.ts';
import { MODELS, type Model } from '../render/city/buildings.ts';
import { at } from '../render/city/kit.ts';
import { PITCHES } from '../render/city/trading.ts';
import * as N from '../render/city/nature.ts';
import { ARMED, LORD_BODIES, OUTFITS } from '../data/armyClips.ts';
import { MODELS as YARD } from '../render/city/townProps.ts';
import type { Part } from '../render/props.ts';
import { bowParts, cartGoods, cartParts, crateGoods, crateParts, GOODS, hearthFlame, hearthParts, packParts, WHEEL, wheelParts } from '../render/haulModels.ts';
import { ALL_BODIES } from '../render/villagerLooks.ts';
import type { Season } from '../sim/config.ts';
import type { Matrix4 } from 'three';
import { FP_IDS, type FpId } from './fpPoses.ts';
import { ENGINE_PARTS, enginePieces } from '../render/engineModels.ts';

export type Group = 'building' | 'prop' | 'nature' | 'gear' | 'person' | 'animal' | 'general';
export const GROUPS: Group[] = ['building', 'prop', 'nature', 'gear', 'person', 'animal', 'general'];

/** Forest palettes a crown can take. */
export type TintKey = 'pine' | 'spruce' | 'oak' | 'birch' | 'bush' | 'farPine' | 'fern' | 'shroom' | 'reed' | 'sedge' | 'wetStone';

export interface Piece {
  parts: Part[];
  /** 7p: what shows on it once it's worn (city/wearing.ts). */
  worn?: Part[];
  /** Tinted per season like the forest's instances (the crowns are near-white). */
  tint?: TintKey;
  /** Where the piece is in the whole (7n: the engines' moving pieces). */
  at?: Matrix4;
  /** Shown in this season only (snow on the conifers). */
  only?: Season;
}

export type Source =
  | { kind: 'parts'; pieces: Piece[]; lights?: [number, number, number][] }
  | { kind: 'crowd'; name: string }
  | { kind: 'fp'; weapon: FpId }
  | { kind: 'gear'; gear: string; on: string };

export interface Entry {
  id: string;
  group: Group;
  build(): Source;
}

// Same values as src/render/city/forest.ts PAL (not exported; 7b may not edit that file): the
// heaviest colour of each season's palette. 0 means hidden (bare broadleaves in winter).
const PAL: Record<TintKey, Record<Season, number>> = {
  pine: { spring: 0x44683f, summer: 0x38573a, autumn: 0x3b503b, winter: 0x3c5243 },
  spruce: { spring: 0x33513f, summer: 0x2c463b, autumn: 0x2e4539, winter: 0x33493f },
  oak: { spring: 0x7e9f45, summer: 0x5e7a3a, autumn: 0xb8652a, winter: 0 },
  birch: { spring: 0x9cbc5a, summer: 0x7a9547, autumn: 0xd9b03c, winter: 0 },
  bush: { spring: 0x6a8a42, summer: 0x586f38, autumn: 0x9a3a26, winter: 0x6a5c4c },
  farPine: { spring: 0x44683f, summer: 0x38573a, autumn: 0x3b503b, winter: 0x7d8f88 },
  fern: { spring: 0x7fa246, summer: 0x5f8037, autumn: 0xa2582a, winter: 0x6e5440 },
  reed: { spring: 0x86a34c, summer: 0x64853a, autumn: 0xb5924a, winter: 0xa38d62 },
  sedge: { spring: 0x7c9f44, summer: 0x5c7c36, autumn: 0x8f8440, winter: 0x9a875f },
  wetStone: { spring: 0x8f8c84, summer: 0x928e85, autumn: 0x8a867e, winter: 0xb4b8ba },
  shroom: { spring: 0xc9b08a, summer: 0xc9b08a, autumn: 0xb98a52, winter: 0x9c7a52 },
};

/** A tinted piece's colour in a season (0: hidden); untinted pieces are white (their own colours). */
export function tintOf(p: Piece, season: Season): number {
  return p.tint ? PAL[p.tint][season] : 0xffffff;
}

/** The raiders, soldiers and the general (tools/bake-army.ts): three outfits a role, one general per weapon, and the soldiers' and raiders' light versions for far away. */
export const PEOPLE: readonly string[] = [...ARMED.flatMap((b) => OUTFITS.flatMap((o) => [b + o, `${b}${o}-far`])), ...LORD_BODIES.flatMap((b) => [b, `${b}-far`]), 'general', 'general-axe', 'general-bow', 'general-held'];
/** The villagers (tools/bake-villagers.ts): each body and its light version for far away. */
export const VILLAGERS = ALL_BODIES.flatMap((b) => [b, `${b}-far`]);

/** 7g: each baked animal (public/units/<name>.bin, from tools/bake-animals.ts; must match ANIMAL_BAKES, the horse's coats, the farm animals and the fish). Clip slots: idle, walk,
 *  run = gallop, chop = graze, death = fall, interact = rear, then a seventh of their own, the trot (ANIMAL_CLIPS). */
export const ANIMALS: readonly string[] = ['horse', 'stag', 'doe', 'cow', 'bull', ...HORSE_COATS.slice(1).map(horseBody), ...FARM_BODIES, ...FISH_BODIES];
/** 7g: the lance riders (tools/bake-riders.ts), drawn with a horse under them: src/data/riders.ts. */
export { RIDERS };
/** 7g: animal motion names → the crowd's clip slots. */
export const ANIMAL_CLIPS = { idle: 'idle', walk: 'walk', gallop: 'run', graze: 'chop', fall: 'death', rear: 'interact', trot: 'trot' } as const;

/** Who carries each weapon, shield or tool (the page shows it on them): tools/people/army/weapons.ts Held, and 'shield-' + Shield. */
export const GEAR_ON: Record<string, string> = {
  axe: 'raider', 'axe-broad': 'raider-c', 'axe-hook': 'raider-b', seax: 'raider-scout', cleaver: 'raider-scout-b', greataxe: 'raider-brute', torch: 'raider', sling: 'raider-slinger',
  'shield-round-chief': 'raider-chief',
  firebrand: 'raider-lord-torch', glaive: 'raider-lord-widow', warhammer: 'raider-lord-hammer', sabre: 'raider-lord-rider', 'shield-round-rays': 'raider-lord-rider',
  sword: 'knight', 'shield-cross': 'knight', 'shield-pale': 'knight-sergeant', 'sword-fine': 'knight-captain', 'shield-fine': 'knight-captain',
  spear: 'knight-spear', 'shield-chevron': 'knight-spear', bow: 'knight-archer', arrow: 'knight-archer', quiver: 'knight-archer',
  'general-sword': 'general', 'shield-general': 'general', 'general-axe': 'general-axe', 'general-bow': 'general-bow',
  banner: 'knight-bearer', hatchet: 'villager-labourer',
};

const parts = (...pieces: Piece[]): Source => ({ kind: 'parts', pieces });

const NATURE: Record<string, () => Source> = {
  // The first four as close up (crown, trunk and the fine layer); `-bare` without leaves.
  pine: () => parts({ parts: N.pineCrown(), tint: 'pine' }, { parts: N.pineTrunk() }, { parts: N.pineFine(), tint: 'pine' }, { parts: N.pineSnow(), only: 'winter' }),
  spruce: () => parts({ parts: N.spruceCrown(), tint: 'spruce' }, { parts: N.spruceTrunk() }, { parts: N.spruceFine(), tint: 'spruce' }, { parts: N.spruceSnow(), only: 'winter' }),
  oak: () => parts({ parts: N.oakCrown(), tint: 'oak' }, { parts: N.oakTrunk() }, { parts: N.oakFine(), tint: 'oak' }),
  'oak-lite': () => parts({ parts: N.oakCrown(true), tint: 'oak' }, { parts: N.oakTrunk() }),
  'oak-bare': () => parts({ parts: N.oakTrunk() }, { parts: N.oakTwigs() }),
  birch: () => parts({ parts: N.birchCrown(), tint: 'birch' }, { parts: N.birchTrunk() }, { parts: N.birchFine(), tint: 'birch' }),
  'birch-lite': () => parts({ parts: N.birchCrown(true), tint: 'birch' }, { parts: N.birchTrunk() }),
  'birch-bare': () => parts({ parts: N.birchTrunk() }, { parts: N.birchTwigs() }),
  snag: () => parts({ parts: N.snag() }),
  stump: () => parts({ parts: N.stump() }),
  sapling: () => parts({ parts: N.sapling() }),
  farPine: () => parts({ parts: N.farPine(), tint: 'farPine' }),
  farOak: () => parts({ parts: N.farOak(), tint: 'oak' }),
  farBirch: () => parts({ parts: N.farBirch(), tint: 'birch' }),
  farBareOak: () => parts({ parts: N.farBareOak() }),
  farBareBirch: () => parts({ parts: N.farBareBirch() }),
  bush: () => parts({ parts: N.bush(), tint: 'bush' }),
  fern: () => parts({ parts: N.fern(), tint: 'fern' }),
  reeds: () => parts({ parts: N.reeds(), tint: 'reed' }),
  sedge: () => parts({ parts: N.sedge(), tint: 'sedge' }),
  riverStone: () => parts({ parts: N.riverStone(), tint: 'wetStone' }),
  pebbles: () => parts({ parts: N.pebbles(), tint: 'wetStone' }),
  mushrooms: () => parts({ parts: N.mushrooms(), tint: 'shroom' }),
  tuft: () => parts({ parts: N.tuft() }),
  turfTuft: () => parts({ parts: N.turfTuft() }),
  flower: () => parts({ parts: N.flower() }),
  rock: () => parts({ parts: N.rock(11) }),
  mossyRock: () => parts({ parts: N.mossyRock(23) }),
  fallenLog: () => parts({ parts: N.fallenLog() }),
  branches: () => parts({ parts: N.branches() }),
};

function entries(): Entry[] {
  const out: Entry[] = [];
  // 11e: the market as the game lays it, every stall on its pitch.
  out.push({ id: 'market+stalls', group: 'building', build: () => ({ kind: 'parts', pieces: [{ parts: [...MODELS.market.parts, ...PITCHES.flatMap(([x, z, face], i) => at(MODELS[`stall${i}` as 'stall0'].parts, x, z, face))] }] }) });
  for (const [k, m] of Object.entries(MODELS) as [string, Model][]) out.push({ id: k, group: 'building', build: () => ({ kind: 'parts', pieces: [{ parts: m.parts, worn: m.worn }], lights: m.lights }) });
  // 7n: the engines, loaded, and the shots they throw.
  for (const kind of ['ballista', 'catapult'] as const) out.push({ id: `engine:${kind}`, group: 'prop', build: () => parts(...enginePieces({ kind, draw: 1, armed: true, winding: false, drum: 0, slope: 0 }).map(({ piece, m }) => ({ parts: ENGINE_PARTS[piece](), at: m }))) });
  for (const k of ['bolt', 'stone'] as const) out.push({ id: `engine:${k}`, group: 'prop', build: () => parts({ parts: ENGINE_PARTS[k]() }) });
  for (const [k, f] of Object.entries(YARD)) out.push({ id: `prop:${k}`, group: 'prop', build: () => parts({ parts: f() }) });
  // What villagers carry and pull, with each kind of goods, and the hearth they sit at.
  for (const g of GOODS) {
    out.push({ id: `haul:crate-${g}`, group: 'prop', build: () => parts({ parts: [...crateParts(), ...crateGoods(g)] }) });
    out.push({ id: `haul:cart-${g}`, group: 'prop', build: () => parts({ parts: [...cartParts(), ...cartGoods(g), ...[1, -1].flatMap((side) => wheelParts(0).map((p) => ({ ...p, x: p.x + side * WHEEL.x, y: p.y + WHEEL.y, z: p.z + WHEEL.z })))] }) });
  }
  out.push({ id: 'haul:pack', group: 'prop', build: () => parts({ parts: packParts() }) }, { id: 'haul:bow', group: 'prop', build: () => parts({ parts: bowParts() }) });
  out.push({ id: 'haul:wagon', group: 'prop', build: () => parts({ parts: [...wagonParts(), ...WAGON_WHEELS.flatMap(([x, z, k]) => [1, -1].flatMap((side) => wagonWheel().map((p) => ({ ...p, x: p.x * k + side * x, y: (p.y + p.h / 2) * k + wheelRadius(k) - (p.h * k) / 2, z: p.z * k + z, w: p.w * k, h: p.h * k, d: p.d * k }))))] }) }); // 9f
  out.push({ id: 'haul:hearth', group: 'prop', build: () => parts({ parts: hearthParts() }, { parts: hearthFlame() }) });
  for (const [k, f] of Object.entries(NATURE)) out.push({ id: `tree:${k}`, group: 'nature', build: f });
  for (const [k, on] of Object.entries(GEAR_ON)) out.push({ id: `gear:${k}`, group: 'gear', build: () => ({ kind: 'gear', gear: k, on }) });
  for (const name of [...PEOPLE, ...VILLAGERS]) out.push({ id: `unit:${name}`, group: 'person', build: () => ({ kind: 'crowd', name }) });
  for (const name of ANIMALS) out.push({ id: `animal:${name}`, group: 'animal', build: () => ({ kind: 'crowd', name }) });
  for (const name of RIDERS) out.push({ id: `rider:${name}`, group: 'animal', build: () => ({ kind: 'crowd', name }) });
  for (const weapon of FP_IDS) out.push({ id: `fp:${weapon}`, group: 'general', build: () => ({ kind: 'fp', weapon }) });
  return out;
}

export const CATALOG: Entry[] = entries();

export function findEntry(id: string): Entry | undefined {
  return CATALOG.find((e) => e.id === id);
}

/** The closest ids to a mistyped one (edit distance, then shared prefix). */
export function closestIds(id: string, n = 5): string[] {
  const dist = (a: string, b: string): number => {
    const d = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = d[0]!;
      d[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const t = d[j]!;
        d[j] = Math.min(d[j]! + 1, d[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = t;
      }
    }
    return d[b.length]!;
  };
  const q = id.toLowerCase();
  // Score against the whole id and the part after the group prefix, so "tower" finds "tower".
  const score = (e: Entry): number => {
    const tail = e.id.includes(':') ? e.id.slice(e.id.indexOf(':') + 1) : e.id;
    const s = Math.min(dist(q, e.id.toLowerCase()), dist(q, tail.toLowerCase()));
    return e.id.toLowerCase().includes(q) ? s - 10 : s;
  };
  return [...CATALOG].sort((a, b) => score(a) - score(b)).slice(0, n).map((e) => e.id);
}
