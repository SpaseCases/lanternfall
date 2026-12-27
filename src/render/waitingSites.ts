// 18: the sites that wait their turn: each one's own shape, gray and see-through, with its place in
// the line over it on a round scrap of paper (owner). The shapes are laid out again only when the line
// or the town changes, one draw for each model among them; the marks are one draw, face the camera and
// keep about one size on the screen, like the mark of a road that's cut (cutMarks.ts).

import * as THREE from 'three';
import { BUILDINGS, GRID, TILE } from '../sim/config.ts';
import type { SimState, Waiting } from '../sim/types.ts';
import { MODELS, type ModelName } from './city/buildings.ts';
import { groundAt } from './city/terrain.ts';
import { addCut, cutting, isSpan } from './city/wallCut.ts';
import { visibleGeometry } from './hidden.ts';
import { sitePieces, wallSitePieces, type SitePiece } from './siteModels.ts';

/** The gray of what will have to wait: here, and on the ghost in hand. */
export const WAIT_GRAY = 0xa6a6a1;
/** Marks drawn at most: the front of the line. */
const CAP = 256;
/** Half a mark's width on the screen, as a share of how far off it is, and the least and most that may be (m). */
const SIZE = 0.019;
const LEAST = 0.45;
const MOST = 3;
/** Zoomed out further than this (m) the marks go. */
const MARKS_TO = 260;

// ---------- the numbers: drawn as strokes, since a mark is only shapes ----------

type P = [number, number];
/** Part of an oval round (cx, cy), from angle a0 to a1 (degrees, 0 to the right, up is 90). */
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number): P[] => {
  const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 24));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
};
/** Each digit's strokes, in a box 0.6 wide and 1 high round the middle. */
const DIGITS: P[][][] = [
  [arc(0, 0, 0.27, 0.43, 0, 360)],
  [[[-0.17, 0.26], [0.03, 0.43], [0.03, -0.43]]],
  [[...arc(0, 0.17, 0.25, 0.26, 165, -35), [-0.27, -0.43], [0.28, -0.43]]],
  [arc(-0.01, 0.215, 0.23, 0.215, 150, -90), arc(-0.01, -0.215, 0.27, 0.215, 90, -150)],
  [[[0.12, -0.43], [0.12, 0.43], [-0.28, -0.17], [0.3, -0.17]]],
  [[[0.23, 0.43], [-0.19, 0.43], [-0.22, 0.05], ...arc(-0.01, -0.14, 0.27, 0.29, 120, -145)]],
  [[[0.17, 0.43], ...arc(0, -0.16, 0.26, 0.27, 145, 180)], arc(0, -0.16, 0.26, 0.27, 0, 360)],
  [[[-0.26, 0.43], [0.27, 0.43], [-0.07, -0.43]]],
  [arc(0, 0.215, 0.21, 0.215, 0, 360), arc(0, -0.215, 0.26, 0.215, 0, 360)],
  [arc(0, 0.16, 0.26, 0.27, 0, 360), [...arc(0, 0.16, 0.26, 0.27, 0, -35), [-0.17, -0.43]]],
];
const THICK = 0.082;
/** A digit's half height on the mark, and the space each takes. */
const TALL = 1.12;
const SLOT = 0.74;

