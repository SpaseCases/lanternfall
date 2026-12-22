// 7n: software renders (no browser) of the ballista and the catapult through a shot: alone, and on the
// small stone tower and the stair tower's roof in a clan's look. Not the game's look.
//
//   node tools/engine-preview.ts [outDir=milestones/7n-shots] [--clan=frontier] [--only=ballista,catapult,towers]

import path from 'node:path';
import * as THREE from 'three';
import { MODELS } from '../src/render/city/buildings.ts';
import { isClan, wearClan } from '../src/render/city/clanWalls.ts';
import { stairTowerParts } from '../src/render/city/stairTower.ts';
import { ENGINE_PARTS, enginePieces, type EngineLook } from '../src/render/engineModels.ts';
import { visibleGeometry } from '../src/render/hidden.ts';
import { smoothGeometry } from '../src/render/props.ts';
import type { EngineKind } from '../src/sim/config.ts';
import { ENGINE_AT, ENGINE_POSTS, ROOF } from '../src/sim/stairTower.ts';
import { Canvas, drawObject, sheet, toBytes, writePng } from './weapon-preview.ts';

const args = process.argv.slice(2);
const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const out = args.find((a) => !a.startsWith('--')) ?? 'milestones/7n-shots';
const only = opt('only')?.split(',');
const clan = opt('clan') ?? 'frontier';
if (isClan(clan)) wearClan(clan);
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

function engine(l: EngineLook, at: THREE.Vector3, yaw: number): THREE.Group {
  const g = new THREE.Group();
  for (const { piece, m } of enginePieces(l, -yaw)) {
    const mesh = new THREE.Mesh(smoothGeometry(ENGINE_PARTS[piece]()));
    mesh.applyMatrix4(m);
    g.add(mesh);
  }
  g.position.copy(at);
  g.rotation.y = yaw;
  return g;
}
function look(root: THREE.Object3D, eye: THREE.Vector3, at: THREE.Vector3, fov = 40): ReturnType<typeof toBytes> {
  root.updateMatrixWorld(true);
  const m = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
  const cv = new Canvas(960, 840);
  drawObject(cv, { view: m.invert(), fov, near: 0.08 }, root);
  return toBytes(cv, 2);
}
const save = (name: string, frames: ReturnType<typeof toBytes>[], cols: number): void => {
  const s = sheet(frames, cols);
  const file = path.join(out, `${name}.png`);
  writePng(file, s.w, s.h, s.px);
  console.log(file);
};
const steps = (kind: EngineKind): EngineLook[] => [
  { kind, draw: 0, armed: false, winding: false, drum: 0, slope: -0.1 },
  { kind, draw: 0.5, armed: false, winding: true, drum: -7, slope: -0.1 },
  { kind, draw: 1, armed: true, winding: false, drum: -14, slope: -0.3 },
];
for (const kind of ['ballista', 'catapult'] as const) {
  if (only && !only.includes(kind)) continue;
  const c = v(0, kind === 'ballista' ? 1.1 : 0.65, 0);
  save(`engine-${kind}`, steps(kind).flatMap((l) => {
    const g = engine(l, v(0, 0, 0), 0);
    return [v(2.4, 2.2, 2.2), v(3, 1.3, 0), v(-2, 2, -2.4), v(0.01, 4, 0)].map((e) => look(g, e, c, 38));
  }), 4);
}
if (!only || only.includes('towers')) {
  /** Stand-ins for the men: posts the height and girth of one. */
  const man = (x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.7, 10), new THREE.MeshBasicMaterial({ color: 0x5577aa }));
    m.position.set(x, y + 0.85, z);
    return m;
  };
  const small = (): THREE.Group => new THREE.Group().add(new THREE.Mesh(visibleGeometry(MODELS.towerWallEngine.parts)), engine(steps('ballista')[2]!, v(0, 5.66, 0), 0.4), ...[-1, 1].map((s) => man(Math.sin(0.4) * -0.55 + Math.cos(0.4) * 0.5 * s, 5.66, Math.cos(0.4) * -0.55 - Math.sin(0.4) * 0.5 * s)));
  const stair = (kind: EngineKind): THREE.Group => new THREE.Group().add(new THREE.Mesh(visibleGeometry(stairTowerParts(MODELS as unknown as Parameters<typeof stairTowerParts>[0], 0, 4, [2, 7], true))), engine(steps(kind)[2]!, v(ENGINE_AT[0], ROOF, ENGINE_AT[1]), -2.2), ...ENGINE_POSTS.map(([x, z]) => man(x, ROOF, z)));
  save(`engine-towers-${clan}`, [small(), stair('ballista'), stair('catapult')].flatMap((g) => [v(6, 9, 9), v(-4, 11, -5), v(0.01, 15, 0.5)].map((e) => look(g, e, v(0, 5.6, 0), 36))), 3);
}
