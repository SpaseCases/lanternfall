// M6 and 6c: regions and territory on the land: the start (three regions, free outposts), fog
// of war, the ground's build rules, crossing the river only at fords, claiming with outposts,
// the frontier rule, bandit camps (the command, the general's fight), frontier raids, and test
// towns that ignore the land.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMP, GRID, HOLD, LAND, NODES, TICK_HZ, TILE, type BuildableKind } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { landBlocked, raiderField, UNREACHABLE } from '../src/sim/field.ts';
import { tileIndex, tileOfMetres } from '../src/sim/grid.ts';
import { CORE, FORD, STEEP, WATER, walkable } from '../src/sim/landgen.ts';
import { reachFrom } from '../src/sim/landRegions.ts';
import { spawnRaid } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { createState, removeBuilding } from '../src/sim/state.ts';
import { campBandits, claimProblem, claimStartPair, frontierRegions, isFrontier, landProblem, townChecks, valleyOf } from '../src/sim/territory.ts';
import { buildProblem, wallPlan } from '../src/sim/build.ts';
import { roadPlan } from '../src/sim/roadWay.ts';
import { GEN_IDLE, generalUnit } from '../src/sim/general.ts';
import { testTown } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';

function run(s: SimState, ticks: number): SimState {
  for (let i = 0; i < ticks; i++) step(s, []);
  return s;
}

/** A town with territory on, raids pushed far off, plenty of wood and stone, and (7f) 6c's start: the start pair claimed and a full keep, so the claim rules aren't capped. */
function frontierTown(seed: number): SimState {
  const s = createState(seed);
  claimStartPair(s); // 7f: 6c's start (home plus the land's start pair) and a full keep
  s.nextRaid = 1e12;
  s.wood = 5000;
  s.stone = 5000;
  return s;
}

/** The first corner near region r's heart where `kind` can go (spiralling out), or null. */
function spotIn(s: SimState, r: number, kind: BuildableKind): [number, number] | null {
  const reg = valleyOf(s).regions[r]!;
  for (let d = 0; d < 60; d++) {
    for (let y = reg.hy - d; y <= reg.hy + d; y++) {
      for (let x = reg.hx - d; x <= reg.hx + d; x++) {
        if (Math.max(Math.abs(x - reg.hx), Math.abs(y - reg.hy)) !== d) continue;
        // A spot that only wants a road will do: the road is laid by whoever builds there.
        const p = buildProblem(s, kind, x, y);
        if (p === null || p === 'noRoad') return [x, y];
      }
    }
  }
  return null;
}

