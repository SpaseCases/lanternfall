// Weapon preview (general weapons rework): renders the general's first-person arms and weapons,
// and his baked third-person bodies, to PNG without a browser or a GPU. A small software
// rasterizer (flat Lambert on the vertex colours, z-buffer, near-plane clipping, 2× supersampling)
// draws the real meshes: src/render/general/viewModel.ts posed through its own update(), and the
// public/units/general*.bin files skinned like the GPU does. It shows shapes, grips and overlaps;
// it is not the game's look (no pixel pass, sky, shadows or tone mapping).
//
//   node tools/weapon-preview.ts [outDir=weapon-preview] [--only=sword|axe|bow|mace|crossbow|lance|torch|hammer|rod|fish|deer|hatchet|logs|grips|arrow|third|army]
//   (army, M7: the spearman's, archer's and swordsman's crowd bodies)
//
// Writes one sheet per weapon (first person: rest, block or draw, then the swing's frames) and
// third-person sheets (idle and the swing, front and side). Contact sheets read left to right.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { createViewModel } from '../src/render/general/viewModel.ts';
import { BOW, MELEE } from '../src/sim/config.ts';
import type { General } from '../src/sim/types.ts';
import { fakeGeneral, poseFp, posesOf } from '../src/dev/fpPoses.ts';
import { readUnit } from './unitFile.ts';

// ---------- raster ----------

export class Canvas {
  readonly w: number;
  readonly h: number;
  readonly col: Float32Array;
  readonly depth: Float32Array;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.col = new Float32Array(w * h * 3);
    this.depth = new Float32Array(w * h); // 1 / distance; 0 = empty
    for (let y = 0; y < h; y++) {
      // A pale overcast sky, darker at the top (linear colour).
      const t = y / h;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        this.col[i] = 0.32 + 0.3 * t;
        this.col[i + 1] = 0.4 + 0.28 * t;
        this.col[i + 2] = 0.5 + 0.2 * t;
      }
    }
  }
}

export interface View {
  /** World → camera (camera looks down -Z). */
  view: THREE.Matrix4;
  fov: number;
  near: number;
}

const LIGHT = new THREE.Vector3(-0.35, 0.75, 0.55).normalize();

/** Draws triangles (camera-space corners, linear colours) with flat Lambert shading. */
function drawTri(cv: Canvas, v: View, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: THREE.Color): void {
  // Back faces are culled like three's FrontSide (winding seen from the camera).
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
  if (n.dot(a) >= 0) return;
  n.normalize();
  const shade = 0.42 + 0.7 * Math.max(0, n.dot(LIGHT));
  const r = col.r * shade;
  const g = col.g * shade;
  const bl = col.b * shade;
  // Clip against the near plane (z = -near), Sutherland-Hodgman.
  let poly = [a, b, c];
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    const pin = p.z <= -v.near;
    const qin = q.z <= -v.near;
    if (pin) out.push(p);
    if (pin !== qin) {
      const t = (-v.near - p.z) / (q.z - p.z);
      out.push(p.clone().lerp(q, t));
    }
  }
  poly = out;
  if (poly.length < 3) return;
  const f = 1 / Math.tan((v.fov * Math.PI) / 360);
  const asp = cv.w / cv.h;
  const sx = poly.map((p) => ((p.x * f) / asp / -p.z + 1) * 0.5 * cv.w);
  const sy = poly.map((p) => (1 - (p.y * f) / -p.z) * 0.5 * cv.h);
  const iz = poly.map((p) => 1 / -p.z);
  for (let k = 1; k + 1 < poly.length; k++) raster(cv, [sx[0]!, sx[k]!, sx[k + 1]!], [sy[0]!, sy[k]!, sy[k + 1]!], [iz[0]!, iz[k]!, iz[k + 1]!], r, g, bl);
}

