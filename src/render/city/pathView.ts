// The worn paths drawn (src/render/paths.ts remembers where villagers walk). A small map of the wear,
// one texel a metre, is read by the valley floor's shader (turf.ts): thin dry grass first, then a
// narrow dirt track with ragged edges, trodden slush in winter. The map is refreshed with the ground's
// own look-over (once a game hour), never repainting the big ground texture. `trodden` marks the tiles
// too busy for what the renderer strews about (bushes, ferns, logs, yard props); trees the sim uses stay.
// The map's second and third channels are the drawn roads, cobblestone and gravel: how far inside the
// road's edge a spot is (0.5 on the edge), so the shader can lay whole stones up to a smooth line along
// straight, slanting and joining roads, and strew pebbles on the gravel.

import * as THREE from 'three';
import { GRID, TILE, type Season } from '../../sim/config.ts';
import { COBBLE, GRAVEL, roadMask } from '../../sim/roads.ts';
import type { SimState } from '../../sim/types.ts';
import { PATH_N, pathShape, pathsOf, type Paths } from '../paths.ts';
import { grown, roadsMoved, within, type TileBox } from '../ahead.ts';
import type { TurfPaths } from './turf.ts';

/** Dry, flattened grass beside a path, and the earth of the path itself (sRGB). */
const THIN: Record<Season, number> = { spring: 0x86804c, summer: 0x9a8a50, autumn: 0x91774a, winter: 0xb4b2a8 };
const EARTH: Record<Season, number> = { spring: 0x685848, summer: 0x78664f, autumn: 0x625241, winter: 0x847b6e };
/** Cobblestone: the stones, the earth and moss (or snow) between them, and how much snow lies on top. */
const STONE: Record<Season, number> = { spring: 0x8b8a84, summer: 0x94918a, autumn: 0x89857d, winter: 0x8f9294 };
const JOINT: Record<Season, number> = { spring: 0x4d5238, summer: 0x585640, autumn: 0x51472f, winter: 0xd9dfe4 };
const SNOW: Record<Season, number> = { spring: 0, summer: 0, autumn: 0, winter: 1 };
/** Half the width of a road (m), and the metres from its edge that the map's 0..1 covers each way. */
const ROAD_HALF = 1.15;
const ROAD_REACH = 2;
/** Squared: past this from a road's strips there is none of it. */
const FAR_2 = (ROAD_HALF + ROAD_REACH) ** 2;
/** Tiles past its own that a road tile is drawn into. */
const REACH_TILES = Math.ceil((TILE + ROAD_HALF + ROAD_REACH) / TILE);
/** Bytes a cell of the map. */
const CH = 4;
/** A tile counts as trodden from the first level and stays so down to the second. */
const TROD = 0.4;
const REGROWN = 0.18;
/** Steps the plants are thinned in: a cell's plants are placed again when its wear crosses one. */
const STEPS = 10;

export interface PathView {
  uniforms: TurfPaths;
  /** Per tile: 1 where people walk too much for bushes and yard things. */
  trodden: Uint8Array;
  troddenRev: number;
  /** Reads the town's paths; returns the cells whose plants must be placed again (null: none). */
  update(state: SimState, season: Season): Set<number> | null;
  /** Wear as drawn, 0..1, at x, z (m). */
  at(x: number, z: number): number;
}

/** The roads of one kind near each cell of the map: 0..255, 128 on the road's edge, more inside it. `only`: just the cells of these tiles. */
export function roadField(state: SimState, want: number, only?: TileBox): Map<number, number> {
  const out = new Map<number, number>();
  const road = roadMask(state);
  const kind = (x: number, y: number): number => (x < 0 || y < 0 || x >= GRID || y >= GRID ? 0 : road[y * GRID + x]!);
  const from = only && grown(only, REACH_TILES);
  const [x0, z0, x1, z1] = only ? [only.x0 * TILE, only.y0 * TILE, (only.x1 + 1) * TILE, (only.y1 + 1) * TILE] : [0, 0, PATH_N, PATH_N];
  for (const t of state.roads) {
    if (road[t] !== want) continue;
    const tx = t % GRID;
    const ty = (t - tx) / GRID;
    if (from && !within(from, tx, ty)) continue;
    const cx = (tx + 0.5) * TILE;
    const cz = (ty + 0.5) * TILE;
    // Strips from the tile's middle: all the way to a neighbour of its kind, half-way to one of the other.
    const arms: [number, number][] = [[0, 0]];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const k = dx || dy ? kind(tx + dx, ty + dy) : 0;
        // A diagonal only where no tile beside it already joins the two (as the gravel is drawn).
        if (!k || (dx && dy && (kind(tx + dx, ty) || kind(tx, ty + dy)))) continue;
        const reach = k === want ? 1 : 0.5;
        arms.push([dx * TILE * reach, dy * TILE * reach]);
      }
    }
    const r = TILE + ROAD_HALF + ROAD_REACH;
    for (let z = Math.max(z0, Math.floor(cz - r)); z < Math.min(z1, cz + r); z++) {
      for (let x = Math.max(x0, Math.floor(cx - r)); x < Math.min(x1, cx + r); x++) {
        const px = x + 0.5 - cx;
        const pz = z + 0.5 - cz;
        let d2 = Infinity;
        for (const [ax, az] of arms) {
          const l = ax * ax + az * az;
          const u = l ? Math.max(0, Math.min(1, (px * ax + pz * az) / l)) : 0;
          const qx = px - ax * u, qz = pz - az * u;
          d2 = Math.min(d2, qx * qx + qz * qz);
        }
        if (d2 >= FAR_2) continue;
        const d = Math.sqrt(d2);
        const v = Math.round(255 * Math.min(1, 0.5 + (ROAD_HALF - d) / (2 * ROAD_REACH)));
        const k = z * PATH_N + x;
        if (v > (out.get(k) ?? 0)) out.set(k, v);
      }
    }
  }
  return out;
}

