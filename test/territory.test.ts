// M6: regions and territory: the valley over seeds, claiming with outposts, the frontier rule,
// bandit camps (the command, the general's fight), frontier raids, and v5 → v6 saves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, CAMP, GRID, SIM_VERSION, TICK_HZ, TILE, type BuildableKind } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { treesOn } from '../src/sim/nodes.ts';
import { OLD_GRID, OLD_OFFSET, spawnRaid } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { createState, removeBuilding } from '../src/sim/state.ts';
import { claimProblem, frontierRegions, isFrontier, landProblem, valleyChecks, valleyOf } from '../src/sim/territory.ts';
import { buildProblem, wallPlan } from '../src/sim/build.ts';
import { generalUnit } from '../src/sim/general.ts';
import { testTown } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';
import { stripV6 } from './v6.ts';

type Obj = Record<string, unknown>;

function run(s: SimState, ticks: number): SimState {
  for (let i = 0; i < ticks; i++) step(s, []);
  return s;
}

/** A town with territory on, raids pushed far off, and plenty of wood and stone. */
function frontierTown(seed: number): SimState {
  const s = createState(seed);
  s.nextRaid = 1e12;
  s.wood = 5000;
  s.stone = 5000;
  return s;
}

/** The first corner near region r's heart where `kind` can go (spiralling out), or null. */
function spotIn(s: SimState, r: number, kind: BuildableKind): [number, number] | null {
  const reg = valleyOf(s).regions[r]!;
  for (let d = 0; d < 30; d++) {
    for (let y = reg.hy - d; y <= reg.hy + d; y++) {
      for (let x = reg.hx - d; x <= reg.hx + d; x++) {
        if (Math.max(Math.abs(x - reg.hx), Math.abs(y - reg.hy)) !== d) continue;
        if (buildProblem(s, kind, x, y) === null) return [x, y];
      }
    }
  }
  return null;
}

/** An inner region next to the keep's with no camp (the valley always has one). */
function freeInner(s: SimState): number {
  const v = valleyOf(s);
  const r = v.regions.find((g) => g.ring === 1 && !g.camp && g.neighbours.includes(0));
  assert.ok(r, 'a camp-free inner region next to the keep');
  return r.id;
}

/** Places an outpost in region r and finishes it at once. */
function claim(s: SimState, r: number): number {
  const at = spotIn(s, r, 'outpost');
  assert.ok(at, `a spot for an outpost in region ${r}`);
  step(s, [{ t: 'build', kind: 'outpost', x: at[0], y: at[1] }]);
  const b = s.buildings.find((x) => x.kind === 'outpost' && x.x === at[0] && x.y === at[1]);
  assert.ok(b, 'outpost placed');
  finishAll(s);
  return b.id;
}

test('M6 valley: every generated valley passes its checks (10–14 regions, one piece each, all linked, a safe back region, an ore region)', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const s = createState(seed);
    assert.deepEqual(valleyChecks(s), [], `seed ${seed}`);
    const v = valleyOf(s);
    assert.equal(v.regionOf[tileIndex(GRID / 2, GRID / 2)], 0, 'the keep stands in region 0');
  }
});

test('M6 valley: no trees or rocks on a camp ground', () => {
  const s = createState(5);
  const v = valleyOf(s);
  for (const n of s.nodes) {
    const x = n.t % GRID;
    const y = (n.t - x) / GRID;
    for (const r of v.regions) if (r.camp) assert.ok((r.hx - x) ** 2 + (r.hy - y) ** 2 > CAMP.clearing ** 2, `${n.kind} on camp ground in ${r.name}`);
  }
});

test('M6 start: only the keep region is yours, and it is the frontier; camps are manned', () => {
  const s = frontierTown(7);
  const v = valleyOf(s);
  assert.equal(s.territory, true);
  assert.equal(s.regions.length, v.regions.length);
  assert.deepEqual(s.regions.map((r, i) => (r.claimed ? i : -1)).filter((i) => i >= 0), [0]);
  assert.deepEqual(frontierRegions(s), [0]);
  for (const reg of v.regions) {
    const bandits = s.units.filter((u) => u.camp === reg.id && u.hp > 0).length;
    if (reg.camp) assert.equal(bandits, CAMP.bandits[reg.ring === 1 ? 0 : 1], reg.name);
    else assert.equal(bandits, 0, reg.name);
    assert.equal(s.regions[reg.id]!.camp, reg.camp ? 'held' : 'none');
  }
});

