import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BOW, BUILDINGS, FIELD, GENERAL, GRID, MELEE, PATH_REFRESH_TICKS, RAIDER_MELEE, SIM_VERSION, TICK_HZ, WEAR, raidPlan } from '../src/sim/config.ts';
import { GEN_IDLE, generalUnit } from '../src/sim/general.ts';
import { isNight, tickAt } from '../src/sim/clock.ts';
import { hashState } from '../src/sim/hash.ts';
import { buildFlow, covers, distAt, nextAt, leaveField, NEIGHBOURS, raiderField, holdsTo, ramField, UNREACHABLE } from '../src/sim/field.ts';
import { buildingAt, keepOf, tileIndex } from '../src/sim/grid.ts';
import { migrate, OLDEST, OldSaveError } from '../src/sim/migrate.ts';
import { PROBLEM_SAY } from '../src/sim/build.ts';
import { step } from '../src/sim/sim.ts';
import { isRoad } from '../src/sim/roads.ts';
import { roadPlan } from '../src/sim/roadWay.ts';
import { villagerField } from '../src/sim/field.ts';
import { addRaider, createState, freshGeneral } from '../src/sim/state.ts';
import { clearTrees } from '../src/sim/nodes.ts';
import { finishAll, isDawn } from '../src/sim/economy.ts';
import { maxHp } from '../src/sim/walls.ts';
import { INNER_RING, OUTER_RING, siegeTown, testTown } from '../src/sim/town.ts';
import type { Building, Command, GeneralInput, SimState, Unit } from '../src/sim/types.ts';
import { OLD_OFFSET } from '../src/sim/raids.ts';
import { addDeposit, clearDeposits } from '../src/sim/nodes.ts';

