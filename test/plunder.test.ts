// 29: plunder and captives: what a leaving band takes, getting it back, the camp that holds it, and buying people back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bodyOf, villagerName } from '../src/data/villagers.ts';
import { ransomPrice } from '../src/sim/capture.ts';
import { build } from '../src/sim/build.ts';
import { DAY_TICKS, PLUNDER, RAIDER, SIM_VERSION, START, TICK_HZ, TILE, TRADABLES, type RaiderRole, type Tradable } from '../src/sim/config.ts';
import { spawnGeneral } from '../src/sim/general.ts';
import { finishAll, homeFor, villagerCount } from '../src/sim/economy.ts';
import { buildingCentre, distToBuilding, findBuilding, keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { indoors } from '../src/sim/home.ts';
import { foodOf } from '../src/sim/larder.ts';
import { migrate } from '../src/sim/migrate.ts';
import { buyBackProblem, freedomPrice, haulWords, heldAt, listed } from '../src/sim/plunder.ts';
import { newRaid } from '../src/sim/raids.ts';
import { retarget } from '../src/sim/raiderTactics.ts';
import { step } from '../src/sim/sim.ts';
import { addRaider, addVillager, createState, removeBuilding } from '../src/sim/state.ts';
import { heldIn, stock } from '../src/sim/stores.ts';
import { clearCamp, valleyOf } from '../src/sim/territory.ts';
import type { Building, Command, Raid, SimState, Unit } from '../src/sim/types.ts';
import { campWords, heldLines } from '../src/ui/siegeWords.ts';

const run = (s: SimState, n: number, each?: () => void, c: Command[] = []): void => { for (let i = 0; i < n; i++) { step(s, i ? [] : c); each?.(); } };
/** What nobody in this town makes or uses, so any change is the raiders' doing. */
const IDLE_GOODS: Tradable[] = ['cloth', 'wares', 'steel', 'copper'];

/** A town with a storehouse by the main building, `folk` villagers, and a band of `men` beside it on its way out. */
function town(men = 6, o: { folk?: number; role?: RaiderRole; dist?: number; seed?: number; leaving?: boolean; lord?: 'torch' | 'rider' } = {}): { s: SimState; raid: Raid; band: Unit[]; store: Building } {
  const s = createState(o.seed ?? 3);
  s.nextRaid = 1e6;
  s.wood = s.stone = 400;
  const k = keepOf(s)!;
  let store: Building | null = null;
  for (let r = 5; r < 14 && !store; r++) for (let a = -r; a <= r && !store; a++) if (build(s, 'storehouse', k.x + a, k.y + r)) store = s.buildings[s.buildings.length - 1]!;
  assert.ok(store, 'room for a storehouse');
  finishAll(s);
  for (const r of TRADABLES) s[r] = 0;
  for (const r of IDLE_GOODS) s[r] = 60;
  s.veg = 100;
  while (villagerCount(s) < (o.folk ?? 8)) addVillager(s);
  const raid = newRaid(s, men, 0, 0, -1, k.id, true);
  raid.leaving = o.leaving ?? true;
  raid.phase = 'assault';
  raid.lord = o.lord ?? '';
  const { x: cx, z: cz } = buildingCentre(store);
  const band = Array.from({ length: men }, (_, i) => addRaider(s, cx - men / 2 + i, cz + (o.dist ?? 8), RAIDER.hp, raid.id, 'raider', o.role ?? 'axe'));
  return { s, raid, band, store };
}
const total = (s: SimState, r: Tradable): number => s[r]
  + s.units.reduce((n, u) => n + (u.carryRes === r ? u.carry : 0), 0)
  + s.plunder.sacks.reduce((n, k) => n + (k.res === r ? k.n : 0), 0)
  + s.plunder.hoards.reduce((n, h) => n + (h.goods[r] ?? 0), 0);
const folk = (s: SimState): number[] => [...s.units.filter((u) => u.kind === 'villager'), ...s.plunder.captives.map((c) => c.u)].map((u) => u.id).sort((a, b) => a - b);
const seen = (s: SimState, type: string): boolean => s.events.some((e) => e.type === type);
/** A woman (or a man) out in the open beside man `u`, too busy to run. */
function bystander(s: SimState, u: Unit, dx = 4, woman = true): Unit {
  const v = s.units.find((o) => o.kind === 'villager' && bodyOf(o.id).woman === woman && !indoors(o) && !s.units.some((b) => b.kind === 'raider' && Math.hypot(b.x - o.x, b.z - o.z) < 6))!;
  [v.x, v.z] = [u.x + dx, u.z + 2];
  return v;
}

test('a leaving band loads up at the storehouse, 10 a man, and what it takes leaves the stores at once', () => {
  const { s, raid, band } = town(4);
  run(s, 12 * TICK_HZ, () => { for (const r of IDLE_GOODS) assert.equal(total(s, r), 60); });
  const sacks = band.filter((u) => u.carry > 0);
  assert.equal(sacks.length, 4);
  for (const u of sacks) assert.ok(u.carry <= PLUNDER.sack && u.dest === -2);
  assert.ok(new Set(sacks.map((u) => u.carryRes)).size > 1, 'a mix, not all of one good');
  assert.equal(IDLE_GOODS.reduce((n, r) => n + 60 - s[r], 0) + 100 - s.veg - sacks.filter((u) => u.carryRes === 'veg').reduce((n, u) => n + u.carry, 0) >= 0, true);
  assert.equal(s.events.filter((e) => e.type === 'plundered').length, 1);
  assert.ok(raid.haul);
});

test('never more than half of any one good, however many men there are', () => {
  const { s, raid } = town(40, { dist: 6 });
  for (const r of TRADABLES) if (r !== 'cloth' && r !== 'veg') s[r] = 0;
  s.cloth = 61;
  s.veg = 300;
  run(s, 20 * TICK_HZ, () => assert.equal(total(s, 'cloth'), 61));
  assert.equal(raid.haul!.took.cloth, 30);
  assert.ok((raid.haul!.took.veg ?? 0) <= 150);
});

test('a siege with two camps shares one count, of goods and of people', () => {
  const { s, raid, band } = town(20, { dist: 6 });
  for (const r of TRADABLES) if (r !== 'cloth' && r !== 'veg') s[r] = 0;
  const other = newRaid(s, 10, 0, 1, -1, raid.target, true);
  Object.assign(other, { leaving: true, phase: 'assault', twin: raid.id });
  raid.twin = other.id;
  for (const u of band.slice(10)) u.raid = other.id;
  raid.alive = raid.men = raid.size = 10;
  while (s.units.filter((u) => u.kind === 'villager' && bodyOf(u.id).woman).length < 4) addVillager(s);
  for (let i = 0; i < 4; i++) bystander(s, band[i * 5]!, 1);
  run(s, 20 * TICK_HZ);
  assert.ok((raid.haul?.took.cloth ?? 0) + (other.haul?.took.cloth ?? 0) <= 30);
  assert.ok((raid.haul?.people ?? 0) + (other.haul?.people ?? 0) <= PLUNDER.people);
});

test('gold, and what lies in the main building, stay where they are; a storehouse behind a shut wall too', () => {
  const { s, store } = town(6);
  s.gold = 500;
  removeBuilding(s, store);
  run(s, 12 * TICK_HZ);
  assert.ok(!s.units.some((u) => u.kind === 'raider' && u.carry > 0));
  assert.equal(s.gold, 500);
  const w = town(6, { dist: 14 });
  w.s.wood = 5000;
  const [x0, y0, x1, y1] = [w.store.x - 2, w.store.y - 2, w.store.x + 4, w.store.y + 4];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (x > x0 && x < x1 && y > y0 && y < y1) continue;
    const at = w.s.grid[y * 384 + x];
    if (!at) build(w.s, 'wall', x, y);
  }
  finishAll(w.s);
  const shut = Array.from({ length: 7 }, (_, i) => [[x0 + i, y0], [x0 + i, y1], [x0, y0 + i], [x1, y0 + i]]).flat().every(([x, y]) => w.s.grid[y! * 384 + x!]);
  assert.ok(shut, 'walled in');
  run(w.s, 12 * TICK_HZ);
  assert.ok(!w.band.some((u) => u.carry > 0));
});

