// 19: draws what falling.ts keeps: buildings that sink or break up, trees that tip over, road stones and
// dust. A falling building is drawn with the pieces it stood in, all of a kind in one draw, moved by one
// shader (`toppling`): nothing is rebuilt on the CPU while it falls. Render-only.

import * as THREE from 'three';
import { crested } from './crest.ts';
import { cutting } from './city/wallCut.ts';
import { openSky, snowy } from './city/roofSnow.ts';
import { wearing } from './city/wearing.ts';
import type { ModelName } from './city/buildings.ts';
import { CAPS, COLLAPSE, DROP, LIFT, SINKS, STONES, TIP, tipped, type Dirt, type Fall, type Falling, type TreeFall } from './falling.ts';
import { warm } from './lean.ts';

/** One model a building was drawn with, as it last stood. */
export interface Piece { id: number; model: ModelName; matrix: THREE.Matrix4; colour: THREE.Color; wear: number; cut?: [number, number] }
/** A tree as the forest draws it: where, how tall and wide, and its meshes' geometry, material and colour. */
export interface TreeLook { at: THREE.Matrix4; h: number; r: number; parts: { geometry: THREE.BufferGeometry; material: THREE.Material; colour: THREE.Color | null }[] }

const ROOM = 24;
/** Pieces of one model falling at once, at most. */
const MOST = 160;
/** Frames between two models made ready. */
const PREPARE_EVERY = 6;

/** Seconds after which broken pieces sink away, and for how long. */
const SETTLE = 1.45;

/**
 * Moves a falling building's points. `go`: seconds since it began, 1 broken or 0 taken down, a seed, its
 * height. Taken down it shudders and sinks. Broken, each part (`bit`: its middle) drops with its own delay,
 * outward and toward the side the whole thing leans to, turning as it goes, then all of it sinks away.
 */
