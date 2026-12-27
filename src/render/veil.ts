// 6d: the fog of war drawn (owner's pick: a dark veil). Every lit material is darkened toward a
// dim blue-grey where a per-tile veil texture says so: the ground, the woods, the mountains, camps
// and units alike, from any camera, with the land's shape still faintly there. Soft edges (the
// texture is filtered); a region's veil fades out over FADE seconds once it is revealed. Past the
// valley's edge the veil of the nearest edge tile thins out over EDGE_FADE metres, so an
// unexplored border doesn't end in a hard line. Render-only: reads `regions[].revealed`.
// Patched in with `onBeforeCompile` (chained onto any patch a material already has, such as the
// wind sway or the crowd skinning), keyed on the vertex shader's `fog_vertex` and the fragment
// shader's `fog_fragment`, so it reaches every material that takes the haze.

import * as THREE from 'three';
import { seenFoes } from '../game/raidBands.ts';
import { GRID, TILE } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';
import { hash2 } from '../sim/rng.ts';
import { NO_REGION, valleyFor } from '../sim/valley.ts';

const FADE = 1.6;
const EDGE_FADE = 180;
/** How dark a veiled place is (0..1 of its own colour kept) and the blue it takes. */
const KEEP = 0.26;

const data = new Uint8Array(GRID * GRID);
const map = new THREE.DataTexture(data, GRID, GRID, THREE.RedFormat, THREE.UnsignedByteType);
map.magFilter = THREE.LinearFilter;
map.minFilter = THREE.LinearFilter;
map.generateMipmaps = false;
map.needsUpdate = true;

// 9h: the weather on the land, in the same patch: shadows of clouds drifting over it, and wet ground.
const NOISE = 64;
const noiseMap = ((): THREE.DataTexture => {
  // Two layers of smooth noise that repeat, in one channel.
  const d = new Uint8Array(NOISE * NOISE);
  const at = (x: number, y: number, n: number, k: number): number => hash2((x % n) + k * 97, (y % n) + k * 31);
  for (let y = 0; y < NOISE; y++) for (let x = 0; x < NOISE; x++) {
    let v = 0;
    for (const [n, w] of [[8, 0.68], [16, 0.32]] as const) {
      const fx = (x / NOISE) * n;
      const fy = (y / NOISE) * n;
      const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
      const u = (fx - ix) ** 2 * (3 - 2 * (fx - ix));
      const t = (fy - iy) ** 2 * (3 - 2 * (fy - iy));
      v += w * ((at(ix, iy, n, n) * (1 - u) + at(ix + 1, iy, n, n) * u) * (1 - t) + (at(ix, iy + 1, n, n) * (1 - u) + at(ix + 1, iy + 1, n, n) * u) * t);
    }
    d[y * NOISE + x] = Math.round(v * 255);
  }
  const m = new THREE.DataTexture(d, NOISE, NOISE, THREE.RedFormat, THREE.UnsignedByteType);
  m.wrapS = m.wrapT = THREE.RepeatWrapping;
  m.magFilter = m.minFilter = THREE.LinearFilter;
  m.needsUpdate = true;
  return m;
})();

const uniforms = {
  cloudMap: { value: noiseMap as THREE.Texture },
  /** x, y: how far the clouds have drifted (m); z: how dark their shadows are; w: how wet the ground is. */
  skyOn: { value: new THREE.Vector4() },
  veilMap: { value: map as THREE.Texture },
  veilOn: { value: 0 },
  veilSpan: { value: GRID * TILE },
  veilColor: { value: new THREE.Color(0x101826) },
};

