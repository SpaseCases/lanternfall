// 31: the night before the assault. The siege camp sleeps under guard; what a guard sees; an engine set
// alight is missing in the morning; one a trip; caught; and a siege nobody disturbs goes as it always did.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIEGE, SIEGE_NIGHT, TICK_HZ } from '../src/sim/config.ts';
import { hourOf, isNight } from '../src/sim/clock.ts';
import { GEN_IDLE, generalUnit } from '../src/sim/general.ts';
import { hashState } from '../src/sim/hash.ts';
import { keepOf } from '../src/sim/grid.ts';
import { migrate } from '../src/sim/migrate.ts';
import { bedtime, lies, sees, watched } from '../src/sim/nightCamp.ts';
import { ransomProblem } from '../src/sim/capture.ts';
import { spawnSquad } from '../src/sim/army.ts';
import { step } from '../src/sim/sim.ts';
import { siegeFort } from '../src/sim/town.ts';
import type { Command, GeneralInput, Raid, SimState, Unit } from '../src/sim/types.ts';
import { besiege } from '../tools/siege-pieces.ts';

const gin = (p: Partial<GeneralInput> = {}): Command => ({ t: 'gen', input: { ...GEN_IDLE, fx: 0, fz: 1, ...p } });
const run = (s: SimState, n: number, p?: Partial<GeneralInput>): void => { for (let i = 0; i < n; i++) step(s, p ? [gin(p)] : []); };
const until = (s: SimState, max: number, done: () => boolean, p?: Partial<GeneralInput>): boolean => {
  for (let i = 0; i < max * TICK_HZ; i++) { if (done()) return true; run(s, 1, p); }
  return done();
};
const engines = (s: SimState): Unit[] => s.units.filter((u) => u.kind === 'ram' && u.hp > 0);
const men = (s: SimState): Unit[] => s.units.filter((u) => u.kind === 'raider' && u.hp > 0);

/** A siege with two catapults, camped, at 13:00 or thereabouts and on to the night, everyone in bed. */
function camp(seed = 1): { s: SimState; r: Raid } {
  const s = siegeFort(seed);
  while (Math.abs(hourOf(s.tick) - 12) > 0.05) step(s);
  const r = besiege(s, 0, ['catapult', 'catapult'], 2);
  assert.ok(until(s, 200, () => r.phase === 'gather'));
  assert.ok(until(s, 200, () => !!r.camp?.asleep), 'it falls asleep');
  assert.ok(isNight(s.tick));
  run(s, 12 * TICK_HZ);
  return { s, r };
}
/** Takes the general and stands him at (x, z). */
function general(s: SimState, x: number, z: number): Unit {
  step(s, [{ t: 'general', on: true }]);
  const u = generalUnit(s)!;
  [u.x, u.z] = [x, z];
  return u;
}
/** Every guard out of the way: far on the other side, so only the test's own doings count. */
const noGuards = (r: Raid): void => { r.camp!.watch = []; };

test('by night the camp lies down but for a few guards, who walk round; at dawn it is up', () => {
  const { s, r } = camp();
  const beds = men(s).filter((u) => lies(r, u));
  const guards = r.camp!.watch;
  assert.ok(guards.length >= 2 && guards.length <= 5, `${guards.length} guards`);
  assert.ok(beds.length >= (men(s).length - guards.length) * 0.9, `${beds.length} of ${men(s).length} lie`);
  for (const a of beds) for (const b of beds) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1, 'nobody lies on another');
  const g = s.units.find((u) => u.id === guards[0])!;
  const [x, z] = [g.x, g.z];
  run(s, 6 * TICK_HZ);
  const went = Math.hypot(g.x - x, g.z - z);
  assert.ok(went > 3 && went < 12, `a guard walked ${went.toFixed(1)} m`);
  assert.ok(until(s, 120, () => !bedtime(s.tick)));
  run(s, 2);
  assert.equal(r.camp!.asleep, false);
  assert.equal(r.camp!.shout, -1);
});

