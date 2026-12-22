// Buildings pass, round 2: what rises out of the buildings: chimney smoke, fire and sparks. Every
// source is a handful of camera-facing puffs in one instanced mesh, so a whole town of them is one
// draw call; the vertex shader works out each puff's place from the time alone (the path is
// `puffAt` in moving.ts, which the clip check walks too, so smoke never goes through a roof).
// The CPU only writes how strongly a source burns, and only when that changes. Render-only.

import * as THREE from 'three';
import { FX_LIFE, type Fx, PUFF_GLSL } from './moving.ts';
import { windUniforms } from './wind.ts';

export interface Source {
  k: Fx['k'];
  x: number;
  y: number;
  z: number;
  size: number;
  dark: boolean;
  /** 0 to 1: how strongly it should burn now (it eases there); smoke goes to WINTER_SMOKE in the cold. */
  want: number;
}

export interface BuildingFx {
  /** Replaces every source (on a layout change). A source that was already burning at the same spot keeps burning. */
  setSources(list: Source[]): void;
  /** Puffs per source, by kind (the quality setting). */
  setPuffs(n: number): void;
  /** Once a frame: ease the sources toward `want`, and the light of day on the smoke. */
  update(dt: number, daylight: number): void;
  mesh: THREE.Mesh;
}

const KIND = { smoke: 0, fire: 1, sparks: 2 } as const;
/** Seconds for a source to come up or die down. */
const EASE = 2.2;

const NIGHT = new THREE.Color(0.035, 0.045, 0.07);
const DAY = new THREE.Color(0.62, 0.61, 0.6);

/** How many puffs a source of this kind gets when a chimney gets `n`. */
export const puffsOf = (k: Fx['k'], n: number): number => (k === 'smoke' ? n : k === 'fire' ? Math.max(3, n - 2) : n);

