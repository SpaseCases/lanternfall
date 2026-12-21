// Worn paths (src/render/paths.ts): they wear in where villagers walk, grow back, survive a save,
// and never touch the sim.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPathView } from '../src/render/city/pathView.ts';
import { packPaths, pathShape, pathsOf, PATH_LOOK, PATH_N, treadPaths, unpackPaths } from '../src/render/paths.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { DAY_TICKS, GRID, TILE } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { roadMask } from '../src/sim/roads.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';

const town = (): SimState => {
  const s = createState(1);
  s.nextRaid = NO_RAIDS;
  return s;
};
const run = (s: SimState, days: number, tread = true): void => {
  for (let i = 0; i < days * DAY_TICKS; i++) {
    step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
    if (tread) treadPaths(s);
  }
};
/** A villager walked by hand along z, one metre at a time, `times` there and back. */
const pace = (s: SimState, x: number, z0: number, z1: number, times: number): void => {
  const u = s.units.find((q) => q.kind === 'villager')!;
  for (let n = 0; n < times; n++) {
    for (let k = 0; k <= z1 - z0; k++) {
      u.x = x + 0.5;
      u.z = (n % 2 ? z1 - k : z0 + k) + 0.5;
      treadPaths(s);
    }
  }
};
const most = (s: SimState): number => Math.max(0, ...pathShape(pathsOf(s)).values());

const grown = town();
run(grown, 4);

test('paths wear in where villagers walk, off buildings and roads, and the sim never notices', () => {
  const plain = town();
  run(plain, 4, false);
  assert.equal(hashState(grown), hashState(plain), 'the same town with and without paths');
  const p = pathsOf(grown);
  assert.ok(p.used.size > 100, `cells worn: ${p.used.size}`);
  // A building or road put down since the last look-over is swept at the next one.
  const now = grown.tick;
  grown.tick = Math.ceil(now / PATH_LOOK) * PATH_LOOK;
  treadPaths(grown);
  grown.tick = now;
  const road = roadMask(grown);
  for (const k of p.used) {
    const t = Math.floor(Math.floor(k / PATH_N) / TILE) * GRID + Math.floor((k % PATH_N) / TILE);
    assert.ok(!road[t] && grown.grid[t] === 0);
    assert.ok(p.wear[k]! > 0 && p.wear[k]! <= 1);
  }
});

test('one walk hardly shows, many wear a narrow bare track, and it grows back when nobody comes', () => {
  const s = town();
  s.tick = 1;
  pace(s, 300, 300, 330, 1);
  assert.ok(most(s) < 0.1, `one walk: ${most(s)}`);
  pace(s, 300, 300, 330, 40);
  const shape = pathShape(pathsOf(s));
  assert.ok(shape.get(315 * PATH_N + 300)! > 0.6, 'bare in the middle');
  assert.ok((shape.get(315 * PATH_N + 302) ?? 0) < 0.15 && (shape.get(315 * PATH_N + 298) ?? 0) < 0.15, 'grass two metres off');
  // Nobody walks: over two seasons it is gone.
  const u = s.units.find((q) => q.kind === 'villager')!;
  s.units = [u];
  const at = most(s);
  let half = 0;
  for (let i = 0; i < 40 * DAY_TICKS; i++) {
    s.tick++;
    treadPaths(s);
    if (!half && i % 500 === 0 && most(s) < at / 2) half = i / DAY_TICKS;
  }
  assert.ok(half > 2 && half < 8, `half grown over after ${half} days`);
  assert.equal(pathsOf(s).used.size, 0);
});

test('standing still wears nothing, and side by side walks draw together into one path', () => {
  const s = town();
  s.tick = 1;
  const u = s.units.find((q) => q.kind === 'villager')!;
  u.x = u.z = 300.5;
  for (let i = 0; i < 100; i++) treadPaths(s);
  assert.equal(pathsOf(s).used.size, 0);
  pace(s, 300, 300, 330, 30);
  pace(s, 303, 300, 330, 12);
  const shape = pathShape(pathsOf(s));
  assert.ok(shape.get(315 * PATH_N + 303)! < pathsOf(s).wear[315 * PATH_N + 303]! * 0.75, 'the lesser one fades beside the busy one');
});

test('paths come back from a save as they were; a save without them starts with none', () => {
  const packed = JSON.parse(JSON.stringify(packPaths(pathsOf(grown)))) as unknown;
  const loaded = JSON.parse(JSON.stringify(grown)) as SimState;
  const p = unpackPaths(loaded, packed);
  assert.equal(pathsOf(loaded), p);
  const was = pathsOf(grown);
  for (const k of was.used) assert.ok(Math.abs(was.wear[k]! - p.wear[k]!) < 0.003);
  for (const bad of [undefined, null, 'x', [1], [-5, 9], [1e9, 5], [3, 'q']]) assert.equal(unpackPaths(loaded, bad).used.size, 0);
});

test('the drawn paths: trodden tiles come and go, plants move only where wear changed, a new town starts clean', () => {
  const s = town();
  s.tick = 1;
  const v = createPathView();
  assert.equal(v.update(s, 'summer'), null);
  pace(s, 300, 300, 330, 60);
  pathsOf(s).rev++;
  const moved = v.update(s, 'summer')!;
  assert.ok(moved.size > 20 && [...moved].every((k) => Math.abs((k % PATH_N) - 300) <= 2));
  assert.equal(v.trodden[157 * GRID + 150], 1);
  assert.ok(v.at(300.5, 315.5) > 0.6 && v.at(306, 315.5) === 0);
  assert.equal(v.update(s, 'summer'), null, 'nothing new, nothing to do');
  assert.ok(v.update(town(), 'summer')!.size > 20, 'the old town\'s paths are wiped');
  assert.ok(v.trodden.every((t) => t === 0) && v.at(300.5, 315.5) === 0);
});