test('kill the man with the sack: it lies where he fell, and a villager brings it in', () => {
  const { s, raid, band } = town(4);
  run(s, 12 * TICK_HZ);
  const u = band.find((b) => b.carry > 0 && b.carryRes !== 'veg')!;
  const r = u.carryRes as Tradable, n = u.carry, had = s[r];
  for (const b of band) if (b !== u) b.raid = b.raid; // the rest go on
  u.hp = 0;
  step(s);
  const k = s.plunder.sacks.find((o) => o.res === r)!;
  assert.equal(k.n, n);
  assert.ok(Math.hypot(k.x - u.x, k.z - u.z) < 4);
  assert.equal(s[r], had);
  for (const b of band) b.hp = 0;
  run(s, 60 * TICK_HZ, () => assert.equal(total(s, r), 60));
  assert.ok(raid.done);
  assert.equal(s.plunder.sacks.length, 0);
  assert.equal(s[r], 60, 'all of it is back');
});

test('a band that breaks lets go of everything and takes nothing', () => {
  const { s, raid, band } = town(6);
  const v = bystander(s, band[0]!);
  run(s, 12 * TICK_HZ);
  assert.ok(s.plunder.captives.length > 0 || indoors(v));
  raid.broke = true;
  run(s, 2, () => { for (const r of IDLE_GOODS) assert.equal(total(s, r), 60); });
  assert.ok(!band.some((u) => u.carry > 0));
  assert.equal(s.plunder.captives.length, 0);
  run(s, 30 * TICK_HZ);
  assert.ok(!band.some((u) => u.carry > 0), 'nor on the run');
  const b = town(6);
  b.raid.broke = true;
  run(b.s, 12 * TICK_HZ);
  assert.equal(b.raid.haul, null);
});