// M6: tests of the old rules run with territory off (build anywhere, no camps); O moves an
// old 64-tile layout into the middle of the 128-tile valley.
const O = OLD_OFFSET;
const MID = GRID / 2;
const plain = (seed: number): SimState => {
  const s = createState(seed, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  return s;
};

function run(s: SimState, ticks: number): SimState {
  for (let i = 0; i < ticks; i++) step(s);
  return s;
}

// Adapted from OnlineDefuse (Saltline) test/sim.test.js (2026-12-13): scans .ts, recursively.
test('the sim is pure: no DOM, no timers, no Math.random, no Date, no three', () => {
  const dir = new URL('../src/sim/', import.meta.url);
  const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.ts'));
  assert.ok(files.length >= 10, `found only ${files.length} sim files`);
  for (const f of files) {
    const src = readFileSync(new URL(f.replace(/\\/g, '/'), dir), 'utf8');
    for (const banned of ['Math.random', 'Date.now', 'new Date', 'performance.', 'window.', 'document.', 'setTimeout', 'setInterval', 'requestAnimationFrame', "from 'three'", 'localStorage']) {
      assert.ok(!src.includes(banned), `${f} uses ${banned}`);
    }
  }
});

test('a new town: version, keep in the middle, villagers, plain JSON', () => {
  const s = createState(1);
  assert.equal(s.version, SIM_VERSION);
  const keep = keepOf(s)!;
  assert.ok(keep);
  assert.equal(buildingAt(s, GRID / 2, GRID / 2)?.id, keep.id);
  assert.equal(s.units.filter((u) => u.kind === 'villager').length, 4);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

test('determinism: the same seed gives the same hash twice; different seeds differ', () => {
  const play = (seed: number): string => {
    const s = testTown(seed);
    run(s, 60);
    step(s, [{ t: 'raid', size: 15 }]);
    run(s, 40 * TICK_HZ);
    return hashState(s);
  };
  assert.equal(play(7), play(7));
  const hashes = new Set([1, 2, 3, 4, 5].map(play));
  assert.equal(hashes.size, 5);
});

test('save round-trip: a JSON copy steps to the same hash (mid-raid)', () => {
  const a = testTown(3);
  run(a, 30);
  step(a, [{ t: 'raid', size: 10 }]);
  run(a, 20 * TICK_HZ);
  const b = JSON.parse(JSON.stringify(a)) as SimState;
  run(a, 30 * TICK_HZ);
  run(b, 30 * TICK_HZ);
  assert.equal(hashState(a), hashState(b));
});

test('saves: one from before the valley (version < 8) or from an older version of the game (8c: 8 to 24) is refused cleanly; a current one loads as it was', () => {
  const a = testTown(3);
  run(a, 30);
  const old = { ...JSON.parse(JSON.stringify(a)), version: 7 };
  assert.throws(() => migrate(old), (e: unknown) => e instanceof OldSaveError && /before the big valley/.test((e as Error).message));
  for (let version = 8; version < OLDEST; version++) assert.throws(() => migrate({ ...old, version }), (e: unknown) => e instanceof OldSaveError && /older version/.test((e as Error).message), `version ${version}`);
  assert.throws(() => migrate({ version: SIM_VERSION + 1 }), /newer version/);
  const b = migrate(JSON.parse(JSON.stringify(a)));
  assert.equal(b.version, SIM_VERSION);
  assert.equal(hashState(b), hashState(a));
});

test('building: no overlaps, costs paid, not enough wood refused', () => {
  const s = plain(1);
  clearTrees(s, 0, 0, GRID, GRID); // no tree wood coming back from the clearing (M5)
  const wood = s.wood;
  step(s, [{ t: 'build', kind: 'house', x: 10, y: 10 }]);
  assert.equal(buildingAt(s, 11, 11)?.kind, 'house');
  assert.equal(s.wood, wood - BUILDINGS.house.wood);
  const n = s.buildings.length;
  step(s, [{ t: 'build', kind: 'woodcutter', x: 11, y: 11 }]);
  assert.equal(s.buildings.length, n, 'overlapping building placed');
  assert.equal(s.events.at(-1)?.type, 'denied');
  s.wood = 1;
  step(s, [{ t: 'build', kind: 'house', x: 20, y: 10 }]);
  assert.equal(buildingAt(s, 20, 10), null);
  step(s, [{ t: 'build', kind: 'house', x: GRID - 1, y: 5 }]);
  assert.equal(buildingAt(s, GRID - 1, 5), null, 'placed half outside the valley');
});

test('a dragged wall fills the line, skips taken tiles and stops when wood runs out', () => {
  const s = plain(1);
  step(s, [{ t: 'build', kind: 'house', x: 14, y: 4 }]);
  s.wood = 1000;
  step(s, [{ t: 'wall', x0: 10, y0: 5, x1: 20, y1: 5 }]);
  const walls = s.buildings.filter((b) => b.kind === 'wall');
  assert.equal(walls.length, 9, '11 tiles minus 2 under the house');
  s.wood = BUILDINGS.wall.wood * 3;
  step(s, [{ t: 'wall', x0: 10, y0: 8, x1: 20, y1: 8 }]);
  assert.equal(s.buildings.filter((b) => b.kind === 'wall').length, 12);
  // Diagonal walls are sealed: no corner cutting between diagonal segments.
  s.wood = 1000;
  step(s, [{ t: 'wall', x0: 30, y0: 10, x1: 35, y1: 15 }]);
  assert.equal(buildingAt(s, 33, 13)?.kind, 'wall');
});

test('a gate replaces a wall segment; demolish refunds half', () => {
  const s = plain(1);
  step(s, [{ t: 'wall', x0: 5, y0: 5, x1: 9, y1: 5 }]);
  step(s, [{ t: 'build', kind: 'gate', x: 7, y: 5 }]);
  assert.equal(buildingAt(s, 7, 5)?.kind, 'gate');
  finishAll(s); // M5: an unfinished site comes back in full
  const wood = s.wood;
  step(s, [{ t: 'demolish', x: 7, y: 5 }]);
  assert.equal(buildingAt(s, 7, 5), null);
  assert.equal(s.wood, wood + Math.floor(BUILDINGS.gate.wood / 2));
  step(s, [{ t: 'demolish', x: GRID / 2, y: GRID / 2 }]);
  assert.ok(keepOf(s), 'the keep was demolished');
});

test('villagers build, then carry wood and stone to the keep', () => {
  // Seed 2 has woods east of the keep and a stone patch to the south (see the M5 tests).
  const s = plain(2);
  s.nextRaid = 1e9;
  // M6: stone laid beside the keep; the woodcutter where the most trees are in its reach.
  addDeposit(s, 'stone', MID + 4, MID + 7);
  let best = [0, 0, -1];
  // 6c: the land's woods start about 30 tiles out: the nearest spot with plenty in reach.
  best[2] = -Infinity;
  for (let y = MID - 50; y <= MID + 50; y += 2) for (let x = MID - 50; x <= MID + 50; x += 2) {
    if (Math.abs(x - MID) < 4 && Math.abs(y - MID) < 4) continue;
    const n = s.nodes.filter((k) => k.kind === 'tree' && k.left > 0 && Math.abs((k.t % GRID) - x) + Math.abs(Math.floor(k.t / GRID) - y) <= 8).length;
    const near = Math.min(n, 6) * 100 - Math.abs(x - MID) - Math.abs(y - MID); // the nearest spot with 6+ trees in reach
    if (near > best[2]!) best = [x, y, near];
  }
  step(s, [{ t: 'build', kind: 'woodcutter', x: best[0]!, y: best[1]! }, { t: 'build', kind: 'quarry', x: MID + 3, y: MID + 5 }, { t: 'reserve', n: 0 }]);
  assert.equal(s.buildings.length, 3);
  const wood = s.wood;
  const stone = s.stone;
  run(s, 180 * TICK_HZ); // 6c: 90 → 180 s: the nearest woods stand 30+ tiles from the keep now
  assert.ok(s.buildings.every((b) => b.work === 0), 'sites not built');
  assert.ok(s.wood >= wood + 10, `wood ${wood} -> ${s.wood}`);
  assert.ok(s.stone >= stone + 8, `stone ${stone} -> ${s.stone}`);
});

test('houses add villagers (once built)', () => {
  const s = createState(2);
  step(s, [{ t: 'road', x0: MID - 6, y0: MID - 4, x1: MID - 1, y1: MID - 4 }, { t: 'build', kind: 'house', x: MID - 6, y: MID - 6 }]);
  run(s, 12 * TICK_HZ);
  assert.equal(s.units.filter((u) => u.kind === 'villager').length, 4, 'a site houses nobody');
  run(s, 40 * TICK_HZ);
  assert.equal(s.units.filter((u) => u.kind === 'villager').length, 6);
  assert.ok(s.units.some((u) => u.home === s.buildings.find((b) => b.kind === 'house')!.id), 'nobody lives in the new house');
});

test('flow fields (6c): a field searched only as far as a walker needs matches the full one wherever it covers', () => {
  const w = 160;
  const n = w * w;
  const cost = new Float64Array(n);
  const solid = new Uint8Array(n);
  let r = 12345;
  const rnd = (): number => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let t = 0; t < n; t++) {
    const blocked = rnd() < 0.12;
    cost[t] = blocked ? -1 : 10 * (1 + Math.floor(rnd() * 3)) + (rnd() < 0.03 ? 400 : 0);
    solid[t] = blocked || cost[t]! > 100 ? 1 : 0;
  }
  const goals = [80 * w + 80, 80 * w + 81];
  const full = buildFlow(w, goals, cost, solid);
  assert.equal(full.limit, Infinity);
  let checked = 0;
  for (const from of [90 * w + 95, 40 * w + 30, 150 * w + 5, 81 * w + 79, 5 * w + 150]) {
    const f = buildFlow(w, goals, cost, solid, from);
    if (full.dist[from]! < UNREACHABLE) assert.ok(covers(f, from), `field covers its walker at ${from}`);
    for (let t = 0; t < n; t++) {
      if (!covers(f, t)) continue;
      checked++;
      assert.equal(nextAt(f, t), full.next[t], `next at ${t} (walker ${from})`);
      assert.equal(distAt(f, t), full.dist[t], `dist at ${t}`);
      const tx = t % w;
      const ty = (t - tx) / w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = tx + dx;
        const y = ty + dy;
        if (x < 0 || y < 0 || x >= w || y >= w || cost[y * w + x]! < 0) continue;
        // The neighbours a walker reads (pickAtWall): no cutting past a solid corner.
        if (dx !== 0 && dy !== 0 && (solid[y * w + tx] || solid[ty * w + x])) continue;
        assert.equal(distAt(f, y * w + x), full.dist[y * w + x], `neighbour dist by ${t}`);
      }
    }
  }
  const near = buildFlow(w, goals, cost, solid, 85 * w + 85);
  assert.ok(near.limit < Infinity, 'a walker by the goal needs only part of the grid');
  assert.ok(checked > 1000);
});

test('flow fields (9l): the quick search gives what the plain definition does: shortest ways, ties to the first neighbour', () => {
  const w = 40;
  const n = w * w;
  let r = 777;
  const rnd = (): number => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let round = 0; round < 4; round++) {
    const cost = Float64Array.from({ length: n }, () => (rnd() < 0.15 ? -1 : [2.5, 3, 10, 10, 10, 370][Math.floor(rnd() * 6)]!));
    const solid = Uint8Array.from(cost, (c) => (c < 0 || c > 100 ? 1 : 0));
    const cut = round % 2 ? new Uint8Array(n) : null;
    const at = (t: number, k: number): number => {
      const [dx, dy] = NEIGHBOURS[k]!, x = (t % w) + dx, y = Math.floor(t / w) + dy;
      if (x < 0 || y < 0 || x >= w || y >= w) return -1;
      return dx && dy && (solid[y * w + (t % w)] || solid[Math.floor(t / w) * w + x]) ? -1 : y * w + x;
    };
    // Fences, the same from both sides.
    if (cut) for (let i = 0; i < 300; i++) {
      const t = Math.floor(rnd() * n), k = Math.floor(rnd() * 8), [dx, dy] = NEIGHBOURS[k]!, x = (t % w) + dx, y = Math.floor(t / w) + dy;
      if (x < 0 || y < 0 || x >= w || y >= w) continue;
      cut[t]! |= 1 << k;
      cut[y * w + x]! |= 1 << NEIGHBOURS.findIndex((o) => o[0] === -dx && o[1] === -dy);
    }
    const goal = 20 * w + 20;
    cost[goal] = 10;
    solid[goal] = 0;
    const via = (t: number, k: number, dist: Float64Array): number => {
      const nb = at(t, k);
      return nb < 0 || cost[nb]! < 0 || dist[nb]! >= UNREACHABLE ? UNREACHABLE : dist[nb]! + cost[nb]! * (NEIGHBOURS[k]![2] / 10) + (cut && (cut[t]! >> k) & 1 ? FIELD.fence : 0);
    };
    const dist = new Float64Array(n).fill(UNREACHABLE);
    dist[goal] = 0;
    for (let more = true; more; ) {
      more = false;
      for (let t = 0; t < n; t++) for (let k = 0; k < 8; k++) if (via(t, k, dist) < dist[t]!) (dist[t] = via(t, k, dist)), (more = true);
    }
    const f = buildFlow(w, [goal], cost, solid, -1, 0, cut);
    for (let t = 0; t < n; t++) {
      assert.equal(distAt(f, t), dist[t], `round ${round}: how far tile ${t} is`);
      let best = -1, bd = UNREACHABLE;
      for (let k = 0; k < 8; k++) if (via(t, k, dist) < bd) (bd = via(t, k, dist)), (best = at(t, k));
      assert.equal(nextAt(f, t), t === goal ? -1 : best, `round ${round}: the way on from tile ${t}`);
    }
  }
});

