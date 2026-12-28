// 28: land worth holding: lost workplaces stop and fall to ruin, land taken back in time loses nothing, and
// raiders set out from land the town doesn't hold, at the same hour as ever.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claimNext } from '../src/sim/bot.ts';
import { tickAt } from '../src/sim/clock.ts';
import { BUILDINGS, DAY_TICKS, GRID, LOST, MARCH, RAID_WARNING, SIM_VERSION, TICK_HZ, type BuildableKind } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { buildProblem } from '../src/sim/build.ts';
import { walledIn } from '../src/sim/enclosed.ts';
import { buildingById } from '../src/sim/field.ts';
import { distToBuilding, tileOfMetres } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { NOT_YOURS } from '../src/sim/landWords.ts';
import { daysLeft, isLost, onLostLand, stoppedIn, worthBack } from '../src/sim/lostLand.ts';
import { migrate } from '../src/sim/migrate.ts';
import { ruinPrice } from '../src/sim/repairs.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState, removeBuilding } from '../src/sim/state.ts';
import { claimedAt, claimStartPair, regionAt, startOutpostSpot, valleyOf } from '../src/sim/territory.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { nextPlan } from '../src/sim/warlords.ts';
import { spent } from '../src/sim/work.ts';
import { demolishSays } from '../src/ui/demolishWords.ts';
import { ruinSays } from '../src/ui/repairWords.ts';

const run = (s: SimState, n: number): void => {
  for (let i = 0; i < n; i++) step(s);
};

/** Region r is the town's, with a finished outpost at its heart. */
function hold(s: SimState, r: number): Building {
  const b = addBuilding(s, 'outpost', ...startOutpostSpot(valleyOf(s), r), true);
  Object.assign(s.regions[r]!, { claimed: true, outpost: b.id, revealed: true, lost: -1 });
  s.territoryRev++;
  return b;
}

/** The nearest spot to (x, y) in region r where `kind` can go. */
function near(s: SimState, kind: BuildableKind, r: number, x: number, y: number): [number, number] {
  for (let d = 4; d < 60; d++)
    for (let ty = y - d; ty <= y + d; ty++)
      for (let tx = x - d; tx <= x + d; tx++) {
        if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) !== d || regionAt(s, tx, ty) !== r || regionAt(s, tx + 3, ty + 3) !== r) continue;
        const p = buildProblem(s, kind, tx, ty);
        if (p === null || p === 'noRoad') return [tx, ty];
      }
  throw new Error(`no room for a ${kind} in region ${r}`);
}

/** A town with a workplace (a mine, or `kind`), a house and a wall in the region it could claim next; quiet and fed. */
function mineTown(seed = 7, kind: BuildableKind = 'mine'): { s: SimState; r: number; out: Building; mine: Building; house: Building; wall: Building } {
  const s = createState(seed, { townEvents: false });
  claimStartPair(s);
  s.nextRaid = 1e12;
  Object.assign(s, { wood: 5000, stone: 5000, veg: 5000 });
  const r = valleyOf(s).next;
  const out = hold(s, r);
  const [x, y] = [out.x, out.y];
  const mine = addBuilding(s, kind, ...near(s, kind, r, x, y), true);
  const house = addBuilding(s, 'house', ...near(s, 'house', r, x, y), true);
  const wall = addBuilding(s, 'wall', ...near(s, 'wall', r, x, y), true);
  return { s, r, out, mine, house, wall };
}

const says = (s: SimState, re: RegExp): boolean => s.events.some((e) => re.test(e.msg));

test('a lost region stops its workplaces and says why; houses and walls stay the town’s; taken back in time it loses nothing', () => {
  const { s, r, out, mine, house, wall } = mineTown();
  step(s);
  assert.equal(isLost(s, mine), false);
  removeBuilding(s, buildingById(s, out.id)!);
  assert.ok(says(s, /is lost: its outpost is gone, and the workplace there stands still\. Take it back within 3 days/));
  assert.ok(s.events.every((e) => e.type !== 'regionLost' || e.at), 'a click on it goes to the land (26)');
  assert.deepEqual(stoppedIn(s, r).map((b) => b.id), [mine.id]);
  assert.ok(isLost(s, mine) && !isLost(s, house));
  assert.equal(spent(s, mine), NOT_YOURS);
  run(s, 3 * TICK_HZ);
  assert.equal(mine.note, NOT_YOURS);
  assert.equal(s.units.filter((u) => u.job === mine.id).length, 0, 'nobody works there');
  assert.ok(!says(s, new RegExp(NOT_YOURS)), 'the message at the loss has said it already');
  s.tick += LOST.ruin - DAY_TICKS;
  hold(s, r);
  run(s, 3 * TICK_HZ);
  assert.notEqual(mine.note, NOT_YOURS);
  assert.equal(daysLeft(s, r), 0);
  s.tick += 2 * DAY_TICKS;
  run(s, 2);
  for (const b of [mine, house, wall]) assert.ok(buildingById(s, b.id), `${b.kind} still stands`);
  assert.equal(s.ruins.length, 0);
});

