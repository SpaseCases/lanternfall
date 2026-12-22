// Leaves, needles and bark up close (nature look, Dec 2026): a fine pattern worked out in the
// pixel shader from where a point sits on its model, so a big flat triangle reads as leaves or
// bark without more triangles or any texture memory. Each pattern fades out as its cells get
// smaller than a pixel, so nothing shimmers far away. Render-only.

import type * as THREE from 'three';

export type Grain = 'leaf' | 'needle' | 'bark' | 'birch';

/** Shared by the ground's detail too. */
export const GRAIN_HASH = `
float grainHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
// Full where a cell is a few pixels wide; gone under a pixel, faint once it would show as a big square.
float grainFade(vec3 q) {
  vec3 d = fwidth(q);
  float w = max(d.x, max(d.y, d.z));
  return clamp(1.5 - w, 0.0, 1.0) * (0.12 + 0.88 * smoothstep(0.03, 0.14, w));
}`;

/** Each reads `gp` (metres on the model) and works on diffuseColor. */
const PATTERN: Record<Grain, string> = {
  // Three sizes of leaf cluster, light over dark, with a few bright leaves.
  leaf: `
    vec3 q1 = gp * vec3(2.9, 3.6, 2.9) + 7.3;
    vec3 q2 = gp * vec3(8.5, 10.5, 8.5) + 3.1;
    vec3 q3 = gp * vec3(25.0, 30.0, 25.0) + 1.7;
    float n2 = grainHash(floor(q2));
    float g = (grainHash(floor(q1)) - 0.5) * 0.3 * grainFade(q1) + (n2 - 0.5) * 0.5 * grainFade(q2) + (grainHash(floor(q3)) - 0.5) * 0.5 * grainFade(q3);
    diffuseColor.rgb *= 1.0 + g + step(0.93, n2) * 0.25 * grainFade(q2);`,
  // Needles hang: tall narrow cells.
  needle: `
    vec3 q1 = gp * vec3(3.4, 1.7, 3.4) + 5.7;
    vec3 q2 = gp * vec3(13.0, 4.2, 13.0) + 1.9;
    vec3 q3 = gp * vec3(38.0, 9.0, 38.0) + 4.4;
    float g = (grainHash(floor(q1)) - 0.5) * 0.3 * grainFade(q1) + (grainHash(floor(q2)) - 0.5) * 0.55 * grainFade(q2) + (grainHash(floor(q3)) - 0.5) * 0.55 * grainFade(q3);
    diffuseColor.rgb *= 1.0 + g;`,
  // Furrows run up the trunk.
  bark: `
    vec3 q1 = gp * vec3(17.0, 2.6, 17.0) + 2.3;
    vec3 q2 = gp * vec3(9.0, 6.0, 9.0) + 8.9;
    vec3 q3 = gp * vec3(46.0, 7.0, 46.0) + 5.1;
    float g = (grainHash(floor(q1)) - 0.5) * 0.5 * grainFade(q1) + (grainHash(floor(q2)) - 0.5) * 0.2 * grainFade(q2) + (grainHash(floor(q3)) - 0.5) * 0.45 * grainFade(q3);
    diffuseColor.rgb *= 1.0 + g;`,
  // Short dark dashes across the white, and a faint peel.
  birch: `
    vec3 q1 = gp * vec3(6.0, 26.0, 6.0) + 4.1;
    vec3 q2 = gp * vec3(3.0, 7.0, 3.0) + 6.7;
    vec3 q3 = gp * vec3(14.0, 74.0, 14.0) + 2.9;
    float dash = max(step(0.9, grainHash(floor(q1))) * grainFade(q1), step(0.91, grainHash(floor(q3))) * grainFade(q3) * 0.8);
    diffuseColor.rgb *= 1.0 - dash * 0.62 + (grainHash(floor(q2)) - 0.5) * 0.1 * grainFade(q2);`,
};

/** Adds a pattern to a material, keeping what it already does (the sway). */
export function grain<M extends THREE.Material>(mat: M, kind: Grain): M {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrain;').replace(
      '#include <begin_vertex>',
      `#ifdef USE_INSTANCING
        vGrain = position * length(instanceMatrix[1].xyz) + fract(instanceMatrix[3].xyz * 0.37) * 19.0;
      #else
        vGrain = position;
      #endif
      #include <begin_vertex>`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGrain;\n${GRAIN_HASH}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{\n vec3 gp = vGrain;${PATTERN[kind]}\n}`);
  };
  mat.customProgramCacheKey = () => `${key()}|grain-${kind}`;
  return mat;
}
