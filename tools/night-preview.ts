// 7i: software renders (no browser) of the town at night, drawn by the game's own town view (the
// same models, lanterns and wall torches) and lit by hand here: a dim moonlight, warm pools round
// every light the town view puts out, and a glow on each. Checks where the light falls, not the
// game's look (no textures, shadows, fog or outlines). Writes into outDir:
//   night-above.png    the walled test town from above: as it stands (keep, houses, gate, towers
//                      light themselves) and with torches on the ring and the villagers' lamp posts
//   night-street.png   the same two from the street inside the ring, looking at the gate
//   night-close.png    a torch on a wall, the gate and a tower close up
//   night-raid.png     the same night raid with the ring dark and with torches: the scene (top) and
//                      the sim's sight map (bottom: lit ground amber, towers' 20 m reach, raiders red
//                      when no tower can see them, yellow when one can)
//   night-braziers-above/street.png  torches only (left) and with braziers on both towers and
//                      every 10th ring wall (right)
//   night-braziers-close.png  a tower without and with its brazier, and a brazier on the wall
//   night-braziers-raid.png   the raid with torches and with braziers, scene and sight map
//
//   node tools/night-preview.ts [outDir=milestones/7i-shots] [seed=1]

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { cutGeometry } from '../src/render/city/wallCut.ts';
import { BUILDINGS, GRID, LIGHT, TICK_HZ, TILE, TOWER } from '../src/sim/config.ts';
import { isNight } from '../src/sim/clock.ts';
import { tileIndex } from '../src/sim/grid.ts';
import { canSee, carriesTorch, lampSpot, litMask } from '../src/sim/lights.ts';
import { roadMask } from '../src/sim/roads.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding } from '../src/sim/state.ts';
import { RING, testTown } from '../src/sim/town.ts';
import type { SimState, Unit } from '../src/sim/types.ts';
import { createTownView } from '../src/render/townView.ts';
import { terrainHeight } from '../src/render/city/terrain.ts';
import { Canvas, drawObject, sheet, toBytes, writePng } from './weapon-preview.ts';

type Img = { w: number; h: number; px: Uint8Array };
const out = process.argv[2] ?? 'milestones/7i-shots';
const seed = Number(process.argv[3] ?? 1);
fs.mkdirSync(out, { recursive: true });

const W = 640;
const H = 420;
const SS = 2;
const MOON = new THREE.Color(0.075, 0.09, 0.16);
const WARM = new THREE.Color(1.0, 0.6, 0.28);
const POOL = 9; // metres a lantern's pool reaches in these renders
const BRAZIER_POOL = 20; // a brazier's: about its 10 tiles of lit ground
/** A light's place, and how far its pool reaches (a brazier's is wider). */
type Light = THREE.Vector3 & { pool?: number };

/** The test town, settled, at night; `lit` adds a torch on every 4th ring wall and lamp posts by the houses, `fires` braziers too. */
function town(lit: boolean, fires = false): SimState {
  const s = testTown(seed);
  s.nextRaid = 1e9;
  for (let i = 0; i < 5 * TICK_HZ; i++) step(s);
  while (!isNight(s.tick)) step(s);
  if (lit) torchUp(s);
  if (fires) brazierUp(s);
  return s;
}

/** 7i: a brazier on each tower and on every 10th ring wall. */
function brazierUp(s: SimState): void {
  const ring = s.buildings.filter((b) => b.kind === 'wall').sort((a, b) => a.id - b.id);
  const spots = [...s.buildings.filter((b) => b.kind === 'tower'), ...ring.filter((_, i) => i % 10 === 5)];
  s.wood += 1000;
  s.stone += 1000;
  step(s, spots.map((b) => ({ t: 'brazier' as const, x: b.x, y: b.y, on: true })));
}

