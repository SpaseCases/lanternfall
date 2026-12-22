// Buildings pass: nothing in a building may clip. The check itself on small cases, every model
// (alone and in the sets the town view stacks), and the test town as the game places it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipProblems } from '../src/dev/clipChecks.ts';
import { box, roof } from '../src/render/city/kit.ts';
import type { Part } from '../src/render/props.ts';
import { testTown } from '../src/sim/town.ts';
import { problemsOf, sets, townProblems } from '../tools/clip-check.ts';

const kinds = (parts: Part[]): string[] => clipProblems(parts).map((p) => p.kind);
const wall = box(0, 0, 0, 2, 2, 0.3, 0x888888);

test('clip check: finds a floating part, a flicker, a beam end showing, a chest in a wall and a blocked door', () => {
  assert.deepEqual(kinds([wall, box(0, 2, 0, 2, 0.2, 0.3, 0x444444)]), []);
  assert.deepEqual(kinds([wall, box(0, 2.5, 0, 0.5, 0.2, 0.3, 0x444444)]), ['floating']);
  assert.deepEqual(kinds([wall, box(0, 0.5, 0.05, 0.5, 0.5, 0.2, 0x444444)]), ['flicker']);
  assert.ok(kinds([wall, box(0, 1, 0.5, 0.12, 0.12, 1.36, 0x442200)]).includes('poke'));
  assert.ok(kinds([wall, { ...box(0, 0, 0.3, 0.6, 0.5, 0.5, 0x664422), g: 1 }]).includes('things'));
  assert.ok(kinds([wall, { ...box(0, 0.1, 0.16, 0.8, 1.6, 0.06, 0x553311), door: true }, { ...box(0, 0, 0.7, 0.4, 0.6, 0.4, 0x664422), g: 1 }]).includes('door'));
});

test('clip check: a post under a roof is a join', () => {
  const hut = (top: number): Part[] => [box(0, 0, 0, 0.2, top, 0.2, 0x553311), roof(0, 2, 0, 2, 1, 2, 0xaa4422)];
  assert.deepEqual(kinds(hut(2.3)), []);
});

test('every building, yard prop and set drawn together is free of clipping', () => {
  const bad = Object.entries(sets()).flatMap(([id, parts]) => (problemsOf(id, parts).length ? [`${id}: node tools/clip-check.ts "${id}"`] : []));
  assert.deepEqual(bad, []);
});

test('the test town as the game places it is free of clipping', () => {
  assert.deepEqual(townProblems(testTown(1)), []);
});
