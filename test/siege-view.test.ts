// 8a part B: the siege as it's drawn and told: arms that let go as the stone leaves, ladders that lean on
// the wall and go over, climbers who get from the ground to the walk without a jump, the raid panel's line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SIEGE, SIEGE_SHOT, TICK_HZ, WALK, raidPlan } from '../src/sim/config.ts';
import { siegeFort } from '../src/sim/town.ts';
import { step } from '../src/sim/sim.ts';
import { climbOn, ladderFoot, ladderTilt, wallAt } from '../src/render/siegeClimb.ts';
import { groundAt } from '../src/render/city/terrain.ts';
import { ramSwing, siegeLook, siegePieces, throwLook } from '../src/render/siegeModels.ts';
import { raidLine, wonText } from '../src/ui/siegeWords.ts';
import { CAMP_LAYOUTS, campPlan } from '../src/render/siegeCamp.ts';
import { besiege } from '../tools/siege-pieces.ts';

test('a throwing arm is up as its stone leaves, and down and loaded before the next', () => {
  for (const k of ['catapult', 'trebuchet'] as const) {
    const R = SIEGE_SHOT[k].reloadTicks;
    const at = (cd: number) => throwLook(k, cd, R, 2, true);
    assert.equal(at(0).draw, 0);
    assert.ok(at(0).armed && at(R).draw === 0 && !at(R).armed, `${k}: the stone is gone once it's thrown`);
    assert.ok(at(R * 0.13).draw === 1 && at(R * 0.13).armed, `${k}: loaded again`);
    for (let cd = R; cd > R * 0.2; cd--) assert.ok(at(cd - 1).draw >= at(cd).draw - 1e-9, `${k} winds one way`);
  }
  assert.equal(ramSwing(0, 40), 0);
  assert.ok(ramSwing(12, 40) > 0.9, 'the ram swings back between blows');
});

test('what is being built shows less than what is finished', () => {
  for (const e of ['ram', 'tower', 'catapult', 'trebuchet'] as const) {
    const all = siegePieces(siegeLook(e)).length;
    let last = 0;
    for (const built of [0.1, 0.5, 0.95]) {
      const p = siegePieces(siegeLook(e, { built }));
      assert.ok(p.some((q) => q.piece === 'pile') && p.length >= last && p.length <= all + 1, `${e} at ${built}`);
      last = p.length;
    }
  }
});

test('a ladder leans on the wall, goes over when it is pushed and comes up again', () => {
  const lean = 0.3;
  const l = { raising: 0, down: 0, shove: 0 };
  assert.equal(ladderTilt(l, lean), lean);
  assert.ok(ladderTilt({ ...l, shove: SIEGE.shove - 1 }, lean) < lean * 0.3, 'pushed off the wall');
  assert.ok(ladderTilt({ ...l, down: SIEGE.lies - 2 * TICK_HZ }, lean) < -1.5, 'flat');
  assert.ok(Math.abs(ladderTilt({ ...l, raising: SIEGE.raise }, lean, 0) - ladderTilt({ ...l, down: 1 }, lean)) < 0.1, 'and raised from where it lies');
  assert.ok(Math.abs(ladderTilt({ ...l, raising: 1 }, lean) - lean) < 0.02);
});

test('raiders climb from the ground to the walk along their ladder, without a jump', () => {
  const s = siegeFort(1);
  const r = besiege(s, 0, [], 3);
  let climbs = 0, far = 0;
  const last = new Map<number, [number, number, number]>();
  for (let i = 0; i < 400 * TICK_HZ && climbs < 3; i++) {
    step(s);
    if (r.phase === 'gather') r.until = s.tick;
    for (const u of s.units) {
      if (u.kind !== 'raider') continue;
      const way = u.climbTo >= 0 ? climbOn(s, u) : null;
      if (!way) {
        const p = last.get(u.id);
        if (p && u.up) {
          climbs++;
          const w = wallAt(s.ladders[0]!.t, s.ladders[0]!.g);
          assert.ok(Math.abs(p[1] - (w.y + WALK.deck.wall)) < 0.5, 'he arrives at the walk');
        }
        last.delete(u.id);
        continue;
      }
      const p = last.get(u.id);
      if (p) far = Math.max(far, Math.hypot(way.x - p[0], way.y - p[1], way.z - p[2]));
      else assert.ok(Math.abs(way.y - groundAt(way.x, way.z)) < 0.4, 'he starts on the ground');
      last.set(u.id, [way.x, way.y, way.z]);
    }
  }
  assert.ok(climbs >= 3, `${climbs} climbed`);
  assert.ok(far < 0.5, `a step of ${far.toFixed(2)} m in a tick`);
  const f = ladderFoot(s.ladders[0]!.t, s.ladders[0]!.g);
  assert.ok(f.lean > 0.15 && f.lean < 0.6, `it leans ${f.lean.toFixed(2)}`);
});

test('the raid panel tells a siege apart: camped, building, attacking', () => {
  const s = siegeFort(1);
  const r = besiege(s, 0, ['ram', 'catapult'], 2);
  for (let i = 0; i < 300 * TICK_HZ && r.phase === 'march'; i++) step(s);
  r.seen = true;
  assert.match(raidLine(s).text, /^SIEGE: \d+ men, building 1 ram, 1 catapult · assault in \d+:\d\d$/);
  r.until = s.tick;
  step(s);
  step(s);
  assert.match(raidLine(s).text, /^SIEGE, THE ASSAULT: \d+ men, 1 ram, 1 catapult left$/);
  r.great = true;
  r.seen = false;
  assert.equal(raidLine(s).text, 'THE GREAT SIEGE! Not seen yet');
  assert.match(wonText(s, 60), /60 days/);
  assert.ok([0, 1, 2].some((i) => raidPlan(i).siege));
});

test('four winters in a row pitch four different camps, clear of the fire and of what is not free', () => {
  const seen = new Set<string>();
  for (let pick = 3; pick < 7; pick++) {
    const free = (x: number, _z: number, r: number) => x + r < 12;
    const p = campPlan({ pick, x: 0, z: 0, toTown: 1, men: 34, free });
    seen.add(p.layout);
    assert.ok(p.items.filter((i) => i.piece.startsWith('tent')).length >= 4, `${p.layout}: tents`);
    assert.equal(p.items.filter((i) => i.piece === 'tentC').length, 1, `${p.layout}: one chief`);
    for (const i of p.items) assert.ok(i.x < 12 && Math.hypot(i.x, i.z) > 1.5, `${p.layout}: ${i.piece} at ${i.x}, ${i.z}`);
    assert.deepEqual(campPlan({ pick, x: 0, z: 0, toTown: 1, men: 34, free }), p, 'the same camp each time it is drawn');
  }
  assert.equal(seen.size, CAMP_LAYOUTS.length);
});
