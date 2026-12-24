import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDABLE, RESOURCES, TACTICS, SQUAD_TYPES } from '../src/sim/config.ts';
import { TOOLS } from '../src/data/tools.ts';
import { createState } from '../src/sim/state.ts';
import { ORDERS, TACTIC_BTNS } from '../src/ui/orderWords.ts';
import { BUILDING_SAYS, GOOD_NAME, GOOD_SAYS, TOOL_SAYS, goodTip, toolTip } from '../src/ui/tipWords.ts';
import { TOPICS } from '../src/ui/helpWords.ts';

test('every building, tool, good and order has its text', () => {
  for (const t of TOOLS) assert.ok(TOOL_SAYS[t], t);
  for (const k of ['keep', ...BUILDABLE] as const) assert.ok(BUILDING_SAYS[k], k);
  for (const r of RESOURCES) assert.ok(GOOD_NAME[r] && GOOD_SAYS[r]?.is && GOOD_SAYS[r].from && goodTip(r), r);
  const orders = ['hold', 'move', 'attack', 'walls', 'gate', 'camp'];
  assert.deepEqual(ORDERS.map((o) => o.order), orders);
  for (const t of SQUAD_TYPES) for (const tactic of TACTICS[t]) assert.ok(TACTIC_BTNS.some((b) => b.tactic === tactic && b.tip), tactic);
});

test('tooltips and help write with nothing missing', () => {
  const s = createState(1);
  for (const t of TOOLS) assert.doesNotMatch(toolTip(s, t), /undefined|NaN|\[object/, t);
  for (const r of RESOURCES) assert.doesNotMatch(goodTip(r), /undefined|NaN/, r);
  for (const topic of TOPICS) for (const pad of [false, true]) assert.doesNotMatch(JSON.stringify(topic.parts(pad)), /undefined|NaN/, topic.id);
});
