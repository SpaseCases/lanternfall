// 11c: stone walls as raiders break them down, drawn by the game's own town view (no browser): one
// sheet a look, a corner run with a small tower, and a stair and an engine tower, new and at three wears.
//
//   node tools/wall-break.ts [outDir=asset-shots/break] [--look=A|B|C] [--wear=0,0.3,0.6,0.9] [--view=above|near|inside|tower|stair] [--log]

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { CLANS, wearClan, type ClanId } from '../src/render/city/clanWalls.ts';
import { terrainHeight } from '../src/render/city/terrain.ts';
import { createTownView } from '../src/render/townView.ts';
import { GRID, TILE } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { clearDeposits, clearTrees } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { maxHp } from '../src/sim/walls.ts';
import { groundMesh, render, townMeshes } from './wall-preview.ts';
import { sheet, toBytes, writePng } from './weapon-preview.ts';

const args = process.argv.slice(2);
const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const out = args.find((a) => !a.startsWith('--')) ?? 'asset-shots/break';
const log = args.includes('--log');
const wears = (opt('wear') ?? '0,0.3,0.6,0.9').split(',').map(Number);
const VIEWS: Record<string, { at: [number, number]; from: [number, number, number]; dist: number; lift: number }> = {
  above: { at: [6, 1], from: [0.45, 0.95, 0.9], dist: 32, lift: 1 },
  near: { at: [3, 0], from: [0.3, 0.55, 1], dist: 12, lift: 1.2 },
  inside: { at: [3, 0], from: [0.3, 0.6, -1], dist: 12, lift: 1.2 },
  stair: { at: [26, 1], from: [0.7, 0.75, 1], dist: 21, lift: 3 },
  tower: { at: [8, 0], from: [0.7, 0.6, 1], dist: 19, lift: 3 },
};
const view = VIEWS[opt('view') ?? 'above']!;
const B = GRID / 2 + 40;

const s = createState(1, { territory: false });
clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
clearTrees(s, 0, 0, GRID, GRID);
s.wood = s.stone = 1e6;
s.nextRaid = 1e9;
// The town lies behind it (-z), so the outside faces the pictures.
step(s, [{ t: 'wall', x0: B - 6, y0: B, x1: B + 14, y1: B, grade: log ? 0 : 1 }, { t: 'wall', x0: B + 14, y0: B, x1: B + 14, y1: B - 8, grade: log ? 0 : 1 }]);
finishAll(s);
step(s, [{ t: 'build', kind: 'tower', x: B + 8, y: B }, { t: 'build', kind: 'stairtower', x: B + 22, y: B }, { t: 'build', kind: 'enginetower', x: B + 28, y: B }]);
finishAll(s);
fs.mkdirSync(out, { recursive: true });
for (const look of (opt('look') ?? 'A,B,C').split(',')) {
  wearClan(Object.keys(CLANS).find((k) => CLANS[k as ClanId][log ? 'log' : 'stone'] === look) as ClanId);
  const scene = new THREE.Scene();
  const town = createTownView(scene);
  const p = new THREE.Vector3((B + view.at[0]) * TILE, 0, (B + view.at[1]) * TILE);
  p.y = terrainHeight(p.x, p.z) + view.lift;
  const shots = wears.map((w) => {
    for (const b of s.buildings) if (/wall|tower/.test(b.kind)) b.hp = maxHp(b) * (1 - w);
    town.update(s, 1);
    const root = new THREE.Group();
    root.add(groundMesh(s, p, view.dist), townMeshes(scene, p, view.dist));
    return toBytes(render(root, p, view.from, view.dist), 2);
  });
  const sh = sheet(shots, 2);
  const file = path.join(out, `walls-${log ? 'log-' : ''}${look}-${opt('view') ?? 'above'}.png`);
  writePng(file, sh.w, sh.h, sh.px);
  console.log(file);
}
