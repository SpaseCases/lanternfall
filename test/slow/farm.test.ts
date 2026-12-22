// 7g: the code-built farm animals: no piece passes through another, comes loose or dips back into the
// skin; every piece and the cut markings are closed; the eyes show; the feet stand on the ground.
import assert from 'node:assert/strict';
import test from 'node:test';
import { farmBody } from '../../src/data/farmAnimals.ts';
import { farmBake } from '../../tools/bake/farmBake.ts';
import { FARM, farmProblems } from '../../tools/farm-check.ts';
import { motionProblems } from '../../tools/farm-motion.ts';
import { readCrowd } from '../../tools/weapon-preview.ts';

// One of each shape, in the colour with the most cutting. `node tools/farm-check.ts` does every colour.
for (const n of ['pig spotted', 'sheep black-face', 'sheep ram', 'chicken speckled', 'chicken cock']) test(`${n} is whole and nothing clips`, () => assert.deepEqual(farmProblems(FARM[n]!()), []));

// Moving: against the still, nothing passes through anything new, comes loose or sinks in; planted feet stay put.
// Every 24th frame here; `node tools/farm-motion.ts check pig|sheep|chicken` does them all.
for (const [kind, colour] of [['pig', 'pink'], ['sheep', 'ram'], ['chicken', 'brown'], ['chicken', 'cock']] as const) test(`${kind} ${colour} moves without clipping or sliding, and its file is up to date`, () => {
  const m = farmBake(kind, colour), file = readCrowd(`public/units/${farmBody(kind, colour)}.bin`);
  assert.deepEqual(motionProblems(m, undefined, 24).problems, []);
  assert.ok(Object.values(m.miss).every((x) => x < 0.0005), 'a leg misses its foot');
  const again = `bake again (node tools/bake-animals.ts --only=${kind})`;
  assert.ok(file.pos.length === m.baked.positions.length && m.baked.positions.every((x, i) => x === file.pos[i]) && m.baked.colors.every((x, i) => x === file.col[i]), again);
  assert.ok(file.frames.length === m.baked.frames.length && m.baked.frames.every((x, i) => Math.abs(x - file.frames[i]!) < 0.002), again);
});