function torchUp(s: SimState): void {
  const ring = s.buildings.filter((b) => b.kind === 'wall').sort((a, b) => a.id - b.id);
  s.wood += 1000;
  step(s, ring.filter((_, i) => i % 4 === 0).map((b) => ({ t: 'torch' as const, x: b.x, y: b.y, on: true })));
  for (let n = 0; n < 4; n++) {
    const at = lampSpot(s);
    if (at) addBuilding(s, 'lamp', at[0], at[1], true);
  }
}

/** World positions of every light: the town view's lanterns and the raiders' torches. */
function lightsOf(s: SimState, view: ReturnType<typeof createTownView>, near: THREE.Vector3, r: number): Light[] {
  const pts: Light[] = view.lanternPoints.map((p) => p.clone());
  for (const p of view.brazierPoints) pts.push(Object.assign(p.clone(), { pool: BRAZIER_POOL }));
  // A raider's torch: its pool is smaller (w = 1 marks it).
  for (const u of s.units) if (carriesTorch(s, u)) pts.push(new THREE.Vector3(u.x + 0.38, terrainHeight(u.x, u.z) + 1.9, u.z));
  return pts.filter((p) => Math.hypot(p.x - near.x, p.z - near.z) <= r);
}

function lightAt(p: THREE.Vector3, lights: Light[], c: THREE.Color): THREE.Color {
  c.copy(MOON);
  for (const l of lights) {
    const d = l.distanceTo(p);
    const pool = l.pool ?? POOL;
    if (d < (l.pool ? 0.8 : 0.5)) return c.setRGB(3, 2.2, 1.2); // the flame itself
    if (d > pool) continue;
    const f = (1 - d / pool) ** 2 * (l.pool ? 1.9 : 1.5);
    c.r += WARM.r * f;
    c.g += WARM.g * f;
    c.b += WARM.b * f;
  }
  const top = Math.max(c.r, c.g, c.b);
  return top > 1.4 ? c.multiplyScalar(1.4 / top) : c;
}

/** `root`'s meshes as one non-indexed mesh, every triangle coloured base × the light at its middle. */
function nightLit(root: THREE.Object3D, lights: Light[]): THREE.Mesh {
  root.updateMatrixWorld(true);
  const pos: number[] = [];
  const cols: number[] = [];
  let a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const base = new THREE.Color(), lc = new THREE.Color();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !o.visible) return;
    const g = mesh.geometry;
    const p = g.getAttribute('position');
    const col = g.getAttribute('color');
    const idx = g.index;
    const n = idx ? idx.count : p.count;
    for (let t = 0; t < n; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(p, i0).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(p, i1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(p, i2).applyMatrix4(mesh.matrixWorld);
      if (mesh.matrixWorld.determinant() < 0) [b, c] = [c, b];
      if (col) base.setRGB(col.getX(i0), col.getY(i0), col.getZ(i0));
      else base.copy((mesh.material as THREE.MeshBasicMaterial).color);
      mid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      lightAt(mid, lights, lc);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      for (let k = 0; k < 3; k++) cols.push(base.r * lc.r, base.g * lc.g, base.b * lc.b);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
}

/** Ground round `focus` in 0.5 m quads (so the pools of light are round), roads as gravel. */
function fineGround(s: SimState, focus: THREE.Vector3, r: number): THREE.Mesh {
  const road = roadMask(s);
  const pos: number[] = [];
  const cols: number[] = [];
  const q = 0.5;
  const c = new THREE.Color();
  for (let z = Math.floor((focus.z - r) / q) * q; z < focus.z + r; z += q)
    for (let x = Math.floor((focus.x - r) / q) * q; x < focus.x + r; x += q) {
      const tx = Math.floor(x / TILE), ty = Math.floor(z / TILE);
      if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) continue;
      c.setHex(road[tileIndex(tx, ty)] ? 0x9a8c74 : 0x6f8f4a);
      const h = (xx: number, zz: number): number => terrainHeight(xx, zz) - 0.02;
      const A = [x, h(x, z), z], B = [x, h(x, z + q), z + q], C = [x + q, h(x + q, z), z], D = [x + q, h(x + q, z + q), z + q];
      pos.push(...A, ...B, ...C, ...C, ...B, ...D);
      for (let k = 0; k < 6; k++) cols.push(c.r, c.g, c.b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
}

/** The town view's instances near `focus` as plain meshes. */
function townMeshes(scene: THREE.Scene, focus: THREE.Vector3, r: number): THREE.Group {
  const outG = new THREE.Group();
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  for (const o of scene.children) {
    const im = o as THREE.InstancedMesh;
    if (!im.isInstancedMesh || !im.geometry.getAttribute('color') || !im.visible) continue;
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      if (Math.hypot(p.x - focus.x, p.z - focus.z) > r) continue;
      const mesh = new THREE.Mesh(cutGeometry(im.geometry, i, m), new THREE.MeshBasicMaterial());
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(m);
      outG.add(mesh);
    }
  }
  return outG;
}

/** Raiders as plain little figures (body, head; a torch on a stick for the bearers). */
function raiderFigures(s: SimState): THREE.Group {
  const g = new THREE.Group();
  const cloth = new THREE.MeshBasicMaterial({ color: 0x7a3328 });
  const skin = new THREE.MeshBasicMaterial({ color: 0xc89a78 });
  const wood = new THREE.MeshBasicMaterial({ color: 0x5a3e22 });
  const flame = new THREE.MeshBasicMaterial({ color: 0xffb040 });
  const body = new THREE.BoxGeometry(0.55, 1.15, 0.35);
  const head = new THREE.BoxGeometry(0.3, 0.3, 0.3);
  const stick = new THREE.BoxGeometry(0.06, 0.8, 0.06);
  const fire = new THREE.BoxGeometry(0.18, 0.25, 0.18);
  for (const u of s.units) {
    if (u.kind !== 'raider' || u.hp <= 0) continue;
    const y = terrainHeight(u.x, u.z);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, dx: number, dy: number): void => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(u.x + dx, y + dy, u.z);
      g.add(m);
    };
    add(body, cloth, 0, 0.6);
    add(head, skin, 0, 1.35);
    if (carriesTorch(s, u)) {
      add(stick, wood, 0.38, 1.4);
      add(fire, flame, 0.38, 1.9);
    }
  }
  return g;
}