function raster(cv: Canvas, X: number[], Y: number[], Z: number[], r: number, g: number, b: number): void {
  const x0 = Math.max(0, Math.floor(Math.min(X[0]!, X[1]!, X[2]!)));
  const x1 = Math.min(cv.w - 1, Math.ceil(Math.max(X[0]!, X[1]!, X[2]!)));
  const y0 = Math.max(0, Math.floor(Math.min(Y[0]!, Y[1]!, Y[2]!)));
  const y1 = Math.min(cv.h - 1, Math.ceil(Math.max(Y[0]!, Y[1]!, Y[2]!)));
  const area = (X[1]! - X[0]!) * (Y[2]! - Y[0]!) - (X[2]! - X[0]!) * (Y[1]! - Y[0]!);
  if (Math.abs(area) < 1e-9) return;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const w0 = ((X[1]! - px) * (Y[2]! - py) - (X[2]! - px) * (Y[1]! - py)) / area;
      const w1 = ((X[2]! - px) * (Y[0]! - py) - (X[0]! - px) * (Y[2]! - py)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = w0 * Z[0]! + w1 * Z[1]! + w2 * Z[2]!;
      const i = y * cv.w + x;
      if (z <= cv.depth[i]!) continue;
      cv.depth[i] = z;
      cv.col[i * 3] = r;
      cv.col[i * 3 + 1] = g;
      cv.col[i * 3 + 2] = b;
    }
}

/** Draws every visible mesh under `root` (vertex colours, or the material's colour). */
export function drawObject(cv: Canvas, v: View, root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const m = new THREE.Matrix4();
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const C = new THREE.Vector3();
  const col = new THREE.Color();
  const visit = (o: THREE.Object3D): void => {
    if (!o.visible) return;
    if ((o as THREE.Mesh).isMesh) {
      const mesh = o as THREE.Mesh;
      const g = mesh.geometry;
      const pos = g.getAttribute('position');
      const cols = g.getAttribute('color');
      const idx = g.index;
      m.multiplyMatrices(v.view, mesh.matrixWorld);
      const det = m.determinant();
      const count = idx ? idx.count : pos.count;
      for (let t = 0; t < count; t += 3) {
        const i0 = idx ? idx.getX(t) : t;
        const i1 = idx ? idx.getX(t + 1) : t + 1;
        const i2 = idx ? idx.getX(t + 2) : t + 2;
        A.fromBufferAttribute(pos, i0).applyMatrix4(m);
        B.fromBufferAttribute(pos, i1).applyMatrix4(m);
        C.fromBufferAttribute(pos, i2).applyMatrix4(m);
        if (cols) col.setRGB(cols.getX(i0), cols.getY(i0), cols.getZ(i0));
        else col.copy(((mesh.material as THREE.MeshBasicMaterial).color ?? col.setRGB(0.6, 0.6, 0.6)));
        if (det < 0) drawTri(cv, v, A, C, B, col);
        else drawTri(cv, v, A, B, C, col);
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
}

/** Linear → sRGB bytes, 2× box downsample. */
export function toBytes(cv: Canvas, ss: number): { w: number; h: number; px: Uint8Array } {
  const w = cv.w / ss;
  const h = cv.h / ss;
  const px = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let k = 0; k < 3; k++) {
        let s = 0;
        for (let dy = 0; dy < ss; dy++) for (let dx = 0; dx < ss; dx++) s += cv.col[((y * ss + dy) * cv.w + x * ss + dx) * 3 + k]!;
        const l = Math.min(1, s / (ss * ss));
        px[(y * w + x) * 3 + k] = Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055));
      }
  return { w, h, px };
}