test('a siege left alone: every man and engine attacks, on the tick it always did', () => {
  for (const seed of [1, 2]) {
    const { s, r } = camp(seed);
    const [n, e] = [men(s).length, engines(s).length];
    assert.equal(n, r.men);
    assert.ok(until(s, 300, () => r.phase === 'assault'));
    assert.equal(s.tick - 1, r.until);
    assert.equal(men(s).length, n);
    assert.equal(engines(s).length, e);
    assert.ok(engines(s).every((u) => u.timer === 0 && u.hp === SIEGE.hp.catapult));
    assert.equal(r.camp, null);
    // Gathered at the fire again, as an army that never slept is.
    const far = Math.max(...men(s).map((u) => Math.hypot(u.x - r.gx, u.z - r.gz)));
    assert.ok(far < 5 + Math.sqrt(r.men), `the farthest is ${far.toFixed(1)} m from the fire`);
  }
});

test('what a guard sees: close by anyhow; farther off only in light and ahead of him', () => {
  const { s, r } = camp();
  const g = s.units.find((u) => r.camp!.watch.includes(u.id))!;
  // The way he's walking.
  const [x, z] = [g.x, g.z];
  run(s, TICK_HZ);
  const l = Math.hypot(g.x - x, g.z - z);
  const [fx, fz] = [(g.x - x) / l, (g.z - z) / l];
  const u = general(s, g.x, g.z);
  s.general.torch = false;
  /** `d` metres ahead of him, outward from the fire so its light doesn't count. */
  const at = (d: number): boolean => {
    const [ox, oz] = [(g.x - r.gx) / SIEGE_NIGHT.ring, (g.z - r.gz) / SIEGE_NIGHT.ring];
    const [vx, vz] = d > 0 ? [fx + ox * 0.5, fz + oz * 0.5] : [-fx + ox * 0.5, -fz + oz * 0.5];
    const k = Math.abs(d) / Math.hypot(vx, vz);
    [u.x, u.z] = [g.x + vx * k, g.z + vz * k];
    s.tick++; // (torches are worked out once a tick)
    const seen = sees(s, r, g, u);
    s.tick--;
    return seen;
  };
  assert.equal(at(3), true, 'close, in the dark');
  assert.equal(at(-3), true, 'close, behind him');
  assert.equal(at(9), false, 'nine metres off in the dark');
  s.general.torch = true;
  assert.equal(at(9), true, 'nine metres off with his torch lit');
  assert.equal(at(-9), false, 'behind his back');
  assert.equal(at(14), false, 'too far');
  s.general.torch = false;
  [u.x, u.z] = [r.gx + 2, r.gz];
  assert.equal(watched(s), 1, 'by their fire he is in light');
});

test('seen: a shout first, the camp up a few seconds later and after him; away from it, they lie down again', () => {
  const { s, r } = camp();
  const g = s.units.find((u) => r.camp!.watch.includes(u.id))!;
  general(s, g.x + 2, g.z);
  run(s, 2, {});
  assert.ok(r.camp!.shout > s.tick && r.camp!.asleep, 'the shout, the rest still lie');
  assert.equal(watched(s), 2);
  run(s, SIEGE_NIGHT.shout + 1, {});
  assert.equal(r.camp!.asleep, false);
  const u = generalUnit(s)!;
  [u.x, u.z] = [r.gx, r.gz + 20];
  u.hp = 150;
  const close = (): number => men(s).filter((m) => Math.hypot(m.x - u.x, m.z - u.z) < 8).length;
  const n = close();
  run(s, 3 * TICK_HZ, {});
  assert.ok(close() > n, 'they come for him');
  u.hp = 150;
  const keep = keepOf(s)!;
  [u.x, u.z] = [(keep.x + 1) * 2, (keep.y + 4) * 2];
  assert.ok(until(s, 30, () => r.camp!.asleep, {}), 'asleep again');
});

