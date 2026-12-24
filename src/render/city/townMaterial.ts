// Buildings pass, round 2 (owner: "I also want the world to be animated, having smoke and other
// stuff happen in the buildings"): the town's material. Models with moving parts or lit windows
// carry `mv` and `mw` per vertex (src/render/props.ts) and `life` per building (is somebody
// working there, does somebody live there). The vertex shader slides flags, cloth and flames on
// the breeze and working parts on the game's clock; the fragment shader lights windows at night,
// one by one. No extra draws and nothing per frame on the CPU. Shadows move the same way. Render-only.

import * as THREE from 'three';
import { crested } from '../crest.ts';
import { CLOTH_GLSL, FLAG_GLSL, WAVE_GLSL } from './moving.ts';
import { openSky, snowy } from './roofSnow.ts';
import { cutting } from './wallCut.ts';
import { wearing } from './wearing.ts';
import { windUniforms } from './wind.ts';

const uniforms = {
  ...windUniforms,
  /** Seconds of game time (stands still while paused, runs faster at speed). */
  uWorkTime: { value: 0 },
  /** How bright a lit window is (0 by day), and the share of windows lit. */
  uPaneLight: { value: 0 },
  uPaneShare: { value: 0 },
};

/** Share of a town's windows lit at an hour: most after dusk, then to bed (9a): hardly one through the night, some before dawn. */
export function paneShare(hour: number): number {
  if (hour >= 12) return hour < 21.5 ? 0.85 : 0.03 + 0.82 * Math.max(0, (23.5 - hour) / 2);
  return hour < 4.5 ? 0.03 : Math.min(0.55, 0.03 + (hour - 4.5) * 0.4);
}

/** Once a frame: the working parts' clock, the light of day (0 to 1) and the hour. */
export function tickTown(workTime: number, daylight: number, hour: number): void {
  uniforms.uWorkTime.value = workTime;
  uniforms.uPaneLight.value = Math.min(1, Math.max(0, (0.62 - daylight) / 0.3));
  uniforms.uPaneShare.value = paneShare(hour);
}

const plain = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

/** Makes a material move the parts of a model with `mv`/`mw` (needs `life`, three numbers per instance: working, lived in, how far its sails have turned). */
function moves<M extends THREE.Material>(mat: M, key: string): M {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 mv;
        attribute vec2 mw;
        #ifdef USE_INSTANCING
          attribute vec3 life;
        #endif
        uniform float uWind;
        uniform float uWindAmp;
        uniform vec3 uCloth;
        uniform float uWorkTime;
        uniform float uPaneLight;
        uniform float uPaneShare;
        varying float vPane;
        ${WAVE_GLSL}
        ${CLOTH_GLSL}
        ${FLAG_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 at_ = instanceMatrix[3].xz;
          vec3 life_ = life;
        #else
          vec2 at_ = vec2(0.0);
          vec3 life_ = vec3(1.0, 1.0, 0.0);
        #endif
        bool work_ = mw.x < 0.0;
        float here_ = at_.x * 0.23 + at_.y * 0.19;
        float beat_ = (work_ ? uWorkTime : uWind) * abs(mw.x) + mv.w + here_;
        // 9b: a mill's sails: mv.xy is the arm from the hub, life.z how far they've turned.
        if (mw.y < 0.0) transformed.xy += mv.xy * (cos(life_.z) - 1.0) + vec2(-mv.y, mv.x) * sin(life_.z);
        else if (mw.y > 2.5) {
          // 11: a flag (props.ts MW_FLAG): still on Low, as everything the wind moves.
          float s_ = length(mv.xyz);
          if (s_ > 0.0) {
            vec3 out_ = mv.xyz / s_;
            vec3 o_ = flagAt(s_, abs(mv.w), transformed.y, uCloth.x + here_, uCloth.y) * min(uWindAmp, 1.0);
            transformed += vec3(out_.z, 0.0, -out_.x) * sign(mv.w) * o_.x + vec3(0.0, o_.y, 0.0) + out_ * o_.z;
          }
        } else if (mw.y > 1.5) transformed += mv.xyz * clothSwing(uCloth.z * mw.x + mv.w + here_, uCloth.y) * min(uWindAmp, 1.0);
        else transformed += mv.xyz * townWave(beat_, work_) * (work_ ? life_.x : uWindAmp);
        vPane = mw.y > 0.0 && mw.y < 1.5 && fract(mw.y * 7.31 + fract(at_.x * 0.137 + at_.y * 0.071)) < max(uPaneShare, life_.y - 1.0) ? uPaneLight * min(life_.y, 1.0) : 0.0; // life 2 (9a): everyone awake in there, every window lit`);
  };
  mat.customProgramCacheKey = () => `town${key}`;
  return mat;
}

/** The moving material, with its windows lit at night. */
function moving(): THREE.MeshLambertMaterial {
  const mat = moves(plain(), 'Moving');
  const move = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, gl) => {
    move.call(mat, sh, gl);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPane;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(1.0, 0.5, 0.16) * vPane * 1.15;');
  };
  return mat;
}

/** The moving parts' shadows, moved the same way (the same `life`, so they keep step). */
export const movingShadow = (): THREE.MeshDepthMaterial => moves(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'MovingShadow');

export interface TownMaterials {
  /** The material a model's geometry needs. */
  of(g: THREE.BufferGeometry): THREE.MeshLambertMaterial;
}

export function createTownMaterials(): TownMaterials {
  const still = snowy(crested(plain()));
  const live = snowy(crested(moving()));
  const cut = snowy(crested(cutting(plain(), 'Wall')));
  // 7p: the same three for models that show their condition.
  const worn = { live: snowy(crested(wearing(moving(), 'Moving'))), cut: snowy(crested(wearing(cutting(plain(), 'Wall'), 'Wall'))), still: snowy(crested(wearing(plain(), 'Plain'))) };
  return {
    of: (g) => {
      openSky(g); // 9h
      const k = g.getAttribute('mv') ? 'live' : g.getAttribute('cut') ? 'cut' : 'still';
      return (g.getAttribute('wr') ? worn : { live, cut, still })[k];
    },
  };
}

/** Gives a model's geometry room for `cap` buildings' `life` (working 0, lived in 1, sails at rest to start). Null for a still model. */
export function addLife(g: THREE.BufferGeometry, cap: number): THREE.InstancedBufferAttribute | null {
  if (!g.getAttribute('mv')) return null;
  const life = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  for (let i = 0; i < cap; i++) life.setY(i, 1);
  life.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('life', life);
  return life;
}
