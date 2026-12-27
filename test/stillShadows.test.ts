import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createCasters, QUIET } from '../src/render/stillShadows.ts';

const mesh = (): THREE.InstancedMesh => new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4);

test('13b: what stands still joins the kept shadows, and leaves them the frame it changes', () => {
  const c = createCasters(), a = mesh(), b = mesh(), man = mesh();
  const frame = (order = [a, b]): void => {
    c.start();
    for (const m of order) c.add(m, false);
    c.add(man, true);
    c.end();
  };
  const all = (): number => c.still.length + c.moving.length;
  frame();
  assert.equal(c.still.length, 0);
  for (let i = 0; i < QUIET * 2; i++) {
    frame();
    assert.equal(all(), 3, 'one was lost or drawn twice');
  }
  assert.deepEqual([...c.still], [a, b]);
  const rev = c.rev;
  for (let i = 0; i < 200; i++) frame(i % 2 ? [a, b] : [b, a]);
  assert.equal(c.rev, rev, 'the kept map was drawn anew with nothing changed');

  const changes: [string, () => void][] = [
    ['an instance moved', () => void (a.instanceMatrix.needsUpdate = true)],
    ['fewer of them', () => void (a.count = 2)],
    ['the mesh moved', () => void a.matrixWorld.setPosition(3, 0, 0)],
    ['another model', () => void (a.geometry = new THREE.BoxGeometry(2, 1, 1))],
  ];
  for (const [what, change] of changes) {
    const was = c.rev;
    change();
    frame();
    assert.deepEqual([...c.still], [b], what);
    assert.ok(c.rev > was, what);
    for (let i = 0; i < QUIET * 2; i++) frame();
    assert.equal(c.still.length, 2, what);
  }
  const was = c.rev;
  frame([b]); // gone, or it throws no shadow any more
  assert.ok(c.rev > was);
});

test('13b: those that settle at about the same time join in one go', () => {
  const c = createCasters(), list = Array.from({ length: 10 }, mesh);
  let changes = 0, rev = c.rev;
  for (let f = 0; f < QUIET * 3; f++) {
    c.start();
    list.forEach((m, i) => (f === i ? (m.instanceMatrix.needsUpdate = true) : 0, c.add(m, false)));
    c.end();
    if (c.rev !== rev) changes++;
    rev = c.rev;
  }
  assert.equal(c.still.length, 10);
  assert.equal(changes, 1);
});