test('13: a field kept over a change of ground reads the same as one searched again', () => {
  const w = 60;
  const n = w * w;
  let r = 4242;
  const rnd = (): number => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  let kept = 0, cutBack = 0;
  for (let round = 0; round < 400; round++) {
    const cost = Float64Array.from({ length: n }, () => (rnd() < 0.15 ? -1 : rnd() < 0.1 ? 6 : 10));
    const solid = Uint8Array.from(cost, (c) => (c < 0 ? 1 : 0));
    const cut = round % 2 ? new Uint8Array(n) : null;
    const goal = 30 * w + 30;
    // The goal's own tile is blocked, and open only while the field is searched, as a building's are.
    const search = (from: number): ReturnType<typeof buildFlow> => {
      const c = cost.slice(), q = solid.slice();
      c[goal] = 10;
      q[goal] = 0;
      return buildFlow(w, [goal], c, q, from, 0, cut);
    };
    cost[goal] = -1;
    solid[goal] = 1;
    const f = search(round % 4 < 2 ? 30 * w + 38 : -1);
    const touched = new Set<number>();
    const mark = (t: number): void => {
      const x = t % w, y = (t - x) / w;
      for (let j = Math.max(0, y - 1); j <= Math.min(w - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) touched.add(j * w + i);
    };
    for (let i = 0; i < 1 + (round % 3); i++) {
      const x = 20 + Math.floor(rnd() * 20), y = 20 + Math.floor(rnd() * 20), t = y * w + x;
      if (t === goal) continue;
      const what = rnd();
      if (cut && what < 0.3) {
        const k = Math.floor(rnd() * 8), [dx, dy] = NEIGHBOURS[k]!, u = (y + dy) * w + x + dx;
        cut[t]! |= 1 << k;
        cut[u]! |= 1 << NEIGHBOURS.findIndex((o) => o[0] === -dx && o[1] === -dy);
        mark(u);
      } else {
        cost[t] = what < 0.6 ? (cost[t]! < 0 ? 10 : -1) : 6;
        solid[t] = cost[t]! < 0 ? 1 : 0;
      }
      mark(t);
    }
    const fresh = search(-1);
    const to = holdsTo(f, cost, solid, cut, touched, () => 10);
    let same = true;
    for (let t = 0; t < n; t++) {
      const was = distAt(f, t), is = distAt(fresh, t), ok = was === is && nextAt(f, t) === nextAt(fresh, t);
      if (!ok && Math.min(was, is) <= f.limit) same = false;
      if (Math.min(was, is) <= to) assert.ok(ok, `round ${round}: tile ${t}, ${was} then ${is}, said to hold to ${to}`);
    }
    assert.equal(to === f.limit, same, `round ${round}`);
    if (same) kept++;
    else if (to > 20) cutBack++;
  }
  assert.ok(kept > 20 && cutBack > 100, `${kept} kept whole, ${cutBack} in part`);
});

test('9l: a scratched wall has the way in searched again, but not the way home', () => {
  const s = testTown(3), home = leaveField(s, 0), way = raiderField(s);
  s.buildings.find((b) => b.kind === 'wall')!.pathHp -= 50;
  s.pathRev++;
  assert.notEqual(raiderField(s), way);
  assert.equal(leaveField(s, 0), home);
  s.gridRev++;
  assert.notEqual(leaveField(s, 0), home, 'a building came or went');
});

test('villagers walk out through a gate, not through walls', () => {
  const s = testTown(4);
  run(s, 90 * TICK_HZ);
  const walls = s.buildings.filter((b) => b.kind === 'wall');
  for (const u of s.units) {
    for (const w of walls) {
      const inside = u.x > w.x * 2 + 0.2 && u.x < w.x * 2 + 1.8 && u.z > w.y * 2 + 0.2 && u.z < w.y * 2 + 1.8;
      assert.ok(!inside, `villager ${u.id} inside wall ${w.id}`);
    }
  }
});

test('the schedule brings a day raid, then a night raid', () => {
  const s = createState(5);
  const p0 = raidPlan(0);
  const p1 = raidPlan(1);
  run(s, tickAt(p0.day, p0.hour) + 1);
  assert.equal(s.raids.length, 1);
  assert.equal(s.raids[0]!.night, false);
  // Keep the first band from wandering into the keep while we wait.
  for (const u of s.units) if (u.kind === 'raider') u.hp = 0;
  run(s, tickAt(p1.day, p1.hour) - s.tick + 1);
  assert.equal(s.raids.length, 2);
  assert.equal(s.raids[1]!.night, true);
  assert.ok(isNight(s.raids[1]!.due));
  assert.equal(s.raids[0]!.done, true);
});

test('raiders break a wall in their way, and towers shoot them', () => {
  const s = testTown(6);
  run(s, 30);
  step(s, [{ t: 'raid', size: 8, edge: 0 }]);
  const wallHp = () => s.buildings.filter((b) => b.kind === 'wall').reduce((a, b) => a + b.hp, 0);
  const before = wallHp();
  run(s, 60 * TICK_HZ);
  assert.ok(wallHp() < before, 'no wall damage');
  assert.ok(s.stats.raidersKilled > 0, 'no raider killed');
});

test('an undefended keep falls and the game is lost', () => {
  const s = createState(8, { territory: false });
  step(s, [{ t: 'raid', size: 30, edge: 1 }]);
  run(s, 200 * TICK_HZ);
  assert.equal(s.outcome, 'lost');
  const t = s.tick;
  step(s);
  assert.equal(s.tick, t, 'a lost town stops');
});

test('a player-driven unit moves only by its input commands (the general rule)', () => {
  const s = createState(9);
  const u = addRaider(s, 10, 10, 30, -1);
  u.ctrl = 'player';
  step(s);
  assert.equal(u.x, 10);
  for (let i = 0; i < TICK_HZ; i++) step(s, [{ t: 'unit', id: u.id, input: { mx: 1, mz: 0, attack: -1 } }]);
  assert.ok(Math.abs(u.x - 11.7) < 1e-9, `x ${u.x}`);
  assert.equal(u.z, 10);
});

// ---- M2: siege pathing ----

interface Lost { kind: Building['kind']; x: number; y: number }

/** Sends a band (and rams) from `edge` and runs until the keep is first hit (or `sec`). Returns what fell, in order. */
function siege(s: SimState, size: number, edge: number, rams = 0, sec = 120): { lost: Lost[]; keepHit: boolean; hit: Set<number> } {
  const all = new Map(s.buildings.map((b) => [b.id, b]));
  const hp0 = new Map(s.buildings.map((b) => [b.id, b.hp]));
  const keep = keepOf(s)!;
  step(s, [{ t: 'raid', size, edge, rams }]);
  const lost: Lost[] = [];
  let ids = new Set(s.buildings.map((b) => b.id));
  for (let i = 0; i < sec * TICK_HZ && keep.hp === BUILDINGS.keep.hp; i++) {
    const dawn = isDawn(s.tick);
    step(s);
    // 7p: these count what the attackers did, so the morning's wear is given back.
    if (dawn) for (const b of s.buildings) if (b.kind !== 'lamp') b.hp += maxHp(b) * WEAR.perDay;
    if (s.buildings.length !== ids.size) {
      const now = new Set(s.buildings.map((b) => b.id));
      for (const id of ids) if (!now.has(id)) lost.push({ kind: all.get(id)!.kind, x: all.get(id)!.x, y: all.get(id)!.y });
      ids = now;
    }
  }
  const hit = new Set<number>();
  for (const [id, hp] of hp0) if (all.get(id)!.hp < hp) hit.add(id);
  return { lost, keepHit: keep.hp < BUILDINGS.keep.hp, hit };
}

const onRing = (l: Lost, r: { min: number; max: number }): boolean => (l.x === r.min || l.x === r.max || l.y === r.min || l.y === r.max) && l.x >= r.min && l.x <= r.max && l.y >= r.min && l.y <= r.max;

test('flow field: from every open tile outside a closed ring, the directions lead to the keep', () => {
  const s = siegeTown('closed', 1);
  const f = raiderField(s)!;
  const keep = keepOf(s)!;
  const goal = new Set([0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => tileIndex(keep.x + x, keep.y + y))));
  for (const start of [tileIndex(0, 0), tileIndex(63, 5), tileIndex(10, 63), tileIndex(63, 63)]) {
    let t = start;
    for (let i = 0; i < 400 && !goal.has(t); i++) t = f.next[t]!;
    assert.ok(goal.has(t), `no way from tile ${start}`);
  }
});