export function createPathView(): PathView {
  /** Four bytes a cell: the wear, the cobblestone, the gravel, and one spare. */
  const data = new Uint8Array(PATH_N * PATH_N * CH);
  const texture = new THREE.DataTexture(data, PATH_N, PATH_N, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  const uniforms: TurfPaths = {
    uPaths: { value: texture },
    uPathSpan: { value: GRID * TILE },
    uPathThin: { value: new THREE.Color() },
    uPathEarth: { value: new THREE.Color() },
    uCobStone: { value: new THREE.Color() },
    uCobJoint: { value: new THREE.Color() },
    uCobSnow: { value: 0 },
  };
  let last: Paths | null = null;
  let lastRev = -1;
  let drawn = new Map<number, number>();
  let laidOf: SimState | null = null;
  let laidRev = -1;
  let laid: Uint8Array = new Uint8Array(GRID * GRID);
  const view: PathView = {
    uniforms,
    trodden: new Uint8Array(GRID * GRID),
    troddenRev: 0,
    update(state, season) {
      uniforms.uPathThin.value.setHex(THIN[season]);
      uniforms.uPathEarth.value.setHex(EARTH[season]);
      uniforms.uCobStone.value.setHex(STONE[season]);
      uniforms.uCobJoint.value.setHex(JOINT[season]);
      uniforms.uCobSnow.value = SNOW[season];
      if (state !== laidOf || state.roadRev !== laidRev) {
        laidOf = state;
        laidRev = state.roadRev;
        // 13: only round the roads that came or went (a tile's strips also turn with its neighbours).
        const road = roadMask(state);
        const moved = roadsMoved(laid, road);
        laid = road;
        if (moved) {
          const box = grown(moved, 1 + REACH_TILES);
          for (let z = box.y0 * TILE; z < (box.y1 + 1) * TILE; z++) for (let x = box.x0 * TILE; x < (box.x1 + 1) * TILE; x++) data[(z * PATH_N + x) * CH + 1] = data[(z * PATH_N + x) * CH + 2] = 0;
          [COBBLE, GRAVEL].forEach((kind, i) => {
            for (const [k, v] of roadField(state, kind, box)) data[k * CH + 1 + i] = v;
          });
          texture.needsUpdate = true;
        }
      }
      const p = pathsOf(state);
      if (p === last && p.rev === lastRev) return null;
      last = p;
      lastRev = p.rev;
      const next = pathShape(p);
      const moved = new Set<number>();
      const most = new Map<number, number>();
      const put = (k: number, v: number): void => {
        if (Math.floor((v * STEPS) / 256) !== Math.floor((data[k * CH]! * STEPS) / 256)) moved.add(k);
        data[k * CH] = v;
        const t = Math.floor(Math.floor(k / PATH_N) / TILE) * GRID + Math.floor((k % PATH_N) / TILE);
        most.set(t, Math.max(most.get(t) ?? 0, v / 255));
      };
      for (const k of drawn.keys()) if (!next.has(k)) put(k, 0);
      for (const [k, w] of next) put(k, Math.round(w * 255));
      drawn = next;
      texture.needsUpdate = true;
      let changed = false;
      for (const [t, w] of most) {
        const on = w >= (view.trodden[t] ? REGROWN : TROD) ? 1 : 0;
        if (on === view.trodden[t]) continue;
        view.trodden[t] = on;
        changed = true;
      }
      if (changed) view.troddenRev++;
      return moved.size ? moved : null;
    },
    at(x, z) {
      const fx = Math.max(0, Math.min(PATH_N - 1.001, x - 0.5));
      const fz = Math.max(0, Math.min(PATH_N - 1.001, z - 0.5));
      const i = Math.floor(fx);
      const j = Math.floor(fz);
      const u = fx - i;
      const v = fz - j;
      const k = (j * PATH_N + i) * CH;
      const row = PATH_N * CH;
      return ((data[k]! * (1 - u) + data[k + CH]! * u) * (1 - v) + (data[k + row]! * (1 - u) + data[k + row + CH]! * u) * v) / 255;
    },
  };
  return view;
}
