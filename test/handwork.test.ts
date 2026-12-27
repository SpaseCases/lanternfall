// 9n: the general hunts, fishes and builds with his own hands.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATCH_SPOT, DAY_TICKS, GRID, HANDWORK, HUNT, TICK_HZ, TILE } from '../src/sim/config.ts';
import { GEN_IDLE, generalUnit } from '../src/sim/general.ts';
import { biting, catchSpot, reachOf } from '../src/sim/handwork.ts';
import { hashState } from '../src/sim/hash.ts';
import { layLogs } from '../src/sim/logs.ts';
import { clearTrees, treePos } from '../src/sim/nodes.ts';
import { capacity } from '../src/sim/stores.ts';
import { maxHp } from '../src/sim/walls.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import type { Building, Command, Deer, GeneralInput, SimState, Unit } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { herdSize, jettyTurn, waterAt, watersOf } from '../src/sim/wildlife.ts';
import { handSays } from '../src/ui/handWords.ts';

const gin = (p: Partial<GeneralInput> = {}): Command => ({ t: 'gen', input: { ...GEN_IDLE, fx: 0, fz: 1, ...p } });
const go = (s: SimState, n: number, p: Partial<GeneralInput> = {}): void => { for (let i = 0; i < n; i++) step(s, [gin(p)]); };

/** Him in the open with a bow, nobody at work, no raids. */
function out(seed = 5): { s: SimState; u: Unit } {
  const s = createState(seed, { territory: false });
  s.nextRaid = 1e9;
  s.units = s.units.filter((u) => u.kind !== 'villager');
  step(s, [{ t: 'general', on: true }]);
  return { s, u: generalUnit(s)! };
}
const put = (u: Unit, x: number, z: number): void => { u.x = x; u.z = z; };
/** A deer standing 10 m south of him, alone of its herd near. */
function deerAhead(s: SimState, u: Unit): Deer {
  const d = s.deer[0]!;
  put(u, 60, 60);
  Object.assign(d, { x: 60, z: 70, to: -1 });
  s.herds.forEach((h) => (h.next = 1e9));
  return d;
}
function shoot(s: SimState): void {
  if (s.general.weapon !== 'bow') go(s, 1, { weapon: 'bow' });
  go(s, 40, { hold: true, fy: -0.06 });
  go(s, 30, { fy: -0.06 });
}
/** With a deer on his shoulders. */
function laden(): { s: SimState; u: Unit; d: Deer } {
  const { s, u } = out();
  const d = deerAhead(s, u);
  shoot(s);
  assert.ok(d.down > 0, 'the arrow fells it');
  put(u, d.x, d.z - 1);
  go(s, 1, { use: true });
  assert.equal(s.general.deer, d.id);
  return { s, u, d };
}
/** A hut in the open with him at its spot. */
function hut(s: SimState, u: Unit, kind: 'hunter' | 'fisher', turn = 0): Building {
  clearTrees(s, 40, 40, 2, 2);
  const b = addBuilding(s, kind, 40, 40, true, turn);
  const p = catchSpot(b);
  put(u, p.x + (p.x > 82 ? 1 : p.x < 82 ? -1 : 0), p.z + (p.z > 82 ? 1 : -1));
  return b;
}

test('hunting: an arrow fells a deer, the herd bolts, and the stock is one fewer', () => {
  const { s, u } = out();
  const d = deerAhead(s, u);
  const n = herdSize(s, d.herd);
  shoot(s);
  assert.ok(d.down > 0 && d.his);
  assert.equal(herdSize(s, d.herd), n - 1);
  assert.ok(s.herds[d.herd]!.fled > 0, 'the rest run');
});

test('hunting: a herd bolts when he runs up, not when he walks by', () => {
  const { s, u } = out();
  const d = deerAhead(s, u);
  go(s, 5, { mx: 1 });
  assert.equal(s.herds[d.herd]!.fled, 0);
  go(s, 1, { mx: 1, sprint: true });
  assert.ok(s.herds[d.herd]!.fled > s.tick);
});

