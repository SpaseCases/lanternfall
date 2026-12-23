// The crop on a farm, growing (owner, round 3: "Give crop growing animations as well"): sprouts,
// green rows, tall grain that sways, ripe gold, then cut row by row in autumn with stooks standing
// where the sickle has been, and bare earth in winter. A field is laid in short patches along its
// furrows; each stage is one small model drawn once per patch. What a field shows is worked out
// from the growth the sim already keeps (`Field.grown`, 9b: a field is its own rectangle with a low woven fence, wheat or vegetables) and the time of year. Render-only.

import { DAYS_PER_SEASON, TILE, type Crop } from '../../sim/config.ts';
import { dayIndex, hourOf, seasonOf } from '../../sim/clock.ts';
import type { Motion, Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { blob, box, C, cone, cyl, rng, shade } from './kit.ts';
import { centred } from './masonry.ts';

export type CropModel = 'fieldSoil' | 'fieldFence' | 'cropVeg' | 'cropSprout' | 'cropGreen' | 'cropGrain' | 'cropStubble' | 'cropStook';

/** Metres of furrow in one patch. */
const PATCH = 0.98;
/** Clumps in a patch. */
const CLUMPS = 2;

/** Where the patches of a w×h field stand (metres from its north-west corner), in the order they are cut: up one furrow, down the next, two furrows and two patches a tile. */
export function patchesOf(w: number, h: number): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  // Pulled in a little from the edge, clear of the fence.
  const within = (at: number, size: number): number => 0.7 + (at / (size * 2 - 1)) * (size * TILE - 1.4);
  for (let i = 0; i < w * 2; i++) {
    const row = Array.from({ length: h * 2 }, (_, k) => ({ x: within(i, w), z: within(k, h) }));
    out.push(...(i % 2 ? row.reverse() : row));
  }
  return out;
}

const clumps = (seed: number, f: (z: number, r: () => number, i: number) => Part[]): Model => {
  const r = rng(seed);
  return { parts: Array.from({ length: CLUMPS }, (_, i) => f(-PATCH / 2 + ((i + 0.5) * PATCH) / CLUMPS, r, i)).flat() };
};

/** Sways like grain: still at the root, `amp` metres where the stalk ends (`up` metres above the ground). */
const swaying = (p: Part, up: number, amp: number): Part => ({ ...p, mv: { ax: 'y', from: -p.y - p.h / 2, len: up, by: [amp, 0, amp * 0.45], speed: 1.5, lag: 0.6 } satisfies Motion });

/** A stalk or its ear (`h`: the stalk's height, `cy`: the part's middle), all blown the same way whichever way each is turned. */
const blowing = (p: Part, cy: number, h: number): Part => {
  const [c, s] = [Math.cos(p.ry ?? 0), Math.sin(p.ry ?? 0)];
  return { ...p, mv: { ax: 'y', from: 0.05 - cy, len: h, by: [0.06 * c - 0.027 * s, 0, 0.06 * s + 0.027 * c], speed: 1.5, lag: 0.6 } };
};

/** Shades of grey: the field's own colour comes per patch (green to gold). */
const STALK = 0xc4c4c4;
const EAR = 0xffffff;

