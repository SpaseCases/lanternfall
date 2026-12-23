// 7r: fire (src/sim/fire.ts).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, DAYS_PER_SEASON, ENGINE, FIRE, GRID, SIM_VERSION, TICK_HZ, TREE_REGROW, type BuildingKind } from '../src/sim/config.ts';
import { tickAt } from '../src/sim/clock.ts';
import { charredTrees, burns, fireLights, fuelAt, setAlight } from '../src/sim/fire.ts';
import { buildingAt, buildingCentre, tileCentre, tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { isLit } from '../src/sim/lights.ts';
import { migrate } from '../src/sim/migrate.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { needsRepair, ruinAt, ruinPrice } from '../src/sim/repairs.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addRaider, addVillager, createState } from '../src/sim/state.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { maxHp, toStone } from '../src/sim/walls.ts';

const K = Math.floor(GRID / 2) - 1;
const SUMMER = tickAt(DAYS_PER_SEASON, 9);
const WINTER = tickAt(DAYS_PER_SEASON * 3, 9);

/** A scripted town on bare ground: no trees, full stores, no raids, `men` villagers (none: nobody fights a fire). */
function town(men = 0, seed = 3): SimState {
  const s = createState(seed, { territory: false });
  s.nextRaid = NO_RAIDS;
  s.wood = s.stone = 200;
  s.food = 300;
  for (const n of s.nodes) (n.left = 0), (n.grow = -1);
  s.nodeRev++;
  s.units = s.units.filter((u) => u.kind !== 'villager');
  for (let i = 0; i < men; i++) addVillager(s);
  return s;
}
function put(s: SimState, kind: BuildingKind, dx: number, dy: number, stone = false): Building {
  const b = addBuilding(s, kind, K + dx, K + dy, true);
  if (stone) {
    toStone(b, true);
    b.work = 0;
  }
  return b;
}
const light = (s: SimState, b: Building, heat = 1): boolean => setAlight(s, buildingCentre(b).x, buildingCentre(b).z, heat);
const run = (s: SimState, secs: number): void => {
  for (let i = 0; i < secs * TICK_HZ; i++) step(s);
};
/** A block of trees, one a tile. */
function wood(s: SimState, x0: number, y0: number, x1: number, y1: number): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) s.nodes.push({ kind: 'tree', t: tileIndex(K + x, K + y), i: -1, left: 8, grow: 0 });
  s.nodeRev++;
}
const lit = (s: SimState): Set<number> => new Set([...s.ash.map((a) => a.t), ...s.wild.flatMap((w) => w.burning.map((c) => c.t))]);

test('a house left alone catches, grows, and burns down to a shell', () => {
  const s = town();
  const h = put(s, 'house', 8, 0);
  assert.ok(light(s, h, 0.3));
  assert.ok(s.events.some((e) => e.type === 'fire'));
  const first = h.fire;
  run(s, 15);
  assert.ok(h.fire > first && h.hp < BUILDINGS.house.hp);
  assert.ok(!needsRepair(h), 'nobody hammers on it while it burns');
  run(s, 120);
  assert.equal(buildingAt(s, h.x, h.y), null, 'gone');
  assert.equal(ruinAt(s, h.x, h.y)?.burnt, true, 'its shell stays');
  assert.equal(ruinPrice(s, ruinAt(s, h.x, h.y)!).wood, BUILDINGS.house.wood * FIRE.shell);
  assert.equal(s.stats.burnt, 1);
});

test('stone does not burn, log walls burn slowly', () => {
  const s = town();
  assert.ok(!light(s, put(s, 'wall', 8, 0, true)));
  assert.ok(!light(s, put(s, 'stairtower', 12, 0)));
  const w = put(s, 'wall', 8, 6);
  const h = put(s, 'house', 14, 6);
  assert.ok(light(s, w) && light(s, h));
  run(s, 40);
  assert.ok(w.hp / maxHp(w) > h.hp / maxHp(h) + 0.2);
  assert.ok(burns(s, w) < burns(s, h));
});

test('a small fire on the stone keep goes out alone, and no fire ends the game', () => {
  const s = town();
  const keep = s.buildings[0]!;
  light(s, keep, 1);
  run(s, 60);
  assert.equal(keep.fire, 0);
  keep.grade = 0; // a camp of tents
  keep.hp = maxHp(keep);
  light(s, keep, 1);
  run(s, 300);
  assert.equal(s.outcome, 'playing');
  assert.equal(keep.fire, 0);
  assert.ok(keep.hp >= maxHp(keep) * FIRE.seatFloor - 1e-6);
});

