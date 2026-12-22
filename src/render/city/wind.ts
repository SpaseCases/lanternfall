// Round 3: a light breeze for leaves and grass, done in the vertex shader (no CPU cost). Each
// instance sways on its own phase (from where it stands); the sway grows with height above
// the part's base, so trunks and roots stay put. Render-only; shadows don't sway (the few
// centimetres don't show).

import type * as THREE from 'three';

const uWind = { value: 0 };
/** 1 = the breeze, 0 = still (round 4: the Low quality setting). */
const uWindAmp = { value: 1 };
/** The breeze's own uniforms, for other shaders that move with it (townMaterial.ts, buildingFx.ts). */
export const windUniforms = { uWind, uWindAmp };

export function setWindStrength(k: number): void {
  uWindAmp.value = k;
}

/** Call once a frame with seconds (render time, never the sim's clock). */
export function tickWind(seconds: number): void {
  uWind.value = seconds;
}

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
    if (lift !== 1) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `irradiance *= ${lift.toFixed(3)} * (1.0 + 1.1 * max(0.0, -dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));\n#include <lights_fragment_end>`);
  };
  mat.customProgramCacheKey = () => `sway${amp}/${lift}`;
  return mat;
}
