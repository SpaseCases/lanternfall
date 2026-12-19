// 6e: software renders (no browser) of the forester: its lodge model from two sides, and a
// forester town on the forest's edge as it plants: saplings within the first day (wide and close), all planted by day 2, the wood grown
// after a season, and that wood half felled again (stumps, saplings coming back; wide and close). The ground is
// flat and coloured by region (dark: forest you hold; light: other ground); trees, saplings,
// stumps and the lodge are the game's own models with flat shading, so this checks shapes,
// sizes and placement, not the game's look (no textures, fog, shadows or outlines).
//
//   node tools/forester-preview.ts [outDir=milestones/6e-shots] [seed=1]

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { BUILDINGS, DAY_TICKS, DAYS_PER_SEASON, FORESTER, GRID, TILE } from '../src/sim/config.ts';
import { forestGround, plantCircle } from '../src/sim/forester.ts';
import { tileIndex } from '../src/sim/grid.ts';
import { buildable } from '../src/sim/landgen.ts';
import { clearTrees, depositAt, fell, plantSpot } from '../src/sim/nodes.ts';
import { hash2 } from '../src/sim/rng.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import { startRegions } from '../src/sim/territory.ts';
import type { SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { pathToFileURL } from 'node:url';
import { buildGeometry, type Part } from '../src/render/props.ts';
import { MODELS } from '../src/render/city/buildings.ts';
import { pineCrown, pineTrunk, sapling, spruceCrown, spruceTrunk, stump } from '../src/render/city/nature.ts';
import { Canvas, drawObject, sheet, toBytes, writePng } from './weapon-preview.ts';

const W = 640;
const H = 420;
const SS = 2;

/** Parts → a mesh; `tint` multiplies the vertex colours (the game tints crowns per instance). */
function mesh(parts: Part[], tint?: number): THREE.Mesh {
  const g = buildGeometry(parts, 'smooth');
  if (tint !== undefined) {
    const c = new THREE.Color(tint);
    const col = g.getAttribute('color');
    for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * c.r, col.getY(i) * c.g, col.getZ(i) * c.b);
  }
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
}

const PINE = [mesh(pineCrown(), 0x4f7a45), mesh(pineTrunk())];
const SPRUCE = [mesh(spruceCrown(), 0x3c6440), mesh(spruceTrunk())];
const SAPLING = mesh(sapling());
const STUMP = mesh(stump());
const HUT = mesh(MODELS.forester.parts);

function place(root: THREE.Object3D, src: THREE.Mesh, x: number, z: number, s: number, ry: number, sy = 1): void {
  const m = new THREE.Mesh(src.geometry, src.material);
  m.position.set(x, 0, z);
  m.rotation.y = ry;
  m.scale.set(s, s * sy, s);
  root.add(m);
}

/** A forest region beside the start land, claimed (as an outpost would), and a lodge spot on its edge. */
export function forestTown(seed: number): { s: SimState; x: number; y: number; r: number } {
  const s = createState(seed);
  s.nextRaid = 1e9;
  s.reserve = 0;
  const v = valleyFor(seed);
  const near = new Set(startRegions(v).flatMap((r) => v.regions[r]!.neighbours));
  const reg = v.regions.find((g) => g.kind === 'forest' && (s.regions[g.id]!.claimed || near.has(g.id)) && s.regions[g.id]!.camp !== 'held')!;
  s.regions[reg.id]!.claimed = true;
  s.territoryRev++;
  let best: [number, number] = [0, 0];
  let bd = Infinity;
  const size = BUILDINGS.forester.size;
  for (let y = 2; y < GRID - 3; y++)
    for (let x = 2; x < GRID - 3; x++) {
      let ok = true;
      for (let dy = 0; ok && dy < size; dy++) for (let dx = 0; ok && dx < size; dx++) {
        const t = tileIndex(x + dx, y + dy);
        ok = v.regionOf[t] === reg.id && buildable(v, t) && !s.grid[t] && !depositAt(s, t);
      }
      const d = (x - reg.hx) ** 2 + (y - reg.hy) ** 2;
      if (!ok || d >= bd) continue;
      const circle = plantCircle(x, y);
      if (circle.filter((t) => forestGround(s, t)).length < 150 || circle.filter((t) => v.regionOf[t] !== reg.id).length < 20) continue;
      bd = d;
      best = [x, y];
    }
  const [x, y] = best;
  const R = FORESTER.reach + 2;
  clearTrees(s, x - R, y - R, 2 * R + 2, 2 * R + 2); // a wood felled bare
  addBuilding(s, 'forester', x, y, true);
  for (const u of s.units) if (u.kind === 'villager') (u.x = (x + 1) * TILE + u.ox), (u.z = (y + 2.5) * TILE + u.oz);
  return { s, x, y, r: reg.id };
}