test('a woman caught outdoors is led away, never more than two a raid, and is counted once', () => {
  const { s, raid, band } = town(6, { folk: 14 });
  while (s.units.filter((u) => u.kind === 'villager' && bodyOf(u.id).woman).length < 4) addVillager(s);
  // The men are indoors.
  const k = keepOf(s)!, in_ = buildingCentre(k);
  for (const u of s.units) if (u.kind === 'villager' && !bodyOf(u.id).woman) Object.assign(u, { x: in_.x, z: in_.z, dest: k.id, task: 'sheltered' });
  s.buildings.filter((b) => b.kind === 'storehouse').forEach((b) => removeBuilding(s, b));
  const all = folk(s);
  for (let i = 0; i < 4; i++) bystander(s, band[i]!, 1);
  run(s, 6 * TICK_HZ, () => assert.deepEqual(folk(s), all));
  assert.equal(s.plunder.captives.length, PLUNDER.people);
  assert.equal(raid.haul!.people, PLUNDER.people);
  for (const c of s.plunder.captives) {
    const man = s.units.find((u) => u.id === c.by)!;
    assert.ok(Math.hypot(man.x - c.u.x, man.z - c.u.z) < 3, 'close behind him');
    assert.equal(man.dest, -2);
    assert.equal(man.carry, 0);
  }
  assert.ok(s.events.some((e) => e.type === 'villagerTaken' && s.plunder.captives.some((c) => e.msg.includes(villagerName(c.u.id)))));
  // Kill one of the two: his captive runs home, and is not taken again.
  const c = s.plunder.captives[0]!;
  s.units.find((u) => u.id === c.by)!.hp = 0;
  run(s, 10 * TICK_HZ, () => assert.deepEqual(folk(s), all));
  assert.ok(s.units.some((u) => u.id === c.u.id));
  assert.equal(s.plunder.captives.length, 1);
});

