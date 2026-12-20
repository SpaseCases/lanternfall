// 7f: software renders (no browser) of the main building at each level, drawn by the game's own
// town view: the camp, the camp being raised to a hall (scaffold), the hall, the manor and the
// keep, each from the front and from behind, plus all five side by side from above. Checks shapes,
// not the game's look (no textures, shadows, fog or outlines). Writes into outDir:
//   seat-camp.png, seat-raising.png, seat-hall.png, seat-manor.png, seat-keep.png, seat-levels.png
//
//   node tools/seat-preview.ts [outDir=milestones/7f-shots] [seed=1]

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { BUILDINGS, TILE } from '../src/sim/config.ts';
import { keepOf } from '../src/sim/grid.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';
import { createTownView } from '../src/render/townView.ts';
import { terrainHeight } from '../src/render/city/terrain.ts';
import { sheet, toBytes, writePng } from './weapon-preview.ts';
import { groundMesh, render, townMeshes } from './wall-preview.ts';

type Img = { w: number; h: number; px: Uint8Array };
const out = process.argv[2] ?? 'milestones/7f-shots';
const seed = Number(process.argv[3] ?? 1);
fs.mkdirSync(out, { recursive: true });

/** A new town with its main building at `grade`, raising if `raising`. */
function town(grade: number, raising: boolean): SimState {
  const s = createState(seed);
  const k = keepOf(s)!;
  k.grade = grade;
  k.work = raising ? 100 : 0;
  return s;
}

function shot(s: SimState, from: [number, number, number], dist: number, lift = 2.2): Img {
  const scene = new THREE.Scene();
  createTownView(scene).update(s, 1);
  const k = keepOf(s)!;
  const half = (BUILDINGS.keep.size * TILE) / 2;
  const at = new THREE.Vector3(k.x * TILE + half, 0, k.y * TILE + half);
  at.y = terrainHeight(at.x, at.z) + lift;
  const root = new THREE.Group();
  root.add(groundMesh(s, at, dist * 1.4), townMeshes(scene, at, 12));
  return toBytes(render(root, at, from, dist), 2);
}

const write = (name: string, frames: Img[], cols = 2): void => {
  const sh = sheet(frames, cols);
  writePng(path.join(out, name), sh.w, sh.h, sh.px);
  console.log(name);
};
const stages: [string, number, boolean][] = [['camp', 0, false], ['raising', 1, true], ['hall', 1, false], ['manor', 2, false], ['keep', 3, false]];
const tops: Img[] = [];
for (const [name, grade, raising] of stages) {
  const s = town(grade, raising);
  write(`seat-${name}.png`, [shot(s, [0.55, 0.42, 1], 15), shot(s, [-0.7, 0.5, -1], 15)]);
  tops.push(shot(s, [0.45, 0.75, 1], 19));
}
write('seat-levels.png', tops, 3);
