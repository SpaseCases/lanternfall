// 7g: the code-built farm animals: no piece passes through another, comes loose or dips back into the
// skin; every piece and the cut markings are closed; the eyes show; the feet stand on the ground.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FARM, farmProblems } from '../../tools/farm-check.ts';

// One of each shape, in the colour with the most cutting. `node tools/farm-check.ts` does every colour.
for (const n of ['pig spotted', 'sheep black-face', 'sheep ram', 'chicken speckled', 'chicken cock']) test(`${n} is whole and nothing clips`, () => assert.deepEqual(farmProblems(FARM[n]!()), []));
