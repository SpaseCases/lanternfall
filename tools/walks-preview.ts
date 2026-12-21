// 7j: software renders (no browser) of men up top, drawn by the game's own town view on plain
// ground (flat-shaded, no textures, shadows or outlines), people as plain figures at the height the
// sim puts them (heightOf over the building's footing, as unitView's feetAt does):
//   up-lookout.png     archers up a fire lookout (alone, any side), close and from further off
//   up-log-tower.png   archers up a log tower in a palisade (the palisade has no walk: the rest stand behind it)
//   up-stone-walk.png  archers on a stone wall's walk and its stone tower, from outside and inside
//   up-stairs.png      the stone steps up the inside of a stone wall, and archers climbing them
//   up-general.png     the general's eyes from the stone tower's floor, raiders below; and him up there from outside
//   up-raid.png        the same band against all three, a few seconds into the fight, from above
//
//   node tools/walks-preview.ts [outDir=milestones/7j-shots]

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GENERAL, GRID, RAIDER, TICK_HZ, TILE } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { clearDeposits, clearTrees } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { addRaider, createState } from '../src/sim/state.ts';
import type { GeneralInput, SimState, Squad, Unit } from '../src/sim/types.ts';
import { deckTile, heightOf } from '../src/sim/walks.ts';
import { createTownView, footingSpan } from '../src/render/townView.ts';
import { terrainHeight } from '../src/render/city/terrain.ts';
import { sheet, toBytes, writePng } from './weapon-preview.ts';
import { groundMesh, render, townMeshes } from './wall-preview.ts';

type Img = { w: number; h: number; px: Uint8Array };
const SS = 2;
const B = GRID / 2 + 24;
const STONE = { y: B, x0: B, x1: B + 14, tower: B + 7 };
const LOG = { y: B + 22, x0: B, x1: B + 14, tower: B + 7 };
const LOOK = { x: B + 30, y: B + 10 };

function town(): { s: SimState; squads: Squad[] } {
  const s = createState(1, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  clearTrees(s, 0, 0, GRID, GRID);
  s.wood = 1e6;
  s.stone = 1e6;
  s.weapons = 100;
  s.nextRaid = 1e9;
  step(s, [
    { t: 'wall', x0: STONE.x0, y0: STONE.y, x1: STONE.x1, y1: STONE.y, grade: 1 },
    { t: 'wall', x0: LOG.x0, y0: LOG.y, x1: LOG.x1, y1: LOG.y, grade: 0 },
  ]);
  finishAll(s);
  step(s, [
    { t: 'build', kind: 'tower', x: STONE.tower, y: STONE.y },
    { t: 'build', kind: 'tower', x: LOG.tower, y: LOG.y },
    { t: 'build', kind: 'tower', x: LOOK.x, y: LOOK.y },
  ]);
  finishAll(s);
  const squads: Squad[] = [];
  const post = (x: number, z: number, n: number): void => {
    step(s, [{ t: 'squad', type: 'archer', size: n, x, z: z - 8, fx: 0, fz: 1 }]);
    const q = s.squads[s.squads.length - 1]!;
    squads.push(q);
    step(s, [{ t: 'order', squad: q.id, order: 'walls', x, z }]);
  };
  post((STONE.tower + 0.5) * TILE, (STONE.y + 0.5) * TILE, 9);
  post((LOG.tower + 0.5) * TILE, (LOG.y + 0.5) * TILE, 6);
  post((LOOK.x + 0.5) * TILE, (LOOK.y + 0.5) * TILE, 3);
  for (let i = 0; i < 30 * TICK_HZ; i++) step(s);
  return { s, squads };
}

/** Where a unit's feet are drawn: unitView's feetAt (the land, or the floor up top over its footing). */
function feet(s: SimState, u: Unit): number {
  const g = terrainHeight(u.x, u.z);
  const h = heightOf(s, u);
  if (h <= 0) return g;
  const t = u.climbTo >= 0 && !u.up ? u.climbTo : deckTile(s, u.x, u.z);
  if (t < 0) return g + h;
  return Math.max(g, footingSpan((t % GRID) * TILE, Math.floor(t / GRID) * TILE, TILE)[0]) + h;
}

/** People as plain figures: archers in blue with a bow stave, raiders red, the general in steel. */
function figures(s: SimState, skipGeneral = false, at?: THREE.Vector3, r = Infinity): THREE.Group {
  const g = new THREE.Group();
  const mat = (c: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: c });
  const cloth = { soldier: mat(0x3a5a9a), raider: mat(0x8a3328), general: mat(0xb8bcc4) };
  const skin = mat(0xc89a78);
  const wood = mat(0x6a4a26);
  const body = new THREE.BoxGeometry(0.5, 1.1, 0.32);
  const head = new THREE.BoxGeometry(0.28, 0.3, 0.28);
  const bow = new THREE.BoxGeometry(0.05, 1.3, 0.05);
  for (const u of s.units) {
    if (u.hp <= 0 || (u.kind !== 'soldier' && u.kind !== 'raider' && u.kind !== 'general')) continue;
    if (u.kind === 'general' && skipGeneral) continue;
    if (at && Math.hypot(u.x - at.x, u.z - at.z) > r) continue; // past the drawn ground they'd hang in the sky
    const y = feet(s, u);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, dx: number, dy: number): void => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(u.x + dx, y + dy, u.z);
      g.add(mesh);
    };
    add(body, cloth[u.kind as 'soldier' | 'raider' | 'general'], 0, 0.58);
    add(head, skin, 0, 1.3);
    if (u.kind === 'soldier') add(bow, wood, 0.32, 1.0);
  }
  return g;
}