/** A raid still on: a fighting band beside `n` women and `men` men in the open. */
function fight(o: { women?: number; men?: number; folk?: number; role?: RaiderRole } = {}): { s: SimState; raid: Raid; band: Unit[]; women: Unit[]; men: Unit[] } {
  const { s, raid, band } = town(6, { folk: o.folk ?? 14, leaving: false, role: o.role, dist: 20 });
  if (!o.folk) while (s.units.filter((u) => u.kind === 'villager' && bodyOf(u.id).woman).length < 4) addVillager(s);
  if (o.role === 'rider') raid.pillage = s.buildings.find((b) => b.kind === 'storehouse')!.id;
  const women = Array.from({ length: o.women ?? 0 }, (_, i) => bystander(s, band[i]!, 1));
  const men = Array.from({ length: o.men ?? 0 }, (_, i) => bystander(s, band[5 - i]!, 1, false));
  return { s, raid, band, women, men };
}

test('in the fight raiders kill the men they meet and tie up the women, who stay where they are', () => {
  for (const role of ['axe', 'rider'] as const) {
    const { s, raid, band, women: [w], men: [m] } = fight({ women: 1, men: 1, role });
    run(s, 8 * TICK_HZ);
    assert.ok(!s.units.some((u) => u.id === m!.id), `${role}: the man is dead`);
    assert.ok(seen(s, 'villagerKilled') || role === 'rider');
    assert.ok(!folk(s).includes(m!.id));
    const c = s.plunder.captives.find((o) => o.u.id === w!.id)!;
    assert.ok(c, `${role}: the woman is tied up`);
    assert.equal(c.tied, 1);
    assert.equal(w!.job, -1);
    assert.ok(band.some((u) => u.id === c.by && u.hp > 0));
    const [x, z] = [c.u.x, c.u.z];
    run(s, 5 * TICK_HZ, () => { if (s.plunder.captives.includes(c) && c.tied) assert.ok(Math.hypot(c.u.x - x, c.u.z - z) < 0.01); });
    assert.ok(raid.haul!.people >= 1);
  }
});

test('once two are tied up the raid lets the other women go, and nobody of the first folk is touched on foot', () => {
  const { s, raid, women } = fight({ women: 4 });
  run(s, 10 * TICK_HZ);
  assert.equal(raid.haul!.people, PLUNDER.people);
  assert.equal(women.filter((w) => s.units.some((u) => u.id === w.id && u.hp === w.hp)).length, 2);
  const f = fight({ women: 1, men: 1, folk: START.villagers });
  const all = folk(f.s);
  run(f.s, 6 * TICK_HZ);
  assert.deepEqual(folk(f.s), all);
  assert.equal(f.s.plunder.captives.length, 0);
});

test('a tied woman is free when her captor falls, when the band breaks, or when a soldier or the general reaches her', () => {
  const tied = (): { s: SimState; raid: Raid; w: Unit } => {
    const f = fight({ women: 1 });
    for (let i = 0; i < 8 * TICK_HZ && !f.s.plunder.captives.length; i++) step(f.s);
    assert.equal(f.s.plunder.captives.length, 1);
    return { s: f.s, raid: f.raid, w: f.s.plunder.captives[0]!.u };
  };
  const free = (s: SimState, w: Unit): void => {
    run(s, 2);
    assert.ok(s.units.some((u) => u.id === w.id), 'free');
    assert.ok(seen(s, 'villagerFreed'));
  };
  const a = tied();
  a.s.units.find((u) => u.id === a.s.plunder.captives[0]!.by)!.hp = 0;
  free(a.s, a.w);
  const b = tied();
  b.raid.broke = b.raid.leaving = true;
  free(b.s, b.w);
  const c = tied();
  spawnGeneral(c.s, c.w.x + 1, c.w.z, 'player', 100);
  free(c.s, c.w);
});