test('left for a season they fall to ruin, and not a tick before; a warning comes the day before; the ruin costs half, once the land is held again', () => {
  const { s, r, out, mine, house, wall } = mineTown(7, 'smithy');
  step(s);
  removeBuilding(s, buildingById(s, out.id)!);
  const at = s.regions[r]!.lost;
  assert.equal(at, s.tick);
  s.tick = at + LOST.ruin - LOST.warn - 2;
  run(s, 1);
  assert.ok(!says(s, /by this time tomorrow/));
  run(s, 2);
  assert.ok(says(s, /by this time tomorrow/));
  assert.equal(Math.round(daysLeft(s, r)), 1);
  s.tick = at + LOST.ruin - 2;
  run(s, 1);
  assert.ok(buildingById(s, mine.id), 'still there on the last tick of the season');
  run(s, 2);
  assert.equal(buildingById(s, mine.id), null);
  assert.ok(buildingById(s, house.id) && buildingById(s, wall.id), 'a house and a wall stay');
  assert.ok(says(s, /fallen to ruin/));
  const u = s.ruins.find((o) => o.id === mine.id)!;
  assert.ok(u.left && onLostLand(s, u) && worthBack(s, r));
  assert.deepEqual(ruinPrice(s, u), { wood: Math.ceil(BUILDINGS.smithy.wood / 2), stone: Math.ceil(BUILDINGS.smithy.stone / 2) });
  assert.match(ruinSays(s, u), /until an outpost makes the land yours again/);
  assert.equal(buildProblem(s, 'smithy', u.x, u.y), 'unclaimed', 'nobody can build there now');
  hold(s, r);
  addBuilding(s, 'builder', ...near(s, 'builder', r, mine.x, mine.y), true);
  assert.doesNotMatch(ruinSays(s, u), /yours again/);
  run(s, 60 * TICK_HZ);
  assert.ok(!s.ruins.includes(u) && s.buildings.some((b) => b.kind === 'smithy' && b.x === mine.x && b.y === mine.y), 'put up again');
});

test('taking your own outpost down says what you lose', () => {
  const { s, r, out } = mineTown();
  const name = valleyOf(s).regions[r]!.name;
  assert.ok(demolishSays(s, out.x, out.y, false)!.includes(`you lose ${name}, and the workplace there stops`));
});

test('the mayor wins lost land with workplaces back before he claims any new land', () => {
  const { s, r, out } = mineTown();
  step(s);
  removeBuilding(s, buildingById(s, out.id)!);
  finishAll(s);
  // Without the mine his next claim is worked out from the land alone; make that one another region.
  const other = valleyOf(s).regions.find((g) => g.id !== r && !s.regions[g.id]!.claimed && g.neighbours.some((n) => s.regions[n]!.claimed))!;
  const cmds = claimNext(s, other.kind);
  const c = cmds.find((o) => o.t === 'build' && o.kind === 'outpost') as { x: number; y: number } | undefined;
  assert.ok(c, JSON.stringify(cmds));
  assert.equal(regionAt(s, c.x, c.y), r);
});

/** A town that holds its start and `extra` more regions, nearest the keep first (none of them a warlord's). */
function wide(seed: number, extra: number): SimState {
  const s = createState(seed, { townEvents: false });
  claimStartPair(s);
  const v = valleyOf(s);
  const lords = new Set(s.warlords.map((w) => w.region));
  for (let k = 0; k < extra; k++) {
    const next = v.regions
      .filter((g) => !s.regions[g.id]!.claimed && !lords.has(g.id) && g.neighbours.some((n) => s.regions[n]!.claimed))
      .sort((a, b) => Math.hypot(a.hx - GRID / 2, a.hy - GRID / 2) - Math.hypot(b.hx - GRID / 2, b.hy - GRID / 2))[0];
    if (next) hold(s, next.id);
  }
  return s;
}

