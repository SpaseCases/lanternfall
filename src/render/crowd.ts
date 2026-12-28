// Animated crowds: one InstancedMesh per character type, skinned on the GPU from a
// bone-matrix texture baked by tools/bake-characters.ts. Each instance picks its clip
// and start time through one vec4 attribute, so a frame costs one matrix write per unit
// and no CPU skinning. Shadows use a depth material with the same patch.

import * as THREE from 'three';
import { packedBody, unpack } from '../data/unitPack.ts';
import { COATS, crestedCrowd, crestUniforms } from './crest.ts';
import { shieldArms } from './shieldArms.ts';
import { warm } from './lean.ts';
import { FLY_GLSL, flyBanner } from './bearerFlag.ts';
import { windUniforms } from './city/wind.ts';

export const CLIP = { idle: 0, walk: 1, run: 2, chop: 3, death: 4, interact: 5 } as const;
export type ClipName = keyof typeof CLIP;

interface ClipInfo {
  name: string;
  start: number;
  count: number;
  seconds: number;
  /** Villagers: the ground speed (m/s) its feet are planted at, at rate 1 and size 1. */
  speed?: number;
}

export interface CrowdData {
  boneCount: number;
  fps: number;
  clips: ClipInfo[];
  triangles: number;
  geometry: THREE.BufferGeometry;
  boneTex: THREE.DataTexture;
}

const TYPES: Record<string, new (b: ArrayBuffer, o: number, n: number) => ArrayBufferView> = {
  Float32Array, Uint32Array, Uint16Array, Uint8Array,
};

/** The bone texture: RGBA, 3 texels (rows of a 3×4 matrix) per bone, one row of texels per frame. */
function boneTexture(frames: Float32Array | Uint16Array, boneCount: number, half: boolean): THREE.DataTexture {
  const total = frames.length / 12 / boneCount;
  const tex = new THREE.DataTexture(frames, boneCount * 3, total, THREE.RGBAFormat, half ? THREE.HalfFloatType : THREE.FloatType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

/** A crowd file's header (see writeCrowdFile in tools/bake/crowdFile.ts). */
interface Header {
  boneCount: number;
  fps: number;
  clips: ClipInfo[];
  triangles: number;
  layout: Record<string, [number, number, string]>;
  /** 4c: the shared frames file next to this one, when the frames aren't inside. */
  frames?: { file: string; type: 'half' | 'float' };
}

export function crowdHeader(buf: ArrayBuffer): Header {
  const hlen = new DataView(buf).getUint32(0, true);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hlen))) as Header;
}

/** 34: does this body wear the town's colours? A raider's reds are his own (the Red Rider's). */
export const townsOwn = (file: string): boolean => !file.startsWith('raider');

/**
 * Reads the layout written by writeCrowdFile in tools/bake/crowdFile.ts. 4c: a file whose
 * frames live in a shared frames file takes that file's bone texture as `bones`. `ours`: `townsOwn`,
 * whose crimson turns into the town's colour.
 */
