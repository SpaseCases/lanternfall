// 11a: what the air and light do to the finished picture, worked out from its colour and depth before
// the tone map (`look.ts`): contact shading in corners and under eaves, the glow round fire, mist lying
// low at dawn, wet ground that shines, water that mirrors the banks and torches, and sun shafts.
// In the pixel look all of it runs at the game's own 640×400, so it costs little and keeps the pixels.
// Render-only. Which effects run comes from `quality.ts` (`air`).
//
// The water marks itself in the picture's alpha (`city/water.ts`): 1 is dry, less is water.

import * as THREE from 'three';

export interface AirDef {
  /** Contact shading; glow round fire and lit windows; mist at dawn and wet ground. */
  contact: boolean;
  glow: boolean;
  mist: boolean;
  /** The costly two: water mirrors what stands over it, and shafts of sunlight. */
  mirror: boolean;
  shafts: boolean;
}

/** The light as `scene.ts` `setClock` last set it. */
export interface Air {
  /** Seconds (drifts the mist and ripples). */
  time: number;
  /** 0 by day to 1 at night. */
  night: number;
  /** 0..1: mist lying in the valley; how wet the ground is; how strong the sun's shafts are; ice on the water. */
  mist: number;
  wet: number;
  shafts: number;
  ice: number;
  /** The height the mist lies at (m), and how far out the overhead camera is (0 in first person). */
  low: number;
  dist: number;
  sunDir: THREE.Vector3;
  sunCol: THREE.Color;
  horizon: THREE.Color;
  zenith: THREE.Color;
}

export const newAir = (): Air => ({
  time: 0, night: 0, mist: 0, wet: 0, shafts: 0, ice: 0, low: 0, dist: 60,
  sunDir: new THREE.Vector3(0, 1, 0), sunCol: new THREE.Color(1, 1, 1), horizon: new THREE.Color(), zenith: new THREE.Color(),
});

export interface Atmosphere {
  /** Runs the effects over a drawn picture. `scale`: contact shading's size against the picture (1, or less at full resolution). */
  run(colour: THREE.Texture, depth: THREE.Texture, w: number, h: number, cam: THREE.PerspectiveCamera, def: AirDef, air: Air, scale: number): THREE.Texture;
  /** The glow and the shafts to add over it (black when off). */
  glow: { near: THREE.Texture; wide: THREE.Texture; shafts: THREE.Texture };
}

const VERT = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Depth to metres, to a place in front of the camera, and to a surface's facing. */
const PLACE = /* glsl */ `
  uniform sampler2D tDepth;
  uniform vec2 texel;
  uniform vec2 lens; // 1 / projection[0][0], 1 / projection[1][1]
  uniform float near;
  uniform float far;
  float metres(vec2 uv) {
    float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
    return 2.0 * near * far / (far + near - z * (far - near));
  }
  vec3 placeAt(vec2 uv, float d) { return vec3((uv * 2.0 - 1.0) * lens * d, -d); }
  vec3 place(vec2 uv) { return placeAt(uv, metres(uv)); }
  // From the nearer neighbour each way, so an edge doesn't bend it.
  vec3 facing(vec2 uv, vec3 p) {
    vec2 dx = vec2(texel.x, 0.0), dy = vec2(0.0, texel.y);
    vec3 r = place(uv + dx) - p, l = p - place(uv - dx);
    vec3 u = place(uv + dy) - p, b = p - place(uv - dy);
    return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  }
`;

const CONTACT = /* glsl */ `
  ${PLACE}
  uniform float tall; // pixels a metre covers at one metre away
  varying vec2 vUv;
  void main() {
    float d = metres(vUv);
    float fade = 1.0 - smoothstep(150.0, 260.0, d);
    if (fade <= 0.0) { gl_FragColor = vec4(1.0); return; }
    vec3 p = placeAt(vUv, d);
    vec3 n = facing(vUv, p);
    // Close up it finds the corner under an eave; from overhead, the whole foot of a house.
    float reach = mix(0.6, 1.8, smoothstep(4.0, 70.0, d));
    float px = clamp(reach * tall / d, 3.0, 40.0);
    // A turn per pixel in a 4 by 4 pattern, which the blur in AIR takes out exactly.
    vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
    float turn = fract((cell.x * 4.0 + cell.y) * 0.4375 + cell.x * 0.0625) * 6.2832;
    float sum = 0.0;
    for (int i = 0; i < 9; i++) {
      float f = (float(i) + 0.5) / 9.0;
      float a = turn + f * 6.2832 * 2.6;
      vec2 at = vUv + vec2(cos(a), sin(a)) * f * px * texel;
      vec3 v = place(at) - p;
      float vv = dot(v, v);
      float inside = max(0.0, 1.0 - vv / (reach * reach));
      sum += inside * max(0.0, dot(v, n) - 0.02 - 0.0016 * d) / (sqrt(vv) + 0.05);
    }
    float open = clamp(1.0 - sum * 0.36, 0.0, 1.0);
    gl_FragColor = vec4(mix(1.0, open, fade), 0.0, 0.0, 1.0);
  }
`;

