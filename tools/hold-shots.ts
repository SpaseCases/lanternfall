// 8c: software renders (no browser) of the warlords' things: the four banners, and a stronghold (or its
// ruin) from above and at eye level. Not the game's look. Prints triangles and build times.
//
//   node tools/hold-shots.ts [outDir=asset-shots/holds] [--seed=1] [--only=banners,holds]

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { groundAt } from '../src/render/city/terrain.ts';
import { useValley } from '../src/sim/land.ts';
import { bannerParts } from '../src/render/lordBanners.ts';
import { holdBanners, holdGeometry } from '../src/render/holdView.ts';
import { smoothGeometry } from '../src/render/props.ts';
import { LORD_IDS, TILE, type LordId } from '../src/sim/config.ts';
import { holdsOf } from '../src/sim/holds.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { Canvas, drawObject, sheet, toBytes, writePng } from './weapon-preview.ts';

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith('--')) ?? 'asset-shots/holds';
const seed = Number(args.find((a) => a.startsWith('--seed='))?.slice(7) ?? 1);
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',') ?? ['banners', 'holds'];
fs.mkdirSync(out, { recursive: true });
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
function look(root: THREE.Object3D, eye: THREE.Vector3, at: THREE.Vector3, fov = 40): ReturnType<typeof toBytes> {
  root.updateMatrixWorld(true);
  const cv = new Canvas(1000, 760);
  drawObject(cv, { view: new THREE.Matrix4().lookAt(eye, at, v(0, 1, 0)).setPosition(eye).invert(), fov, near: 0.1 }, root);
  return toBytes(cv, 2);
}
const save = (name: string, frames: ReturnType<typeof toBytes>[], cols: number): void => {
  const s = sheet(frames, cols);
  writePng(path.join(out, `${name}.png`), s.w, s.h, s.px);
  console.log(path.join(out, `${name}.png`));
};
const banner = (lord: LordId): THREE.Mesh => {
  const b = bannerParts(lord);
  return new THREE.Mesh(smoothGeometry([...b.pole, ...b.cloth]));
};
const tris = (g: THREE.BufferGeometry): number => g.attributes.position!.count / 3;

if (only.includes('banners')) {
  const g = new THREE.Group();
  LORD_IDS.forEach((l, i) => { const b = banner(l); b.position.set((i % 2) * 3.7 - 3.3, i < 2 ? 2.6 : 0, 0); g.add(b); console.log(`banner ${l}: ${tris(b.geometry)} triangles`); });
  save('banners', [look(g, v(0, 5.1, 8.4), v(0.2, 5, 0), 42), look(g, v(0, 5.1, -8.4), v(0.2, 5, 0), 42)], 1);
}
if (only.includes('holds')) {
  const land = valleyFor(seed);
  useValley(land);
  for (const h of holdsOf(land)) {
    const [x, z] = [(h.x + 0.5) * TILE, (h.y + 0.5) * TILE];
    const y = groundAt(x, z);
    const [gx, gz] = [h.gates[0]!.dx, h.gates[0]!.dy];
    const build = (held: boolean): THREE.Group => {
      const t = performance.now();
      const geo = holdGeometry(land, h, groundAt, held);
      console.log(`${h.lord}${held ? '' : ' ruin'}: ${tris(geo)} triangles, ${(performance.now() - t).toFixed(0)} ms`);
      const g = new THREE.Group().add(new THREE.Mesh(geo));
      if (held) for (const b of holdBanners(land, h, groundAt)) { const o = banner(b.lord); o.position.set(b.x, b.y, b.z); o.rotation.y = b.yaw; o.scale.setScalar(b.k); g.add(o); }
      return g;
    };
    const eye = (d: number, up: number, side = 0): THREE.Vector3 => v(x + gx * d + gz * side, groundAt(x + gx * d + gz * side, z + gz * d - gx * side) + up, z + gz * d - gx * side);
    const g = build(true);
    save(`${h.lord}-${seed}`, [look(g, eye(34, 34, 6), v(x, y, z), 45), look(g, eye(27, 1.8), v(x, y + 3, z), 55), look(g, eye(9, 1.8, 3), v(x - gx * 9, y + 2.5, z - gz * 9), 60), look(build(false), eye(34, 34, 6), v(x, y, z), 45)], 2);
  }
}