export function readCrowdFile(buf: ArrayBuffer, bones?: THREE.DataTexture, ours = true): CrowdData {
  const hlen = new DataView(buf).getUint32(0, true);
  const header = crowdHeader(buf);
  const at = (k: string): ArrayBufferView => {
    const [off, bytes, type] = header.layout[k]!;
    const T = TYPES[type]!;
    const per = (T as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT;
    // Copy out so each array starts aligned for its type.
    return new T(buf.slice(4 + hlen + off, 4 + hlen + off + bytes), 0, bytes / per);
  };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(at('positions') as Float32Array, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(at('normals') as Float32Array, 3));
  // Baked colours are sRGB bytes from the pack's texture; three wants linear vertex colours.
  const srgb = at('colors') as Uint8Array;
  const lin = new Float32Array(srgb.length);
  for (let i = 0; i < srgb.length; i++) {
    const c = srgb[i]! / 255;
    lin[i] = c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(lin, 3));
  geo.setAttribute('skinBone', new THREE.BufferAttribute(at('bones') as Uint8Array, 2, false));
  geo.setAttribute('skinW', new THREE.BufferAttribute(at('weights') as Uint8Array, 2, true));
  // 4b part 2: tint slot per vertex (code-built bodies); files without one keep their colours.
  const vcount = (at('positions') as Float32Array).length / 3;
  geo.setAttribute('tintSlot', new THREE.BufferAttribute(header.layout.slots ? (at('slots') as Uint8Array) : new Uint8Array(vcount), 1, false));
  geo.setIndex(new THREE.BufferAttribute(at('index') as Uint16Array, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
  if (ours && !flyBanner(geo)) shieldArms(geo); // 9j; 11: a banner bearer has a flag and no shield
  let tex = bones;
  if (!tex) {
    if (!header.layout.frames) throw new Error(`crowd file: frames are in ${header.frames?.file ?? '(none)'}; pass its bone texture`);
    tex = boneTexture(at('frames') as Float32Array, header.boneCount, false);
  }
  return { boneCount: header.boneCount, fps: header.fps, clips: header.clips, triangles: header.triangles, geometry: geo, boneTex: tex };
}

/** 4c: each shared frames file is fetched once; every crowd that names it shares its texture. */
const framesCache = new Map<string, Promise<THREE.DataTexture>>();

async function fetchBuffer(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const buf = await res.arrayBuffer(), body = packedBody(new Uint8Array(buf));
  if (!body) return buf;
  // 12a: the files are stored gzipped (data/unitPack.ts).
  const gz = new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'));
  return unpack(new Uint8Array(await new Response(gz).arrayBuffer())).buffer as ArrayBuffer;
}

export async function loadCrowd(url: string): Promise<CrowdData> {
  const buf = await fetchBuffer(url);
  const header = crowdHeader(buf);
  if (!header.frames) return readCrowdFile(buf);
  const { file, type } = header.frames;
  const furl = new URL(file, new URL(url, location.href)).href;
  let tex = framesCache.get(furl);
  if (!tex) {
    tex = fetchBuffer(furl).then((b) => boneTexture(type === 'half' ? new Uint16Array(b) : new Float32Array(b), header.boneCount, type === 'half'));
    framesCache.set(furl, tex);
    tex.catch(() => framesCache.delete(furl));
  }
  return readCrowdFile(buf, await tex, townsOwn(url.slice(url.lastIndexOf('/') + 1)));
}

/** How long a smooth crowd's fade between two clips takes (s). */
export const FADE_SECONDS = 0.22;

const PARS = /* glsl */ `
attribute vec2 skinBone;
attribute vec2 skinW;
attribute vec4 anim; // x: first frame, y: frame count, z: start time (s), w: playback rate (> 0 loop, < 0 hold the last frame)
uniform sampler2D crowdBones;
uniform float crowdTime;
uniform float crowdFps;
mat4 crowdSkin;
mat4 crowdBone(float b, int f) {
  int x = int(b + 0.5) * 3;
  vec4 r0 = texelFetch(crowdBones, ivec2(x, f), 0);
  vec4 r1 = texelFetch(crowdBones, ivec2(x + 1, f), 0);
  vec4 r2 = texelFetch(crowdBones, ivec2(x + 2, f), 0);
  return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}
#ifdef CROWD_SMOOTH
// Villagers: halfway between the two nearest frames, and a short fade out of the pose they were
// in when the clip changed (fade.x: that frame, or below 0 for none; fade.y: when).
attribute vec2 fade;
mat4 crowdAt(float f) {
  int fr = int(f + 0.5);
  mat4 m = crowdBone(skinBone.x, fr) * skinW.x;
  if (skinW.y > 0.0) m += crowdBone(skinBone.y, fr) * skinW.y;
  return m;
}
mat4 crowdSkinMat() {
  float t = max(0.0, crowdTime - anim.z) * crowdFps * abs(anim.w);
  float f = floor(t);
  float k = t - f;
  vec2 g = anim.w > 0.0 ? mod(vec2(f, f + 1.0), anim.y) : min(vec2(f, f + 1.0), anim.y - 1.0);
  mat4 m = crowdAt(anim.x + g.x) * (1.0 - k) + crowdAt(anim.x + g.y) * k;
  float s = (crowdTime - fade.y) / FADE_SECONDS;
  if (fade.x >= 0.0 && s < 1.0) {
    s = smoothstep(0.0, 1.0, s);
    m = m * s + crowdAt(fade.x) * (1.0 - s);
  }
  return m;
}
#else
mat4 crowdSkinMat() {
  float f = floor(max(0.0, crowdTime - anim.z) * crowdFps * abs(anim.w));
  f = anim.w > 0.0 ? mod(f, anim.y) : min(f, anim.y - 1.0);
  int fr = int(anim.x + f + 0.5);
  mat4 m = crowdBone(skinBone.x, fr) * skinW.x;
  if (skinW.y > 0.0) m += crowdBone(skinBone.y, fr) * skinW.y;
  return m;
}
#endif
`;

// 4b part 2: per-person colours. A slotted vertex holds a grey shade; it is multiplied by the
// slot's colour: 1 cloth A, 2 cloth B, 3 hair, 4 skin from the instance's `tints` (each a packed
// 0xRRGGBB sRGB number), 5 and 6 the crest's field and charge (src/render/crest.ts).
// 9l: whose crest (the town's, or a mercenary company's) rides on top of the skin's colour (`withCoat`).
const TINT_PARS = /* glsl */ `
attribute float tintSlot;
attribute vec4 tints;
uniform vec3 crestField[${COATS}];
uniform vec3 crestCharge[${COATS}];
int crowdCoat() { return int(floor(tints.w / 16777216.0)); }
vec3 crowdUnpack(float v) {
  vec3 c = vec3(mod(floor(v / 65536.0), 256.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0)) / 255.0;
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
vec3 crowdTint() {
  int s = int(tintSlot + 0.5);
  if (s == 0) return vec3(1.0);
  if (s == 1) return crowdUnpack(tints.x);
  if (s == 2) return crowdUnpack(tints.y);
  if (s == 3) return crowdUnpack(tints.z);
  if (s == 4) return crowdUnpack(tints.w);
  if (s == 5) return crestField[crowdCoat()];
  return crestCharge[crowdCoat()];
}
`;

/** Pack an sRGB '#rrggbb' or 0xrrggbb colour for the `tints` attribute. */
export function packTint(c: string | number): number {
  return typeof c === 'number' ? c : parseInt(c.replace('#', ''), 16);
}

/** 9l: the skin's packed colour with the coat (crest.ts `coatOf`) on top. A float keeps 24 bits, so its blue may be a few steps off: nobody sees it. */
export const withCoat = (skin: number, coat: number): number => skin + coat * 0x1000000;

interface Uniforms {
  crowdBones: { value: THREE.Texture };
  crowdTime: { value: number };
  crowdFps: { value: number };
}

function patch(mat: THREE.Material, u: Uniforms, withNormals: boolean, smooth: boolean, fly: boolean): void {
  if (fly) mat.defines = { ...mat.defines, CROWD_FLY: '' };
  if (smooth) mat.defines = { ...mat.defines, CROWD_SMOOTH: '', FADE_SECONDS: FADE_SECONDS.toFixed(2) };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    if (fly) s.uniforms.uCloth = windUniforms.uCloth;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS}\n${FLY_GLSL}`);
    if (withNormals) {
      Object.assign(s.uniforms, crestUniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${TINT_PARS}`)
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= crowdTint();');
      s.vertexShader = s.vertexShader
        .replace('#include <beginnormal_vertex>', 'crowdSkin = crowdSkinMat();\nvec3 objectNormal = normalize(mat3(crowdSkin) * crowdNormal());')
        .replace('#include <begin_vertex>', 'vec3 transformed = (crowdSkin * vec4(crowdPlace(), 1.0)).xyz;');
    } else {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'crowdSkin = crowdSkinMat();\nvec3 transformed = (crowdSkin * vec4(crowdPlace(), 1.0)).xyz;');
    }
  };
  mat.customProgramCacheKey = () => `crowd-${withNormals ? 'n' : 'd'}${smooth ? '-s' : ''}${fly ? '-f' : ''}`;
}

