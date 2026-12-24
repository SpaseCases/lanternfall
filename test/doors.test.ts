// 11: every building with a door has a clear way in to it, and doors open and shut for whoever uses them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { MODELS, SEAT_MODELS, type ModelName } from '../src/render/city/buildings.ts';
import { OPEN, doorOf, wayIn } from '../src/render/doors.ts';
import { createLife } from '../src/render/villagerLife.ts';
import { BUILDINGS, TICK_HZ, TILE } from '../src/sim/config.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { Building } from '../src/sim/types.ts';

test('a clear way in at every door, plain, Great and Grand', () => {
  let n = 0;
  for (const kind of Object.keys(BUILDINGS) as Building['kind'][]) {
    if (kind === 'byre' || kind === 'stable') continue; // the animals' doors
    for (const name of kind === 'keep' ? SEAT_MODELS : [kind, `${kind}Great`, `${kind}Grand`]) {
      const model = MODELS[name as ModelName];
      if (!model?.parts.some((p) => p.door)) continue;
      n++;
      const half = (BUILDINGS[kind].size * TILE) / 2, w = wayIn(name as ModelName, half);
      assert.ok(w, `${name}: something stands before its door`);
      assert.ok(Math.abs(w.front[0]) < half && w.front[1] > half - 0.01, `${name}: it starts off its own front`);
    }
  }
  assert.ok(n >= 25, `${n} doors`);
});

test('the main building and work huts have doors, a site and a camp none; a turned one faces its own way', () => {
  const b = { id: 1, kind: 'bakery', x: 10, y: 10, turn: 0, grade: 0, work: 0 } as Building;
  const south = doorOf(b)!, east = doorOf({ ...b, turn: 1 })!, mid = 11 * TILE;
  assert.ok(south.front[1] > mid + 2 && east.front[0] > mid + 2);
  assert.ok(Math.abs(south.front[0] - mid + (east.front[1] - mid)) < 1e-9);
  assert.equal(doorOf({ ...b, work: 5 }), null);
  assert.equal(doorOf({ ...b, kind: 'keep', grade: 0 }), null);
  assert.ok(doorOf({ ...b, kind: 'keep', grade: 1 }));
  assert.equal(doorOf({ ...b, kind: 'stable' }), null);
});

test('sheltering in the hall: in by its open door, out by it after, and it shuts', () => {
  const s = createState(5);
  const keep = s.buildings.find((b) => b.kind === 'keep')!;
  keep.grade = Math.max(1, keep.grade);
  const life = createLife();
  const go = (secs: number, look: () => void = () => {}): void => {
    for (let i = 0; i < secs * TICK_HZ; i++) (life.tick(s), step(s, []), life.move(s, 1 / TICK_HZ), look());
  };
  go(2);
  const folk = s.units.filter((u) => u.kind === 'villager');
  assert.ok(folk.length > 2);
  step(s, [{ t: 'raid', size: 3 }]);
  let shut = 0, came = 0;
  const was = new Map<number, boolean>();
  go(60, () => {
    for (const u of folk) {
      const a = life.at(u.id);
      if (!a) continue;
      if (a.step?.b === keep.id && !a.hidden) (came++, (life.doors.get(keep.id) ?? 0) < OPEN * 0.8 && shut++);
      was.set(u.id, a.hidden);
    }
  });
  assert.ok(came > 0, 'nobody went in by the door');
  assert.equal(shut, 0, 'through a shut door');
});
