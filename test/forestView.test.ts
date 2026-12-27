// 6e: the forest draws what the foresters plant (render-only, no browser): a sapling mesh for
// saplings, the camera-split trees for grown ones (and their trunks in the walk-round
// obstacles), and stumps when they're felled; and none of it for a sapling cleared by a building.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { DAY_TICKS, DAYS_PER_SEASON, GRID } from '../src/sim/config.ts';
import { useValley } from '../src/sim/land.ts';
import { fell } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { createForest } from '../src/render/city/forest.ts';
import { forestTown } from '../tools/forester-preview.ts';

test('6e: saplings, planted trees and their stumps are drawn', () => {
  const { s } = forestTown(1);
  s.weather = 'clear'; // 9h: lightning could burn one of the trees counted here
  useValley(valleyFor(s.seed));
  const scene = new THREE.Scene();
  const forest = createForest(scene);
  const meshes = scene.children.filter((o): o is THREE.InstancedMesh => (o as THREE.InstancedMesh).isInstancedMesh);
  const SAPLING = meshes[22]!;
  const STUMP = meshes[9]!;
  const bare = new Uint8Array(GRID * GRID);
  const planted = (): typeof s.nodes => s.nodes.filter((n) => n.kind === 'tree' && n.i < 0);
  forest.update(s, bare, 0);
  const stumps0 = STUMP.count;
  const obstacles0 = forest.obstacles.length;
  assert.equal(SAPLING.count, 0);

  while (s.tick < DAY_TICKS) step(s);
  forest.update(s, bare, 0);
  const saps = planted().filter((n) => n.sap).length;
  assert.ok(saps > 5, `saplings planted: ${saps}`);
  assert.equal(SAPLING.count, saps, 'one sapling instance per sapling');

  while (s.tick < DAY_TICKS * (DAYS_PER_SEASON + 2.2)) step(s);
  forest.update(s, bare, 0);
  const grown = planted().filter((n) => !n.sap && n.left > 0).length;
  assert.ok(grown > 20, `grown: ${grown}`);
  assert.equal(SAPLING.count, planted().filter((n) => n.sap).length);
  assert.equal(forest.obstacles.length - obstacles0, grown * 3, 'each grown trunk blocks walkers');

  let felled = 0;
  s.nodes.forEach((n, k) => {
    if (n.kind === 'tree' && n.i < 0 && !n.sap && n.left > 0 && felled < 5) (fell(s, k, 999), felled++);
  });
  forest.update(s, bare, 0);
  assert.equal(STUMP.count - stumps0, 5, 'felled planted trees leave stumps');
  useValley(null);
});

/** Every drawn instance (its mesh, place and size), and every trunk in the way, in no order. */
const picture = (scene: THREE.Scene, f: ReturnType<typeof createForest>): string[] => {
  const out: string[] = [];
  scene.children.forEach((o, k) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isInstancedMesh || !mesh.visible || (k >= 31 && k <= 34)) return; // (bank pieces under a felled tree wait for the next layout)
    const a = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) if (a[i * 16 + 15] !== 0) out.push(`${k}:${Array.from(a.slice(i * 16, i * 16 + 16), (v) => v.toFixed(3)).join()}`);
  });
  for (let i = 0; i < f.obstacles.length; i += 3) if (f.obstacles[i]! > -1000) out.push(`o:${f.obstacles[i]!.toFixed(3)},${f.obstacles[i + 1]!.toFixed(3)}`);
  return out.sort();
};

test('13: trees felled, planted and grown one at a time end up as a whole new layout would have them', () => {
  const { s } = forestTown(1);
  s.weather = 'clear';
  useValley(valleyFor(s.seed));
  const bare = new Uint8Array(GRID * GRID);
  const sceneA = new THREE.Scene(), kept = createForest(sceneA);
  kept.setView(384, 384, 40, 384, 384, 100);
  kept.update(s, bare, 0);
  // A day in the woods, looked at every tenth of a second, with some of the wild trees by the keep cut too.
  const wild = s.nodes.map((n, k) => ({ n, k })).filter(({ n }) => n.kind === 'tree' && n.i >= 0 && n.left > 0).sort((a, b) => Math.hypot((a.n.t % GRID) - 192, a.n.t / GRID - 192) - Math.hypot((b.n.t % GRID) - 192, b.n.t / GRID - 192));
  for (let i = 0; i < DAY_TICKS; i++) {
    step(s);
    if (i % 300 === 150) fell(s, wild[i / 150 | 0]!.k, 999);
    if (i % 3 === 0) kept.update(s, bare, 0);
  }
  kept.update(s, bare, 0);
  const sceneB = new THREE.Scene(), fresh = createForest(sceneB);
  fresh.setView(384, 384, 40, 384, 384, 100);
  fresh.update(s, bare, 0);
  const a = picture(sceneA, kept), b = picture(sceneB, fresh);
  const diff = [...a.filter((x) => !b.includes(x)).slice(0, 5), '|', ...b.filter((x) => !a.includes(x)).slice(0, 5)];
  assert.ok(a.length > 5000 && a.length === b.length && a.every((x, i) => x === b[i]), `${a.length} and ${b.length}: ${diff.join(' ')}`);
  useValley(null);
});

test('13b: plots cleared and paths worn one at a time end up as a whole new layout would have them', () => {
  const { s } = forestTown(1);
  s.weather = 'clear';
  useValley(valleyFor(s.seed));
  const bare = new Uint8Array(GRID * GRID), trod = new Uint8Array(GRID * GRID);
  const sceneA = new THREE.Scene(), kept = createForest(sceneA);
  kept.setView(384, 384, 40, 384, 384, 100);
  kept.update(s, bare, 0, trod, 0);
  const rev = kept.obstacleRev;
  for (let i = 1; i <= 40; i++) {
    const x = 120 + ((i * 37) % 140), y = 120 + ((i * 53) % 140);
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) (i % 4 ? bare : trod)[(y + dy) * GRID + x + dx] = 1;
    kept.update(s, bare, i, trod, i);
  }
  assert.ok(kept.obstacleRev > rev, 'nothing stood on any of those tiles');
  const sceneB = new THREE.Scene(), fresh = createForest(sceneB);
  fresh.setView(384, 384, 40, 384, 384, 100);
  fresh.update(s, bare, 40, trod, 40);
  const a = picture(sceneA, kept), b = picture(sceneB, fresh);
  const inA = new Set(a), inB = new Set(b);
  const diff = [...a.filter((x) => !inB.has(x)).slice(0, 5), '|', ...b.filter((x) => !inA.has(x)).slice(0, 5)];
  assert.ok(a.length > 5000 && a.length === b.length && a.every((x, i) => x === b[i]), `${a.length} and ${b.length}: ${diff.join(' ')}`);
  useValley(null);
});
