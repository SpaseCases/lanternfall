// 18: the models a building is made of before it stands, each with its place: for the ghost in hand
// (buildTool.ts) and for the gray sites that wait their turn (waitingSites.ts). Reads the sim, never writes it.

import * as THREE from 'three';
import { BUILDINGS, GRID, TILE, type BuildableKind } from '../sim/config.ts';
import { wallTile } from '../sim/build.ts';
import { buildingAt, inGrid } from '../sim/grid.ts';
import { laddersAt, planAt, planSlot } from '../sim/stairs.ts';
import { waitingAt } from '../sim/waiting.ts';
import type { SimState, Waiting } from '../sim/types.ts';
import { houseOf, type ModelName } from './city/buildings.ts';
import { enginePanels, ladderSpot, panelFor } from './city/stairTower.ts';
import { terrainHeight } from './city/terrain.ts';
import { isSpan, pieceMatrix } from './city/wallCut.ts';
import { footingSpan, townOf } from './townView.ts';
import { towerLook, wallPieces, type RunTile } from './wallRuns.ts';

/** One model and where it goes; `cut`: a wall span's two end cuts. */
export interface SitePiece {
  model: ModelName;
  m: THREE.Matrix4;
  cut?: [number, number];
}

/** Everything see-through floats this far over the ground (m), so it doesn't fight it. */
const LIFT = 0.02;

/** The model of a building not built yet. */
export function ghostModel(kind: BuildableKind, id: number): ModelName {
  if (kind === 'house') return houseOf(id, 0);
  if (kind === 'wall') return 'palisadeCore';
  if (kind === 'gate') return 'gateTimber';
  return kind as ModelName;
}

/** The wall, gate or tower on a tile, standing or waiting its turn. */
export function defenceAt(s: SimState, x: number, y: number): { kind: string; grade: number } | undefined {
  if (!inGrid(x, y)) return undefined;
  const w = s.waiting.length ? waitingAt(s, x, y) : null;
  return w && (w.kind === 'wall' || w.kind === 'gate' || w.kind === 'tower') ? w : buildingAt(s, x, y) ?? undefined;
}

/** A gate lines up with the wall it sits in (quarter turns). */
export function gateTurn(s: SimState, x: number, y: number): number {
  const wall = (tx: number, ty: number): boolean => /^(wall|gate|tower)$/.test(defenceAt(s, tx, ty)?.kind ?? '');
  const ew = wall(x - 1, y) || wall(x + 1, y);
  const ns = wall(x, y - 1) || wall(x, y + 1);
  return !ew && ns ? 1 : 0;
}

/** A stair tower as it will stand (7m): its turn, door and doorways, by the plan the sim makes when it's built. */
export function stairPieces(s: SimState, x: number, y: number): SitePiece[] {
  const plan = planAt(s, x, y);
  const own = (k: number): number => planSlot(k, plan.turn);
  const ry = (-plan.turn * Math.PI) / 2;
  const y0 = footingSpan(x * TILE, y * TILE, 2 * TILE)[0] + LIFT;
  const at = (model: ModelName, turn: number): SitePiece => ({ model, m: new THREE.Matrix4().makeRotationY(turn).setPosition((x + 1) * TILE, y0, (y + 1) * TILE) });
  const out = [at('stairCore', ry)];
  for (let k = 0; k < 8; k++) {
    const q = panelFor(k, plan.door < 0 ? -1 : own(plan.door), plan.walks.map((j) => own(j.slot)));
    out.push(at(q.model, ry + q.ry));
  }
  return out;
}

/** An engine tower as it will stand (7n), with the ladders its crew will climb. */
export function enginePieces(s: SimState, x: number, y: number): SitePiece[] {
  const y0 = footingSpan(x * TILE, y * TILE, 2 * TILE)[0] + LIFT;
  const at = (model: ModelName, dx: number, dz: number, turn: number): SitePiece => ({ model, m: new THREE.Matrix4().makeRotationY(turn).setPosition((x + 1) * TILE + dx, y0, (y + 1) * TILE + dz) });
  return [
    at('engineCore', 0, 0, 0),
    ...enginePanels.map((q) => at(q.model, 0, 0, q.ry)),
    ...laddersAt(s, x, y).map(ladderSpot).map((l) => at('engineLadder', l.x, l.z, l.ry)),
  ];
}

/** The models of a building that waits its turn (walls: `wallSitePieces`). */
export function sitePieces(s: SimState, w: Waiting): SitePiece[] {
  if (w.kind === 'stairtower') return stairPieces(s, w.x, w.y);
  if (w.kind === 'enginetower') return enginePieces(s, w.x, w.y);
  const size = BUILDINGS[w.kind].size * TILE;
  const look = w.kind === 'tower' ? towerLook((x, y) => defenceAt(s, x, y), w.x, w.y) : null;
  const ry = look ? look.ry : ((w.kind === 'gate' ? gateTurn(s, w.x, w.y) : w.turn ?? 0) * Math.PI) / 2;
  const y0 = footingSpan(w.x * TILE, w.y * TILE, size)[0] + LIFT;
  return [{ model: look ? look.model : ghostModel(w.kind, w.id), m: new THREE.Matrix4().makeRotationY(ry).setPosition(w.x * TILE + size / 2, y0, w.y * TILE + size / 2) }];
}

/** Every wall that waits, joined to each other, to the gates and towers that wait on them and to what stands beside them. */
export function wallSitePieces(s: SimState): SitePiece[] {
  const run: RunTile[] = [];
  const out: SitePiece[] = [];
  const at = new Set<number>();
  const own = new Set<number>();
  for (const w of s.waiting) {
    if (w.kind !== 'wall') continue;
    for (const t of w.tiles) {
      const x = t % GRID;
      const y = (t - x) / GRID;
      const what = defenceAt(s, x, y)?.kind === 'wall' ? wallTile(s, w, x, y) : null; // a gate or tower that waits there draws itself
      if (!what) continue;
      own.add(run.length);
      at.add(t);
      run.push({ x, y, kind: what === 'gate' ? 'gate' : 'wall', grade: w.grade });
      if (what === 'gate') out.push({ model: 'gateTimber', m: new THREE.Matrix4().makeRotationY((gateTurn(s, x, y) * Math.PI) / 2).setPosition((x + 0.5) * TILE, footingSpan(x * TILE, y * TILE, TILE)[0] + LIFT, (y + 0.5) * TILE) });
    }
  }
  // What stands or waits beside them, so they reach up to it; those pieces aren't drawn here.
  for (const { x, y } of run.slice()) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const t = (y + dy) * GRID + x + dx;
    const d = at.has(t) ? undefined : defenceAt(s, x + dx, y + dy);
    if (!d || !/^(wall|gate|tower)$/.test(d.kind)) continue;
    at.add(t);
    run.push({ x: x + dx, y: y + dy, kind: d.kind as RunTile['kind'], grade: d.grade });
  }
  for (const w of run.length ? wallPieces(run, terrainHeight, townOf(s)) : []) if (own.has(w.tile)) out.push({ model: w.model, m: pieceMatrix(w, LIFT), ...(isSpan(w.model) ? { cut: [w.cut0, w.cut1] as [number, number] } : {}) });
  return out;
}
