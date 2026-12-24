// 9h (owner, 2026-12-23: "Make it so snow goes onto the buildings"): snow lying on whatever of the
// town faces up and is open to the sky: roofs, wall walks, stalls, carts, wood piles. `openSky`
// works out once a model which of its faces those are, and the shader whitens them by how much snow
// lies: no extra draws and nothing per frame. Render-only.

import * as THREE from 'three';

/** Size (m) of the squares a model's highest point is kept for, and how far under it still counts as open. */
const CELL = 0.3;
const UNDER = 0.35;
/** Faces steeper than this (the upward part of their normal) hold no snow. */
const STEEP = 0.2;

const uniforms = { uRoofSnow: { value: 0 } };

/** How much snow lies on the town, 0 to 1. */
export function setRoofSnow(k: number): void {
  uniforms.uRoofSnow.value = k;
}

/** Gives a model an `open` number per corner: 1 on faces that look up at the open sky, 0 under a roof, on a side or on a flame. */
export function openSky(g: THREE.BufferGeometry): void {
  if (g.getAttribute('open')) return;
  const pos = g.getAttribute('position');
  const col = g.getAttribute('color');
  const mv = g.getAttribute('mv');
  const idx = g.getIndex();
  const corners = idx ? idx.count : pos.count;
  const at = (i: number): number => (idx ? idx.getX(i) : i);
  const open = new Float32Array(pos.count);
  const top = new Map<number, number>();
  const key = (x: number, z: number): number => Math.floor(x / CELL + 5000) * 10007 + Math.floor(z / CELL + 5000);
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const read = (i: number): void => void (a.fromBufferAttribute(pos, at(i)), b.fromBufferAttribute(pos, at(i + 1)), c.fromBufferAttribute(pos, at(i + 2)));
  // Upward: the face's normal, from its corners' order.
  const up = (): number => {
    const [ux, uy, uz] = [b.x - a.x, b.y - a.y, b.z - a.z];
    const [vx, vy, vz] = [c.x - a.x, c.y - a.y, c.z - a.z];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    return ny / (Math.hypot(nx, ny, nz) || 1);
  };
  /** Points over the face, close enough together to fill the squares it covers. */
  const over = (each: (x: number, y: number, z: number) => void): void => {
    const n = Math.min(40, Math.ceil(Math.max(Math.hypot(b.x - a.x, b.z - a.z), Math.hypot(c.x - a.x, c.z - a.z), Math.hypot(c.x - b.x, c.z - b.z)) / (CELL * 0.8)) + 1);
    for (let p = 0; p <= n; p++) for (let q = 0; q <= n - p; q++) {
      const [s, t] = [p / n, q / n];
      each(a.x + (b.x - a.x) * s + (c.x - a.x) * t, a.y + (b.y - a.y) * s + (c.y - a.y) * t, a.z + (b.z - a.z) * s + (c.z - a.z) * t);
    }
  };
  for (let i = 0; i + 2 < corners; i += 3) {
    read(i);
    if (up() < STEEP) continue;
    over((x, y, z) => {
      const k = key(x, z);
      if (y > (top.get(k) ?? -Infinity)) top.set(k, y);
    });
  }
  /** Per triangle that could hold snow: how many of its points are open, of how many; null for the rest. */
  const looked: ({ seen: number; all: number; rise: number; plane: number } | null)[] = [];
  for (let i = 0; i + 2 < corners; i += 3) {
    read(i);
    const rise = up();
    looked.push(null);
    if (rise < STEEP) continue;
    // Fire: it flickers, and is bright and far more red than blue (thatch is as gold, but stands still).
    const moves = mv ? [0, 1, 2].some((k) => mv.getX(at(i + k)) !== 0 || mv.getY(at(i + k)) !== 0 || mv.getZ(at(i + k)) !== 0) : false;
    if (moves && col && col.getX(at(i)) > 0.8 && col.getZ(at(i)) < 0.25) continue;
    // Within a square a steep face rises on its own; that isn't a roof over it.
    const under = UNDER + (Math.sqrt(1 - rise * rise) / rise) * CELL * 1.42;
    const o = { seen: 0, all: 0, rise, plane: Math.max(a.y, b.y, c.y) };
    over((x, y, z) => {
      o.all++;
      if (top.get(key(x, z))! - y <= under) o.seen++;
    });
    looked[looked.length - 1] = o;
  }
  for (let n = 0; n < looked.length; n++) {
    const o = looked[n];
    if (!o) continue;
    // The two triangles of one flat face go together, or the snow would end along its diagonal.
    const mate = [looked[n - 1], looked[n + 1]].find((m) => m && Math.abs(m.rise - o.rise) < 1e-3 && Math.abs(m.plane - o.plane) < 1e-3);
    const seen = o.seen + (mate?.seen ?? 0);
    // A course half hidden by the one above it is still a roof: what's hidden doesn't show anyway.
    if (seen < (o.all + (mate?.all ?? 0)) * 0.2) continue;
    for (let k = 0; k < 3; k++) open[at(n * 3 + k)] = 1;
  }
  g.setAttribute('open', new THREE.BufferAttribute(open, 1));
}

/** Lays the snow on a town material, over any shader patch it has already. */
export function snowy<M extends THREE.Material>(mat: M): M {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, renderer) => {
    prev.call(mat, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'attribute float open;\nvarying float vOpen;\nvarying vec3 vSnowAt;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vOpen = open;
      vSnowAt = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);`);
    sh.fragmentShader = `
      uniform float uRoofSnow;
      varying float vOpen;
      varying vec3 vSnowAt;
      float snowBit(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float snowPatch(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(snowBit(i), snowBit(i + vec2(1.0, 0.0)), f.x), mix(snowBit(i + vec2(0.0, 1.0)), snowBit(i + vec2(1.0, 1.0)), f.x), f.y);
      }
` + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (uRoofSnow > 0.0 && vOpen > 0.5) {
        float up = (transpose(mat3(viewMatrix)) * normal).y;
        // Thin snow lies in patches and slides off steep roofs; thick snow covers all but the steepest.
        float lies = uRoofSnow * (0.55 + 0.6 * smoothstep(0.35, 0.95, up)) + 0.5 * (snowPatch(vSnowAt.xz * 1.6) * 0.65 + snowPatch(vSnowAt.xz * 4.7) * 0.35 - 0.5);
        diffuseColor.rgb = mix(min(diffuseColor.rgb, vec3(1.0)), vec3(0.75, 0.765, 0.79), smoothstep(0.3, 0.5, lies) * smoothstep(0.15, 0.35, up) * 0.94);
      }`);
  };
  mat.customProgramCacheKey = () => `${prevKey.call(mat)}|snow`;
  return mat;
}
