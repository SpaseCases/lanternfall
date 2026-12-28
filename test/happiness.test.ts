// 9c: happiness, wells, church, brewery and tavern, taxes, and what the ground does to a field.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from '../src/sim/build.ts';
import { tickAt } from '../src/sim/clock.ts';
import { ALE, AREA, BUILDINGS, DAY_TICKS, DAYS_PER_SEASON, GRAND, GRID, GROUND, MOOD, MOOD_PARTS, REFUND, WELL, type BuildingKind } from '../src/sim/config.ts';
import { finishAll, housingCap } from '../src/sim/economy.ts';
import { walledIn } from '../src/sim/enclosed.ts';
import { cropMax, fieldGround, starterField } from '../src/sim/fields.ts';
import { setAlight } from '../src/sim/fire.ts';
import { buildingCentre, keepOf } from '../src/sim/grid.ts';
import { areaOf, enlarge, grandProblem } from '../src/sim/grand.ts';
import { hasWater, homesOf, moodNow, moodSpeed, smallTown, stepMood, taverns, workPace } from '../src/sim/happiness.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { clearTrees } from '../src/sim/nodes.ts';
import { buildRoad } from '../src/sim/roadWay.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addVillager, createState } from '../src/sim/state.ts';
import { valleyOf } from '../src/sim/territory.ts';
import { maxHp } from '../src/sim/walls.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { fieldSays } from '../src/ui/foodWords.ts';
import { moodDoes, moodRows, moodWord, servesSays } from '../src/ui/moodWords.ts';

const MID = GRID / 2;

/** A cleared scripted town with `houses` full houses in a row north of the keep. */
function town(houses = 10, seed = 5): SimState {
  const s = createState(seed, { territory: false });
  s.nextRaid = 1e9;
  clearTrees(s, MID - 40, MID - 40, 80, 80);
  s.nodes = s.nodes.filter((n) => n.kind === 'tree');
  s.nodeRev++;
  s.bushes = [];
  s.wood = s.stone = s.veg = 240;
  for (let i = 0; i < houses; i++) {
    const h = addBuilding(s, 'house', MID - 15 + i * 3, MID - 8, true);
    for (let k = 0; k < 2; k++) addVillager(s).home = h.id;
  }
  return s;
}
/** Puts up a finished building with its people in it. */
function staffed(s: SimState, kind: BuildingKind, x: number, y: number): Building {
  const b = addBuilding(s, kind, x, y, true);
  const free = s.units.filter((u) => u.kind === 'villager' && u.job < 0);
  for (let i = 0; i < BUILDINGS[kind].workers; i++) (free[i]!.job = b.id), b.workers.push(free[i]!.id);
  return b;
}
const days = (s: SimState, n: number): void => {
  for (let i = 0; i < n * DAY_TICKS; i++) step(s);
};

test('the parts add up to 100, and each one rises with what it is about', () => {
  assert.equal(MOOD_PARTS.reduce((a, p) => a + MOOD.parts[p], 0), 100);
  const s = town();
  const part = (p: (typeof MOOD_PARTS)[number]): number => moodNow(s).parts[p];
  assert.equal(homesOf(s).reduce((a, h) => a + h.folk, 0), 24);
  assert.deepEqual(moodNow(s).parts, { food: 5, water: 0, church: 0, tavern: 0, wares: 0, burials: 10, homes: 0, warmth: 5, safety: 0, streets: 0, taxes: 2.5 });
  s.bread = s.berries = 240;
  assert.equal(part('food'), 15);
  addBuilding(s, 'well', MID, MID - 5, true);
  assert.ok(part('water') > 0 && part('water') < 15, 'a well serves those near it');
  addBuilding(s, 'well', MID - 14, MID - 5, true);
  addBuilding(s, 'well', MID + 12, MID - 5, true);
  assert.equal(part('water'), 15);
  const church = addBuilding(s, 'church', MID + 1, MID - 14, true);
  assert.equal(part('church'), 0, 'no priest');
  church.workers.push(s.units.find((u) => u.kind === 'villager')!.id);
  assert.ok(part('church') > 11);
  const inn = staffed(s, 'tavern', MID - 5, MID - 14);
  assert.equal(part('tavern'), 0, 'no ale');
  inn.held = 2;
  assert.ok(part('tavern') > 11);
  addBuilding(s, 'tower', MID, MID - 6, true);
  assert.ok(part('safety') > 0 && part('safety') <= 5, 'a tower is half of it');
  for (let x = MID - 16; x < MID + 16; x++) buildRoad(s, x, MID - 10, x, MID - 10);
  const dark = part('streets');
  for (let x = MID - 16; x < MID + 16; x += 4) addBuilding(s, 'lamp', x, MID - 11, true);
  assert.ok(part('streets') > dark && part('streets') > 4, `${dark} to ${part('streets')}`);
  s.tax = 0;
  assert.equal(part('taxes'), 5);
  s.tax = 2;
  assert.equal(part('taxes'), 0);
  s.tick = tickAt(DAYS_PER_SEASON * 3, 9);
  const cool = part('warmth');
  for (const b of s.buildings) b.fuel = 4;
  assert.ok(cool < 5 && part('warmth') === 5, 'firewood at home');
  s.wood = 0;
  for (const b of s.buildings) b.fuel = 0;
  assert.equal(part('warmth'), 0);
});