const AIR = /* glsl */ `
  ${PLACE}
  uniform sampler2D tColor;
  uniform sampler2D tContact;
  uniform vec2 contactTexel;
  uniform mat4 toWorld;
  uniform mat4 toView;
  uniform mat4 proj;
  uniform vec3 eye;
  uniform float useContact;
  uniform float useMirror;
  uniform float time;
  uniform float night;
  uniform float mist;
  uniform float wet;
  uniform float ice;
  uniform float low;
  uniform float thick;
  uniform vec3 sunDir;
  uniform vec3 sunCol;
  uniform vec3 horizon;
  uniform vec3 zenith;
  varying vec2 vUv;
  float h21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // Follows a mirrored ray over the picture; a is how sure it is of what it met.
  vec4 mirrored(vec3 from, vec3 dir) {
    float step_ = 0.35, gone = 0.0, last = 0.0;
    for (int i = 0; i < 26; i++) {
      last = gone;
      gone += step_;
      step_ *= 1.2;
      vec3 q = from + dir * gone;
      if (q.z > -near) return vec4(0.0);
      vec4 c = proj * vec4(q, 1.0);
      vec2 uv = c.xy / c.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
      float behind = -q.z - metres(uv);
      if (behind > 0.0 && behind < step_ * 1.5 + 0.6) {
        for (int k = 0; k < 4; k++) {
          float half_ = (last + gone) * 0.5;
          vec3 m = from + dir * half_;
          vec4 mc = proj * vec4(m, 1.0);
          vec2 muv = mc.xy / mc.w * 0.5 + 0.5;
          if (-m.z > metres(muv)) { gone = half_; uv = muv; } else last = half_;
        }
        vec2 rim = smoothstep(vec2(0.0), vec2(0.08), uv) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - uv);
        return vec4(min(texture2D(tColor, uv).rgb, vec3(4.0)), rim.x * rim.y);
      }
    }
    return vec4(0.0);
  }
  void main() {
    vec4 src = texture2D(tColor, vUv);
    vec3 col = src.rgb;
    float d = metres(vUv);
    bool open = d > far * 0.8; // the sky dome and past it
    vec3 p = placeAt(vUv, d);
    vec3 way = normalize(mat3(toWorld) * p);
    vec3 at = (toWorld * vec4(p, 1.0)).xyz;
    float water = clamp(1.0 - src.a, 0.0, 1.0);

    if (useContact > 0.5 && !open) {
      float sum = 0.0, all = 0.0;
      for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
        vec2 uv = vUv + (vec2(float(x), float(y)) - 1.5) * contactTexel;
        float w = max(0.02, 1.0 - abs(metres(uv) - d) / (0.25 + 0.03 * d));
        sum += texture2D(tContact, uv).r * w;
        all += w;
      }
      float shut = 1.0 - sum / all;
      // Light that shines by itself keeps its strength, and water has no corners.
      shut *= (1.0 - smoothstep(0.9, 1.8, max(col.r, col.g))) * (1.0 - water);
      // Shade keeps a little of the sky's cool colour.
      col *= mix(vec3(1.0), vec3(0.2, 0.22, 0.28), shut * 0.95);
    }

    if (wet > 0.01 && !open && water < 0.1 && d < 220.0) {
      vec3 n = mat3(toWorld) * facing(vUv, p);
      float flat_ = smoothstep(0.8, 0.96, n.y);
      float pool = smoothstep(0.56, 0.7, noise(at.xz * 0.55) * 0.65 + noise(at.xz * 1.7 + 9.0) * 0.35) * smoothstep(0.35, 1.0, wet) * (1.0 - smoothstep(14.0, 45.0, d)); // from high up puddles would only be blots
      vec3 up = normalize(vec3(0.03 * sin(at.x * 5.0 + time * 6.0), 1.0, 0.03 * sin(at.z * 6.0 + time * 5.0)));
      float glance = pow(1.0 - clamp(dot(-way, up), 0.0, 1.0), 4.0);
      vec3 r = reflect(way, up);
      vec3 sky = mix(horizon, zenith, pow(max(r.y, 0.0), 0.55));
      float shine = flat_ * wet * (0.05 + 0.35 * glance + pool * (0.16 + 0.5 * glance));
      if (useMirror > 0.5 && pool > 0.05 && flat_ > 0.1) {
        vec4 hit = mirrored(p, normalize(mat3(toView) * r));
        sky = mix(sky, hit.rgb, hit.a);
      }
      col = mix(col * (1.0 - 0.16 * wet * flat_), sky, clamp(shine, 0.0, 0.7));
    }

    if (useMirror > 0.5 && water > 0.1 && !open) {
      // The depth here is the river's bed: come back up the ray to about the surface.
      float back = min(3.0, 0.5 / max(0.05, -way.y));
      vec3 top = p * max(0.0, 1.0 - back / max(length(p), 0.01));
      vec2 w = (toWorld * vec4(top, 1.0)).xz;
      float calm = 1.0 / (1.0 + d * 0.02);
      vec2 lean = (vec2(noise(w * 1.3 + time * 0.5), noise(w * 1.3 + 40.0 - time * 0.45)) - 0.5) * 0.09
                + (vec2(noise(w * 4.0 - time * 0.9), noise(w * 4.0 + 17.0 + time)) - 0.5) * 0.05 * calm;
      vec3 n = normalize(vec3(lean.x, 1.0, lean.y));
      vec3 r = reflect(way, n);
      r.y = abs(r.y);
      vec4 hit = mirrored(top, normalize(mat3(toView) * r));
      float glance = 0.16 + 0.84 * pow(1.0 - clamp(dot(-way, n), 0.0, 1.0), 3.0);
      col = mix(col, hit.rgb * vec3(0.82, 0.9, 0.95), hit.a * glance * water * (1.0 - 0.75 * ice) * 0.85);
    }

    if (mist > 0.005) {
      // Mist thins with height: the sum of it along the way to this pixel.
      float far_ = open ? 420.0 : min(length(p), 420.0);
      vec3 end = eye + way * far_;
      float a = clamp((eye.y - low) / 2.6, -1.0, 40.0), b = clamp((end.y - low) / 2.6, -1.0, 40.0);
      float k = abs(b - a) < 0.01 ? exp(-a) : (exp(-a) - exp(-b)) / (b - a);
      float banks = 0.35 + 1.3 * smoothstep(0.3, 0.75, noise(end.xz * 0.018 + time * 0.012) * 0.7 + noise(end.xz * 0.06 - time * 0.02) * 0.3);
      float lies = 1.0 - exp(-mist * thick * far_ * k * banks);
      vec3 lit = mix(horizon, vec3(dot(horizon, vec3(0.3, 0.59, 0.11))) * vec3(0.94, 1.0, 1.07), 0.65) + sunCol * 0.22 * pow(max(dot(way, sunDir), 0.0), 6.0);
      col = mix(col, lit, min(lies, 0.6));
    }

    // By night the eye loses colour in the dark, and keeps it where there is firelight.
    float lum = dot(col, vec3(0.3, 0.59, 0.11));
    float dark = night * (1.0 - smoothstep(0.02, 0.16, lum));
    col = mix(col, lum * vec3(0.7, 0.98, 1.45), dark * 0.45);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const BRIGHT = /* glsl */ `
  uniform sampler2D tColor;
  uniform vec2 texel;
  uniform float from;
  varying vec2 vUv;
  vec3 take(vec2 uv) {
    vec3 c = min(texture2D(tColor, uv).rgb, vec3(2.2));
    float m = max(c.r, max(c.g, c.b));
    // Fire is warm: at night a white wall in moonlight doesn't glow, a flame of the same strength does.
    float warm = clamp((c.r - c.b) / max(m, 0.001) * 1.6, 0.0, 1.0);
    return c * smoothstep(from, from * 2.2, m) * mix(0.25, 1.0, warm);
  }
  void main() {
    gl_FragColor = vec4(0.25 * (take(vUv + texel * vec2(-0.5, -0.5)) + take(vUv + texel * vec2(1.5, -0.5)) + take(vUv + texel * vec2(-0.5, 1.5)) + take(vUv + texel * vec2(1.5, 1.5))), 1.0);
  }
