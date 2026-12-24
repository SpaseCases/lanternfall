// 7c: software renders (no browser) of walls and gates, drawn by the game's own town view
// (src/render/townView.ts: the same models, arms and turns), on the plain land with flat-shaded
// ground (green; drawn roads as gravel). Checks shapes, joins and placement, not the game's look
// (no textures, shadows, fog or outlines). Writes into outDir:
//   walls-palisade.png  a log palisade: straight, diagonal and corner runs, close up and from above
//   walls-stone.png     the same in stone
//   gates.png           a timber gate open and shut, a stone gatehouse open and shut
//   gate-wood.png       the timber gate close: shut from the road and the town side, and open
//   towers-*.png        towers clipped onto palisade and stone walls: straight, corner, 45°, from above
//   tower-lookout.png   a tower on its own: the wooden fire lookout
//   road-gate.png       a road dragged across a palisade, which left a gate there
//   ghost.png           placing a house: allowed (green), turned with Z, blocked (red); a palisade and a stone drag
//   ghost-road.png      a road drag across a palisade: the gate it will leave (yellow)
//
//   node tools/wall-preview.ts [outDir=milestones/7c-shots]

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { BUILDINGS, GRID, TILE } from '../src/sim/config.ts';
import { buildProblem } from '../src/sim/build.ts';
import { tileIndex } from '../src/sim/grid.ts';
import { clearDeposits, clearTrees } from '../src/sim/nodes.ts';
import { finishAll } from '../src/sim/economy.ts';
import { roadMask } from '../src/sim/roads.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { RING, testTown } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';
import { createTownView, footingSpan, townOf } from '../src/render/townView.ts';
import { terrainHeight } from '../src/render/city/terrain.ts';
import { HOMES, MODELS } from '../src/render/city/buildings.ts';
import { buildGeometry } from '../src/render/props.ts';
import { Canvas, drawObject, sheet, toBytes, writePng } from './weapon-preview.ts';
import { wallPieces } from '../src/render/wallRuns.ts';
import { cutGeometry, pieceMatrix } from '../src/render/city/wallCut.ts';
import { wallPlan } from '../src/sim/build.ts';
import { roadPlan } from '../src/sim/roads.ts';
import { roadGateTiles } from '../src/sim/walls.ts';

const W = 640;
const H = 420;
const SS = 2;
type Img = { w: number; h: number; px: Uint8Array };

const B = GRID / 2 + 24; // clear of the keep

