// Round 4: the graphics quality levels only ever add detail from Low to High.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_QUALITY, isQuality, QUALITIES, QUALITY } from '../src/render/quality.ts';

test('quality levels add detail from low to high', () => {
  const [low, medium, high] = QUALITIES.map((q) => QUALITY[q]!);
  for (const [a, b] of [[low!, medium!], [medium!, high!]] as const) {
    assert.ok(a.grass <= b.grass && a.flowers <= b.flowers && a.farTrees <= b.farTrees && a.townProps <= b.townProps && a.shadowMap <= b.shadowMap);
    assert.ok(Number(a.ferns) <= Number(b.ferns) && Number(a.floor) <= Number(b.floor) && Number(a.wind) <= Number(b.wind) && Number(a.liteCrowns) >= Number(b.liteCrowns) && a.lights <= b.lights);
  }
  assert.equal(high!.grass, 1);
  assert.equal(low!.grass, 0);
  // 11a: Low draws as it did before the air effects; only High has the two costly ones.
  assert.equal(low!.air, null);
  assert.ok(medium!.air && !medium!.air.mirror && !medium!.air.shafts);
  assert.ok(high!.air && Object.values(high!.air).every(Boolean));
});

test('saved quality values are checked', () => {
  assert.ok(isQuality(DEFAULT_QUALITY));
  assert.ok(!isQuality('ultra'));
  assert.ok(!isQuality(undefined));
});
