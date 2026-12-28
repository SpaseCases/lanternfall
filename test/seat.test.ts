// 7f: a small start. The main building's levels (camp, hall, manor, keep), raising it, the
// region cap, what each level unlocks, the rising cost of outposts, losing at any level,
// spoils from camps and raids, and the first raid in the first autumn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, DAYS_PER_SEASON, FIRST_RAID_DAY, FIRST_RAID_SIZE, LEVELS, SEAT, SPOILS, TICK_HZ, raidPlan, type BuildableKind, type Level } from '../src/sim/config.ts';
import { buildProblem } from '../src/sim/build.ts';
import { seasonOf, tickAt } from '../src/sim/clock.ts';
import { damageBuilding } from '../src/sim/combat.ts';
import { finishAll, villagerCount } from '../src/sim/economy.ts';
import { keepOf } from '../src/sim/grid.ts';
import { campSpoils, costOf, lockedBy, raiseProblem, raidSpoils, regionCap, regionsHeld, seatLevel, stoneLocked } from '../src/sim/seat.ts';
import { step } from '../src/sim/sim.ts';
import { addVillager, createState } from '../src/sim/state.ts';
import { landProblem, valleyOf } from '../src/sim/territory.ts';
import { testTown } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';

function run(s: SimState, ticks: number): SimState {
  for (let i = 0; i < ticks; i++) step(s, []);
  return s;
}

/** A new town with raids far off, plenty of goods, and the people for every level (15). */
function richTown(seed: number): SimState {
  const s = createState(seed);
  s.nextRaid = 1e12;
  s.wood = s.stone = 5000;
  s.gold = 5000;
  while (villagerCount(s) < SEAT.raise[3].people) addVillager(s);
  return s;
}

/** Raises the main building one level and finishes it. */
function raiseNow(s: SimState): void {
  step(s, [{ t: 'raise' }]);
  finishAll(s);
}

