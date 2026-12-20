// 6d: the river's water (owner's pick: flowing, foam at the fords). One mesh over every water
// tile and one tile of bank round it, at the surface `landSurface` gives each tile (bed + depth);
// the banks rise through it, so the shoreline is wherever the land meets the surface. A small
// shader: ripples carried downstream (two phases blended, so they never stretch), deep and
// shallow colours, a sky tint, foam over the fords and along the banks, see-through where shallow.
// Render-only; time comes from the frame clock.

import * as THREE from 'three';
import { GRID, TILE } from '../../sim/config.ts';
import { currentValley, landSurface } from '../../sim/land.ts';
import { CREEK, FORD, WATER } from '../../sim/landgen.ts';
import { veil } from '../veil.ts';

export interface Water {
  mesh: THREE.Mesh | null;
  /** Seconds (render clock), the sky's horizon colour, daylight 0..1 and the sun's direction. */
  update(time: number, sky: THREE.Color, daylight: number, sunDir: THREE.Vector3): void;
}

const uniforms = {
  time: { value: 0 },
  sky: { value: new THREE.Color(0xbfc8cb) },
  light: { value: 1 },
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
  deep: { value: new THREE.Color(0x173039) },
  shallow: { value: new THREE.Color(0x3a5a52) },
  foamCol: { value: new THREE.Color(0xe8ece6) },
};