test('when the band leaves, her captor comes back for her and leads her off', () => {
  const { s, raid, band, women: [w] } = fight({ women: 1 });
  for (let i = 0; i < 8 * TICK_HZ && !s.plunder.captives.length; i++) step(s);
  const c = s.plunder.captives[0]!;
  const man = band.find((u) => u.id === c.by)!;
  man.x += 10;
  raid.leaving = true;
  run(s, 20 * TICK_HZ);
  assert.equal(c.tied, 0);
  assert.ok(Math.hypot(man.x - c.u.x, man.z - c.u.z) < 3, 'close behind him');
  for (let i = 0; i < 400 * TICK_HZ && !raid.done; i++) step(s);
  assert.ok(raid.done);
  assert.ok(heldAt(s, raid.haul!.region)!.people.some((o) => o.u.id === w!.id));
});

test('people indoors are safe, riders on their way out take none, and a town of its first folk loses nobody', () => {
  const a = town(6);
  a.s.buildings.filter((b) => b.kind === 'storehouse').forEach((b) => removeBuilding(a.s, b));
  for (const u of a.s.units) if (u.kind === 'villager') u.task = 'sheltered';
  const v = a.s.units.find((u) => u.kind === 'villager')!;
  const k = buildingCentre(keepOf(a.s)!);
  for (const u of a.s.units) if (u.kind === 'villager') (u.x = k.x), (u.z = k.z), (u.dest = keepOf(a.s)!.id);
  run(a.s, 6 * TICK_HZ);
  assert.equal(a.s.plunder.captives.length, 0);
  assert.ok(indoors(v));
  const b = town(4, { role: 'rider' });
  b.raid.pillage = -1;
  bystander(b.s, b.band[0]!, 1);
  run(b.s, 3 * TICK_HZ);
  assert.equal(b.s.plunder.captives.length, 0);
  const c = town(4, { folk: START.villagers });
  bystander(c.s, c.band[0]!, 1);
  run(c.s, 3 * TICK_HZ);
  assert.equal(c.s.plunder.captives.length, 0);
});

/** The band's gone home with sacks and a captive: its camp holds them. */
function robbed(seed = 3): { s: SimState; r: number; who: Unit; raid: Raid; all: number[] } {
  const { s, raid, band } = town(6, { seed, folk: 9 });
  const all = folk(s);
  bystander(s, band[0]!, 1);
  run(s, 12 * TICK_HZ);
  assert.equal(s.plunder.captives.length, 1);
  const who = s.plunder.captives[0]!.u;
  for (let i = 0; i < 400 * TICK_HZ && !raid.done; i++) {
    step(s);
    for (const r of IDLE_GOODS) assert.equal(total(s, r), 60);
    assert.deepEqual(folk(s), all);
  }
  assert.ok(raid.done, 'they got home');
  return { s, r: raid.haul!.region, who, raid, all };
}

test('what gets away waits in one named camp, which the raid’s last word names', () => {
  const { s, r, who, raid } = robbed();
  assert.equal(s.regions[r]!.camp, 'held');
  assert.ok(s.regions[r]!.revealed);
  const held = heldAt(s, r)!;
  assert.deepEqual(held.people.map((c) => c.u.id), [who.id]);
  assert.deepEqual(held.goods, raid.haul!.home);
  assert.ok(Object.keys(held.goods).length > 0);
  const last = s.events.filter((e) => e.type === 'raidSurvived').at(-1)!.msg;
  assert.ok(last.includes(villagerName(who.id)) && last.includes(valleyOf(s).regions[r]!.name), last);
  assert.ok(last.endsWith(haulWords(s, raid)));
  // They wait as long as the camp stands, cost no food, and their bed is kept.
  const n = villagerCount(s);
  run(s, 3 * TICK_HZ);
  assert.equal(heldAt(s, r)!.people.length, 1);
  assert.equal(villagerCount(s), n);
});

test('a warlord’s band takes it to his stronghold', () => {
  const s0 = createState(3);
  const w = s0.warlords[0]!;
  const { s, raid } = town(4, { lord: w.id as 'torch' });
  for (let i = 0; i < 400 * TICK_HZ && !raid.done; i++) step(s);
  assert.equal(raid.haul!.region, s.warlords.find((o) => o.id === w.id)!.region);
});