// ---------- PNG ----------

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
export function writePng(file: string, w: number, h: number, px: Uint8Array): void {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(px.buffer, px.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

/** Tiles frames (same size) into a grid with a 4 px dark gutter. */
export function sheet(frames: { w: number; h: number; px: Uint8Array }[], cols: number): { w: number; h: number; px: Uint8Array } {
  const fw = frames[0]!.w;
  const fh = frames[0]!.h;
  const rows = Math.ceil(frames.length / cols);
  const gut = 4;
  const w = cols * fw + (cols + 1) * gut;
  const h = rows * fh + (rows + 1) * gut;
  const px = new Uint8Array(w * h * 3).fill(24);
  frames.forEach((f, n) => {
    const ox = gut + (n % cols) * (fw + gut);
    const oy = gut + Math.floor(n / cols) * (fh + gut);
    for (let y = 0; y < fh; y++) px.set(f.px.subarray(y * fw * 3, (y + 1) * fw * 3), ((oy + y) * w + ox) * 3);
  });
  return { w, h, px };
}

// ---------- first person ----------

export { fakeGeneral } from '../src/dev/fpPoses.ts';

export const W = 480;
export const H = 300;
export const SS = 2;
export const FP_VIEW: View = { view: new THREE.Matrix4(), fov: 72, near: 0.3 };

/** First-person frames for one weapon, each settled from rest so eases have finished. */
export function firstPersonFrames(create: typeof createViewModel, weapon: 'sword' | 'axe' | 'bow'): { w: number; h: number; px: Uint8Array }[] {
  const shots: { g: Partial<General>; t?: number }[] = [{ g: {} }];
  if (weapon === 'bow') {
    shots.push({ g: { draw: Math.round(BOW.fullDraw * 0.5) } }, { g: { draw: BOW.fullDraw } });
  } else {
    if (weapon === 'sword') shots.push({ g: { blocking: true } });
    for (const combo of [0, 1]) {
      const t = MELEE[weapon].windup[combo]! + 1;
      shots.push({ g: { swing: Math.floor(t), combo }, t });
    }
  }
  const frames = shots.map((s) => {
    const vm = create();
    const settle = fakeGeneral({ weapon });
    for (let i = 0; i < 60; i++) vm.update(settle, 0, 0.05, 0, false);
    const g = fakeGeneral({ weapon, ...s.g });
    for (let i = 0; i < (s.t !== undefined ? 1 : 60); i++) vm.update(g, s.t ?? 0, s.t !== undefined ? 0 : 0.05, 0, false);
    const cv = new Canvas(W * SS, H * SS);
    drawObject(cv, FP_VIEW, vm.group);
    return toBytes(cv, SS);
  });
  // The bow also from outside, at full draw: the eye looks straight down the arrow, so the
  // first-person frames hide how the hands, string and arrow meet.
  if (weapon === 'bow') frames.push(outsideShot(create, { weapon: 'bow', draw: BOW.fullDraw }, ['fist-bow', 'fist-draw'], [0.9, 0.3, -0.35], 0.95, 40));
  else {
    // Each stroke from outside, front right, at the top of the wind-up and just after the
    // strike, so the wrists, the edge and the arms show (the first-person frames crop them).
    const fists = weapon === 'sword' ? ['fist-sword', 'fist-shield'] : ['fist-axe', 'fist-axe-left'];
    for (const combo of [0, 1]) {
      const wu = MELEE[weapon].windup[combo]!;
      for (const t of [wu, wu + 1.5]) frames.push(outsideShot(create, { weapon, swing: Math.floor(t), combo }, fists, [0.75, 0.35, -0.75], 1.25, 45, t));
    }
  }
  return frames;
}

/** 8b: every pose of one weapon through his eyes, then its hands from outside in some of them. */
export function poseFrames(create: typeof createViewModel, id: 'mace' | 'crossbow' | 'lance' | 'torch' | 'hammer' | 'rod' | 'fish' | 'deer' | 'hatchet' | 'logs'): { w: number; h: number; px: Uint8Array }[] {
  const shot = (pose: string, view: View | null, fist = '', from: [number, number, number] = [0, 0, 0], dist = 0.6): { w: number; h: number; px: Uint8Array } => {
    const vm = create();
    poseFp(vm, id, pose);
    const cv = new Canvas(W * SS, H * SS);
    if (!view) {
      const at = new THREE.Vector3().setFromMatrixPosition(vm.group.getObjectByName(fist)!.matrixWorld);
      const eye = new THREE.Vector3(...from).normalize().multiplyScalar(dist).add(at);
      view = { view: new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye).invert(), fov: 45, near: 0.02 };
    }
    vm.group.updateMatrixWorld(true);
    drawObject(cv, view, vm.group);
    return toBytes(cv, SS);
  };
  const out = posesOf(id).map((p) => shot(p, FP_VIEW));
  const close: Record<typeof id, [string, string, [number, number, number]][]> = {
    mace: [['rest', 'fist-mace', [0.55, 0.25, -0.8]]],
    crossbow: [['rest', 'fist-crossbow', [0.9, 0.3, -0.4]], ['rest', 'fist-crossbow-left', [-0.8, -0.2, -0.5]], ['string', 'fist-shield', [-0.7, 0.6, -0.5]], ['lay', 'fist-shield', [-0.5, 0.8, 0.2]]],
    lance: [['rest', 'fist-lance', [0.55, 0.25, -0.8]], ['full', 'fist-lance', [0.8, 0.3, -0.6]]],
    torch: [['rest', 'fist-torch', [-0.6, 0.3, -0.7]]],
    // 9n
    hammer: [['rest', 'fist-mace', [0.55, 0.25, -0.8]]],
    rod: [['rest', 'fist-lance', [0.8, 0.3, -0.5]]],
    fish: [['rest', 'fist-torch', [-0.5, 0, -0.8]]],
    deer: [['rest', 'fist-mace', [0.4, 0.5, -0.8]]],
    // 20
    hatchet: [['rest', 'fist-mace', [0.55, 0.25, -0.8]], ['hit', 'fist-mace', [0.9, 0.4, 0]]],
    logs: [['rest', 'fist-mace', [-0.7, 0.2, -0.7]], ['rest', 'fist-mace', [0.8, 0.3, -0.6]]],
  };
  for (const [pose, fist, from] of close[id]) out.push(shot(pose, null, fist, from, 0.75));
  return out;
}

/** One view of the view model from outside, aimed at the mean of the named fists. */
function outsideShot(create: typeof createViewModel, over: Partial<General>, fists: string[], from: [number, number, number], dist: number, fov: number, t?: number): { w: number; h: number; px: Uint8Array } {
  const vm = create();
  if (t !== undefined) {
    // A frozen moment of a stroke: settled at rest, then posed at tick t.
    const rest = fakeGeneral({ weapon: over.weapon });
    for (let i = 0; i < 60; i++) vm.update(rest, 0, 0.05, 0, false);
    vm.update(fakeGeneral(over), t, 0, 0, false);
  } else {
    const g = fakeGeneral(over);
    for (let i = 0; i < 60; i++) vm.update(g, 0, 0.05, 0, false);
    for (let i = 0; i < 40; i++) vm.update(g, 0, 1 / 60, 0, false);
  }
  vm.group.updateMatrixWorld(true);
  const at = new THREE.Vector3();
  for (const n of fists) at.add(new THREE.Vector3().setFromMatrixPosition(vm.group.getObjectByName(n)!.matrixWorld));
  at.divideScalar(fists.length);
  const eye = new THREE.Vector3(...from).normalize().multiplyScalar(dist).add(at);
  const look = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
  const cv = new Canvas(W * SS, H * SS);
  drawObject(cv, { view: look.invert(), fov, near: 0.02 }, vm.group);
  return toBytes(cv, SS);
}

/**
 * Close-ups of the hands from outside, each aimed at a fist from a side that shows how it holds
 * its grip (a 30° view 0.42 m away): sword hand, shield hand from behind, both axe hands, the
 * bow hand, and the drawing hand at full draw from the side and from above.
 */
export function gripFrames(create: typeof createViewModel): { w: number; h: number; px: Uint8Array }[] {
  const shots: { g: Partial<General>; fists: string[]; from: [number, number, number] }[] = [
    { g: { weapon: 'sword' }, fists: ['fist-sword'], from: [0.55, 0.25, -0.8] },
    { g: { weapon: 'sword' }, fists: ['fist-shield'], from: [-0.8, 0.2, 0.55] },
    { g: { weapon: 'axe' }, fists: ['fist-axe', 'fist-axe-left'], from: [0.85, 0.2, -0.5] },
    { g: { weapon: 'bow' }, fists: ['fist-bow'], from: [-0.6, 0.2, -0.78] },
    { g: { weapon: 'bow', draw: BOW.fullDraw }, fists: ['fist-draw'], from: [0.75, 0.25, -0.6] },
    { g: { weapon: 'sword' }, fists: ['fist-sword'], from: [-0.35, 0.3, -0.9] },
  ];
  return shots.map((s) => outsideShot(create, s.g, s.fists, s.from, s.fists.length > 1 ? 0.55 : 0.42, 30));
}

/**
 * Round 3: the arrow on its own, lying along -Z from its nock: the whole arrow from the side, then
 * close on the nock and fletching, and on the head, each from a little above.
 */
export function arrowFrames(create: typeof createViewModel): { w: number; h: number; px: Uint8Array }[] {
  const vm = create();
  const arrow = (vm.group.getObjectByName('arrow') as THREE.Mesh).clone();
  arrow.position.set(0, 0, 0);
  arrow.quaternion.identity();
  arrow.visible = true;
  const root = new THREE.Group().add(arrow);
  root.updateMatrixWorld(true);
  const shots: { at: [number, number, number]; from: [number, number, number]; dist: number; fov: number }[] = [
    { at: [0, 0, -0.41], from: [-1, 0.3, 0.02], dist: 0.6, fov: 60 },
    { at: [0, 0, -0.08], from: [-0.8, 0.45, 0.35], dist: 0.24, fov: 45 },
    { at: [0, 0, -0.78], from: [0.8, 0.5, -0.3], dist: 0.16, fov: 45 },
  ];
  return shots.map((s) => {
    const at = new THREE.Vector3(...s.at);
    const eye = new THREE.Vector3(...s.from).normalize().multiplyScalar(s.dist).add(at);
    const look = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
    const cv = new Canvas(W * SS, H * SS);
    drawObject(cv, { view: look.invert(), fov: s.fov, near: 0.01 }, root);
    return toBytes(cv, SS);
  });
}

// ---------- third person ----------

interface Crowd {
  pos: Float32Array;
  col: Uint8Array;
  bones: Uint8Array;
  weights: Uint8Array;
  index: Uint16Array | Uint32Array;
  frames: Float32Array;
  boneCount: number;
  clips: { name: string; start: number; count: number; speed?: number }[];
  /** Frames a second (7g: animals bake at 60). */
  fps: number;
  /** 4b tint slot per vertex, when the file has them (0 = the vertex colour). */
  slots?: Uint8Array;
}

export function readCrowd(file: string): Crowd {
  const buf = readUnit(file);
  const hlen = buf.readUInt32LE(0);
  const header = JSON.parse(buf.subarray(4, 4 + hlen).toString());
  const T: Record<string, any> = { Float32Array, Uint8Array, Uint16Array, Uint32Array };
  const at = (k: string): any => {
    const [off, bytes, type] = header.layout[k] as [number, number, string];
    const s = buf.subarray(4 + hlen + off, 4 + hlen + off + bytes);
    const ab = s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength);
    return new T[type](ab);
  };
  // 4c: frames may live in a shared frames file beside this one (Float16 or Float32).
  let frames: Float32Array;
  if (header.frames) {
    const b = readUnit(path.join(path.dirname(file), header.frames.file));
    const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    if (header.frames.type === 'half') {
      const h = new Uint16Array(ab);
      frames = new Float32Array(h.length);
      for (let i = 0; i < h.length; i++) frames[i] = THREE.DataUtils.fromHalfFloat(h[i]!);
    } else frames = new Float32Array(ab);
  } else frames = at('frames');
  return { pos: at('positions'), col: at('colors'), bones: at('bones'), weights: at('weights'), index: at('index'), frames, boneCount: header.boneCount, clips: header.clips, fps: header.fps ?? 30, slots: header.layout.slots ? at('slots') : undefined };
}