test('a ring of walls makes the homes inside feel safe; a gap in it does not', () => {
  const s = town(0);
  const k = keepOf(s)!;
  for (let i = -3; i <= 5; i++) for (const [x, y] of [[k.x + i, k.y - 3], [k.x + i, k.y + 5], [k.x - 3, k.y + i], [k.x + 5, k.y + i]] as const) {
    if (!s.grid[y * GRID + x]) addBuilding(s, x === k.x && y === k.y + 5 ? 'gate' : 'wall', x, y, true);
  }
  assert.equal(walledIn(s)[k.y * GRID + k.x], 1);
  assert.equal(walledIn(s)[(k.y - 6) * GRID + k.x], 0);
  assert.equal(moodNow(s).parts.safety, 2.5);
  const gap = s.buildings.find((b) => b.kind === 'wall')!;
  step(s, [{ t: 'demolish', x: gap.x, y: gap.y }]);
  // A corner is no way in; the middle of a side is.
  const side = s.buildings.find((b) => b.kind === 'wall' && b.x === k.x - 3 && b.y === k.y)!;
  step(s, [{ t: 'demolish', x: side.x, y: side.y }]);
  assert.equal(moodNow(s).parts.safety, 0);
});

test('a small town is content with little, a bigger one is not', () => {
  assert.equal(smallTown(4), 45);
  assert.ok(smallTown(14) < 30 && smallTown(14) > 0);
  assert.equal(smallTown(24), 0);
  assert.equal(moodNow(town(0)).score, 45);
  assert.equal(moodNow(town(10)).score, 23);
});

test('above 60 work is faster and settlers come sooner, below 30 it is slower', () => {
  const s = town();
  const pace = [[80, 1.15], [60, 1], [30, 1], [29, 0.85]] as const;
  for (const [score, want] of pace) (s.mood.score = score), assert.equal(moodSpeed(s), want);
  const born = (score: number): number => {
    const t = town(1);
    addBuilding(t, 'house', MID + 3, MID + 6, true);
    assert.ok(housingCap(t) > 6);
    t.mood.score = score;
    const n = t.units.length;
    for (let i = 1; i < DAY_TICKS; i++) if (step(t), t.units.length > n) return i;
    return Infinity;
  };
  assert.equal(born(80), Math.round(born(50) * MOOD.sooner));
  // Water speeds the bakery and the brewery, nothing else.
  s.mood.score = 50;
  const b = addBuilding(s, 'brewery', MID + 6, MID + 6, true);
  const m = addBuilding(s, 'windmill', MID + 9, MID + 6, true);
  assert.equal(workPace(s, b), 1);
  addBuilding(s, 'well', MID + 8, MID + 9, true);
  assert.ok(hasWater(s, b));
  assert.equal(workPace(s, b), WELL.work);
  assert.equal(workPace(s, m), 1);
});

test('a very unhappy town loses a villager a dawn after three days, a middling one nobody', () => {
  const s = town();
  s.tax = 2;
  s.veg = 0; // stepMood alone: nobody eats here
  s.tick = tickAt(DAYS_PER_SEASON * 3, 9);
  s.wood = 0;
  assert.deepEqual([stepMood(s), stepMood(s), stepMood(s), stepMood(s)], [false, false, true, true]);
  s.veg = 240;
  s.wood = 240;
  s.tax = 1;
  assert.equal(stepMood(s), false);
  assert.equal(s.mood.low, 0);
  // No church, no tavern, nothing but vegetables, for five days: a low score, and everyone stays.
  const t = town();
  t.veg = 1000;
  t.wood = 1000;
  const n = t.units.length;
  days(t, 5);
  assert.ok(t.mood.score < MOOD.low && t.mood.score >= MOOD.leave, `${t.mood.score}`);
  assert.equal(t.stats.villagersLeft, 0);
  assert.equal(t.units.length, n);
});

