// 18: building sites that wait for their turn: the order they're paid in, what they keep, and what takes them out.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build, buildProblem, demolish, mustWait, siteProblem } from '../src/sim/build.ts';
import { BUILDINGS, GRID, SIM_VERSION, STONE_GRADE } from '../src/sim/config.ts';
import { buildingAt, tileIndex } from '../src/sim/grid.ts';
import { migrate } from '../src/sim/migrate.ts';
import { layRoad, isRoad } from '../src/sim/roads.ts';
import { roadPlan } from '../src/sim/roadWay.ts';
import { applyCommands, step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { hashState } from '../src/sim/hash.ts';
import type { Command, SimState } from '../src/sim/types.ts';
import { waitingAt } from '../src/sim/waiting.ts';

const X = GRID / 2 + 20;
const Y = GRID / 2 + 20;
/** An open test town (no territory) with these stores. */
function town(wood: number, stone = 0): SimState {
  const s = createState(1, { territory: false });
  s.nodes = [];
  s.wood = wood;
  s.stone = stone;
  return s;
}
const site = (kind: 'house' | 'storehouse' | 'tower' | 'gate' | 'well' | 'market', x: number, y = Y): Command => ({ t: 'build', kind, x, y, turn: 1 });
const kinds = (s: SimState): string[] => s.waiting.map((w) => w.kind);
const has = (s: SimState, x: number, y = Y): string | null => buildingAt(s, x, y)?.kind ?? null;
const does = (s: SimState, ...c: Command[]): void => void applyCommands(s, c);

test('18: a site is paid for at once when the stores have enough and nothing waits, as before', () => {
  const s = town(BUILDINGS.house.wood);
  does(s, site('house', X));
  assert.equal(has(s, X), 'house');
  assert.deepEqual([s.wood, s.waiting.length], [0, 0]);
});

test('18: sites wait in the order they were placed, each paid in full once the stores have enough', () => {
  const dear = BUILDINGS.storehouse;
  const s = town(0);
  does(s, site('storehouse', X), site('house', X + 5), site('house', X + 10));
  assert.deepEqual(kinds(s), ['storehouse', 'house', 'house']);
  assert.equal(has(s, X), null);
  // Enough for a house, not for the storehouse in front: nobody jumps the line, and nothing is paid in bits.
  s.stone = dear.stone;
  s.wood = dear.wood - 1;
  assert.ok(s.wood >= BUILDINGS.house.wood);
  does(s);
  assert.deepEqual([s.wood, s.waiting.length], [dear.wood - 1, 3]);
  s.wood = dear.wood + BUILDINGS.house.wood;
  does(s);
  assert.deepEqual([has(s, X), has(s, X + 5), has(s, X + 10)], ['storehouse', 'house', null]);
  assert.deepEqual([s.wood, s.stone, kinds(s)], [0, 0, ['house']]);
  assert.equal(buildingAt(s, X + 5, Y)!.turn, 1, 'it faces the way it was turned');
  assert.ok(buildingAt(s, X, Y)!.work > 0, 'and builders still have to put it up');
});

test('18: a new site goes behind the line even if the stores could pay for it, and repairs and soldiers don’t wait', () => {
  const s = town(BUILDINGS.house.wood + 1);
  does(s, site('storehouse', X), site('house', X + 5));
  assert.deepEqual(kinds(s), ['storehouse', 'house']);
  assert.equal(mustWait(s, 'house', X + 10, Y), 'line');
  // An upgrade is paid from the stores whatever waits.
  const t = town(200, STONE_GRADE.wall.stone);
  does(t, { t: 'wall', x0: X, y0: Y, x1: X, y1: Y });
  buildingAt(t, X, Y)!.work = 0;
  t.wood = 0;
  does(t, site('storehouse', X + 5), { t: 'upgrade', x: X, y: Y });
  assert.deepEqual([kinds(t), t.stone, buildingAt(t, X, Y)!.grade], [['storehouse'], 0, 1]);
});

test('18: a site taken down while it waits leaves the line and gives nothing back', () => {
  const s = town(0);
  does(s, site('house', X), site('house', X + 5));
  assert.equal(waitingAt(s, X + 1, Y + 1)!.x, X);
  assert.equal(demolish(s, X + 1, Y + 1), true);
  assert.deepEqual([s.wood, s.stone, s.waiting.map((w) => w.x)], [0, 0, [X + 5]]);
  assert.equal(siteProblem(s, 'house', X, Y), null);
});

test('18: a waiting site keeps its ground: no building, wall, road or second one of a kind on it', () => {
  const s = town(0);
  does(s, site('house', X), site('house', X + 1), site('market', X + 8), site('market', X + 20));
  assert.deepEqual(kinds(s), ['house', 'market']);
  assert.equal(siteProblem(s, 'house', X + 1, Y), 'waits');
  assert.equal(siteProblem(s, 'market', X + 20, Y), 'hasOne');
  assert.equal(siteProblem(s, 'house', X + 2, Y), null);
  assert.ok(roadPlan(s, X - 3, Y, X + 4, Y).every(([x, y]) => x < X || x > X + 1 || y < Y || y > Y + 1));
  does(s, { t: 'wall', x0: X - 2, y0: Y, x1: X + 3, y1: Y });
  assert.deepEqual(s.waiting[2]!.tiles, [X - 2, X - 1, X + 2, X + 3].map((x) => tileIndex(x, Y)));
});

test('18: a dragged wall takes one place in line and is paid piece by piece', () => {
  const each = BUILDINGS.wall.wood;
  const s = town(each * 2);
  does(s, { t: 'wall', x0: X, y0: Y, x1: X + 4, y1: Y }, site('house', X, Y + 5));
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => has(s, X + i)), ['wall', 'wall', null, null, null]);
  assert.deepEqual([kinds(s), s.wood, s.waiting[0]!.tiles.length], [['wall', 'house'], 0, 3]);
  s.wood = each * 3 + BUILDINGS.house.wood;
  does(s);
  assert.deepEqual([has(s, X + 4), has(s, X, Y + 5), s.waiting.length, s.wood], ['wall', 'house', 0, 0]);
  // Taken down half built: what stands stays, and the whole of the rest leaves the line.
  s.wood = each;
  does(s, { t: 'wall', x0: X, y0: Y + 10, x1: X + 4, y1: Y + 10 });
  does(s, { t: 'demolish', x: X + 3, y: Y + 10 });
  assert.deepEqual([s.waiting.length, s.wood, has(s, X, Y + 10), has(s, X + 1, Y + 10)], [0, 0, 'wall', null]);
});