/** The land's next claim: unclaimed, camp-free, beside the start land. */
function nextClaim(s: SimState): number {
  const r = valleyOf(s).next;
  assert.ok(r > 0 && !s.regions[r]!.claimed && s.regions[r]!.camp === 'none', 'the next claim is free');
  return r;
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

/** A tile with these flags set (and none of `not`), or -1. */
function tileWith(s: SimState, flags: number, not = 0): number {
  const v = valleyOf(s);
  for (let t = 0; t < GRID * GRID; t++) if ((v.flags[t]! & flags) === flags && !(v.flags[t]! & not)) return t;
  return -1;
}

test('6c land: the grid is the land; every new town passes its checks (start land claimed with outposts, fog, a free next claim)', () => {
  assert.equal(GRID, LAND.size);
  for (let seed = 1; seed <= 8; seed++) {
    const s = createState(seed);
    assert.deepEqual(townChecks(s), [], `seed ${seed}`);
    assert.equal(valleyOf(s).regionOf[tileIndex(GRID / 2, GRID / 2)], 0, 'the keep stands in region 0');
  }
});

test('6c nodes: about 10,000 trees, never on water, fords, mountain cores or a camp ground; stone off steep ground', () => {
  const s = createState(5);
  const v = valleyOf(s);
  assert.equal(s.nodes.filter((n) => n.kind === 'tree').length, NODES.trees);
  assert.ok(s.nodes.some((n) => n.kind === 'stone'), 'stone');
  assert.ok(s.nodes.some((n) => n.kind === 'ore'), 'ore');
  for (const n of s.nodes) {
    const f = v.flags[n.t]!;
    assert.equal(f & (WATER | CORE), 0, `${n.kind} on water or a core`);
    if (n.kind === 'stone') assert.equal(f & STEEP, 0, 'stone on steep ground');
    const x = n.t % GRID;
    const y = (n.t - x) / GRID;
    for (const r of v.regions) if (r.camp) assert.ok((r.hx - x) ** 2 + (r.hy - y) ** 2 > CAMP.clearing ** 2, `${n.kind} on camp ground in ${r.name}`);
  }
});

test('6c start (7f: as claimStartPair sets it up): the keep\'s region and the start pair are yours, each neighbour with a finished outpost; camps are manned', () => {
  const s = frontierTown(7);
  const v = valleyOf(s);
  const start = [0, ...v.start];
  assert.equal(s.territory, true);
  assert.equal(s.regions.length, v.regions.length);
  assert.deepEqual(s.regions.map((r, i) => (r.claimed ? i : -1)).filter((i) => i >= 0), [...start].sort((a, b) => a - b));
  for (const r of v.start) {
    const b = s.buildings.find((x) => x.id === s.regions[r]!.outpost)!;
    assert.equal(b.kind, 'outpost');
    assert.equal(b.work, 0, 'finished');
  }
  assert.ok(frontierRegions(s).length > 0);
  for (const reg of v.regions) {
    const bandits = s.units.filter((u) => u.camp === reg.id && u.hp > 0).length;
    const held = reg.camp && !start.includes(reg.id);
    assert.equal(bandits, !held ? 0 : s.warlords.some((w) => w.region === reg.id) ? HOLD.men[0] : campBandits(v, reg.id), reg.name);
    assert.equal(s.regions[reg.id]!.camp, held ? 'held' : 'none');
  }
  // A start outpost is like any other: losing it loses the region.
  const r = v.start[0];
  removeBuilding(s, s.buildings.find((x) => x.id === s.regions[r]!.outpost)!);
  assert.equal(s.regions[r]!.claimed, false);
});

test('6c fog: the start land and its neighbours are revealed; the general and a squad banner reveal where they stand, for good', () => {
  const s = frontierTown(4);
  const v = valleyOf(s);
  const seen = new Set([0, ...v.start].flatMap((r) => [r, ...v.regions[r]!.neighbours]));
  for (let r = 0; r < v.regions.length; r++) assert.equal(s.regions[r]!.revealed, seen.has(r), `region ${r}`);
  const fogged = v.regions.filter((r) => !seen.has(r.id));
  assert.ok(fogged.length >= 2, 'some regions start in the fog');
  // The general walks in (placed there: the land between doesn't matter to this rule).
  step(s, [{ t: 'general', on: true }]);
  const g = generalUnit(s)!;
  const a = fogged[0]!;
  g.x = (a.hx + 0.5) * TILE;
  g.z = (a.hy + 0.5) * TILE;
  const rev = s.territoryRev;
  step(s, []);
  assert.equal(s.regions[a.id]!.revealed, true);
  assert.ok(s.territoryRev > rev);
  assert.ok(s.events.some((e) => e.type === 'revealed'));
  g.x = (v.regions[0]!.hx + 0.5) * TILE;
  g.z = (v.regions[0]!.hy + 0.5) * TILE;
  step(s, []);
  assert.equal(s.regions[a.id]!.revealed, true, 'stays revealed');
  // A squad's banner.
  const b = fogged[1]!;
  step(s, [{ t: 'squad', type: 'pike', size: 4, x: (b.hx + 0.5) * TILE, z: (b.hy + 0.5) * TILE }]);
  step(s, []);
  assert.equal(s.regions[b.id]!.revealed, true, 'a squad reveals its region');
  // 7h: a claim doesn't show the land beyond it: that has to be scouted.
  const n = nextClaim(s);
  const before = s.regions.map((r) => r.revealed);
  claim(s, n);
  assert.deepEqual(s.regions.map((r) => r.revealed), before);
});

test('6c ground: nothing is built on water, fords, mountains or steep slopes, even on claimed land; roads cross fords but not water', () => {
  const s = frontierTown(3);
  for (const r of s.regions) r.claimed = true;
  const at = (t: number): [number, number] => [t % GRID, Math.floor(t / GRID)];
  const water = tileWith(s, WATER, FORD);
  const ford = tileWith(s, WATER | FORD);
  const core = tileWith(s, CORE);
  const steep = tileWith(s, STEEP, WATER | CORE);
  assert.ok(water >= 0 && ford >= 0 && core >= 0 && steep >= 0);
  assert.equal(landProblem(s, 'house', ...at(water)), 'water');
  assert.equal(landProblem(s, 'wall', ...at(ford)), 'water');
  assert.equal(landProblem(s, 'house', ...at(core)), 'mountain');
  assert.equal(landProblem(s, 'wall', ...at(steep)), 'steep');
  assert.equal(buildProblem(s, 'wall', ...at(water)), 'water');
  assert.deepEqual(wallPlan(s, ...at(water), ...at(water)), []);
  assert.deepEqual(roadPlan(s, ...at(water), ...at(water)), [], 'no road on the river');
  assert.deepEqual(roadPlan(s, ...at(ford), ...at(ford)), [at(ford)], 'a road may cross a ford');
  assert.deepEqual(roadPlan(s, ...at(core), ...at(core)), [], 'no road into a mountain core');
});

test('6c fords: the river and mountain cores block every walker; land across the river is reached only through a ford', () => {
  const s = frontierTown(2);
  const v = valleyOf(s);
  const keepT = tileIndex(GRID / 2, GRID / 2);
  const noFords = reachFrom(GRID, v.flags, keepT, false);
  const f = raiderField(s)!;
  let across = -1;
  for (let t = 0; t < GRID * GRID; t++) {
    if (!walkable(v, t)) {
      assert.equal(f.cost[t]! < 0, true, `tile ${t} is not walkable but costs ${f.cost[t]}`);
      continue;
    }
    if (across < 0 && !noFords[t] && f.dist[t]! < UNREACHABLE && !s.grid[t]) across = t;
  }
  assert.ok(across >= 0, 'some land is only reachable over a ford');
  // Follow the field from there to the keep: it crosses a ford, and never steps on a blocked tile.
  let t = across;
  let ford = false;
  for (let k = 0; k < GRID * GRID && f.dist[t]! > 0; k++) {
    t = f.next[t]!;
    assert.ok(t >= 0);
    assert.ok(walkable(v, t), 'the path steps on water or a core');
    if (v.flags[t]! & FORD) ford = true;
  }
  assert.ok(ford, 'the way in crosses a ford');
  // A unit walked at the river stops on the bank.
  const water = tileWith(s, WATER, FORD);
  const wx = water % GRID;
  const wy = Math.floor(water / GRID);
  let bank = -1;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    for (let d = 1; d < 12 && bank < 0; d++) {
      const o = tileIndex(wx + dx * d, wy + dy * d);
      if (walkable(v, o) && !(v.flags[o]! & FORD) && !s.grid[o]) bank = o;
    }
    if (bank >= 0) break;
  }
  assert.ok(bank >= 0);
  step(s, [{ t: 'general', on: true }]);
  const g = generalUnit(s)!;
  g.x = ((bank % GRID) + 0.5) * TILE;
  g.z = (Math.floor(bank / GRID) + 0.5) * TILE;
  const dx = wx - (bank % GRID);
  const dz = wy - Math.floor(bank / GRID);
  const len = Math.hypot(dx, dz);
  const blocked = landBlocked(s);
  for (let i = 0; i < 3 * TICK_HZ; i++) {
    step(s, [{ t: 'gen', input: { ...GEN_IDLE, mx: dx / len, mz: dz / len, fx: dx / len, fz: dz / len } }]);
    const u = generalUnit(s)!;
    assert.equal(blocked[tileIndex(tileOfMetres(u.x), tileOfMetres(u.z))], 0, 'the general walked into the river');
  }
});