test('gap layout: the band walks through the gap and breaks nothing', () => {
  for (const edge of [0, 3]) {
    const r = siege(siegeTown('gap', 2), 20, edge);
    assert.ok(r.keepHit, 'never reached the keep');
    assert.deepEqual(r.lost, []);
  }
});

test('closed ring: the band breaks a wall on its own side, not the stronger gate', () => {
  for (const edge of [0, 1, 2, 3]) {
    const r = siege(siegeTown('closed', 3), 30, edge);
    assert.ok(r.keepHit, `edge ${edge}: never reached the keep`);
    const first = r.lost[0]!;
    assert.equal(first.kind, 'wall');
    const o = OUTER_RING.closed;
    const facing = edge === 0 ? first.y === o.min : edge === 1 ? first.x === o.max : edge === 2 ? first.y === o.max : first.x === o.min;
    assert.ok(facing, `edge ${edge}: breached at ${first.x},${first.y}`);
  }
});

test('double ring: the band breaks the outer ring, then the inner one', () => {
  const r = siege(siegeTown('double', 4), 30, 2);
  assert.ok(r.keepHit);
  const outer = r.lost.findIndex((l) => onRing(l, OUTER_RING.double));
  const inner = r.lost.findIndex((l) => onRing(l, INNER_RING));
  assert.ok(outer >= 0 && inner > outer, JSON.stringify(r.lost));
});