test('M6 rules: buildings only on your land; outposts one region, next to yours, camp cleared, one at a time', () => {
  const s = frontierTown(3);
  const v = valleyOf(s);
  const free = freeInner(s);
  const reg = v.regions[free]!;
  assert.equal(landProblem(s, 'house', reg.hx, reg.hy), 'unclaimed');
  assert.equal(buildProblem(s, 'house', reg.hx, reg.hy), 'unclaimed');
  assert.deepEqual(wallPlan(s, reg.hx - 3, reg.hy, reg.hx + 3, reg.hy), [], 'no walls on unclaimed land');
  assert.equal(landProblem(s, 'outpost', GRID / 2 + 4, GRID / 2 + 4), 'claimed');
  // A camp holds its region.
  const held = v.regions.find((g) => g.ring === 1 && g.camp)!;
  assert.equal(claimProblem(s, held.id), 'camp');
  // An outer region is too far even with its camp gone.
  const outer = v.regions.find((g) => g.ring === 2 && !g.neighbours.includes(0))!;
  step(s, [{ t: 'clearCamp', region: outer.id }]);
  assert.equal(s.regions[outer.id]!.camp, 'cleared');
  assert.equal(claimProblem(s, outer.id), 'far');
  // Straddling a border.
  let straddle = false;
  for (let t = 0; t < GRID * GRID && !straddle; t++) {
    const x = t % GRID;
    const y = (t - x) / GRID;
    if (x + 1 >= GRID || y + 1 >= GRID) continue;
    if (v.regionOf[t] === free && v.regionOf[t + 1] !== free) straddle = landProblem(s, 'outpost', x, y) === 'straddle';
  }
  assert.ok(straddle, 'an outpost across a border is refused');
  // The free region takes one outpost; a second waits.
  assert.equal(claimProblem(s, free), null);
  const at = spotIn(s, free, 'outpost')!;
  step(s, [{ t: 'build', kind: 'outpost', x: at[0], y: at[1] }]);
  assert.equal(s.regions[free]!.claimed, false, 'not claimed until finished');
  assert.equal(claimProblem(s, free), 'pending');
});

test('M6 claiming: a finished outpost claims its region; losing it loses the region', () => {
  const s = frontierTown(3);
  const free = freeInner(s);
  const rev = s.territoryRev;
  const id = claim(s, free);
  assert.equal(s.regions[free]!.claimed, true);
  assert.equal(s.regions[free]!.outpost, id);
  assert.ok(s.territoryRev > rev);
  assert.ok(s.events.some((e) => e.type === 'claimed'));
  // Now houses may go up there.
  assert.equal(landProblem(s, 'house', ...spotIn(s, free, 'house')!), null);
  assert.ok(isFrontier(s, free), 'a new region next to unclaimed land is frontier');
  removeBuilding(s, s.buildings.find((b) => b.id === id)!);
  assert.equal(s.regions[free]!.claimed, false);
  assert.equal(s.regions[free]!.outpost, -1);
  assert.ok(s.events.some((e) => e.type === 'regionLost'));
  assert.equal(claimProblem(s, free), null, 'it can be claimed again');
});

test('M6 frontier: a back region under the ridge is safe once its neighbours are yours', () => {
  for (const seed of [1, 2, 3, 4]) {
    const s = frontierTown(seed);
    const v = valleyOf(s);
    const back = v.regions.find((g) => g.ring === 2 && !g.wild)!;
    assert.ok(back, `seed ${seed}: a back region`);
    s.regions[back.id]!.claimed = true;
    for (const n of back.neighbours) s.regions[n]!.claimed = true;
    assert.equal(isFrontier(s, back.id), false, `seed ${seed}: ${back.name} behind its neighbours`);
    s.regions[back.neighbours[0]!]!.claimed = false;
    assert.equal(isFrontier(s, back.id), true, `seed ${seed}: open again when a neighbour is lost`);
    // A region on the open edge is always frontier.
    const open = v.regions.find((g) => g.wild)!;
    for (const r of s.regions) r.claimed = true;
    assert.deepEqual(frontierRegions(s), v.regions.filter((g) => g.wild).map((g) => g.id), `seed ${seed}: all held, only the wild edge is frontier`);
    assert.ok(isFrontier(s, open.id));
  }
});

