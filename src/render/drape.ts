// 15: pools of light that lie on the land. A pool used to be one flat square, so on a hillside
// half of it was buried and the rest hung in the air. Now it is a patch of the ground itself: a
// grid of the valley's own tiles round the light, each drawn as four triangles that meet in the
// tile's middle, with every point set to the drawn ground's height in the vertex shader. Whichever
// way the floor splits a tile (`splitAD`), those four lie exactly on it, so nothing pokes through.
// The banks of earth that buildings stand on count as ground.

import * as THREE from 'three';
import { GRID, TILE } from '../sim/config.ts';
import { BANK_TOP, type Plot } from './city/plots.ts';
import { landSurface, splitAD, terrainHeight } from './city/terrain.ts';

/** How far (m) a pool may reach with `reach` tiles of ground on every side of the light's own. */
export const patchRadius = (reach: number): number => reach * TILE;

/** The ground round a light: tile steps from the light's own tile, corners at whole numbers and middles at halves. */
export function groundPatch(reach: number): THREE.BufferGeometry {
  const at: number[] = [];
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      const m = [i + 0.5, 0, j + 0.5];
      const [nw, ne, sw, se] = [[i, 0, j], [i + 1, 0, j], [i, 0, j + 1], [i + 1, 0, j + 1]];
      at.push(...m, ...ne!, ...nw!, ...m, ...se!, ...ne!, ...m, ...sw!, ...se!, ...m, ...nw!, ...sw!);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3));
  return geo;
}

/** The drawn ground's height at a tile's middle, from its corners (north-west, north-east, south-west, south-east): on the fold. */
export const middleHeight = (nw: number, ne: number, sw: number, se: number): number => (splitAD(nw, ne, sw, se) ? nw + se : ne + sw) / 2;

const W = GRID + 1;
const corners = { value: null as THREE.DataTexture | null };
let made: unknown = {};
let plots: readonly Plot[] = [];
let heights: Float32Array = new Float32Array(0);
/** The banks of earth the town's buildings stand on, when they change. */
export function drapeOver(now: readonly Plot[]): void {
  plots = now;
  made = {};
}
/** The height of every tile corner of the land being drawn, with its plots, as a texture; made again only when one of them changes. */
export function landCorners(): Float32Array {
  const surf = landSurface();
  if (made !== surf) {
    made = surf;
    heights = new Float32Array(W * W);
    if (surf) heights.set(surf.corner);
    else for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) heights[j * W + i] = terrainHeight(i * TILE, j * TILE);
    for (const p of plots) {
      const n = Math.round(p.size / TILE), x = Math.round((p.x - p.size / 2) / TILE), z = Math.round((p.z - p.size / 2) / TILE);
      for (let j = z; j <= z + n; j++) for (let i = x; i <= x + n; i++) heights[j * W + i] = Math.max(heights[j * W + i]!, p.y + BANK_TOP);
    }
    corners.value?.dispose();
    corners.value = new THREE.DataTexture(heights, W, W, THREE.RedFormat, THREE.FloatType);
    corners.value.needsUpdate = true;
  }
  return heights;
}

/** Makes an unlit, instanced material drape its `groundPatch` over the land: each instance's place is the light, its x scale how wide (m) the picture lies, its height is added. */
export function drape(mat: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.landCorners = corners;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2D landCorners;
        float cornerAt(ivec2 p) { return texelFetch(landCorners, clamp(p, ivec2(0), ivec2(${W - 1})), 0).r; }
        float landAt(vec2 g) {
          ivec2 t = ivec2(floor(g));
          float a = cornerAt(t);
          if (fract(g.x) < 0.25) return a;
          float b = cornerAt(t + ivec2(1, 0)), c = cornerAt(t + ivec2(0, 1)), d = cornerAt(t + ivec2(1));
          return (abs(a - d) < abs(b - c) ? a + d : b + c) * 0.5;
        }`)
      .replace('#include <begin_vertex>', `
        vec2 lamp = instanceMatrix[3].xz;
        vec2 tile = floor(lamp / ${TILE.toFixed(1)}) + position.xz;
        vec2 off = (tile * ${TILE.toFixed(1)} - lamp) / instanceMatrix[0].x;
        vec3 transformed = vec3(off.x, landAt(tile), off.y);
        vMapUv = off + 0.5;`);
  };
  mat.customProgramCacheKey = () => 'drape';
  return mat;
}