interface Cam { at: THREE.Vector3; from: [number, number, number]; dist: number; fov?: number }

function viewOf(cam: Cam): { view: THREE.Matrix4; fov: number; near: number } {
  const eye = new THREE.Vector3(...cam.from).normalize().multiplyScalar(cam.dist).add(cam.at);
  const look = new THREE.Matrix4().lookAt(eye, cam.at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
  return { view: look.invert(), fov: cam.fov ?? 40, near: 0.1 };
}

/** A night shot: the scene lit by hand, a dark sky, and a soft glow round each light that the camera can see. */
function nightShot(s: SimState, cam: Cam, withRaiders = false): Img {
  const scene = new THREE.Scene();
  const view = createTownView(scene);
  view.update(s, 0);
  const r = Math.min(cam.dist * 1.6, 90);
  const lights = lightsOf(s, view, cam.at, r);
  const root = new THREE.Group();
  root.add(fineGround(s, cam.at, r), townMeshes(scene, cam.at, r));
  if (withRaiders) root.add(raiderFigures(s));
  const lit = nightLit(root, lights);
  const v = viewOf(cam);
  const cv = new Canvas(W * SS, H * SS);
  drawObject(cv, v, lit);
  // Night sky where nothing was drawn.
  for (let y = 0; y < cv.h; y++)
    for (let x = 0; x < cv.w; x++) {
      const i = y * cv.w + x;
      if (cv.depth[i] !== 0) continue;
      const t = y / cv.h;
      cv.col[i * 3] = 0.015 + 0.03 * t;
      cv.col[i * 3 + 1] = 0.02 + 0.035 * t;
      cv.col[i * 3 + 2] = 0.05 + 0.06 * t;
    }
  glow(cv, v, lights);
  return toBytes(cv, SS);
}

/** Additive warm halos at each light the camera sees (not behind something). */
function glow(cv: Canvas, v: { view: THREE.Matrix4; fov: number }, lights: Light[]): void {
  const f = 1 / Math.tan((v.fov * Math.PI) / 360);
  const asp = cv.w / cv.h;
  const p = new THREE.Vector3();
  for (const l of lights) {
    p.copy(l).applyMatrix4(v.view);
    if (p.z > -0.5) continue;
    const sx = ((p.x * f) / asp / -p.z + 1) * 0.5 * cv.w;
    const sy = (1 - (p.y * f) / -p.z) * 0.5 * cv.h;
    const xi = Math.round(sx), yi = Math.round(sy);
    if (xi < 0 || yi < 0 || xi >= cv.w || yi >= cv.h) continue;
    const dz = cv.depth[yi * cv.w + xi]!;
    if (dz > 1 / -p.z * 1.08) continue; // something in front of it
    const rad = Math.max(l.pool ? 10 : 6, Math.min(l.pool ? 170 : 110, ((l.pool ? 3 : 1.6) * cv.h * f) / -p.z / 2));
    for (let y = Math.floor(sy - rad); y <= sy + rad; y++)
      for (let x = Math.floor(sx - rad); x <= sx + rad; x++) {
        if (x < 0 || y < 0 || x >= cv.w || y >= cv.h) continue;
        const d = Math.hypot(x - sx, y - sy) / rad;
        if (d >= 1) continue;
        const k = (1 - d) ** 2.4 * 0.9;
        const i = (y * cv.w + x) * 3;
        cv.col[i] = cv.col[i]! + k * 1.0;
        cv.col[i + 1] = cv.col[i + 1]! + k * 0.62;
        cv.col[i + 2] = cv.col[i + 2]! + k * 0.3;
      }
  }
}

// ---- The sight map (top-down, the sim's own lit ground and tower sight) ----

function sightMap(s: SimState, cx: number, cz: number, span: number): Img {
  const w = W, h = H;
  const px = new Uint8Array(w * h * 3);
  const mask = litMask(s);
  const scale = span / w; // metres per pixel
  const set = (x: number, y: number, r: number, g: number, b: number): void => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 3;
    px[i] = r; px[i + 1] = g; px[i + 2] = b;
  };
  const towers = s.buildings.filter((b) => b.kind === 'tower');
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const mx = cx + (x - w / 2) * scale;
      const mz = cz + (y - h / 2) * scale;
      const tx = Math.floor(mx / TILE), ty = Math.floor(mz / TILE);
      if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) continue;
      const t = tileIndex(tx, ty);
      const id = s.grid[t]!;
      const b = id ? s.buildings.find((o) => o.id === id) : undefined;
      let c: [number, number, number] = mask[t] ? [150, 110, 40] : [22, 28, 46];
      if (b) c = b.kind === 'tower' ? (b.brazier ? [255, 110, 30] : [230, 230, 230]) : b.kind === 'wall' || b.kind === 'gate' ? (b.brazier ? [255, 110, 30] : b.torch ? [255, 180, 70] : [110, 110, 120]) : mask[t] ? [120, 95, 60] : [60, 60, 70];
      // Towers' reach by day (20 m) and in the dark (8 m): thin rings.
      for (const tw of towers) {
        const tcx = (tw.x + 0.5) * TILE, tcz = (tw.y + 0.5) * TILE;
        const d = Math.hypot(mx - tcx, mz - tcz);
        if (Math.abs(d - TOWER.range) < scale * 0.8) c = [200, 200, 200];
        if (Math.abs(d - LIGHT.darkRange) < scale * 0.8) c = [120, 160, 230];
      }
      set(x, y, c[0], c[1], c[2]);
    }
  const seen = (u: Unit): boolean =>
    towers.some((tw) => {
      const tcx = (tw.x + 0.5) * TILE, tcz = (tw.y + 0.5) * TILE;
      return Math.hypot(u.x - tcx, u.z - tcz) <= TOWER.range && canSee(s, tcx, tcz, u, true);
    });
  for (const u of s.units) {
    if (u.kind !== 'raider' || u.hp <= 0) continue;
    const x = Math.round(w / 2 + (u.x - cx) / scale), y = Math.round(h / 2 + (u.z - cz) / scale);
    const col: [number, number, number] = seen(u) ? [255, 235, 60] : [230, 40, 40];
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dy * dy <= 9) set(x + dx, y + dy, ...col);
    if (carriesTorch(s, u)) for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) if (Math.abs(dx * dx + dy * dy - 30) < 6) set(x + dx, y + dy, 255, 160, 40);
  }
  return { w, h, px };
}