`;

const BLUR = /* glsl */ `
  uniform sampler2D tColor;
  uniform vec2 along;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tColor, vUv).rgb * 0.227;
    c += (texture2D(tColor, vUv + along * 1.385).rgb + texture2D(tColor, vUv - along * 1.385).rgb) * 0.316;
    c += (texture2D(tColor, vUv + along * 3.231).rgb + texture2D(tColor, vUv - along * 3.231).rgb) * 0.0703;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const SHAFTS = /* glsl */ `
  ${PLACE}
  uniform vec2 sunAt;
  uniform vec3 sunCol;
  uniform float strength;
  uniform float wide;
  varying vec2 vUv;
  void main() {
    // From this pixel toward the sun: how much of the way is open air. Trees, houses and walls cut it;
    // the mountains don't, or the valley would never have a beam, with the sun so low behind them.
    vec2 way = (sunAt - vUv) / 30.0;
    float jump = fract(dot(floor(gl_FragCoord.xy), vec2(0.7549, 0.5698)));
    float sum = 0.0;
    for (int i = 0; i < 30; i++) {
      vec2 uv = vUv + way * (float(i) + jump) * 0.95;
      sum += uv.y > 1.0 ? 1.0 : smoothstep(110.0, 190.0, metres(clamp(uv, vec2(0.0), vec2(1.0))));
    }
    vec2 off = (vUv - sunAt) * vec2(wide, 1.0);
    gl_FragColor = vec4(sunCol * strength * pow(sum / 30.0, 2.5) * exp(-dot(off, off) * 2.4), 1.0);
  }
`;

