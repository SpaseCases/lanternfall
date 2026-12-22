// 7b: one model, checked without a browser. Numbers first (triangles, size, and what clips:
// src/dev/clipChecks.ts), then one PNG of it from several sides, drawn by weapon-preview's software renderer.
//
//   node tools/asset-shot.ts <id> [--angles=4] [--out=asset-shots] [--size=360] [--season=summer]
//                                [--cams=yaw,pitch,metres,x,y,z;...]
//                                [--wear=0..0.5] (7p: how run down a building is)
//                                [--clip=idle] [--phase=0.35] [--pose=rest|block|swing0|swing1|half|full]
//
// Ids are src/dev/catalog.ts's: tower, prop:well, tree:oak, gear:sword, unit:knight, fp:sword.
// An unknown id prints the closest ones and exits 1. `--list` prints every id.
// The general (fp:*) gets one more frame: his own view (fov 72, near 0.3).

import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { CATALOG, closestIds, findEntry, tintOf, type Piece, type Source } from '../src/dev/catalog.ts';
import { clipProblems, line } from '../src/dev/clipChecks.ts';
import { createViewModel } from '../src/render/general/viewModel.ts';
import { visibleGeometry } from '../src/render/hidden.ts';
import type { Part } from '../src/render/props.ts';
import { partsAtWear } from '../src/render/city/wearing.ts';
import { BOW, MELEE, type Season } from '../src/sim/config.ts';
import { horseClip, RIDERS } from '../src/data/riders.ts';
import { Canvas, drawObject, FP_VIEW, fakeGeneral, readCrowd, sheet, skinnedMesh, toBytes, writePng, type View } from './weapon-preview.ts';

const SS = 2;

export interface Shot {
  id: string;
  root: THREE.Object3D;
  /** Draw a 2 m checkerboard under it (things that stand on the ground). */
  ground: boolean;
  tris: number;
  parts: string;
  /** Problem lines from the checks ('' when none ran). */
  checks: string[];
  fp?: boolean;
}

/** What clips in a part-built model, one line each: src/dev/clipChecks.ts says what counts. */
export function partChecks(parts: Part[], mats: (THREE.Matrix4 | undefined)[] = []): string[] {
  const solid = parts.map((p, i) => ({ p, m: mats[i] })).filter((o) => o.p.s !== 'mesh');
  return clipProblems(solid.map((o) => o.p), mats.some((m) => m) ? solid.map((o) => o.m) : undefined).map(line); // leaves and shells of triangles are no solids
}

// ---------- building one entry ----------

function linear(hex: number): THREE.Color {
  return new THREE.Color().setHex(hex); // three converts sRGB hex to linear
}

function partsShot(id: string, src: Extract<Source, { kind: 'parts' }>, season: Season, wear = 0): Shot {
  const root = new THREE.Group();
  const all: Part[] = [];
  const mats: (THREE.Matrix4 | undefined)[] = [];
  let tris = 0;
  for (const p of src.pieces as Piece[]) {
    if (p.only && p.only !== season) continue;
    const tint = tintOf(p, season);
    if (tint === 0) continue;
    const shown = wear || p.parts.some((q) => q.gone) ? partsAtWear(p, wear) : p.parts;
    const g = visibleGeometry(shown);
    if (tint !== 0xffffff) {
      const t = linear(tint);
      const col = g.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * t.r, col.getY(i) * t.g, col.getZ(i) * t.b);
    }
    const mesh = new THREE.Mesh(g);
    if (p.at) mesh.applyMatrix4(p.at);
    root.add(mesh);
    tris += g.getAttribute('position').count / 3;
    for (const q of shown) all.push(q), mats.push(p.at);
  }
  return { id, root, ground: true, tris, parts: String(all.length), checks: partChecks(all, mats) };
}