const VERT_PARS = 'varying vec2 vVeilXZ;\n';
const VERT = '\nvVeilXZ = (transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz)).xz;\n';
const FRAG_PARS = `
varying vec2 vVeilXZ;
uniform sampler2D veilMap;
uniform float veilOn;
uniform float veilSpan;
uniform vec3 veilColor;
uniform sampler2D cloudMap;
uniform vec4 skyOn;
`;
const FRAG = `
if (skyOn.z + skyOn.w > 0.0) {
  float shade = skyOn.z * smoothstep(0.42, 0.62, texture2D(cloudMap, (vVeilXZ + skyOn.xy) / 560.0).r);
  gl_FragColor.rgb *= (1.0 - shade) * (1.0 - skyOn.w);
}
{
  vec2 vu = vVeilXZ / veilSpan;
  // Texel centres: tile t covers [t, t + 1) / GRID.
  float v = texture2D(veilMap, clamp(vu, vec2(0.5 / ${GRID}.0), vec2(1.0 - 0.5 / ${GRID}.0))).r;
  vec2 o = max(max(-vu, vu - 1.0), 0.0) * veilSpan;
  v *= (1.0 - smoothstep(0.0, ${EDGE_FADE}.0, length(o))) * veilOn;
  float lum = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11));
  vec3 dim = mix(vec3(lum), gl_FragColor.rgb, 0.4) * ${KEEP} + veilColor * 0.55;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, dim, v);
}
`;

/** 9h: how the weather lies on the land: cloud shadows (0..1, `time` drifts them) and wetness (0..1). */
export function setGroundWeather(shadows: number, wet: number, time: number): void {
  skyOn.set((time * 5) % 560, (time * 2) % 560, shadows * 0.26, wet * 0.1);
}
const skyOn = uniforms.skyOn.value;

const PATCHED = Symbol('veil');

/** Adds the veil to a material (once; keeps any shader patch it already has). Returns it. */
export function veil<M extends THREE.Material>(mat: M): M {
  const m = mat as M & { [PATCHED]?: boolean };
  if (m[PATCHED]) return mat;
  m[PATCHED] = true;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    if (!shader.vertexShader.includes('#include <fog_vertex>') || !shader.fragmentShader.includes('#include <fog_fragment>')) return;
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERT_PARS + shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>${VERT}`);
    shader.fragmentShader = FRAG_PARS + shader.fragmentShader.replace('#include <fog_fragment>', `${FRAG}#include <fog_fragment>`);
  };
  mat.customProgramCacheKey = () => `${prevKey.call(mat)}|veil`;
  mat.needsUpdate = true;
  return mat;
}

/** Per region: how veiled it's drawn now (fades toward 0 once revealed). */
let shown = new Float32Array(0);
let lastSeed = -1;
/** Per tile: for a mountain core, a bit per region round it (worked out once a seed); 0 elsewhere. */
let coreMask = new Uint32Array(0);

/** 30: the fog as the regions have it (0..255), and how far it is lifted round raiders somebody has seen (0..1, eased). */
const base = new Uint8Array(GRID * GRID);
const lift = new Float32Array(GRID * GRID);
const liftGoal = new Float32Array(GRID * GRID);
/** Clear to CLEAR_M metres round a raider, fogged again at FOG_M. */
const CLEAR_M = 16;
const FOG_M = 40;
const LIFT_EVERY = 0.1;
let liftClock = 0;
let lifted = false;