test('taxes: 0, 1 or 2 gold for each fed villager', () => {
  const take = (level: number): number => {
    const s = town(0);
    step(s, [{ t: 'tax', level }]);
    days(s, 1);
    return s.gold;
  };
  assert.deepEqual([0, 1, 2].map(take), [0, 4, 8]);
});

test('barley becomes ale, the keeper fetches it, and the homes in reach drink it', () => {
  const s = town();
  addBuilding(s, 'brewery', MID + 4, MID + 4, true);
  const inn = addBuilding(s, 'tavern', MID - 5, MID - 14, true);
  s.barley = 40;
  s.veg = 1000;
  step(s, [{ t: 'reserve', n: 0 }]);
  days(s, 2);
  assert.ok(s.stats.made.ale > 0 && s.stats.made.ale % 16 === 0, `${s.stats.made.ale}`);
  assert.ok(s.ale < s.stats.made.ale - s.stats.spoiled.ale, 'some went to the tavern');
  const [bar] = taverns(s);
  assert.ok(bar!.homes.length > 5 && bar!.need === Math.ceil(bar!.homes.length / ALE.homes));
  assert.ok(bar!.pours);
  const had = inn.held;
  stepMood(s);
  assert.equal(inn.held, had - bar!.need / ALE.cask);
});

test('a well near a fire puts it out about three times as fast', () => {
  const secs = (well: boolean): number => {
    const s = town(6);
    const h = s.buildings.find((b) => b.kind === 'house')!;
    if (well) addBuilding(s, 'well', h.x + 4, h.y - 3, true);
    const c = buildingCentre(h);
    s.tick = tickAt(1, 9);
    setAlight(s, c.x, c.z, 0.5);
    let i = 0;
    while (s.buildings.some((b) => b.fire > 0) && i < 20 * 300) step(s), i++;
    assert.ok(s.buildings.includes(h) || !well, 'saved');
    return i;
  };
  const far = secs(false);
  const near = secs(true);
  assert.ok(near * 2 < far, `${near} ticks by the well, ${far} without`);
});

test('a field bears by its ground: open, crowded, walled in, river meadow', () => {
  const s = town(0);
  const farm = addBuilding(s, 'farm', MID + 14, MID + 14, true);
  const f = starterField(s, farm)!;
  const full = cropMax(s, f);
  assert.equal(fieldGround(s, f).share, 1);
  addBuilding(s, 'windmill', farm.x + 3, farm.y, true);
  assert.equal(cropMax(s, f), full, 'farm buildings crowd nobody');
  addBuilding(s, 'house', f.x, f.y + 5, true);
  addBuilding(s, 'house', f.x + 3, f.y + 5, true);
  assert.equal(cropMax(s, f), Math.round(full * 0.8));
  for (let i = 0; i < 4; i++) addBuilding(s, 'house', f.x - 3 - (i % 2) * 2, f.y + i * 2 - 2, true);
  assert.equal(fieldGround(s, f).share, GROUND.least);
  // In the real valley a river meadow bears a quarter more.
  const v = createState(3);
  let seen = false;
  for (let y = 40; y < GRID - 40 && !seen; y += 6) for (let x = 40; x < GRID - 40; x += 6) if (fieldGround(v, { x, y, w: 3, h: 3 }).meadow) {
    assert.equal(fieldGround(v, { x, y, w: 3, h: 3 }).share, GROUND.meadow);
    seen = true;
    break;
  }
  assert.ok(seen, 'a meadow somewhere');
});

test('same seed, same town, also over a save; an older save is refused', () => {
  const make = (): SimState => {
    const s = town();
    addBuilding(s, 'brewery', MID + 4, MID + 4, true);
    addBuilding(s, 'tavern', MID - 5, MID - 14, true);
    addBuilding(s, 'church', MID + 1, MID - 14, true);
    s.barley = 80;
    return s;
  };
  const a = make();
  let b = make();
  for (let i = 0; i < DAY_TICKS * 1.5; i++) {
    step(a);
    step(b);
    if (i === DAY_TICKS) b = migrate(JSON.parse(JSON.stringify(b)));
  }
  assert.equal(hashState(a), hashState(b));
  assert.throws(() => migrate({ ...JSON.parse(JSON.stringify(a)), version: 30 }), /older version/);
});

