// 7b: asset-shot's model checks catch a floating part and two faces in the same plane, and a
// model from each kind builds and draws.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { box } from '../src/render/city/kit.ts';
import { buildShot, partChecks, render } from '../tools/asset-shot.ts';

test('asset-shot: a part in the air and faces in one plane are reported; touching parts are not', () => {
  assert.deepEqual(partChecks([box(0, 0, 0, 1, 1, 1, 0x888888), box(0, 1, 0, 0.5, 0.5, 0.5, 0x444444)]), []);
  const air = partChecks([box(0, 0, 0, 1, 1, 1, 0x888888), box(0, 2, 0, 0.5, 0.5, 0.5, 0x444444)]);
  assert.equal(air.length, 1);
  assert.match(air[0]!, /touches nothing/);
  // Two boxes of different colours sharing their top face (1 m × 0.5 m of it).
  const flat = partChecks([box(0, 0, 0, 1, 1, 1, 0x888888), box(0, 0, 0.25, 1, 1, 0.5, 0x444444)]);
  assert.ok(flat.some((l) => /same plane/.test(l)), flat.join('\n'));
  // The same, one colour: no flicker to see.
  assert.ok(!partChecks([box(0, 0, 0, 1, 1, 1, 0x888888), box(0, 0, 0.25, 1, 1, 0.5, 0x888888)]).some((l) => /same plane/.test(l)));
});

test('asset-shot: a building, a plant, the general and a person build and draw', async () => {
  for (const id of ['tower', 'tree:oak', 'fp:sword', 'unit:knight']) {
    const s = await buildShot(id);
    assert.ok(s.tris > 0, id);
    const img = render(s, 2, 64);
    assert.ok(img.w > 64 && img.px.some((v) => v !== img.px[0]), id);
  }
});
