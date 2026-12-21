// 7e: software renders (no browser) of the trees before and after 7e: pine, spruce, oak and birch at
// the old size, then about a quarter taller (TREE_GROW), then an old giant (GIANT, twice the old
// size) of each, beside a house and a villager for scale. The game's own tree models, flat shading,
// summer crowns; not the game's look (no textures, fog, shadows or outlines).
//   node tools/tree-preview.ts [outDir=milestones/7e-shots]
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { buildGeometry, type Part } from '../src/render/props.ts';
import { MODELS } from '../src/render/city/buildings.ts';
import { GIANT, TREE_GROW } from '../src/render/city/forest.ts';
import { birchCrown, birchTrunk, oakCrown, oakTrunk, pineCrown, pineTrunk, spruceCrown, spruceTrunk } from '../src/render/city/nature.ts';
import { Canvas, drawObject, toBytes, writePng } from './weapon-preview.ts';

const W = 900;
const H = 420;
const SS = 2;

function mesh(parts: Part[], tint?: number): THREE.Mesh {
  const g = buildGeometry(parts, 'smooth');
  if (tint !== undefined) {
    const c = new THREE.Color(tint);
    const col = g.getAttribute('color');
    for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * c.r, col.getY(i) * c.g, col.getZ(i) * c.b);
  }
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
}

const KINDS: Array<[THREE.Mesh[], number]> = [
  [[mesh(pineCrown(), 0x38573a), mesh(pineTrunk())], 1],
  [[mesh(spruceCrown(), 0x2c463b), mesh(spruceTrunk())], 1.15],
  [[mesh(oakCrown(), 0x5e7a3a), mesh(oakTrunk())], 1],
  [[mesh(birchCrown(), 0x7a9547), mesh(birchTrunk())], 1],
];
const HOUSE = mesh(MODELS.houseA.parts);
const BODY = mesh([{ s: 'box', x: 0, y: 0, z: 0, w: 0.45, h: 1.15, d: 0.3, c: 0x6a4b2f }, { s: 'box', x: 0, y: 1.15, z: 0, w: 0.28, h: 0.3, d: 0.28, c: 0xd8b08c }]);
const GROUND = mesh([{ s: 'box', x: 0, y: -0.05, z: 0, w: 200, h: 0.05, d: 200, c: 0x6f8f4a }]);

function place(root: THREE.Object3D, src: THREE.Mesh, x: number, z: number, s: number, sy = 1): void {
  const m = new THREE.Mesh(src.geometry, src.material);
  m.position.set(x, 0, z);
  m.scale.set(s, s * sy, s);
  root.add(m);
}

function shot(scale: number): { w: number; h: number; px: Uint8Array } {
  const root = new THREE.Group();
  place(root, GROUND, 0, 0, 1);
  place(root, HOUSE, -15, 1, 1);
  place(root, BODY, -10.5, 2, 1);
  KINDS.forEach(([parts, sy], i) => { for (const p of parts) place(root, p, -6 + i * 8, 0, scale, sy); });
  const at = new THREE.Vector3(0, 7.5, 0);
  const eye = new THREE.Vector3(0, 5, 32);
  const look = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
  const cv = new Canvas(W * SS, H * SS);
  drawObject(cv, { view: look.invert(), fov: 40, near: 0.1 }, root);
  return toBytes(cv, SS);
}

const out = process.argv[2] ?? 'milestones/7e-shots';
fs.mkdirSync(out, { recursive: true });
const rows = [shot(1), shot(TREE_GROW), shot(GIANT)];
const px = new Uint8Array(W * (H * 3 + 12) * 3).fill(24);
rows.forEach((r, k) => { for (let y = 0; y < H; y++) px.set(r.px.subarray(y * W * 3, (y + 1) * W * 3), ((k * (H + 6) + y) * W) * 3); });
const file = path.join(out, 'trees-before-after.png');
writePng(file, W, H * 3 + 12, px);
console.log('wrote', file, '(rows: before ×1, after ×' + TREE_GROW + ', giant ×' + GIANT + ')');
