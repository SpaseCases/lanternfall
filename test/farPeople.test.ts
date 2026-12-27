// 13b: far people are brought up to date every other frame, nobody else, and end up where they'd be anyway.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { TICK_HZ } from '../src/sim/config.ts';
import { keepOf } from '../src/sim/grid.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { createMotion, mayWait, WAIT, type Again } from '../src/render/motion.ts';
import { menOf, squadOut } from '../tools/squad-check.ts';

const FRAME = 1 / 60;

test('13b: who may be left as he was for a frame', () => {
  const eye = { x: 0, y: 40, z: 0, general: { x: 500, z: 0 } }, man = { x: 100, z: 0, vx: 1.5, vz: 0 };
  assert.ok(mayWait(man, 0, eye, FRAME));
  assert.ok(!mayWait({ ...man, x: WAIT.eye * 0.5 }, 0, eye, FRAME), 'not near the eye');
  assert.ok(!mayWait(man, 0, { ...eye, general: { x: 100, z: WAIT.general - 1 } }, FRAME), 'not near the general');
  assert.ok(!mayWait({ ...man, vx: 12 }, 0, eye, FRAME), 'not where the step would show');
  assert.ok(!mayWait({ ...man, vx: 3.5 }, 0, eye, 1 / 15), 'nor when frames are long');
});

test('13b: half of the far wait each frame, never twice running, and stand where they would have', () => {
  const s = createState(3), k = keepOf(s)!, q = squadOut(s, 'knight', 12, k.x * 2, k.y * 2 + 16);
  step(s, [{ t: 'order', squad: q.id, order: 'move', x: k.x * 2 + 30, z: k.y * 2 + 16 }]);
  const all = createMotion(), some = createMotion(), prev = new Map<number, [number, number]>();
  const eye = { x: k.x * 2, y: 120, z: k.y * 2, general: undefined };
  const again: Again = { ok: true, m: new THREE.Matrix4(), pos: new THREE.Vector3(), yaw: 0, body: '', clip: 0, tints: undefined, torch: null };
  let waited = 0, drawn = 0, walked = 0;
  for (let t = 0; t < 8 * TICK_HZ; t++) {
    for (const u of s.units) prev.set(u.id, [u.x, u.z]);
    all.tick(s);
    some.tick(s);
    step(s);
    const n = Math.round(60 / TICK_HZ);
    for (let f = 1; f <= n; f++) {
      const at = (u: { id: number; x: number; z: number }): [number, number] => { const p = prev.get(u.id) ?? [u.x, u.z]; return [p[0] + ((u.x - p[0]) * f) / n, p[1] + ((u.z - p[1]) * f) / n]; };
      const was = new Set(menOf(s, q).filter((u) => some.body(u.id)?.skip).map((u) => u.id));
      all.place(s, at, FRAME);
      some.place(s, at, FRAME, undefined, eye);
      for (const u of menOf(s, q)) {
        const a = all.body(u.id)!, b = some.body(u.id)!;
        b.again = again;
        drawn++;
        if (b.skip) waited++;
        assert.ok(!(b.skip && was.has(u.id)), 'never two frames running');
        walked = Math.max(walked, Math.hypot(a.vx, a.vz));
        assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.2, `${Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)} m apart`);
      }
    }
  }
  assert.ok(walked > 1, 'they were on the move');
  assert.ok(waited > drawn * 0.4 && waited < drawn * 0.55, `${waited} of ${drawn} waited`);
});

test('13b: bandits of an unexplored camp get no body until their region is seen', () => {
  const s = createState(3), hidden = s.units.find((u) => u.camp >= 0 && !s.regions[u.camp]!.revealed)!;
  assert.ok(hidden, 'a camp nobody has found');
  const motion = createMotion(), place = (): void => motion.place(s, (u) => [u.x, u.z], FRAME);
  place();
  assert.equal(motion.body(hidden.id), undefined);
  s.regions[hidden.camp]!.revealed = true;
  place();
  assert.ok(motion.body(hidden.id));
});
