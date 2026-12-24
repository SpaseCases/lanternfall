// Round 3: a light breeze for leaves and grass, done in the vertex shader (no CPU cost). Each
// instance sways on its own phase (from where it stands); the sway grows with height above
// the part's base, so trunks and roots stay put. Render-only; shadows don't sway (the few
// centimetres don't show).

import type * as THREE from 'three';

const uWind = { value: 0 };
/** 1 = the breeze, 0 = still (round 4: the Low quality setting). */
const uWindAmp = { value: 1 };
/**
 * 11: how the wind takes cloth: the flags' clock, how hard it blows now (0 a calm day, 1 a storm), and
 * the hung cloth's clock. The clocks run faster in a harder wind; they add up what has passed rather
 * than multiplying the time, so nothing jumps when the weather turns.
 */
const uCloth = { value: [0, 0, 0] as [number, number, number] };
/** The breeze's own uniforms, for other shaders that move with it (townMaterial.ts, buildingFx.ts, bannerView.ts, crowd.ts). */
export const windUniforms = { uWind, uWindAmp, uCloth };

/** How hard it blows under a sky, 0 to 1. */
export const windOf = (sky: { cloud: number; rain: number; snow: number }): number => Math.max(0.22 * sky.cloud, sky.rain, sky.snow);
/** Seconds the wind takes to come most of the way to what the sky asks for. */
const EASE = 1.6;
let asked = 0;
let steady = 0;
let last = NaN;
/** The wind to come round to (`windOf`). */
export const setBreeze = (k: number): void => void (asked = k);

export function setWindStrength(k: number): void {
  uWindAmp.value = k;
}

/** Call once a frame with seconds (render time, never the sim's clock). */
export function tickWind(seconds: number): void {
  uWind.value = seconds;
  const dt = Number.isNaN(last) ? 0 : Math.min(0.1, Math.max(0, seconds - last));
  steady = Number.isNaN(last) ? asked : steady + (asked - steady) * (1 - Math.exp(-dt / EASE));
  last = seconds;
  // A wind comes in gusts, longer and shorter ones.
  const blows = steady * (1 + 0.16 * Math.sin(seconds * 0.83) + 0.12 * Math.sin(seconds * 0.31 + 1));
  const c = uCloth.value;
  c[0] += dt * (2.4 + 7 * blows);
  c[1] = blows;
  c[2] += dt * (1 + 1.9 * blows);
}

/** 11a: looking toward the sun, leaves light up from behind, yellower than their own green. */
const BACKLIT = `
#if NUM_DIR_LIGHTS > 0
  {
    float through = pow(max(0.0, -dot(geometryViewDir, directionalLights[0].direction)), 4.0);
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.08, 1.1, 0.7) * directionalLights[0].color * through * 0.15;
  }
#endif`;

/**
 * Make a material sway: `amp` metres of sideways drift per metre of height. `lift` (leaves only):
 * how much more of the sky's light it takes in shade, for the light
 * that comes through leaves; more again on the undersides, which else go black in the pixel look.
 */
export function sway<M extends THREE.Material>(mat: M, amp: number, lift = 1): M {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = uWind;
    shader.uniforms.uWindAmp = uWindAmp;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;\nuniform float uWindAmp;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.0);
        #endif
        float ph = uWind * 1.1 + ip.x * 0.23 + ip.z * 0.19;
        float k = uWindAmp * max(transformed.y, 0.0) * ${amp.toFixed(4)} * (0.75 + 0.25 * sin(uWind * 0.37 + ip.x * 0.05));
        transformed.x += sin(ph) * k;
        transformed.z += cos(ph * 0.83) * k * 0.6;`,
      );
    if (lift !== 1) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `irradiance *= ${lift.toFixed(3)} * (1.0 + 1.1 * max(0.0, -dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));\n#include <lights_fragment_end>${BACKLIT}`);
  };
  mat.customProgramCacheKey = () => `sway${amp}/${lift}`;
  return mat;
}