/** How often a neighbour `gap` tiles off catches from a house burning down, over 40 seeds. */
function caught(kind: BuildingKind, gap: number, stone = false): number {
  let n = 0;
  for (let k = 0; k < 40; k++) {
    const s = town();
    s.rng = k * 7919 + 1;
    const h = put(s, 'house', 8, 0);
    const o = put(s, kind, 10 + gap, 0, stone);
    light(s, h);
    for (let i = 0; i < 120 && o.fire === 0; i++) run(s, 1);
    if (o.fire > 0) n++;
  }
  return n / 40;
}

test('fire jumps to close neighbours, less with a gap, never over a wide one, seldom to a log wall', () => {
  const [side, two, wide] = [caught('house', 0), caught('house', 2), caught('house', FIRE.reach)];
  assert.ok(side > 0.4, `side by side ${side}`);
  assert.ok(two < side && two > 0, `two tiles ${two}`);
  assert.equal(wide, 0);
  assert.ok(caught('wall', 0) < side / 2);
  assert.equal(caught('wall', 0, true), 0, 'stone never');
});

test('villagers form a bucket line and save the house; with nobody free it burns', () => {
  const s = town(8);
  const h = put(s, 'house', 8, 0);
  light(s, h, 0.6);
  run(s, 8);
  assert.equal(s.lines.length, 1);
  const l = s.lines[0]!;
  assert.ok(l.men.length >= 3 && l.men.length <= FIRE.men);
  assert.ok(l.men.every((id) => s.units.find((u) => u.id === id)!.task === 'bucket'));
  run(s, 90);
  assert.equal(h.fire, 0, 'out');
  assert.ok(h.hp > 0);
  assert.equal(s.lines.length, 0);
  assert.ok(s.units.every((u) => u.task !== 'bucket'), 'back to work');
  assert.ok(s.events.some((e) => e.type === 'fireOut'));
});

test('a longer way to the water takes longer', () => {
  const time = (dx: number): number => {
    const s = town(8);
    const h = put(s, 'house', dx, 0);
    for (const u of s.units) if (u.kind === 'villager') (u.x = tileCentre(h.x) - 4), (u.z = tileCentre(h.y));
    light(s, h, 0.6);
    let t = 0;
    while (h.fire > 0 && t < 200) run(s, 1), t++;
    return h.hp > 0 ? t : 999;
  };
  assert.ok(time(6) < time(34));
});

test('in a raid only those away from the raiders come', () => {
  const far = town(8);
  const near = town(8);
  for (const s of [far, near]) {
    const h = put(s, 'house', 8, 0);
    far.raids.length = 0;
    s.raids.push({ ...JSON.parse('{}'), id: 99, size: 1, alive: 1, done: false } as SimState['raids'][number]);
    const p = buildingCentre(h);
    const r = addRaider(s, s === near ? p.x + 10 : p.x + 200, p.z, 30, 99);
    r.ctrl = 'player'; // he stands still
    light(s, h, 0.5);
    run(s, 4);
  }
  assert.equal(near.lines.length, 0);
  assert.ok(far.lines[0]!.men.length > 0);
});

test('a burnt storehouse takes part of the wood and food, not the stone', () => {
  const s = town();
  const b = put(s, 'storehouse', 8, 0);
  s.wood = s.food = s.stone = 400;
  b.hp = 1;
  light(s, b);
  run(s, 5);
  assert.equal(s.wood, 400 - Math.floor(((400 * 200) / 500) * FIRE.goods));
  assert.equal(s.stone, 400);
});

test("the builder's hut puts a burnt house up again at half price", () => {
  const s = town(4);
  put(s, 'builder', 6, 6);
  const h = put(s, 'house', 8, 0);
  s.roads = [0, 1].map((i) => tileIndex(K + 8 + i, K + 2));
  s.roadRev++;
  h.hp = 0.1;
  light(s, h);
  const wood = s.wood;
  let shell = false;
  for (let i = 0; i < 2 * TICK_HZ; i++) step(s), (shell ||= ruinAt(s, h.x, h.y)?.burnt === true);
  assert.ok(shell);
  for (let i = 0; i < 120 && !buildingAt(s, h.x, h.y); i++) run(s, 1);
  assert.equal(buildingAt(s, h.x, h.y)?.kind, 'house');
  assert.equal(s.wood, wood - BUILDINGS.house.wood * FIRE.shell);
});