function shot(s: SimState, scene: THREE.Scene, x: number, z: number, y: number, from: [number, number, number], dist: number, fov = 40, skipGeneral = false): Img {
  const at = new THREE.Vector3(x, terrainHeight(x, z) + y, z);
  const r = Math.max(30, dist * 1.4);
  const root = new THREE.Group();
  root.add(groundMesh(s, at, r), townMeshes(scene, at, r), figures(s, skipGeneral, at, r));
  return toBytes(render(root, at, from, dist, fov), SS);
}

const out = process.argv[2] ?? 'milestones/7j-shots';
fs.mkdirSync(out, { recursive: true });
const write = (name: string, frames: Img[], cols = 2): void => {
  const sh = sheet(frames, cols);
  writePng(path.join(out, name), sh.w, sh.h, sh.px);
  console.log(name);
};

const { s, squads } = town();
const report = squads.map((q) => {
  const men = s.units.filter((u) => u.kind === 'soldier' && u.squad === q.id);
  return `${men.filter((m) => m.up).length}/${men.length} up`;
});
console.log(`archers: stone ${report[0]}, log ${report[1]}, lookout ${report[2]}`);
const scene = new THREE.Scene();
const view = createTownView(scene);
view.update(s, 1);
const mid = (t: number): number => (t + 0.5) * TILE;

write('up-lookout.png', [
  shot(s, scene, mid(LOOK.x), mid(LOOK.y), 4.5, [0.8, 0.45, 1], 14),
  shot(s, scene, mid(LOOK.x), mid(LOOK.y), 4, [-0.6, 0.35, 1], 26),
]);
write('up-log-tower.png', [
  shot(s, scene, mid(LOG.tower), mid(LOG.y), 3.5, [0.6, 0.45, 1], 15),
  shot(s, scene, mid(LOG.tower), mid(LOG.y), 2, [-0.4, 0.6, -1], 22),
]);
write('up-stone-walk.png', [
  shot(s, scene, mid(STONE.tower), mid(STONE.y), 3, [0.5, 0.4, 1], 20),
  shot(s, scene, mid(STONE.tower), mid(STONE.y), 3, [-0.5, 0.55, -1], 20),
]);
write('up-stairs.png', [
  shot(s, scene, mid(STONE.x0 + 4), mid(STONE.y), 1.2, [0.7, 0.35, -1], 9),
  shot(s, scene, mid(STONE.x0 + 8), mid(STONE.y), 1.2, [-0.9, 0.4, -0.8], 10),
]);

