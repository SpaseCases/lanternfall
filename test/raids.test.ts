// M8: raids and raiders: the horn, the year's raids, difficulty, and how a band fights.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BAND, GRID, LEVELS, MARCH, RAID_WARNING, RAIDERS, START, TICK_HZ, bandMix, raidPlan, type Level, type RaiderRole } from '../src/sim/config.ts';
import { seasonOf, tickAt } from '../src/sim/clock.ts';
import { finishAll } from '../src/sim/economy.ts';
import { distToBuilding, keepOf } from '../src/sim/grid.ts';
import { clearDeposits, clearTrees } from '../src/sim/nodes.ts';
import { onTop } from '../src/sim/walks.ts';
import { comingFrom, newRaid } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addRaider, createState, removeBuilding } from '../src/sim/state.ts';
import { spawnSquad } from '../src/sim/army.ts';
import { testTown } from '../src/sim/town.ts';
import type { Coming, SimState, Unit } from '../src/sim/types.ts';

const run = (s: SimState, n: number): void => {
  for (let i = 0; i < n; i++) step(s);
};
const raiders = (s: SimState): Unit[] => s.units.filter((u) => u.kind === 'raider' && u.camp < 0);
const noTowers = (s: SimState): void => {
  for (const b of s.buildings.filter((o) => o.kind === 'tower')) removeBuilding(s, b);
};
const mixOf = (role: RaiderRole, n: number): RaiderRole[] => new Array<RaiderRole>(n).fill(role);

test('the year: two raids in the first autumn, a siege every winter, bigger every year, spring raids from year 4', () => {
  let last = -1;
  const biggest: number[] = [];
  const sieges: number[] = [];
  for (let i = 0; i < 20; i++) {
    const p = raidPlan(i);
    const t = tickAt(p.day, p.hour);
    assert.ok(t > last, `raid ${i} comes after the one before`);
    last = t;
    const season = seasonOf(t);
    assert.equal(season === 'winter', p.siege);
    if (p.siege) {
      sieges[p.year] = p.size;
      continue;
    }
    if (p.year === 1) assert.equal(season, 'autumn');
    if (season === 'spring') assert.ok(p.year >= 4);
    biggest[p.year] = Math.max(biggest[p.year] ?? 0, p.size);
  }
  for (let y = 2; y < 5; y++) assert.ok(biggest[y]! > biggest[y - 1]! && sieges[y]! > sieges[y - 1]!);
});

test('a harder level brings more raiders and a poorer start; Normal is the baseline', () => {
  const total = (l: Level): number => Array.from({ length: 14 }, (_, i) => raidPlan(i, l).size).reduce((a, b) => a + b, 0);
  assert.ok(total('easy') < total('normal') && total('normal') < total('hard'));
  assert.deepEqual(LEVELS.normal, { first: 1, raid: 1, growth: 1, start: 1, spoil: 1 });
  // 9l: Hard starts with Normal's first year (a town of 8 to 14 can't hold more) and pulls away from there.
  const year = (l: Level, y: number): number => Array.from({ length: 14 }, (_, i) => raidPlan(i, l)).filter((p) => p.year === y).reduce((a, p) => a + p.size, 0);
  assert.equal(year('hard', 1), year('normal', 1));
  assert.equal(year('normal', 1), 4 + 7 + 9); // 9l: two in five bot towns fell to a first siege of 10
  assert.ok(year('hard', 2) > year('normal', 2) * 1.2);
  const [e, n, h] = (['easy', 'normal', 'hard'] as const).map((level) => createState(3, { level }));
  assert.ok(e!.veg > n!.veg && n!.veg > h!.veg);
  assert.equal(n!.wood, START.wood);
  assert.equal(h!.level, 'hard');
});

test('who comes when: slingers first, torches and archers in year 2, fire arrows and horsemen from year 3', () => {
  const has = (y: number): Set<RaiderRole> => new Set(bandMix(20, y));
  assert.deepEqual([...has(1)].sort(), ['axe', 'sling']);
  assert.deepEqual([...has(2)].sort(), ['axe', 'bow', 'sling', 'torch']);
  assert.deepEqual([...has(3)].sort(), ['axe', 'bow', 'firebow', 'rider', 'sling', 'torch']);
  assert.ok(bandMix(20, 3).filter((r) => r === 'firebow').length <= 3, 'only a few fire archers');
  assert.equal(bandMix(5, 1).length, 5);
  assert.ok(bandMix(29, 4).filter((r) => r === 'axe').length >= 8, 'most of the wall work is still axes');
});