export interface Crowd {
  mesh: THREE.InstancedMesh;
  data: CrowdData;
  /**
   * Set instance i: world matrix, clip, start time (s), loop, playback rate (round 5: matched to
   * ground speed) and (4b part 2) its four packed tint colours. A clip the file lacks draws its
   * idle. A smooth crowd also takes the frame to fade from (-1 for none) and when the fade began.
   */
  set(i: number, m: THREE.Matrix4, clip: number, start: number, loop: boolean, rate?: number, tints?: ArrayLike<number>, fadeFrom?: number, fadeAt?: number): void;
  /** The frame (counted through the whole file) a clip shows at time `t`. */
  frameAt(clip: number, start: number, loop: boolean, rate: number, t: number): number;
  finish(count: number): void;
  setTime(t: number): void;
  dispose(): void;
}

/** 13: bodies on the same skeleton frames share their materials, so drawing one after another sets up almost nothing. Kept for good: there are about a dozen. */
const shared = new Map<string, { u: Uniforms; mat: THREE.Material; depth: THREE.Material }>();
function sharedMaterials(data: CrowdData, smooth: boolean, fly: boolean, arms: boolean): { u: Uniforms; mat: THREE.Material; depth: THREE.Material } {
  const key = [data.boneTex.uuid, data.fps, smooth, fly, arms].join('|');
  let s = shared.get(key);
  if (!s) {
    const u: Uniforms = { crowdBones: { value: data.boneTex }, crowdTime: { value: 0 }, crowdFps: { value: data.fps } };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    patch(mat, u, true, smooth, fly);
    if (arms) crestedCrowd(mat);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    patch(depth, u, false, smooth, fly);
    shared.set(key, (s = { u, mat, depth }));
  }
  return s;
}

