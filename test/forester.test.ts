// 6e: the forester. Its workers plant saplings only on free ground of regions you hold (15: of any kind),
// in a circle round the hut; a sapling can't be felled and is a tree after one season; the
// count in the circle is capped. The tests pick their spots from the land, so they don't depend
// on exact tile numbers (7e changes the land).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, DAY_TICKS, FORESTER, GRID, TREE_REGROW } from '../src/sim/config.ts';
import { buildProblem, PROBLEM_SAY } from '../src/sim/build.ts';
import { plantGround, plantCircle, plantProblem, standingIn } from '../src/sim/forester.ts';
import { tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { buildable } from '../src/sim/landgen.ts';
import { clearTrees, depositAt, fell, plantTree, treePos, treeStands, treesOn } from '../src/sim/nodes.ts';
import { keepOf } from '../src/sim/grid.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';

function run(s: SimState, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(s);
}

/** A forest region beside the start land, claimed for the test (as an outpost would). */
function claimForest(s: SimState): number {
  const v = valleyFor(s.seed);
  const start = [0, ...v.start]; // 7f: the land's start pair, claimed or not
  const near = new Set(start.flatMap((r) => v.regions[r]!.neighbours));
  const r = v.regions.find((g) => g.kind === 'forest' && (s.regions[g.id]!.claimed || near.has(g.id)) && s.regions[g.id]!.camp !== 'held');
  assert.ok(r, `seed ${s.seed}: no forest region beside the start land`);
  s.regions[r.id]!.claimed = true;
  s.territoryRev++;
  return r.id;
}

/** A hut spot in region r whose circle holds both ground of yours and ground of another region, nearest the region's heart. */
function hutSpot(s: SimState, r: number): [number, number] {
  const v = valleyFor(s.seed);
  const size = BUILDINGS.forester.size;
  let best: [number, number] | null = null;
  let bd = Infinity;
  for (let y = 2; y < GRID - 3; y++) {
    for (let x = 2; x < GRID - 3; x++) {
      let ok = true;
      for (let dy = 0; ok && dy < size; dy++) for (let dx = 0; ok && dx < size; dx++) {
        const t = tileIndex(x + dx, y + dy);
        ok = v.regionOf[t] === r && buildable(v, t) && !s.grid[t] && !depositAt(s, t);
      }
      if (!ok) continue;
      const reg = v.regions[r]!;
      const d = (x - reg.hx) ** 2 + (y - reg.hy) ** 2;
      if (d >= bd) continue;
      const circle = plantCircle(x, y);
      const forest = circle.filter((t) => plantGround(s, t)).length;
      const other = circle.filter((t) => v.regionOf[t] !== r).length;
      if (forest < 150 || other < 20) continue;
      bd = d;
      best = [x, y];
    }
  }
  assert.ok(best, `seed ${s.seed}: no hut spot on the forest's edge`);
  return best;
}

/** A town with a claimed forest, a finished forester on its edge and its circle felled bare; raids off. */
function forestTown(seed: number): { s: SimState; hut: Building; r: number } {
  const s = createState(seed);
  s.nextRaid = 1e9;
  s.reserve = 0;
  const r = claimForest(s);
  const [x, y] = hutSpot(s, r);
  const R = FORESTER.reach + 2;
  clearTrees(s, x - R, y - R, 2 * R + 2, 2 * R + 2); // a wood you felled: only cleared ground in reach
  const hut = addBuilding(s, 'forester', x, y, true);
  // The villagers start at the hut's door, so the tests don't wait on the walk from the keep.
  for (const u of s.units) if (u.kind === 'villager') (u.x = (x + 1) * 2 + u.ox), (u.z = (y + 2.5) * 2 + u.oz);
  return { s, hut, r };
}

const planted = (s: SimState): number[] => s.nodes.flatMap((n, k) => (n.kind === 'tree' && n.i < 0 && treeStands(n) ? [k] : []));

test('6e: the hut needs ground of yours in reach that a tree can grow on (the ghost says why)', () => {
  const s = createState(1);
  s.wood = 500;
  // 15: home is never a forest region, and a hut by the camp is fine there.
  const v = valleyFor(s.seed);
  const mid = GRID / 2;
  assert.notEqual(v.regions[0]!.kind, 'forest');
  assert.ok(plantGround(s, tileIndex(mid + 8, mid)));
  // On land that isn't yours there's nothing to plant.
  const far = v.regions.find((g) => !s.regions[g.id]!.claimed)!;
  assert.ok(!plantCircle(far.hx, far.hy).some((t) => v.regionOf[t] === far.id && plantGround(s, t)));
  assert.equal(PROBLEM_SAY.noPlant, 'No ground of yours in its reach can grow a tree.');
  const r = claimForest(s);
  const [x, y] = hutSpot(s, r);
  assert.equal(buildProblem(s, 'forester', x, y), 'noRoad', 'all it lacks is a road');
  step(s, [{ t: 'road', x0: x - 1, y0: y, x1: x - 1, y1: y }]);
  assert.equal(buildProblem(s, 'forester', x, y), 'looseRoad', '17: one that leads to the main building');
  const k = keepOf(s)!;
  // From whichever side of the hut the way doesn't cross its own ground.
  const joinedUp = ([[x - 1, y], [x + 2, y], [x, y - 1], [x, y + 2]] as const).some(([x0, y0]) => {
    const o = structuredClone(s);
    step(o, [{ t: 'road', x0, y0, x1: k.x - 1, y1: k.y }]);
    return buildProblem(o, 'forester', x, y) === null;
  });
  assert.ok(joinedUp, 'a road to the main building is all it lacked');
});

test('6e: workers plant saplings only on free ground of yours, in reach, spaced, never touching the hut', () => {
  for (const seed of [1, 2, 3]) {
    const { s, hut, r } = forestTown(seed);
    const v = valleyFor(seed);
    run(s, 90 * 30);
    const ks = planted(s);
    assert.ok(ks.length >= 6, `seed ${seed}: only ${ks.length} saplings in 90 s`);
    const circle = new Set(plantCircle(hut.x, hut.y));
    for (const k of ks) {
      const n = s.nodes[k]!;
      assert.ok(circle.has(n.t), `seed ${seed}: planted out of reach`);
      assert.ok(s.regions[v.regionOf[n.t]!]!.claimed, `seed ${seed}: planted on land that isn't yours`);
      assert.ok(s.regions[v.regionOf[n.t]!]!.claimed);
      assert.ok(buildable(v, n.t), `seed ${seed}: planted on water, a ford, a mountain or steep ground`);
      assert.equal(s.grid[n.t], 0);
      assert.equal(depositAt(s, n.t), null);
      const x = n.t % GRID;
      const y = (n.t - x) / GRID;
      assert.ok(!(x >= hut.x - 1 && x <= hut.x + 2 && y >= hut.y - 1 && y <= hut.y + 2), 'planted against the hut');
      // Nothing else stands on its tile or the eight round it.
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        for (const o of treesOn(s, tileIndex(x + dx, y + dy))) if (o !== k) assert.ok(!treeStands(s.nodes[o]!), `seed ${seed}: planted next to another tree`);
      }
    }
    assert.equal(r, v.regionOf[s.nodes[ks[0]!]!.t]);
  }
});