test('a damaged segment draws the band (weak spot), even round the side', () => {
  const s = siegeTown('closed', 5);
  const weak = s.buildings.find((b) => b.x === 39 + O && b.y === 32 + O)!;
  weak.hp = 40;
  const r = siege(s, 20, 0);
  assert.deepEqual(r.lost[0], { kind: 'wall', x: 39 + O, y: 32 + O });
});

test('crowding: a band spreads along the wall instead of stacking on one segment', () => {
  const s = siegeTown('closed', 6);
  const r = siege(s, 40, 0);
  const segs = [...r.hit].filter((id) => s.buildings.find((b) => b.id === id)?.kind !== 'keep').length;
  assert.ok(segs >= 3, `only ${segs} segments hit`);
  // Nobody stands inside a building's tile.
  for (const u of s.units) {
    if (u.kind === 'villager') continue;
    const id = s.grid[tileIndex(Math.floor(u.x / 2), Math.floor(u.z / 2))]!;
    assert.equal(id, 0, `attacker ${u.id} inside building ${id}`);
  }
});

test('the test ram only ever hits gates, and goes round to find one', () => {
  const s = siegeTown('closed', 7);
  const before = new Map(s.buildings.map((b) => [b.id, b.hp]));
  const gate = s.buildings.find((b) => b.kind === 'gate')!;
  siege(s, 0, 0, 1, 400);
  assert.equal(s.buildings.some((b) => b.id === gate.id), false, 'gate still standing');
  for (const b of s.buildings) assert.equal(b.hp, before.get(b.id), `${b.kind} at ${b.x},${b.y} damaged`);
  // With no gate in the ring, a ram has no way in at all.
  const s2 = siegeTown('closed', 7);
  step(s2, [{ t: 'demolish', x: gate.x, y: gate.y }, { t: 'wall', x0: gate.x, y0: gate.y, x1: gate.x, y1: gate.y }]);
  const f = ramField(s2)!;
  assert.ok(f.dist[tileIndex(0, 0)]! >= 1e9);
});

