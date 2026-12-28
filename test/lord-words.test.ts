// 9s: every warlord has words for every moment and parley, every ruler an answer, and every one a face.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LORD_IDS } from '../src/sim/config.ts';
import { NOBLE_IDS } from '../src/sim/noble.ts';
import { PARLEY_KINDS } from '../src/sim/parley.ts';
import { parleyWords, REPLIES, STANCE, VOICES } from '../src/ui/lordWords.ts';
import { cellSvg, CELL_H, CELL_W, gateSvg } from '../src/ui/dungeonArt.ts';
import { FACE_IDS, faceSvg } from '../src/ui/paperFaces.ts';

test('9s: each parley names its price once, and no line is said twice', () => {
  const said: string[] = [];
  for (const l of LORD_IDS) {
    for (const k of PARLEY_KINDS) {
      const words = parleyWords(l, k, '24 gold');
      assert.equal(words.join(' ').split('24 gold').length, 2, `${l} ${k}`);
      assert.ok(words.join(' ').length < 260 && !words.join(' ').includes('{'), `${l} ${k}`);
      said.push(...words);
    }
    said.push(...VOICES[l].held, ...Object.values(VOICES[l].said), ...Object.values(VOICES[l].back));
    assert.ok(Object.values(VOICES[l].said).every((w) => w.length > 8 && w.length < 120), l);
  }
  for (const n of NOBLE_IDS) for (const k of PARLEY_KINDS) for (const st of STANCE[k]) assert.ok(REPLIES[n][st].length > 5);
  said.push(...NOBLE_IDS.flatMap((n) => Object.values(REPLIES[n])));
  assert.equal(new Set(said).size, said.length);
});

test('9s: ten faces, each cut the same every time and inside its picture', () => {
  assert.deepEqual([...FACE_IDS].sort(), [...LORD_IDS, ...NOBLE_IDS].sort());
  const all = FACE_IDS.map((id) => faceSvg(id));
  assert.deepEqual(FACE_IDS.map((id) => faceSvg(id)), all);
  for (const [i, svg] of all.entries()) {
    for (const m of svg.matchAll(/points="([^"]+)"/g)) {
      for (const p of m[1]!.split(' ')) {
        const [x, y] = p.split(',').map(Number) as [number, number];
        assert.ok(x >= -20 && x <= 320 && y >= -36 && y <= 384, `${FACE_IDS[i]} ${p}`);
      }
    }
  }
});

test('34: every warlord has his cell and his day at the gate, cut the same every time and inside the picture', () => {
  const all = LORD_IDS.flatMap((l) => [gateSvg(l), ...([0, 1, 2] as const).map((signs) => cellSvg(l, 7, signs))]);
  assert.equal(new Set(all).size, all.length);
  assert.equal(cellSvg('widow', 7, 1), cellSvg('widow', 7, 1));
  for (const svg of all) {
    assert.ok(!/NaN|undefined/.test(svg));
    // His portrait inside it has its own coordinates, checked above.
    for (const m of svg.replace(/<svg x=.*?<\/svg>/s, '').matchAll(/points="([^"]+)"/g)) for (const p of m[1]!.split(' ')) {
      const [x, y] = p.split(',').map(Number) as [number, number];
      assert.ok(x >= -20 && x <= CELL_W - 20 && y >= -14 && y <= CELL_H - 14, p);
    }
  }
});
