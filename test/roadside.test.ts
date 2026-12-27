// Which roads count, and what stands beside them (owner, 2026-12-21; 17: 2026-12-25 and 27): a road
// has to reach the main building, a building lays a short missing piece itself with its door to the
// road, a road cut later only warns, nothing but walls and gates goes over one, and the bot mayor
// lays its roads by the same rules.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botCommands, BOT_EVERY } from '../src/sim/bot.ts';
import { build, buildProblem, PROBLEM_SAY } from '../src/sim/build.ts';
import { BUILDINGS, DAY_TICKS, GRID, ROAD, ROADLESS, type BuildableKind } from '../src/sim/config.ts';
import { buildingAt, keepOf, tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { isRoad } from '../src/sim/roads.ts';
import { besideJoined, cutOff, doorTurn, joined, missingPiece, roadWay } from '../src/sim/roadWay.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';

/** A new town with goods in hand and everything unlocked; its keep's corner. */
function town(): { s: SimState; kx: number; ky: number } {
  const s = createState(1);
  s.nextRaid = NO_RAIDS;
  s.wood = s.stone = 5000;
  const k = keepOf(s)!;
  k.grade = 3;
  return { s, kx: k.x, ky: k.y };
}
const FAR = ROAD.ownPiece + 1;
/** A spot east of the keep, level with it, where a farm would fit, too far off to lay its own road. */
function farOff(): { s: SimState; kx: number; ky: number; x: number; y: number } {
  const t = town();
  for (let d = FAR + 4; d < 40; d++) if (buildProblem(t.s, 'farm', t.kx + d, t.ky) === 'noRoad') return { ...t, x: t.kx + d, y: t.ky };
  throw new Error('no spot');
}
const road = (x0: number, y0: number, x1: number, y1: number, cobble = false) => ({ t: 'road' as const, x0, y0, x1, y1, cobble });
const said = (s: SimState): string => s.events.at(-1)!.msg;

test('a building needs a road to the main building; the game says so; defences, lights and outposts do not', () => {
  const { s, kx, ky, x, y } = farOff();
  for (const kind of ['house', 'farm', 'storehouse', 'smelter', 'smithy', 'barracks'] as const) assert.equal(buildProblem(s, kind, x, y), 'noRoad', kind);
  for (const kind of ['wall', 'gate', 'tower', 'lamp'] as const) assert.equal(buildProblem(s, kind, x, y), null, kind);
  assert.deepEqual([...ROADLESS].sort(), ['enginetower', 'gate', 'lamp', 'outpost', 'stairtower', 'tower', 'wall', 'well']);
  const wood = s.wood;
  step(s, [{ t: 'build', kind: 'house', x, y }]);
  assert.equal(buildingAt(s, x, y), null);
  assert.equal(s.wood, wood, 'nothing paid');
  assert.equal(said(s), PROBLEM_SAY.noRoad);
  // The road and the house in one go.
  step(s, [road(kx + 3, ky + 1, x - 1, y + 1), { t: 'build', kind: 'house', x, y }]);
  assert.equal(buildingAt(s, x, y)?.kind, 'house');
});

test('a loose road does not count: it says so, and joining it up is enough', () => {
  const { s, kx, ky, x, y } = farOff();
  step(s, [road(x - 1, y, x - 1, y + 1)]);
  assert.equal(s.roads.length, 2);
  assert.equal(joined(s)[tileIndex(x - 1, y)], 0);
  assert.equal(buildProblem(s, 'house', x, y), 'looseRoad');
  step(s, [{ t: 'build', kind: 'house', x, y }]);
  assert.equal(said(s), PROBLEM_SAY.looseRoad);
  step(s, [road(kx + 3, ky, x - 2, y)]);
  assert.equal(joined(s)[tileIndex(x - 1, y + 1)], 1);
  assert.equal(buildProblem(s, 'house', x, y), null);
  step(s, [{ t: 'build', kind: 'house', x, y }]);
  assert.equal(buildingAt(s, x, y)?.kind, 'house');
});

test('any side counts, a corner does not', () => {
  const { s, kx, ky } = town();
  const row = ky + 4;
  step(s, [road(kx + 1, ky + 3, kx + 1, row), road(kx + 1, row, kx + 12, row)]);
  assert.ok(besideJoined(s, kx + 8, row + 1, 2) && besideJoined(s, kx + 8, row - 2, 2), 'north and south of it');
  assert.ok(besideJoined(s, kx + 13, row, 2) && besideJoined(s, kx + 13, row - 1, 2), 'at its end');
  assert.ok(!besideJoined(s, kx + 13, row + 1, 2) && !besideJoined(s, kx + 13, row - 2, 2), 'corner to corner');
});

test('older slanted roads hold: a corner joins two road tiles, but not between two buildings that touch', () => {
  const { s, kx, ky } = town();
  s.roads = [0, 1, 2, 3, 4].map((i) => tileIndex(kx + 3 + i, ky + 3 + i)).sort((a, b) => a - b);
  s.roadRev++;
  assert.equal(joined(s)[tileIndex(kx + 7, ky + 7)], 1);
  addBuilding(s, 'lamp', kx + 5, ky + 4);
  addBuilding(s, 'lamp', kx + 4, ky + 5);
  assert.equal(joined(s)[tileIndex(kx + 7, ky + 7)], 0);
});

test('a building lays the piece it lacks: gravel, free, up to ROAD.ownPiece tiles, and no further', () => {
  const { s, kx, ky } = town();
  assert.equal(ROAD.ownPiece, 6);
  const wood = s.wood;
  // East of the keep, exactly in reach: the last tile it may lay is the sixth.
  const x = kx + 3 + ROAD.ownPiece;
  const piece = missingPiece(s, x, ky, 2)!;
  assert.equal(piece.lay.length, ROAD.ownPiece);
  assert.equal(missingPiece(s, x + 1, ky, 2), null, 'one tile more is too far');
  assert.equal(buildProblem(s, 'house', x + 1, ky), 'noRoad');
  assert.equal(buildProblem(s, 'house', x, ky), null);
  step(s, [{ t: 'build', kind: 'house', x, y: ky }]);
  assert.equal(s.roads.length, ROAD.ownPiece);
  assert.equal(s.cobbles.length, 0);
  assert.ok(piece.lay.every(([px, py]) => isRoad(s, tileIndex(px, py))), 'what was shown is what was laid');
  assert.ok(s.wood >= wood - BUILDINGS.house.wood, 'the road is free');
  const b = buildingAt(s, x, ky)!;
  assert.ok(besideJoined(s, x, ky, 2) && !cutOff(s, b));
  assert.equal(b.turn, 3, 'its door on the west side, where the road comes in');
  // The next one over uses that road and lays nothing.
  assert.equal(piece.lay[0]![1], ky);
  step(s, [{ t: 'build', kind: 'house', x: x - 2, y: ky + 1 }]);
  assert.equal(buildingAt(s, x - 2, ky + 1)?.turn, 2);
  assert.equal(s.roads.length, ROAD.ownPiece);
});

test('the missing piece goes on from a loose road, and beside cobbles it is gravel', () => {
  const { s, kx, x, y } = farOff();
  const from = kx + 3 + ROAD.ownPiece;
  step(s, [road(from, y, x - 1, y, true)]);
  const cobbles = s.cobbles.length;
  assert.equal(joined(s)[tileIndex(x - 1, y)], 0);
  assert.equal(missingPiece(s, x, y, 2)!.lay.length, ROAD.ownPiece);
  step(s, [{ t: 'build', kind: 'house', x, y }]);
  assert.equal(buildingAt(s, x, y)?.kind, 'house');
  assert.equal(s.cobbles.length, cobbles);
  assert.equal(joined(s)[tileIndex(x - 1, y)], 1);
});

test('a road cut later only warns: the building stays, works, and is mended by joining the road again', () => {
  const { s, kx, ky } = town();
  const x = kx + 8;
  step(s, [{ t: 'build', kind: 'house', x, y: ky }]);
  const b = buildingAt(s, x, ky)!;
  b.work = 0;
  const cut = s.roads[2]!;
  step(s, [{ t: 'demolish', x: cut % GRID, y: Math.floor(cut / GRID) }]);
  assert.ok(cutOff(s, b));
  assert.equal(buildingAt(s, x, ky), b);
  assert.ok(!cutOff(s, keepOf(s)!), 'never the main building');
  step(s, [road(cut % GRID, Math.floor(cut / GRID), cut % GRID, Math.floor(cut / GRID))]);
  assert.ok(!cutOff(s, b));
  // Short of wood is said before the road.
  s.wood = 0;
  assert.equal(buildProblem(s, 'farm', kx + 30, ky), 'wood');
});

test('a house in ruins goes up again though its road was cut, and lays none', () => {
  const { s, kx, ky } = town();
  assert.ok(build(s, 'house', kx + 20, ky, 1, true)); // as the builders of a repair hut put it up
  assert.equal(buildingAt(s, kx + 20, ky)?.kind, 'house');
  assert.equal(s.roads.length, 0);
});

test('nothing goes on a road but a wall and a gate', () => {
  const { s, kx, ky } = town();
  const y = ky + 5;
  step(s, [road(kx + 1, ky + 3, kx + 1, y), road(kx + 1, y, kx + 12, y)]);
  for (const kind of ['house', 'farm', 'storehouse', 'tower', 'lamp', 'well', 'outpost'] as const) assert.equal(buildProblem(s, kind, kx + 8, y), 'onRoad', kind);
  assert.equal(buildProblem(s, 'house', kx + 8, y - 1), 'onRoad', 'with one corner on it');
  step(s, [{ t: 'build', kind: 'house', x: kx + 8, y }]);
  assert.equal(said(s), PROBLEM_SAY.onRoad);
  for (const kind of ['wall', 'gate'] as const) assert.equal(buildProblem(s, kind, kx + 8, y), null, kind);
  step(s, [{ t: 'wall', x0: kx + 8, y0: y - 3, x1: kx + 8, y1: y + 3 }]);
  assert.equal(buildingAt(s, kx + 8, y)?.kind, 'gate');
});

test('a gate carries the road, open, shut or fallen; taken down, the road closes up; a wall cuts it', () => {
  const { s, kx, ky } = town();
  const y = ky + 5;
  const end = tileIndex(kx + 12, y);
  step(s, [road(kx + 1, ky + 3, kx + 1, y), road(kx + 1, y, kx + 12, y), { t: 'wall', x0: kx + 8, y0: y - 3, x1: kx + 8, y1: y + 3 }]);
  const g = buildingAt(s, kx + 8, y)!;
  assert.equal(joined(s)[end], 1, 'a gate still building');
  g.work = 0;
  g.hold = 2;
  assert.equal(joined(s)[end], 1, 'held shut');
  step(s, [{ t: 'demolish', x: kx + 8, y }]);
  assert.ok(isRoad(s, tileIndex(kx + 8, y)));
  assert.equal(joined(s)[end], 1);
  step(s, [{ t: 'demolish', x: kx + 8, y }, { t: 'build', kind: 'wall', x: kx + 8, y }]);
  assert.equal(joined(s)[end], 0);
});

test('a road between two clicks: the shortest way, side to side, round what stands there, the same every time', () => {
  const { s, kx, ky } = town();
  const y = ky + 1;
  // Straight through the keep: it goes round.
  const way = roadWay(s, kx - 3, y, kx + 6, y)!;
  assert.deepEqual(way.path[0], [kx - 3, y]);
  assert.deepEqual(way.path.at(-1), [kx + 6, y]);
  for (let i = 1; i < way.path.length; i++) assert.equal(Math.abs(way.path[i]![0] - way.path[i - 1]![0]) + Math.abs(way.path[i]![1] - way.path[i - 1]![1]), 1, 'side to side');
  assert.ok(way.path.every(([x, py]) => !buildingAt(s, x, py)));
  assert.equal(way.path.length, 10 + 4, 'two tiles out and two back');
  assert.deepEqual(roadWay(JSON.parse(JSON.stringify(s)) as SimState, kx - 3, y, kx + 6, y), way);
  // A slanted one has a single corner.
  const slant = roadWay(s, kx + 5, ky + 5, kx + 11, ky + 9)!;
  assert.equal(slant.path.length, 11);
  let corners = 0;
  for (let i = 2; i < slant.path.length; i++) if (slant.path[i]![0] - slant.path[i - 2]![0] !== 0 && slant.path[i]![1] - slant.path[i - 2]![1] !== 0) corners++;
  assert.equal(corners, 1);
  // A click on a building ends beside it.
  const to = roadWay(s, kx + 10, y, kx + 1, y)!;
  assert.deepEqual(to.end, [kx + 3, y]);
  // What is laid is what was shown; laid again there is nothing to do.
  step(s, [road(kx - 3, y, kx + 6, y)]);
  assert.equal(s.roads.length, way.lay.length);
  assert.equal(roadWay(s, kx - 3, y, kx + 6, y)!.lay.length, 0);
});

test('a road with no way says so and lays nothing', () => {
  const { s, kx, ky } = town();
  for (let i = 0; i < 5; i++) for (const [x, y] of [[kx + 8 + i, ky], [kx + 8 + i, ky + 4], [kx + 8, ky + i], [kx + 12, ky + i]] as const) if (!buildingAt(s, x, y)) addBuilding(s, 'tower', x, y);
  step(s, [road(kx + 4, ky + 2, kx + 10, ky + 2)]);
  assert.equal(s.roads.length, 0);
  assert.match(said(s), /No way for a road there/);
});

test('doors face the road; a turn the player chose stands; the main street wins on a corner', () => {
  const { s, kx, ky } = town();
  const y = ky + 5;
  step(s, [road(kx + 1, ky + 3, kx + 1, y), road(kx + 1, y, kx + 14, y)]);
  step(s, [{ t: 'build', kind: 'house', x: kx + 5, y: y - 2 }, { t: 'build', kind: 'house', x: kx + 5, y: y + 1 }, { t: 'build', kind: 'house', x: kx + 8, y: y + 1, turn: 1 }]);
  assert.equal(buildingAt(s, kx + 5, y - 2)!.turn, 0, 'north of the street: it looks south');
  assert.equal(buildingAt(s, kx + 5, y + 1)!.turn, 2, 'south of it: north');
  assert.equal(buildingAt(s, kx + 8, y + 1)!.turn, 1, 'as chosen');
  // One tile of side road on the east, two of street on the north.
  step(s, [road(kx + 14, y, kx + 14, y + 1)]);
  assert.equal(doorTurn(s, kx + 12, y + 1, 2), 2);
  assert.equal(doorTurn(s, kx + 15, y, 2), 3, 'at the end of the street');
});

test('a town of the old rules keeps working and loads: roads that do not count only warn', () => {
  const { s, kx, ky } = town();
  s.roads = [tileIndex(kx + 19, ky)];
  s.roadRev++;
  const b = addBuilding(s, 'house', kx + 20, ky, true);
  const back = migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(hashState(back), hashState(s));
  step(back, []);
  const again = back.buildings.find((o) => o.id === b.id)!;
  assert.ok(cutOff(back, again));
});

test('the bot mayor lays the road first: everything it places stands on a road to the keep, and it is never refused', () => {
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
        assert.ok(!cutOff(s, b), `seed ${seed}: ${b.kind} ${b.x},${b.y}`);
      }
      for (const p of ['noRoad', 'looseRoad', 'onRoad'] as const) assert.ok(!s.events.some((e) => e.msg === PROBLEM_SAY[p]), `seed ${seed}: refused: ${p}`);
    }
    assert.ok(placed >= 4, `seed ${seed}: only ${placed} built`);
  }
});
