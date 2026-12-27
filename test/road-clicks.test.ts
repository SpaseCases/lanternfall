// 17: laying a road from click to click, and the turn a building's ghost takes, driven through the
// real BuildTool with a made-up canvas and camera (no browser).

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { groundAt } from '../src/render/city/terrain.ts';
import { TILE } from '../src/sim/config.ts';
import { keepOf, tileIndex } from '../src/sim/grid.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { Command, SimState } from '../src/sim/types.ts';

/** What the test needs of the tool (loaded by name: its file has browser types, which the tests' type check lacks). */
interface Tool {
  tool: string | null;
  problem: string | null;
  readonly laying: boolean;
  readonly turn: number;
  select(t: string | null): void;
  endRoad(): void;
  rotate(): void;
  update(): void;
}
const file = '../src/game/buildTool.ts';
const { BuildTool } = (await import(file)) as { BuildTool: new (...a: unknown[]) => Tool };

type Ev = { button: number; clientX: number; clientY: number; pointerId: number; ctrlKey: boolean };

function setUp() {
  const s = createState(1);
  const on: Record<string, (e: Ev) => void> = {};
  const el = { addEventListener: (n: string, f: (e: Ev) => void) => (on[n] = f), getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 1000 }), setPointerCapture: () => {} };
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
  const queue: Command[] = [];
  const tool = new BuildTool(new THREE.Scene(), camera, el, () => s, (c: Command) => queue.push(c));
  const fire = (n: string, button: number, dx = 0, ctrlKey = false): void => on[n]!({ button, clientX: 500 + dx, clientY: 500, pointerId: 1, ctrlKey });
  /** Looks straight down at a tile, so the middle of the screen is on it. */
  const to = ([x, y]: readonly [number, number]): void => {
    const [mx, mz] = [(x + 0.5) * TILE, (y + 0.5) * TILE];
    camera.position.set(mx, groundAt(mx, mz) + 80, mz);
    camera.lookAt(mx, 0, mz);
    camera.updateMatrixWorld();
    fire('pointermove', -1);
    tool.update();
  };
  const click = (at: readonly [number, number]): void => (to(at), fire('pointerdown', 0), fire('pointerup', 0));
  const run = (): void => (step(s, queue.splice(0)), tool.update());
  return { s, tool, queue, fire, to, click, run };
}

const has = (s: SimState, [x, y]: readonly [number, number]): boolean => s.roads.includes(tileIndex(x, y));

test('two clicks lay a road and the next starts at its end, until a right-click', () => {
  const { s, tool, queue, fire, to, click, run } = setUp();
  const k = keepOf(s)!;
  const [a, b, c] = [[k.x - 1, k.y + 3], [k.x - 7, k.y + 3], [k.x - 7, k.y + 8]] as const;
  tool.select('road');
  click(a);
  assert.equal(queue.length, 0, 'the first click only starts it');
  assert.ok(tool.laying);
  to(b);
  assert.match(tool.problem!, /Click to lay it/);
  click(b);
  assert.equal(queue.length, 1);
  run();
  assert.ok(has(s, a) && has(s, b));
  assert.ok(tool.laying, 'the next piece starts there');
  click(c);
  run();
  assert.ok(has(s, c));
  // Turning the camera (a right-drag) doesn't end it; a right-click does, and the tool stays.
  fire('pointerdown', 2), fire('pointerup', 2, 40);
  assert.ok(tool.laying);
  fire('pointerdown', 2), fire('pointerup', 2);
  assert.ok(!tool.laying);
  assert.equal(tool.tool, 'road');
  // A Mac's ctrl-click too, and it lays nothing.
  click(a);
  fire('pointerdown', 0, 0, true);
  assert.ok(!tool.laying && queue.length === 0);
});

test('a drag still lays one piece, two clicks on a spot lay one tile, and another tool ends the road', () => {
  const { s, tool, queue, fire, to, click, run } = setUp();
  const k = keepOf(s)!;
  tool.select('road');
  to([k.x - 1, k.y + 5]), fire('pointerdown', 0), to([k.x + 3, k.y + 5]), fire('pointerup', 0);
  assert.equal(queue.length, 1);
  run();
  assert.equal(s.roads.length, 5);
  tool.endRoad();
  click([k.x - 6, k.y + 7]);
  click([k.x - 6, k.y + 7]);
  run();
  assert.equal(s.roads.length, 6);
  assert.ok(!tool.laying);
  assert.ok(tool.problem);
  // Loose: it says so before the click.
  to([k.x - 8, k.y + 9]);
  click([k.x - 8, k.y + 9]);
  to([k.x - 12, k.y + 9]);
  assert.match(tool.problem!, /Not joined to your main building/);
  tool.select('house');
  assert.ok(!tool.laying);
});

test("a house's door faces its road until Z turns it, and the next one faces its own again", () => {
  const { s, tool, queue, to, click, run } = setUp();
  s.wood = 500;
  const k = keepOf(s)!;
  // A road going west from the keep; a house south of it faces north.
  step(s, [{ t: 'road', x0: k.x - 1, y0: k.y + 1, x1: k.x - 9, y1: k.y + 1 }]);
  tool.select('house');
  const at = [k.x - 4, k.y + 2] as const;
  to([at[0] + 1, at[1] + 1]);
  assert.equal(tool.turn, 2);
  tool.rotate();
  tool.update();
  assert.equal(tool.turn, 3);
  click([at[0] + 1, at[1] + 1]);
  run();
  const h = s.buildings.find((b) => b.kind === 'house')!;
  assert.equal(h.turn, 3, 'Z decided');
  to([k.x - 7, k.y + 3]);
  assert.equal(tool.turn, 2, 'the next faces the road again');
  click([k.x - 7, k.y + 3]);
  assert.ok(!('turn' in queue[0]!));
  run();
  assert.deepEqual(s.buildings.filter((b) => b.kind === 'house').map((b) => b.turn), [3, 2]);
});
