// The M3 look spike: four looks over one scene. Low-poly and voxel draw straight to the
// screen; the two pixelated looks draw the low-poly scene into a low-resolution target and
// upscale it with sharp pixels, a few colour steps and dark edge lines from depth.
// Also the night glow layer: soft additive sprites at lanterns and torches.

import * as THREE from 'three';
import { createAtmosphere, type Air, type AirDef } from './atmosphere.ts';
import type { Kit } from './props.ts';

export type LookName = 'lowpoly' | 'pixel' | 'pixel-fine' | 'voxel';
export const LOOK_NAMES: LookName[] = ['lowpoly', 'pixel', 'pixel-fine', 'voxel'];

export interface LookDef {
  kit: Kit;
  /** CSS pixels per game pixel; 0 = draw at full resolution. */
  pixel: number;
  /** Pixel looks: colour steps per channel (fewer = a more limited palette). */
  steps: number;
}

export const LOOKS: Record<LookName, LookDef> = {
  lowpoly: { kit: 'smooth', pixel: 0, steps: 0 },
  pixel: { kit: 'smooth', pixel: 4, steps: 14 },
  // M3c: finer (2.5 → 2) and a softer palette (14 → 20 steps), on the owner's ask.
  'pixel-fine': { kit: 'smooth', pixel: 2, steps: 20 },
  voxel: { kit: 'voxel', pixel: 0, steps: 0 },
};

export interface PixelPass {
  /** Renders scene through the low-res target; returns the target's pixel count. */
  render(scene: THREE.Scene, camera: THREE.Camera, cssPerPixel: number, steps: number, after?: () => void, fx?: { def: AirDef; air: Air }): number;
}

export function createPixelPass(renderer: THREE.WebGLRenderer): PixelPass {
  const depth = new THREE.DepthTexture(1, 1);
  const target = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthTexture: depth,
    type: THREE.HalfFloatType,
  });
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: target.texture },
      tDepth: { value: depth },
      texel: { value: new THREE.Vector2() },
      near: { value: 0.3 },
      far: { value: 1300 },
      steps: { value: 14 },
      tGlow: { value: null as THREE.Texture | null },
      tWide: { value: null as THREE.Texture | null },
      tShafts: { value: null as THREE.Texture | null },
      glow: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform vec2 texel;
      uniform float near;
      uniform float far;
      uniform float steps;
      uniform sampler2D tGlow;
      uniform sampler2D tWide;
      uniform sampler2D tShafts;
      uniform float glow;
      varying vec2 vUv;
      float lin(vec2 uv) {
        float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
        return 2.0 * near * far / (far + near - z * (far - near));
      }
      void main() {
        // The scene drew into a linear HDR target: tone map here, before the colour steps.
        vec3 light = texture2D(tColor, vUv).rgb;
        // 11a: the glow round fire and the sun's shafts, taken at the game pixel's middle so they keep its squares.
        if (glow > 0.0) {
          vec2 mid = (floor(vUv / texel) + 0.5) * texel;
          light += (texture2D(tGlow, mid).rgb * 0.3 + texture2D(tWide, mid).rgb * 0.34) * glow + texture2D(tShafts, mid).rgb;
        }
        gl_FragColor = vec4(light, 1.0);
        #include <tonemapping_fragment>
        vec3 c = gl_FragColor.rgb;
        // 11a: the smooth look (High only comes through here) has no outlines and no colour steps.
        if (steps < 1.0) {
          #include <colorspace_fragment>
          return;
        }
        // Outline only at depth breaks: a pixel clearly nearer than its neighbours' average.
        // (A slope changes depth steadily, so the average stays close and draws no line.)
        float d = lin(vUv);
        float avg = 0.25 * (lin(vUv + vec2(texel.x, 0.0)) + lin(vUv - vec2(texel.x, 0.0))
                          + lin(vUv + vec2(0.0, texel.y)) + lin(vUv - vec2(0.0, texel.y)));
        float edge = step(0.03 * d + 0.15, avg - d);
        // A few colour steps per channel (limited palette feel), in sRGB.
        vec3 srgb = pow(max(c, 0.0), vec3(1.0 / 2.2));
        srgb = floor(srgb * steps + 0.5) / steps;
        srgb *= mix(1.0, 0.62, edge);
        gl_FragColor = vec4(pow(srgb, vec3(2.2)), 1.0);
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const blitScene = new THREE.Scene();
  blitScene.add(quad);
  const blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  const atmosphere = createAtmosphere(renderer);

  return {
    render(scene, camera, cssPerPixel, steps, after, fx) {
      // 0: every screen pixel, smoothed at the edges (11a).
      const full = cssPerPixel <= 0;
      if (full) {
        renderer.getDrawingBufferSize(size);
        cssPerPixel = 1;
      } else renderer.getSize(size); // CSS pixels
      const w = Math.max(1, Math.round(size.x / cssPerPixel));
      const h = Math.max(1, Math.round(size.y / cssPerPixel));
      const smooth = full ? 4 : 0;
      if (target.samples !== smooth) {
        target.samples = smooth;
        target.dispose();
      }
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      (mat.uniforms.texel!.value as THREE.Vector2).set(1 / w, 1 / h);
      const cam = camera as THREE.PerspectiveCamera;
      mat.uniforms.near!.value = cam.near;
      mat.uniforms.far!.value = cam.far;
      mat.uniforms.steps!.value = steps;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      // Extra passes into the same low-res target (M4: the first-person arms), before the blit.
      after?.();
      const u = mat.uniforms;
      u.tColor!.value = target.texture;
      u.glow!.value = 0;
      if (fx) {
        u.tColor!.value = atmosphere.run(target.texture, depth, w, h, cam, fx.def, fx.air, full ? 0.5 : 1);
        u.tGlow!.value = atmosphere.glow.near;
        u.tWide!.value = atmosphere.glow.wide;
        u.tShafts!.value = atmosphere.glow.shafts;
        u.glow!.value = 1;
      }
      renderer.setRenderTarget(null);
      renderer.render(blitScene, blitCam);
      return w * h;
    },
  };
}

/** Soft additive glow sprites at night light sources (lanterns, torches). */
export interface Glow {
  update(points: THREE.Vector3[][], strength: number): void;
}

export function createGlow(scene: THREE.Scene, cap = 2048): Glow {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,214,140,1)');
  grad.addColorStop(0.25, 'rgba(255,170,80,0.55)');
  grad.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // One instanced camera-facing quad per light (sprites would be one draw each).
  const geo = new THREE.PlaneGeometry(1, 1);
  const quadMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, strength: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = length(instanceMatrix[0].xyz);
        mv.xy += position.xy * s;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform float strength;
      varying vec2 vUv;
      void main() { vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * t.a * strength, 1.0); }
    `,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const mesh = new THREE.InstancedMesh(geo, quadMat, cap);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = 10;
  scene.add(mesh);
  const m = new THREE.Matrix4();
  return {
    update(lists, strength) {
      let n = 0;
      if (strength > 0.01) {
        for (const list of lists) {
          for (const p of list) {
            if (n >= cap) break;
            const s = 0.7 + ((n * 7) % 5) * 0.05;
            m.makeScale(s, s, s).setPosition(p);
            mesh.setMatrixAt(n++, m);
          }
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      quadMat.uniforms.strength!.value = strength * 0.7;
    },
  };
}