/** 30: drawing only; the land stays undiscovered. Returns whether the fog changed. */
function liftFog(state: SimState, dt: number): boolean {
  liftClock += dt;
  if (liftClock < LIFT_EVERY) return false;
  const step = Math.min(1, liftClock / FADE);
  liftClock = 0;
  const foes = state.raids.some((r) => !r.done && r.seen) ? seenFoes(state.units, state.raids) : [];
  if (!foes.length && !lifted) return false;
  liftGoal.fill(0);
  const done = new Set<number>();
  const R = Math.ceil(FOG_M / TILE);
  for (const u of foes) {
    // One circle for all who share a patch of 4 x 4 tiles.
    const cx = Math.floor(u.x / TILE / 4) * 4 + 2;
    const cy = Math.floor(u.z / TILE / 4) * 4 + 2;
    if (done.has(cy * GRID + cx)) continue;
    done.add(cy * GRID + cx);
    for (let y = Math.max(0, cy - R); y <= Math.min(GRID - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(GRID - 1, cx + R); x++) {
      const k = Math.min(1, (FOG_M - Math.hypot(x - cx, y - cy) * TILE) / (FOG_M - CLEAR_M));
      if (k > 0) liftGoal[y * GRID + x] = Math.max(liftGoal[y * GRID + x]!, k * k * (3 - 2 * k));
    }
  }
  lifted = false;
  for (let t = 0; t < lift.length; t++) {
    const v = lift[t]!;
    const goal = liftGoal[t]!;
    if (v !== goal) lift[t] = goal > v ? Math.min(goal, v + step) : Math.max(goal, v - step);
    if (lift[t]! > 0) lifted = true;
  }
  return true;
}

/** Follows the fog of war: call once a frame with the frame's seconds. */
export function updateVeil(state: SimState, dt: number): void {
  if (!state.territory || !state.regions.length) {
    uniforms.veilOn.value = 0;
    return;
  }
  uniforms.veilOn.value = 1;
  const land = valleyFor(state.seed);
  const n = state.regions.length;
  let changed = false;
  if (state.seed !== lastSeed || shown.length !== n) {
    lastSeed = state.seed;
    shown = new Float32Array(n);
    lift.fill(0);
    lifted = false;
    for (let r = 0; r < n; r++) shown[r] = state.regions[r]!.revealed ? 0 : 1;
    coreMask = new Uint32Array(GRID * GRID);
    for (let t = 0; t < GRID * GRID; t++) if (land.regionOf[t] === NO_REGION) coreMask[t] = coreRegions(land.regionOf, t);
    changed = true;
  }
  for (let r = 0; r < n; r++) {
    const goal = state.regions[r]!.revealed ? 0 : 1;
    const v = shown[r]!;
    if (v === goal) continue;
    shown[r] = goal > v ? Math.min(goal, v + dt / FADE) : Math.max(goal, v - dt / FADE);
    changed = true;
  }
  if (!changed) {
    if (liftFog(state, dt)) drawFog();
    return;
  }
  for (let t = 0; t < GRID * GRID; t++) {
    const r = land.regionOf[t]!;
    // Mountain cores take the veil of the regions round them, the least veiled one: a peak beside your land shows.
    if (r !== NO_REGION) {
      raw[t] = shown[r]!;
      continue;
    }
    let best = 1;
    for (let m = coreMask[t]!, k = 0; m; m >>>= 1, k++) if (m & 1) best = Math.min(best, shown[k]!);
    raw[t] = best;
  }
  // Soften the region edges: two box passes each way (running sums), so a border fades over ~16 m.
  blur(raw, tmp, SOFT);
  blur(raw, tmp, SOFT);
  for (let t = 0; t < GRID * GRID; t++) base[t] = Math.round(raw[t]! * 255);
  liftFog(state, dt);
  drawFog();
}

function drawFog(): void {
  for (let t = 0; t < GRID * GRID; t++) data[t] = Math.round(base[t]! * (1 - lift[t]!));
  map.needsUpdate = true;
}

const SOFT = 4;
const raw = new Float32Array(GRID * GRID);
const tmp = new Float32Array(GRID * GRID);

/** Box blur of radius r tiles along x then y (edges clamp), in place through tmp. */
function blur(a: Float32Array, b: Float32Array, r: number): void {
  const w = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    const src = pass === 0 ? a : b;
    const dst = pass === 0 ? b : a;
    for (let line = 0; line < GRID; line++) {
      const at = (i: number): number => {
        const c = i < 0 ? 0 : i >= GRID ? GRID - 1 : i;
        return pass === 0 ? src[line * GRID + c]! : src[c * GRID + line]!;
      };
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < GRID; i++) {
        if (pass === 0) dst[line * GRID + i] = sum / w;
        else dst[i * GRID + line] = sum / w;
        sum += at(i + r + 1) - at(i - r);
      }
    }
  }
}

/** The regions round a mountain core tile (a bit each), at the nearest distance that finds any. */
function coreRegions(regionOf: Uint8Array, t: number): number {
  const x = t % GRID;
  const y = (t - x) / GRID;
  for (let rad = 2; rad <= 128; rad *= 2) {
    let mask = 0;
    const step = Math.max(1, rad >> 2);
    for (let dy = -rad; dy <= rad; dy += step) {
      for (let dx = -rad; dx <= rad; dx += step) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const r = regionOf[ny * GRID + nx]!;
        if (r !== NO_REGION && r < 32) mask |= 1 << r;
      }
    }
    if (mask) return mask >>> 0;
  }
  return 0;
}