test('carrying: E lifts it, he is slow and unarmed, E sets it down where he is', () => {
  const { s, u, d } = laden();
  assert.equal(d.held, true);
  const x = u.x;
  go(s, TICK_HZ, { mx: 1, sprint: true, hold: true, click: true, block: true });
  assert.ok(Math.abs(u.x - x - HANDWORK.deer.pace) < 0.1, `${u.x - x} m in a second`);
  assert.ok(s.general.swing < 0 && !s.general.blocking && s.general.draw === 0 && s.bolts.length === 0);
  assert.equal(d.x, u.x);
  assert.match(handSays(s, u), /no hunting hut/);
  go(s, 1, { use: true });
  assert.equal(s.general.deer, -1);
  assert.ok(!d.held && s.deer.includes(d));
});

test('carrying: a weapon key drops it and draws, even for the weapon he had', () => {
  const { s, d } = laden();
  go(s, 1, { weapon: 'bow' });
  assert.equal(s.general.deer, -1);
  assert.ok(s.deer.includes(d));
  go(s, 5, { hold: true });
  assert.ok(s.general.draw > 0);
});

test('carrying: leaving him, or his fall, leaves the load where he was', () => {
  for (const how of ['leave', 'fall']) {
    const { s, u, d } = laden();
    const at = [u.x, u.z];
    if (how === 'leave') step(s, [{ t: 'general', on: false }]);
    else {
      u.hp = 0;
      step(s);
    }
    assert.equal(s.general.deer, -1, how);
    assert.ok(!d.held && Math.hypot(d.x - at[0]!, d.z - at[1]!) < 0.2, how);
  }
});

test('the hut: the bench takes two deer, counted once; the hunter dresses them for the same meat', () => {
  const { s, u, d } = laden();
  const total = s.deer.length;
  const b = hut(s, u, 'hunter');
  assert.equal(reachOf(s, u)?.do, 'put');
  go(s, 1, { use: true });
  assert.equal(b.rack, 1);
  assert.equal(s.general.deer, -1);
  assert.equal(s.deer.length, total - 1);
  assert.ok(!s.deer.includes(d));
  // Full: he has to keep it or set it down.
  b.rack = HANDWORK.rack.hunter;
  const e = s.deer[0]!;
  Object.assign(e, { x: u.x, z: u.z, down: s.tick, to: -1 });
  go(s, 1, { use: true });
  assert.equal(s.general.deer, e.id);
  assert.match(handSays(s, u), /no room/);
  go(s, 1, { use: true });
  assert.equal(b.rack, HANDWORK.rack.hunter);
  assert.equal(s.general.deer, -1);
});

test('the hut: its worker turns the bench into meat', () => {
  const s = createState(5, { territory: false });
  s.nextRaid = 1e9;
  s.veg = 400;
  s.reserve = 0;
  const m = GRID / 2;
  clearTrees(s, m + 6, m, 2, 2);
  const b = addBuilding(s, 'hunter', m + 6, m, true);
  b.rack = 1;
  const deer = s.deer.length;
  for (let i = 0; i < DAY_TICKS && s.stats.made.meat === 0; i++) step(s);
  assert.equal(b.rack, 0);
  assert.equal(s.stats.made.meat, HUNT.meat);
  assert.equal(s.deer.length, deer, 'none from the woods');
});

test('the hut: a deer is not for the fishing hut, and a hut torn down leaves him his load', () => {
  const { s, u } = laden();
  const b = hut(s, u, 'fisher');
  assert.equal(reachOf(s, u)?.do, 'down');
  s.buildings = s.buildings.filter((o) => o !== b);
  go(s, 1);
  assert.ok(s.general.deer >= 0);
});

test('the hut: its spot turns with it', () => {
  const [x, , z] = CATCH_SPOT.hunter;
  const at = [0, 1, 2, 3].map((turn) => catchSpot({ kind: 'hunter', x: 0, y: 0, turn }));
  for (const [turn, p] of at.entries()) {
    const a = (turn * Math.PI) / 2; // as townProps.ts turns the model
    assert.ok(Math.abs(p.x - (TILE + x * Math.cos(a) + z * Math.sin(a))) < 1e-9 && Math.abs(p.z - (TILE - x * Math.sin(a) + z * Math.cos(a))) < 1e-9, `turn ${turn}`);
  }
});