test('storm the camp: the people walk home and the goods go to the stores, what has no room lies there', () => {
  const { s, r, who, all } = robbed();
  const home = who.home;
  assert.ok(clearCamp(s, r));
  step(s);
  for (const g of IDLE_GOODS) assert.equal(total(s, g), 60);
  assert.equal(IDLE_GOODS.reduce((n, g) => n + s[g], 0) + s.plunder.sacks.reduce((n, k) => n + k.n, 0) >= 240, true);
  assert.equal(heldAt(s, r), null);
  assert.deepEqual(folk(s), all);
  const v = s.units.find((u) => u.id === who.id)!;
  const reg = valleyOf(s).regions[r]!;
  assert.ok(Math.hypot(v.x - (reg.hx + 0.5) * TILE, v.z - (reg.hy + 0.5) * TILE) < 8, 'by its fire');
  assert.equal(v.home, home);
  assert.ok(s.events.some((e) => e.type === 'villagerFreed' && e.msg.includes(villagerName(who.id))));
  const k = keepOf(s)!, d = distToBuilding(k, v.x, v.z);
  run(s, 20 * TICK_HZ);
  assert.ok(distToBuilding(k, v.x, v.z) < d);
  const full = robbed();
  full.s.steel = full.s.cloth = full.s.wares = full.s.copper = 1e5;
  const goods = Object.values(heldAt(full.s, full.r)!.goods).reduce((a, b) => a + b!, 0);
  clearCamp(full.s, full.r);
  step(full.s);
  const lie = full.s.plunder.sacks.reduce((n, o) => n + (o.res === 'veg' ? 0 : o.n), 0);
  assert.ok(lie > 0 && lie <= goods);
});

test('one person is bought back at a time, for a third of the general’s ransom, once the raid is over', () => {
  const { s, r, who, all } = robbed();
  const p = freedomPrice(s);
  assert.deepEqual(p, { gold: 10, food: 5 });
  assert.equal(p.gold, Math.round(ransomPrice(s).gold / 3));
  const name = villagerName(who.id);
  const l = heldLines(s, r)!;
  assert.equal(l.pay, `Buy ${name} back: 10 gold, 5 food`);
  assert.match(l.who, new RegExp(`^${name} is held at the camp in `));
  assert.match(campWords(s, r), new RegExp(`Held here: .*${name}$`));
  s.gold = 0;
  assert.match(buyBackProblem(s, r)!, /10 gold/);
  run(s, 1, undefined, [{ t: 'buyBack', region: r }]);
  assert.ok(seen(s, 'denied'));
  assert.equal(heldAt(s, r)!.people.length, 1);
  s.gold = 25;
  s.veg = 50;
  const raid = newRaid(s, 1);
  assert.match(buyBackProblem(s, r)!, /until the raid is over/);
  s.raids = s.raids.filter((o) => o !== raid);
  const food = foodOf(s);
  run(s, 1, undefined, [{ t: 'buyBack', region: r }]);
  assert.equal(stock(s, 'gold'), 15);
  assert.ok(Math.abs(foodOf(s) - (food - 5)) < 1);
  assert.deepEqual(folk(s), all);
  assert.ok(s.units.some((u) => u.id === who.id));
  assert.equal(heldAt(s, r)?.people.length ?? 0, 0);
  assert.ok(heldAt(s, r), 'the goods stay there');
  assert.equal(heldLines(s, r), null, 'the panel is for people');
  assert.match(campWords(s, r), /Held here: \d/);
  assert.match(buyBackProblem(s, r)!, /none of your people/);
  s.tick += 24 * DAY_TICKS;
  assert.ok(freedomPrice(s).gold > 10, 'more in later years');
});

