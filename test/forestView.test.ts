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
