// 9i: a site rises in three stages as its work goes down.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODELS } from '../src/render/city/buildings.ts';
import { siteModel, siteStage } from '../src/render/city/rising.ts';
import { BUILDINGS, GRAND, TICK_HZ, type BuildingKind } from '../src/sim/config.ts';

test('every building goes through footings, frame and walls, in that order, and each has its model', () => {
  for (const kind of Object.keys(BUILDINGS) as BuildingKind[]) {
    const total = Math.round(BUILDINGS[kind].build * TICK_HZ);
    if (!total) continue; // the main building is raised, not built
    const seen: number[] = [];
    for (let work = total; work > 0; work--) {
      const b = { kind, work, grade: 0 }, k = siteStage(b);
      assert.ok(siteModel(b) in MODELS, `${kind}: ${siteModel(b)}`);
      if (seen[seen.length - 1] !== k) seen.push(k);
    }
    assert.deepEqual(seen, [1, 2, 3], kind);
  }
});

test('a church made grand starts again from its footings', () => {
  assert.equal(siteStage({ kind: 'church', grade: 1, work: GRAND.church.build * TICK_HZ }), 1);
  assert.equal(siteStage({ kind: 'church', grade: 1, work: 1 }), 3);
});
