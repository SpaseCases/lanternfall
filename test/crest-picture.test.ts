// M21: the crest in the menus: clean pixels, a closed outline, every symbol to be seen at every size used.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_CUTS, HOUSE_CREST, PATTERNS, SYMBOLS } from '../src/sim/noble.ts';
import { crestPixels } from '../src/ui/crestPixels.ts';

const own = HOUSE_CREST.frontier;
const ink = (d: Uint8ClampedArray, i: number): boolean => d[i * 4] === 31 && d[i * 4 + 1] === 21 && d[i * 4 + 2] === 18;

test('no cloth touches the clear ground without ink between', () => {
  for (const on of ['flag', 'shield'] as const) for (const cut of FLAG_CUTS) for (const rows of [24, 31, 63, 70]) {
    const { w, h, data } = crestPixels({ ...own, cut }, on, rows);
    assert.equal(h, rows);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!data[i * 4 + 3] || ink(data, i)) continue;
      assert.ok(x > 0 && y > 0 && x < w - 1 && y < h - 1, `${on} ${cut} ${rows}: cloth on the rim at ${x},${y}`);
      for (const j of [i - 1, i + 1, i - w, i + w]) assert.equal(data[j * 4 + 3], 255, `${on} ${cut} ${rows}: open at ${x},${y}`);
    }
  }
});

test('every symbol and pattern gives its own picture, even in the smallest', () => {
  for (const rows of [24, 31, 70]) {
    const seen = new Set<string>();
    for (const symbol of SYMBOLS) for (const pattern of PATTERNS) seen.add(crestPixels({ ...own, symbol, pattern }, 'shield', rows).data.join());
    assert.equal(seen.size, SYMBOLS.length * PATTERNS.length, `${rows} rows`);
  }
});
