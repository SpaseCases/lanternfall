// 7m: software renders (no browser) of one stone or log wall as the town view draws it: round a
// gentle half circle (from above, outside, inside), on a slope, at a corner, straight, with a tower
// in it. Checks shapes and joints, not the game's look.
//
//   node tools/wall-looks.ts [outDir=milestones/7m-shots] [--log] [--look=stoneA] [--name=look-a] [--only=0,3]

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GRID, TILE } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { clearDeposits, clearTrees } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { MODELS } from '../src/render/city/buildings.ts';
import { WALL_LOOKS } from '../src/render/city/wallLooks.ts';
import { createTownView } from '../src/render/townView.ts';
import { terrainHeight } from '../src/render/city/terrain.ts';
import { sheet, toBytes, writePng } from './weapon-preview.ts';
import { groundMesh, render, townMeshes } from './wall-preview.ts';

const args = process.argv.slice(2);
const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const out = args.find((a) => !a.startsWith('--')) ?? 'milestones/7m-shots';
const look = opt('look');
if (look) Object.assign(MODELS, WALL_LOOKS[look]!());
const grade = args.includes('--log') || look?.startsWith('log') ? 0 : 1;
const B = GRID / 2 + 40;

const s = createState(1, { territory: false });
clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
clearTrees(s, 0, 0, GRID, GRID);
s.wood = s.stone = 1e6;
s.nextRaid = 1e9;
const drag = (x0: number, y0: number, x1: number, y1: number): void => void step(s, [{ t: 'wall', x0, y0, x1, y1, grade }]);
// The half circle of today-curve.png's kind: radius 10 tiles, in short drags.
const at = (a: number): [number, number] => [Math.round(B + 10 * Math.cos(a)), Math.round(B + 10 * Math.sin(a))];
for (let i = 0; i < 8; i++) drag(...at((i * Math.PI) / 8), ...at(((i + 1) * Math.PI) / 8));
// A corner with a straight leg each way, a tower in one of them, and a tower alone.
drag(B + 30, B, B + 44, B);
drag(B + 44, B, B + 44, B + 10);
finishAll(s);
step(s, [{ t: 'build', kind: 'tower', x: B + 37, y: B }, { t: 'build', kind: 'tower', x: B + 60, y: B }]);
finishAll(s);

const scene = new THREE.Scene();
createTownView(scene).update(s, 1);
const shot = (tx: number, ty: number, from: [number, number, number], dist: number, lift = 1.4) => {
  const p = new THREE.Vector3(tx * TILE, 0, ty * TILE);
  p.y = terrainHeight(p.x, p.z) + lift;
  const root = new THREE.Group();
  root.add(groundMesh(s, p, dist * 1.4), townMeshes(scene, p, dist * 1.4));
  return toBytes(render(root, p, from, dist), 2);
};
const views = [
  () => shot(B, B + 5, [0, 1, 0.35], 48),
  () => shot(B + 4, B + 9.8, [0.25, 0.22, 1], 12),
  () => shot(B - 4, B + 9.5, [0.2, 0.3, -1], 12),
  () => shot(B + 9, B + 5, [1, 0.12, 0.25], 13),
  () => shot(B + 37.5, B + 0.5, [0.5, 0.3, 1], 19, 3.6),
  () => shot(B + 44.5, B + 0.5, [0.9, 0.45, -0.8], 13),
  ...(grade ? [] : [() => shot(B + 60.5, B + 0.5, [0.6, 0.3, 1], 20, 4.6)]),
];
const only = opt('only')?.split(',').map(Number);
const sh = sheet(views.filter((_, i) => !only || only.includes(i)).map((v) => v()), 2);
fs.mkdirSync(out, { recursive: true });
const file = path.join(out, `${opt('name') ?? look ?? (grade ? 'stone' : 'log')}.png`);
writePng(file, sh.w, sh.h, sh.px);
console.log(file);
