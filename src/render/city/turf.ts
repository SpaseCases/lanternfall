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

/** Worn paths (pathView.ts): the wear map over the valley and its two colours. */
export interface TurfPaths {
  uPaths: { value: THREE.Texture };
  uPathSpan: { value: number };
  uPathThin: { value: THREE.Color };
  uPathEarth: { value: THREE.Color };
}
const PATH_PARS = `
uniform sampler2D uPaths;
uniform float uPathSpan;
uniform vec3 uPathThin;
uniform vec3 uPathEarth;`;
// Only grass wears: roads, rock, fords and the keep's square have none (grassy is 0 there). The noise
// eats into the edges, so a path is never a clean band: tongues of grass, bare spots beside it.
const PATH_BODY = `
  float soilAmt = 0.0;
  float lumps = 0.0;
  float trod = texture2D(uPaths, vTurf.xz / uPathSpan).r;
  if (trod > 0.015) {
    float rag = (turfNoise(gp * 1.3 + 5.0) - 0.5) * 0.55 + (turfNoise(gp * 3.7 + 71.0) - 0.5) * 0.4 * grainFade(vec3(gp * 3.7, 0.0) * 0.5);
    float green = smoothstep(0.05, 0.4, grassy);
    float thin = smoothstep(0.1, 0.42, trod + rag * 0.3 * smoothstep(0.03, 0.15, trod)) * green;
    float earth = smoothstep(0.36, 0.64, trod + rag * 0.42) * green;
    // The middle is packed hard and paler; the edge of the bare earth darker and damp.
    vec3 soil = uPathEarth * (0.86 + 0.3 * smoothstep(0.5, 0.85, trod));
    diffuseColor.rgb = mix(mix(diffuseColor.rgb, uPathThin, thin * 0.6), soil, earth * 0.94);
    grassy *= (1.0 - thin * 0.3) * (1.0 - earth);
    // Trodden earth is soft lumps and small stones, not grit.
    soilAmt = earth;
    float stone = smoothstep(0.86, 0.93, turfNoise(gp * 5.3 + 17.0)) * grainFade(vec3(gp * 5.3, 0.0) * 0.5);
    lumps = (turfNoise(gp * 2.3 + 41.0) - 0.5) * 0.2 + (turfNoise(gp * 8.1 + 3.0) - 0.5) * 0.2 * grainFade(vec3(gp * 8.1, 0.0) * 0.5) + stone * 0.22;
  }
`;

const BODY = (paths: string): string => `
{
  float grassy = clamp(diffuseColor.a, 0.0, 1.0);
  diffuseColor.a = 1.0;
  vec2 gp = vTurf.xz + vec2(900.0);
${paths}  // Bent a little by a slow noise, so the strokes never line up into a weave.
  vec2 bend = vec2(turfNoise(gp * 0.8 + 11.0), turfNoise(gp * 0.8 + 57.0)) * 0.5;
  vec2 gs = gp + bend;
  float patches = (turfNoise(gp * 0.55) - 0.5) * 0.16 + (turfNoise(gp * 1.9 + 31.0) - 0.5) * 0.2 * grainFade(vec3(gp * 1.9, 0.0) * 0.5);
  float s = strokes(gs, vec2(0.83, 0.56), vec2(0.2, 0.045), 2.0) + strokes(gs, vec2(0.28, 0.96), vec2(0.17, 0.05), 5.0)
    + strokes(gs, vec2(-0.42, 0.91), vec2(0.42, 0.12), 8.0) * 0.9 + strokes(gs, vec2(0.99, -0.14), vec2(0.075, 0.018), 11.0);
  vec3 q1 = vec3(gp * 9.0, vTurf.y * 9.0);
  vec3 q2 = vec3(gp * 3.1, vTurf.y * 3.1);
  float grit = (grainHash(floor(q1)) - 0.5) * 0.22 * grainFade(q1) + (grainHash(floor(q2)) - 0.5) * 0.16 * grainFade(q2);
${paths ? '  grit = mix(grit, lumps, soilAmt);\n' : ''}  // Lit blades lean yellow, the ones in shade blue-green.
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

/** Adds the ground's fine detail to a material (its map or vertex colours carry grassiness in alpha), and worn paths. */
export function turf<M extends THREE.Material>(mat: M, paths?: TurfPaths): M {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    if (paths) Object.assign(shader.uniforms, paths);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTurf = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}${paths ? PATH_PARS : ''}`).replace('#include <color_fragment>', `#include <color_fragment>${BODY(paths ? PATH_BODY : '')}`);
  };
  mat.customProgramCacheKey = () => `${key()}|turf${paths ? '|paths' : ''}`;
  return mat;
}