test('a catch spoils after a day, on the ground or on his back', () => {
  for (const down of [true, false]) {
    const { s, d } = laden();
    if (down) go(s, 1, { use: true });
    s.tick += HANDWORK.keeps;
    go(s, 3);
    assert.ok(!s.deer.includes(d));
    assert.equal(s.general.deer, -1);
  }
});

test('hunters leave his deer alone while he is out', () => {
  const { s, d } = laden();
  go(s, 1, { use: true });
  const b = addBuilding(s, 'hunter', Math.floor(s.herds[d.herd]!.home % GRID), Math.floor(s.herds[d.herd]!.home / GRID), true);
  step(s, [{ t: 'staff', id: b.id, n: 1 } as unknown as Command]);
  const w = s.units.find((v) => v.prey === d.id);
  assert.equal(w, undefined);
});

/** On a bank, looking at water 5 m off. */
function banked(): { s: SimState; u: Unit; look: Partial<GeneralInput>; w: number } {
  const { s, u } = out();
  const { of } = watersOf(valleyFor(s.seed));
  const { flags } = valleyFor(s.seed);
  for (let t = GRID * 4; t < GRID * (GRID - 4); t++) {
    if (of[t]! < 0 || of[t - GRID * 2]! >= 0 || of[t + GRID]! < 0 || flags[t - GRID * 2]! || s.grid[t - GRID * 2] || s.grid[t - GRID]) continue;
    put(u, ((t % GRID) + 0.5) * TILE, (Math.floor(t / GRID) - 1.5) * TILE);
    const look = { fx: 0, fy: -0.3, fz: 1 };
    go(s, 1, look);
    if (reachOf(s, u)?.do === 'fish') return { s, u, look, w: of[t]! };
  }
  throw new Error('no bank');
}

test('fishing: a click in time lands one, off the same stock; early or late does not', () => {
  const { s, u, look } = banked();
  go(s, 1, { ...look, use: true });
  assert.equal(s.general.tool, 'rod');
  const water = s.waters[s.general.line!.w]!;
  const n = water.fish;
  go(s, 5, look);
  go(s, 1, { ...look, click: true });
  assert.equal(s.general.line, null, 'too early: the line comes in');
  assert.equal(water.fish, n);
  go(s, 1, { ...look, click: true });
  while (!biting(s.general)) go(s, 1, look);
  go(s, HANDWORK.fish.bite, look);
  assert.ok(s.general.line && !biting(s.general), 'missed: it waits for the next');
  while (!biting(s.general)) go(s, 1, look);
  assert.equal(handSays(s, u), 'Click!');
  go(s, 1, { ...look, click: true });
  assert.equal(s.general.fish, 1);
  assert.equal(water.fish, n - 1);
});

test('fishing: five on the line is all; they go down at the fishing hut, as many as fit', () => {
  const { s, u, look } = banked();
  go(s, 1, { ...look, use: true });
  for (let k = 0; k < HANDWORK.fish.most; k++) {
    if (!s.general.line) go(s, 1, { ...look, click: true });
    s.general.line!.t = s.general.line!.bite;
    go(s, 1, { ...look, click: true });
  }
  assert.equal(s.general.fish, HANDWORK.fish.most);
  go(s, 1, { ...look, click: true });
  assert.equal(s.general.line, null);
  const b = hut(s, u, 'fisher');
  b.rack = HANDWORK.rack.fisher - 3;
  go(s, 1, { use: true });
  assert.equal(b.rack, HANDWORK.rack.fisher);
  assert.equal(s.general.fish, 2);
  go(s, 1, { use: true }); // set down, and up again
  assert.equal(s.catches.length, 1);
  go(s, 1, { use: true });
  assert.equal(s.general.fish, 2);
  assert.equal(s.catches.length, 0);
});