/** Every stage of the crop, one patch each, at full height (townView scales the height as it grows). */
export const cropModels: Record<CropModel, Model> = {
  /** 9b: a tile of ploughed earth: two furrows, laid along the ground's slope. */
  fieldSoil: { parts: [box(0, -0.3, 0, TILE, 0.34, TILE, C.SOIL), ...[-0.75, -0.25, 0.25, 0.75].map((x) => box(x, 0.04, 0, 0.2, 0.05, TILE, shade(C.SOIL, 0.8)))] },
  /** 9b: a tile's length of low wattle: withies woven round stakes (owner: "Low woven fence"). Runs along x. */
  fieldFence: { parts: [
    ...Array.from({ length: 6 }, (_, i) => cyl(-0.8 + i * 0.32, -0.25, 0, 0.055, 0.75 + (i % 2) * 0.06, C.TIMBER, 5)),
    ...Array.from({ length: 4 }, (_, k) => box(0, 0.06 + k * 0.1, k % 2 ? 0.035 : -0.035, 1.72, 0.085, 0.05, shade(C.TIMBER_L, k % 2 ? 0.86 : 1.04))),
  ] },
  /** 9b: cabbages and roots: low heads in open leaves. */
  cropVeg: clumps(9, (z, r) => [-0.12, 0.13].flatMap((dz, i) => {
    const x = (r() - 0.5) * 0.1;
    const w = 0.2 + r() * 0.06;
    return [{ ...cone(x, 0.05, z + dz, w * 1.5, 0.1, 0xcfcfcf, 6, r() * 6), open: true }, blob(x, 0.07, z + dz, w, w * 0.85, w, i ? EAR : 0xe6e6e6)];
  })),
  cropSprout: clumps(5, (z, r) => [-0.12, 0.12].map((dz) => ({ ...cone((r() - 0.5) * 0.08, 0.05, z + dz, 0.075, 0.2 + r() * 0.06, dz > 0 ? EAR : 0xe4e4e4, 3, r() * 6), open: true }))),
  cropGreen: clumps(6, (z, r) => [[-0.07, -0.17], [0.07, -0.05], [-0.06, 0.07], [0.06, 0.18]].map(([x, dz], i) => {
    const h = 0.5 + r() * 0.12;
    return swaying({ ...cone(x!, 0.05, z + dz!, 0.11, h, [EAR, 0xdadada, 0xeeeeee, 0xd0d0d0][i]!, 3, r() * 6), open: true }, 0.6, 0.035);
  })),
  // Thin stalks in three loose lines, each bending under one long slim ear, no two as tall, and a leaf here and there.
  cropGrain: ((): Model => {
    const r = rng(7);
    const n = 15; // a multiple of three: the lines run on from one patch into the next
    return { parts: Array.from({ length: n }, (_, i) => {
      const x = ((i % 3) - 1) * 0.14 + (r() - 0.5) * 0.06;
      const z = -PATCH / 2 + ((i + 0.5) * PATCH) / n;
      const h = 0.56 + r() * 0.2;
      const long = 0.32 + r() * 0.08;
      const lean = 0.12 + r() * 0.3;
      // The outer lines lean in over the furrow, so no ear reaches the scarecrow or the fence.
      const turn = r() * 6;
      const ry = i % 3 !== 1 && Math.cos(turn) * x < 0 ? turn + Math.PI : turn;
      // The ear grows from the stalk's tip and leans over, its lower point just round the tip.
      const up = (long / 2 - 0.03) * Math.cos(lean);
      const off = -(long / 2 - 0.03) * Math.sin(lean);
      return [
        blowing({ ...cone(x, 0.05, z, 0.02, h, STALK, 3, ry), open: true }, 0.05 + h / 2, h),
        blowing(centred({ s: 'cone', x: x + off * Math.cos(ry), z: z - off * Math.sin(ry), w: 0.074, h: long, d: 0.074, c: i % 3 ? EAR : 0xe2e2e2, n: 3, t: 0.34, rz: lean, ry }, 0.05 + h + up), 0.05 + h + up, h),
      ];
    }).flat() };
  })(),
  cropStubble: clumps(8, (z, r) => [-0.12, 0.12].map((dz) => ({ ...cyl((r() - 0.5) * 0.06, 0.05, z + dz, 0.07, 0.13 + r() * 0.04, 0xb99a55, 4, 1.2), ry: r() * 6 }))),
  /** Sheaves leant together, tied round the middle. */
  cropStook: ((): Model => {
    const p: Part[] = [cyl(0, 0.05, 0, 0.23, 0.42, C.HAY, 7, 0.52), cyl(0, 0.44, 0, 0.125, 0.06, C.TIMBER_L, 7), { ...cyl(0, 0.49, 0, 0.115, 0.28, shade(C.HAY, 1.08), 7, 1.75), ry: 0.3 }];
    p.push(box(0, 0.76, 0, 0.2, 0.05, 0.2, shade(C.HAY, 1.14), 0.5));
    return { parts: p };
  })(),
};

/** 9b: a field's earth by season (multiplied into its colour): under snow in winter, its furrows showing through. */
export const earthOf = (season: string): [number, number, number] => (season === 'winter' ? [4.2, 7.3, 13] : [1, 1, 1]);

/** 9b: where a field's scarecrow stands (metres from its corner): on a tile corner near the middle, off the furrows walked. Fields under 9 tiles have none. */
export const scarecrowAt = (w: number, h: number): [number, number] | null => (w * h < 9 ? null : [Math.floor(w / 2) * TILE, Math.floor(h / 2) * TILE]);

/** How far through spring and summer a tick is, 0 to 1 (1 in autumn and winter). */
export function growingTime(tick: number): number {
  const s = seasonOf(tick);
  if (s === 'autumn' || s === 'winter') return 1;
  return Math.min(1, ((dayIndex(tick) % (DAYS_PER_SEASON * 4)) + hourOf(tick) / 24) / (DAYS_PER_SEASON * 2));
}

const ramp = (a: number, b: number, v: number): number => Math.min(1, Math.max(0, (v - a) / (b - a)));
const smooth = (t: number): number => t * t * (3 - 2 * t);

export interface CropLook {
  /** What stands on the patches not cut yet (null: nothing). */
  model: CropModel | null;
  /** Its height, 1 full grown. */
  h: number;
  /** 0 green to 1 gold. */
  ripe: number;
  /** Patches cut so far. */
  cut: number;
}

