// 9u: what a building reaches, drawn on the ground (render-only): a soft fill with a clear edge, one
// colour per kind (ui/reachWords.ts). A building's first reach is filled, its others are dashed rings;
// standing buildings of the kind being placed show theirs faintly. Reaches of one kind that overlap are
// drawn as one shape with one outline (owner: "way too many overlapping lines"). The ground's own
// quads, a little lifted, carry it, and the shape is worked out per pixel on square blocks of ground, so
// the edge is stepped like the pixel look and right on any slope. A second, fainter pass draws the edge where trees or houses hide it.

import * as THREE from 'three';
import { GRID, TILE } from '../sim/config.ts';
import type { Reach, ReachWhat } from '../sim/reach.ts';
import { REACH_LOOK } from '../ui/reachWords.ts';
import { groundAt, splitAD } from './city/terrain.ts';

const LIFT = 0.12;
/** The edge line's width (m), and at least this many pixels. */
const EDGE = 0.45;
const EDGE_PX = 1.6;
/** The rings are drawn in square blocks of ground, like the pixel look: the smallest (m), doubled as the
 * view pulls back so a block stays a few screen pixels, up to the largest. */
const BLOCK = 0.5;
const BLOCK_PX = 2;
const BLOCK_MAX = 2;
/** Strength of [fill, edge]: what is placed or picked, its further rings, and the others of its kind. */
const FULL = [0.08, 0.95] as const;
const MORE = [0, 0.75] as const;
const FAINT = [0.03, 0.4] as const;
/** With a reach wider than this (m), quads away from the edge are twice the size. */
const WIDE = 50;
/** Reaches one shape can be made of (a town's lamps are the most there are). */
const MOST = 128;

export interface ReachView {
  /** `main`: what is placed or picked; `others`: the first reach of others of its kind. `land`: changes with the valley. */
  update(main: readonly Reach[], others: readonly Reach[], land: number): void;
}

/** How far a point is outside a reach (m; negative inside). The shader's `outside` is the same sum, taken at a block's middle. */
function outside(r: Reach, x: number, z: number): number {
  const d = r.square ? Math.max(Math.abs(x - r.x), Math.abs(z - r.z)) : Math.hypot(x - r.x, z - r.z);
  return r.min > 0 ? Math.max(d - r.r, r.min - d) : d - r.r;
}