test('fishing: the fishing hut takes his fish before its own', () => {
  const s = createState(5, { territory: false });
  s.nextRaid = 1e9;
  s.veg = 400;
  s.reserve = 0;
  let at: [number, number] | null = null;
  for (let r = 4; r < 120 && !at; r++) for (let x = GRID / 2 - r; x <= GRID / 2 + r && !at; x++) for (const y of [GRID / 2 - r, GRID / 2 + r]) if (jettyTurn(s, x, y) >= 0 && !(valleyFor(s.seed).flags[y * GRID + x]!)) at = [x, y];
  const [x, y] = at!;
  clearTrees(s, x, y, 2, 2);
  const turn = jettyTurn(s, x, y);
  const b = addBuilding(s, 'fisher', x, y, true, turn);
  b.rack = 4;
  const water = waterAt(s, x, y, turn)!;
  const n = water.fish;
  for (let i = 0; i < DAY_TICKS && s.stats.made.fish === 0; i++) step(s);
  assert.equal(s.stats.made.fish, 4);
  assert.equal(b.rack, 0);
  assert.equal(water.fish, n);
});

/** At a wall going up, looking at it. */
function site(work = 90): { s: SimState; u: Unit; b: Building } {
  const { s, u } = out();
  clearTrees(s, 40, 40, 2, 2);
  const b = addBuilding(s, 'house', 40, 40, work === 0);
  b.work = work;
  put(u, 82, 79);
  return { s, u, b };
}

test('building: he works like three villagers and his last blow finishes it', () => {
  const { s, u, b } = site();
  assert.match(handSays(s, u), /Help build the hut/);
  go(s, 1, { use: true });
  assert.equal(s.general.tool, 'hammer');
  go(s, 10);
  assert.equal(b.work, 90, 'nothing without the button');
  go(s, 29, { hold: true });
  assert.equal(b.work, 90 - 29 * HANDWORK.hands);
  go(s, 1, { hold: true });
  assert.equal(b.work, 0);
  go(s, 1, { use: true });
  assert.equal(s.general.tool, null);
});

test('building: turned away he does nothing', () => {
  const { s, b } = site();
  go(s, 1, { use: true });
  go(s, 10, { hold: true, fz: -1 });
  assert.equal(b.work, 90);
});

test('mending: at the repair prices, and not on empty stores', () => {
  const { s, u, b } = site(0);
  b.hp = maxHp(b) * 0.5;
  s.wood = 500;
  s.stone = 500;
  assert.match(handSays(s, u), /Mend/);
  go(s, 1, { use: true });
  go(s, TICK_HZ * 120, { hold: true });
  assert.equal(b.hp, maxHp(b));
  assert.ok(s.stats.repairWood > 0 && s.wood === 500 - s.stats.repairWood);
  b.hp = maxHp(b) * 0.5;
  s.wood = 0;
  s.stone = 0;
  go(s, TICK_HZ * 3, { hold: true });
  assert.ok(b.hp <= maxHp(b) * 0.5);
  assert.match(handSays(s, u), /Not enough/);
});

test('the same inputs give the same town, and a save in the middle changes nothing', () => {
  const play = (save: boolean): string => {
    let { s } = laden();
    for (let i = 0; i < 400; i++) {
      if (save && i === 200) s = JSON.parse(JSON.stringify(s)) as SimState;
      go(s, 1, { mx: Math.sin(i), mz: 1, use: i % 70 === 0, click: i % 9 === 0, hold: i % 50 < 30, weapon: i % 130 === 129 ? 'bow' : null });
    }
    return hashState(s);
  };
  assert.equal(play(false), play(false));
  assert.equal(play(false), play(true));
});

// ---- 20: the hatchet and the logs.