test('path costs: damage shows up at the next 0.5 s refresh; a breach rebuilds at once', () => {
  const s = siegeTown('closed', 8);
  while (s.tick % PATH_REFRESH_TICKS !== 1) step(s);
  const wall = s.buildings.find((b) => b.kind === 'wall' && b.x === 30 + O && b.y === 23 + O)!;
  const t = tileIndex(wall.x, wall.y);
  const full = raiderField(s)!.cost[t]!;
  wall.hp = 100;
  step(s);
  assert.equal(raiderField(s)!.cost[t], full, 'damage re-costed before the refresh');
  while (s.tick % PATH_REFRESH_TICKS !== 0) step(s);
  step(s);
  assert.ok(raiderField(s)!.cost[t]! < full, 'damage never re-costed');
  step(s, [{ t: 'demolish', x: wall.x, y: wall.y }]);
  assert.equal(raiderField(s)!.cost[t], 10, 'breach not rebuilt at once');
});


// ---- Roads (M3c round 2) ----

test('roads: free, shortest way round buildings; demolish takes them up and nothing goes on top', () => {
  const s = createState(3);
  const keep = keepOf(s)!;
  const wood = s.wood;
  // 17: a road across the keep goes round it.
  step(s, [{ t: 'road', x0: keep.x - 5, y0: keep.y + 1, x1: keep.x + 8, y1: keep.y + 1 }]);
  assert.equal(s.wood, wood, 'roads are free');
  assert.equal(s.roads.length, 14 + 2 * 2);
  assert.deepEqual([...s.roads].sort((a, b) => a - b), s.roads, 'kept sorted');
  assert.ok(!s.roads.includes(tileIndex(keep.x + 1, keep.y + 1)));
  assert.equal(roadPlan(s, keep.x - 5, keep.y + 1, keep.x + 8, keep.y + 1).length, 0, 'no double tiles');
  // Demolish on a bare road tile takes it up.
  step(s, [{ t: 'demolish', x: keep.x - 5, y: keep.y + 1 }]);
  assert.ok(!isRoad(s, tileIndex(keep.x - 5, keep.y + 1)));
  // 17: a house can't stand on the road.
  const before = s.roads.length;
  const on = s.roads.map((t) => [t % GRID, Math.floor(t / GRID)] as const).find(([x, y]) => x < keep.x - 2 && y > keep.y - 9)!;
  step(s, [{ t: 'build', kind: 'house', x: on[0], y: on[1] }]);
  assert.equal(s.roads.length, before);
  assert.ok(!s.buildings.some((b) => b.kind === 'house'));
  assert.ok(s.events.some((e) => e.msg === PROBLEM_SAY.onRoad));
  assert.equal(JSON.parse(JSON.stringify(s)).roads.length, s.roads.length, 'plain JSON');
});

test('roads: villagers walk 1.4x faster on them and their paths prefer them; raiders ignore them', () => {
  // Paths: a road makes the walk to the keep cheaper from far along it.
  const s = createState(4, { territory: false }); // 6c: across the whole grid, so no river or mountains in the way
  const keep = keepOf(s)!;
  const plain = villagerField(s, keep).dist.slice();
  const ty = keep.y + 6;
  step(s, [{ t: 'road', x0: 2, y0: ty, x1: GRID - 3, y1: ty }]);
  const far = tileIndex(4, ty);
  assert.ok(villagerField(s, keep).dist[far]! < plain[far]!, 'the road made the walk cheaper');
  // From off to one side, the path steps onto the road, follows it, and leaves it near the keep.
  const field = villagerField(s, keep);
  let t = tileIndex(4, ty - 2), onRoad = 0, steps = 0;
  while (field.next[t]! >= 0 && steps < 500) {
    if (isRoad(s, t)) onRoad++;
    t = field.next[t]!;
    steps++;
  }
  assert.ok(onRoad > steps / 2, `most of the walk is on the road (${onRoad} of ${steps})`);
  // Speed: the same input, off and on a road.
  const a = createState(5);
  const b = createState(5);
  const ua = a.units.find((u) => u.kind === 'villager')!;
  const ub = b.units.find((u) => u.kind === 'villager')!;
  const tile = (m: number): number => Math.floor(m / 2);
  step(b, [{ t: 'road', x0: tile(ub.x) - 3, y0: tile(ub.z), x1: tile(ub.x) + 3, y1: tile(ub.z) }]);
  ua.ctrl = ub.ctrl = 'player';
  const xa = ua.x;
  const xb = ub.x;
  step(a, [{ t: 'unit', id: ua.id, input: { mx: 1, mz: 0, attack: -1 } }]);
  step(b, [{ t: 'unit', id: ub.id, input: { mx: 1, mz: 0, attack: -1 } }]);
  assert.ok(Math.abs((ub.x - xb) / (ua.x - xa) - 1.4) < 1e-9, `on-road step ${ub.x - xb} vs ${ua.x - xa}`);
  // A raid on a town with roads goes exactly as it does without them.
  const plainTown = testTown(6);
  const roadTown = testTown(6);
  step(roadTown, [{ t: 'road', x0: 2, y0: 2, x1: 2, y1: GRID - 3 }]);
  step(plainTown, []); // 7c: the same tick count (gates open and shut on a 15-tick beat)
  step(plainTown, [{ t: 'raid', size: 10, edge: 3 }]);
  step(roadTown, [{ t: 'raid', size: 10, edge: 3 }]);
  run(plainTown, 60 * TICK_HZ);
  run(roadTown, 60 * TICK_HZ);
  assert.deepEqual(roadTown.buildings.map((q) => q.hp), plainTown.buildings.map((q) => q.hp));
  assert.deepEqual(roadTown.stats, plainTown.stats);
});

// ---- M4: the general ----

const gin = (p: Partial<GeneralInput> = {}): Command => ({ t: 'gen', input: { ...GEN_IDLE, fx: 0, fz: 1, ...p } });

