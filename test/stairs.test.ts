// 7m: stair towers in the town: which way the stairs turn, where the door and the doorways are, and
// everybody's way up onto a stone wall and down again.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, GRID, SEAT, SIM_VERSION, TICK_HZ, TILE, WALK } from '../src/sim/config.ts';
import { buildProblem, PROBLEM_SAY } from '../src/sim/build.ts';
import { damageBuilding } from '../src/sim/combat.ts';
import { finishAll } from '../src/sim/economy.ts';
import { buildingAt, keepOf, tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate, OldSaveError } from '../src/sim/migrate.ts';
import { clearDeposits } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { closedSlots, FLOOR, ROOF, route, type Port } from '../src/sim/stairTower.ts';
import { planAt, planSlot, SLOT_TILE, toWorld } from '../src/sim/stairs.ts';
import { addRaider, createState } from '../src/sim/state.ts';
import { heightOf, offGround, onTop, reachable, walksOf } from '../src/sim/walks.ts';
import type { Building, GeneralInput, SimState, Unit } from '../src/sim/types.ts';
import { menOf, squadOut } from '../tools/squad-check.ts';

const plain = (seed = 1): SimState => {
  const s = createState(seed, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  s.wood = s.stone = 100000;
  s.nextRaid = 1e6;
  return s;
};
const mid = (t: number): number => (t + 0.5) * TILE;
const K = (s: SimState): { x: number; y: number } => {
  const k = keepOf(s)!;
  return { x: k.x + 1, y: k.y + 1 };
};
type Line = [number, number, number, number];
/** Stone wall lines (offsets from the keep's middle) and a stair tower, all built. */
function town(s: SimState, lines: Line[], tx: number, ty: number): Building {
  const { x, y } = K(s);
  step(s, lines.map(([a, b, c, d]) => ({ t: 'wall' as const, x0: x + a, y0: y + b, x1: x + c, y1: y + d, grade: 1 })));
  assert.equal(buildProblem(s, 'stairtower', x + tx, y + ty), null);
  step(s, [{ t: 'build', kind: 'stairtower', x: x + tx, y: y + ty }]);
  finishAll(s);
  return buildingAt(s, x + tx, y + ty)!;
}
const straight = (s: SimState): Building => town(s, [[-8, -10, 8, -10]], 0, -10);
const run = (s: SimState, ticks: number, cmds?: () => Parameters<typeof step>[1]): void => {
  for (let i = 0; i < ticks; i++) step(s, cmds?.());
};
const nobodyLost = (s: SimState): void => {
  for (const u of s.units) assert.ok(Number.isFinite(u.x) && Number.isFinite(u.z) && Number.isFinite(u.h));
};

test('stairs: every way a wall can meet the tower gets its doorway, and the door is on open ground on the town side', () => {
  const cases: [string, Line[], number, number, number][] = [
    ['along its top row', [[-8, -10, 8, -10]], 0, -10, 2],
    ['along its bottom row', [[-8, -10, 8, -10]], 0, -11, 2],
    ['down its left column', [[10, -8, 10, 8]], 10, 0, 2],
    ['down its right column', [[10, -8, 10, 8]], 9, 0, 2],
    ['at the end of a wall', [[-8, -10, 0, -10]], 0, -10, 1],
    ['a corner, inside', [[-10, -10, 4, -10], [4, -10, 4, 4]], 3, -10, 2],
    ['a corner, outside', [[-10, -10, 4, -10], [4, -10, 4, 4]], 4, -11, 2],
    ['a T', [[-8, -10, 8, -10], [0, -18, 0, -10]], 0, -11, 3],
    ['a slanting wall', [[4, -14, 14, -4]], 8, -10, 2],
    ['the other slant', [[-4, -14, -14, -4]], -10, -9, 2],
    ['alone', [], 9, 9, 0],
  ];
  for (const [name, lines, tx, ty, doors] of cases) {
    const s = plain();
    const b = town(s, lines, tx, ty);
    const p = planAt(s, b.x, b.y, b.turn);
    assert.equal(p.turn, b.turn, `${name}: it keeps the turn it was built with`);
    assert.equal(p.crowded, false, name);
    assert.equal(p.walks.length, doors, `${name}: doorways ${p.walks.map((j) => j.slot)}`);
    assert.ok(p.door >= 0, `${name}: a door`);
    const shut = closedSlots(p.turn);
    for (const k of [p.door, ...p.walks.map((j) => j.slot)]) assert.ok(!shut.includes(k), `${name}: slot ${k} is where the stairs start`);
    assert.ok(!p.walks.some((j) => j.slot === p.door), `${name}: the door has its own slot`);
    const [dx, dy] = SLOT_TILE[p.door]!;
    assert.equal(s.grid[tileIndex(b.x + dx, b.y + dy)], 0, `${name}: open ground at the door`);
    const c = K(s);
    const d = (x: number, y: number): number => Math.hypot(x - c.x, y - c.y);
    assert.ok(d(b.x + dx, b.y + dy) < d(b.x + 0.5, b.y + 0.5), `${name}: the door is on the town side`);
    for (const j of p.walks) assert.ok(reachable(s, j.tile), `${name}: up onto the wall`);
  }
});

test('stairs: what it costs, when it can be built, and where it can not go', () => {
  assert.deepEqual([BUILDINGS.stairtower.wood, BUILDINGS.stairtower.stone, SEAT.unlock.stairtower], [30, 40, 2]);
  const s = plain();
  const { x, y } = K(s);
  step(s, [{ t: 'wall', x0: x - 8, y0: y - 10, x1: x + 8, y1: y - 10 }]);
  assert.equal(buildProblem(s, 'stairtower', x, y - 10), 'onLog');
  assert.match(PROBLEM_SAY.onLog, /stone wall/);
  assert.equal(buildProblem(s, 'stairtower', x, y), 'blocked');
  s.stone = 39;
  assert.equal(buildProblem(s, 'stairtower', x + 10, y + 10), 'stone');
  // It takes the wall's place, and gives a brazier on that stretch its cost back.
  const t = plain();
  step(t, [{ t: 'wall', x0: x - 8, y0: y - 10, x1: x + 8, y1: y - 10, grade: 1 }]);
  finishAll(t);
  step(t, [{ t: 'brazier', x, y: y - 10, on: true }]);
  const [wood, stone] = [t.wood, t.stone];
  step(t, [{ t: 'build', kind: 'stairtower', x, y: y - 10 }]);
  assert.deepEqual([wood - t.wood, stone - t.stone], [30 - 6, 40 - 4]);
  assert.equal(buildingAt(t, x + 1, y - 9)?.kind, 'stairtower');
  assert.equal(reachable(t, tileIndex(x - 1, y - 10)), false, 'no way up while it is a site');
  finishAll(t);
  assert.equal(reachable(t, tileIndex(x - 1, y - 10)), true);
});

test('stairs: building against the door moves it; with no side left the tower says so', () => {
  const s = plain();
  const b = straight(s);
  const before = planAt(s, b.x, b.y, b.turn);
  const [dx, dy] = SLOT_TILE[before.door]!;
  step(s, [{ t: 'wall', x0: b.x + dx, y0: b.y + dy, x1: b.x + dx, y1: b.y + dy }]);
  const after = walksOf(s).towers[0]!.plan;
  assert.ok(after.door >= 0 && after.door !== before.door);
  for (const [ox, oy] of SLOT_TILE) step(s, [{ t: 'wall', x0: b.x + ox, y0: b.y + oy, x1: b.x + ox, y1: b.y + oy }]);
  assert.equal(walksOf(s).towers[0]!.plan.door, -1);
  const q = squadOut(s, 'sword', 4, mid(b.x), mid(b.y + 6));
  step(s, [{ t: 'order', squad: q.id, order: 'walls', x: mid(b.x - 3), z: mid(b.y) }]);
  assert.match(s.events.at(-1)!.msg, /built shut/);
});

test('stairs: a stone wall with no tower can\'t be manned, and the order says why; a palisade is still held from the ground', () => {
  const s = plain();
  const { x, y } = K(s);
  step(s, [{ t: 'wall', x0: x - 8, y0: y - 10, x1: x + 8, y1: y - 10, grade: 1 }, { t: 'wall', x0: x - 8, y0: y + 12, x1: x + 8, y1: y + 12 }]);
  finishAll(s);
  const q = squadOut(s, 'archer', 6, mid(x), mid(y - 6));
  step(s, [{ t: 'order', squad: q.id, order: 'walls', x: mid(x), z: mid(y - 10) }]);
  assert.notEqual(q.order, 'walls');
  assert.match(s.events.at(-1)!.msg, /no way up onto that wall/);
  step(s, [{ t: 'build', kind: 'stairtower', x, y: y - 10 }]);
  step(s, [{ t: 'order', squad: q.id, order: 'walls', x: mid(x - 3), z: mid(y - 10) }]);
  assert.match(s.events.at(-1)!.msg, /isn't finished/);
  step(s, [{ t: 'order', squad: q.id, order: 'walls', x: mid(x), z: mid(y + 12) }]);
  assert.equal(q.order, 'walls');
  assert.ok(menOf(s, q).every((m) => !offGround(m)));
});

for (const type of ['archer', 'spear', 'sword'] as const) {
  test(`stairs: ${type}s go up through the tower, fill their posts, fight from there and come down again`, () => {
    const s = plain();
    const b = straight(s);
    const q = squadOut(s, type, 8, mid(b.x), mid(b.y + 7));
    step(s, [{ t: 'order', squad: q.id, order: 'walls', x: mid(b.x - 3), z: mid(b.y) }]);
    let through = 0;
    let last = new Map<number, number>();
    for (let i = 0; i < 40 * TICK_HZ; i++) {
      step(s);
      for (const m of menOf(s, q)) {
        if (m.tw >= 0) through |= 1 << (m.slot & 31);
        const h = heightOf(s, m);
        const was = last.get(m.id);
        assert.ok(was === undefined || Math.abs(h - was) < 0.2, `no jump: ${was} → ${h}`);
        last.set(m.id, h);
      }
    }
    const men = menOf(s, q);
    assert.equal(men.length, 8);
    assert.equal(men.filter(onTop).length, 8, `up: ${men.map((m) => `${m.up ? 'wall' : m.tw >= 0 ? m.h.toFixed(1) : 'ground'}`)}`);
    if (type !== 'archer') assert.ok(men.every((m) => m.up), 'blades along the wall, not on the roof');
    else assert.ok(men.some((m) => m.tw >= 0 && m.h > ROOF - 0.01), 'archers on the roof');
    for (const a of men) for (const o of men) if (a !== o) assert.ok(Math.hypot(a.x - o.x, a.z - o.z) > 0.6, 'one man to a post');
    // A raider at the wall's foot, outside.
    const r = addRaider(s, mid(b.x - 3), b.y * TILE - 0.7, 60, -1);
    run(s, 8 * TICK_HZ);
    assert.ok(!s.units.includes(r) || r.hp < 60, 'they hit him from up there');
    assert.ok(men.every((m) => m.hp > 0));
    r.hp = 0;
    step(s, [{ t: 'order', squad: q.id, order: 'move', x: mid(b.x), z: mid(b.y + 9) }]);
    run(s, 40 * TICK_HZ);
    assert.equal(menOf(s, q).filter(offGround).length, 0, 'all down');
    nobodyLost(s);
  });
}

test('stairs: archers have first pick up top, whichever squad is sent first; the others fill the gaps, one man to a post', () => {
  for (const first of ['archer', 'sword'] as const) {
    const s = plain();
    const b = straight(s);
    const a = squadOut(s, 'archer', 8, mid(b.x - 3), mid(b.y + 7));
    const w = squadOut(s, 'sword', 8, mid(b.x + 4), mid(b.y + 7));
    const send = (id: number): void => step(s, [{ t: 'order', squad: id, order: 'walls', x: mid(b.x - 1), z: mid(b.y) }]);
    for (const id of first === 'archer' ? [a.id, w.id] : [w.id, a.id]) send(id);
    run(s, 50 * TICK_HZ);
    assert.equal(menOf(s, a).filter(onTop).length, 8, `${first} first: archers up`);
    const swords = menOf(s, w).filter((m) => m.up);
    assert.ok(swords.length >= 4, `${first} first: swords in the gaps: ${swords.length}`);
    const up = [...menOf(s, a), ...swords];
    for (const m of up) for (const o of up) if (m !== o) assert.ok(Math.hypot(m.x - o.x, m.z - o.z) > 0.6, 'one man to a post');
  }
});

test('stairs: the tower destroyed with men inside: they fall and are hurt; men left on the wall let themselves down when sent away', () => {
  const s = plain();
  const b = straight(s);
  const a = squadOut(s, 'archer', 8, mid(b.x), mid(b.y + 7));
  step(s, [{ t: 'order', squad: a.id, order: 'walls', x: mid(b.x - 2), z: mid(b.y) }]);
  run(s, 40 * TICK_HZ);
  const roof = menOf(s, a).filter((m) => m.tw >= 0);
  const wall = menOf(s, a).filter((m) => m.up);
  assert.ok(roof.length && wall.length);
  const hp = new Map([...roof, ...wall].map((m) => [m.id, m.hp]));
  damageBuilding(s, b, 1e6);
  step(s);
  for (const m of roof) {
    assert.ok(!offGround(m), 'off the roof');
    assert.equal(m.hp, hp.get(m.id)! - WALK.fall);
  }
  assert.ok(wall.every((m) => m.up), 'the wall still stands');
  step(s, [{ t: 'order', squad: a.id, order: 'move', x: mid(b.x), z: mid(b.y + 8) }]);
  run(s, 30 * TICK_HZ);
  for (const m of wall) {
    assert.ok(!offGround(m), 'down off the wall');
    assert.equal(m.hp, hp.get(m.id)! - WALK.dropHurt);
    assert.ok(m.z > b.y * TILE, 'on the town side');
  }
});

// ---------- the general ----------

const press = (mx: number, mz: number): GeneralInput => ({ mx, mz, fx: 0, fy: 0, fz: 1, click: false, hold: false, block: false, sprint: false, weapon: null });
const general = (s: SimState): Unit => s.units.find((u) => u.kind === 'general')!;

test('stairs: the general walks in at the door, up the steps, out on the wall, back and up to the roof, with no jump', () => {
  const s = plain();
  const b = straight(s);
  const plan = planAt(s, b.x, b.y, b.turn);
  step(s, [{ t: 'general', on: true }]);
  const g = general(s);
  const [dx, dy] = SLOT_TILE[plan.door]!;
  g.x = mid(b.x + dx);
  g.z = mid(b.y + dy) + 1;
  // He's steered along the way a soldier takes, but moves by his own rules: walls, rails and floors.
  let prev = { x: g.x, z: g.z, h: 0 };
  let most = 0;
  const go = (points: [number, number][], what: string): void => {
    for (const [px, pz] of points) {
      let t = 0;
      while (Math.hypot(px - g.x, pz - g.z) > 0.12) {
        const d = Math.hypot(px - g.x, pz - g.z);
        const k = Math.min(1, d / 0.12);
        step(s, [{ t: 'gen', input: press(((px - g.x) / d) * k, ((pz - g.z) / d) * k) }]);
        const h = heightOf(s, g);
        assert.ok(Math.hypot(g.x - prev.x, g.z - prev.z) < 0.2, `${what}: no jump`);
        assert.ok(Math.abs(h - prev.h) < 0.16, `${what}: no jump in height ${prev.h} → ${h}`);
        assert.equal(g.climbTo, -1, `${what}: no climb, he walks`);
        prev = { x: g.x, z: g.z, h };
        most = Math.max(most, h);
        assert.ok(++t < 300, `${what}: stuck at ${g.x.toFixed(2)}, ${g.z.toFixed(2)}, ${h.toFixed(2)} on the way to ${px.toFixed(2)}, ${pz.toFixed(2)}`);
      }
    }
  };
  const way = (from: Port, to: Port): [number, number][] => route(from, to).map(([x, z]) => toWorld(b, plan.turn, x, z));
  const door: Port = { at: 'door', slot: planSlot(plan.door, plan.turn) };
  const west = plan.walks.find((j) => j.tile % GRID < b.x)!;
  const out: Port = { at: 'walk', slot: planSlot(west.slot, plan.turn) };
  go(way(door, out), 'in and up');
  go([[mid(b.x - 1), mid(b.y)], [mid(b.x - 4), mid(b.y)]], 'along the wall');
  assert.equal(g.up, true);
  assert.equal(g.tw, -1);
  go([[mid(b.x - 1), mid(b.y)], ...way(out, { at: 'roof', x: -1.15, z: 1.15 })], 'back and to the roof');
  assert.ok(Math.abs(heightOf(s, g) - ROOF) < 1e-9);
  // The parapet holds him.
  for (const [mx, mz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) run(s, 2 * TICK_HZ, () => [{ t: 'gen', input: press(mx, mz) }]);
  assert.ok(g.tw === b.id && g.h > FLOOR, 'still up there');
  // Let go of him: he finds his own way down and home.
  step(s, [{ t: 'general', on: false }]);
  run(s, 40 * TICK_HZ);
  assert.ok(!s.units.some((u) => u.kind === 'general' && offGround(u)));
});

test('stairs: he can shoot out of a doorway and over the parapet, not through the wall', () => {
  const s = plain();
  const b = straight(s);
  step(s, [{ t: 'general', on: true }]);
  const g = general(s);
  s.general.weapon = 'bow';
  const shot = (h: number, x: number, z: number, fx: number, fz: number): number => {
    g.tw = b.id;
    g.h = h;
    g.x = (b.x + 1) * TILE + x;
    g.z = (b.y + 1) * TILE + z;
    s.general.stamina = 100;
    s.bolts = [];
    const aim = (hold: boolean): Parameters<typeof step>[1] => [{ t: 'gen', input: { ...press(0, 0), fx, fz, hold } }];
    run(s, 26, () => aim(true));
    step(s, aim(false));
    let far = 0;
    for (let i = 0; i < 60 && s.bolts.length; i++) {
      for (const a of s.bolts) far = Math.max(far, Math.hypot(a.x - g.x, a.z - g.z));
      step(s, aim(false));
    }
    return far;
  };
  assert.ok(shot(ROOF, 0, 0.3, 0, -1) > 15, 'off the roof');
  const west = planAt(s, b.x, b.y, b.turn).walks.find((j) => j.tile % GRID < b.x)!;
  const z = SLOT_TILE[west.slot]![1] ? 1 : -1;
  assert.ok(shot(FLOOR, 0.3, z, -1, 0) > 10, 'out of the doorway along the wall');
  assert.ok(shot(FLOOR, 0.3, z, 0, z) < 4, 'not through the stone');
});

test('stairs: a run with men in towers saves, loads and goes on the same; a version 16 save loads with nobody inside', () => {
  const s = plain(3);
  const b = straight(s);
  const q = squadOut(s, 'archer', 8, mid(b.x), mid(b.y + 6));
  step(s, [{ t: 'order', squad: q.id, order: 'walls', x: mid(b.x - 2), z: mid(b.y) }]);
  let inside = 0;
  for (let i = 0; i < 20 * TICK_HZ && inside < 3; i++) {
    step(s);
    inside = menOf(s, q).filter((m) => m.tw >= 0 && m.h > 0.5).length;
  }
  assert.ok(inside >= 3);
  const copy = migrate(JSON.parse(JSON.stringify(s)));
  run(s, 300);
  run(copy, 300);
  assert.equal(hashState(copy), hashState(s));
  const old = JSON.parse(JSON.stringify(plain())) as Record<string, unknown>;
  old.version = 16;
  delete old.walkRev;
  for (const u of old.units as Record<string, unknown>[]) {
    delete u.tw;
    delete u.h;
  }
  const m = migrate(old);
  assert.equal(m.version, SIM_VERSION);
  assert.ok(m.units.every((u) => u.tw === -1 && u.h === 0));
  run(m, 30);
  assert.throws(() => migrate({ ...old, version: 11 }), OldSaveError);
});
