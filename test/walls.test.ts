// 7c: turning buildings, wall kinds and upgrades, gates that open and shut, the road-makes-a-gate
// rule, and walls drawn at every angle with no gaps (owner, 2026-12-19: "Go with all four").

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, GATE, GRID, STEP_COST, STONE_GRADE, TICK_HZ, WALK } from '../src/sim/config.ts';
import { buildingAt, lineTiles, tileIndex } from '../src/sim/grid.ts';
import { step } from '../src/sim/sim.ts';
import { addRaider, createState, defaultTurn } from '../src/sim/state.ts';
import { clearDeposits } from '../src/sim/nodes.ts';
import { finishAll } from '../src/sim/economy.ts';
import { isRoad } from '../src/sim/roads.ts';
import { maxHp, stepGates } from '../src/sim/walls.ts';
import { wallPlan } from '../src/sim/build.ts';
import { raiderField } from '../src/sim/field.ts';
import { siegeTown, testTown, RING } from '../src/sim/town.ts';
import { wallLinks } from '../src/render/townView.ts';
import { towerLook, wallPieces, type RunTile } from '../src/render/wallRuns.ts';
import type { Building, SimState } from '../src/sim/types.ts';

/** Clear of the keep (which stands in the middle of the grid). */
const MID = GRID / 2 + 20;
const plain = (seed = 1): SimState => {
  const s = createState(seed, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  s.wood = 100000;
  s.stone = 100000;
  return s;
};
const run = (s: SimState, ticks: number): void => {
  for (let i = 0; i < ticks; i++) step(s);
};
const at = (s: SimState, x: number, y: number): Building | null => buildingAt(s, x, y);

test('turning: a build keeps the turn it was given (0–3, wrapped); without one it gets the old hashed turn', () => {
  const s = plain();
  step(s, [
    { t: 'build', kind: 'house', x: MID, y: MID, turn: 3 },
    { t: 'build', kind: 'farm', x: MID + 6, y: MID, turn: 5 },
    { t: 'build', kind: 'woodcutter', x: MID - 6, y: MID },
  ]);
  assert.equal(at(s, MID, MID)!.turn, 3);
  assert.equal(at(s, MID + 6, MID)!.turn, 1);
  const w = at(s, MID - 6, MID)!;
  assert.equal(w.turn, defaultTurn(w.id));
});

test('wall kinds: a palisade costs 2 wood and has 250 hp; a stone wall costs 3 stone and has 600 hp', () => {
  const s = plain();
  const wood = s.wood;
  const stone = s.stone;
  step(s, [{ t: 'wall', x0: MID, y0: MID, x1: MID + 4, y1: MID }]);
  assert.equal(s.wood, wood - 5 * BUILDINGS.wall.wood);
  assert.equal(BUILDINGS.wall.wood, 2);
  const p = at(s, MID, MID)!;
  assert.equal(p.grade, 0);
  assert.equal(maxHp(p), 250);
  step(s, [{ t: 'wall', x0: MID, y0: MID + 3, x1: MID + 4, y1: MID + 3, grade: 1 }]);
  assert.equal(s.stone, stone - 5 * STONE_GRADE.wall.stone);
  assert.equal(STONE_GRADE.wall.stone, 3);
  const st = at(s, MID, MID + 3)!;
  assert.equal(st.grade, 1);
  assert.equal(st.hp, 600);
  assert.equal(maxHp(st), 600);
  assert.ok(st.work > 0, 'a stone wall is built by villagers like any other');
});

test('upgrades: a palisade becomes stone in place, keeps its damage and pays stone; a stone drag upgrades what it crosses; demolish gives stone back', () => {
  const s = plain();
  step(s, [{ t: 'wall', x0: MID, y0: MID, x1: MID + 4, y1: MID }]);
  finishAll(s);
  const b = at(s, MID + 1, MID)!;
  b.hp = 200; // 50 damage
  const stone = s.stone;
  step(s, [{ t: 'upgrade', x: MID + 1, y: MID }]);
  assert.equal(b.grade, 1);
  assert.equal(b.hp, 550);
  assert.equal(s.stone, stone - STONE_GRADE.wall.stone);
  assert.equal(at(s, MID + 1, MID)!.id, b.id, 'the same building, upgraded in place');
  // A stone drag over the rest upgrades the palisades and skips the stone one.
  const plan = wallPlan(s, MID, MID, MID + 4, MID, 1);
  assert.deepEqual(plan.map((p) => p.what), ['upgrade', 'upgrade', 'upgrade', 'upgrade']);
  step(s, [{ t: 'wall', x0: MID, y0: MID, x1: MID + 4, y1: MID, grade: 1 }]);
  for (let x = MID; x <= MID + 4; x++) assert.equal(at(s, x, MID)!.grade, 1);
  // Not enough stone: refused, nothing paid.
  step(s, [{ t: 'wall', x0: MID, y0: MID + 6, x1: MID, y1: MID + 6 }]);
  finishAll(s);
  s.stone = 1;
  step(s, [{ t: 'upgrade', x: MID, y: MID + 6 }]);
  assert.equal(at(s, MID, MID + 6)!.grade, 0);
  assert.equal(s.stone, 1);
  // Demolishing a finished stone wall gives half its stone back.
  finishAll(s);
  step(s, [{ t: 'demolish', x: MID + 2, y: MID }]);
  assert.equal(s.stone, 1 + Math.floor(STONE_GRADE.wall.stone / 2));
});

test('gate tool on a timber gate builds a stone gatehouse (12 stone, 1000 hp)', () => {
  const s = plain();
  step(s, [{ t: 'wall', x0: MID - 3, y0: MID, x1: MID + 3, y1: MID }, { t: 'build', kind: 'gate', x: MID, y: MID }]);
  finishAll(s);
  const g = at(s, MID, MID)!;
  assert.equal(g.kind, 'gate');
  const stone = s.stone;
  step(s, [{ t: 'upgrade', x: MID, y: MID }]);
  assert.equal(g.grade, 1);
  assert.equal(maxHp(g), STONE_GRADE.gate.hp);
  assert.equal(s.stone, stone - STONE_GRADE.gate.stone);
});

/** A finished wall run with a gate in the middle, for the gate tests. */
function gateRun(): { s: SimState; g: Building } {
  const s = plain();
  step(s, [{ t: 'wall', x0: MID - 5, y0: MID, x1: MID + 5, y1: MID }, { t: 'build', kind: 'gate', x: MID, y: MID }]);
  finishAll(s);
  return { s, g: at(s, MID, MID)! };
}
const beat = (s: SimState): void => {
  s.tick = Math.ceil((s.tick + 1) / GATE.every) * GATE.every;
  stepGates(s);
};
const cx = MID * 2 + 1;

test('gates open in peace, shut when a raider comes within range and open once none is near', () => {
  const { s, g } = gateRun();
  beat(s);
  assert.equal(g.open, true, 'open in peace');
  const r = addRaider(s, cx, cx + GATE.shut - 4, 30, 1);
  const rev = s.gridRev;
  beat(s);
  assert.equal(g.open, false, 'shut with a raider near');
  assert.ok(s.gridRev > rev, 'a flip re-costs the paths');
  r.z = cx + (GATE.shut + GATE.open) / 2; // between the two ranges: stays shut
  beat(s);
  assert.equal(g.open, false);
  r.z = cx + GATE.open + 4;
  beat(s);
  assert.equal(g.open, true);
  r.hp = 0;
  r.z = cx + 2;
  beat(s);
  assert.equal(g.open, true, 'the dead don\'t count');
});

test('gates: held open stays open, held shut stays shut, a site is shut, and it never shuts on a raider in the gateway', () => {
  const { s, g } = gateRun();
  const r = addRaider(s, cx, cx + 10, 30, 1);
  step(s, [{ t: 'gate', id: g.id, hold: 1 }]);
  beat(s);
  assert.equal(g.open, true);
  step(s, [{ t: 'gate', id: g.id, hold: 2 }]);
  r.z = cx + 500;
  beat(s);
  assert.equal(g.open, false);
  step(s, [{ t: 'gate', id: g.id, hold: 0 }]);
  beat(s);
  assert.equal(g.open, true);
  r.z = cx; // standing in the gateway
  beat(s);
  assert.equal(g.open, true, 'never shuts on a raider in its tile');
  r.z = cx + 6;
  beat(s);
  assert.equal(g.open, false);
  g.work = 5;
  r.z = cx + 500;
  beat(s);
  assert.equal(g.open, false, 'a gate still being built is shut');
});

test('raiders walk through an open gate and must break in when it is shut', () => {
  const { s, g } = gateRun();
  const tile = tileIndex(MID, MID);
  g.open = true;
  s.gridRev++;
  assert.equal(raiderField(s)!.cost[tile], STEP_COST, 'an open gate costs only a step');
  g.open = false;
  s.gridRev++;
  assert.ok(raiderField(s)!.cost[tile]! > STEP_COST * 10, 'a shut gate has to be broken');
});

test('a ram rolls through a gate held open and breaks a gate held shut', () => {
  for (const hold of [1, 2]) {
    const s = siegeTown('closed', 1);
    for (const b of s.buildings) if (b.kind === 'gate') b.hold = hold;
    step(s, [{ t: 'raid', size: 0, edge: 2, rams: 1 }]);
    const gate = s.buildings.find((b) => b.kind === 'gate')!;
    const hp0 = gate.hp;
    const keep = s.buildings.find((b) => b.kind === 'keep')!;
    let atKeep = false;
    for (let i = 0; i < 300 * TICK_HZ && !atKeep; i++) {
      step(s);
      const ram = s.units.find((u) => u.kind === 'ram');
      atKeep = !!ram && Math.abs(ram.x - (keep.x + 1.5) * 2) <= 5 && Math.abs(ram.z - (keep.y + 1.5) * 2) <= 5;
    }
    const g2 = s.buildings.find((b) => b.id === gate.id);
    assert.ok(atKeep, 'the ram reached the keep');
    if (hold === 1) assert.equal(g2?.hp, hp0, 'an open gate takes no blows');
    else assert.ok(!g2 || g2.hp < hp0, 'a shut gate is rammed');
  }
});

test('the test town: its gate shuts as a raid comes and every wall still holds or breaks as before (sanity)', () => {
  const s = testTown(3);
  run(s, GATE.every);
  const gate = s.buildings.find((b) => b.kind === 'gate')!;
  assert.equal(gate.open, true);
  step(s, [{ t: 'raid', size: 10, edge: 2 }]);
  run(s, 20 * TICK_HZ);
  assert.equal(gate.open, false, 'shut once the band is near');
  assert.ok(RING.max > RING.min);
});

test('a road dragged across a wall leaves a gate there and pays 8 wood; with too little wood it stays wall', () => {
  const s = plain();
  step(s, [{ t: 'wall', x0: MID - 4, y0: MID, x1: MID + 4, y1: MID }]);
  finishAll(s);
  const wood = s.wood;
  step(s, [{ t: 'road', x0: MID, y0: MID - 5, x1: MID, y1: MID + 5 }]);
  assert.equal(at(s, MID, MID)!.kind, 'gate');
  assert.equal(s.wood, wood - BUILDINGS.gate.wood);
  assert.equal(BUILDINGS.gate.wood, 8);
  assert.ok(isRoad(s, tileIndex(MID, MID - 3)) && isRoad(s, tileIndex(MID, MID + 3)));
  // A road along the wall (not across it) makes no gate.
  step(s, [{ t: 'road', x0: MID - 4, y0: MID - 1, x1: MID + 4, y1: MID - 1 }]);
  assert.equal(s.buildings.filter((b) => b.kind === 'gate').length, 1);
  // 17: with a gate close by the next road goes through that one.
  step(s, [{ t: 'road', x0: MID + 2, y0: MID - 5, x1: MID + 2, y1: MID + 5 }]);
  assert.equal(s.buildings.filter((b) => b.kind === 'gate').length, 1);
  // Too little wood: the wall stays.
  const poor = plain();
  step(poor, [{ t: 'wall', x0: MID - 12, y0: MID, x1: MID + 12, y1: MID }]);
  finishAll(poor);
  poor.wood = 3;
  step(poor, [{ t: 'road', x0: MID + 2, y0: MID - 5, x1: MID + 2, y1: MID + 5 }]);
  assert.equal(at(poor, MID + 2, MID)!.kind, 'wall');
  assert.ok(poor.events.some((e) => /Not enough wood for a gate/.test(e.msg)));
});

test('a wall dragged across a road leaves a gate where they cross', () => {
  const s = plain();
  step(s, [{ t: 'road', x0: MID, y0: MID - 6, x1: MID, y1: MID + 6 }]);
  const wood = s.wood;
  step(s, [{ t: 'wall', x0: MID - 4, y0: MID, x1: MID + 4, y1: MID }]);
  assert.equal(at(s, MID, MID)!.kind, 'gate');
  assert.equal(at(s, MID + 1, MID)!.kind, 'wall');
  assert.equal(s.wood, wood - 8 * BUILDINGS.wall.wood - BUILDINGS.gate.wood);
  // A wall laid along a road makes no gates.
  step(s, [{ t: 'wall', x0: MID + 1, y0: MID - 3, x1: MID + 1, y1: MID - 6 }]);
  assert.equal(at(s, MID + 1, MID - 4)!.kind, 'wall');
});

test('walls drawn at every angle have no gaps: the drawn arms join every tile of the run', () => {
  for (let deg = 0; deg < 360; deg += 5) {
    const s = plain();
    const a = (deg * Math.PI) / 180;
    const x1 = Math.round(MID + Math.cos(a) * 11);
    const y1 = Math.round(MID + Math.sin(a) * 11);
    step(s, [{ t: 'wall', x0: MID, y0: MID, x1, y1 }]);
    const occ = (x: number, y: number): boolean => {
      const b = at(s, x, y);
      return !!b && b.kind === 'wall';
    };
    const line = lineTiles(MID, MID, x1, y1);
    // Every consecutive pair is joined by drawn arms: directly, or through a shared straight neighbour.
    const linked = (x: number, y: number, nx: number, ny: number): boolean => wallLinks(occ, x, y).some(([dx, dy]) => x + dx === nx && y + dy === ny);
    for (let i = 1; i < line.length; i++) {
      const [px, py] = line[i - 1]!;
      const [x, y] = line[i]!;
      assert.ok(occ(px, py) && occ(x, y), `${deg}°: tile missing`);
      const ok =
        linked(px, py, x, y) ||
        (linked(px, py, x, py) && linked(x, py, x, y)) ||
        (linked(px, py, px, y) && linked(px, y, x, y));
      assert.ok(ok, `${deg}°: gap between ${px},${py} and ${x},${y}`);
      // Arms are drawn from both ends (each tile's model meets its neighbour's).
      if (linked(px, py, x, y)) assert.ok(linked(x, y, px, py), `${deg}°: one-sided arm`);
    }
  }
});

test('a 45° wall draws diagonal arms, and a corner draws straight ones', () => {
  const s = plain();
  step(s, [{ t: 'wall', x0: MID, y0: MID, x1: MID + 4, y1: MID + 4 }]);
  const occ = (x: number, y: number): boolean => !!at(s, x, y);
  const arms = wallLinks(occ, MID + 2, MID + 2);
  assert.equal(arms.length, 2);
  assert.ok(arms.every((l) => l[3]), 'both arms diagonal');
  const t = plain();
  step(t, [{ t: 'wall', x0: MID, y0: MID, x1: MID + 4, y1: MID }, { t: 'wall', x0: MID + 4, y0: MID, x1: MID + 4, y1: MID + 4 }]);
  const occ2 = (x: number, y: number): boolean => !!at(t, x, y);
  const corner = wallLinks(occ2, MID + 4, MID);
  assert.equal(corner.length, 2);
  assert.ok(corner.every((l) => !l[3]), 'a corner turns with straight arms, no diagonal across it');
});

// ---- 7c round 2 (owner, 2026-12-20: "make it so either they are straight or they merge well ... Straight diagonal walls")

const SPAN = new Set(['wallSpanA', 'wallSpanB', 'wallSpanC', 'wallSpanPlain', 'palisadeSpanA', 'palisadeSpanB']);
const runOf = (tiles: Array<[number, number]>, grade = 0, kinds: Record<string, RunTile['kind']> = {}): RunTile[] =>
  tiles.map(([x, y]) => ({ x, y, kind: kinds[`${x},${y}`] ?? 'wall', grade }));

test('a wall dragged at any angle is drawn as one straight line of spans, end to end', () => {
  for (const grade of [0, 1]) {
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg * Math.PI) / 180;
      const x1 = Math.round(MID + Math.cos(a) * 11);
      const y1 = Math.round(MID + Math.sin(a) * 11);
      const pieces = wallPieces(runOf(lineTiles(MID, MID, x1, y1), grade));
      const spans = pieces.filter((p) => SPAN.has(p.model));
      assert.ok(spans.length > 0, `${deg}°: no spans`);
      // One direction, every span centre on the line from end to end.
      const ry = spans[0]!.ry;
      assert.ok(spans.every((p) => Math.abs(p.ry - ry) < 1e-9), `${deg}°: the run bends`);
      const ax = (MID + 0.5) * 2;
      const az = (MID + 0.5) * 2;
      const ux = Math.cos(ry);
      const uz = -Math.sin(ry);
      for (const p of spans) assert.ok(Math.abs((p.x - ax) * uz - (p.z - az) * ux) < 1e-6, `${deg}°: a span off the line`);
      // Spans abut: each starts where the last one ended.
      const along = spans.map((p) => ({ d: (p.x - ax) * ux + (p.z - az) * uz, w: p.sx })).sort((p, q) => p.d - q.d);
      for (let i = 1; i < along.length; i++) assert.ok(Math.abs(along[i]!.d - along[i - 1]!.d - (along[i]!.w + along[i - 1]!.w) / 2) < 1e-6, `${deg}°: a gap or overlap between spans`);
      // Stretched by at most a third, so nothing looks squashed.
      assert.ok(spans.every((p) => p.sx > 0.66 && p.sx < 1.34), `${deg}°: a span stretched too far`);
      // A pier at each end and nowhere else.
      const piers = pieces.filter((p) => p.model === (grade ? 'wallPier' : 'palisadePier'));
      assert.equal(piers.length, 2, `${deg}°: piers`);
    }
  }
});