// The general: up the stone tower's steps (from the walk's foot), out to its floor, then a band below.
step(s, [{ t: 'general', on: true }]);
const gu = s.units.find((u) => u.kind === 'general')!;
gu.x = mid(STONE.tower - 2);
gu.z = mid(STONE.y - 1);
const walk = (mx: number, mz: number): GeneralInput => ({ mx, mz, fx: 0, fy: 0, fz: 1, click: false, hold: false, block: false, sprint: false, weapon: 'bow' });
for (let i = 0; i < 3 * TICK_HZ && !gu.up; i++) step(s, [{ t: 'gen', input: walk(0, 1) }]);
for (let i = 0; i < 4 * TICK_HZ && gu.x < mid(STONE.tower) - 0.1; i++) step(s, [{ t: 'gen', input: walk(1, 0) }]);
for (let i = 0; i < 10; i++) step(s, [{ t: 'gen', input: walk(0, 0) }]);
console.log(`general: up ${gu.up}, floor ${heightOf(s, gu).toFixed(1)} m`);
const raid = { id: s.nextId++, size: 10, night: false, edge: 0, tick: s.tick, alive: 10, done: false, region: -1, target: -1, leaving: false };
s.raids.push(raid);
for (let k = 0; k < 10; k++) addRaider(s, mid(STONE.tower) + ((k % 5) - 2) * 1.8, mid(STONE.y + 12) + Math.floor(k / 5) * 1.8, RAIDER.hp, raid.id);
for (let i = 0; i < 3 * TICK_HZ; i++) step(s, [{ t: 'gen', input: walk(0, 0) }]);
view.update(s, 1);
// His eyes: on the floor, looking out (south) and down at the band.
const eye = new THREE.Vector3(gu.x, feet(s, gu) + GENERAL.eye, gu.z);
const look = new THREE.Vector3(0, -0.32, 1).normalize();
const eyeShot = (): Img => {
  const at = eye.clone().addScaledVector(look, 10);
  const root = new THREE.Group();
  root.add(groundMesh(s, at, 50), townMeshes(scene, at, 50), figures(s, true, at, 50));
  return toBytes(render(root, at, [-look.x, -look.y, -look.z], 10, 70), SS);
};
write('up-general.png', [eyeShot(), shot(s, scene, gu.x, gu.z, 5, [0.6, 0.35, 1], 16)]);
// A second band at the stone wall: archers on the walk shooting down, the band under the wall.
const raid2 = { ...raid, id: s.nextId++, size: 12, alive: 12, tick: s.tick, done: false };
s.raids.push(raid2);
for (let k = 0; k < 12; k++) addRaider(s, mid(STONE.tower - 6) + (k % 6) * 1.6, mid(STONE.y + 9) + Math.floor(k / 6) * 1.6, RAIDER.hp, raid2.id);
for (let i = 0; i < 9 * TICK_HZ; i++) step(s, [{ t: 'gen', input: walk(0, 0) }]);
view.update(s, 1);
const raiders = s.units.filter((u) => u.kind === 'raider' && u.hp > 0).length;
console.log(`raid: ${raiders} raiders left, archers up ${s.units.filter((u) => u.kind === 'soldier' && u.up).length}`);
write('up-raid.png', [
  shot(s, scene, mid(STONE.tower - 4), mid(STONE.y + 4), 1, [0.35, 0.45, 1], 26),
  shot(s, scene, mid(STONE.tower - 4), mid(STONE.y + 1), 3, [0.3, 0.5, -1], 18),
]);
