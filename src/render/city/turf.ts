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
}
// Broken rock: how the surface at p leans, and in w how high it stands (0..1). Folded noise: sharp ribs between hollows.
vec4 rockLean(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  vec3 u = f * f * (3.0 - 2.0 * f);
  vec3 du = 6.0 * f * (1.0 - f);
  float a = grainHash(i);
  float b = grainHash(i + vec3(1.0, 0.0, 0.0));
  float c = grainHash(i + vec3(0.0, 1.0, 0.0));
  float d = grainHash(i + vec3(1.0, 1.0, 0.0));
  float e = grainHash(i + vec3(0.0, 0.0, 1.0));
  float g = grainHash(i + vec3(1.0, 0.0, 1.0));
  float h = grainHash(i + vec3(0.0, 1.0, 1.0));
  float k = grainHash(i + vec3(1.0, 1.0, 1.0));
  float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + h, k6 = a - b - e + g, k7 = b + c + e + k - a - d - g - h;
  float n = a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z;
  vec3 dn = du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y);
  float s = 2.0 * n - 1.0;
  return vec4(sign(s) * 2.0 * dn, 1.0 - abs(s));
}
// A rock face seen square on. Ledges: a lit top edge over a dark undercut. Cracks: thin dark lines running down it.
float cragCut(float along, float up) {
  // The beds lie tilted and bent, and come and go along the face, or they'd ring a hill like contour lines.
  float bend = turfNoise(vec2(along, up) * 0.045 + 17.0);
  up += along * 0.16 + bend * 9.0;
  float show = 0.25 + 0.95 * smoothstep(0.35, 0.7, turfNoise(vec2(along * 0.07 + 3.0, up * 0.11)));
  vec2 r1 = vec2(along * 0.10, up * 0.34);
  vec2 r2 = vec2(along * 0.33 + 40.0, up * 0.95);
  vec2 r3 = vec2(along * 1.1 + 90.0, up * 2.6);
  float l1 = turfNoise(r1) - turfNoise(r1 + vec2(0.0, 0.45));
  float l2 = (turfNoise(r2) - turfNoise(r2 + vec2(0.0, 0.45))) * grainFade(vec3(r2, 0.0) * 0.5);
  float l3 = (turfNoise(r3) - turfNoise(r3 + vec2(0.0, 0.5))) * grainFade(vec3(r3, 0.0) * 0.5);
  float cr = abs(turfNoise(vec2(along * 0.17 + bend * 2.5, up * 0.06)) - 0.5) * 2.0;
  float block = turfNoise(vec2(along * 0.3 + 60.0, up * 0.26)) - 0.5;
  return (l1 * 0.28 + l2 * 0.4 + l3 * 0.35) * show + block * 0.26 - (1.0 - smoothstep(0.0, 0.14, cr)) * 0.24 * show;
}`;

/** Worn paths (pathView.ts): the wear map over the valley and its two colours. */
export interface TurfPaths {
  uPaths: { value: THREE.Texture };
  uPathSpan: { value: number };
  uPathThin: { value: THREE.Color };
  uPathEarth: { value: THREE.Color };
  /** Drawn roads (the map's second and third channels, cobblestone and gravel). Cobblestone: its stones, what lies between them, and snow on top (0..1). */
  uCobStone: { value: THREE.Color };
  uCobJoint: { value: THREE.Color };
  uCobSnow: { value: number };
}
const PATH_PARS = `
uniform sampler2D uPaths;
uniform float uPathSpan;
uniform vec3 uPathThin;
uniform vec3 uPathEarth;
uniform vec3 uCobStone;
uniform vec3 uCobJoint;
uniform float uCobSnow;
vec2 cobPoint(vec2 cell) {
  return cell + 0.5 + (vec2(grainHash(vec3(cell, 21.0)), grainHash(vec3(cell, 22.0))) - 0.5) * 0.62;
}
// One size of loose gravel: at most one chip a cell, anywhere in it, its own size, shape (a cut-off
// block turned its own way) and grey; laid over what is there, with a dark edge on its low side.
void chip(vec2 at, float size, float amount, float seed, vec3 bed, inout vec3 col, inout vec2 tilt, inout float cover) {
  vec2 p = at * size;
  float w = sqrt(length(dFdx(p)) * length(dFdy(p)));
  float close = clamp(1.6 - w * 1.8, 0.0, 1.0);
  if (close <= 0.0) return;
  vec2 cell = floor(p);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = cell + vec2(float(i), float(j));
    float h = grainHash(vec3(c, 40.0 + seed));
    if (h > amount) continue;
    float a = grainHash(vec3(c, 50.0 + seed));
    float b = grainHash(vec3(c, 60.0 + seed));
    float e = grainHash(vec3(c, 70.0 + seed));
    vec2 d = p - c - vec2(a, b);
    float t = e * 6.283;
    vec2 q = vec2(d.x * cos(t) + d.y * sin(t), d.y * cos(t) - d.x * sin(t)) * vec2(1.0, 1.15 + 0.7 * a);
    float r = 0.2 + 0.3 * b * b;
    float reach = max(max(abs(q.x), abs(q.y)), abs(q.x * 0.72 + q.y * (0.5 + 0.35 * b)) * 1.05) / r;
    float on = smoothstep(1.0 + w * 1.4, 1.0 - w * 1.4 - 0.05, reach) * close;
    if (on <= 0.0) continue;
    vec3 stone = mix(bed, vec3(dot(bed, vec3(0.34))) * mix(vec3(1.1, 1.0, 0.86), vec3(0.92, 0.99, 1.08), e), 0.75) * (0.62 + 0.85 * fract(h * 57.0 / max(amount, 0.01)));
    col = mix(col * (1.0 - 0.2 * smoothstep(1.5, 1.0, reach) * close), stone * (0.8 + 0.25 * smoothstep(1.0, 0.6, reach)), on);
    tilt = mix(tilt, d / r * 0.55, on);
    cover = max(cover, on);
  }
}`;
// Only grass wears: roads, rock, fords and the keep's square have none (grassy is 0 there). The noise
// eats into the edges, so a path is never a clean band: tongues of grass, bare spots beside it.
const PATH_BODY = `
  float soilAmt = 0.0;
  float lumps = 0.0;
  vec3 ways = texture2D(uPaths, vTurf.xz / uPathSpan).rgb;
  float trod = ways.r;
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
  // Winter: snow lies on a worn path too, thinned to patches where feet pass (the middle).
  if (uCobSnow > 0.0 && soilAmt > 0.0) {
    float drift = smoothstep(0.42, 0.66, turfNoise(gp * 0.8 + 23.0) * 0.5 + turfNoise(gp * 2.9 + 9.0) * 0.5 + (0.72 - trod) * 1.2);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.73, 0.735, 0.74), soilAmt * drift * uCobSnow * 0.85);
    lumps *= 1.0 - drift * 0.7;
  }
  // Drawn roads. Cobblestone: rounded stones of uneven size, set in earth; each stone is there whole or
  // not at all (asked at its middle), so the road's edge is a row of stones and not a cut. Gravel: loose
  // chips of three sizes scattered over packed earth, never fitted together, thinner towards the edge.
  if (max(ways.g, ways.b) > 0.25) {
    float cob = step(ways.b * step(ways.g, 0.5), ways.g);
    float size = 3.7;
    vec2 cp = vTurf.xz * size;
    vec2 cell = floor(cp);
    float f1 = 9.0;
    float f2 = 9.0;
    vec2 mid = cp;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = cobPoint(cell + vec2(float(i), float(j)));
      float d = distance(cp, c);
      if (d < f1) { f2 = f1; f1 = d; mid = c; } else if (d < f2) f2 = d;
    }
    vec2 there = textureLod(uPaths, mid / size / uPathSpan, 0.0).gb;
    float h1 = grainHash(vec3(floor(mid * 8.0), 31.0));
    float h2 = grainHash(vec3(floor(mid * 8.0), 37.0));
    // Between stones: how far to the line half-way to the next one, in cells; corners rounded off.
    float gap = min((f2 - f1) * 0.5, 0.66 - f1);
    float w = sqrt(length(dFdx(cp)) * length(dFdy(cp)));
    float close = clamp(1.7 - w * 1.7, 0.0, 1.0);
    vec3 tone = mix(vec3(1.07, 1.0, 0.89), vec3(0.93, 0.99, 1.07), h2);
    float swell = 0.9 + 0.2 * turfNoise(gp * 0.9 + 61.0);
    if (cob > 0.5) {
      float face = smoothstep(0.05 - w * 0.4, 0.13 + w * 0.4, gap);
      vec3 rockC = uCobStone * (0.76 + 0.44 * h1) * tone * (0.88 + 0.18 * smoothstep(0.08, 0.32, gap));
      vec3 paving = mix(uCobJoint, rockC, face);
      vec3 far = mix(uCobJoint, uCobStone, 0.78);
      // Snow lies in drifts over it, thinner where feet keep it clear (the middle).
      float drift = uCobSnow * smoothstep(0.5, 0.72, turfNoise(gp * 0.7 + 23.0) * 0.6 + turfNoise(gp * 2.6 + 9.0) * 0.4 + (0.62 - there.x) * 1.1);
      vec3 col = mix(mix(far, paving, close) * swell, vec3(0.8, 0.85, 0.9), drift * (0.55 + 0.45 * (1.0 - face)));
      float on = mix(smoothstep(0.47, 0.53, ways.g), smoothstep(0.495, 0.505, there.x), close);
      diffuseColor.rgb = mix(diffuseColor.rgb, col, on);
      grassy *= 1.0 - on;
      soilAmt = mix(soilAmt, 1.0, on);
      lumps = mix(lumps, (turfNoise(gp * 14.0) - 0.5) * 0.12 * grainFade(vec3(gp * 14.0, 0.0)), on);
      // Domed: the light catches one side of each stone.
      cobTilt = (cp - mid) * 0.8 * smoothstep(0.34, 0.04, gap) * on * close * (1.0 - drift * 0.7);
    } else {
      // Bare trodden streaks and thicker drifts of chips, so it is never one even layer.
      float road = smoothstep(0.42, 0.56, ways.b);
      float thick = smoothstep(0.42, 0.7, ways.b) * (0.3 + 0.75 * smoothstep(0.3, 0.68, turfNoise(gp * 1.1 + 13.0) * 0.6 + turfNoise(gp * 3.1 + 29.0) * 0.4));
      vec3 bed = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.34))) * vec3(1.06, 1.0, 0.9), 0.55), road);
      vec3 chips = bed;
      vec2 tilt = vec2(0.0);
      float cover = 0.0;
      chip(vTurf.xz, 23.0, thick * 0.8, 1.0, bed, chips, tilt, cover);
      chip(vTurf.xz + 31.7, 13.0, thick * 0.5, 2.0, bed, chips, tilt, cover);
      chip(vTurf.xz + 67.3, 7.5, thick * 0.16, 3.0, bed, chips, tilt, cover);
      // Too small to draw: the same stones as a mean tone.
      chips *= mix(1.0, swell, road);
      float fine = grainFade(vec3(vTurf.xz * 11.0, 0.0) * 0.5);
      // Snow lies along the edges and in patches; the middle is worn through to the stones.
      float drift = uCobSnow * smoothstep(0.4, 0.66, turfNoise(gp * 0.6 + 23.0) * 0.45 + turfNoise(gp * 2.6 + 9.0) * 0.4 + turfNoise(gp * 7.0 + 3.0) * 0.15 * fine + (0.62 - ways.b) * 1.3);
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, chips, max(road, cover)), vec3(0.73, 0.735, 0.74), road * drift * (0.9 - 0.35 * cover));
      soilAmt = mix(soilAmt, 1.0, road);
      lumps = mix(lumps, ((turfNoise(gp * 3.3 + 7.0) - 0.5) * 0.2 + (grainHash(floor(vec3(gp * 38.0, 5.0))) - 0.5) * 0.26 * grainFade(vec3(gp * 38.0, 0.0)) * (1.0 - cover)) * (1.0 - drift * 0.7) + (turfNoise(gp * 5.7 + 3.0) - 0.5) * 0.18 * (1.0 - fine), road);
      cobTilt = tilt * (1.0 - drift * 0.6);
    }
  }
