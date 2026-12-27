import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { inSections, keepInView, leanScene, placeScene, splitLand, trim, unwarm, warm } from '../src/render/lean.ts';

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
  assert.ok(a.version > v && Number(a.updateRanges[0]!.count) === 800, 'more shown than were sent');
});

test('13: a mesh with no instances is not drawn until it has some; one kept in view knows where it stands', () => {
  const scene = new THREE.Scene(), m = mesh(8);
  m.castShadow = true;
  keepInView(m);
  m.count = 0;
  scene.add(m);
  // 13b: drawn once unseen, for its shader; then it is as it was.
  const was = Array.from(m.instanceMatrix.array);
  leanScene(scene);
  assert.equal(m.count, 1);
  assert.equal(m.instanceMatrix.array[15], 0);
  unwarm();
  assert.equal(m.count, 0);
  assert.deepEqual(Array.from(m.instanceMatrix.array), was);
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

test('13: land in squares keeps every triangle once, and a mesh in sections every instance once', () => {
  const geo = new THREE.PlaneGeometry(100, 100, 10, 10).rotateX(-Math.PI / 2);
  const land = splitLand(geo, new THREE.MeshLambertMaterial(), 30);
  const tris = (g: THREE.BufferGeometry): string[] => Array.from({ length: g.index!.count / 3 }, (_, i) => [0, 1, 2].map((k) => g.index!.getX(i * 3 + k)).join());
  assert.ok(land.children.length > 4);
  assert.deepEqual(land.children.flatMap((o) => tris((o as THREE.Mesh).geometry)).sort(), tris(geo).sort());

  const scene = new THREE.Scene(), m = mesh(50), at = new THREE.Matrix4();
  inSections(m);
  scene.add(m);
  const lay = (n: number): string[] => {
    const want: string[] = [];
    for (let i = 0; i < n; i++) {
      const x = (i * 137) % 700, z = (i * 311) % 700;
      m.setMatrixAt(i, at.makeTranslation(x, 0, z));
      m.setColorAt(i, new THREE.Color(i, 0, 0));
      want.push(`${x},${z},${i}`);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
    return want.sort();
  };
  const drawn = (): string[] => (m.children as THREE.InstancedMesh[]).flatMap((p) => Array.from({ length: p.count }, (_, i) => `${p.instanceMatrix.array[i * 16 + 12]},${p.instanceMatrix.array[i * 16 + 14]},${p.instanceColor!.array[i * 3]}`)).sort();
  for (const n of [10, 50, 3]) {
    const want = lay(n);
    leanScene(scene);
    assert.deepEqual(drawn(), want);
  }
});

test('13: a mesh to be made ready is drawn once with nothing to see, then not until it has instances', () => {
  const scene = new THREE.Scene();
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), 4);
  mesh.count = 0;
  warm(mesh);
  scene.add(mesh);
  leanScene(scene);
  assert.equal(mesh.count, 1);
  assert.notEqual(mesh.layers.mask, 0);
  leanScene(scene);
  assert.equal(mesh.count, 0);
  assert.equal(mesh.layers.mask, 0);
  mesh.setMatrixAt(0, new THREE.Matrix4());
  mesh.count = 1;
  leanScene(scene);
  leanScene(scene);
  assert.equal(mesh.count, 1, 'a real one stays');
  assert.notEqual(mesh.layers.mask, 0);
});

test('13b: placing the scene leaves every world matrix as three.js would, whatever moved, hid or changed parents', () => {
  const build = () => {
    const scene = new THREE.Scene(), group = new THREE.Group(), inner = new THREE.Mesh(new THREE.BoxGeometry()), own = new THREE.Mesh(new THREE.BoxGeometry()), empty = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2);
    own.matrixAutoUpdate = false;
    empty.count = 0;
    empty.userData.warm = false;
    group.add(inner);
    scene.add(group, own, empty);
    return { scene, group, inner, own, empty };
  };
  type Town = ReturnType<typeof build>;
  const a = build(), b = build();
  const steps: ((t: Town) => void)[] = [
    () => {},
    (t) => void t.group.position.set(3, 1, 2),
    (t) => void t.inner.rotation.set(0.2, 1, 0),
    (t) => void t.own.matrix.makeTranslation(5, 6, 7),
    (t) => ((t.inner.visible = false), void t.group.scale.setScalar(2)),
    (t) => void (t.inner.visible = true),
    (t) => void t.scene.attach(t.inner),
    (t) => void t.group.add(t.inner),
    (t) => void t.inner.position.set(1, 0, 0),
  ];
  for (const [i, step] of steps.entries()) {
    step(a);
    step(b);
    const drawn = placeScene(a.scene);
    b.scene.updateMatrixWorld();
    for (const k of ['group', 'inner', 'own'] as const) if (a[k].visible) a[k].matrixWorld.elements.forEach((n, e) => assert.ok(Math.abs(n - b[k].matrixWorld.elements[e]!) < 1e-9, `step ${i}, ${k}`));
    assert.ok(drawn.includes(a.group) && drawn.includes(a.own) && !drawn.includes(a.empty));
  }
  a.empty.count = 1;
  assert.ok(placeScene(a.scene).includes(a.empty), 'back as soon as it has one');
});
