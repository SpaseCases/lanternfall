// 7e: software renders (no browser) of the stone and ore deposits, the game's own models
// (MODELS.stoneRocks / oreRocks, scaled as townView scales them by what's left) on flat green ground.
// Checks shape and how each kind reads from overhead, not the game's look (no textures, shadows, fog).
//   ore.png   each kind close up, then both side by side from the overhead camera's height
//
//   node tools/ore-preview.ts [outDir=milestones/7e-shots]

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { TILE } from '../src/sim/config.ts';
import { MODELS } from '../src/render/city/buildings.ts';
import { buildGeometry } from '../src/render/props.ts';
import { Canvas, drawObject, sheet, toBytes, writePng } from './weapon-preview.ts';

const W = 640;
const H = 420;
const SS = 2;

/** A patch of deposit tiles: kind per tile, full or part dug, turned by tile like townView. */
function field(tiles: { x: number; y: number; ore: boolean; left: number }[]): THREE.Group {
  const g = new THREE.Group();
  const geo = { stone: buildGeometry(MODELS.stoneRocks.parts, 'smooth'), ore: buildGeometry(MODELS.oreRocks.parts, 'smooth') };
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  for (const t of tiles) {
    const m = new THREE.Mesh(t.ore ? geo.ore : geo.stone, mat);
    const k = 0.45 + 0.55 * t.left;
    m.position.set((t.x + 0.5) * TILE, 0, (t.y + 0.5) * TILE);
    m.rotation.y = ((((t.x * 384 + t.y) * 2654435761) >>> 0) / 4294967296) * Math.PI * 2;
    m.scale.setScalar(k);
    g.add(m);
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6f8f4a }));
  ground.position.y = -0.01;
  g.add(ground);
  return g;
}

function shot(root: THREE.Object3D, at: [number, number, number], from: [number, number, number], dist: number, fov = 40) {
  const a = new THREE.Vector3(...at);
  const eye = new THREE.Vector3(...from).normalize().multiplyScalar(dist).add(a);
  const look = new THREE.Matrix4().lookAt(eye, a, new THREE.Vector3(0, 1, 0)).setPosition(eye);
  const cv = new Canvas(W * SS, H * SS);
  drawObject(cv, { view: look.invert(), fov, near: 0.1 }, root);
  return toBytes(cv, SS);
}

const out = process.argv[2] ?? 'milestones/7e-shots';
fs.mkdirSync(out, { recursive: true });
// Stone patch at x 0..3, ore patch at x 8..11; a few part dug.
const tiles: { x: number; y: number; ore: boolean; left: number }[] = [];
for (let y = 0; y < 3; y++)
  for (let x = 0; x < 3; x++) {
    const left = (x + y) % 4 === 3 ? 0.3 : 1;
    tiles.push({ x, y, ore: false, left }, { x: x + 8, y, ore: true, left });
  }
const root = field(tiles);
const frames = [
  shot(root, [3, 0.8, 3], [1, 0.7, 1.3], 9),
  shot(root, [19, 0.8, 3], [1, 0.7, 1.3], 9),
  shot(root, [11, 0, 3], [0.2, 1, 0.45], 40),
  shot(root, [11, 0, 3], [0, 1, 0.01], 70),
];
const img = sheet(frames, 2);
writePng(path.join(out, process.argv[3] ?? 'ore.png'), img.w, img.h, img.px);
console.log('wrote', path.join(out, process.argv[3] ?? 'ore.png'));