/** The ground's quads under these reaches together, each once; without `fill` only those by the edge. */
function drape(list: readonly Reach[], fill: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const done = new Set<number>();
  const step = list.some((r) => r.r > WIDE) ? 2 : 1;
  const quad = (i: number, j: number, n: number): void => {
    const [x0, x1, z0, z1] = [i * TILE, (i + n) * TILE, j * TILE, (j + n) * TILE];
    const [a, b, c, d] = [groundAt(x0, z0), groundAt(x1, z0), groundAt(x0, z1), groundAt(x1, z1)];
    const at = pos.length / 3;
    pos.push(x0, a + LIFT, z0, x1, b + LIFT, z0, x0, c + LIFT, z1, x1, d + LIFT, z1);
    if (splitAD(a, b, c, d)) idx.push(at, at + 2, at + 3, at, at + 3, at + 1);
    else idx.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
  };
  const half = step * TILE * 0.71 + 1.5;
  for (const r of list) {
    const lo = (v: number): number => Math.max(0, Math.floor((v - r.r - 1) / TILE / step) * step);
    const hi = (v: number): number => Math.min(GRID, Math.ceil((v + r.r + 1) / TILE));
    for (let j = lo(r.z); j < hi(r.z); j += step) {
      for (let i = lo(r.x); i < hi(r.x); i += step) {
        const [x, z] = [(i + step / 2) * TILE, (j + step / 2) * TILE];
        if (outside(r, x, z) > half || done.has(j * GRID + i)) continue;
        done.add(j * GRID + i);
        const deep = list.some((o) => outside(o, x, z) < -half);
        if (deep && !fill) continue;
        if (deep) quad(i, j, step);
        else for (let b = j; b < Math.min(GRID, j + step); b++) for (let a = i; a < Math.min(GRID, i + step); a++) quad(a, b, 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** One shape's own numbers: per reach (x, z, r, min), r below 0 for a square; how many; [fill, edge, dashed]. */
interface Shape {
  uReach: { value: THREE.Vector4[] };
  uCount: { value: number };
  uLook: { value: THREE.Vector3 };
}

/** `behind`: the pass for what something hides: the edge alone, fainter. */
function reachMaterial(behind: boolean, shape: Shape): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, depthFunc: behind ? THREE.GreaterDepth : THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shape);
    sh.vertexShader = 'varying vec2 vAt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAt = position.xz;');
    sh.fragmentShader = `varying vec2 vAt;
uniform vec4 uReach[${MOST}];
uniform int uCount;
uniform vec3 uLook;
float outside(vec4 r, vec2 at) {
  vec2 off = at - r.xy;
  float d = r.z < 0.0 ? max(abs(off.x), abs(off.y)) : length(off);
  float o = d - abs(r.z);
  return r.w > 0.0 ? max(o, r.w - d) : o;
}
` + sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
  float px = max(length(fwidth(vAt)) * 0.7, 1e-4);
  float block = clamp(${BLOCK.toFixed(2)} * exp2(ceil(log2(px * ${BLOCK_PX.toFixed(1)} / ${BLOCK.toFixed(2)}))), ${BLOCK.toFixed(2)}, ${BLOCK_MAX.toFixed(1)});
  vec2 at = (floor(vAt / block) + 0.5) * block;
  float away = 1e6;
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= uCount) break;
    away = min(away, outside(uReach[i], at));
  }
  float wide = max(max(${EDGE.toFixed(2)}, ${EDGE_PX.toFixed(1)} * px), block * 1.2);
  float inside = step(away, 0.0);
  float line = inside * step(-wide, away);
  vec2 from = at - uReach[0].xy;
  if (uLook.z > 0.5) line *= step(fract(atan(from.y, from.x) / 6.2831853 * floor(uReach[0].z * 1.6)), 0.6);
  gl_FragColor.a = ${behind ? 'line * uLook.y * 0.4' : 'max(inside * uLook.x, line * uLook.y)'};
  if (gl_FragColor.a < 0.004) discard;`);
  };
  mat.customProgramCacheKey = () => `reach-${behind}`;
  return mat;
}

/** One shape on the ground, made again only when its reaches change. */
function createShape(scene: THREE.Scene): { set(list: readonly Reach[], look: readonly [number, number], dash: boolean, land: number, order: number): void; hide(): void } {
  const shape: Shape = { uReach: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uCount: { value: 0 }, uLook: { value: new THREE.Vector3() } };
  const mats = [reachMaterial(false, shape), reachMaterial(true, shape)];
  const meshes = mats.map((m) => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  let was = '';
  return {
    set(all, look, dash, land, order) {
      const list = all.slice(0, MOST);
      for (const m of meshes) {
        m.visible = true;
        m.renderOrder = order;
      }
      shape.uLook.value.set(look[0], look[1], dash ? 1 : 0);
      const key = `${land}|${look[0] > 0}` + list.map((r) => `|${r.what},${r.x},${r.z},${r.r},${r.min}`).join('');
      if (key === was) return;
      was = key;
      list.forEach((r, i) => shape.uReach.value[i]!.set(r.x, r.z, r.square ? -r.r : r.r, r.min));
      shape.uCount.value = list.length;
      for (const m of mats) m.color.setHex(REACH_LOOK[list[0]!.what].colour);
      meshes[0]!.geometry.dispose();
      const g = drape(list, look[0] > 0);
      for (const m of meshes) m.geometry = g;
    },
    hide() {
      for (const m of meshes) m.visible = false;
    },
  };
}

/** Reaches sorted by what they are, in the order they come. */
function byKind(list: readonly Reach[]): Reach[][] {
  const kinds = new Map<ReachWhat, Reach[]>();
  for (const r of list) {
    const k = kinds.get(r.what);
    if (k) k.push(r);
    else kinds.set(r.what, [r]);
  }
  return [...kinds.values()];
}

export function createReachView(scene: THREE.Scene): ReachView {
  const layer = (order: number): ((kinds: Reach[][], look: (i: number) => readonly [number, number], land: number) => void) => {
    const shapes: ReturnType<typeof createShape>[] = [];
    return (kinds, look, land) => {
      kinds.forEach((k, i) => (shapes[i] ??= createShape(scene)).set(k, look(i), order > 1 && i > 0, land, order));
      for (const s of shapes.slice(kinds.length)) s.hide();
    };
  };
  const faint = layer(1);
  const full = layer(2);
  return {
    update(main, others, land) {
      faint(byKind(others), () => FAINT, land);
      full(byKind(main), (i) => (i ? MORE : FULL), land);
    },
  };
}
