import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { keepInView, leanScene, trim } from '../src/render/lean.ts';

const mesh = (cap: number): THREE.InstancedMesh => new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), cap);

test('13: only the instances in use are sent, and all that a mesh later shows', () => {
  const a = mesh(100).instanceMatrix;
  trim(a, 10);
  assert.equal(a.updateRanges.length, 0, 'the first time all of it goes');
  a.needsUpdate = true;
  trim(a, 10);
  assert.deepEqual(a.updateRanges, [{ start: 0, count: 160 }]);
  a.needsUpdate = true;
  trim(a, 4);
  assert.equal(a.updateRanges[0]!.count, 160, 'a range not sent yet was cut short');
  a.clearUpdateRanges(); // sent
  const v = a.version;
  trim(a, 3);
  assert.equal(a.version, v, 'nothing changed, nothing to send');
  trim(a, 50);
  assert.ok(a.version > v && a.updateRanges[0]!.count === 800, 'more shown than were sent');
});

test('13: a mesh with no instances is not drawn until it has some; one kept in view knows where it stands', () => {
  const scene = new THREE.Scene(), m = mesh(8);
  m.castShadow = true;
  keepInView(m);
  m.count = 0;
  scene.add(m);
  leanScene(scene);
  assert.equal(m.layers.mask, 0);
  m.count = 1;
  m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(50, 0, 0));
  m.instanceMatrix.needsUpdate = true;
  leanScene(scene);
  assert.equal(m.layers.mask, 1);
  assert.ok(Math.abs(m.boundingSphere!.center.x - 50) < 0.01);
  m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-20, 0, 0));
  m.instanceMatrix.needsUpdate = true;
  leanScene(scene);
  assert.ok(Math.abs(m.boundingSphere!.center.x + 20) < 0.01, 'it moved');
});