/** A plain town (no land rules, no trees or deposits) with every piece the shots need, built. */
export function wallTown(): SimState {
  const s = createState(1, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  clearTrees(s, 0, 0, GRID, GRID);
  s.wood = 1e6;
  s.stone = 1e6;
  s.nextRaid = 1e9;
  const runs = (ox: number, oy: number, grade: number) => [
    // straight
    { t: 'wall' as const, x0: ox, y0: oy, x1: ox + 7, y1: oy, grade },
    // diagonal (45°) and a shallow slope
    { t: 'wall' as const, x0: ox, y0: oy + 4, x1: ox + 6, y1: oy + 10, grade },
    { t: 'wall' as const, x0: ox + 9, y0: oy + 4, x1: ox + 17, y1: oy + 8, grade },
    // corner
    { t: 'wall' as const, x0: ox + 10, y0: oy, x1: ox + 15, y1: oy, grade },
    { t: 'wall' as const, x0: ox + 15, y0: oy, x1: ox + 15, y1: oy - 4, grade },
  ];
  step(s, [...runs(B, B, 0), ...runs(B, B + 30, 1)]);
  // Gates: two timber, two to be gatehouses.
  const gy = B + 60;
  step(s, [{ t: 'wall', x0: B, y0: gy, x1: B + 24, y1: gy }]);
  step(s, [
    { t: 'build', kind: 'gate', x: B + 3, y: gy },
    { t: 'build', kind: 'gate', x: B + 9, y: gy },
    { t: 'build', kind: 'gate', x: B + 15, y: gy },
    { t: 'build', kind: 'gate', x: B + 21, y: gy },
  ]);
  finishAll(s);
  step(s, [{ t: 'upgrade', x: B + 15, y: gy }, { t: 'upgrade', x: B + 21, y: gy }]);
  // A road dragged across a palisade.
  const ry = B + 80;
  step(s, [{ t: 'wall', x0: B, y0: ry, x1: B + 12, y1: ry }]);
  finishAll(s);
  step(s, [{ t: 'road', x0: B + 6, y0: ry - 8, x1: B + 6, y1: ry + 8 }]);
  // The ghost shots: a wall run and a house to bump into.
  const hy = B + 100;
  step(s, [{ t: 'wall', x0: B, y0: hy, x1: B + 10, y1: hy }]);
  finishAll(s);
  // Round 3: towers clipped onto walls: on a straight run, on a corner and on a 45° run.
  const ty = B + 120;
  for (const [ox, grade] of [[B, 0], [B + 30, 1]] as const) {
    step(s, [
      { t: 'wall', x0: ox, y0: ty, x1: ox + 12, y1: ty, grade },
      { t: 'wall', x0: ox + 12, y0: ty, x1: ox + 12, y1: ty - 6, grade },
      { t: 'wall', x0: ox, y0: ty + 4, x1: ox + 6, y1: ty + 10, grade },
    ]);
    finishAll(s);
    step(s, [{ t: 'build', kind: 'tower', x: ox + 5, y: ty }, { t: 'build', kind: 'tower', x: ox + 12, y: ty }, { t: 'build', kind: 'tower', x: ox + 3, y: ty + 7 }]);
    finishAll(s);
  }
  // 7m: stair towers: on a straight run, on a corner, on a 45° run, round a curve, and alone.
  const sy = B + 145;
  step(s, [
    { t: 'wall', x0: B, y0: sy, x1: B + 14, y1: sy, grade: 1 },
    { t: 'wall', x0: B + 14, y0: sy, x1: B + 14, y1: sy - 8, grade: 1 },
    { t: 'wall', x0: B + 20, y0: sy - 10, x1: B + 30, y1: sy, grade: 1 },
    { t: 'wall', x0: B + 36, y0: sy, x1: B + 40, y1: sy - 7, grade: 1 },
    { t: 'wall', x0: B + 40, y0: sy - 7, x1: B + 48, y1: sy - 10, grade: 1 },
    { t: 'wall', x0: B + 48, y0: sy - 10, x1: B + 56, y1: sy - 8, grade: 1 },
  ]);
  finishAll(s);
  for (const [x, y] of [[B + 5, sy], [B + 13, sy - 1], [B + 25, sy - 5], [B + 44, sy - 9], [B + 60, sy]] as const) step(s, [{ t: 'build', kind: 'stairtower', x, y }]);
  finishAll(s);
  // A tower on its own: the fire lookout.
  step(s, [{ t: 'build', kind: 'tower', x: B + 60, y: ty }]);
  finishAll(s);
  for (const b of s.buildings) {
    if (b.kind !== 'gate') continue;
    b.open = b.x === B + 3 || b.x === B + 15 || b.y === ry;
  }
  return s;
}

/** One instance as it's worn and tinted (the shader's rule, city/wearing.ts): the triangles that aren't there left out. */
function wornGeometry(own: THREE.BufferGeometry, g: THREE.BufferGeometry, i: number, tint: THREE.InstancedBufferAttribute | null): THREE.BufferGeometry {
  const [wr, wear] = [own.getAttribute('wr'), own.getAttribute('wear')?.getX(i) ?? 0];
  const t = tint ? new THREE.Color().fromBufferAttribute(tint, i) : new THREE.Color(1, 1, 1);
  if (!wear && !wr && t.r === 1 && t.g === 1) return g;
  const [pos, col] = [g.getAttribute('position'), g.getAttribute('color')];
  const [p, c]: [number[], number[]] = [[], []];
  for (let v = 0; v < pos.count; v++) {
    if (wr && (wear < wr.getX(v) || (wr.getY(v) > 0 && wear >= wr.getY(v)))) continue;
    p.push(pos.getX(v), pos.getY(v), pos.getZ(v));
    c.push(col.getX(v) * t.r, col.getY(v) * t.g, col.getZ(v) * t.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return out;
}

/** The town view's instanced meshes as plain meshes (only instances near `focus`), for the rasterizer. */
export function townMeshes(view: THREE.Scene, focus: THREE.Vector3, r: number): THREE.Group {
  const out = new THREE.Group();
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  for (const o of view.children) {
    const im = o as THREE.InstancedMesh;
    if (!im.isInstancedMesh || !im.geometry.getAttribute('color')) continue;
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      if (Math.hypot(p.x - focus.x, p.z - focus.z) > r) continue;
      const mesh = new THREE.Mesh(wornGeometry(im.geometry, cutGeometry(im.geometry, i, m), i, im.instanceColor), new THREE.MeshBasicMaterial());
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(m);
      out.add(mesh);
    }
  }
  return out;
}

/** Flat-shaded ground tiles round `focus`, at the game's terrain height; drawn roads in gravel. */
export function groundMesh(s: SimState, focus: THREE.Vector3, r: number): THREE.Mesh {
  const road = roadMask(s);
  const pos: number[] = [];
  const cols: number[] = [];
  const c = new THREE.Color();
  const t0x = Math.floor((focus.x - r) / TILE);
  const t1x = Math.ceil((focus.x + r) / TILE);
  const t0y = Math.floor((focus.z - r) / TILE);
  const t1y = Math.ceil((focus.z + r) / TILE);
  for (let ty = t0y; ty <= t1y; ty++)
    for (let tx = t0x; tx <= t1x; tx++) {
      if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) continue;
      c.setHex(road[tileIndex(tx, ty)] ? 0x9a8c74 : 0x6f8f4a);
      if (((tx * 7 + ty * 13) & 3) === 0) c.multiplyScalar(0.95);
      const x0 = tx * TILE;
      const z0 = ty * TILE;
      const h = (x: number, z: number): number => terrainHeight(x, z) - 0.02;
      const a = [x0, h(x0, z0), z0];
      const b = [x0, h(x0, z0 + TILE), z0 + TILE];
      const cc = [x0 + TILE, h(x0 + TILE, z0), z0];
      const d = [x0 + TILE, h(x0 + TILE, z0 + TILE), z0 + TILE];
      pos.push(...a, ...b, ...cc, ...cc, ...b, ...d);
      for (let k = 0; k < 6; k++) cols.push(c.r, c.g, c.b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
}

export function render(root: THREE.Object3D, at: THREE.Vector3, from: [number, number, number], dist: number, fov = 40): Canvas {
  const eye = new THREE.Vector3(...from).normalize().multiplyScalar(dist).add(at);
  const look = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
  const cv = new Canvas(W * SS, H * SS);
  drawObject(cv, { view: look.invert(), fov, near: 0.1 }, root);
  return cv;
}

/** A shot of the town round tile (tx, ty) (fractional tiles fine). */
function shot(s: SimState, view: THREE.Scene, tx: number, ty: number, from: [number, number, number], dist: number, extra?: THREE.Object3D, ghostAlpha = 0.5, lift = 1): Img {
  const at = new THREE.Vector3(tx * TILE, 0, ty * TILE);
  at.y = terrainHeight(at.x, at.z) + lift;
  const r = dist * 1.4;
  const root = new THREE.Group();
  root.add(groundMesh(s, at, r), townMeshes(view, at, r));
  const base = render(root, at, from, dist);
  if (!extra) return toBytes(base, SS);
  // See-through ghost: draw again with it, then mix where it came out in front.
  root.add(extra);
  const withGhost = render(root, at, from, dist);
  for (let i = 0; i < base.depth.length; i++) {
    if (withGhost.depth[i] === base.depth[i]) continue;
    for (let k = 0; k < 3; k++) base.col[i * 3 + k] = base.col[i * 3 + k]! * (1 - ghostAlpha) + withGhost.col[i * 3 + k]! * ghostAlpha;
  }
  return toBytes(base, SS);
}

/** A ghost the way buildTool draws it: the real model, one flat colour, turned (`ry` radians). */
function ghostRad(name: keyof typeof MODELS, x: number, y: number, size: number, ry: number, color: number): THREE.Mesh {
  const g = buildGeometry(MODELS[name].parts, 'smooth').clone();
  g.deleteAttribute('color');
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color }));
  const w = size * TILE;
  m.position.set(x * TILE + w / 2, footingSpan(x * TILE, y * TILE, w)[0] + 0.02, y * TILE + w / 2);
  m.rotation.y = ry;
  return m;
}
const ghost = (name: keyof typeof MODELS, x: number, y: number, size: number, turn: number, color: number): THREE.Mesh => ghostRad(name, x, y, size, (turn * Math.PI) / 2, color);

