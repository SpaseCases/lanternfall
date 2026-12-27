// 17: the small mark over a building whose road no longer reaches the main building: a round scrap
// of paper, like the marks over the food, with a road on it that is broken in the middle. It turns to
// the camera, keeps about one size on the screen and is seen through roofs. One draw, none without a cut.

import * as THREE from 'three';
import { BUILDINGS, TILE } from '../sim/config.ts';
import { topOf } from '../sim/grand.ts';
import { cutOff } from '../sim/roadWay.ts';
import type { Building, SimState } from '../sim/types.ts';
import { groundAt } from './city/terrain.ts';

const CAP = 256;
/** Half its width on the screen, as a share of how far off it is, and the least and most that may be (m). */
const SIZE = 0.017;
const LEAST = 0.55;
const MOST = 3;
/** Zoomed out further than this (m) they go, as the names of small things do. */
const MARKS_TO = 260;

/** The disc: a dark rim, paper, a red ring, and a road with a gap across it (each layer a hair nearer). */
function markGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  let z = 0;
  const layer = (hex: number, shape: THREE.BufferGeometry): void => {
    const c = new THREE.Color(hex);
    const g = shape.toNonIndexed();
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) (pos.push(p.getX(i), p.getY(i), z), col.push(c.r, c.g, c.b));
    z += 0.002;
  };
  /** A slanted piece of road from u0 to u1 along it, w wide. */
  const strip = (u0: number, u1: number, w: number): THREE.BufferGeometry => new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(u0 - w * 0.25, -w), new THREE.Vector2(u1 - w * 0.25, -w), new THREE.Vector2(u1 + w * 0.25, w), new THREE.Vector2(u0 + w * 0.25, w)])).rotateZ(0.5);
  layer(0x1d130c, new THREE.CircleGeometry(1, 28));
  layer(0xb9432c, new THREE.CircleGeometry(0.91, 28));
  layer(0xecdcb4, new THREE.CircleGeometry(0.73, 28));
  for (const [a, b] of [[-0.62, -0.16], [0.16, 0.62]] as const) {
    layer(0x1d130c, strip(a, b, 0.25));
    layer(0xa98a5c, strip(a + 0.06, b - 0.06, 0.18));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export interface CutMarks {
  update(s: SimState, camera: THREE.PerspectiveCamera, hidden: boolean): void;
}

export function createCutMarks(scene: THREE.Scene): CutMarks {
  const mesh = new THREE.InstancedMesh(markGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false }), CAP);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);
  let of: SimState | null = null;
  let key = '';
  let cut: { b: Building; x: number; y: number; z: number }[] = [];
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  return {
    update(s, camera, hidden) {
      const now = `${s.roadRev}|${s.gridRev}|${s.ruins.length}`;
      if (s !== of || now !== key) {
        of = s;
        key = now;
        cut = s.buildings.filter((b) => cutOff(s, b)).slice(0, CAP).map((b) => {
          const half = (BUILDINGS[b.kind].size * TILE) / 2;
          const x = b.x * TILE + half;
          const z = b.y * TILE + half;
          return { b, x, y: groundAt(x, z) + topOf(b) + 1, z };
        });
      }
      let n = 0;
      if (!hidden) {
        for (const c of cut) {
          at.set(c.x, c.y, c.z);
          const far = at.distanceTo(camera.position);
          if (far > MARKS_TO) continue;
          const r = Math.min(MOST, Math.max(LEAST, far * SIZE));
          at.y += r;
          mesh.setMatrixAt(n++, m.compose(at, camera.quaternion, size.setScalar(r)));
        }
      }
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
