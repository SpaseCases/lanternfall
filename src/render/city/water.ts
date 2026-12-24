// 6d: the river's water (owner's pick: flowing, foam at the fords). Nature look, stage 5: a ribbon
// per river and creek, laid along the smooth courses of `shores.ts`. Every point knows how far it
// lies along its stream and across it, so ripples run with the current round every bend, broken
// water lies only on fords and steep drops, and the shore is the smooth line the land is cut to.
// Shaded in one go: clear and pale over the shallows, dark where it is deep, the sky lying on it at
// a low angle, a sun glint, a thin broken line of foam at the edge, and ice along the banks in
// winter. A creek's ribbon fades into the river it joins. Render-only; time is the frame clock.

import * as THREE from 'three';
import { GRID, TILE } from '../../sim/config.ts';
import { landSurface, WATER_DEPTH } from '../../sim/land.ts';
import { EXIT_RUN } from '../../sim/shores.ts';
import { veil } from '../veil.ts';

export interface Water {
  mesh: THREE.Mesh | null;
  /** Seconds (render clock), the sky's horizon colour, daylight 0..1, the sun's direction, and 1 in winter (ice). */
  update(time: number, sky: THREE.Color, daylight: number, sunDir: THREE.Vector3, winter: number): void;
}

const uniforms = {
  time: { value: 0 },
  sky: { value: new THREE.Color(0xbfc8cb) },
  light: { value: 1 },
  winter: { value: 0 },
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
  deep: { value: new THREE.Color(0x16303a) },
  shallow: { value: new THREE.Color(0x4c6a5c) },
  foamCol: { value: new THREE.Color(0xdfe6e2) },
  iceCol: { value: new THREE.Color(0xb9c9d1) },
};