/** A town with the general out and driven, standing at (x, z) facing south (+z). */
function withGeneral(seed: number, x = 40, z = 40): { s: SimState; g: Unit } {
  const s = createState(seed, { territory: false });
  step(s, [{ t: 'general', on: true }, { t: 'giveGear', items: ['axe'] }]);
  const g = generalUnit(s)!;
  g.x = x;
  g.z = z;
  return { s, g };
}

test('general: taking him steps him out of the keep; letting go walks him back in', () => {
  const s = createState(4);
  step(s); // 33: the warlords take their places by their fires
  const ids = s.nextId;
  const rng = s.rng;
  step(s, [{ t: 'general', on: true }]);
  const g = generalUnit(s)!;
  assert.equal(g.kind, 'general');
  assert.equal(s.general.driven, true);
  assert.equal(s.nextId, ids, 'uses no id');
  assert.equal(s.rng, rng, 'and no random draw');
  for (let i = 0; i < TICK_HZ; i++) step(s, [gin({ mz: 1 })]);
  assert.ok(g.z > (keepOf(s)!.y + 3.3) * 2 + 2.5, `walked south: z ${g.z}`);
  step(s, [{ t: 'general', on: false }]);
  run(s, 15 * TICK_HZ);
  assert.equal(generalUnit(s), null);
  assert.equal(s.general.unit, -1);
  assert.equal(s.general.captive, null, 'walking in is not a fall');
  assert.ok(!s.units.some((u) => u.kind === 'general'));
});

test('general: dropping in and out away from the raid changes nothing else in the town (the switch rule)', () => {
  const play = (withGen: boolean): SimState => {
    const s = testTown(3);
    step(s, [{ t: 'raid', size: 10, edge: 0 }]);
    if (withGen) {
      step(s, [{ t: 'general', on: true }]);
      for (let i = 0; i < 200; i++) step(s, [gin({ fx: Math.sin(i / 20), fz: Math.cos(i / 20), block: i % 50 < 20 })]);
      step(s, [{ t: 'general', on: false }]);
    } else run(s, 202);
    run(s, 40 * TICK_HZ);
    s.general = freshGeneral();
    return s;
  };
  const a = play(false);
  const b = play(true);
  assert.equal(hashState(b), hashState(a));
});

test('general: replaying the same commands gives the same fight, also from a saved copy', () => {
  const log: Command[][] = [];
  for (let i = 0; i < 6 * TICK_HZ; i++) {
    const c: Command[] = [gin({ mx: i % 90 < 45 ? 0.3 : -0.3, fx: Math.sin(i / 15), fz: Math.cos(i / 15), click: i % 7 === 0, hold: i % 40 > 30, block: i % 60 > 50, weapon: i === 90 ? 'axe' : i === 120 ? 'bow' : null })];
    log.push(c);
  }
  const fight = (): SimState => {
    const { s } = withGeneral(12);
    for (let k = 0; k < 8; k++) addRaider(s, 36 + k, 44 + (k % 3), 30, -1);
    return s;
  };
  const a = fight();
  const b = fight();
  for (let i = 0; i < log.length; i++) {
    step(a, log[i]);
    if (i === 60) {
      const copy = JSON.parse(JSON.stringify(b)) as SimState;
      Object.assign(b, copy);
    }
    step(b, log[i]);
  }
  assert.equal(hashState(a), hashState(b));
  assert.ok(a.general.hitTick > 0, 'he hit something');
});

test('general: a sword swing hits raiders in front within reach, staggers them, and misses the one behind', () => {
  const { s, g } = withGeneral(5);
  const front = addRaider(s, 40, 41.5, 30, -1);
  const behind = addRaider(s, 40, 38.5, 30, -1);
  step(s, [gin({ click: true })]);
  for (let i = 0; i < MELEE.sword.windup[0] + 1; i++) step(s, [gin()]);
  assert.equal(front.hp, 30 - MELEE.sword.damage);
  assert.ok(front.timer < 0, 'staggered');
  assert.equal(behind.hp, 30);
  assert.ok(s.general.stamina < GENERAL.stamina);
  const was = front.z;
  step(s, [gin()]);
  assert.ok(front.z > was, `knocked back: ${was} to ${front.z}`);
  assert.ok(g.hp === GENERAL.hp);
});

test('general: a swing catches one man, the nearest, not the whole crowd (9)', () => {
  const { s } = withGeneral(5);
  const near = addRaider(s, 40, 41.4, 500, -1);
  const far = addRaider(s, 40.6, 41.9, 500, -1);
  step(s, [gin({ click: true })]);
  for (let i = 0; i < MELEE.sword.windup[0] + 1; i++) step(s, [gin()]);
  assert.equal(near.hp, 500 - MELEE.sword.damage);
  assert.equal(far.hp, 500);
});

test('general: a blow already on its way still lands: a sword hit does not stop it (9)', () => {
  const { s, g } = withGeneral(6);
  const r = addRaider(s, 40, 41.3, 500, -1);
  for (let i = 0; i < 4 * TICK_HZ && !(r.timer > 0 && r.timer <= RAIDER_MELEE.committed); i++) step(s, [gin()]);
  assert.ok(r.timer > 0, 'winding up');
  assert.equal(g.hp, GENERAL.hp);
  // His sword lands on the raider a tick or two before the raider's own blow does.
  s.general.swing = MELEE.sword.windup[0]! - 1;
  s.general.swingTick = s.tick;
  for (let i = 0; i < RAIDER_MELEE.committed + 2; i++) step(s, [gin()]);
  assert.ok(r.hp < 500, 'he hit the raider');
  assert.ok(g.hp < GENERAL.hp, 'and was hit all the same');
});