function crowdShot(id: string, name: string, clip: string, phase: number, units: string): Shot {
  const c = readCrowd(path.join(units, `${name}.bin`));
  const names: Record<string, string> = { idle: 'Idle', walk: 'Walk', run: 'Jog', chop: '', death: 'Death', interact: 'Interact' };
  const order = ['idle', 'walk', 'run', 'chop', 'death', 'interact'];
  // 7g: animal motion names map onto the same slots.
  // 7g: a lance rider is drawn on a horse in the same frame; his own clips keep the horse's names.
  if (RIDERS.includes(name)) {
    const k = c.clips.find((x) => x.name === clip) ?? c.clips[0]!, f = Math.min(k.count - 1, Math.round(k.count * phase)), h = readCrowd(path.join(units, 'horse.bin')), b = h.clips[horseClip(c.clips.indexOf(k))]!;
    const root = new THREE.Group().add(skinnedMesh(c, k.start + f), skinnedMesh(h, b.start + Math.min(b.count - 1, f)));
    return { id, root, ground: true, tris: (c.index.length + h.index.length) / 3, parts: `${k.name} frame ${f} of ${k.count}, on a horse`, checks: [] };
  }
  clip = ({ gallop: 'run', graze: 'chop', fall: 'death', rear: 'interact' } as Record<string, string>)[clip] ?? clip;
  // A villager's clips are named as the game names them.
  const k = c.clips.find((x) => x.name === clip) ?? c.clips[order.indexOf(clip)] ?? c.clips.find((x) => x.name.startsWith(names[clip] ?? 'Idle')) ?? c.clips[0]!;
  const mesh = skinnedMesh(c, k.start + Math.min(k.count - 1, Math.round(k.count * phase)));
  return { id, root: mesh, ground: true, tris: c.index.length / 3, parts: `${k.name} frame ${Math.round(k.count * phase)} of ${k.count}`, checks: [] };
}

function fpShot(id: string, weapon: 'sword' | 'axe' | 'bow', pose: string): Shot {
  const vm = createViewModel();
  for (let i = 0; i < 60; i++) vm.update(fakeGeneral({ weapon }), 0, 0.05, 0, false);
  if (pose === 'block' && weapon === 'sword') for (let i = 0; i < 60; i++) vm.update(fakeGeneral({ weapon, blocking: true }), 0, 0.05, 0, false);
  if ((pose === 'half' || pose === 'full') && weapon === 'bow') {
    const g = fakeGeneral({ weapon, draw: pose === 'full' ? BOW.fullDraw : Math.round(BOW.fullDraw * 0.5) });
    for (let i = 0; i < 60; i++) vm.update(g, 0, 0.05, 0, false);
  }
  if ((pose === 'swing0' || pose === 'swing1') && weapon !== 'bow') {
    const combo = pose === 'swing0' ? 0 : 1;
    const t = MELEE[weapon].windup[combo]! + 1;
    vm.update(fakeGeneral({ weapon, swing: Math.floor(t), combo }), t, 0, 0, false);
  }
  let tris = 0;
  let meshes = 0;
  vm.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    const g = m.geometry;
    tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    meshes++;
  });
  return { id, root: vm.group, ground: false, tris, parts: `${meshes} meshes, pose ${pose}`, checks: [], fp: true };
}

async function gearShot(id: string, kind: string, on: string): Promise<Shot> {
  const { gearAlone } = await import('./people/army/piece.ts');
  const p = gearAlone(kind);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(p.col, 3));
  g.computeBoundingBox();
  const ctr = g.boundingBox!.getCenter(new THREE.Vector3());
  g.translate(-ctr.x, -ctr.y, -ctr.z);
  return { id, root: new THREE.Mesh(g), ground: false, tris: p.pos.length / 9, parts: `${kind}, carried by ${on}`, checks: [] };
}

export async function buildShot(id: string, o: { season?: Season; clip?: string; phase?: number; pose?: string; units?: string; wear?: number } = {}): Promise<Shot> {
  const e = findEntry(id);
  if (!e) throw new Error(`unknown id ${id}`);
  const src = e.build();
  if (src.kind === 'parts') return partsShot(id, src, o.season ?? 'summer', o.wear);
  if (src.kind === 'crowd') return crowdShot(id, src.name, o.clip ?? 'idle', o.phase ?? 0.35, o.units ?? 'public/units');
  if (src.kind === 'fp') return fpShot(id, src.weapon, o.pose ?? 'rest');
  return gearShot(id, src.gear, src.on);
}

// ---------- the picture ----------

/** Bounds of the visible meshes only (the general's arms keep the other weapons, hidden). */
export function visibleBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const visit = (o: THREE.Object3D): void => {
    if (!o.visible) return;
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld));
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  return box;
}