test('6c test towns ignore the land: no water or mountains in their fields or build rules', () => {
  const s = testTown(3);
  assert.equal(s.territory, false);
  assert.ok(landBlocked(s).every((b) => b === 0));
  const water = tileWith(s, WATER, FORD);
  assert.equal(landProblem(s, 'wall', water % GRID, Math.floor(water / GRID)), null);
});

test('M6 rules: buildings only on your land; outposts one region, next to yours, camp cleared, one at a time', () => {
  const s = frontierTown(3);
  const v = valleyOf(s);
  const free = nextClaim(s);
  const at = spotIn(s, 0, 'house')!;
  assert.equal(landProblem(s, 'house', ...at), null, 'houses on your land');
  // On the free region's buildable ground: not yours yet.
  const reg = v.regions[free]!;
  assert.equal(landProblem(s, 'house', reg.hx, reg.hy), 'unclaimed');
  assert.equal(buildProblem(s, 'house', reg.hx, reg.hy), 'unclaimed');
  assert.deepEqual(wallPlan(s, reg.hx, reg.hy, reg.hx, reg.hy), [], 'no walls on unclaimed land');
  assert.equal(claimProblem(s, 0), 'claimed');
  // A camp holds its region; a region far from yours is too far even with its camp gone.
  const start = [0, ...v.start];
  const held = v.regions.find((g) => s.regions[g.id]!.camp === 'held' && s.regions[g.id]!.revealed)!;
  assert.equal(claimProblem(s, held.id), 'camp');
  const far = v.regions.find((g) => !start.includes(g.id) && !g.neighbours.some((n) => start.includes(n)) && g.camp)!;
  step(s, [{ t: 'clearCamp', region: far.id }]);
  assert.equal(s.regions[far.id]!.camp, 'cleared');
  assert.equal(claimProblem(s, far.id), 'far');
  // Straddling a border.
  let straddle = false;
  for (let t = 0; t < GRID * GRID && !straddle; t++) {
    const x = t % GRID;
    const y = (t - x) / GRID;
    if (x + 1 >= GRID || y + 1 >= GRID) continue;
    // Any 2×2 corner whose tiles are partly in the free region (7e: its east side may be all hillside).
    const four = [t, t + 1, t + GRID, t + GRID + 1].map((o) => v.regionOf[o]);
    if (four.includes(free) && four.some((r) => r !== free)) straddle = landProblem(s, 'outpost', x, y) === 'straddle';
  }
  assert.ok(straddle, 'an outpost across a border is refused');
  // The free region takes one outpost; a second waits.
  assert.equal(claimProblem(s, free), null);
  const o = spotIn(s, free, 'outpost')!;
  step(s, [{ t: 'build', kind: 'outpost', x: o[0], y: o[1] }]);
  assert.equal(s.regions[free]!.claimed, false, 'not claimed until finished');
  assert.equal(claimProblem(s, free), 'pending');
});

