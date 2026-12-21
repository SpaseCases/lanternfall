// The ground up close (nature look, Dec 2026; owner: "the grass textures"). The painted colours
// (ground.ts in the valley, terrain.ts past its edge) say what lies where, smoothly; this adds the
// fine part in the pixel shader, from world metres: grass drawn as short strokes lying every way
// over soft light and dark patches, and grit where there is no grass. The colour's alpha says how
// grassy a spot is. One rule for both meshes, so the valley's edge shows no seam. Each size of
// detail fades as it gets smaller than a pixel (no shimmer) or big enough to show as squares.

import type * as THREE from 'three';
import { GRAIN_HASH } from './grain.ts';

const PARS = `
varying vec3 vTurf;
${GRAIN_HASH}
float turfNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  float a = grainHash(vec3(i, 3.0));
  float b = grainHash(vec3(i + vec2(1.0, 0.0), 3.0));
  float c = grainHash(vec3(i + vec2(0.0, 1.0), 3.0));
  float d = grainHash(vec3(i + vec2(1.0, 1.0), 3.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// Strokes lying one way: long thin cells, each row slid along by its own amount.
float strokes(vec2 p, vec2 dir, vec2 size, float seed) {
  vec2 q = vec2(dot(p, dir), dot(p, vec2(-dir.y, dir.x))) / size;
  float row = floor(q.y);
  q.x += grainHash(vec3(row, seed, 1.0)) * 7.0;
  return (grainHash(vec3(floor(q.x), row, seed)) - 0.5) * grainFade(vec3(q, 0.0));
}`;

const BODY = `
{
  float grassy = clamp(diffuseColor.a, 0.0, 1.0);
  diffuseColor.a = 1.0;
  vec2 gp = vTurf.xz + vec2(900.0);
  // Bent a little by a slow noise, so the strokes never line up into a weave.
  vec2 bend = vec2(turfNoise(gp * 0.8 + 11.0), turfNoise(gp * 0.8 + 57.0)) * 0.5;
  vec2 gs = gp + bend;
  float patches = (turfNoise(gp * 0.55) - 0.5) * 0.16 + (turfNoise(gp * 1.9 + 31.0) - 0.5) * 0.2 * grainFade(vec3(gp * 1.9, 0.0) * 0.5);
  float s = strokes(gs, vec2(0.83, 0.56), vec2(0.2, 0.045), 2.0) + strokes(gs, vec2(0.28, 0.96), vec2(0.17, 0.05), 5.0)
    + strokes(gs, vec2(-0.42, 0.91), vec2(0.42, 0.12), 8.0) * 0.9 + strokes(gs, vec2(0.99, -0.14), vec2(0.075, 0.018), 11.0);
  vec3 q1 = vec3(gp * 9.0, vTurf.y * 9.0);
  vec3 q2 = vec3(gp * 3.1, vTurf.y * 3.1);
  float grit = (grainHash(floor(q1)) - 0.5) * 0.22 * grainFade(q1) + (grainHash(floor(q2)) - 0.5) * 0.16 * grainFade(q2);
  // Lit blades lean yellow, the ones in shade blue-green.
  vec3 blades = 1.0 + (patches + s * 0.34) * vec3(1.12, 0.95, 0.8);
  diffuseColor.rgb *= mix(vec3(1.0 + grit + patches * 0.4), blades, grassy);
  // Bare mountainsides: ledges and cracks. How steep the face is comes from the surface itself.
  vec3 fn = normalize(cross(dFdx(vTurf), dFdy(vTurf)));
  float crag = (1.0 - grassy) * smoothstep(0.12, 0.3, 1.0 - abs(fn.y));
  if (crag > 0.01) {
    vec2 side = vec2(-fn.z, fn.x) / max(0.05, length(fn.xz));
    float along = dot(vTurf.xz, side);
    float up = vTurf.y + (turfNoise(vTurf.xz * 0.11) - 0.5) * 7.0;
    vec2 r1 = vec2(along * 0.10, up * 0.34);
    vec2 r2 = vec2(along * 0.33 + 40.0, up * 0.95);
    vec2 r3 = vec2(along * 1.1 + 90.0, up * 2.6);
    // Ledges: a lit top edge over a dark undercut. Cracks: thin dark lines running down the face.
    float l1 = turfNoise(r1) - turfNoise(r1 + vec2(0.0, 0.45));
    float l2 = (turfNoise(r2) - turfNoise(r2 + vec2(0.0, 0.45))) * grainFade(vec3(r2, 0.0) * 0.5);
    float l3 = (turfNoise(r3) - turfNoise(r3 + vec2(0.0, 0.5))) * grainFade(vec3(r3, 0.0) * 0.5);
    float cr = abs(turfNoise(vec2(along * 0.21 + 7.0, vTurf.y * 0.055)) - 0.5) * 2.0;
    float crack = (1.0 - smoothstep(0.0, 0.16, cr)) * 0.3;
    diffuseColor.rgb *= 1.0 + crag * (l1 * 0.75 + l2 * 0.55 + l3 * 0.4 - crack);
  }
}`;

/** Adds the ground's fine detail to a material (its map or vertex colours carry grassiness in alpha). */
export function turf<M extends THREE.Material>(mat: M): M {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTurf = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <color_fragment>', `#include <color_fragment>${BODY}`);
  };
  mat.customProgramCacheKey = () => `${key()}|turf`;
  return mat;
}