test('with no camp left they take nothing home: it stays at the edge', () => {
  const { s, raid, band } = town(4, { folk: 9 });
  bystander(s, band[0]!, 1);
  const all = folk(s);
  run(s, 12 * TICK_HZ);
  for (const g of s.regions) if (g.camp === 'held') g.camp = 'cleared';
  s.units = s.units.filter((u) => u.camp < 0);
  for (let i = 0; i < 400 * TICK_HZ && !raid.done; i++) { step(s); for (const r of IDLE_GOODS) assert.equal(total(s, r), 60); }
  assert.ok(raid.done);
  assert.equal(s.plunder.hoards.length + s.plunder.captives.length, 0);
  assert.deepEqual(folk(s), all);
  assert.ok(!s.events.filter((e) => e.type === 'raidSurvived').at(-1)!.msg.includes('got away with'));
});

test('a captive’s bed is kept: nobody new moves into it', () => {
  const { s, band } = town(4, { folk: 9 });
  const v = bystander(s, band[0]!, 1);
  run(s, 8 * TICK_HZ);
  const c = s.plunder.captives[0]!;
  assert.ok(c);
  c.u.home = 77;
  const probe = addVillager(s);
  probe.home = homeFor(s, probe);
  assert.notEqual(probe.home, 77);
  s.units.find((u) => u.id === c.by)!.hp = 0;
  step(s);
  assert.equal(s.units.find((u) => u.id === c.u.id)!.home === 77, false, 'a house that is gone is no home');
  assert.ok(v.hp > 0);
});

test('a workplace the riders bring down gives two of them what it makes; one the player pulls down gives nothing', () => {
  const { s, raid, band } = town(5, { leaving: false, role: 'rider', dist: 5 });
  s.wood = 60;
  const b = { ...s.buildings.find((o) => o.kind === 'storehouse')!, id: 9999, kind: 'woodcutter' as const, work: 0 };
  raid.pillage = b.id;
  retarget(s, b, true);
  assert.ok(!band.some((u) => u.carry > 0));
  retarget(s, b);
  assert.deepEqual(band.map((u) => u.carry), [10, 10, 0, 0, 0]);
  assert.equal(s.wood, 40);
  assert.ok(band.every((u) => u.dest !== -2), 'they fight on');
});

test('the men carrying the general carry nothing else', () => {
  const { s, band } = town(6);
  const [x, z] = [band[2]!.x, band[2]!.z - 2];
  s.general.captive = { region: 0, since: -1000, way: { x, z, by: -1, mate: -1, up: false } };
  run(s, 20 * TICK_HZ, () => {
    const way = s.general.captive?.way;
    if (way?.up) for (const id of [way.by, way.mate]) assert.ok(!s.units.some((u) => u.id === id && u.carry > 0) && !s.plunder.captives.some((c) => c.by === id));
  });
});

test('words, and an older town', () => {
  assert.equal(listed({ wheat: 40, iron: 10 }), '40 wheat and 10 iron');
  assert.equal(listed({}), '');
  const { s, store } = town(2);
  assert.equal(heldIn(s, store, 'cloth') < 60, true);
  assert.equal(heldIn(s, store, 'gold'), 0);
  const old = JSON.parse(JSON.stringify(createState(3)));
  newRaid(old, 3);
  delete old.plunder;
  for (const r of old.raids) delete r.haul;
  old.version = 54;
  const m = migrate(old);
  assert.equal(m.version, SIM_VERSION);
  assert.deepEqual(m.plunder, { captives: [], sacks: [], hoards: [] });
  assert.equal(m.raids[0]!.haul, null);
  run(m, 5);
});

test('the same seed and orders give the same town, also through a save in the middle', () => {
  const play = (save: boolean): string => {
    let { s } = town(8, { folk: 10 });
    bystander(s, s.units.find((u) => u.raid >= 0)!, 1);
    run(s, 8 * TICK_HZ);
    assert.ok(s.plunder.captives.length > 0 && s.units.some((u) => u.kind === 'raider' && u.carry > 0));
    if (save) s = migrate(JSON.parse(JSON.stringify(s)));
    run(s, 60 * TICK_HZ);
    return hashState(s);
  };
  const a = play(false);
  assert.equal(play(false), a);
  assert.equal(play(true), a);
});

void findBuilding;