export function createAtmosphere(renderer: THREE.WebGLRenderer): Atmosphere {
  const make = (type: THREE.TextureDataType, filter: THREE.MagnificationTextureFilter): THREE.WebGLRenderTarget =>
    new THREE.WebGLRenderTarget(1, 1, { type, minFilter: filter, magFilter: filter, depthBuffer: false });
  const contact = make(THREE.UnsignedByteType, THREE.NearestFilter);
  const lit = make(THREE.HalfFloatType, THREE.NearestFilter);
  const beams = make(THREE.HalfFloatType, THREE.LinearFilter);
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  black.needsUpdate = true;

  const place = { tDepth: { value: null as THREE.Texture | null }, texel: { value: new THREE.Vector2() }, lens: { value: new THREE.Vector2() }, near: { value: 0.3 }, far: { value: 1300 } };
  const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const contactMat = mat(CONTACT, { ...place, tall: { value: 400 } });
  const airMat = mat(AIR, {
    ...place, tColor: { value: null }, tContact: { value: contact.texture }, contactTexel: { value: new THREE.Vector2() },
    toWorld: { value: new THREE.Matrix4() }, toView: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() },
    useContact: { value: 1 }, useMirror: { value: 0 }, time: { value: 0 }, night: { value: 0 }, mist: { value: 0 }, wet: { value: 0 }, ice: { value: 0 }, low: { value: 0 }, thick: { value: 0 },
    sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() },
  });
  const brightMat = mat(BRIGHT, { tColor: { value: null }, texel: { value: new THREE.Vector2() }, from: { value: 1 } });
  const blurMat = mat(BLUR, { tColor: { value: null }, along: { value: new THREE.Vector2() } });
  const shaftMat = mat(SHAFTS, { ...place, sunAt: { value: new THREE.Vector2() }, sunCol: { value: new THREE.Color() }, strength: { value: 0 }, wide: { value: 1.6 } });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), airMat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget): void => {
    quad.material = m;
    renderer.setRenderTarget(to);
    renderer.render(scene, flat);
  };
  const size = (t: THREE.WebGLRenderTarget, w: number, h: number): void => {
    const [a, b] = [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))];
    if (t.width !== a || t.height !== b) t.setSize(a, b);
  };
  const blur = (from: THREE.WebGLRenderTarget, over: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget): void => {
    blurMat.uniforms.tColor!.value = from.texture;
    blurMat.uniforms.along!.value.set(1 / over.width, 0);
    pass(blurMat, over);
    blurMat.uniforms.tColor!.value = over.texture;
    blurMat.uniforms.along!.value.set(0, 1 / to.height);
    pass(blurMat, to);
  };
  // The glow at half, a quarter and an eighth of the picture's size; two targets a size, one to blur along and one across.
  const linear = (): THREE.WebGLRenderTarget => make(THREE.HalfFloatType, THREE.LinearFilter);
  const [half, quarter, near2, eighth, wide2] = [linear(), linear(), linear(), linear(), linear()] as const;
  const sun = new THREE.Vector3();
  const glow: Atmosphere['glow'] = { near: black, wide: black, shafts: black };

  return {
    glow,
    run(colour, depth, w, h, cam, def, air, scale) {
      place.tDepth.value = depth;
      place.near.value = cam.near;
      place.far.value = cam.far;
      const e = cam.projectionMatrix.elements;
      place.lens.value.set(1 / e[0]!, 1 / e[5]!);
      place.texel.value.set(1 / w, 1 / h);
      if (def.contact) {
        size(contact, w * scale, h * scale);
        contactMat.uniforms.tall!.value = (e[5]! * h) / 2;
        pass(contactMat, contact);
      }
      const u = airMat.uniforms;
      size(lit, w, h);
      u.tColor!.value = colour;
      u.contactTexel!.value.set(1 / contact.width, 1 / contact.height);
      u.toWorld!.value.copy(cam.matrixWorld);
      u.toView!.value.copy(cam.matrixWorldInverse);
      u.proj!.value.copy(cam.projectionMatrix);
      u.eye!.value.setFromMatrixPosition(cam.matrixWorld);
      u.useContact!.value = def.contact ? 1 : 0;
      u.useMirror!.value = def.mirror ? 1 : 0;
      u.time!.value = air.time;
      u.night!.value = air.night;
      u.mist!.value = def.mist ? air.mist : 0;
      u.wet!.value = def.mist ? air.wet : 0;
      u.ice!.value = air.ice;
      u.low!.value = air.low;
      // From high up a ray crosses little of it, so it is laid on thicker.
      u.thick!.value = 0.0036 * (1 + Math.min(air.dist, 200) / 9);
      u.sunDir!.value.copy(air.sunDir);
      u.sunCol!.value.copy(air.sunCol);
      u.horizon!.value.copy(air.horizon);
      u.zenith!.value.copy(air.zenith);
      pass(airMat, lit);

      glow.near = glow.wide = glow.shafts = black;
      if (def.glow) {
        size(half, w / 2, h / 2);
        for (const t of [quarter, near2]) size(t, w / 4, h / 4);
        for (const t of [eighth, wide2]) size(t, w / 8, h / 8);
        brightMat.uniforms.tColor!.value = lit.texture;
        brightMat.uniforms.texel!.value.set(1 / w, 1 / h);
        // By day only what is brighter than sunlit snow glows.
        brightMat.uniforms.from!.value = THREE.MathUtils.lerp(1.7, 0.42, air.night);
        pass(brightMat, half);
        blur(half, quarter, near2);
        blur(near2, eighth, wide2);
        glow.near = near2.texture;
        glow.wide = wide2.texture;
      }
      if (def.shafts && air.shafts > 0.01) {
        sun.copy(air.sunDir).transformDirection(cam.matrixWorldInverse);
        // Only looking toward it, fading as it leaves the picture.
        const ahead = -sun.z;
        if (ahead > 0.15) {
          const x = (sun.x / ahead) * e[0]! * 0.5 + 0.5;
          const y = (sun.y / ahead) * e[5]! * 0.5 + 0.5;
          const out = Math.max(0, -x, x - 1, -y, y - 1);
          const s = air.shafts * Math.max(0, 1 - out / 0.6);
          if (s > 0.01) {
            size(beams, w / 2, h / 2);
            shaftMat.uniforms.sunAt!.value.set(x, y);
            shaftMat.uniforms.sunCol!.value.copy(air.sunCol);
            shaftMat.uniforms.strength!.value = s;
            shaftMat.uniforms.wide!.value = w / h;
            pass(shaftMat, beams);
            glow.shafts = beams.texture;
          }
        }
      }
      return lit.texture;
    },
  };
}