const material = (): THREE.ShaderMaterial =>
  veil(
    new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]) as Record<string, THREE.IUniform>,
      vertexShader: /* glsl */ `
        attribute vec2 flow;
        attribute float foam;
        attribute float depth;
        varying vec3 vW;
        varying vec2 vFlow;
        varying float vFoam;
        varying float vDepth;
        #include <fog_pars_vertex>
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vFlow = flow;
          vFoam = foam;
          vDepth = depth;
          vec4 mvPosition = viewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float time;
        uniform vec3 sky;
        uniform float light;
        uniform vec3 sunDir;
        uniform vec3 deep;
        uniform vec3 shallow;
        uniform vec3 foamCol;
        varying vec3 vW;
        varying vec2 vFlow;
        varying float vFoam;
        varying float vDepth;
        #include <fog_pars_fragment>
        // Hash without sin (no precision bands at large coordinates; Dave Hoskins' hash12).
        float h21(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        // Ripples: two octaves stretched across the flow (streaks along the current).
        float ripples(vec2 p, vec2 dir) {
          vec2 side = vec2(-dir.y, dir.x);
          vec2 q = vec2(dot(p, dir) * 0.55, dot(p, side) * 1.0);
          return vnoise(q * 0.9) * 0.65 + vnoise(q * 2.3 + 17.0) * 0.35;
        }
        void main() {
          vec2 dir = length(vFlow) > 0.01 ? normalize(vFlow) : vec2(1.0, 0.0);
          // Two phases half a cycle apart, each sliding with the current, blended so neither stretches.
          float speed = 1.1 + vFoam * 0.9;
          float t0 = fract(time * 0.18);
          float t1 = fract(time * 0.18 + 0.5);
          float w0 = 1.0 - abs(1.0 - 2.0 * t0);
          float r0 = ripples(vW.xz - dir * t0 * speed * 5.5, dir);
          float r1 = ripples(vW.xz - dir * t1 * speed * 5.5 + 31.0, dir);
          float r = mix(r1, r0, w0);
          float d = clamp(vDepth, 0.0, 1.0);
          vec3 col = mix(shallow, deep, smoothstep(0.15, 0.6, d));
          // The sky in it, more where the ripples face up toward the eye (a cheap fresnel).
          vec3 toEye = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(toEye.y, 0.0), 3.0);
          col = mix(col, sky, 0.08 + 0.32 * fres + (r - 0.5) * 0.14);
          // A glint where the sun lines up with the eye's reflection.
          vec3 n = normalize(vec3((r - 0.5) * 0.5 * dir.x, 1.0, (r - 0.5) * 0.5 * dir.y));
          vec3 refl = reflect(-toEye, n);
          col += vec3(1.0, 0.95, 0.85) * pow(max(dot(refl, normalize(sunDir)), 0.0), 60.0) * 0.6 * light;
          // Foam: over the fords and along the banks, broken by the moving ripples.
          // Fine streaks along the current, sliding with it like the ripples.
          vec2 side = vec2(-dir.y, dir.x);
          float s0 = vnoise(vec2(dot(vW.xz - dir * t0 * speed * 5.5, dir) * 1.1, dot(vW.xz, side) * 1.8));
          float s1 = vnoise(vec2(dot(vW.xz - dir * t1 * speed * 5.5, dir) * 1.1 + 9.0, dot(vW.xz, side) * 1.8));
          float streak = mix(s1, s0, w0);
          float fo = smoothstep(0.78 - vFoam * 0.35, 0.92 - vFoam * 0.3, streak * 0.6 + r * 0.4) * smoothstep(0.1, 0.5, vFoam);
          col = mix(col, foamCol, fo * 0.9);
          col *= 0.32 + 0.68 * light;
          float a = mix(0.42, 0.94, smoothstep(0.1, 0.55, d));
          a = max(a, fo * 0.9);
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
      transparent: true,
      // No depth: the pixel looks' outlines would trace the surface's triangles; the banks still hide it (they're drawn first).
      depthWrite: false,
      fog: true,
    }),
  );

export function createWater(scene: THREE.Scene): Water {
  const land = currentValley();
  const surf = landSurface();
  const mat = material();
  Object.assign(mat.uniforms, uniforms);
  let mesh: THREE.Mesh | null = null;
  if (land && surf) {
    const w = GRID;
    // Tiles the water covers: every water tile and two tiles round it; a bank tile takes the highest surface beside it.
    const level = new Float32Array(w * w).fill(NaN);
    const fl = new Float32Array(w * w * 2);
    const fm = new Float32Array(w * w);
    for (let t = 0; t < w * w; t++) {
      if (!(land.flags[t]! & (WATER | CREEK))) continue;
      const x = t % w;
      const y = (t - x) / w;
      let edge = false;
      // 7e: a creek covers one tile round it (its banks rise steeply), a river two.
      const reach = land.flags[t]! & WATER ? 2 : 1;
      // 6d fix: two tiles round (the drawn shore is a smooth curve now, up to a tile off the water tiles).
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= w) continue;
          const o = ny * w + nx;
          if (land.flags[o]! & (WATER | CREEK)) continue;
          if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) edge = true;
          if (!(level[o]! >= surf.water[t]!)) {
            level[o] = surf.water[t]!;
            fl[o * 2] = surf.flow[t * 2]!;
            fl[o * 2 + 1] = surf.flow[t * 2 + 1]!;
          }
          fm[o] = Math.max(fm[o]!, 0.45);
        }
      }
      level[t] = surf.water[t]!;
      fl[t * 2] = surf.flow[t * 2]!;
      fl[t * 2 + 1] = surf.flow[t * 2 + 1]!;
      fm[t] = Math.max(fm[t]!, land.flags[t]! & FORD ? 1 : land.flags[t]! & CREEK ? 0.5 : edge ? 0.35 : 0);
    }
    // Smooth the current's direction over a few tiles: sharp turns between tiles bend the streaks into zig-zags.
    const fl2 = new Float32Array(fl.length);
    for (let pass = 0; pass < 4; pass++) {
      for (let t = 0; t < w * w; t++) {
        if (Number.isNaN(level[t]!)) continue;
        const x = t % w;
        const y = (t - x) / w;
        let sx = 0, sz = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= w) continue;
            const o = ny * w + nx;
            if (Number.isNaN(level[o]!)) continue;
            sx += fl[o * 2]!;
            sz += fl[o * 2 + 1]!;
          }
        }
        const l = Math.hypot(sx, sz) || 1;
        fl2[t * 2] = sx / l;
        fl2[t * 2 + 1] = sz / l;
      }
      fl.set(fl2);
    }
    // Corners shared between the covered tiles.
    const W = w + 1;
    const corner = new Int32Array(W * W).fill(-1);
    const pos: number[] = [];
    const flow: number[] = [];
    const foam: number[] = [];
    const depth: number[] = [];
    const idx: number[] = [];
    const cornerOf = (cx: number, cy: number): number => {
      const k = cy * W + cx;
      if (corner[k]! >= 0) return corner[k]!;
      let s = 0, n = 0, fx = 0, fz = 0, f = 0;
      for (let ty = cy - 1; ty <= cy; ty++) {
        for (let tx = cx - 1; tx <= cx; tx++) {
          if (tx < 0 || ty < 0 || tx >= w || ty >= w) continue;
          const t = ty * w + tx;
          if (Number.isNaN(level[t]!)) continue;
          s += level[t]!;
          fx += fl[t * 2]!;
          fz += fl[t * 2 + 1]!;
          f += fm[t]!;
          n++;
        }
      }
      const y = s / n;
      corner[k] = pos.length / 3;
      pos.push(cx * TILE, y, cy * TILE);
      flow.push(fx / n, fz / n);
      foam.push(f / n);
      depth.push(Math.max(0, y - surf.corner[k]!));
      return corner[k]!;
    };
    for (let ty = 0; ty < w; ty++) {
      for (let tx = 0; tx < w; tx++) {
        if (Number.isNaN(level[ty * w + tx]!)) continue;
        const a = cornerOf(tx, ty);
        const b = cornerOf(tx + 1, ty);
        const c = cornerOf(tx, ty + 1);
        const d = cornerOf(tx + 1, ty + 1);
        idx.push(a, c, d, a, d, b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2));
    geo.setAttribute('foam', new THREE.Float32BufferAttribute(foam, 1));
    geo.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    mesh = new THREE.Mesh(geo, mat);
    // After the opaque world, before the grass (which doesn't write depth).
    mesh.renderOrder = 0;
    scene.add(mesh);
  }
  return {
    mesh,
    update(time, sky, daylight, sunDir) {
      uniforms.time.value = time;
      uniforms.sky.value.copy(sky);
      uniforms.light.value = daylight;
      uniforms.sunDir.value.copy(sunDir);
    },
  };
}
