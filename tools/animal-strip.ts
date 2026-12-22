// 7g: frame strips of an animal's motion from the side (no browser), the ground scrolling under it
// at the clip's own speed so a sliding hoof shows against the squares.
//
//   node tools/animal-strip.ts <name> <clip> [frames=8] [--out=milestones/7g-shots] [--size=300] [--yaw=90]
//   e.g. node tools/animal-strip.ts horse gallop 8
//
// Reads public/units/<name>.bin. Clip names: idle walk gallop graze fall rear trot (or the slot names).

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { groundUnder } from './asset-shot.ts';
import { Canvas, drawObject, readCrowd, sheet, skinnedMesh, toBytes, writePng, type View } from './weapon-preview.ts';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const arg = (k: string): string | undefined => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const [name = 'horse', clipArg = 'walk', nArg = '8'] = args;
const out = arg('out') ?? 'milestones/7g-shots';
const size = Number(arg('size') ?? 300);
const yawDeg = Number(arg('yaw') ?? 90);
const SLOT: Record<string, number> = { idle: 0, walk: 1, gallop: 2, run: 2, graze: 3, chop: 3, fall: 4, death: 4, rear: 5, interact: 5, trot: 6 };

const c = readCrowd(path.join('public/units', `${name}.bin`));
const clip = c.clips[SLOT[clipArg] ?? 0]!;
const n = Math.min(clip.count, Number(nArg));
const speed = clip.speed ?? 0;
// One camera for every frame, framed on the first frame's box.
const box = new THREE.Box3().setFromObject(skinnedMesh(c, clip.start));
box.expandByScalar(0.15);
const ctr = box.getCenter(new THREE.Vector3());
const r = box.getSize(new THREE.Vector3()).length() / 2;
const fov = 34;
const dist = (r / Math.tan(((fov / 2) * Math.PI) / 180)) * 1.02;
const yaw = (yawDeg * Math.PI) / 180;
const pitch = (6 * Math.PI) / 180;
const eye = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(ctr);
const view: View = { view: new THREE.Matrix4().lookAt(eye, ctr, new THREE.Vector3(0, 1, 0)).setPosition(eye).invert(), fov, near: Math.max(0.01, dist - r * 1.5) };
const frames = [];
const groundBox = box.clone().expandByScalar(4);
for (let k = 0; k < n; k++) {
  const f = Math.round((k * clip.count) / n);
  const scene = new THREE.Group();
  scene.add(skinnedMesh(c, clip.start + f));
  const ground = groundUnder(groundBox);
  // The clip runs in place: move the ground back at the clip's speed (mod one 2 m tile pair).
  const t = f / c.fps;
  ground.position.z = -((speed * t) % 4);
  scene.add(ground);
  const cv = new Canvas(size * 2, size * 2);
  drawObject(cv, view, scene);
  frames.push(toBytes(cv, 2));
}
fs.mkdirSync(out, { recursive: true });
const s = sheet(frames, Math.min(4, n));
const file = path.join(out, `${name}-${clipArg}.png`);
writePng(file, s.w, s.h, s.px);
console.log(`${file}: ${n} of ${clip.count} frames (${clip.name}, ${speed.toFixed(2)} m/s), ${s.w}×${s.h}`);
