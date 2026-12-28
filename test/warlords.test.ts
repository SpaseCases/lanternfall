// 8c: the warlords: who holds the far valley, their strongholds, whose raid is whose, camps that
// grow, what taking a stronghold does, and the Great Siege with none to three of them left.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chiefOf } from '../src/sim/chiefs.ts';
import { CAMP, CHIEF, DAYS_PER_SEASON, GRID, GREAT_SIEGE_YEAR, HOLD, LORD, LORD_IDS, LORDS, START_HOUR, TICK_HZ, TILE, raidPlan, siegeForce, type LordId } from '../src/sim/config.ts';
import { isNight, tickAt } from '../src/sim/clock.ts';
import { landBlocked } from '../src/sim/field.ts';
import { keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { campHold, holdsOf } from '../src/sim/holds.ts';
import { migrate } from '../src/sim/migrate.ts';
import { NO_RAIDS, scoutsKnow } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import { claimProblem, claimStartPair, valleyOf } from '../src/sim/territory.ts';
import type { Raid, SimState, Unit } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { RING, testTown } from '../src/sim/town.ts';
import { maxHp } from '../src/sim/walls.ts';
import { campLord, lordOfRaid, lordStrength, nextPlan, standing } from '../src/sim/warlords.ts';
import { campWords, raidLine } from '../src/ui/siegeWords.ts';

const menIn = (s: SimState, r: number): Unit[] => s.units.filter((u) => u.camp === r && u.hp > 0 && !chiefOf(s, u)); // 33: the warlord himself apart
const smallCamps = (s: SimState, k: number): number[] => valleyOf(s).regions.filter((r) => campHold(valleyOf(s), r.id) === k && r.id !== s.warlords[k]!.region).map((r) => r.id);
const take = (s: SimState, k: number): void => step(s, [{ t: 'clearCamp', region: s.warlords[k]!.region }]);
/** The clock moved on to just before `day` and `hour` (nothing in between happens). */
const skipTo = (s: SimState, day: number, hour: number, before = 0): void => void (s.tick = tickAt(day, hour) - before);

test('raids go round the three of them; a beaten one\'s turn is a small band out of the wild', () => {
  const s = createState(3);
  const turns: LordId[] = [];
  for (let i = 1; turns.length < 9; i++) if (!raidPlan(i).siege) turns.push(lordOfRaid(s, i)!.id);
  for (let k = 0; k < 9; k += 3) assert.equal(new Set(turns.slice(k, k + 3)).size, 3);
  assert.equal(lordOfRaid(s, 0), null, 'the first is the wild\'s own');
  const w = lordOfRaid(s, 1)!;
  s.nextRaid = 1;
  assert.equal(nextPlan(s).lord, w.id);
  w.beaten = true;
  const p = nextPlan(s);
  assert.equal(p.lord, '');
  assert.equal(p.size, Math.max(3, Math.round(raidPlan(1).size * LORD.wild)));
  s.nextRaid = NO_RAIDS;
  assert.equal(nextPlan(s).lord, '');
});

test('clearing his small camps makes a warlord\'s bands smaller, down to LORD.alone', () => {
  const s = createState(6);
  s.nextRaid = NO_RAIDS;
  const k = [0, 1, 2].find((i) => smallCamps(s, i).length >= 2)!;
  const id = s.warlords[k]!.id;
  let last = lordStrength(s, id);
  assert.equal(last, 1);
  for (const r of smallCamps(s, k)) {
    step(s, [{ t: 'clearCamp', region: r }]);
    const now = lordStrength(s, id);
    assert.ok(now < last);
    last = now;
  }
  assert.ok(Math.abs(last - LORD.alone) < 1e-9);
});

/** The first real raid of this lord's in a town (from `year` on), stepped until it's on the field. */
function hisRaid(seed: number, id: LordId, year = 2): { s: SimState; raid: Raid } {
  const s = createState(seed);
  claimStartPair(s);
  s.nextRaid = Array.from({ length: 40 }, (_, i) => i).find((i) => { const p = raidPlan(i); return !p.siege && p.year >= year && lordOfRaid(s, i)?.id === id; })!;
  const p = nextPlan(s);
  assert.equal(p.lord, id);
  skipTo(s, p.day, p.hour, 5);
  for (let i = 0; i < 8; i++) step(s);
  return { s, raid: s.raids.at(-1)! };
}

test('each lord brings his own band, from the side his stronghold is on', () => {
  for (const id of LORD_IDS) {
    let seed = 1;
    while (!holdsOf(valleyFor(seed)).some((h) => h.lord === id)) seed++;
    const { s, raid } = hisRaid(seed, id, 3);
    const men = s.units.filter((u) => u.raid === raid.id && u.kind === 'raider');
    assert.equal(raid.lord, id);
    assert.equal(men.length, raid.men);
    assert.deepEqual(raid.hosts, [{ lord: id, from: men[0]!.id, to: men.at(-1)!.id }]);
    for (const [role, share] of LORDS[id].mix) assert.ok(men.filter((u) => u.role === role).length >= Math.floor(men.length * share), `${id}: ${role}`);
    const engines = s.units.filter((u) => u.raid === raid.id && u.kind === 'ram');
    if (id === 'hammer') assert.ok(engines.some((u) => u.engine === 'catapult'));
    else assert.equal(engines.length, 0);
    if (id === 'widow') assert.ok(isNight(s.tick));
    const h = holdsOf(valleyOf(s)).find((o) => o.lord === id)!;
    const keep = keepOf(s)!;
    const [dx, dy] = [h.x - keep.x, h.y - keep.y];
    assert.equal(raid.edge, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
    if (id === 'rider') assert.ok(raid.region > 0 && raid.target === s.regions[raid.region]!.outpost, 'the Red Rider makes for an outpost');
  }
});

test('camps gain a man a season, up to their limit, and not with your men beside them', () => {
  const s = createState(2);
  s.nextRaid = NO_RAIDS;
  const small = smallCamps(s, 0).concat(smallCamps(s, 1))[0]!;
  const big = s.warlords[0]!.region;
  const had = [menIn(s, small).length, menIn(s, big).length];
  for (let k = 1; k <= 12; k++) {
    skipTo(s, k * DAYS_PER_SEASON, 0, 1);
    step(s);
    step(s);
    assert.equal(menIn(s, small).length, Math.min(CAMP.most, had[0]! + k));
    assert.equal(menIn(s, big).length, Math.min(HOLD.men[1], had[1]! + k));
  }
  assert.equal(new Set(menIn(s, big).map((u) => u.slot)).size, menIn(s, big).length, 'a place of his own each');
  const t = createState(2);
  t.nextRaid = NO_RAIDS;
  const h = valleyOf(t).regions[small]!;
  step(t, [{ t: 'squad', type: 'knight', size: 1, x: (h.hx + 20) * TILE, z: h.hy * TILE }]);
  skipTo(t, DAYS_PER_SEASON, 0, 1);
  step(t);
  step(t);
  assert.equal(menIn(t, small).length, had[0]);
});

test('taking a stronghold: spoils, his raids over, a raid on its way called off, the ground free and the region yours to claim', () => {
  const s = createState(4);
  const first = lordOfRaid(s, 1)!;
  s.nextRaid = 1;
  const k = s.warlords.indexOf(first);
  const h = holdsOf(valleyOf(s))[k]!;
  const p = nextPlan(s);
  skipTo(s, p.day, p.hour, 1000);
  step(s);
  assert.equal(s.coming?.lord, first.id);
  assert.equal(claimProblem(s, h.region) === 'claimed', false);
  const before = [s.gold, s.weapons];
  take(s, k);
  step(s);
  assert.ok(first.beaten);
  assert.deepEqual([s.gold - before[0]!, s.weapons - before[1]!], [HOLD.gold, HOLD.weapons]);
  assert.notEqual(s.coming?.raid, 1, 'his raid is off (the horn may sound for the next one)');
  assert.equal(s.nextRaid, 2);
  assert.ok(s.events.some((e) => e.type === 'strongholdTaken') && s.events.some((e) => e.type === 'raidOff'));
  for (const t of h.stakes) assert.equal(landBlocked(s)[t], 0);
  s.regions[h.region]!.revealed = true;
  assert.equal(claimProblem(s, h.region), null, 'claimable though far from your land');
  s.nextRaid = NO_RAIDS;
  for (let i = 0; i < 3 * TICK_HZ; i++) step(s);
});

test('the Great Siege: each warlord left brings his own men and engines; with none left it is the wild\'s alone', () => {
  let last = Infinity;
  for (let beaten = 0; beaten <= 3; beaten++) {
    const s = createState(5);
    claimStartPair(s);
    s.nextRaid = NO_RAIDS;
    for (let k = 0; k < beaten; k++) take(s, k);
    step(s);
    step(s, [{ t: 'raid', size: 1, siege: 4 }]);
    // 32: the Great Siege comes as two camps, and each warlord's men stay together in one of them.
    assert.equal(s.raids.length, 2);
    assert.ok(s.raids.every((r) => r.great));
    const left = s.warlords.filter((w) => !w.beaten);
    const hosts = s.raids.flatMap((r) => r.hosts.map((o) => ({ ...o, raid: r.id })));
    assert.deepEqual(hosts.map((o) => o.lord).sort(), left.map((w) => w.id).sort());
    const men = s.raids.reduce((n, r) => n + r.men, 0);
    const host = LORD.siege - CHIEF.men + 1; // 33: he comes himself, in the place of some of them
    assert.equal(men, siegeForce(4).men + left.length * host);
    for (const o of hosts) assert.equal(s.units.filter((u) => u.raid === o.raid && u.id >= o.from && u.id <= o.to).length, host);
    assert.equal(s.raids.reduce((n, r) => n + r.engines.length, 0), siegeForce(4).engines.length + left.reduce((n, w) => n + LORDS[w.id].kit.engines.length, 0));
    assert.ok(men < last);
    last = men;
  }
  // Other winters are the wild's own.
  const s = createState(5);
  step(s, [{ t: 'raid', size: 1, siege: 2 }]);
  assert.equal(s.raids.at(-1)!.hosts.length, 0);
});

test('9l: the spring before the Great Siege says how many come and which warlords would join in; the beaten ones are left out', () => {
  const told = (beaten: number): string => {
    const s = createState(5);
    s.nextRaid = 12;
    s.warlords.slice(0, beaten).forEach((w) => (w.beaten = true));
    s.tick = tickAt((GREAT_SIEGE_YEAR - 1) * DAYS_PER_SEASON * 4, START_HOUR);
    step(s);
    return s.events.find((e) => /Great Siege/.test(e.msg))?.msg ?? '';
  };
  const host = LORD.siege - CHIEF.men + 1;
  assert.match(told(0), new RegExp(`about ${siegeForce(4).men} men, and ${3 * host} more from .+, .+ and `));
  assert.match(told(2), new RegExp(`and ${host} more from the`));
  assert.match(told(3), new RegExp(`about ${siegeForce(4).men} men\\.$`));
});

test('same seed, same game: a squad sent at a stronghold, a save in the middle', () => {
  const play = (save: boolean): string => {
    let s = createState(7);
    s.nextRaid = NO_RAIDS;
    addBuilding(s, 'barracks', keepOf(s)!.x + 8, keepOf(s)!.y + 8, true);
    const h = holdsOf(valleyOf(s))[0]!;
    const g = h.gates[0]!.out;
    step(s, [{ t: 'squad', type: 'knight', size: 12, x: (g % GRID) * TILE, z: Math.floor(g / GRID) * TILE }]);
    step(s, [{ t: 'order', squad: s.squads[0]!.id, order: 'camp', target: h.region, x: 0, z: 0 }]);
    for (let i = 0; i < 40 * TICK_HZ; i++) {
      if (save && i === 300) s = migrate(JSON.parse(JSON.stringify(s)));
      step(s);
    }
    assert.ok(menIn(s, h.region).length < HOLD.men[0], 'they fought');
    return hashState(s);
  };
  assert.equal(play(false), play(true));
});

test('the Red Rider plunders what lies outside the walls, and rides off when nothing does', () => {
  const town = (farm: boolean): SimState => {
    const s = testTown(3);
    s.nextRaid = NO_RAIDS;
    if (farm) addBuilding(s, 'farm', RING.max + 8, RING.max - 8, true);
    const broken = s.eventSeq;
    step(s, [{ t: 'raid', size: 10, lord: 'rider', edge: 1 }]);
    const raid = s.raids.at(-1)!;
    for (let i = 0; i < 60 * TICK_HZ && !raid.leaving && raid.pillage < 0; i++) step(s);
    if (farm) assert.equal(s.buildings.find((b) => b.id === raid.pillage)?.kind, 'farm');
    else assert.ok(s.events.some((e) => e.seq > broken && /nothing left to plunder/.test(e.msg)));
    return s;
  };
  town(true);
  const s = town(false);
  assert.ok(s.buildings.filter((b) => b.kind === 'wall').every((b) => b.hp === maxHp(b)), 'he never touched the walls');
});

test('the raid line says whose band is coming once the scouts know, and a camp says whose it is', () => {
  const s = createState(5);
  s.nextRaid = 1;
  const p = nextPlan(s);
  s.coming = { raid: 1, lord: p.lord, edge: 0, side: 0, region: -1 } as unknown as SimState['coming'];
  assert.match(raidLine(s).text, /^Raid in/);
  addBuilding(s, 'scoutpost', keepOf(s)!.x + 8, keepOf(s)!.y + 8, true);
  if (p.lord && scoutsKnow(s)) {
    assert.ok(raidLine(s).text.toLowerCase().startsWith(LORDS[p.lord].name.toLowerCase()));
    assert.ok(raidLine(s).more.includes(LORDS[p.lord].against));
  } else assert.fail('no lord, or the scouts know nothing');
  const w = s.warlords[0]!;
  assert.match(campWords(s, w.region), /stronghold, 15 men/);
  const small = s.regions.findIndex((_, r) => campLord(s, r) && !standing(s, r));
  assert.match(campWords(s, small), /^a camp of /);
});