test('the horn goes a day ahead; only a scout post tells the side, and the raid comes from there', () => {
  const p = raidPlan(0);
  const at = tickAt(p.day, p.hour);
  for (const post of [false, true]) {
    const s = createState(4);
    if (post) addBuilding(s, 'scoutpost', 204, 190, true);
    // 28: a day before the band sets out, which is earlier than its hour when it has a longer way to come.
    s.tick = at - RAID_WARNING - MARCH.most;
    run(s, 1);
    const early = s.muster!.early;
    s.tick = at - early - RAID_WARNING - 1;
    run(s, 1);
    assert.equal(s.coming, null);
    run(s, 2);
    const horn = s.events.find((e) => e.type === 'raidWarning');
    assert.ok(horn && s.coming);
    const side = ['north', 'east', 'south', 'west'][(s.coming as Coming).edge]!;
    assert.equal(comingFrom(s), post ? side : null);
    assert.equal(new RegExp(`from the ${side}`).test(horn.msg), post);
    const c = { ...(s.coming as Coming) };
    s.tick = at - early;
    run(s, 1);
    assert.equal(s.raids.length, 1);
    assert.equal(s.raids[0]!.due, at);
    assert.equal(s.raids[0]!.edge, c.edge);
    assert.equal(s.raids[0]!.region, c.region);
    assert.equal(s.coming, null);
  }
});

test('a band gathers out of the towers\' reach, then attacks by more than one way in', () => {
  const s = testTown(3);
  step(s, [{ t: 'raid', size: 20, edge: 2, tactics: true }]);
  const raid = s.raids[0]!;
  assert.ok(raid.gx >= 0);
  const walls = s.buildings.filter((b) => b.kind === 'wall' || b.kind === 'gate' || b.kind === 'tower');
  let gathered = false;
  for (let i = 0; i < 90 * TICK_HZ && raid.phase !== 'assault'; i++) {
    step(s);
    if (raid.phase === 'gather') gathered = true;
    if ((raid.phase as string) !== 'assault') for (const u of raiders(s)) for (const b of walls) assert.ok(distToBuilding(b, u.x, u.z) > BAND.clear - 8, 'nobody runs ahead under the towers');
  }
  assert.ok(gathered);
  assert.equal(raid.phase, 'assault');
  assert.ok(raid.goals.length >= 2, `ways in: ${raid.goals}`);
  assert.ok(new Set(raiders(s).filter((u) => u.role === 'axe').map((u) => u.slot)).size >= 2);
});

test('slingers and archers hit men on the wall, and far fewer than men in the open', () => {
  // Hp lost to the same eight shooters at the same distance: men up on a stone wall, and on open ground.
  const lost = (up: boolean, role: RaiderRole): number => {
    const s = createState(1, { territory: false });
    clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
    clearTrees(s, 0, 0, GRID, GRID);
    s.wood = s.stone = 1e6;
    s.nextRaid = 1e9;
    const k = keepOf(s)!;
    const y = k.y - 9;
    if (up) {
      step(s, [{ t: 'wall', x0: k.x - 8, y0: y, x1: k.x + 10, y1: y, grade: 1 }]);
      finishAll(s);
      step(s, [{ t: 'build', kind: 'stairtower', x: k.x + 1, y }]);
      finishAll(s);
    }
    const [x, z] = [(k.x + 5.5) * 2, (y + 0.5) * 2];
    const q = spawnSquad(s, 'archer', 8, x, z + (up ? 8 : 0))!;
    const men = s.units.filter((u) => u.squad === q.id);
    if (up) step(s, [{ t: 'order', squad: q.id, order: 'walls', x, z }]);
    run(s, 40 * TICK_HZ);
    if (up) assert.ok(men.filter((m) => onTop(m)).length >= 6, 'the men are up');
    for (const m of men) m.hp = 1000;
    const raid = newRaid(s, 8, 0, 0, -1, k.id, true);
    raid.phase = 'assault';
    const shooters = Array.from({ length: 8 }, (_, i) => addRaider(s, x - 7 + i * 2, z - 12, 1e6, raid.id, 'raider', role));
    for (let i = 0; i < 40 * TICK_HZ; i++) {
      shooters.forEach((u, n) => ([u.x, u.z] = [x - 7 + n * 2, z - 12]));
      step(s);
    }
    return 8000 - men.reduce((n, m) => n + m.hp, 0);
  };
  for (const role of ['sling', 'bow'] as const) {
    const wall = lost(true, role);
    const open = lost(false, role);
    assert.ok(wall > 0, `${role}: men on the wall are hit`);
    assert.ok(wall < open * 0.65, `${role}: ${wall} hp lost on the wall, ${open} in the open`);
  }
});

