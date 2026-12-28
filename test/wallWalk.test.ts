// 7m: what's drawn up on the walls. On a curve the drawn wall leaves its tiles by up to 1.7 m; the
// general and the squads must be on the walk as drawn, and going from the ground through a stair
// tower and along the wall nobody's drawn feet may jump.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GENERAL, GRID, TICK_HZ, TILE } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { buildingAt, keepOf, lineTiles } from '../src/sim/grid.ts';
import { clearDeposits, clearTrees } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { ROOF, route, type Port } from '../src/sim/stairTower.ts';
import { planAt, planSlot, SLOT_TILE, toWorld } from '../src/sim/stairs.ts';
import { onWall } from '../src/sim/walks.ts';
import type { Building, GeneralInput, SimState, Unit } from '../src/sim/types.ts';
import { CLANS, DEFAULT_CLAN, wearClan } from '../src/render/city/clanWalls.ts';
import { createMotion, steerGeneral } from '../src/render/motion.ts';
import { createTownView } from '../src/render/townView.ts';
import { feetAt } from '../src/render/unitView.ts';
import { drawnAt, drawnMiddle, EYE_NEAR, EYE_NEAR_INSIDE, onWalk, SIDE_IN, SIDE_OUT } from '../src/render/wallWalk.ts';
import { menOf, squadOut } from '../tools/squad-check.ts';

const mid = (t: number): number => (t + 0.5) * TILE;
const press = (mx: number, mz: number): GeneralInput => ({ mx, mz, fx: 0, fy: 0, fz: 1, click: false, hold: false, block: false, sprint: false, weapon: 'sword', use: false, torch: false, held: false, nx: 0, nz: 0 });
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
  const q = squadOut(s, 'knight', 8, mid(k.x), mid(k.y - 3));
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

test('on the ground beside a curved wall, inside and outside, the general and the squads keep out of the stone as drawn', () => {
  for (const grade of [1, 0] as const) {
    const { s, tiles } = town(...(CASES[0]!.slice(1) as [[number, number][], (t: [number, number][]) => [number, number]]));
    if (!grade) {
      for (const [x, y] of tiles) buildingAt(s, x, y)!.grade = 0;
      s.gridRev++;
      createTownView(new THREE.Scene()).update(s, 1);
    }
    const k = keepOf(s)!;
    const [cx, cz] = [(k.x + 1.5) * TILE, (k.y + 1.5) * TILE];
    step(s, [{ t: 'general', on: true }]);
    const g = s.units.find((u) => u.kind === 'general')!;
    const lines = drawnMiddle();
    const toWall = (x: number, z: number): number => lines.reduce((m, q) => Math.min(m, Math.hypot(q[0] - x, q[1] - z)), Infinity);
    let least = Infinity;
    for (const side of [-1, 1]) {
      // Along the curve up to the tower, leaning on the wall all the way.
      let a = 200;
      const r = (14 + side * 2.2) * TILE;
      [g.x, g.z] = [cx + r * Math.cos((a * Math.PI) / 180), cz + r * Math.sin((a * Math.PI) / 180)];
      for (let t = 0; t < 1500 && a < 252; t++) {
        a = ((Math.atan2(g.z - cz, g.x - cx) * 180) / Math.PI + 360) % 360;
        const [c, d] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
        const lean = t % 20 < 10 ? 0.5 : 0; // easing off now and then, or a step in the tiles holds him
        step(s, [{ t: 'gen', input: steerGeneral(none, s, g, press(-d * 0.8 - side * c * lean, c * 0.8 - side * d * lean)) }]);
        if (t > 40) least = Math.min(least, toWall(g.x, g.z));
      }
      assert.ok(a >= 250, `grade ${grade}, side ${side}: he got along it, only to ${a.toFixed(0)} degrees`);
    }
    assert.ok(least > (grade ? 1.2 : 0.75), `grade ${grade}: the general ${least.toFixed(2)} m from the drawn wall's middle`);
    // Swordsmen posted at its foot, as the game draws them.
    const motion = createMotion();
    motion.obstacles.setBuildings(s);
    const q = squadOut(s, 'knight', 12, mid(k.x), mid(k.y - 3));
    const [tx, ty] = tiles[Math.floor(tiles.length / 2) - 5]!;
    step(s, [{ t: 'order', squad: q.id, order: 'walls', x: mid(tx), z: mid(ty) }]);
    let foot = 0;
    for (let i = 0; i < 45 * TICK_HZ; i++) {
      motion.tick(s);
      step(s);
      motion.place(s, (u) => [u.x, u.z], 1 / TICK_HZ);
      if (i < 40 * TICK_HZ) continue;
      for (const u of menOf(s, q) as Unit[]) {
        const o = motion.body(u.id)!;
        if (o.hi) continue;
        foot++;
        const d = toWall(o.x, o.z);
        assert.ok(d > (grade ? 1.1 : 0.65), `grade ${grade}: a man at the foot ${d.toFixed(2)} m from the drawn wall's middle`);
      }
    }
    assert.ok(foot > 0, `grade ${grade}: men at its foot`);
  }
});