/** A 2 m checkerboard (game tiles) under the box, as triangles. */
export function groundUnder(box: THREE.Box3): THREE.Mesh {
  const x0 = Math.floor((box.min.x - 2) / 2) * 2;
  const x1 = Math.ceil((box.max.x + 2) / 2) * 2;
  const z0 = Math.floor((box.min.z - 2) / 2) * 2;
  const z1 = Math.ceil((box.max.z + 2) / 2) * 2;
  const pos: number[] = [];
  const col: number[] = [];
  const a = linear(0x5a6b45);
  const b = linear(0x66784e);
  for (let x = x0; x < x1; x += 2)
    for (let z = z0; z < z1; z += 2) {
      pos.push(x, 0, z, x, 0, z + 2, x + 2, 0, z + 2, x, 0, z, x + 2, 0, z + 2, x + 2, 0, z);
      const c = ((x - x0) / 2 + (z - z0) / 2) % 2 ? a : b;
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(g);
}

/** A chosen camera: turn and height in degrees, metres from the point it looks at. */
export type Cam = [yaw: number, pitch: number, dist: number, x: number, y: number, z: number];

export function render(shot: Shot, angles: number, size: number, cams: Cam[] = []): { w: number; h: number; px: Uint8Array } {
  const box = visibleBox(shot.root);
  const ctr = box.getCenter(new THREE.Vector3());
  const r = Math.max(0.05, box.getSize(new THREE.Vector3()).length() / 2);
  const fov = 40;
  const dist = (r / Math.tan(((fov / 2) * Math.PI) / 180)) * 1.08;
  const scene = new THREE.Group();
  scene.add(shot.root);
  if (shot.ground) scene.add(groundUnder(box));
  const frames = [];
  for (const [yaw, pitch, d, x, y, z] of cams) {
    const a = (yaw * Math.PI) / 180;
    const p = (pitch * Math.PI) / 180;
    const at = new THREE.Vector3(x, y, z);
    const eye = new THREE.Vector3(Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)).multiplyScalar(d).add(at);
    const cv = new Canvas(size * SS, size * SS);
    drawObject(cv, { view: new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye).invert(), fov, near: 0.3 }, scene);
    frames.push(toBytes(cv, SS));
  }
  for (let k = 0; k < (cams.length ? 0 : angles); k++) {
    const yaw = ((35 + (k * 360) / angles) * Math.PI) / 180;
    const pitch = (18 * Math.PI) / 180;
    const eye = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(ctr);
    const look = new THREE.Matrix4().lookAt(eye, ctr, new THREE.Vector3(0, 1, 0)).setPosition(eye);
    const view: View = { view: look.invert(), fov, near: Math.max(0.01, dist - r * 1.5) };
    const cv = new Canvas(size * SS, size * SS);
    drawObject(cv, view, scene);
    frames.push(toBytes(cv, SS));
  }
  if (shot.fp) {
    // His own view: the first-person camera at the origin, as weapon-preview draws it.
    const cv = new Canvas(size * SS, size * SS);
    drawObject(cv, { ...FP_VIEW, view: new THREE.Matrix4() }, shot.root);
    frames.push(toBytes(cv, SS));
  }
  return sheet(frames, frames.length <= 2 ? frames.length : frames.length <= 4 ? 2 : 3);
}

// ---------- run ----------

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const arg = (k: string): string | undefined => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const id = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (process.argv.includes('--list') || !id) {
    console.log(CATALOG.map((e) => e.id).join(' '));
    process.exit(id || process.argv.includes('--list') ? 0 : 1);
  }
  if (!findEntry(id)) {
    console.log(`no model "${id}". Closest: ${closestIds(id).join(', ')}`);
    process.exit(1);
  }
  const t0 = process.hrtime.bigint();
  let shot: Shot;
  try {
    shot = await buildShot(id, { season: (arg('season') as Season) ?? 'summer', clip: arg('clip'), phase: arg('phase') ? Number(arg('phase')) : undefined, pose: arg('pose'), wear: Number(arg('wear') ?? 0) });
  } catch (e) {
    console.log(`${id}: ${(e as Error).message}`);
    process.exit(1);
  }
  const box = visibleBox(shot.root);
  const s = box.getSize(new THREE.Vector3());
  console.log(`${id}: ${shot.tris} tris, ${s.x.toFixed(2)} × ${s.y.toFixed(2)} × ${s.z.toFixed(2)} m, parts ${shot.parts}`);
  const partsKind = findEntry(id)!.build().kind === 'parts';
  if (!partsKind) console.log('checks: n/a (touching and same-plane checks run on part-built models only)');
  else if (!shot.checks.length) console.log('checks: nothing clips, flickers or floats');
  else for (const c of shot.checks) console.log(`  ${c}`);
  const angles = Math.max(1, Number(arg('angles') ?? 4));
  const size = Math.max(64, Number(arg('size') ?? 360));
  const cams = (arg('cams') ?? '').split(';').filter(Boolean).map((c) => c.split(',').map(Number) as Cam);
  const img = render(shot, angles, size, cams);
  const out = arg('out') ?? 'asset-shots';
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, `${id.replace(/[^a-z0-9-]+/gi, '-')}.png`);
  writePng(file, img.w, img.h, img.px);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log(`${file}: ${img.w}×${img.h} (${angles} sides from 35° yaw, 18° up${shot.fp ? ', then his own view' : ''}), ${ms.toFixed(0)} ms`);
}