/** Him beside a lone tree well away from the town, looking at it. */
function atTree(seed = 5): { s: SimState; u: Unit; k: number; wood: number } {
  const { s, u } = out(seed);
  const keep = s.buildings[0]!;
  let k = -1, best = Infinity;
  for (const [i, n] of s.nodes.entries()) {
    if (n.kind !== 'tree' || n.left <= 0 || n.t % GRID < 5) continue;
    const p = treePos(n), d = Math.hypot(p.x - keep.x * TILE, p.z - keep.y * TILE);
    if (d > 50 && d < best && !treeNear2(s, i)) (best = d), (k = i);
  }
  const p = treePos(s.nodes[k]!);
  put(u, p.x, p.z - 1);
  s.deer = [];
  go(s, 1);
  return { s, u, k, wood: s.nodes[k]!.left };
}
const treeNear2 = (s: SimState, i: number): boolean => {
  const p = treePos(s.nodes[i]!);
  return s.nodes.some((o, j) => j !== i && o.kind === 'tree' && o.left > 0 && Math.hypot(treePos(o).x - p.x, treePos(o).z - p.z) < 4);
};
/** Every bit of wood there is: standing, lying, on shoulders and in the stores. */
const allWood = (s: SimState): number =>
  s.nodes.reduce((n, o) => n + (o.kind === 'tree' ? o.left : 0), 0) + s.logs.reduce((n, l) => n + l.n, 0) + s.general.logs + s.wood + s.units.reduce((n, u) => n + (u.carryRes === 'wood' ? u.carry : 0), 0);
function fellIt(s: SimState): void {
  go(s, 1, { use: true });
  assert.equal(s.general.tool, 'hatchet');
  go(s, HANDWORK.blow * HANDWORK.logs.blows, { hold: true });
}

test('hatchet: E takes it out, six blows in about 5 seconds fell the tree, and its logs lie there', () => {
  const { s, u, k, wood } = atTree();
  assert.match(handSays(s, u), /hatchet/);
  const total = allWood(s);
  go(s, 1, { use: true });
  assert.match(handSays(s, u), /fell the tree/);
  let n = 0;
  while (s.nodes[k]!.left > 0 && n < 400) go(s, 1, { hold: true }), n++;
  assert.ok(n > 4 * TICK_HZ && n < 5 * TICK_HZ, `${n} ticks`);
  assert.equal(s.logs.length, 1);
  assert.equal(s.logs[0]!.n, wood);
  assert.equal(allWood(s), total);
  assert.notEqual(reachOf(s, u)?.do, 'shoulder', 'not while it falls');
  go(s, HANDWORK.logs.falls + 1);
  assert.equal(reachOf(s, u)?.do, 'shoulder');
});

test('hatchet: a click is one blow, the cuts stay in the tree, and only a tree takes them', () => {
  const { s, u, k, wood } = atTree();
  go(s, 1, { use: true });
  for (let i = 0; i < HANDWORK.logs.blows - 1; i++) go(s, 1, { click: true }), go(s, HANDWORK.blow + 5);
  assert.equal(s.general.cuts, HANDWORK.logs.blows - 1);
  assert.equal(s.nodes[k]!.left, wood);
  go(s, 1, { click: true }), go(s, HANDWORK.blow);
  assert.equal(s.nodes[k]!.left, 0);
  // Nothing in front of him: no blow.
  s.logs = [];
  go(s, 60, { hold: true });
  assert.equal(s.general.blow, -1);
  assert.match(handSays(s, u), /Put the hatchet away/);
  go(s, 1, { use: true });
  assert.equal(s.general.tool, null);
});

/** With the whole tree on his shoulder. */
function logged(): ReturnType<typeof atTree> {
  const o = atTree();
  fellIt(o.s);
  go(o.s, HANDWORK.logs.falls + 1);
  go(o.s, 1, { use: true });
  assert.equal(o.s.general.logs, o.wood);
  assert.equal(o.s.general.tool, null);
  assert.equal(o.s.logs.length, 0);
  return o;
}

test('logs: slow and unarmed under them; a weapon key, leaving him or his fall drops them; they never spoil', () => {
  for (const how of ['key', 'leave', 'fall']) {
    const { s, u, wood } = logged();
    const [x, z] = [u.x, u.z];
    go(s, 15, { mz: -1, sprint: true, hold: true });
    assert.ok(Math.abs(Math.hypot(u.x - x, u.z - z) - HANDWORK.logs.pace / 2) < 0.1);
    assert.ok(s.general.swing < 0);
    if (how === 'key') go(s, 1, { weapon: 'sword' });
    else if (how === 'leave') step(s, [{ t: 'general', on: false }]);
    else (u.hp = 0), step(s);
    assert.equal(s.general.logs, 0, how);
    assert.equal(s.logs[0]!.n, wood, how);
    if (how !== 'key') continue;
    s.tick += 3 * DAY_TICKS;
    go(s, 1);
    assert.equal(s.logs[0]!.n, wood);
    go(s, 1, { use: true });
    assert.equal(s.general.logs, wood, 'and up again');
  }
});

