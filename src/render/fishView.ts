// 9d: draws the pond fish (pondFish.ts): light bodies of their own (about 100 triangles; the baked
// ones of 7g have 7,500 to 34,000), swum in the shader. The water hides what lies under it, so they
// are laid over its surface, half see-through, and solid while they're out of it.

import * as THREE from 'three';
import type { SimState } from '../sim/types.ts';
import { seasonOf } from '../sim/clock.ts';
import { fishAt, MOST, POND_FISH, type PondFish } from './pondFish.ts';
import { veil } from './veil.ts';

/** Drawn this much bigger than life, to be seen from the overhead camera. */
const BIGGER = 1.7;
/** Past this (m) from the camera they're less than a pixel. */
const FAR = 190;
const LOOK: Record<PondFish, { long: number; deep: number; wide: number; back: number; side: number; belly: number; fin: number; bars?: number }> = {
  trout: { long: 0.42, deep: 0.21, wide: 0.13, back: 0x5a5a30, side: 0xa08a48, belly: 0xd8c890, fin: 0x8a7038 },
  perch: { long: 0.3, deep: 0.3, wide: 0.15, back: 0x46552c, side: 0x8f9a4a, belly: 0xd9d3a8, fin: 0xb5482a, bars: 0x36421f },
  pike: { long: 0.86, deep: 0.15, wide: 0.1, back: 0x44502c, side: 0x7d8a4c, belly: 0xcfcc9c, fin: 0x8a6034, bars: 0xa3aa68 },
};
/** The body's half depth and half width along it, snout to the root of the tail. */
const RINGS = [[0, 0.12, 0.2], [0.1, 0.55, 0.7], [0.26, 0.92, 1], [0.45, 1, 0.95], [0.66, 0.72, 0.62], [0.86, 0.34, 0.26], [1, 0.26, 0.14]] as const;