test('torch-bearers and fire arrows set the town alight', () => {
  for (const role of ['torch', 'firebow'] as const) {
    let burnt = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const s = testTown(seed);
      noTowers(s);
      step(s, [{ t: 'raid', size: 14, edge: 0, tactics: true, mix: [...mixOf('axe', 8), ...mixOf(role, 6)] }]);
      let fire = false;
      for (let i = 0; i < 150 * TICK_HZ && !fire; i++) {
        step(s);
        fire = s.buildings.some((b) => b.fire > 0);
      }
      if (fire) burnt++;
    }
    assert.ok(burnt >= 2, `${role}: ${burnt} of 3 towns burnt`);
  }
});

test('horsemen ride down archers in the open; pikemen stop them', () => {
  const left = (type: 'archer' | 'pike'): { men: number; riders: number } => {
    const s = createState(2, { territory: false });
    step(s, [{ t: 'raid', size: 8, edge: 0, tactics: true, mix: mixOf('rider', 8) }]);
    s.raids[0]!.phase = 'assault';
    const [x, z] = [raiders(s)[0]!.x, raiders(s)[0]!.z + 30];
    const q = spawnSquad(s, type, 8, x, z)!;
    run(s, 40 * TICK_HZ);
    return { men: s.units.filter((u) => u.squad === q.id).length, riders: raiders(s).length };
  };
  const a = left('archer');
  const p = left('pike');
  assert.ok(a.men <= 4, `archers left ${a.men}`);
  assert.ok(p.men > a.men, `pikemen left ${p.men}, archers ${a.men}`);
  assert.ok(p.riders < a.riders || p.riders === 0, `riders left against pikes ${p.riders}, archers ${a.riders}`);
});

test('some bands\' riders pillage, then ride home', () => {
  const s = testTown(5);
  const farm = addBuilding(s, 'farm', 190, 172, true);
  step(s, [{ t: 'raid', size: 10, edge: 0, tactics: true, mix: [...mixOf('axe', 5), ...mixOf('rider', 5)] }]);
  const raid = s.raids[0]!;
  let hurt = false;
  let home = false;
  for (let i = 0; i < 160 * TICK_HZ && !home; i++) {
    step(s);
    if (raid.phase === 'assault' && raid.since === s.tick - 1) raid.pillage = farm.id;
    if (farm.hp < 100 || farm.fire > 0 || !s.buildings.includes(farm)) hurt = true;
    home = s.units.some((u) => u.role === 'rider' && u.dest === -2);
  }
  assert.ok(hurt, 'the farm was hit');
  assert.ok(home, 'the riders turned for home');
});

test('a band that loses most of its men runs, and the raid ends', () => {
  const s = testTown(6);
  step(s, [{ t: 'raid', size: 12, edge: 1, tactics: true }]);
  run(s, 60);
  const raid = s.raids[0]!;
  for (const u of raiders(s).slice(0, 8)) u.hp = 0;
  run(s, 3);
  assert.ok(raid.broke && raid.leaving);
  for (let i = 0; i < 240 * TICK_HZ && !raid.done; i++) step(s);
  assert.ok(raid.done);
  assert.equal(raid.fled, 4);
  assert.ok(s.events.some((e) => e.type === 'raidSurvived' && /8 down, 4 ran/.test(e.msg)));
});

test('a ram whose band is gone is left behind, so the raid ends (M2, open item 1)', () => {
  const s = testTown(7);
  step(s, [{ t: 'raid', size: 6, edge: 3, rams: 1 }]);
  run(s, 10);
  for (const u of raiders(s)) u.hp = 0;
  run(s, 3);
  assert.ok(s.raids[0]!.done);
  assert.equal(s.units.filter((u) => u.kind === 'ram').length, 0);
});

test('a real town\'s raid ends one way or the other, and the same seed gives the same raid', () => {
  const play = (): SimState => {
    const s = createState(11);
    s.nextRaid = 1e6;
    step(s, [{ t: 'raid', size: 24, mix: bandMix(24, 4) }]);
    for (let i = 0; i < 150 * TICK_HZ; i++) step(s);
    return s;
  };
  const a = play();
  assert.equal(JSON.stringify(a), JSON.stringify(play()));
  assert.ok(raiders(a).every((u) => u.role !== '' && u.hp <= RAIDERS[u.role].hp));
});
