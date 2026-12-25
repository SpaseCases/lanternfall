// 12a: the game's size. Everything in public/ is copied into the build as it is; the code is small beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { packedBody } from '../src/data/unitPack.ts';

const size = (dir: string): number => fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(`${dir}/${e.name}`) : fs.statSync(`${dir}/${e.name}`).size), 0);

test('the bundled files stay under their size', () => {
  assert.ok(size('public/units') < 27e6, `public/units is ${(size('public/units') / 1e6).toFixed(1)} MB (27 at most)`);
  assert.ok(size('public') < 45e6, `public is ${(size('public') / 1e6).toFixed(1)} MB (45 at most)`);
});

test('every character file is stored packed', () => {
  const plain = fs.readdirSync('public/units').filter((f) => f.endsWith('.bin') && !packedBody(fs.readFileSync(`public/units/${f}`)));
  assert.deepEqual(plain, [], 'write these with tools/unitFile.ts');
});
