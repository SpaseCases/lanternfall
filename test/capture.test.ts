// 9: the general in the real game: captured when he falls, the ransom, storming the camp, squads without him, his calls to
// them, and a ballista in his own hands.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { foodOf } from '../src/sim/larder.ts';
import { captorsOf, ransomPrice, ransomProblem } from '../src/sim/capture.ts';
import { CAPTURE, DAY_TICKS, DAYS_PER_SEASON, ENGINE, GENERAL, GRID, SQUAD, TICK_HZ, TILE } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { GEN_IDLE, generalUnit } from '../src/sim/general.ts';
import { buildingAt, buildingCentre, keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { clearDeposits } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { laddersAt } from '../src/sim/stairs.ts';
import { addRaider, createState } from '../src/sim/state.ts';
import { stock } from '../src/sim/stores.ts';
import { valleyOf } from '../src/sim/territory.ts';
import type { Building, Command, GeneralInput, SimState, Squad, Unit } from '../src/sim/types.ts';
import { campLord } from '../src/sim/warlords.ts';
import { campWords } from '../src/ui/siegeWords.ts';
import { menOf, squadOut } from '../tools/squad-check.ts';

const gin = (p: Partial<GeneralInput> = {}): Command => ({ t: 'gen', input: { ...GEN_IDLE, fx: 0, fz: 1, ...p } });
const run = (s: SimState, n: number, c: Command[] = []): void => { for (let i = 0; i < n; i++) step(s, c); };
const seen = (s: SimState, type: string): boolean => s.events.some((e) => e.type === type);
/** A town on its land with the general out at (x, z), beside his keep if not said. */
function out(seed = 3, x?: number, z?: number): { s: SimState; g: Unit } {
  const s = createState(seed);
  s.nextRaid = 1e6;
  step(s, [{ t: 'general', on: true }]);
  const g = generalUnit(s)!;
  if (x !== undefined) [g.x, g.z] = [x, z!];
  return { s, g };
}
/** He falls, and with no raider about he's at the camp a moment later. */
const fall = (s: SimState, g: Unit): void => { g.hp = 0; run(s, CAPTURE.lie + 2); };
const camps = (s: SimState): number[] => s.regions.flatMap((r, i) => (r.camp === 'held' ? [i] : []));
const heart = (s: SimState, r: number): [number, number] => [(valleyOf(s).regions[r]!.hx + 0.5) * TILE, (valleyOf(s).regions[r]!.hy + 0.5) * TILE];

test('captured: the nearest camp takes him, its region is shown, and he cannot be called out', () => {
  const { s, g } = out();
  const far = (r: number): number => Math.hypot(heart(s, r)[0] - g.x, heart(s, r)[1] - g.z);
  const near = camps(s).sort((a, b) => far(a) - far(b))[0]!;
  fall(s, g);
  assert.equal(s.general.captive?.region, near);
  assert.ok(s.regions[near]!.revealed);
  assert.ok(seen(s, 'generalFell') && seen(s, 'generalTaken'));
  assert.match(campWords(s, near), /general is held here/);
  step(s, [{ t: 'general', on: true }]);
  assert.equal(generalUnit(s), null);
  run(s, 60 * TICK_HZ);
  assert.ok(s.general.captive, 'waiting does not bring him back');
});

test('captured by a warlord\'s band: one of his own camps, unless he fell beside another', () => {
  const { s, g } = out();
  const other = camps(s).map((r) => campLord(s, r)).find((w) => w && w.id !== campLord(s, captorsOf(s, g.x, g.z))?.id)!;
  step(s, [{ t: 'raid', size: 3, lord: other.id }]);
  assert.equal(campLord(s, captorsOf(s, g.x, g.z))!.id, other.id);
  const r = camps(s).find((o) => campLord(s, o)!.id !== other.id)!;
  const [x, z] = heart(s, r);
  assert.equal(captorsOf(s, x + 6, z), r);
});

/** A raid of n men round the fallen general, 60 m from the keep. */
function felled(n: number): { s: SimState; men: Unit[] } {
  const { s, g } = out();
  step(s, [{ t: 'raid', size: n }]);
  const men = s.units.filter((u) => u.kind === 'raider' && u.raid >= 0);
  const k = keepOf(s)!;
  [g.x, g.z] = [k.x * TILE, k.y * TILE + 60];
  men.forEach((m, i) => ([m.x, m.z] = [g.x + 5 + i * 1.5, g.z + 3]));
  g.hp = 0;
  step(s);
  return { s, men };
}
const until = (s: SimState, done: () => boolean, seconds: number): boolean => { for (let i = 0; i < seconds * TICK_HZ && !done(); i++) step(s); return done(); };

test('two raiders lift him and carry him off the field between them; only then is he at the camp', () => {
  const { s, men } = felled(4);
  const c = s.general.captive!;
  assert.ok(c.way && !c.way.up, 'he lies where he fell');
  assert.ok(ransomProblem(s) && !campWords(s, c.region).includes('general is held'));
  assert.ok(until(s, () => !!c.way?.up, 15), 'lifted');
  const [man, mate] = [c.way!.by, c.way!.mate].map((id) => men.find((m) => m.id === id)!) as [Unit, Unit];
  assert.ok(man && mate && man !== mate);
  const from = [c.way!.x, c.way!.z];
  run(s, 5 * TICK_HZ);
  assert.ok(Math.hypot(c.way!.x - from[0]!, c.way!.z - from[1]!) > 4, 'on the move');
  assert.deepEqual([c.way!.x, c.way!.z], [(man.x + mate.x) / 2, (man.z + mate.z) / 2]);
  let [near, wide, steps] = [Infinity, 0, 0];
  for (; c.way?.up && steps < 60 * TICK_HZ; steps++) {
    const d = Math.hypot(man.x - mate.x, man.z - mate.z);
    [near, wide] = [Math.min(near, d), Math.max(wide, d)];
    step(s);
  }
  assert.ok(steps > 10 * TICK_HZ && near > 2 && wide < 3.6, `they keep a pole's length apart: ${near.toFixed(2)} to ${wide.toFixed(2)} m`);
  assert.ok(until(s, () => !c.way, 400), 'off the field with him');
  assert.equal(man.raid, -2, 'the man in front went home');
  assert.ok(mate.raid === -2 || until(s, () => mate.raid === -2, 30), 'and his mate after him');
  assert.ok(s.general.captive && seen(s, 'generalTaken'));
});

test('kill either bearer and he is dropped till another comes; the last man takes him alone; kill them all and he still ends up at the camp', () => {
  const { s, men } = felled(3);
  const c = s.general.captive!;
  until(s, () => !!c.way?.up, 15);
  const [first, second] = [c.way!.by, c.way!.mate];
  const third = men.find((m) => m.id !== first && m.id !== second)!.id;
  men.find((m) => m.id === second)!.hp = 0;
  step(s);
  assert.ok(c.way && !c.way.up, 'dropped');
  assert.ok(until(s, () => !!c.way?.up, 30));
  assert.deepEqual([c.way!.by, c.way!.mate], [first, third], 'the next man helps');
  men.find((m) => m.id === first)!.hp = 0;
  step(s);
  assert.ok(c.way && !c.way.up, 'dropped again');
  assert.ok(until(s, () => !!c.way?.up, 30));
  assert.deepEqual([c.way!.by, c.way!.mate], [third, -1], 'the last man on his own');
  for (const m of men) m.hp = 0;
  run(s, 3);
  assert.equal(s.general.captive, c);
  assert.equal(c.way, null, 'gone all the same');
  assert.equal(s.regions[c.region]!.camp, 'held');
  assert.equal(generalUnit(s), null);
});

test('no ransom while a raid is on', () => {
  const { s, g } = out();
  fall(s, g);
  [s.gold, s.veg] = [100, 100];
  step(s, [{ t: 'raid', size: 3 }]);
  step(s, [{ t: 'ransom' }]);
  assert.ok(s.general.captive && s.gold === 100);
  assert.match(ransomProblem(s)!, /raid is over/);
  for (const u of s.units) if (u.kind === 'raider' && u.raid >= 0) u.hp = 0;
  step(s);
  step(s, [{ t: 'ransom' }]);
  assert.equal(s.general.captive, null);
});

test('the men of a camp he fell beside carry him to their own fire', () => {
  const { s, g } = out();
  const r = camps(s).find((o) => s.units.some((u) => u.camp === o))!;
  [g.x, g.z] = [heart(s, r)[0] + 7, heart(s, r)[1] + 7];
  g.hp = 0;
  step(s);
  const c = s.general.captive!;
  assert.ok(until(s, () => !!c.way?.up, 20), 'lifted');
  assert.ok(c.way!.mate >= 0, 'by two of them');
  assert.ok(until(s, () => !c.way, 40), 'brought in');
  assert.equal(c.region, r);
});

test('the ransom: the same all the first year, a little more each season after; paid in full or not at all', () => {
  const { s, g } = out();
  assert.ok(ransomProblem(s), 'nobody to pay for');
  fall(s, g);
  assert.deepEqual(ransomPrice(s), { gold: CAPTURE.gold, food: CAPTURE.food });
  const t = s.tick;
  s.tick = 4 * DAYS_PER_SEASON * DAY_TICKS - 1;
  assert.equal(ransomPrice(s).gold, CAPTURE.gold);
  s.tick += 1;
  assert.equal(ransomPrice(s).gold, CAPTURE.gold + CAPTURE.goldMore);
  s.tick = t;
  s.gold = CAPTURE.gold - 1;
  s.veg = 200;
  step(s, [{ t: 'ransom' }]);
  assert.ok(s.general.captive && seen(s, 'denied'));
  assert.equal(foodOf(s), 200, 'nothing taken');
  s.gold = 100;
  step(s, [{ t: 'ransom' }]);
  assert.equal(s.general.captive, null);
  assert.equal(stock(s, 'gold'), 100 - CAPTURE.gold);
  assert.equal(foodOf(s), 200 - CAPTURE.food);
  step(s, [{ t: 'general', on: true }]);
  assert.equal(generalUnit(s)!.hp, GENERAL.hp);
});

test('storming the camp frees him there, hurt; he walks home, or the player takes him', () => {
  for (const seed of [2, 3, 5]) {
    const { s, g } = out(seed);
    fall(s, g);
    const r = s.general.captive!.region;
    step(s, [{ t: 'clearCamp', region: r }]);
    const u = generalUnit(s)!;
    assert.ok(u && !s.general.captive && seen(s, 'generalBack'));
    assert.ok(Math.hypot(u.x - heart(s, r)[0], u.z - heart(s, r)[1]) < 6);
    assert.equal(u.hp, Math.round(GENERAL.hp * CAPTURE.hurt));
    const k = keepOf(s)!;
    const d0 = Math.hypot(u.x - k.x * TILE, u.z - k.y * TILE);
    run(s, 20 * TICK_HZ);
    assert.ok(Math.hypot(u.x - k.x * TILE, u.z - k.y * TILE) < d0 - 20, `seed ${seed}: on his way home`);
    step(s, [{ t: 'general', on: true }]);
    assert.ok(s.general.driven && u.ctrl === 'player');
  }
});

test('with no camp left he is held in the wild, and the ransom still frees him', () => {
  const { s, g } = out();
  step(s, camps(s).map((region) => ({ t: 'clearCamp', region })));
  fall(s, g);
  assert.equal(s.general.captive?.region, -1);
  [s.gold, s.veg] = [100, 100];
  step(s, [{ t: 'ransom' }]);
  assert.equal(s.general.captive, null);
});

test('squads lose heart sooner while he is a captive', () => {
  // 10 men, 6 left: more than half, less than breakAlone.
  const broke = (captive: boolean): boolean => {
    const s = createState(1, { territory: false });
    clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
    s.nextRaid = 1e6;
    if (captive) s.general.captive = { region: -1, since: 0, way: null };
    const q = squadOut(s, 'pike', 10, 60, 60, 0, 1);
    addRaider(s, 60, 66, 500, -1);
    run(s, 2);
    menOf(s, q).slice(0, 4).forEach((m) => (m.hp = 0));
    run(s, 3);
    return q.state === 'broken';
  };
  assert.ok(0.6 > SQUAD.breakShare && 0.6 < SQUAD.breakAlone);
  assert.equal(broke(false), false);
  assert.equal(broke(true), true);
});

/** Open ground, the general at (60, 60), and squads round him. */
function field(at: [number, number][]): { s: SimState; g: Unit; qs: Squad[] } {
  const s = createState(1, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  s.nextRaid = 1e6;
  step(s, [{ t: 'general', on: true }]);
  const g = generalUnit(s)!;
  [g.x, g.z] = [60, 60];
  return { s, g, qs: at.map(([x, z]) => squadOut(s, 'pike', 8, x, z, 0, 1)) };
}

test('calls: squads near him follow, hold where they are told, and stop when he goes', () => {
  const { s, g, qs } = field([[60, 50], [70, 50], [60, 130]]);
  step(s, [gin(), { t: 'call', order: 'follow' }]);
  assert.deepEqual(qs.map((q) => q.order), ['follow', 'follow', 'hold'], 'the third is out of hearing');
  run(s, 12 * TICK_HZ, [gin({ mx: 1 })]);
  assert.ok(g.x > 95, 'he walked off');
  run(s, 16 * TICK_HZ, [gin()]); // foot soldiers are slower than he is: they catch up
  for (const q of qs.slice(0, 2)) assert.ok(Math.hypot(q.ax - g.x, q.az - g.z) < 14, `they came along: ${Math.hypot(q.ax - g.x, q.az - g.z)}`);
  assert.ok(Math.hypot(qs[0]!.ax - qs[1]!.ax, qs[0]!.az - qs[1]!.az) > 2, 'one behind the other');
  step(s, [gin(), { t: 'call', order: 'hold' }]);
  assert.equal(qs[0]!.order, 'hold');
  step(s, [gin(), { t: 'call', order: 'follow' }]);
  step(s, [{ t: 'general', on: false }]);
  run(s, 2);
  assert.ok(qs.every((q) => q.order === 'hold'), 'back overhead they stand');
  step(s, [{ t: 'call', order: 'follow' }]);
  assert.ok(qs.every((q) => q.order === 'hold'), 'and nobody calls them');
});

test('calls: a charge goes at the raiders he looks at, not the nearer ones behind him', () => {
  const { s, qs } = field([[56, 52]]);
  addRaider(s, 60, 85, 30, -1);
  addRaider(s, 60, 48, 30, -1);
  step(s, [gin(), { t: 'call', order: 'charge' }]);
  assert.equal(qs[0]!.order, 'attack', '9v: pikemen go in; only knights and horsemen charge');
  assert.ok(qs[0]!.gz > 75, `at the far one: ${qs[0]!.gz}`);
  const b = field([[56, 52]]);
  step(b.s, [gin(), { t: 'call', order: 'charge' }]);
  assert.equal(b.qs[0]!.order, 'hold', 'nobody there: no charge');
});

/** An engine tower with a ballista in a wall north of the keep, the general up on its roof. */
function tower(): { s: SimState; g: Unit; b: Building } {
  const s = createState(1, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  s.wood = s.stone = s.iron = 5000;
  s.veg = 5000;
  s.nextRaid = 1e6;
  s.reserve = 0;
  const k = keepOf(s)!;
  const [kx, ky] = [k.x + 1, k.y - 9];
  step(s, [{ t: 'wall', x0: kx - 6, y0: ky, x1: kx + 6, y1: ky, grade: 1 }]);
  step(s, [{ t: 'build', kind: 'enginetower', x: kx, y: ky }]);
  finishAll(s);
  const b = buildingAt(s, kx, ky)!;
  step(s, [{ t: 'engine', kind: 'ballista', x: b.x, y: b.y }, { t: 'general', on: true }]);
  finishAll(s);
  const g = generalUnit(s)!;
  assert.ok(laddersAt(s, b.x, b.y).length > 0);
  // From the ground on the keep's side, straight at the tower: up its ladder.
  const c = buildingCentre(b);
  for (const x of [c.x - 1, c.x + 1]) {
    if (g.up) break;
    [g.x, g.z] = [x, c.z + 5];
    for (let i = 0; i < 12 * TICK_HZ && !g.up; i++) step(s, [gin({ mz: -1, fz: -1 })]);
  }
  assert.ok(g.up, 'he climbs an engine tower');
  run(s, 5, [gin()]);
  return { s, g, b };
}

test('a ballista in his hands: E, it winds without its crew, turns as he looks, hits what he aims at; E lets go', () => {
  const { s, g, b } = tower();
  const e = b.engine!;
  const c = buildingCentre(b);
  step(s, [gin({ use: true })]);
  assert.equal(s.general.engine, b.id);
  let n = 0;
  while (!e.loaded && n++ < 20 * TICK_HZ) step(s, [gin({ fz: -1, mx: 1 })]);
  assert.ok(Math.abs(n - ENGINE.ballista.reloadTicks) <= 2, `the crew's reload: ${n}`);
  assert.ok(e.az < -0.99, 'it came round to where he looks');
  assert.ok(Math.hypot(g.x - c.x, g.z - c.z) < 1.8 && g.up, 'he stays behind it');
  const r = addRaider(s, c.x, c.z - 30, 60, -1);
  const y = 5.8 + ENGINE.ballista.height;
  const l = Math.hypot(30, y - 1.2);
  const aim = { fx: 0, fy: (1.2 - y) / l, fz: -30 / l };
  for (let i = 0; i < 15; i++) (step(s, [gin(aim)]), ([r.x, r.z] = [c.x, c.z - 30]));
  step(s, [gin({ ...aim, click: true })]);
  assert.equal(e.loaded, false);
  for (let i = 0; i < TICK_HZ && r.hp > 0; i++) (([r.x, r.z] = [c.x, c.z - 30]), step(s, [gin(aim)]));
  assert.ok(r.hp <= 0, 'one bolt, one man');
  assert.equal(s.general.kills, 1);
  step(s, [gin({ use: true })]);
  assert.equal(s.general.engine, -1);
  // Taken again, then the engine goes: his hands are free.
  step(s, [gin({ use: true })]);
  step(s, [{ t: 'engine', kind: null, x: b.x, y: b.y }, gin()]);
  run(s, 2, [gin()]);
  assert.equal(s.general.engine, -1);
});

test('a bolt he sends level drops past the crew\'s reach instead of crossing the valley', () => {
  const { s, b } = tower();
  step(s, [gin({ use: true })]);
  for (let i = 0; i < 20 * TICK_HZ && !b.engine!.loaded; i++) step(s, [gin({ fz: -1 })]);
  step(s, [gin({ fz: -1, click: true })]);
  let far = 0;
  const c = buildingCentre(b);
  for (let i = 0; i < 4 * TICK_HZ; i++) {
    step(s, [gin({ fz: -1 })]);
    for (const o of s.shots) far = Math.max(far, Math.hypot(o.x - c.x, o.z - c.z));
  }
  assert.ok(far > ENGINE.ballista.range && far < 85, `${far} m`);
});

test('the same commands give the same game, from a saved copy too', () => {
  const play = (): SimState => {
    const { s, g } = out(3);
    squadOut(s, 'pike', 8, g.x + 4, g.z + 6, 0, 1);
    step(s, [gin(), { t: 'call', order: 'follow' }]);
    run(s, 5 * TICK_HZ, [gin({ mz: 1 })]);
    return s;
  };
  const a = play();
  const b = JSON.parse(JSON.stringify(play())) as SimState;
  for (const s of [a, b]) {
    s.gold = 100;
    fall(s, generalUnit(s)!);
    run(s, 100);
    step(s, [{ t: 'ransom' }, { t: 'general', on: true }]);
    run(s, 100, [gin({ mz: 1, click: true })]);
  }
  assert.equal(hashState(a), hashState(b));
});

test('a game saved while he is being carried goes on the same', () => {
  const { s } = felled(4);
  until(s, () => !!s.general.captive?.way?.up, 15);
  const b = JSON.parse(JSON.stringify(s)) as SimState;
  for (const q of [s, b]) run(q, 10 * TICK_HZ);
  assert.ok(s.general.captive?.way?.up);
  assert.equal(hashState(s), hashState(b));
});
