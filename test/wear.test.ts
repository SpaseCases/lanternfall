// 7p part B: what the player sees of upkeep (render-only, no browser): models show their wear bit
// by bit without a new layout, rubble is drawn and cleared, a builder mends a wall from the side he
// came from, and the panel says who is coming.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { MODELS, type Model } from '../src/render/city/buildings.ts';
import { WALL_MODELS } from '../src/render/city/wallLooks.ts';
import { partsAtWear, WORN_FROM, WORN_MOST } from '../src/render/city/wearing.ts';
import { visibleGeometry } from '../src/render/hidden.ts';
import { createTownView } from '../src/render/townView.ts';
import { createLife } from '../src/render/villagerLife.ts';
import { GRID, TICK_HZ, TILE } from '../src/sim/config.ts';
import { buildingAt } from '../src/sim/grid.ts';
import { damageBuilding } from '../src/sim/combat.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addVillager, createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';
import { maxHp } from '../src/sim/walls.ts';
import { canFirst, conditionSays, hutSays, repairSays, ruinSays } from '../src/ui/repairWords.ts';

const K = Math.floor(GRID / 2) - 1;
function town(hut = true): SimState {
  const s = createState(3, { territory: false });
  s.nextRaid = NO_RAIDS;
  s.reserve = 0;
  s.veg = 300;
  for (let i = 0; i < 2; i++) addVillager(s);
  s.wood = s.stone = 200;
  if (hut) addBuilding(s, 'builder', K + 6, K, true);
  return s;
}
const near = (v: number, w: number): boolean => Math.abs(v - w) < 1e-6;

// 11c: past half condition is raiders' work, which only walls and stone towers show in parts.
const raided = new Set<string>([...WALL_MODELS, ...WALL_MODELS.map((k) => `${k}Great`)]);

test('every wear part shows between the first sign and half condition; a new model has none', () => {
  let some = 0;
  for (const [k, m] of Object.entries(MODELS) as [string, Model][]) {
    assert.ok(m.parts.every((p) => p.worn === undefined), `${k}: a worn part in the new model`);
    for (const p of [...m.parts, ...(m.worn ?? [])]) for (const w of [p.worn, p.gone]) if (w !== undefined) (some++, assert.ok(w >= WORN_FROM - 1e-9 && w <= (raided.has(k) ? 0.9 : WORN_MOST) + 1e-9, `${k}: ${w}`));
    assert.equal(partsAtWear(m, 0).length, m.parts.length, k);
  }
  assert.ok(some > 200);
  for (const k of ['houseA', 'houseB', 'houseC', 'houseD', 'builder', 'woodcutter', 'smithy', 'storehouse', 'wallSpanA', 'palisadeSpanA', 'towerWall', 'towerTimber', 'towerLookout'] as const) assert.ok((MODELS[k] as Model).worn?.length, `${k} shows no wear`);
});

test('what stands behind a part that falls off is drawn', () => {
  // A small box, wholly inside a big one that goes: its faces must be there.
  const small = { s: 'box', x: 0, y: 1, z: 0, w: 0.2, h: 0.2, d: 0.2, c: 0xffffff } as const;
  const big = { s: 'box', x: 0, y: 0.5, z: 0, w: 1, h: 1, d: 1, c: 0xffffff } as const;
  assert.equal(visibleGeometry([small, big]).getAttribute('position').count, 36);
  assert.equal(visibleGeometry([small, { ...big, gone: 0.3 }]).getAttribute('position').count, 72);
});

test('a building shows its own condition at once, with no new layout; a repaired one is new again', () => {
  const s = town(false);
  const [a, b] = [addBuilding(s, 'woodcutter', K + 6, K, true), addBuilding(s, 'woodcutter', K + 10, K, true)];
  const scene = new THREE.Scene();
  const view = createTownView(scene);
  view.update(s, 1);
  const mesh = scene.children.find((o) => o.name === 'woodcutter') as THREE.InstancedMesh;
  const wear = (): number[] => Array.from({ length: mesh.count }, (_, i) => (mesh.geometry.getAttribute('wear') as THREE.InstancedBufferAttribute).getX(i));
  assert.deepEqual(wear(), [0, 0]);
  a.hp = maxHp(a) * 0.6;
  view.update(s, 1);
  assert.ok(near(wear()[0]!, 0.4) && wear()[1] === 0);
  // One up as the other goes down.
  a.hp = maxHp(a);
  b.hp = maxHp(b) * 0.6;
  view.update(s, 1);
  assert.ok(wear()[0] === 0 && near(wear()[1]!, 0.4));
});

test('rubble is drawn where a wall fell and goes when it is cleared', () => {
  const s = town(false);
  const wall = addBuilding(s, 'wall', K + 8, K + 6, true);
  wall.grade = 1;
  const scene = new THREE.Scene();
  const view = createTownView(scene);
  const count = (): number => (scene.children.find((o) => o.name === 'ruinStone') as THREE.InstancedMesh).count;
  view.update(s, 1);
  assert.equal(count(), 0);
  damageBuilding(s, wall, 1e6);
  assert.equal(s.ruins.length, 1);
  view.update(s, 1);
  assert.equal(count(), 1);
  assert.match(ruinSays(s, s.ruins[0]!), /Rebuilding costs .*stone.*No builder's hut/);
  step(s, [{ t: 'demolish', x: K + 8, y: K + 6 }]);
  view.update(s, 1);
  assert.equal(count(), 0);
});

test('a builder is seen hammering at a wall, beside it and on the side he came from', () => {
  const s = town();
  for (let i = -6; i <= 6; i++) addBuilding(s, 'wall', K + 8 + i, K + 8, true);
  const wall = buildingAt(s, K + 8, K + 8)!;
  const life = createLife();
  wall.hp = maxHp(wall) * 0.5;
  let seen = 0;
  for (let t = 0; t < 60 * TICK_HZ; t++) {
    life.tick(s);
    step(s, []);
    life.move(s, 1 / TICK_HZ);
    for (const u of s.units) {
      const f = u.kind === 'villager' ? life.at(u.id) : undefined;
      if (f?.act !== 'hammer') continue;
      seen++;
      assert.ok(Math.hypot(f.x - (wall.x + 0.5) * TILE, f.z - (wall.y + 0.5) * TILE) < 2.5, 'at the wall');
      assert.ok(f.z < (wall.y + 0.5) * TILE, 'on the town side');
    }
  }
  assert.ok(wall.hp >= maxHp(wall), 'repaired');
  assert.ok(seen > 3 * TICK_HZ, `seen hammering ${seen} times`);
});

test('the panel: condition, who is coming, and when repairing first makes sense', () => {
  const s = town(false);
  const b = addBuilding(s, 'woodcutter', K + 10, K, true);
  assert.equal(conditionSays(b), 'Condition 100%');
  assert.equal(repairSays(s, b), '');
  assert.ok(!canFirst(b));
  b.hp = maxHp(b) * 0.6;
  assert.ok(canFirst(b));
  assert.match(repairSays(s, b), /No builder's hut in reach/);
  const hut = addBuilding(s, 'builder', K + 6, K, true);
  assert.equal(repairSays(s, b), 'Waiting for a builder.');
  for (let t = 0; t < 60 * TICK_HZ && repairSays(s, b) !== 'A builder is on it.'; t++) step(s, []);
  assert.equal(repairSays(s, b), 'A builder is on it.');
  assert.equal(hutSays(s, hut), 'Repairing: woodcutter.');
});