// ---- Shots ----

const write = (name: string, frames: Img[], cols = 2): void => {
  const sh = sheet(frames, cols);
  writePng(path.join(out, name), sh.w, sh.h, sh.px);
  console.log(name);
};

const mid = (GRID / 2) * TILE;
const centre = new THREE.Vector3(mid - TILE, terrainHeight(mid, mid), mid - TILE);
const dark = town(false);
const lit = town(true);

write('night-above.png', [nightShot(dark, { at: centre, from: [0.3, 1, 0.55], dist: 70 }), nightShot(lit, { at: centre, from: [0.3, 1, 0.55], dist: 70 })]);

const gate = dark.buildings.find((b) => b.kind === 'gate')!;
const gx = (gate.x + 0.5) * TILE, gz = (gate.y + 0.5) * TILE;
const street = new THREE.Vector3(gx, terrainHeight(gx, gz) + 1.6, gz);
const inside = new THREE.Vector3(gx, street.y, gz - 1);
const streetCam: Cam = { at: inside, from: [0.25, 0.1, -1], dist: 7.5, fov: 75 };
write('night-street.png', [nightShot(dark, streetCam), nightShot(lit, streetCam)]);

const torchWall = lit.buildings.find((b) => b.kind === 'wall' && b.torch && b.y === RING.min && b.x > RING.min + 4)!;
const tw = new THREE.Vector3((torchWall.x + 0.5) * TILE, 0, (torchWall.y + 0.5) * TILE);
tw.y = terrainHeight(tw.x, tw.z) + 2.4;
const tower = lit.buildings.find((b) => b.kind === 'tower')!;
const tt = new THREE.Vector3((tower.x + 0.5) * TILE, 0, (tower.y + 0.5) * TILE);
tt.y = terrainHeight(tt.x, tt.z) + 3;
const gatePt = street.clone().setY(street.y + 0.6);
write('night-close.png', [
  nightShot(lit, { at: tw, from: [0.5, 0.3, -1], dist: 5.5 }),
  nightShot(lit, { at: gatePt, from: [0.35, 0.3, 1], dist: 12 }),
  nightShot(lit, { at: tt, from: [-0.8, 0.4, -1], dist: 14 }),
], 3);

