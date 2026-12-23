// 9n: what the general catches, out in the world: fish lying where he set them down and on a fishing
// hut's deck, and his float and line. (Deer: deerLife.ts and unitView.ts. What's in his hands: general/viewModel.ts.)

import * as THREE from 'three';
import { CATCH_SPOT, HANDWORK, TICK_HZ, TILE } from '../sim/config.ts';
import { seasonOf } from '../sim/clock.ts';
import { biting } from '../sim/handwork.ts';
import { hash2 } from '../sim/rng.ts';
import { landSurface } from '../sim/land.ts';
import type { Building, SimState } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { gearGeometry } from './general/gearMesh.ts';
import { groundAt } from './city/terrain.ts';
import { outOf } from './jetty.ts';
import { footingSpan } from './townView.ts';
import { veil } from './veil.ts';

/** Drawn this much bigger than life, as the pond fish are, to be seen from above. */
const BIGGER = 1.45;
const CAP = 96;
const LINE = 14;
/** The cast: the float leaves the rod and comes down (s after the cast). */
const FLIES = [0.3, 0.95] as const;

/** The water's surface (m) where his float lies. */
export function floatLevel(s: SimState, l: { x: number; z: number; w: number }): number {
  if (s.waters[l.w]?.pond) return valleyFor(s.seed).ponds[l.w]!.level;
  const f = landSurface(), y = f ? f.water[f.w * Math.floor(l.z / TILE) + Math.floor(l.x / TILE)]! : NaN;
  return Number.isNaN(y) ? groundAt(l.x, l.z) : y;
}

/** A fallen doe's trunk lies this far (m, x and z) from her own origin. */
const TRUNK = [0.68, -0.15] as const;
/** Where a deer lies along a hunting hut's bench, legs outward, the second over the first: its origin, height and turn. */
export function benchDeer(b: Building, k: number): { x: number; y: number; z: number; yaw: number } {
  const [cx, cy, cz] = CATCH_SPOT.hunter;
  // Lying along the model's x, its trunk over the middle of the bench.
  const [x, z] = outOf(b, cx - TRUNK[1] - k * 0.14, cz + TRUNK[0] - k * 0.05);
  return { x, z, y: footingSpan(b.x * TILE, b.y * TILE, 2 * TILE)[0] + cy + 0.02 + k * 0.33, yaw: ((b.turn + 1) * Math.PI) / 2 };
}

export interface LaidFish { x: number; y: number; z: number; yaw: number }
/** Every fish lying about: side by side, in two rows on a deck. */
export function laidFish(s: SimState): LaidFish[] {
  const out: LaidFish[] = [];
  for (const c of s.catches)
    for (let k = 0; k < c.n; k++) {
      const a = hash2(c.id, 3) * 6.28, d = (k - (c.n - 1) / 2) * 0.2;
      const x = c.x + Math.cos(a) * d, z = c.z - Math.sin(a) * d;
      out.push({ x, y: groundAt(x, z) + 0.05, z, yaw: a + Math.PI / 2 + (hash2(c.id, 9 + k) - 0.5) * 0.5 });
    }
  for (const b of s.buildings) {
    if (b.kind !== 'fisher' || b.rack < 1 || b.work > 0) continue;
    const [cx, cy, cz] = CATCH_SPOT.fisher;
    const base = footingSpan(b.x * TILE, b.y * TILE, 2 * TILE)[0];
    for (let k = 0; k < Math.min(b.rack, HANDWORK.rack.fisher); k++) {
      const [x, z] = outOf(b, cx + ((k % 5) - 2) * 0.17, cz + (k < 5 ? 0.04 : -0.06));
      out.push({ x, z, y: base + cy + (k < 5 ? 0.04 : 0.11), yaw: (b.turn * Math.PI) / 2 + Math.PI / 2 + (hash2(b.id, k) - 0.5) * 0.35 });
    }
  }
  return out;
}

export interface CatchView {
  /** Once a frame. `tip`: the rod's tip in the world, or null with no rod in view. */
  update(state: SimState, dt: number, t: number, tip: THREE.Vector3 | null): void;
}

