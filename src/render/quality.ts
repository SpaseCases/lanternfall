import type { AirDef } from './atmosphere.ts';

// Round 4 (owner's ask: a quality setting). Graphics quality trades the small scattered detail
// for frame time, render-only. High is the full round 3 look; Medium thins the grass and
// flowers; Low drops grass, flowers, ferns, the forest floor and the breeze, thins the far
// woods and the town's yard clutter, simplifies oak and birch crowns, and halves the shadow map. Saved with the settings.

export type Quality = 'low' | 'medium' | 'high';
export const QUALITIES: Quality[] = ['low', 'medium', 'high'];

export interface QualityDef {
  /** Share of grass tufts and of wildflowers drawn (0..1). */
  grass: number;
  flowers: number;
  /** Ferns at the woods' edges, and the forest floor (fallen logs, branches, mushrooms, mossy rocks). */
  ferns: boolean;
  floor: boolean;
  /** Share of far trees drawn (the woods past the near band). */
  farTrees: number;
  /** Share of the town's yard clutter drawn (woodpiles, carts, stalls, gardens, lantern posts). */
  townProps: number;
  /** Leaves and grass sway. */
  wind: boolean;
  /** Simpler oak and birch crowns (fewer lumps, none faceted). */
  liteCrowns: boolean;
  /** Sun shadow map size (px); 0 (22: shadows off): the sun throws none. */
  shadowMap: number;
  /** Round 5: real point lights at the nearest lanterns and torches at night (the rest get a light pool on the ground). */
  lights: number;
  /** 6d: trees within this many metres of the camera are the full models (and cast shadows); past it, the far models. */
  treeNear: number;
  /** Nature look: trees within this many metres also get their close-up layer (leaf sprays, needles). */
  treeFine: number;
  /** Buildings pass: puffs of smoke per chimney (flags and cloth move with `wind`). */
  puffs: number;
  /** 9h: share of the raindrops and snowflakes. */
  drops: number;
  /** 11a: what the air and light add to the finished picture (null: nothing, as on Low). */
  air: AirDef | null;
}

export const QUALITY: Record<Quality, QualityDef> = {
  low: { grass: 0, flowers: 0, ferns: false, floor: false, farTrees: 0.35, townProps: 0.5, wind: false, liteCrowns: true, shadowMap: 1024, lights: 0, treeNear: 90, treeFine: 20, puffs: 4, drops: 0.4, air: null },
  medium: { grass: 0.55, flowers: 0.5, ferns: true, floor: true, farTrees: 1, townProps: 1, wind: true, liteCrowns: false, shadowMap: 2048, lights: 6, treeNear: 130, treeFine: 35, puffs: 7, drops: 0.7, air: { contact: true, glow: true, mist: true, mirror: false, shafts: false } },
  high: { grass: 1, flowers: 1, ferns: true, floor: true, farTrees: 1, townProps: 1, wind: true, liteCrowns: false, shadowMap: 4096, lights: 12, treeNear: 180, treeFine: 55, puffs: 10, drops: 1, air: { contact: true, glow: true, mist: true, mirror: true, shafts: true } },
};

/** 22: the settings beside Detail. 'detail' takes that part from Detail's level; anything else stays put, also while Auto moves. */
export interface Picks {
  shadows: Quality | 'off' | 'detail';
  /** Grass, flowers, ferns, the forest floor, trees and the breeze. */
  plants: Quality | 'detail';
  /** Lamps' real light at night and the air effects. */
  lights: Quality | 'off' | 'detail';
}
export const AS_DETAIL: Picks = { shadows: 'detail', plants: 'detail', lights: 'detail' };
export const SHADOW_PICKS: Picks['shadows'][] = ['detail', 'off', 'low', 'medium', 'high'];
export const PLANT_PICKS: Picks['plants'][] = ['detail', 'low', 'medium', 'high'];
/** No 'low': Low's light effects are none, so it would be the same as 'off'. */
export const LIGHT_PICKS: Picks['lights'][] = ['detail', 'off', 'medium', 'high'];

/** The fields each pick decides; the rest are Detail's. */
export const PLANT_FIELDS = ['grass', 'flowers', 'ferns', 'floor', 'farTrees', 'wind', 'liteCrowns', 'treeNear', 'treeFine'] as const satisfies readonly (keyof QualityDef)[];

/** What to draw: Detail's level with the player's own picks over it. */
export function mixQuality(detail: Quality, picks: Picks): QualityDef {
  const { shadows, plants, lights } = picks;
  const out = { ...QUALITY[detail] };
  if (plants !== 'detail') Object.assign(out, Object.fromEntries(PLANT_FIELDS.map((k) => [k, QUALITY[plants][k]])));
  if (shadows !== 'detail') out.shadowMap = shadows === 'off' ? 0 : QUALITY[shadows].shadowMap;
  if (lights !== 'detail') {
    out.lights = lights === 'off' ? 0 : QUALITY[lights].lights;
    out.air = lights === 'off' ? null : QUALITY[lights].air;
  }
  return out;
}

/** Where Auto (13, autoQuality.ts) starts on a first visit. */
export const DEFAULT_QUALITY: Quality = 'medium';

export function isQuality(v: unknown): v is Quality {
  return v === 'low' || v === 'medium' || v === 'high';
}