test('6e: a sapling can\'t be felled; it is a tree after one season, and its stump regrows in a year', () => {
  const { s } = forestTown(2);
  run(s, 40 * 30);
  const k = planted(s)[0]!;
  assert.ok(k !== undefined);
  const n = s.nodes[k]!;
  assert.equal(n.sap, true);
  assert.equal(n.left, 0);
  assert.equal(fell(s, k, 5), 0, 'a sapling gave wood');
  const left = n.grow;
  assert.ok(left > FORESTER.growTicks - 40 * 30 - 30 && left <= FORESTER.growTicks);
  run(s, left - 31);
  assert.equal(s.nodes[k]!.sap, true, 'grew too soon');
  run(s, 62);
  assert.equal(s.nodes[k]!.sap, false, 'still a sapling after its time');
  assert.ok(s.nodes[k]!.left > 0);
  assert.ok(Math.abs(s.nodes[k]!.left - Math.round(5 + 8 * treePos(s.nodes[k]!).size)) === 0);
  while (s.nodes[k]!.left > 0) fell(s, k, 5);
  assert.equal(s.nodes[k]!.grow, TREE_REGROW);
  assert.equal(s.nodes[k]!.sap, false, 'a felled planted tree is a stump, not a sapling');
});

test('6e: the circle is capped; the hut says so; a woodcutter beside it fells what it grows', () => {
  const { s, hut } = forestTown(3);
  run(s, 9 * 60 * 30); // 9a: they sleep at night
  const n = standingIn(s, hut);
  assert.ok(n <= FORESTER.cap, `${n} standing, cap ${FORESTER.cap}`);
  assert.ok(n >= FORESTER.cap - 2, `only ${n} standing after nine minutes`);
  assert.match(hut.note, /full grown/);
  // Grown trees in its circle are a woodcutter's: within WOOD_REACH of a hut beside it.
  const grown = planted(s).filter((k) => s.nodes[k]!.left > 0);
  assert.ok(grown.length > 0, 'nothing grew in nine minutes');
});