/** A fish along +z, its middle at the origin, one body with its fins. */
export function fishGeometry(kind: PondFish): THREE.BufferGeometry {
  const o = LOOK[kind], L = o.long * BIGGER, pos: number[] = [], col: number[] = [], c = new THREE.Color();
  type P = [number, number, number];
  const tri = (a: P, b: P, d: P, ca: number, cb = ca, cd = ca): void => { pos.push(...a, ...b, ...d); for (const h of [ca, cb, cd]) col.push(...c.setHex(h).toArray()); };
  const both = (a: P, b: P, d: P, h: number): void => (tri(a, b, d, h), tri(a, d, b, h));
  const ring = (k: number): { p: P; c: number }[] => {
    const [s, d, w] = RINGS[k]!, z = L * (0.5 - s), H = (o.deep * L * d) / 2, W = (o.wide * L * w) / 2, side = o.bars && k % 2 ? o.bars : o.side;
    return [{ p: [0, H, z], c: o.back }, { p: [W, H * 0.45, z], c: o.back }, { p: [W * 0.92, -H * 0.35, z], c: side }, { p: [0, -H, z], c: o.belly }, { p: [-W * 0.92, -H * 0.35, z], c: side }, { p: [-W, H * 0.45, z], c: o.back }];
  };
  for (let k = 0; k + 1 < RINGS.length; k++) {
    const a = ring(k), b = ring(k + 1);
    for (let i = 0; i < 6; i++) {
      const [p, q, r, s] = [a[i]!, a[(i + 1) % 6]!, b[(i + 1) % 6]!, b[i]!];
      tri(p.p, q.p, r.p, p.c, q.c, r.c);
      tri(p.p, r.p, s.p, p.c, r.c, s.c);
    }
  }
  const D = o.deep * L, tail = -L / 2;
  both([0, 0, tail + 0.03 * L], [0, D * 0.62, tail - 0.17 * L], [0, D * 0.1, tail - 0.1 * L], o.fin);
  both([0, 0, tail + 0.03 * L], [0, D * 0.1, tail - 0.1 * L], [0, -D * 0.62, tail - 0.17 * L], o.fin);
  const back = kind === 'pike' ? 0.74 : 0.42; // a pike's sits far back
  both([0, D * 0.36, L * (0.5 - back)], [0, D * 0.86, L * (0.42 - back)], [0, D * 0.28, L * (0.26 - back)], o.fin);
  both([0, -D * 0.3, -L * 0.2], [0, -D * 0.72, -L * 0.3], [0, -D * 0.18, -L * 0.36], o.fin);
  for (const s of [-1, 1]) both([(s * o.wide * L) / 2.6, -D * 0.2, L * 0.22], [s * o.wide * L * 1.15, -D * 0.34, L * 0.06], [(s * o.wide * L) / 2.6, -D * 0.24, L * 0.1], o.fin);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export interface FishView {
  /** Once a frame; `eye`: the camera. */
  update(state: SimState, t: number, eye?: THREE.Vector3): void;
}

export function createFishView(scene: THREE.Scene): FishView {
  const CAP = MOST * 5;
  const clock = { value: 0 };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.swimTime = clock;
    // x: its phase, y: how solid. The bend grows toward the tail and runs down the body.
    sh.vertexShader = `attribute vec2 swim;\nvarying float vSolid;\nuniform float swimTime;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      vSolid = swim.y;
      float tailward = clamp(0.35 - position.z, 0.0, 1.4);
      transformed.x += sin(swimTime * 5.0 + swim.x + position.z * 6.0) * 0.11 * tailward * tailward;`);
    sh.fragmentShader = `varying float vSolid;\n${sh.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= vSolid;\n  diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.6, 1.0, vSolid));');
  };
  mat.customProgramCacheKey = () => 'pond-fish';
  veil(mat);
  const kinds = Object.fromEntries(POND_FISH.map((k) => {
    const g = fishGeometry(k), swim = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2), mesh = new THREE.InstancedMesh(g, mat, CAP);
    g.setAttribute('swim', swim);
    mesh.name = `pond-${k}`;
    mesh.frustumCulled = false;
    mesh.renderOrder = 1; // over the water
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    return [k, { mesh, swim }];
  })) as unknown as Record<PondFish, { mesh: THREE.InstancedMesh; swim: THREE.InstancedBufferAttribute }>;
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.86, 1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), 32);
  rings.frustumCulled = false;
  rings.renderOrder = 1;
  rings.visible = false;
  scene.add(rings);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), size = new THREE.Vector3(), c = new THREE.Color();
  return {
    update(state, t, eye) {
      clock.value = t;
      const all = fishAt(state, t, seasonOf(state.tick) === 'winter');
      for (const k of POND_FISH) kinds[k].mesh.count = 0;
      for (const f of all.fish) {
        const { mesh, swim } = kinds[f.kind];
        p.set(f.x, f.y, f.z);
        if (mesh.count >= CAP || (eye && eye.distanceToSquared(p) > FAR * FAR)) continue;
        m.compose(p, q.setFromEuler(e.set(-f.pitch, f.yaw, 0)), one);
        mesh.setMatrixAt(mesh.count, m);
        swim.setXY(mesh.count++, f.phase, 0.6 + 0.4 * f.out);
      }
      for (const k of POND_FISH) {
        const { mesh, swim } = kinds[k];
        mesh.visible = mesh.count > 0;
        if (mesh.count) mesh.instanceMatrix.needsUpdate = swim.needsUpdate = true;
      }
      let n = 0;
      for (const r of all.rings) {
        if (n >= 32) break;
        const k = 0.25 + r.age * 1.3;
        rings.setMatrixAt(n, m.compose(p.set(r.x, r.y, r.z), q.identity(), size.set(k, 1, k)));
        rings.setColorAt(n++, c.setScalar(0.3 * (1 - r.age)));
      }
      rings.count = n;
      rings.visible = n > 0;
      if (n) (rings.instanceMatrix.needsUpdate = true), (rings.instanceColor!.needsUpdate = true);
    },
  };
}