test('wildfire: burns trees within its limit, dies out, and they grow back', () => {
  for (let k = 0; k < 8; k++) {
    const s = town(0, 3);
    s.tick = SUMMER;
    s.rng = k + 1;
    wood(s, 20, 20, 50, 50);
    assert.ok(setAlight(s, tileCentre(K + 35), tileCentre(K + 35), 1));
    const limit = s.wild[0]!.limit;
    assert.ok(limit >= 10 && limit <= 40);
    let secs = 0;
    while (s.wild.length && secs < 400) run(s, 1), secs++;
    assert.ok(secs < 400, 'burns out');
    assert.ok(s.stats.treesBurnt > 0 && s.stats.treesBurnt <= limit, `${s.stats.treesBurnt} of ${limit}`);
    // Every tree it burnt stands as a charred trunk; one felled on the black ground later is a stump.
    assert.equal(charredTrees(s).size, s.stats.treesBurnt);
    if (k) continue;
    const cut = [...charredTrees(s)][0]!;
    run(s, 5);
    s.nodes[cut]!.grow = TREE_REGROW;
    assert.equal(charredTrees(s).has(cut), false);
    const n = s.nodes.find((o) => o.kind === 'tree' && o.grow > 0)!;
    assert.ok(n.grow <= TREE_REGROW);
    n.grow = 30;
    run(s, 2);
    assert.ok(n.left > 0);
  }
});

test('wildfire: stops at a road, a felled strip and burnt ground; none in winter', () => {
  for (const stop of ['road', 'felled'] as const) {
    for (let k = 0; k < 6; k++) {
      const s = town(0);
      s.tick = SUMMER;
      s.rng = k + 1;
      wood(s, 20, 20, 50, 50);
      if (stop === 'road') {
        for (let y = 15; y <= 55; y++) s.roads.push(tileIndex(K + 35, K + y));
        s.roadRev++;
      } else {
        for (const n of s.nodes) if (n.kind === 'tree' && n.grow === 0 && n.left > 0 && Math.abs((n.t % GRID) - K - 35) <= 1) (n.left = 0), (n.grow = 9e6);
        s.nodeRev++;
      }
      setAlight(s, tileCentre(K + 32), tileCentre(K + 35), 1);
      let far = 0;
      while (s.wild.length) {
        run(s, 1);
        for (const t of lit(s)) far = Math.max(far, (t % GRID) - K);
      }
      assert.ok(far > 32 && far < 36, `${stop}: got to ${far}`);
      assert.ok(!setAlight(s, tileCentre(s.ash[0]!.t % GRID), tileCentre(Math.floor(s.ash[0]!.t / GRID)), 1), 'burnt ground');
    }
  }
  const s = town();
  wood(s, 20, 20, 30, 30);
  s.tick = WINTER;
  assert.ok(!setAlight(s, tileCentre(K + 25), tileCentre(K + 25), 1));
});

test('wildfire: water never burns', () => {
  const s = createState(5);
  const f = s.grid.map((_, t) => t).filter((t) => fuelAt(s, t) === 0);
  assert.ok(f.length > 500, `${f.length} tiles that cannot burn`);
});

test('forest to house, and house to forest', () => {
  let toHouse = 0;
  let toWoods = 0;
  for (let k = 0; k < 20; k++) {
    const a = town();
    a.tick = SUMMER;
    a.rng = k + 1;
    wood(a, 20, 20, 40, 40);
    for (const n of a.nodes) if (Math.abs((n.t % GRID) - K - 30.5) < 1 && Math.abs(Math.floor(n.t / GRID) - K - 30.5) < 1) (n.left = 0), (n.grow = -1);
    const h = put(a, 'house', 30, 30);
    setAlight(a, tileCentre(K + 28), tileCentre(K + 30), 1);
    for (let i = 0; i < 100 && h.fire === 0; i++) run(a, 1);
    if (h.fire > 0) toHouse++;
    const b = town();
    b.tick = SUMMER;
    b.rng = k + 1;
    wood(b, 20, 20, 40, 40);
    const g = put(b, 'house', 18, 30);
    light(b, g);
    for (let i = 0; i < 100 && !b.wild.length; i++) run(b, 1);
    if (b.wild.length) toWoods++;
  }
  assert.ok(toHouse > 2, `woods to house ${toHouse} of 20`);
  assert.ok(toWoods > 2 && toWoods < 20, `house to woods ${toWoods} of 20`);
});