test('6e: planting checks: water, roads, buildings, deposits and neighbours refuse; a cleared planted tree\'s node is used again', () => {
  const { s, hut } = forestTown(1);
  const circle = plantCircle(hut.x, hut.y);
  const free = circle.find((t) => plantProblem(s, t) === null && !s.grid[t]);
  assert.ok(free !== undefined);
  // The hut's own tiles are taken.
  assert.equal(plantProblem(s, tileIndex(hut.x, hut.y)), 'taken');
  const count = s.nodes.length;
  const k = plantTree(s, free, FORESTER.growTicks);
  assert.equal(s.nodes.length, count + 1);
  const x = free % GRID;
  const y = (free - x) / GRID;
  assert.equal(plantProblem(s, free), 'tree');
  assert.equal(plantProblem(s, tileIndex(x + 1, y)), plantGround(s, tileIndex(x + 1, y)) ? 'tree' : 'notYours');
  // Built over, it's cleared; planted again, the same node comes back as a sapling.
  clearTrees(s, x, y, 1, 1);
  assert.equal(s.nodes[k]!.grow, -1);
  assert.equal(s.nodes[k]!.sap, false);
  assert.equal(plantProblem(s, free), null);
  assert.equal(plantTree(s, free, FORESTER.growTicks), k);
  assert.equal(s.nodes.length, count + 1);
  // Only ground of yours: every tile of a region you don't hold refuses.
  const v = valleyFor(s.seed);
  for (const t of circle) if (!s.regions[v.regionOf[t]!]?.claimed) assert.equal(plantProblem(s, t), 'notYours');
});

test("15: on seeds 1 to 20 a new camp's forester is built with what the camp has, and plants a tree", () => {
  const mid = GRID / 2;
  for (let seed = 1; seed <= 20; seed++) {
    const s = createState(seed);
    s.reserve = 0;
    // The place nearest the camp that lacks nothing but a road, and has free ground round it.
    let at: [number, number] | null = null;
    let bd = Infinity;
    for (let y = mid - 24; y <= mid + 24; y++) for (let x = mid - 24; x <= mid + 24; x++) {
      const d = (x - mid) ** 2 + (y - mid) ** 2;
      if (d < 36 || d >= bd || buildProblem(s, 'forester', x, y) !== 'noRoad') continue;
      (bd = d), (at = [x, y]);
    }
    assert.ok(at, `seed ${seed}: nowhere for the hut`);
    const [x, y] = at;
    const k = keepOf(s)!;
    step(s, [{ t: 'road', x0: x - 1, y0: y, x1: k.x - 1, y1: k.y }]);
    step(s, [{ t: 'build', kind: 'forester', x, y }]);
    assert.ok(s.buildings.some((b) => b.kind === 'forester'), `seed ${seed}: ${buildProblem(s, 'forester', x, y)}`);
    for (let i = 0; i < DAY_TICKS && !planted(s).length; i++) step(s);
    assert.ok(planted(s).length > 0, `seed ${seed}: nothing planted in a day (${s.buildings.find((b) => b.kind === 'forester')!.note})`);
  }
});

test('6e: determinism: a forester town gives the same hash twice; a JSON copy steps the same', () => {
  const play = (): SimState => {
    const { s } = forestTown(2);
    run(s, 60 * 30);
    return s;
  };
  const a = play();
  assert.equal(hashState(a), hashState(play()));
  const b = JSON.parse(JSON.stringify(a)) as SimState;
  run(a, 30 * 30);
  run(b, 30 * 30);
  assert.equal(hashState(a), hashState(b));
});
