// 9h: what falls and strikes: rain, snow and lightning. Drawing only: reads `strikes` and the sky
// (`skyAt` in src/sim/weather.ts), so the weather switch hides it all and changes nothing in the sim.
// Rain is one LineSegments and snow one Points, moved in the vertex shader: each drop has a place in a
// box that wraps round the view, so nothing is uploaded a frame. The box grows as the camera pulls out.

import * as THREE from 'three';
import type { SimState } from '../sim/types.ts';
import type { Sky } from '../sim/weather.ts';
import { terrainHeight } from './city/terrain.ts';

const MOST = 2600;
/** How long a bolt shows (s) and how high it comes from (m). */
const BOLT = { shows: 0.4, high: 130 };

export interface WeatherView {
  /** The view's place: the eye, what it looks at, and how far out (0 in first person). `hidden`: under a roof. */
  update(state: SimState, sky: Sky, time: number, dt: number, daylight: number, eye: THREE.Vector3, target: THREE.Vector3, dist: number, on: boolean, hidden: boolean): void;
  /** Share of the drops drawn (by graphics quality). */
  setShare(k: number): void;
  /** How bright a flash lights the land now, 0 to 1. */
  flash: number;
}

const PLACE = /* glsl */ `
  uniform vec3 uAt;
  uniform vec3 uBox;
  uniform vec3 uDrift;
  uniform float uTime;
  vec3 placed(vec3 seed, float pace) {
    vec3 p = seed * uBox + uDrift * uTime * pace;
    return mod(p - uAt + uBox * 0.5, uBox) - uBox * 0.5 + uAt;
  }
`;
const FRAG_END = /* glsl */ `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`;

