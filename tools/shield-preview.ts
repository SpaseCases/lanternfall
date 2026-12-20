// 7b C: the general's first-person shield, rendered without a browser. Each option is a shield
// place (camera space, through the socket store, never the file), drawn from his eyes and from
// in front, so the owner can pick a hold from pictures.
//
//   node tools/shield-preview.ts [outDir=milestones/7b-shield] [--arm]
//   (--arm also draws the left arm; without it only the shield and its fist show)

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { createViewModel, shieldDefault } from '../src/render/general/viewModel.ts';
import { setSockets, type Place } from '../src/data/sockets.ts';
import { Canvas, drawObject, FP_VIEW, fakeGeneral, H, SS, sheet, toBytes, W, writePng } from './weapon-preview.ts';

type Frame = { w: number; h: number; px: Uint8Array };

const place = (p: [number, number, number], e: [number, number, number]): Place => {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2], 'XYZ'));
  return { p, q: [q.x, q.y, q.z, q.w] };
};

/** The rest options for the owner's question (open question 2). */
export const REST_OPTIONS: { name: string; rest: Place | null }[] = [
  { name: 'now', rest: null },
  { name: 'A low at the left side, edge showing', rest: place([-0.46, -0.5, -0.5], [0.1, 1.2, 0.12]) },
  { name: 'B up in front of the chest', rest: place([-0.16, -0.36, -0.52], [0.05, 0.3, 0.05]) },
  { name: 'C as now, turned to face forward', rest: place(shieldDefault('rest').p, [0.1, 0.15, 0.1]) },
];

/** From his eyes and from in front (a little right and above), with this rest place. */
export function restFrames(rest: Place | null, arm: boolean): Frame[] {
  setSockets({ version: 1, fp: rest ? { shield: { rest } } : {}, crowd: {} });
  const vm = createViewModel();
  for (let i = 0; i < 80; i++) vm.update(fakeGeneral({ weapon: 'sword' }), 0, 0.05, 0, false);
  if (!arm) for (const n of ['arm-l', 'upper-l', 'elbow-l']) vm.group.getObjectByName(n)!.visible = false;
  vm.group.updateMatrixWorld(true);
  const out: Frame[] = [];
  const cv = new Canvas(W * SS, H * SS);
  drawObject(cv, FP_VIEW, vm.group);
  out.push(toBytes(cv, SS));
  const at = new THREE.Vector3(-0.05, -0.35, -0.5);
  const eye = new THREE.Vector3(0.25, 0.3, -1).normalize().multiplyScalar(1.4).add(at);
  const look = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
  const cv2 = new Canvas(W * SS, H * SS);
  drawObject(cv2, { view: look.invert(), fov: 45, near: 0.02 }, vm.group);
  out.push(toBytes(cv2, SS));
  setSockets({ version: 1, fp: {}, crowd: {} });
  return out;
}

const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'milestones/7b-shield';
const arm = process.argv.includes('--arm');
fs.mkdirSync(out, { recursive: true });
const s = sheet(REST_OPTIONS.flatMap((o) => restFrames(o.rest, arm)), 2);
writePng(path.join(out, 'rest-options.png'), s.w, s.h, s.px);
console.log(`rest-options.png: rows ${REST_OPTIONS.map((o) => o.name).join(' | ')}; left his eyes, right from in front`);
