// 7m: what's drawn up on the walls. On a curve the drawn wall leaves its tiles by up to 1.7 m; the
// general and the squads must be on the walk as drawn, and going from the ground through a stair
// tower and along the wall nobody's drawn feet may jump.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GRID, TICK_HZ, TILE } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { buildingAt, keepOf, lineTiles } from '../src/sim/grid.ts';
import { clearDeposits, clearTrees } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { route, type Port } from '../src/sim/stairTower.ts';
import { planAt, planSlot, SLOT_TILE, toWorld } from '../src/sim/stairs.ts';
import { onWall } from '../src/sim/walks.ts';
import type { Building, GeneralInput, SimState, Unit } from '../src/sim/types.ts';
import { steerGeneral } from '../src/render/motion.ts';
import { createTownView } from '../src/render/townView.ts';
import { feetAt } from '../src/render/unitView.ts';
import { drawnAt, onWalk, SIDE_IN, SIDE_OUT } from '../src/render/wallWalk.ts';
import { menOf, squadOut } from '../tools/squad-check.ts';

const mid = (t: number): number => (t + 0.5) * TILE;
const press = (mx: number, mz: number): GeneralInput => ({ mx, mz, fx: 0, fy: 0, fz: 1, click: false, hold: false, block: false, sprint: false, weapon: 'sword' });
const none = { near: () => [], diggings: new Float32Array(0) } as unknown as Parameters<typeof steerGeneral>[0];

/** A stone wall through these points (tiles from the keep's middle), a stair tower on it, all built and drawn. */
function town(pts: [number, number][], tower: (t: [number, number][]) => [number, number]): { s: SimState; b: Building; tiles: [number, number][] } {
  const s = createState(1, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  clearTrees(s, 0, 0, GRID, GRID);
  s.wood = s.stone = 1e6;
  s.weapons = 100;
  s.nextRaid = 1e9;
  const k = keepOf(s)!;
  const at = pts.map(([x, y]): [number, number] => [k.x + 1 + Math.round(x), k.y + 1 + Math.round(y)]);
  const tiles: [number, number][] = [];
  for (let i = 0; i + 1 < at.length; i++) {
    for (const t of lineTiles(...at[i]!, ...at[i + 1]!)) if (!tiles.some((q) => q[0] === t[0] && q[1] === t[1])) tiles.push([t[0], t[1]]);
    step(s, [{ t: 'wall', x0: at[i]![0], y0: at[i]![1], x1: at[i + 1]![0], y1: at[i + 1]![1], grade: 1 }]);
  }
  finishAll(s);
  const [x, y] = tower(tiles);
  step(s, [{ t: 'build', kind: 'stairtower', x, y }]);
  finishAll(s);
  const b = buildingAt(s, x, y)!;
  assert.equal(b?.kind, 'stairtower');
  createTownView(new THREE.Scene()).update(s, 1);
  return { s, b, tiles: tiles.filter(([a, c]) => buildingAt(s, a, c)?.kind === 'wall') };
}
const arc = (r: number, from: number, to: number, n: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
});
const CASES: [string, [number, number][], (t: [number, number][]) => [number, number]][] = [
  ['a curve', arc(14, 190, 350, 12), (t) => t[Math.floor(t.length / 2)]!],
  ['a gentle curve', arc(26, 230, 310, 10), (t) => t[Math.floor(t.length / 2)]!],
  ['a corner', [[-12, -10], [10, -10], [10, 8]], (t) => t[8]!],
  ['a slanting wall', [[-14, -4], [4, -22]], (t) => t[Math.floor(t.length / 2)]!],
  ['a shallow slant', [[-14, -10], [14, -16]], (t) => t[Math.floor(t.length / 2)]!],
];