/**
 * What a field shows. `held`: its growth in the sim; `peak`: the most it held this year (the
 * harvest takes `held` down again); `time`: `growingTime`; `max`: the most it can bear; `n`: its patches. A field sown late catches up and
 * ripens with the others in the last of the summer, because the harvest is autumn's for all.
 */
export function cropLook(held: number, peak: number, season: string, time: number, max: number, n: number, crop: Crop = 'wheat'): CropLook {
  // Winter: the stubble of a wheat field stands out of the snow; a vegetable plot lies bare under it.
  if (season === 'winter' && crop !== 'veg') return { model: 'cropGrain', h: 1, ripe: 1, cut: n };
  if (season === 'winter' || Math.max(held, peak) <= 0) return { model: null, h: 0, ripe: 0, cut: 0 };
  if (season === 'autumn') return { model: crop === 'veg' ? 'cropVeg' : 'cropGrain', h: 1, ripe: 1, cut: held <= 0 ? n : Math.min(n - 1, Math.floor((1 - held / Math.max(held, peak)) * n)) };
  const own = Math.min(1, held / max);
  const g = own + (1 - own) * smooth(ramp(0.8, 0.99, time));
  if (g < 0.16) return { model: 'cropSprout', h: 0.45 + 0.75 * (g / 0.16), ripe: 0, cut: 0 };
  if (crop === 'veg') return { model: 'cropVeg', h: 0.5 + 0.5 * ramp(0.16, 0.85, g), ripe: 0, cut: 0 };
  if (g < 0.55) return { model: 'cropGreen', h: 0.45 + 0.75 * ramp(0.16, 0.55, g), ripe: 0, cut: 0 };
  return { model: 'cropGrain', h: 0.72 + 0.28 * ramp(0.55, 0.85, g), ripe: smooth(ramp(0.7, 1, g)), cut: 0 };
}

/** Does a stook stand on cut patch `i`? On every other of the last patches cut; the older ones have been carted in. */
export const stookAt = (i: number, cut: number, n: number): boolean => cut < n && i < cut && i >= cut - 9 && i % 3 === 1;

/** One stand of crop as it is drawn: which model, where on the farm, its height and its colour (linear, multiplied in). */
export interface Stand {
  k: CropModel;
  x: number;
  z: number;
  h: number;
  c: readonly [number, number, number];
}

/** sRGB hex to linear, as three's Color does it; by hand so the building models still load without three (tools, tests). */
const linear = (c: number): readonly [number, number, number] => [c >> 16, (c >> 8) & 255, c & 255].map((v) => {
  const s = v / 255;
  return s < 0.04045 ? s * 0.0773993808 : (s * 0.9478672986 + 0.0521327014) ** 2.4;
}) as unknown as [number, number, number];
const SPROUT = linear(0x86b547);
const GREEN = linear(0x6f9a3e);
const GOLD = linear(0xd2ae4e);
const BARLEY = linear(0xe2d391); // 9c: paler than wheat
const FLAX = linear(0xb9a566); // 9f: duller, after its blue-green summer
const FLAX_GREEN = linear(0x6f93a8);
const WHITE = [1, 1, 1] as const;

/** Everything standing on a field that looks like `l`; `id` (the field's) sets each patch's own height and shade. */
export function standsOf(l: CropLook, id: number, patches: readonly { x: number; z: number }[], crop: Crop = 'wheat'): Stand[] {
  const gold = crop === 'barley' ? BARLEY : crop === 'flax' ? FLAX : GOLD;
  if (!l.model) return [];
  const out: Stand[] = [];
  for (const [i, { x, z }] of patches.entries()) {
    if (i < l.cut) {
      if (l.model === 'cropVeg') continue; // pulled up whole
      out.push({ k: 'cropStubble', x, z, h: 1, c: WHITE });
      if (stookAt(i, l.cut, patches.length)) out.push({ k: 'cropStook', x, z, h: 1, c: WHITE });
      continue;
    }
    // No two patches quite the same height or shade, and they don't all turn gold on one day.
    const own = ((Math.imul(id * 32 + i, 2654435761) >>> 0) % 1000) / 1000;
    const g = l.model === 'cropVeg' ? 0 : Math.min(1, l.ripe * (0.85 + 0.3 * own));
    const from = l.model === 'cropSprout' ? SPROUT : crop === 'flax' ? FLAX_GREEN : GREEN;
    const k = 0.9 + 0.16 * own;
    out.push({ k: l.model, x, z, h: l.h * (0.92 + 0.1 * own), c: [0, 1, 2].map((j) => (from[j]! + (gold[j]! - from[j]!) * g) * k) as [number, number, number] });
  }
  return out;
}