test('M6 claiming: a finished outpost claims its region; losing it loses the region', () => {
  const s = frontierTown(3);
  const free = nextClaim(s);
  const rev = s.territoryRev;
  const id = claim(s, free);
  assert.equal(s.regions[free]!.claimed, true);
  assert.equal(s.regions[free]!.outpost, id);
  assert.ok(s.territoryRev > rev);
  assert.ok(s.events.some((e) => e.type === 'claimed'));
  assert.equal(landProblem(s, 'house', ...spotIn(s, free, 'house')!), null);
  removeBuilding(s, s.buildings.find((b) => b.id === id)!);
  assert.equal(s.regions[free]!.claimed, false);
  assert.equal(s.regions[free]!.outpost, -1);
  assert.ok(s.events.some((e) => e.type === 'regionLost'));
  assert.equal(claimProblem(s, free), null, 'it can be claimed again');
});

test('M6 frontier: a region off the wild edge is safe once its neighbours are yours; wild regions always frontier', () => {
  for (const seed of [1, 2, 3, 4]) {
    const s = frontierTown(seed);
    const v = valleyOf(s);
    const back = v.regions.find((g) => !g.wild && g.neighbours.length > 1)!;
    assert.ok(back, `seed ${seed}: a region off the wild edge`);
    for (const r of s.regions) r.claimed = false;
    s.regions[back.id]!.claimed = true;
    for (const n of back.neighbours) s.regions[n]!.claimed = true;
    assert.equal(isFrontier(s, back.id), false, `seed ${seed}: ${back.name} behind its neighbours`);
    s.regions[back.neighbours[0]!]!.claimed = false;
    assert.equal(isFrontier(s, back.id), true, `seed ${seed}: open again when a neighbour is lost`);
    for (const r of s.regions) r.claimed = true;
    assert.deepEqual(frontierRegions(s), v.regions.filter((g) => g.wild).map((g) => g.id), `seed ${seed}: all held, only the wild edge is frontier`);
  }
});

