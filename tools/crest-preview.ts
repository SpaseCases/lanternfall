// 9j: node tools/crest-preview.ts [out.png]: every symbol and pattern, and the six houses' own crests, as flags and shields.
import { drawCrest, flagEnd, flagTall, type Ground } from '../src/render/crestArt.ts';
import { DYES, FLAG_CUTS, HOUSE_CREST, NOBLE_IDS, PATTERNS, SYMBOLS, type Crest } from '../src/sim/noble.ts';
import { writePng } from './png.ts';

const S = 96, GAP = 10, COLS = 12, CW = Math.round(S * 1.5) + GAP;
const own = HOUSE_CREST.royal;
const rows: [Crest, Ground][][] = [
  NOBLE_IDS.flatMap((id) => [[HOUSE_CREST[id], 'flag'], [HOUSE_CREST[id], 'shield']] as [Crest, Ground][]),
  SYMBOLS.map((symbol) => [{ ...own, symbol, cut: 'square' }, 'flag']),
  SYMBOLS.map((symbol) => [{ ...own, symbol, pattern: 'halves' }, 'shield']),
  PATTERNS.flatMap((pattern) => [[{ ...own, pattern, symbol: 'lantern', cut: 'square' }, 'flag'], [{ ...own, pattern, symbol: 'lantern' }, 'shield']] as [Crest, Ground][]),
  [...FLAG_CUTS.map((cut): [Crest, Ground] => [{ ...own, cut, symbol: 'raven', pattern: 'quarters' }, 'flag']), ...(Object.keys(DYES) as (keyof typeof DYES)[]).slice(0, 8).map((field): [Crest, Ground] => [{ ...own, field, charge: field === 'cream' ? 'black' : 'cream', symbol: 'wheel', cut: 'square' }, 'flag'])],
];
const [W, H] = [COLS * CW + GAP, rows.length * (S + GAP) + GAP];
const px = new Uint8Array(W * H * 4).fill(255);
for (let i = 0; i < W * H; i++) px.set([96, 112, 84], i * 4);
rows.forEach((row, j) => row.forEach(([c, on], i) => {
  const d = drawCrest(c, on, S);
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    const [u, v] = [(x + 0.5) / d.w, (y + 0.5) / d.h];
    if (on === 'flag' && (u > flagEnd(c.cut, v) || Math.abs(v - 0.5) * 2 > flagTall(c.cut, u))) continue;
    px.set(d.data.subarray((y * d.w + x) * 4, (y * d.w + x) * 4 + 4), ((GAP + j * (S + GAP) + y) * W + GAP + i * CW + x) * 4);
  }
}));
const out = process.argv[2] ?? 'crest-preview.png';
const rgb = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) rgb.set(px.subarray(i * 4, i * 4 + 3), i * 3);
writePng(out, W, H, rgb);
console.log(out);
