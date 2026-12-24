// 7g: the river's fish in motion: against the approved still, no fin or jaw passes through anything new, comes off or
// sinks in; the skin stays closed and keeps its area at its most bent; and the files in the game are up to date.
// Every 12th frame here; `node tools/farm-motion.ts check fish` does them all.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FISH_KINDS, fishBody } from '../src/data/fish.ts';
import { matsAt } from '../tools/bake/animals.ts';
import { skinPositions } from '../tools/bake/crowdFile.ts';
import { fishBake } from '../tools/bake/fishMoves.ts';
import { motionProblems } from '../tools/farm-motion.ts';
import { readCrowd } from '../tools/weapon-preview.ts';

for (const k of FISH_KINDS) test(`${k} swims, darts, leaps and flops without clipping, and its file is up to date`, () => {
  const m = fishBake(k), b = m.baked, file = readCrowd(`public/units/${fishBody(k)}.bin`);
  assert.deepEqual(motionProblems(m, undefined, 12).problems, []);
  const again = 'bake again (node tools/bake-animals.ts --only=fish)';
  assert.ok(file.pos.length === b.positions.length && b.positions.every((x, i) => Math.abs(x - file.pos[i]!) < 1e-4) && b.colors.every((x, i) => x === file.col[i]), again);
  assert.ok(file.frames.length === b.frames.length && b.frames.every((x, i) => Math.abs(x - file.frames[i]!) < 0.002), again);
  // The cut markings: corners that share a place at rest must share it in every frame.
  const at = new Map<string, number[]>(), n = b.positions.length / 3, part = (i: number): string => ([...b.bones.subarray(i * 2, i * 2 + 2)].some((x) => x > 4) ? 'limb' : 'body');
  for (let i = 0; i < n; i++) { const s = `${part(i)} ${[0, 1, 2].map((d) => b.positions[i * 3 + d]!.toFixed(5)).join()}`; (at.get(s) ?? at.set(s, []).get(s)!).push(i); }
  const area = (p: ArrayLike<number>): number => { let a = 0; for (let t = 0; t < b.index.length; t += 3) { const [i, j, l] = [b.index[t]! * 3, b.index[t + 1]! * 3, b.index[t + 2]! * 3], u = [0, 1, 2].map((d) => p[j + d]! - p[i + d]!), v = [0, 1, 2].map((d) => p[l + d]! - p[i + d]!); a += Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2; } return a; };
  const still = area(b.positions);
  for (const c of b.clips) if (!c.name.includes('(')) for (let f = 0; f < c.count; f += 9) {
    const p = skinPositions(b.positions, b.bones, b.weights, matsAt(b, c.start + f));
    let slit = 0;
    for (const ids of at.values()) for (const i of ids) slit = Math.max(slit, Math.hypot(...[0, 1, 2].map((d) => p[i * 3 + d]! - p[ids[0]! * 3 + d]!)));
    assert.ok(slit < 0.0003, `${c.name} frame ${f}: a slit of ${(slit * 1000).toFixed(2)} mm`);
    assert.ok(Math.abs(area(p) / still - 1) < 0.03, `${c.name} frame ${f}: area ${(100 * area(p) / still).toFixed(1)}%`);
  }
  // The flop lies on the ground from first to last frame, and ends as it began.
  const flop = b.clips.find((c) => c.name === 'fall')!, [a, z] = [0, flop.count - 1].map((f) => skinPositions(b.positions, b.bones, b.weights, matsAt(b, flop.start + f)));
  assert.ok(Math.min(...Array.from({ length: n }, (_, i) => a![i * 3 + 1]!)) ** 2 < 1e-6);
  assert.ok(a!.every((x, i) => Math.abs(x - z![i]!) < 0.002), 'the flop ends as it began');
});
