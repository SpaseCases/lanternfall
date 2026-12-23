// 8: what the raiders throw, in flight: sling stones, burning brands tumbling end over end, and the flame on a
// fire arrow's head (the arrow itself is drawn with the others, unitView.ts). A little bigger than life, to show
// from overhead. Render-only.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface Missiles {
  begin(): void;
  /** One in flight at `at`, turned so that +z is the way it goes. */
  add(what: 'stone' | 'torch' | 'fire', at: THREE.Vector3, along: THREE.Quaternion, id: number, t: number): void;
  finish(): void;
}

const CAP = 128;

export function createMissiles(scene: THREE.Scene): Missiles {
  const make = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geo, mat, CAP);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  const stones = make(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshLambertMaterial({ color: 0x8d8a83, flatShading: true }));
  // A torch as the raiders carry it: 0.5 m of oak with a tarred head, about its middle.
  const wood = (g: THREE.BufferGeometry, color: number): THREE.BufferGeometry => {
    const c = new THREE.Color(color), n = g.getAttribute('position').count;
    return g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3));
  };
  const brands = make(
    mergeGeometries([
      wood(new THREE.CylinderGeometry(0.022, 0.018, 0.5, 6).rotateX(Math.PI / 2), 0x6d4c30),
      wood(new THREE.CylinderGeometry(0.036, 0.034, 0.13, 7).rotateX(Math.PI / 2).translate(0, 0, 0.27), 0x2b221c),
    ])!,
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  // Flame: an orange tongue streaming back from the head, a bright heart in it.
  const flames = make(
    mergeGeometries([
      wood(new THREE.ConeGeometry(0.085, 0.42, 6).toNonIndexed().rotateX(-Math.PI / 2).translate(0, 0, -0.13), 0xff7a18),
      wood(new THREE.IcosahedronGeometry(0.095, 0), 0xffb52e),
    ])!,
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), size = new THREE.Vector3(), at = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  const put = (mesh: THREE.InstancedMesh): void => {
    if (mesh.count < CAP) mesh.setMatrixAt(mesh.count++, m);
  };
  const flame = (pos: THREE.Vector3, along: THREE.Quaternion, id: number, t: number): void => {
    // It flickers in length and width, each in its own time.
    const k = 1 + 0.18 * Math.sin(t * 23 + id), l = 1 + 0.25 * Math.sin(t * 31 + id * 1.7);
    m.compose(pos, along, size.set(k, k, l));
    put(flames);
  };
  return {
    begin() {
      stones.count = brands.count = flames.count = 0;
    },
    add(what, pos, along, id, t) {
      if (what === 'fire') {
        flame(at.set(0, 0, 0.44).applyQuaternion(along).add(pos), along, id, t);
        return;
      }
      q.copy(along).multiply(spin.setFromAxisAngle(X, t * (what === 'stone' ? 14 : 9) + id));
      m.compose(pos, q, size.set(1, 1, 1));
      put(what === 'stone' ? stones : brands);
      if (what === 'torch') flame(at.set(0, 0, 0.3).applyQuaternion(q).add(pos), along, id, t);
    },
    finish() {
      for (const mesh of [stones, brands, flames]) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
