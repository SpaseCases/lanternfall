// M21: a crest as fine pixels for the menus (crestPicture.ts puts them on a canvas): the same drawing the town
// flies (render/crestArt.ts), cut to a shield or to the flag's own shape, with an inked outline and folds. Pure.

import { DYES, type Crest } from '../sim/noble.ts';
import { drawCrest, flagEnd, FLAG_ROWS, flagTall, type Ground } from '../render/crestArt.ts';

type P2 = readonly [number, number];
const INK = [31, 21, 18] as const;
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const curve = (a: P2, b: P2, c: P2, d: P2): P2[] => Array.from({ length: 14 }, (_, i) => {
  const t = (i + 1) / 14, s = 1 - t;
  const on = (k: 0 | 1): number => s ** 3 * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t ** 3 * d[k];
  return [on(0), on(1)] as const;
});

/** The outline of the cloth or the shield, in shares of the drawing's width and height. */
function outline(c: Crest, on: Ground): P2[] {
  if (on === 'shield') return [[0, 0], [1, 0], [1, 0.46], ...curve([1, 0.46], [1, 0.72], [0.76, 0.89], [0.5, 1]), ...curve([0.5, 1], [0.24, 0.89], [0, 0.72], [0, 0.46])];
  const at = (u: number, v: number): P2 => [u, 0.5 + (v - 0.5) * flagTall(c.cut, u)];
  const edge = (v: 0 | 1): P2[] => Array.from({ length: 13 }, (_, i) => at((i / 12) * flagEnd(c.cut, v), v));
  return [...edge(0), ...FLAG_ROWS[c.cut].map((v) => at(flagEnd(c.cut, v), v)), ...edge(1).reverse()];
}
function within(p: readonly P2[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i]!, [bx, by] = p[j]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** The picture, `rows` pixels high: RGBA bytes, clear outside. The outline takes the outermost pixel all round. */
export function crestPixels(c: Crest, on: Ground, rows: number): { w: number; h: number; data: Uint8ClampedArray<ArrayBuffer> } {
  const d = drawCrest(c, on, rows - 2, { small: true });
  const [w, h] = [d.w + 2, d.h + 2];
  const shape = outline(c, on);
  const dyes = [rgb(DYES[c.field]), rgb(DYES[c.charge])] as const;
  /** Which dye a pixel has: 0 the cloth's, 1 the drawing's, -1 none. */
  const dye = new Int8Array(w * h).fill(-1);
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    if (!within(shape, (x + 0.5) / d.w, (y + 0.5) / d.h)) continue;
    const i = (y * d.w + x) * 4;
    dye[(y + 1) * w + x + 1] = dyes[1].every((n, k) => n === d.data[i + k]) ? 1 : 0;
  }
  const at = (x: number, y: number): number => (x < 0 || x >= w || y < 0 || y >= h ? -1 : dye[y * w + x]!);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const mine = at(x, y), over = at(x, y - 1);
    if (mine < 0) {
      if (over >= 0 || at(x, y + 1) >= 0 || at(x - 1, y) >= 0 || at(x + 1, y) >= 0) data.set([...INK, 255], (y * w + x) * 4);
      continue;
    }
    // Folds down the cloth, two faces on a shield; light on the drawing's upper edge and shade under it.
    let light = on === 'flag' ? [1.08, 1, 0.86, 1][Math.floor(((x + y * 0.18) / w) * 9) % 4]! : x < w / 2 ? 1.05 : 0.88;
    if (over >= 0 && over !== mine) light *= mine ? 1.14 : 0.8;
    if (at(x, y + 1) < 0) light *= 0.8;
    const base = dyes[mine as 0 | 1];
    data.set([base[0] * light, base[1] * light, base[2] * light, 255], (y * w + x) * 4);
  }
  return { w, h, data };
}