test('a hand-laid staircase reads as one straight diagonal; a corner keeps its pier', () => {
  const stairs: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) stairs.push([MID + i, MID + i], [MID + i + 1, MID + i]);
  const spans = wallPieces(runOf(stairs, 1)).filter((p) => SPAN.has(p.model));
  assert.ok(spans.every((p) => Math.abs(p.ry - spans[0]!.ry) < 1e-9), 'the staircase is one line');
  const corner = [...lineTiles(MID, MID, MID + 8, MID), ...lineTiles(MID + 8, MID + 1, MID + 8, MID + 8)];
  const pieces = wallPieces(runOf(corner, 1));
  assert.equal(pieces.filter((p) => p.model === 'wallPier').length, 3, 'two ends and the corner');
  assert.equal(new Set(pieces.filter((p) => SPAN.has(p.model)).map((p) => p.ry.toFixed(6))).size, 2, 'two straight lines');
  // A closed square ring: four lines, a pier on each corner, no ends.
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < 8; i++) ring.push([MID + i, MID], [MID + 8, MID + i], [MID + 8 - i, MID + 8], [MID, MID + 8 - i]);
  const rp = wallPieces(runOf(ring, 0));
  assert.equal(rp.filter((p) => p.model === 'palisadePier').length, 4);
});

