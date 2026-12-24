// The ten workshops built up (9g), each trade told apart from above (11e; owner, 2026-12-24: "Do all of that").
// Each trade's own function, called with `great`, builds the shop with its bigger feature; `stoneShop` then lays
// the finish over it: plaster to stone, the trade's own roof with a pattern in it, gilt points, a flagged yard.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { brewery } from './brewery.ts';
import { bakery, windmill } from './farmstead.ts';
import { coppersmith, forge, mint } from './forges.ts';
import { finial, SLATES } from './homes.ts';
import { smokehouse } from './huts.ts';
import { box, C, shade } from './kit.ts';
import { flagstones } from './paving.ts';
import { weaver } from './trading.ts';
import { smelter, smithy } from './worksites.ts';

const LIME = 0xb5ab95;
const FLAGS = 0x99938a;

const rgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
/** How much lighter or darker `c` is than `base`, if it is a shade of it; else 0. */
function shadeOf(c: number, base: number): number {
  const a = rgb(c);
  const b = rgb(base);
  const k = (a[0] + a[1] + a[2]) / (b[0] + b[1] + b[2]);
  return a.every((v, i) => Math.abs(v - Math.min(255, b[i]! * k)) < 5) ? k : 0;
}
const bright = (c: number): number => rgb(c).reduce((a, b) => a + b, 1);
const ROOFS = [C.TILE, C.TILE_D, C.THATCH, C.THATCH_D, 0x6d5a45, C.SLATE] as const;

/** The kit's plaster, the bakery's and the brewery's. */
const PLASTERS = [C.PLASTER, 0xf0dfb4, 0xe6d3a6] as const;

interface Finish { roof: number; accent: number; laid: 'bands' | 'edge' }
/** Is the piece at `x` along the roof and `f` of the way up it one of the accent's? */
const PATTERN: Record<Finish['laid'], (x: number, f: number, half: number) => boolean> = {
  bands: (_x, f) => (f > 0.2 && f < 0.36) || (f > 0.6 && f < 0.74),
  edge: (x, f, half) => f < 0.14 || f > 0.84 || (half > 0.8 && Math.abs(x) > half - 0.3),
};