/** The lodge, the ground round it and what the sim has planted, from a high three-quarter view. */
function townShot(s: SimState, hx: number, hy: number, r: number, from: [number, number, number], dist: number): { w: number; h: number; px: Uint8Array } {
  const v = valleyFor(s.seed);
  const root = new THREE.Group();
  const cx = (hx + 1) * TILE;
  const cz = (hy + 1) * TILE;
  // Ground: one flat quad per tile, coloured by what it is.
  const R = FORESTER.reach + 6;
  const pos: number[] = [];
  const cols: number[] = [];
  const c = new THREE.Color();
  for (let ty = hy - R; ty <= hy + R + 1; ty++)
    for (let tx = hx - R; tx <= hx + R + 1; tx++) {
      if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) continue;
      const t = tileIndex(tx, ty);
      const inReach = (tx + 0.5 - (hx + 1)) ** 2 + (ty + 0.5 - (hy + 1)) ** 2 <= FORESTER.reach ** 2;
      c.setHex(v.regionOf[t] === r ? 0x3f5a2e : 0x7d9a52);
      if (!buildable(v, t)) c.setHex(0x6b6a60);
      if (!inReach) c.multiplyScalar(0.8);
      if (hash2(t, 5) < 0.5) c.multiplyScalar(0.94);
      const x0 = tx * TILE;
      const z0 = ty * TILE;
      pos.push(x0, 0, z0, x0, 0, z0 + TILE, x0 + TILE, 0, z0, x0 + TILE, 0, z0, x0, 0, z0 + TILE, x0 + TILE, 0, z0 + TILE);
      for (let k = 0; k < 6; k++) cols.push(c.r, c.g, c.b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  root.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial()));
  place(root, HUT, cx, cz, 1, 0);
  for (const n of s.nodes) {
    if (n.kind !== 'tree' || n.i >= 0) continue;
    const p = plantSpot(n.t);
    const ry = hash2(n.t, 733) * Math.PI * 2;
    if (n.sap) {
      const f = Math.min(1, Math.max(0, 1 - n.grow / FORESTER.growTicks));
      place(root, SAPLING, p.x, p.z, (0.45 + 0.55 * f) * (0.85 + hash2(n.t, 731) * 0.3), ry);
    } else if (n.left > 0) {
      const spruce = hash2(n.t, 721) >= 0.55;
      for (const part of spruce ? SPRUCE : PINE) place(root, part, p.x, p.z, p.size, ry, spruce ? 1.15 : 1);
    } else if (n.grow > 0) place(root, STUMP, p.x, p.z, p.size, ry);
  }
  // The forester's workers, as plain figures (cloth and a head).
  const body = mesh([{ s: 'box', x: 0, y: 0, z: 0, w: 0.45, h: 1.15, d: 0.3, c: 0x6a4b2f }, { s: 'box', x: 0, y: 1.15, z: 0, w: 0.28, h: 0.3, d: 0.28, c: 0xd8b08c }]);
  for (const u of s.units) if (u.kind === 'villager' && Math.hypot(u.x - cx, u.z - cz) < R * TILE) place(root, body, u.x, u.z, 1, 0, u.task === 'work' && u.plant >= 0 ? 0.7 : 1);
  const at = new THREE.Vector3(cx, 0, cz);
  const eye = new THREE.Vector3(...from).normalize().multiplyScalar(dist).add(at);
  const look = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
  const cv = new Canvas(W * SS, H * SS);
  drawObject(cv, { view: look.invert(), fov: 40, near: 0.1 }, root);
  return toBytes(cv, SS);
}

function hutShot(from: [number, number, number]): { w: number; h: number; px: Uint8Array } {
  const root = new THREE.Group();
  const ground = mesh([{ s: 'box', x: 0, y: -0.05, z: 0, w: 6, h: 0.05, d: 6, c: 0x6f8f4a }]);
  root.add(ground);
  place(root, HUT, 0, 0, 1, 0);
  const at = new THREE.Vector3(0, 1.1, 0);
  const eye = new THREE.Vector3(...from).normalize().multiplyScalar(9).add(at);
  const look = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
  const cv = new Canvas(W * SS, H * SS);
  drawObject(cv, { view: look.invert(), fov: 40, near: 0.1 }, root);
  return toBytes(cv, SS);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const out = process.argv[2] ?? 'milestones/6e-shots';
  const seed = Number(process.argv[3] ?? 1);
  fs.mkdirSync(out, { recursive: true });
  const hut = sheet([hutShot([0.8, 0.55, 1]), hutShot([-1, 0.6, -0.7])], 2);
  writePng(path.join(out, 'forester-lodge.png'), hut.w, hut.h, hut.px);
  console.log('forester-lodge.png');

  const { s, x, y, r } = forestTown(seed);
  const view: [number, number, number] = [0.55, 0.85, 1];
  const count = (): string => {
    const p = s.nodes.filter((n) => n.kind === 'tree' && n.i < 0);
    return `saplings ${p.filter((n) => n.sap).length}, trees ${p.filter((n) => !n.sap && n.left > 0).length}, stumps ${p.filter((n) => !n.sap && n.left <= 0 && n.grow > 0).length}`;
  };
  const frames: { w: number; h: number; px: Uint8Array }[] = [];
  const runTo = (ticks: number): void => {
    while (s.tick < ticks) step(s);
  };
  runTo(Math.round(DAY_TICKS * 0.6));
  frames.push(townShot(s, x, y, r, view, 40), townShot(s, x, y, r, [0.4, 0.45, 1], 15));
  console.log(`day 0.6: ${count()}`);
  runTo(DAY_TICKS * 2);
  frames.push(townShot(s, x, y, r, view, 40));
  console.log(`day 2: ${count()}`);
  runTo(DAY_TICKS * (DAYS_PER_SEASON + 2.2));
  frames.push(townShot(s, x, y, r, view, 40));
  console.log(`day ${DAYS_PER_SEASON + 2.2}: ${count()}`);
  // Fell half the grown wood (as a woodcutter would) and let the forester fill the gaps again.
  let k = 0;
  s.nodes.forEach((n, i) => {
    if (n.kind === 'tree' && n.i < 0 && !n.sap && n.left > 0 && k++ % 2 === 0) fell(s, i, 999);
  });
  runTo(s.tick + Math.round(DAY_TICKS * 0.8));
  frames.push(townShot(s, x, y, r, view, 40), townShot(s, x, y, r, [-0.5, 0.4, 1], 22));
  console.log(`felled half, +0.8 day: ${count()}`);
  const town = sheet(frames, 2);
  writePng(path.join(out, 'forester-town.png'), town.w, town.h, town.px);
  console.log('forester-town.png');
}