/** Every triangle drawn within `r` metres of (x, z), with its box. */
function drawnNear(s: SimState, x: number, z: number, r: number): { t: THREE.Triangle; box: THREE.Box3 }[] {
  const scene = new THREE.Scene();
  createTownView(scene).update(s, 1);
  const out: { t: THREE.Triangle; box: THREE.Box3 }[] = [];
  const m = new THREE.Matrix4();
  scene.traverse((o) => {
    const im = o as THREE.InstancedMesh;
    const pos = im.geometry?.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!im.isInstancedMesh || !pos) return;
    const idx = im.geometry.index;
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, m);
      if (Math.hypot(m.elements[12]! - x, m.elements[14]! - z) > r) continue;
      for (let j = 0; j < (idx ?? pos).count; j += 3) {
        const v = [0, 1, 2].map((q) => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(j + q) : j + q).applyMatrix4(m));
        out.push({ t: new THREE.Triangle(v[0], v[1], v[2]), box: new THREE.Box3().setFromPoints(v) });
      }
    }
  });
  return out;
}

for (const clan of ['frontier', 'bastion', 'merchant'] as const) {
  test(`his eyes never cut into the ${clan} clan's stone: up the tower, along the wall, on the roof, pushed up against anything`, () => {
    assert.ok(clan in CLANS);
    wearClan(clan);
    try {
      const { s, b } = town([[-8, -10], [8, -10]], (t) => t[8]!);
      const plan = planAt(s, b.x, b.y, b.turn);
      const drawn = drawnNear(s, (b.x + 1) * TILE, (b.y + 1) * TILE, 14);
      assert.ok(drawn.length > 5000);
      step(s, [{ t: 'general', on: true }]);
      const g = s.units.find((u) => u.kind === 'general')!;
      const [dx, dy] = SLOT_TILE[plan.door]!;
      [g.x, g.z] = [mid(b.x + dx), mid(b.y + dy)];
      const q = new THREE.Vector3();
      const eye = new THREE.Vector3();
      const push = (mx: number, mz: number): void => step(s, [{ t: 'gen', input: steerGeneral(none, s, g, press(mx, mz)) }]);
      /** A near plane's corner on a wide screen (21:9) at 72° is 2.1 times as far off as its middle. */
      const ray = new THREE.Ray();
      const hit = new THREE.Vector3();
      let last = eye.clone();
      const clear = (what: string): void => {
        eye.set(g.x, feetAt(s, g, g.x, g.z) + GENERAL.eye, g.z);
        const inside = g.tw >= 0 && g.h < ROOF;
        // Nothing drawn crosses where his body goes (a band over a doorway, a lantern): knee to brow, every 3 cm of the way.
        const n = Math.max(1, Math.ceil(last.distanceTo(eye) / 0.03));
        if (last.distanceTo(eye) < 0.5) {
          for (let i = 1; i <= n; i++) {
            ray.origin.lerpVectors(last, eye, i / n).y += 0.04;
            ray.direction.set(0, -1, 0);
            for (const { t, box } of drawn) {
              if (box.min.x > ray.origin.x || box.max.x < ray.origin.x || box.min.z > ray.origin.z || box.max.z < ray.origin.z) continue;
              const at = ray.intersectTriangle(t.a, t.b, t.c, false, hit);
              assert.ok(!at || ray.origin.y - hit.y > 1.3, `${what}: he walks through something ${(GENERAL.eye + 0.04 - (ray.origin.y - hit.y)).toFixed(2)} m over his feet (h ${g.h.toFixed(2)}, tw ${g.tw}, up ${g.up})`);
            }
          }
        }
        last = eye.clone();
        const need = (inside ? EYE_NEAR_INSIDE : EYE_NEAR) * (inside ? 2.1 : 1.95);
        for (const { t, box } of drawn) {
          if (box.distanceToPoint(eye) >= need) continue;
          t.closestPointToPoint(eye, q);
          assert.ok(q.distanceTo(eye) >= need, `${what}: ${q.distanceTo(eye).toFixed(3)} m from the stone, the near plane needs ${need.toFixed(3)} (h ${g.h.toFixed(2)}, tw ${g.tw}, up ${g.up})`);
        }
      };
      const go = (points: [number, number][], what: string): void => {
        for (const [px, pz] of points) {
          for (let t = 0; t < 300 && Math.hypot(px - g.x, pz - g.z) > 0.12; t++) {
            const d = Math.hypot(px - g.x, pz - g.z);
            const k = Math.min(1, d / 0.12);
            push(((px - g.x) / d) * k, ((pz - g.z) / d) * k);
            if (t % 2 === 0) clear(what);
            if (t % 12 !== 6) continue;
            // Shoved eight ways up against whatever is there, then back.
            const was = { ...g };
            for (let a = 0; a < 8; a++) {
              for (let i = 0; i < 9; i++) push(Math.cos((a * Math.PI) / 4), Math.sin((a * Math.PI) / 4));
              clear(`${what}, pushed`);
              Object.assign(g, was);
            }
          }
        }
      };
      const way = (from: Port, to: Port): [number, number][] => route(from, to).map(([x, z]) => toWorld(b, plan.turn, x, z));
      const west = plan.walks.find((j) => j.tile % GRID < b.x)!;
      const out: Port = { at: 'walk', slot: planSlot(west.slot, plan.turn) };
      const row = mid(Math.floor(west.tile / GRID));
      go(way({ at: 'door', slot: planSlot(plan.door, plan.turn) }, out), 'in and up');
      go([[mid(b.x - 1), row], [mid(b.x - 4), row]], 'along the wall');
      go([[mid(b.x - 1), row], ...way(out, { at: 'roof', x: -1.15, z: 1.15 })], 'to the roof');
      assert.ok(Math.abs(g.h - ROOF) < 0.01, 'he got to the roof');
    } finally {
      wearClan(DEFAULT_CLAN);
    }
  });
}