const material = (): THREE.ShaderMaterial =>
  veil(
    new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]) as Record<string, THREE.IUniform>,
      vertexShader: /* glsl */ `
        attribute vec4 lie;
        attribute vec4 run;
        attribute vec2 flow;
        varying vec3 vW;
        varying vec4 vLie;
        varying vec4 vRun;
        varying vec2 vFlow;
        #include <fog_pars_vertex>
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vLie = lie;
          vRun = run;
          vFlow = flow;
          vec4 mvPosition = viewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float time;
        uniform vec3 sky;
        uniform float light;
        uniform float winter;
        uniform vec3 sunDir;
        uniform vec3 deep;
        uniform vec3 shallow;
        uniform vec3 foamCol;
        uniform vec3 iceCol;
        varying vec3 vW;
        varying vec4 vLie; // metres along, metres across, half the width, metres to the shore of the river it joins
        varying vec4 vRun; // ford, broken water on a steep drop, 1 on a river (2 past the valley's edge), -1 on a pond, depth (m)
        varying vec2 vFlow;
        #include <fog_pars_fragment>
        // Hash without sin (no precision bands at large coordinates; Dave Hoskins' hash12).
        float h21(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        // Value noise and its slope in one go: -1..1, d/dx, d/dy.
        vec3 wave(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          vec2 du = 6.0 * f * (1.0 - f);
          float a = h21(i), b = h21(i + vec2(1.0, 0.0)), c = h21(i + vec2(0.0, 1.0)), d = h21(i + vec2(1.0, 1.0));
          float k = a - b - c + d;
          return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y - 0.5, du * (vec2(b - a, c - a) + k * u.yx)) * 2.0;
        }
        void main() {
          // A river's run past the valley's edge is a strip of its own (vRun.z 2), only shown out there.
          if (vRun.z > 1.5 && vW.x > 0.0 && vW.z > 0.0 && vW.x < ${(GRID * TILE).toFixed(1)} && vW.z < ${(GRID * TILE).toFixed(1)}) discard;
          float along = vLie.x, across = vLie.y, river = min(abs(vRun.z), 1.0);
          float d = abs(across) - vLie.z; // metres to the shore, negative in the water
          // 9d: a pond (vRun.z -1) has no current: small ripples that hardly wander, laid over the ground.
          float still = step(vRun.z, -0.5);
          along = mix(along, vW.x, still);
          across = mix(across, vW.z, still);
          float ford = vRun.x, rush = vRun.y;
          float broken = clamp(ford * 0.55 + rush, 0.0, 1.0);
          vec2 dir = normalize(vFlow + vec2(1e-5, 0.0));
          vec2 side = vec2(-dir.y, dir.x);
          // What one pixel covers (m): ripples finer than that fade out instead of sparkling.
          float px = max(length(fwidth(vW.xz)), 0.001);
          float fine = 1.0 - smoothstep(0.12, 0.5, px);
          float mid = 1.0 - smoothstep(0.4, 1.6, px);
          // Three sizes of ripple, long along the current, each carried down at its own pace.
          float pace = mix(0.55, 1.0, river) * (1.0 + broken * 0.6) * mix(1.0, 0.14, still);
          vec3 w1 = wave(vec2((along - time * 0.9 * pace) * 0.42, across * 0.6 + sin(along * 0.17) * 0.35));
          vec3 w2 = wave(vec2((along - time * 1.25 * pace) * 1.35 + 19.0, across * 1.7));
          vec3 w3 = wave(vec2((along - time * 1.7 * pace) * 3.2 + 7.0, across * 4.0 + 31.0));
          float amp = mix(0.55, 1.0, river) * (1.0 + broken * 1.8) * mix(1.0, 0.45, still);
          // The surface's lean along and across the stream.
          vec2 lean = (w1.yz * vec2(0.42, 0.6) * 0.05 + w2.yz * vec2(1.35, 1.7) * 0.03 * mid + w3.yz * vec2(3.2, 4.0) * 0.013 * fine) * amp;
          float r = w1.x * 0.5 + w2.x * 0.32 * mid + w3.x * 0.18 * fine;

          // The bed shows through the shallows; the deep is dark.
          // Over a ford the water is thin: the pale gravel shows, so the crossing reads from above.
          float wade = smoothstep(0.15, 0.95, ford + (wave(vW.xz * 0.16 + 3.0).x * 0.34 + wave(vW.xz * 0.5).x * 0.14) * smoothstep(0.02, 0.2, ford));
          float dp = clamp(vRun.w, 0.0, 1.2) * (1.0 - 0.62 * wade);
          float murk = 1.0 - exp(-dp * 3.4);
          vec3 col = mix(mix(shallow, vec3(0.42, 0.43, 0.32), wade * 0.6), deep, smoothstep(0.1, 0.62, dp + w1.x * 0.05));
          vec2 g = lean.x * dir + lean.y * side;
          vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
          vec3 toEye = normalize(cameraPosition - vW);
          float fres = 0.03 + 0.97 * pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 4.0);
          vec3 refl = reflect(-toEye, n);
          vec3 above = mix(sky, sky * vec3(0.42, 0.58, 0.78), clamp(refl.y * 1.3, 0.0, 1.0));
          col = mix(col, above, clamp(fres * 0.72 + 0.1 * murk + r * 0.09, 0.0, 0.85));
          col += vec3(1.0, 0.93, 0.8) * pow(max(dot(refl, normalize(sunDir)), 0.0), 90.0) * 0.5 * light * (0.4 + 0.6 * mid);
          float a = clamp(mix(0.14, 0.97, murk) + fres * 0.35, 0.0, 0.97);

          // Broken water: white crests torn off the ripples over a ford's gravel or down a drop.
          // Over a ford they stand across the current in short arcs, hardly moving, while the water runs through them.
          vec3 r1 = wave(vec2((along - time * 0.22) * 1.05 + w1.x * 0.5, across * 0.42 + 11.0));
          vec3 r2 = wave(vec2((along - time * 0.5) * 2.6, across * 1.1 + 5.0));
          float riffle = r1.x * 0.7 + r2.x * 0.5 * mid + w3.x * 0.3 * fine;
          // Torn by the finer ripples, so from above it is a scatter of flecks and not white blots.
          float white = smoothstep(0.2, 0.75, riffle) * smoothstep(0.1, 0.5, ford) * smoothstep(-0.4, 0.25, w2.x * 0.7 * mid + w3.x * 0.6 * fine) * 0.72;
          // Down a mountainside it falls from step to step: a white lip and foam below it, dark water till the next.
          float torn = w2.x * 0.6 * mid + w3.x * 0.4 * fine;
          vec3 w4 = wave(vec2(along * 0.3 + 3.0, across * 0.55 + 8.0));
          float fall = fract(along / 6.0 + w4.x * 0.4 + sin(along * 0.31) * 0.3);
          float lip = smoothstep(0.0, 0.06, fall) * (1.0 - smoothstep(0.05, 0.6, fall));
          white = max(white, smoothstep(0.25, 0.95, lip * (0.65 + 0.5 * w1.x) + torn * 0.75 + (rush - 0.6) * 0.3) * smoothstep(0.25, 0.75, rush) * 0.85);
          // The shore: a thin line of foam, torn and slow, thicker under a cut bank.
          float lap = w1.x * 0.12 + 0.05 * sin(time * 0.7 + along * 0.6);
          float edge = smoothstep(-0.3 + lap, -0.08 + lap, d) * smoothstep(0.05, 0.6, wave(vec2((along - time * 0.12) * 0.55, 3.0)).x + w3.x * 0.3 * fine);
          float foam = max(white * 0.85, edge * mix(0.12, 0.26, river) + edge * broken * 0.3);
          col = mix(col, foamCol, foam);
          a = max(a, foam * 0.95);

          // Winter: ice creeping out from the banks, further on a creek, never over fast water.
          if (winter > 0.01) {
            vec3 c1 = wave(vec2(along * 0.16, across * 0.5) + 51.0);
            float shelf = mix(1.2, 0.75, river) + c1.x * mix(0.9, 1.1, river) + wave(vW.xz * 0.11 + 5.0).x * mix(0.5, 1.6, river) + wave(vW.xz * 0.9).x * 0.4;
            float ice = smoothstep(-shelf - 0.1, -shelf + 0.12, d) * winter * (1.0 - smoothstep(0.15, 0.5, broken));
            float cracks = 1.0 - smoothstep(0.0, 0.07, abs(wave(vW.xz * 0.55 + 9.0).x)) * 1.0;
            vec3 sheet = iceCol * (0.94 + c1.x * 0.08 + wave(vW.xz * 2.3).x * 0.05 * fine) - cracks * 0.07 * mid;
            // A paler, wet rim where the ice ends.
            float rim = ice * (1.0 - smoothstep(-shelf + 0.1, -shelf + 0.45, d));
            col = mix(col, sheet + rim * 0.1, ice * 0.92);
            a = max(a, ice * 0.95);
          }
          col *= 0.32 + 0.68 * light;
          // A river ends just past its shore line; a creek fades into the river it joins.
          a *= (1.0 - smoothstep(0.5, 1.4, d)) * smoothstep(-3.2, -0.4, vLie.w);
          if (a < 0.004) discard;
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
      transparent: true,
      // 11a: takes its own strength off the picture's alpha, so `atmosphere.ts` knows what is water.
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      // No depth: the pixel looks' outlines would trace the surface's triangles; the banks still hide it (they're drawn first).
      depthWrite: false,
      fog: true,
    }),
  );

export function createWater(scene: THREE.Scene): Water {
  const surf = landSurface();
  const mat = material();
  Object.assign(mat.uniforms, uniforms);
  let mesh: THREE.Mesh | null = null;
  if (surf) {
    const geo = waterGeometry(surf);
    mesh = new THREE.Mesh(geo, mat);
    // After the opaque world, before the grass (which doesn't write depth).
    mesh.renderOrder = 0;
    scene.add(mesh);
  }
  return {
    mesh,
    update(time, sky, daylight, sunDir, winter) {
      uniforms.time.value = time;
      uniforms.sky.value.copy(sky);
      uniforms.light.value = daylight;
      uniforms.sunDir.value.copy(sunDir);
      uniforms.winter.value = winter;
    },
  };
}

/** One ribbon per stream, on the land's own 2 m corners: rivers first, then the creeks over them. */
export function waterGeometry(surf: NonNullable<ReturnType<typeof landSurface>>): THREE.BufferGeometry {
  const W = GRID + 1;
  const pos: number[] = [];
  const lie: number[] = [];
  const run: number[] = [];
  const flow: number[] = [];
  const idx: number[] = [];
  const { streams, reaches } = surf.shores;
  /** Metres to the nearest shore of the streams already laid, per corner. */
  const laid = new Float32Array(W * W).fill(99);
  const at = new Int32Array(W * W).fill(-1);
  const vert = new Int32Array(W * W).fill(-1);
  reaches.forEach((r, id) => {
    const st = streams[id]!;
    // Where it runs into another stream it ends at that one's middle, or it would lie on its far bank too.
    const over = st.joins ? st.s[st.s.length - 1]! - Math.min(2.5, st.joins * 0.5) : Infinity;
    const dOf = (j: number): number => Math.abs(r.c[j]!) - r.half[j]!;
    for (let j = 0; j < r.k.length; j++) at[r.k[j]!] = j;
    const put = (j: number): number => {
      const k = r.k[j]!;
      if (vert[k]! >= 0) return vert[k]!;
      vert[k] = pos.length / 3;
      pos.push((k % W) * TILE, r.level[j]!, Math.floor(k / W) * TILE);
      lie.push(r.s[j]!, r.c[j]!, r.half[j]!, r.s[j]! > over ? -4 : laid[k]!);
      const rush = Math.min(1, Math.max(0, (r.drop[j]! - 0.05) / 0.2));
      run.push(r.ford[j]!, rush, st.still ? -1 : st.river ? 1 : 0, r.level[j]! - surf.corner[k]!);
      flow.push(r.fx[j]!, r.fz[j]!);
      return vert[k]!;
    };
    for (let j = 0; j < r.k.length; j++) {
      const k = r.k[j]!;
      if (k % W === GRID || k >= GRID * W) continue;
      const b = at[k + 1]!, c = at[k + W]!, d = at[k + W + 1]!;
      if (b < 0 || c < 0 || d < 0) continue;
      if (Math.min(dOf(j), dOf(b), dOf(c), dOf(d)) > 0.6) continue;
      if (Math.max(laid[k]!, laid[k + 1]!, laid[k + W]!, laid[k + W + 1]!) < -3.3) continue;
      const A = put(j), B = put(b), C = put(c), D = put(d);
      idx.push(A, C, D, A, D, B);
    }
    for (let j = 0; j < r.k.length; j++) {
      const k = r.k[j]!;
      laid[k] = Math.min(laid[k]!, dOf(j));
      at[k] = -1;
      vert[k] = -1;
    }
  });
  // Past the valley's edge: a strip of five points across, starting a little inside (the shader hides that part).
  for (const st of streams) {
    if (!st.exit) continue;
    const n = st.x.length;
    const from = n - EXIT_RUN / TILE - 4;
    for (let i = from; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const dx = st.x[b]! - st.x[a]!, dz = st.z[b]! - st.z[a]!, l = Math.hypot(dx, dz) || 1;
      const base = pos.length / 3;
      for (let q = -2; q <= 2; q++) {
        const c = (st.half[i]! + 1.5) * (q / 2);
        const x = st.x[i]! - (dz / l) * c, z = st.z[i]! + (dx / l) * c;
        pos.push(x, st.level[i]!, z);
        // It fades out at its far end, behind the range.
        lie.push(st.s[i]!, c, st.half[i]!, n - 1 - i < 8 ? ((n - 1 - i) / 8) * 3.2 - 3.2 : 99);
        run.push(0, 0, 2, Math.min(WATER_DEPTH + 0.1, Math.max(-0.3, (st.half[i]! - Math.abs(c)) * 0.2)));
        flow.push(dx / l, dz / l);
        if (i > from && q > -2) {
          const p = base + q + 2;
          idx.push(p - 6, p - 5, p - 1, p - 1, p - 5, p);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('lie', new THREE.Float32BufferAttribute(lie, 4));
  geo.setAttribute('run', new THREE.Float32BufferAttribute(run, 4));
  geo.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}
