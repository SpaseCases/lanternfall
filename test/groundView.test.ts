// 13: the painted ground is patched, not painted again, when buildings and roads come and go, and the next
// season's is painted ahead of its turn. Either way it must be the very picture a fresh painting gives.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useValley } from '../src/sim/land.ts';
import { removeRoad } from '../src/sim/roads.ts';
import { buildRoad } from '../src/sim/roadWay.ts';
import { createPathView } from '../src/render/city/pathView.ts';
import { forestTown } from '../tools/forester-preview.ts';
import { groundCase } from './groundCase.ts';

test('13: the ground patched round roads and buildings is as painted fresh', () => {
  const { s, season, keep, kept, same, asAtFirst } = groundCase();
  const painted = kept.texture.version;
  const at = s.buildings.findIndex((b) => b.kind !== 'keep');
  const [gone] = s.buildings.splice(at, 1);
  s.gridRev++;
  same(season, 'a building gone');
  s.buildings.push(gone!);
  s.gridRev++;
  asAtFirst('a building put back');
  assert.equal(kept.texture.version, painted, 'the ground is not sent again for a building');

  const roads = s.roads.length;
  buildRoad(s, keep.x - 6, keep.y + 6, keep.x + 6, keep.y + 6);
  assert.ok(s.roads.length > roads, 'a road was laid');
  removeRoad(s, s.roads[3]!);
  same(season, 'a road laid, with a gap in it');
  useValley(null);
});

test('13: the roads in the paths\' picture, patched where they changed, are as drawn fresh', () => {
  const { s } = forestTown(1);
  const keep = s.buildings.find((b) => b.kind === 'keep')!;
  const kept = createPathView();
  kept.update(s, 'summer');
  const same = (what: string): void => {
    kept.update(s, 'summer');
    const fresh = createPathView();
    fresh.update(s, 'summer');
    const [a, b] = [kept, fresh].map((v) => Buffer.from((v.uniforms.uPaths.value.image as { data: Uint8Array }).data));
    assert.ok(a!.equals(b!), what);
  };
  s.stone += 500;
  buildRoad(s, keep.x - 6, keep.y + 6, keep.x + 6, keep.y + 6);
  buildRoad(s, keep.x + 6, keep.y + 6, keep.x + 6, keep.y + 14);
  same('gravel laid');
  buildRoad(s, keep.x, keep.y + 6, keep.x + 6, keep.y + 6, true);
  same('part of it paved');
  for (const t of [...s.roads].slice(2, 6)) removeRoad(s, t);
  same('some taken up');
});