test('a burning house lights the ground round it', () => {
  const s = town();
  s.tick = tickAt(1, 23);
  const h = put(s, 'house', 30, 0);
  const p = buildingCentre(h);
  assert.ok(!isLit(s, p.x + 9, p.z));
  light(s, h, 1);
  assert.ok(fireLights(s).length === 1 && isLit(s, p.x + 9, p.z));
  run(s, 200);
  assert.ok(!isLit(s, p.x + 9, p.z), 'dark again');
});

test('accidents: none in the first year', () => {
  const s = createState(4);
  s.nextRaid = NO_RAIDS;
  for (let i = 0; i < 8; i++) addVillager(s).home = addBuilding(s, 'house', K + 6 + i * 3, K + 8, true).id;
  const roll = (day: number): boolean => {
    for (const b of s.buildings) b.fire = 0;
    s.tick = tickAt(day, 7) - (tickAt(day, 7) % TICK_HZ);
    for (let h = 0; h < 17 * 7; h++) {
      const c = JSON.stringify(s.units);
      run(s, 1);
      s.units = JSON.parse(c);
      if (s.buildings.some((b) => b.fire > 0)) return true;
    }
    return false;
  };
  assert.ok(!roll(6) && !roll(7), 'first winter');
});

test('burning shots: need a keep, are paid once, and hurt a ram most', () => {
  const s = town();
  const b = put(s, 'enginetower', 8, 0);
  step(s, [{ t: 'engineFire', x: b.x, y: b.y, on: true }]);
  s.wood = s.iron = s.gold = 200;
  step(s, [{ t: 'engine', kind: 'catapult', x: b.x, y: b.y }]);
  s.territory = true;
  s.buildings[0]!.grade = 2;
  step(s, [{ t: 'engineFire', x: b.x, y: b.y, on: true }]);
  assert.equal(b.engine!.lit, false, 'a manor is not enough');
  s.buildings[0]!.grade = 3;
  const gold = s.gold;
  step(s, [{ t: 'engineFire', x: b.x, y: b.y, on: true }]);
  assert.equal(b.engine!.lit, true);
  assert.equal(s.gold, gold - ENGINE.fire.cost.gold);
  s.territory = false;
  const ram = addRaider(s, 100, 100, 400, 5, 'ram');
  ram.ctrl = 'player';
  s.pools.push({ x: 100, z: 100, until: s.tick + 3 * TICK_HZ, foe: false });
  run(s, 6);
  assert.ok(ram.hp <= 400 - 3 * ENGINE.fire.rams && ram.hp >= 400 - 4 * ENGINE.fire.rams);
  assert.equal(s.pools.length, 0);
});

test('same seed, same fire, also over a save; an older save loads', () => {
  const go = (save: boolean): string => {
    let s = town(8);
    s.tick = SUMMER;
    wood(s, 14, 0, 24, 14);
    for (let i = 0; i < 4; i++) put(s, 'house', 8, i * 3);
    light(s, s.buildings[2]!);
    setAlight(s, tileCentre(K + 18), tileCentre(K + 6), 1);
    for (let i = 0; i < 1200; i++) {
      if (save && i === 500) s = migrate(JSON.parse(JSON.stringify(s)));
      step(s);
    }
    return hashState(s);
  };
  assert.equal(go(false), go(false));
  assert.equal(go(false), go(true));
  const old = JSON.parse(JSON.stringify(town())) as Record<string, unknown> & { buildings: Record<string, unknown>[]; stats: Record<string, unknown> };
  old.version = 19;
  for (const k of ['wild', 'ash', 'lines', 'pools', 'fireRev']) delete old[k];
  for (const b of old.buildings) delete b.fire;
  for (const k of ['burnt', 'treesBurnt']) delete old.stats[k];
  const m = migrate(old);
  assert.equal(m.version, SIM_VERSION);
  // 8b: he had the axe and the bow before he had to buy them, and keeps them.
  const want = town();
  want.general.owned = ['sword', 'axe', 'bow'];
  assert.deepEqual(m, want);
});