test('the church waits for a hall, a well does not', () => {
  const s = createState(3);
  const k = keepOf(s)!;
  s.stone = s.wood = 500;
  build(s, 'church', k.x + 5, k.y + 5);
  assert.ok(!s.buildings.some((b) => b.kind === 'church'));
  for (let x = k.x + 5; x < k.x + 12 && !s.buildings.some((b) => b.kind === 'well'); x++) build(s, 'well', x, k.y + 6);
  assert.ok(s.buildings.some((b) => b.kind === 'well'));
  assert.ok(AREA.church > AREA.tavern && AREA.tavern > AREA.well);
});

test('a manor turns a church or tavern into the grand one: further, sturdier, closed while it is built', () => {
  const s = town();
  const church = staffed(s, 'church', MID + 1, MID - 14);
  const { x, y } = church;
  s.wood = s.stone = 1000;
  s.territory = true;
  s.regions = valleyOf(s).regions.map(() => ({ claimed: true, outpost: -1, camp: 'none', revealed: true, lost: -1 })); // 28: all of it the town's
  keepOf(s)!.grade = 1;
  assert.equal(grandProblem(s, church), 'locked');
  step(s, [{ t: 'upgrade', x, y }]);
  assert.equal(church.grade, 0);
  keepOf(s)!.grade = 2;
  church.hp -= 50;
  const [wood, stone] = [s.wood, s.stone];
  assert.ok(enlarge(s, x, y));
  assert.deepEqual([wood - s.wood, stone - s.stone], [GRAND.church.wood, GRAND.church.stone]);
  assert.equal(moodNow(s).parts.church, 0, 'closed while the builders work');
  finishAll(s);
  assert.deepEqual([church.grade, church.hp, maxHp(church)], [1, GRAND.church.hp - 50, GRAND.church.hp]);
  assert.ok(areaOf(church as { kind: 'church'; grade: number }) === GRAND.church.area && GRAND.church.area > AREA.church && GRAND.tavern.area > AREA.tavern);
  assert.equal(moodNow(s).parts.church, 15);
  assert.equal(grandProblem(s, church), 'grand');
  assert.equal(GRAND.church.from, BUILDINGS.church.hp);
  assert.equal(GRAND.tavern.from, BUILDINGS.tavern.hp);
  // Taken down, it gives back part of both prices.
  assert.equal(GRAND.church.level, GRAND.tavern.level);
  const had = s.stone;
  step(s, [{ t: 'demolish', x, y }]);
  assert.equal(s.stone - had, Math.floor(BUILDINGS.church.stone * REFUND) + Math.floor(GRAND.church.stone * REFUND));
});

test('the words: every part says how to raise it, and what the score does', () => {
  const s = town();
  const tip = (part: string): string => moodRows(s).find((r) => r.part === part)!.tip;
  assert.equal(moodRows(s).length, MOOD_PARTS.length);
  assert.equal(tip('water'), 'Build a well near the homes');
  assert.equal(tip('church'), 'Build a church');
  assert.match(tip('tavern'), /tavern, and a brewery/);
  const inn = addBuilding(s, 'tavern', MID - 5, MID - 14, true);
  assert.match(tip('tavern'), /no keeper/);
  inn.workers.push(s.units.find((u) => u.kind === 'villager')!.id);
  assert.match(tip('tavern'), /No ale: build a brewery/);
  assert.match(servesSays(s, inn), /^Reaches \d+ of 11 homes\. Pours \d ale a day; 0 in the cellar\.$/);
  s.tax = 0;
  assert.equal(tip('taxes'), 'All it can be');
  assert.deepEqual([80, 45, 20, 5].map(moodWord), ['happy', 'content', 'unhappy', 'miserable']);
  s.mood = { score: 10, low: 1, funeral: -1 };
  assert.match(moodDoes(s), /leaving in 2 days/);
  s.mood.low = 3;
  assert.match(moodDoes(s), /every morning/);
  const farm = addBuilding(s, 'farm', MID + 14, MID + 14, true);
  const f = starterField(s, farm)!;
  assert.doesNotMatch(fieldSays(s, f)[2], /Crowded/);
  addBuilding(s, 'house', f.x, f.y + 5, true);
  assert.match(fieldSays(s, f)[2], /^Crowded by the town: 90% of a full crop\./);
});
