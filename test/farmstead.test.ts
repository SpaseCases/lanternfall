// 9b, the drawing half: the sails turn about their hub, bushes are drawn where they are picked and
// only in explored land, and the words for food and fields.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { bushesOf, bushTiles } from '../src/render/bushes.ts';
import { MODELS } from '../src/render/city/buildings.ts';
import { scarecrowAt } from '../src/render/city/crops.ts';
import { smoothGeometry } from '../src/render/props.ts';
import { createTownView } from '../src/render/townView.ts';
import { BERRY, TILE } from '../src/sim/config.ts';
import { plantSpot } from '../src/sim/nodes.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import { cropFixed, fieldSays, foodSays, spoiledSays } from '../src/ui/foodWords.ts';

test('a mill\'s sails carry their arm from the hub; nothing else of it turns', () => {
  const parts = MODELS.windmill.parts;
  const spun = parts.filter((p) => p.mv?.spin);
  assert.ok(spun.length > 20);
  const g = smoothGeometry(parts);
  const [pos, mv, mw] = ['position', 'mv', 'mw'].map((k) => g.getAttribute(k)) as THREE.BufferAttribute[];
  const [hx, hy] = spun[0]!.mv!.spin!;
  let turning = 0;
  let low = Infinity;
  for (let i = 0; i < pos!.count; i++) {
    if (mw!.getY(i) >= 0) continue;
    turning++;
    assert.ok(Math.abs(mv!.getX(i) - (pos!.getX(i) - hx)) < 1e-5 && Math.abs(mv!.getY(i) - (pos!.getY(i) - hy)) < 1e-5);
    low = Math.min(low, hy - Math.hypot(mv!.getX(i), mv!.getY(i)));
  }
  assert.ok(turning > 0 && turning < pos!.count);
  assert.ok(low > 2.2, `a sail comes down to ${low.toFixed(2)} m, on people's heads`);
});

test('the sails turn only while the miller works, and stop where they are', () => {
  const s = createState(1, { territory: false } as never);
  const b = addBuilding(s, 'windmill', 40, 40, true);
  const scene = new THREE.Scene();
  const view = createTownView(scene);
  const mesh = scene.children.find((o) => o.name === 'windmill') as THREE.InstancedMesh;
  const angle = (): number => mesh.geometry.getAttribute('life').getZ(0);
  view.update(s, 1, 0, 0);
  const rest = angle();
  view.update(s, 1, 0.2, 0.2);
  assert.equal(angle(), rest, 'nobody works there');
  mesh.geometry.getAttribute('life').setX(0, 1);
  view.update(s, 1, 0.3, 0.01);
  assert.ok(angle() > rest);
  assert.equal(b.kind, 'windmill');
});

test('a built-up mill\'s sails turn too, each mill by its own miller', () => {
  const s = createState(1, { territory: false } as never);
  const plain = addBuilding(s, 'windmill', 40, 40, true);
  const great = addBuilding(s, 'windmill', 50, 40, true);
  great.grade = 1;
  const miller = (b: typeof plain): never => ({ kind: 'villager', task: 'work', job: b.id, home: -1, dest: -1, x: (b.x + 1) * TILE, z: (b.y + 1) * TILE }) as never;
  const scene = new THREE.Scene();
  const view = createTownView(scene);
  const life = (name: string): THREE.BufferAttribute => (scene.children.find((o) => o.name === name) as THREE.InstancedMesh).geometry.getAttribute('life') as THREE.BufferAttribute;
  let time = 0;
  /** Four seconds of frames; returns how far each mill's sails went in the last one. */
  const run = (): [number, number] => {
    let was: [number, number] = [0, 0];
    for (let i = 0; i < 40; i++) {
      was = [life('windmill').getZ(0), life('windmillGreat').getZ(0)];
      view.update(s, 1, (time += 0.1), 0.1);
    }
    return [life('windmill').getZ(0) - was[0], life('windmillGreat').getZ(0) - was[1]].map((d) => (d + Math.PI * 2) % (Math.PI * 2)) as [number, number];
  };
  s.units = [miller(great)];
  let [a, b] = run();
  assert.equal(a, 0, 'nobody at the plain mill');
  assert.ok(b > 0.05, 'the built-up mill stands still');
  s.units = [miller(plain), miller(great)];
  [a, b] = run();
  assert.ok(a > 0.05 && b > 0.05);
  s.units = [];
  assert.deepEqual(run(), [0, 0], 'both stop with their millers gone');
});

test('the sails\' shadows turn with them, on both mills', () => {
  const s = createState(1, { territory: false } as never);
  addBuilding(s, 'windmill', 40, 40, true);
  addBuilding(s, 'windmill', 50, 40, true).grade = 1;
  const scene = new THREE.Scene();
  createTownView(scene).update(s, 1, 0, 0);
  for (const name of ['windmill', 'windmillGreat']) {
    const mesh = scene.children.find((o) => o.name === name) as THREE.InstancedMesh;
    const depth = mesh.customDepthMaterial as THREE.MeshDepthMaterial | undefined;
    assert.ok(depth, `${name} casts the shadow of its resting pose`);
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: THREE.ShaderLib.depth.fragmentShader };
    depth.onBeforeCompile(sh as never, undefined as never);
    assert.match(sh.vertexShader, /cos\(life_\.z\)/);
  }
});

test('berry bushes are drawn where the picker stands, in explored land only, with the fruit that is left', () => {
  const s = createState(1);
  assert.ok(s.bushes.length > 0);
  const seen = bushesOf(s, 'summer');
  assert.ok(seen.length < s.bushes.length);
  for (const r of s.regions) r.revealed = true;
  const b = s.bushes[0]!;
  const p = plantSpot(b.t);
  for (const [left, fruit] of [[0, 0], [1, 1], [BERRY.berries, 2]] as const) {
    b.left = left;
    const d = bushesOf(s, 'autumn')[0]!;
    assert.deepEqual([d.x, d.z, d.fruit], [p.x, p.z, fruit]);
  }
  assert.equal(bushTiles(s)[b.t], 1);
});

test('a scarecrow stands inside its field, and small plots have none', () => {
  assert.equal(scarecrowAt(2, 3), null);
  for (const [w, h] of [[3, 3], [2, 6], [8, 6]] as const) {
    const [x, z] = scarecrowAt(w, h)!;
    assert.ok(x > 0 && z > 0 && x < w * TILE && z < h * TILE);
  }
});

test('the words: food by kind and in days, what spoiled, and how a field stands', () => {
  const s = createState(1);
  Object.assign(s, { bread: 10, veg: 20, berries: 5 });
  assert.match(foodSays(s), /^Food 35 · \d+ days?: .*bread 10/);
  assert.equal(spoiledSays(s), '');
  s.spoil.today.veg = 3;
  s.spoil.today.bread = 2;
  assert.equal(spoiledSays(s), 'Spoiled today 5');
  const f = { id: 1, farm: 0, x: 1, y: 1, w: 3, h: 3, crop: 'wheat' as const, grown: 0, peak: 0 };
  assert.equal(fieldSays(s, f)[0], 'Field of wheat');
  assert.match(fieldSays(s, f)[1], /^3 × 3 · /);
  assert.equal(cropFixed(s, f), false);
});