test('M6 camps: the command clears a camp; so does killing its bandits; bandits stay home', () => {
  const s = frontierTown(9);
  const v = valleyOf(s);
  const camps = v.regions.filter((g) => g.camp);
  const [a, b] = [camps[0]!, camps[1]!];
  // Left alone, bandits stand by their fire.
  run(s, 20 * TICK_HZ);
  for (const u of s.units) {
    if (u.camp < 0) continue;
    const reg = v.regions[u.camp]!;
    const d = Math.hypot(u.x - (reg.hx + 0.5) * TILE, u.z - (reg.hy + 0.5) * TILE);
    assert.ok(d < CAMP.leash * TILE, `bandit ${u.id} wandered ${d.toFixed(1)} m`);
  }
  const rev = s.territoryRev;
  step(s, [{ t: 'clearCamp', region: a.id }]);
  step(s, []);
  assert.equal(s.regions[a.id]!.camp, 'cleared');
  assert.ok(s.territoryRev > rev);
  assert.ok(s.events.some((e) => e.type === 'campCleared'));
  assert.equal(s.units.filter((u) => u.camp === a.id).length, 0);
  for (const u of s.units) if (u.camp === b.id) u.hp = 0;
  step(s, []);
  assert.equal(s.regions[b.id]!.camp, 'cleared');
  // Clearing again does nothing.
  step(s, [{ t: 'clearCamp', region: a.id }]);
  assert.equal(s.regions[a.id]!.camp, 'cleared');
});

test('M6 camps: bandits wake and fight the general when he comes to their camp', () => {
  const s = frontierTown(9);
  const v = valleyOf(s);
  const reg = v.regions.find((g) => g.camp && g.ring === 1) ?? v.regions.find((g) => g.camp)!;
  step(s, [{ t: 'general', on: true }]);
  const g = generalUnit(s)!;
  const hp0 = g.hp;
  g.x = (reg.hx + 0.5) * TILE + 6;
  g.z = (reg.hy + 0.5) * TILE + 6;
  // Only this camp's bandits are near him.
  let hurt = false;
  for (let i = 0; i < 15 * TICK_HZ && !hurt; i++) {
    step(s, []);
    const gu = generalUnit(s);
    hurt = !gu || gu.hp < hp0;
  }
  assert.ok(hurt, 'the bandits hit him');
});

test('M6 raids: a frontier raid marches on its region\'s outpost, and goes home when it falls', () => {
  const s = frontierTown(3);
  const free = freeInner(s);
  const id = claim(s, free);
  assert.ok(isFrontier(s, free));
  let raid = null;
  for (let k = 0; k < 30 && !raid; k++) {
    spawnRaid(s, 6);
    const r = s.raids[s.raids.length - 1]!;
    assert.ok(frontierRegions(s).includes(r.region), 'raids come only at frontier regions');
    if (r.region === free) raid = r;
    else {
      for (const u of s.units) if (u.raid === r.id) u.hp = 0;
      step(s, []);
    }
  }
  assert.ok(raid, 'a raid at the outpost region');
  assert.equal(raid.target, id);
  const out = s.buildings.find((b) => b.id === id)!;
  const ox = (out.x + 1) * TILE;
  const oz = (out.y + 1) * TILE;
  const dist = (): number => {
    const us = s.units.filter((u) => u.raid === raid.id && u.hp > 0);
    return us.reduce((a, u) => a + Math.hypot(u.x - ox, u.z - oz), 0) / Math.max(1, us.length);
  };
  const d0 = dist();
  run(s, 10 * TICK_HZ);
  assert.ok(dist() < d0 - 10, `the band closes on the outpost (${d0.toFixed(0)} → ${dist().toFixed(0)} m)`);
  // The outpost falls: the region is lost, the band turns for the wild.
  const survived = s.stats.raidsSurvived;
  removeBuilding(s, out);
  step(s, []);
  assert.equal(raid.leaving, true);
  assert.equal(s.regions[free]!.claimed, false);
  for (let i = 0; i < 240 * TICK_HZ && !raid.done; i++) step(s, []);
  assert.ok(raid.done, 'the band left the valley');
  assert.equal(s.stats.raidsSurvived, survived + 1);
});

