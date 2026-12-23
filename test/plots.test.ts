// 9c: the banks of earth that buildings stand on.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BANK_TOP, banksGeometry } from '../src/render/city/plots.ts';
import { groundAt } from '../src/render/city/terrain.ts';

test('a bank is flat on top, faces up and runs out into the land', () => {
  const plot = { x: 190, z: 200, size: 6, y: groundAt(190, 200) + 0.8 };
  const g = banksGeometry([plot, { ...plot, x: 230 }]);
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const half = p.count / 2;
  for (let i = 0; i < p.count; i++) assert.ok(n.getY(i) > 0.2, `corner ${i} faces up: ${n.getY(i)}`);
  for (let i = 0; i <= 24; i++) assert.ok(Math.abs(p.getY(i) - plot.y - BANK_TOP) < 1e-4);
  for (let i = half - 24; i < half; i++) assert.ok(p.getY(i) < groundAt(p.getX(i), p.getZ(i)), 'its foot is under the land');
});
