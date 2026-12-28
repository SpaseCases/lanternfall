// 18: what the player sees of the line of waiting sites: the build bar's gray, the words, the gray models, and the spots that light up.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sitePieces, wallSitePieces } from '../src/render/siteModels.ts';
import { spotsFor, SPOT_TOOLS } from '../src/render/nodeSpots.ts';
import { BUILDINGS, GRID } from '../src/sim/config.ts';
import { digTiles } from '../src/sim/nodes.ts';
import { roadPlan } from '../src/sim/roadWay.ts';
import { layRoad } from '../src/sim/roads.ts';
import { applyCommands } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { jettyTurn } from '../src/sim/wildlife.ts';
import type { SimState } from '../src/sim/types.ts';
import { TOOLS } from '../src/data/tools.ts';
import { toolCost, toolTip } from '../src/ui/tipWords.ts';
import { siteSays, toolWaits, waitSays } from '../src/ui/waitWords.ts';

const X = GRID / 2 + 20;
const Y = GRID / 2 + 20;
const town = (wood: number, stone = 0): SimState => Object.assign(createState(1, { territory: false }), { nodes: [], wood, stone });

test('18: the build bar grays what would have to wait, and only that', () => {
  const s = town(BUILDINGS.house.wood, 0);
  assert.equal(toolWaits(s, 'house'), null);
  assert.equal(toolWaits(s, 'storehouse'), 'wood');
  assert.equal(toolWaits(s, 'well'), 'stone');
  assert.equal(toolWaits(s, 'stonewall'), 'stone');
  for (const t of ['road', 'field', 'demolish', 'torch', 'ballista'] as const) assert.equal(toolWaits(s, t), null, `${t} is never placed to wait`);
  applyCommands(s, [{ t: 'build', kind: 'well', x: X, y: Y }]);
  assert.equal(s.waiting.length, 1);
  assert.equal(toolWaits(s, 'house'), 'line', 'the stores would do, but the well comes first');
  assert.match(toolTip(s, 'house'), /You can place it now: it waits behind the 1 in line/);
  const camp = createState(1);
  camp.wood = 0;
  for (const t of TOOLS) if (toolCost(camp, t).locked) assert.doesNotMatch(toolTip(camp, t), /place it now/, `${t} is locked`);
});

test('18: the words for the ghost and for the site under the pointer', () => {
  assert.equal(waitSays('wood', 0, { wood: 20, stone: 0 }), 'Will wait for wood: it takes 20 wood');
  assert.equal(waitSays('line', 1, { wood: 20, stone: 5 }), 'Will wait behind the site already in line (20 wood, 5 stone)');
  assert.equal(waitSays('line', 3, { wood: 20, stone: 0 }), 'Will wait behind the 3 sites already in line (20 wood)');
  const s = town(0);
  applyCommands(s, [{ t: 'build', kind: 'house', x: X, y: Y }, { t: 'wall', x0: X, y0: Y + 6, x1: X + 4, y1: Y + 6 }]);
  assert.equal(siteSays(s, [X + 1, Y + 1]), `House: next in line, waiting for wood (${BUILDINGS.house.wood} wood)`);
  assert.match(siteSays(s, [X + 2, Y + 6])!, new RegExp(`: number 2 in line \\(${5 * BUILDINGS.wall.wood} wood\\)$`));
  assert.equal(siteSays(s, [X - 4, Y]), null);
});

test('18: every kind of building has its gray shape, and a waiting wall reaches what it joins', () => {
  const s = town(0);
  layRoad(s, roadPlan(s, X + 2, Y + 17, X + 2, Y + 23));
  applyCommands(s, [{ t: 'wall', x0: X, y0: Y + 20, x1: X + 6, y1: Y + 20 }, { t: 'build', kind: 'tower', x: X + 6, y: Y + 20 }]);
  const models = wallSitePieces(s).map((p) => p.model);
  assert.equal(models.filter((m) => m === 'gateTimber').length, 1, 'a gate where the road goes through');
  assert.ok(models.some((m) => m.startsWith('palisadeSpan')));
  assert.equal(sitePieces(s, s.waiting[1]!)[0]!.model, 'towerTimber', 'a tower on a palisade is the log one');
  for (const kind of Object.keys(BUILDINGS)) if (kind !== 'keep' && kind !== 'wall') {
    const pieces = sitePieces(s, { id: 5, kind: kind as 'house', x: X, y: Y, turn: 1, grade: 0, tiles: [] });
    assert.ok(pieces.length > 0 && pieces.every((p) => p.m.elements.every(Number.isFinite)), kind);
  }
});

test('18: the spots are the places the sim takes, in explored land, and marked by who owns them', () => {
  const s = createState(1);
  const v = valleyFor(1);
  s.regions.forEach((r, i) => ((r.revealed = i !== 3), (r.claimed = false)));
  s.regions[0]!.claimed = true;
  // 25: a woodcutter's spots are the trees round the hut in hand, so hold it by a tree on the player's land.
  const tree = s.nodes.find((n) => n.kind === 'tree' && n.left > 0 && v.regionOf[n.t] === 0)!;
  const held = { x: tree.t % GRID, y: Math.floor(tree.t / GRID) };
  assert.equal(spotsFor(s, 'woodcutter').length, 0, 'none in hand, none shown');
  for (const kind of SPOT_TOOLS) {
    const spots = spotsFor(s, kind, held);
    assert.ok(spots.length > 0, kind);
    assert.equal(new Set(spots.map((p) => p.t)).size, spots.length, `${kind}: each once`);
    for (const p of spots) assert.ok(v.regionOf[p.t] !== 3 && p.mine === (v.regionOf[p.t] === 0), kind);
  }
  for (const [kind, what] of [['quarry', 'stone'], ['mine', 'seam']] as const) for (const p of spotsFor(s, kind)) assert.ok(digTiles(s, what, p.t % GRID, Math.floor(p.t / GRID), 1).length > 0);
  // A jetty can leave from every bit of lit bank: one of the four huts that hold the tile has its water.
  for (const p of spotsFor(s, 'fisher')) {
    const [x, y] = [p.t % GRID, Math.floor(p.t / GRID)];
    assert.ok([[0, 0], [1, 0], [0, 1], [1, 1]].some(([dx, dy]) => jettyTurn(s, x - dx!, y - dy!) >= 0), `bank ${x},${y}`);
  }
  const n = s.nodes.find((o) => o.kind === 'stone')!;
  n.left = 0;
  assert.ok(!spotsFor(s, 'quarry').some((p) => p.t === n.t), 'a stone dug out is no spot');
});