test('general: holding the swing tires him out; a tired general waits until he has the stamina for a whole swing', () => {
  const { s } = withGeneral(5);
  let swings = 0;
  let last = -1;
  let tiredAt = -1;
  for (let i = 0; i < 12 * TICK_HZ; i++) {
    step(s, [gin({ hold: true })]);
    if (s.general.swingTick !== last) {
      last = s.general.swingTick;
      swings++;
      // Every swing starts with at least its cost in hand (it was spent on this tick).
      assert.ok(s.general.stamina >= 0, 'never below zero');
    }
    if (tiredAt < 0 && s.general.stamina < MELEE.sword.stamina) tiredAt = s.tick;
  }
  assert.ok(tiredAt > 0, 'he got tired');
  // Fresh he swings every `total` ticks; tired he must wait out the rest pause and regain a full swing.
  const fresh = (12 * TICK_HZ) / MELEE.sword.total[0]!;
  assert.ok(swings < fresh * 0.8, `${swings} swings in 12 s is well under the ${fresh.toFixed(0)} a fresh arm would make`);
});

test('general: the axe is slower but kills a raider in one blow', () => {
  const { s } = withGeneral(5);
  const r = addRaider(s, 40, 41.8, 30, -1);
  step(s, [gin({ weapon: 'axe' })]);
  step(s, [gin({ click: true })]);
  for (let i = 0; i < MELEE.axe.windup[0] - 1; i++) step(s, [gin()]);
  assert.equal(r.hp, 30, 'not yet');
  step(s, [gin()]);
  step(s, [gin()]);
  assert.ok(!s.units.includes(r), 'down');
  assert.equal(s.general.kills, 1);
});

test('general: raiders nearby come for him, wind up and hit; a block from the front stops it for stamina', () => {
  const { s, g } = withGeneral(6);
  const r = addRaider(s, 40, 45, 30, -1);
  let wound = false;
  for (let i = 0; i < 4 * TICK_HZ && g.hp === GENERAL.hp; i++) {
    step(s, [gin()]);
    if (r.timer > 0) wound = true;
  }
  assert.ok(wound, 'a visible wind-up before the blow');
  assert.equal(g.hp, GENERAL.hp - RAIDER_MELEE.damage * RAIDER_MELEE.hard);
  // Now block, facing it.
  const st = s.general.stamina;
  for (let i = 0; i < 3 * TICK_HZ; i++) step(s, [gin({ block: true })]);
  assert.equal(g.hp, GENERAL.hp - RAIDER_MELEE.damage * RAIDER_MELEE.hard, 'no more damage while blocking');
  assert.ok(s.general.blockTick > 0);
  assert.ok(s.general.stamina < st + 60, 'blocks cost stamina');
});

test('general: a block with no stamina left breaks: he staggers and takes half', () => {
  const { s, g } = withGeneral(6);
  const r = addRaider(s, 40, 41.2, 30, -1);
  s.general.stamina = 3;
  s.general.rest = -9999;
  for (let i = 0; i < 3 * TICK_HZ && g.hp === GENERAL.hp; i++) step(s, [gin({ block: true })]);
  assert.equal(g.hp, GENERAL.hp - (RAIDER_MELEE.damage * RAIDER_MELEE.hard) / 2);
  assert.ok(s.general.stagger > 0);
  assert.ok(r.hp > 0);
});

test('general: raiders behind a wall keep to the wall; towers never shoot him', () => {
  const s = testTown(2);
  step(s, [{ t: 'general', on: true }]);
  const g = generalUnit(s)!;
  const tower = s.buildings.find((b) => b.kind === 'tower')!;
  g.x = (tower.x + 0.5) * 2;
  g.z = (tower.y + 2.5) * 2;
  for (let i = 0; i < 3 * TICK_HZ; i++) step(s, [gin()]);
  assert.equal(s.arrows.length, 0);
  assert.equal(g.hp, GENERAL.hp);
});

test('general: the bow draws, looses an arrow that drops with distance, and hits or misses', () => {
  const shoot = (fy: number): { s: SimState; r: Unit } => {
    const { s } = withGeneral(7, 40, 30);
    const r = addRaider(s, 40, 46, 30, -1);
    r.ctrl = 'player'; // stands still for the test
    step(s, [gin({ weapon: 'bow' })]);
    for (let i = 0; i < BOW.fullDraw + 2; i++) step(s, [gin({ hold: true, fy })]);
    step(s, [gin({ fy })]);
    assert.equal(s.bolts.length, 1, 'one arrow in the air');
    run(s, BOW.ttlTicks + 2);
    return { s, r };
  };
  const hit = shoot(0.02);
  assert.equal(hit.r.hp, 30 - BOW.damage1);
  const miss = shoot(0.5);
  assert.equal(miss.r.hp, 30);
  assert.equal(miss.s.bolts.length, 0, 'gone (down or out of time)');
});

test('general: when he falls he is a captive (capture.test.ts) and cannot come out; it is not a raider kill', () => {
  const { s, g } = withGeneral(8);
  g.hp = 1;
  const r = addRaider(s, 40, 41.2, 30, -1);
  for (let i = 0; i < 3 * TICK_HZ && generalUnit(s); i++) step(s, [gin()]);
  assert.equal(generalUnit(s), null);
  assert.equal(s.stats.raidersKilled, 0);
  assert.ok(s.events.some((e) => e.type === 'generalFell'));
  assert.ok(s.general.captive);
  step(s, [{ t: 'general', on: true }]);
  assert.equal(generalUnit(s), null, 'not yet');
  assert.equal(r.timer, 0, 'the raider forgot its swing when he fell');
});