/** The first corner near region r's heart where `kind` can go, or null. */
function spotIn(s: SimState, r: number, kind: BuildableKind): [number, number] | null {
  const reg = valleyOf(s).regions[r]!;
  for (let d = 0; d < 80; d++) {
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

/** An unclaimed, camp-free region beside the town's land, or -1. */
function freeNeighbour(s: SimState): number {
  const v = valleyOf(s);
  for (const reg of v.regions) {
    const st = s.regions[reg.id]!;
    if (st.claimed || st.outpost >= 0 || st.camp === 'held') continue;
    if (!reg.neighbours.some((n) => s.regions[n]!.claimed)) continue;
    st.revealed = true; // 7h: as if scouted
    if (spotIn(s, reg.id, 'outpost')) return reg.id;
  }
  return -1;
}

/** Claims a free neighbour with a finished outpost; returns its region or -1. */
function claimOne(s: SimState): number {
  const r = freeNeighbour(s);
  if (r < 0) return -1;
  const at = spotIn(s, r, 'outpost')!;
  step(s, [{ t: 'build', kind: 'outpost', x: at[0], y: at[1] }]);
  finishAll(s);
  return r;
}

test('7f start: a camp in the home region alone, with the camp hp, and no outposts', () => {
  for (const seed of [1, 2, 3]) {
    const s = createState(seed);
    const k = keepOf(s)!;
    assert.equal(seatLevel(s), 0);
    assert.equal(k.hp, SEAT.hp[0]);
    assert.equal(regionsHeld(s), 1);
    assert.ok(s.regions[0]!.claimed);
    assert.equal(s.buildings.filter((b) => b.kind === 'outpost').length, 0);
    assert.equal(regionCap(s), 1);
  }
  // A scripted test town is a full keep and ignores levels.
  const t = testTown(3);
  assert.equal(keepOf(t)!.hp, SEAT.hp[3]);
  assert.equal(lockedBy(t, 'mine'), null);
  assert.equal(stoneLocked(t), false);
});

test('7f raise: costs the next level, builds as a site round the old level, then adds hp and the region cap', () => {
  const s = richTown(4);
  const k = keepOf(s)!;
  const before = { wood: s.wood, stone: s.stone, gold: s.gold };
  step(s, [{ t: 'raise' }]);
  const c = SEAT.raise[1];
  assert.equal(s.wood, before.wood - c.wood);
  assert.equal(s.stone, before.stone - c.stone);
  assert.ok(k.work > 0, 'a raise is a build site');
  assert.equal(seatLevel(s), 0, 'the camp still counts until the hall is done');
  assert.equal(raiseProblem(s), 'raising');
  step(s, [{ t: 'raise' }]);
  assert.equal(k.grade, 1, 'a second raise while building is refused');
  finishAll(s);
  assert.equal(seatLevel(s), 1);
  assert.equal(regionCap(s), SEAT.regions[1]);
  assert.ok(s.events.some((e) => e.type === 'raised'));
  raiseNow(s);
  raiseNow(s);
  assert.equal(seatLevel(s), 3);
  assert.equal(k.hp, SEAT.hp[3]);
  assert.equal(raiseProblem(s), 'top');
  // Not enough goods: refused, nothing paid.
  const poor = createState(4);
  poor.wood = 10;
  const w = poor.wood;
  step(poor, [{ t: 'raise' }]);
  assert.equal(poor.wood, w);
  assert.equal(keepOf(poor)!.grade, 0);
  assert.equal(raiseProblem(poor), 'wood');
});

test('15 raise: a hall also needs 8 people, a manor 16, a keep 30', () => {
  assert.deepEqual(SEAT.raise.map((r) => r.people), [0, 8, 16, 30]);
  const s = createState(4);
  s.nextRaid = 1e12;
  for (const next of [1, 2, 3] as const) {
    s.wood = s.stone = s.gold = 5000;
    while (villagerCount(s) < SEAT.raise[next].people - 1) addVillager(s);
    assert.equal(raiseProblem(s), 'people', `one short of a ${SEAT.names[next]}`);
    step(s, [{ t: 'raise' }]);
    assert.equal(s.wood, 5000, 'nothing is paid');
    assert.ok(s.events.some((e) => e.type === 'denied' && /people/.test(e.msg)));
    addVillager(s);
    assert.equal(raiseProblem(s), null);
    raiseNow(s);
    assert.equal(seatLevel(s), next);
  }
});

test('7f unlocks: each building waits for its level; stone walls and gates for the hall', () => {
  const s = richTown(5);
  for (const kind of Object.keys(SEAT.unlock) as BuildableKind[]) {
    const need = SEAT.unlock[kind];
    assert.equal(lockedBy(s, kind), need > 0 ? need : null, kind);
  }
  assert.equal(stoneLocked(s), true);
  assert.equal(lockedBy(s, 'tower'), null, 'a camp can build a tower: a palisade and one tower hold the first raid');
  const at = spotIn(s, 0, 'house')!;
  assert.equal(lockedBy(s, 'quarry'), null, '15: a camp can dig for its stone');
  assert.notEqual(buildProblem(s, 'quarry', at[0], at[1]), 'locked');
  assert.equal(buildProblem(s, 'market', at[0], at[1]), 'locked');
  raiseNow(s);
  assert.equal(lockedBy(s, 'market'), null);
  assert.equal(lockedBy(s, 'mine'), 2);
  assert.equal(stoneLocked(s), false);
  raiseNow(s);
  for (const kind of Object.keys(SEAT.unlock) as BuildableKind[]) assert.equal(lockedBy(s, kind), null, kind);
});

test('7f region cap: a camp holds one region, a hall three; a raise lets you hold more', () => {
  const s = richTown(6);
  assert.equal(regionCap(s), 1);
  assert.equal(freeNeighbour(s), -1, 'a camp claims nothing (outposts wait for the hall)');
  raiseNow(s); // hall: outposts unlocked, cap 3
  let claimed = 0;
  for (let i = 0; i < 4; i++) if (claimOne(s) >= 0) claimed++;
  assert.equal(claimed, SEAT.regions[1] - 1, 'two outposts beside the home region, then the cap');
  assert.equal(regionsHeld(s), SEAT.regions[1]);
  assert.equal(freeNeighbour(s), -1, 'no region can be claimed at the cap');
  // A spot a manor could claim: at the hall the land rule says why it can't.
  const k = keepOf(s)!;
  k.grade = 2;
  const r = freeNeighbour(s);
  assert.ok(r >= 0);
  const at = spotIn(s, r, 'outpost')!;
  k.grade = 1;
  assert.equal(landProblem(s, 'outpost', at[0], at[1]), 'cap', 'the land rule says why');
  raiseNow(s); // manor: cap 7
  assert.ok(claimOne(s) >= 0, 'the manor holds more');
});

test('7f outposts: each one beyond the home region costs half again more than the first', () => {
  const s = richTown(7);
  raiseNow(s);
  const base = BUILDINGS.outpost;
  assert.deepEqual(costOf(s, 'outpost'), { wood: base.wood, stone: base.stone });
  const wood0 = s.wood;
  claimOne(s);
  assert.equal(s.wood, wood0 - base.wood);
  const second = costOf(s, 'outpost');
  assert.equal(second.wood, Math.round(base.wood * (1 + SEAT.outpostRise)));
  claimOne(s);
  assert.equal(costOf(s, 'outpost').wood, Math.round(base.wood * (1 + 2 * SEAT.outpostRise)));
  // Other buildings cost what they always did.
  assert.deepEqual(costOf(s, 'house'), { wood: BUILDINGS.house.wood, stone: BUILDINGS.house.stone });
});

test('7f losing: the main building falling loses the game at every level', () => {
  for (let level = 0; level <= 3; level++) {
    const s = richTown(8);
    for (let i = 0; i < level; i++) raiseNow(s);
    assert.equal(seatLevel(s), level);
    const k = keepOf(s)!;
    assert.equal(k.hp, SEAT.hp[level]);
    damageBuilding(s, k, k.hp + 1);
    assert.equal(s.outcome, 'lost', `lost at level ${level}`);
    assert.ok(s.events.some((e) => e.type === 'keepFallen' && e.msg.includes(SEAT.names[level]!)));
  }
});

test('7f spoils: a camp pays gold and food (outer camps more); a beaten raid pays gold, stone and weapons', () => {
  const s = createState(9);
  const v = valleyOf(s);
  const near = v.regions[0]!.neighbours[0]!;
  const a = campSpoils(s, near);
  assert.equal(a.gold, SPOILS.campGold[0]);
  assert.equal(a.food, SPOILS.campFood[0]);
  let most = a;
  for (const reg of v.regions) {
    const sp = campSpoils(s, reg.id);
    assert.ok(sp.gold >= SPOILS.campGold[0] && sp.gold <= SPOILS.campGold[1]);
    if (sp.gold > most.gold) most = sp;
  }
  assert.ok(most.gold > a.gold, 'some camp further out pays more');
  assert.deepEqual(raidSpoils(5), { gold: 5 * SPOILS.raidGold, stone: 5 * SPOILS.raidStone, weapons: 1 });
  assert.deepEqual(raidSpoils(12), { gold: 12 * SPOILS.raidGold, stone: 12 * SPOILS.raidStone, weapons: 2 });

  // Clearing a camp puts its spoils in the stores.
  const t = richTown(9);
  const camp = valleyOf(t).regions.find((g) => t.regions[g.id]!.camp === 'held' && !t.warlords.some((w) => w.region === g.id))!;
  const want = campSpoils(t, camp.id);
  const g0 = t.gold;
  t.veg = 0;
  step(t, [{ t: 'clearCamp', region: camp.id }]);
  step(t, []);
  assert.equal(t.regions[camp.id]!.camp, 'cleared');
  assert.equal(t.gold, g0 + want.gold);
  assert.ok(t.veg > 0 && t.veg <= want.food);
  assert.ok(t.events.some((e) => e.type === 'campCleared' && e.msg.includes(`${want.gold} gold`)));
});

test('7f raids: the first comes on the first day of the first autumn, small and by day; the schedule follows', () => {
  const p0 = raidPlan(0);
  assert.equal(p0.day, FIRST_RAID_DAY);
  assert.equal(p0.size, FIRST_RAID_SIZE);
  assert.equal(seasonOf(tickAt(p0.day, p0.hour)), 'autumn');
  assert.equal(seasonOf(tickAt(p0.day - 1, 23)), 'summer');
  assert.equal(FIRST_RAID_DAY, 2 * DAYS_PER_SEASON);
  for (let i = 1; i < 6; i++) assert.ok(raidPlan(i).day > raidPlan(i - 1).day || raidPlan(i).hour > raidPlan(i - 1).hour);
  // Nothing comes before it in a new town; it makes for the camp.
  const s = createState(10);
  run(s, tickAt(p0.day, 0) - 1);
  assert.equal(s.raids.length, 0, 'spring and summer of year 1 are safe');
  run(s, tickAt(p0.day, p0.hour) + 1 - s.tick); // 28: with far to walk it sets out before its hour
  assert.equal(s.raids.length, 1);
  assert.equal(s.raids[0]!.night, false);
  assert.equal(s.raids[0]!.size, FIRST_RAID_SIZE);
  assert.equal(s.raids[0]!.target, keepOf(s)!.id);
  // Beaten: the stores get its spoils (9l: stone too, so a town that spent its first stone can still raise a hall).
  const g0 = s.gold;
  s.stone = 0;
  for (const u of s.units) if (u.raid === s.raids[0]!.id) u.hp = 0;
  run(s, TICK_HZ);
  assert.ok(s.raids[0]!.done);
  assert.equal(s.gold - g0 >= raidSpoils(FIRST_RAID_SIZE).gold, true);
  assert.equal(s.stone, raidSpoils(FIRST_RAID_SIZE).stone);
});

test('9l: every level starts with the stone for a hall ', () => {
  for (const level of Object.keys(LEVELS) as Level[]) assert.ok(createState(9, { level }).stone >= SEAT.raise[1].stone, level);
});