// The same raid, dark and torch-lit: run the dark one until a raider is within reach of a tower,
// then the lit one to the same tick (both raids march the same way until the towers shoot).
function raidTown(withTorches: boolean, withFires = false): SimState {
  const s = testTown(seed);
  s.nextRaid = 1e9;
  for (let i = 0; i < 5 * TICK_HZ; i++) step(s);
  while (!isNight(s.tick)) step(s);
  if (withTorches) torchUp(s);
  if (withFires) brazierUp(s);
  step(s, [{ t: 'raid', size: 14 }]);
  return s;
}
function nearestToTower(s: SimState): number {
  let best = Infinity;
  for (const tw of s.buildings.filter((b) => b.kind === 'tower'))
    for (const u of s.units) if (u.kind === 'raider' && u.hp > 0) best = Math.min(best, Math.hypot(u.x - (tw.x + 0.5) * TILE, u.z - (tw.y + 0.5) * TILE));
  return best;
}
const rd = raidTown(false);
const rl = raidTown(true);
const rb = raidTown(true, true);
const start = rd.tick;
while (nearestToTower(rd) > TOWER.range - 3 && rd.tick - start < 200 * TICK_HZ) step(rd);
while (rl.tick < rd.tick) step(rl);
while (rb.tick < rd.tick) step(rb);
// Look at the raiders' middle.
let sx = 0, sz = 0, n = 0;
for (const u of rd.units) if (u.kind === 'raider' && u.hp > 0) { sx += u.x; sz += u.z; n++; }
const rc = new THREE.Vector3(sx / n, 0, sz / n);
const towerNear = rd.buildings.filter((b) => b.kind === 'tower').sort((a, b) => Math.hypot((a.x + 0.5) * TILE - rc.x, (a.y + 0.5) * TILE - rc.z) - Math.hypot((b.x + 0.5) * TILE - rc.x, (b.y + 0.5) * TILE - rc.z))[0]!;
const tcx = (towerNear.x + 0.5) * TILE, tcz = (towerNear.y + 0.5) * TILE;
const focus = new THREE.Vector3((rc.x + tcx) / 2, 0, (rc.z + tcz) / 2);
focus.y = terrainHeight(focus.x, focus.z);
write('night-raid.png', [
  nightShot(rd, { at: focus, from: [0.2, 1, 0.6], dist: 48 }, true),
  nightShot(rl, { at: focus, from: [0.2, 1, 0.6], dist: 48 }, true),
  sightMap(rd, focus.x, focus.z, 90),
  sightMap(rl, focus.x, focus.z, 90),
]);
const count = (s: SimState) => {
  const tws = s.buildings.filter((b) => b.kind === 'tower');
  let inRange = 0, seenN = 0;
  for (const u of s.units) {
    if (u.kind !== 'raider' || u.hp <= 0) continue;
    for (const tw of tws) {
      const x = (tw.x + 0.5) * TILE, z = (tw.y + 0.5) * TILE;
      if (Math.hypot(u.x - x, u.z - z) > TOWER.range) continue;
      inRange++;
      if (canSee(s, x, z, u, true)) seenN++;
      break;
    }
  }
  return `${inRange} raiders in a tower's reach, ${seenN} seen`;
};
console.log(`raid at tick ${rd.tick}: dark: ${count(rd)}; lit: ${count(rl)}; braziers: ${count(rb)}`);

