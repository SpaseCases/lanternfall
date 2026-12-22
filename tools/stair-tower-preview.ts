// 7m: software renders (no browser) of the stair tower: outside, cut open, level by level from above,
// and from a man's eyes along the way in and up. Also checks that a man fits everywhere on every way
// through it (`fit`, used by test/stairTower.test.ts). Not the game's look.
//
//   node tools/stair-tower-preview.ts [outDir=milestones/7m-shots] [--look=A|B|C] [--only=outside,cut,eyes]

import path from 'node:path';
import * as THREE from 'three';
import { visibleGeometry } from '../src/render/hidden.ts';
import { stairTowerParts } from '../src/render/city/stairTower.ts';
import { wallModels, type StoneLook } from '../src/render/city/wallLooks.ts';
import { floorFrom, route } from '../src/sim/stairTower.ts';
import { Canvas, drawObject, sheet, toBytes, writePng } from './weapon-preview.ts';

const args = process.argv.slice(2);
const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const out = args.find((a) => !a.startsWith('--')) ?? 'milestones/7m-shots';
const looks = (opt('look')?.split(',') ?? ['A', 'B', 'C']) as StoneLook[];
const only = opt('only')?.split(',');
const DOOR = 4;
const WALKS = [6, 3];
const [W, H] = [480, 420];

/** The tower without the triangles `drop` takes away. */
function cut(parts: ReturnType<typeof stairTowerParts>, drop: (x: number, y: number, z: number) => boolean): THREE.Mesh {
  // Cut each part's triangles finely enough: a wall is one box, so whole parts go by their own middle.
  const kept = parts.filter((p) => !drop(p.x, p.y + p.h / 2, p.z));
  return new THREE.Mesh(visibleGeometry(kept));
}
function look(root: THREE.Object3D, eye: THREE.Vector3, at: THREE.Vector3, fov: number, near = 0.08) {
  const m = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
  const cv = new Canvas(W * 2, H * 2);
  drawObject(cv, { view: m.invert(), fov, near }, root);
  return toBytes(cv, 2);
}
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

for (const l of looks) {
  const models = wallModels(l, 'A') as unknown as Parameters<typeof stairTowerParts>[0];
  const spans = wallModels(l, 'A');
  const all = stairTowerParts(models, 0, DOOR, WALKS);
  const wall = (x: number, name: string): THREE.Mesh => {
    const m = new THREE.Mesh(visibleGeometry(spans[name]!.parts));
    m.position.set(x, 0, 1);
    return m;
  };
  const withWalls = (tower: THREE.Mesh): THREE.Group => {
    const g = new THREE.Group();
    g.add(tower);
    ['wallSpanPlain', 'wallSpanA', 'wallSpanB', 'wallSpanC'].forEach((n, i) => g.add(wall(2.5 + i, n), wall(-2.5 - i, n)));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6f8a4a }));
    ground.position.y = -0.03;
    g.add(ground);
    return g;
  };
  const save = (name: string, frames: ReturnType<typeof toBytes>[], cols: number): void => {
    if (only && !only.includes(name)) return;
    const s = sheet(frames, cols);
    const file = path.join(out, `stair-${name}-${l}.png`);
    writePng(file, s.w, s.h, s.px);
    console.log(file);
  };
  const full = withWalls(cut(all, () => false));
  if (!only || only.includes('outside')) save('outside', [look(full, v(7, 6, 11), v(0, 3, 0), 40), look(full, v(-6, 8, -10), v(0, 3, 0), 40)], 2);
  if (!only || only.includes('cut')) {
    const c = v(0, 3, 0);
    save('cut', [
      look(withWalls(cut(all, (x, _y, z) => z > 1.4 || (z > 1.0 && x > 1.4))), v(3.2, 6, 11), c, 40),
      look(withWalls(cut(all, (x, _y, z) => x > 1.4 || (x > 1.0 && z > 1.4))), v(11, 6, 4), c, 40),
      look(cut(all, (_x, y) => y > 1.98), v(0.6, 10, 5), v(0, 0.5, 0), 36),
      look(cut(all, (_x, y) => y > 4.05), v(0.6, 13, 5), v(0, 2.2, 0), 36),
    ], 2);
  }
  if (!only || only.includes('eyes')) {
    const r = route({ at: 'door', slot: DOOR }, { at: 'roof', x: -1.15, z: 1.15 });
    let h = 0;
    const spots: { x: number; y: number; z: number }[] = [];
    r.forEach(([x1, z1], i) => {
      if (!i) return;
      const [x0, z0] = r[i - 1]!;
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.05);
      for (let k = 1; k <= n; k++) {
        const [x, z] = [x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n];
        h = floorFrom(x, z, h)!;
        spots.push({ x, y: h, z });
      }
    });
    const pick = [0, 0.09, 0.2, 0.28, 0.36, 0.46, 0.6, 0.7, 0.98].map((f) => Math.floor(f * (spots.length - 1)));
    save('eyes', pick.map((i) => {
      const a = spots[i]!;
      const b = spots[Math.min(spots.length - 1, i + 18)]!;
      const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const eye = v(a.x, a.y + 1.62, a.z);
      return look(full, eye, i > spots.length - 20 ? v(-8, 5, -9) : v(a.x + (b.x - a.x) / d, a.y + 1.5 + (b.y - a.y) * 0.7, a.z + (b.z - a.z) / d), 72);
    }), 3);
  }
  const tris = Object.entries(models).filter(([k]) => k.startsWith('stair')).map(([k, m]) => `${k.slice(5)} ${visibleGeometry(m.parts).getAttribute('position').count / 3}`);
  console.log(`${l}: ${tris.join(', ')} triangles`);
}