/** `big` (7r): a house on fire, not a hearth: tongues of flame and black smoke, half as many puffs again. */
export function createBuildingFx(scene: THREE.Scene, puffs = 7, big = false): BuildingFx {
  const countOf = (k: Fx['k']): number => Math.ceil(puffsOf(k, puffs) * (big ? 1.5 : 1));
  const uniforms: Record<string, THREE.IUniform> = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uWind: windUniforms.uWind,
    uSmoke: { value: DAY.clone() },
  };
  const mat = new THREE.ShaderMaterial({
    defines: big ? { BIG: 1 } : {},
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 src;   // where it rises from, and its size
      attribute vec4 puff;  // kind, place in the row (0 to 1), its own number, dark
      attribute float on;
      uniform float uWind;
      varying vec2 vQ;
      varying vec4 vPuff;
      varying float vA;
      varying float vAge;
      #include <fog_pars_vertex>
      ${PUFF_GLSL}
      void main() {
        float life = puff.x < 0.5 ? ${FX_LIFE.smoke.toFixed(2)} : puff.x < 1.5 ? ${FX_LIFE.fire.toFixed(2)} : ${FX_LIFE.sparks.toFixed(2)};
        // Sparks fly in bursts (a hammer's blow); smoke and fire come evenly.
        float age = fract(uWind / life + puff.y * (puff.x > 1.5 ? 0.22 : 1.0) + src.x * 0.37 + src.z * 0.53);
        float a;
        vec4 p = puffAt(puff.x, age, puff.z, src.w, a);
        vA = a * on;
        vAge = age;
        vPuff = puff;
        vQ = position.xy * 2.0;
        vec4 mvPosition = viewMatrix * vec4(src.xyz + p.xyz, 1.0);
        float turn = puff.z * 6.28 + age * (puff.z - 0.5) * 2.0;
        vec2 q = puff.x < 0.5 ? mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy : position.xy;
        #ifdef BIG
        if (puff.x > 0.5 && puff.x < 1.5) {
          // A tongue: narrow and tall, licking to and fro.
          float lick = sin(uWind * 7.0 + puff.z * 40.0);
          q = vec2(position.x * (1.0 + 0.2 * lick) + position.y * 0.3 * lick, position.y * 2.1 + 0.4);
        }
        #endif
        // A source that is out draws nothing (its corners fall together).
        mvPosition.xy += q * 2.0 * p.w * billow(on) * step(0.004, vA);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSmoke;
      varying vec2 vQ;
      varying vec4 vPuff;
      varying float vA;
      varying float vAge;
      #include <fog_pars_fragment>
      void main() {
        float d = length(vQ);
        // A lumpy edge, so a puff isn't a disc.
        float w = atan(vQ.y, vQ.x);
        d *= 1.0 + 0.09 * sin(w * 3.0 + vPuff.z * 20.0) + 0.06 * sin(w * 5.0 + vPuff.z * 41.0);
        vec3 col;
        float a;
        float cover;
        float darkest = 0.36;
        if (vPuff.x < 0.5) {
          #ifdef BIG
          a = min(0.9, smoothstep(1.0, 0.3, d) * vA * 1.7);
          #else
          a = min(0.94, smoothstep(1.0, 0.35, d) * vA * 0.78);
          #endif
          #ifdef BIG
          darkest = 0.1;
          #endif
          col = uSmoke * mix(1.0, darkest, vPuff.w * (1.0 - 0.5 * vAge)) * (0.86 + 0.2 * vPuff.z);
          cover = 1.0;
        } else {
          a = smoothstep(1.0, 0.2, d) * vA;
          col = vPuff.x < 1.5 ? mix(vec3(2.2, 1.05, 0.28), vec3(1.5, 0.22, 0.04), vAge) : vec3(3.2, 1.7, 0.55);
          cover = 0.15; // light adds up more than it hides
          #ifdef BIG
          if (vPuff.x < 1.5) {
            // A teardrop, yellow in its heart and red at its edge and tip.
            float e = length(vec2(vQ.x * (1.25 + 0.75 * vQ.y), vQ.y));
            a = smoothstep(1.0, 0.55, e) * min(1.0, vA * 1.6);
            float hot = (1.0 - e) * (1.15 - vAge);
            col = mix(mix(vec3(0.75, 0.07, 0.01), vec3(1.5, 0.36, 0.03), smoothstep(0.0, 0.3, hot)), vec3(2.1, 1.15, 0.22), smoothstep(0.35, 0.85, hot));
            cover = 0.85;
          }
          #endif
        }
        if (a < 0.004) discard;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a * cover);
      }
    `,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    fog: true,
  });
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(quad.getIndex());
  geo.setAttribute('position', quad.getAttribute('position'));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  mesh.name = 'buildingFx';
  scene.add(mesh);

  let cap = 0;
  let list: Source[] = [];
  let level = new Float32Array(0);
  let src!: THREE.InstancedBufferAttribute;
  let puff!: THREE.InstancedBufferAttribute;
  let on!: THREE.InstancedBufferAttribute;

  const fill = (): void => {
    let need = 0;
    for (const s of list) need += countOf(s.k);
    if (need > cap || !cap) {
      cap = Math.max(256, need, cap * 2);
      geo.dispose(); // the old buffers go with it
      src = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      puff = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      on = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      geo.setAttribute('src', src);
      geo.setAttribute('puff', puff);
      geo.setAttribute('on', on);
    }
    let i = 0;
    for (const [k, s] of list.entries()) {
      const n = countOf(s.k);
      for (let j = 0; j < n; j++, i++) {
        src.setXYZW(i, s.x, s.y, s.z, s.size);
        puff.setXYZW(i, KIND[s.k], j / n, (j * 0.618034 + k * 0.377) % 1, s.dark ? 1 : 0);
        on.setX(i, level[k]!);
      }
    }
    geo.instanceCount = i;
    mesh.visible = i > 0;
    src.needsUpdate = puff.needsUpdate = on.needsUpdate = true;
  };
  fill();

  return {
    mesh,
    setSources(next) {
      const key = (s: Source): string => `${s.k}${s.x.toFixed(1)},${s.z.toFixed(1)}`;
      const was = new Map(list.map((s, i) => [key(s), level[i]!]));
      const first = !list.length;
      list = next;
      level = Float32Array.from(next, (s) => was.get(key(s)) ?? (first ? s.want : 0));
      fill();
    },
    setPuffs(n) {
      if (n === puffs) return;
      puffs = n;
      fill();
    },
    update(dt, daylight) {
      (uniforms.uSmoke!.value as THREE.Color).copy(NIGHT).lerp(DAY, daylight);
      let i = 0;
      let changed = false;
      for (const [k, s] of list.entries()) {
        const n = countOf(s.k);
        const v = level[k]!;
        if (v !== s.want) {
          const to = v < s.want ? Math.min(s.want, v + dt / EASE) : Math.max(s.want, v - dt / EASE);
          level[k] = to;
          for (let j = 0; j < n; j++) on.setX(i + j, to);
          changed = true;
        }
        i += n;
      }
      if (changed) on.needsUpdate = true;
    },
  };
}

/**
 * How hard a hearth smokes: all through winter, otherwise at breakfast and supper, each house a
 * little before or after its neighbour (`own`, 0 to 1), and a low fire all day in one house of three.
 */
export function hearth(hour: number, winter: boolean, own: number): number {
  const h = hour - (own - 0.5) * 1.6;
  const meal = (h > 5.5 && h < 8.5) || (h > 16.5 && h < 21);
  if (meal) return 1;
  if (winter) return 0.8;
  return own * 3 < 1 && hour > 5 && hour < 22 ? 0.55 : 0;
}