for (const [name, pts, tower] of CASES) {
  test(`the general's drawn way through a stair tower and along ${name} has no jump, and he stays on the walk`, () => {
    const { s, b, tiles } = town(pts, tower);
    const plan = planAt(s, b.x, b.y, b.turn);
    step(s, [{ t: 'general', on: true }]);
    const g = s.units.find((u) => u.kind === 'general')!;
    const [dx, dy] = SLOT_TILE[plan.door]!;
    [g.x, g.z] = [mid(b.x + dx * 2 - (dx > 0 ? 1 : 0)), mid(b.y + dy * 2 - (dy > 0 ? 1 : 0))];
    let prev = [g.x, feetAt(s, g, g.x, g.z), g.z] as const;
    let far = 0;
    const move = (px: number, pz: number, what: string, near = 0.12): void => {
      for (let t = 0; Math.hypot(px - g.x, pz - g.z) > near; t++) {
        const d = Math.hypot(px - g.x, pz - g.z);
        const k = Math.min(1, d / 0.12);
        step(s, [{ t: 'gen', input: steerGeneral(none, s, g, press(((px - g.x) / d) * k, ((pz - g.z) / d) * k)) }]);
        const y = feetAt(s, g, g.x, g.z);
        assert.ok(Math.hypot(g.x - prev[0], g.z - prev[2]) < 0.2, `${what}: no jump`);
        assert.ok(Math.abs(y - prev[1]) < 0.16, `${what}: his feet jump ${prev[1].toFixed(2)} → ${y.toFixed(2)} at ${g.x.toFixed(2)}, ${g.z.toFixed(2)} (h ${g.h.toFixed(2)}, tw ${g.tw}, up ${g.up})`);
        assert.equal(g.climbTo, -1, `${what}: he walks, no ladder`);
        if (g.up && onWall(s, g)) assert.ok(onWalk(g.x, g.z)!.off < 0.1, `${what}: ${onWalk(g.x, g.z)!.off.toFixed(2)} m off the walk`);
        prev = [g.x, y, g.z];
        assert.ok(t < 240, `${what}: stuck at ${g.x.toFixed(2)}, ${g.z.toFixed(2)} (h ${g.h.toFixed(2)}, tw ${g.tw}, up ${g.up}) on the way to ${px.toFixed(2)}, ${pz.toFixed(2)}`);
      }
    };
    const inside = (from: Port, to: Port, what: string): void => {
      for (const [x, z] of route(from, to)) move(...toWorld(b, plan.turn, x, z), what);
    };
    assert.equal(plan.walks.length, 2, `${name}: a doorway each way`);
    let from: Port = { at: 'door', slot: planSlot(plan.door, plan.turn) };
    for (const j of plan.walks) {
      const out: Port = { at: 'walk', slot: planSlot(j.slot, plan.turn) };
      inside(from, out, 'up the stairs');
      // Along this arm of the wall to its end, tile by tile as drawn, and back.
      const first = tiles.findIndex(([x, y]) => y * GRID + x === j.tile);
      assert.ok(first >= 0);
      const way = first + 1 < tiles.length && Math.hypot(tiles[first + 1]![0] - b.x - 0.5, tiles[first + 1]![1] - b.y - 0.5) > Math.hypot(tiles[first]![0] - b.x - 0.5, tiles[first]![1] - b.y - 0.5) ? 1 : -1;
      const arm: [number, number][] = [];
      for (let i = first; tiles[i]; i += way) {
        const q = onWalk(mid(tiles[i]![0]), mid(tiles[i]![1]))!;
        assert.ok(q, 'a drawn walk by every wall tile');
        far = Math.max(far, Math.hypot(q.x - mid(tiles[i]![0]), q.z - mid(tiles[i]![1])));
        arm.push([q.x, q.z]);
      }
      assert.ok(arm.length > 3);
      for (const [x, z] of arm) move(x, z, 'along the wall', 0.35);
      assert.ok(g.up && onWall(s, g), 'he is up on the wall');
      for (const [x, z] of arm.reverse()) move(x, z, 'back along the wall', 0.35);
      from = out;
    }
    inside(from, { at: 'roof', x: -1.15, z: 1.15 }, 'up to the roof');
    inside({ at: 'roof', x: -1.15, z: 1.15 }, { at: 'door', slot: planSlot(plan.door, plan.turn) }, 'down and out');
    assert.ok(far < 1.8);
  });
}

test('men sent up onto a curved wall are drawn on its walk, all the way there and at their posts', () => {
  const { s, b, tiles } = town(...(CASES[0]!.slice(1) as [[number, number][], (t: [number, number][]) => [number, number]]));
  const k = keepOf(s)!;
  const q = squadOut(s, 'sword', 8, mid(k.x), mid(k.y - 3));
  const [tx, ty] = tiles[Math.floor(tiles.length / 2) - 4]!;
  step(s, [{ t: 'order', squad: q.id, order: 'walls', x: mid(tx), z: mid(ty) }]);
  const last = new Map<number, [number, number, number]>();
  const out: [number, number] = [0, 0];
  let most = 0;
  for (let i = 0; i < 60 * TICK_HZ; i++) {
    step(s);
    for (const u of menOf(s, q) as Unit[]) {
      if (u.climbTo >= 0) assert.fail('nobody climbs a ladder here');
      if (!u.up && u.tw < 0) {
        last.delete(u.id);
        continue;
      }
      drawnAt(u, u.x, u.z, out);
      const y = feetAt(s, u, out[0], out[1]);
      const p = last.get(u.id);
      if (p) {
        most = Math.max(most, Math.hypot(out[0] - p[0], out[1] - p[2]));
        assert.ok(Math.abs(y - p[1]) < 0.25, `feet jump ${p[1].toFixed(2)} → ${y.toFixed(2)} (h ${u.h}, tw ${u.tw})`);
      }
      if (u.up && onWall(s, u)) assert.ok(onWalk(out[0], out[1])!.off < 0.02, 'on the walk');
      last.set(u.id, [out[0], y, out[1]]);
    }
  }
  assert.ok(most < 0.45, `a man moved ${most.toFixed(2)} m in one tick`);
  const men = menOf(s, q) as Unit[];
  assert.ok(men.filter((u) => u.up && onWall(s, u)).length >= 6, `${men.filter((u) => u.up).length} of 8 up`);
  assert.ok(SIDE_IN + SIDE_OUT > 0.2 && b.hp > 0);
});