test('logs: put down at a storehouse, a woodcutter or the keep, once; full stores leave the rest on his shoulder', () => {
  for (const kind of ['storehouse', 'woodcutter'] as const) {
    const { s, u, wood } = logged();
    clearTrees(s, 40, 40, 2, 2);
    s.wood = 0;
    const b = addBuilding(s, kind, 40, 40, true);
    put(u, b.x * TILE - 1, b.y * TILE + 1);
    const total = allWood(s);
    assert.equal(reachOf(s, u)?.do, 'store');
    go(s, 1, { use: true });
    assert.equal(s.wood, wood);
    assert.equal(s.general.logs, 0);
    assert.equal(allWood(s), total);
  }
  const { s, u, wood } = logged();
  const keep = s.buildings[0]!;
  put(u, keep.x * TILE - 1, keep.y * TILE + 1);
  s.wood = capacity(s, 'wood') - 3;
  go(s, 1, { use: true });
  assert.equal(s.general.logs, wood - 3);
  assert.match(handSays(s, u), /stores are full of wood/);
});

test('logs: a woodcutter fetches what lies near his hut, before any tree, and none of it twice', () => {
  const s = createState(5, { territory: false });
  s.nextRaid = 1e9;
  s.wood = 0;
  const keep = s.buildings[0]!;
  const [x, y] = [keep.x + 8, keep.y + 6];
  clearTrees(s, x, y, 2, 2);
  const b = addBuilding(s, 'woodcutter', x, y, true);
  layLogs(s, (x + 6) * TILE, (y + 6) * TILE, 14);
  layLogs(s, (x + HANDWORK.logs.fetch + 8) * TILE, y * TILE, 9); // too far out
  const trees = s.nodes.reduce((n, o) => n + (o.kind === 'tree' ? o.left : 0), 0);
  let went = 0;
  for (let i = 0; i < 90 * TICK_HZ && s.logs.length > 1; i++) {
    step(s);
    went = Math.max(went, s.units.filter((u) => u.task === 'toLogs').length);
  }
  assert.ok(b.workers.length > 0);
  assert.equal(s.logs.length, 1, 'only the far ones still lie there');
  assert.equal(s.logs[0]!.n, 9);
  assert.ok(went > 0 && went <= 2, `${went} men for 14 wood`);
  for (let i = 0; i < 2 && !s.units.some((u) => u.node >= 0); i++) go(s, 1);
  const cut = trees - s.nodes.reduce((n, o) => n + (o.kind === 'tree' ? o.left : 0), 0);
  assert.equal(s.wood + s.units.reduce((n, u) => n + (u.carryRes === 'wood' ? u.carry : 0), 0), 14 + cut);
});

test('logs: a building put on them moves them beside it', () => {
  const { s, u } = logged();
  go(s, 1, { use: true });
  const l = s.logs[0]!;
  const [tx, ty] = [Math.floor(l.x / TILE), Math.floor(l.z / TILE)];
  put(u, 60, 60);
  addBuilding(s, 'storehouse', tx, ty, true);
  go(s, 1);
  assert.equal(s.grid[Math.floor(l.z / TILE) * GRID + Math.floor(l.x / TILE)], 0);
});

test('hatchet: the same inputs give the same state, through a save half-way', () => {
  const run = (save: boolean): string => {
    let { s } = atTree();
    go(s, 1, { use: true });
    go(s, 70, { hold: true });
    if (save) s = JSON.parse(JSON.stringify(s)) as SimState;
    go(s, 90, { hold: true });
    go(s, 30);
    go(s, 1, { use: true });
    go(s, 40, { mx: 1 });
    assert.ok(s.general.logs > 0);
    return hashState(s);
  };
  assert.equal(run(false), run(true));
});