export function createCatchView(scene: THREE.Scene): CatchView {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  veil(mat);
  // On its side: the body along x, the back level.
  const fish = new THREE.InstancedMesh(gearGeometry('trout').translate(0, 0.18, 0).rotateZ(Math.PI / 2).scale(BIGGER, BIGGER, BIGGER), mat, CAP);
  fish.frustumCulled = false;
  fish.count = 0;
  fish.visible = false;
  fish.castShadow = true;
  // A cork with a red cap and a quill through it.
  const float = new THREE.Group();
  const part = (g: THREE.BufferGeometry, c: number, y: number): void => {
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c }));
    m.position.y = y;
    float.add(m);
  };
  part(new THREE.SphereGeometry(0.075, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xc0392b, 0.01);
  part(new THREE.SphereGeometry(0.075, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0xe6d3a4, 0.01);
  part(new THREE.CylinderGeometry(0.01, 0.014, 0.24, 5), 0xf3efe4, 0.1);
  const lineAt = new Float32Array(LINE * 3);
  const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(lineAt, 3)), new THREE.LineBasicMaterial({ color: 0xe9e2cc }));
  line.frustumCulled = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  // Winter: the hole he fishes through.
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.42, 11).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x16272f }));
  ring.renderOrder = 2;
  hole.renderOrder = float.renderOrder = 1;
  float.visible = line.visible = ring.visible = hole.visible = false;
  scene.add(fish, float, line, ring, hole);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
  let under = 0;
  let ringT = 9;
  let was = false;
  return {
    update(state, dt, t, tip) {
      const laid = laidFish(state);
      fish.count = Math.min(CAP, laid.length);
      fish.visible = fish.count > 0;
      for (let k = 0; k < fish.count; k++) {
        const f = laid[k]!;
        fish.setMatrixAt(k, m.compose(p.set(f.x, f.y, f.z), q.setFromAxisAngle(Y, f.yaw), one));
      }
      if (fish.count) fish.instanceMatrix.needsUpdate = true;

      const l = state.general.line;
      const s = l ? l.t / TICK_HZ : 0;
      const out = !!l && !!tip && s > FLIES[0];
      float.visible = line.visible = out;
      hole.visible = out && seasonOf(state.tick) === 'winter';
      ring.visible = false;
      if (!out || !l || !tip) {
        was = false;
        ringT = 9;
        return;
      }
      const level = floatLevel(state, l);
      const bite = biting(state.general);
      under += ((bite ? 1 : 0) - under) * Math.min(1, dt * 16);
      const f = Math.min(1, (s - FLIES[0]) / (FLIES[1] - FLIES[0]));
      if (f < 1) float.position.set(tip.x + (l.x - tip.x) * f, tip.y + (level - tip.y) * f * f + Math.sin(f * Math.PI) * 0.8, tip.z + (l.z - tip.z) * f);
      else float.position.set(l.x, level + Math.sin(t * 2.3) * 0.018 - under * 0.3, l.z);
      float.rotation.set(Math.sin(t * 1.7) * 0.09, 0, Math.cos(t * 1.3) * 0.09);
      hole.position.set(l.x, level + 0.02, l.z);
      // Rings where it lands, and where it's pulled under.
      if ((bite && !was) || (f >= 1 && f - dt / (FLIES[1] - FLIES[0]) < 1 && s < FLIES[1] + 0.1 && ringT > 1)) ringT = 0;
      was = bite;
      ringT += dt;
      if (ringT < 1.1) {
        const k = 0.15 + ringT * 1.1;
        ring.visible = true;
        ring.position.set(l.x, level + 0.03, l.z);
        ring.scale.set(k, 1, k);
        ring.material.color.setScalar(0.45 * (1 - ringT / 1.1));
      }
      // The line hangs slack to the float, and draws tight when it goes under.
      const sag = 0.55 * (1 - 0.85 * under) * f;
      for (let k = 0; k < LINE; k++) {
        const a = k / (LINE - 1);
        p.lerpVectors(tip, float.position, a);
        lineAt[k * 3] = p.x;
        lineAt[k * 3 + 1] = Math.max(level + 0.01, p.y - Math.sin(a * Math.PI) * sag) + (a === 1 ? 0.16 : 0);
        lineAt[k * 3 + 2] = p.z;
      }
      line.geometry.attributes.position!.needsUpdate = true;
    },
  };
}