test('E held sets an engine alight: it is missing at the assault, and the camp wakes', () => {
  const { s, r } = camp();
  noGuards(r);
  const [e, other] = engines(s);
  const u = general(s, e!.x, e!.z - 2);
  u.hp = 1e5;
  run(s, SIEGE_NIGHT.hold - 5, { held: true });
  assert.equal(r.alight.length, 0, 'not yet');
  assert.ok(s.general.torch, 'his torch is out');
  run(s, 1, {});
  assert.equal(s.general.kindle, 0, 'let go: from the start again');
  run(s, SIEGE_NIGHT.hold, { held: true });
  assert.deepEqual(r.alight.map((a) => a.id), [e!.id]);
  assert.ok(s.general.burnt);
  run(s, SIEGE_NIGHT.blaze + 2, {});
  assert.equal(r.camp!.asleep, false, 'awake');
  // One a trip: the other won't catch.
  [u.x, u.z] = [other!.x, other!.z - 2];
  for (const m of men(s)) m.timer = -1000; // (kept off him)
  run(s, SIEGE_NIGHT.hold + 5, { held: true });
  assert.equal(r.alight.length, 1);
  run(s, SIEGE_NIGHT.burns, {});
  assert.deepEqual(engines(s).map((o) => o.id), [other!.id]);
  // Home, he may again.
  const keep = keepOf(s)!;
  [u.x, u.z] = [(keep.x + 1) * 2, (keep.y + 4) * 2];
  u.hp = 150;
  run(s, 1, {});
  assert.equal(s.general.burnt, false);
  for (const m of men(s)) m.timer = 0;
  step(s, [{ t: 'general', on: false }]);
  assert.ok(until(s, 300, () => r.phase === 'assault'));
  assert.equal(engines(s).length, 1);
});

test('not by day, not from the saddle, not a raid that only passes', () => {
  const { s, r } = camp();
  noGuards(r);
  const [e] = engines(s);
  const u = general(s, e!.x, e!.z - 2);
  s.general.horse = { hp: 100, out: true, x: u.x, z: u.z, hx: 0, hz: 1, pace: 0 };
  s.general.mounted = true;
  run(s, 1, { held: true });
  assert.equal(s.general.kindle, 0);
  s.general.mounted = false;
  r.siege = 0;
  run(s, 1, { held: true });
  assert.equal(s.general.kindle, 0);
  r.siege = 3;
  assert.ok(until(s, 200, () => !isNight(s.tick)));
  [u.x, u.z] = [e!.x, e!.z - 2];
  run(s, 1, { held: true });
  assert.equal(s.general.kindle, 0);
});

test('caught, he is a captive and no ransom brings him back before the assault', () => {
  const { s, r } = camp();
  const g = s.units.find((u) => r.camp!.watch.includes(u.id))!;
  const u = general(s, g.x + 1, g.z);
  u.hp = 10;
  assert.ok(until(s, 30, () => !!s.general.captive, {}));
  s.gold = 1000;
  s.veg = 1000;
  assert.ok(until(s, 60, () => s.general.captive!.way === null || r.phase === 'assault'));
  assert.notEqual(ransomProblem(s), null);
  assert.ok(until(s, 300, () => r.phase === 'assault'));
  assert.ok(s.general.captive);
});

test('soldiers riding out find a camp that fights back', () => {
  const { s, r } = camp();
  const n = men(s).length;
  spawnSquad(s, 'knight', 6, r.gx, r.gz + 24);
  run(s, 2);
  assert.equal(r.camp!.asleep, false, 'up before they are among them');
  assert.equal(r.camp!.shout, -1);
  assert.equal(men(s).length, n);
});

test('the same night from a save, tick for tick; and an older save opens', () => {
  const { s } = camp();
  const t = migrate(JSON.parse(JSON.stringify(s)));
  const g = s.units.find((u) => s.raids[0]!.camp!.watch.includes(u.id))!;
  const [x, z] = [g.x + 3, g.z];
  for (const o of [s, t]) {
    general(o, x, z);
    run(o, 8 * TICK_HZ, { mx: 1, sprint: true, held: true });
  }
  assert.equal(hashState(s), hashState(t));
  const old = JSON.parse(JSON.stringify(s));
  old.version = 49;
  for (const r of old.raids) delete r.camp, delete r.alight;
  delete old.general.kindle, delete old.general.burnt;
  const m = migrate(old);
  assert.equal(m.raids[0]!.camp, null);
  run(m, 30);
});
