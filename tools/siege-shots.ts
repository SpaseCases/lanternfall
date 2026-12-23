// 8a: software renders (no browser) of the siege's models: each engine being built and at work, the
// ladders against a wall, the camp's tents. Not the game's look. Prints triangles per piece.
//
//   node tools/siege-shots.ts [outDir=milestones/8a-shots/models] [--only=ram,tower,catapult,trebuchet,ladder,camp] [--count]

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { MODELS } from '../src/render/city/buildings.ts';
import { smoothGeometry, type Part } from '../src/render/props.ts';
import { campPlan } from '../src/render/siegeCamp.ts';
import { COCKED, LADDER_LONG, SIEGE_PARTS, siegeLook, siegePieces, throwLook, type SiegeLook, type SiegePiece } from '../src/render/siegeModels.ts';
import { SIEGE_SHOT } from '../src/sim/config.ts';
import { Canvas, drawObject, sheet, toBytes, writePng } from './weapon-preview.ts';

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith('--')) ?? 'milestones/8a-shots/models';
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
if (args.includes('--count')) {
  for (const k of Object.keys(SIEGE_PARTS) as SiegePiece[]) console.log(`${k}: ${smoothGeometry(SIEGE_PARTS[k]()).attributes.position!.count / 3} triangles`);
}
fs.mkdirSync(out, { recursive: true });

const geos = new Map<SiegePiece, THREE.BufferGeometry>();
const piece = (k: SiegePiece, m = new THREE.Matrix4()): THREE.Mesh => {
  if (!geos.has(k)) geos.set(k, smoothGeometry(SIEGE_PARTS[k]()));
  const o = new THREE.Mesh(geos.get(k)!);
  o.applyMatrix4(m);
  return o;
};
const engine = (l: SiegeLook): THREE.Group => new THREE.Group().add(...siegePieces(l).map((p) => piece(p.piece, p.m)));
const man = (x: number, z: number, y = 0): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.75, 10), new THREE.MeshBasicMaterial({ color: 0x5577aa }));
  m.position.set(x, y + 0.88, z);
  return m;
};
/** A straight stone wall along x, its outside toward -z, `z` its middle. */
const wall = (z: number): THREE.Group => {
  const g = new THREE.Group();
  for (let i = -4; i <= 4; i++) {
    const o = new THREE.Mesh(smoothGeometry((MODELS as unknown as Record<string, { parts: Part[] }>)[i % 2 ? 'wallSpanA' : 'wallSpanB']!.parts));
    o.position.set(i, 0, z);
    g.add(o);
  }
  return g;
};
function look(root: THREE.Object3D, eye: THREE.Vector3, at: THREE.Vector3, fov = 40): ReturnType<typeof toBytes> {
  root.updateMatrixWorld(true);
  const m = new THREE.Matrix4().lookAt(eye, at, v(0, 1, 0)).setPosition(eye);
  const cv = new Canvas(760, 640);
  drawObject(cv, { view: m.invert(), fov, near: 0.08 }, root);
  return toBytes(cv, 2);
}
const save = (name: string, frames: ReturnType<typeof toBytes>[], cols: number): void => {
  const s = sheet(frames, cols);
  writePng(path.join(out, `${name}.png`), s.w, s.h, s.px);
  console.log(path.join(out, `${name}.png`));
};
const want = (k: string): boolean => !only || only.includes(k);
const arm = (k: 'catapult' | 'trebuchet', cd: number, since = 1) => ({ ...throwLook(k, cd, SIEGE_SHOT[k].reloadTicks, since, true) });