// 7i braziers: torches only (before) and torches plus braziers on the towers and every 10th ring wall (after).
const fires = town(true, true);
write('night-braziers-above.png', [nightShot(lit, { at: centre, from: [0.3, 1, 0.55], dist: 70 }), nightShot(fires, { at: centre, from: [0.3, 1, 0.55], dist: 70 })]);
write('night-braziers-street.png', [nightShot(lit, streetCam), nightShot(fires, streetCam)]);
const fireWall = fires.buildings.find((b) => b.kind === 'wall' && b.brazier)!;
const fw = new THREE.Vector3((fireWall.x + 0.5) * TILE, 0, (fireWall.y + 0.5) * TILE);
fw.y = terrainHeight(fw.x, fw.z) + 2.6;
const fireTower = fires.buildings.find((b) => b.kind === 'tower' && b.brazier)!;
const ft = new THREE.Vector3((fireTower.x + 0.5) * TILE, 0, (fireTower.y + 0.5) * TILE);
ft.y = terrainHeight(ft.x, ft.z) + 5.5;
write('night-braziers-close.png', [
  nightShot(lit, { at: ft, from: [-0.8, 0.4, -1], dist: 16 }),
  nightShot(fires, { at: ft, from: [-0.8, 0.4, -1], dist: 16 }),
  nightShot(fires, { at: fw, from: [0.5, 0.35, -1], dist: 9 }),
], 3);
write('night-braziers-raid.png', [
  nightShot(rl, { at: focus, from: [0.2, 1, 0.6], dist: 48 }, true),
  nightShot(rb, { at: focus, from: [0.2, 1, 0.6], dist: 48 }, true),
  sightMap(rl, focus.x, focus.z, 90),
  sightMap(rb, focus.x, focus.z, 90),
]);
void BUILDINGS;