/** The crowd file skinned at one frame into a plain mesh (vertex colours, linear). */
export function skinnedMesh(c: Crowd, frame: number): THREE.Mesh {
  const mats: THREE.Matrix4[] = [];
  for (let b = 0; b < c.boneCount; b++) {
    const e = c.frames.subarray((frame * c.boneCount + b) * 12, (frame * c.boneCount + b) * 12 + 12);
    mats.push(new THREE.Matrix4().set(e[0]!, e[1]!, e[2]!, e[3]!, e[4]!, e[5]!, e[6]!, e[7]!, e[8]!, e[9]!, e[10]!, e[11]!, 0, 0, 0, 1));
  }
  const nv = c.pos.length / 3;
  const out = new Float32Array(nv * 3);
  const v = new THREE.Vector3();
  const acc = new THREE.Vector3();
  for (let i = 0; i < nv; i++) {
    acc.set(0, 0, 0);
    for (let k = 0; k < 2; k++) {
      const w = c.weights[i * 2 + k]! / 255;
      if (!w) continue;
      acc.addScaledVector(v.fromArray(c.pos, i * 3).applyMatrix4(mats[c.bones[i * 2 + k]!]!), w);
    }
    acc.toArray(out, i * 3);
  }
  const lin = new Float32Array(nv * 3);
  for (let i = 0; i < lin.length; i++) {
    const s = c.col[i]! / 255;
    lin[i] = s < 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.setAttribute('color', new THREE.BufferAttribute(lin, 3));
  g.setIndex(new THREE.BufferAttribute(c.index, 1));
  return new THREE.Mesh(g);
}

/** Third-person frames: idle from the front and the side, then the swing from the front. */
export function thirdPersonFrames(file: string): { w: number; h: number; px: Uint8Array }[] {
  const c = readCrowd(file);
  const clip = (n: string): { start: number; count: number } => c.clips.find((k) => k.name === n) ?? c.clips[0]!;
  const idle = clip('Idle_Loop').start;
  // The chop slot (the fourth clip): Sword_Attack for most, M7's spear jab and archer's loose.
  const atk = c.clips[3] ?? clip('Sword_Attack');
  const cam = (yaw: number): View => {
    const eye = new THREE.Vector3(Math.sin(yaw) * 3.2, 1.35, Math.cos(yaw) * 3.2);
    const look = new THREE.Matrix4().lookAt(eye, new THREE.Vector3(0, 0.95, 0), new THREE.Vector3(0, 1, 0)).setPosition(eye);
    return { view: look.invert(), fov: 40, near: 0.1 };
  };
  const shots: [number, number][] = [
    [idle, 0.5],
    [idle, -1.2],
    [idle, Math.PI - 0.4],
    [atk.start + Math.round(atk.count * 0.3), 0.5],
    [atk.start + Math.round(atk.count * 0.5), 0.5],
    [atk.start + Math.round(atk.count * 0.7), 0.5],
  ];
  return shots.map(([f, yaw]) => {
    const cv = new Canvas(360 * SS, 360 * SS);
    drawObject(cv, cam(yaw), skinnedMesh(c, f));
    return toBytes(cv, SS);
  });
}

// ---------- run ----------

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
  const out = args[0] ?? 'weapon-preview';
  const units = args[1] ?? 'public/units';
  fs.mkdirSync(out, { recursive: true });
  for (const w of ['sword', 'axe', 'bow'] as const) {
    if (only && only !== w) continue;
    const s = sheet(firstPersonFrames(createViewModel, w), w === 'bow' ? 2 : 4);
    writePng(path.join(out, `fp-${w}.png`), s.w, s.h, s.px);
    console.log(`fp-${w}.png`);
  }
  for (const w of ['mace', 'crossbow', 'lance', 'torch', 'hammer', 'rod', 'fish', 'deer', 'hatchet', 'logs'] as const) {
    if (only && only !== w) continue;
    const s = sheet(poseFrames(createViewModel, w), 3);
    writePng(path.join(out, `fp-${w}.png`), s.w, s.h, s.px);
    console.log(`fp-${w}.png`);
  }
  if (!only || only === 'grips') {
    const s = sheet(gripFrames(createViewModel), 3);
    writePng(path.join(out, 'fp-grips.png'), s.w, s.h, s.px);
    console.log('fp-grips.png');
  }
  if (!only || only === 'arrow') {
    const s = sheet(arrowFrames(createViewModel), 3);
    writePng(path.join(out, 'fp-arrow.png'), s.w, s.h, s.px);
    console.log('fp-arrow.png');
  }
  const third = only === 'army' ? ['knight-spear', 'knight-archer', 'knight'] : ['general', 'general-axe', 'general-bow'];
  if (!only || only === 'third' || only === 'army')
    for (const n of third) {
      const s = sheet(thirdPersonFrames(path.join(units, `${n}.bin`)), 3);
      writePng(path.join(out, `tp-${n}.png`), s.w, s.h, s.px);
      console.log(`tp-${n}.png`);
    }
}