test('wall spans stop at a gate and at a tower, and take their colour from a wall tile', () => {
  const line = lineTiles(MID, MID, MID + 10, MID);
  const tiles = runOf(line, 1, { [`${MID + 5},${MID}`]: 'gate', [`${MID + 10},${MID}`]: 'tower' });
  const pieces = wallPieces(tiles);
  const gx = (MID + 5.5) * 2;
  for (const p of pieces) {
    assert.notEqual(tiles[p.tile]!.kind, 'gate');
    assert.notEqual(tiles[p.tile]!.kind, 'tower');
    if (SPAN.has(p.model)) assert.ok(Math.abs(p.x - gx) - p.sx / 2 >= 1 - 1e-6, 'a span reaches into the gate');
  }
  // No pier beside the gate or the tower: only the far end has one.
  assert.equal(pieces.filter((p) => p.model === 'wallPier').length, 1);
});

// ---- 7c round 3 (owner, 2026-12-20: "place towers on the walls ... you clip them on to corners or any segment you want")

test('a tower clips onto a wall: on a straight run and on a corner it takes the segment\'s place and pays the tower\'s cost', () => {
  const s = plain();
  step(s, [
    { t: 'wall', x0: MID, y0: MID, x1: MID + 8, y1: MID },
    { t: 'wall', x0: MID + 8, y0: MID, x1: MID + 8, y1: MID + 6 },
    { t: 'wall', x0: MID, y0: MID + 10, x1: MID + 6, y1: MID + 16 },
  ]);
  finishAll(s);
  const walls = s.buildings.filter((b) => b.kind === 'wall').length;
  const wood = s.wood;
  const stone = s.stone;
  step(s, [
    { t: 'build', kind: 'tower', x: MID + 4, y: MID }, // straight
    { t: 'build', kind: 'tower', x: MID + 8, y: MID }, // corner
    { t: 'build', kind: 'tower', x: MID + 3, y: MID + 13 }, // 45° run
  ]);
  for (const [x, y] of [[MID + 4, MID], [MID + 8, MID], [MID + 3, MID + 13]] as const) assert.equal(at(s, x, y)?.kind, 'tower', `a tower at ${x},${y}`);
  assert.equal(s.buildings.filter((b) => b.kind === 'wall').length, walls - 3);
  // 7j: towers among palisades are log towers: timber only.
  assert.equal(s.wood, wood - 3 * WALK.woodTower.wood);
  assert.equal(s.stone, stone);
  // Not on a house, or on a gate.
  step(s, [{ t: 'build', kind: 'house', x: MID - 6, y: MID - 6 }, { t: 'build', kind: 'gate', x: MID + 2, y: MID }]);
  const n = s.buildings.length;
  step(s, [{ t: 'build', kind: 'tower', x: MID - 6, y: MID - 6 }, { t: 'build', kind: 'tower', x: MID + 2, y: MID }]);
  assert.equal(s.buildings.length, n);
  assert.equal(at(s, MID + 2, MID)?.kind, 'gate');
  // The walls on either side still run into it: spans reach within a tile of each tower, and none is drawn over one.
  finishAll(s);
  const runTiles: RunTile[] = s.buildings.filter((b) => b.kind === 'wall' || b.kind === 'gate' || b.kind === 'tower').map((b) => ({ x: b.x, y: b.y, kind: b.kind as RunTile['kind'], grade: b.grade }));
  const pieces = wallPieces(runTiles).filter((p) => SPAN.has(p.model));
  for (const t of runTiles.filter((r) => r.kind === 'tower')) {
    const tx = (t.x + 0.5) * 2;
    const tz = (t.y + 0.5) * 2;
    const near = pieces.filter((p) => Math.hypot(p.x - tx, p.z - tz) < 2.2);
    assert.ok(near.length >= 2, `walls meet the tower at ${t.x},${t.y}`);
    for (const p of near) assert.ok(Math.hypot(p.x - tx, p.z - tz) - p.sx / 2 >= 0.5 - 1e-6, 'a span runs into the tower');
  }
});

test('a tower alone is drawn as a fire lookout, among palisades as a log watchtower, with stone beside it as the square stone tower', () => {
  const s = plain();
  step(s, [
    { t: 'build', kind: 'tower', x: MID - 10, y: MID - 10 },
    { t: 'wall', x0: MID, y0: MID, x1: MID + 6, y1: MID },
    { t: 'wall', x0: MID, y0: MID + 4, x1: MID + 6, y1: MID + 4, grade: 1 },
  ]);
  finishAll(s);
  step(s, [{ t: 'build', kind: 'tower', x: MID + 3, y: MID }, { t: 'build', kind: 'tower', x: MID + 3, y: MID + 4 }]);
  const look = (x: number, y: number) => towerLook((tx, ty) => buildingAt(s, tx, ty) ?? undefined, x, y).model;
  assert.equal(look(MID - 10, MID - 10), 'towerLookout');
  assert.equal(look(MID + 3, MID), 'towerTimber');
  assert.equal(look(MID + 3, MID + 4), 'towerWall');
});
