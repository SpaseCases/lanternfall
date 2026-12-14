// Animated crowds: one InstancedMesh per character type, skinned on the GPU from a
// bone-matrix texture baked by tools/bake-characters.ts. Each instance picks its clip
// and start time through one vec4 attribute, so a frame costs one matrix write per unit
// and no CPU skinning. Shadows use a depth material with the same patch.

import * as THREE from 'three';

export const CLIP = { idle: 0, walk: 1, run: 2, chop: 3, death: 4, interact: 5 } as const;
export type ClipName = keyof typeof CLIP;

interface ClipInfo {
  name: string;
  start: number;
  count: number;
  seconds: number;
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

/** Reads the layout written by writeCrowdFile in tools/bake-characters.ts. */
export function readCrowdFile(buf: ArrayBuffer): CrowdData {
  const hlen = new DataView(buf).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hlen)));
  const at = (k: string): ArrayBufferView => {
    const [off, bytes, type] = header.layout[k] as [number, number, string];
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
  geo.setIndex(new THREE.BufferAttribute(at('index') as Uint16Array, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
  const frames = at('frames') as Float32Array;
  const total = frames.length / 12 / header.boneCount;
  // RGBA float, 3 texels (rows of a 3×4 matrix) per bone, one row of texels per frame.
  const tex = new THREE.DataTexture(frames, header.boneCount * 3, total, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return { boneCount: header.boneCount, fps: header.fps, clips: header.clips, triangles: header.triangles, geometry: geo, boneTex: tex };
}

export async function loadCrowd(url: string): Promise<CrowdData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return readCrowdFile(await res.arrayBuffer());
}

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
mat4 crowdSkinMat() {
  float f = floor(max(0.0, crowdTime - anim.z) * crowdFps * abs(anim.w));
  f = anim.w > 0.0 ? mod(f, anim.y) : min(f, anim.y - 1.0);
  int fr = int(anim.x + f + 0.5);
  mat4 m = crowdBone(skinBone.x, fr) * skinW.x;
  if (skinW.y > 0.0) m += crowdBone(skinBone.y, fr) * skinW.y;
  return m;
}
`;

interface Uniforms {
  crowdBones: { value: THREE.Texture };
  crowdTime: { value: number };
  crowdFps: { value: number };
}

function patch(mat: THREE.Material, u: Uniforms, withNormals: boolean): void {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS}`);
    if (withNormals) {
      s.vertexShader = s.vertexShader
        .replace('#include <beginnormal_vertex>', 'crowdSkin = crowdSkinMat();\nvec3 objectNormal = normalize(mat3(crowdSkin) * normal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = (crowdSkin * vec4(position, 1.0)).xyz;');
    } else {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'crowdSkin = crowdSkinMat();\nvec3 transformed = (crowdSkin * vec4(position, 1.0)).xyz;');
    }
  };
  mat.customProgramCacheKey = () => (withNormals ? 'crowd-n' : 'crowd-d');
}

export interface Crowd {
  mesh: THREE.InstancedMesh;
  data: CrowdData;
  /** Set instance i: world matrix, clip, start time (s), loop, playback rate (round 5: matched to ground speed). */
  set(i: number, m: THREE.Matrix4, clip: number, start: number, loop: boolean, rate?: number): void;
  finish(count: number): void;
  setTime(t: number): void;
  dispose(): void;
}

export function createCrowd(scene: THREE.Scene, data: CrowdData, cap: number, shadows: boolean): Crowd {
  const u: Uniforms = { crowdBones: { value: data.boneTex }, crowdTime: { value: 0 }, crowdFps: { value: data.fps } };
  const geo = data.geometry.clone();
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  anim.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('anim', anim);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  patch(mat, u, true);
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  if (shadows) {
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    patch(depth, u, false);
    mesh.customDepthMaterial = depth;
  }
  scene.add(mesh);
  const a = anim.array as Float32Array;
  return {
    mesh,
    data,
    set(i, m, clip, start, loop, rate = 1) {
      mesh.setMatrixAt(i, m);
      const c = data.clips[clip]!;
      a[i * 4] = c.start;
      a[i * 4 + 1] = c.count;
      a[i * 4 + 2] = start;
      const r = Math.max(0.05, rate);
      a[i * 4 + 3] = loop ? r : -r;
    },
    finish(count) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      anim.needsUpdate = true;
      // Upload only the live part of the buffers.
      mesh.instanceMatrix.clearUpdateRanges();
      anim.clearUpdateRanges();
      if (count) {
        mesh.instanceMatrix.addUpdateRange(0, count * 16);
        anim.addUpdateRange(0, count * 4);
      }
    },
    setTime(t) {
      u.crowdTime.value = t;
    },
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
      mesh.customDepthMaterial?.dispose();
      mesh.dispose();
    },
  };
}
