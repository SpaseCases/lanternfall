// 18: while a quarry, mine, gatherer's, hunting or fishing hut is in hand, every spot it can live off
// glows on the ground (25: for a woodcutter, the trees in its reach), seen through trees and roofs; on land you don't own yet the glow is faint
// (owner). One draw, made again only when the tool or the spots change.

import * as THREE from 'three';
import { GRID, TILE } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';
import { isSpotTool, spotsFor, type Spot } from './nodeSpots.ts';
import { groundAt } from './city/terrain.ts';

/** The glow: a deep yellow, since stone itself is pale. */
const GLOW = 0xffc21a;
/** Strength of [the ground, its edge] on your land, and on land you don't own yet. */
const OWN = [0.5, 1] as const;
const FAR = [0.2, 0.62] as const;
/** The edge line's width and how high it all floats (m). */
const EDGE = 0.5;
const LIFT = 0.14;

/** The spots' tiles laid on the ground, with a line where the spot ends. */
export function spotGeometry(spots: readonly Spot[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color(GLOW);
  const lit = new Map(spots.map((s) => [s.t, s.mine]));
  const quad = (x0: number, z0: number, x1: number, z1: number, a: number): void => {
    const p = (x: number, z: number): [number, number, number] => [x, groundAt(x, z) + LIFT, z];
    for (const v of [p(x0, z0), p(x0, z1), p(x1, z1), p(x0, z0), p(x1, z1), p(x1, z0)]) (pos.push(...v), col.push(c.r, c.g, c.b, a));
  };
  for (const { t, mine } of spots) {
    const tx = t % GRID;
    const ty = Math.floor(t / GRID);
    const [x, z] = [tx * TILE, ty * TILE];
    const [fill, edge] = mine ? OWN : FAR;
    quad(x, z, x + TILE, z + TILE, fill);
    const same = (nx: number, ny: number): boolean => nx >= 0 && nx < GRID && lit.get(ny * GRID + nx) === mine;
    if (!same(tx, ty - 1)) quad(x, z, x + TILE, z + EDGE, edge);
    if (!same(tx, ty + 1)) quad(x, z + TILE - EDGE, x + TILE, z + TILE, edge);
    if (!same(tx - 1, ty)) quad(x, z, x + EDGE, z + TILE, edge);
    if (!same(tx + 1, ty)) quad(x + TILE - EDGE, z, x + TILE, z + TILE, edge);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

export interface SpotView {
  /** `tool`: the building in hand, or null (and in first person); `at`: where it's held. */
  update(s: SimState, tool: string | null, at?: { x: number; y: number } | null): void;
}

export function createSpotView(scene: THREE.Scene): SpotView {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  mesh.renderOrder = 1;
  mesh.visible = false;
  scene.add(mesh);
  let of: SimState | null = null;
  let looked = '';
  let drawn = '';
  return {
    update(s, tool, at = null) {
      mesh.visible = isSpotTool(tool);
      if (!isSpotTool(tool)) return;
      // What can change them: digging, scouting and claiming, a herd that moves to other woods.
      const now = `${tool}|${s.nodeRev}|${s.regions.map((r) => (r.claimed ? 2 : r.revealed ? 1 : 0)).join('')}|${tool === 'hunter' ? s.herds.map((h) => h.home).join() : tool === 'woodcutter' ? `${at?.x} ${at?.y} ${s.gridRev}` : ''}`;
      if (s === of && now === looked) return;
      const spots = spotsFor(s, tool, at);
      const key = `${s.seed}|${spots.map((p) => (p.mine ? p.t : -p.t)).join()}`;
      of = s;
      looked = now;
      if (key === drawn) return;
      drawn = key;
      mesh.geometry.dispose();
      mesh.geometry = spotGeometry(spots);
    },
  };
}