/**
 * 13b: draws one empty body of every kind of crowd shader while the game loads. They were set up as the first banner bearer or
 * the first body of a kind came near: 100 to 200 ms each on a slow Mac.
 */
export function warmCrowds(scene: THREE.Scene, data: CrowdData): void {
  // A bearer's flag, and the coat of arms on shields and flags (bearerFlag.ts, shieldArms.ts): numbers a corner.
  const extras = { fly: 1, arms: 3 };
  for (const smooth of [false, true]) {
    for (const has of [[], ['fly'], ['arms'], ['fly', 'arms']]) {
      const geometry = data.geometry.clone();
      for (const [name, size] of Object.entries(extras)) {
        geometry.deleteAttribute(name);
        if (has.includes(name)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * size), size));
      }
      createCrowd(scene, { ...data, geometry }, 1, true, { smooth });
    }
  }
}

/** `smooth`: blend between frames and fade between clips (villagers), at twice the bone reads per vertex. */
export function createCrowd(scene: THREE.Scene, data: CrowdData, cap: number, shadows: boolean, opts: { smooth?: boolean } = {}): Crowd {
  const smooth = opts.smooth ?? false;
  const geo = data.geometry.clone();
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  anim.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('anim', anim);
  const tints = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  tints.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('tints', tints);
  const ta = tints.array as Float32Array;
  const fade = smooth ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2) : null;
  if (fade) {
    fade.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('fade', fade);
  }
  const { u, mat, depth } = sharedMaterials(data, smooth, !!geo.getAttribute('fly'), !!geo.getAttribute('arms'));
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = depth;
  warm(mesh);
  scene.add(mesh);
  const a = anim.array as Float32Array;
  // 13: a buffer goes to the graphics card only when something in it changed (men standing still cost nothing).
  const M = mesh.instanceMatrix.array as Float32Array;
  let moved = false, acted = false, dyed = false, faded = false;
  const send = (b: THREE.InstancedBufferAttribute, count: number): void => {
    // A range still here was never sent (the mesh was out of sight): keep what it covered.
    const n = Math.max(b.updateRanges[0]?.count ?? 0, count * b.itemSize);
    b.clearUpdateRanges();
    if (n) b.addUpdateRange(0, n);
    b.needsUpdate = true;
  };
  return {
    mesh,
    data,
    set(i, m, clip, start, loop, rate = 1, tint, fadeFrom = -1, fadeAt = 0) {
      if (tint) {
        for (let k = 0; k < 4; k++) {
          const v = Math.fround(tint[k]!);
          if (ta[i * 4 + k] !== v) (ta[i * 4 + k] = v), (dyed = true);
        }
      }
      const el = m.elements;
      for (let k = 0, o = i * 16; k < 16; k++, o++) {
        const v = Math.fround(el[k]!);
        if (M[o] !== v) (M[o] = v), (moved = true);
      }
      const c = data.clips[clip] ?? data.clips[CLIP.idle]!;
      const r = Math.fround(Math.max(0.05, rate)), way = loop ? r : -r, from = Math.fround(start), o = i * 4;
      if (a[o] !== c.start || a[o + 1] !== c.count || a[o + 2] !== from || a[o + 3] !== way) {
        a[o] = c.start;
        a[o + 1] = c.count;
        a[o + 2] = from;
        a[o + 3] = way;
        acted = true;
      }
      if (fade) {
        const f = fade.array, at = Math.fround(fadeAt);
        if (f[i * 2] !== fadeFrom || f[i * 2 + 1] !== at) {
          f[i * 2] = fadeFrom;
          f[i * 2 + 1] = at;
          faded = true;
        }
      }
    },
    frameAt(clip, start, loop, rate, t) {
      const c = data.clips[clip] ?? data.clips[CLIP.idle]!;
      const f = Math.floor(Math.max(0, t - start) * data.fps * Math.max(0.05, rate));
      return c.start + (loop ? f % c.count : Math.min(f, c.count - 1));
    },
    finish(count) {
      mesh.count = count;
      // An empty crowd draws nothing (no state changes or shadow pass for it).
      // (Left visible when empty: `leanScene` skips it, and makes a new one ready.)
      // Upload only the live part of the buffers that changed.
      if (moved) send(mesh.instanceMatrix, count);
      if (acted) send(anim, count);
      if (dyed) send(tints, count);
      if (fade && faded) send(fade, count);
      moved = acted = dyed = faded = false;
    },
    setTime(t) {
      u.crowdTime.value = t;
    },
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mesh.dispose();
    },
  };
}