if (want('ram')) save('ram', [
  look(new THREE.Group().add(engine(siegeLook('ram')), man(1.9, -1)), v(5.5, 4.2, 5.5), v(0, 1.1, -0.4), 36),
  look(engine(siegeLook('ram', { swing: 0.9 })), v(6.5, 1.8, 1), v(0, 1.1, -0.4), 36),
  look(engine(siegeLook('ram')), v(-4, 9, -5), v(0, 1, -0.6), 32),
  look(engine(siegeLook('ram', { built: 0.7 })), v(6, 4.4, 5), v(0.8, 1, -0.4), 40),
], 2);
if (want('tower')) save('tower', [
  look(new THREE.Group().add(engine(siegeLook('tower')), man(2.2, 0)), v(8, 6, 9), v(0, 3.2, 0), 40),
  look(new THREE.Group().add(engine(siegeLook('tower', { bridge: 1 })), wall(2), man(0, 2, 2.2)), v(10, 6.5, 1), v(0, 3, 0.8), 42),
  look(engine(siegeLook('tower', { bridge: 1 })), v(-7, 8, -9), v(0, 3, 0), 42),
  look(engine(siegeLook('tower', { built: 0.6 })), v(8, 5, 8), v(0.8, 2.6, 0), 44),
], 2);
if (want('catapult')) save('catapult', [
  look(new THREE.Group().add(engine(siegeLook('catapult')), man(2, -1)), v(6, 4.5, 6), v(0, 1.4, 0), 38),
  look(engine(siegeLook('catapult', { arm: arm('catapult', 3) })), v(7.5, 2.5, 0), v(0, 1.6, 0), 38),
  look(engine(siegeLook('catapult', { arm: { ...COCKED, draw: 0, armed: false } })), v(-5, 6, -6), v(0, 1.4, 0), 38),
  look(engine(siegeLook('catapult', { built: 0.5 })), v(6, 4.5, 6), v(0.8, 1, 0), 40),
], 2);
if (want('trebuchet')) save('trebuchet', [
  look(new THREE.Group().add(engine(siegeLook('trebuchet')), man(2.4, 2)), v(14, 8, 10), v(0, 3.4, -0.6), 40),
  ...[9, 5, 2, 0].map((cd) => look(engine(siegeLook('trebuchet', { arm: arm('trebuchet', cd) })), v(20, 5, -0.5), v(0, 6, -0.5), 46)),
  look(engine(siegeLook('trebuchet', { arm: arm('trebuchet', SIEGE_SHOT.trebuchet.reloadTicks * 0.5) })), v(-14, 9, -10), v(0, 4, -0.6), 42),
], 3);
if (want('ladder')) {
  // Against a stone wall, going over, flat.
  const at = (x: number, tilt: number): THREE.Mesh => piece('ladder', new THREE.Matrix4().makeTranslation(x, 0.06, 2 - 1.87).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeRotationX(-tilt)));
  save('ladder', [look(new THREE.Group().add(wall(2), at(-2, 0.31), at(0, -0.6), at(2, -1.5), man(-3.2, 0)), v(5, 5, -8), v(0, 1.6, 0.6), 40), look(new THREE.Group().add(wall(2), at(0, 0.31)), v(8, 2, 0.6), v(0, 1.8, 0.8), 34)], 2);
  console.log(`ladder ${LADDER_LONG} m`);
}
if (want('camp')) {
  // The four ways to camp, 34 men, the town to the south; then every piece in a row.
  save('camp', [0, 1, 2, 3].map((pick) => {
    const g = new THREE.Group();
    const plan = campPlan({ pick, x: 0, z: 0, toTown: 0, men: 34, free: () => true });
    for (const o of plan.items) g.add(piece(o.piece, new THREE.Matrix4().makeRotationY(o.yaw).setPosition(o.x, 0, o.z).scale(v(o.size, o.size, o.size))));
    for (const f of plan.fires) g.add(piece('pile', new THREE.Matrix4().makeScale(0.3, 0.3, 0.3).setPosition(f.x, 0, f.z)));
    console.log(plan.layout, plan.items.length, 'pieces');
    return look(g, v(8, 27, 26), v(0, 0, -5), 44);
  }), 2);
  const g = new THREE.Group();
  for (const [i, k] of (['tentA', 'tentB', 'tentC', 'tentD', 'tentE', 'tentF', 'rack', 'stores', 'spit', 'totem', 'stakes', 'seats', 'cart', 'standard', 'wreck'] as const).entries()) g.add(piece(k, new THREE.Matrix4().makeTranslation((i % 5) * 4.6 - 9.2, 0, Math.floor(i / 5) * 5 - 5)));
  save('camp-gear', [look(g, v(3, 13, 19), v(0, 0, 0), 46)], 1);
}