/** A wall drag's ghost, as buildTool draws it: straight runs of spans, gates where it crosses a road. */
function wallDragGhost(s: SimState, x0: number, y0: number, x1: number, y1: number, grade: number): THREE.Group {
  const g = new THREE.Group();
  const plan = wallPlan(s, x0, y0, x1, y1, grade);
  for (const st of plan) if (st.what === 'gate') g.add(ghostRad('gateTimber', st.x, st.y, 1, 0, 0xf2c14e));
  const run = plan.map((st) => ({ x: st.x, y: st.y, kind: st.what === 'gate' ? ('gate' as const) : ('wall' as const), grade }));
  for (const w of wallPieces(run, terrainHeight, townOf(s))) {
    const m = ghostRad(w.model, 0, 0, 1, w.ry, 0x58e06a);
    m.matrixAutoUpdate = false;
    pieceMatrix(w, 0.02, m.matrix);
    g.add(m);
  }
  return g;
}

/** A road drag's ghost: flat slabs, and a timber gate on each wall it crosses (yellow: paid for). */
function roadDragGhost(s: SimState, x0: number, y0: number, x1: number, y1: number): THREE.Group {
  const g = new THREE.Group();
  for (const [x, y] of roadPlan(s, x0, y0, x1, y1)) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.96, 0.12, TILE * 0.96), new THREE.MeshBasicMaterial({ color: 0x58e06a }));
    slab.position.set((x + 0.5) * TILE, terrainHeight((x + 0.5) * TILE, (y + 0.5) * TILE) + 0.06, (y + 0.5) * TILE);
    g.add(slab);
  }
  for (const [x, y] of roadGateTiles(s, x0, y0, x1, y1)) g.add(ghostRad('gateTimber', x, y, 1, Math.PI / 2 * 0, 0xf2c14e));
  return g;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const out = process.argv[2] ?? 'milestones/7c-shots';
  fs.mkdirSync(out, { recursive: true });
  const s = wallTown();
  const scene = new THREE.Scene();
  createTownView(scene).update(s, 1);
  const view = scene;
  const write = (name: string, frames: Img[], cols = 2): void => {
    const sh = sheet(frames, cols);
    writePng(path.join(out, name), sh.w, sh.h, sh.px);
    console.log(name);
  };
  const runShots = (oy: number): Img[] => [
    shot(s, view, B + 9, oy + 4, [0.15, 1, 0.25], 52), // from above: every run
    shot(s, view, B + 4, oy + 0.5, [0.35, 0.35, 1], 13), // straight, close
    shot(s, view, B + 3.5, oy + 7.5, [0.9, 0.4, 0.6], 13), // 45°, close
    shot(s, view, B + 13.5, oy + 6.5, [0.2, 0.45, 1], 15), // shallow slope, close
    shot(s, view, B + 15.5, oy + 0.5, [-0.8, 0.5, 0.9], 12), // corner, close
    shot(s, view, B + 15.5, oy - 0.5, [0.9, 1.6, -0.9], 12), // corner from inside, above
  ];
  write('walls-palisade.png', runShots(B));
  write('walls-stone.png', runShots(B + 30));
  const gy = B + 60;
  write('gates.png', [
    shot(s, view, B + 3.5, gy + 0.5, [0.3, 0.4, 1], 11), // timber gate open
    shot(s, view, B + 9.5, gy + 0.5, [0.3, 0.4, 1], 11), // timber gate shut
    shot(s, view, B + 15.5, gy + 0.5, [0.3, 0.4, 1], 13), // gatehouse open
    shot(s, view, B + 21.5, gy + 0.5, [0.3, 0.4, 1], 13), // gatehouse shut
    shot(s, view, B + 12.5, gy + 0.5, [0.1, 1, 0.35], 40), // all four from above
  ]);
  // Round 3: the timber gate close, shut from the road and from the town side (barred), and open.
  write('gate-wood.png', [
    shot(s, view, B + 9.5, gy + 0.5, [0.35, 0.25, 1], 9), // shut, from the road side
    shot(s, view, B + 9.5, gy + 0.5, [-0.4, 0.3, -1], 9), // shut, from the town side
    shot(s, view, B + 3.5, gy + 0.5, [0.55, 0.3, 1], 9), // open
    shot(s, view, B + 3.5, gy + 0.5, [-0.9, 0.7, -0.6], 9), // open, from inside above
  ]);
  const ty = B + 120;
  const towerShots = (ox: number) => [
    shot(s, view, ox + 5.5, ty + 0.5, [0.35, 0.42, 1], 18, undefined, 0.5, 3.5), // on a straight run
    shot(s, view, ox + 12.5, ty + 0.5, [0.8, 0.55, 0.9], 18, undefined, 0.5, 3.5), // on a corner
    shot(s, view, ox + 3.5, ty + 7.5, [0.9, 0.45, -0.5], 18, undefined, 0.5, 3.5), // on a 45° run
    shot(s, view, ox + 7, ty + 3, [0.15, 1, 0.45], 30), // all three from above
  ];
  write('towers-palisade.png', towerShots(B));
  write('towers-stone.png', towerShots(B + 30));
  write('tower-lookout.png', [
    shot(s, view, B + 60.5, ty + 0.5, [0.6, 0.35, 1], 14, undefined, 0.5, 4),
    shot(s, view, B + 60.5, ty + 0.5, [-0.8, 0.5, -0.7], 14, undefined, 0.5, 4),
    shot(s, view, B + 60.5, ty + 0.5, [0.3, 0.12, 1], 6, undefined, 0.5, 6.5),
  ]);
  const ry = B + 80;
  write('road-gate.png', [shot(s, view, B + 6.5, ry + 0.5, [0.6, 0.6, 1], 16), shot(s, view, B + 6.5, ry + 0.5, [0.05, 1, 0.3], 36)]);
  // Ghosts: a house beside the wall (allowed), and one over the wall (blocked), turned once.
  const hy = B + 100;
  const house = HOMES[1]![0]!;
  const okSpot: [number, number] = [B + 3, hy + 3];
  const badSpot: [number, number] = [B + 6, hy - 1];
  const okP = buildProblem(s, 'house', ...okSpot);
  const badP = buildProblem(s, 'house', ...badSpot);
  console.log(`ghost: allowed spot problem ${okP}, blocked spot problem ${badP}`);
  const size = BUILDINGS.house.size;
  write('ghost.png', [
    shot(s, view, okSpot[0] + 1, okSpot[1] + 1, [0.4, 0.6, 1], 16, ghost(house, okSpot[0], okSpot[1], size, 0, 0x58e06a)),
    shot(s, view, okSpot[0] + 1, okSpot[1] + 1, [0.4, 0.6, 1], 16, ghost(house, okSpot[0], okSpot[1], size, 1, 0x58e06a)),
    shot(s, view, badSpot[0] + 1, badSpot[1] + 1, [0.4, 0.6, 1], 16, ghost(house, badSpot[0], badSpot[1], size, 1, 0xff4a3d)),
    shot(s, view, B + 6, hy + 6, [0.3, 0.9, 0.8], 24, wallDragGhost(s, B + 1, hy + 4, B + 11, hy + 8, 0)),
    shot(s, view, B + 6, hy + 6, [0.3, 0.9, 0.8], 24, wallDragGhost(s, B + 1, hy + 4, B + 11, hy + 8, 1)),
  ]);
  // 7c round 2: the scripted test town's ring (stone walls, towers, a gate), so towers and gates are seen with the runs.
  const town = testTown(1);
  const tscene = new THREE.Scene();
  createTownView(tscene).update(town, 1);
  const tc = (RING.min + RING.max + 1) / 2;
  write('town-walls.png', [
    shot(town, tscene, tc, tc, [0.25, 1, 0.45], 46),
    shot(town, tscene, RING.max + 0.5, RING.max + 0.5, [0.8, 0.55, 0.9], 14),
    shot(town, tscene, RING.min + 0.5, RING.min + 0.5, [-0.8, 0.6, -0.9], 14),
    shot(town, tscene, tc, RING.max + 0.5, [0.3, 0.45, 1], 16),
  ]);
  write('ghost-road.png', [shot(s, view, B + 8.5, hy + 0.5, [0.7, 0.8, 0.9], 20, roadDragGhost(s, B + 8, hy - 6, B + 8, hy + 6))], 1);
}