/** A genuine version-5 save (64-tile valley) of a territory-off town: shrunk back by OLD_OFFSET. */
function v5Save(a: SimState): Obj {
  const o = stripV6(JSON.parse(JSON.stringify(a)) as Obj);
  o.version = 5;
  const O = OLD_OFFSET;
  const M = O * TILE;
  const small = (t: number): number => {
    const x = t % GRID;
    const y = (t - x) / GRID;
    return (y - O) * OLD_GRID + x - O;
  };
  const inOld = (t: number): boolean => {
    const x = t % GRID;
    const y = (t - x) / GRID;
    return x >= O && y >= O && x < O + OLD_GRID && y < O + OLD_GRID;
  };
  const grid = new Array<number>(OLD_GRID * OLD_GRID).fill(0);
  a.grid.forEach((id, t) => {
    if (id) grid[small(t)] = id;
  });
  o.grid = grid;
  o.roads = a.roads.map(small);
  o.buildings = (o.buildings as Obj[]).map((b) => ({ ...b, x: (b.x as number) - O, y: (b.y as number) - O }));
  const shift = (u: Obj): Obj => ({ ...u, x: (u.x as number) - M, z: (u.z as number) - M });
  o.units = (o.units as Obj[]).map(shift);
  o.arrows = (o.arrows as Obj[]).map(shift);
  o.bolts = (o.bolts as Obj[]).map(shift);
  o.nodes = a.nodes.filter((n) => inOld(n.t)).map((n) => ({ ...n, t: small(n.t) }));
  return o;
}

test('saves: a version-5 save (64-tile valley) migrates to version 6 in the middle of the new valley, claimed, and plays on', () => {
  const a = testTown(12);
  run(a, 15);
  const v5 = v5Save(a);
  assert.equal((v5.grid as number[]).length, OLD_GRID * OLD_GRID);
  const text = JSON.stringify(v5);
  const b = migrate(JSON.parse(text));
  assert.equal(b.version, SIM_VERSION);
  assert.equal(b.grid.length, GRID * GRID);
  assert.deepEqual(Object.keys(b), Object.keys(createState(1)), 'key order as a new town');
  assert.deepEqual(Object.keys(b.units[1]!), Object.keys(a.units[1]!));
  // The town stands where a territory-off town of today stands.
  assert.deepEqual(b.buildings.map((x) => [x.kind, x.x, x.y]), a.buildings.map((x) => [x.kind, x.x, x.y]));
  for (let t = 0; t < GRID * GRID; t++) if (a.grid[t]) assert.equal(b.grid[t], a.grid[t]);
  for (let i = 0; i < a.units.length; i++) {
    assert.ok(Math.abs(b.units[i]!.x - a.units[i]!.x) < 1e-9 && Math.abs(b.units[i]!.z - a.units[i]!.z) < 1e-9, `unit ${i} in place`);
  }
  // Territory on; every region with a building is yours, its camp gone; the others are manned.
  assert.equal(b.territory, true);
  const v = valleyOf(b);
  assert.equal(b.regions[0]!.claimed, true);
  for (const x of b.buildings) {
    const r = v.regionOf[tileIndex(x.x, x.y)]!;
    assert.equal(b.regions[r]!.claimed, true, `${x.kind} region`);
    assert.notEqual(b.regions[r]!.camp, 'held');
  }
  for (const reg of v.regions) {
    if (b.regions[reg.id]!.camp !== 'held') continue;
    assert.ok(b.units.some((u) => u.camp === reg.id && u.hp > 0), `bandits at ${reg.name}`);
  }
  // No tree stands under a building.
  for (const x of b.buildings) {
    const size = BUILDINGS[x.kind].size;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
      for (const k of treesOn(b, tileIndex(x.x + dx, x.y + dy))) assert.equal(b.nodes[k]!.left, 0);
    }
  }
  // It plays on, the same every time.
  const c = migrate(JSON.parse(text));
  run(b, 30 * TICK_HZ);
  run(c, 30 * TICK_HZ);
  assert.equal(hashState(b), hashState(c));
});