test('on 20 lands no raider comes out on the town’s land, inside its walls or in sight of it, the horn goes a day before they set out, and they’re there at the hour planned', () => {
  let early = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = wide(seed, seed % 4 === 0 ? 0 : seed % 4 === 1 ? 2 : 5);
    s.nextRaid = [0, 3, 4, 2, 5, 9][seed % 6]!; // the wild's, each warlord's, a siege
    const p = nextPlan(s);
    const at = tickAt(p.day, p.hour);
    const why = `seed ${seed}, raid ${s.nextRaid} (${p.siege ? 'siege' : p.lord || 'the wild'})`;
    s.tick = at - RAID_WARNING - MARCH.most;
    step(s);
    const c = s.muster ?? s.coming;
    assert.ok(c && c.early >= 0 && c.early <= MARCH.most, why);
    early = Math.max(early, c.early);
    s.tick = at - c.early - RAID_WARNING;
    step(s);
    assert.ok(s.coming && !s.muster && says(s, /horn/i), `${why}: the horn, a day before they set out`);
    s.tick = at - c.early - 1;
    run(s, 2);
    const men = s.units.filter((u) => u.raid >= 0);
    assert.ok(men.length > 0, why);
    const ring = walledIn(s);
    for (const u of men) {
      const [x, y] = [tileOfMetres(u.x), tileOfMetres(u.z)];
      assert.ok(!claimedAt(s, x, y) && !ring[y * GRID + x], `${why}: raider ${u.id} came out on the town's land`);
      assert.ok(s.buildings.every((b) => distToBuilding(b, u.x, u.z) > 40), `${why}: raider ${u.id} came out in sight of a building`);
    }
    const raid = s.raids[0]!;
    assert.equal(raid.due, at);
    const target = buildingById(s, raid.target)!;
    const close = p.siege ? 90 : 45;
    let there = -1;
    // The Rider may find nothing outside to plunder and ride off again.
    for (; s.tick < at + DAY_TICKS / 2 && there < 0 && !raid.leaving; step(s)) {
      if (s.tick % TICK_HZ === 0 && s.units.some((u) => u.raid === raid.id && distToBuilding(target, u.x, u.z) < close)) there = s.tick;
    }
    if (raid.leaving) continue;
    assert.ok(there > 0, `${why}: they get there`);
    assert.ok(Math.abs(there - at) < DAY_TICKS / 2, `${why}: ${((there - at) / TICK_HZ).toFixed(0)} s after the hour`);
  }
  assert.ok(early > DAY_TICKS / 5, 'a far march sets out earlier');
});

test('until it’s near or its hour has come, a band on its way sends nobody home', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = wide(seed, 5);
    s.nextRaid = 9;
    const at = tickAt(nextPlan(s).day, nextPlan(s).hour);
    s.tick = at - RAID_WARNING - MARCH.most;
    step(s);
    const { early } = (s.muster ?? s.coming)!;
    if (early < DAY_TICKS / 5) continue;
    s.tick = at - early - RAID_WARNING;
    step(s);
    s.tick = at - early - 1;
    run(s, 2);
    assert.equal(s.raids[0]!.near, false);
    while (!s.raids[0]!.near) step(s);
    const seen = s.units.some((u) => u.raid === s.raids[0]!.id && s.buildings.some((b) => distToBuilding(b, u.x, u.z) < 60));
    assert.ok(seen || s.tick >= at);
    return;
  }
  assert.fail('no long march on 20 lands');
});

test('the same seed plays the same through a loss, a muster and a march; a town saved in version 52 opens', () => {
  const play = (): SimState => {
    const { s, out } = mineTown(3, 'smithy');
    step(s);
    removeBuilding(s, buildingById(s, out.id)!);
    s.nextRaid = 0;
    s.tick = tickAt(nextPlan(s).day, nextPlan(s).hour) - RAID_WARNING - MARCH.most;
    run(s, 20);
    const early = (s.muster ?? s.coming)!.early;
    s.tick = tickAt(nextPlan(s).day, nextPlan(s).hour) - early - RAID_WARNING - 10;
    run(s, 20);
    s.tick += RAID_WARNING - 20;
    run(s, 400);
    return s;
  };
  const a = play();
  assert.equal(hashState(a), hashState(play()));
  assert.equal(hashState(JSON.parse(JSON.stringify(a)) as SimState), hashState(a), 'all of it is in the save');
  const old = JSON.parse(JSON.stringify(createState(5))) as Record<string, unknown> & { regions: { lost?: number }[] };
  delete old.muster;
  for (const r of old.regions) delete r.lost;
  const s = migrate({ ...old, version: 52 } as never) as SimState;
  assert.equal(s.version, SIM_VERSION);
  assert.equal(s.muster, null);
  assert.ok(s.regions.every((r) => typeof r.lost === 'number'));
  const branch = migrate({ ...old, version: 53 } as never) as SimState; // kept by 26's own branch, before 28 was in it
  assert.deepEqual([branch.version, branch.muster, branch.regions], [SIM_VERSION, null, s.regions]);
  run(s, 100);
});
