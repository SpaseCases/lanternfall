// Buildings have to stand beside a road (owner, 2026-12-21): which ones ask for it, what counts as
// beside, what the game says, and that the bot mayor lays its road first.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botCommands, BOT_EVERY } from '../src/sim/bot.ts';
import { buildProblem, PROBLEM_SAY } from '../src/sim/build.ts';
import { BUILDINGS, DAY_TICKS, ROADLESS, type BuildableKind } from '../src/sim/config.ts';
import { buildingAt, keepOf } from '../src/sim/grid.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { besideRoad } from '../src/sim/roads.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';

/** A new town with goods in hand, and a corner near its keep where a farm (3 tiles) would fit but for a road. */
function town(): { s: SimState; x: number; y: number } {
  const s = createState(1);
  s.nextRaid = NO_RAIDS;
  s.wood = s.stone = 5000;
  const k = keepOf(s)!;
  k.grade = 3; // everything unlocked
  for (let d = 6; d < 40; d++) if (buildProblem(s, 'farm', k.x + d, k.y + 6) === 'noRoad') return { s, x: k.x + d, y: k.y + 6 };
  throw new Error('no spot');
}

test('a building needs a road along one of its sides; the game says so; defences, lights and outposts do not', () => {
  const { s, x, y } = town();
  for (const kind of ['house', 'farm', 'storehouse', 'smelter', 'smithy', 'barracks'] as const) assert.equal(buildProblem(s, kind, x, y), 'noRoad', kind);
  for (const kind of ['wall', 'gate', 'tower', 'lamp'] as const) assert.equal(buildProblem(s, kind, x, y), null, kind);
  assert.deepEqual([...ROADLESS].sort(), ['gate', 'lamp', 'outpost', 'stairtower', 'tower', 'wall']);
  const wood = s.wood;
  step(s, [{ t: 'build', kind: 'house', x, y }]);
  assert.equal(buildingAt(s, x, y), null);
  assert.equal(s.wood, wood, 'nothing paid');
  assert.equal(s.events.at(-1)!.msg, PROBLEM_SAY.noRoad);
  // The road and the house in one go.
  step(s, [{ t: 'road', x0: x - 1, y0: y, x1: x - 1, y1: y + 1 }, { t: 'build', kind: 'house', x, y }]);
  assert.equal(buildingAt(s, x, y)?.kind, 'house');
});

test('any side counts; a corner or the road it would stand on does not', () => {
  const at = (rx: number, ry: number): boolean => {
    const { s, x, y } = town();
    step(s, [{ t: 'road', x0: x + rx, y0: y + ry, x1: x + rx, y1: y + ry }]);
    assert.equal(s.roads.length, 1);
    return buildProblem(s, 'house', x, y) === null;
  };
  for (const [rx, ry] of [[0, -1], [1, -1], [0, 2], [1, 2], [-1, 0], [-1, 1], [2, 0], [2, 1]] as const) assert.ok(at(rx, ry), `side ${rx},${ry}`);
  for (const [rx, ry] of [[-1, -1], [2, -1], [-1, 2], [2, 2]] as const) assert.ok(!at(rx, ry), `corner ${rx},${ry}`);
  for (const [rx, ry] of [[0, 0], [1, 1]] as const) assert.ok(!at(rx, ry), `under it ${rx},${ry}`);
});

test('taking the road up later leaves the building; short of wood is said before the road', () => {
  const { s, x, y } = town();
  step(s, [{ t: 'road', x0: x - 1, y0: y, x1: x - 1, y1: y }, { t: 'build', kind: 'house', x, y }]);
  step(s, [{ t: 'demolish', x: x - 1, y }]);
  assert.equal(s.roads.length, 0);
  assert.equal(buildingAt(s, x, y)?.kind, 'house');
  s.wood = 0;
  assert.equal(buildProblem(s, 'farm', x + 4, y), 'wood');
});

test('the bot mayor lays the road first: everything it places stands beside one, and it is never refused', () => {
  for (const seed of [1, 2, 3]) {
    const s = createState(seed);
    s.nextRaid = NO_RAIDS;
    const seen = new Set<number>(s.buildings.map((b) => b.id));
    let placed = 0;
    while (s.tick < 8 * DAY_TICKS) {
      step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
      for (const b of s.buildings) {
        if (seen.has(b.id)) continue;
        seen.add(b.id);
        if (ROADLESS.has(b.kind as BuildableKind)) continue;
        placed++;
        assert.ok(besideRoad(s, b.x, b.y, BUILDINGS[b.kind].size), `seed ${seed}: ${b.kind} ${b.x},${b.y}`);
      }
      assert.ok(!s.events.some((e) => e.msg === PROBLEM_SAY.noRoad), `seed ${seed}: refused for want of a road`);
    }
    assert.ok(placed >= 4, `seed ${seed}: only ${placed} built`);
  }
});