`;

const BODY = (paths: string): string => `
vec3 rockTurn = vec3(0.0);
${paths ? 'vec2 cobTilt = vec2(0.0);\n' : ''}{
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
  // Bare mountainsides: ledges and cracks. How steep the face is comes from the smoothed surface (the
  // flat triangles' own slopes broke the rock into a patchwork).
  vec3 fn = inverseTransformDirection(normalize(vNormal), viewMatrix);
  float crag = (1.0 - smoothstep(0.05, 0.42, grassy)) * smoothstep(0.05, 0.2, 1.0 - abs(fn.y));
  if (crag > 0.01) {
    // Seen from the side it faces most, east or south, eased over where it turns.
    float ew = smoothstep(0.35, 0.65, fn.x * fn.x / max(0.001, fn.x * fn.x + fn.z * fn.z));
    float up = vTurf.y + (turfNoise(vTurf.xz * 0.11) - 0.5) * 7.0;
    float cut = 0.0;
    if (ew < 1.0) cut += (1.0 - ew) * cragCut(vTurf.x, up);
    if (ew > 0.0) cut += ew * cragCut(vTurf.z + 300.0, up);
    diffuseColor.rgb *= 1.0 + crag * cut;
    // Ribs and hollows in the face, big, middling and (near by) small, that catch the light their own way.
    vec3 at = vTurf + (turfNoise(vTurf.xz * 0.05) - 0.5) * 12.0;
    vec3 stretch = vec3(1.0, 0.6, 1.0);
    float dry = 1.0 - smoothstep(0.6, 0.78, diffuseColor.g);
    float size = 0.085;
    float amp = 0.24;
    for (int k = 0; k < 3; k++) {
      vec3 q = at * stretch * size + float(k) * 19.0;
      vec3 wide = fwidth(q);
      float seen = clamp(1.6 - 1.6 * max(wide.x, max(wide.y, wide.z)), 0.0, 1.0);
      if (seen > 0.0) {
        vec4 lean = rockLean(q);
        rockTurn += lean.xyz * amp * seen;
        diffuseColor.rgb *= 1.0 + crag * dry * seen * (lean.w - 0.62) * 0.42;
      }
      size *= 2.7;
      amp *= 0.95;
    }
    rockTurn *= crag * (0.25 + 0.75 * dry);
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
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * (rockTurn${paths ? ' + vec3(cobTilt.x, 0.0, cobTilt.y)' : ''}));`);
  };
  mat.customProgramCacheKey = () => `${key()}|turf${paths ? '|paths' : ''}`;
  return mat;
}
