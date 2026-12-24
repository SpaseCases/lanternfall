// Shared by the farm-moves tests here. One file per animal, because Node runs test files side by side
// but the tests inside a file one after another.
import assert from 'node:assert/strict';
import test from 'node:test';
import { farmBody } from '../../src/data/farmAnimals.ts';
import { farmBake } from '../../tools/bake/farmBake.ts';
import { motionProblems } from '../../tools/farm-motion.ts';
import { readCrowd } from '../../tools/weapon-preview.ts';

// Moving: against the still, nothing passes through anything new, comes loose or sinks in; planted feet stay put.
// Every 24th frame here; `node tools/farm-motion.ts check pig|sheep|chicken` does them all.
export const moves = (kind: 'pig' | 'sheep' | 'chicken', colour: string) => test(`${kind} ${colour} moves without clipping or sliding, and its file is up to date`, () => {
  const m = farmBake(kind, colour), file = readCrowd(`public/units/${farmBody(kind, colour)}.bin`);
  assert.deepEqual(motionProblems(m, undefined, 24).problems, []);
  assert.ok(Object.values(m.miss).every((x) => x < 0.0005), 'a leg misses its foot');
  const again = `bake again (node tools/bake-animals.ts --only=${kind})`;
  assert.ok(file.pos.length === m.baked.positions.length && m.baked.positions.every((x, i) => Math.abs(x - file.pos[i]!) < 1e-4) && m.baked.colors.every((x, i) => x === file.col[i]), again);
  assert.ok(file.frames.length === m.baked.frames.length && m.baked.frames.every((x, i) => Math.abs(x - file.frames[i]!) < 0.002), again);
});