test('18: a waiting wall makes a gate where a road crosses it, also one laid while it waited, and a tower can wait on it', () => {
  const s = town(0);
  layRoad(s, roadPlan(s, X + 1, Y - 3, X + 1, Y + 3));
  does(s, { t: 'wall', x0: X, y0: Y, x1: X + 6, y1: Y }, site('tower', X + 6));
  assert.deepEqual(kinds(s), ['wall', 'tower']);
  does(s, { t: 'road', x0: X + 4, y0: Y - 3, x1: X + 4, y1: Y + 3 });
  assert.ok(isRoad(s, tileIndex(X + 4, Y)));
  assert.equal(siteProblem(s, 'tower', X + 6, Y), 'waits', 'one tower to a tile');
  s.wood = 400;
  s.stone = 400;
  does(s);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((i) => has(s, X + i)), ['wall', 'gate', 'wall', 'wall', 'gate', 'wall', 'tower']);
  assert.equal(400 - s.wood >= BUILDINGS.wall.wood * 5 + BUILDINGS.gate.wood * 2, true);
});

test('18: a stone wall over logs waits for its stone, and the logs stand meanwhile', () => {
  const s = town(400, 0);
  does(s, { t: 'wall', x0: X, y0: Y, x1: X + 2, y1: Y });
  does(s, { t: 'wall', x0: X, y0: Y, x1: X + 3, y1: Y, grade: 1 });
  assert.deepEqual([kinds(s), buildingAt(s, X, Y)!.grade], [['wall'], 0]);
  s.stone = STONE_GRADE.wall.stone * 4;
  does(s);
  assert.deepEqual([s.stone, [0, 1, 2, 3].map((i) => buildingAt(s, X + i, Y)!.grade)], [0, [1, 1, 1, 1]]);
});

test('18: a site whose ground is gone when its turn comes drops out, so it can’t hold up the rest', () => {
  const s = town(0);
  does(s, site('house', X), site('house', X + 5));
  s.wood = 400;
  // Something put there past the rules (a scripted building).
  const first = s.waiting.shift()!;
  s.gridRev++;
  s.waiting = [];
  build(s, 'house', X + 1, Y);
  s.waiting = [first, { ...first, id: 9999, x: X + 5 }];
  s.gridRev++;
  s.events = [];
  does(s);
  assert.deepEqual([s.waiting.length, has(s, X + 5), s.events.filter((e) => e.type === 'denied').length], [0, 'house', 1]);
});

test('18: the bot’s commands build at once or not at all', () => {
  const s = town(0);
  does(s, { t: 'build', kind: 'house', x: X, y: Y, now: true }, { t: 'wall', x0: X, y0: Y + 4, x1: X + 3, y1: Y + 4, now: true });
  assert.equal(s.waiting.length, 0);
  assert.equal(buildProblem(s, 'house', X, Y), 'wood');
});

test('18: a town saves and opens with its line, and plays on the same', () => {
  const s = town(0);
  does(s, site('house', X), { t: 'wall', x0: X, y0: Y + 5, x1: X + 4, y1: Y + 5 }, site('well', X + 9));
  const t = migrate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(t.waiting, s.waiting);
  for (const o of [s, t]) {
    o.wood = BUILDINGS.house.wood + 3;
    for (let i = 0; i < 40; i++) step(o, []);
  }
  assert.equal(hashState(t), hashState(s));
  assert.equal(s.waiting.length, 2);
  // A town from before 18 opens with nothing waiting.
  const { waiting, ...rest } = town(5);
  assert.equal(waiting.length, 0);
  const old = migrate({ ...rest, version: 45 });
  assert.deepEqual([old.waiting, old.version], [[], SIM_VERSION]);
});