export function createWeatherView(scene: THREE.Scene, calm = false): WeatherView {
  // Fixed places: a plain low-discrepancy series, so the drops spread evenly.
  const place = (i: number, a: number): number => ((i + 1) * a) % 1;
  const uniforms = {
    uAt: { value: new THREE.Vector3() },
    uBox: { value: new THREE.Vector3(24, 18, 24) },
    uDrift: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uStreak: { value: new THREE.Vector3() },
    uColor: { value: new THREE.Color() },
    uAlpha: { value: 0 },
    uSize: { value: 1 },
  };
  const rainGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(MOST * 6);
    const end = new Float32Array(MOST * 4);
    for (let i = 0; i < MOST; i++) {
      const p = [place(i, 0.8191725134), place(i, 0.6710436067), place(i, 0.5497004779)];
      const pace = 0.85 + 0.3 * place(i, 0.618034);
      for (let k = 0; k < 2; k++) {
        pos.set(p, i * 6 + k * 3);
        end.set([k, pace], i * 4 + k * 2);
      }
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(end, 2));
  }
  const rain = new THREE.LineSegments(rainGeo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `${PLACE}
      attribute vec2 aEnd;
      uniform vec3 uStreak;
      varying float vK;
      void main() {
        vec3 p = placed(position, aEnd.y) + uStreak * aEnd.x;
        vK = aEnd.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uAlpha;
      varying float vK;
      void main() {
        gl_FragColor = vec4(uColor, uAlpha * (1.0 - 0.7 * vK));
        ${FRAG_END}
      }`,
  }));
  const snowGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(MOST * 3);
    for (let i = 0; i < MOST; i++) pos.set([place(i, 0.8191725134), place(i, 0.6710436067), place(i, 0.5497004779)], i * 3);
    snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  }
  const snow = new THREE.Points(snowGeo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `${PLACE}
      uniform float uSize;
      void main() {
        float own = fract(position.x * 57.0 + position.z * 31.0);
        vec3 p = placed(position, 0.75 + 0.5 * own);
        p.xz += vec2(sin(uTime * 1.3 + own * 40.0), cos(uTime * 1.1 + own * 23.0)) * 0.012 * uBox.x;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uSize * (0.7 + 0.6 * own) / -mv.z, 1.0, 9.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        if (dot(c, c) > 0.25) discard;
        gl_FragColor = vec4(uColor, uAlpha);
        ${FRAG_END}
      }`,
  }));
  for (const o of [rain, snow]) {
    o.frustumCulled = false;
    o.visible = false;
    o.renderOrder = 5;
    scene.add(o);
  }

  // One bolt at a time is enough: a jagged ribbon in two crossed planes, with two branches.
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xeaf0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const bolt = new THREE.Mesh(new THREE.BufferGeometry(), boltMat);
  bolt.frustumCulled = false;
  bolt.visible = false;
  scene.add(bolt);
  let age = Infinity;
  let last = -1;

  const strikeAt = (id: number, x: number, z: number, wide: number): void => {
    const y0 = terrainHeight(x, z);
    let n = id * 7919;
    const dice = (): number => ((n = (Math.imul(n, 48271) + 11) >>> 0) % 10007) / 10007 - 0.5;
    const v: number[] = [];
    const ribbon = (path: readonly THREE.Vector3[], w0: number, w1: number): void => {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!;
        const b = path[i]!;
        const wa = w0 + ((w1 - w0) * (i - 1)) / (path.length - 1);
        const wb = w0 + ((w1 - w0) * i) / (path.length - 1);
        for (const [ox, oz] of [[1, 0], [0, 1]] as const) {
          v.push(a.x - ox * wa, a.y, a.z - oz * wa, a.x + ox * wa, a.y, a.z + oz * wa, b.x + ox * wb, b.y, b.z + oz * wb);
          v.push(a.x - ox * wa, a.y, a.z - oz * wa, b.x + ox * wb, b.y, b.z + oz * wb, b.x - ox * wb, b.y, b.z - oz * wb);
        }
      }
    };
    const main: THREE.Vector3[] = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const loose = (1 - k) * 16 + 1.2;
      main.push(new THREE.Vector3(x + (i === steps ? 0 : dice() * loose), y0 + BOLT.high * (1 - k), z + (i === steps ? 0 : dice() * loose)));
    }
    ribbon(main, wide * 1.3, wide * 0.5);
    for (const at of [5, 9]) {
      const p = main[at]!;
      const [sx, sz] = [dice() * 14, dice() * 14];
      const arm = [p];
      for (let i = 1; i <= 5; i++) arm.push(new THREE.Vector3(p.x + sx * i * 0.5 + dice() * 4, p.y - i * 6, p.z + sz * i * 0.5 + dice() * 4));
      ribbon(arm, wide * 0.6, wide * 0.15);
    }
    bolt.geometry.dispose();
    bolt.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    age = 0;
  };

  let share = 1;
  const DAY = new THREE.Color(0xc6d2dc);
  const NIGHT = new THREE.Color(0x5b6b8a);
  const FLAKE = new THREE.Color(0xffffff);
  const FLAKE_NIGHT = new THREE.Color(0x8f9dba);
  const view: WeatherView = {
    flash: 0,
    setShare(k) {
      share = k;
    },
    update(state, sky, time, dt, daylight, eye, target, dist, on, hidden) {
      const wet = on && !hidden && sky.rain > 0.01;
      const white = on && !hidden && sky.snow > 0.01;
      rain.visible = wet;
      snow.visible = white;
      if (wet || white) {
        // In first person the box is round the eye; from above it fills the air between the eye and the ground.
        const size = dist > 0 ? Math.min(320, Math.max(24, dist * 1.35)) : 15;
        uniforms.uBox.value.set(size, size * 0.8, size);
        if (dist > 0) uniforms.uAt.value.copy(eye).lerp(target, 0.6);
        else uniforms.uAt.value.copy(eye);
        const k = Math.max(1, size / 24);
        uniforms.uTime.value = time;
        if (wet) {
          uniforms.uDrift.value.set(3.2 * sky.rain, -13, 1.6 * sky.rain).multiplyScalar(Math.sqrt(k));
          uniforms.uStreak.value.copy(uniforms.uDrift.value).multiplyScalar(-0.05 * Math.sqrt(k));
          uniforms.uColor.value.copy(NIGHT).lerp(DAY, daylight);
          uniforms.uAlpha.value = 0.2 + 0.18 * sky.rain;
          rainGeo.setDrawRange(0, 2 * Math.round(MOST * share * sky.rain));
        } else {
          uniforms.uDrift.value.set(0.5 + 3.5 * sky.snow, -1.5 - sky.snow * 1.5, 1 + sky.snow).multiplyScalar(Math.sqrt(k));
          uniforms.uColor.value.copy(FLAKE_NIGHT).lerp(FLAKE, daylight);
          uniforms.uAlpha.value = 0.9;
          uniforms.uSize.value = 26 * k;
          snowGeo.setDrawRange(0, Math.round(MOST * share * sky.snow));
        }
      }
      // Lightning: a bolt for each new strike. One from before the page opened isn't shown.
      const s = state.strikes[state.strikes.length - 1];
      if (s && s.id !== last) {
        last = s.id;
        if (on) strikeAt(s.id, s.x, s.z, Math.min(1.1, Math.max(0.16, dist * 0.005)));
      }
      age += dt;
      const lit = on ? Math.max(0, 1 - age / BOLT.shows) : 0;
      bolt.visible = lit > 0 && !hidden;
      boltMat.opacity = Math.min(1, lit * 1.6);
      // One soft flash a strike, never a flicker; much fainter for whoever asked their system for less motion.
      view.flash = lit * lit * (calm ? 0.2 : 1);
    },
  };
  return view;
}
