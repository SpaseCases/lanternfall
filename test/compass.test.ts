// 30: the general finds the fight: the compass's directions and marks, where he may step out and where not,
// and that a band nobody has seen is never marked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bearingTo, compassMarks, facingOf, metresSay, offBy, onStrip, yawTo } from '../src/game/compass.ts';
import { raidBands, seenFoes } from '../src/game/raidBands.ts';
import { GRID, SIM_VERSION, STEP_OUT, TILE } from '../src/sim/config.ts';
import { generalUnit } from '../src/sim/general.ts';
import { keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import { mayStepOut, stepOutAt, type StepOutPlace } from '../src/sim/stepOut.ts';
import type { SimState, Unit } from '../src/sim/types.ts';
import { band, field, keepCentre, menOf, squadOut } from '../tools/squad-check.ts';

const near = (a: number, b: number, why = ''): void => assert.ok(Math.abs(a - b) < 1e-6, `${why} ${a} is not ${b}`);
const door = (s: SimState): [number, number] => { const k = keepOf(s)!; return [(k.x + 1.5) * TILE, (k.y + 3.3) * TILE]; };
/** Takes him out there, as the game does; where he stands. */
function takeAt(s: SimState, p: StepOutPlace): Unit {
  step(s, [{ t: 'general', on: true, ...p }]);
  return generalUnit(s)!;
}
const gap = (a: { x: number; z: number }, x: number, z: number): number => Math.hypot(a.x - x, a.z - z);

test('directions all the way round, and the facing agrees with his view', () => {
  for (let deg = 0; deg < 360; deg += 15) {
    const a = (deg * Math.PI) / 180;
    const [tx, tz] = [100 + Math.sin(a) * 50, 100 - Math.cos(a) * 50];
    near(offBy(bearingTo(100, 100, tx, tz), deg), 0, `bearing ${deg}`);
    const yaw = yawTo(100, 100, tx, tz);
    near(offBy(facingOf(yaw), deg), 0, `yaw ${deg}`);
    // The view looks along (-sin yaw, -cos yaw): at what he turned to.
    near(-Math.sin(yaw), Math.sin(a));
    near(-Math.cos(yaw), -Math.cos(a));
  }
  assert.equal(bearingTo(0, 0, 10, 0), 90, 'east is +x');
});

test('the strip: right of his facing is right on it, across north too, and what is behind waits at the nearer end', () => {
  assert.deepEqual(onStrip(offBy(90, 90)), { at: 0.5, edge: 0 });
  near(onStrip(offBy(10, 350)).at, 0.5 + 20 / 180);
  near(onStrip(offBy(350, 10)).at, 0.5 - 20 / 180);
  assert.deepEqual(onStrip(offBy(170, 0)), { at: 1, edge: 1 });
  assert.deepEqual(onStrip(offBy(190, 0)), { at: 0, edge: -1 });
  assert.deepEqual([metresSay(41.6), metresSay(243)], ['42 m', '240 m']);
});

test('a band nobody has seen is never marked; once seen, only the nearest is', () => {
  const s = field(1);
  const [x, z] = door(s);
  const far = band(s, 6, x + 200, z);
  const close = band(s, 4, x, z - 90);
  const bands = (): { x: number; z: number }[] => compassMarks(s, x, z).filter((m) => m.kind === 'band');
  far.seen = close.seen = false;
  assert.deepEqual([bands().length, seenFoes(s.units, s.raids).length], [0, 0]);
  far.seen = true;
  assert.equal(seenFoes(s.units, s.raids).length, 6);
  assert.ok(bands().length === 1 && gap(bands()[0]!, x + 200, z) < 5, 'the nearer one is not given away');
  close.seen = true;
  assert.equal(raidBands(s.units, x, z, s.raids).length, 2);
  assert.ok(gap(bands()[0]!, x, z - 90) < 5, 'the nearest');
  assert.equal(bands().length, 1);
});

test('he steps out at a squad, on free ground behind it with nobody on it, in the same place each time', () => {
  const go = (): [SimState, Unit] => {
    const s = field(1);
    const [kx, kz] = keepCentre(s);
    const q = squadOut(s, 'pike', 10, kx + 60, kz);
    const men = menOf(s, q).map((u) => ({ x: u.x, z: u.z }));
    const g = takeAt(s, { squad: q.id });
    assert.ok(Math.min(...men.map((m) => gap(g, m.x, m.z))) < 5, 'beside them');
    assert.ok(gap(g, ...door(s)) > 40, 'not at the keep');
    assert.equal(s.grid[Math.floor(g.z / TILE) * GRID + Math.floor(g.x / TILE)], 0);
    return [s, g];
  };
  assert.equal(hashState(go()[0]), hashState(go()[0]));
});

test('a squad that is running, gone or not his is no place to step out: he uses the door', () => {
  for (const how of ['broken', 'rally', 'enemy', 'dead', 'none'] as const) {
    const s = field(1);
    const [kx, kz] = keepCentre(s);
    const q = squadOut(s, 'pike', 10, kx + 60, kz);
    if (how === 'broken' || how === 'rally') q.state = how;
    if (how === 'enemy') q.side = 1;
    if (how === 'dead') for (const u of menOf(s, q)) u.hp = 0;
    const p = { squad: how === 'none' ? 999 : q.id };
    assert.equal(mayStepOut(s, p), false, how);
    assert.equal(stepOutAt(s, p), null, how);
    assert.ok(gap(takeAt(s, p), ...door(s)) < 1, how);
  }
});

test('a gate: only a finished one with a soldier by it, and he stands on the town side', () => {
  const s = field(1);
  const k = keepOf(s)!;
  // A wall from edge to edge 20 tiles east of the keep, with a gate in it.
  const wx = k.x + 20;
  for (let y = 0; y < GRID; y++) if (y !== k.y + 1) addBuilding(s, 'wall', wx, y, true);
  const gate = addBuilding(s, 'gate', wx, k.y + 1, true);
  const [gx, gz] = [(gate.x + 0.5) * TILE, (gate.y + 0.5) * TILE];
  const p = { gate: gate.id };
  assert.equal(mayStepOut(s, p), false, 'nobody there');
  const q = squadOut(s, 'pike', 4, gx - STEP_OUT.manned - 20, gz);
  assert.equal(mayStepOut(s, p), false, 'too far off');
  // They stand outside it.
  menOf(s, q).forEach((u, i) => ([u.x, u.z] = [gx + 4, gz + i]));
  assert.equal(mayStepOut(s, p), true);
  gate.work = 5;
  assert.equal(mayStepOut(s, p), false, 'not built yet');
  gate.work = 0;
  assert.equal(mayStepOut(s, { gate: k.id }), false, 'the keep is no gate');
  const g = takeAt(s, p);
  assert.ok(g.x < gx && gap(g, gx, gz) < 7, `inside the wall: ${g.x} of ${gx}`);
});

test('out already, or a captive: the place changes nothing', () => {
  const s = field(1);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'pike', 10, kx + 60, kz);
  takeAt(s, {});
  step(s, [{ t: 'general', on: false }]);
  assert.ok(gap(takeAt(s, { squad: q.id }), ...door(s)) < 3, 'taken up where he walks');
  const c = createState(3);
  takeAt(c, {}).hp = 0;
  for (let i = 0; i < 400 && !c.general.captive; i++) step(c, []);
  assert.ok(c.general.captive);
  step(c, [{ t: 'general', on: true, squad: 1 }]);
  assert.equal(generalUnit(c), null);
});

test('a save from before opens', () => {
  const s = JSON.parse(JSON.stringify(createState(3)));
  s.version = 47;
  assert.equal(migrate(s).version, SIM_VERSION);
});
