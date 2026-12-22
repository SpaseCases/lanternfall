// 7m: wall spans are one model each, drawn many times. Where a wall turns, each span's two ends are
// cut to meet its neighbours', and on a slope the span leans along its length without tipping. The
// lean is in the instance's matrix; the cut isn't something a matrix can do, so it rides along as
// two numbers per instance (`cut`) and the vertex shader slides the points. `placePoint` in
// wallRuns.ts is the same sum for one point; `cutGeometry` does it for the tools, which draw and
// check without a shader. Render-only.

import * as THREE from 'three';
import type { WallPiece } from '../wallRuns.ts';

/** The instance matrix of a wall piece: its place, turn, length and climb. */
export function pieceMatrix(w: WallPiece, lift = 0, m = new THREE.Matrix4()): THREE.Matrix4 {
  m.makeRotationY(w.ry);
  const e = m.elements;
  e[0]! *= w.sx;
  e[2]! *= w.sx;
  e[1] = w.rise;
  return m.setPosition(w.x, w.y + lift, w.z);
}

// The slide is given in metres along the wall, so it's divided by the span's length (the matrix
// stretches it again), and the climb it would bring with it is taken off the height.
const CUT_GLSL = `#include <begin_vertex>
  #ifdef USE_INSTANCING
    float slide_ = transformed.z * (cut.x * (0.5 - transformed.x) + cut.y * (0.5 + transformed.x)) / length(instanceMatrix[0].xz);
    transformed.x += slide_;
    transformed.y -= instanceMatrix[0].y * slide_;
  #endif`;

/** Makes a material cut its instances' ends (they need `addCut`). Keep it before `veil()`. */
export function cutting<M extends THREE.Material>(mat: M, key: string): M {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n#ifdef USE_INSTANCING\n  attribute vec2 cut;\n#endif')
      .replace('#include <begin_vertex>', CUT_GLSL);
  };
  mat.customProgramCacheKey = () => `cut${key}`;
  return mat;
}

/** The spans' shadows, cut the same way. */
export const cutShadow = (): THREE.MeshDepthMaterial => cutting(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'Shadow');

/** Room in a geometry for `cap` instances' cuts. */
export function addCut(g: THREE.BufferGeometry, cap: number): THREE.InstancedBufferAttribute {
  const cut = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
  g.setAttribute('cut', cut);
  return cut;
}

/** One instance's geometry with its cut done, for the tools (the same geometry when it has none). `m` is its matrix. */
export function cutGeometry(g: THREE.BufferGeometry, i: number, m: THREE.Matrix4): THREE.BufferGeometry {
  const cut = g.getAttribute('cut');
  if (!cut || (cut.getX(i) === 0 && cut.getY(i) === 0)) return g;
  const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) if (k !== 'cut' && k !== 'position') out.setAttribute(k, a);
  if (g.index) out.setIndex(g.index);
  out.setAttribute('position', slid(g.getAttribute('position'), cut.getX(i), cut.getY(i), m));
  return out;
}

/** Points slid as the shader does. */
export function slid(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, c0: number, c1: number, m: THREE.Matrix4): THREE.BufferAttribute {
  const e = m.elements;
  const len = Math.hypot(e[0]!, e[2]!);
  const p = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const s = (z * (c0 * (0.5 - x) + c1 * (0.5 + x))) / len;
    p[i * 3] = x + s;
    p[i * 3 + 1] = y - e[1]! * s;
    p[i * 3 + 2] = z;
  }
  return new THREE.BufferAttribute(p, 3);
}

/** The models laid in runs and cut to meet. */
export const isSpan = (model: string): boolean => /^(wall|palisade)Span/.test(model);