/** A workshop built up: what was plaster is stone, its roof is the trade's own, and its yard is flagged. */
export function stoneShop(m: Model, size: number, look: Finish, shakes = false): Model {
  const s = size * 2 - 0.2;
  let paved = false;
  let top: Part | null = null;
  // Where each covered slope starts and ends, by its size: pieces that slip are parts of their own.
  const spans = new Map<string, [number, number]>();
  const spanOf = (p: Part): string => `${p.w.toFixed(3)},${p.h.toFixed(3)}`;
  for (const p of m.parts) if (p.skin && p.v) {
    const a = spans.get(spanOf(p)) ?? [Infinity, -Infinity];
    for (let i = 1; i < p.v.length; i += 3) a[0] = Math.min(a[0], p.v[i]!), a[1] = Math.max(a[1], p.v[i]!);
    spans.set(spanOf(p), a);
  }
  const parts = m.parts.map((p): Part => {
    if (p.s === 'box' && p.y <= 0 && p.h < 0.1 && p.w > size && p.d > size) {
      paved = true;
      return { ...p, c: shade(FLAGS, 0.72) };
    }
    // Shakes of many tones: every thin board lying on a slope is one of the roof's.
    if (shakes && p.s === 'box' && Math.abs(p.rx ?? 0) > 0.2 && Math.min(p.w, p.h, p.d) < 0.12 && Math.max(p.w, p.h, p.d) < 0.9) {
      const [a, b, c] = rgb(p.c);
      return { ...p, c: shade(look.roof, 0.72 + ((a + b + c) / 765) * 0.75) };
    }
    const wall = PLASTERS.reduce((k, c) => k || shadeOf(p.c, c), 0);
    if (wall) return { ...p, c: shade(LIME, wall) };
    const pot = p.s === 'cyl' && p.w < 0.3;
    if (!pot && (p.s === 'roof' || p.skin || p.laid || p.s === 'cone' || (p.s === 'cyl' && (p.t ?? 1) < 0.9) || (p.s === 'box' && Math.abs(p.rx ?? 0) > 0.2))) {
      for (const base of ROOFS) {
        const k = shadeOf(p.c, base);
        if (!k) continue;
        if (p.s === 'roof' && (!top || p.y + p.h > top.y + top.h)) top = p;
        if (p.s !== 'mesh') return { ...p, c: shade(look.roof, k) };
        const [lo, hi] = spans.get(spanOf(p))!;
        const vc = p.vc!.map((c, i) => {
          const j = Math.floor(i / 4) * 36, v = p.v!; // four triangles a piece, its corners in the first two
          const [x, y] = [(v[j + 3]! + v[j + 6]!) / 2, (v[j + 1]! + v[j + 4]!) / 2];
          const on = hi - lo > 0.6 && PATTERN[look.laid](x, (y - lo) / (hi - lo), p.w / 2);
          return shade(on ? look.accent : look.roof, bright(c) / bright(p.c));
        });
        return { ...p, c: shade(look.roof, k), vc };
      }
    }
    return p;
  });
  if (!paved) parts.push(box(0, 0, 0, s, 0.035, s, shade(FLAGS, 0.72)));
  // No flag where a wall or a kiln stands on it.
  const big = m.parts.filter((p) => (p.s === 'box' || p.s === 'cyl') && p.y < 0.1 && p.h > 0.2 && p.w > 1 && p.d > 1 && !p.rx && !p.rz);
  const under = (x: number, z: number): boolean => big.some((p) => {
    const turned = p.s === 'box' && Math.abs(Math.sin(p.ry ?? 0)) > 0.7;
    return Math.abs(x - p.x) < (turned ? p.d : p.w) * 0.36 && Math.abs(z - p.z) < (turned ? p.w : p.d) * 0.36;
  });
  parts.push(flagstones(Math.round(look.roof % 9973), s, paved ? 0.04 : 0.035, 0.55, FLAGS, { clear: under }));
  // Gilt points at both ends of the highest ridge.
  const ridge = top as Part | null;
  if (ridge) {
    const a = ridge.ry ?? 0;
    for (const e of [-1, 1]) {
      const u = e * (ridge.w / 2 - 0.12);
      parts.push(...finial(ridge.x + Math.cos(a) * u, ridge.y + ridge.h - 0.05, ridge.z - Math.sin(a) * u, 0.8));
    }
  }
  return { ...m, parts };
}

/** Blue slate, amber tile, new cedar, hop-green slate, pale stone, crimson tile, black slate, green copper, lead, heather slate. */
export const greatShops = {
  windmillGreat: stoneShop(windmill(true), 2, { roof: SLATES, accent: 0x8391ab, laid: 'bands' }),
  bakeryGreat: stoneShop(bakery(true), 2, { roof: 0xb97a2c, accent: 0x94521f, laid: 'bands' }),
  smokehouseGreat: stoneShop(smokehouse(true), 2, { roof: 0x714a30, accent: 0x714a30, laid: 'bands' }, true),
  breweryGreat: stoneShop(brewery(true), 2, { roof: 0x4c6643, accent: 0x788a55, laid: 'bands' }),
  smelterGreat: stoneShop(smelter(true), 2, { roof: 0xb9a983, accent: 0x7d6f57, laid: 'edge' }),
  smithyGreat: stoneShop(smithy(true), 2, { roof: 0x83272a, accent: 0x4c2429, laid: 'bands' }),
  forgeGreat: stoneShop(forge(true), 2, { roof: 0x2f323c, accent: 0x5e3b34, laid: 'edge' }),
  coppersmithGreat: stoneShop(coppersmith(true), 2, { roof: 0x46897a, accent: 0xa9623a, laid: 'edge' }),
  mintGreat: stoneShop(mint(true), 2, { roof: 0x97a3b0, accent: 0xb89a4c, laid: 'edge' }),
  weaverGreat: stoneShop(weaver(true), 2, { roof: 0x6b4e74, accent: 0x927096, laid: 'edge' }),
} satisfies Record<string, Model>;