/** The mark: a dark rim, a gray ring, paper, and every digit in each of three places; the shader keeps the ones that spell the place in line. */
function markGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const glyph: number[] = [];
  const add = (hex: number, z: number, g: number, shape: THREE.BufferGeometry): void => {
    const c = new THREE.Color(hex);
    const p = shape.toNonIndexed().getAttribute('position');
    for (let i = 0; i < p.count; i++) (pos.push(p.getX(i), p.getY(i), z), col.push(c.r, c.g, c.b), glyph.push(g));
  };
  add(0x1d130c, 0, -1, new THREE.CircleGeometry(1, 28));
  add(0x8d8a80, 0.002, -1, new THREE.CircleGeometry(0.92, 28));
  add(0xe2cf9f, 0.004, -1, new THREE.CircleGeometry(0.79, 28));
  for (let slot = 0; slot < 3; slot++) DIGITS.forEach((strokes, d) => {
    for (const line of strokes) line.forEach(([x, y], i) => {
      add(0x24160d, 0.006, slot * 10 + d, new THREE.CircleGeometry(THICK, 8).translate(x, y, 0));
      const to = line[i + 1];
      if (!to) return;
      const long = Math.hypot(to[0] - x, to[1] - y);
      add(0x24160d, 0.006, slot * 10 + d, new THREE.PlaneGeometry(long, THICK * 2).rotateZ(Math.atan2(to[1] - y, to[0] - x)).translate((x + to[0]) / 2, (y + to[1]) / 2, 0));
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('glyph', new THREE.Float32BufferAttribute(glyph, 1));
  return g;
}

const GLYPHS = `vec3 transformed = position;
if (glyph >= 0.0) {
  float slot = floor(glyph / 10.0 + 0.001);
  float many = place > 99.5 ? 3.0 : place > 9.5 ? 2.0 : 1.0;
  float digit = floor(mod(floor(place / pow(10.0, many - 1.0 - slot) + 0.001), 10.0) + 0.5);
  float k = ${TALL.toFixed(2)} * (many < 1.5 ? 1.0 : many < 2.5 ? 0.78 : 0.56);
  bool on = slot < many - 0.5 && abs(digit - (glyph - slot * 10.0)) < 0.5;
  transformed = on ? vec3((position.x + (slot - (many - 1.0) * 0.5) * ${SLOT.toFixed(2)}) * k, position.y * k, position.z) : vec3(0.0);
}`;

function markMaterial(): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glyph;\nattribute float place;').replace('#include <begin_vertex>', GLYPHS);
  };
  mat.customProgramCacheKey = () => 'linePlace';
  return mat;
}

// ---------- the view ----------

export interface WaitingSites {
  /** `hidden`: in first person, where nothing stands there yet. */
  update(s: SimState, camera: THREE.PerspectiveCamera, hidden: boolean): void;
}

/** Where a site's mark hangs: over the middle of a building, or the middle tile of what's left of a wall (m). */
function middleOf(w: Waiting): [number, number] {
  if (w.kind !== 'wall') return [w.x * TILE + (BUILDINGS[w.kind].size * TILE) / 2, w.y * TILE + (BUILDINGS[w.kind].size * TILE) / 2];
  const t = w.tiles[Math.floor(w.tiles.length / 2)] ?? 0;
  return [((t % GRID) + 0.5) * TILE, (Math.floor(t / GRID) + 0.5) * TILE];
}

export function createWaitingSites(scene: THREE.Scene): WaitingSites {
  const plain = new THREE.MeshLambertMaterial({ color: WAIT_GRAY, transparent: true, opacity: 0.55 });
  const cut = cutting(new THREE.MeshLambertMaterial({ color: WAIT_GRAY, transparent: true, opacity: 0.55 }), 'Waiting');
  const group = new THREE.Group();
  scene.add(group);
  const meshes = new Map<ModelName, THREE.InstancedMesh>();
  const tops = new Map<ModelName, number>();
  const topOf = (model: ModelName): number => tops.get(model) ?? 4;

  const marks = new THREE.InstancedMesh(markGeometry(), markMaterial(), CAP);
  const place = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
  marks.geometry.setAttribute('place', place);
  marks.frustumCulled = false;
  marks.renderOrder = 7;
  marks.count = 0;
  group.add(marks);

  const meshOf = (model: ModelName, n: number): THREE.InstancedMesh => {
    const had = meshes.get(model);
    if (had && had.instanceMatrix.count >= n) return had;
    const cap = Math.max(8, n * 2);
    const g = had?.geometry ?? visibleGeometry(MODELS[model].parts);
    if (!tops.has(model)) (g.computeBoundingBox(), tops.set(model, g.boundingBox!.max.y));
    if (isSpan(model)) addCut(g, cap);
    const mesh = new THREE.InstancedMesh(g, isSpan(model) ? cut : plain, cap);
    mesh.renderOrder = 2;
    mesh.count = 0;
    if (had) (group.remove(had), had.dispose());
    group.add(mesh);
    meshes.set(model, mesh);
    return mesh;
  };

  let of: SimState | null = null;
  let key = '';
  let line: { x: number; y: number; z: number }[] = [];
  const layout = (s: SimState): void => {
    const by = new Map<ModelName, SitePiece[]>();
    const put = (list: SitePiece[]): void => {
      for (const p of list) by.set(p.model, [...(by.get(p.model) ?? []), p]);
    };
    const own = s.waiting.map((w) => (w.kind === 'wall' ? [] : sitePieces(s, w)));
    own.forEach(put);
    put(wallSitePieces(s));
    for (const [model, mesh] of meshes) if (!by.has(model)) (mesh.count = 0), (mesh.visible = false);
    for (const [model, list] of by) {
      const mesh = meshOf(model, list.length);
      list.forEach((p, i) => {
        mesh.setMatrixAt(i, p.m);
        if (p.cut) (mesh.geometry.getAttribute('cut') as THREE.InstancedBufferAttribute).setXY(i, ...p.cut).needsUpdate = true;
      });
      mesh.count = list.length;
      mesh.visible = true;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    line = s.waiting.slice(0, CAP).map((w, i) => {
      const [x, z] = middleOf(w);
      const tall = w.kind === 'wall' ? (w.grade ? 4.2 : 3.2) : Math.max(...own[i]!.map((p) => topOf(p.model)));
      return { x, y: groundAt(x, z) + tall + 0.6, z };
    });
  };

  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  return {
    update(s, camera, hidden) {
      group.visible = !hidden && s.waiting.length > 0;
      if (!group.visible) return;
      const now = `${s.gridRev}|${s.roadRev}`;
      if (s !== of || now !== key) (of = s), (key = now), layout(s);
      let n = 0;
      line.forEach((c, i) => {
        at.set(c.x, c.y, c.z);
        const far = at.distanceTo(camera.position);
        if (far > MARKS_TO) return;
        const r = Math.min(MOST, Math.max(LEAST, far * SIZE));
        at.y += r;
        place.setX(n, i + 1);
        marks.setMatrixAt(n++, m.compose(at, camera.quaternion, size.setScalar(r)));
      });
      marks.count = n;
      marks.visible = n > 0;
      if (n) (marks.instanceMatrix.needsUpdate = true), (place.needsUpdate = true);
    },
  };
}