export function toppling<M extends THREE.Material>(mat: M, key: string): M {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, gl) => {
    before.call(mat, sh, gl);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 bit;
        #ifdef USE_INSTANCING
          attribute vec4 go;
        #endif
        float roll19(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace('#include <project_vertex>', `#ifdef USE_INSTANCING
          if (go.y < 0.5) {
            float k_ = clamp(go.x / ${COLLAPSE.toFixed(2)}, 0.0, 1.0);
            transformed.y -= pow(k_, 1.7) * (go.w + 0.6);
            float shake_ = 0.05 * (1.0 - k_) * min(go.x * 6.0, 1.0);
            transformed.x += sin(go.x * 47.0 + go.z * 9.0) * shake_;
            transformed.z += cos(go.x * 41.0 + go.z * 5.0) * shake_;
          } else {
            float a_ = roll19(bit + go.z), b_ = roll19(bit.zxy + go.z * 2.0), c_ = roll19(bit.yzx + go.z * 3.0);
            float high_ = max(bit.y, 0.05);
            // The top goes a little after the foot gives way.
            float t_ = max(0.0, go.x - a_ * 0.28 - 0.12 * high_ / max(go.w, 1.0));
            float land_ = sqrt(high_ / 4.9);
            float p_ = min(t_ / land_, 1.0);
            float lean_ = go.z * 6.2832;
            vec2 out_ = normalize(bit.xz + vec2(cos(lean_), sin(lean_)) * 0.9 + 0.01) * (0.25 + 0.32 * high_) * (0.5 + b_ * 0.8);
            // Turned about its own middle, round a level line across its way.
            float w_ = p_ * (0.35 + c_ * 1.5);
            vec3 ax_ = normalize(vec3(out_.y, 0.25 * (b_ - 0.5), -out_.x));
            vec3 q_ = transformed - bit;
            q_ = q_ * cos(w_) + cross(ax_, q_) * sin(w_) + ax_ * dot(ax_, q_) * (1.0 - cos(w_));
            transformed = bit + q_;
            transformed.xz += out_ * p_;
            transformed.y -= (high_ - 0.12 - 0.25 * c_) * p_ * p_;
            float s_ = clamp((go.x - ${SETTLE.toFixed(2)}) / ${(COLLAPSE + 0.4 - SETTLE).toFixed(2)}, 0.0, 1.0);
            transformed.y -= s_ * s_ * 3.2;
          }
        #endif
        #include <project_vertex>`);
  };
  const was = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${was.call(mat)}|topple${key}`;
  return mat;
}

/** Each corner's part's middle, from where the parts' triangles end (`hidden.ts`); without that, from metre-and-a-half cubes. */
export function bitsOf(g: THREE.BufferGeometry): THREE.BufferAttribute {
  const pos = g.getAttribute('position').array as Float32Array, out = new Float32Array(pos.length);
  const ends = g.userData.ends as Uint32Array | undefined;
  if (ends) {
    let from = 0;
    for (const end of ends) {
      const a = from * 9, b = end * 9;
      let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = a; i < b; i += 3) {
        x0 = Math.min(x0, pos[i]!); x1 = Math.max(x1, pos[i]!);
        y0 = Math.min(y0, pos[i + 1]!); y1 = Math.max(y1, pos[i + 1]!);
        z0 = Math.min(z0, pos[i + 2]!); z1 = Math.max(z1, pos[i + 2]!);
      }
      for (let i = a; i < b; i += 3) (out[i] = (x0 + x1) / 2), (out[i + 1] = (y0 + y1) / 2), (out[i + 2] = (z0 + z1) / 2);
      from = end;
    }
  } else for (let i = 0; i + 8 < pos.length; i += 9) for (let k = 0; k < 3; k++) {
    const mid = (Math.floor((pos[i + k]! + pos[i + 3 + k]! + pos[i + 6 + k]!) / 3 / 1.5) + 0.5) * 1.5;
    out[i + k] = out[i + 3 + k] = out[i + 6 + k] = mid;
  }
  return new THREE.BufferAttribute(out, 3);
}

/** Where a falling tree stands at its age: `at` (its matrix while it stood) tipped over its foot, `slope` the ground's rise along its way (radians). */
export function treeMatrix(t: TreeFall, at: THREE.Matrix4, slope: number, footY: number, out: THREE.Matrix4): THREE.Matrix4 {
  const over = t.upright ? 0 : tipped(t.age);
  const sinkFrom = t.upright ? 0 : TIP + t.lies, sinks = t.upright ? TIP + SINKS : SINKS;
  const k = Math.min(1, Math.max(0, (t.age - sinkFrom) / sinks));
  const x = at.elements[12]!, y = at.elements[13]!, z = at.elements[14]!;
  // It shrinks as it goes, so it's never longer than the ground it has.
  const small = 1 - (1 - t.shrink) * Math.min(1, over * 1.6);
  // Off a building's ground quickly, while that is still coming down on it.
  const out_ = t.shift * Math.min(1, t.age / 0.45);
  out.copy(at).setPosition(0, 0, 0);
  out.premultiply(M.makeScale(small, small, small));
  if (over > 0) out.premultiply(M.makeRotationAxis(V.set(t.dz, 0, -t.dx), over * (Math.PI / 2 - slope - 0.05)));
  const down = t.upright ? k * k * (t.h + 0.5) : k * k * 3;
  return out.setPosition(x + t.dx * out_, y + (footY - y) * Math.min(1, t.age / 0.45) * (t.shift > 0 ? 1 : 0) - down, z + t.dz * out_);
}
const M = new THREE.Matrix4();
const V = new THREE.Vector3();

export interface FallingView {
  /** `pieces`: what the buildings that have just begun to fall were drawn with. */
  update(f: Falling, pieces: Piece[], winter: boolean): void;
  /** Makes ready one more of the models standing in the town, every few frames: ten at once when they fall made a long frame. */
  prepare(standing: () => Iterable<ModelName>): void;
  /** Pieces, trees, stones and puffs drawn (dev hook, tests). */
  counts(): { pieces: number; trees: number; stones: number; puffs: number };
}

const DIRT: Record<Dirt, number> = { earth: 0xb09a78, stone: 0xb9b3a6, wood: 0xbfa888, leaf: 0x8a8f5a };
const SNOWY = new THREE.Color(0xe9edf2);

export function createFallingView(scene: THREE.Object3D, ground: (x: number, z: number) => number, geometry: (m: ModelName) => THREE.BufferGeometry, tree: (k: number) => TreeLook | null): FallingView {
  // One material for every model: what a model lacks (wear, a wall's cut ends, a crest) reads as nought.
  const mat = toppling(snowy(crested(wearing(cutting(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), 'Fall'), 'Fall'))), '');
  const shadow = toppling(wearing(cutting(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), 'FallShadow'), 'FallShadow'), 'Shadow');
  interface Kind { mesh: THREE.InstancedMesh; of: THREE.BufferGeometry; go: THREE.InstancedBufferAttribute; wear: THREE.InstancedBufferAttribute; cut: THREE.InstancedBufferAttribute; top: number; live: { p: Piece; f: Fall }[] }
  const kinds = new Map<string, Kind>();
  const makeKind = (of: THREE.BufferGeometry, cap: number): Kind => {
    openSky(of);
    // The model's own buffers, already on the card, and this mesh's numbers per piece.
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(of.attributes)) if (!(a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) g.setAttribute(name, a);
    if (of.index) g.setIndex(of.index);
    g.setAttribute('bit', of.index ? new THREE.BufferAttribute(new Float32Array(of.getAttribute('position').count * 3), 3) : bitsOf(of));
    const own = (n: number, name: string): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    const mesh = new THREE.InstancedMesh(g, mat, cap);
    mesh.customDepthMaterial = shadow;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.setColorAt(0, new THREE.Color(0xffffff));
    scene.add(mesh);
    of.computeBoundingBox();
    return { mesh, of, go: own(4, 'go'), wear: own(1, 'wear'), cut: own(2, 'cut'), top: of.boundingBox!.max.y, live: [] };
  };
  const drop = (name: string, k: Kind): void => {
    scene.remove(k.mesh);
    k.mesh.dispose();
    kinds.delete(name);
  };
  // The shaders are made while the town loads, not when the first building falls.
  const first = makeKind(new THREE.BoxGeometry(1, 1, 1).toNonIndexed().setAttribute('color', new THREE.BufferAttribute(new Float32Array(108).fill(1), 3)), 1);
  warm(first.mesh);

  const dustMat = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.8, depthWrite: false });
  dustMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float thin;\nvarying float vThin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvThin = thin;');
    // Soft at its edge: thinner where it is seen at a slant.
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThin;').replace('#include <opaque_fragment>', 'diffuseColor.a *= vThin * smoothstep(0.05, 0.75, abs(dot(normal, normalize(vViewPosition))));\n#include <opaque_fragment>');
  };
  dustMat.customProgramCacheKey = () => 'dust19';
  const dustGeo = new THREE.IcosahedronGeometry(1, 2);
  const thin = new THREE.InstancedBufferAttribute(new Float32Array(CAPS.puffs), 1);
  thin.setUsage(THREE.DynamicDrawUsage);
  dustGeo.setAttribute('thin', thin);
  const dust = new THREE.InstancedMesh(dustGeo, dustMat, CAPS.puffs);
  const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), CAPS.stones);
  for (const m of [dust, stones]) {
    m.frustumCulled = false;
    m.count = 0;
    m.setColorAt(0, new THREE.Color(0xffffff));
    warm(m);
    scene.add(m);
  }
  stones.castShadow = true;

  // Trees: one mesh per crown or trunk the forest draws, with its own geometry and material.
  const looks = new Map<TreeFall, { look: TreeLook; slope: number; foot: number }>();
  const treeMeshes = new Map<string, THREE.InstancedMesh>();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), size = new THREE.Vector3(), c = new THREE.Color(), axis = new THREE.Vector3();
  let drawn = 0;
  /** How tall a falling building is over its foot: all its pieces sink by the same. */
  const talls = new WeakMap<Fall, { foot: number; top: number }>();

  const drawBuildings = (f: Falling, pieces: Piece[]): void => {
    if (pieces.length) {
      const by = new Map(f.gone.map((g) => [g.id, g]));
      for (const p of pieces) {
        const fall = by.get(p.id);
        if (!fall) continue;
        const of = geometry(p.model);
        let k = kinds.get(p.model);
        if (k && k.of !== of) drop(p.model, k), (k = undefined);
        if (k && k.live.length >= k.mesh.instanceMatrix.count && k.live.length < MOST) {
          const live = k.live;
          drop(p.model, k);
          k = makeKind(of, Math.min(MOST, live.length * 2));
          k.live = live;
          kinds.set(p.model, k);
        }
        if (!k) kinds.set(p.model, (k = makeKind(of, ROOM)));
        if (k.live.length >= MOST) k.live.shift();
        k.live.push({ p, f: fall });
        const y = p.matrix.elements[13]!, tall = talls.get(fall) ?? { foot: y, top: y };
        tall.foot = Math.min(tall.foot, y);
        tall.top = Math.max(tall.top, y + k.top);
        talls.set(fall, tall);
      }
    }
    if (!drawn && !pieces.length) return;
    const on = new Set(f.falls);
    drawn = 0;
    for (const k of kinds.values()) {
      if (!k.live.length && !k.mesh.count) continue;
      k.live = k.live.filter((l) => on.has(l.f));
      k.mesh.count = k.live.length;
      drawn += k.live.length;
      if (!k.live.length) continue;
      for (const [i, { p, f: fall }] of k.live.entries()) {
        k.mesh.setMatrixAt(i, p.matrix);
        k.mesh.setColorAt(i, p.colour);
        k.go.setXYZW(i, Math.max(0, fall.age), fall.broke ? 1 : 0, fall.seed, talls.get(fall)!.top - talls.get(fall)!.foot);
        k.wear.setX(i, p.wear);
        k.cut.setXY(i, p.cut?.[0] ?? 0, p.cut?.[1] ?? 0);
      }
      k.mesh.instanceMatrix.needsUpdate = true;
      k.mesh.instanceColor!.needsUpdate = true;
      k.go.needsUpdate = k.wear.needsUpdate = k.cut.needsUpdate = true;
    }
  };

  const drawTrees = (f: Falling): void => {
    if (!f.trees.length && !looks.size) return;
    for (const mesh of treeMeshes.values()) mesh.count = 0;
    const on = new Set(f.trees);
    for (const t of looks.keys()) if (!on.has(t)) looks.delete(t);
    for (const t of f.trees) {
      let l = looks.get(t);
      if (!l) {
        const look = tree(t.k);
        if (!look) continue;
        const x = t.x + t.dx * t.shift, z = t.z + t.dz * t.shift, len = t.h * t.shrink, foot = ground(x, z);
        l = { look: { ...look, at: look.at.clone() }, slope: Math.atan2(ground(x + t.dx * len, z + t.dz * len) - foot, len), foot };
        looks.set(t, l);
      }
      treeMatrix(t, l.look.at, l.slope, l.foot, m4);
      for (const part of l.look.parts) {
        const key = `${part.geometry.uuid}|${part.material.uuid}`;
        let mesh = treeMeshes.get(key);
        if (!mesh) {
          mesh = new THREE.InstancedMesh(part.geometry, part.material, CAPS.trees);
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          mesh.count = 0;
          if (part.colour) mesh.setColorAt(0, part.colour);
          treeMeshes.set(key, mesh);
          scene.add(mesh);
        }
        mesh.setMatrixAt(mesh.count, m4);
        if (part.colour && mesh.instanceColor) mesh.setColorAt(mesh.count, part.colour), (mesh.instanceColor.needsUpdate = true);
        mesh.count++;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    // A crown the forest has made anew (another quality): its old mesh goes once nothing uses it.
    if (!f.trees.length) for (const [key, mesh] of treeMeshes) scene.remove(mesh), mesh.dispose(), treeMeshes.delete(key);
  };

  let wait = 0;
  return {
    prepare(standing) {
      if (drawn || --wait > 0) return;
      for (const m of standing()) {
        const of = geometry(m), k = kinds.get(m);
        if (k?.of === of) continue;
        if (k) drop(m, k);
        const made = makeKind(of, ROOM);
        kinds.set(m, made);
        warm(made.mesh);
        wait = PREPARE_EVERY;
        return;
      }
      wait = PREPARE_EVERY * 10;
    },
    counts: () => ({ pieces: drawn, trees: looks.size, stones: stones.count, puffs: dust.count }),
    update(f, pieces, winter) {
      drawBuildings(f, pieces);
      drawTrees(f);
      if (f.stones.length || stones.count) {
        let n = 0;
        for (const s of f.stones) {
          const t = s.age;
          // Dropped like a building; taken up, they hop out and fall back.
          const y = s.up ? Math.max(0, t * (2.6 + s.seed * 2.4) - 4.9 * 1.6 * t * t) : LIFT * 0.7 * Math.max(0, 1 - (t / (DROP * (0.8 + s.seed * 0.5))) ** 2);
          const r = (s.cobble ? 0.17 : 0.1) * (0.7 + s.seed * 0.7) * Math.min(1, (STONES - t) * 5);
          axis.set(s.seed - 0.5, 0.4, 0.5 - s.seed).normalize();
          stones.setMatrixAt(n, m4.compose(pos.set(s.x, ground(s.x, s.z) + 0.04 + y, s.z), q.setFromAxisAngle(axis, s.seed * 9 + (y > 0 ? t * 6 : 0)), size.set(r, r * 0.75, r)));
          stones.setColorAt(n++, c.setHex(s.cobble ? 0x94918a : 0x9a8a6d).multiplyScalar(0.8 + s.seed * 0.35));
        }
        stones.count = n;
        stones.instanceMatrix.needsUpdate = true;
        stones.instanceColor!.needsUpdate = true;
      }
      if (f.puffs.length || dust.count) {
        let n = 0;
        for (const p of f.puffs) {
          if (p.age <= 0) continue;
          const k = p.age / p.life, out = 1 - (1 - k) ** 3, r = p.r * (0.35 + 0.95 * Math.sqrt(k));
          const x = p.x + Math.cos(p.way) * p.far * out, z = p.z + Math.sin(p.way) * p.far * out;
          dust.setMatrixAt(n, m4.compose(pos.set(x, ground(x, z) + p.y + r * 0.45 + p.rise * out, z), q.identity(), size.set(r, r * 0.78, r)));
          c.setHex(DIRT[p.dirt]);
          if (winter) c.lerp(SNOWY, 0.65);
          dust.setColorAt(n, c);
          thin.setX(n++, Math.min(1, p.age * 9) * (1 - k) ** 1.2);
        }
        dust.count = n;
        dust.instanceMatrix.needsUpdate = true;
        dust.instanceColor!.needsUpdate = true;
        thin.needsUpdate = true;
      }
    },
  };
}