test('M6 camps: the command clears a camp; so does killing its bandits; bandits stay home', () => {
  const s = frontierTown(9);
  const v = valleyOf(s);
  const holds = s.warlords.map((w) => w.region);
  const camps = v.regions.filter((g) => s.regions[g.id]!.camp === 'held' && !holds.includes(g.id));
  const [a, b] = [camps[0]!, camps[1]!];
  run(s, 20 * TICK_HZ);
  for (const u of s.units) {
    if (u.camp < 0) continue;
    const reg = v.regions[u.camp]!;
    const d = Math.hypot(u.x - (reg.hx + 0.5) * TILE, u.z - (reg.hy + 0.5) * TILE);
    assert.ok(d < (holds.includes(u.camp) ? HOLD.ring : CAMP.leash) * TILE, `bandit ${u.id} wandered ${d.toFixed(1)} m`);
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
  step(s, [{ t: 'clearCamp', region: a.id }]);
  assert.equal(s.regions[a.id]!.camp, 'cleared');
});

test('M6 camps: bandits wake and fight the general when he comes to their camp', () => {
  const s = frontierTown(9);
  const v = valleyOf(s);
  const reg = v.regions.find((g) => s.regions[g.id]!.camp === 'held')!;
  step(s, [{ t: 'general', on: true }]);
  const g = generalUnit(s)!;
  const hp0 = g.hp;
  g.x = (reg.hx + 0.5) * TILE + 6;
  g.z = (reg.hy + 0.5) * TILE + 6;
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
  const free = nextClaim(s);
  const id = claim(s, free);
  assert.ok(isFrontier(s, free));
  let raid = null;
  for (let k = 0; k < 40 && !raid; k++) {
    spawnRaid(s, 6);
    const r = s.raids[s.raids.length - 1]!;
    assert.ok(frontierRegions(s).includes(r.region), 'raids come only at frontier regions');
    for (const u of s.units) if (u.raid === r.id) assert.equal(landBlocked(s)[tileIndex(tileOfMetres(u.x), tileOfMetres(u.z))], 0, 'a raider spawned on water or a mountain');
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
  run(s, 30 * TICK_HZ); // 28: from the nearest edge the town doesn't hold, so not in a straight line
  assert.ok(dist() < d0 - 20, `the band closes on the outpost (${d0.toFixed(0)} → ${dist().toFixed(0)} m)`);
  const survived = s.stats.raidsSurvived;
  removeBuilding(s, out);
  step(s, []);
  assert.equal(raid.leaving, true);
  assert.equal(s.regions[free]!.claimed, false);
  for (let i = 0; i < 600 * TICK_HZ && !raid.done; i++) step(s, []);
  assert.ok(raid.done, 'the band left the valley');
  assert.equal(s.stats.raidsSurvived, survived + 1);
});

test('7e creeks: two to four per valley; walls may cross one, nothing else may stand on it; roads cross, a road over a walled creek leaves no gate; no trees or rock on it', () => {
  let checked = 0;
  for (let seed = 1; seed <= 12 && checked < 3; seed++) {
    const s = frontierTown(seed);
    const v = valleyOf(s);
    assert.ok(v.creeks.length >= LAND.creeks[0] && v.creeks.length <= LAND.creeks[1], `seed ${seed}: ${v.creeks.length} creeks`);
    for (const p of v.creeks) for (const t of p) assert.ok(walkable(v, t), 'a creek can be waded');
    const onCreek = new Set(v.creeks.flat());
    for (const n of s.nodes) {
      assert.ok(!onCreek.has(n.t), `seed ${seed}: a ${n.kind} on a creek`);
    }
    // A creek tile whose row runs dry for two tiles each side, and whose column carries a road.
    const t = [...onCreek].find((c) => {
      const x = c % GRID;
      const y = (c - x) / GRID;
      if (x < 3 || y < 3 || x > GRID - 4 || y > GRID - 4) return false;
      for (const d of [-2, -1, 1, 2]) if (onCreek.has(c + d) || landProblem(s, 'wall', x + d, y) === 'water' || !walkable(v, c + d * GRID)) return false;
      return true;
    });
    if (t === undefined) continue;
    const x = t % GRID;
    const y = (t - x) / GRID;
    // Its land is yours for the test.
    for (const d of [-2, -1, 0, 1, 2]) for (const e of [-2, -1, 0, 1, 2]) s.regions[v.regionOf[tileIndex(x + d, y + e)]!]!.claimed = true;
    for (const kind of ['house', 'gate', 'tower', 'storehouse', 'farm'] as BuildableKind[]) {
      assert.equal(landProblem(s, kind, x, y), 'creek', `seed ${seed}: no ${kind} on a creek`);
    }
    assert.equal(landProblem(s, 'wall', x, y), null, `seed ${seed}: a wall may cross a creek`);
    assert.ok(roadPlan(s, x, y - 2, x, y + 2).some(([rx, ry]) => rx === x && ry === y), 'a road crosses a creek');
    step(s, [{ t: 'road', x0: x, y0: y - 2, x1: x, y1: y + 2 }]);
    // A wall dragged across the road: where it crosses on the creek it stays a wall (no gate there).
    const plan = wallPlan(s, x - 2, y, x + 2, y);
    assert.equal(plan.find((p) => p.x === x && p.y === y)?.what, 'wall', `seed ${seed}: no gate on a creek`);
    checked++;
  }
  assert.ok(checked >= 2, `creek tiles to test on ${checked}`);
});
